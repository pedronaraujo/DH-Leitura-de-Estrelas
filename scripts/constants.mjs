export const MODULE_ID = 'dh-leitura-de-estrelas';
export const SOCKET = `module.${MODULE_ID}`;
/** Raiz do módulo, derivada do próprio arquivo (funciona instalado e em carga de desenvolvimento por CDN). */
const ROOT_URL = new URL('../', import.meta.url);
export const IS_DEV_LOAD = ROOT_URL.origin !== globalThis.location?.origin;
/* Instalado: caminho relativo ("modules/dh-leitura-de-estrelas"), que é o que o Foundry usa para templates.
   Carga de desenvolvimento por CDN: URL absoluta. */
export const PATH = IS_DEV_LOAD
    ? ROOT_URL.href.replace(/\/$/, '')
    : decodeURIComponent(ROOT_URL.pathname).replace(/^\//, '').replace(/\/$/, '');

/** As cinco revelações, na ordem do livro, e a parte da constelação que cada uma acende. */
export const REVELATIONS = [
    { key: 'secret', part: 'tail', icon: 'fa-solid fa-key' },
    { key: 'ally', part: 'wings', icon: 'fa-solid fa-handshake-angle' },
    { key: 'key1', part: 'hindLegs', icon: 'fa-solid fa-shield-halved' },
    { key: 'key2', part: 'frontLegs', icon: 'fa-solid fa-khanda' },
    { key: 'showdown', part: 'head', icon: 'fa-solid fa-dragon' }
];
export const REV_KEYS = REVELATIONS.map(r => r.key);
export const PART_TO_REV = Object.fromEntries(REVELATIONS.map(r => [r.part, r.key]));
export const REV_BY_KEY = Object.fromEntries(REVELATIONS.map(r => [r.key, r]));

/** Revelações cujo valor é um lugar (usadas para espalhar os destinos na sugestão). */
export const LOCATION_COLUMNS = ['secret', 'showdown'];

export const ALLY_HOPE_MAX = 3;

export const t = (key, data) => (data ? game.i18n.format(`LEITURA.${key}`, data) : game.i18n.localize(`LEITURA.${key}`));
