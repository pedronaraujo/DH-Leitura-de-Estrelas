import { MODULE_ID, PATH, SOCKET, REVELATIONS, REV_KEYS, REV_BY_KEY, PART_TO_REV, ALLY_HOPE_MAX, t } from '../constants.mjs';
import { getPublic, getGMData } from '../state.mjs';
import * as ctl from '../controller.mjs';
import { battleFX } from '../battle-fx.mjs';

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

let SVG_CACHE = null;
async function loadSvg() {
    if (SVG_CACHE) return SVG_CACHE;
    const res = await fetch(`${PATH}/assets/constellation.svg`);
    SVG_CACHE = await res.text();
    return SVG_CACHE;
}

/** Céu de fundo: estrelinhas aleatórias (sempre as mesmas) que cintilam. */
let BG_CACHE = null;
function backgroundStars() {
    if (BG_CACHE) return BG_CACHE;
    let seed = 1337;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const stars = [];
    for (let i = 0; i < 260; i++) {
        const x = (rnd() * 100).toFixed(2), y = (rnd() * 100).toFixed(2);
        const r = (rnd() < 0.85 ? 0.6 + rnd() * 0.6 : 1.2 + rnd() * 0.9).toFixed(2);
        const d = (rnd() * 6).toFixed(2), o = (0.25 + rnd() * 0.65).toFixed(2);
        stars.push(`<circle cx="${x}%" cy="${y}%" r="${r}" style="--tw:${d}s;--o:${o}"/>`);
    }
    BG_CACHE = `<svg class="lc-bg-svg" xmlns="http://www.w3.org/2000/svg">${stars.join('')}</svg>`;
    return BG_CACHE;
}

const playedEvents = new Set();

/** A constelação do weredragon: consulta dos jogadores e painel de controle do GM. */
export default class ConstellationApp extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        id: `${MODULE_ID}-constellation`,
        classes: ['leitura-estrelas', 'leitura-constellation'],
        window: { title: 'LEITURA.Constellation.title', icon: 'fa-solid fa-star-and-crescent', resizable: true },
        position: { width: 1220, height: 720 },
        actions: {
            selectRev: ConstellationApp.#onSelect,
            back: ConstellationApp.#onBack,
            toggleComplete: ConstellationApp.#onToggleComplete,
            toggleHolder: ConstellationApp.#onToggleHolder,
            toggleAllyDown: ConstellationApp.#onToggleAllyDown,
            allyHopeAdjust: ConstellationApp.#onAllyHopeAdjust,
            spendAllyHope: ConstellationApp.#onSpendAllyHope,
            startFinal: ConstellationApp.#onStartFinal,
            endFinal: ConstellationApp.#onEndFinal,
            outcome: ConstellationApp.#onOutcome,
            closeOutcome: () => ctl.closeOutcome(),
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
        if (options.select !== undefined) app.selected = options.select;
        return app.render({ force: true });
    }

    /** Revelação selecionada no painel (chave) ou null para a visão geral. */
    selected = null;
    /** Parte "segurada" apagada até a animação de acender começar. */
    holdRev = null;
    /** Animação a tocar no próximo render do céu. */
    pendingAnim = null;

    async _prepareContext() {
        const pub = getPublic();
        const isGM = game.user.isGM;
        const gm = isGM ? getGMData() : null;
        return { pub, isGM, gm };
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
        // painel
        context.revealed = !!pub.revealed;
        context.final = pub.final ?? {};
        context.overview = REVELATIONS.map(r => ({
            key: r.key, icon: r.icon,
            label: t(`Rev.${r.key}.label`), part: t(`Part.${r.part}`),
            name: pub.parts?.[r.key]?.name ?? '',
            completed: !!pub.parts?.[r.key]?.completed
        }));
        context.completedCount = context.overview.filter(o => o.completed).length;
        const key = this.selected;
        if (pub.revealed && key && pub.parts?.[key]) {
            const p = pub.parts[key];
            const slot = gm?.reading?.slots?.[key];
            const rev = REV_BY_KEY[key];
            context.sel = {
                key, icon: rev.icon,
                label: t(`Rev.${key}.label`), part: t(`Part.${rev.part}`),
                rule: t(`Rev.${key}.rule`),
                name: p.name, hint: p.hint, completed: p.completed,
                full: p.completed ? p.full : (isGM ? slot?.full : ''),
                img: p.completed ? p.img : (isGM ? slot?.img : ''),
                gmOnlyFull: isGM && !p.completed && !!(slot?.full || slot?.img),
                holdersKey: ['key1', 'key2'].includes(key),
                isAlly: key === 'ally'
            };
            if (isGM && context.sel.holdersKey) {
                const ids = gm.final.holders[key] ?? [];
                context.sel.characters = game.actors.filter(a => a.type === 'character').map(a => ({
                    id: a.id, name: a.name, img: a.img, checked: ids.includes(a.id)
                }));
            }
            if (!isGM && context.sel.holdersKey) context.sel.holderNames = pub.final?.holders?.[key] ?? [];
        }
        // Hope do aliado: só na batalha final e com o aliado conquistado
        context.allyPool = pub.final?.active && pub.parts?.ally?.completed ? {
            down: pub.final.allyDown,
            name: pub.parts.ally.name || t('Rev.ally.label'),
            pips: Array.from({ length: ALLY_HOPE_MAX }, (_, i) => ({ full: i < pub.final.allyHope })),
            canSpend: !isGM && !pub.final.allyDown && pub.final.allyHope > 0
        } : null;
        if (isGM && pub.revealed) {
            const s = gm.reading.slots;
            context.showdownReady = ['secret', 'ally', 'key1', 'key2'].every(k => s[k].completed);
        }
        return context;
    }

    _onRender(context, options) {
        super._onRender?.(context, options);
        const pub = context.pub;
        this.element.classList.toggle('is-final', !!pub.final?.active);
        this.element.classList.toggle('is-revealed', !!pub.revealed);
        if (!options.parts || options.parts.includes('sky')) this.#decorateSky(pub);
    }

    #decorateSky(pub) {
        const svg = this.element.querySelector('.lc-sky svg.ws-constellation');
        if (!svg) return;
        const allDone = REV_KEYS.every(k => pub.parts?.[k]?.completed);
        for (const g of svg.querySelectorAll('.ws-part')) {
            const part = g.dataset.part;
            const rev = PART_TO_REV[part];
            g.classList.remove('is-pending', 'is-complete', 'is-selected', 'is-igniting');
            if (rev) {
                const done = pub.parts?.[rev]?.completed && this.holdRev !== rev;
                g.classList.add(done ? 'is-complete' : 'is-pending');
                if (this.selected === rev) g.classList.add('is-selected');
                g.dataset.action = 'selectRev';
                g.dataset.rev = rev;
                g.setAttribute('data-tooltip', `${t(`Part.${part}`)} · ${t(`Rev.${rev}.label`)}`);
            } else if (part === 'body') {
                g.classList.add(allDone || pub.final?.active ? 'is-complete' : 'is-pending');
            }
            g.querySelectorAll('.ws-star').forEach((s, i) => s.style.setProperty('--i', i));
        }
        const sky = this.element.querySelector('.lc-sky');
        const anim = this.pendingAnim;
        this.pendingAnim = null;
        if (anim?.kind === 'reveal') {
            sky.classList.remove('lc-anim-reveal');
            void sky.offsetWidth;
            sky.classList.add('lc-anim-reveal');
            setTimeout(() => sky.classList.remove('lc-anim-reveal'), 7000);
        } else if (anim?.kind === 'final') {
            sky.classList.remove('lc-anim-final');
            void sky.offsetWidth;
            sky.classList.add('lc-anim-final');
            setTimeout(() => sky.classList.remove('lc-anim-final'), 7500);
        }
    }

    /** Acende uma parte com animação, depois de a janela já estar aberta. */
    async igniteLater(rev) {
        await new Promise(r => setTimeout(r, 1100));
        this.holdRev = null;
        const part = REV_BY_KEY[rev]?.part;
        const g = this.element?.querySelector(`.ws-part[data-part="${part}"]`);
        if (g) {
            g.classList.remove('is-pending');
            g.classList.add('is-complete', 'is-igniting');
            setTimeout(() => g.classList.remove('is-igniting'), 3500);
        }
        // corpo acende junto se foi a última parte
        const pub = getPublic();
        if (REV_KEYS.every(k => pub.parts?.[k]?.completed)) {
            this.element?.querySelector('.ws-part[data-part="body"]')?.classList.replace('is-pending', 'is-complete');
        }
        this.selected = rev;
        this.render({ parts: ['panel'] });
    }

    /* ---------------------------- ações ---------------------------- */

    static #onSelect(_e, el) {
        this.selected = el.dataset.rev;
        this.element.querySelectorAll('.ws-part').forEach(g => g.classList.toggle('is-selected', g.dataset.rev === this.selected));
        this.render({ parts: ['panel'] });
    }

    static #onBack() {
        this.selected = null;
        this.element.querySelectorAll('.ws-part').forEach(g => g.classList.remove('is-selected'));
        this.render({ parts: ['panel'] });
    }

    static async #onToggleComplete(_e, el) {
        const key = el.dataset.rev;
        const done = !getPublic().parts?.[key]?.completed;
        await ctl.setCompleted(key, done);
    }

    static async #onToggleHolder(_e, el) {
        const key = el.dataset.rev;
        const ids = new Set(getGMData().final.holders[key] ?? []);
        if (ids.has(el.dataset.actor)) ids.delete(el.dataset.actor); else ids.add(el.dataset.actor);
        await ctl.setHolders(key, [...ids]);
    }

    static async #onToggleAllyDown() {
        await ctl.setAllyDown(!getGMData().final.allyDown);
    }

    static async #onAllyHopeAdjust(_e, el) {
        await ctl.setAllyHope(getGMData().final.allyHope + Number(el.dataset.delta));
    }

    static async #onSpendAllyHope() {
        const actor = game.user.character ?? game.actors.find(a => a.type === 'character' && a.isOwner);
        if (!actor) return ui.notifications.warn(t('Final.noCharacter'));
        if (!game.users.activeGM) return ui.notifications.warn(t('Final.noGM'));
        game.socket.emit(SOCKET, { type: 'allyHope', actorId: actor.id, userId: game.user.id });
    }

    static async #onStartFinal() {
        const ok = await foundry.applications.api.DialogV2.confirm({
            window: { title: t('Final.startTitle') },
            content: `<p>${t('Final.startConfirm')}</p>`
        });
        if (ok) await ctl.startFinalBattle();
    }

    static async #onOutcome(_e, el) {
        const outcome = el.dataset.outcome;
        const ok = await foundry.applications.api.DialogV2.confirm({
            window: { title: t(outcome === 'victory' ? 'Final.victoryTitle' : 'Final.defeatTitle') },
            content: `<p>${t(outcome === 'victory' ? 'Final.victoryConfirm' : 'Final.defeatConfirm')}</p>`
        });
        if (ok) await ctl.declareOutcome(outcome);
    }

    static async #onEndFinal() {
        await ctl.endFinalBattle();
    }

    static async #onOpenReading() {
        const { default: ReadingApp } = await import('./reading.mjs');
        ReadingApp.open();
    }

    static async #onOpenTable() {
        const { default: TableConfig } = await import('./table-config.mjs');
        new TableConfig().render({ force: true });
    }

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

        if (!fresh) {
            if (app?.rendered) app.render();
            return;
        }
        switch (ev.kind) {
            case 'open':
            case 'clear': {
                const a = this.instance ?? new ConstellationApp();
                a.selected = null;
                if (ev.kind === 'open') await a.render({ force: true });
                else if (a.rendered) await a.render();
                break;
            }
            case 'reveal': {
                const a = this.instance ?? new ConstellationApp();
                a.selected = null;
                a.pendingAnim = { kind: 'reveal' };
                await a.render({ force: true });
                break;
            }
            case 'complete': {
                const a = this.instance ?? new ConstellationApp();
                a.holdRev = ev.part;
                await a.render({ force: true });
                a.igniteLater(ev.part);
                break;
            }
            case 'final': {
                const a = this.instance ?? new ConstellationApp();
                // com a abertura em tela cheia, a janela já volta acesa; sem ela, fica a animação da própria janela
                if (!battleFX.cinema) a.pendingAnim = { kind: 'final' };
                await a.render({ force: true });
                break;
            }
            default:
                if (app?.rendered) app.render();
        }
    }
}
