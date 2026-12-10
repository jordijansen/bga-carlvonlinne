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
const SHEETS = { "cvl-baret-destinations": { "fronts": 8, "backOf": [0, 1, 0, 0, 2, 3, 4, 5], "size": [72, 72] }, "cvl-basic-lenses": { "fronts": 24, "backOf": [0, 1, 1, 0, 0, 1, 1, 2, 0, 1, 1, 0, 0, 1, 1, 2, 0, 1, 1, 0, 0, 1, 1, 0], "size": [108, 108] }, "cvl-board": { "fronts": 1, "backOf": [], "size": [3732, 1113] }, "cvl-books": { "fronts": 36, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [298, 298] }, "cvl-canvas": { "fronts": 12, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [72, 72] }, "cvl-character-boards": { "fronts": 4, "backOf": [0, 1, 2, 3], "size": [320, 852] }, "cvl-coins": { "fronts": 2, "backOf": [0, 1], "size": [105, 104] }, "cvl-exotic-samples": { "fronts": 18, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [218, 218] }, "cvl-garden-reward-tiles": { "fronts": 6, "backOf": [0, 0, 1, 1, 2, 2], "size": [195, 195] }, "cvl-histoire-naturelle": { "fronts": 12, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [256, 57] }, "cvl-letters": { "fronts": 40, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [269, 175] }, "cvl-metamorphosis": { "fronts": 6, "backOf": [0, 0, 0, 0, 0, 0], "size": [86, 86] }, "cvl-player-board-a": { "fronts": 1, "backOf": [], "size": [1089, 681] }, "cvl-player-board-b": { "fronts": 1, "backOf": [], "size": [1089, 681] }, "cvl-player-board-c": { "fronts": 1, "backOf": [], "size": [1089, 681] }, "cvl-pond-tiles": { "fronts": 9, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [85, 85] }, "cvl-resources": { "fronts": 2, "backOf": [0, 1], "size": [85, 85] }, "cvl-samples": { "fronts": 45, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [218, 218] }, "cvl-scoring-tiles": { "fronts": 7, "backOf": [0, 1, 2, 3, 4, 5, 6], "size": [108, 108] }, "cvl-setup-cards": { "fronts": 4, "backOf": [0, 1, 2, 3], "size": [409, 239] }, "cvl-sketches": { "fronts": 36, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [94, 93] }, "cvl-solo-cards": { "fronts": 20, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [245, 381] }, "cvl-solo-lenses": { "fronts": 9, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 1], "size": [108, 108] }, "cvl-solo-supply": { "fronts": 1, "backOf": [0], "size": [153, 153] }, "cvl-start-tiles": { "fronts": 15, "backOf": [0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0], "size": [108, 108] }, "cvl-starting-samples": { "fronts": 6, "backOf": [0, 0, 0, 0, 0, 0], "size": [218, 218] }, "cvl-turn-order-tiles": { "fronts": 5, "backOf": [0, 0, 0, 0, 0], "size": [247, 78] }, "cvl-unknown-56": { "fronts": 3, "backOf": [0, 0, 0], "size": [85, 85] }, "cvl-upgraded-lenses": { "fronts": 27, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [108, 108] }, "cvl-voyages": { "fronts": 24, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1], "size": [298, 511] } };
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
/** Flower tiles are not in the print assets: drawn in CSS, in the owner's colour, with the number of blooms. */
function flower(tile, width) {
    const div = document.createElement('div');
    div.id = `cvl-tile-${tile.id}`;
    div.classList.add('cvl-tile', 'cvl-flower');
    div.dataset.blooms = `${tile.typeArg + (tile.side ? 1 : 0)}`;
    div.dataset.side = `${tile.side}`;
    div.innerText = div.dataset.blooms;
    if (width) {
        div.style.width = width;
    }
    return div;
}
function cardSprite(card, width) {
    const sheet = CARD_SHEETS[card.type];
    const div = sprite(sheet, card.typeArg - 1, { id: `cvl-card-${card.id}`, classes: `cvl-card cvl-card-${card.type}`, width });
    div.title = card.title ?? card.follower ?? '';
    return div;
}

/**
 * P1: static rendering of the whole setup (no interaction, no animations).
 * Map sample slots are positioned from the board PDF's location-name text (% of the board, misc/tools: board text
 * positions); all other board / player-board slots are laid out in labelled rows until their exact positions are
 * transcribed (icon data, CLAUDE.md plan P1).
 */
const MAP_LABELS = {
    // location name => [x%, y%] of the name on cvl-board (Linne - Board V34.pdf text layer)
    'Borlänge': [29.1, 69.7], 'Jokkmokk': [6.9, 45.6], 'Umeå': [27.0, 37.3], 'Tärnaby': [14.1, 61.7],
    'Boden': [19.9, 27.8], 'Gällivare': [6.6, 27.7], 'Uppsala': [34.4, 37.8], 'Åre': [21.9, 70.0],
};
/** Same order as Constants::MAP_LOCATIONS (LOCATION_MAP locationArg). */
const MAP_LOCATIONS = ['Borlänge', 'Jokkmokk', 'Umeå', 'Tärnaby', 'Boden', 'Gällivare', 'Uppsala', 'Åre'];
/** gameinfos.jsonc player_colors, in the punchboard's colour column order. [VERIFY] column order of cvl-basic-lenses. */
const PLAYER_COLOURS = ['ffa500', '0000ff', 'ff0000', '982fff'];
class Table {
    constructor(game) {
        this.game = game;
        this.colourIndex = (playerId) => Math.max(0, PLAYER_COLOURS.indexOf(this.data.players[playerId]?.color));
        this.root = document.getElementById('cvl-game');
        this.root.insertAdjacentHTML('beforeend', `
            <div id="cvl-table">
                <div id="cvl-board-area">
                    <div id="cvl-board" class="cvl-sprite" data-sheet="cvl-board" data-index="0">
                        <div id="cvl-map-slots"></div>
                    </div>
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
    render() {
        this.renderMap();
        this.renderDisplays();
        for (const playerId of this.data.turnOrder) {
            this.renderPlayer(Number(playerId));
        }
    }
    renderMap() {
        const slots = document.getElementById('cvl-map-slots');
        MAP_LOCATIONS.forEach((name, index) => {
            const [x, y] = MAP_LABELS[name];
            const slot = document.createElement('div');
            slot.classList.add('cvl-map-slot');
            slot.dataset.location = name;
            // [VERIFY] the sample space sits above the location name; adjust when the board slots are transcribed
            slot.style.left = `${x}%`;
            slot.style.top = `${y - 13}%`;
            const tile = this.tilesIn('map', `${index}`)[0];
            if (tile) {
                slot.appendChild(tileSprite(tile, this.colourIndex));
            }
            slots.appendChild(slot);
        });
    }
    row(parent, id, label, items, deckCount) {
        const row = document.createElement('div');
        row.id = id;
        row.classList.add('cvl-row');
        row.innerHTML = `<div class="cvl-row-label">${label}${deckCount !== undefined ? ` <span class="cvl-deck-count">(${deckCount})</span>` : ''}</div><div class="cvl-row-items"></div>`;
        row.querySelector('.cvl-row-items').append(...items);
        parent.appendChild(row);
    }
    renderDisplays() {
        const d = document.getElementById('cvl-displays');
        const decks = this.data.decks;
        const tiles = (loc) => this.tilesIn(loc).map(t => tileSprite(t, this.colourIndex));
        const cards = (loc) => this.cardsIn(loc).map(c => cardSprite(c));
        this.row(d, 'cvl-sketch-spaces', _('Sketches (map)'), tiles('sketchSpace'), decks['sketchDeck']);
        this.row(d, 'cvl-exotic-display', _('Exotic samples'), tiles('exoticDisplay'), decks['exoticDeck']);
        this.row(d, 'cvl-lens-display', _('Upgraded lenses'), tiles('lensDisplay'), decks['lensSupply']);
        this.row(d, 'cvl-voyage-display', _('Voyage cards'), cards('voyageDisplay'), decks['voyageDeck']);
        this.row(d, 'cvl-letter-display', _('Letters'), cards('letterDisplay'), decks['letterDeck']);
        this.row(d, 'cvl-book-display', _('Books'), cards('bookDisplay'), decks['bookDeck']);
        this.row(d, 'cvl-university', _('University tracks'), tiles('university'));
        this.row(d, 'cvl-achievements', _('Achievements'), tiles('achievement'));
        this.row(d, 'cvl-garden-rewards', _('Garden rewards'), tiles('gardenReward'));
        // garden: pond + pond sketch per row
        const ponds = [0, 1, 2].flatMap(r => [...this.tilesIn('pond', `${r}`), ...this.tilesIn('pondSketch', `${r}`)])
            .map(t => tileSprite(t, this.colourIndex));
        this.row(d, 'cvl-ponds', _('Ponds'), ponds);
        const turnOrder = sprite('cvl-turn-order-tiles', 0, { back: true, classes: 'cvl-turn-order-stack' });
        this.row(d, 'cvl-turn-order', `${_('Round')} ${this.data.round} · ${_('Turn order tiles')}`, [turnOrder], decks['turnOrderStack']);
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
                    <div class="cvl-player-board cvl-sprite" data-sheet="cvl-player-board-a" data-index="0"></div>
                </div>
                <div class="cvl-player-side"></div>
            </div>`;
        area.querySelector('.cvl-player-name').innerText = player.name;
        document.getElementById('cvl-player-areas').appendChild(area);
        // character board: base side (rulebook p.5 step 2); [VERIFY] which sprite is which character / side
        area.querySelector('.cvl-character-column').appendChild(sprite('cvl-character-boards', this.colourIndex(playerId), { back: true, classes: 'cvl-character-board' }));
        const side = area.querySelector('.cvl-player-side');
        const tiles = (loc) => this.tilesIn(loc, pid).map(t => tileSprite(t, this.colourIndex));
        this.row(side, `cvl-lenses-${playerId}`, _('Lenses'), [
            ...tiles('lensPool'),
            ...this.tilesIn('workTable', pid).map(t => {
                const div = tileSprite(t, this.colourIndex);
                div.classList.add('cvl-in-crate');
                div.title = t.position ?? '';
                return div;
            }),
        ]);
        this.row(side, `cvl-library-${playerId}`, _('Library'), tiles('library'));
        this.row(side, `cvl-books-${playerId}`, _('Unwritten books'), this.cardsIn('unwrittenBooks', pid).map(c => cardSprite(c)));
        this.row(side, `cvl-voyages-${playerId}`, _('Voyage cards'), this.cardsIn('voyages', pid).map(c => cardSprite(c)));
        this.row(side, `cvl-flowers-${playerId}`, _('Flowers'), tiles('flowerSupply'));
        const r = (key, label) => `<span class="cvl-res" data-res="${String(key)}">${label}: ${player[key]}</span>`;
        side.insertAdjacentHTML('beforeend', `<div class="cvl-resources">
            ${r('containers', _('Containers'))} ${r('tools', _('Tools'))} ${r('coins', _('Coins'))} ${r('taxonomy', _('Taxonomy'))}
            · ${_('Explorer')}: ${this.data.pieces[pid]?.explorer ?? ''}</div>`);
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
