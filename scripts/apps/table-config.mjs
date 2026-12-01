import { MODULE_ID, PATH, REVELATIONS, REV_KEYS, t } from '../constants.mjs';
import { getGMData, setGMData, emptyTable } from '../state.mjs';

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

/** Tabela da Leitura do Céu Noturno: 6 linhas (d6) × 5 revelações. Só o GM abre. */
export default class TableConfig extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        id: `${MODULE_ID}-table`,
        tag: 'form',
        classes: ['leitura-estrelas', 'leitura-table'],
        window: { title: 'LEITURA.Table.title', icon: 'fa-solid fa-table-list', resizable: true },
        position: { width: 860, height: 720 },
        form: { handler: TableConfig.#onSubmit, submitOnChange: false, closeOnSubmit: false },
        actions: {
            revTab: TableConfig.#onTab,
            pickImage: TableConfig.#onPickImage,
            exportTable: TableConfig.#onExport,
            importTable: TableConfig.#onImport,
            clearColumn: TableConfig.#onClearColumn
        }
    };

    static PARTS = { main: { template: `${PATH}/templates/table-config.hbs`, scrollable: ['.lt-rows'] } };

    activeRev = REV_KEYS[0];
    /** Rascunho local: preserva o que foi digitado ao trocar de aba sem salvar. */
    draft = null;

    async _prepareContext() {
        this.draft ??= getGMData().table;
        return {
            path: PATH,
            tabs: REVELATIONS.map(r => ({
                key: r.key, icon: r.icon, active: r.key === this.activeRev,
                label: t(`Rev.${r.key}.label`), part: t(`Part.${r.part}`),
                filled: this.draft[r.key].filter(e => e.name).length
            })),
            rev: {
                key: this.activeRev,
                label: t(`Rev.${this.activeRev}.label`),
                help: t(`Rev.${this.activeRev}.tableHelp`),
                rows: this.draft[this.activeRev].map((e, i) => ({ ...e, roll: i + 1, index: i }))
            }
        };
    }

    /** Lê os campos visíveis para o rascunho. */
    #collect() {
        const fd = new foundry.applications.ux.FormDataExtended(this.element).object;
        for (let i = 0; i < 6; i++) {
            for (const f of ['name', 'local', 'hint', 'full', 'img']) {
                const v = fd[`rows.${i}.${f}`];
                if (v !== undefined) this.draft[this.activeRev][i][f] = v;
            }
        }
    }

    static async #onTab(_e, btn) {
        this.#collect();
        this.activeRev = btn.dataset.rev;
        this.render();
    }

    static async #onPickImage(_e, btn) {
        const input = btn.closest('.lt-img').querySelector('input');
        new foundry.applications.apps.FilePicker.implementation({
            type: 'image', current: input.value,
            callback: path => { input.value = path; input.dispatchEvent(new Event('change', { bubbles: true })); }
        }).render(true);
    }

    static async #onClearColumn() {
        const ok = await foundry.applications.api.DialogV2.confirm({
            window: { title: t('Table.clearTitle') },
            content: `<p>${t('Table.clearConfirm', { rev: t(`Rev.${this.activeRev}.label`) })}</p>`
        });
        if (!ok) return;
        this.draft[this.activeRev] = emptyTable()[this.activeRev];
        this.render();
    }

    static async #onExport() {
        this.#collect();
        const data = { module: MODULE_ID, version: 1, table: this.draft };
        foundry.utils.saveDataToFile(JSON.stringify(data, null, 2), 'application/json', 'leitura-das-estrelas-tabela.json');
    }

    static async #onImport() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.addEventListener('change', async () => {
            const file = input.files?.[0];
            if (!file) return;
            try {
                const parsed = JSON.parse(await foundry.utils.readTextFromFile(file));
                const table = parsed.table ?? parsed;
                const clean = emptyTable();
                for (const k of REV_KEYS) {
                    (table[k] ?? []).slice(0, 6).forEach((e, i) => {
                        for (const f of Object.keys(clean[k][i])) clean[k][i][f] = String(e?.[f] ?? '');
                    });
                }
                this.draft = clean;
                this.render();
                ui.notifications.info(t('Table.imported'));
            } catch (err) {
                console.error(err);
                ui.notifications.error(t('Table.importError'));
            }
        });
        input.click();
    }

    static async #onSubmit() {
        this.#collect();
        const data = getGMData();
        data.table = foundry.utils.deepClone(this.draft);
        await setGMData(data);
        ui.notifications.info(t('Table.saved'));
    }
}
