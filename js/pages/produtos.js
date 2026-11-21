(async () => {
    const lista = $('#lista')
    lista.innerHTML = carregandoHTML()

    const estado = {
        busca: (parametro('busca') || '').trim(),
        categoria: parametro('categoria') || '',
        ordem: parametro('ordem') || 'relevancia',
        min: '',
        max: '',
        soEstoque: false
    }

    const [categorias, resposta] = await Promise.all([
        montarLayout({paginaAtiva: 'produtos'}),
        api('/produto/listar').catch(err => ({erro: err}))
    ])

    if(resposta.erro){
        lista.style.display = 'block'
        lista.innerHTML = vazioHTML({icone: 'fa-plug-circle-xmark', titulo: 'Não foi possível carregar os produtos', texto: esc(resposta.erro.message)})
        $('#contagem').textContent = ''
        return
    }
    const produtos = resposta.produtos

    // Filtro de categorias
    $('#filtro-categorias').innerHTML = `
        <label class="filtro-opcao"><input type="radio" name="categoria" value="" ${!estado.categoria ? 'checked' : ''}> Todas</label>
        ${categorias.map(c => {
            const qtd = produtos.filter(p => p.categoria_id === c.id).length
            return `<label class="filtro-opcao"><input type="radio" name="categoria" value="${c.id}" ${String(c.id) === estado.categoria ? 'checked' : ''}> ${esc(c.nome)} <span class="texto-suave">(${qtd})</span></label>`
        }).join('')}`

    $('#ordem').value = estado.ordem

    const normalizar = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

    function renderizar(){
        let filtrados = produtos

        if(estado.busca){
            const termos = normalizar(estado.busca).split(/\s+/).filter(Boolean)
            filtrados = filtrados.filter(p => {
                const texto = normalizar(`${p.nome} ${p.codigo} ${p.categoria?.nome || ''} ${p.descricao}`)
                return termos.every(t => texto.includes(t))
            })
        }
        if(estado.categoria) filtrados = filtrados.filter(p => String(p.categoria_id) === estado.categoria)
        if(estado.min !== '') filtrados = filtrados.filter(p => Number(p.preco) >= Number(estado.min))
        if(estado.max !== '') filtrados = filtrados.filter(p => Number(p.preco) <= Number(estado.max))
        if(estado.soEstoque) filtrados = filtrados.filter(p => quantidadeEstoque(p) > 0)

        const ordenadores = {
            relevancia: (a, b) => a.nome.localeCompare(b.nome),
            recentes: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
            menor: (a, b) => Number(a.preco) - Number(b.preco),
            maior: (a, b) => Number(b.preco) - Number(a.preco)
        }
        filtrados = [...filtrados].sort(ordenadores[estado.ordem] || ordenadores.relevancia)

        const categoria = categorias.find(c => String(c.id) === estado.categoria)
        let titulo = categoria ? categoria.nome : 'Todos os produtos'
        if(estado.busca) titulo = `Resultados para "${estado.busca}"`
        $('#titulo').textContent = titulo
        $('#trilha').textContent = categoria ? categoria.nome : 'Produtos'
        document.title = `${titulo} | Katchau`

        $('#contagem').textContent = `${filtrados.length} produto${filtrados.length === 1 ? '' : 's'} encontrado${filtrados.length === 1 ? '' : 's'}`

        if(filtrados.length){
            lista.style.display = ''
            lista.innerHTML = filtrados.map(cardProdutoHTML).join('')
        }else{
            lista.style.display = 'block'
            lista.innerHTML = vazioHTML({
                icone: 'fa-magnifying-glass',
                titulo: 'Nenhum produto encontrado',
                texto: 'Tente outros termos ou remova alguns filtros.'
            })
        }
    }

    function atualizarUrl(){
        const params = new URLSearchParams()
        if(estado.busca) params.set('busca', estado.busca)
        if(estado.categoria) params.set('categoria', estado.categoria)
        if(estado.ordem !== 'relevancia') params.set('ordem', estado.ordem)
        history.replaceState(null, '', `produtos.html${params.toString() ? '?' + params : ''}`)
        $$('[data-nav-categorias] a').forEach(a => {
            const id = new URL(a.href).searchParams.get('categoria')
            a.classList.toggle('ativo', Boolean(id) && id === estado.categoria)
        })
    }

    $('#filtro-categorias').addEventListener('change', (e) => {
        estado.categoria = e.target.value
        atualizarUrl(); renderizar()
    })
    $('#ordem').addEventListener('change', (e) => {
        estado.ordem = e.target.value
        atualizarUrl(); renderizar()
    })
    $('#preco-min').addEventListener('input', (e) => { estado.min = e.target.value; renderizar() })
    $('#preco-max').addEventListener('input', (e) => { estado.max = e.target.value; renderizar() })
    $('#so-estoque').addEventListener('change', (e) => { estado.soEstoque = e.target.checked; renderizar() })
    $('#limpar').addEventListener('click', () => {
        Object.assign(estado, {busca: '', categoria: '', min: '', max: '', soEstoque: false})
        $('#preco-min').value = ''
        $('#preco-max').value = ''
        $('#so-estoque').checked = false
        $('#filtro-categorias input[value=""]').checked = true
        const campoBusca = $('.busca input')
        if(campoBusca) campoBusca.value = ''
        atualizarUrl(); renderizar()
    })
    $('#abrir-filtros').addEventListener('click', () => $('#filtros').classList.toggle('fechado'))

    ligarBotoesComprar(lista, produtos)
    renderizar()
})()
