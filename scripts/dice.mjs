import { MODULE_ID, PATH, REV_KEYS, LOCATION_COLUMNS, t } from './constants.mjs';

export const DSN_SYSTEM = 'dh-leitura-estrelas';
export const DSN_COLORSET = 'dh-leitura-estrelas-ceu';
export const DSN_TEXTURE = 'dh-leitura-estrelas-ceu';

const face = n => `${PATH}/assets/dice/face-${n}.png`;
const emissive = n => `${PATH}/assets/dice/emissive-${n}.png`;

/** Registra no Dice So Nice o d6 estrelado: faces com número e estrelas, brilho próprio e textura de céu. */
export function registerDiceSoNice(dice3d) {
    try {
        dice3d.addSystem({ id: DSN_SYSTEM, name: game.i18n.localize('LEITURA.Dice.system'), group: 'Daggerheart' }, 'default');
    } catch (e) { console.warn(`${MODULE_ID} | addSystem`, e); }

    const addColorset = () => {
        try {
            dice3d.addColorset({
                name: DSN_COLORSET,
                description: 'LEITURA.Dice.colorset',
                category: 'Daggerheart',
                foreground: '#f6f2ff',
                background: '#0d1030',
                outline: '#2a1f5c',
                edge: '#3b2f7a',
                texture: DSN_TEXTURE,
                material: 'glass',
                font: 'Cinzel'
            }, 'default');
        } catch (e) { console.warn(`${MODULE_ID} | addColorset`, e); }
    };

    try {
        const p = dice3d.addTexture(DSN_TEXTURE, {
            name: game.i18n.localize('LEITURA.Dice.texture'),
            composite: 'source-over',
            source: `${PATH}/assets/dice/sky-texture.png`,
            bump: `${PATH}/assets/dice/sky-bump.png`
        });
        if (p?.then) p.then(addColorset, addColorset); else addColorset();
    } catch (e) {
        console.warn(`${MODULE_ID} | addTexture`, e);
        addColorset();
    }

    try {
        dice3d.addDicePreset({
            type: 'd6',
            labels: [1, 2, 3, 4, 5, 6].map(face),
            emissiveMaps: [1, 2, 3, 4, 5, 6].map(emissive),
            emissive: 0xb9a8ff,
            emissiveIntensity: 0.9,
            colorset: DSN_COLORSET,
            system: DSN_SYSTEM
        }, 'd6');
    } catch (e) { console.warn(`${MODULE_ID} | addDicePreset`, e); }
}

/** Rola os 5d6 com a aparência estrelada e manda o cartão para o chat. Retorna os valores. */
export async function rollStars() {
    const roll = await new Roll('5d6').evaluate();
    const appearance = { colorset: DSN_COLORSET, system: DSN_SYSTEM, texture: DSN_TEXTURE, material: 'glass' };
    for (const die of roll.dice) die.options.appearance = appearance;
    roll.options.appearance = appearance;
    const values = roll.dice[0].results.map(r => r.result);
    const content = await foundry.applications.handlebars.renderTemplate(`${PATH}/templates/chat-roll.hbs`, {
        title: t('Chat.rollTitle'),
        text: t('Chat.rollText'),
        dice: values.map(v => ({ value: v, img: face(v) }))
    });
    const msg = await ChatMessage.create({
        speaker: { alias: t('Chat.speaker') },
        content,
        rolls: [roll],
        sound: game.dice3d ? null : CONFIG.sounds.dice,
        flags: { [MODULE_ID]: { roll: true } }
    });
    // espera os dados 3D pararem, mas nunca trava a leitura se o Dice So Nice não conseguir animar
    if (game.dice3d && msg) {
        await Promise.race([
            game.dice3d.waitFor3DAnimationByMessageID(msg.id).catch(() => null),
            new Promise(r => setTimeout(r, 12000))
        ]);
    }
    return values;
}

function permutations(arr) {
    if (arr.length <= 1) return [arr];
    const out = [];
    arr.forEach((v, i) => {
        for (const p of permutations([...arr.slice(0, i), ...arr.slice(i + 1)])) out.push([v, ...p]);
    });
    return out;
}

const norm = s => (s ?? '').toString().trim().toLowerCase();

/** Lugar associado a uma linha da tabela numa coluna (campo "Local"; nas colunas de lugar, o próprio nome). */
export function placeOf(table, col, row) {
    const e = table[col]?.[row - 1];
    if (!e) return '';
    return norm(e.local) || (LOCATION_COLUMNS.includes(col) ? norm(e.name) : '');
}

/**
 * Sugere qual dado vai para cada revelação, espalhando os lugares para onde o grupo terá de ir
 * (como o livro recomenda). Empate: mantém a ordem em que os dados caíram.
 * @returns {number[]} índice do dado para cada coluna em REV_KEYS
 */
export function suggestAssignment(dice, table) {
    let best = null;
    for (const perm of permutations([0, 1, 2, 3, 4])) {
        const places = perm.map((di, ci) => placeOf(table, REV_KEYS[ci], dice[di])).filter(Boolean);
        const dup = places.length - new Set(places).size;
        const names = perm.map((di, ci) => norm(table[REV_KEYS[ci]]?.[dice[di] - 1]?.name)).filter(Boolean);
        const dupNames = names.length - new Set(names).size;
        const score = dup * 10 + dupNames;
        if (!best || score < best.score) best = { score, perm };
        if (score === 0) break;
    }
    return best.perm;
}
