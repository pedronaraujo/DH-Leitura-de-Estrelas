import { MODULE_ID, PATH, REV_KEYS, ALLY_HOPE_MAX, t } from './constants.mjs';
import { getGMData, setGMData, defaultGMData } from './state.mjs';
import { rollStars, suggestAssignment } from './dice.mjs';

/** Monta um espaço de revelação a partir de uma linha da tabela. */
export function slotFromTable(table, key, die, value) {
    const e = table[key]?.[value - 1] ?? {};
    return {
        die, row: value,
        name: e.name ?? '', local: e.local ?? '', hint: e.hint ?? '', full: e.full ?? '', img: e.img ?? '',
        completed: false
    };
}

export function buildSlots(table, dice, perm) {
    return Object.fromEntries(REV_KEYS.map((k, ci) => [k, slotFromTable(table, k, perm[ci], dice[perm[ci]])]));
}

/** GM: rola os dados, sugere a distribuição e abre a constelação (céu vazio) para todos. */
export async function startReading() {
    if (!game.user.isGM) return;
    const data = getGMData();
    const D2 = foundry.applications.api.DialogV2;
    if (!Object.values(data.table).flat().some(e => e.name)) {
        // tabela vazia: a leitura sairia sem texto nenhum
        const go = await D2.confirm({
            classes: ['leitura-dialog'],
            window: { title: t('Reading.emptyTableTitle') }, content: `<p>${t('Reading.emptyTableText')}</p>`,
            yes: { label: t('Reading.emptyTableFill') }, no: { label: t('Reading.emptyTableRoll') }, rejectClose: false
        });
        if (go === null) return;
        if (go) return void (await import('./apps/table-config.mjs')).default.open();
    }
    if (data.reading?.revealed) {
        const ok = await foundry.applications.api.DialogV2.confirm({
            window: { title: t('Reading.rerollTitle') },
            content: `<p>${t('Reading.rerollConfirm')}</p>`
        });
        if (!ok) return;
    }
    // a janela abre para todos antes da rolagem terminar, com o céu ainda vazio
    data.reading = null;
    data.final = defaultGMData().final;
    await removeFinalEffects();
    await setGMData(data, { kind: 'open' });

    const dice = await rollStars();
    const perm = suggestAssignment(dice, data.table);
    data.reading = { dice, revealed: false, slots: buildSlots(data.table, dice, perm) };
    await setGMData(data);
    const { default: ReadingApp } = await import('./apps/reading.mjs');
    ReadingApp.open();
}

export async function revealReading(slots) {
    const data = getGMData();
    if (!data.reading) return;
    if (slots) data.reading.slots = slots;
    data.reading.revealed = true;
    await setGMData(data, { kind: 'reveal' });
}

export async function saveSlots(slots) {
    const data = getGMData();
    if (!data.reading) return;
    // a conclusão das missões é marcada na constelação; não deixa um rascunho antigo desfazer isso
    for (const k of REV_KEYS) slots[k].completed = !!data.reading.slots[k]?.completed;
    data.reading.slots = slots;
    await setGMData(data);
}

export async function setCompleted(key, completed) {
    const data = getGMData();
    const s = data.reading?.slots?.[key];
    if (!s) return;
    s.completed = completed;
    await setGMData(data, completed ? { kind: 'complete', part: key } : null);
}

export async function clearReading() {
    const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: t('Reading.clearTitle') },
        content: `<p>${t('Reading.clearConfirm')}</p>`
    });
    if (!ok) return;
    const data = getGMData();
    await removeFinalEffects();
    data.reading = null;
    data.final = defaultGMData().final;
    await setGMData(data, { kind: 'clear' });
}

/** Abre a constelação para todos, na visão geral ou numa parte. */
export async function showToAll(part = null) {
    await setGMData(getGMData(), { kind: 'show', part });
}

/** Personagens da mesa (os que têm jogador), mais os que já estavam marcados. */
export function partyCharacters(ids = []) {
    const all = game.actors.filter(a => a.type === 'character');
    const party = all.filter(a => ids.includes(a.id) || game.users.some(u => !u.isGM && (u.character?.id === a.id || a.testUserPermission(u, 'OWNER'))));
    return party.length ? party : all;
}

/** O que vai valer na batalha final, para o GM conferir antes de começar. */
export function battleChecklist() {
    const { reading, final } = getGMData();
    const s = reading.slots;
    return REV_KEYS.map(key => {
        const names = (final.holders[key] ?? []).map(id => game.actors.get(id)?.name).filter(Boolean).join(', ');
        const ok = !!s[key].completed;
        const holder = key === 'key1' || key === 'key2';
        const warn = ok && ((holder && !names) || (key === 'ally' && final.allyDown));
        const text = !ok ? t('Final.checkMissing') : warn ? t(holder ? 'Final.checkNobody' : 'Final.checkAllyDown') : holder ? t(`Final.check_${key}`, { names }) : t(`Final.check_${key}`);
        return { label: s[key].name || t(`Rev.${key}.label`), ok, warn, text };
    });
}

export async function setHolders(key, ids) {
    const data = getGMData();
    data.final.holders[key] = ids;
    await setGMData(data);
    // se a batalha já começou, sincroniza o bônus de Proficiência
    if (data.final.active && key === 'key2') await applyKey2Effects(ids);
}

export async function setAllyDown(down) {
    const data = getGMData();
    data.final.allyDown = down;
    await setGMData(data);
}

export async function setAllyHope(value) {
    const data = getGMData();
    data.final.allyHope = Math.clamp(value, 0, ALLY_HOPE_MAX);
    await setGMData(data);
}

/* ------------------------------------------------------------------ */
/*  Batalha final                                                       */
/* ------------------------------------------------------------------ */

const EFFECT_FLAG = 'key2Effect';

function key2EffectData() {
    return {
        name: t('Final.key2EffectName'),
        img: 'icons/magic/light/explosion-star-glow-silhouette.webp',
        type: 'base',
        transfer: false,
        system: {
            changes: [{ key: 'system.proficiency', type: 'add', value: '1', priority: null, phase: 'initial' }],
            duration: { description: t('Final.key2EffectDuration') }
        },
        description: `<p>${t('Final.key2EffectDesc')}</p>`,
        flags: { [MODULE_ID]: { [EFFECT_FLAG]: true } }
    };
}

async function applyKey2Effects(ids) {
    for (const actor of game.actors.filter(a => a.type === 'character')) {
        const has = actor.effects.filter(e => foundry.utils.getProperty(e, `flags.${MODULE_ID}.${EFFECT_FLAG}`));
        const want = ids.includes(actor.id);
        if (want && !has.length) await actor.createEmbeddedDocuments('ActiveEffect', [key2EffectData()]);
        if (!want && has.length) await actor.deleteEmbeddedDocuments('ActiveEffect', has.map(e => e.id));
    }
}

async function removeFinalEffects() {
    if (!game.user.isGM) return;
    await applyKey2Effects([]);
}

export async function startFinalBattle() {
    let data = getGMData();
    if (!data.reading?.revealed) return;
    data.final.active = true;
    data.final.allyHope = ALLY_HOPE_MAX;
    data.final.outcome = null;
    data.final.outcomeOpen = false;
    await setGMData(data, { kind: 'final' });

    // os efeitos e a mensagem no chat entram quando a animação de abertura termina
    await new Promise(r => setTimeout(r, 8200));
    data = getGMData();
    if (!data.final.active || !data.reading) return;
    const s = data.reading.slots;
    const lines = [];

    if (s.key1.completed) {
        for (const id of data.final.holders.key1) {
            const actor = game.actors.get(id);
            if (!actor) continue;
            const roll = await new Roll('1d4').evaluate();
            // a mensagem mostra o dado (e o Dice So Nice anima sozinho); não esperamos a animação
            await roll.toMessage({
                speaker: ChatMessage.getSpeaker({ actor }),
                flavor: t('Final.key1Flavor', { item: s.key1.name || t('Rev.key1.label') })
            });
            await actor.modifyResource([{ key: 'hope', value: roll.total }]);
            lines.push(t('Final.key1Gain', { name: actor.name, n: roll.total, item: s.key1.name || t('Rev.key1.label') }));
        }
    }
    if (s.key2.completed) {
        await applyKey2Effects(data.final.holders.key2);
        for (const id of data.final.holders.key2) {
            const actor = game.actors.get(id);
            if (actor) lines.push(t('Final.key2Gain', { name: actor.name, item: s.key2.name || t('Rev.key2.label') }));
        }
    }
    if (s.ally.completed && !data.final.allyDown) lines.push(t('Final.allyReady', { name: s.ally.name || t('Rev.ally.label'), n: ALLY_HOPE_MAX }));

    const allPrepared = ['secret', 'ally', 'key1', 'key2'].every(k => s[k].completed);
    const content = await foundry.applications.handlebars.renderTemplate(`${PATH}/templates/chat-final.hbs`, {
        title: t('Final.chatTitle'),
        place: s.showdown.name,
        lines,
        showdownNote: s.showdown.completed && allPrepared ? t('Final.showdownBonus') : null
    });
    await ChatMessage.create({ speaker: { alias: t('Chat.speaker') }, content, flags: { [MODULE_ID]: { final: true } } });
}

/**
 * GM declara o desfecho: encerra a batalha (remove os efeitos) e mostra a mensagem para todos.
 * @param {'victory'|'defeat'} outcome
 */
export async function declareOutcome(outcome) {
    const data = getGMData();
    data.final.active = false;
    data.final.outcome = outcome;
    data.final.outcomeOpen = true;
    await removeFinalEffects();
    await setGMData(data, { kind: outcome });
    const title = t(outcome === 'victory' ? 'Final.victoryTitle' : 'Final.defeatTitle');
    const sub = t(outcome === 'victory' ? 'Final.victorySub' : 'Final.defeatSub');
    await ChatMessage.create({
        speaker: { alias: t('Chat.speaker') },
        content: `<div class="leitura-chat leitura-chat-outcome is-${outcome}"><h3>${title}</h3><p>${sub}</p></div>`,
        flags: { [MODULE_ID]: { outcome } }
    });
}

/** GM fecha a mensagem de desfecho na tela de todos. */
export async function closeOutcome() {
    if (!game.user.isGM) return;
    const data = getGMData();
    data.final.outcomeOpen = false;
    await setGMData(data, { kind: 'closeOutcome' });
}

export async function endFinalBattle() {
    const data = getGMData();
    data.final.active = false;
    await removeFinalEffects();
    await setGMData(data, { kind: 'endFinal' });
}

/* ------------------------------------------------------------------ */
/*  Pedidos de jogadores (via socket, executados pelo GM ativo)          */
/* ------------------------------------------------------------------ */

export async function handleAllyHope({ actorId, userId }) {
    const data = getGMData();
    const user = game.users.get(userId);
    const actor = game.actors.get(actorId);
    const s = data.reading?.slots?.ally;
    if (!data.final.active || !s?.completed || data.final.allyDown || data.final.allyHope <= 0 || !actor) return;
    if (!actor.testUserPermission(user, 'OWNER')) return;
    const hope = actor.system.resources?.hope;
    if (hope && hope.value >= hope.max) {
        game.socket.emit(`module.${MODULE_ID}`, { type: 'notify', userId, key: 'Final.allyHopeFull' });
        return;
    }
    data.final.allyHope -= 1;
    await actor.modifyResource([{ key: 'hope', value: 1 }]);
    await setGMData(data, { kind: 'allyHope' });
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="leitura-chat leitura-chat-ally"><i class="fa-solid fa-star"></i> ${t('Final.allyHopeChat', { name: actor.name, ally: s.name || t('Rev.ally.label'), n: data.final.allyHope })}</div>`
    });
}
