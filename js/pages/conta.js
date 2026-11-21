(async () => {
    if(!exigirLogin()) return
    montarLayout()

    const usuario = Auth.usuario()
    const painel = $('#painel')
    $('#nome-usuario').textContent = usuario.nome

    let produtosPorId = new Map()
    try{
        const {produtos} = await api('/produto/listar')
        produtosPorId = new Map(produtos.map(p => [p.id, p]))
    }catch{}

    const abas = {pedidos: abaPedidos, enderecos: abaEnderecos, dados: abaDados}

    function abrir(aba){
        if(!abas[aba]) aba = 'pedidos'
        $$('[data-aba]').forEach(b => b.classList.toggle('ativo', b.dataset.aba === aba))
        history.replaceState(null, '', `conta.html${aba === 'pedidos' ? '' : '#' + aba}`)
        abas[aba]()
    }

    $$('[data-aba]').forEach(b => b.addEventListener('click', () => abrir(b.dataset.aba)))
    $('[data-sair-conta]').addEventListener('click', () => { Auth.sair(); location.href = 'index.html' })

    const novo = parametro('novo')
    abrir(location.hash.slice(1) || 'pedidos')
    // links do menu do header (conta.html#enderecos etc.) quando ja estamos nesta pagina
    window.addEventListener('hashchange', () => abrir(location.hash.slice(1) || 'pedidos'))

    // ---------------- Pedidos ----------------
    async function abaPedidos(){
        painel.innerHTML = carregandoHTML()
        let pedidos
        try{
            pedidos = (await api('/pedido/meus', {auth: true})).pedidos
        }catch(err){
            if(err.status === 401) return exigirLogin()
            painel.innerHTML = `<div class="alerta alerta-erro">${esc(err.message)}</div>`
            return
        }

        painel.innerHTML = `
            <div class="secao-titulo"><h2><i class="fa-solid fa-box"></i> Meus pedidos</h2></div>
            ${novo ? `<div class="alerta alerta-sucesso"><i class="fa-solid fa-circle-check"></i>
                <span><strong>Pedido realizado com sucesso!</strong> Ele fica pendente até ser confirmado pela loja.</span></div>` : ''}
            ${pedidos.length ? pedidos.map(pedidoHTML).join('') : vazioHTML({
                icone: 'fa-box-open',
                titulo: 'Você ainda não fez pedidos',
                botao: '<a href="produtos.html" class="btn btn-primario">Ir às compras</a>'
            })}`

        $$('[data-cancelar]', painel).forEach(b => b.addEventListener('click', async () => {
            if(!await confirmar('Deseja realmente cancelar este pedido?', {titulo: 'Cancelar pedido', textoBotao: 'Cancelar pedido', perigo: true})) return
            await comCarregamento(b, async () => {
                try{
                    await api(`/pedido/cancelar/${b.dataset.cancelar}`, {metodo: 'PATCH', auth: true})
                    toast('Pedido cancelado.', 'sucesso')
                    abaPedidos()
                }catch(err){ toast(err.message, 'erro') }
            })
        }))
    }

    function pedidoHTML(p){
        const destaque = String(p.id) === novo
        const podeCancelar = ['PENDENTE', 'CONFIRMADO'].includes(p.status) && (!p.entrega || p.entrega.status === 'PREPARANDO')
        return `
        <div class="pedido-card" style="${destaque ? 'border-color:var(--laranja)' : ''}">
            <div class="pedido-topo">
                <div><small>Pedido</small><strong>#${esc(Formato.codigoPedido(p.codigo))}</strong></div>
                <div><small>Data</small><strong>${Formato.dataHora(p.data_pedido)}</strong></div>
                <div><small>Total</small><strong>${Formato.moeda(p.total)}</strong></div>
                <div><span class="status status-${p.status}">${STATUS_PEDIDO[p.status] || p.status}</span></div>
            </div>
            <div class="pedido-corpo">
                ${p.itens.map(i => {
                    const prod = produtosPorId.get(i.produto_id)
                    return `<div class="pedido-item">
                        <span>${i.quantidade}x ${prod ? `<a href="produto.html?id=${i.produto_id}" style="color:var(--azul)">${esc(prod.nome)}</a>` : `Produto #${i.produto_id}`}
                        ${prod && p.status !== 'CANCELADO' ? `<a href="produto.html?id=${i.produto_id}#avaliacoes" class="texto-suave" style="font-size:.78rem;margin-left:6px"><i class="fa-solid fa-star" style="color:var(--amarelo)"></i> Avaliar</a>` : ''}</span>
                        <strong>${Formato.moeda(i.subtotal)}</strong>
                    </div>`
                }).join('')}
                <div style="border-top:1px solid var(--borda);margin-top:8px;padding-top:8px;font-size:.88rem">
                    <div class="pedido-item"><span class="texto-suave">Subtotal</span><span>${Formato.moeda(p.subtotal)}</span></div>
                    ${Number(p.desconto) > 0 ? `<div class="pedido-item"><span class="texto-suave">Desconto (cupom)</span><span class="texto-sucesso">- ${Formato.moeda(p.desconto)}</span></div>` : ''}
                    <div class="pedido-item"><strong>Total</strong><strong style="color:var(--laranja)">${Formato.moeda(p.total)}</strong></div>
                </div>
                ${p.endereco_entrega ? `<p class="texto-suave" style="font-size:.82rem;margin-top:8px"><i class="fa-solid fa-location-dot"></i> ${esc(p.endereco_entrega)}</p>` : ''}
                ${entregaHTML(p.entrega)}
            </div>
            ${podeCancelar ? `<div class="pedido-rodape">
                <span class="texto-suave" style="font-size:.82rem">Você pode cancelar enquanto o pedido não for enviado.</span>
                <button class="btn btn-contorno btn-pequeno" data-cancelar="${p.id}"><i class="fa-solid fa-xmark"></i> Cancelar pedido</button>
            </div>` : ''}
        </div>`
    }

    function entregaHTML(entrega){
        if(!entrega) return ''
        if(entrega.status === 'CANCELADO') return '<p style="margin-top:10px"><span class="status status-CANCELADO">Entrega cancelada</span></p>'
        const passos = ['PREPARANDO', 'ENVIADO', 'EM_TRANSITO', 'ENTREGUE']
        const atual = passos.indexOf(entrega.status)
        return `
        <div style="margin-top:12px;padding:12px;background:var(--fundo);border-radius:8px">
            <strong style="font-size:.88rem"><i class="fa-solid fa-truck-fast" style="color:var(--laranja)"></i> Entrega</strong>
            <div class="rastreio">
                ${passos.map((s, i) => `<div class="passo ${i <= atual ? 'feito' : ''}">${STATUS_ENTREGA[s]}</div>`).join('')}
            </div>
            <div style="font-size:.82rem;display:flex;flex-wrap:wrap;gap:16px;margin-top:6px">
                ${entrega.codigo_rastreio ? `<span>Rastreio: <strong>${esc(entrega.codigo_rastreio)}</strong></span>` : ''}
                ${entrega.previsao_entrega ? `<span>Previsão: <strong>${Formato.dataSimples(entrega.previsao_entrega)}</strong></span>` : ''}
                ${entrega.data_entrega ? `<span>Entregue em: <strong>${Formato.dataHora(entrega.data_entrega)}</strong></span>` : ''}
            </div>
        </div>`
    }

    // ---------------- Enderecos ----------------
    async function abaEnderecos(){
        painel.innerHTML = carregandoHTML()
        let enderecos
        try{
            enderecos = (await api('/endereco/listar', {auth: true})).enderecos
        }catch(err){
            if(err.status === 401) return exigirLogin()
            painel.innerHTML = `<div class="alerta alerta-erro">${esc(err.message)}</div>`
            return
        }

        painel.innerHTML = `
            <div class="secao-titulo">
                <h2><i class="fa-solid fa-location-dot"></i> Meus endereços</h2>
                <button class="btn btn-primario btn-pequeno" id="novo"><i class="fa-solid fa-plus"></i> Novo endereço</button>
            </div>
            ${enderecos.length ? enderecos.map(e => `
                <div class="endereco-card">
                    <div>
                        <p><strong>${esc(e.rua)}, ${esc(e.numero)}</strong>${e.complemento ? ' - ' + esc(e.complemento) : ''}</p>
                        <small>${esc(e.bairro)} - ${esc(e.cidade)}/${esc(e.uf)} - CEP ${Formato.cep(e.cep)}</small>
                    </div>
                    <div style="display:flex;gap:6px;align-items:flex-start">
                        <button class="btn btn-contorno btn-icone btn-pequeno" data-editar="${e.id}" title="Editar"><i class="fa-solid fa-pen"></i></button>
                        <button class="btn btn-contorno btn-icone btn-pequeno" data-apagar="${e.id}" title="Apagar"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>`).join('') : vazioHTML({icone: 'fa-map-location-dot', titulo: 'Nenhum endereço cadastrado', texto: 'Cadastre um endereço para finalizar seus pedidos.'})}`

        $('#novo').addEventListener('click', async () => { if(await modalEndereco()) abaEnderecos() })
        $$('[data-editar]', painel).forEach(b => b.addEventListener('click', async () => {
            const endereco = enderecos.find(e => e.id === Number(b.dataset.editar))
            if(await modalEndereco(endereco)) abaEnderecos()
        }))
        $$('[data-apagar]', painel).forEach(b => b.addEventListener('click', async () => {
            if(!await confirmar('Deseja apagar este endereço?', {titulo: 'Apagar endereço', textoBotao: 'Apagar', perigo: true})) return
            try{
                await api(`/endereco/apagar/${b.dataset.apagar}`, {metodo: 'DELETE', auth: true})
                toast('Endereço apagado.', 'sucesso')
                abaEnderecos()
            }catch(err){ toast(err.message, 'erro') }
        }))
    }

    // ---------------- Dados ----------------
    async function abaDados(){
        painel.innerHTML = carregandoHTML()
        let dadosUsuario = usuario
        try{
            dadosUsuario = (await api('/auth/me', {auth: true})).usuario
        }catch(err){
            if(err.status === 401) return location.href = 'login.html?voltar=conta.html'
        }
        const u = dadosUsuario
        const cpf = u.cpf ? u.cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : ''
        painel.innerHTML = `
            <div class="secao-titulo"><h2><i class="fa-solid fa-id-card"></i> Meus dados</h2></div>
            <div class="linha-campos">
                <div class="campo"><label>Nome</label><input value="${esc(u.nome)}" disabled></div>
                <div class="campo"><label>Email</label><input value="${esc(u.email)}" disabled></div>
            </div>
            <div class="linha-campos">
                ${cpf ? `<div class="campo"><label>CPF</label><input value="${esc(cpf)}" disabled></div>` : ''}
                ${u.createdAt ? `<div class="campo"><label>Cliente desde</label><input value="${esc(Formato.data(u.createdAt))}" disabled></div>` : ''}
            </div>
            <div class="campo"><label>Tipo de conta</label><input value="${u.perfil === 'ADMIN' ? 'Administrador' : 'Cliente'}" disabled></div>
            ${u.perfil === 'ADMIN' ? '<a href="admin/index.html" class="btn btn-escuro"><i class="fa-solid fa-gauge-high"></i> Abrir painel administrativo</a>' : ''}`
    }
})()
