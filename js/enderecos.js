// ============================================================
// Formulario de endereco (com preenchimento automatico pelo CEP via ViaCEP)
// ============================================================

const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO']

function enderecoTexto(e){
    return [
        `${e.rua}, ${e.numero}`,
        e.complemento,
        e.bairro,
        `${e.cidade}/${e.uf}`,
        `CEP ${Formato.cep(e.cep)}`
    ].filter(Boolean).join(' - ')
}

async function buscarCep(cep){
    const resposta = await fetch(`https://viacep.com.br/ws/${cep}/json/`)
    const dados = await resposta.json()
    if(dados.erro) throw new Error('CEP não encontrado.')
    return dados
}

// Abre o modal de cadastro/edicao. Resolve com o endereco salvo (ou null se fechar)
function modalEndereco(atual = null){
    return new Promise((resolve) => {
        let salvo = null
        const modal = abrirModal({
            titulo: atual ? 'Editar endereço' : 'Novo endereço',
            conteudo: `
            <form id="form-endereco" novalidate>
                <div class="linha-campos">
                    <div class="campo">
                        <label for="cep">CEP *</label>
                        <input id="cep" name="cep" inputmode="numeric" maxlength="9" placeholder="00000-000" required value="${esc(Formato.cep(atual?.cep || ''))}">
                        <span class="ajuda" id="cep-ajuda">Digite o CEP para preencher o endereço.</span>
                    </div>
                    <div class="campo">
                        <label for="uf">UF *</label>
                        <select id="uf" name="uf" required>
                            <option value="">Selecione</option>
                            ${UFS.map(uf => `<option ${atual?.uf === uf ? 'selected' : ''}>${uf}</option>`).join('')}
                        </select>
                    </div>
                </div>
                <div class="campo">
                    <label for="rua">Rua *</label>
                    <input id="rua" name="rua" maxlength="70" required value="${esc(atual?.rua || '')}">
                </div>
                <div class="linha-campos">
                    <div class="campo">
                        <label for="numero">Número *</label>
                        <input id="numero" name="numero" type="number" min="0" step="1" required value="${esc(atual?.numero ?? '')}">
                    </div>
                    <div class="campo">
                        <label for="complemento">Complemento</label>
                        <input id="complemento" name="complemento" maxlength="30" value="${esc(atual?.complemento || '')}">
                    </div>
                </div>
                <div class="linha-campos">
                    <div class="campo">
                        <label for="bairro">Bairro *</label>
                        <input id="bairro" name="bairro" maxlength="30" required value="${esc(atual?.bairro || '')}">
                    </div>
                    <div class="campo">
                        <label for="cidade">Cidade *</label>
                        <input id="cidade" name="cidade" maxlength="30" required value="${esc(atual?.cidade || '')}">
                    </div>
                </div>
            </form>`,
            rodape: `
                <button class="btn btn-contorno" data-fechar>Cancelar</button>
                <button class="btn btn-primario" form="form-endereco" type="submit"><i class="fa-solid fa-floppy-disk"></i> Salvar endereço</button>`
        })

        const form = $('#form-endereco', modal)
        const campoCep = form.cep

        campoCep.addEventListener('input', async () => {
            let v = campoCep.value.replace(/\D/g, '').slice(0, 8)
            campoCep.value = v.length > 5 ? `${v.slice(0, 5)}-${v.slice(5)}` : v
            if(v.length !== 8) return
            const ajuda = $('#cep-ajuda', modal)
            ajuda.textContent = 'Buscando endereço...'
            try{
                const dados = await buscarCep(v)
                form.rua.value = (dados.logradouro || '').slice(0, 70)
                form.bairro.value = (dados.bairro || '').slice(0, 30)
                form.cidade.value = (dados.localidade || '').slice(0, 30)
                form.uf.value = dados.uf || ''
                ajuda.textContent = 'Endereço encontrado. Confira e informe o número.'
                form.numero.focus()
            }catch(err){
                ajuda.textContent = err.message === 'CEP não encontrado.' ? err.message + ' Preencha manualmente.' : 'Não foi possível consultar o CEP. Preencha manualmente.'
            }
        })

        form.addEventListener('submit', async (e) => {
            e.preventDefault()
            const dados = {
                cep: form.cep.value.replace(/\D/g, ''),
                rua: form.rua.value.trim(),
                numero: form.numero.value === '' ? '' : Number(form.numero.value),
                complemento: form.complemento.value.trim() || null,
                bairro: form.bairro.value.trim(),
                cidade: form.cidade.value.trim(),
                uf: form.uf.value
            }
            if(dados.cep.length !== 8) return toast('Informe um CEP com 8 dígitos.', 'erro')
            if(!dados.rua || dados.numero === '' || !Number.isInteger(dados.numero) || !dados.bairro || !dados.cidade || !dados.uf){
                return toast('Preencha todos os campos obrigatórios.', 'erro')
            }
            await comCarregamento($('[type=submit]', modal), async () => {
                try{
                    const resposta = atual
                        ? await api(`/endereco/atualizar-parcial/${atual.id}`, {metodo: 'PATCH', auth: true, corpo: dados})
                        : await api('/endereco/cadastrar', {metodo: 'POST', auth: true, corpo: dados})
                    salvo = resposta.endereco
                    toast('Endereço salvo!', 'sucesso')
                    modal.fechar()
                }catch(err){ toast(err.message, 'erro') }
            })
        })

        const observador = new MutationObserver(() => {
            if(!document.body.contains(modal)){
                observador.disconnect()
                resolve(salvo)
            }
        })
        observador.observe(document.body, {childList: true})
    })
}
