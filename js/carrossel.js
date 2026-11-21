// ============================================================
// Carrossel com arraste fisico
// - acompanha o dedo/mouse 1:1 (respeitando onde foi agarrado)
// - resistencia elastica nas pontas (rubber-band)
// - ao soltar, projeta o momentum para escolher o slide
// - anima com mola a partir do valor atual, herdando a velocidade
// - pode ser agarrado e invertido no meio da animacao
// ============================================================

class Mola {
    // damping: 1 = sem ultrapassar o alvo; < 1 = pequeno "quique"
    // resposta: em segundos, quanto menor mais rapida
    constructor({damping = 1, resposta = 0.4} = {}){
        this.configurar({damping, resposta})
        this.valor = 0
        this.velocidade = 0
        this.alvo = 0
        this.raf = null
        this.aoAtualizar = () => {}
    }
    configurar({damping, resposta}){
        this.rigidez = Math.pow(2 * Math.PI / resposta, 2)
        this.amortecimento = 4 * Math.PI * damping / resposta
    }
    parar(){
        if(this.raf) cancelAnimationFrame(this.raf)
        this.raf = null
    }
    animarPara(alvo, {velocidade} = {}){
        this.alvo = alvo
        if(velocidade !== undefined) this.velocidade = velocidade
        if(this.raf) return // ja esta animando: so muda o alvo, mantendo a velocidade
        let anterior = performance.now()
        const passo = (agora) => {
            let dt = Math.min((agora - anterior) / 1000, 1 / 30)
            anterior = agora
            // subpassos fixos para estabilidade numerica
            while(dt > 0){
                const h = Math.min(dt, 1 / 240)
                const aceleracao = -this.rigidez * (this.valor - this.alvo) - this.amortecimento * this.velocidade
                this.velocidade += aceleracao * h
                this.valor += this.velocidade * h
                dt -= h
            }
            if(Math.abs(this.valor - this.alvo) < 0.3 && Math.abs(this.velocidade) < 4){
                this.valor = this.alvo
                this.velocidade = 0
                this.aoAtualizar(this.valor)
                this.raf = null
                return
            }
            this.aoAtualizar(this.valor)
            this.raf = requestAnimationFrame(passo)
        }
        this.raf = requestAnimationFrame(passo)
    }
}

// Ponto de parada projetado (mesma funcao de desaceleracao da rolagem)
function projetar(velocidade, taxa = 0.998){
    return (velocidade / 1000) * taxa / (1 - taxa)
}

// Quanto mais passa do limite, menos o elemento acompanha
function elastico(excesso, dimensao, constante = 0.55){
    return (excesso * dimensao * constante) / (dimensao + constante * Math.abs(excesso))
}

class Carrossel {
    constructor(raiz, {intervalo = 6500} = {}){
        this.raiz = raiz
        this.trilho = $('.carrossel-trilho', raiz)
        this.slides = $$('.slide', this.trilho)
        this.total = this.slides.length
        this.indice = 0
        this.intervalo = intervalo
        this.mola = new Mola({damping: 1, resposta: 0.45})
        this.mola.aoAtualizar = (x) => this.desenhar(x)
        this.reduzido = reduzMovimento()

        if(this.total < 2) return
        this.montarControles()
        this.ligarArraste()
        this.ligarAutoplay()
        window.addEventListener('resize', () => {
            this.mola.parar()
            this.mola.valor = -this.indice * this.largura()
            this.desenhar(this.mola.valor)
        })
        raiz.tabIndex = 0
        raiz.addEventListener('keydown', (e) => {
            if(e.key === 'ArrowLeft'){ e.preventDefault(); this.irPara(this.indice - 1) }
            if(e.key === 'ArrowRight'){ e.preventDefault(); this.irPara(this.indice + 1) }
        })
    }

    largura(){ return this.raiz.clientWidth }
    limiteMin(){ return -(this.total - 1) * this.largura() }

    desenhar(x){
        this.trilho.style.transform = `translate3d(${x}px, 0, 0)`
    }

    montarControles(){
        this.raiz.insertAdjacentHTML('beforeend', `
            <button class="carrossel-seta anterior" type="button" aria-label="Destaque anterior"><i class="fa-solid fa-chevron-left"></i></button>
            <button class="carrossel-seta proxima" type="button" aria-label="Próximo destaque"><i class="fa-solid fa-chevron-right"></i></button>
            <div class="carrossel-pontos" role="tablist">
                ${this.slides.map((_, i) => `<button type="button" role="tab" aria-label="Destaque ${i + 1}" data-ponto="${i}"></button>`).join('')}
            </div>`)
        $('.carrossel-seta.anterior', this.raiz).addEventListener('click', () => this.irPara(this.indice - 1))
        $('.carrossel-seta.proxima', this.raiz).addEventListener('click', () => this.irPara(this.indice + 1))
        $$('[data-ponto]', this.raiz).forEach(b => b.addEventListener('click', () => this.irPara(Number(b.dataset.ponto))))
        this.marcarPonto()
    }

    marcarPonto(){
        $$('[data-ponto]', this.raiz).forEach((b, i) => {
            b.classList.toggle('ativo', i === this.indice)
            b.setAttribute('aria-selected', String(i === this.indice))
        })
        this.slides.forEach((s, i) => s.setAttribute('aria-hidden', String(i !== this.indice)))
    }

    irPara(indice, {velocidade, quique = false} = {}){
        // nas setas, dar a volta; no arraste, o indice ja vem limitado
        this.indice = (indice + this.total) % this.total
        this.marcarPonto()
        const alvo = -this.indice * this.largura()
        if(this.reduzido){
            // movimento reduzido: troca com um fade curto, sem deslizar
            this.mola.parar()
            this.trilho.animate?.([{opacity: 0.2}, {opacity: 1}], {duration: 220, easing: 'ease-out'})
            this.mola.valor = alvo
            this.mola.velocidade = 0
            this.desenhar(alvo)
            return
        }
        this.mola.configurar(quique ? {damping: 0.86, resposta: 0.42} : {damping: 1, resposta: 0.45})
        this.mola.animarPara(alvo, {velocidade})
        this.reiniciarAutoplay()
    }

    ligarArraste(){
        let inicio = null      // {px, py, x, indice}
        let arrastando = false
        let historico = []
        let bloquearClique = false

        this.raiz.addEventListener('pointerdown', (e) => {
            if(e.button !== 0 || e.target.closest('.carrossel-seta, .carrossel-pontos')) return
            // agarra no meio do voo: parte do valor que esta na tela agora
            this.mola.parar()
            inicio = {px: e.clientX, py: e.clientY, x: this.mola.valor, indice: this.indice}
            arrastando = false
            historico = [{x: e.clientX, t: performance.now()}]
            this.pausado = true
        })

        this.raiz.addEventListener('pointermove', (e) => {
            if(!inicio) return
            const dx = e.clientX - inicio.px
            const dy = e.clientY - inicio.py
            if(!arrastando){
                // histerese: so decide a direcao depois de ~8px
                if(Math.abs(dx) < 8 && Math.abs(dy) < 8) return
                if(Math.abs(dy) > Math.abs(dx)){ inicio = null; this.pausado = false; return } // rolagem vertical
                arrastando = true
                this.raiz.setPointerCapture(e.pointerId)
                this.raiz.style.cursor = 'grabbing'
            }
            let x = inicio.x + dx
            const min = this.limiteMin()
            if(x > 0) x = elastico(x, this.largura())
            else if(x < min) x = min + elastico(x - min, this.largura())
            this.mola.valor = x
            this.mola.velocidade = 0
            this.desenhar(x)
            historico.push({x: e.clientX, t: performance.now()})
            if(historico.length > 6) historico.shift()
        })

        const soltar = (e) => {
            if(!inicio) return
            const eraArraste = arrastando
            const partida = inicio
            inicio = null
            arrastando = false
            this.raiz.style.cursor = ''
            this.pausado = false
            if(!eraArraste){
                // um toque sem arraste no meio de uma animacao: termina onde estava indo
                if(this.mola.valor !== -this.indice * this.largura()) this.irPara(this.indice)
                return
            }
            bloquearClique = true

            // velocidade de soltura (px/s) a partir dos ultimos movimentos
            const agora = performance.now()
            const recentes = historico.filter(h => agora - h.t < 120)
            let velocidade = 0
            if(recentes.length >= 2){
                const a = recentes[0], b = recentes[recentes.length - 1]
                velocidade = (b.x - a.x) / Math.max((b.t - a.t) / 1000, 0.001)
            }
            // escolhe o slide mais perto de onde o gesto "iria parar"
            const projetado = this.mola.valor + projetar(velocidade)
            let indice = Math.round(-projetado / this.largura())
            indice = Math.max(partida.indice - 1, Math.min(partida.indice + 1, indice))
            indice = Math.max(0, Math.min(this.total - 1, indice))
            this.indice = indice
            this.irPara(indice, {velocidade, quique: Math.abs(velocidade) > 600})
        }
        this.raiz.addEventListener('pointerup', soltar)
        this.raiz.addEventListener('pointercancel', soltar)

        // um arraste nao deve contar como clique no link do slide
        this.raiz.addEventListener('click', (e) => {
            if(bloquearClique){ e.preventDefault(); e.stopPropagation(); bloquearClique = false }
        }, true)
        this.raiz.addEventListener('dragstart', (e) => e.preventDefault())
    }

    ligarAutoplay(){
        if(this.reduzido) return
        this.pausado = false
        const pausar = () => { this.pausado = true }
        const retomar = () => { this.pausado = false }
        this.raiz.addEventListener('mouseenter', pausar)
        this.raiz.addEventListener('mouseleave', retomar)
        this.raiz.addEventListener('focusin', pausar)
        this.raiz.addEventListener('focusout', retomar)
        this.reiniciarAutoplay()
    }

    reiniciarAutoplay(){
        if(this.reduzido) return
        clearInterval(this.timer)
        this.timer = setInterval(() => {
            if(this.pausado || document.hidden) return
            this.irPara(this.indice + 1)
        }, this.intervalo)
    }
}
