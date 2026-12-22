import { MODULE_ID, t } from './constants.mjs';
import { BattleStage } from './fx/stage.mjs';

/** Liga o palco das animações (fx/stage.mjs) ao Foundry e ao estado público da batalha final. */
class BattleFX {
    stage = null;
    /** desfecho mostrado agora: 'victory' | 'defeat' | null */
    shown = null;
    rehearsing = false;

    ensure() {
        if (this.stage?.root.isConnected) return;
        // logo depois do mapa: o fogo fica acima da cena e abaixo das janelas; nas animações o palco sobe acima de tudo
        const root = document.createElement('div');
        root.id = 'leitura-battle-fx';
        const board = document.getElementById('board');
        if (board) board.after(root); else document.body.append(root);
        this.stage = new BattleStage(root, {
            texts: {
                battle: { title: t('Final.banner') },
                victory: { title: t('Final.victoryTitle'), sub: t('Final.victorySub') },
                defeat: { title: t('Final.defeatTitle'), sub: t('Final.defeatSub') }
            },
            onEnd: kind => { if (this.rehearsing && kind === 'battle') setTimeout(() => this.rehearsing && this.endRehearsal(), 3500); }
        });
        this.button?.remove();
        this.button = document.createElement('button');
        this.button.type = 'button';
        this.button.id = 'leitura-fx-close';
        this.button.hidden = true;
        this.button.addEventListener('click', async () => {
            if (this.rehearsing) return this.endRehearsal();
            (await import('./controller.mjs')).closeOutcome();
        });
        document.body.append(this.button);
        this.applySettings();
    }

    /** Preferência de cada pessoa: completo, suave ou sem animação. */
    applySettings() {
        if (!this.stage) return;
        const mode = game.settings.get(MODULE_ID, 'effects');
        this.stage.level = mode === 'full' ? 1 : 0.35;
        this.stage.reduced = mode === 'none' || matchMedia('(prefers-reduced-motion: reduce)').matches;
        const k = this.stage.kind;
        if (k === 'burn') { this.stage.stop(); this.stage.burn(); }
    }

    #showButton(label, delay) {
        clearTimeout(this.buttonTimer);
        this.button.hidden = true;
        if (!label) return;
        this.buttonTimer = setTimeout(() => {
            this.button.innerHTML = `<i class="fa-solid fa-xmark"></i> ${foundry.utils.escapeHTML(label)}`;
            this.button.hidden = false;
        }, delay);
    }

    /** O GM vê a animação só na tela dele. */
    async rehearse(kind) {
        this.ensure();
        await this.#fonts();
        this.rehearsing = true;
        this.stage.play(kind);
        this.#showButton(t('Final.endRehearsal'), 400);
    }

    async endRehearsal() {
        this.rehearsing = false;
        this.#showButton(null);
        this.shown = null;
        this.stage.stop();
        const { getPublic } = await import('./state.mjs');
        this.sync(getPublic(), null);
    }

    #fonts() {
        const wait = Promise.all([document.fonts.load('700 60px Almendra'), document.fonts.load('italic 20px Alegreya')]);
        return Promise.race([wait, new Promise(r => setTimeout(r, 800))]).catch(() => null);
    }

    async #outcome(kind, animate) {
        this.ensure();
        this.shown = kind;
        await this.#fonts();
        if (this.shown !== kind) return;
        if (animate) this.stage.play(kind); else this.stage.hold(kind);
        this.#showButton(game.user.isGM ? t('Final.closeForAll') : null, animate ? 5500 : 0);
    }

    /**
     * Acompanha o estado público.
     * @param {object} pub
     * @param {object|null} ev  evento novo (ou null quando é só sincronizar, por exemplo ao recarregar)
     */
    async sync(pub, ev) {
        const final = pub?.final ?? {};
        if (['final', 'victory', 'defeat'].includes(ev?.kind)) this.rehearsing = false;
        if (this.rehearsing) return;
        if (ev?.kind === 'victory' || ev?.kind === 'defeat') return this.#outcome(ev.kind, true);
        if (final.outcome && final.outcomeOpen) {
            if (this.shown !== final.outcome) await this.#outcome(final.outcome, false);
            return;
        }
        if (ev?.kind === 'final') {
            this.ensure();
            this.shown = null;
            this.#showButton(null);
            await this.#fonts();
            return this.stage.play('battle');
        }
        if (final.active) {
            this.ensure();
            this.shown = null;
            this.#showButton(null);
            if (this.stage.kind !== 'battle') this.stage.burn();
            return;
        }
        if (!this.stage || this.stage.kind === 'off') return;
        this.shown = null;
        this.#showButton(null);
        this.stage.fade();
    }
}

export const battleFX = new BattleFX();
