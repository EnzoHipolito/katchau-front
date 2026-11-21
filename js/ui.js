// ============================================================
// Componentes de interface compartilhados
// ============================================================

function esc(valor){
    return String(valor ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c])
}

function $(seletor, raiz = document){ return raiz.querySelector(seletor) }
function $$(seletor, raiz = document){ return [...raiz.querySelectorAll(seletor)] }

function parametro(nome){
    return new URLSearchParams(location.search).get(nome)
}

const reduzMovimento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// ---------------- Toast ----------------
function toast(mensagem, tipo = 'info'){
    let caixa = $('.toasts')
    if(!caixa){
        caixa = document.createElement('div')
        caixa.className = 'toasts'
        caixa.setAttribute('role', 'status')
        caixa.setAttribute('aria-live', 'polite')
        document.body.appendChild(caixa)
    }
    const icones = {sucesso: 'fa-circle-check', erro: 'fa-circle-exclamation', info: 'fa-circle-info'}
    const el = document.createElement('div')
    el.className = `toast ${tipo}`
    el.innerHTML = `<i class="fa-solid ${icones[tipo] || icones.info}"></i><span>${esc(mensagem)}</span>`
    caixa.appendChild(el)
    setTimeout(() => {
        el.classList.add('saindo')
        el.addEventListener('animationend', () => el.remove(), {once: true})
        setTimeout(() => el.remove(), 400)
    }, 4000)
}

// ---------------- Modal ----------------
function abrirModal({titulo, conteudo, rodape = '', largo = false, aoAbrir}){
    const fundo = document.createElement('div')
    fundo.className = 'modal-fundo'
    fundo.innerHTML = `
        <div class="modal ${largo ? 'largo' : ''}" role="dialog" aria-modal="true">
            <div class="modal-cabecalho">
                <h3>${titulo}</h3>
                <button type="button" data-fechar aria-label="Fechar"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="modal-corpo">${conteudo}</div>
            ${rodape ? `<div class="modal-rodape">${rodape}</div>` : ''}
        </div>`
    const fechar = () => { fundo.remove(); document.removeEventListener('keydown', esc_) }
    const esc_ = (e) => { if(e.key === 'Escape') fechar() }
    fundo.addEventListener('click', (e) => {
        if(e.target === fundo || e.target.closest('[data-fechar]')) fechar()
    })
    document.addEventListener('keydown', esc_)
    document.body.appendChild(fundo)
    const modal = $('.modal', fundo)
    modal.fechar = fechar
    if(aoAbrir) aoAbrir(modal)
    return modal
}

function confirmar(mensagem, {titulo = 'Confirmar', textoBotao = 'Confirmar', perigo = false} = {}){
    return new Promise((resolve) => {
        let respondeu = false
        const modal = abrirModal({
            titulo,
            conteudo: `<p>${mensagem}</p>`,
            rodape: `
                <button class="btn btn-contorno" data-fechar>Voltar</button>
                <button class="btn ${perigo ? 'btn-perigo' : 'btn-primario'}" data-ok>${textoBotao}</button>`
        })
        $('[data-ok]', modal).addEventListener('click', () => {
            respondeu = true
            modal.fechar()
            resolve(true)
        })
        const observador = new MutationObserver(() => {
            if(!document.body.contains(modal)){
                observador.disconnect()
                if(!respondeu) resolve(false)
            }
        })
        observador.observe(document.body, {childList: true})
    })
}

// Desabilita um botao com spinner enquanto a acao roda
async function comCarregamento(botao, acao){
    const original = botao.innerHTML
    const largura = botao.offsetWidth
    botao.disabled = true
    botao.style.minWidth = largura + 'px' // evita o botao "pular" de tamanho
    botao.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Aguarde...'
    try { return await acao() }
    finally {
        botao.disabled = false
        botao.innerHTML = original
        botao.style.minWidth = ''
    }
}

function carregandoHTML(){ return '<div class="carregando"><div class="spinner"></div></div>' }

function vazioHTML({icone = 'fa-box-open', titulo, texto = '', botao = ''}){
    return `<div class="vazio"><i class="fa-solid ${icone}"></i><h3>${titulo}</h3><p>${texto}</p>${botao}</div>`
}

// ---------------- Produtos ----------------
function iconeCategoria(nome = ''){
    const n = nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    const mapa = [
        [['video', 'gpu', 'grafica'], 'fa-display'],
        [['processador', 'cpu'], 'fa-microchip'],
        [['memoria', 'ram'], 'fa-memory'],
        [['ssd', 'hd', 'armazenamento', 'disco', 'nvme'], 'fa-hard-drive'],
        [['placa-mae', 'placas-mae', 'placa mae', 'placas mae', 'motherboard'], 'fa-server'],
        [['fonte'], 'fa-plug'],
        [['gabinete'], 'fa-computer'],
        [['cooler', 'refrigeracao', 'water', 'ventoinha', 'fan'], 'fa-fan'],
        [['monitor', 'tela'], 'fa-tv'],
        [['teclado'], 'fa-keyboard'],
        [['mouse'], 'fa-computer-mouse'],
        [['headset', 'fone', 'audio', 'som', 'caixa'], 'fa-headphones'],
        [['notebook', 'laptop'], 'fa-laptop'],
        [['cadeira'], 'fa-chair'],
        [['rede', 'roteador', 'wifi', 'wi-fi'], 'fa-wifi'],
        [['console', 'game', 'controle', 'joystick'], 'fa-gamepad'],
        [['webcam', 'camera'], 'fa-camera'],
        [['microfone'], 'fa-microphone'],
        [['computador', 'pc', 'desktop'], 'fa-desktop'],
        [['impressora'], 'fa-print'],
        [['cabo', 'adaptador'], 'fa-ethernet']
    ]
    for(const [chaves, icone] of mapa){
        if(chaves.some(c => n.includes(c))) return icone
    }
    return 'fa-box'
}

function imagemPrincipal(produto){
    return produto.imagens?.[0]?.url || null
}

function imagemHTML(url, alt = ''){
    if(!url) return '<div class="sem-imagem"><i class="fa-regular fa-image"></i></div>'
    return `<img src="${esc(url)}" alt="${esc(alt)}" loading="lazy" draggable="false"
        onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'sem-imagem',innerHTML:'<i class=\\'fa-regular fa-image\\'></i>'}))">`
}

function quantidadeEstoque(produto){
    return produto.estoque ? Number(produto.estoque.quantidade) : 0
}

function etiquetaEstoque(produto){
    const qtd = quantidadeEstoque(produto)
    const minimo = produto.estoque ? Number(produto.estoque.quantidade_minima) : 0
    if(qtd <= 0) return '<span class="etiqueta etiqueta-esgotado">Esgotado</span>'
    if(qtd <= Math.max(minimo, 5)) return `<span class="etiqueta etiqueta-ultimas">Restam ${qtd} un.</span>`
    return '<span class="etiqueta etiqueta-disponivel"><i class="fa-solid fa-check"></i> Em estoque</span>'
}

function estrelasHTML(nota){
    let html = '<span class="estrelas" aria-label="Nota ' + nota + ' de 5">'
    for(let i = 1; i <= 5; i++){
        if(nota >= i) html += '<i class="fa-solid fa-star"></i>'
        else if(nota >= i - 0.5) html += '<i class="fa-solid fa-star-half-stroke"></i>'
        else html += '<i class="fa-solid fa-star vazia"></i>'
    }
    return html + '</span>'
}

function cardProdutoHTML(produto){
    const esgotado = quantidadeEstoque(produto) <= 0
    return `
    <article class="produto-card">
        <a href="produto.html?id=${produto.id}" class="img" tabindex="-1" aria-hidden="true">
            ${imagemHTML(imagemPrincipal(produto), produto.nome)}
        </a>
        <div class="info">
            <span class="cat">${esc(produto.categoria?.nome || '')}</span>
            <a href="produto.html?id=${produto.id}"><h3>${esc(produto.nome)}</h3></a>
            <span class="preco-rotulo">${esgotado ? 'Último preço' : 'À vista'}</span>
            <div class="preco">${Formato.moeda(produto.preco)}</div>
            <div class="estoque-info">${etiquetaEstoque(produto)}</div>
            <button class="btn ${esgotado ? 'btn-contorno' : 'btn-primario'}" data-comprar="${produto.id}" ${esgotado ? 'disabled' : ''}>
                ${esgotado ? 'Indisponível' : '<i class="fa-solid fa-cart-shopping"></i> Comprar'}
            </button>
        </div>
    </article>`
}

// Liga os botoes "Comprar" de uma lista de cards
function ligarBotoesComprar(raiz, produtos){
    raiz.addEventListener('click', (e) => {
        const botao = e.target.closest('[data-comprar]')
        if(!botao) return
        const id = Number(botao.dataset.comprar)
        const produto = produtos.find(p => p.id === id)
        if(!adicionarAoCarrinho(produto, 1)) return
        toast('Produto adicionado ao carrinho!', 'sucesso')
    })
}

function adicionarAoCarrinho(produto, quantidade){
    const disponivel = quantidadeEstoque(produto)
    const noCarrinho = Carrinho.itens().find(i => i.produto_id === produto.id)?.quantidade || 0
    if(noCarrinho + quantidade > disponivel){
        toast(`Estoque insuficiente. Disponível: ${disponivel} un.`, 'erro')
        return false
    }
    Carrinho.adicionar(produto.id, quantidade)
    return true
}

// Vitrine horizontal com setas (rolagem nativa com scroll-snap)
function ligarVitrine(vitrine){
    const trilho = $('.grade-produtos', vitrine)
    const anterior = $('.vitrine-seta.anterior', vitrine)
    const proxima = $('.vitrine-seta.proxima', vitrine)
    if(!trilho || !anterior || !proxima) return
    const atualizar = () => {
        const max = trilho.scrollWidth - trilho.clientWidth
        anterior.disabled = trilho.scrollLeft <= 2
        proxima.disabled = trilho.scrollLeft >= max - 2
    }
    const passo = () => trilho.clientWidth * 0.8
    anterior.addEventListener('click', () => trilho.scrollBy({left: -passo()}))
    proxima.addEventListener('click', () => trilho.scrollBy({left: passo()}))
    trilho.addEventListener('scroll', atualizar, {passive: true})
    window.addEventListener('resize', atualizar)
    atualizar()
}

function vitrineHTML({id, titulo, icone, link, linkTexto = 'Ver todos'}){
    return `
    <section class="secao" ${id ? `id="secao-${id}"` : ''}>
        <div class="secao-titulo">
            <h2>${icone ? `<i class="fa-solid ${icone}"></i>` : ''}${esc(titulo)}</h2>
            ${link ? `<a href="${link}">${linkTexto}<i class="fa-solid fa-chevron-right"></i></a>` : ''}
        </div>
        <div class="vitrine">
            <button class="vitrine-seta anterior" type="button" aria-label="Anteriores"><i class="fa-solid fa-chevron-left"></i></button>
            <div class="grade-produtos" ${id ? `id="${id}"` : ''}></div>
            <button class="vitrine-seta proxima" type="button" aria-label="Próximos"><i class="fa-solid fa-chevron-right"></i></button>
        </div>
    </section>`
}

// ---------------- Layout (header/footer) ----------------
// Quando tiver o logo, troque o conteudo abaixo por: <img src="img/logo.svg" alt="Katchau">
function logoHTML(){
    return `<span class="logo-icone"><i class="fa-solid fa-bolt"></i></span><span>Katchau</span>`
}

async function montarLayout({paginaAtiva = ''} = {}){
    const usuario = Auth.usuario()
    const header = document.getElementById('header')
    if(header){
        header.outerHTML = `
        <div class="topbar">
            <div class="container">
                <span class="topbar-links">
                    <a href="${usuario ? 'conta.html' : 'login.html?voltar=conta.html'}">Meus pedidos</a>
                    <a href="produtos.html?ordem=recentes">Lançamentos</a>
                    <a href="produtos.html?ordem=menor">Menores preços</a>
                </span>
            </div>
        </div>
        <header class="header">
            <div class="container">
                <a href="index.html" class="logo" aria-label="Katchau - página inicial">${logoHTML()}</a>
                <div class="departamentos" data-departamentos>
                    <button class="btn-departamentos" type="button" aria-expanded="false" aria-haspopup="true">
                        <i class="fa-solid fa-bars"></i><span>Departamentos</span>
                    </button>
                    <div class="painel-departamentos" role="menu">
                        <h4>Categorias</h4>
                        <div data-lista-departamentos><div class="carregando" style="padding:20px"><div class="spinner"></div></div></div>
                    </div>
                </div>
                <form class="busca" action="produtos.html" role="search">
                    <input type="search" name="busca" placeholder="Busque por placa de vídeo, SSD, teclado..." value="${esc(parametro('busca') || '')}" aria-label="Buscar produtos">
                    <button type="submit" aria-label="Buscar"><i class="fa-solid fa-magnifying-glass"></i></button>
                </form>
                <div class="header-acoes">
                    ${usuario ? `
                    <div class="menu-usuario">
                        <button class="header-acao" type="button" data-menu-usuario aria-haspopup="true" aria-expanded="false">
                            <i class="fa-regular fa-circle-user"></i>
                            <span class="rotulo"><small>Olá, ${esc(usuario.nome.split(' ')[0])}</small><strong>Minha conta <i class="fa-solid fa-chevron-down" style="font-size:.6rem;margin-left:2px"></i></strong></span>
                        </button>
                        <div class="dropdown" role="menu">
                            <a href="conta.html"><i class="fa-solid fa-box"></i> Meus pedidos</a>
                            <a href="conta.html#enderecos"><i class="fa-solid fa-location-dot"></i> Meus endereços</a>
                            <a href="conta.html#dados"><i class="fa-regular fa-id-card"></i> Meus dados</a>
                            ${usuario.perfil === 'ADMIN' ? '<hr><a href="admin/index.html"><i class="fa-solid fa-gauge-high"></i> Painel admin</a>' : ''}
                            <hr>
                            <button data-sair><i class="fa-solid fa-right-from-bracket"></i> Sair</button>
                        </div>
                    </div>` : `
                    <a href="login.html" class="header-acao">
                        <i class="fa-regular fa-circle-user"></i>
                        <span class="rotulo"><small>Bem-vindo(a)</small><strong>Entre ou cadastre-se</strong></span>
                    </a>`}
                    <a href="carrinho.html" class="header-acao" aria-label="Carrinho">
                        <i class="fa-solid fa-cart-shopping"></i>
                        <span class="contador" data-contador>0</span>
                        <span class="rotulo"><small>Meu</small><strong>Carrinho</strong></span>
                    </a>
                </div>
            </div>
        </header>
        <nav class="nav-categorias" aria-label="Categorias">
            <div class="container" data-nav-categorias>
                <a href="produtos.html" class="todos ${paginaAtiva === 'produtos' && !parametro('categoria') ? 'ativo' : ''}"><i class="fa-solid fa-store"></i>Todos os produtos</a>
            </div>
        </nav>`
    }

    const footer = document.getElementById('footer')
    if(footer){
        footer.outerHTML = `
        <footer class="footer">
            <div class="footer-topo">
                <div class="container">
                    <div><i class="fa-solid fa-truck-fast"></i><div><strong>Acompanhe sua entrega</strong><small>Status e código de rastreio na sua conta</small></div></div>
                    <div><i class="fa-solid fa-ticket"></i><div><strong>Cupons de desconto</strong><small>Aplicados direto no carrinho</small></div></div>
                    <div><i class="fa-solid fa-star"></i><div><strong>Avaliações verificadas</strong><small>Somente de quem comprou o produto</small></div></div>
                </div>
            </div>
            <div class="container footer-colunas">
                <div class="sobre">
                    <div class="logo">${logoHTML()}</div>
                    <p>E-commerce de hardware, periféricos e acessórios para computador.</p>
                    <div class="redes">
                        <a href="https://github.com/EnzoHipolito" target="_blank" rel="noopener noreferrer" aria-label="GitHub" title="GitHub"><i class="fa-brands fa-github"></i></a>
                        <a href="https://www.linkedin.com/in/enzodossantoshipolito/" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" title="LinkedIn"><i class="fa-brands fa-linkedin-in"></i></a>
                    </div>
                </div>
                <div>
                    <h4>Departamentos</h4>
                    <ul data-footer-categorias>
                        <li><a href="produtos.html">Todos os produtos</a></li>
                    </ul>
                </div>
                <div>
                    <h4>Loja</h4>
                    <ul>
                        <li><a href="produtos.html?ordem=recentes">Lançamentos</a></li>
                        <li><a href="produtos.html?ordem=menor">Menores preços</a></li>
                        <li><a href="carrinho.html">Carrinho</a></li>
                    </ul>
                </div>
                <div>
                    <h4>Minha conta</h4>
                    <ul>
                        ${usuario ? `
                        <li><a href="conta.html">Meus pedidos</a></li>
                        <li><a href="conta.html#enderecos">Meus endereços</a></li>
                        <li><a href="conta.html#dados">Meus dados</a></li>` : `
                        <li><a href="login.html">Entrar</a></li>
                        <li><a href="cadastro.html">Criar conta</a></li>`}
                    </ul>
                </div>
            </div>
            <div class="footer-base">
                <div class="container">
                    <span>&copy; ${new Date().getFullYear()} Katchau. Todos os direitos reservados.</span>
                </div>
            </div>
        </footer>`
    }

    atualizarContador()
    document.addEventListener('carrinho:alterado', () => atualizarContador(true))

    // Menus suspensos: abrem no clique, fecham ao clicar fora ou com Esc
    const menus = [
        {raiz: $('.menu-usuario'), botao: $('[data-menu-usuario]')},
        {raiz: $('[data-departamentos]'), botao: $('.btn-departamentos')}
    ].filter(m => m.raiz && m.botao)
    const fecharMenus = (exceto) => menus.forEach(m => {
        if(m.raiz === exceto) return
        m.raiz.classList.remove('aberto')
        m.botao.setAttribute('aria-expanded', 'false')
    })
    menus.forEach(({raiz, botao}) => {
        botao.addEventListener('click', (e) => {
            e.stopPropagation()
            fecharMenus(raiz)
            const aberto = raiz.classList.toggle('aberto')
            botao.setAttribute('aria-expanded', String(aberto))
        })
        raiz.addEventListener('click', (e) => e.stopPropagation())
    })
    document.addEventListener('click', () => fecharMenus())
    document.addEventListener('keydown', (e) => { if(e.key === 'Escape') fecharMenus() })

    const botaoSair = $('[data-sair]')
    if(botaoSair){
        botaoSair.addEventListener('click', () => {
            Auth.sair()
            location.href = 'index.html'
        })
    }

    // Categorias no menu, no painel de departamentos e no rodape
    try{
        const {categorias} = await api('/categoria/listar')
        const atual = parametro('categoria')
        $('[data-nav-categorias]')?.insertAdjacentHTML('beforeend', categorias.map(c =>
            `<a href="produtos.html?categoria=${c.id}" class="${String(c.id) === atual ? 'ativo' : ''}">${esc(c.nome)}</a>`
        ).join(''))
        const lista = $('[data-lista-departamentos]')
        if(lista){
            lista.innerHTML = categorias.length
                ? categorias.map(c => `<a href="produtos.html?categoria=${c.id}" role="menuitem"><i class="fa-solid ${iconeCategoria(c.nome)}"></i>${esc(c.nome)}<i class="fa-solid fa-chevron-right seta"></i></a>`).join('')
                : '<p class="texto-suave" style="padding:10px;font-size:.85rem">Nenhuma categoria cadastrada.</p>'
            lista.insertAdjacentHTML('beforeend', '<a href="produtos.html" role="menuitem" style="border-top:1px solid var(--borda);margin-top:6px;border-radius:0 0 6px 6px"><i class="fa-solid fa-store"></i>Ver todos os produtos</a>')
        }
        $('[data-footer-categorias]')?.insertAdjacentHTML('beforeend', categorias.slice(0, 5).map(c =>
            `<li><a href="produtos.html?categoria=${c.id}">${esc(c.nome)}</a></li>`).join(''))
        return categorias
    }catch{
        const lista = $('[data-lista-departamentos]')
        if(lista) lista.innerHTML = '<p class="texto-suave" style="padding:10px;font-size:.85rem">Não foi possível carregar as categorias.</p>'
        return []
    }
}

function atualizarContador(animar = false){
    const contador = $('[data-contador]')
    if(!contador) return
    const total = Carrinho.quantidadeTotal()
    contador.textContent = total
    contador.classList.toggle('oculto', total === 0)
    if(animar && total > 0){
        contador.classList.remove('pulsar')
        void contador.offsetWidth
        contador.classList.add('pulsar')
    }
}

function exigirLogin(){
    if(!Auth.logado()){
        location.href = `login.html?voltar=${encodeURIComponent(location.pathname.split('/').pop() + location.search + location.hash)}`
        return false
    }
    return true
}
