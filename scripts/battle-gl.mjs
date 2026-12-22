/*
 * Motor da Batalha Final: tudo é desenhado na placa de vídeo, num canvas próprio (WebGL).
 *  - "fogo": um shader de tela cheia com a noite, as chamas das bordas, o sopro e o clarão;
 *  - "estrelas": a nuvem de pontos do weredragon (assets/battle/dragon.json) e as fagulhas.
 * As cenas (abertura, luta, vitória, derrota) são funções do tempo: dado um instante, devolvem o quadro.
 * Este arquivo não conhece o Foundry.
 */

/** Duração da abertura, em segundos. */
export const INTRO = 7;
/** Boca e olho do weredragon, nas coordenadas da nuvem de pontos. */
const MOUTH = [0.915, 0.12], EYE = [0.853, -0.022], NECK = [0.16, 0.1];
const DRAGON_HALF_HEIGHT = 0.63;

const QUAD_VS = `attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;

const FIRE_FS = `
precision highp float;
uniform vec2 uRes; uniform float uTime;
uniform float uNight, uHeat, uBand, uIgnite, uGold, uGreen;
uniform vec2 uMouth; uniform float uDir, uBreath, uBreathFade, uReach;
uniform vec4 uFlash; uniform vec2 uFlashAt;
uniform float uDark;
const float PI = 3.14159265;
float hash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float v = 0.0, a = 0.52; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 1.7; a *= 0.5; } return v; }
// da beira escura da chama até o miolo quase branco
vec3 ramp(float f, float green) {
    vec3 lo = mix(vec3(0.20, 0.02, 0.42), vec3(0.00, 0.22, 0.14), green);
    vec3 mid = mix(vec3(0.62, 0.20, 1.00), vec3(0.12, 0.86, 0.42), green);
    vec3 hi = mix(vec3(0.96, 0.62, 1.00), vec3(0.66, 1.00, 0.58), green);
    lo = mix(lo, vec3(0.42, 0.14, 0.02), uGold); mid = mix(mid, vec3(1.00, 0.62, 0.16), uGold); hi = mix(hi, vec3(1.00, 0.95, 0.76), uGold);
    vec3 c = mix(lo, mid, smoothstep(0.08, 0.55, f));
    return mix(c, hi, smoothstep(0.72, 1.05, f));
}
void main() {
    vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    float m = min(uRes.x, uRes.y);
    vec3 c = vec3(0.0); float shade = 0.0;

    // noite: escuridão, uma névoa roxa e o céu cheio de estrelas
    if (uNight > 0.003) {
        vec2 q = p / m;
        float neb = fbm(vec3(q * 1.7, uTime * 0.05));
        float neb2 = fbm(vec3(q * 3.1 + 4.0, uTime * 0.07));
        shade = 0.95 * uNight;
        c += mix(mix(vec3(0.10, 0.03, 0.22), vec3(0.02, 0.10, 0.12), neb2), mix(vec3(0.30, 0.17, 0.04), vec3(0.10, 0.09, 0.26), neb2), uGold) * pow(neb, 2.0) * (1.5 + 1.1 * uGold) * uNight;
        for (int k = 0; k < 2; k++) {
            float s = k == 0 ? 17.0 : 39.0;
            vec2 g = q * s, id = floor(g), o = fract(g) - 0.5;
            float h = hash(vec3(id, 3.0 + float(k)));
            o -= 0.7 * (vec2(hash(vec3(id, 5.0)), hash(vec3(id, 7.0))) - 0.5);
            float tw = 0.55 + 0.45 * sin(uTime * (1.0 + 2.5 * h) + h * 40.0);
            c += mix(vec3(0.75, 0.7, 1.0), vec3(1.0, 0.95, 0.85), h) * step(0.70, h) * exp(-dot(o, o) * (k == 0 ? 900.0 : 260.0)) * tw * 0.9 * uNight;
        }
    }
    shade = max(shade, uDark * (0.42 + 0.5 * smoothstep(0.2, 0.75, length((p - uRes * 0.5) / uRes))));

    // chamas: d é a distância à borda (com os cantos arredondados), a é o ângulo em volta da tela
    if (uHeat > 0.01) {
        float kk = m * 0.055;
        float d = -kk * log(exp(-p.x / kk) + exp(-(uRes.x - p.x) / kk) + exp(-p.y / kk) + exp(-(uRes.y - p.y) / kk));
        d = max(d + kk * 0.35, 0.0);
        float band = m * uBand;
        if (d < band * 2.6) {
            vec2 n = (p - uRes * 0.5) / (uRes * 0.5);
            float a = atan(n.y, n.x);
            float lit = 1.0;
            if (uIgnite < 1.0) {
                float front = uIgnite * 1.12, at = abs(a) / PI;
                lit = smoothstep(front, front - 0.10, at) * (1.0 + 1.1 * exp(-pow((at - front + 0.08) / 0.07, 2.0)));
            }
            if (lit > 0.004) {
                float per = 2.0 * (uRes.x + uRes.y) / m;
                vec2 dir = vec2(cos(a), sin(a));
                float x = d / band;
                // línguas: largas e lentas por baixo, finas e rápidas por cima
                float slow = noise(vec3(dir * per * 0.75, uTime * 0.45));
                float curl = (noise(vec3(dir * per * 1.7, x * 1.6 - uTime * 1.1)) - 0.5) * 0.09;
                vec2 bent = vec2(cos(a + curl * x), sin(a + curl * x));
                float body = fbm(vec3(bent * per * 1.55, x * 1.15 - uTime * 1.25));
                float lick = fbm(vec3(bent * per * 3.6, x * 1.9 - uTime * 2.5));
                float tall = 0.42 + 1.05 * slow;
                float f = (body * 0.85 + lick * 0.95) * 1.35 - 0.34 - x / tall * 0.82;
                f = clamp(f, 0.0, 1.0) * smoothstep(0.0, 0.12, uHeat);
                f = pow(f, 1.12) * min(lit, 1.6);
                float g = smoothstep(0.49, 0.55, noise(vec3(dir * 2.1 + 9.0, uTime * 0.13)) + (lick - 0.5) * 0.16 + uGreen * 0.45);
                float power = min(uHeat, 1.35);
                // veios escuros entre as línguas
                f *= 0.55 + 0.75 * smoothstep(0.30, 0.62, lick);
                c += ramp(clamp(f * 0.86, 0.0, 1.0), g) * min(f, 0.82) * 1.3 * power;
                c += ramp(0.4, g) * exp(-x * 2.6) * 0.30 * power * min(lit, 1.3);
                // o mapa escurece atrás do fogo: assim ele aparece também em cenas claras
                shade = max(shade, clamp(smoothstep(0.0, 0.35, f) * 0.85 + exp(-x * 1.9) * 0.5, 0.0, 0.92) * min(lit, 1.0) * min(uHeat, 1.0));
            }
        }
    }

    // o sopro: um cone de fogo que sai da boca
    if (uBreath > 0.002 && uBreathFade > 0.002) {
        vec2 v = (p - uMouth) / m;
        float cs = cos(uDir), sn = sin(uDir);
        vec2 l = vec2(v.x * cs + v.y * sn, -v.x * sn + v.y * cs);
        if (l.x > -0.03) {
            float reach = uReach / m, w = 0.010 + 0.30 * pow(max(l.x, 0.0), 0.92);
            float wav = (noise(vec3(l.x * 5.0 - uTime * 7.0, 2.0, uTime)) - 0.5) * 0.10 * smoothstep(0.0, 0.5, l.x);
            float y = (l.y + wav) / w;
            float t1 = fbm(vec3(l.x * 5.5 - uTime * 8.5, y * 1.5, uTime * 1.3));
            float t2 = fbm(vec3(l.x * 12.0 - uTime * 14.0, y * 3.4, uTime * 2.0));
            float front = smoothstep(reach * uBreath * 1.15, reach * uBreath * 0.85 - 0.05, l.x + (t1 - 0.5) * 0.25);
            float f = clamp((1.0 - y * y) * 0.50 + (t1 * 1.05 + t2 * 0.85) * 1.15 - 0.92 + 0.35 * exp(-l.x * 7.0) - 0.05 * l.x, 0.0, 1.0);
            f *= smoothstep(1.5, 0.6, abs(y) + (t2 - 0.5) * 0.9) * front * uBreathFade * smoothstep(-0.02, 0.02, l.x);
            float g = clamp(1.1 - abs(y) * 0.85 + (t2 - 0.5), 0.0, 1.0);
            c += ramp(clamp(f * 1.15 + 0.22 * exp(-l.x * 9.0), 0.0, 1.0), g) * f * 1.75;
            c += vec3(0.10, 0.55, 0.28) * exp(-abs(y) * 1.5) * front * uBreathFade * 0.20 * smoothstep(-0.02, 0.02, l.x);
        }
    }

    // clarão
    float r = length((p - uFlashAt) / m);
    c += uFlash.rgb * uFlash.a * (exp(-r * r * 5.0) * 1.5 + exp(-r * 2.2) * 0.55);
    shade = max(shade, clamp(uFlash.a * exp(-r * 2.4), 0.0, 1.0));
    c = 1.0 - exp(-c * 1.15);
    gl_FragColor = vec4(min(c, vec3(1.0)), clamp(max(shade, max(c.r, max(c.g, c.b)) * 0.55), 0.0, 1.0));
}`;

/* Pontos do weredragon. aP: x, y, parte, tamanho; aS: três números aleatórios fixos do ponto. */
const STAR_VS = `
precision highp float;
attribute vec4 aP; attribute vec3 aS;
uniform vec2 uRes, uCenter; uniform float uScale, uTime, uForm, uShatter, uRear, uFlap, uPx, uSoft, uAlpha, uEye, uTilt;
uniform vec2 uHeart;
varying vec4 vC; varying float vBig;
uniform vec3 uTint; uniform float uGoldK;
void main() {
    vec2 q = aP.xy; float part = aP.z, size = aP.w;
    // asas: abrem e fecham em volta da linha que as prende ao corpo
    if (part > 1.5 && part < 2.5) {
        float k = clamp((q.x + 0.93) / 0.89, 0.0, 1.0);
        float base = mix(0.31, 0.107, k);
        float up = base - q.y;
        q.y = base - up * uFlap;
        q.x += (uFlap - 1.0) * up * 0.45;
    }
    // cauda: ondula mais na ponta
    if (part > 0.5 && part < 1.5) {
        float far = clamp((0.31 - q.y) / 0.94, 0.0, 1.0);
        q.x += sin(uTime * 1.25 - far * 2.6) * 0.055 * far;
        q.y += cos(uTime * 1.0 - far * 2.0) * 0.022 * far;
    }
    // pescoço e cabeça: respiram e recuam antes do sopro
    if (part < 0.5 || (part > 4.5)) {
        float w = smoothstep(${NECK[0].toFixed(2)}, 0.62, q.x);
        float an = (uRear + 0.022 * sin(uTime * 1.1)) * w;
        vec2 v = q - vec2(${NECK[0].toFixed(2)}, ${NECK[1].toFixed(2)});
        q = vec2(${NECK[0].toFixed(2)}, ${NECK[1].toFixed(2)}) + mat2(cos(an), sin(an), -sin(an), cos(an)) * v;
    }
    // montagem: cada estrela vem do céu na sua vez, em curva
    float k = clamp((uForm * 1.55 - aS.x * 0.55), 0.0, 1.0);
    k = 1.0 - pow(1.0 - k, 3.0);
    float an = aS.y * 6.2831853, far = 1.3 + 1.6 * aS.z;
    vec2 from = vec2(cos(an) * 1.5, sin(an)) * far;
    vec2 s = mix(from, q, k);
    s += vec2(-(q - from).y, (q - from).x) * sin(3.14159 * k) * 0.24;
    // estilhaço: voa para longe do coração e cai
    vec2 out2 = normalize(q - uHeart + (aS.yz - 0.5) * 0.5 + 0.0001);
    s += out2 * uShatter * (0.35 + 2.1 * aS.x * aS.x) + vec2(0.0, 0.55) * uShatter * uShatter * (0.3 + aS.z);
    s = mat2(cos(uTilt), sin(uTilt), -sin(uTilt), cos(uTilt)) * s;
    vec2 px = uCenter + s * uScale;
    gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
    float star = step(40.0, size), eye = step(6.5, part);
    float tw = 0.72 + 0.28 * sin(uTime * (1.4 + 3.0 * aS.x) + aS.y * 40.0);
    float moving = 1.0 - k;
    float ps = mix(size * 0.15, size * 0.50, star) * uPx * (0.8 + 0.2 * tw);
    vec3 col = mix(uTint, vec3(1.0), mix(0.25 + 0.4 * aS.z, 0.75, star));
    col = mix(col, mix(vec3(1.0, 0.72, 0.28), vec3(1.0, 0.97, 0.85), aS.z), uGoldK);
    float al = uAlpha * mix(0.62 + 0.38 * tw, tw, star) * mix(1.0, 0.75, moving) * (1.0 - smoothstep(0.55, 1.25, uShatter * (0.65 + 0.6 * aS.y)));
    if (uSoft > 0.5) { ps = uScale * (0.10 + 0.06 * aS.x); col = mix(uTint, vec3(1.0, 0.7, 0.3), uGoldK) * 0.9; al *= 0.075 * k * (1.0 - eye) * (1.0 - star) * step(0.5, aS.y); }
    else if (eye > 0.5) { ps = uScale * 0.20 * uEye; col = vec3(0.35, 1.0, 0.5); al = uAlpha * uEye * k * (1.0 - smoothstep(0.0, 0.3, uShatter)); }
    vC = vec4(col, al); vBig = max(star, eye);
    gl_PointSize = al < 0.004 ? 0.0 : max(ps, 1.6);
}`;
const STAR_FS = `
precision mediump float;
varying vec4 vC; varying float vBig; uniform highp float uSoft;
void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0; float d = length(q);
    if (d > 1.0) discard;
    float a;
    if (uSoft > 0.5) a = pow(1.0 - d, 2.0);
    else if (vBig > 0.5) a = exp(-d * d * 42.0) * 1.5 + 0.30 * exp(-d * 7.0) + (exp(-abs(q.x) * 26.0) * exp(-abs(q.y) * 3.2) + exp(-abs(q.y) * 26.0) * exp(-abs(q.x) * 3.2)) * 0.85 * (1.0 - d);
    else a = exp(-d * d * 5.0) * (1.0 - d * d);
    vec3 c = mix(vC.rgb, vec3(1.0), vBig * exp(-d * d * 60.0) * (1.0 - uSoft));
    gl_FragColor = vec4(c * a * vC.a, a * vC.a * 0.35);
}`;

/* Fagulhas: a posição sai só do número de cada uma e do tempo. */
const EMBER_VS = `
precision highp float;
attribute vec4 aE;
uniform vec2 uRes; uniform float uTime, uHeat, uBand, uPx, uGold, uIgnite, uRain;
varying vec4 vC;
void main() {
    float m = min(uRes.x, uRes.y), life = fract(uTime * (0.10 + 0.16 * aE.w) + aE.z);
    float cyc = floor(uTime * (0.10 + 0.16 * aE.w) + aE.z);
    float u = fract(aE.x + cyc * 0.618), per = 2.0 * (uRes.x + uRes.y), l = u * per;
    vec2 p, n;
    if (l < uRes.x) { p = vec2(l, uRes.y); n = vec2(0.0, -1.0); }
    else if (l < uRes.x + uRes.y) { p = vec2(uRes.x, l - uRes.x); n = vec2(-1.0, 0.0); }
    else if (l < 2.0 * uRes.x + uRes.y) { p = vec2(l - uRes.x - uRes.y, 0.0); n = vec2(0.0, 1.0); }
    else { p = vec2(0.0, l - 2.0 * uRes.x - uRes.y); n = vec2(1.0, 0.0); }
    float go = m * uBand * (1.2 + 3.4 * aE.y) * (0.7 + 0.3 * uHeat);
    vec2 t = vec2(-n.y, n.x);
    vec2 q = p + n * go * (1.0 - pow(1.0 - life, 1.7)) + t * sin(life * 9.0 + aE.y * 30.0) * m * 0.018 - vec2(0.0, m * 0.07 * life);
    // chuva de estrelas da vitória: cai devagar pela tela toda
    vec2 fall = vec2(fract(aE.x + 0.05 * sin(uTime * 0.6 + aE.y * 20.0)) * uRes.x, (life * 1.15 - 0.08) * uRes.y);
    q = mix(q, fall, uRain);
    vec2 nn = (p - uRes * 0.5) / (uRes * 0.5);
    float lit = max(uRain, smoothstep(uIgnite * 1.1, uIgnite * 1.1 - 0.06, abs(atan(nn.y, nn.x)) / 3.14159265));
    gl_Position = vec4(q.x / uRes.x * 2.0 - 1.0, 1.0 - q.y / uRes.y * 2.0, 0.0, 1.0);
    vec3 col = mix(mix(vec3(0.82, 0.55, 1.0), vec3(0.45, 1.0, 0.62), step(0.55, fract(aE.x * 7.0))), vec3(1.0, 0.84, 0.48), uGold);
    float al = min(uHeat, 1.2) * lit * smoothstep(0.0, 0.08, life) * pow(1.0 - life, 0.9) * (0.55 + 0.45 * sin(uTime * 11.0 + aE.x * 90.0));
    vC = vec4(col, al);
    gl_PointSize = al < 0.01 ? 0.0 : max((5.0 + 9.0 * aE.w) * uPx * (1.0 + 0.7 * uRain), 3.0);
}`;
const EMBER_FS = `
precision mediump float; varying vec4 vC;
void main() { float d = length(gl_PointCoord * 2.0 - 1.0); if (d > 1.0) discard;
  float a = exp(-d * d * 9.0) + 0.25 * (1.0 - d); gl_FragColor = vec4(mix(vC.rgb, vec3(1.0), exp(-d * d * 22.0)) * a * vC.a, a * vC.a * 0.3); }`;

const EMBERS = 170;

export class BattleGL {
    /** @param {HTMLCanvasElement} canvas  @param {{points:number[]}} dragon */
    constructor(canvas, dragon) {
        const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
        if (!gl) throw new Error('sem WebGL');
        this.canvas = canvas;
        this.gl = gl;
        // A placa compila os shaders em paralelo; perguntar pelo resultado antes da hora trava a página (até 2 s)
        this.parallel = gl.getExtension('KHR_parallel_shader_compile');
        const pending = [this.#compile(QUAD_VS, FIRE_FS), this.#compile(STAR_VS, STAR_FS), this.#compile(EMBER_VS, EMBER_FS)];
        /** Resolve quando dá para desenhar sem travar. */
        this.ready = this.#settled(pending).then(() => {
            [this.fire, this.stars, this.embers] = pending.map(p => this.#link(p));
        });
        this.quad = this.#buffer([-1, -1, 3, -1, -1, 3]);
        let seed = 77;
        const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        const pts = [], rand = [], src = dragon.points;
        for (let i = 0; i < src.length; i += 4) {
            pts.push(src[i] / 1000, src[i + 1] / 1000, src[i + 2], src[i + 3]);
            rand.push(rnd(), rnd(), rnd());
        }
        pts.push(...EYE, 7, 140);
        rand.push(0.1, 0.5, 0.5);
        this.count = pts.length / 4;
        this.pts = this.#buffer(pts);
        this.rand = this.#buffer(rand);
        this.emb = this.#buffer(Array.from({ length: EMBERS * 4 }, rnd));
    }

    #compile(vs, fs) {
        const gl = this.gl, p = gl.createProgram();
        const shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
            const s = gl.createShader(type);
            gl.shaderSource(s, src);
            gl.compileShader(s);
            gl.attachShader(p, s);
            return s;
        });
        gl.linkProgram(p);
        return { p, shaders };
    }

    async #settled(list) {
        if (!this.parallel) return;
        const done = this.parallel.COMPLETION_STATUS_KHR;
        const limit = performance.now() + 15000;
        while (performance.now() < limit && !this.gl.isContextLost() && !list.every(({ p }) => this.gl.getProgramParameter(p, done)))
            await new Promise(r => setTimeout(r, 40));
    }

    #link({ p, shaders }) {
        const gl = this.gl;
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(shaders.map(s => gl.getShaderInfoLog(s)).join('\n') || gl.getProgramInfoLog(p) || 'contexto perdido');
        const u = {};
        for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
            const { name, type } = gl.getActiveUniform(p, i);
            u[name] = [gl.getUniformLocation(p, name), type];
        }
        return { p, u, a: name => gl.getAttribLocation(p, name) };
    }

    #buffer(data) {
        const gl = this.gl, b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        return b;
    }

    #use(prog, values, attribs) {
        const gl = this.gl;
        gl.useProgram(prog.p);
        for (const [name, [loc, type]] of Object.entries(prog.u)) {
            const v = values[name] ?? 0;
            if (type === gl.FLOAT) gl.uniform1f(loc, v);
            else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc, v || [0, 0]);
            else if (type === gl.FLOAT_VEC3) gl.uniform3fv(loc, v || [0, 0, 0]);
            else gl.uniform4fv(loc, v || [0, 0, 0, 0]);
        }
        for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
        for (const [name, buffer, size] of attribs) {
            const at = prog.a(name);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.enableVertexAttribArray(at);
            gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
        }
    }

    /**
     * Desenha um quadro.
     * @param {object} s     cena (veja scene*)
     * @param {number} time  relógio contínuo, em segundos
     */
    draw(s, time) {
        const gl = this.gl, W = this.canvas.width, H = this.canvas.height, m = Math.min(W, H);
        gl.viewport(0, 0, W, H);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        const shake = (s.shake ?? 0) * m * 0.012;
        const sh = [Math.sin(time * 71) * shake, Math.cos(time * 83) * shake];
        const d = s.dragon;
        let mouth = [0, 0], center, scale;
        if (d) {
            // o weredragon cabe na tela tanto deitada quanto em pé
            scale = Math.min(W * 0.42, (H * 0.40) / DRAGON_HALF_HEIGHT) * (d.scale ?? 1);
            center = [W * (d.x ?? 0.5) + sh[0], H * (d.y ?? 0.5) + sh[1]];
            const an = (d.rear ?? 0) + 0.022 * Math.sin(time * 1.1), [nx, ny] = NECK, vx = MOUTH[0] - nx, vy = MOUTH[1] - ny;
            mouth = [center[0] + (nx + vx * Math.cos(an) - vy * Math.sin(an)) * scale, center[1] + (ny + vx * Math.sin(an) + vy * Math.cos(an)) * scale];
        }
        gl.disable(gl.BLEND);
        const flashAt = s.flashAt ? [W * s.flashAt[0], H * s.flashAt[1]] : mouth;
        this.#use(this.fire, {
            uRes: [W, H], uTime: time, uNight: s.night ?? 0, uDark: s.dark ?? 0, uHeat: s.heat ?? 0, uBand: s.band ?? 0.13, uIgnite: s.ignite ?? 1,
            uGold: s.gold ?? 0, uGreen: s.green ?? 0, uMouth: mouth, uDir: s.breathDir ?? 0, uBreath: s.breath ?? 0, uBreathFade: s.breathFade ?? 1,
            uReach: Math.hypot(W, H) * 0.75, uFlash: s.flash ?? [0, 0, 0, 0], uFlashAt: flashAt
        }, [['a', this.quad, 2]]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const px = m / 760;
        if (d && (d.alpha ?? 1) > 0.004) {
            const v = {
                uRes: [W, H], uCenter: center, uScale: scale, uTime: time, uForm: d.form ?? 1, uShatter: d.shatter ?? 0, uRear: d.rear ?? 0,
                uFlap: d.flap ?? 1, uPx: Math.max(px, 0.62) * Math.min(1.5, Math.max(1, d.scale ?? 1)), uAlpha: d.alpha ?? 1, uEye: d.eye ?? 0, uTilt: d.tilt ?? 0,
                uHeart: d.heart ?? [0.12, 0.05], uTint: d.tint ?? [0.68, 0.42, 1], uGoldK: d.gold ?? 0
            };
            const at = [['aP', this.pts, 4], ['aS', this.rand, 3]];
            this.#use(this.stars, { ...v, uSoft: 1 }, at);
            gl.drawArrays(gl.POINTS, 0, this.count);
            this.#use(this.stars, { ...v, uSoft: 0 }, at);
            gl.drawArrays(gl.POINTS, 0, this.count);
        }
        if ((s.heat ?? 0) > 0.05 || s.rain) {
            this.#use(this.embers, {
                uRes: [W, H], uTime: time, uHeat: s.rain ? s.rain : s.heat, uBand: s.band ?? 0.13, uPx: Math.max(px, 0.7), uGold: s.gold ?? 0,
                uIgnite: s.ignite ?? 1, uRain: s.rain ? 1 : 0
            }, [['aE', this.emb, 4]]);
            gl.drawArrays(gl.POINTS, 0, EMBERS);
        }
    }

    destroy() {
        this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
}

/* ------------------------------------------------------------------ */
/*  Cenas                                                               */
/* ------------------------------------------------------------------ */

const clamp = x => Math.min(1, Math.max(0, x));
/** 0 antes de a, 1 depois de b, suave no meio. */
const ss = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const mix = (a, b, k) => a + (b - a) * k;
const flapOf = (t, amp, speed) => 1 + amp * Math.sin(t * speed);

/** Abertura: a noite cai, as estrelas montam a Draconisa, os olhos abrem, ela sopra e o fogo corre pelas bordas. */
export function sceneIntro(t) {
    const rear = -0.20 * ss(2.5, 3.2, t) + 0.33 * ss(3.25, 3.55, t) - 0.06 * ss(4.6, 5.2, t);
    const leave = ss(5.35, 6.9, t);
    return {
        night: ss(0, 0.9, t) * (1 - ss(5.2, 6.7, t)),
        heat: ss(3.85, 4.3, t) * (1 + 0.45 * ss(4.0, 4.7, t) - 0.45 * ss(5.2, 7, t)),
        band: 0.13 + 0.05 * ss(4.0, 4.8, t) - 0.05 * ss(5.2, 7, t),
        ignite: ss(3.9, 5.2, t),
        green: 0.55 * (1 - ss(4.6, 6.4, t)),
        breath: ss(3.38, 3.98, t), breathFade: 1 - ss(4.75, 5.3, t), breathDir: mix(0.10, -0.03, ss(3.4, 4.8, t)),
        shake: ss(3.35, 3.5, t) * (1 - ss(4.6, 5.3, t)),
        flash: [0.55, 1, 0.68, 0.55 * ss(3.32, 3.42, t) * (1 - ss(3.45, 4.0, t))],
        dragon: {
            form: ss(0.35, 2.35, t) * 0.55 + 0.45 * clamp((t - 0.35) / 2.0),
            flap: mix(0.72, 1, ss(1.6, 2.6, t)) * flapOf(t, 0.07 + 0.10 * leave, 2.1 + 2.0 * leave),
            rear, eye: ss(2.35, 2.7, t) * (0.85 + 0.35 * ss(3.2, 3.4, t)),
            scale: 0.96 - 0.10 * ss(2.4, 3.3, t) + 1.6 * leave * leave, x: 0.5 - 0.085 * ss(2.4, 3.3, t) + 0.085 * leave, y: 0.47 + 0.10 * leave,
            alpha: ss(0.15, 0.7, t) * (1 - ss(5.6, 6.7, t))
        }
    };
}

/** A luta: chamas nas bordas, com uma lufada mais forte de tempos em tempos. */
export function sceneFire(t) {
    const gust = Math.pow(0.5 + 0.5 * Math.sin(t * 0.62 - 1.6), 6);
    return { heat: 1 + 0.18 * gust, band: 0.13 + 0.028 * gust };
}

/** Vitória: a Draconisa ferida de luz se desfaz em estrelas; o fogo vira ouro e se apaga. */
export function sceneVictory(t) {
    const hit = ss(0.9, 1.7, t), boom = clamp((t - 1.75) / 3.8);
    return {
        // a noite volta a ter estrelas e fica, bem mais leve, atrás da mensagem
        night: 0.80 * ss(0, 0.6, t) - 0.22 * ss(2.4, 5, t),
        heat: Math.max(0, 1 + 0.35 * ss(0.8, 1.7, t) - 1.35 * ss(1.75, 3.4, t)), band: 0.13, gold: ss(0.7, 1.7, t),
        shake: 0.55 * ss(1.0, 1.7, t) * (1 - ss(1.8, 2.4, t)),
        flash: [1, 0.93, 0.74, 1.55 * ss(1.55, 1.82, t) * (1 - ss(1.86, 3.3, t))], flashAt: [0.55, 0.5],
        rain: 1.1 * ss(2.4, 3.6, t),
        dragon: t < 5.6 ? {
            form: 0.2 + 0.8 * clamp(t / 0.9), alpha: ss(0, 0.5, t), scale: 0.98 + 0.05 * hit, y: 0.5,
            rear: -0.30 * hit, tilt: -0.06 * hit, flap: mix(1, 1.18, hit) * flapOf(t, 0.05, 9 * hit + 2), eye: 0.9 * (1 - hit),
            gold: hit, shatter: 1.25 * (1 - Math.pow(1 - boom, 2.2))
        } : null
    };
}

/** Derrota: a noite fica, o fogo fecha em volta e a Draconisa segue no céu. */
export function sceneDefeat(t) {
    const calm = ss(3.4, 6, t);
    return {
        night: 0.86 * ss(0.1, 1.5, t), dark: 0,
        heat: mix(1, 1.3, ss(0, 1.6, t)), band: 0.13 + 0.11 * ss(0.2, 2.2, t) - 0.045 * calm,
        green: 0.65 * ss(1.4, 2.1, t) * (1 - ss(3, 5, t)),
        shake: ss(1.6, 1.8, t) * (1 - ss(2.3, 3.2, t)),
        flash: [0.36, 1, 0.56, 1.15 * ss(1.55, 1.85, t) * (1 - ss(1.9, 3.1, t))], flashAt: [0.5, 0.46],
        breath: 0,
        dragon: {
            form: clamp(t / 1.5), alpha: ss(0, 0.8, t) * mix(1, 0.42, ss(1.9, 3.4, t)), scale: 0.95 + 0.17 * ss(1.0, 2.0, t) - 0.03 * calm, y: 0.47,
            rear: -0.16 * ss(0.9, 1.45, t) + 0.20 * ss(1.5, 1.8, t), flap: flapOf(t, 0.10, 1.7), eye: ss(0.9, 1.3, t)
        }
    };
}
