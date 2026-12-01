import { MODULE_ID, PATH, REVELATIONS, REV_KEYS, t } from '../constants.mjs';
import { getGMData } from '../state.mjs';
import { suggestAssignment } from '../dice.mjs';
import { buildSlots, slotFromTable, revealReading, saveSlots, startReading } from '../controller.mjs';

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

/** Janela do GM com o resultado dos 5d6: atribui dados às revelações e edita os textos antes de revelar. */
export default class ReadingApp extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        id: `${MODULE_ID}-reading`,
        tag: 'form',
        classes: ['leitura-estrelas', 'leitura-reading'],
        window: { title: 'LEITURA.Reading.title', icon: 'fa-solid fa-moon', resizable: true },
        position: { width: 1240, height: 760 },
        form: { handler: ReadingApp.#onSubmit, submitOnChange: false, closeOnSubmit: false },
        actions: {
            resuggest: ReadingApp.#onResuggest,
            reroll: ReadingApp.#onReroll,
            reveal: ReadingApp.#onReveal,
            reloadRow: ReadingApp.#onReloadRow,
            pickImage: ReadingApp.#onPickImage,
            openConstellation: ReadingApp.#onOpenConstellation
        }
    };

    static PARTS = { main: { template: `${PATH}/templates/reading.hbs`, scrollable: ['.lr-columns'] } };

    static open() {
        const app = foundry.applications.instances.get(`${MODULE_ID}-reading`) ?? new ReadingApp();
        app.slots = null;
        app.render({ force: true });
        return app;
    }

    /** Rascunho dos espaços (o que está na tela). */
    slots = null;

    async _prepareContext() {
        const data = getGMData();
        const r = data.reading;
        if (!r) return { empty: true };
        this.slots ??= foundry.utils.deepClone(r.slots);
        const table = data.table;
        const usedBy = {};
        for (const k of REV_KEYS) usedBy[this.slots[k].die] = k;
        return {
            empty: false,
            revealed: r.revealed,
            dice: r.dice.map((v, i) => ({
                index: i, n: i + 1, value: v, img: `${PATH}/assets/dice/face-${v}.png`,
                rev: usedBy[i] ? t(`Rev.${usedBy[i]}.short`) : ''
            })),
            columns: REVELATIONS.map(rev => {
                const s = this.slots[rev.key];
                return {
                    key: rev.key, icon: rev.icon,
                    label: t(`Rev.${rev.key}.label`), part: t(`Part.${rev.part}`),
                    dieImg: `${PATH}/assets/dice/face-${r.dice[s.die]}.png`,
                    dieOptions: r.dice.map((v, i) => ({ value: i, label: t('Reading.dieOption', { n: i + 1, v }), selected: i === s.die })),
                    rowOptions: table[rev.key].map((e, i) => ({
                        value: i + 1,
                        label: `${i + 1} · ${e.name || t('Reading.emptyRow')}`,
                        selected: i + 1 === s.row
                    })).concat([{ value: 0, label: t('Reading.customRow'), selected: !s.row }]),
                    ...s
                };
            })
        };
    }

    _onRender(context, options) {
        super._onRender?.(context, options);
        this.element.querySelectorAll('select[data-change]').forEach(sel => {
            sel.addEventListener('change', ev => this.#onSelect(ev));
        });
    }

    /** Lê os campos da tela para o rascunho. */
    #collect() {
        if (!this.slots) return;
        const fd = new foundry.applications.ux.FormDataExtended(this.element).object;
        for (const k of REV_KEYS) {
            for (const f of ['name', 'local', 'hint', 'full', 'img']) {
                const v = fd[`${k}.${f}`];
                if (v !== undefined) this.slots[k][f] = v;
            }
        }
    }

    #onSelect(ev) {
        this.#collect();
        const sel = ev.currentTarget;
        const key = sel.dataset.rev;
        const data = getGMData();
        const dice = data.reading.dice;
        const value = Number(sel.value);
        if (sel.dataset.change === 'die') {
            // um dado por coluna: se outro espaço usava esse dado, os dois trocam
            const other = REV_KEYS.find(k => k !== key && this.slots[k].die === value);
            const prev = this.slots[key].die;
            this.slots[key] = { ...slotFromTable(data.table, key, value, dice[value]), completed: this.slots[key].completed };
            if (other) this.slots[other] = { ...slotFromTable(data.table, other, prev, dice[prev]), completed: this.slots[other].completed };
        } else if (sel.dataset.change === 'row') {
            if (value === 0) this.slots[key].row = 0;
            else this.slots[key] = { ...slotFromTable(data.table, key, this.slots[key].die, value), completed: this.slots[key].completed };
        }
        this.render();
    }

    static async #onReloadRow(_e, btn) {
        this.#collect();
        const key = btn.dataset.rev;
        const data = getGMData();
        const s = this.slots[key];
        const row = s.row || data.reading.dice[s.die];
        this.slots[key] = { ...slotFromTable(data.table, key, s.die, row), completed: s.completed };
        this.render();
    }

    static async #onResuggest() {
        const data = getGMData();
        const perm = suggestAssignment(data.reading.dice, data.table);
        this.slots = buildSlots(data.table, data.reading.dice, perm);
        this.render();
    }

    static async #onReroll() {
        this.slots = null;
        await startReading();
        this.render();
    }

    static async #onPickImage(_e, btn) {
        const input = btn.closest('.lr-img').querySelector('input');
        new foundry.applications.apps.FilePicker.implementation({
            type: 'image', current: input.value,
            callback: path => { input.value = path; }
        }).render(true);
    }

    static async #onOpenConstellation() {
        const { default: ConstellationApp } = await import('./constellation.mjs');
        ConstellationApp.open();
    }

    static async #onReveal() {
        this.#collect();
        const { default: ConstellationApp } = await import('./constellation.mjs');
        ConstellationApp.open();
        await revealReading(foundry.utils.deepClone(this.slots));
        ui.notifications.info(t('Reading.revealed'));
        this.render();
    }

    static async #onSubmit() {
        this.#collect();
        await saveSlots(foundry.utils.deepClone(this.slots));
        ui.notifications.info(t('Reading.saved'));
    }
}
