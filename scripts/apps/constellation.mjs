import { MODULE_ID, PATH, SOCKET, REVELATIONS, REV_KEYS, REV_BY_KEY, PART_TO_REV, ALLY_HOPE_MAX, t } from '../constants.mjs';
import { getPublic, getGMData } from '../state.mjs';
import * as ctl from '../controller.mjs';
import { battleFX } from '../battle-fx.mjs';

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

const FULL_VIEW = [130, 40, 2220, 1220];
/** Onde fica o nome de cada revelação no mapa do céu (coordenadas da constelação). */
const LABELS = {
    secret: [650, 150, 'start'], ally: [1165, 205, 'start'], key1: [700, 1200, 'middle'], key2: [1610, 1200, 'middle'], showdown: [1960, 640, 'start']
};
/** Enquadramento de cada parte quando selecionada. */
const VIEWS = {
    secret: [130, 60, 1090, 990], ally: [300, 100, 1040, 900], key1: [420, 740, 860, 480], key2: [1120, 640, 800, 580], showdown: [1330, 270, 900, 640]
};

let SVG_CACHE = null;
async function loadSvg() {
    SVG_CACHE ??= await fetch(`${PATH}/assets/constellation.svg`).then(r => r.text());
    return SVG_CACHE;
}

/** Céu de fundo: as mesmas estrelas sempre; só algumas cintilam. */
let BG_CACHE = null;
function backgroundStars() {
    if (BG_CACHE) return BG_CACHE;
    let seed = 1337;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const stars = Array.from({ length: 240 }, (_, i) => {
        const r = (rnd() < 0.85 ? 0.5 + rnd() * 0.5 : 1 + rnd() * 0.7).toFixed(2);
        return `<circle cx="${(rnd() * 100).toFixed(2)}%" cy="${(rnd() * 92).toFixed(2)}%" r="${r}" opacity="${(0.2 + rnd() * 0.6).toFixed(2)}"${i % 9 ? '' : ` class="tw" style="--tw:${(rnd() * 6).toFixed(1)}s"`}/>`;
    });
    return (BG_CACHE = `<svg class="lc-stars" aria-hidden="true">${stars.join('')}</svg>`);
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches || game.settings.get(MODULE_ID, 'effects') === 'none';
const playedEvents = new Set();

/** A constelação da Draconisa: consulta dos jogadores e mesa de controle do GM. */
export default class ConstellationApp extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        id: `${MODULE_ID}-constellation`,
        classes: ['leitura-estrelas', 'leitura-constellation'],
        window: { title: 'LEITURA.Constellation.title', icon: 'fa-solid fa-star-and-crescent', resizable: true },
        position: { width: 1180, height: 720 },
        actions: {
            selectRev: ConstellationApp.#onSelect,
            back: ConstellationApp.#onBack,
            step: ConstellationApp.#onStep,
            zoomImage: ConstellationApp.#onZoomImage,
            toggleComplete: ConstellationApp.#onToggleComplete,
            showToAll: ConstellationApp.#onShowToAll,
            toggleHolder: ConstellationApp.#onToggleHolder,
            toggleAllyDown: ConstellationApp.#onToggleAllyDown,
            allyHopeSet: ConstellationApp.#onAllyHopeSet,
            spendAllyHope: ConstellationApp.#onSpendAllyHope,
            startFinal: ConstellationApp.#onStartFinal,
            endFinal: () => ctl.endFinalBattle(),
            outcome: ConstellationApp.#onOutcome,
            closeOutcome: () => ctl.closeOutcome(),
            rehearse: (_e, el) => battleFX.rehearse(el.dataset.kind),
            clearReading: () => ctl.clearReading(),
            openReading: ConstellationApp.#onOpenReading,
            openTable: ConstellationApp.#onOpenTable,
            readStars: () => ctl.startReading()
        }
    };

    static PARTS = {
        sky: { template: `${PATH}/templates/constellation-sky.hbs` },
        panel: { template: `${PATH}/templates/constellation-panel.hbs`, scrollable: ['.lc-panel-body'] }
    };

    static get instance() {
        return foundry.applications.instances.get(`${MODULE_ID}-constellation`);
    }

    static open(options = {}) {
        const app = this.instance ?? new ConstellationApp();
        if (app.minimized) app.maximize();
        if (options.select !== undefined && app.rendered) { app.select(options.select); app.bringToFront(); return Promise.resolve(app); }
        if (options.select !== undefined) app.selected = options.select;
        return app.render({ force: true });
    }

    /** Revelação selecionada (chave) ou null para a visão geral. */
    selected = null;
    /** Parte mantida apagada até a animação de acender começar. */
    holdRev = null;
    /** Animação a tocar no próximo desenho do céu. */
    pendingAnim = null;
    /** Enquadramento atual da constelação. */
    view = [...FULL_VIEW];

    async _prepareContext() {
        const pub = getPublic();
        const isGM = game.user.isGM;
        return { pub, isGM, gm: isGM ? getGMData() : null };
    }

    async _preparePartContext(partId, context) {
        context = await super._preparePartContext(partId, context);
        const { pub, isGM, gm } = context;
        if (partId === 'sky') {
            context.bg = backgroundStars();
            context.svg = pub.revealed ? await loadSvg() : '';
            context.emptyText = t('Constellation.empty');
            context.pendingText = pub.pending ? t('Constellation.aligning') : '';
            context.final = !!pub.final?.active;
            return context;
        }
        context.revealed = !!pub.revealed;
        context.pending = !!pub.pending;
        context.final = pub.final ?? {};
        context.overview = REVELATIONS.map(r => ({
            key: r.key, icon: r.icon,
            label: t(`Rev.${r.key}.label`), part: t(`Part.${r.part}`),
            name: pub.parts?.[r.key]?.name ?? '',
            completed: !!pub.parts?.[r.key]?.completed && this.holdRev !== r.key,
            active: r.key === this.selected
        }));
        context.completedCount = context.overview.filter(o => o.completed).length;
        context.progress = t('Constellation.progress', { n: context.completedCount });
        const key = this.selected;
        if (pub.revealed && key && pub.parts?.[key]) {
            const p = pub.parts[key], slot = gm?.reading?.slots?.[key], rev = REV_BY_KEY[key];
            const lit = p.completed && this.holdRev !== key;
            const src = lit ? p : isGM ? slot : null;
            context.sel = {
                key, icon: rev.icon,
                label: t(`Rev.${key}.label`), part: t(`Part.${rev.part}`), rule: t(`Rev.${key}.rule`),
                name: p.name, hint: p.hint, completed: lit,
                full: src?.full ?? '', img: src?.img ?? '',
                gmOnly: isGM && !lit && !!(slot?.full || slot?.img),
                locked: !isGM && !lit,
                holdersKey: ['key1', 'key2'].includes(key), isAlly: key === 'ally'
            };
            if (context.sel.holdersKey) {
                context.sel.holderNames = (pub.final?.holders?.[key] ?? []).join(', ');
                if (isGM) {
                    const ids = gm.final.holders[key] ?? [];
                    context.sel.characters = ctl.partyCharacters(ids).map(a => ({ id: a.id, name: a.name, img: a.img, checked: ids.includes(a.id) }));
                }
            }
        }
        // Esperança do aliado: só na batalha final e com o aliado conquistado
        context.allyPool = pub.final?.active && pub.parts?.ally?.completed ? {
            down: pub.final.allyDown,
            title: t('Final.allyPool', { name: pub.parts.ally.name || t('Rev.ally.label') }),
            pips: Array.from({ length: ALLY_HOPE_MAX }, (_, i) => ({ n: i + 1, full: i < pub.final.allyHope })),
            canSpend: !isGM && !pub.final.allyDown && pub.final.allyHope > 0,
            empty: !pub.final.allyDown && pub.final.allyHope <= 0
        } : null;
        if (isGM && pub.revealed) context.showdownReady = ['secret', 'ally', 'key1', 'key2'].every(k => gm.reading.slots[k].completed);
        return context;
    }

    _onRender(context, options) {
        super._onRender?.(context, options);
        const pub = context.pub;
        this.element.classList.toggle('is-final', !!pub.final?.active);
        this.element.classList.toggle('is-revealed', !!pub.revealed);
        this.element.classList.toggle('is-gm', game.user.isGM);
        if (!options.parts || options.parts.includes('sky')) this.#decorateSky(pub);
    }

    _onFirstRender(context, options) {
        super._onFirstRender?.(context, options);
        // setas percorrem as cinco partes; Esc volta para o céu inteiro antes de fechar a janela
        this.element.addEventListener('keydown', ev => {
            if (ev.target.closest('input, textarea, select') || !getPublic().revealed) return;
            if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') this.#step(ev.key === 'ArrowRight' ? 1 : -1);
            else if (ev.key === 'Escape' && this.selected) this.select(null);
            else if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.closest('.ws-part')) this.select(ev.target.closest('.ws-part').dataset.rev);
            else return;
            ev.preventDefault();
            ev.stopPropagation();
        });
        this.resizeObserver = new ResizeObserver(() => this.#fitLabels());
        this.resizeObserver.observe(this.element);
    }

    _onClose(options) {
        super._onClose?.(options);
        this.resizeObserver?.disconnect();
        cancelAnimationFrame(this.viewRaf);
        this.selected = null;
        this.view = [...FULL_VIEW];
    }

    /* ---------------------------- céu ---------------------------- */

    get svg() { return this.element?.querySelector('.lc-sky svg.ws-constellation'); }

    #decorateSky(pub) {
        const svg = this.svg;
        if (!svg) return;
        for (const g of svg.querySelectorAll('.ws-part')) {
            const rev = PART_TO_REV[g.dataset.part];
            if (!rev) continue;
            g.dataset.action = 'selectRev';
            g.dataset.rev = rev;
            g.setAttribute('role', 'button');
            g.setAttribute('tabindex', '0');
            g.setAttribute('aria-label', `${t(`Rev.${rev}.label`)} (${t(`Part.${g.dataset.part}`)})`);
        }
        // nomes das revelações escritos no próprio céu, como num atlas
        const NS = 'http://www.w3.org/2000/svg';
        const layer = document.createElementNS(NS, 'g');
        layer.classList.add('lc-labels');
        for (const { key } of REVELATIONS) {
            const [x, y, anchor] = LABELS[key];
            const tx = document.createElementNS(NS, 'text');
            tx.setAttribute('x', x); tx.setAttribute('y', y); tx.setAttribute('text-anchor', anchor);
            tx.dataset.action = 'selectRev'; tx.dataset.rev = key;
            const a = document.createElementNS(NS, 'tspan');
            a.textContent = t(`Rev.${key}.label`);
            tx.append(a);
            const name = pub.parts?.[key]?.name;
            if (name) {
                const b = document.createElementNS(NS, 'tspan');
                b.setAttribute('x', x); b.setAttribute('dy', '1.12em'); b.classList.add('lc-label-name');
                b.textContent = name.length > 26 ? `${name.slice(0, 25).trimEnd()}…` : name;
                tx.append(b);
            }
            layer.append(tx);
        }
        svg.append(layer);
        this.#paintParts(pub);
        this.view = this.selected ? [...VIEWS[this.selected]] : [...FULL_VIEW];
        svg.setAttribute('viewBox', this.view.join(' '));
        this.#fitLabels();
        if (this.pendingAnim === 'reveal' && !reducedMotion()) {
            const sky = this.element.querySelector('.lc-sky');
            sky.classList.add('is-revealing');
            setTimeout(() => sky.classList.remove('is-revealing'), 5200);
        }
        this.pendingAnim = null;
    }

    /** Aceso, apagado ou selecionado, sem redesenhar o céu. */
    #paintParts(pub) {
        const svg = this.svg;
        if (!svg) return;
        const done = k => !!pub.parts?.[k]?.completed && this.holdRev !== k;
        const all = REV_KEYS.every(done);
        svg.classList.toggle('has-selection', !!this.selected);
        for (const g of svg.querySelectorAll('.ws-part')) {
            const rev = PART_TO_REV[g.dataset.part];
            g.classList.toggle('is-complete', rev ? done(rev) : all);
            g.classList.toggle('is-selected', !!rev && rev === this.selected);
        }
        for (const tx of svg.querySelectorAll('.lc-labels text')) {
            tx.classList.toggle('is-complete', done(tx.dataset.rev));
            tx.classList.toggle('is-selected', tx.dataset.rev === this.selected);
        }
    }

    /** Letra dos nomes sempre legível, qualquer que seja o tamanho da janela ou o zoom. */
    #fitLabels() {
        const svg = this.svg;
        if (!svg?.clientWidth) return;
        const k = Math.min(svg.clientWidth / this.view[2], svg.clientHeight / this.view[3]);
        svg.style.setProperty('--label', `${Math.min(17 / k, 62).toFixed(1)}px`);
        svg.classList.toggle('is-tiny', k < 0.2);
    }

    #flyTo(target) {
        const svg = this.svg;
        if (!svg) return;
        cancelAnimationFrame(this.viewRaf);
        const from = [...this.view], start = performance.now(), ms = reducedMotion() ? 0 : 750;
        const tick = now => {
            const p = ms ? Math.min(1, (now - start) / ms) : 1, e = p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;
            this.view = from.map((v, i) => v + (target[i] - v) * e);
            svg.setAttribute('viewBox', this.view.map(v => v.toFixed(1)).join(' '));
            this.#fitLabels();
            if (p < 1) this.viewRaf = requestAnimationFrame(tick);
        };
        this.viewRaf = requestAnimationFrame(tick);
    }

    select(key) {
        this.selected = key || null;
        this.#paintParts(getPublic());
        this.#flyTo(this.selected ? VIEWS[this.selected] : FULL_VIEW);
        return this.render({ parts: ['panel'] });
    }

    #step(dir) {
        const i = REV_KEYS.indexOf(this.selected);
        this.select(REV_KEYS[(i < 0 ? (dir > 0 ? 0 : REV_KEYS.length - 1) : i + dir + REV_KEYS.length) % REV_KEYS.length]);
    }

    /** Aproxima a parte ainda apagada, acende e só então mostra a revelação completa. */
    async #ignite(rev) {
        this.holdRev = rev;
        this.selected = rev;
        await this.render({ force: true });
        this.view = [...FULL_VIEW];
        this.#flyTo(VIEWS[rev]);
        await new Promise(r => setTimeout(r, reducedMotion() ? 0 : 950));
        if (this.holdRev !== rev) return;
        this.holdRev = null;
        const g = this.svg?.querySelector(`.ws-part[data-part="${REV_BY_KEY[rev].part}"]`);
        g?.classList.add('is-igniting');
        this.#paintParts(getPublic());
        setTimeout(() => g?.classList.remove('is-igniting'), 2600);
        await new Promise(r => setTimeout(r, reducedMotion() ? 0 : 700));
        if (this.rendered) this.render({ parts: ['panel'] });
    }

    /* ---------------------------- ações ---------------------------- */

    static #onSelect(_e, el) { this.select(el.dataset.rev === this.selected ? null : el.dataset.rev); }
    static #onBack() { this.select(null); }
    static #onStep(_e, el) { this.#step(Number(el.dataset.dir)); }

    static #onZoomImage(_e, el) {
        const src = el.querySelector('img')?.src;
        if (src) new foundry.applications.apps.ImagePopout({ src, window: { title: el.dataset.title || t('Constellation.title') } }).render({ force: true });
    }

    static async #onToggleComplete(_e, el) {
        const key = el.dataset.rev;
        await ctl.setCompleted(key, !getPublic().parts?.[key]?.completed);
    }

    static async #onShowToAll() {
        await ctl.showToAll(this.selected);
        ui.notifications.info(t('Constellation.shown'));
    }

    static async #onToggleHolder(_e, el) {
        const key = el.dataset.rev, ids = new Set(getGMData().final.holders[key] ?? []);
        if (ids.has(el.dataset.actor)) ids.delete(el.dataset.actor); else ids.add(el.dataset.actor);
        await ctl.setHolders(key, [...ids]);
    }

    static async #onToggleAllyDown() { await ctl.setAllyDown(!getGMData().final.allyDown); }

    static async #onAllyHopeSet(_e, el) {
        if (!game.user.isGM) return;
        const n = Number(el.dataset.n), now = getGMData().final.allyHope;
        await ctl.setAllyHope(n === now ? n - 1 : n);
    }

    static async #onSpendAllyHope() {
        const actor = game.user.character ?? game.actors.find(a => a.type === 'character' && a.isOwner);
        if (!actor) return ui.notifications.warn(t('Final.noCharacter'));
        if (!game.users.activeGM) return ui.notifications.warn(t('Final.noGM'));
        game.socket.emit(SOCKET, { type: 'allyHope', actorId: actor.id, userId: game.user.id });
    }

    static async #onStartFinal() {
        const ok = await foundry.applications.api.DialogV2.confirm({
            classes: ['leitura-dialog'],
            window: { title: t('Final.startTitle'), icon: 'fa-solid fa-dragon' },
            content: await foundry.applications.handlebars.renderTemplate(`${PATH}/templates/battle-check.hbs`, { items: ctl.battleChecklist() }),
            yes: { label: t('Final.startYes'), icon: 'fa-solid fa-fire' },
            no: { label: t('Final.startNo') }
        });
        if (ok) await ctl.startFinalBattle();
    }

    static async #onOutcome(_e, el) {
        const k = el.dataset.outcome;
        const ok = await foundry.applications.api.DialogV2.confirm({
            classes: ['leitura-dialog'],
            window: { title: t(`Final.${k}Title`) },
            content: `<p>${t(`Final.${k}Confirm`)}</p>`,
            yes: { label: t('Final.outcomeYes') }, no: { label: t('Final.startNo') }
        });
        if (ok) await ctl.declareOutcome(k);
    }

    static async #onOpenReading() { (await import('./reading.mjs')).default.open(); }
    static async #onOpenTable() { (await import('./table-config.mjs')).default.open(); }

    /* ---------------------- reação ao estado público ---------------------- */

    static markSeen(event) {
        if (event?.id) playedEvents.add(event.id);
    }

    static async onPublicChange(pub) {
        const ev = pub?.event;
        const fresh = ev?.id && !playedEvents.has(ev.id) && Date.now() - (ev.at ?? 0) < 60000;
        if (fresh) playedEvents.add(ev.id);
        battleFX.sync(pub, fresh ? ev : null);
        const app = this.instance;
        const refresh = () => { if (app?.rendered) app.render(); };
        if (!fresh) return refresh();
        const a = app ?? new ConstellationApp();
        switch (ev.kind) {
            case 'open':
                a.selected = null;
                return a.render({ force: true });
            case 'clear':
                a.selected = null;
                return refresh();
            case 'reveal':
                a.selected = null;
                a.pendingAnim = 'reveal';
                return a.render({ force: true });
            case 'complete':
                return a.#ignite(ev.part);
            case 'show':
                a.selected = ev.part ?? null;
                return a.render({ force: true });
            default:
                return refresh();
        }
    }
}
