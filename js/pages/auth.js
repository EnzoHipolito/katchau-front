(() => {
    montarLayout()

    const form = $('#form')
    const cadastro = Boolean(form.cpf)

    // Pagina de retorno apos login (apenas paginas locais)
    const voltarParam = parametro('voltar') || ''
    const voltar = /^[a-z]+\.html([?#].*)?$/i.test(voltarParam) ? voltarParam : ''

    if(voltar){
        const link = $(cadastro ? '#link-login' : '#link-cadastro')
        link.href += `?voltar=${encodeURIComponent(voltar)}`
    }

    if(Auth.logado()){
        location.href = voltar || 'index.html'
        return
    }

    $$('[data-ver-senha]').forEach(botao => botao.addEventListener('click', () => {
        const campo = botao.previousElementSibling
        const mostrar = campo.type === 'password'
        campo.type = mostrar ? 'text' : 'password'
        botao.innerHTML = `<i class="fa-solid ${mostrar ? 'fa-eye-slash' : 'fa-eye'}"></i>`
    }))

    if(cadastro){
        form.cpf.addEventListener('input', () => {
            const v = form.cpf.value.replace(/\D/g, '').slice(0, 11)
            form.cpf.value = v
                .replace(/^(\d{3})(\d)/, '$1.$2')
                .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
                .replace(/\.(\d{3})(\d)/, '.$1-$2')
        })
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault()
        const email = form.email.value.trim()
        const senha = form.senha.value

        if(cadastro){
            const nome = form.nome.value.trim()
            const cpf = form.cpf.value.replace(/\D/g, '')
            if(!nome) return toast('Informe seu nome.', 'erro')
            if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast('Informe um email válido.', 'erro')
            if(cpf.length !== 11) return toast('O CPF deve ter 11 dígitos.', 'erro')
            if(senha.length < 8) return toast('A senha deve ter ao menos 8 caracteres.', 'erro')
            if(senha !== form.confirmar.value) return toast('As senhas não conferem.', 'erro')

            await comCarregamento($('[type=submit]', form), async () => {
                try{
                    await api('/auth/register', {metodo: 'POST', corpo: {nome, email, cpf, senha}})
                    const {token} = await api('/auth/login', {metodo: 'POST', corpo: {email, senha}})
                    Auth.setToken(token)
                    location.href = voltar || 'index.html'
                }catch(err){ toast(err.message, 'erro') }
            })
            return
        }

        if(!email || !senha) return toast('Informe email e senha.', 'erro')
        await comCarregamento($('[type=submit]', form), async () => {
            try{
                const {token} = await api('/auth/login', {metodo: 'POST', corpo: {email, senha}})
                Auth.setToken(token)
                const usuario = Auth.usuario()
                location.href = voltar || (usuario?.perfil === 'ADMIN' ? 'admin/index.html' : 'index.html')
            }catch(err){ toast(err.message, 'erro') }
        })
    })
})()
