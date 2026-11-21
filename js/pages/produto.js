(async () => {
    const conteudo = $('#conteudo')
    conteudo.innerHTML = carregandoHTML()
    montarLayout()

    const id = Number(parametro('id'))
    let produto
    try{
        if(!id) throw new ApiError('Produto não informado.', 404)
        produto = (await api(`/produto/consultar/${id}`)).produto
    }catch(err){
        conteudo.innerHTML = vazioHTML({
            icone: 'fa-box-open',
            titulo: err.status === 404 ? 'Produto não encontrado' : 'Não foi possível carregar o produto',
            texto: esc(err.message),
            botao: '<a href="produtos.html" class="btn btn-primario">Ver produtos</a>'
        })
        return
    }

    document.title = `${produto.nome} | Katchau`
    const disponivel = quantidadeEstoque(produto)
    const imagens = produto.imagens || []

    conteudo.innerHTML = `
        <div class="breadcrumb">
            <a href="index.html">Início</a><i class="fa-solid fa-chevron-right"></i>
            <a href="produtos.html?categoria=${produto.categoria_id}">${esc(produto.categoria?.nome)}</a><i class="fa-solid fa-chevron-right"></i>
            <span>${esc(produto.nome)}</span>
        </div>

        <div class="produto-detalhe">
            <div class="cartao galeria ${imagens.length > 1 ? '' : 'sem-miniaturas'}">
                <div class="miniaturas" ${imagens.length > 1 ? '' : 'hidden'}>
                    ${imagens.map((img, i) => `
                        <button type="button" class="${i === 0 ? 'ativa' : ''}" data-img="${i}" aria-label="Imagem ${i + 1}">
                            <img src="${esc(img.url)}" alt="">
                        </button>`).join('')}
                </div>
                <div class="imagem-principal" id="imagem-principal">${imagemHTML(imagens[0]?.url, produto.nome)}</div>
            </div>

            <div class="cartao produto-info">
                <a href="produtos.html?categoria=${produto.categoria_id}" class="etiqueta etiqueta-categoria">
                    <i class="fa-solid ${iconeCategoria(produto.categoria?.nome)}"></i> ${esc(produto.categoria?.nome)}
                </a>
                <h1>${esc(produto.nome)}</h1>
                <div class="produto-meta">
                    <span>Cod. ${esc(produto.codigo)}</span>
                    <a href="#avaliacoes" id="resumo-nota"></a>
                </div>

                <div class="caixa-compra">
                    <div style="margin-bottom:10px">${etiquetaEstoque(produto)}</div>
                    <div class="preco-grande">${Formato.moeda(produto.preco)}</div>
                    <div class="preco-legenda">Preço à vista. Cupons de desconto são aplicados no carrinho.</div>

                    ${disponivel > 0 ? `
                    <div style="display:flex;align-items:center;gap:12px">
                        <span class="texto-suave" style="font-size:.84rem">Quantidade</span>
                        <div class="qtd">
                            <button type="button" data-qtd="-1" aria-label="Diminuir"><i class="fa-solid fa-minus" style="font-size:.7rem"></i></button>
                            <input type="number" id="quantidade" value="1" min="1" max="${disponivel}" aria-label="Quantidade">
                            <button type="button" data-qtd="1" aria-label="Aumentar"><i class="fa-solid fa-plus" style="font-size:.7rem"></i></button>
                        </div>
                        <span class="texto-suave" style="font-size:.78rem">${disponivel} ${disponivel === 1 ? 'disponível' : 'disponíveis'}</span>
                    </div>
                    <div class="acoes-compra">
                        <button class="btn btn-primario btn-grande" id="comprar"><i class="fa-solid fa-cart-shopping"></i> Comprar</button>
                        <button class="btn btn-contorno btn-grande" id="adicionar">Adicionar ao carrinho</button>
                    </div>` : `
                    <div class="alerta alerta-erro"><i class="fa-solid fa-circle-exclamation"></i> Produto esgotado no momento.</div>
                    <a href="produtos.html?categoria=${produto.categoria_id}" class="btn btn-contorno btn-bloco">Ver outros em ${esc(produto.categoria?.nome)}</a>`}
                </div>

                <ul class="garantias">
                    <li><i class="fa-solid fa-truck-fast"></i><div><strong>Acompanhe a entrega</strong>Status e código de rastreio ficam na sua conta.</div></li>
                    <li><i class="fa-solid fa-ticket"></i><div><strong>Tem cupom?</strong>Aplique o código na hora de fechar o carrinho.</div></li>
                    <li><i class="fa-regular fa-star"></i><div><strong>Avaliações verificadas</strong>Somente quem comprou pode avaliar.</div></li>
                </ul>
            </div>
        </div>

        <section class="secao">
            <div class="cartao">
                <div class="secao-titulo"><h2>Descrição do produto</h2></div>
                <p class="descricao">${esc(produto.descricao)}</p>
            </div>
        </section>

        <section class="secao" id="avaliacoes" style="padding-top:0">
            <div class="cartao">
                <div class="secao-titulo"><h2>Avaliações</h2></div>
                <div id="area-avaliacoes">${carregandoHTML()}</div>
            </div>
        </section>

        <div id="relacionados"></div>`

    // Galeria
    $$('[data-img]').forEach(botao => botao.addEventListener('click', () => {
        $$('[data-img]').forEach(b => b.classList.remove('ativa'))
        botao.classList.add('ativa')
        $('#imagem-principal').innerHTML = imagemHTML(imagens[Number(botao.dataset.img)].url, produto.nome)
    }))

    // Quantidade e compra
    const campoQtd = $('#quantidade')
    if(campoQtd){
        const limitar = () => {
            let v = Math.floor(Number(campoQtd.value) || 1)
            campoQtd.value = Math.min(Math.max(v, 1), disponivel)
        }
        $$('[data-qtd]').forEach(b => b.addEventListener('click', () => {
            campoQtd.value = Number(campoQtd.value) + Number(b.dataset.qtd)
            limitar()
        }))
        campoQtd.addEventListener('change', limitar)

        $('#adicionar').addEventListener('click', () => {
            if(adicionarAoCarrinho(produto, Number(campoQtd.value))) toast('Produto adicionado ao carrinho!', 'sucesso')
        })
        $('#comprar').addEventListener('click', () => {
            if(adicionarAoCarrinho(produto, Number(campoQtd.value))) location.href = 'carrinho.html'
        })
    }

    carregarAvaliacoes()
    carregarRelacionados()

    // "Voce tambem pode gostar": mesma categoria primeiro, depois faixa de preco parecida
    async function carregarRelacionados(){
        let todos
        try{ todos = (await api('/produto/listar')).produtos }catch{ return }
        const preco = Number(produto.preco)
        const outros = todos.filter(p => p.id !== produto.id && quantidadeEstoque(p) > 0)
        const lista = [
            ...outros.filter(p => p.categoria_id === produto.categoria_id),
            ...outros.filter(p => p.categoria_id !== produto.categoria_id)
                .sort((a, b) => Math.abs(Number(a.preco) - preco) - Math.abs(Number(b.preco) - preco))
        ].slice(0, 10)
        if(!lista.length) return
        $('#relacionados').innerHTML = vitrineHTML({id: 'lista-relacionados', titulo: 'Você também pode gostar', link: `produtos.html?categoria=${produto.categoria_id}`, linkTexto: `Mais em ${esc(produto.categoria?.nome || 'produtos')}`})
        const el = $('#lista-relacionados')
        el.innerHTML = lista.map(cardProdutoHTML).join('')
        ligarBotoesComprar(el, todos)
        ligarVitrine(el.closest('.vitrine'))
        el.closest('.secao').style.paddingTop = '0'
    }

    async function carregarAvaliacoes(){
        const area = $('#area-avaliacoes')
        let dados
        try{
            dados = await api(`/avaliacao/produto/${produto.id}`)
        }catch(err){
            area.innerHTML = `<div class="alerta alerta-erro">${esc(err.message)}</div>`
            return
        }

        const usuario = Auth.usuario()
        const minha = usuario ? dados.avaliacoes.find(a => a.usuario_id === usuario.id) : null

        // Verifica se o usuario comprou o produto (pedido nao cancelado)
        let comprou = false
        if(usuario && !minha){
            try{
                const {pedidos} = await api('/pedido/meus', {auth: true})
                comprou = pedidos.some(p => p.status !== 'CANCELADO' && p.itens.some(i => i.produto_id === produto.id))
            }catch{}
        }

        $('#resumo-nota').innerHTML = dados.total
            ? `${estrelasHTML(dados.media)} <span>${String(dados.media).replace('.', ',')} (${dados.total} ${dados.total === 1 ? 'avaliação' : 'avaliações'})</span>`
            : '<span>Sem avaliações ainda</span>'

        const contagem = [5, 4, 3, 2, 1].map(n => ({n, qtd: dados.avaliacoes.filter(a => a.nota === n).length}))

        let formulario = ''
        if(!usuario){
            formulario = `<div class="alerta alerta-info"><i class="fa-solid fa-circle-info"></i> <span><a href="login.html?voltar=${encodeURIComponent('produto.html?id=' + produto.id)}" style="color:var(--azul);font-weight:600">Entre na sua conta</a> para avaliar. Somente quem comprou o produto pode avaliar.</span></div>`
        }else if(minha){
            formulario = ''
        }else if(comprou){
            formulario = formularioHTML()
        }else{
            formulario = '<div class="alerta alerta-info"><i class="fa-solid fa-circle-info"></i> Somente quem comprou este produto pode avaliá-lo.</div>'
        }

        area.innerHTML = `
            ${dados.total ? `
            <div class="resumo-avaliacoes">
                <div class="nota-media">
                    <strong>${String(dados.media).replace('.', ',')}</strong>
                    ${estrelasHTML(dados.media)}
                    <div class="texto-suave" style="font-size:.8rem">${dados.total} ${dados.total === 1 ? 'avaliação' : 'avaliações'}</div>
                </div>
                <div class="barras-notas">
                    ${contagem.map(c => `
                        <div class="barra-nota"><span>${c.n} <i class="fa-solid fa-star" style="color:var(--amarelo)"></i></span>
                        <div class="trilho"><span style="width:${dados.total ? c.qtd / dados.total * 100 : 0}%"></span></div>
                        <span class="texto-suave">${c.qtd}</span></div>`).join('')}
                </div>
            </div>` : ''}
            ${formulario}
            <div id="lista-avaliacoes">
                ${dados.avaliacoes.length ? dados.avaliacoes.map(a => avaliacaoHTML(a, usuario)).join('') : '<p class="texto-suave">Este produto ainda não possui avaliações.</p>'}
            </div>`

        ligarFormulario(area, null)

        area.querySelector('[data-editar]')?.addEventListener('click', () => {
            const bloco = area.querySelector(`[data-avaliacao="${minha.id}"]`)
            bloco.innerHTML = formularioHTML(minha)
            ligarFormulario(bloco, minha)
        })
        area.querySelector('[data-apagar]')?.addEventListener('click', async () => {
            if(!await confirmar('Deseja apagar sua avaliação?', {titulo: 'Apagar avaliação', textoBotao: 'Apagar', perigo: true})) return
            try{
                await api(`/avaliacao/apagar/${minha.id}`, {metodo: 'DELETE', auth: true})
                toast('Avaliação apagada.', 'sucesso')
                carregarAvaliacoes()
            }catch(err){ toast(err.message, 'erro') }
        })
    }

    function avaliacaoHTML(a, usuario){
        const minha = usuario && a.usuario_id === usuario.id
        return `
        <div class="avaliacao" data-avaliacao="${a.id}">
            <div class="avaliacao-topo">
                <div>${estrelasHTML(a.nota)} <strong style="margin-left:6px">${esc(a.usuario?.nome || 'Cliente')}</strong>
                    ${minha ? '<span class="etiqueta" style="background:#fff3ea;color:var(--laranja-escuro);margin-left:6px">Sua avaliação</span>' : ''}</div>
                <span class="texto-suave">${Formato.data(a.createdAt)}</span>
            </div>
            ${a.comentario ? `<p>${esc(a.comentario)}</p>` : ''}
            ${minha ? `<div style="margin-top:8px;display:flex;gap:8px">
                <button class="btn btn-contorno btn-pequeno" data-editar><i class="fa-solid fa-pen"></i> Editar</button>
                <button class="btn btn-contorno btn-pequeno" data-apagar><i class="fa-solid fa-trash"></i> Apagar</button>
            </div>` : ''}
        </div>`
    }

    function formularioHTML(atual){
        const nota = atual?.nota || 0
        return `
        <form class="form-avaliacao" style="margin-bottom:10px;padding:16px;border:1px dashed var(--borda);border-radius:10px">
            <strong>${atual ? 'Editar sua avaliação' : 'Avalie este produto'}</strong>
            <div class="seletor-estrelas" style="margin:8px 0">
                ${[5, 4, 3, 2, 1].map(n => `
                    <input type="radio" name="nota" id="nota-${n}${atual ? '-e' : ''}" value="${n}" ${n === nota ? 'checked' : ''}>
                    <label for="nota-${n}${atual ? '-e' : ''}" title="${n} estrela${n > 1 ? 's' : ''}"><i class="fa-solid fa-star"></i></label>`).join('')}
            </div>
            <div class="campo">
                <textarea name="comentario" maxlength="2000" placeholder="Conte o que achou do produto (opcional)">${esc(atual?.comentario || '')}</textarea>
            </div>
            <div style="display:flex;gap:8px">
                <button class="btn btn-primario" type="submit"><i class="fa-solid fa-paper-plane"></i> ${atual ? 'Salvar' : 'Enviar avaliação'}</button>
                ${atual ? '<button class="btn btn-contorno" type="button" data-cancelar>Cancelar</button>' : ''}
            </div>
        </form>`
    }

    function ligarFormulario(raiz, atual){
        const form = raiz.querySelector('.form-avaliacao')
        if(!form) return
        form.querySelector('[data-cancelar]')?.addEventListener('click', carregarAvaliacoes)
        form.addEventListener('submit', async (e) => {
            e.preventDefault()
            const nota = Number(form.nota.value)
            if(!nota) return toast('Escolha uma nota de 1 a 5 estrelas.', 'erro')
            const comentario = form.comentario.value.trim() || null
            await comCarregamento(form.querySelector('[type=submit]'), async () => {
                try{
                    if(atual){
                        await api(`/avaliacao/atualizar-parcial/${atual.id}`, {metodo: 'PATCH', auth: true, corpo: {nota, comentario}})
                        toast('Avaliação atualizada!', 'sucesso')
                    }else{
                        await api('/avaliacao/cadastrar', {metodo: 'POST', auth: true, corpo: {produto_id: produto.id, nota, comentario}})
                        toast('Obrigado pela avaliação!', 'sucesso')
                    }
                    carregarAvaliacoes()
                }catch(err){ toast(err.message, 'erro') }
            })
        })
    }
})()
