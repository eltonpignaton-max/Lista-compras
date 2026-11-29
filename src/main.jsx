
import React,{useEffect,useState,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import * as XLSX from 'xlsx';
import './style.css';

const url=import.meta.env.VITE_SUPABASE_URL;
const key=import.meta.env.VITE_SUPABASE_ANON_KEY;
const db=url&&key?createClient(url,key):null;

const tipos={F:'Feira',G:'Gelado',O:'Outros'};
const vazio={quantidade:'1',unidade:'UN',tipo:'F',descricao:''};

const norm=s=>String(s??'')
.normalize('NFD')
.replace(/[\u0300-\u036f]/g,'')
.trim().toLowerCase();

function validar(x){

    const q=Number(
        String(x.quantidade).trim().replace(',','.')
    );

    const p={
        quantidade:q,
        unidade:String(x.unidade??'').trim().toUpperCase(),
        tipo:String(x.tipo??'').trim().toUpperCase(),
        descricao:String(x.descricao??'').trim()
    };

    if(!Number.isFinite(q)||q<=0||!p.unidade||
       !tipos[p.tipo]||!p.descricao)
        throw Error('Quantidade, unidade, tipo ou descrição inválidos');

    return p;
}

function App(){

    const [session,S]=useState(null);
    const [ready,R]=useState(false);
    const [email,E]=useState('');
    const [senha,P]=useState('');
    const [erro,Err]=useState('');
    const [items,I]=useState([]);
    const [tipo,T]=useState('');
    const [status,St]=useState('pendente');
    const [busca,B]=useState('');
    const [novo,N]=useState(false);
    const [form,F]=useState(vazio);
    const [busy,U]=useState(false);

    const [editando,Editando]=useState(null);
    const [editForm,EditForm]=useState(vazio);

    const file=useRef();
    const seq=useRef(0);

    async function load(){

        const n=++seq.current;

        const {data,error}=await db
            .from('produtos')
            .select('*')
            .order('descricao')
            .limit(10000);

        if(n!==seq.current)return;

        if(error)Err(error.message);
        else I(data);
    }

    useEffect(()=>{

        if(!db)return;

        db.auth.getSession().then(({data})=>{
            S(data.session);
            R(true);
        });

        const {data}=db.auth.onAuthStateChange((_,s)=>{
            S(s);
            R(true);
        });

        return()=>data.subscription.unsubscribe();

    },[]);

    useEffect(()=>{

        if(!session)return;

        load();

        const c=db.channel('compras')
            .on('postgres_changes',{
                event:'*',
                schema:'public',
                table:'produtos'
            },load)
            .subscribe(s=>{
                if(s==='SUBSCRIBED')load();
            });

        const timer=setInterval(load,15000);

        return()=>{
            clearInterval(timer);
            db.removeChannel(c);
            ++seq.current;
            I([]);
            Editando(null);
            EditForm(vazio);
        };

    },[session?.user.id]);

    async function run(fn){

        U(true);
        Err('');

        try{
            await fn();
        }catch(e){
            Err(e.message);
        }finally{
            U(false);
        }
    }

    async function write(p){

        const {error}=await p;

        if(error)throw error;

        await load();
    }

    function abrirAlteracao(x){

        N(false);
        Err('');

        EditForm({
            quantidade:String(x.quantidade),
            unidade:x.unidade,
            tipo:x.tipo,
            descricao:x.descricao
        });

        Editando(x.id);
    }

    function cancelarAlteracao(){

        Editando(null);
        EditForm(vazio);
    }

    async function salvarAlteracao(e){

        e.preventDefault();

        await run(async()=>{

            const dados=validar(editForm);

            const {data,error}=await db
                .from('produtos')
                .update(dados)
                .eq('id',editando)
                .select('id')
                .maybeSingle();

            if(error)throw error;

            if(!data)
                throw Error('Este produto não está mais disponível na lista.');

            await load();

            cancelarAlteracao();
        });
    }

    async function marcarProduto(id,comprado){

        await run(async()=>{

            await write(
                db.from('produtos')
                .update({comprado:comprado})
                .eq('id',id)
            );

        });
    }

    async function importar(f){

        if(!f)return;

        await run(async()=>{

            const wb=XLSX.read(await f.arrayBuffer());

            const rows=XLSX.utils.sheet_to_json(
                wb.Sheets[wb.SheetNames[0]],
                {header:1,defval:''}
            );

            const h=(rows.shift()||[]).map(norm);

            const cols=[
                'quantidade',
                'unidade',
                'tipo',
                'descricao'
            ];

            if(cols.some(c=>!h.includes(c)))
                throw Error(
                    'Cabeçalho obrigatório: Quantidade, Unidade, Tipo, Descrição'
                );

            const data=rows
                .map((r,i)=>({r,i}))
                .filter(({r})=>
                    r.some(v=>String(v).trim())
                )
                .map(({r,i})=>{

                    try{

                        return validar(
                            Object.fromEntries(
                                cols.map(c=>[
                                    c,
                                    r[h.indexOf(c)]
                                ])
                            )
                        );

                    }catch(e){

                        throw Error(
                            `Linha ${i+2}: ${e.message}`
                        );
                    }
                });

            if(!data.length)
                throw Error('Planilha vazia');

            if(data.length>1000)
                throw Error(
                    'Limite inicial: 1000 produtos por importação'
                );

            if(confirm(
                `Substituir toda a lista atual por ${data.length} produtos? Esta ação apaga a lista anterior.`
            )){

                await write(
                    db.rpc('substituir_lista',{itens:data})
                );

                cancelarAlteracao();
            }

        });

        if(file.current)
            file.current.value='';
    }

    if(!db)
        return (
            <main>
                Configure as variáveis do Supabase conforme o README.
            </main>
        );

    if(!ready)
        return <main>Carregando…</main>;

    if(!session)
        return (

            <main>

                <h1>Lista de Compras</h1>

                <form onSubmit={e=>{

                    e.preventDefault();

                    run(async()=>{

                        const {error}=await db.auth
                            .signInWithPassword({
                                email,
                                password:senha
                            });

                        if(error)throw error;
                    });

                }}>

                    <label>
                        E-mail

                        <input
                            type="email"
                            required
                            value={email}
                            onChange={e=>E(e.target.value)}
                        />
                    </label>

                    <label>
                        Senha

                        <input
                            type="password"
                            required
                            value={senha}
                            onChange={e=>P(e.target.value)}
                        />
                    </label>

                    <button disabled={busy}>
                        Entrar
                    </button>

                </form>

                {erro&&<p role="alert">{erro}</p>}

            </main>
        );

    const feitos=items.filter(x=>x.comprado).length;

    const vis=items.filter(x=>
        (!tipo||x.tipo===tipo)&&
        (
            status==='todos'||
            x.comprado===(status==='comprado')
        )&&
        norm(x.descricao).includes(norm(busca))
    );

    return (

        <main>

            <header>

                <h1>Lista de Compras</h1>

                <button
                    className="secondary"
                    onClick={()=>db.auth.signOut()}
                >
                    Sair
                </button>

            </header>

            <div className="stats">

                <div>
                    Total
                    <strong>{items.length}</strong>
                </div>

                <div>
                    Comprados
                    <strong>{feitos}</strong>
                </div>

                <div>
                    Pendentes
                    <strong>{items.length-feitos}</strong>
                </div>

            </div>

            <progress
                max={items.length||1}
                value={feitos}
            />

            <div className="actions">

                <button
                    disabled={busy}
                    onClick={()=>file.current.click()}
                >
                    Importar Excel
                </button>

                <input
                    hidden
                    ref={file}
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={e=>importar(e.target.files[0])}
                />

                <button
                    disabled={busy}
                    onClick={()=>{

                        cancelarAlteracao();
                        N(!novo);

                    }}
                >
                    + Incluir produto
                </button>

            </div>

            {erro&&<p role="alert">{erro}</p>}

            {novo&&(

                <form onSubmit={e=>{

                    e.preventDefault();

                    run(async()=>{

                        await write(
                            db.from('produtos')
                            .insert({
                                ...validar(form),
                                manual:true
                            })
                        );

                        F(vazio);
                        N(false);
                        T('');
                        St('pendente');
                        B('');

                    });

                }}>

                    <label>
                        Descrição

                        <input
                            required
                            value={form.descricao}
                            onChange={e=>F({
                                ...form,
                                descricao:e.target.value
                            })}
                        />

                    </label>

                    <div className="actions">

                        <label>
                            Quantidade

                            <input
                                required
                                inputMode="decimal"
                                value={form.quantidade}
                                onChange={e=>F({
                                    ...form,
                                    quantidade:e.target.value
                                })}
                            />

                        </label>

                        <label>
                            Unidade

                            <input
                                required
                                value={form.unidade}
                                onChange={e=>F({
                                    ...form,
                                    unidade:e.target.value
                                })}
                            />

                        </label>

                        <label>
                            Tipo

                            <select
                                value={form.tipo}
                                onChange={e=>F({
                                    ...form,
                                    tipo:e.target.value
                                })}
                            >

                                {Object.entries(tipos).map(([k,v])=>

                                    <option key={k} value={k}>
                                        {v}
                                    </option>

                                )}

                            </select>

                        </label>

                    </div>

                    <button disabled={busy}>
                        Salvar
                    </button>

                    <button
                        type="button"
                        className="secondary"
                        onClick={()=>N(false)}
                    >
                        Cancelar
                    </button>

                </form>
            )}

            <input
                aria-label="Pesquisar"
                placeholder="Pesquisar produto…"
                value={busca}
                onChange={e=>{

                    cancelarAlteracao();
                    B(e.target.value);

                }}
            />

            <nav>

                {[['','Todos'],...Object.entries(tipos)]
                .map(([k,v])=>

                    <button
                        key={k}
                        className={tipo===k?'':'secondary'}
                        onClick={()=>{

                            cancelarAlteracao();
                            T(k);

                        }}
                    >
                        {v}
                    </button>

                )}

            </nav>

            <nav>

                {[
                    ['pendente','Pendentes'],
                    ['comprado','Comprados'],
                    ['todos','Todos']
                ].map(([k,v])=>

                    <button
                        key={k}
                        className={status===k?'':'secondary'}
                        onClick={()=>{

                            cancelarAlteracao();
                            St(k);

                        }}
                    >
                        {v}
                    </button>

                )}

            </nav>

            <section>

                {vis.map(x=>(

                    <React.Fragment key={x.id}>

                        <article
                            className={`${x.tipo} ${x.comprado?'done':''}`}
                        >

                            {/* Marcação exclusiva pelo checkbox */}

                            <div
                                className="product"
                                style={{
                                    display:'flex',
                                    alignItems:'center',
                                    gap:'10px',
                                    flex:'1',
                                    minWidth:0,
                                    cursor:'default'
                                }}
                            >

                                <input
                                    type="checkbox"
                                    aria-label={`Marcar ${x.descricao} como comprado`}
                                    checked={!!x.comprado}
                                    disabled={busy||editando===x.id}
                                    style={{
                                        width:'24px',
                                        height:'24px',
                                        minWidth:'24px',
                                        flex:'0 0 24px',
                                        margin:0,
                                        cursor:'pointer'
                                    }}
                                    onClick={e=>{
                                        e.stopPropagation();
                                    }}
                                    onChange={e=>{

                                        marcarProduto(
                                            x.id,
                                            e.target.checked
                                        );

                                    }}
                                />

                                {/* Descrição sem função de marcação */}

                                <span style={{
                                    cursor:'default',
                                    minWidth:0,
                                    overflowWrap:'anywhere'
                                }}>

                                    <b>{x.descricao}</b>

                                    <small>
                                        {x.quantidade} {x.unidade}
                                        {' · '}{tipos[x.tipo]}
                                        {x.manual?' · Extra':''}
                                    </small>

                                </span>

                            </div>

                            <div style={{
                                display:'flex',
                                gap:'6px',
                                flexShrink:0
                            }}>

                                <button
                                    type="button"
                                    disabled={busy}
                                    aria-label={`Alterar ${x.descricao}`}
                                    style={{
                                        background:'#2563eb',
                                        color:'#fff',
                                        padding:'8px 10px'
                                    }}
                                    onClick={()=>abrirAlteracao(x)}
                                >
                                    Alterar
                                </button>

                                <button
                                    type="button"
                                    className="delete"
                                    disabled={busy}
                                    aria-label={`Excluir ${x.descricao}`}
                                    onClick={()=>{

                                        if(confirm(
                                            `Excluir ${x.descricao}?`
                                        )){

                                            run(async()=>{

                                                await write(
                                                    db.from('produtos')
                                                    .delete()
                                                    .eq('id',x.id)
                                                );

                                                if(editando===x.id)
                                                    cancelarAlteracao();

                                            });
                                        }

                                    }}
                                >
                                    Excluir
                                </button>

                            </div>

                        </article>

                        {editando===x.id&&(

                            <form
                                onSubmit={salvarAlteracao}
                                style={{
                                    border:'2px solid #2563eb',
                                    borderRadius:'10px',
                                    padding:'14px',
                                    margin:'6px 0 12px'
                                }}
                            >

                                <h3>Alterar produto</h3>

                                {erro&&
                                    <p role="alert">{erro}</p>
                                }

                                <label>
                                    Descrição

                                    <input
                                        autoFocus
                                        required
                                        value={editForm.descricao}
                                        onChange={e=>EditForm({
                                            ...editForm,
                                            descricao:e.target.value
                                        })}
                                    />

                                </label>

                                <div className="actions">

                                    <label>
                                        Quantidade

                                        <input
                                            required
                                            inputMode="decimal"
                                            value={editForm.quantidade}
                                            onChange={e=>EditForm({
                                                ...editForm,
                                                quantidade:e.target.value
                                            })}
                                        />

                                    </label>

                                    <label>
                                        Unidade

                                        <input
                                            required
                                            value={editForm.unidade}
                                            onChange={e=>EditForm({
                                                ...editForm,
                                                unidade:e.target.value
                                            })}
                                        />

                                    </label>

                                    <label>
                                        Tipo

                                        <select
                                            value={editForm.tipo}
                                            onChange={e=>EditForm({
                                                ...editForm,
                                                tipo:e.target.value
                                            })}
                                        >

                                            {Object.entries(tipos)
                                            .map(([k,v])=>

                                                <option
                                                    key={k}
                                                    value={k}
                                                >
                                                    {v}
                                                </option>

                                            )}

                                        </select>

                                    </label>

                                </div>

                                <div className="actions">

                                    <button disabled={busy}>
                                        Salvar alteração
                                    </button>

                                    <button
                                        type="button"
                                        className="secondary"
                                        disabled={busy}
                                        onClick={cancelarAlteracao}
                                    >
                                        Cancelar
                                    </button>

                                </div>

                            </form>

                        )}

                    </React.Fragment>

                ))}

                {!vis.length&&
                    <p>Nenhum produto nesta visualização.</p>
                }

            </section>

        </main>
    );
}

createRoot(
    document.getElementById('root')
).render(<App/>);
