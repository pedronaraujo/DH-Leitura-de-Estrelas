import { MODULE_ID, REVELATIONS, REV_KEYS, ALLY_HOPE_MAX } from './constants.mjs';

/*
 * Dois lugares de dados:
 *  - Dados do GM (tabela, rascunho da leitura, textos completos ainda não liberados): flag num JournalEntry
 *    sem permissão para jogadores. Assim nada vaza para quem inspeciona o cliente.
 *  - Estado público (o que os jogadores podem ver): setting de mundo "public", recalculado pelo GM.
 */

const STORAGE_FLAG = 'storage';

export const emptyEntry = () => ({ name: '', local: '', hint: '', full: '', img: '' });

export function emptyTable() {
    return Object.fromEntries(REV_KEYS.map(k => [k, Array.from({ length: 6 }, emptyEntry)]));
}

export function defaultGMData() {
    return {
        table: emptyTable(),
        reading: null,
        final: { active: false, allyHope: ALLY_HOPE_MAX, allyDown: false, holders: { key1: [], key2: [] }, outcome: null, outcomeOpen: false }
    };
}

export function getStorage() {
    return game.journal.find(j => foundry.utils.getProperty(j, `flags.${MODULE_ID}.${STORAGE_FLAG}`));
}

export async function ensureStorage() {
    if (!game.user.isGM) return null;
    let j = getStorage();
    if (j) return j;
    j = await JournalEntry.create({
        name: game.i18n.localize('LEITURA.Storage.name'),
        ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
        flags: { [MODULE_ID]: { [STORAGE_FLAG]: true, gm: JSON.stringify(defaultGMData()) } }
    });
    return j;
}

/** Normaliza dados vindos de versões antigas ou de importação. */
function normalize(data) {
    const base = defaultGMData();
    const out = foundry.utils.mergeObject(base, data ?? {}, { inplace: false, insertKeys: true });
    for (const k of REV_KEYS) {
        const col = Array.isArray(out.table[k]) ? out.table[k] : [];
        out.table[k] = Array.from({ length: 6 }, (_, i) => ({ ...emptyEntry(), ...(col[i] ?? {}) }));
    }
    out.final.holders ??= { key1: [], key2: [] };
    return out;
}

export function getGMData() {
    const raw = foundry.utils.getProperty(getStorage() ?? {}, `flags.${MODULE_ID}.gm`);
    let parsed = null;
    try { parsed = raw ? JSON.parse(raw) : null; } catch (e) { console.error(`${MODULE_ID} | dados corrompidos`, e); }
    return normalize(parsed);
}

/**
 * Grava os dados do GM e recalcula o estado público.
 * @param {object} data
 * @param {object} [event] {kind, part} para animar nos clientes
 */
export async function setGMData(data, event = null) {
    if (!game.user.isGM) throw new Error('Somente o GM grava a Leitura das Estrelas.');
    const j = (await ensureStorage());
    await j.update({ [`flags.${MODULE_ID}.gm`]: JSON.stringify(data) });
    const pub = computePublic(data, event);
    // mudanças só do GM (tabela, rascunho) não precisam redesenhar nada para os jogadores
    if (event || JSON.stringify(pub) !== JSON.stringify(getPublic())) await game.settings.set(MODULE_ID, 'public', pub);
}

export function getPublic() {
    return game.settings.get(MODULE_ID, 'public') ?? {};
}

export function computePublic(data, event) {
    const r = data.reading;
    const revealed = !!r?.revealed;
    const parts = {};
    if (revealed) {
        for (const { key } of REVELATIONS) {
            const s = r.slots[key];
            parts[key] = {
                name: s.name,
                hint: s.hint,
                completed: !!s.completed,
                // o texto completo só entra no estado público depois que a missão foi cumprida
                full: s.completed ? s.full : '',
                img: s.completed ? s.img : ''
            };
        }
    }
    const holderNames = k => (data.final.holders[k] ?? []).map(id => game.actors.get(id)?.name).filter(Boolean);
    const allyAvailable = revealed && !!r.slots.ally.completed && !data.final.allyDown;
    return {
        revealed,
        pending: !!r && !revealed,
        parts,
        final: {
            active: !!data.final.active,
            outcome: data.final.outcome ?? null,
            outcomeOpen: !!data.final.outcomeOpen,
            allyHope: data.final.allyHope,
            allyDown: !!data.final.allyDown,
            allyAvailable,
            holders: { key1: holderNames('key1'), key2: holderNames('key2') }
        },
        event: event ? { id: foundry.utils.randomID(), at: Date.now(), ...event } : getPublic().event ?? null
    };
}

/** Atualiza só o público a partir dos dados atuais (por exemplo, quando um ator muda de nome). */
export async function refreshPublic() {
    if (!game.user.isGM) return;
    await game.settings.set(MODULE_ID, 'public', computePublic(getGMData(), null));
}
