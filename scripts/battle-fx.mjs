import { MODULE_ID, t } from './constants.mjs';

/*
 * Efeitos de tela da batalha final, por cima da cena e sem bloquear cliques:
 *  - fogo roxo e verde nas bordas enquanto a batalha dura;
 *  - vitória: o fogo vira brasa dourada e se apaga, clarão e estrelas, mensagem dourada;
 *  - derrota: o fogo avança, a cena escurece, mensagem sombria.
 * A mensagem fica até o GM fechar para todos.
 */

const PURPLE = [168, 85, 247], GREEN = [74, 222, 128], GOLD = [255, 231, 163], WHITE = [255, 250, 235];
const S = 0.5; // canvas em meia resolução
const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
const edgeColor = (p, time) => { const k = (Math.sin(p * Math.PI * 6 + time * 0.0006) + 1) / 2; return mix(PURPLE, GREEN, k * k); };

class BattleFX {
    root = null;
    cv = null;
    ctx = null;
    W = 0; H = 0; U = 1; P = 1;
    mode = 'off';
    heat = 0;
    target = 0;
    parts = [];
    sparks = [];
    running = false;
    last = 0;
    spawnAcc = 0;
    /** desfecho mostrado agora: 'victory' | 'defeat' | null */
    shown = null;

    ensure() {
        if (this.root?.isConnected && this.msgRoot?.isConnected) return;
        // camada do fogo: logo acima do mapa, abaixo da interface
        const root = document.createElement('div');
        root.id = 'leitura-battle-fx';
        root.innerHTML = `
            <div class="lbf-dark"></div>
            <div class="lbf-vignette"></div>
            <canvas class="lbf-canvas"></canvas>
            <div class="lbf-flash"></div>`;
        const board = document.getElementById('board');
        if (board) board.after(root); else document.body.append(root);
        // camada das mensagens: acima de tudo
        const msg = document.createElement('div');
        msg.id = 'leitura-battle-msg';
        msg.innerHTML = `
            <div class="lbf-msg lbf-win" hidden><div><h1>${this.#letters(t('Final.victoryTitle'))}</h1><div class="lbf-rule"></div><p>${foundry.utils.escapeHTML(t('Final.victorySub'))}</p></div></div>
            <div class="lbf-msg lbf-lose" hidden><div><h1>${this.#letters(t('Final.defeatTitle'))}</h1><div class="lbf-rule"></div><p>${foundry.utils.escapeHTML(t('Final.defeatSub'))}</p></div></div>
            <button type="button" class="lbf-close" hidden><i class="fa-solid fa-xmark"></i> ${foundry.utils.escapeHTML(t('Final.closeForAll'))}</button>`;
        document.body.append(msg);
        this.root = root;
        this.msgRoot = msg;
        this.cv = root.querySelector('canvas');
        this.ctx = this.cv.getContext('2d');
        msg.querySelector('.lbf-close').addEventListener('click', async () => {
            const ctl = await import('./controller.mjs');
            ctl.closeOutcome();
        });
        this.ro = new ResizeObserver(() => this.#size());
        this.ro.observe(root);
        this.#size();
    }

    #letters(text) {
        let i = 0;
        return text.split(' ').map(w => `<b class="lbf-w">${[...w].map(c => `<span style="--i:${i++}">${foundry.utils.escapeHTML(c)}</span>`).join('')}</b>`).join(' ');
    }

    #size() {
        this.W = Math.max(1, Math.round(this.root.clientWidth * S));
        this.H = Math.max(1, Math.round(this.root.clientHeight * S));
        this.cv.width = this.W;
        this.cv.height = this.H;
        // tamanho das chamas pelo lado menor da tela; quantidade pelo perímetro
        this.U = Math.max(0.3, Math.min(1.2, Math.min(this.W, this.H) / 330));
        this.P = Math.max(0.35, (this.W + this.H) / 1000);
    }

    #spawn(time) {
        const { W, H } = this;
        const per = 2 * (W + H), p = Math.random(), d = p * per;
        let x, y, nx, ny;
        if (d < W) { x = d; y = H; nx = 0; ny = -1; }
        else if (d < W + H) { x = W; y = H - (d - W); nx = -1; ny = 0; }
        else if (d < 2 * W + H) { x = W - (d - W - H); y = 0; nx = 0; ny = 1; }
        else { x = 0; y = d - 2 * W - H; nx = 1; ny = 0; }
        const sp = (0.35 + Math.random() * 0.9) * (0.7 + this.heat * 0.5) * this.U;
        this.parts.push({
            x0: x, y0: y, x, y, nx, ny,
            vx: nx * sp + (Math.random() - 0.5) * 0.4, vy: ny * sp + (Math.random() - 0.5) * 0.4,
            life: 0, max: 28 + Math.random() * 40 * (0.8 + this.heat * 0.5),
            r: (8 + Math.random() * 18) * (0.7 + this.heat * 0.5) * this.U,
            c: this.mode === 'win' ? mix(GOLD, WHITE, Math.random()) : edgeColor(p, time),
            ph: Math.random() * 6.28
        });
    }

    #star() {
        const a = Math.random() * 6.28, s = (1 + Math.random() * 4) * this.U;
        this.sparks.push({ x: this.W / 2, y: this.H / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 70 + Math.random() * 80, r: 1 + Math.random() * 2.2 });
    }

    #frame = time => {
        const { ctx, W, H } = this;
        const dt = Math.min(64, this.last ? time - this.last : 16);
        this.last = time;
        const f = dt / 16.7;
        this.heat += (this.target - this.heat) * Math.min(1, dt / 550);
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter';

        // chamas por segundo, não por quadro: mesma densidade em qualquer aparelho
        const rate = this.mode === 'off' ? 0 : this.mode === 'lose' ? 11 : this.mode === 'win' ? 1.5 : 7;
        this.spawnAcc += rate * Math.max(this.heat, 0.15) * this.P * f;
        const n = Math.floor(this.spawnAcc);
        this.spawnAcc -= n;
        if (this.heat > 0.05) for (let i = 0; i < n; i++) this.#spawn(time);

        const band = Math.min(W, H) * (this.mode === 'lose' ? 0.16 : 0.1);
        for (let i = this.parts.length - 1; i >= 0; i--) {
            const q = this.parts[i];
            q.life += f;
            const sway = Math.sin(q.ph + q.life * 0.12) * 0.6;
            q.x += (q.vx + q.ny * sway) * f;
            q.y += (q.vy + q.nx * sway) * f;
            q.vx *= 0.985; q.vy *= 0.985;
            const depth = Math.abs(q.x - q.x0) * Math.abs(q.nx) + Math.abs(q.y - q.y0) * Math.abs(q.ny);
            const k = Math.max(q.life / q.max, depth / band);
            if (k >= 1) { this.parts.splice(i, 1); continue; }
            const a = Math.sin(k * Math.PI) * (this.mode === 'lose' ? 0.42 : 0.6) * (0.8 + 0.2 * Math.sin(q.life * 0.9 + q.ph));
            const r = q.r * (1 - k * 0.55);
            ctx.save();
            ctx.translate(q.x, q.y);
            ctx.rotate(Math.atan2(q.ny, q.nx) + Math.PI / 2 + sway * 0.25);
            ctx.scale(1, 1.9 + Math.sin(q.life * 0.7 + q.ph) * 0.35);
            const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
            const core = q.c.map(v => Math.min(255, v + 20));
            g.addColorStop(0, `rgba(${core},${a})`);
            g.addColorStop(0.35, `rgba(${q.c},${a * 0.6})`);
            g.addColorStop(1, `rgba(${q.c},0)`);
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.fill();
            ctx.restore();
        }
        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const s = this.sparks[i];
            s.life += f; s.x += s.vx * f; s.y += s.vy * f; s.vx *= 0.99; s.vy *= 0.99;
            const k = s.life / s.max;
            if (k >= 1) { this.sparks.splice(i, 1); continue; }
            ctx.fillStyle = `rgba(255,247,220,${(1 - k) * (0.6 + 0.4 * Math.sin(s.life * 0.4))})`;
            ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
        }
        if (this.mode !== 'off' || this.parts.length || this.sparks.length) requestAnimationFrame(this.#frame);
        else { this.running = false; this.last = 0; }
    };

    #run() {
        if (this.running) return;
        this.running = true;
        this.last = 0;
        requestAnimationFrame(this.#frame);
    }

    #cls(op, ...names) {
        for (const el of [this.root, this.msgRoot]) el?.classList[op](...names);
    }

    #hideMessages() {
        for (const m of this.msgRoot.querySelectorAll('.lbf-msg')) m.hidden = true;
        this.#cls('remove', 'play-win', 'play-lose', 'is-static');
        this.msgRoot.querySelector('.lbf-close').hidden = true;
    }

    fireOn() {
        this.ensure();
        if (this.mode === 'fire') return;
        this.sparks.length = 0;
        this.mode = 'fire';
        this.target = 1;
        this.#cls('add', 'on');
        this.#run();
    }

    off() {
        if (!this.root) return;
        this.mode = 'off';
        this.target = 0;
        this.#cls('remove', 'on');
        if (!this.shown) return this.#hideMessages();
        // a mensagem some devagar quando o GM fecha
        this.shown = null;
        this.#cls('add', 'is-closing');
        clearTimeout(this.closeTimer);
        this.closeTimer = setTimeout(() => {
            this.#cls('remove', 'is-closing');
            if (!this.shown) this.#hideMessages();
        }, 1600);
    }

    /** @param {'victory'|'defeat'} outcome  @param {boolean} animate */
    showOutcome(outcome, animate = true) {
        this.ensure();
        clearTimeout(this.closeTimer);
        this.#cls('remove', 'is-closing');
        this.#hideMessages();
        void this.root.offsetWidth;
        void this.msgRoot.offsetWidth;
        this.shown = outcome;
        const msg = this.msgRoot.querySelector(outcome === 'victory' ? '.lbf-win' : '.lbf-lose');
        msg.hidden = false;
        if (!animate) this.#cls('add', 'is-static');
        if (outcome === 'victory') {
            for (const q of this.parts) { q.c = mix(GOLD, WHITE, Math.random()); q.max = Math.min(q.max, q.life + 25); }
            this.mode = 'win';
            this.target = 0.6;
            this.#cls('remove', 'on');
            this.#cls('add', 'play-win');
            if (animate) {
                setTimeout(() => { for (let i = 0; i < 160; i++) this.#star(); }, 700);
                setTimeout(() => { if (this.mode === 'win') { this.mode = 'off'; this.target = 0; } }, 2600);
            } else { this.mode = 'off'; this.target = 0; }
        } else {
            this.sparks.length = 0;
            this.mode = 'lose';
            this.target = 2.2;
            this.#cls('add', 'on', 'play-lose');
        }
        this.msgRoot.querySelector('.lbf-close').hidden = !game.user.isGM;
        this.#run();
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
        if (final.active) return this.fireOn();
        this.off();
    }
}

export const battleFX = new BattleFX();
globalThis[`${MODULE_ID}-fx`] = battleFX;
