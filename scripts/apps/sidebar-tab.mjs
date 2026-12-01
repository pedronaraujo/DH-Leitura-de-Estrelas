import { PATH, REVELATIONS, t } from '../constants.mjs';
import { getPublic } from '../state.mjs';

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { AbstractSidebarTab } = foundry.applications.sidebar;

/** Aba própria na barra da direita, visível para todos: resumo da leitura e botão da constelação. */
export default class LeituraSidebarTab extends HandlebarsApplicationMixin(AbstractSidebarTab) {
    static tabName = 'leituraEstrelas';

    static DEFAULT_OPTIONS = {
        classes: ['leitura-estrelas', 'leitura-sidebar-tab'],
        window: { title: 'LEITURA.Constellation.title' },
        actions: { openConstellation: LeituraSidebarTab.#onOpen }
    };

    static PARTS = { main: { template: `${PATH}/templates/sidebar-tab.hbs` } };

    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        const pub = getPublic();
        context.revealed = !!pub.revealed;
        context.final = !!pub.final?.active;
        context.items = REVELATIONS.map(r => ({
            key: r.key, label: t(`Rev.${r.key}.label`), part: t(`Part.${r.part}`),
            name: pub.parts?.[r.key]?.name ?? '', completed: !!pub.parts?.[r.key]?.completed
        }));
        return context;
    }

    static async #onOpen(_e, el) {
        const { default: ConstellationApp } = await import('./constellation.mjs');
        ConstellationApp.open({ select: el.dataset.rev ?? null });
    }
}
