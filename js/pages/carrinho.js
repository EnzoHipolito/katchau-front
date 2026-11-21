(async () => {
    const conteudo = $('#conteudo')
    conteudo.innerHTML = carregandoHTML()
    montarLayout()

    let produtos = []
    let enderecos = []
    let enderecoSelecionado = null
    let cupomAplicado = null // {codigo, percentual}

    try{
        produtos = (await api('/produto/listar')).produtos
    }catch(err){
        conteudo.innerHTML = vazioHTML({icone: 'fa-plug-circle-xmark', titulo: 'Não foi possível carregar o carrinho', texto: esc(err.message)})
        return
    }

    if(Auth.logado()){
        try{
            enderecos = (await api('/endereco/listar', {auth: true})).enderecos
            enderecoSelecionado = enderecos[0]?.id || null
        }catch{}
    }

    renderizar()
    document.addEventListener('carrinho:alterado', renderizar)

    function linhas(){
        return Carrinho.itens().map(item => ({
            ...item,
            produto: produtos.find(p => p.id === item.produto_id) || null
        }))
    }

    function renderizar(){
        const itens = linhas()
        if(!itens.length){
            conteudo.innerHTML = `<div class="cartao">${vazioHTML({
                icone: 'fa-cart-shopping',
                titulo: 'Seu carrinho está vazio',
                texto: 'Navegue pela loja e adicione produtos.',
                botao: '<a href="produtos.html" class="btn btn-primario"><i class="fa-solid fa-store"></i> Ver produtos</a>'
            })}</div>`
            return
        }

        const validos = itens.filter(i => i.produto)
        const problemas = itens.filter(i => !i.produto || i.quantidade > quantidadeEstoque(i.produto))
        const subtotal = validos.reduce((soma, i) => soma + Number(i.produto.preco) * i.quantidade, 0)
        const usuario = Auth.usuario()
        const cupomAtual = cupomAplicado ? cupomAplicado.codigo : ($('#cupom')?.value || '')
        // Mesma conta do servidor (centavos). O valor final e recalculado no checkout.
        const desconto = cupomAplicado ? Math.round(Math.round(subtotal * 100) * Math.round(cupomAplicado.percentual * 100) / 10000) / 100 : 0

        conteudo.innerHTML = `
        <div class="carrinho">
            <div class="cartao">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                    <strong>${Carrinho.quantidadeTotal()} ite${Carrinho.quantidadeTotal() === 1 ? 'm' : 'ns'}</strong>
                    <button class="btn btn-contorno btn-pequeno" id="esvaziar"><i class="fa-solid fa-trash"></i> Esvaziar</button>
                </div>
                ${itens.map(i => i.produto ? itemHTML(i) : `
                    <div class="item-carrinho">
                        <div class="img"><div class="sem-imagem"><i class="fa-regular fa-image"></i></div></div>
                        <div><h3>Produto indisponível</h3><span class="texto-perigo" style="font-size:.85rem">Este produto não está mais à venda.</span></div>
                        <div class="preco-item"><button class="link-remover" data-remover="${i.produto_id}"><i class="fa-solid fa-trash"></i> Remover</button></div>
                    </div>`).join('')}
            </div>

            <aside class="resumo">
                ${usuario ? `
                <div class="cartao" style="margin-bottom:16px">
                    <h2><i class="fa-solid fa-location-dot" style="color:var(--laranja)"></i> Endereço de entrega</h2>
                    ${enderecos.length ? enderecos.map(e => `
                        <label class="endereco-opcao">
                            <input type="radio" name="endereco" value="${e.id}" ${e.id === enderecoSelecionado ? 'checked' : ''}>
                            <span>${esc(enderecoTexto(e))}</span>
                        </label>`).join('') : '<p class="texto-suave" style="font-size:.88rem;margin-bottom:10px">Você ainda não tem endereços cadastrados.</p>'}
                    <button class="btn btn-contorno btn-bloco btn-pequeno" id="novo-endereco"><i class="fa-solid fa-plus"></i> Adicionar endereço</button>
                </div>` : ''}

                <div class="cartao">
                    <h2>Resumo do pedido</h2>
                    <div class="linha-resumo"><span>Subtotal</span><span>${Formato.moeda(subtotal)}</span></div>
                    ${cupomAplicado ? `<div class="linha-resumo texto-sucesso"><span>Desconto (${esc(cupomAplicado.codigo)} - ${cupomAplicado.percentual}%)</span><span>- ${Formato.moeda(desconto)}</span></div>` : ''}
                    <div class="linha-resumo total"><span>Total</span><span>${Formato.moeda(subtotal - desconto)}</span></div>

                    <div class="campo" style="margin-top:16px">
                        <label for="cupom"><i class="fa-solid fa-ticket"></i> Cupom de desconto</label>
                        <div style="display:flex;gap:8px">
                            <input class="input" id="cupom" maxlength="40" placeholder="Digite o código" value="${esc(cupomAtual)}" style="text-transform:uppercase" ${cupomAplicado ? 'disabled' : ''}>
                            ${cupomAplicado
                                ? '<button type="button" class="btn btn-contorno" id="remover-cupom">Remover</button>'
                                : `<button type="button" class="btn btn-azul" id="aplicar-cupom" ${usuario ? '' : 'disabled'}>Aplicar</button>`}
                        </div>
                        <span class="ajuda">${usuario ? 'O desconto é confirmado novamente ao finalizar o pedido.' : 'Entre na sua conta para aplicar um cupom.'}</span>
                    </div>

                    ${problemas.length ? '<div class="alerta alerta-aviso"><i class="fa-solid fa-triangle-exclamation"></i> Ajuste os itens indisponíveis ou acima do estoque para continuar.</div>' : ''}

                    ${usuario
                        ? `<button class="btn btn-primario btn-bloco btn-grande" id="finalizar" ${problemas.length ? 'disabled' : ''}><i class="fa-solid fa-lock"></i> Finalizar pedido</button>`
                        : `<a class="btn btn-primario btn-bloco btn-grande" href="login.html?voltar=carrinho.html"><i class="fa-solid fa-right-to-bracket"></i> Entrar para finalizar</a>`}
                    <a href="produtos.html" class="btn btn-contorno btn-bloco" style="margin-top:10px">Continuar comprando</a>
                </div>
            </aside>
        </div>`

        ligarEventos()
    }

    function itemHTML(i){
        const p = i.produto
        const disponivel = quantidadeEstoque(p)
        return `
        <div class="item-carrinho">
            <a class="img" href="produto.html?id=${p.id}">${imagemHTML(imagemPrincipal(p), p.nome)}</a>
            <div>
                <a href="produto.html?id=${p.id}"><h3>${esc(p.nome)}</h3></a>
                <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px">
                    <div class="qtd">
                        <button type="button" data-menos="${p.id}" aria-label="Diminuir">-</button>
                        <input type="number" value="${i.quantidade}" min="1" max="${disponivel}" data-qtd="${p.id}" aria-label="Quantidade">
                        <button type="button" data-mais="${p.id}" aria-label="Aumentar">+</button>
                    </div>
                    <button class="link-remover" data-remover="${p.id}"><i class="fa-solid fa-trash"></i> Remover</button>
                </div>
                ${i.quantidade > disponivel ? `<div class="texto-perigo" style="font-size:.8rem;margin-top:6px">${disponivel ? `Apenas ${disponivel} un. disponíveis.` : 'Produto esgotado.'}</div>` : ''}
            </div>
            <div class="preco-item">
                <strong>${Formato.moeda(Number(p.preco) * i.quantidade)}</strong>
                <small>${Formato.moeda(p.preco)} / un.</small>
            </div>
        </div>`
    }

    function ligarEventos(){
        $$('[data-remover]').forEach(b => b.addEventListener('click', () => Carrinho.remover(Number(b.dataset.remover))))
        $$('[data-mais]').forEach(b => b.addEventListener('click', () => {
            const id = Number(b.dataset.mais)
            const item = Carrinho.itens().find(i => i.produto_id === id)
            const produto = produtos.find(p => p.id === id)
            if(item.quantidade + 1 > quantidadeEstoque(produto)) return toast('Quantidade máxima em estoque atingida.', 'erro')
            Carrinho.definir(id, item.quantidade + 1)
        }))
        $$('[data-menos]').forEach(b => b.addEventListener('click', () => {
            const id = Number(b.dataset.menos)
            const item = Carrinho.itens().find(i => i.produto_id === id)
            if(item.quantidade > 1) Carrinho.definir(id, item.quantidade - 1)
        }))
        $$('[data-qtd]').forEach(campo => campo.addEventListener('change', () => {
            const id = Number(campo.dataset.qtd)
            const produto = produtos.find(p => p.id === id)
            const qtd = Math.min(Math.max(Math.floor(Number(campo.value)) || 1, 1), Math.max(quantidadeEstoque(produto), 1))
            Carrinho.definir(id, qtd)
        }))
        $('#esvaziar').addEventListener('click', async () => {
            if(await confirmar('Remover todos os itens do carrinho?', {titulo: 'Esvaziar carrinho', textoBotao: 'Esvaziar', perigo: true})) Carrinho.limpar()
        })
        $$('input[name=endereco]').forEach(r => r.addEventListener('change', () => { enderecoSelecionado = Number(r.value) }))
        $('#novo-endereco')?.addEventListener('click', async () => {
            const novo = await modalEndereco()
            if(novo){
                enderecos.push(novo)
                enderecoSelecionado = novo.id
                renderizar()
            }
        })
        $('#finalizar')?.addEventListener('click', finalizar)
        $('#remover-cupom')?.addEventListener('click', () => { cupomAplicado = null; renderizar() })
        $('#aplicar-cupom')?.addEventListener('click', aplicarCupom)
        $('#cupom')?.addEventListener('keydown', (e) => { if(e.key === 'Enter') aplicarCupom() })
    }

    async function aplicarCupom(){
        const codigo = $('#cupom').value.trim()
        if(!codigo) return toast('Digite o código do cupom.', 'erro')
        const subtotal = linhas().filter(i => i.produto).reduce((soma, i) => soma + Number(i.produto.preco) * i.quantidade, 0)
        await comCarregamento($('#aplicar-cupom'), async () => {
            try{
                const {cupom} = await api('/cupom/validar', {metodo: 'POST', auth: true, corpo: {codigo, subtotal}})
                cupomAplicado = cupom
                toast(`Cupom ${cupom.codigo} aplicado!`, 'sucesso')
                renderizar()
            }catch(err){
                if(err.status === 401) return location.href = 'login.html?voltar=carrinho.html'
                toast(err.message, 'erro')
            }
        })
    }

    async function finalizar(){
        if(!enderecoSelecionado) return toast('Selecione ou cadastre um endereço de entrega.', 'erro')
        const cupom = cupomAplicado ? cupomAplicado.codigo : $('#cupom').value.trim()
        const corpo = {
            itens: Carrinho.itens().map(i => ({produto_id: i.produto_id, quantidade: i.quantidade})),
            endereco_id: enderecoSelecionado
        }
        if(cupom) corpo.cupom_codigo = cupom

        await comCarregamento($('#finalizar'), async () => {
            try{
                const {pedido} = await api('/pedido/checkout', {metodo: 'POST', auth: true, corpo})
                Carrinho.limpar()
                location.href = `conta.html?novo=${pedido.id}`
            }catch(err){
                if(err.status === 401) return location.href = 'login.html?voltar=carrinho.html'
                toast(err.message, 'erro')
            }
        })
    }
})()
