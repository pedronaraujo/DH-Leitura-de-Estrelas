import { MODULE_ID, PATH, REVELATIONS, REV_KEYS, t } from '../constants.mjs';
import { getGMData, setGMData, emptyTable, emptyEntry } from '../state.mjs';

const { HandlebarsApplicationMixin, ApplicationV2, DialogV2 } = foundry.applications.api;
const FIELDS = ['name', 'local', 'hint', 'full', 'img'];
const MARKS = [['hint', 'fa-solid fa-feather'], ['full', 'fa-solid fa-star'], ['img', 'fa-solid fa-image']];

/** Tabela da Leitura do Céu Noturno: a grade 6 × 5 inteira à vista, com um editor ao lado. Salva sozinha. */
export default class TableConfig extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        id: `${MODULE_ID}-table`,
        classes: ['leitura-estrelas', 'leitura-table'],
        window: { title: 'LEITURA.Table.title', icon: 'fa-solid fa-table-cells', resizable: true },
        position: { width: 1180, height: 700 },
        actions: {
            pick: TableConfig.#onPick,
            pickImage: TableConfig.#onPickImage,
            clearCell: TableConfig.#onClearCell,
            exportTable: TableConfig.#onExport,
            importTable: TableConfig.#onImport
        }
    };

    static PARTS = { main: { template: `${PATH}/templates/table-config.hbs`, scrollable: ['.lt-matrix', '.lt-editor'] } };

    static open() {
        const app = foundry.applications.instances.get(`${MODULE_ID}-table`) ?? new TableConfig();
        return app.render({ force: true });
    }

    rev = REV_KEYS[0];
    row = 0;
    draft = null;
    dirty = false;

    async _prepareContext() {
        this.draft ??= getGMData().table;
        const e = this.draft[this.rev][this.row], die = n => `${PATH}/assets/dice/face-${n}.png`;
        return {
            cols: REVELATIONS.map(r => ({ label: t(`Rev.${r.key}.label`), part: t(`Part.${r.part}`) })),
            rows: Array.from({ length: 6 }, (_, i) => ({
                n: i + 1, img: die(i + 1),
                cells: REV_KEYS.map(k => {
                    const c = this.draft[k][i];
                    return { rev: k, row: i, name: c.name, local: c.local, active: k === this.rev && i === this.row, marks: MARKS.map(([f, icon]) => ({ icon, on: !!c[f], label: t(`Field.${f}`) })) };
                })
            })),
            sel: { ...e, n: this.row + 1, dieImg: die(this.row + 1), label: t(`Rev.${this.rev}.label`), help: t(`Rev.${this.rev}.tableHelp`) },
            places: [...new Set(Object.values(this.draft).flat().map(x => x.local).filter(Boolean))].sort(),
            status: t(this.dirty ? 'Table.saving' : 'Table.autosave')
        };
    }

    _onRender(context, options) {
        super._onRender?.(context, options);
        this.element.querySelector('.lt-editor').addEventListener('input', ev => {
            const f = ev.target.name;
            if (!FIELDS.includes(f)) return;
            this.draft[this.rev][this.row][f] = ev.target.value;
            this.#paintCell();
            this.#queueSave();
        });
    }

    /** Atualiza a célula da grade enquanto se digita, sem perder o foco. */
    #paintCell() {
        const cell = this.element.querySelector('.lt-cell.is-active'), e = this.draft[this.rev][this.row];
        cell.querySelector('.lt-cell-name').textContent = e.name || t('Table.blank');
        cell.querySelector('.lt-cell-place').textContent = e.local;
        cell.classList.toggle('is-blank', !e.name);
        cell.querySelectorAll('.lt-marks i').forEach((i, n) => i.classList.toggle('is-on', !!e[MARKS[n][0]]));
    }

    #status(key) {
        const s = this.element?.querySelector('.lt-status');
        if (s) s.textContent = t(key);
    }

    #queueSave() {
        this.dirty = true;
        this.#status('Table.saving');
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.#save(), 700);
    }

    async #save() {
        clearTimeout(this.timer);
        if (!this.dirty) return;
        this.dirty = false;
        try {
            const data = getGMData();
            data.table = foundry.utils.deepClone(this.draft);
            await setGMData(data);
            if (!this.dirty) this.#status('Table.saved');
        } catch (err) {
            console.error(err);
            this.dirty = true;
            this.#status('Table.saveError');
        }
    }

    async _preClose(options) {
        await super._preClose?.(options);
        await this.#save();
    }

    static async #onPick(_e, el) {
        this.rev = el.dataset.rev;
        this.row = Number(el.dataset.row);
        await this.render();
        const name = this.element.querySelector('.lt-editor [name=name]');
        if (!name.value) name.focus();
    }

    static #onPickImage() {
        const input = this.element.querySelector('.lt-editor [name=img]');
        new foundry.applications.apps.FilePicker.implementation({
            type: 'image', current: input.value,
            callback: path => { this.draft[this.rev][this.row].img = path; this.#queueSave(); this.render(); }
        }).render(true);
    }

    static async #onClearCell() {
        this.draft[this.rev][this.row] = emptyEntry();
        this.#queueSave();
        this.render();
    }

    static #onExport() {
        foundry.utils.saveDataToFile(JSON.stringify({ module: MODULE_ID, version: 1, table: this.draft }, null, 2), 'application/json', 'leitura-das-estrelas-tabela.json');
    }

    static #onImport() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.addEventListener('change', async () => {
            const file = input.files?.[0];
            if (!file) return;
            try {
                const parsed = JSON.parse(await foundry.utils.readTextFromFile(file)), table = parsed.table ?? parsed, clean = emptyTable();
                if (!REV_KEYS.some(k => Array.isArray(table[k]))) throw new Error('formato desconhecido');
                for (const k of REV_KEYS) (table[k] ?? []).slice(0, 6).forEach((e, i) => { for (const f of FIELDS) clean[k][i][f] = String(e?.[f] ?? ''); });
                if (Object.values(this.draft).flat().some(e => e.name)) {
                    const ok = await DialogV2.confirm({ classes: ['leitura-dialog'], window: { title: t('Table.import') }, content: `<p>${t('Table.importConfirm')}</p>` });
                    if (!ok) return;
                }
                this.draft = clean;
                this.#queueSave();
                this.render();
            } catch (err) {
                console.error(err);
                ui.notifications.error(t('Table.importError'));
            }
        });
        input.click();
    }
}
