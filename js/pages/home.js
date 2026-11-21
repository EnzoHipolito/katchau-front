(async () => {
    const vitrines = $('#vitrines')
    vitrines.innerHTML = vitrineHTML({id: 'novidades', titulo: 'Lançamentos', link: 'produtos.html?ordem=recentes'})
    $('#novidades').innerHTML = carregandoHTML()

    const [categorias, resposta] = await Promise.all([
        montarLayout(),
        api('/produto/listar').catch(err => ({erro: err}))
    ])
    const produtos = resposta.produtos || []

    // ---------------- Categorias ----------------
    const grade = $('#categorias')
    grade.innerHTML = categorias.length
        ? categorias.map(c => {
            const qtd = produtos.filter(p => p.categoria_id === c.id).length
            return `
            <a href="produtos.html?categoria=${c.id}" class="categoria-card">
                <span class="circulo"><i class="fa-solid ${iconeCategoria(c.nome)}"></i></span>
                <span>${esc(c.nome)}</span>
                ${resposta.erro ? '' : `<small>${qtd} produto${qtd === 1 ? '' : 's'}</small>`}
            </a>`}).join('')
        : '<p class="texto-suave">Nenhuma categoria cadastrada.</p>'

    // ---------------- Destaques (carrossel) ----------------
    const destaques = produtos
        .filter(p => quantidadeEstoque(p) > 0 && imagemPrincipal(p))
        .sort((a, b) => Number(b.preco) - Number(a.preco))
        .slice(0, 4)

    const slideInstitucional = `
        <div class="slide slide-institucional">
            <div class="slide-texto">
                <span class="slide-rotulo">Katchau</span>
                <h2>Tudo para montar ou turbinar o <em>seu PC</em></h2>
                <p>Placas de vídeo, processadores, memórias, armazenamento e periféricos em um só lugar.</p>
                <a href="produtos.html" class="btn btn-primario btn-grande">Ver todos os produtos</a>
            </div>
            <div class="slide-imagem"><div class="sem-imagem" style="width:240px;height:240px"><i class="fa-solid fa-computer"></i></div></div>
        </div>`

    $('#carrossel-trilho').innerHTML = destaques.map(p => {
        const categoria = categorias.find(c => c.id === p.categoria_id)
        return `
        <div class="slide">
            <div class="slide-texto">
                <span class="slide-rotulo">${esc(p.categoria?.nome || 'Destaque')}</span>
                <h2>${esc(p.nome)}</h2>
                ${categoria?.descricao ? `<p>${esc(categoria.descricao)}.</p>` : ''}
                <div class="slide-preco"><small>à vista</small><strong>${Formato.moeda(p.preco)}</strong></div>
                <a href="produto.html?id=${p.id}" class="btn btn-primario btn-grande">Ver produto</a>
            </div>
            <a href="produto.html?id=${p.id}" class="slide-imagem" tabindex="-1" aria-hidden="true">${imagemHTML(imagemPrincipal(p), p.nome)}</a>
        </div>`
    }).join('') + slideInstitucional

    new Carrossel($('#carrossel'))

    // ---------------- Vitrines ----------------
    if(resposta.erro){
        const lista = $('#novidades')
        lista.style.display = 'block'
        lista.innerHTML = vazioHTML({icone: 'fa-plug-circle-xmark', titulo: 'Não foi possível carregar os produtos', texto: esc(resposta.erro.message)})
        return
    }

    const recentes = [...produtos]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || b.id - a.id)
        .slice(0, 12)
    const ateQuinhentos = produtos
        .filter(p => Number(p.preco) <= 500 && quantidadeEstoque(p) > 0)
        .sort((a, b) => Number(a.preco) - Number(b.preco))

    const usuario = Auth.usuario()
    vitrines.insertAdjacentHTML('beforeend', `
        <div class="faixa-chamada">
            <div>
                <h3>${usuario ? `Seus pedidos, ${esc(usuario.nome.split(' ')[0])}` : 'Crie sua conta e compre mais rápido'}</h3>
                <p>${usuario ? 'Acompanhe status, rastreio e avalie o que você comprou.' : 'Salve endereços, use cupons e acompanhe cada entrega.'}</p>
            </div>
            <a href="${usuario ? 'conta.html' : 'cadastro.html'}" class="btn btn-primario">${usuario ? 'Ver meus pedidos' : 'Criar conta grátis'}</a>
        </div>
        ${ateQuinhentos.length ? vitrineHTML({id: 'ate-500', titulo: 'Upgrades até R$ 500', link: 'produtos.html?ordem=menor', linkTexto: 'Ver menores preços'}) : ''}`)

    preencher('#novidades', recentes, {titulo: 'Nenhum produto ainda', texto: 'Os produtos cadastrados aparecerão aqui.'})
    if(ateQuinhentos.length) preencher('#ate-500', ateQuinhentos)

    function preencher(seletor, lista, vazio){
        const el = $(seletor)
        if(!lista.length){
            el.style.display = 'block'
            el.innerHTML = vazioHTML(vazio)
            return
        }
        el.innerHTML = lista.map(cardProdutoHTML).join('')
        ligarBotoesComprar(el, produtos)
        ligarVitrine(el.closest('.vitrine'))
    }
})()
