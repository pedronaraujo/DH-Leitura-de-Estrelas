import { MODULE_ID, PATH, SOCKET, IS_DEV_LOAD, t } from './constants.mjs';
import { ensureStorage, getPublic, refreshPublic } from './state.mjs';
import { registerDiceSoNice } from './dice.mjs';
import * as ctl from './controller.mjs';
import ConstellationApp from './apps/constellation.mjs';
import ReadingApp from './apps/reading.mjs';
import TableConfig from './apps/table-config.mjs';
import LeituraSidebarTab from './apps/sidebar-tab.mjs';
import { battleFX } from './battle-fx.mjs';

const TEMPLATES = [
    'table-config', 'reading', 'constellation-sky', 'constellation-panel', 'battle-check', 'chat-roll', 'chat-final', 'sidebar-tab'
].map(n => `${PATH}/templates/${n}.hbs`);

/* ---------------------------------------------------------------- */
/*  Aba da barra lateral                                              */
/* ---------------------------------------------------------------- */

function registerSidebarTab() {
    const Sidebar = CONFIG.ui.sidebar;
    if (!Sidebar?.TABS || Sidebar.TABS[LeituraSidebarTab.tabName]) return;
    const { settings, ...rest } = Sidebar.TABS;
    Sidebar.TABS = {
        ...rest,
        [LeituraSidebarTab.tabName]: { tooltip: 'LEITURA.Sidebar.tab', icon: 'fa-solid fa-star-and-crescent' },
        ...(settings ? { settings } : {})
    };
    CONFIG.ui[LeituraSidebarTab.tabName] = LeituraSidebarTab;
}

/* ---------------------------------------------------------------- */
/*  Bloco no Daggerheart Menu (só o GM vê esse menu)                  */
/* ---------------------------------------------------------------- */

function injectMenu(app, element) {
    if (!game.user.isGM) return;
    const root = element instanceof HTMLElement ? element : element?.[0];
    if (!root || root.querySelector('.leitura-menu')) return;
    const fs = document.createElement('fieldset');
    fs.className = 'leitura-menu';
    fs.innerHTML = `
        <legend><i class="fa-solid fa-star-and-crescent"></i> ${t('Menu.legend')}</legend>
        <div class="menu-options-container">
            <div class="menu-options-inner-container">
                <button type="button" data-leitura="read" class="full-length"><i class="fa-solid fa-dice-d6"></i> ${t('Menu.read')}</button>
                <button type="button" data-leitura="table"><i class="fa-solid fa-table-list"></i> ${t('Menu.table')}</button>
                <button type="button" data-leitura="constellation"><i class="fa-solid fa-dragon"></i> ${t('Menu.constellation')}</button>
            </div>
        </div>`;
    fs.addEventListener('click', ev => {
        const btn = ev.target.closest('[data-leitura]');
        if (!btn) return;
        ev.preventDefault();
        ev.stopPropagation();
        const a = btn.dataset.leitura;
        if (a === 'read') ctl.startReading();
        else if (a === 'table') TableConfig.open();
        else if (a === 'constellation') ConstellationApp.open();
    });
    const container = root.querySelector('.window-content > div, section > div, :scope > div') ?? root;
    const anchor = [...container.querySelectorAll(':scope > fieldset')].pop();
    if (anchor) anchor.after(fs); else container.append(fs);
}

/* ---------------------------------------------------------------- */
/*  Socket                                                            */
/* ---------------------------------------------------------------- */

function onSocket(msg) {
    if (!msg?.type) return;
    if (msg.type === 'notify') {
        if (msg.userId === game.user.id) ui.notifications.warn(t(msg.key));
        return;
    }
    if (!game.user.isActiveGM) return;
    if (msg.type === 'allyHope') ctl.handleAllyHope(msg);
}

/* ---------------------------------------------------------------- */
/*  Hooks                                                             */
/* ---------------------------------------------------------------- */

/** Na carga por CDN o servidor não acha os arquivos: compila os templates no próprio cliente. */
async function devTemplates() {
    for (const path of TEMPLATES) {
        const src = await fetch(path).then(r => r.text());
        Handlebars.registerPartial(path, Handlebars.compile(src));
    }
}

function onInit() {
    game.settings.register(MODULE_ID, 'effects', {
        name: 'LEITURA.Settings.effects', hint: 'LEITURA.Settings.effectsHint', scope: 'client', config: true, type: String, default: 'full',
        choices: { full: 'LEITURA.Settings.full', soft: 'LEITURA.Settings.soft', none: 'LEITURA.Settings.none' },
        onChange: () => battleFX.applySettings()
    });
    game.settings.register(MODULE_ID, 'public', {
        scope: 'world', config: false, type: Object, default: {},
        onChange: value => {
            ConstellationApp.onPublicChange(value);
            ui[LeituraSidebarTab.tabName]?.render?.();
        }
    });
    registerSidebarTab();
    if (IS_DEV_LOAD) devTemplates();
    else foundry.applications.handlebars.loadTemplates(TEMPLATES);
    const api = {
        ConstellationApp, ReadingApp, TableConfig, LeituraSidebarTab,
        open: () => ConstellationApp.open(),
        read: () => ctl.startReading(),
        controller: ctl
    };
    const mod = game.modules.get(MODULE_ID);
    if (mod) mod.api = api;
    globalThis.LeituraEstrelas = api;
}

async function onReady() {
    game.socket.on(SOCKET, onSocket);
    // não repetir animações antigas ao recarregar a página
    ConstellationApp.markSeen(getPublic().event);
    // fogo ou mensagem de desfecho continuam visíveis depois de recarregar a página
    battleFX.sync(getPublic(), null);
    if (game.user.isActiveGM) await ensureStorage();
}

if (globalThis.game?.ready) {
    // carga de desenvolvimento depois do boot (import manual pelo console)
    onInit();
    await devTemplates();
    await onReady();
    ui.sidebar?.render({ force: true });
    ui.daggerheartMenu?.render?.();
    console.log(`${MODULE_ID} | carregado em modo de desenvolvimento a partir de ${PATH}`);
} else {
    Hooks.once('init', onInit);
    Hooks.once('ready', onReady);
}

Hooks.on('renderDaggerheartMenu', injectMenu);

// botão "Abrir a constelação" nos cartões do chat
Hooks.on('renderChatMessageHTML', (_msg, html) => {
    html.querySelector('[data-leitura-open]')?.addEventListener('click', () => ConstellationApp.open());
});

if (game.dice3d) registerDiceSoNice(game.dice3d);
else Hooks.once('diceSoNiceReady', dice3d => registerDiceSoNice(dice3d));

// nomes de personagens aparecem para os jogadores como "portadores" das Chaves
Hooks.on('updateActor', (actor, changes) => {
    if (game.user.isActiveGM && 'name' in changes) {
        const holders = getPublic().final?.holders;
        if (holders && Object.values(holders).flat().length) refreshPublic();
    }
});
