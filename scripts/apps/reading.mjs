import { MODULE_ID, PATH, REVELATIONS, REV_KEYS, t } from '../constants.mjs';
import { getGMData } from '../state.mjs';
import { suggestAssignment } from '../dice.mjs';
import { buildSlots, slotFromTable, revealReading, saveSlots, startReading } from '../controller.mjs';

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;
const FIELDS = ['name', 'local', 'hint', 'full', 'img'];
const face = v => `${PATH}/assets/dice/face-${v}.png`;

/** Janela do GM com o resultado dos 5d6: distribui os dados e ajusta os textos antes de revelar. */
export default class ReadingApp extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        id: `${MODULE_ID}-reading`,
        classes: ['leitura-estrelas', 'leitura-reading'],
        window: { title: 'LEITURA.Reading.title', icon: 'fa-solid fa-moon', resizable: true },
        position: { width: 1080, height: 740 },
        actions: {
            pickCol: ReadingApp.#onPickCol,
            setDie: ReadingApp.#onSetDie,
            resuggest: ReadingApp.#onResuggest,
            reroll: ReadingApp.#onReroll,
            reveal: ReadingApp.#onReveal,
            save: ReadingApp.#onSave,
            reloadRow: ReadingApp.#onReloadRow,
            pickImage: ReadingApp.#onPickImage
        }
    };

    static PARTS = { main: { template: `${PATH}/templates/reading.hbs`, scrollable: ['.lr-editor'] } };

    static open() {
        const app = foundry.applications.instances.get(`${MODULE_ID}-reading`) ?? new ReadingApp();
        app.slots = null;
        app.render({ force: true });
        return app;
    }

    /** Rascunho das revelações (o que está na tela). */
    slots = null;
    active = REV_KEYS[0];

    async _prepareContext() {
        const { reading: r, table } = getGMData();
        if (!r) return { empty: true };
        this.slots ??= foundry.utils.deepClone(r.slots);
        const place = k => this.slots[k].local || (['secret', 'showdown'].includes(k) ? this.slots[k].name : '');
        const count = {};
        for (const k of REV_KEYS) { const p = place(k).trim().toLowerCase(); if (p) count[p] = (count[p] ?? 0) + 1; }
        const columns = REVELATIONS.map(rev => {
            const s = this.slots[rev.key], p = place(rev.key);
            return { key: rev.key, label: t(`Rev.${rev.key}.label`), name: s.name, die: s.die, value: r.dice[s.die], dieImg: face(r.dice[s.die]), place: p, repeated: count[p.trim().toLowerCase()] > 1, active: rev.key === this.active };
        });
        const s = this.slots[this.active];
        return {
            revealed: r.revealed, columns, anyRepeated: columns.some(c => c.repeated),
            sel: {
                ...s, label: t(`Rev.${this.active}.label`),
                dice: r.dice.map((v, i) => { const own = REV_KEYS.find(k => this.slots[k].die === i); return { i, v, img: face(v), on: i === s.die, tip: i === s.die ? '' : t('Reading.swapWith', { rev: t(`Rev.${own}.label`) }) }; }),
                rows: table[this.active].map((e, i) => ({ value: i + 1, label: `${i + 1}. ${e.name || t('Table.blank')}`, selected: i + 1 === s.row })).concat([{ value: 0, label: t('Reading.customRow'), selected: !s.row }])
            }
        };
    }

    _onRender(context, options) {
        super._onRender?.(context, options);
        if (context.empty) return;
        const ed = this.element.querySelector('.lr-editor');
        ed.addEventListener('input', ev => {
            const f = ev.target.name;
            if (!FIELDS.includes(f)) return;
            this.slots[this.active][f] = ev.target.value;
            const out = ed.querySelector(`[data-out=${f}]`);
            if (out && f === 'img') { out.src = ev.target.value; out.hidden = !ev.target.value; } else if (out) out.textContent = ev.target.value;
            if (f === 'name') this.element.querySelector('.lr-col.is-active b').textContent = ev.target.value || t('Reading.noName');
            this.#keepDraft();
        });
        ed.querySelector('[name=local]').addEventListener('change', () => this.render());
        ed.querySelector('[name=row]').addEventListener('change', ev => {
            const v = Number(ev.target.value);
            if (v) this.#load(this.active, this.slots[this.active].die, v); else this.slots[this.active].row = 0;
            this.#changed();
        });
        // arrastar um dado para outra coluna troca os dois de lugar
        for (const col of this.element.querySelectorAll('.lr-col')) {
            col.querySelector('.le-die').addEventListener('dragstart', ev => { ev.dataTransfer.setData('text/plain', `leitura:${col.dataset.rev}`); this.dragging = col.dataset.rev; });
            col.addEventListener('dragover', ev => { if (this.dragging && this.dragging !== col.dataset.rev) { ev.preventDefault(); col.classList.add('is-over'); } });
            col.addEventListener('dragleave', () => col.classList.remove('is-over'));
            col.addEventListener('drop', ev => { ev.preventDefault(); const from = this.dragging; this.dragging = null; if (from && from !== col.dataset.rev) this.#swap(col.dataset.rev, this.slots[from].die); });
        }
    }

    /** Antes de revelar, o rascunho é guardado sozinho: fechar a janela não perde nada. */
    #keepDraft() {
        if (getGMData().reading?.revealed) return;
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.#flush(), 700);
    }

    async #flush() {
        clearTimeout(this.timer);
        this.timer = null;
        const r = getGMData().reading;
        if (this.slots && r && !r.revealed) await saveSlots(foundry.utils.deepClone(this.slots));
    }

    async _preClose(options) {
        await super._preClose?.(options);
        if (this.timer) await this.#flush();
    }

    #changed() { this.#keepDraft(); return this.render(); }

    #load(key, die, row) {
        this.slots[key] = { ...slotFromTable(getGMData().table, key, die, row), completed: this.slots[key].completed };
    }

    /** Um dado por revelação: quem estava com esse dado fica com o antigo. */
    #swap(key, die) {
        const { dice } = getGMData().reading, prev = this.slots[key].die;
        if (die === prev) return;
        const other = REV_KEYS.find(k => this.slots[k].die === die);
        this.#load(key, die, dice[die]);
        if (other) this.#load(other, prev, dice[prev]);
        this.active = key;
        this.#changed();
    }

    static #onPickCol(_e, el) { this.active = el.dataset.rev; this.render(); }
    static #onSetDie(_e, el) { this.#swap(this.active, Number(el.dataset.die)); }

    static #onReloadRow() {
        const s = this.slots[this.active];
        this.#load(this.active, s.die, s.row || getGMData().reading.dice[s.die]);
        this.#changed();
    }

    static #onResuggest() {
        const { table, reading } = getGMData();
        this.slots = buildSlots(table, reading.dice, suggestAssignment(reading.dice, table));
        this.#changed();
    }

    static async #onReroll() {
        clearTimeout(this.timer);
        this.timer = null;
        await startReading();
    }

    static #onPickImage() {
        const input = this.element.querySelector('.lr-editor [name=img]');
        new foundry.applications.apps.FilePicker.implementation({
            type: 'image', current: input.value,
            callback: path => { this.slots[this.active].img = path; this.#changed(); }
        }).render(true);
    }

    static async #onReveal() {
        clearTimeout(this.timer);
        this.timer = null;
        await revealReading(foundry.utils.deepClone(this.slots));
        // sai da frente para o GM ver a constelação surgir junto com a mesa
        this.close();
    }

    static async #onSave() {
        await saveSlots(foundry.utils.deepClone(this.slots));
        ui.notifications.info(t('Reading.saved'));
    }
}
