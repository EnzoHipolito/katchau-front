// ============================================================
// Comunicacao com a API + sessao + carrinho
// ============================================================

class ApiError extends Error {
    constructor(message, status){
        super(message)
        this.status = status
    }
}

const Auth = {
    CHAVE: 'katchau_token',

    getToken(){
        try { return localStorage.getItem(this.CHAVE) } catch { return null }
    },
    setToken(token){
        localStorage.setItem(this.CHAVE, token)
    },
    sair(){
        try { localStorage.removeItem(this.CHAVE) } catch {}
    },
    // Le os dados do usuario gravados no proprio token (id, nome, email, perfil)
    usuario(){
        const token = this.getToken()
        if(!token) return null
        try{
            const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
            const json = decodeURIComponent(atob(base64).split('').map(c =>
                '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''))
            const dados = JSON.parse(json)
            if(dados.exp && dados.exp * 1000 < Date.now()){
                this.sair()
                return null
            }
            return dados
        }catch{
            this.sair()
            return null
        }
    },
    logado(){ return Boolean(this.usuario()) },
    admin(){ return this.usuario()?.perfil === 'ADMIN' }
}

async function api(caminho, {metodo = 'GET', corpo, auth = false} = {}){
    const headers = {}
    if(corpo !== undefined) headers['Content-Type'] = 'application/json'
    const token = Auth.getToken()
    if(token && auth) headers.Authorization = `Bearer ${token}`

    let resposta
    try{
        resposta = await fetch(API_URL + caminho, {
            method: metodo,
            headers,
            body: corpo !== undefined ? JSON.stringify(corpo) : undefined
        })
    }catch{
        throw new ApiError('Não foi possível conectar ao servidor. Verifique se o backend está rodando.', 0)
    }

    let dados = {}
    try { dados = await resposta.json() } catch {}

    if(!resposta.ok){
        if(resposta.status === 401 && auth){
            Auth.sair()
        }
        throw new ApiError(dados.message || `Erro ${resposta.status}`, resposta.status)
    }
    return dados
}

// ---------------- Carrinho (salvo no navegador) ----------------
const Carrinho = {
    CHAVE: 'katchau_carrinho',

    itens(){
        try{
            const itens = JSON.parse(localStorage.getItem(this.CHAVE) || '[]')
            return Array.isArray(itens) ? itens : []
        }catch{ return [] }
    },
    salvar(itens){
        try { localStorage.setItem(this.CHAVE, JSON.stringify(itens)) } catch {}
        document.dispatchEvent(new CustomEvent('carrinho:alterado'))
    },
    adicionar(produtoId, quantidade = 1){
        const itens = this.itens()
        const item = itens.find(i => i.produto_id === produtoId)
        if(item) item.quantidade += quantidade
        else itens.push({produto_id: produtoId, quantidade})
        this.salvar(itens)
    },
    definir(produtoId, quantidade){
        const itens = this.itens()
            .map(i => i.produto_id === produtoId ? {...i, quantidade} : i)
            .filter(i => i.quantidade > 0)
        this.salvar(itens)
    },
    remover(produtoId){
        this.salvar(this.itens().filter(i => i.produto_id !== produtoId))
    },
    limpar(){ this.salvar([]) },
    quantidadeTotal(){
        return this.itens().reduce((soma, i) => soma + i.quantidade, 0)
    }
}

// ---------------- Formatadores ----------------
const Formato = {
    moeda(valor){
        return Number(valor || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})
    },
    data(valor){
        if(!valor) return '-'
        return new Date(valor).toLocaleDateString('pt-BR')
    },
    dataHora(valor){
        if(!valor) return '-'
        return new Date(valor).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'})
    },
    // Datas DATEONLY ("2025-01-31") sem conversao de fuso
    dataSimples(valor){
        if(!valor) return '-'
        const [a, m, d] = String(valor).slice(0, 10).split('-')
        return `${d}/${m}/${a}`
    },
    cep(valor){
        const v = String(valor || '').replace(/\D/g, '')
        return v.length === 8 ? `${v.slice(0, 5)}-${v.slice(5)}` : v
    },
    codigoPedido(codigo){
        // PED-<uuid> -> mostra um trecho curto e legivel
        return codigo ? codigo.replace('PED-', '').slice(0, 8).toUpperCase() : ''
    }
}

const STATUS_PEDIDO = {
    PENDENTE: 'Pendente',
    CONFIRMADO: 'Confirmado',
    CONCLUIDO: 'Concluído',
    CANCELADO: 'Cancelado'
}
const STATUS_ENTREGA = {
    PREPARANDO: 'Preparando',
    ENVIADO: 'Enviado',
    EM_TRANSITO: 'Em trânsito',
    ENTREGUE: 'Entregue',
    CANCELADO: 'Cancelado'
}
