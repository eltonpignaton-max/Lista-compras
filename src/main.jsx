
import React,{useEffect,useState,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import * as XLSX from 'xlsx';
import './style.css';

const url=import.meta.env.VITE_SUPABASE_URL;
const key=import.meta.env.VITE_SUPABASE_ANON_KEY;
const db=url&&key?createClient(url,key):null;

const tipos={
    F:'Feira',
    G:'Gelado',
    O:'Outros'
};

const operacoes={
    INCLUSAO:'Inclusão',
    ALTERACAO:'Alteração',
    COMPRA:'Compra',
    DESMARCACAO:'Desmarcação',
    EXCLUSAO:'Exclusão'
};

const vazio={
    quantidade:'1',
    unidade:'UN',
    tipo:'F',
    descricao:''
};

const norm=s=>String(s??'')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'')
    .trim()
    .toLowerCase();

function nomeUsuario(email){

    if(!email)return 'Não registrado';

    const nome=email.split('@')[0];

    return nome.charAt(0).toUpperCase()+nome.slice(1);
}

function dataHora(data){

    if(!data)return '';

    return new Date(data).toLocaleString('pt-BR',{
        timeZone:'America/Sao_Paulo',
        day:'2-digit',
        month:'2-digit',
        year:'numeric',
        hour:'2-digit',
        minute:'2-digit'
    });
}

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

    if(
        !Number.isFinite(q)||
        q<=0||
        !p.unidade||
        !tipos[p.tipo]||
        !p.descricao
    ){
        throw Error(
            'Quantidade, unidade, tipo ou descrição inválidos'
        );
    }

    return p;
}

const moeda=v=>v==null?'Não informado':Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
function lerPreco(v){
    const t=v.trim();
    if(!t)return null;
    if(!/^\d{1,12}([,.]\d{1,2})?$/.test(t))throw Error('Informe um valor unitário válido, com até duas casas decimais.');
    return Number(t.replace(',','.'));
}
const totalCompra=x=>x.valor_unitario==null?null:Math.round((Number(x.quantidade)*Number(x.valor_unitario)+Number.EPSILON)*100)/100;

function CamposProduto({form,setForm,focus=false}){

    return (
        <>
            <label>
                Descrição

                <input
                    autoFocus={focus}
                    required
                    value={form.descricao}
                    onChange={e=>setForm({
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
                        onChange={e=>setForm({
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
                        onChange={e=>setForm({
                            ...form,
                            unidade:e.target.value
                        })}
                    />
                </label>

                <label>
                    Tipo

                    <select
                        value={form.tipo}
                        onChange={e=>setForm({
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
        </>
    );
}

function Responsavel({titulo,usuario,data,cor}){

    return (

        <div style={{
            fontSize:'11px',
            lineHeight:'1.5',
            color:cor||'#64748b',
            overflowWrap:'anywhere'
        }}>

            <strong>{titulo}: </strong>

            <span title={usuario||''}>
                {nomeUsuario(usuario)}
            </span>

            {data&&` — ${dataHora(data)}`}

        </div>
    );
}

function FormularioInclusao({
    form,setForm,salvar,cancelar,busy,erro
}){

    return (

        <form
            onSubmit={salvar}
            style={{
                border:'2px solid #15803d',
                borderRadius:'10px',
                padding:'14px',
                margin:'8px 0 12px'
            }}
        >

            <h3>Incluir produto</h3>

            {erro&&<p role="alert">{erro}</p>}

            <CamposProduto
                form={form}
                setForm={setForm}
                focus
            />

            <div className="actions">

                <button disabled={busy}>
                    Salvar produto
                </button>

                <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={cancelar}
                >
                    Cancelar
                </button>

            </div>

        </form>
    );
}

function IconePesquisa(){

    return (

        <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            aria-hidden="true"
        >
            <circle cx="10.5" cy="10.5" r="6.5"/>
            <path d="M16 16L21 21"/>
        </svg>
    );
}

function FormularioPesquisa({
    items,termo,setTermo,selecionar,cancelar
}){

    const encontrados=termo.trim()
        ?items.filter(x=>
            norm(x.descricao).includes(norm(termo))
        )
        :[];

    return (

        <div style={{
            border:'2px solid #475569',
            borderRadius:'10px',
            padding:'14px',
            margin:'8px 0 12px',
            background:'#f8fafc'
        }}>

            <h3 style={{marginTop:0}}>
                Pesquisar produto
            </h3>

            <input
                autoFocus
                type="search"
                aria-label="Pesquisar em toda a lista"
                placeholder="Digite o nome do produto..."
                value={termo}
                onChange={e=>setTermo(e.target.value)}
                onKeyDown={e=>{

                    if(e.key==='Escape')
                        cancelar();

                    if(
                        e.key==='Enter'&&
                        encontrados.length===1
                    ){
                        e.preventDefault();
                        selecionar(encontrados[0]);
                    }

                }}
            />

            {termo.trim()&&(

                <p style={{
                    fontSize:'12px',
                    color:'#64748b'
                }}>
                    {encontrados.length} produto(s) encontrado(s)
                </p>

            )}

            <div style={{
                maxHeight:'300px',
                overflowY:'auto'
            }}>

                {encontrados.map(x=>(

                    <button
                        key={x.id}
                        type="button"
                        onClick={()=>selecionar(x)}
                        style={{
                            display:'block',
                            width:'100%',
                            textAlign:'left',
                            background:'#ffffff',
                            color:'#1e293b',
                            border:'1px solid #cbd5e1',
                            borderRadius:'7px',
                            padding:'10px',
                            marginBottom:'6px'
                        }}
                    >

                        <strong>{x.descricao}</strong>

                        <div style={{
                            fontSize:'12px',
                            marginTop:'3px'
                        }}>

                            {x.quantidade} {x.unidade}
                            {' · '}{tipos[x.tipo]}

                            <span style={{
                                color:x.comprado
                                    ?'#15803d'
                                    :'#b45309'
                            }}>

                                {x.comprado
                                    ?' · Comprado'
                                    :' · Pendente'}

                            </span>

                        </div>

                        <div style={{fontSize:'11px'}}>
                            Solicitado: {nomeUsuario(x.solicitado_por)}
                        </div>

                        {x.comprado&&x.comprado_de&&(

                            <div style={{
                                fontSize:'11px',
                                color:'#15803d'
                            }}>
                                Comprado de: {x.comprado_de}
                            </div>

                        )}

                    </button>

                ))}

            </div>

            {termo.trim()&&!encontrados.length&&
                <p>Nenhum produto encontrado.</p>
            }

            <button
                type="button"
                className="secondary"
                onClick={cancelar}
                style={{marginTop:'8px'}}
            >
                Cancelar pesquisa
            </button>

        </div>
    );
}

function App(){

    const [session,S]=useState(null);
    const [ready,R]=useState(false);
    const [email,E]=useState('');
    const [senha,P]=useState('');
    const [erro,Err]=useState('');
    const [mensagem,Mensagem]=useState('');
    const [fornecedor,Fornecedor]=useState('');
    const [items,I]=useState([]);
    const [categorias,T]=useState(()=>Object.keys(tipos));
    const [status,St]=useState('pendente');
    const [busca,B]=useState('');
    const [novo,N]=useState(false);
    const [form,F]=useState(vazio);
    const [busy,U]=useState(false);
    const [compra,Compra]=useState(null);
    const [preco,Preco]=useState('');
    const [erroPreco,ErroPreco]=useState('');

    const [incluirAbaixo,IncluirAbaixo]=useState(null);
    const [destacado,Destacado]=useState(null);
    const [motivoDestaque,MotivoDestaque]=useState('');

    const [pesquisaAbaixo,PesquisaAbaixo]=useState(null);
    const [termoPesquisa,TermoPesquisa]=useState('');

    const [editando,Editando]=useState(null);
    const [editForm,EditForm]=useState(vazio);

    const [historicoAberto,HistoricoAberto]=useState(false);
    const [historico,Historico]=useState([]);
    const [buscaHist,BuscaHist]=useState('');
    const [filtroHist,FiltroHist]=useState('');
    const [paginaHist,PaginaHist]=useState(0);
    const [totalHist,TotalHist]=useState(0);
    const [carregandoHist,CarregandoHist]=useState(false);

    const file=useRef();
    const seq=useRef(0);
    const seqHist=useRef(0);
    const operacaoEmCurso=useRef(false);

    const tamanhoPagina=100;

    // FORNECEDOR INDIVIDUAL POR USUÁRIO

    useEffect(()=>{

        if(!session?.user.id){

            Fornecedor('');
            return;
        }

        try{

            const chave=
                'fornecedor_compra_'+session.user.id;

            Fornecedor(
                localStorage.getItem(chave)||''
            );

        }catch{

            Fornecedor('');

        }

    },[session?.user.id]);

    function alterarFornecedor(valor){

        Fornecedor(valor);

        if(session?.user.id){

            try{

                localStorage.setItem(
                    'fornecedor_compra_'+session.user.id,
                    valor
                );

            }catch{

                // Mantém o valor durante a sessão atual.

            }

        }
    }

    // CARREGAMENTO DOS PRODUTOS

    async function load(){

        const n=++seq.current;
        const todos=[];
        const lote=500;

        for(let inicio=0;;inicio+=lote){

            const {data,error}=await db
                .from('produtos')
                .select('*')
                .order('descricao')
                .order('id')
                .range(inicio,inicio+lote-1);

            if(n!==seq.current)return;

            if(error){

                Err(error.message);
                return;
            }

            todos.push(...(data||[]));

            if(!data||data.length<lote)
                break;
        }

        if(n===seq.current)
            I(todos);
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

                if(s==='SUBSCRIBED')
                    load();

            });

        const timer=setInterval(load,15000);

        return()=>{

            clearInterval(timer);
            db.removeChannel(c);

            ++seq.current;
            ++seqHist.current;

            Compra(null);
            I([]);
            N(false);
            F(vazio);

            IncluirAbaixo(null);
            PesquisaAbaixo(null);
            TermoPesquisa('');

            Destacado(null);
            MotivoDestaque('');

            Editando(null);
            EditForm(vazio);

            Historico([]);
            HistoricoAberto(false);

            Mensagem('');
        };

    },[session?.user.id]);

    // POSICIONAMENTO NO PRODUTO LOCALIZADO OU INCLUÍDO

    const produtoDestacadoExiste=items.some(
        x=>x.id===destacado
    );

    useEffect(()=>{

        if(!destacado||!produtoDestacadoExiste)
            return;

        const frame=requestAnimationFrame(()=>{

            const elemento=document.getElementById(
                `produto-${destacado}`
            );

            if(elemento){

                elemento.scrollIntoView({
                    behavior:'smooth',
                    block:'center'
                });

            }

        });

        const timer=setTimeout(()=>{

            Destacado(null);
            MotivoDestaque('');

        },4000);

        return()=>{

            cancelAnimationFrame(frame);
            clearTimeout(timer);

        };

    },[
        destacado,
        produtoDestacadoExiste,
        motivoDestaque
    ]);

    useEffect(()=>{

        if(!mensagem)return;

        const timer=setTimeout(()=>{

            Mensagem('');

        },8000);

        return()=>clearTimeout(timer);

    },[mensagem]);

    // CONTROLE DAS OPERAÇÕES

    async function run(fn){

        if(operacaoEmCurso.current)return;

        operacaoEmCurso.current=true;

        U(true);
        Err('');
        Mensagem('');

        try{

            await fn();

        }catch(e){

            Err(e.message||String(e));

        }finally{

            operacaoEmCurso.current=false;
            U(false);

        }
    }

    async function write(p){

        const {error}=await p;

        if(error)throw error;

        await load();
    }

    function cancelarInclusao(){

        N(false);
        IncluirAbaixo(null);
        F(vazio);
    }

    function cancelarAlteracao(){

        Editando(null);
        EditForm(vazio);
    }

    function cancelarPesquisa(){

        PesquisaAbaixo(null);
        TermoPesquisa('');
    }

    function fecharFormularios(){

        cancelarInclusao();
        cancelarAlteracao();
        cancelarPesquisa();
    }

    // PESQUISA INDIVIDUAL

    function abrirPesquisa(x){

        const jaAberta=pesquisaAbaixo===x.id;

        fecharFormularios();

        Destacado(null);
        MotivoDestaque('');

        Err('');

        if(!jaAberta){

            PesquisaAbaixo(x.id);
            TermoPesquisa('');

        }
    }

    function localizarProduto(x){

        fecharFormularios();

        T(Object.keys(tipos));
        St('todos');
        B('');

        MotivoDestaque('pesquisa');
        Destacado(x.id);
    }

    // INCLUSÃO DE PRODUTOS

    function abrirInclusao(x=null){

        fecharFormularios();

        HistoricoAberto(false);
        Err('');

        F({
            ...vazio,
            tipo:x?.tipo||(categorias.length===1?categorias[0]:'F')
        });

        if(x){

            IncluirAbaixo(x.id);

        }else{

            N(true);

        }
    }

    async function salvarInclusao(e){

        e.preventDefault();

        await run(async()=>{

            const dados=validar(form);

            const {data,error}=await db
                .from('produtos')
                .insert({
                    ...dados,
                    manual:true,
                    comprado:false
                })
                .select('id')
                .single();

            if(error)throw error;

            cancelarInclusao();

            T(Object.keys(tipos));
            St('pendente');
            B('');

            await load();

            MotivoDestaque('inclusao');
            Destacado(data.id);

        });
    }

    // ALTERAÇÃO DE PRODUTOS

    function abrirAlteracao(x){

        fecharFormularios();
        Err('');

        EditForm({
            quantidade:String(x.quantidade),
            unidade:x.unidade,
            tipo:x.tipo,
            descricao:x.descricao
        });

        Editando(x.id);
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
                throw Error(
                    'Este produto não está mais disponível.'
                );

            await load();

            cancelarAlteracao();

        });
    }

    // CONFIRMAÇÃO DE COMPRA COM FORNECEDOR

    function abrirCompra(x){
        fecharFormularios();
        Compra(x);
        Preco(x.valor_unitario==null?'':String(x.valor_unitario).replace('.',','));
        ErroPreco('');
    }

    async function marcarProduto(x,comprado){
        if(comprado){abrirCompra(x);return;}
        await run(async()=>{
            const {data,error}=await db.from('produtos')
                .update({comprado:false,comprado_de:null,valor_unitario:null})
                .eq('id',x.id).eq('comprado',true).select('id').maybeSingle();
            if(error)throw error;
            await load();
            if(!data)throw Error('O produto foi modificado por outro usuário.');
        });
    }

    async function salvarCompra(e){
        e.preventDefault();
        let valor;
        try{valor=lerPreco(preco);}catch(e){ErroPreco(e.message);return;}
        ErroPreco('');
        await run(async()=>{
            const dados=compra.comprado?{valor_unitario:valor,comprado_de:fornecedor.trim()||null}:{comprado:true,comprado_de:fornecedor.trim()||null,valor_unitario:valor};
            let consulta=db.from('produtos').update(dados).eq('id',compra.id)
                .eq('comprado',!!compra.comprado).eq('quantidade',compra.quantidade).eq('unidade',compra.unidade);
            consulta=compra.valor_unitario==null?consulta.is('valor_unitario',null):consulta.eq('valor_unitario',compra.valor_unitario);
            if(compra.comprado)consulta=compra.comprado_de==null?consulta.is('comprado_de',null):consulta.eq('comprado_de',compra.comprado_de);
            const {data,error}=await consulta.select('id').maybeSingle();
            if(error){ErroPreco(error.message);throw error;}
            await load();
            if(!data){Compra(null);throw Error('O produto foi modificado por outro usuário. Confira a lista atualizada.');}
            Compra(null);
        });
    }

    // HISTÓRICO DE MOVIMENTAÇÕES

    async function carregarHistorico(){

        const n=++seqHist.current;

        CarregandoHist(true);
        Err('');

        try{

            let consulta=db
                .from('historico_produtos')
                .select('*',{count:'exact'});

            if(filtroHist){

                consulta=consulta.eq(
                    'operacao',
                    filtroHist
                );

            }

            if(buscaHist.trim()){

                consulta=consulta.ilike(
                    'descricao',
                    `%${buscaHist.trim()}%`
                );

            }

            const inicio=paginaHist*tamanhoPagina;

            const {data,error,count}=await consulta
                .order('data_hora',{ascending:false})
                .order('id',{ascending:false})
                .range(inicio,inicio+tamanhoPagina-1);

            if(n!==seqHist.current)return;

            if(error)throw error;

            Historico(data||[]);
            TotalHist(count||0);

        }catch(e){

            if(n===seqHist.current)
                Err(e.message);

        }finally{

            if(n===seqHist.current)
                CarregandoHist(false);

        }
    }

    useEffect(()=>{

        if(session&&historicoAberto)
            carregarHistorico();

        return()=>{++seqHist.current};

    },[
        historicoAberto,
        paginaHist,
        filtroHist,
        buscaHist,
        session?.user.id
    ]);

    // EXPORTAÇÃO DE TODOS OS PRODUTOS PARA EXCEL

    async function exportarExcel(){

        await run(async()=>{

            const produtos=[];
            const lote=500;

            for(let inicio=0;;inicio+=lote){

                const {data,error}=await db
                    .from('produtos')
                    .select(
                        'quantidade,unidade,tipo,descricao,comprado,comprado_de,valor_unitario'
                    )
                    .order('descricao')
                    .order('id')
                    .range(inicio,inicio+lote-1);

                if(error)throw error;

                produtos.push(...(data||[]));

                if(!data||data.length<lote)
                    break;
            }

            if(!produtos.length){

                alert(
                    'Não existem produtos para exportar.'
                );

                return;
            }

            const linhas=produtos.map(x=>[
                Number(x.quantidade),
                x.unidade,
                x.tipo,
                x.descricao,
                x.comprado ? 'SIM' : 'NÃO',
                x.comprado ? (x.comprado_de ?? '') : '',
                x.comprado&&x.valor_unitario!=null?Number(x.valor_unitario):null,
                x.comprado?totalCompra(x):null
            ]);

            const planilha=XLSX.utils.aoa_to_sheet([

                [
                    'Quantidade',
                    'Unidade',
                    'Tipo',
                    'Descrição',
                    'Comprado',
                    'Fornecedor',
                    'Valor unitário',
                    'Valor total'
                ],

                ...linhas

            ]);

            planilha['!cols']=[
                {wch:15},
                {wch:12},
                {wch:8},
                {wch:55},
                {wch:12},
                {wch:35}, {wch:18}, {wch:18}
            ];

            for(let i=2;i<=linhas.length+1;i++){
                for(const c of ['G','H'])if(planilha[c+i])planilha[c+i].z='"R$" #,##0.00';
            }
            const resumo=XLSX.utils.aoa_to_sheet([
                ['Resumo','Valor'],
                ['Total das compras com preço',Math.round(linhas.reduce((a,l)=>a+(l[7]??0),0)*100)/100],
                ['Comprados sem preço',produtos.filter(x=>x.comprado&&x.valor_unitario==null).length]
            ]);
            resumo.B2.z='"R$" #,##0.00';
            resumo['!cols']=[{wch:35},{wch:20}];
            const arquivo=XLSX.utils.book_new();

            XLSX.utils.book_append_sheet(
                arquivo,
                planilha,
                'Lista de Compras'
            );

            XLSX.utils.book_append_sheet(arquivo,resumo,'Resumo');

            const data=new Date().toLocaleDateString(
                'pt-BR',
                {timeZone:'America/Sao_Paulo'}
            ).replace(/\//g,'-');

            XLSX.writeFile(
                arquivo,
                `Lista_de_Compras_${data}.xlsx`
            );

            Mensagem(
                `${produtos.length} produtos exportados com sucesso.`
            );

        });
    }

    // IMPORTAÇÃO SEM EXCLUIR PRODUTOS EXISTENTES

    async function importar(f){

        if(!f)return;

        await run(async()=>{

            const wb=XLSX.read(
                await f.arrayBuffer()
            );

            const rows=XLSX.utils.sheet_to_json(

                wb.Sheets[wb.SheetNames[0]],

                {
                    header:1,
                    defval:''
                }

            );

            const h=(rows.shift()||[]).map(norm);

            const cols=[
                'quantidade',
                'unidade',
                'tipo',
                'descricao'
            ];

            if(cols.some(c=>!h.includes(c))){

                throw Error(
                    'Cabeçalho obrigatório: Quantidade, Unidade, Tipo, Descrição'
                );

            }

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
                    'Limite de 1000 produtos por importação'
                );

            const confirmar=confirm(

                `Acrescentar ${data.length} produtos à lista atual?\n\n`+

                `Nenhum produto existente será apagado.\n\n`+

                `Produtos repetidos serão incluídos separadamente.\n\n`+

                `Solicitante: ${nomeUsuario(session.user.email)}`

            );

            if(!confirmar)return;

            const {error}=await db.rpc(
                'acrescentar_lista',
                {itens:data}
            );

            if(error)throw error;

            fecharFormularios();

            Destacado(null);
            MotivoDestaque('');

            HistoricoAberto(false);

            T(Object.keys(tipos));
            St('pendente');
            B('');

            await load();

            Mensagem(
                `${data.length} produtos acrescentados com sucesso.`
            );

        });

        if(file.current)
            file.current.value='';
    }

    // LIMPEZA SOMENTE DOS PRODUTOS COMPRADOS
   
    async function limparComprados(){
    
        const quantidade=items.filter(
            x=>x.comprado
        ).length;
    
        if(!quantidade){
    
            alert(
                'Não existem produtos comprados para limpar.'
            );
    
            return;
        }
    
        const confirmar=confirm(
    
            `ATENÇÃO!\n\n`+
    
            `Excluir todos os produtos comprados?\n\n`+
    
            `Comprados na lista atual: ${quantidade}\n`+
    
            `Pendentes na lista atual: ${items.length-quantidade}\n\n`+
    
            `O histórico dos produtos que não permanecerem na lista também será excluído.\n\n`+
    
            `Os produtos pendentes e seus respectivos históricos serão preservados.\n\n`+
    
            `Esta operação não poderá ser desfeita.`
    
        );
    
        if(!confirmar)return;
    
        await run(async()=>{
    
            const {data,error}=await db.rpc(
                'limpar_comprados'
            );
    
            if(error)throw error;
    
            fecharFormularios();
    
            Destacado(null);
            MotivoDestaque('');
    
            HistoricoAberto(false);
    
            T(Object.keys(tipos));
            St('pendente');
            B('');
    
            await load();
    
            Mensagem(
    
                `${data} produto(s) comprado(s) removido(s). `+
    
                `Histórico dos produtos excluídos eliminado. `+
    
                `Pendentes e seus históricos preservados.`
    
            );
    
        });
    }
    
    // TELA DE LOGIN

    if(!db){

        return (

            <main>
                Configure as variáveis do Supabase.
            </main>

        );
    }

    if(!ready)
        return <main>Carregando…</main>;

    if(!session){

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

                        P('');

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
    }

    // TOTAIS E FILTROS

    const feitos=items.filter(
        x=>x.comprado
    ).length;

    const vis=items.filter(x=>

        categorias.includes(x.tipo)&&

        (
            status==='todos'||
            !!x.comprado===(status==='comprado')
        )&&

        norm(x.descricao).includes(norm(busca))

    );

    const corDestaque=motivoDestaque==='pesquisa'
        ?'#2563eb'
        :'#16a34a';

    // TELA PRINCIPAL

    return (

        <main>

            <header>

                <h1>Lista de Compras</h1>

                <button
                    className="secondary"
                    disabled={busy}
                    onClick={()=>db.auth.signOut()}
                >
                    Sair
                </button>

            </header>

            <div style={{
                fontSize:'12px',
                color:'#64748b',
                marginBottom:'12px'
            }}>

                Usuário conectado: <strong>
                    {nomeUsuario(session.user.email)}
                </strong>

            </div>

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
                    <strong>
                        {items.length-feitos}
                    </strong>
                </div>

            </div>

            <progress
                max={items.length||1}
                value={feitos}
            />

            {erro&&<p role="alert">{erro}</p>}

            {mensagem&&(

                <div
                    role="status"
                    style={{
                        background:'#dcfce7',
                        color:'#166534',
                        border:'1px solid #86efac',
                        borderRadius:'8px',
                        padding:'12px',
                        margin:'10px 0',
                        fontWeight:'bold'
                    }}
                >
                    {mensagem}
                </div>

            )}

            {historicoAberto?(

                <section>

                    <div className="actions">

                        <button
                            type="button"
                            className="secondary"
                            onClick={()=>HistoricoAberto(false)}
                        >
                            Voltar à lista
                        </button>

                    </div>

                    <h2>Histórico de movimentações</h2>

                    <input
                        placeholder="Pesquisar produto no histórico…"
                        value={buscaHist}
                        onChange={e=>{

                            BuscaHist(e.target.value);
                            PaginaHist(0);

                        }}
                    />

                    <div className="actions">

                        <select
                            value={filtroHist}
                            onChange={e=>{

                                FiltroHist(e.target.value);
                                PaginaHist(0);

                            }}
                        >

                            <option value="">
                                Todas as operações
                            </option>

                            {Object.entries(operacoes)
                            .map(([k,v])=>

                                <option key={k} value={k}>
                                    {v}
                                </option>

                            )}

                        </select>

                        <button
                            type="button"
                            className="secondary"
                            disabled={carregandoHist}
                            onClick={carregarHistorico}
                        >
                            Atualizar
                        </button>

                    </div>

                    <p style={{fontSize:'13px'}}>
                        {totalHist} movimentações encontradas
                    </p>

                    {carregandoHist&&
                        <p>Carregando histórico…</p>
                    }

                    {!carregandoHist&&historico.map(h=>(

                        <div
                            key={h.id}
                            style={{
                                border:'1px solid #cbd5e1',
                                borderRadius:'8px',
                                padding:'12px',
                                marginBottom:'8px'
                            }}
                        >

                            <strong>{h.descricao}</strong>

                            <div style={{
                                fontSize:'13px',
                                marginTop:'4px',
                                fontWeight:'bold',
                                color:
                                    h.operacao==='COMPRA'
                                    ?'#15803d'
                                    :h.operacao==='EXCLUSAO'
                                    ?'#dc2626'
                                    :h.operacao==='ALTERACAO'
                                    ?'#2563eb'
                                    :'#64748b'
                            }}>

                                {operacoes[h.operacao]||
                                 h.operacao}

                            </div>

                            <div style={{fontSize:'12px'}}>

                                Usuário: {nomeUsuario(h.usuario)}

                            </div>

                            <div style={{
                                fontSize:'11px',
                                color:'#64748b'
                            }}>

                                {dataHora(h.data_hora)}

                            </div>

                            {(h.dados_novos ? h.dados_novos.comprado_de : h.dados_anteriores?.comprado_de)&&(

                                <div style={{
                                    fontSize:'12px',
                                    color:'#15803d',
                                    marginTop:'4px',
                                    overflowWrap:'anywhere'
                                }}>

                                    <strong>Comprado de: </strong>

                                    {h.dados_novos ? h.dados_novos.comprado_de : h.dados_anteriores?.comprado_de}

                                </div>

                            )}

                            {h.operacao!=='ALTERACAO'&&(h.dados_novos?.valor_unitario!=null||h.dados_anteriores?.valor_unitario!=null)&&(
                                <div style={{fontSize:'12px'}}>Valor unitário: {moeda(h.dados_novos?.valor_unitario??h.dados_anteriores?.valor_unitario)}</div>
                            )}
                            {h.operacao==='ALTERACAO'&&(

                                <div style={{
                                    fontSize:'12px',
                                    marginTop:'8px',
                                    paddingTop:'6px',
                                    borderTop:'1px solid #cbd5e1'
                                }}>

                                    {[
                                        ['descricao','Descrição'],
                                        ['quantidade','Quantidade'],
                                        ['unidade','Unidade'],
                                        ['tipo','Categoria'],
                                        ['valor_unitario','Valor unitário'],
                                        ['comprado_de','Fornecedor']
                                    ].map(([campo,titulo])=>{

                                        const antes=
                                            h.dados_anteriores?.[campo];

                                        const depois=
                                            h.dados_novos?.[campo];

                                        if(antes===depois)
                                            return null;

                                        return (

                                            <div key={campo}>

                                                <b>{titulo}: </b>

                                                {campo==='tipo'
                                                    ?tipos[antes]||antes
                                                    :campo==='valor_unitario'?moeda(antes):String(antes??'')}

                                                {' → '}

                                                {campo==='tipo'
                                                    ?tipos[depois]||depois
                                                    :campo==='valor_unitario'?moeda(depois):String(depois??'')}

                                            </div>
                                        );
                                    })}

                                </div>

                            )}

                        </div>

                    ))}

                    {!carregandoHist&&!historico.length&&
                        <p>Nenhuma movimentação encontrada.</p>
                    }

                    <div className="actions">

                        <button
                            className="secondary"
                            disabled={
                                paginaHist===0||
                                carregandoHist
                            }
                            onClick={()=>PaginaHist(p=>p-1)}
                        >
                            Anterior
                        </button>

                        <span style={{fontSize:'12px'}}>

                            Página {paginaHist+1} de {

                                Math.max(
                                    1,
                                    Math.ceil(
                                        totalHist/tamanhoPagina
                                    )
                                )

                            }

                        </span>

                        <button
                            className="secondary"
                            disabled={
                                (paginaHist+1)*tamanhoPagina
                                >=totalHist||
                                carregandoHist
                            }
                            onClick={()=>PaginaHist(p=>p+1)}
                        >
                            Próxima
                        </button>

                    </div>

                </section>

            ):(

                <>

                    <input
                        aria-label="Pesquisar"
                        placeholder="Pesquisar produto…"
                        value={busca}
                        onChange={e=>{

                            fecharFormularios();
                            B(e.target.value);

                        }}
                    />

                    <nav>

                        {[['','Todos'],...Object.entries(tipos)]
                        .map(([k,v])=>

                            <button
                                key={k}
                                aria-pressed={k===''?categorias.length===Object.keys(tipos).length:categorias.includes(k)}
                                className={
                                    (k===''?categorias.length===Object.keys(tipos).length:categorias.includes(k))?'':'secondary'
                                }
                                onClick={()=>{

                                    fecharFormularios();
                                    T(atuais=>k===''
                                        ?Object.keys(tipos)
                                        :atuais.includes(k)
                                            ?atuais.filter(c=>c!==k)
                                            :[...atuais,k]);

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
                                className={
                                    status===k?'':'secondary'
                                }
                                onClick={()=>{

                                    fecharFormularios();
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
                                    id={`produto-${x.id}`}
                                    className={`${x.tipo} ${x.comprado?'done':''}`}
                                    style={{
                                        display:'block',

                                        outline:destacado===x.id
                                            ?`3px solid ${corDestaque}`
                                            :undefined,

                                        background:destacado===x.id
                                            ?motivoDestaque==='pesquisa'
                                                ?'#dbeafe'
                                                :'#dcfce7'
                                            :undefined,

                                        transition:'background 0.3s'
                                    }}
                                >

                                    <div style={{
                                        display:'flex',
                                        alignItems:'center',
                                        gap:'6px',
                                        flexWrap:'wrap'
                                    }}>

                                        <div
                                            className="product"
                                            style={{
                                                display:'flex',
                                                alignItems:'center',
                                                gap:'8px',
                                                flex:'1 1 100px',
                                                minWidth:0,
                                                cursor:'default'
                                            }}
                                        >

                                            <input
                                                type="checkbox"
                                                aria-label={`Marcar ${x.descricao} como comprado`}
                                                checked={!!x.comprado}
                                                disabled={
                                                    busy||
                                                    editando===x.id||
                                                    incluirAbaixo===x.id||
                                                    pesquisaAbaixo===x.id
                                                }
                                                style={{
                                                    width:'24px',
                                                    height:'24px',
                                                    minWidth:'24px',
                                                    flex:'0 0 24px',
                                                    margin:0,
                                                    cursor:'pointer'
                                                }}
                                                onClick={e=>
                                                    e.stopPropagation()
                                                }
                                                onChange={e=>
                                                    marcarProduto(
                                                        x,
                                                        e.target.checked
                                                    )
                                                }
                                            />

                                            <span style={{
                                                cursor:'default',
                                                minWidth:0,
                                                overflowWrap:'anywhere'
                                            }}>

                                                <b>{x.descricao}</b>

                                                <small>

                                                    {x.quantidade}
                                                    {' '}{x.unidade}
                                                    {' · '}{tipos[x.tipo]}

                                                </small>

                                            </span>

                                        </div>

                                        <div style={{
                                            display:'flex',
                                            gap:'5px',
                                            flexShrink:0,
                                            marginLeft:'auto'
                                        }}>

                                            <button
                                                type="button"
                                                disabled={busy}
                                                title="Pesquisar produto"
                                                aria-label={`Pesquisar a partir de ${x.descricao}`}
                                                style={{
                                                    background:'#475569',
                                                    color:'#fff',
                                                    padding:'7px',
                                                    minWidth:'34px',
                                                    display:'flex',
                                                    alignItems:'center',
                                                    justifyContent:'center'
                                                }}
                                                onClick={()=>
                                                    abrirPesquisa(x)
                                                }
                                            >

                                                <IconePesquisa/>

                                            </button>

                                            <button
                                                type="button"
                                                disabled={busy}
                                                title="Incluir produto"
                                                aria-label={`Incluir produto abaixo de ${x.descricao}`}
                                                style={{
                                                    background:'#15803d',
                                                    color:'#fff',
                                                    padding:'6px 10px',
                                                    fontSize:'20px',
                                                    lineHeight:'1',
                                                    minWidth:'34px'
                                                }}
                                                onClick={()=>{

                                                    if(incluirAbaixo===x.id)
                                                        cancelarInclusao();
                                                    else
                                                        abrirInclusao(x);

                                                }}
                                            >
                                                +
                                            </button>

                                            <button
                                                type="button"
                                                disabled={busy}
                                                aria-label={`Alterar ${x.descricao}`}
                                                style={{
                                                    background:'#2563eb',
                                                    color:'#fff',
                                                    padding:'8px'
                                                }}
                                                onClick={()=>
                                                    abrirAlteracao(x)
                                                }
                                            >
                                                Alterar
                                            </button>

                                            <button
                                                type="button"
                                                className="delete"
                                                disabled={busy}
                                                aria-label={`Excluir ${x.descricao}`}
                                                style={{
                                                    padding:'8px'
                                                }}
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

                                                            if(incluirAbaixo===x.id)
                                                                cancelarInclusao();

                                                            if(pesquisaAbaixo===x.id)
                                                                cancelarPesquisa();

                                                        });

                                                    }

                                                }}
                                            >
                                                Excluir
                                            </button>

                                        </div>

                                    </div>

                                    <div style={{
                                        marginTop:'8px',
                                        paddingTop:'6px',
                                        borderTop:'1px solid #cbd5e1',
                                        paddingLeft:'32px',
                                        textDecoration:'none'
                                    }}>

                                        <Responsavel
                                            titulo="Solicitado"
                                            usuario={x.solicitado_por}
                                            data={x.solicitado_em}
                                        />

                                        {x.alterado_por&&(

                                            <Responsavel
                                                titulo="Alterado"
                                                usuario={x.alterado_por}
                                                data={x.alterado_em}
                                                cor="#2563eb"
                                            />

                                        )}

                                        {x.comprado&&(

                                            <Responsavel
                                                titulo="Comprado"
                                                usuario={x.comprado_por}
                                                data={x.comprado_em}
                                                cor="#15803d"
                                            />

                                        )}

                                        {/* FORNECEDOR DA COMPRA */}

                                        {x.comprado&&x.comprado_de&&(

                                            <div style={{
                                                fontSize:'11px',
                                                lineHeight:'1.5',
                                                color:'#15803d',
                                                overflowWrap:'anywhere'
                                            }}>

                                                <strong>
                                                    Comprado de:
                                                </strong>

                                                {' '}{x.comprado_de}

                                            </div>

                                        )}

                                        {x.comprado&&(
                                            <div style={{fontSize:'12px',color:'#15803d',marginTop:4}}>
                                                Valor unitário: {moeda(x.valor_unitario)} · Total: {moeda(totalCompra(x))}
                                                <button type="button" className="secondary" disabled={busy} style={{marginLeft:6,padding:'4px 8px'}} onClick={()=>abrirCompra(x)}>Alterar preço</button>
                                            </div>
                                        )}
                                        {destacado===x.id&&(

                                            <div style={{
                                                color:corDestaque,
                                                fontSize:'12px',
                                                fontWeight:'bold',
                                                marginTop:'4px'
                                            }}>

                                                {motivoDestaque==='pesquisa'
                                                    ?'Produto localizado'
                                                    :'✓ Produto incluído com sucesso'}

                                            </div>

                                        )}

                                    </div>

                                </article>

                                {pesquisaAbaixo===x.id&&(

                                    <FormularioPesquisa
                                        items={items}
                                        termo={termoPesquisa}
                                        setTermo={TermoPesquisa}
                                        selecionar={localizarProduto}
                                        cancelar={cancelarPesquisa}
                                    />

                                )}

                                {incluirAbaixo===x.id&&(

                                    <FormularioInclusao
                                        form={form}
                                        setForm={F}
                                        salvar={salvarInclusao}
                                        cancelar={cancelarInclusao}
                                        busy={busy}
                                        erro={erro}
                                    />

                                )}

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

                                        <CamposProduto
                                            form={editForm}
                                            setForm={EditForm}
                                            focus
                                        />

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

                            <p>
                                Nenhum produto nesta visualização.
                            </p>

                        }

                    </section>

                </>

            )}

            {compra&&(
                <div style={{position:'fixed',inset:0,zIndex:9999,background:'rgba(0,0,0,.55)',display:'flex',alignItems:'center',justifyContent:'center',padding:16}}>
                    <form role="dialog" aria-modal="true" aria-label="Valor da compra" onSubmit={salvarCompra} style={{background:'#fff',color:'#1e293b',padding:20,borderRadius:12,width:'100%',maxWidth:420,maxHeight:'90vh',overflowY:'auto'}}>
                        <h3>{compra.comprado?'Alterar preço':'Confirmar compra'}</h3>
                        <strong>{compra.descricao}</strong>
                        <p>{compra.quantidade} {compra.unidade}</p>
                        <label>Valor unitário (R$)<input autoFocus inputMode="decimal" placeholder="Opcional" value={preco} disabled={busy} onChange={e=>Preco(e.target.value)}/></label>
                        <p>Valor total: <strong>{/^\d{1,12}([,.]\d{1,2})?$/.test(preco.trim())?moeda(totalCompra({...compra,valor_unitario:Number(preco.replace(',','.'))})):'—'}</strong></p>
                        <p>Fornecedor: {fornecedor.trim()||'Não informado'}</p>
                        {erroPreco&&<p role="alert">{erroPreco}</p>}
                        <div className="actions"><button disabled={busy}>{compra.comprado?'Salvar preço':'Confirmar compra'}</button><button type="button" className="secondary" disabled={busy} onClick={()=>Compra(null)}>Cancelar</button></div>
                    </form>
                </div>
            )}
            {/* OPERAÇÕES GERAIS NO FINAL DA PÁGINA */}

            <footer style={{
                marginTop:'24px',
                padding:'16px 0',
                borderTop:'2px solid #cbd5e1'
            }}>

                <h3 style={{
                    margin:'0 0 12px',
                    color:'#475569'
                }}>
                    Operações gerais
                </h3>

                {/* CAMPO COMPRANDO DE */}

                <div style={{
                    border:'1px solid #cbd5e1',
                    borderRadius:'8px',
                    padding:'12px',
                    marginBottom:'12px',
                    background:fornecedor.trim()
                        ?'#f0fdf4'
                        :'transparent'
                }}>

                    <label
                        htmlFor="fornecedor-compra"
                        style={{
                            fontWeight:'bold',
                            color:'#15803d'
                        }}
                    >
                        Comprando de:
                    </label>

                    <div style={{
                        display:'flex',
                        alignItems:'center',
                        gap:'8px'
                    }}>

                        <input
                            id="fornecedor-compra"
                            type="text"
                            placeholder="Nome do fornecedor (opcional)"
                            value={fornecedor}
                            disabled={busy}
                            onChange={e=>
                                alterarFornecedor(e.target.value)
                            }
                            style={{
                                flex:1,
                                minWidth:0,
                                margin:0
                            }}
                        />

                        <button
                            type="button"
                            className="secondary"
                            disabled={busy}
                            onClick={()=>
                                alterarFornecedor('')
                            }
                        >
                            Limpar
                        </button>

                    </div>

                    <small style={{
                        display:'block',
                        color:'#64748b',
                        marginTop:'6px'
                    }}>

                        {fornecedor.trim()

                            ?`As próximas compras serão registradas com o fornecedor: ${fornecedor.trim()}`

                            :'As próximas compras serão registradas sem fornecedor.'

                        }

                    </small>

                </div>

                <input
                    hidden
                    ref={file}
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={e=>
                        importar(e.target.files[0])
                    }
                />

                <div style={{
                    display:'grid',
                    gridTemplateColumns:'repeat(2,minmax(0,1fr))',
                    gap:'10px'
                }}>

                    {/* IMPORTAR EXCEL */}

                    <button
                        type="button"
                        disabled={busy}
                        style={{
                            background:'#2563eb',
                            color:'#fff',
                            padding:'12px'
                        }}
                        onClick={()=>file.current.click()}
                    >
                        Importar Excel
                    </button>

                    {/* EXPORTAR EXCEL */}

                    <button
                        type="button"
                        disabled={busy}
                        style={{
                            background:'#15803d',
                            color:'#fff',
                            padding:'12px'
                        }}
                        onClick={exportarExcel}
                    >
                        Exportar Excel
                    </button>

                    {/* INCLUIR PRODUTO */}

                    <button
                        type="button"
                        disabled={busy}
                        style={{
                            background:'#15803d',
                            color:'#fff',
                            padding:'12px'
                        }}
                        onClick={()=>{

                            if(novo)
                                cancelarInclusao();
                            else
                                abrirInclusao();

                        }}
                    >
                        + Incluir produto
                    </button>

                    {/* HISTÓRICO */}

                    <button
                        type="button"
                        disabled={busy}
                        style={{
                            background:'#475569',
                            color:'#fff',
                            padding:'12px'
                        }}
                        onClick={()=>{

                            fecharFormularios();

                            PaginaHist(0);

                            HistoricoAberto(!historicoAberto);

                            window.scrollTo({
                                top:0,
                                behavior:'smooth'
                            });

                        }}
                    >

                        {historicoAberto
                            ?'Voltar à lista'
                            :'Histórico'}

                    </button>

                    {/* LIMPAR SOMENTE COMPRADOS */}

                    <button
                        type="button"
                        disabled={busy||feitos===0}
                        style={{
                            gridColumn:'1 / -1',
                            background:'#dc2626',
                            color:'#fff',
                            padding:'12px',
                            opacity:feitos===0?0.5:1
                        }}
                        onClick={limparComprados}
                    >

                        Limpar comprados ({feitos})

                    </button>

                </div>

                {novo&&(

                    <FormularioInclusao
                        form={form}
                        setForm={F}
                        salvar={salvarInclusao}
                        cancelar={cancelarInclusao}
                        busy={busy}
                        erro={erro}
                    />

                )}

                {mensagem&&(

                    <p
                        role="status"
                        style={{
                            color:'#15803d',
                            fontWeight:'bold',
                            fontSize:'13px'
                        }}
                    >
                        {mensagem}
                    </p>

                )}

                {erro&&(

                    <p
                        role="alert"
                        style={{color:'#dc2626'}}
                    >
                        {erro}
                    </p>

                )}

            </footer>

        </main>
    );
}

createRoot(
    document.getElementById('root')
).render(<App/>);
