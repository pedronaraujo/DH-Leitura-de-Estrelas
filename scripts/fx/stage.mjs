import { VERT, FRAG } from './shader.mjs';
import { STARS, LINES } from './dragon-data.mjs';

/*
 * Palco das animações da batalha final. Não depende do Foundry: a página de simulação usa este mesmo arquivo.
 * Tudo é função do tempo, então dá para pular direto para o fim (página recarregada, movimento reduzido).
 *
 *  battle  – a constelação se desenha, abre os olhos e cospe o fogo que toma as bordas da cena
 *  burn    – o fogo nas bordas, enquanto a batalha dura
 *  victory – a constelação se parte e as estrelas roubadas voltam para o céu, com a alvorada
 *  defeat  – o fogo fecha a cena e o olho da Draconisa se abre no escuro
 */
export const DURATION = { battle: 8.4, victory: 8.5, defeat: 8.5 };

const BOX = { x: 300, y: 105, w: 1840, h: 1070 };
const MOUTH = [1846, 742], HEART = [1310, 738], EYE = [1813, 634];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ramp = (t, a, b) => clamp((t - a) / (b - a));
const smooth = (t, a, b) => { const k = ramp(t, a, b); return k * k * (3 - 2 * k); };
const out3 = k => 1 - (1 - k) ** 3;
const lerp = (a, b, k) => a + (b - a) * k;
const pulse = (t, at, up, down) => (t < at ? 0 : t < at + up ? (t - at) / up : Math.exp(-(t - at - up) / down));
const rgb = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix3 = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const rand = i => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const STARLIGHT = [226, 232, 255], VIOLET = [178, 112, 255], GOLD = [255, 222, 146], MINT = [140, 255, 186];

export class BattleStage {
    /**
     * @param {HTMLElement} root  elemento que cobre a área da cena
     * @param {{texts: Record<string,{title:string, sub?:string}>, onEnd?: (kind:string)=>void}} opts
     */
    constructor(root, { texts, onEnd } = {}) {
        this.root = root;
        this.onEnd = onEnd;
        this.kind = 'off';
        this.level = 1;            // intensidade do fogo permanente (0 a 1)
        this.reduced = false;
        this.scale = 0.6;
        root.classList.add('lbs');
        root.replaceChildren();
        this.glc = root.appendChild(document.createElement('canvas'));
        this.cv = root.appendChild(document.createElement('canvas'));
        this.ctx = this.cv.getContext('2d');
        this.text = root.appendChild(document.createElement('div'));
        this.text.className = 'lbs-text';
        this.setTexts(texts ?? {});
        this.#initGL();
        this.glc.addEventListener('webglcontextlost', e => { e.preventDefault(); this.gl = null; this.root.classList.add('no-gl'); });
        this.ro = new ResizeObserver(() => { this.#size(); if (!this.raf && this.kind !== 'off') this.#render(); });
        this.ro.observe(root);
        this.#size();
        this.sprites = {};
    }

    setTexts(texts) { this.texts = texts; }

    /* ------------------------------ controle ------------------------------ */

    /** Toca uma animação do começo. */
    play(kind) {
        if (this.reduced) return this.hold(kind);
        this.#enter(kind, 0);
    }

    /** Mostra direto o estado final (vitória e derrota) ou o fogo (batalha). */
    hold(kind) {
        if (kind === 'battle') return this.burn();
        this.#enter(kind, DURATION[kind]);
    }

    /** Fogo permanente nas bordas. */
    burn() {
        if (this.kind === 'burn') return;
        this.#enter('burn', 0);
    }

    stop() {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
        this.kind = 'off';
        this.root.style.opacity = '';
        this.root.classList.remove('is-cinematic', 'is-on');
        this.#clear();
    }

    /** Some devagar e para. */
    fade(ms = 1300) {
        if (this.kind === 'off') return;
        clearTimeout(this.fadeTimer);
        this.root.style.transition = `opacity ${ms}ms ease-in`;
        this.root.style.opacity = '0';
        this.fadeTimer = setTimeout(() => { this.root.style.transition = ''; this.stop(); }, ms + 40);
    }

    #enter(kind, t) {
        clearTimeout(this.fadeTimer);
        cancelAnimationFrame(this.raf);
        this.root.style.transition = '';
        this.root.style.opacity = '';
        this.kind = kind;
        this.t = t;
        this.ended = kind === 'burn' || t >= DURATION[kind];
        this.last = 0;
        this.since = performance.now();
        this.slow = 0;
        this.root.classList.add('is-on');
        this.root.classList.toggle('is-cinematic', kind !== 'burn');
        this.#buildText(kind);
        this.#size();
        if (this.reduced) { this.raf = 0; this.clock = 4; this.#render(); return; }
        this.raf = requestAnimationFrame(this.#loop);
    }

    #loop = now => {
        this.raf = requestAnimationFrame(this.#loop);
        // o fogo permanente roda a 30 quadros por segundo para poupar a mesa
        if (this.kind === 'burn' && now - this.last < 30) return;
        // aba que estava escondida: alcança a mesa em vez de tocar tudo atrasado
        const gap = now - (this.last || this.since);
        if (gap > 2500 && !this.ended) this.t = Math.min(DURATION[this.kind], this.t + gap / 1000);
        const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0.016;
        this.last = now;
        // máquina lenta: baixa a resolução em vez de engasgar
        this.slow = this.slow * 0.94 + (dt > 0.045 ? 0.06 : 0);
        if (this.slow > 0.6 && this.scale > 0.26) { this.scale *= 0.75; this.slow = 0; this.#size(); }
        this.t += dt;
        this.clock = (this.clock ?? 0) + dt;
        this.#render();
        if (!this.ended && this.t >= DURATION[this.kind]) {
            this.ended = true;
            const k = this.kind;
            if (k === 'battle') { this.kind = 'burn'; this.root.classList.remove('is-cinematic'); this.text.replaceChildren(); }
            this.onEnd?.(k);
        }
    };

    /** Desenha um instante exato (usado para conferir quadros). */
    seek(kind, t, clock = t) {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
        if (this.kind !== kind) { this.kind = kind; this.#buildText(kind); }
        this.root.classList.add('is-on');
        this.t = t; this.clock = clock;
        this.#render();
    }

    /* ------------------------------ roteiro ------------------------------ */

    #state() {
        const { t, kind } = this;
        const portrait = this.H > this.W;
        const s = {
            fire: 0, reach: 0.085, ign: 1.4, gold: 0, veil: 0, breath: 0, breathA: 0, eye: 0, eyeA: 0, pupil: 0.5, look: [0, 0],
            dawn: 0, flash: 0, flashC: [0.35, 1, 0.6], shake: 0, zoom: 1, dragon: 0, draw: 1, tint: STARLIGHT, sky: 0, shatter: 0, embers: 0, focus: [0, 0]
        };
        if (kind === 'burn') {
            s.fire = 0.9 * this.level;
            s.reach = lerp(0.05, 0.085, this.level) * (1 + 0.08 * Math.sin(this.clock * 0.6));
            s.embers = 0.5 * this.level;
        } else if (kind === 'battle') {
            s.veil = 0.97 * smooth(t, 0, 0.7) * (1 - smooth(t, 6.7, 8.2));
            s.sky = smooth(t, 0.1, 1) * (1 - smooth(t, 6.4, 7.6));
            s.draw = smooth(t, 0.35, 2.55);
            s.dragon = (1 - smooth(t, 6.3, 7.5)) * (1 - 0.55 * smooth(t, 4.3, 5.1));
            s.tint = mix3(STARLIGHT, VIOLET, smooth(t, 2.4, 3.1));
            s.eyeStar = pulse(t, 2.5, 0.14, 1.6) + 0.55 * smooth(t, 2.6, 3) * s.dragon;
            // recua para tomar fôlego e avança ao soltar o fogo
            s.zoom = 1 + 0.03 * smooth(t, 0, 2.5) - 0.045 * smooth(t, 2.5, 3.05) + 0.10 * out3(ramp(t, 3.1, 3.6)) + 0.05 * smooth(t, 3.6, 7);
            s.breath = out3(ramp(t, 3.12, 4.05));
            s.breathA = smooth(t, 3.1, 3.25) * (1 - smooth(t, 4.7, 5.7));
            s.flash = 0.7 * pulse(t, 3.62, 0.08, 0.32);
            s.ign = -0.15 + 1.45 * smooth(t, 3.6, 5);
            s.fire = smooth(t, 3.6, 4) * lerp(1, 0.9 * this.level, smooth(t, 6.4, 8.2));
            s.reach = lerp(0.085, 0.2, smooth(t, 3.7, 4.5) * (1 - smooth(t, 5.4, 7.8)));
            s.reach = lerp(s.reach, lerp(0.05, 0.085, this.level), smooth(t, 6.4, 8.2));
            s.shake = 0.012 * pulse(t, 3.6, 0.05, 0.4);
            s.embers = smooth(t, 3.6, 4.2);
        } else if (kind === 'victory') {
            s.veil = 0.93 * smooth(t, 0, 0.6) * (1 - 0.16 * smooth(t, 3.4, 6.5));
            s.sky = smooth(t, 0.1, 0.8);
            s.draw = smooth(t, 0.05, 0.9);
            s.dragon = 1;
            s.tint = VIOLET;
            s.writhe = smooth(t, 0.9, 1.5) * (1 - smooth(t, 1.75, 1.85));
            s.shatter = Math.max(0, t - 1.75);
            s.flash = 0.62 * pulse(t, 1.72, 0.06, 0.4);
            s.flashC = [1, 0.86, 0.55];
            s.shake = 0.006 * s.writhe + 0.013 * pulse(t, 1.74, 0.04, 0.3);
            s.gold = smooth(t, 1.7, 1.86);
            s.fire = 1 - smooth(t, 1.9, 3.1);
            s.reach = 0.11 + 0.05 * s.writhe + 0.09 * pulse(t, 1.75, 0.15, 0.5);
            s.dawn = 0.92 * smooth(t, 2.5, 6.2) * (1 + 0.03 * Math.sin(this.clock * 0.7));
            s.zoom = 1 + 0.04 * smooth(t, 0, 1.7);
            s.meteors = smooth(t, 3.4, 4);
        } else if (kind === 'defeat') {
            const close = smooth(t, 0, 1.5);
            s.veil = 0.985 * smooth(t, 0.5, 1.5);
            s.fire = 1 - 0.25 * smooth(t, 2, 3.5);
            s.reach = 0.10 + 0.34 * close * (1 - smooth(t, 1.7, 3)) + 0.02 * smooth(t, 2, 3);
            s.eyeA = smooth(t, 1.5, 2.3);
            // a pálpebra abre de uma vez, pisca, e depois pisca de tempos em tempos
            const blink = at => 1 - 0.97 * Math.exp(-(((t - at) / 0.085) ** 2));
            const later = t > 9 ? 1 - 0.97 * Math.exp(-(((((t - 9) % 6.5) - 3) / 0.09) ** 2)) : 1;
            s.eye = out3(ramp(t, 2.25, 2.6)) * blink(3.55) * later * lerp(1, 0.84, smooth(t, 4.2, 5.4));
            s.pupil = lerp(1, 0.12, smooth(t, 2.55, 3.05)) + 0.30 * smooth(t, 4.2, 5.6) + 0.05 * Math.sin(this.clock * 0.9);
            const L = (a, b, x, y, k) => [lerp(k[0], x, smooth(t, a, b)), lerp(k[1], y, smooth(t, a, b))];
            let k = [0, 0]; k = L(2.85, 2.98, -1, 0.1, k); k = L(3.28, 3.42, 0.95, 0, k); k = L(3.8, 3.95, 0, -0.1, k);
            if (t > 9) k = [0.5 * Math.sin(this.clock * 0.23) ** 3, -0.1 + 0.12 * Math.sin(this.clock * 0.31)];
            s.look = k;
            s.flash = 0.35 * pulse(t, 2.3, 0.05, 0.25);
            s.shake = 0.010 * pulse(t, 2.28, 0.04, 0.35);
            s.dragon = 0;
            s.embers = 0.8 * smooth(t, 1.8, 3);
        }
        s.eyeC = [0, portrait ? 0.16 : 0.13];
        s.eyeS = portrait ? 0.44 : Math.min(0.46, 0.36 * this.W / this.H);
        return s;
    }

    /* ------------------------------ desenho ------------------------------ */

    #size() {
        const r = this.root.getBoundingClientRect();
        this.W = Math.max(2, r.width); this.H = Math.max(2, r.height);
        const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
        this.D = Math.min(dpr, 2200 / Math.max(this.W, this.H));
        this.cv.width = Math.round(this.W * this.D); this.cv.height = Math.round(this.H * this.D);
        const g = Math.min(this.scale * Math.max(1, dpr * 0.75), 1500 / Math.max(this.W, this.H));
        this.glc.width = Math.max(2, Math.round(this.W * g)); this.glc.height = Math.max(2, Math.round(this.H * g));
        const cover = this.H > this.W ? 0.93 : 0.9;
        this.K = Math.min(this.W * cover / BOX.w, this.H * 0.76 / BOX.h);
    }

    #initGL() {
        const gl = this.gl = this.glc.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
        if (!gl) return void this.root.classList.add('no-gl');
        const sh = (type, src) => {
            const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o);
            if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error('leitura-estrelas | shader', gl.getShaderInfoLog(o));
            return o;
        };
        const pr = gl.createProgram();
        gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
        gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { this.gl = null; this.root.classList.add('no-gl'); return; }
        gl.useProgram(pr);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
        this.u = new Proxy({}, { get: (o, k) => (o[k] ??= gl.getUniformLocation(pr, k)) });
    }

    #clear() {
        this.ctx.clearRect(0, 0, this.cv.width, this.cv.height);
        this.text.replaceChildren();
        if (this.gl) { this.gl.clearColor(0, 0, 0, 0); this.gl.clear(this.gl.COLOR_BUFFER_BIT); }
    }

    /** ponto da constelação → tela (CSS px) */
    #pt(x, y, s) {
        const cx = BOX.x + BOX.w / 2, cy = BOX.y + BOX.h / 2;
        return [this.W / 2 + (x - cx) * this.K * s.zoom, this.H * (this.kind === 'battle' ? 0.44 : 0.5) + (y - cy) * this.K * s.zoom];
    }

    #render() {
        const s = this.#state(), c = this.clock ?? this.t;
        if (this.gl) {
            const { gl, u } = this, mn = Math.min(this.W, this.H);
            const toQ = ([x, y]) => [(x - this.W / 2) / mn, (this.H / 2 - y) / mn];
            const m = toQ(this.#pt(MOUTH[0], MOUTH[1], s)), l = Math.hypot(250, 178), d = [250 / l, -178 / l];
            gl.viewport(0, 0, this.glc.width, this.glc.height);
            gl.uniform2f(u.uR, this.glc.width, this.glc.height);
            for (const [k, v] of Object.entries({
                uT: c % 600, uFire: s.fire, uReach: s.reach, uIgn: s.ign, uIgnA: Math.atan2(d[1], d[0]) * 0.8, uGold: s.gold, uVeil: s.veil, uBreath: s.breath, uBreathA: s.breathA,
                uEye: s.eye, uEyeA: s.eyeA, uPupil: clamp(s.pupil), uDawn: s.dawn, uFlash: s.flash, uEyeS: s.eyeS
            })) gl.uniform1f(u[k], v);
            const fc = this.kind === 'battle' ? m : this.kind === 'victory' ? toQ(this.#pt(HEART[0], HEART[1], s)) : s.eyeC;
            gl.uniform2f(u.uMouth, fc[0], fc[1]); gl.uniform2f(u.uDir, d[0], d[1]);
            gl.uniform2f(u.uLook, s.look[0], s.look[1]); gl.uniform2f(u.uEyeC, s.eyeC[0], s.eyeC[1]); gl.uniform3f(u.uFlashC, ...s.flashC);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        const { ctx, D } = this;
        ctx.setTransform(D, 0, 0, D, 0, 0);
        ctx.clearRect(0, 0, this.W, this.H);
        ctx.globalCompositeOperation = 'lighter';
        if (s.sky > 0) this.#sky(s, c);
        if (s.dragon > 0) this.#dragon(s, c);
        if (s.meteors > 0) this.#meteors(s, c);
        if (s.embers > 0) this.#embers(s, c);
        const mn = Math.min(this.W, this.H);
        const sx = s.shake * mn * Math.sin(this.t * 71), sy = s.shake * mn * Math.cos(this.t * 59);
        this.cv.style.transform = this.glc.style.transform = s.shake > 0.0004 ? `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) scale(1.03)` : '';
        this.#animText();
    }

    /** brilho redondo pré-desenhado por cor */
    #glow(col) {
        const key = col.map(v => (v / 12) | 0).join();
        if (this.sprites[key]) return this.sprites[key];
        const c = document.createElement('canvas'); c.width = c.height = 64;
        const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, rgb(col, 0.9)); g.addColorStop(0.18, rgb(col, 0.34)); g.addColorStop(0.5, rgb(col, 0.08)); g.addColorStop(1, rgb(col, 0));
        x.fillStyle = g; x.fillRect(0, 0, 64, 64);
        return (this.sprites[key] = c);
    }

    #star(x, y, r, col, a) {
        if (a <= 0.01) return;
        const { ctx } = this;
        ctx.globalAlpha = Math.min(1, a);
        const R = r * 3.4;
        ctx.drawImage(this.#glow(col), x - R, y - R, R * 2, R * 2);
        ctx.fillStyle = '#fff';
        const w = r * 0.13;
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
            const c = Math.cos(i * Math.PI / 2), n = Math.sin(i * Math.PI / 2);
            ctx.lineTo(x + c * r, y + n * r);
            ctx.lineTo(x + (c - n) * w, y + (n + c) * w);
        }
        ctx.fill();
        ctx.globalAlpha = 1;
    }

    #sky(s, c) {
        const { ctx, W, H } = this, n = Math.round(clamp(W * H / 5200, 70, 260));
        ctx.fillStyle = '#dfe6ff';
        for (let i = 0; i < n; i++) {
            const tw = 0.5 + 0.5 * Math.sin(c * (0.6 + rand(i + 900)) + i);
            ctx.globalAlpha = s.sky * (0.15 + 0.6 * rand(i + 300)) * (0.55 + 0.45 * tw);
            const r = 0.4 + 1 * rand(i + 600) ** 3;
            ctx.beginPath(); ctx.arc(rand(i) * W, rand(i + 5000) * H, r, 0, 6.283); ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    #dragon(s, c) {
        const { ctx, K } = this, z = K * s.zoom;
        const broke = s.shatter > 0;
        const wr = s.writhe ?? 0;
        const bend = (x, y) => {
            const [a, b] = this.#pt(x, y, s);
            if (!wr) return [a, b];
            const k = (x - 390) / 1500;
            return [a + wr * 9 * Math.sin(c * 17 + y * 0.012) * K * 2, b - wr * 120 * K * k * k + wr * 8 * Math.sin(c * 21 + x * 0.01) * K * 2];
        };
        const lw = Math.max(0.9, 2.2 * z);
        ctx.lineJoin = 'round';
        for (let i = 0; i < LINES.length; i++) {
            const [pts, ox, oy, len, ord, part] = LINES[i];
            if (part === 'breath') continue;
            const g = clamp((s.draw * 1.12 - ord) / 0.12);
            if (g <= 0) continue;
            let a = s.dragon * 0.92, dx = 0, dy = 0, rot = 0, col = s.tint;
            const mid = [(pts[0] + pts[pts.length >> 1 & ~1]) / 2, (pts[1] + pts[(pts.length >> 1 & ~1) + 1]) / 2];
            if (broke) {
                const dist = Math.hypot(mid[0] - HEART[0], mid[1] - HEART[1]), age = s.shatter - dist / 2600;
                if (age > 0) {
                    a *= Math.max(0, 1 - age / 0.85) ** 1.3;
                    if (a < 0.01) continue;
                    const v = out3(clamp(age / 1.3));
                    dx = ((mid[0] - HEART[0]) * 0.16 + (rand(i) - 0.5) * 130) * v * K; dy = ((mid[1] - HEART[1]) * 0.12 + (rand(i + 50) - 0.5) * 90) * v * K + 120 * K * age * age;
                    rot = (rand(i + 99) - 0.5) * 1.5 * v; col = mix3([255, 255, 255], GOLD, clamp(age * 3));
                }
            }
            const [mx, my] = bend(mid[0], mid[1]);
            ctx.save();
            if (g < 1) { const o = bend(ox, oy); ctx.beginPath(); ctx.arc(o[0], o[1], (len + 4) * z * g, 0, 6.283); ctx.clip(); }
            ctx.translate(mx + dx, my + dy); if (rot) { const k = Math.max(0.05, 1 - (s.shatter - Math.hypot(mid[0] - HEART[0], mid[1] - HEART[1]) / 2600) * 0.9); ctx.rotate(rot); ctx.scale(k, k); }
            ctx.beginPath();
            for (let j = 0; j < pts.length; j += 2) { const q = bend(pts[j], pts[j + 1]); ctx.lineTo(q[0] - mx, q[1] - my); }
            ctx.closePath();
            ctx.strokeStyle = rgb(col, 0.10 * a); ctx.lineWidth = lw * 6; ctx.stroke();
            ctx.strokeStyle = rgb(col, 0.20 * a); ctx.lineWidth = lw * 2.2; ctx.stroke();
            ctx.fillStyle = rgb(mix3(col, [255, 255, 255], 0.35), a); ctx.fill();
            ctx.strokeStyle = rgb(col, a * 0.6); ctx.lineWidth = Math.max(0.5, 0.7 - z * 0.3); ctx.stroke();
            ctx.restore();
        }
        const size = [0, 9, 16, 27];
        for (let i = 0; i < STARS.length; i++) {
            const [x, y, m, ord, part] = STARS[i];
            if (part === 'breath') continue;
            const born = clamp((s.draw * 1.12 - ord) / 0.05);
            if (born <= 0) continue;
            const birth = 1 + (m === 1 ? 0.5 : 1.4) * Math.max(0, 1 - Math.abs(s.draw * 1.12 - ord - 0.04) / 0.07);
            let [px, py] = bend(x, y), r = Math.max(2.2, size[m] * z * 1.25) * (0.88 + 0.12 * Math.sin(c * 2.3 + i * 1.7)) * (s.draw < 1 ? birth : 1), col = s.tint, a = s.dragon * born;
            if (broke) {
                const age = s.shatter - Math.hypot(x - HEART[0], y - HEART[1]) / 2600;
                if (age > 0) {
                    // a estrela se solta, hesita e voa para o seu lugar no céu
                    const k0 = clamp((age - 0.25 - 0.5 * rand(i + 7)) / (1.5 + rand(i + 8)));
                    const tx = (0.03 + 0.94 * rand(i + 21)) * this.W, ty = (0.03 + 0.80 * rand(i + 43) ** 1.25) * this.H;
                    const at = k => { const e = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; const bx = Math.sin(k * Math.PI) * (rand(i + 77) - 0.5) * 0.3 * this.W; return [lerp(px, tx, e) + bx * (1 - e), lerp(py, ty, e) - Math.sin(e * Math.PI) * 0.08 * this.H]; };
                    col = mix3([255, 255, 255], GOLD, clamp(age));
                    if (k0 > 0 && k0 < 1) {
                        ctx.lineCap = 'round';
                        for (let q = 0; q < 7; q++) {
                            const A = at(clamp(k0 - q * 0.012)), B = at(clamp(k0 - (q + 1) * 0.012));
                            ctx.strokeStyle = rgb(GOLD, 0.45 * (1 - q / 7) * Math.sin(k0 * Math.PI)); ctx.lineWidth = Math.max(0.6, r * 0.13 * (1 - q / 8));
                            ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(...B); ctx.stroke();
                        }
                    }
                    [px, py] = at(k0);
                    r *= lerp(1.25, 0.85, k0);
                }
            }
            this.#star(px, py, r, col, a);
        }
        // onda de luz que quebra a constelação
        if (broke && s.shatter < 1.1) {
            const [hx, hy] = this.#pt(HEART[0], HEART[1], s), k = s.shatter / 1.1;
            ctx.strokeStyle = rgb(GOLD, 0.8 * (1 - k) ** 2); ctx.lineWidth = lerp(10, 1, k);
            ctx.beginPath(); ctx.arc(hx, hy, out3(k) * Math.hypot(this.W, this.H) * 0.62, 0, 6.283); ctx.stroke();
            // rachaduras de luz a partir do coração
            for (let i = 0; i < 11; i++) {
                let a = i / 11 * 6.283 + rand(i) * 0.4, x = hx, y = hy; const L = out3(clamp(s.shatter / 0.28)) * Math.min(this.W, this.H) * (0.18 + 0.4 * rand(i + 5));
                ctx.strokeStyle = rgb([255, 240, 205], 0.9 * Math.max(0, 1 - s.shatter / 0.75)); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y);
                for (let j = 1; j <= 6; j++) { a += (rand(i * 9 + j) - 0.5) * 0.9; x += Math.cos(a) * L / 6; y += Math.sin(a) * L / 6; ctx.lineTo(x, y); }
                ctx.stroke();
            }
        }
        if (s.eyeStar > 0) {
            const [ex, ey] = this.#pt(EYE[0], EYE[1], s), R = Math.max(14, 85 * z) * (0.7 + 0.5 * s.eyeStar);
            ctx.globalAlpha = Math.min(1, s.eyeStar); ctx.drawImage(this.#glow(MINT), ex - R, ey - R, R * 2, R * 2);
            const g = ctx.createLinearGradient(ex - R * 2.4, ey, ex + R * 2.4, ey); g.addColorStop(0, rgb(MINT, 0)); g.addColorStop(0.5, rgb([225, 255, 238], 0.9)); g.addColorStop(1, rgb(MINT, 0));
            ctx.fillStyle = g; ctx.fillRect(ex - R * 2.4, ey - 1, R * 4.8, 2); ctx.globalAlpha = 1;
        }
    }

    #meteors(s, c) {
        const { ctx, W, H } = this;
        for (let i = 0; i < 3; i++) {
            const per = 3.1 + i * 1.3, n = Math.floor((c + i * 1.1) / per), k = ((c + i * 1.1) % per) / 0.75;
            if (k >= 1) continue;
            const x0 = (0.15 + 0.8 * rand(n * 3 + i)) * W, y0 = 0.36 * rand(n * 5 + i) * H, L = 0.3 * Math.min(W, H);
            const x = x0 - L * k * 1.6, y = y0 + L * k * 0.8, g = ctx.createLinearGradient(x, y, x + L * 0.6, y - L * 0.3), a = Math.sin(k * Math.PI) * s.meteors;
            g.addColorStop(0, rgb([255, 246, 218], 0.9 * a)); g.addColorStop(1, rgb(GOLD, 0));
            ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + L * 0.6, y - L * 0.3); ctx.stroke();
        }
    }

    #embers(s, c) {
        const { ctx, W, H } = this, n = Math.round(clamp((W + H) / 38, 18, 64)), mn = Math.min(W, H);
        for (let i = 0; i < n; i++) {
            const life = 3 + 4 * rand(i + 1), k = ((c + rand(i + 2) * life) % life) / life, side = rand(i + 3);
            const x0 = side < 0.6 ? rand(i + 4) * W : side < 0.8 ? 0 : W, y0 = side < 0.6 ? H : H * (0.4 + 0.6 * rand(i + 5));
            const inward = side < 0.6 ? 0 : side < 0.8 ? 1 : -1;
            const x = x0 + (inward * 0.12 * k + 0.02 * Math.sin(c * 1.7 + i * 2)) * mn, y = y0 - k * mn * (0.12 + 0.3 * rand(i + 6));
            ctx.globalAlpha = s.embers * Math.sin(k * Math.PI) * (0.6 + 0.4 * Math.sin(c * 9 + i));
            const r = 1.5 + 2.5 * rand(i + 9);
            ctx.drawImage(this.#glow(rand(i + 7) < 0.5 ? MINT : VIOLET), x - r * 2, y - r * 2, r * 4, r * 4);
        }
        ctx.globalAlpha = 1;
    }

    /* ------------------------------ texto ------------------------------ */

    #buildText(kind) {
        this.text.replaceChildren();
        this.text.dataset.kind = kind;
        const tx = this.texts[kind];
        this.letters = [];
        if (!tx) return;
        const h = document.createElement('h1');
        h.setAttribute('aria-label', tx.title);
        for (const word of tx.title.split(' ')) {
            const w = document.createElement('b');
            for (const ch of word) { const l = document.createElement('span'); l.textContent = ch; w.append(l); this.letters.push(l); }
            h.append(w, ' ');
        }
        this.text.append(h);
        this.sub = null;
        if (tx.sub) { this.sub = document.createElement('p'); this.sub.textContent = tx.sub; this.text.append(this.sub); }
    }

    #animText() {
        const { t, kind, letters } = this;
        if (!letters?.length) return;
        const n = letters.length, set = (el, a, tf, f) => { el.style.opacity = a.toFixed(3); el.style.transform = tf; el.style.filter = f; };
        const from = { battle: 4.1, victory: 4.3, defeat: 4.5 }[kind];
        letters.forEach((l, i) => {
            if (kind === 'battle') {
                // sai do fogo: da esquerda para a direita, ainda em brasa
                const k = out3(ramp(t, from + i * 0.028, from + 0.5 + i * 0.028)), o = smooth(t, 6.6, 7.5);
                set(l, k * (1 - o), `translateY(${((1 - k) * 0.35 - o * 0.25).toFixed(3)}em)`, k < 1 ? `blur(${((1 - k) * 8).toFixed(1)}px) brightness(${(1 + 1.6 * (1 - k)).toFixed(2)})` : o > 0 ? `blur(${(o * 6).toFixed(1)}px)` : '');
            } else if (kind === 'victory') {
                // do centro para fora, como luz que se espalha
                const d = Math.abs(i - (n - 1) / 2) * 0.055, k = out3(ramp(t, from + d, from + 1.1 + d));
                set(l, k, `scale(${(1 + 0.22 * (1 - k)).toFixed(3)})`, k < 1 ? `blur(${((1 - k) * 10).toFixed(1)}px) brightness(${(1 + 1.2 * (1 - k)).toFixed(2)})` : '');
            } else {
                // surge do escuro em ordem irregular
                const d = rand(i + 3) * 0.9, k = smooth(t, from + d, from + 1.2 + d);
                set(l, k, '', k < 1 ? `blur(${((1 - k) * 5).toFixed(1)}px)` : '');
            }
        });
        if (this.sub) { const k = smooth(t, from + 1.7, from + 2.9); set(this.sub, k, '', ''); }
    }
}
