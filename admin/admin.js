// ============================================================
// KATCHAU - Painel administrativo
// ============================================================
(async () => {
    const conteudo = $('#conteudo')
    let usuario = Auth.usuario()

    // O perfil do token pode estar desatualizado (ex.: perfil trocado direto no banco).
    // O backend confere o perfil no banco a cada requisicao, entao usamos /auth/me.
    if(usuario){
        try{
            const {usuario: atual} = await api('/auth/me', {auth: true})
            usuario = {...usuario, nome: atual.nome, perfil: atual.perfil}
        }catch(err){
            if(err.status === 401){ Auth.sair(); usuario = null }
        }
    }

    // ---------------- Acesso ----------------
    if(!usuario || usuario.perfil !== 'ADMIN'){
        document.body.innerHTML = `
        <div class="acesso-negado cartao">
            <i class="fa-solid fa-lock"></i>
            <h2>Acesso restrito</h2>
            <p class="texto-suave" style="margin:8px 0 18px">${usuario ? 'Sua conta não tem permissão de administrador.' : 'Entre com uma conta de administrador para acessar o painel.'}</p>
            <a href="${usuario ? '../index.html' : '../login.html'}" class="btn btn-primario">${usuario ? 'Voltar para a loja' : 'Entrar'}</a>
        </div>`
        // o login redireciona admins para admin/index.html automaticamente
        return
    }

    $('#admin-usuario').innerHTML = `<span>${esc(usuario.nome)}</span><div class="avatar">${esc(usuario.nome[0]?.toUpperCase() || 'A')}</div>`

    // ---------------- Dados (cache simples) ----------------
    const dados = {}
    const fontes = {
        produtos: () => api('/produto/admin/listar', {auth: true}).then(r => r.produtos),
        categorias: () => api('/categoria/admin/listar', {auth: true}).then(r => r.categorias),
        estoques: () => api('/estoque/listar', {auth: true}).then(r => r.estoques),
        pedidos: () => api('/pedido/listar', {auth: true}).then(r => r.pedidos),
        entregas: () => api('/entrega/listar', {auth: true}).then(r => r.entregas),
        cupons: () => api('/cupom/listar', {auth: true}).then(r => r.cupons)
    }
    async function carregar(...nomes){
        await Promise.all(nomes.map(async n => { dados[n] = await fontes[n]() }))
    }

    function tratarErro(err){
        if(err.status === 401){
            toast('Sessão expirada. Entre novamente.', 'erro')
            setTimeout(() => location.href = '../login.html', 1200)
            return
        }
        conteudo.innerHTML = `<div class="alerta alerta-erro"><i class="fa-solid fa-circle-exclamation"></i> ${esc(err.message)}</div>`
    }

    // As listas do admin incluem itens desativados
    const ativos = (lista) => lista.filter(x => x.ativo)
    const nomeProduto = (id) => dados.produtos?.find(p => p.id === id)?.nome || `Produto #${id} (inativo)`

    // ---------------- Navegacao ----------------
    const secoes = {
        dashboard: {titulo: 'Visão geral', icone: 'fa-gauge-high', render: secaoDashboard},
        produtos: {titulo: 'Produtos', icone: 'fa-box', render: secaoProdutos},
        categorias: {titulo: 'Categorias', icone: 'fa-layer-group', render: secaoCategorias},
        estoque: {titulo: 'Estoque', icone: 'fa-warehouse', render: secaoEstoque},
        pedidos: {titulo: 'Pedidos', icone: 'fa-receipt', render: secaoPedidos},
        entregas: {titulo: 'Entregas', icone: 'fa-truck-fast', render: secaoEntregas},
        cupons: {titulo: 'Cupons', icone: 'fa-ticket', render: secaoCupons}
    }

    let secaoAtual = null
    async function abrir(nome){
        if(!secoes[nome]) nome = 'dashboard'
        secaoAtual = nome
        const s = secoes[nome]
        $$('[data-secao]').forEach(b => b.classList.toggle('ativo', b.dataset.secao === nome))
        $('#titulo-secao').innerHTML = `<i class="fa-solid ${s.icone}"></i> ${s.titulo}`
        document.title = `${s.titulo} | Admin Katchau`
        history.replaceState(null, '', '#' + nome)
        $('#lateral').classList.remove('aberta')
        conteudo.innerHTML = carregandoHTML()
        try{ await s.render() }
        catch(err){ tratarErro(err) }
        atualizarBadges()
    }
    const recarregar = () => abrir(secaoAtual)

    $$('[data-secao]').forEach(b => b.addEventListener('click', () => abrir(b.dataset.secao)))
    $('[data-sair-admin]').addEventListener('click', () => { Auth.sair(); location.href = '../index.html' })
    $('#abrir-menu').addEventListener('click', (e) => { e.stopPropagation(); $('#lateral').classList.toggle('aberta') })
    document.addEventListener('click', (e) => {
        if(!e.target.closest('#lateral')) $('#lateral').classList.remove('aberta')
    })

    function atualizarBadges(){
        const pendentes = dados.pedidos?.filter(p => p.status === 'PENDENTE').length || 0
        const baixo = dados.estoques?.filter(e => e.quantidade <= e.quantidade_minima).length || 0
        const b1 = $('[data-badge=pedidos]'), b2 = $('[data-badge=estoque]')
        b1.textContent = pendentes; b1.classList.toggle('oculto', !pendentes)
        b2.textContent = baixo; b2.classList.toggle('oculto', !baixo)
    }

    // Helpers de tabela
    function tabela(colunas, linhas, vazio = 'Nenhum registro encontrado.'){
        return `
        <div class="tabela-wrap">
            <table class="tabela">
                <thead><tr>${colunas.map(c => `<th class="${c.classe || ''}">${c.titulo}</th>`).join('')}</tr></thead>
                <tbody>${linhas.length ? linhas.join('') : `<tr><td colspan="${colunas.length}" class="texto-suave" style="text-align:center;padding:30px">${vazio}</td></tr>`}</tbody>
            </table>
        </div>`
    }
    const normalizar = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

    // ============================================================
    // DASHBOARD
    // ============================================================
    async function secaoDashboard(){
        await carregar('produtos', 'categorias', 'estoques', 'pedidos', 'cupons')
        const pedidos = dados.pedidos
        const contar = (s) => pedidos.filter(p => p.status === s).length
        const vendido = pedidos
            .filter(p => ['CONFIRMADO', 'CONCLUIDO'].includes(p.status))
            .reduce((soma, p) => soma + Number(p.total), 0)
        const baixo = dados.estoques.filter(e => e.quantidade <= e.quantidade_minima)
        const semEstoque = ativos(dados.produtos).filter(p => !p.estoque)
        const recentes = [...pedidos].sort((a, b) => new Date(b.data_pedido) - new Date(a.data_pedido)).slice(0, 6)

        conteudo.innerHTML = `
        <div class="kpis">
            <div class="kpi"><i class="fa-solid fa-sack-dollar verde"></i><div><small>Total vendido (confirmados + concluídos)</small><strong>${Formato.moeda(vendido)}</strong></div></div>
            <div class="kpi"><i class="fa-solid fa-hourglass-half amarelo"></i><div><small>Pedidos pendentes</small><strong>${contar('PENDENTE')}</strong></div></div>
            <div class="kpi"><i class="fa-solid fa-truck azul"></i><div><small>Pedidos confirmados</small><strong>${contar('CONFIRMADO')}</strong></div></div>
            <div class="kpi"><i class="fa-solid fa-box laranja"></i><div><small>Produtos ativos</small><strong>${ativos(dados.produtos).length}</strong></div></div>
            <div class="kpi"><i class="fa-solid fa-triangle-exclamation vermelho"></i><div><small>Estoque baixo</small><strong>${baixo.length}</strong></div></div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:18px">
            <div>
                <div class="secao-titulo"><h2 style="font-size:1.2rem"><i class="fa-solid fa-receipt"></i> Pedidos recentes</h2>
                    <a href="#pedidos" data-ir="pedidos">Ver todos</a></div>
                ${tabela(
                    [{titulo: 'Pedido'}, {titulo: 'Data'}, {titulo: 'Status'}, {titulo: 'Total', classe: 'num'}],
                    recentes.map(p => `<tr>
                        <td><strong>#${esc(Formato.codigoPedido(p.codigo))}</strong></td>
                        <td>${Formato.dataHora(p.data_pedido)}</td>
                        <td><span class="status status-${p.status}">${STATUS_PEDIDO[p.status]}</span></td>
                        <td class="num">${Formato.moeda(p.total)}</td></tr>`),
                    'Nenhum pedido ainda.')}
            </div>
            <div>
                <div class="secao-titulo"><h2 style="font-size:1.2rem"><i class="fa-solid fa-triangle-exclamation"></i> Atenção no estoque</h2>
                    <a href="#estoque" data-ir="estoque">Gerenciar</a></div>
                ${tabela(
                    [{titulo: 'Produto'}, {titulo: 'Qtd.', classe: 'num'}, {titulo: 'Mínimo', classe: 'num'}],
                    [
                        ...semEstoque.map(p => `<tr><td>${esc(p.nome)}</td><td class="num" colspan="2"><span class="etiqueta etiqueta-esgotado">Sem estoque cadastrado</span></td></tr>`),
                        ...baixo.map(e => `<tr><td>${esc(nomeProduto(e.produto_id))}</td><td class="num texto-perigo"><strong>${e.quantidade}</strong></td><td class="num">${e.quantidade_minima}</td></tr>`)
                    ],
                    'Tudo certo com o estoque.')}
            </div>
        </div>`

        $$('[data-ir]').forEach(a => a.addEventListener('click', (e) => { e.preventDefault(); abrir(a.dataset.ir) }))
    }

    // ============================================================
    // PRODUTOS
    // ============================================================
    async function secaoProdutos(){
        await carregar('produtos', 'categorias')
        let busca = '', categoria = '', situacao = 'ativos'

        conteudo.innerHTML = `
        <div class="alerta alerta-info"><i class="fa-solid fa-circle-info"></i>
            <span>Produtos desativados (ou de categoria desativada) não aparecem na loja. Use o filtro de situação para ver e reativar.</span></div>
        <div class="ferramentas">
            <div class="filtros-linha">
                <input class="input" type="search" id="busca" placeholder="Buscar por nome ou código">
                <select class="input" id="filtro-cat">
                    <option value="">Todas as categorias</option>
                    ${dados.categorias.map(c => `<option value="${c.id}">${esc(c.nome)}${c.ativo ? '' : ' (inativa)'}</option>`).join('')}
                </select>
                <select class="input" id="filtro-situacao">
                    <option value="ativos">Somente ativos</option>
                    <option value="inativos">Somente desativados</option>
                    <option value="todos">Todos</option>
                </select>
            </div>
            <button class="btn btn-primario" id="novo"><i class="fa-solid fa-plus"></i> Novo produto</button>
        </div>
        <div id="lista"></div>`

        function render(){
            const lista = dados.produtos.filter(p =>
                (!busca || normalizar(p.nome + ' ' + p.codigo).includes(normalizar(busca))) &&
                (!categoria || String(p.categoria_id) === categoria) &&
                (situacao === 'todos' || (situacao === 'ativos') === Boolean(p.ativo)))
            $('#lista').innerHTML = tabela(
                [{titulo: 'Produto'}, {titulo: 'Categoria'}, {titulo: 'Preço', classe: 'num'}, {titulo: 'Estoque', classe: 'num'}, {titulo: 'Imagens', classe: 'num'}, {titulo: ''}],
                lista.map(p => `<tr>
                    <td><div class="celula-produto"><div class="mini-img">${imagemHTML(imagemPrincipal(p))}</div>
                        <div><strong>${esc(p.nome)}</strong><small>${esc(p.codigo)}</small>
                        ${p.ativo ? '' : '<span class="status status-CANCELADO">Desativado</span>'}</div></div></td>
                    <td>${esc(p.categoria?.nome)}${p.categoria && !p.categoria.ativo ? ' <span class="status status-CANCELADO">Categoria inativa</span>' : ''}</td>
                    <td class="num"><strong>${Formato.moeda(p.preco)}</strong></td>
                    <td class="num">${p.estoque ? (p.estoque.quantidade <= p.estoque.quantidade_minima ? `<span class="texto-perigo"><strong>${p.estoque.quantidade}</strong></span>` : p.estoque.quantidade) : '<span class="etiqueta etiqueta-esgotado">Sem estoque</span>'}</td>
                    <td class="num">${p.imagens?.length || 0}</td>
                    <td><div class="acoes">
                        <a class="btn btn-contorno btn-pequeno btn-icone" href="../produto.html?id=${p.id}" target="_blank" title="Ver na loja"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>
                        <button class="btn btn-contorno btn-pequeno btn-icone" data-avaliacoes="${p.id}" title="Avaliações"><i class="fa-solid fa-star"></i></button>
                        <button class="btn btn-contorno btn-pequeno btn-icone" data-editar="${p.id}" title="Editar"><i class="fa-solid fa-pen"></i></button>
                        ${p.ativo
                            ? `<button class="btn btn-contorno btn-pequeno btn-icone" data-desativar="${p.id}" title="Desativar"><i class="fa-solid fa-trash"></i></button>`
                            : `<button class="btn btn-contorno btn-pequeno" data-reativar="${p.id}" title="Reativar"><i class="fa-solid fa-rotate-left"></i> Reativar</button>`}
                    </div></td></tr>`),
                'Nenhum produto encontrado.')
        }

        $('#busca').addEventListener('input', e => { busca = e.target.value; render() })
        $('#filtro-cat').addEventListener('change', e => { categoria = e.target.value; render() })
        $('#filtro-situacao').addEventListener('change', e => { situacao = e.target.value; render() })
        $('#novo').addEventListener('click', () => {
            if(!ativos(dados.categorias).length) return toast('Cadastre uma categoria antes de criar produtos.', 'erro')
            modalProduto()
        })
        $('#lista').addEventListener('click', async (e) => {
            const editar = e.target.closest('[data-editar]')
            const desativar = e.target.closest('[data-desativar]')
            const avaliacoes = e.target.closest('[data-avaliacoes]')
            const reativar = e.target.closest('[data-reativar]')
            if(reativar){
                const p = dados.produtos.find(x => x.id === Number(reativar.dataset.reativar))
                try{
                    await api(`/produto/atualizar-parcial/${p.id}`, {metodo: 'PATCH', auth: true, corpo: {ativo: true}})
                    toast(p.categoria && !p.categoria.ativo ? 'Produto reativado. Reative também a categoria para ele voltar a loja.' : 'Produto reativado.', 'sucesso')
                    recarregar()
                }catch(err){ toast(err.message, 'erro') }
            }
            if(editar) modalProduto(dados.produtos.find(p => p.id === Number(editar.dataset.editar)))
            if(avaliacoes) modalAvaliacoes(dados.produtos.find(p => p.id === Number(avaliacoes.dataset.avaliacoes)))
            if(desativar){
                const p = dados.produtos.find(x => x.id === Number(desativar.dataset.desativar))
                if(!await confirmar(`Desativar <strong>${esc(p.nome)}</strong>? Ele deixará de aparecer na loja (pode ser reativado depois).`, {titulo: 'Desativar produto', textoBotao: 'Desativar', perigo: true})) return
                try{
                    await api(`/produto/apagar/${p.id}`, {metodo: 'DELETE', auth: true})
                    toast('Produto desativado.', 'sucesso')
                    recarregar()
                }catch(err){ toast(err.message, 'erro') }
            }
        })
        render()
    }

    function modalProduto(produto = null){
        const editando = Boolean(produto)
        let imagens = (produto?.imagens || []).map(i => i.url)

        const modal = abrirModal({
            titulo: editando ? 'Editar produto' : 'Novo produto',
            largo: true,
            conteudo: `
            <form id="form-produto" novalidate>
                <div class="linha-campos">
                    <div class="campo"><label for="p-codigo">Código *</label><input id="p-codigo" maxlength="40" required value="${esc(produto?.codigo || '')}" placeholder="Ex.: GPU-RTX4060"></div>
                    <div class="campo"><label for="p-categoria">Categoria *</label>
                        <select id="p-categoria" required>
                            <option value="">Selecione</option>
                            ${ativos(dados.categorias).map(c => `<option value="${c.id}" ${c.id === produto?.categoria_id ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}
                        </select></div>
                    <div class="campo"><label for="p-preco">Preço (R$) *</label><input id="p-preco" type="number" min="0" step="0.01" required value="${esc(produto?.preco ?? '')}"></div>
                </div>
                <div class="campo"><label for="p-nome">Nome *</label><input id="p-nome" maxlength="150" required value="${esc(produto?.nome || '')}"></div>
                <div class="campo"><label for="p-descricao">Descrição *</label><textarea id="p-descricao" rows="5" required>${esc(produto?.descricao || '')}</textarea></div>

                <div class="campo">
                    <label>Imagens * <span class="texto-suave" style="font-weight:400">(URLs; a primeira é a imagem principal)</span></label>
                    <div class="lista-imagens" id="lista-imagens"></div>
                    <div style="display:flex;gap:8px">
                        <input class="input" id="nova-imagem" type="url" placeholder="https://...">
                        <button type="button" class="btn btn-azul" id="add-imagem"><i class="fa-solid fa-plus"></i> Adicionar</button>
                    </div>
                </div>

                ${editando ? '' : `
                <div class="bloco">
                    <h4><i class="fa-solid fa-warehouse"></i> Estoque inicial</h4>
                    <div class="linha-campos">
                        <div class="campo"><label for="p-qtd">Quantidade</label><input id="p-qtd" type="number" min="0" step="1" value="0"></div>
                        <div class="campo"><label for="p-min">Quantidade mínima</label><input id="p-min" type="number" min="0" step="1" value="0"></div>
                    </div>
                </div>`}
            </form>`,
            rodape: `
                <button class="btn btn-contorno" data-fechar>Cancelar</button>
                <button class="btn btn-primario" type="submit" form="form-produto"><i class="fa-solid fa-floppy-disk"></i> ${editando ? 'Salvar alterações' : 'Cadastrar produto'}</button>`
        })

        const form = $('#form-produto', modal)

        function renderImagens(){
            $('#lista-imagens', modal).innerHTML = imagens.length ? imagens.map((url, i) => `
                <div class="linha-imagem">
                    <div class="mini-img">${imagemHTML(url)}</div>
                    <input class="input" value="${esc(url)}" data-url="${i}">
                    <div class="botoes">
                        <button type="button" class="btn btn-contorno btn-pequeno btn-icone" data-subir="${i}" ${i === 0 ? 'disabled' : ''} title="Subir"><i class="fa-solid fa-arrow-up"></i></button>
                        <button type="button" class="btn btn-contorno btn-pequeno btn-icone" data-descer="${i}" ${i === imagens.length - 1 ? 'disabled' : ''} title="Descer"><i class="fa-solid fa-arrow-down"></i></button>
                        <button type="button" class="btn btn-contorno btn-pequeno btn-icone" data-remover-img="${i}" title="Remover"><i class="fa-solid fa-xmark"></i></button>
                    </div>
                </div>`).join('') : '<p class="texto-suave" style="font-size:.85rem">Nenhuma imagem adicionada.</p>'
        }
        renderImagens()

        const adicionar = () => {
            const campo = $('#nova-imagem', modal)
            const url = campo.value.trim()
            if(!url) return
            try{
                const u = new URL(url)
                if(!['http:', 'https:'].includes(u.protocol)) throw new Error()
            }catch{ return toast('Informe uma URL válida (http ou https).', 'erro') }
            if(imagens.includes(url)) return toast('Esta imagem já foi adicionada.', 'erro')
            imagens.push(url)
            campo.value = ''
            renderImagens()
        }
        $('#add-imagem', modal).addEventListener('click', adicionar)
        $('#nova-imagem', modal).addEventListener('keydown', e => { if(e.key === 'Enter'){ e.preventDefault(); adicionar() } })
        $('#lista-imagens', modal).addEventListener('click', (e) => {
            const b = e.target.closest('button')
            if(!b) return
            const troca = (a, c) => { [imagens[a], imagens[c]] = [imagens[c], imagens[a]]; renderImagens() }
            if(b.dataset.subir) troca(Number(b.dataset.subir), Number(b.dataset.subir) - 1)
            if(b.dataset.descer) troca(Number(b.dataset.descer), Number(b.dataset.descer) + 1)
            if(b.dataset.removerImg){ imagens.splice(Number(b.dataset.removerImg), 1); renderImagens() }
        })
        $('#lista-imagens', modal).addEventListener('change', (e) => {
            if(e.target.dataset.url !== undefined){
                imagens[Number(e.target.dataset.url)] = e.target.value.trim()
                renderImagens()
            }
        })

        form.addEventListener('submit', async (e) => {
            e.preventDefault()
            const corpo = {
                codigo: $('#p-codigo', modal).value.trim(),
                nome: $('#p-nome', modal).value.trim(),
                descricao: $('#p-descricao', modal).value.trim(),
                preco: $('#p-preco', modal).value === '' ? undefined : Number($('#p-preco', modal).value),
                categoria_id: Number($('#p-categoria', modal).value) || undefined,
                imagens: imagens.filter(Boolean).map((url, ordem) => ({url, ordem}))
            }
            if(!corpo.codigo || !corpo.nome || !corpo.descricao || corpo.preco === undefined || !corpo.categoria_id){
                return toast('Preencha todos os campos obrigatórios.', 'erro')
            }
            if(corpo.preco < 0) return toast('O preço não pode ser negativo.', 'erro')
            if(!corpo.imagens.length) return toast('Adicione ao menos uma imagem.', 'erro')

            await comCarregamento($('[type=submit]', modal), async () => {
                try{
                    if(editando){
                        await api(`/produto/atualizar-parcial/${produto.id}`, {metodo: 'PATCH', auth: true, corpo})
                        toast('Produto atualizado!', 'sucesso')
                    }else{
                        const {produto: criado} = await api('/produto/cadastrar', {metodo: 'POST', auth: true, corpo})
                        const qtd = Math.max(0, Math.floor(Number($('#p-qtd', modal).value) || 0))
                        const min = Math.max(0, Math.floor(Number($('#p-min', modal).value) || 0))
                        try{
                            await api('/estoque/cadastrar', {metodo: 'POST', auth: true, corpo: {produto_id: criado.id, quantidade: qtd, quantidade_minima: min}})
                            toast('Produto e estoque cadastrados!', 'sucesso')
                        }catch(err){
                            toast(`Produto cadastrado, mas o estoque falhou: ${err.message} Cadastre-o na aba Estoque.`, 'erro')
                        }
                    }
                    modal.fechar()
                    recarregar()
                }catch(err){ toast(err.message, 'erro') }
            })
        })
    }

    async function modalAvaliacoes(produto){
        const modal = abrirModal({titulo: `Avaliações: ${esc(produto.nome)}`, largo: true, conteudo: carregandoHTML()})
        const corpo = $('.modal-corpo', modal)
        async function render(){
            try{
                const d = await api(`/avaliacao/produto/${produto.id}`)
                corpo.innerHTML = d.total ? `
                    <p style="margin-bottom:10px">${estrelasHTML(d.media)} <strong>${String(d.media).replace('.', ',')}</strong> <span class="texto-suave">(${d.total})</span></p>
                    ${d.avaliacoes.map(a => `
                        <div class="avaliacao">
                            <div class="avaliacao-topo">
                                <div>${estrelasHTML(a.nota)} <strong>${esc(a.usuario?.nome || 'Cliente')}</strong> <span class="texto-suave">${Formato.data(a.createdAt)}</span></div>
                                <button class="btn btn-contorno btn-pequeno" data-apagar-av="${a.id}"><i class="fa-solid fa-trash"></i> Apagar</button>
                            </div>
                            ${a.comentario ? `<p>${esc(a.comentario)}</p>` : ''}
                        </div>`).join('')}` : '<p class="texto-suave">Este produto ainda não possui avaliações.</p>'
            }catch(err){ corpo.innerHTML = `<div class="alerta alerta-erro">${esc(err.message)}</div>` }
        }
        corpo.addEventListener('click', async (e) => {
            const b = e.target.closest('[data-apagar-av]')
            if(!b) return
            if(!await confirmar('Apagar esta avaliação? Essa ação não pode ser desfeita.', {titulo: 'Apagar avaliação', textoBotao: 'Apagar', perigo: true})) return
            try{
                await api(`/avaliacao/apagar/${b.dataset.apagarAv}`, {metodo: 'DELETE', auth: true})
                toast('Avaliação apagada.', 'sucesso')
                render()
            }catch(err){ toast(err.message, 'erro') }
        })
        render()
    }

    // ============================================================
    // CATEGORIAS
    // ============================================================
    async function secaoCategorias(){
        await carregar('categorias', 'produtos')
        conteudo.innerHTML = `<div id="sec">
        <div class="ferramentas">
            <span class="texto-suave">${ativos(dados.categorias).length} ativa(s), ${dados.categorias.length - ativos(dados.categorias).length} desativada(s)</span>
            <button class="btn btn-primario" id="nova"><i class="fa-solid fa-plus"></i> Nova categoria</button>
        </div>
        ${tabela(
            [{titulo: 'Categoria'}, {titulo: 'Descrição'}, {titulo: 'Produtos', classe: 'num'}, {titulo: ''}],
            dados.categorias.map(c => `<tr>
                <td><div class="celula-produto" style="min-width:0"><div class="mini-img"><i class="fa-solid ${iconeCategoria(c.nome)}" style="color:var(--laranja)"></i></div><strong>${esc(c.nome)}</strong>${c.ativo ? '' : ' <span class="status status-CANCELADO">Desativada</span>'}</div></td>
                <td class="texto-suave">${esc(c.descricao || '-')}</td>
                <td class="num">${ativos(dados.produtos).filter(p => p.categoria_id === c.id).length}</td>
                <td><div class="acoes">
                    <button class="btn btn-contorno btn-pequeno btn-icone" data-editar="${c.id}" title="Editar"><i class="fa-solid fa-pen"></i></button>
                    ${c.ativo
                        ? `<button class="btn btn-contorno btn-pequeno btn-icone" data-desativar="${c.id}" title="Desativar"><i class="fa-solid fa-trash"></i></button>`
                        : `<button class="btn btn-contorno btn-pequeno" data-reativar="${c.id}" title="Reativar"><i class="fa-solid fa-rotate-left"></i> Reativar</button>`}
                </div></td></tr>`),
            'Nenhuma categoria cadastrada.')}</div>`

        $('#nova').addEventListener('click', () => modalCategoria())
        $('#sec').addEventListener('click', async (e) => {
            const editar = e.target.closest('[data-editar]')
            const desativar = e.target.closest('[data-desativar]')
            const reativar = e.target.closest('[data-reativar]')
            if(reativar){
                try{
                    await api(`/categoria/atualizar-parcial/${reativar.dataset.reativar}`, {metodo: 'PATCH', auth: true, corpo: {ativo: true}})
                    toast('Categoria reativada.', 'sucesso')
                    recarregar()
                }catch(err){ toast(err.message, 'erro') }
            }
            if(editar) modalCategoria(dados.categorias.find(c => c.id === Number(editar.dataset.editar)))
            if(desativar){
                const c = dados.categorias.find(x => x.id === Number(desativar.dataset.desativar))
                const qtd = ativos(dados.produtos).filter(p => p.categoria_id === c.id).length
                if(!await confirmar(`Desativar a categoria <strong>${esc(c.nome)}</strong>?${qtd ? ` Os ${qtd} produto(s) dela deixarão de aparecer na loja.` : ''}`, {titulo: 'Desativar categoria', textoBotao: 'Desativar', perigo: true})) return
                try{
                    await api(`/categoria/apagar/${c.id}`, {metodo: 'DELETE', auth: true})
                    toast('Categoria desativada.', 'sucesso')
                    recarregar()
                }catch(err){ toast(err.message, 'erro') }
            }
        })
    }

    function modalCategoria(categoria = null){
        const modal = abrirModal({
            titulo: categoria ? 'Editar categoria' : 'Nova categoria',
            conteudo: `
            <form id="form-cat" novalidate>
                <div class="campo"><label for="c-nome">Nome *</label><input id="c-nome" maxlength="80" required value="${esc(categoria?.nome || '')}"></div>
                <div class="campo"><label for="c-desc">Descrição</label><textarea id="c-desc">${esc(categoria?.descricao || '')}</textarea></div>
            </form>`,
            rodape: `<button class="btn btn-contorno" data-fechar>Cancelar</button>
                <button class="btn btn-primario" type="submit" form="form-cat"><i class="fa-solid fa-floppy-disk"></i> Salvar</button>`
        })
        $('#form-cat', modal).addEventListener('submit', async (e) => {
            e.preventDefault()
            const corpo = {nome: $('#c-nome', modal).value.trim(), descricao: $('#c-desc', modal).value.trim() || null}
            if(!corpo.nome) return toast('Informe o nome.', 'erro')
            await comCarregamento($('[type=submit]', modal), async () => {
                try{
                    if(categoria) await api(`/categoria/atualizar-parcial/${categoria.id}`, {metodo: 'PATCH', auth: true, corpo})
                    else await api('/categoria/cadastrar', {metodo: 'POST', auth: true, corpo})
                    toast('Categoria salva!', 'sucesso')
                    modal.fechar()
                    recarregar()
                }catch(err){ toast(err.message, 'erro') }
            })
        })
    }

    // ============================================================
    // ESTOQUE
    // ============================================================
    async function secaoEstoque(){
        await carregar('estoques', 'produtos')
        let filtro = 'todos', busca = ''
        const comEstoque = new Set(dados.estoques.map(e => e.produto_id))
        const semEstoque = ativos(dados.produtos).filter(p => !comEstoque.has(p.id))

        conteudo.innerHTML = `
        ${semEstoque.length ? `<div class="alerta alerta-aviso"><i class="fa-solid fa-triangle-exclamation"></i>
            <span>${semEstoque.length} produto(s) sem estoque cadastrado. Eles não podem ser vendidos até terem estoque.</span></div>` : ''}
        <div class="ferramentas">
            <div class="filtros-linha">
                <input class="input" type="search" id="busca" placeholder="Buscar produto">
                <select class="input" id="filtro">
                    <option value="todos">Todos</option>
                    <option value="baixo">Estoque baixo (até o mínimo)</option>
                    <option value="zerado">Zerados</option>
                    <option value="sem">Sem estoque cadastrado</option>
                </select>
            </div>
        </div>
        <div id="lista"></div>`

        function render(){
            const casa = (nome) => !busca || normalizar(nome).includes(normalizar(busca))
            let linhas = []
            if(filtro === 'todos' || filtro === 'sem'){
                linhas.push(...semEstoque.filter(p => casa(p.nome)).map(p => `<tr>
                    <td><strong>${esc(p.nome)}</strong><br><small class="texto-suave">${esc(p.codigo)}</small></td>
                    <td class="num" colspan="2"><span class="etiqueta etiqueta-esgotado">Não cadastrado</span></td>
                    <td>-</td>
                    <td><div class="acoes"><button class="btn btn-primario btn-pequeno" data-criar="${p.id}"><i class="fa-solid fa-plus"></i> Cadastrar estoque</button></div></td></tr>`))
            }
            if(filtro !== 'sem'){
                linhas.push(...dados.estoques
                    .filter(e => casa(nomeProduto(e.produto_id)))
                    .filter(e => filtro === 'baixo' ? e.quantidade <= e.quantidade_minima : filtro === 'zerado' ? e.quantidade === 0 : true)
                    .map(e => {
                        const baixo = e.quantidade <= e.quantidade_minima
                        return `<tr>
                        <td><strong>${esc(nomeProduto(e.produto_id))}</strong></td>
                        <td class="num ${baixo ? 'texto-perigo' : ''}"><strong>${e.quantidade}</strong> ${baixo ? '<i class="fa-solid fa-triangle-exclamation"></i>' : ''}</td>
                        <td class="num">${e.quantidade_minima}</td>
                        <td>${Formato.dataHora(e.ultima_movimentacao)}</td>
                        <td><div class="acoes"><button class="btn btn-contorno btn-pequeno" data-editar="${e.id}"><i class="fa-solid fa-pen"></i> Ajustar</button></div></td></tr>`
                    }))
            }
            $('#lista').innerHTML = tabela(
                [{titulo: 'Produto'}, {titulo: 'Quantidade', classe: 'num'}, {titulo: 'Mínimo', classe: 'num'}, {titulo: 'Última movimentação'}, {titulo: ''}],
                linhas)
        }
        $('#busca').addEventListener('input', e => { busca = e.target.value; render() })
        $('#filtro').addEventListener('change', e => { filtro = e.target.value; render() })
        $('#lista').addEventListener('click', (e) => {
            const criar = e.target.closest('[data-criar]')
            const editar = e.target.closest('[data-editar]')
            if(criar) modalEstoque({produto_id: Number(criar.dataset.criar)}, true)
            if(editar) modalEstoque(dados.estoques.find(x => x.id === Number(editar.dataset.editar)), false)
        })
        render()
    }

    function modalEstoque(estoque, novo){
        const modal = abrirModal({
            titulo: novo ? 'Cadastrar estoque' : 'Ajustar estoque',
            conteudo: `
            <p style="margin-bottom:14px"><strong>${esc(nomeProduto(estoque.produto_id))}</strong></p>
            <form id="form-est" novalidate>
                <div class="linha-campos">
                    <div class="campo"><label for="e-qtd">Quantidade</label><input id="e-qtd" type="number" min="0" step="1" value="${estoque.quantidade ?? 0}"></div>
                    <div class="campo"><label for="e-min">Quantidade mínima</label><input id="e-min" type="number" min="0" step="1" value="${estoque.quantidade_minima ?? 0}">
                        <span class="ajuda">Abaixo ou igual a isso, o produto aparece como estoque baixo.</span></div>
                </div>
            </form>`,
            rodape: `<button class="btn btn-contorno" data-fechar>Cancelar</button>
                <button class="btn btn-primario" type="submit" form="form-est"><i class="fa-solid fa-floppy-disk"></i> Salvar</button>`
        })
        $('#form-est', modal).addEventListener('submit', async (e) => {
            e.preventDefault()
            const quantidade = Number($('#e-qtd', modal).value)
            const quantidade_minima = Number($('#e-min', modal).value)
            if(!Number.isInteger(quantidade) || quantidade < 0 || !Number.isInteger(quantidade_minima) || quantidade_minima < 0){
                return toast('Use números inteiros maiores ou iguais a zero.', 'erro')
            }
            await comCarregamento($('[type=submit]', modal), async () => {
                try{
                    if(novo) await api('/estoque/cadastrar', {metodo: 'POST', auth: true, corpo: {produto_id: estoque.produto_id, quantidade, quantidade_minima}})
                    else await api(`/estoque/atualizar-parcial/${estoque.id}`, {metodo: 'PATCH', auth: true, corpo: {quantidade, quantidade_minima}})
                    toast('Estoque salvo!', 'sucesso')
                    modal.fechar()
                    recarregar()
                }catch(err){ toast(err.message, 'erro') }
            })
        })
    }

    // ============================================================
    // PEDIDOS
    // ============================================================
    async function secaoPedidos(){
        await carregar('pedidos', 'produtos', 'cupons')
        let filtro = '', busca = ''
        const contar = (s) => dados.pedidos.filter(p => p.status === s).length

        conteudo.innerHTML = `
        <div class="ferramentas">
            <div class="filtros-linha">
                <input class="input" type="search" id="busca" placeholder="Buscar pelo código do pedido">
                <select class="input" id="filtro">
                    <option value="">Todos (${dados.pedidos.length})</option>
                    ${Object.keys(STATUS_PEDIDO).map(s => `<option value="${s}">${STATUS_PEDIDO[s]} (${contar(s)})</option>`).join('')}
                </select>
            </div>
        </div>
        <div id="lista"></div>`

        function render(){
            const lista = [...dados.pedidos]
                .filter(p => !filtro || p.status === filtro)
                .filter(p => !busca || normalizar(p.codigo).includes(normalizar(busca)))
                .sort((a, b) => new Date(b.data_pedido) - new Date(a.data_pedido))
            $('#lista').innerHTML = tabela(
                [{titulo: 'Pedido'}, {titulo: 'Data'}, {titulo: 'Cliente (id)'}, {titulo: 'Itens', classe: 'num'}, {titulo: 'Total', classe: 'num'}, {titulo: 'Status'}, {titulo: 'Entrega'}, {titulo: ''}],
                lista.map(p => `<tr>
                    <td><strong>#${esc(Formato.codigoPedido(p.codigo))}</strong></td>
                    <td>${Formato.dataHora(p.data_pedido)}</td>
                    <td>#${p.usuario_id}</td>
                    <td class="num">${p.itens.reduce((s, i) => s + i.quantidade, 0)}</td>
                    <td class="num"><strong>${Formato.moeda(p.total)}</strong></td>
                    <td><span class="status status-${p.status}">${STATUS_PEDIDO[p.status]}</span></td>
                    <td>${p.entrega ? `<span class="status status-${p.entrega.status}">${STATUS_ENTREGA[p.entrega.status]}</span>` : '<span class="texto-suave">-</span>'}</td>
                    <td><div class="acoes"><button class="btn btn-contorno btn-pequeno" data-ver="${p.id}"><i class="fa-solid fa-eye"></i> Detalhes</button></div></td></tr>`),
                'Nenhum pedido encontrado.')
        }
        $('#busca').addEventListener('input', e => { busca = e.target.value; render() })
        $('#filtro').addEventListener('change', e => { filtro = e.target.value; render() })
        $('#lista').addEventListener('click', (e) => {
            const ver = e.target.closest('[data-ver]')
            if(ver) modalPedido(Number(ver.dataset.ver))
        })
        render()
    }

    async function modalPedido(id){
        const modal = abrirModal({titulo: 'Detalhes do pedido', largo: true, conteudo: carregandoHTML()})
        const corpo = $('.modal-corpo', modal)

        async function render(){
            let pedido
            try{ pedido = (await api(`/pedido/consultar/${id}`, {auth: true})).pedido }
            catch(err){ corpo.innerHTML = `<div class="alerta alerta-erro">${esc(err.message)}</div>`; return }

            const entrega = pedido.entrega
            const cupom = dados.cupons?.find(c => c.id === pedido.cupom_id)
            const podeCancelar = ['PENDENTE', 'CONFIRMADO'].includes(pedido.status) && (!entrega || entrega.status === 'PREPARANDO')

            corpo.innerHTML = `
            <div class="detalhe-grid">
                <div><small>Código</small><strong style="font-size:.78rem;word-break:break-all">${esc(pedido.codigo)}</strong></div>
                <div><small>Status</small><span class="status status-${pedido.status}">${STATUS_PEDIDO[pedido.status]}</span></div>
                <div><small>Data</small><strong>${Formato.dataHora(pedido.data_pedido)}</strong></div>
                <div><small>Cliente (id)</small><strong>#${pedido.usuario_id}</strong></div>
            </div>

            ${tabela(
                [{titulo: 'Produto'}, {titulo: 'Qtd.', classe: 'num'}, {titulo: 'Preço unit.', classe: 'num'}, {titulo: 'Subtotal', classe: 'num'}],
                pedido.itens.map(i => `<tr><td>${esc(nomeProduto(i.produto_id))}</td><td class="num">${i.quantidade}</td>
                    <td class="num">${Formato.moeda(i.preco_unitario)}</td><td class="num">${Formato.moeda(i.subtotal)}</td></tr>`))}

            <div style="max-width:300px;margin:12px 0 0 auto;font-size:.9rem">
                <div class="linha-resumo"><span>Subtotal</span><span>${Formato.moeda(pedido.subtotal)}</span></div>
                <div class="linha-resumo"><span>Desconto ${cupom ? `(${esc(cupom.codigo)} - ${Number(cupom.percentual)}%)` : ''}</span><span class="texto-sucesso">- ${Formato.moeda(pedido.desconto)}</span></div>
                <div class="linha-resumo total"><span>Total</span><span>${Formato.moeda(pedido.total)}</span></div>
            </div>

            <div class="bloco"><h4><i class="fa-solid fa-location-dot"></i> Endereço de entrega</h4>
                <p>${esc(pedido.endereco_entrega || 'Não informado (pedido antigo)')}</p></div>

            <div class="bloco"><h4><i class="fa-solid fa-truck-fast"></i> Entrega</h4>
                ${entrega ? `
                    <div class="detalhe-grid" style="margin:0">
                        <div><small>Status</small><span class="status status-${entrega.status}">${STATUS_ENTREGA[entrega.status]}</span></div>
                        <div><small>Rastreio</small><strong>${esc(entrega.codigo_rastreio || '-')}</strong></div>
                        <div><small>Previsão</small><strong>${Formato.dataSimples(entrega.previsao_entrega)}</strong></div>
                        <div><small>Entregue em</small><strong>${Formato.dataHora(entrega.data_entrega)}</strong></div>
                    </div>
                    ${pedido.status === 'CONFIRMADO' ? `<button class="btn btn-azul btn-pequeno" style="margin-top:10px" data-acao="editar-entrega"><i class="fa-solid fa-pen"></i> Atualizar entrega</button>` : ''}`
                : pedido.status === 'CONFIRMADO'
                    ? `<p class="texto-suave" style="margin-bottom:10px">Este pedido ainda não tem entrega.</p>
                       <button class="btn btn-azul btn-pequeno" data-acao="criar-entrega"><i class="fa-solid fa-plus"></i> Criar entrega</button>`
                    : '<p class="texto-suave">A entrega pode ser criada depois que o pedido for confirmado.</p>'}
            </div>`

            const rodape = []
            if(pedido.status === 'PENDENTE') rodape.push('<button class="btn btn-sucesso" data-acao="confirmar"><i class="fa-solid fa-check"></i> Confirmar pedido</button>')
            if(pedido.status === 'CONFIRMADO' && entrega?.status === 'ENTREGUE') rodape.push('<button class="btn btn-sucesso" data-acao="concluir"><i class="fa-solid fa-flag-checkered"></i> Concluir pedido</button>')
            if(podeCancelar) rodape.push('<button class="btn btn-perigo" data-acao="cancelar"><i class="fa-solid fa-xmark"></i> Cancelar pedido</button>')

            let elRodape = $('.modal-rodape', modal)
            if(!elRodape){
                elRodape = document.createElement('div')
                elRodape.className = 'modal-rodape'
                modal.appendChild(elRodape)
            }
            elRodape.innerHTML = `${pedido.status === 'PENDENTE' ? '<span class="texto-suave" style="font-size:.8rem;margin-right:auto">Confirmar desconta o estoque.</span>' : ''}${rodape.join('')}<button class="btn btn-contorno" data-fechar>Fechar</button>`

            modal.pedido = pedido
        }

        modal.addEventListener('click', async (e) => {
            const b = e.target.closest('[data-acao]')
            if(!b) return
            const pedido = modal.pedido
            const acao = b.dataset.acao

            if(acao === 'editar-entrega') return modalEntrega(pedido.entrega, render)
            if(acao === 'criar-entrega'){
                return comCarregamento(b, async () => {
                    try{
                        await api('/entrega/cadastrar', {metodo: 'POST', auth: true, corpo: {pedido_id: pedido.id}})
                        toast('Entrega criada!', 'sucesso')
                        render()
                    }catch(err){ toast(err.message, 'erro') }
                })
            }

            const textos = {
                confirmar: ['Confirmar este pedido? O estoque dos produtos será descontado.', 'Confirmar', false],
                concluir: ['Concluir este pedido?', 'Concluir', false],
                cancelar: ['Cancelar este pedido? Se já estiver confirmado, o estoque será devolvido.', 'Cancelar pedido', true]
            }
            const [msg, botao, perigo] = textos[acao]
            if(!await confirmar(msg, {titulo: botao, textoBotao: botao, perigo})) return
            await comCarregamento(b, async () => {
                try{
                    const r = await api(`/pedido/${acao}/${pedido.id}`, {metodo: 'PATCH', auth: true})
                    toast(r.message, 'sucesso')
                    render()
                }catch(err){ toast(err.message, 'erro') }
            })
        })

        // Atualiza a tabela por tras do modal sem fecha-lo
        const observador = new MutationObserver(() => {
            if(!document.body.contains(modal)){
                observador.disconnect()
                recarregar()
            }
        })
        observador.observe(document.body, {childList: true})

        render()
    }

    // ============================================================
    // ENTREGAS
    // ============================================================
    const TRANSICOES_ENTREGA = {
        PREPARANDO: ['ENVIADO'],
        ENVIADO: ['EM_TRANSITO', 'ENTREGUE'],
        EM_TRANSITO: ['ENTREGUE'],
        ENTREGUE: [],
        CANCELADO: []
    }

    async function secaoEntregas(){
        await carregar('entregas', 'pedidos')
        let filtro = ''
        conteudo.innerHTML = `
        <div class="alerta alerta-info"><i class="fa-solid fa-circle-info"></i>
            <span>Entregas são criadas a partir de pedidos confirmados (em Pedidos &gt; Detalhes). O fluxo e: Preparando &rarr; Enviado &rarr; Em trânsito &rarr; Entregue.</span></div>
        <div class="ferramentas">
            <div class="filtros-linha">
                <select class="input" id="filtro">
                    <option value="">Todos os status</option>
                    ${Object.keys(STATUS_ENTREGA).map(s => `<option value="${s}">${STATUS_ENTREGA[s]}</option>`).join('')}
                </select>
            </div>
        </div>
        <div id="lista"></div>`

        function render(){
            const pedidosPorId = new Map(dados.pedidos.map(p => [p.id, p]))
            const lista = [...dados.entregas].filter(e => !filtro || e.status === filtro).sort((a, b) => b.id - a.id)
            $('#lista').innerHTML = tabela(
                [{titulo: 'Pedido'}, {titulo: 'Status'}, {titulo: 'Rastreio'}, {titulo: 'Previsão'}, {titulo: 'Endereço'}, {titulo: ''}],
                lista.map(e => {
                    const pedido = pedidosPorId.get(e.pedido_id)
                    const editavel = pedido?.status === 'CONFIRMADO'
                    return `<tr>
                    <td><strong>#${esc(Formato.codigoPedido(pedido?.codigo) || e.pedido_id)}</strong></td>
                    <td><span class="status status-${e.status}">${STATUS_ENTREGA[e.status]}</span></td>
                    <td>${esc(e.codigo_rastreio || '-')}</td>
                    <td>${Formato.dataSimples(e.previsao_entrega)}</td>
                    <td class="texto-suave" style="max-width:280px;font-size:.8rem">${esc(e.endereco_completo)}</td>
                    <td><div class="acoes">${editavel ? `<button class="btn btn-contorno btn-pequeno" data-editar="${e.id}"><i class="fa-solid fa-pen"></i> Atualizar</button>` : ''}</div></td></tr>`
                }),
                'Nenhuma entrega cadastrada.')
        }
        $('#filtro').addEventListener('change', e => { filtro = e.target.value; render() })
        $('#lista').addEventListener('click', (e) => {
            const b = e.target.closest('[data-editar]')
            if(b) modalEntrega(dados.entregas.find(x => x.id === Number(b.dataset.editar)), recarregar)
        })
        render()
    }

    function modalEntrega(entrega, aoSalvar){
        const proximos = TRANSICOES_ENTREGA[entrega.status] || []
        const modal = abrirModal({
            titulo: 'Atualizar entrega',
            conteudo: `
            <p style="margin-bottom:14px">Status atual: <span class="status status-${entrega.status}">${STATUS_ENTREGA[entrega.status]}</span></p>
            <form id="form-ent" novalidate>
                <div class="campo"><label for="en-status">Novo status</label>
                    <select id="en-status" ${proximos.length ? '' : 'disabled'}>
                        <option value="">Manter ${STATUS_ENTREGA[entrega.status]}</option>
                        ${proximos.map(s => `<option value="${s}">${STATUS_ENTREGA[s]}</option>`).join('')}
                    </select></div>
                <div class="linha-campos">
                    <div class="campo"><label for="en-rastreio">Código de rastreio</label><input id="en-rastreio" maxlength="80" value="${esc(entrega.codigo_rastreio || '')}"></div>
                    <div class="campo"><label for="en-previsao">Previsão de entrega</label><input id="en-previsao" type="date" value="${esc(entrega.previsao_entrega || '')}"></div>
                </div>
            </form>`,
            rodape: `<button class="btn btn-contorno" data-fechar>Cancelar</button>
                <button class="btn btn-primario" type="submit" form="form-ent"><i class="fa-solid fa-floppy-disk"></i> Salvar</button>`
        })
        $('#form-ent', modal).addEventListener('submit', async (e) => {
            e.preventDefault()
            const corpo = {}
            const status = $('#en-status', modal).value
            const rastreio = $('#en-rastreio', modal).value.trim()
            const previsao = $('#en-previsao', modal).value
            if(status) corpo.status = status
            if(rastreio !== (entrega.codigo_rastreio || '')) corpo.codigo_rastreio = rastreio || null
            if(previsao !== (entrega.previsao_entrega || '')) corpo.previsao_entrega = previsao || null
            if(!Object.keys(corpo).length) return toast('Nenhuma alteração.', 'info')
            await comCarregamento($('[type=submit]', modal), async () => {
                try{
                    await api(`/entrega/atualizar-parcial/${entrega.id}`, {metodo: 'PATCH', auth: true, corpo})
                    toast('Entrega atualizada!', 'sucesso')
                    modal.fechar()
                    if(aoSalvar) aoSalvar()
                }catch(err){ toast(err.message, 'erro') }
            })
        })
    }

    // ============================================================
    // CUPONS
    // ============================================================
    async function secaoCupons(){
        await carregar('cupons')
        const agora = new Date()
        const situacao = (c) => {
            if(!c.ativo) return ['Inativo', 'status-CANCELADO']
            if(c.expira_em && new Date(c.expira_em) <= agora) return ['Expirado', 'status-CANCELADO']
            if(c.limite_usos !== null && c.usos_realizados >= c.limite_usos) return ['Esgotado', 'status-PENDENTE']
            return ['Válido', 'status-CONCLUIDO']
        }
        conteudo.innerHTML = `<div id="sec">
        <div class="ferramentas">
            <span class="texto-suave">O uso do cupom é contabilizado quando o pedido é confirmado.</span>
            <button class="btn btn-primario" id="novo"><i class="fa-solid fa-plus"></i> Novo cupom</button>
        </div>
        ${tabela(
            [{titulo: 'Código'}, {titulo: 'Desconto', classe: 'num'}, {titulo: 'Usos', classe: 'num'}, {titulo: 'Validade'}, {titulo: 'Situação'}, {titulo: ''}],
            dados.cupons.map(c => {
                const [texto, classe] = situacao(c)
                return `<tr>
                <td><strong style="font-family:monospace;font-size:.95rem">${esc(c.codigo)}</strong></td>
                <td class="num"><strong>${Number(c.percentual)}%</strong></td>
                <td class="num">${c.usos_realizados}${c.limite_usos !== null ? ' / ' + c.limite_usos : ' <span class="texto-suave">(sem limite)</span>'}</td>
                <td>${c.expira_em ? Formato.dataHora(c.expira_em) : '<span class="texto-suave">Sem validade</span>'}</td>
                <td><span class="status ${classe}">${texto}</span></td>
                <td><div class="acoes">
                    <button class="btn btn-contorno btn-pequeno" data-alternar="${c.id}">${c.ativo ? '<i class="fa-solid fa-toggle-on"></i> Desativar' : '<i class="fa-solid fa-toggle-off"></i> Ativar'}</button>
                    <button class="btn btn-contorno btn-pequeno btn-icone" data-editar="${c.id}" title="Editar"><i class="fa-solid fa-pen"></i></button>
                </div></td></tr>`
            }),
            'Nenhum cupom cadastrado.')}</div>`

        $('#novo').addEventListener('click', () => modalCupom())
        $('#sec').addEventListener('click', async (e) => {
            const editar = e.target.closest('[data-editar]')
            const alternar = e.target.closest('[data-alternar]')
            if(editar) modalCupom(dados.cupons.find(c => c.id === Number(editar.dataset.editar)))
            if(alternar){
                const c = dados.cupons.find(x => x.id === Number(alternar.dataset.alternar))
                try{
                    await api(`/cupom/atualizar-parcial/${c.id}`, {metodo: 'PATCH', auth: true, corpo: {ativo: !c.ativo}})
                    toast(c.ativo ? 'Cupom desativado.' : 'Cupom ativado.', 'sucesso')
                    recarregar()
                }catch(err){ toast(err.message, 'erro') }
            }
        })
    }

    function paraDatetimeLocal(valor){
        if(!valor) return ''
        const d = new Date(valor)
        const pad = (n) => String(n).padStart(2, '0')
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
    }

    function modalCupom(cupom = null){
        const modal = abrirModal({
            titulo: cupom ? 'Editar cupom' : 'Novo cupom',
            conteudo: `
            <form id="form-cupom" novalidate>
                <div class="linha-campos">
                    <div class="campo"><label for="cu-codigo">Código *</label><input id="cu-codigo" maxlength="40" required value="${esc(cupom?.codigo || '')}" style="text-transform:uppercase" placeholder="EX.: KATCHAU10">
                        <span class="ajuda">3 a 40 letras, números, _ ou -</span></div>
                    <div class="campo"><label for="cu-perc">Desconto (%) *</label><input id="cu-perc" type="number" min="0.01" max="100" step="0.01" required value="${esc(cupom ? Number(cupom.percentual) : '')}"></div>
                </div>
                <div class="linha-campos">
                    <div class="campo"><label for="cu-limite">Limite de usos</label><input id="cu-limite" type="number" min="1" step="1" value="${esc(cupom?.limite_usos ?? '')}">
                        <span class="ajuda">Vazio = sem limite${cupom ? `. Já usado ${cupom.usos_realizados}x.` : ''}</span></div>
                    <div class="campo"><label for="cu-expira">Expira em</label><input id="cu-expira" type="datetime-local" value="${paraDatetimeLocal(cupom?.expira_em)}">
                        <span class="ajuda">Vazio = sem validade</span></div>
                </div>
                <label class="filtro-opcao"><input type="checkbox" id="cu-ativo" ${cupom ? (cupom.ativo ? 'checked' : '') : 'checked'}> Cupom ativo</label>
            </form>`,
            rodape: `<button class="btn btn-contorno" data-fechar>Cancelar</button>
                <button class="btn btn-primario" type="submit" form="form-cupom"><i class="fa-solid fa-floppy-disk"></i> Salvar</button>`
        })
        $('#form-cupom', modal).addEventListener('submit', async (e) => {
            e.preventDefault()
            const codigo = $('#cu-codigo', modal).value.trim().toUpperCase()
            const percentual = Number($('#cu-perc', modal).value)
            const limite = $('#cu-limite', modal).value
            const expira = $('#cu-expira', modal).value
            if(!/^[A-Z0-9_-]{3,40}$/.test(codigo)) return toast('Código inválido: use 3 a 40 letras, números, _ ou -.', 'erro')
            if(!(percentual > 0 && percentual <= 100)) return toast('O desconto deve ser maior que 0 e no máximo 100%.', 'erro')

            const corpo = {
                codigo,
                percentual,
                limite_usos: limite === '' ? null : Number(limite),
                expira_em: expira === '' ? null : new Date(expira).toISOString(),
                ativo: $('#cu-ativo', modal).checked
            }
            if(!cupom){
                if(corpo.limite_usos === null) delete corpo.limite_usos
                if(corpo.expira_em === null) delete corpo.expira_em
            }
            await comCarregamento($('[type=submit]', modal), async () => {
                try{
                    if(cupom) await api(`/cupom/atualizar-parcial/${cupom.id}`, {metodo: 'PATCH', auth: true, corpo})
                    else await api('/cupom/cadastrar', {metodo: 'POST', auth: true, corpo})
                    toast('Cupom salvo!', 'sucesso')
                    modal.fechar()
                    recarregar()
                }catch(err){ toast(err.message, 'erro') }
            })
        })
    }

    // ---------------- Inicio ----------------
    window.addEventListener('hashchange', () => {
        const nome = location.hash.slice(1)
        if(nome !== secaoAtual) abrir(nome)
    })
    abrir(location.hash.slice(1) || 'dashboard')
})()
