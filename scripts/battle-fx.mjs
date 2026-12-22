import { MODULE_ID, PATH, t } from './constants.mjs';
import { BattleGL, INTRO, sceneIntro, sceneFire, sceneVictory, sceneDefeat } from './battle-gl.mjs';

/*
 * Efeitos de tela da batalha final, por cima da cena e sem bloquear cliques:
 *  - abertura: a noite cai, as estrelas montam a Draconisa, ela sopra e o fogo corre pelas bordas;
 *  - luta: fogo roxo e verde nas bordas enquanto a batalha dura;
 *  - vitória: a Draconisa se desfaz em estrelas, o fogo vira ouro e se apaga, mensagem dourada;
 *  - derrota: o fogo fecha em volta, a Draconisa segue no céu, mensagem sombria.
 * A mensagem fica até o GM fechar para todos. O desenho fica em battle-gl.mjs.
 */

export const INTRO_MS = INTRO * 1000;
/** Quanto tempo a interface some para a cena de vitória ou de derrota. */
const OUTCOME_MS = 6500;
const FADE_MS = 1400;
const reduced = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    try { return !!game.settings.get('core', 'photosensitiveMode'); } catch { return false; }
};

let dragonData = null;
const loadDragon = () => (dragonData ??= fetch(`${PATH}/assets/battle/dragon.json`).then(r => r.json()));

class BattleFX {
    root = null;
    msgRoot = null;
    gl = null;
    /** cena em andamento: 'off' | 'intro' | 'fire' | 'victory' | 'defeat' */
    scene = 'off';
    sceneAt = 0;
    /** 1 = visível; cai a 0 quando tudo some */
    alpha = 0;
    running = false;
    last = 0;
    clock = 0;
    /** nitidez das cenas; cai sozinha se o computador não acompanhar */
    detail = 1;
    slow = 0;
    /** desfecho mostrado agora: 'victory' | 'defeat' | null */
    shown = null;

    ensure() {
        if (this.root?.isConnected && this.msgRoot?.isConnected) return;
        // camada do fogo: logo acima do mapa, abaixo da interface
        const root = document.createElement('div');
        root.id = 'leitura-battle-fx';
        root.innerHTML = '<div class="lbf-vignette"></div><canvas class="lbf-canvas"></canvas>';
        const board = document.getElementById('board');
        if (board) board.after(root); else document.body.append(root);
        // camada das mensagens: acima de tudo
        const esc = s => foundry.utils.escapeHTML(s);
        const msg = document.createElement('div');
        msg.id = 'leitura-battle-msg';
        msg.innerHTML = `
            <div class="lbf-banner" hidden><span>${esc(t('Final.banner'))}</span></div>
            <div class="lbf-msg lbf-win" hidden><div><h1>${this.#letters(t('Final.victoryTitle'))}</h1><div class="lbf-rule"></div><p>${esc(t('Final.victorySub'))}</p></div></div>
            <div class="lbf-msg lbf-lose" hidden><div><h1>${this.#letters(t('Final.defeatTitle'))}</h1><div class="lbf-rule"></div><p>${esc(t('Final.defeatSub'))}</p></div></div>
            <button type="button" class="lbf-close" hidden><i class="fa-solid fa-xmark"></i> ${esc(t('Final.closeForAll'))}</button>`;
        document.body.append(msg);
        this.root = root;
        this.msgRoot = msg;
        this.gl = null;
        msg.querySelector('.lbf-close').addEventListener('click', async () => {
            const ctl = await import('./controller.mjs');
            ctl.closeOutcome();
        });
        this.ro?.disconnect();
        this.ro = new ResizeObserver(() => this.#size());
        this.ro.observe(root);
    }

    #letters(text) {
        let i = 0;
        return text.split(' ').map(w => `<b class="lbf-w">${[...w].map(c => `<span style="--i:${i++}">${foundry.utils.escapeHTML(c)}</span>`).join('')}</b>`).join(' ');
    }

    /** Prepara o WebGL. Sem ele (ou com movimento reduzido) sobra o brilho simples das bordas. */
    async #engine() {
        if (reduced()) return null;
        if (this.gl) return this.gl;
        try {
            const data = await loadDragon();
            const cv = this.root.querySelector('canvas');
            if (this.gl) return this.gl;
            this.loading ??= new BattleGL(cv, data);
            const engine = this.loading;
            await engine.ready;
            if (this.gl) return this.gl;
            this.gl = engine;
            this.loading = null;
            cv.addEventListener('webglcontextlost', ev => {
                ev.preventDefault();
                this.gl = null;
                this.#simple(true);
                // o contexto perdido não volta neste canvas: troca por um novo na próxima cena
                cv.replaceWith(Object.assign(document.createElement('canvas'), { className: 'lbf-canvas' }));
            }, { once: true });
            this.#size();
        } catch (err) {
            console.warn(`${MODULE_ID} | sem WebGL para a Batalha Final:`, err);
            this.gl = this.loading = null;
        }
        return this.gl;
    }

    /** Deixa tudo compilado antes da hora, para a abertura começar no clique. */
    prepare() {
        if (reduced()) return;
        this.ensure();
        this.#engine();
    }

    #simple(on) {
        this.root?.classList.toggle('is-simple', on);
    }

    /** Nitidez cheia nas cenas com a Draconisa; metade durante a luta, quando só há fogo. */
    #size() {
        const cv = this.gl?.canvas;
        if (!cv) return;
        const w = this.root.clientWidth, h = this.root.clientHeight;
        const k = this.scene === 'fire' || this.scene === 'off' ? 0.55 : Math.min(1, 1600 / Math.max(w, h)) * this.detail;
        const W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
        if (cv.width !== W) cv.width = W;
        if (cv.height !== H) cv.height = H;
    }

    #frame = now => {
        if (!this.running) return;
        requestAnimationFrame(this.#frame);
        // na luta e atrás da mensagem, 30 quadros por segundo bastam: sobra placa para o mapa
        const step = this.scene === 'fire' || now - this.sceneAt > 9000 ? 31 : 0;
        if (this.last && now - this.last < step) return;
        const gap = this.last ? now - this.last : 16;
        if (!step && this.detail > 0.6) {
            this.slow = gap > 40 && gap < 400 ? this.slow + 1 : Math.max(0, this.slow - 1);
            if (this.slow > 12) { this.detail -= 0.2; this.slow = 0; this.#size(); }
        }
        const dt = Math.min(0.1, gap / 1000);
        this.last = now;
        this.clock = (this.clock + dt) % 3600;
        const goal = this.scene === 'off' ? 0 : 1;
        this.alpha += Math.sign(goal - this.alpha) * Math.min(Math.abs(goal - this.alpha), dt / (FADE_MS / 1000));
        const st = (now - this.sceneAt) / 1000;
        if (this.scene === 'intro' && st >= INTRO) { this.#go('fire'); }
        const s = this.scene === 'intro' ? sceneIntro(st)
            : this.scene === 'victory' ? sceneVictory(st)
            : this.scene === 'defeat' ? sceneDefeat(st)
            : this.scene === 'fire' ? sceneFire(this.clock)
            : this.lastScene;
        this.lastScene = s;
        if (!this.gl || !s) return this.#stop();
        this.gl.canvas.style.opacity = this.alpha;
        if (this.scene === 'off' && this.alpha <= 0) return this.#stop();
        this.gl.draw(s, this.clock);
    };

    #stop() {
        this.running = false;
        this.last = 0;
        this.lastScene = null;
        const gl = this.gl?.gl;
        if (gl) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    }

    /** @param {string} scene  @param {number} skip  segundos já passados (ao recarregar a página) */
    #go(scene, skip = 0) {
        // vindo da abertura ou da luta, a cena nova assume sem apagar
        // (a abertura já tem a própria entrada; só o fogo sozinho, ao recarregar a página, surge aos poucos)
        this.alpha = this.scene === 'off' && scene === 'fire' ? 0 : 1;
        this.scene = scene;
        this.sceneAt = performance.now() - skip * 1000;
        this.#size();
        if (!this.running && this.gl) {
            this.running = true;
            this.last = 0;
            requestAnimationFrame(this.#frame);
        }
    }

    /** Some com a interface por um momento, para a cena aparecer inteira. Volta sempre, por tempo. */
    #curtain(ms) {
        clearTimeout(this.curtainTimer);
        document.body.classList.add('leitura-cinema');
        this.curtainTimer = setTimeout(() => this.#curtainUp(), ms);
    }

    #curtainUp() {
        clearTimeout(this.curtainTimer);
        if (!document.body.classList.contains('leitura-cinema')) return;
        document.body.classList.replace('leitura-cinema', 'leitura-cinema-end');
        setTimeout(() => document.body.classList.remove('leitura-cinema-end'), 900);
    }

    #hideMessages() {
        for (const m of this.msgRoot.querySelectorAll('.lbf-msg, .lbf-banner')) m.hidden = true;
        this.msgRoot.classList.remove('play-win', 'play-lose', 'is-static');
        this.msgRoot.querySelector('.lbf-close').hidden = true;
    }

    /** Este cliente mostra a abertura completa? */
    get cinema() {
        return !reduced() && 'WebGLRenderingContext' in globalThis;
    }

    /** @param {boolean} intro  toca a abertura antes de o fogo ficar nas bordas */
    async fireOn(intro = false) {
        this.ensure();
        if (!intro && (this.scene === 'fire' || this.scene === 'intro')) return;
        this.wanted = 'fire';
        clearTimeout(this.closeTimer);
        this.msgRoot.classList.remove('is-closing');
        this.shown = null;
        this.#hideMessages();
        this.root.classList.add('on');
        const gl = await this.#engine();
        // enquanto o motor carregava, outra mudança pode ter começado a abertura
        if (this.wanted !== 'fire' || (!intro && this.scene === 'intro')) return;
        this.#simple(!gl);
        if (!gl) return;
        if (!intro) return this.#go('fire');
        this.#curtain(INTRO_MS - 700);
        const banner = this.msgRoot.querySelector('.lbf-banner');
        banner.hidden = false;
        clearTimeout(this.bannerTimer);
        this.bannerTimer = setTimeout(() => (banner.hidden = true), INTRO_MS + 400);
        this.#go('intro');
    }

    off() {
        this.wanted = 'off';
        if (!this.root) return;
        this.#curtainUp();
        this.root.classList.remove('on');
        this.#simple(false);
        this.scene = 'off';
        if (!this.shown) return this.#hideMessages();
        // a mensagem some devagar quando o GM fecha
        this.shown = null;
        this.msgRoot.classList.add('is-closing');
        clearTimeout(this.closeTimer);
        this.closeTimer = setTimeout(() => {
            this.msgRoot.classList.remove('is-closing');
            if (!this.shown) this.#hideMessages();
        }, 1600);
    }

    /** @param {'victory'|'defeat'} outcome  @param {boolean} animate */
    async showOutcome(outcome, animate = true) {
        this.ensure();
        this.wanted = outcome;
        this.shown = outcome;
        clearTimeout(this.closeTimer);
        this.msgRoot.classList.remove('is-closing');
        this.#hideMessages();
        const gl = await this.#engine();
        if (this.wanted !== outcome) return;
        this.#simple(!gl && outcome === 'defeat');
        void this.msgRoot.offsetWidth;
        this.msgRoot.querySelector(outcome === 'victory' ? '.lbf-win' : '.lbf-lose').hidden = false;
        this.msgRoot.classList.toggle('is-static', !animate);
        this.msgRoot.classList.add(outcome === 'victory' ? 'play-win' : 'play-lose');
        this.root.classList.toggle('on', outcome === 'defeat');
        this.msgRoot.querySelector('.lbf-close').hidden = !game.user.isGM;
        if (!gl) return;
        if (animate) this.#curtain(OUTCOME_MS);
        this.#go(outcome, animate ? 0 : 30);
    }

    /**
     * Acompanha o estado público.
     * @param {object} pub
     * @param {object|null} ev  evento novo (ou null quando é só sincronizar, por exemplo ao recarregar)
     */
    sync(pub, ev) {
        const final = pub?.final ?? {};
        if (ev?.kind === 'victory' || ev?.kind === 'defeat') return this.showOutcome(ev.kind, true);
        if (final.outcome && final.outcomeOpen) {
            if (this.shown !== final.outcome) this.showOutcome(final.outcome, false);
            return;
        }
        if (final.active) return this.fireOn(ev?.kind === 'final');
        this.off();
        // leitura revelada: a batalha pode vir a qualquer momento
        if (pub?.revealed) this.prepare();
    }
}

export const battleFX = new BattleFX();
globalThis[`${MODULE_ID}-fx`] = battleFX;
