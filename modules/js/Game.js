/**
 * Base class of the action engine client states: the undo buttons (Undo / Restart) and the free-action panel.
 *
 * Free actions: add a button with class `jj-free-action` in `initFreeActions` (driven by the state args from the
 * backend's FreeActionsTrait::getFreeActionArgs). With 2 or more they go into the `#jj-free-actions` panel under the
 * status bar, opened by one "Free actions (n)" toggle button; a single free action is shown in the bar itself.
 */
class UndoGameState {
    constructor(game, bga) {
        this.game = game;
        this.bga = bga;
    }
    /**
     * This method is called each time we are entering the game state. You can use this method to perform some user interface changes at this moment.
     */
    onEnteringState(args, isCurrentPlayerActive) {
        this.clearFreeActions();
        if (isCurrentPlayerActive) {
            this.initFreeActions(args);
            this.addFreeActionsToggle();
            if (args.canUndoMoves) {
                this.bga.statusBar.addActionButton(`<i class="fa6 fa6-arrow-rotate-left"></i> ${_("Undo")}`, () => this.bga.actions.performAction('actUndoLast'), { color: 'alert', classes: 'jj-undo-button' });
                // Restart only helps once there are several steps to go back (with 1, Undo does the same)
                if ((args.undoPoints ?? 0) > 1) {
                    this.bga.statusBar.addActionButton(`<i class="fa6 fa6-arrows-rotate"></i> ${_("Restart")}`, () => this.bga.actions.performAction('actUndoAll'), { color: 'alert', classes: 'jj-undo-button' });
                }
            }
        }
    }
    onLeavingState(args, isCurrentPlayerActive) {
        this.clearFreeActions();
    }
    /** Adds the game's free-action buttons (class `jj-free-action`), driven by FreeActionsTrait::getFreeActionArgs. */
    initFreeActions(args) {
        // placeholder game examples (replace them)
        if (args.canExampleBonus) {
            this.addActionButton(_('Bonus: +1 point'), () => this.bga.actions.performAction('actExampleBonus'), { color: 'secondary', classes: 'jj-free-action', id: 'cvl-example-bonus' });
        }
        if (args.canExampleHandOver) {
            this.addActionButton(_('Let the next player score'), () => this.bga.actions.performAction('actExampleHandOver'), { color: 'secondary', classes: 'jj-free-action', id: 'cvl-example-hand-over' });
        }
    }
    get freeActionsPanel() {
        let panel = document.getElementById('jj-free-actions');
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'jj-free-actions';
            panel.classList.add('cvl-hidden');
            document.getElementById('generalactions').insertAdjacentElement('afterend', panel);
        }
        return panel;
    }
    clearFreeActions() {
        const panel = document.getElementById('jj-free-actions');
        if (panel) {
            panel.innerHTML = '';
            panel.classList.add('cvl-hidden');
        }
    }
    /**
     * The toggle button in the status bar (with the number of free actions) when there are 2 or more; a single free
     * action is shown in the bar itself, where the toggle would be. The panel always starts collapsed.
     */
    addFreeActionsToggle() {
        const panel = this.freeActionsPanel;
        const buttons = Array.from(panel.querySelectorAll('button'));
        const count = buttons.length;
        panel.classList.add('cvl-hidden');
        if (count === 0) {
            return;
        }
        if (count === 1) {
            const bar = document.getElementById('generalactions');
            const undo = bar.querySelector('.jj-undo-button');
            undo ? undo.before(buttons[0]) : bar.appendChild(buttons[0]);
            return;
        }
        let open = false;
        const label = () => `<i class="fa6 fa6-bolt"></i> ${_('Free actions')} (${count}) <i class="fa6 fa6-caret-${open ? 'up' : 'down'}"></i>`;
        const toggle = this.addActionButton(label(), () => {
            open = !open;
            panel.classList.toggle('cvl-hidden', !open);
            toggle.innerHTML = label();
        }, { color: 'secondary', classes: 'jj-free-action jj-free-actions-toggle' });
    }
    /**
     * Adds an action button in this order: primary (blue) buttons, the step's secondary (grey) buttons, Skip, the free
     * actions (class jj-free-action), then the undo buttons; also when a button is added later (e.g. on a click).
     */
    addActionButton(label, callback, params) {
        const classes = params?.classes ?? '';
        const classList = Array.isArray(classes) ? classes.join(' ') : classes;
        const free = classList.includes('jj-free-action');
        if (free && !classList.includes('jj-free-actions-toggle')) {
            return this.bga.statusBar.addActionButton(label, callback, { ...params, destination: this.freeActionsPanel });
        }
        const button = this.bga.statusBar.addActionButton(label, callback, params);
        const primary = !params?.color || params.color === 'primary';
        const selector = free ? '.jj-undo-button'
            : primary ? '.bgabutton_gray, .jj-skip-button, .jj-free-action, .jj-undo-button'
                : '.jj-skip-button, .jj-free-action, .jj-undo-button';
        const before = Array.from(button.parentElement?.querySelectorAll(selector) ?? []).find(element => element !== button);
        if (before) {
            before.before(button);
        }
        return button;
    }
}

class PlayerPerformActionStart extends UndoGameState {
    constructor(game, bga) {
        super(game, bga);
    }
    /**
     * This method is called each time we are entering the game state. You can use this method to perform some user interface changes at this moment.
     */
    onEnteringState(args, isCurrentPlayerActive) {
        if (isCurrentPlayerActive) {
            const disabledActions = args.actions.filter(action => action.disabled);
            const normalActions = args.actions.filter(action => !action.disabled);
            const orderedActions = [
                ...normalActions,
                ...disabledActions
            ];
            for (const action of orderedActions) {
                const buttonElement = this.addActionButton(this.bga.gameui.format_string_recursive(_(action.description), action.descriptionArgs), () => this.bga.actions.performAction('actEnterAction', { actionId: action.id, input: JSON.stringify({ _enter: true }) }), {
                    confirm: !action.canBeUndone ? _(action.confirmationWarning) : null,
                    disabled: action.disabled, id: `jj-action-button-${action.id}`
                });
                if (action.disabled && action.disabledReason) {
                    buttonElement.insertAdjacentHTML('afterbegin', `<i class="fa6 fa6-ban"></i> `);
                    this.game.tooltipManager.addCustomTooltip(buttonElement.id, `<i class="fa6 fa6-ban"></i> ${_(action.disabledReason)}`, {});
                }
            }
            if (args.canSkipRemainingActions) {
                this.addActionButton(_('Skip'), () => this.bga.actions.performAction('actSkipActions', {}), {
                    color: 'secondary', classes: 'jj-skip-button'
                });
            }
            console.log('Actions', args);
            super.onEnteringState(args, isCurrentPlayerActive);
        }
    }
}

class PlayerPerformActionConfirm extends UndoGameState {
    constructor(game, bga) {
        super(game, bga);
    }
    /**
     * This method is called each time we are entering the game state. You can use this method to perform some user interface changes at this moment.
     */
    onEnteringState(args, isCurrentPlayerActive) {
        if (isCurrentPlayerActive) {
            this.addActionButton(`<i class="fa6 fa6-check"></i> ${_("Confirm")}`, () => this.bga.actions.performAction('actConfirmActions'), {
            // autoclick: this.game.isAutoConfirm() ? {pausable: true} : null
            });
            super.onEnteringState(args, isCurrentPlayerActive);
        }
    }
}

/**
 * The UI of the pending action: one branch per PHP action that needs input (`args.action.type` is the PHP short class
 * name). Input goes back with `this.bga.actions.performAction('actPerformAction', {input: JSON.stringify({...})})`.
 * Register cleanup (selection modes, click handlers) with `addExit`; it runs when the state is left.
 */
class PlayerPerformAction extends UndoGameState {
    constructor(game, bga) {
        super(game, bga);
        this.onExit = null;
    }
    onEnteringState(args, isCurrentPlayerActive) {
        console.log('entering action', args);
        if (isCurrentPlayerActive) {
            document.getElementById('jj-perform-action-additional-description')?.remove();
            $('generalactions').insertAdjacentHTML('afterbegin', `<i id="jj-perform-action-additional-description">${args.action.additionalActionDescription ? ` [${_(args.action.additionalActionDescription)}]` : ''}</i>`);
            switch (args.action?.type) {
                case 'Choose1Action':
                case 'Choose2Action':
                case 'DummyAction':
                    this.initChoose1Action(args);
                    break;
                case 'ExampleAction':
                    this.initExampleAction(args.action.actionArgs);
                    break;
            }
            if (args.action.canSkip) {
                this.addActionButton(_('Skip'), () => this.bga.actions.performAction('actSkipAction', { actionId: args.action.id }), { color: 'secondary', classes: 'jj-skip-button' });
            }
            super.onEnteringState(args, isCurrentPlayerActive);
        }
    }
    addExit(fn) {
        const previous = this.onExit;
        this.onExit = () => {
            fn();
            previous?.();
        };
    }
    /** Placeholder game (replace): one button per option. Real actions select things on the table instead. */
    initExampleAction(actionArgs) {
        for (const points of actionArgs.points) {
            this.addActionButton(this.bga.gameui.format_string_recursive(_('Score ${points}'), { points }), () => this.bga.actions.performAction('actPerformAction', { input: JSON.stringify({ points }) }), { id: `cvl-example-${points}` });
        }
    }
    initChoose1Action(args) {
        let lastButton = null;
        (args.action.actionArgs.actions ?? []).forEach(action => {
            if (lastButton != null) {
                lastButton.insertAdjacentHTML('afterend', `<span style="margin-left: 10px;">${_('or')}</span>`);
            }
            lastButton = this.addActionButton(this.bga.gameui.format_string_recursive(_(action.description), action.descriptionArgs), () => this.bga.actions.performAction('actPerformAction', { input: JSON.stringify({ actionId: action.id }) }), {
                disabled: action.disabled,
                id: `jj-action-button-${action.id}`
            });
            if (action.disabled && action.disabledReason) {
                lastButton.insertAdjacentHTML('afterbegin', `<i class="fa6 fa6-ban"></i> `);
                this.game.tooltipManager.addCustomTooltip(lastButton.id, `<i class="fa6 fa6-ban"></i> ${_(action.disabledReason)}`, {});
            }
        });
    }
    onLeavingState(args, isCurrentPlayerActive) {
        if (this.onExit) {
            this.onExit();
            this.onExit = null;
        }
        super.onLeavingState(args, isCurrentPlayerActive);
    }
}

// The lib typings (root *.d.ts) declare global namespaces, see the BGA docs for ESM libs.
const BgaAnimations = await globalThis.importEsmLib('bga-animations', '1.x');
const BgaCards = await globalThis.importEsmLib('bga-cards', '1.x');
const BgaDice = await globalThis.importEsmLib('bga-dice', '1.x');
const BgaAutofit = await globalThis.importEsmLib('bga-autofit', '1.x');
const BgaJumpTo = await globalThis.importEsmLib('bga-jump-to', '1.x');
const BgaZoom = await globalThis.importEsmLib('bga-zoom', '1.x');
const BgaScoreSheet = await globalThis.importEsmLib('bga-score-sheet', '1.x');

/** One `notif_<name>` async method per backend notification; the method name must match the name PHP sends. */
class NotificationManager {
    constructor(game) {
        this.game = game;
    }
    async notif_gameLog() {
        // JUST HERE SO IT IS ANIMATED
    }
    async notif_finalScoring(args) {
        this.game.gamedatas.scores = args.scores;
        this.game.bga.gameArea.removeLastTurnBanner();
        await this.game.scoreSheet.setScores(args.scores);
    }
}

class TooltipManager {
    constructor() {
        this.tooltips = {};
        this._displayedTooltip = null;
    }
    addCustomTooltip(id, html, config) {
        config = Object.assign({
            delay: 400,
            midSize: false,
            forceRecreate: true,
        }, config);
        // Handle dynamic content out of the box
        let getContent = () => {
            let content = typeof html === 'function' ? html() : html;
            return content;
        };
        if (this.tooltips[id] && !config.forceRecreate) {
            this.tooltips[id].getContent = getContent;
            return;
        }
        // @ts-ignore
        let tooltip = new dijit.Tooltip({
            //        connectId: [id],
            getContent,
            showDelay: config.delay,
        });
        this.tooltips[id] = tooltip;
        // tooltip.clickCallback = (evt) => {
        //     if (tooltip.showTimeout != null) clearTimeout(tooltip.showTimeout);
        //     tooltip.close();
        // };
        // dojo.connect($(id), 'click', tooltip.clickCallback.bind(this));
        tooltip.showTimeout = null;
        tooltip.hoverCallback = (evt) => {
            evt.stopPropagation();
            if (tooltip.showTimeout != null)
                clearTimeout(tooltip.showTimeout);
            tooltip.showTimeout = setTimeout(() => {
                if ($(id)) {
                    tooltip.open($(id));
                    this._displayedTooltip = tooltip;
                }
            }, config.delay);
        };
        dojo.connect($(id), 'mouseenter', tooltip.hoverCallback.bind(this));
        dojo.connect($(id), 'mouseleave', (evt) => {
            evt.stopPropagation();
            tooltip.close();
            this._displayedTooltip = null;
            if (tooltip.showTimeout != null)
                clearTimeout(tooltip.showTimeout);
        });
    }
    closeCurrentTooltip() {
        if (this._displayedTooltip == null)
            return;
        else {
            this._displayedTooltip.close();
            this._displayedTooltip = null;
        }
    }
}

/**
 * End-game score sheet (bga-score-sheet). One entry per scoring category of UtilsTrait::getScoreObject (same
 * property names). Hidden until the game ends.
 */
class ScoreSheet {
    constructor(game) {
        this.game = game;
        // hidden until the game has ended (gamedatas.scores on reload, or the finalScoring notification)
        const ended = !!game.gamedatas.scores;
        document.getElementById('cvl-game').insertAdjacentHTML('afterbegin', `
            <div id="cvl-score-sheet-wrapper" class="${ended ? '' : 'cvl-hidden'}">
                <div id="cvl-score-sheet"></div>
            </div>
        `);
        const players = {};
        Object.values(game.gamedatas.players).forEach(player => players[player.id] = { name: player.name, color: player.color });
        this.sheet = new BgaScoreSheet.ScoreSheet(document.getElementById('cvl-score-sheet'), {
            players,
            entries: [
                // add one line per scoring category here, e.g. {property: 'cards', label: _('Cards')},
                { property: 'Total', label: _('Total'), scoresClasses: 'cvl-score-total' },
            ],
            scores: ended ? game.gamedatas.scores : undefined,
            animationsActive: () => game.bga.gameui.bgaAnimationsActive(),
            onScoreDisplayed: (property, playerId, score) => {
                if (property === 'Total') {
                    game.bga.playerPanels.getScoreCounter(playerId)?.toValue(Number(score));
                }
            },
        });
    }
    async setScores(scores) {
        const wrapper = document.getElementById('cvl-score-sheet-wrapper');
        wrapper?.classList.remove('cvl-hidden');
        wrapper?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        await this.sheet.setScores(scores, { startBy: this.game.bga.players.getCurrentPlayerId() });
    }
}

// GENERATED by misc/tools/gen-sprite-code.py from misc/sprites.json. Do not edit.
const SHEETS = { "cvl-baret-destinations": { "fronts": 8, "backOf": [0, 1, 0, 0, 2, 3, 4, 5], "size": [72, 72] }, "cvl-basic-lenses": { "fronts": 24, "backOf": [0, 1, 1, 0, 0, 1, 1, 2, 0, 1, 1, 0, 0, 1, 1, 2, 0, 1, 1, 0, 0, 1, 1, 0], "size": [108, 108] }, "cvl-board": { "fronts": 1, "backOf": [], "size": [3732, 1113] }, "cvl-books": { "fronts": 36, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [298, 298] }, "cvl-canvas": { "fronts": 12, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [72, 72] }, "cvl-character-boards": { "fronts": 4, "backOf": [0, 1, 2, 3], "size": [320, 852] }, "cvl-coins": { "fronts": 2, "backOf": [0, 1], "size": [105, 104] }, "cvl-exotic-samples": { "fronts": 18, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [218, 218] }, "cvl-flowers": { "fronts": 4, "backOf": [], "size": [160, 129] }, "cvl-garden-reward-tiles": { "fronts": 6, "backOf": [0, 0, 1, 1, 2, 2], "size": [195, 195] }, "cvl-histoire-naturelle": { "fronts": 12, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [256, 57] }, "cvl-letters": { "fronts": 40, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [269, 175] }, "cvl-metamorphosis": { "fronts": 6, "backOf": [0, 0, 0, 0, 0, 0], "size": [86, 86] }, "cvl-piece-explorer": { "fronts": 4, "backOf": [], "size": [169, 208] }, "cvl-piece-marker": { "fronts": 4, "backOf": [], "size": [96, 95] }, "cvl-piece-researcher": { "fronts": 4, "backOf": [], "size": [105, 195] }, "cvl-piece-score": { "fronts": 4, "backOf": [], "size": [138, 140] }, "cvl-piece-ship": { "fronts": 4, "backOf": [], "size": [154, 170] }, "cvl-piece-speech": { "fronts": 4, "backOf": [], "size": [126, 114] }, "cvl-piece-turn-order": { "fronts": 4, "backOf": [], "size": [271, 136] }, "cvl-player-board-a": { "fronts": 1, "backOf": [], "size": [1089, 681] }, "cvl-player-board-b": { "fronts": 1, "backOf": [], "size": [1089, 681] }, "cvl-player-board-c": { "fronts": 1, "backOf": [], "size": [1089, 681] }, "cvl-pond-tiles": { "fronts": 9, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [85, 85] }, "cvl-resources": { "fronts": 2, "backOf": [0, 1], "size": [85, 85] }, "cvl-samples": { "fronts": 45, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [218, 218] }, "cvl-scoring-tiles": { "fronts": 7, "backOf": [0, 1, 2, 3, 4, 5, 6], "size": [108, 108] }, "cvl-setup-cards": { "fronts": 4, "backOf": [0, 1, 2, 3], "size": [409, 239] }, "cvl-sketches": { "fronts": 36, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [94, 93] }, "cvl-solo-cards": { "fronts": 20, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [245, 381] }, "cvl-solo-lenses": { "fronts": 9, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 1], "size": [108, 108] }, "cvl-solo-supply": { "fronts": 1, "backOf": [0], "size": [153, 153] }, "cvl-start-tiles": { "fronts": 15, "backOf": [0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0], "size": [108, 108] }, "cvl-starting-samples": { "fronts": 6, "backOf": [0, 0, 0, 0, 0, 0], "size": [218, 218] }, "cvl-turn-order-tiles": { "fronts": 5, "backOf": [0, 0, 0, 0, 0], "size": [247, 78] }, "cvl-unknown-56": { "fronts": 3, "backOf": [0, 0, 0], "size": [85, 85] }, "cvl-upgraded-lenses": { "fronts": 27, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [108, 108] }, "cvl-voyages": { "fronts": 24, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1], "size": [298, 511] } };
/** Sample name box per front sprite: [left, top, width, height] in % of the tile. */
const NAME_BOXES = { "cvl-exotic-samples": [[39.5, 5.6, 40.9, 8.2], [33.5, 5.6, 52.9, 8.2], [40.3, 5.6, 39.2, 8.2], [40.1, 5.6, 39.7, 8.2], [36.5, 5.6, 46.7, 8.2], [29.9, 5.5, 60.3, 8.2], [34.6, 5.5, 47.6, 8.2], [34.6, 5.5, 47.4, 8.2], [27.5, 5.5, 61.7, 8.2], [33.9, 5.5, 48.8, 8.2], [39.0, 5.6, 38.8, 8.2], [42.9, 5.6, 30.9, 8.2], [38.3, 5.6, 40.2, 8.2], [26.3, 5.6, 65.5, 6.4], [26.3, 5.6, 64.1, 7.3], [27.2, 5.7, 62.4, 8.2], [44.5, 5.7, 27.7, 8.2], [28.9, 5.7, 59.0, 8.2]], "cvl-samples": [[33.0, 5.5, 34.0, 8.2], [36.7, 5.5, 26.6, 8.2], [31.7, 5.5, 36.8, 8.2], [36.2, 5.5, 27.8, 8.2], [22.3, 5.5, 55.3, 7.8], [38.3, 5.5, 23.4, 8.2], [32.9, 5.5, 34.3, 8.2], [29.9, 5.5, 40.4, 8.2], [24.7, 5.5, 50.9, 8.2], [25.9, 5.5, 47.9, 8.2], [24.9, 5.6, 50.1, 8.2], [26.9, 5.6, 46.3, 8.2], [25.5, 5.6, 49.1, 7.8], [23.1, 5.6, 54.0, 7.8], [34.9, 5.6, 30.0, 7.8], [34.2, 5.6, 31.6, 8.2], [25.3, 5.6, 49.4, 8.2], [35.3, 5.6, 29.3, 8.2], [30.3, 5.6, 39.3, 8.2], [29.9, 5.6, 40.0, 8.2], [36.9, 5.6, 26.3, 8.2], [30.9, 5.6, 38.1, 8.2], [22.8, 5.6, 54.3, 8.2], [43.3, 5.6, 13.3, 8.0], [22.1, 5.6, 55.7, 8.2], [41.6, 5.5, 16.9, 8.2], [24.0, 5.5, 52.0, 8.2], [27.6, 5.4, 44.7, 8.2], [23.0, 5.5, 53.9, 8.0], [32.4, 5.5, 35.0, 8.2], [24.2, 5.6, 51.7, 8.2], [22.0, 5.6, 56.0, 6.4], [35.7, 5.6, 28.6, 8.2], [23.0, 5.6, 54.1, 7.8], [31.8, 5.6, 36.5, 8.2], [26.1, 5.7, 47.9, 8.2], [22.1, 5.7, 55.8, 7.1], [23.3, 5.7, 53.4, 8.0], [21.9, 5.7, 56.2, 7.3], [29.6, 5.7, 40.9, 8.2], [27.4, 5.5, 45.2, 8.2], [29.9, 5.5, 40.3, 8.2], [23.6, 5.5, 52.8, 8.2], [21.9, 5.5, 56.2, 7.3], [23.2, 5.5, 53.7, 8.2]], "cvl-starting-samples": [[37.1, 5.5, 25.6, 8.2], [33.9, 5.5, 32.0, 8.2], [35.2, 5.5, 29.9, 8.2], [33.5, 5.5, 33.0, 8.2], [22.0, 5.5, 55.8, 7.8], [22.6, 5.5, 55.6, 7.3]] };

/** Tile type => sprite sheet (misc/sprites.json). */
const TILE_SHEETS = {
    Sample: 'cvl-samples',
    ExoticSample: 'cvl-exotic-samples',
    StartingSample: 'cvl-starting-samples',
    Sketch: 'cvl-sketches',
    UpgradedLens: 'cvl-upgraded-lenses',
    BasicLens: 'cvl-basic-lenses',
    Scoring: 'cvl-scoring-tiles',
    TurnOrder: 'cvl-turn-order-tiles',
    GardenReward: 'cvl-garden-reward-tiles',
    Pond: 'cvl-pond-tiles',
};
const CARD_SHEETS = {
    Book: 'cvl-books',
    Voyage: 'cvl-voyages',
    Letter: 'cvl-letters',
};
/** A sprite element: `index` is the 0-based front index; `back` shows that front's back side instead. */
function sprite(sheet, index, opts = {}) {
    const data = SHEETS[sheet];
    const div = document.createElement('div');
    div.classList.add('cvl-sprite');
    if (opts.classes) {
        div.classList.add(...opts.classes.split(' ').filter(c => c));
    }
    if (opts.id) {
        div.id = opts.id;
    }
    if (opts.width) {
        div.style.width = opts.width;
    }
    div.dataset.sheet = sheet;
    const backIndex = data?.backOf?.[index];
    div.dataset.index = `${opts.back && backIndex !== null && backIndex !== undefined ? data.fronts + backIndex : index}`;
    return div;
}
/** Sample tiles: the English name was removed from the art; show it translated in its original box. */
function addSampleName(div, sheet, index, name) {
    const box = NAME_BOXES[sheet]?.[index];
    if (!box || !name) {
        return;
    }
    const label = document.createElement('div');
    label.classList.add('cvl-sample-name', 'bga-autofit');
    label.style.left = `${box[0]}%`;
    label.style.top = `${box[1]}%`;
    label.style.width = `${box[2]}%`;
    label.style.height = `${box[3]}%`;
    label.innerText = _(name);
    div.appendChild(label);
}
/** Tile => sprite (front), with the sample name overlay for sample tiles. */
function tileSprite(tile, playerColourIndex, width) {
    const sheet = TILE_SHEETS[tile.type];
    if (!sheet) {
        return flower(tile, width);
    }
    let index = tile.typeArg - 1;
    if (tile.type === 'BasicLens') {
        // [VERIFY] grid: one row per lens type, one column per player colour (misc/tools/sheets.json)
        index = (tile.typeArg - 1) * 4 + playerColourIndex(tile.owner);
    }
    const div = sprite(sheet, index, { id: `cvl-tile-${tile.id}`, classes: `cvl-tile cvl-tile-${tile.type}`, width });
    div.dataset.typeArg = `${tile.typeArg}`;
    if (tile.type === 'Sample' || tile.type === 'ExoticSample' || tile.type === 'StartingSample') {
        addSampleName(div, sheet, index, tile.name);
        div.title = tile.latin ?? '';
    }
    return div;
}
/**
 * A wooden piece sprite. `colourIndex` = index of the player colour in gameinfos player_colors;
 * -1 = the setup card's dummy colour (marker drawn greyscale).
 */
function pieceSprite(kind, colourIndex, classes = '') {
    const div = sprite(`cvl-piece-${kind}`, Math.max(0, colourIndex), { classes: `cvl-piece cvl-piece-${kind} ${classes}` });
    if (colourIndex < 0) {
        div.classList.add('cvl-dummy');
    }
    return div;
}
/**
 * Flower tiles (rulebook p.3 art, one colour only): sprite 0 = light side, 1 = dark (cultivated) side [VERIFY];
 * the owner's colour is a ring (--player-color) and the bloom count a badge.
 */
function flower(tile, width) {
    const blooms = tile.typeArg + (tile.side ? 1 : 0);
    const div = sprite('cvl-flowers', tile.side ? 1 : 0, { id: `cvl-tile-${tile.id}`, classes: 'cvl-tile cvl-flower', width });
    div.dataset.blooms = `${blooms}`;
    div.dataset.side = `${tile.side}`;
    div.insertAdjacentHTML('beforeend', `<span class="cvl-flower-blooms">${blooms}</span>`);
    return div;
}
function cardSprite(card, width) {
    const sheet = CARD_SHEETS[card.type];
    const div = sprite(sheet, card.typeArg - 1, { id: `cvl-card-${card.id}`, classes: `cvl-card cvl-card-${card.type}`, width });
    div.title = card.title ?? card.follower ?? '';
    return div;
}

// GENERATED by misc/tools/gen-sprite-code.py from misc/slots.json. Do not edit.
/** Slot boxes: [left, top, width, height] in % of the board / player board sprite. */
const SLOTS = { "cvl-board": { "mapSamples": [{ "id": 0, "name": "Borlänge", "box": [27.18, 72.17, 5.44, 18.27] }, { "id": 1, "name": "Jokkmokk", "box": [5.04, 48.09, 5.44, 18.27] }, { "id": 2, "name": "Umeå", "box": [24.84, 18.74, 5.44, 18.27] }, { "id": 3, "name": "Tärnaby", "box": [12.14, 64.19, 5.44, 18.27] }, { "id": 4, "name": "Boden", "box": [17.77, 9.23, 5.44, 18.27] }, { "id": 5, "name": "Gällivare", "box": [4.66, 9.2, 5.44, 18.27] }, { "id": 6, "name": "Uppsala", "box": [32.41, 19.26, 5.44, 18.27] }, { "id": 7, "name": "Åre", "box": [19.49, 72.5, 5.44, 18.27] }], "mapOneTimeRewards": [{ "id": "0-0", "location": "Borlänge", "space": 0, "box": [25.46, 72.87, 0.89, 3.07] }, { "id": "0-1", "location": "Borlänge", "space": 1, "box": [25.46, 76.5, 0.89, 3.07] }, { "id": "0-2", "location": "Borlänge", "space": 2, "box": [25.46, 80.21, 0.97, 3.24] }, { "id": "0-3", "location": "Borlänge", "space": 3, "box": [25.46, 83.9, 0.97, 3.24] }, { "id": "1-0", "location": "Jokkmokk", "space": 0, "box": [3.34, 48.73, 0.97, 3.24] }, { "id": "1-1", "location": "Jokkmokk", "space": 1, "box": [3.34, 52.44, 0.97, 3.24] }, { "id": "1-2", "location": "Jokkmokk", "space": 2, "box": [3.51, 56.45, 0.83, 2.51] }, { "id": "1-3", "location": "Jokkmokk", "space": 3, "box": [3.51, 60.15, 0.83, 2.51] }, { "id": "2-0", "location": "Umeå", "space": 0, "box": [23.11, 18.26, 0.97, 3.95] }, { "id": "2-1", "location": "Umeå", "space": 1, "box": [23.11, 21.94, 0.98, 3.99] }, { "id": "2-2", "location": "Umeå", "space": 2, "box": [23.09, 25.91, 0.97, 3.24] }, { "id": "2-3", "location": "Umeå", "space": 3, "box": [23.09, 29.59, 0.97, 3.24] }, { "id": "3-0", "location": "Tärnaby", "space": 0, "box": [10.48, 65.12, 0.83, 2.78] }, { "id": "3-1", "location": "Tärnaby", "space": 1, "box": [10.48, 68.75, 0.83, 2.78] }, { "id": "3-2", "location": "Tärnaby", "space": 2, "box": [10.42, 72.29, 0.88, 3.02] }, { "id": "3-3", "location": "Tärnaby", "space": 3, "box": [10.42, 75.93, 0.88, 3.02] }, { "id": "4-0", "location": "Boden", "space": 0, "box": [16.12, 9.18, 0.81, 2.72] }, { "id": "4-1", "location": "Boden", "space": 1, "box": [16.12, 12.83, 0.81, 2.72] }, { "id": "4-2", "location": "Boden", "space": 2, "box": [16.04, 16.22, 1.0, 3.36] }, { "id": "4-3", "location": "Boden", "space": 3, "box": [16.04, 19.96, 1.0, 3.36] }, { "id": "5-0", "location": "Gällivare", "space": 0, "box": [2.96, 9.29, 0.81, 2.72] }, { "id": "5-1", "location": "Gällivare", "space": 1, "box": [2.96, 12.79, 0.81, 2.72] }, { "id": "5-2", "location": "Gällivare", "space": 2, "box": [2.8, 15.78, 1.27, 4.26] }, { "id": "5-3", "location": "Gällivare", "space": 3, "box": [2.81, 19.49, 1.23, 4.13] }, { "id": "6-0", "location": "Uppsala", "space": 0, "box": [30.64, 18.89, 1.01, 3.49] }, { "id": "6-1", "location": "Uppsala", "space": 1, "box": [30.64, 22.41, 1.01, 3.49] }, { "id": "6-2", "location": "Uppsala", "space": 2, "box": [30.69, 26.41, 0.89, 3.06] }, { "id": "6-3", "location": "Uppsala", "space": 3, "box": [30.69, 30.04, 0.89, 3.06] }, { "id": "7-0", "location": "Åre", "space": 0, "box": [17.78, 73.08, 1.0, 3.36] }, { "id": "7-1", "location": "Åre", "space": 1, "box": [17.78, 76.74, 1.0, 3.36] }, { "id": "7-2", "location": "Åre", "space": 2, "box": [17.89, 81.01, 0.77, 2.34] }, { "id": "7-3", "location": "Åre", "space": 3, "box": [17.89, 84.64, 0.77, 2.34] }], "mapPathCosts": [{ "id": 0, "cost": 3, "between": null, "box": [12.72, 29.7, 1.11, 3.85] }, { "id": 1, "cost": 2, "between": null, "box": [18.11, 35.03, 1.11, 3.85] }, { "id": 2, "cost": 2, "between": null, "box": [24.32, 64.23, 1.11, 3.85] }, { "id": 3, "cost": 1, "between": null, "box": [18.61, 42.01, 1.11, 3.85] }, { "id": 4, "cost": 2, "between": null, "box": [16.45, 57.45, 1.11, 3.85] }, { "id": 5, "cost": 1, "between": null, "box": [22.14, 44.57, 1.11, 3.85] }, { "id": 6, "cost": 1, "between": null, "box": [22.17, 57.01, 1.11, 3.85] }, { "id": 7, "cost": 1, "between": null, "box": [15.54, 44.25, 1.11, 3.85] }, { "id": 8, "cost": 1, "between": null, "box": [10.3, 40.08, 1.11, 3.85] }, { "id": 9, "cost": 3, "between": null, "box": [10.31, 48.68, 1.11, 3.85] }], "sketchDecks": [{ "id": 0, "box": [29.66, 10.1, 1.27, 4.28] }, { "id": 1, "box": [32.39, 10.1, 1.27, 4.28] }, { "id": 2, "box": [35.12, 10.1, 1.27, 4.28] }], "mapSketchSpaces": [{ "id": 0, "box": [36.0, 10, 2.2893027203321625, 7.6855155299555475] }, { "id": 1, "box": [36.0, 30, 2.2893027203321625, 7.6855155299555475] }, { "id": 2, "box": [36.0, 50, 2.2893027203321625, 7.6855155299555475] }, { "id": 3, "box": [36.0, 70, 2.2893027203321625, 7.6855155299555475] }], "ponds": [{ "id": 0, "box": [60.87, 27.0, 2.1, 7.06] }, { "id": 1, "box": [60.87, 46.71, 2.1, 7.06] }, { "id": 2, "box": [60.87, 66.25, 2.1, 7.06] }], "pondSketches": [{ "id": 0, "box": [60.87, 34.56, 2.29, 7.69] }, { "id": 1, "box": [60.87, 54.27, 2.29, 7.69] }, { "id": 2, "box": [60.87, 73.81, 2.29, 7.69] }], "garden": [{ "id": 0, "row": 0, "bed": null, "reward": null, "box": [42.6, 16.3, 2.4, 7.6] }, { "id": 1, "row": 0, "bed": null, "reward": null, "box": [45.6, 16.3, 2.4, 7.6] }, { "id": 2, "row": 0, "bed": null, "reward": null, "box": [48.8, 16.3, 2.4, 7.6] }, { "id": 3, "row": 0, "bed": null, "reward": null, "box": [51.6, 16.3, 2.4, 7.6] }, { "id": 4, "row": 0, "bed": null, "reward": null, "box": [54.7, 16.3, 2.4, 7.6] }, { "id": 5, "row": 0, "bed": null, "reward": null, "box": [57.5, 16.3, 2.4, 7.6] }, { "id": 6, "row": 0, "bed": null, "reward": null, "box": [42.6, 26.2, 2.4, 7.6] }, { "id": 7, "row": 0, "bed": null, "reward": null, "box": [45.6, 26.2, 2.4, 7.6] }, { "id": 8, "row": 0, "bed": null, "reward": null, "box": [48.8, 26.2, 2.4, 7.6] }, { "id": 9, "row": 0, "bed": null, "reward": null, "box": [51.6, 26.2, 2.4, 7.6] }, { "id": 10, "row": 0, "bed": null, "reward": null, "box": [54.7, 26.2, 2.4, 7.6] }, { "id": 11, "row": 0, "bed": null, "reward": null, "box": [57.5, 26.2, 2.4, 7.6] }, { "id": 12, "row": 1, "bed": null, "reward": null, "box": [42.6, 36.6, 2.4, 7.6] }, { "id": 13, "row": 1, "bed": null, "reward": null, "box": [45.6, 36.6, 2.4, 7.6] }, { "id": 14, "row": 1, "bed": null, "reward": null, "box": [48.8, 36.6, 2.4, 7.6] }, { "id": 15, "row": 1, "bed": null, "reward": null, "box": [51.6, 36.6, 2.4, 7.6] }, { "id": 16, "row": 1, "bed": null, "reward": null, "box": [54.7, 36.6, 2.4, 7.6] }, { "id": 17, "row": 1, "bed": null, "reward": null, "box": [57.5, 36.6, 2.4, 7.6] }, { "id": 18, "row": 1, "bed": null, "reward": null, "box": [42.6, 46.3, 2.4, 7.6] }, { "id": 19, "row": 1, "bed": null, "reward": null, "box": [45.6, 46.3, 2.4, 7.6] }, { "id": 20, "row": 1, "bed": null, "reward": null, "box": [48.8, 46.3, 2.4, 7.6] }, { "id": 21, "row": 1, "bed": null, "reward": null, "box": [51.6, 46.3, 2.4, 7.6] }, { "id": 22, "row": 1, "bed": null, "reward": null, "box": [54.7, 46.3, 2.4, 7.6] }, { "id": 23, "row": 1, "bed": null, "reward": null, "box": [57.5, 46.3, 2.4, 7.6] }, { "id": 24, "row": 2, "bed": null, "reward": null, "box": [42.6, 56.5, 2.4, 7.6] }, { "id": 25, "row": 2, "bed": null, "reward": null, "box": [45.6, 56.5, 2.4, 7.6] }, { "id": 26, "row": 2, "bed": null, "reward": null, "box": [48.8, 56.5, 2.4, 7.6] }, { "id": 27, "row": 2, "bed": null, "reward": null, "box": [51.6, 56.5, 2.4, 7.6] }, { "id": 28, "row": 2, "bed": null, "reward": null, "box": [54.7, 56.5, 2.4, 7.6] }, { "id": 29, "row": 2, "bed": null, "reward": null, "box": [57.5, 56.5, 2.4, 7.6] }, { "id": 30, "row": 2, "bed": null, "reward": null, "box": [42.6, 65.6, 2.4, 7.6] }, { "id": 31, "row": 2, "bed": null, "reward": null, "box": [45.6, 65.6, 2.4, 7.6] }, { "id": 32, "row": 2, "bed": null, "reward": null, "box": [48.8, 65.6, 2.4, 7.6] }, { "id": 33, "row": 2, "bed": null, "reward": null, "box": [51.6, 65.6, 2.4, 7.6] }, { "id": 34, "row": 2, "bed": null, "reward": null, "box": [54.7, 65.6, 2.4, 7.6] }, { "id": 35, "row": 2, "bed": null, "reward": null, "box": [57.5, 65.6, 2.4, 7.6] }], "gardenRewardTiles": [{ "id": "T", "shape": "T", "box": [38.2, 14, 3.039893776178773, 16.25297546498796] }, { "id": "square", "shape": "square", "box": [38.2, 35, 3.039893776178773, 16.25297546498796] }, { "id": "L", "shape": "L", "box": [38.2, 56, 3.039893776178773, 16.25297546498796] }], "universityTracks": [{ "id": 0, "track": "green", "spaces": [[64.0, 8.23, 1.3, 4.3], [66.8, 8.23, 1.3, 4.3], [69.6, 8.23, 1.3, 4.3], [72.4, 8.23, 1.3, 4.3], [75.2, 8.23, 1.3, 4.3], [78.0, 8.23, 1.3, 4.3], [80.8, 8.23, 1.3, 4.3], [83.6, 8.23, 1.3, 4.3], [86.4, 8.23, 1.3, 4.3]], "multipliers": { "1x": 68.2, "2x": 76.6, "3x": 85.0, "4x": 89.3 }, "scoringTile": [90.2, 6.43, 2.664598248255468, 8.945436108636784] }, { "id": 1, "track": "orange", "spaces": [[64.0, 25.74, 1.3, 4.3], [66.8, 25.74, 1.3, 4.3], [69.6, 25.74, 1.3, 4.3], [72.4, 25.74, 1.3, 4.3], [75.2, 25.74, 1.3, 4.3], [78.0, 25.74, 1.3, 4.3], [80.8, 25.74, 1.3, 4.3], [83.6, 25.74, 1.3, 4.3], [86.4, 25.74, 1.3, 4.3]], "multipliers": { "1x": 68.2, "2x": 76.6, "3x": 85.0, "4x": 89.3 }, "scoringTile": [90.2, 23.94, 2.664598248255468, 8.945436108636784] }, { "id": 2, "track": "purple", "spaces": [[64.0, 43.13, 1.3, 4.3], [66.8, 43.13, 1.3, 4.3], [69.6, 43.13, 1.3, 4.3], [72.4, 43.13, 1.3, 4.3], [75.2, 43.13, 1.3, 4.3], [78.0, 43.13, 1.3, 4.3], [80.8, 43.13, 1.3, 4.3], [83.6, 43.13, 1.3, 4.3], [86.4, 43.13, 1.3, 4.3]], "multipliers": { "1x": 68.2, "2x": 76.6, "3x": 85.0, "4x": 89.3 }, "scoringTile": [90.2, 41.33, 2.664598248255468, 8.945436108636784] }], "achievements": [{ "id": 0, "tile": [91.0, 38.39, 2.664598248255468, 8.945436108636784], "claims": [{ "points": 6, "box": [94.33, 40.89, 0.92, 3.07] }, { "points": 3, "box": [95.31, 40.89, 0.92, 3.07] }, { "points": 1, "box": [96.29, 40.89, 0.92, 3.07] }] }, { "id": 1, "tile": [91.0, 53.77, 2.664598248255468, 8.945436108636784], "claims": [{ "points": 6, "box": [94.33, 56.27, 0.92, 3.07] }, { "points": 3, "box": [95.31, 56.27, 0.92, 3.07] }, { "points": 1, "box": [96.29, 56.27, 0.92, 3.07] }] }, { "id": 2, "tile": [91.0, 69.03, 2.664598248255468, 8.945436108636784], "claims": [{ "points": 6, "box": [94.33, 71.53, 0.92, 3.07] }, { "points": 3, "box": [95.31, 71.53, 0.92, 3.07] }, { "points": 1, "box": [96.29, 71.53, 0.92, 3.07] }] }, { "id": 3, "tile": [91.0, 84.46, 2.664598248255468, 8.945436108636784], "claims": [{ "points": 6, "box": [94.33, 86.96, 0.92, 3.07] }, { "points": 3, "box": [95.31, 86.96, 0.92, 3.07] }, { "points": 1, "box": [96.29, 86.96, 0.92, 3.07] }] }], "turnOrderSpaces": [{ "id": 0, "box": [42.83, 75.0, 0.83, 2.77] }, { "id": 1, "box": [44.23, 75.0, 0.83, 2.77] }, { "id": 2, "box": [45.73, 75.0, 0.83, 2.77] }, { "id": 3, "box": [47.24, 75.0, 0.83, 2.77] }], "turnOrderTile": [{ "id": 0, "box": [42.5, 78.0, 6.117317105149877, 6.42559495127431] }], "lensDisplay": [{ "id": 0, "box": [51.0, 80.0, 2.664598248255468, 8.945436108636784] }, { "id": 1, "box": [54.0, 80.0, 2.664598248255468, 8.945436108636784] }, { "id": 2, "box": [57.0, 80.0, 2.664598248255468, 8.945436108636784] }, { "id": 3, "box": [60.0, 80.0, 2.664598248255468, 8.945436108636784] }], "letterDisplay": [{ "id": 0, "arch": [67.36, 71.66, 1.13, 3.02], "box": [64.56, 78.0, 6.72, 14.62] }, { "id": 1, "arch": [73.95, 71.82, 1.13, 3.02], "box": [71.15, 78.0, 6.72, 14.62] }, { "id": 2, "arch": [81.36, 71.92, 1.13, 3.02], "box": [78.56, 78.0, 6.72, 14.62] }], "exoticDisplay": [{ "id": 0, "box": [2.5, 0, 0, 0] }, { "id": 1, "box": [2.5, 0, 0, 0] }, { "id": 2, "box": [2.5, 0, 0, 0] }, { "id": 3, "box": [2.5, 0, 0, 0] }], "scoreTrack": [{ "id": 0, "box": [0.85, 2.31, 0.9, 3.02] }, { "id": 1, "box": [3.38, 2.31, 0.9, 3.02] }, { "id": 2, "box": [5.81, 2.31, 0.9, 3.02] }, { "id": 3, "box": [8.25, 2.31, 0.9, 3.02] }, { "id": 4, "box": [10.68, 2.31, 0.9, 3.02] }, { "id": 5, "box": [13.15, 2.31, 0.9, 3.02] }, { "id": 6, "box": [15.55, 2.31, 0.9, 3.02] }, { "id": 7, "box": [17.99, 2.31, 0.9, 3.02] }, { "id": 8, "box": [20.42, 2.31, 0.9, 3.02] }, { "id": 9, "box": [22.86, 2.31, 0.9, 3.02] }, { "id": 10, "box": [25.2, 2.31, 0.9, 3.02] }, { "id": 11, "box": [27.58, 2.31, 0.9, 3.02] }, { "id": 12, "box": [30.01, 2.31, 0.9, 3.02] }, { "id": 13, "box": [32.44, 2.31, 0.9, 3.02] }, { "id": 14, "box": [34.88, 2.31, 0.9, 3.02] }, { "id": 15, "box": [37.35, 2.31, 0.9, 3.02] }, { "id": 16, "box": [39.75, 2.31, 0.9, 3.02] }, { "id": 17, "box": [42.19, 2.31, 0.9, 3.02] }, { "id": 18, "box": [44.62, 2.31, 0.9, 3.02] }, { "id": 19, "box": [47.06, 2.31, 0.9, 3.02] }, { "id": 20, "box": [49.51, 2.31, 0.9, 3.02] }, { "id": 21, "box": [51.93, 2.31, 0.9, 3.02] }, { "id": 22, "box": [54.36, 2.31, 0.9, 3.02] }, { "id": 23, "box": [56.79, 2.31, 0.9, 3.02] }, { "id": 24, "box": [59.22, 2.31, 0.9, 3.02] }, { "id": 25, "box": [61.66, 2.31, 0.9, 3.02] }, { "id": 26, "box": [64.1, 2.31, 0.9, 3.02] }, { "id": 27, "box": [66.53, 2.31, 0.9, 3.02] }, { "id": 28, "box": [68.97, 2.31, 0.9, 3.02] }, { "id": 29, "box": [71.4, 2.31, 0.9, 3.02] }, { "id": 30, "box": [73.89, 2.31, 0.9, 3.02] }, { "id": 31, "box": [76.28, 2.31, 0.9, 3.02] }, { "id": 32, "box": [78.71, 2.31, 0.9, 3.02] }, { "id": 33, "box": [81.15, 2.31, 0.9, 3.02] }, { "id": 34, "box": [83.58, 2.31, 0.9, 3.02] }, { "id": 35, "box": [86.07, 2.31, 0.9, 3.02] }, { "id": 36, "box": [88.45, 2.31, 0.9, 3.02] }, { "id": 37, "box": [90.89, 2.31, 0.9, 3.02] }, { "id": 38, "box": [93.32, 2.31, 0.9, 3.02] }, { "id": 39, "box": [95.76, 2.31, 0.9, 3.02] }, { "id": 40, "box": [98.27, 2.31, 0.9, 3.02] }, { "id": 41, "box": [98.27, 11.0, 0.9, 3.02] }, { "id": 42, "box": [98.27, 20.36, 0.9, 3.02] }, { "id": 43, "box": [98.27, 29.72, 0.9, 3.02] }, { "id": 44, "box": [98.26, 39.09, 0.9, 3.02] }, { "id": 45, "box": [98.27, 47.8, 0.9, 3.02] }, { "id": 46, "box": [98.27, 57.82, 0.9, 3.02] }, { "id": 47, "box": [98.27, 67.18, 0.9, 3.02] }, { "id": 48, "box": [98.27, 76.54, 0.9, 3.02] }, { "id": 49, "box": [98.27, 85.91, 0.9, 3.02] }, { "id": 50, "box": [98.3, 94.83, 0.9, 3.02] }, { "id": 51, "box": [95.76, 94.57, 0.9, 3.02] }, { "id": 52, "box": [93.32, 94.57, 0.9, 3.02] }, { "id": 53, "box": [90.89, 94.57, 0.9, 3.02] }, { "id": 54, "box": [88.45, 94.57, 0.9, 3.02] }, { "id": 55, "box": [86.07, 94.83, 0.9, 3.02] }, { "id": 56, "box": [83.58, 94.57, 0.9, 3.02] }, { "id": 57, "box": [81.15, 94.57, 0.9, 3.02] }, { "id": 58, "box": [78.71, 94.57, 0.9, 3.02] }, { "id": 59, "box": [76.27, 94.57, 0.9, 3.02] }, { "id": 60, "box": [73.83, 94.83, 0.9, 3.02] }, { "id": 61, "box": [71.41, 94.57, 0.9, 3.02] }, { "id": 62, "box": [68.97, 94.57, 0.9, 3.02] }, { "id": 63, "box": [66.53, 94.57, 0.9, 3.02] }, { "id": 64, "box": [64.09, 94.57, 0.9, 3.02] }, { "id": 65, "box": [61.66, 94.83, 0.9, 3.02] }, { "id": 66, "box": [59.22, 94.57, 0.9, 3.02] }, { "id": 67, "box": [56.79, 94.57, 0.9, 3.02] }, { "id": 68, "box": [54.35, 94.57, 0.9, 3.02] }, { "id": 69, "box": [51.92, 94.57, 0.9, 3.02] }, { "id": 70, "box": [49.52, 94.83, 0.9, 3.02] }, { "id": 71, "box": [47.06, 94.57, 0.9, 3.02] }, { "id": 72, "box": [44.62, 94.57, 0.9, 3.02] }, { "id": 73, "box": [42.18, 94.57, 0.9, 3.02] }, { "id": 74, "box": [39.74, 94.57, 0.9, 3.02] }, { "id": 75, "box": [37.34, 94.83, 0.9, 3.02] }, { "id": 76, "box": [34.88, 94.57, 0.9, 3.02] }, { "id": 77, "box": [32.44, 94.57, 0.9, 3.02] }, { "id": 78, "box": [30.0, 94.57, 0.9, 3.02] }, { "id": 79, "box": [27.57, 94.57, 0.9, 3.02] }, { "id": 80, "box": [25.18, 94.83, 0.9, 3.02] }, { "id": 81, "box": [22.7, 94.57, 0.9, 3.02] }, { "id": 82, "box": [20.26, 94.57, 0.9, 3.02] }, { "id": 83, "box": [17.82, 94.57, 0.9, 3.02] }, { "id": 84, "box": [15.38, 94.57, 0.9, 3.02] }, { "id": 85, "box": [13.01, 94.83, 0.9, 3.02] }, { "id": 86, "box": [10.52, 94.57, 0.9, 3.02] }, { "id": 87, "box": [8.08, 94.57, 0.9, 3.02] }, { "id": 88, "box": [5.64, 94.57, 0.9, 3.02] }, { "id": 89, "box": [3.21, 94.57, 0.9, 3.02] }, { "id": 90, "box": [0.68, 94.83, 0.9, 3.02] }, { "id": 91, "box": [0.74, 85.91, 0.9, 3.02] }, { "id": 92, "box": [0.74, 76.54, 0.9, 3.02] }, { "id": 93, "box": [0.74, 67.18, 0.9, 3.02] }, { "id": 94, "box": [0.73, 57.82, 0.9, 3.02] }, { "id": 95, "box": [0.69, 47.84, 0.9, 3.02] }, { "id": 96, "box": [0.74, 39.09, 0.9, 3.02] }, { "id": 97, "box": [0.74, 29.72, 0.9, 3.02] }, { "id": 98, "box": [0.74, 20.36, 0.9, 3.02] }, { "id": 99, "box": [0.74, 11.0, 0.9, 3.02] }] }, "cvl-player-board": { "instruments": [{ "id": "glasses", "box": [2.83, 48.2, 7.72, 17.48] }, { "id": "magnifier", "box": [13.97, 35.23, 7.72, 17.47] }, { "id": "microscope", "box": [31.69, 25.79, 7.72, 17.47] }, { "id": "crate", "box": [40.53, 54.93, 8.5, 16.51] }], "librarySpaces": [{ "id": "0,0", "box": [56.84, 10.88, 15.94, 27.9] }, { "id": "0,1", "box": [56.84, 39.49, 15.94, 27.9] }, { "id": "1,0", "box": [76.33, 10.88, 15.94, 27.9] }, { "id": "1,1", "box": [76.33, 39.49, 15.94, 27.9] }], "researcherNodes": [{ "id": "0,0", "box": [52.4, 2.06, 3.42, 5.47] }, { "id": "1,0", "box": [73.31, 2.06, 3.42, 5.47] }, { "id": "2,0", "box": [95.12, 2.06, 3.42, 5.47] }, { "id": "0,1", "box": [52.4, 36.5, 3.42, 5.47] }, { "id": "1,1", "box": [73.31, 36.5, 3.42, 5.47] }, { "id": "2,1", "box": [95.12, 36.5, 3.42, 5.47] }, { "id": "0,2", "box": [52.4, 71.71, 3.42, 5.47] }, { "id": "1,2", "box": [73.31, 71.71, 3.42, 5.47] }, { "id": "2,2", "box": [95.12, 71.71, 3.42, 5.47] }], "notebook": [{ "id": "anatomy", "markers": [[58.28, 79.63, 2.82, 4.51], [62.71, 79.63, 2.82, 4.51]] }, { "id": "structure", "markers": [[73.39, 79.63, 2.82, 4.51], [77.81, 79.63, 2.82, 4.51]] }, { "id": "morphology", "markers": [[88.58, 79.63, 2.82, 4.51], [93.01, 79.63, 2.82, 4.51]] }, { "id": "behavior", "markers": [[58.28, 86.2, 2.82, 4.51], [62.71, 86.2, 2.82, 4.51]] }, { "id": "growth", "markers": [[73.39, 86.2, 2.82, 4.51], [77.81, 86.2, 2.82, 4.51]] }, { "id": "development", "markers": [[88.58, 86.2, 2.82, 4.51], [93.01, 86.2, 2.82, 4.51]] }, { "id": "environment", "markers": [[58.28, 92.7, 2.82, 4.51], [62.71, 92.7, 2.82, 4.51]] }, { "id": "soil", "markers": [[73.39, 92.7, 2.82, 4.51], [77.81, 92.7, 2.82, 4.51]] }, { "id": "nutrition", "markers": [[88.58, 92.7, 2.82, 4.51], [93.01, 92.7, 2.82, 4.51]] }], "lensSlots": [{ "id": 0, "box": [2.5, 83.0, 7.8, 12.5] }, { "id": 1, "box": [10.4, 83.0, 7.8, 12.5] }, { "id": 2, "box": [18.3, 83.0, 7.8, 12.5] }, { "id": 3, "box": [26.200000000000003, 83.0, 7.8, 12.5] }, { "id": 4, "box": [34.1, 83.0, 7.8, 12.5] }, { "id": 5, "box": [42.0, 83.0, 7.8, 12.5] }] } };

/** gameinfos.jsonc player_colors (yellow, red, blue, purple, rulebook p.3 order) = column of the colour in cvl-pieces. [VERIFY] column order of cvl-basic-lenses. */
const PLAYER_COLOURS = ['eba30d', 'e62a28', '23b5cc', '6a2381'];
/** Colour of the setup card's dummy markers / flowers (2-3 players): an unused grey. */
const DUMMY_COLOUR = '9e9e9e';
class Table {
    constructor(game) {
        this.game = game;
        this.colourIndex = (playerId) => Math.max(0, PLAYER_COLOURS.indexOf(this.data.players[playerId]?.color));
        document.getElementById('cvl-game').insertAdjacentHTML('beforeend', `
            <div id="cvl-table">
                <div id="cvl-board-area">
                    <div id="cvl-board" class="cvl-sprite cvl-slot-host" data-sheet="cvl-board" data-index="0"></div>
                </div>
                <div id="cvl-displays"></div>
                <div id="cvl-player-areas"></div>
            </div>
        `);
        this.render();
    }
    get data() {
        return this.game.gamedatas;
    }
    /** Piece colour column; player id 0 = the setup card's dummy colour (-1). */
    pieceColour(playerId) {
        return playerId ? this.colourIndex(playerId) : -1;
    }
    colourOf(playerId) {
        return playerId ? `#${this.data.players[playerId]?.color ?? DUMMY_COLOUR}` : `#${DUMMY_COLOUR}`;
    }
    tilesIn(location, locationArg) {
        return this.data.tiles
            .filter(t => t.location === location && (locationArg === undefined || t.locationArg === locationArg))
            .sort((a, b) => (Number(a.locationArg) - Number(b.locationArg)) || a.order - b.order);
    }
    cardsIn(location, locationArg) {
        return this.data.cards
            .filter(c => c.location === location && (locationArg === undefined || c.locationArg === locationArg))
            .sort((a, b) => (Number(a.locationArg) - Number(b.locationArg)) || a.order - b.order);
    }
    /** The slot boxes of a group, or null when the group has no usable position (falls back to a row). */
    slots(sheet, group) {
        const slots = SLOTS[sheet]?.[group];
        return slots?.length && slots.every(s => !s.box || s.box[2] > 0) ? slots : null;
    }
    /** An absolutely positioned slot element (% of the host) holding `content`. */
    place(host, box, content, classes) {
        const slot = document.createElement('div');
        slot.classList.add('cvl-slot', ...classes.split(' '));
        slot.style.left = `${box[0]}%`;
        slot.style.top = `${box[1]}%`;
        slot.style.width = `${box[2]}%`;
        slot.style.height = `${box[3]}%`;
        if (content) {
            content.style.width = '100%';
            slot.appendChild(content);
        }
        host.appendChild(slot);
        return slot;
    }
    /** Fill a group's slots (by index) with items, or show the items in a labelled row if the group has no positions. */
    board(group, label, items, render, slotOf = (_, i) => i, deck) {
        const slots = this.slots('cvl-board', group);
        const host = document.getElementById('cvl-board');
        if (slots) {
            items.forEach((item, i) => {
                const slot = slots[slotOf(item, i)];
                if (slot) {
                    this.place(host, slot.box, render(item), `cvl-slot-${group}`);
                }
            });
        }
        else {
            this.row(document.getElementById('cvl-displays'), `cvl-${group}`, label, items.map(render), deck ? this.data.decks[deck] : undefined);
        }
    }
    row(parent, id, label, items, deckCount) {
        const row = document.createElement('div');
        row.id = id;
        row.classList.add('cvl-row');
        row.innerHTML = `<div class="cvl-row-label">${label}${deckCount !== undefined ? ` <span class="cvl-deck-count">(${deckCount})</span>` : ''}</div><div class="cvl-row-items"></div>`;
        row.querySelector('.cvl-row-items').append(...items);
        parent.appendChild(row);
    }
    render() {
        this.renderBoard();
        for (const playerId of this.data.turnOrder) {
            this.renderPlayer(Number(playerId));
        }
    }
    renderBoard() {
        const t = (tile) => tileSprite(tile, this.colourIndex);
        const c = (card) => cardSprite(card);
        const arg = (x) => Number(x.locationArg);
        this.board('mapSamples', _('Map'), this.tilesIn('map'), t, arg);
        this.board('mapSketchSpaces', _('Sketches (map)'), this.tilesIn('sketchSpace'), t, arg, 'sketchDeck');
        this.board('ponds', _('Ponds'), this.tilesIn('pond'), t, arg);
        this.board('pondSketches', _('Pond sketches'), this.tilesIn('pondSketch'), t, arg);
        this.board('exoticDisplay', _('Exotic samples'), this.tilesIn('exoticDisplay'), t, arg, 'exoticDeck');
        this.board('lensDisplay', _('Upgraded lenses'), this.tilesIn('lensDisplay'), t, arg, 'lensSupply');
        this.board('letterDisplay', _('Letters'), this.cardsIn('letterDisplay'), c, arg, 'letterDeck');
        const shapes = ['T', 'square', 'L'];
        this.board('gardenRewardTiles', _('Garden rewards'), this.tilesIn('gardenReward'), t, x => shapes.indexOf(x.locationArg ?? ''));
        // scoring tiles: golden side at the end of each university track, red side on the achievement bar
        const tracks = this.slots('cvl-board', 'universityTracks');
        const achievements = this.slots('cvl-board', 'achievements');
        const host = document.getElementById('cvl-board');
        for (const tile of this.tilesIn('university')) {
            const box = tracks?.[arg(tile)]?.scoringTile;
            box ? this.place(host, box, t(tile), 'cvl-slot-scoring') : null;
        }
        for (const tile of this.tilesIn('achievement')) {
            const div = t(tile);
            div.dataset.index = `${Number(div.dataset.index) + 7}`; // [VERIFY] red side = back sprite of the scoring tile
            const box = achievements?.[arg(tile)]?.tile;
            box ? this.place(host, box, div, 'cvl-slot-achievement') : null;
        }
        // garden flowers (setup card dummies at 2-3 players; players' flowers later)
        const garden = this.slots('cvl-board', 'garden');
        for (const tile of this.tilesIn('garden')) {
            const div = t(tile);
            div.style.setProperty('--player-color', this.colourOf(tile.owner ?? 0));
            if (!tile.owner) {
                div.classList.add('cvl-dummy');
            }
            garden?.[arg(tile)] && this.place(host, garden[arg(tile)].box, div, 'cvl-slot-garden');
        }
        // one-time reward spaces taken (setup card markers)
        const rewardSlots = this.slots('cvl-board', 'mapOneTimeRewards') ?? [];
        for (const [location, spaces] of Object.entries(this.data.oneTimeRewards ?? {})) {
            for (const [space, playerId] of Object.entries(spaces)) {
                const slot = rewardSlots.find(s => s.location === location && `${s.space}` === space);
                slot && this.place(host, slot.box, this.marker(playerId), 'cvl-slot-marker');
            }
        }
        // turn order: markers on the spaces above the top tile
        const toSlots = this.slots('cvl-board', 'turnOrderSpaces') ?? [];
        for (const [playerId, space] of Object.entries(this.data.turnOrderSpaces ?? {})) {
            toSlots[space] && this.place(host, toSlots[space].box, this.marker(Number(playerId)), 'cvl-slot-marker');
        }
        const toTile = this.slots('cvl-board', 'turnOrderTile')?.[0];
        if (toTile && this.data.decks['turnOrderStack'] > 0) {
            this.place(host, toTile.box, sprite('cvl-turn-order-tiles', 0, { back: true }), 'cvl-slot-turn-order');
        }
        // explorers in Lund: next to the map's start (rightmost location); [VERIFY] Lund position
        const explorers = document.createElement('div');
        explorers.classList.add('cvl-explorers');
        for (const playerId of this.data.turnOrder) {
            explorers.appendChild(this.piece(Number(playerId), 'explorer'));
        }
        this.place(host, [36.5, 52, 3, 6], explorers, 'cvl-slot-lund');
        // score tokens on the points track (score 0 at the start)
        const scoreSlots = this.slots('cvl-board', 'scoreTrack') ?? [];
        const byScore = {};
        for (const playerId of this.data.turnOrder) {
            const score = Number(this.data.players[playerId]?.score ?? 0) % 100;
            (byScore[score] ?? (byScore[score] = [])).push(Number(playerId));
        }
        for (const [score, players] of Object.entries(byScore)) {
            const slot = scoreSlots.find(s => s.id === Number(score));
            slot && this.stack(host, slot.box, players.map(p => this.piece(p, 'score')), 'cvl-slot-score');
        }
        // speech tokens on the university tracks (lecture_<track> = space index, 0 = leftmost)
        const trackNames = ['green', 'orange', 'purple'];
        (this.slots('cvl-board', 'universityTracks') ?? []).forEach((track, t) => {
            const bySpace = {};
            for (const playerId of this.data.turnOrder) {
                const pos = Number(this.data.players[playerId]?.[`lecture_${trackNames[t]}`] ?? 0);
                (bySpace[pos] ?? (bySpace[pos] = [])).push(Number(playerId));
            }
            for (const [pos, players] of Object.entries(bySpace)) {
                const box = track.spaces?.[Number(pos)];
                box && this.stack(host, box, players.map(p => this.piece(p, 'speech')), 'cvl-slot-speech');
            }
        });
        // remaining displays (no board slots in the estimates)
        const d = document.getElementById('cvl-displays');
        this.row(d, 'cvl-voyage-display', _('Voyage cards'), this.cardsIn('voyageDisplay').map(c), this.data.decks['voyageDeck']);
        this.row(d, 'cvl-book-display', _('Books'), this.cardsIn('bookDisplay').map(c), this.data.decks['bookDeck']);
        d.insertAdjacentHTML('beforeend', `<div class="cvl-row"><div class="cvl-row-label">${_('Round')} ${this.data.round} / 5</div></div>`);
    }
    /** Player marker (wooden disc); player id 0 = setup card dummy. */
    marker(playerId) {
        return this.piece(playerId, 'marker');
    }
    piece(playerId, kind) {
        return pieceSprite(kind, this.pieceColour(playerId));
    }
    /** Several pieces sharing one slot (e.g. score tokens on the same space), slightly offset. */
    stack(host, box, pieces, classes) {
        pieces.forEach((piece, i) => {
            const slot = this.place(host, [box[0] + i * box[2] * 0.25, box[1] - i * box[3] * 0.2, box[2], box[3]], piece, classes);
            slot.style.zIndex = `${10 + i}`;
        });
    }
    renderPlayer(playerId) {
        const player = this.data.players[playerId];
        const pid = `${playerId}`;
        const area = document.createElement('div');
        area.id = `cvl-player-area-${playerId}`;
        area.classList.add('cvl-player-area');
        area.style.setProperty('--player-color', `#${player.color}`);
        area.innerHTML = `
            <div class="cvl-player-name"></div>
            <div class="cvl-player-columns">
                <div class="cvl-character-column"></div>
                <div class="cvl-player-board-column">
                    <div id="cvl-player-board-${playerId}" class="cvl-player-board cvl-sprite cvl-slot-host" data-sheet="cvl-player-board-a" data-index="0"></div>
                </div>
                <div class="cvl-player-side"></div>
            </div>`;
        area.querySelector('.cvl-player-name').innerText = player.name;
        document.getElementById('cvl-player-areas').appendChild(area);
        // character board: base side (rulebook p.5 step 2); [VERIFY] which sprite is which character / side
        area.querySelector('.cvl-character-column').appendChild(sprite('cvl-character-boards', this.colourIndex(playerId), { back: true, classes: 'cvl-character-board' }));
        const board = area.querySelector('.cvl-player-board');
        const t = (tile) => tileSprite(tile, this.colourIndex);
        const slots = (group) => SLOTS['cvl-player-board']?.[group] ?? [];
        // work table: lenses on instruments / crate, available lenses in the slots at the bottom
        for (const tile of this.tilesIn('workTable', pid)) {
            const slot = slots('instruments').find(s => s.id === tile.position);
            slot && this.place(board, slot.box, t(tile), 'cvl-slot-lens');
        }
        this.tilesIn('lensPool', pid).forEach((tile, i) => {
            const slot = slots('lensSlots')[i];
            slot && this.place(board, slot.box, t(tile), 'cvl-slot-lens');
        });
        // library: samples on their space, researcher on its globe
        for (const tile of this.tilesIn('library', pid)) {
            const slot = slots('librarySpaces').find(s => s.id === tile.position);
            slot && this.place(board, slot.box, t(tile), 'cvl-slot-sample');
        }
        const researcher = slots('researcherNodes').find(s => s.id === this.data.pieces[pid]?.researcher);
        researcher && this.place(board, researcher.box, this.piece(playerId, 'researcher'), 'cvl-slot-piece');
        // notebook: knowledge markers
        for (const k of slots('notebook')) {
            const count = Number(player[`knowledge_${k.id}`] ?? 0);
            k.markers.slice(0, count).forEach((box) => this.place(board, box, this.marker(playerId), 'cvl-slot-marker'));
        }
        // turn order token on the microscope (p.5 step 6) while no lens covers it
        const microscope = slots('instruments').find(s => s.id === 'microscope');
        if (microscope && !this.tilesIn('workTable', pid).some(t => t.position === 'microscope')) {
            this.place(board, microscope.box, this.piece(playerId, 'turn-order'), 'cvl-slot-turn-order-token');
        }
        const side = area.querySelector('.cvl-player-side');
        this.row(side, `cvl-books-${playerId}`, _('Unwritten books'), this.cardsIn('unwrittenBooks', pid).map(c => cardSprite(c)));
        // voyage cards with the ship on its harbour (route positions follow in P5)
        this.row(side, `cvl-voyages-${playerId}`, _('Voyage cards'), this.cardsIn('voyages', pid).map(card => {
            const div = cardSprite(card);
            if (this.data.pieces[pid]?.ships?.[`${card.id}`] !== undefined) {
                const ship = this.piece(playerId, 'ship');
                ship.classList.add('cvl-ship-on-card');
                div.appendChild(ship);
            }
            return div;
        }));
        // pieces not yet on the table: remaining ships, player marker supply
        const shipsUsed = Object.keys(this.data.pieces[pid]?.ships ?? {}).length;
        this.row(side, `cvl-supply-${playerId}`, _('Supply'), [
            ...Array.from({ length: Math.max(0, 5 - shipsUsed) }, () => this.piece(playerId, 'ship')),
            this.piece(playerId, 'marker'),
        ]);
        this.row(side, `cvl-flowers-${playerId}`, _('Flowers'), this.tilesIn('flowerSupply', pid).map(t));
        const r = (key, label) => `<span class="cvl-res" data-res="${String(key)}">${label}: ${player[key]}</span>`;
        side.insertAdjacentHTML('beforeend', `<div class="cvl-resources">
            ${r('containers', _('Containers'))} ${r('tools', _('Tools'))} ${r('coins', _('Coins'))} ${r('taxonomy', _('Taxonomy'))}</div>`);
    }
}

class Game {
    constructor(bga) {
        this.bga = bga;
        this.bga.states.register('PlayerPerformActionStart', new PlayerPerformActionStart(this, this.bga));
        this.bga.states.register('PlayerPerformAction', new PlayerPerformAction(this, this.bga));
        this.bga.states.register('PlayerPerformActionConfirm', new PlayerPerformActionConfirm(this, this.bga));
    }
    setup(gamedatas) {
        this.gamedatas = gamedatas;
        console.log('Received Gamedatas: {}', gamedatas);
        this.bga.gameArea.getElement().insertAdjacentHTML('afterbegin', `
            <div id="cvl-game">
                <div id="jj-current-action-area" class="whiteblock"></div>
            </div>
        `);
        // MANAGERS
        this.animationManager = new BgaAnimations.Manager({
            animationsActive: () => this.bga.gameui.bgaAnimationsActive(),
            duration: this.getAnimationDuration()
        });
        this.notificationManager = new NotificationManager(this);
        this.tooltipManager = new TooltipManager();
        // UI
        this.table = new Table(this);
        this.scoreSheet = new ScoreSheet(this);
        // jump-to links, in display order
        new BgaJumpTo.Manager({
            localStorageFoldedKey: 'cvl-jump-to-folded',
            entries: [
                ...BgaJumpTo.BgaPlayerEntries(this.bga, {}),
            ],
        });
        // scales text in .bga-autofit elements to fit their box
        BgaAutofit.init();
        this.setupNotifications();
        new BgaZoom.Manager({
            element: document.getElementById('cvl-game'),
            zoomControls: {
                color: 'black',
            },
            localStorageZoomKey: 'cvl-zoom-key',
            // mobile: zooms out to fit narrow screens. Auto zoom picks the highest level at which expectedWidth fits
            autoZoom: {
                expectedWidth: 740,
                minZoomLevel: 0.375,
            },
            zoomLevels: [0.375, 0.4375, 0.5, 0.5625, 0.625, 0.6875, 0.75, 0.8125, 0.875, 0.9375, 1, 1.125, 1.250, 1.375, 1.5]
        });
    }
    setupNotifications() {
        console.log('Setup notifications!');
        this.bga.notifications.setupPromiseNotifications({
            prefix: 'notif_',
            minDuration: this.getAnimationDuration(),
            minDurationNoText: 1,
            handlers: [this.notificationManager],
            logger: console.log,
            ignoreNotifications: ['updateAutoPlay'],
            onStart: (notifName, msg, args) => {
                this.tooltipManager.closeCurrentTooltip();
                if (msg === null || msg === '') {
                    // @ts-ignore
                    this.animationManager.animationSettings.duration = 10;
                }
                $('gameaction_status').innerHTML = msg;
                $('pagemaintitletext').innerHTML = msg;
            },
            onEnd: (notifName, msg, args) => {
                // @ts-ignore
                this.animationManager.animationSettings.duration = this.getAnimationDuration();
                this.bga.gameui.updatePageTitle();
            }
        });
    }
    /** Turns log args into icons / bold names. Translate names here (`_()`), as the args are HTML afterwards. */
    bgaFormatText(log, args) {
        try {
            if (log && args && !args.processed) {
                args.processed = true;
                if (args.card_name) {
                    args.card_name = `<b>${_(args.card_name)}</b>`;
                }
            }
        }
        catch (e) {
            console.error(log, args, "Exception thrown", e.stack);
        }
        return { log, args };
    }
    // UTILS
    getAnimationDuration() {
        const prefValue = Number(this.bga.userPreferences.get(104));
        let duration = 50;
        if (prefValue === 2) {
            duration = 400;
        }
        else if (prefValue === 3) {
            duration = 800;
        }
        else if (prefValue === 4) {
            duration = 1200;
        }
        else if (prefValue === 5) {
            duration = 1600;
        }
        else if (prefValue === 6) {
            duration = 2000;
        }
        return duration;
    }
    isAskForConfirmation() {
        return this.bga.userPreferences.get(105) === 1;
    }
    wrapInConfirm(runnable, message = _("If you take this action, you won't be able to undo past this step."), cancelHandler = () => { }) {
        if (this.isAskForConfirmation()) {
            this.bga.dialogs.confirmation(message).then(result => {
                if (result) {
                    runnable();
                }
                else {
                    cancelHandler();
                }
            });
        }
        else {
            runnable();
        }
    }
}

export { Game };
