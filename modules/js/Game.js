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
        // the game's free actions (rulebook p.19) follow in P5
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
 * Reward / action icons (sheet cvl-icons, built by misc/tools/render.py ICONS from the rulebook's icon legend p.36).
 * The order must match render.py ICONS.
 */
const ICONS = [
    'coin', 'container', 'tool', 'points', 'taxonomy', 'lens',
    'lecture_green', 'lecture_orange', 'lecture_purple', 'lecture_any',
    'knowledge_any', 'turn_order',
    'explore', 'research', 'correspond', 'grow', 'sail', 'wild',
    'knowledge_anatomy', 'knowledge_behavior', 'knowledge_environment', 'knowledge_vertebrate',
    'knowledge_structure', 'knowledge_growth', 'knowledge_soil', 'knowledge_plant',
    'knowledge_morphology', 'knowledge_development', 'knowledge_nutrition', 'knowledge_invertebrate',
    'lecture_two', 'location_reward', 'buy_sample', 'research_corner',
    // lens_token: the legend's lens icon, for the upgraded lens rewards of P6 (unused until then)
    'sketch_trigger', 'letter_draw', 'letter_send', 'lens_token',
];
/** Player counter names (Constants::COUNTER_*) and lens actions (LENS_*) => icon name. */
const ALIASES = {
    coins: 'coin', containers: 'container', tools: 'tool',
    1: 'explore', 2: 'research', 3: 'correspond', 4: 'grow', 5: 'sail', 6: 'wild',
};
/** Tooltip text per icon (translated). */
function iconTitle(name) {
    const titles = {
        coin: _('coin(s)'), container: _('container(s)'), tool: _('tool(s)'), points: _('point(s)'),
        taxonomy: _('taxonomy step(s)'), lens: _('upgraded lens'), lecture_green: _('green lecture(s)'),
        lecture_orange: _('orange lecture(s)'), lecture_purple: _('purple lecture(s)'), lecture_any: _('lecture(s) on any track'),
        knowledge_any: _('knowledge'), turn_order: _('turn order token'), explore: _('Explore'), research: _('Research'),
        correspond: _('Correspond'), grow: _('Grow'), sail: _('Sail'), wild: _('Wild'),
        knowledge_anatomy: _('anatomy knowledge'), knowledge_behavior: _('behavior knowledge'),
        knowledge_environment: _('environment knowledge'), knowledge_vertebrate: _('vertebrate knowledge (any)'),
        knowledge_structure: _('structure knowledge'), knowledge_growth: _('growth knowledge'),
        knowledge_soil: _('soil knowledge'), knowledge_plant: _('plant knowledge (any)'),
        knowledge_morphology: _('morphology knowledge'), knowledge_development: _('development knowledge'),
        knowledge_nutrition: _('nutrition knowledge'), knowledge_invertebrate: _('invertebrate knowledge (any)'),
        lecture_two: _('lectures on two different tracks'), location_reward: _('a visited location\'s reward'),
        buy_sample: _('a visited location\'s sample'), research_corner: _('research a sample corner'),
        sketch_trigger: _('trigger a sketch'), letter_draw: _('a letter from the deck'),
        letter_send: _('send a written letter'), lens_token: _('upgraded lens'),
    };
    return titles[name] ?? name;
}
/** Icon name for a reward type / counter / lens action, or null. Every knowledge type and realm has its own icon. */
function iconName(key) {
    const k = `${key}`;
    const name = ALIASES[k] ?? k;
    return ICONS.includes(name) ? name : null;
}
/** Inline icon HTML (for logs, titles and buttons); falls back to the plain key. */
function iconHtml(key) {
    const name = iconName(key);
    if (name === null) {
        return `${key}`;
    }
    return `<span class="cvl-sprite cvl-icon" data-sheet="cvl-icons" data-index="${ICONS.indexOf(name)}" title="${iconTitle(name)}"></span>`;
}

// GENERATED by misc/tools/gen-sprite-code.py from misc/sprites.json. Do not edit.
const SHEETS = { "cvl-baret-destinations": { "fronts": 8, "backOf": [0, 1, 0, 0, 2, 3, 4, 5], "size": [72, 72] }, "cvl-basic-lenses": { "fronts": 6, "backOf": [null, null, null, null, null, null], "size": [107, 108] }, "cvl-board-garden": { "fronts": 1, "backOf": [], "size": [940, 929] }, "cvl-board-map": { "fronts": 1, "backOf": [], "size": [1330, 929] }, "cvl-board-rest": { "fronts": 1, "backOf": [], "size": [1278, 929] }, "cvl-books": { "fronts": 36, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [298, 298] }, "cvl-canvas": { "fronts": 12, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [72, 72] }, "cvl-character-boards": { "fronts": 4, "backOf": [0, 1, 2, 3], "size": [320, 852] }, "cvl-coins": { "fronts": 1, "backOf": [null], "size": [86, 86] }, "cvl-exotic-samples": { "fronts": 18, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [218, 218] }, "cvl-flowers": { "fronts": 24, "backOf": [], "size": [232, 232] }, "cvl-garden-reward-tiles": { "fronts": 6, "backOf": [0, 0, 1, 1, 2, 2], "size": [123, 195] }, "cvl-histoire-naturelle": { "fronts": 12, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [256, 57] }, "cvl-icons": { "fronts": 38, "backOf": [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null], "size": [135, 135] }, "cvl-letters": { "fronts": 40, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [269, 175] }, "cvl-metamorphosis": { "fronts": 6, "backOf": [0, 0, 0, 0, 0, 0], "size": [86, 86] }, "cvl-piece-baret-ship": { "fronts": 1, "backOf": [], "size": [171, 188] }, "cvl-piece-explorer": { "fronts": 4, "backOf": [], "size": [237, 295] }, "cvl-piece-linne-marker": { "fronts": 1, "backOf": [], "size": [101, 100] }, "cvl-piece-marker": { "fronts": 4, "backOf": [], "size": [100, 100] }, "cvl-piece-researcher": { "fronts": 4, "backOf": [], "size": [160, 307] }, "cvl-piece-rudder": { "fronts": 1, "backOf": [], "size": [545, 545] }, "cvl-piece-ship": { "fronts": 4, "backOf": [], "size": [171, 188] }, "cvl-piece-speech": { "fronts": 4, "backOf": [], "size": [136, 126] }, "cvl-piece-turn-order": { "fronts": 4, "backOf": [], "size": [148, 148] }, "cvl-player-board": { "fronts": 1, "backOf": [], "size": [1089, 681] }, "cvl-player-board-c": { "fronts": 1, "backOf": [], "size": [1089, 681] }, "cvl-pond-tiles": { "fronts": 9, "backOf": [null, null, null, null, null, null, null, null, null], "size": [85, 85] }, "cvl-resources": { "fronts": 2, "backOf": [null, null], "size": [84, 85] }, "cvl-samples": { "fronts": 45, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [218, 218] }, "cvl-scoring-tiles": { "fronts": 7, "backOf": [0, 1, 2, 3, 4, 5, 6], "size": [108, 108] }, "cvl-setup-cards": { "fronts": 4, "backOf": [0, 1, 2, 3], "size": [409, 239] }, "cvl-sketches": { "fronts": 36, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [94, 93] }, "cvl-solo-cards": { "fronts": 20, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [245, 381] }, "cvl-solo-lenses": { "fronts": 9, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [108, 108] }, "cvl-solo-supply": { "fronts": 1, "backOf": [null], "size": [152, 153] }, "cvl-start-tiles": { "fronts": 15, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [108, 108] }, "cvl-starting-samples": { "fronts": 6, "backOf": [0, 0, 0, 0, 0, 0], "size": [218, 218] }, "cvl-starting-voyages": { "fronts": 4, "backOf": [0, 0, 0, 0], "size": [298, 511], "firstPage": 21 }, "cvl-turn-order-tiles": { "fronts": 5, "backOf": [0, 0, 0, 0, 0], "size": [247, 78] }, "cvl-upgraded-lenses": { "fronts": 25, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [108, 108] }, "cvl-voyages": { "fronts": 20, "backOf": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], "size": [298, 511], "firstPage": 1 } };
/** Sample name box per front sprite: [left, top, width, height, font size] in % of the tile (the printed name: Alegreya Bold, cream). */
const NAME_BOXES = { "cvl-exotic-samples": [[39.5, 5.6, 40.9, 8.2, 6.16], [33.5, 5.6, 52.9, 8.2, 6.16], [40.3, 5.6, 39.2, 8.2, 6.16], [40.1, 5.6, 39.7, 8.2, 6.16], [36.5, 5.6, 46.7, 8.2, 6.16], [29.9, 5.5, 60.3, 8.2, 6.16], [34.6, 5.5, 47.6, 8.2, 6.16], [34.6, 5.5, 47.4, 8.2, 6.16], [27.5, 5.5, 61.7, 8.2, 6.16], [33.9, 5.5, 48.8, 8.2, 6.16], [39.0, 5.6, 38.8, 8.2, 6.16], [42.9, 5.6, 30.9, 8.2, 6.16], [38.3, 5.6, 40.2, 8.2, 6.16], [26.3, 5.6, 65.5, 6.4, 4.55], [26.3, 5.6, 64.1, 7.3, 5.48], [27.2, 5.7, 62.4, 8.2, 6.16], [44.5, 5.7, 27.7, 8.2, 6.16], [28.9, 5.7, 59.0, 8.2, 6.16]], "cvl-samples": [[33.0, 5.5, 34.0, 8.2, 6.16], [36.7, 5.5, 26.6, 8.2, 6.16], [31.7, 5.5, 36.8, 8.2, 6.16], [36.2, 5.5, 27.8, 8.2, 6.16], [22.3, 5.5, 55.3, 7.8, 5.76], [38.3, 5.5, 23.4, 8.2, 6.16], [32.9, 5.5, 34.3, 8.2, 6.16], [29.9, 5.5, 40.4, 8.2, 6.16], [24.7, 5.5, 50.9, 8.2, 6.16], [25.9, 5.5, 47.9, 8.2, 6.16], [24.9, 5.6, 50.1, 8.2, 6.16], [26.9, 5.6, 46.3, 8.2, 6.16], [25.5, 5.6, 49.1, 7.8, 5.82], [23.1, 5.6, 54.0, 7.8, 5.61], [34.9, 5.6, 30.0, 7.8, 5.82], [34.2, 5.6, 31.6, 8.2, 6.16], [25.3, 5.6, 49.4, 8.2, 6.16], [35.3, 5.6, 29.3, 8.2, 6.16], [30.3, 5.6, 39.3, 8.2, 5.98], [29.9, 5.6, 40.0, 8.2, 6.16], [36.9, 5.6, 26.3, 8.2, 6.16], [30.9, 5.6, 38.1, 8.2, 6.16], [22.8, 5.6, 54.3, 8.2, 6.07], [43.3, 5.6, 13.3, 8.0, 5.96], [22.1, 5.6, 55.7, 8.2, 6.16], [41.6, 5.5, 16.9, 8.2, 6.01], [24.0, 5.5, 52.0, 8.2, 6.16], [27.6, 5.4, 44.7, 8.2, 6.16], [23.0, 5.5, 53.9, 8.0, 5.87], [32.4, 5.5, 35.0, 8.2, 6.16], [24.2, 5.6, 51.7, 8.2, 6.1], [22.0, 5.6, 56.0, 6.4, 4.77], [35.7, 5.6, 28.6, 8.2, 6.16], [23.0, 5.6, 54.1, 7.8, 5.82], [31.8, 5.6, 36.5, 8.2, 6.16], [26.1, 5.7, 47.9, 8.2, 6.16], [22.1, 5.7, 55.8, 7.1, 5.25], [23.3, 5.7, 53.4, 8.0, 5.96], [21.9, 5.7, 56.2, 7.3, 5.4], [29.6, 5.7, 40.9, 8.2, 6.13], [27.4, 5.5, 45.2, 8.2, 6.16], [29.9, 5.5, 40.3, 8.2, 6.16], [23.6, 5.5, 52.8, 8.2, 6.16], [21.9, 5.5, 56.2, 7.3, 5.31], [23.2, 5.5, 53.7, 8.2, 6.16]], "cvl-starting-samples": [[37.1, 5.5, 25.6, 8.2, 6.16], [33.9, 5.5, 32.0, 8.2, 6.16], [35.2, 5.5, 29.9, 8.2, 6.16], [33.5, 5.5, 33.0, 8.2, 6.16], [22.0, 5.5, 55.8, 7.8, 5.73], [22.6, 5.5, 55.6, 7.3, 5.37]] };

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
    label.classList.add('cvl-sample-name');
    label.style.left = `${box[0]}%`;
    label.style.top = `${box[1]}%`;
    label.style.width = `${box[2]}%`;
    label.style.height = `${box[3]}%`;
    // the printed font size, in % of the tile width (the tile is a size container, tiles are square)
    label.style.fontSize = `${box[4]}cqw`;
    div.classList.add('cvl-has-sample-name');
    label.innerText = _(name);
    div.appendChild(label);
}
/** LENS_* typeArg => sprite index in cvl-basic-lenses (punchboard row order: wild, research, explore, correspond, grow, sail). */
const BASIC_LENS_SPRITE = { 1: 2, 2: 1, 3: 3, 4: 4, 5: 5, 6: 0 };
/** Tile => sprite (front), with the sample name overlay for sample tiles. */
function tileSprite(tile, playerColourIndex, width) {
    const sheet = TILE_SHEETS[tile.type];
    if (!sheet) {
        return flower(tile, playerColourIndex(tile.owner ?? 0), width);
    }
    // basic lenses: one sprite per lens type (identical for every colour, deduplicated); the owner is a coloured ring.
    // The punchboard rows are wild, research, explore, correspond, grow, sail (matched against the rulebook's action
    // icons); LENS_* typeArgs are explore 1, research 2, correspond 3, grow 4, sail 5, wild 6
    const index = tile.type === 'BasicLens' ? BASIC_LENS_SPRITE[tile.typeArg] ?? 0 : tile.typeArg - 1;
    const div = sprite(sheet, index, { id: `cvl-tile-${tile.id}`, classes: `cvl-tile cvl-tile-${tile.type}`, width });
    div.dataset.typeArg = `${tile.typeArg}`;
    if (tile.type === 'BasicLens' && tile.owner) {
        div.dataset.colour = `${playerColourIndex(tile.owner)}`;
    }
    if (tile.type === 'Sample' || tile.type === 'ExoticSample' || tile.type === 'StartingSample') {
        addSampleName(div, sheet, index, tile.name);
        div.title = tile.latin ?? '';
    }
    return div;
}
/** A wooden piece sprite. `colourIndex` = index of the colour in gameinfos player_colors (yellow, red, blue, purple). */
function pieceSprite(kind, colourIndex, classes = '') {
    return sprite(`cvl-piece-${kind}`, Math.max(0, colourIndex), { classes: `cvl-piece cvl-piece-${kind} ${classes}` });
}
/** Single wooden pieces (one sprite): the rudder, Linné's sample markers, Baret's ship (advanced game). */
function singlePieceSprite(kind, classes = '') {
    return sprite(`cvl-piece-${kind}`, 0, { classes: `cvl-piece cvl-piece-${kind} ${classes}` });
}
/**
 * Flower tokens (wooden components PDF): per colour 6 sprites, the light-side fronts with 1, 2, 3 blooms, then the
 * cultivated backs with 2, 3, 4 blooms (misc/sprites.json cvl-flowers layout). typeArg = light-side blooms.
 */
function flowerIndex(tile, colourIndex) {
    return Math.max(0, colourIndex) * 6 + (tile.side ? 3 : 0) + (tile.typeArg - 1);
}
function flower(tile, colourIndex, width) {
    const div = sprite('cvl-flowers', flowerIndex(tile, colourIndex), { id: `cvl-tile-${tile.id}`, classes: 'cvl-tile cvl-flower', width });
    div.dataset.blooms = `${tile.typeArg + (tile.side ? 1 : 0)}`;
    div.dataset.side = `${tile.side}`;
    return div;
}
/** Voyage typeArgs 21-24 (starting cards, marked S) are in their own sheet. */
function cardSheet(card) {
    if (card.type === 'Voyage' && card.typeArg >= (SHEETS['cvl-starting-voyages']?.firstPage ?? 21)) {
        return ['cvl-starting-voyages', card.typeArg - SHEETS['cvl-starting-voyages'].firstPage];
    }
    return [CARD_SHEETS[card.type], card.typeArg - 1];
}
function cardSprite(card, width) {
    const [sheet, index] = cardSheet(card);
    const div = sprite(sheet, index, { id: `cvl-card-${card.id}`, classes: `cvl-card cvl-card-${card.type}`, width });
    div.title = card.title ?? card.follower ?? '';
    return div;
}

// The lib typings (root *.d.ts) declare global namespaces, see the BGA docs for ESM libs.
const BgaAnimations = await globalThis.importEsmLib('bga-animations', '1.x');
const BgaCards = await globalThis.importEsmLib('bga-cards', '1.x');
const BgaDice = await globalThis.importEsmLib('bga-dice', '1.x');
const BgaAutofit = await globalThis.importEsmLib('bga-autofit', '1.x');
const BgaJumpTo = await globalThis.importEsmLib('bga-jump-to', '1.x');
const BgaZoom = await globalThis.importEsmLib('bga-zoom', '1.x');
const BgaScoreSheet = await globalThis.importEsmLib('bga-score-sheet', '1.x');

// GENERATED by misc/tools/gen-sprite-code.py from misc/slots.json. Do not edit.
/** Slot boxes: [left, top, width, height] in % of the board / player board sprite. */
const SLOTS = { "cvl-board": { "mapSamples": [{ "id": 0, "name": "Borlänge", "box": [67.442, 76.897, 15.265, 21.889], "detected": { "square": [26.57, 72.7, 5.29, 17.76], "score": 308 }, "section": "cvl-board-map" }, { "id": 1, "name": "Jokkmokk", "box": [5.402, 47.903, 15.265, 21.889], "detected": { "square": [4.47, 48.51, 5.29, 17.76], "score": 306 }, "section": "cvl-board-map" }, { "id": 2, "name": "Umeå", "box": [60.792, 11.83, 15.265, 21.889], "detected": { "square": [24.21, 18.39, 5.29, 17.76], "score": 341 }, "section": "cvl-board-map" }, { "id": 3, "name": "Tärnaby", "box": [25.212, 67.384, 15.265, 21.889], "detected": { "square": [11.52, 64.76, 5.29, 17.76], "score": 309 }, "section": "cvl-board-map" }, { "id": 4, "name": "Boden", "box": [41.094, 0.364, 15.265, 21.889], "detected": { "square": [17.19, 8.82, 5.29, 17.76], "score": 334 }, "section": "cvl-board-map" }, { "id": 5, "name": "Gällivare", "box": [4.139, 0.364, 15.265, 21.889], "detected": { "square": [4.02, 8.82, 5.29, 17.76], "score": 337 }, "section": "cvl-board-map" }, { "id": 6, "name": "Uppsala", "box": [82.061, 12.441, 15.265, 21.889], "detected": { "square": [31.79, 18.9, 5.29, 17.76], "score": 328 }, "section": "cvl-board-map" }, { "id": 7, "name": "Åre", "box": [45.892, 76.968, 15.265, 21.889], "detected": { "square": [18.88, 72.7, 5.33, 17.89], "score": 327 }, "section": "cvl-board-map" }], "mapOneTimeRewards": [{ "id": "0-0", "location": "Borlänge", "space": 0, "box": [64.524, 77.4, 2.497, 3.678], "section": "cvl-board-map" }, { "id": "0-1", "location": "Borlänge", "space": 1, "box": [64.524, 81.749, 2.497, 3.678], "section": "cvl-board-map" }, { "id": "0-2", "location": "Borlänge", "space": 2, "box": [64.524, 86.194, 2.722, 3.882], "section": "cvl-board-map" }, { "id": "0-3", "location": "Borlänge", "space": 3, "box": [64.524, 90.614, 2.722, 3.882], "section": "cvl-board-map" }, { "id": "1-0", "location": "Jokkmokk", "space": 0, "box": [2.455, 48.478, 2.722, 3.882], "section": "cvl-board-map" }, { "id": "1-1", "location": "Jokkmokk", "space": 1, "box": [2.455, 52.923, 2.722, 3.882], "section": "cvl-board-map" }, { "id": "1-2", "location": "Jokkmokk", "space": 2, "box": [2.932, 57.728, 2.329, 3.007], "section": "cvl-board-map" }, { "id": "1-3", "location": "Jokkmokk", "space": 3, "box": [2.932, 62.16, 2.329, 3.007], "section": "cvl-board-map" }, { "id": "2-0", "location": "Umeå", "space": 0, "box": [57.93, 11.973, 2.722, 4.732], "section": "cvl-board-map" }, { "id": "2-1", "location": "Umeå", "space": 1, "box": [57.93, 16.382, 2.75, 4.78], "section": "cvl-board-map" }, { "id": "2-2", "location": "Umeå", "space": 2, "box": [57.874, 21.139, 2.722, 3.882], "section": "cvl-board-map" }, { "id": "2-3", "location": "Umeå", "space": 3, "box": [57.874, 25.548, 2.722, 3.882], "section": "cvl-board-map" }, { "id": "3-0", "location": "Tärnaby", "space": 0, "box": [22.49, 68.115, 2.329, 3.331], "section": "cvl-board-map" }, { "id": "3-1", "location": "Tärnaby", "space": 1, "box": [22.49, 72.464, 2.329, 3.331], "section": "cvl-board-map" }, { "id": "3-2", "location": "Tärnaby", "space": 2, "box": [22.322, 76.705, 2.469, 3.618], "section": "cvl-board-map" }, { "id": "3-3", "location": "Tärnaby", "space": 3, "box": [22.322, 81.066, 2.469, 3.618], "section": "cvl-board-map" }, { "id": "4-0", "location": "Boden", "space": 0, "box": [38.316, 1.095, 2.273, 3.259], "section": "cvl-board-map" }, { "id": "4-1", "location": "Boden", "space": 1, "box": [38.316, 5.468, 2.273, 3.259], "section": "cvl-board-map" }, { "id": "4-2", "location": "Boden", "space": 2, "box": [38.091, 9.529, 2.806, 4.025], "section": "cvl-board-map" }, { "id": "4-3", "location": "Boden", "space": 3, "box": [38.091, 14.01, 2.806, 4.025], "section": "cvl-board-map" }, { "id": "5-0", "location": "Gällivare", "space": 0, "box": [1.389, 1.227, 2.273, 3.259], "section": "cvl-board-map" }, { "id": "5-1", "location": "Gällivare", "space": 1, "box": [1.389, 5.42, 2.273, 3.259], "section": "cvl-board-map" }, { "id": "5-2", "location": "Gällivare", "space": 2, "box": [0.94, 9.002, 3.564, 5.104], "section": "cvl-board-map" }, { "id": "5-3", "location": "Gällivare", "space": 3, "box": [0.968, 13.447, 3.451, 4.948], "section": "cvl-board-map" }, { "id": "6-0", "location": "Uppsala", "space": 0, "box": [79.059, 12.728, 2.834, 4.181], "section": "cvl-board-map" }, { "id": "6-1", "location": "Uppsala", "space": 1, "box": [79.059, 16.945, 2.834, 4.181], "section": "cvl-board-map" }, { "id": "6-2", "location": "Uppsala", "space": 2, "box": [79.199, 21.738, 2.497, 3.666], "section": "cvl-board-map" }, { "id": "6-3", "location": "Uppsala", "space": 3, "box": [79.199, 26.087, 2.497, 3.666], "section": "cvl-board-map" }, { "id": "7-0", "location": "Åre", "space": 0, "box": [42.974, 77.651, 2.806, 4.025], "section": "cvl-board-map" }, { "id": "7-1", "location": "Åre", "space": 1, "box": [42.974, 82.036, 2.806, 4.025], "section": "cvl-board-map" }, { "id": "7-2", "location": "Åre", "space": 2, "box": [43.282, 87.152, 2.161, 2.803], "section": "cvl-board-map" }, { "id": "7-3", "location": "Åre", "space": 3, "box": [43.282, 91.501, 2.161, 2.803], "section": "cvl-board-map" }], "mapPathCosts": [{ "id": 0, "cost": 3, "between": null, "box": [28.775, 25.679, 3.115, 4.613], "section": "cvl-board-map" }, { "id": 1, "cost": 2, "between": null, "box": [43.9, 32.065, 3.115, 4.613], "section": "cvl-board-map" }, { "id": 2, "cost": 2, "between": null, "box": [61.325, 67.048, 3.115, 4.613], "section": "cvl-board-map" }, { "id": 3, "cost": 1, "between": null, "box": [45.303, 40.427, 3.115, 4.613], "section": "cvl-board-map" }, { "id": 4, "cost": 2, "between": null, "box": [39.242, 58.926, 3.115, 4.613], "section": "cvl-board-map" }, { "id": 5, "cost": 1, "between": null, "box": [55.208, 43.495, 3.115, 4.613], "section": "cvl-board-map" }, { "id": 6, "cost": 1, "between": null, "box": [55.292, 58.398, 3.115, 4.613], "section": "cvl-board-map" }, { "id": 7, "cost": 1, "between": null, "box": [36.688, 43.111, 3.115, 4.613], "section": "cvl-board-map" }, { "id": 8, "cost": 1, "between": null, "box": [21.985, 38.115, 3.115, 4.613], "section": "cvl-board-map" }, { "id": 9, "cost": 3, "between": null, "box": [22.013, 48.419, 3.115, 4.613], "section": "cvl-board-map" }], "sketchDecks": [{ "id": 0, "box": [74.85, -0.319, 6.426, 9.213], "detected": { "square": [29.01, 7.56, 2.55, 8.56], "score": 339.4 }, "section": "cvl-board-map" }, { "id": 1, "box": [82.426, -0.175, 6.426, 9.213], "detected": { "square": [31.74, 7.81, 2.48, 8.31], "score": 299.2 }, "section": "cvl-board-map" }, { "id": 2, "box": [90.227, -0.175, 6.426, 9.213], "detected": { "square": [34.56, 7.93, 2.4, 8.06], "score": 300.2 }, "section": "cvl-board-map" }], "mapSketchSpaces": [{ "id": 0, "box": [27.064, 7.217, 6.426, 9.213], "detected": { "square": [12.01, 13.98, 2.48, 8.31], "score": 215.5 }, "section": "cvl-board-map" }, { "id": 1, "box": [28.832, 35.599, 6.426, 9.213], "detected": { "square": [12.76, 38.04, 2.25, 7.56], "score": 199.3 }, "section": "cvl-board-map" }, { "id": 2, "box": [44.433, 46.298, 6.426, 9.213], "detected": { "square": [18.2, 46.6, 2.48, 8.31], "score": 190.1 }, "section": "cvl-board-map" }, { "id": 3, "box": [61.269, 47.951, 6.426, 9.213], "detected": { "square": [24.2, 47.98, 2.48, 8.31], "score": 206.9 }, "section": "cvl-board-map" }], "ponds": [{ "id": 0, "box": [88.602, 9.781, 8.337, 8.458], "detected": { "frame": [60.23, 15.49, 2.48, 17.88], "score": 225.3 }, "section": "cvl-board-garden" }, { "id": 1, "box": [88.602, 33.323, 8.337, 8.458], "detected": { "frame": [60.23, 35.26, 2.48, 17.38], "score": 225.4 }, "section": "cvl-board-garden" }, { "id": 2, "box": [88.602, 56.865, 8.337, 8.458], "detected": { "frame": [60.23, 54.79, 2.48, 17.88], "score": 217.8 }, "section": "cvl-board-garden" }], "pondSketches": [{ "id": 0, "box": [88.244, 20.12, 9.092, 9.213], "detected": { "frame": [60.23, 15.49, 2.48, 17.88], "score": 225.3 }, "section": "cvl-board-garden" }, { "id": 1, "box": [88.244, 43.351, 9.092, 9.213], "detected": { "frame": [60.23, 35.26, 2.48, 17.38], "score": 225.4 }, "section": "cvl-board-garden" }, { "id": 2, "box": [88.244, 67.204, 9.092, 9.213], "detected": { "frame": [60.23, 54.79, 2.48, 17.88], "score": 217.8 }, "section": "cvl-board-garden" }], "garden": [{ "id": 0, "row": 0, "bed": null, "reward": null, "box": [14.956, 7.373, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 1, "row": 0, "bed": null, "reward": null, "box": [26.429, 7.373, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 2, "row": 0, "bed": null, "reward": null, "box": [39.293, 7.373, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 3, "row": 0, "bed": null, "reward": null, "box": [50.488, 7.373, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 4, "row": 0, "bed": null, "reward": null, "box": [62.915, 7.373, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 5, "row": 0, "bed": null, "reward": null, "box": [75.381, 7.373, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 6, "row": 0, "bed": null, "reward": null, "box": [14.956, 19.222, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 7, "row": 0, "bed": null, "reward": null, "box": [26.429, 19.222, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 8, "row": 0, "bed": null, "reward": null, "box": [39.293, 19.222, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 9, "row": 0, "bed": null, "reward": null, "box": [50.488, 19.222, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 10, "row": 0, "bed": null, "reward": null, "box": [62.915, 19.222, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 11, "row": 0, "bed": null, "reward": null, "box": [75.381, 19.222, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 12, "row": 1, "bed": null, "reward": null, "box": [14.956, 31.61, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 13, "row": 1, "bed": null, "reward": null, "box": [26.429, 31.61, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 14, "row": 1, "bed": null, "reward": null, "box": [39.293, 31.61, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 15, "row": 1, "bed": null, "reward": null, "box": [50.488, 31.61, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 16, "row": 1, "bed": null, "reward": null, "box": [62.915, 31.61, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 17, "row": 1, "bed": null, "reward": null, "box": [75.381, 31.61, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 18, "row": 1, "bed": null, "reward": null, "box": [14.956, 42.62, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 19, "row": 1, "bed": null, "reward": null, "box": [26.429, 42.62, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 20, "row": 1, "bed": null, "reward": null, "box": [39.293, 42.62, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 21, "row": 1, "bed": null, "reward": null, "box": [50.488, 42.62, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 22, "row": 1, "bed": null, "reward": null, "box": [62.915, 42.62, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 23, "row": 1, "bed": null, "reward": null, "box": [75.381, 42.62, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 24, "row": 2, "bed": null, "reward": null, "box": [14.956, 54.217, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 25, "row": 2, "bed": null, "reward": null, "box": [26.429, 54.217, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 26, "row": 2, "bed": null, "reward": null, "box": [39.293, 54.217, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 27, "row": 2, "bed": null, "reward": null, "box": [50.488, 54.217, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 28, "row": 2, "bed": null, "reward": null, "box": [62.915, 54.217, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 29, "row": 2, "bed": null, "reward": null, "box": [75.381, 54.217, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 30, "row": 2, "bed": null, "reward": null, "box": [14.956, 66.401, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 31, "row": 2, "bed": null, "reward": null, "box": [26.429, 66.401, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 32, "row": 2, "bed": null, "reward": null, "box": [39.293, 66.401, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 33, "row": 2, "bed": null, "reward": null, "box": [50.488, 66.401, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 34, "row": 2, "bed": null, "reward": null, "box": [62.915, 66.401, 10.878, 10.627], "section": "cvl-board-garden" }, { "id": 35, "row": 2, "bed": null, "reward": null, "box": [75.381, 66.401, 10.878, 10.627], "section": "cvl-board-garden" }], "gardenRewardTiles": [{ "id": "T", "shape": "T", "box": [0.306, 19.737, 12.069, 19.469], "detected": { "frame": [38.2, 24.81, 3.0, 16.12], "score": 355.9 }, "section": "cvl-board-garden" }, { "id": "square", "shape": "square", "box": [0.306, 38.75, 12.069, 19.469], "detected": { "frame": [38.12, 40.93, 3.15, 15.62], "score": 374.1 }, "section": "cvl-board-garden" }, { "id": "L", "shape": "L", "box": [0.306, 57.308, 12.069, 19.469], "detected": { "frame": [38.2, 56.42, 3.0, 15.62], "score": 347.3 }, "section": "cvl-board-garden" }], "universityTracks": [{ "id": 0, "track": "green", "spaces": [[5.636, 8.331, 4.176, 5.739], [13.199, 8.331, 4.176, 5.739], [17.258, 8.331, 4.176, 5.739], [21.318, 8.331, 4.176, 5.739], [25.377, 8.331, 4.176, 5.739], [29.436, 8.331, 4.176, 5.739], [33.495, 8.331, 4.176, 5.739], [37.554, 8.331, 4.176, 5.739], [41.613, 8.331, 4.176, 5.739], [45.672, 8.331, 4.176, 5.739], [49.731, 8.331, 4.176, 5.739], [53.79, 8.331, 4.176, 5.739], [57.85, 8.331, 4.176, 5.739], [61.909, 8.331, 4.176, 5.739], [65.968, 8.331, 4.176, 5.739], [70.027, 8.331, 4.176, 5.739], [74.086, 8.331, 4.176, 5.739]], "multipliers": { "1x": 68.2, "2x": 76.6, "3x": 85.0, "4x": 89.3 }, "scoringTile": [79.956, 6.163, 7.768, 10.723], "detected": { "start": [65.93, 23.18], "pitch": 1.39, "spaces": 16, "circles": 23, "residual": 0.32 }, "section": "cvl-board-rest" }, { "id": 1, "track": "orange", "spaces": [[5.081, 29.885, 4.176, 5.739], [12.995, 29.885, 4.176, 5.739], [17.083, 29.885, 4.176, 5.739], [21.142, 29.885, 4.176, 5.739], [25.231, 29.885, 4.176, 5.739], [29.319, 29.885, 4.176, 5.739], [33.378, 29.885, 4.176, 5.739], [37.466, 29.885, 4.176, 5.739], [41.555, 29.885, 4.176, 5.739], [45.614, 29.885, 4.176, 5.739], [49.702, 29.885, 4.176, 5.739], [53.79, 29.885, 4.176, 5.739], [57.85, 29.885, 4.176, 5.739], [61.938, 29.885, 4.176, 5.739], [66.026, 29.885, 4.176, 5.739], [70.114, 29.885, 4.176, 5.739], [74.174, 29.885, 4.176, 5.739]], "multipliers": { "1x": 68.2, "2x": 76.6, "3x": 85.0, "4x": 89.3 }, "scoringTile": [79.868, 27.297, 7.768, 10.723], "detected": { "start": [65.75, 40.55], "pitch": 1.397, "spaces": 16, "circles": 32, "residual": 0.39 }, "section": "cvl-board-rest" }, { "id": 2, "track": "purple", "spaces": [[5.081, 50.479, 4.176, 5.739], [13.083, 50.479, 4.176, 5.739], [17.171, 50.479, 4.176, 5.739], [21.23, 50.479, 4.176, 5.739], [25.289, 50.479, 4.176, 5.739], [29.348, 50.479, 4.176, 5.739], [33.437, 50.479, 4.176, 5.739], [37.496, 50.479, 4.176, 5.739], [41.555, 50.479, 4.176, 5.739], [45.643, 50.479, 4.176, 5.739], [49.702, 50.479, 4.176, 5.739], [53.761, 50.479, 4.176, 5.739], [57.82, 50.479, 4.176, 5.739], [61.909, 50.479, 4.176, 5.739], [65.968, 50.479, 4.176, 5.739], [70.027, 50.479, 4.176, 5.739], [74.086, 50.479, 4.176, 5.739]], "multipliers": { "1x": 68.2, "2x": 76.6, "3x": 85.0, "4x": 89.3 }, "scoringTile": [79.956, 48.107, 7.768, 10.723], "detected": { "start": [65.75, 58.57], "pitch": 1.393, "spaces": 16, "circles": 31, "residual": 0.43 }, "section": "cvl-board-rest" }], "achievements": [{ "id": 0, "tile": [91.052, 27.297, 7.768, 10.723], "detected": { "square": [94.41, 30.86, 2.78, 9.32], "score": 222.5 }, "claims": [{ "points": 6, "box": [90.644, 39.086, 2.687, 3.678] }, { "points": 3, "box": [93.505, 39.086, 2.687, 3.678] }, { "points": 1, "box": [96.367, 39.086, 2.687, 3.678] }], "section": "cvl-board-rest" }, { "id": 1, "tile": [90.936, 45.555, 7.768, 10.723], "detected": { "square": [94.37, 46.1, 2.78, 9.32], "score": 216.7 }, "claims": [{ "points": 6, "box": [90.644, 57.512, 2.687, 3.678] }, { "points": 3, "box": [93.505, 57.512, 2.687, 3.678] }, { "points": 1, "box": [96.367, 57.512, 2.687, 3.678] }], "section": "cvl-board-rest" }, { "id": 2, "tile": [90.702, 64.413, 7.768, 10.723], "detected": { "square": [94.22, 61.59, 2.93, 9.82], "score": 211.5 }, "claims": [{ "points": 6, "box": [90.644, 75.794, 2.687, 3.678] }, { "points": 3, "box": [93.505, 75.794, 2.687, 3.678] }, { "points": 1, "box": [96.367, 75.794, 2.687, 3.678] }], "section": "cvl-board-rest" }, { "id": 3, "tile": [90.936, 82.372, 7.768, 10.723], "detected": { "square": [94.37, 76.83, 2.78, 9.32], "score": 186.0 }, "claims": [{ "points": 6, "box": [90.644, 94.28, 2.687, 3.678] }, { "points": 3, "box": [93.505, 94.28, 2.687, 3.678] }, { "points": 1, "box": [96.367, 94.28, 2.687, 3.678] }], "section": "cvl-board-rest" }], "turnOrderSpaces": [{ "id": 0, "box": [17.925, 84.93, 4.256, 4.306], "section": "cvl-board-garden" }, { "id": 1, "box": [23.988, 84.93, 4.256, 4.306], "section": "cvl-board-garden" }, { "id": 2, "box": [29.947, 84.93, 4.256, 4.306], "section": "cvl-board-garden" }, { "id": 3, "box": [35.958, 84.93, 4.256, 4.306], "section": "cvl-board-garden" }], "turnOrderTile": [{ "id": 0, "box": [17.659, 90.527, 22.872, 7.535], "detected": { "frame": [42.55, 84.01, 5.78, 6.3], "score": 310.4 }, "section": "cvl-board-garden" }], "lensDisplay": [{ "id": 0, "box": [45.168, 86.134, 10.561, 10.723], "detected": { "circle": [49.42, 79.97, 2.78, 9.32], "score": 299.5 }, "section": "cvl-board-garden" }, { "id": 1, "box": [56.801, 86.445, 10.561, 10.723], "detected": { "circle": [52.35, 80.23, 2.78, 9.32], "score": 314.1 }, "section": "cvl-board-garden" }, { "id": 2, "box": [69.585, 86.134, 10.561, 10.723], "detected": { "circle": [55.5, 79.72, 2.93, 9.82], "score": 409.8 }, "section": "cvl-board-garden" }, { "id": 3, "box": [82.369, 86.134, 10.561, 10.723], "detected": { "circle": [58.72, 79.72, 2.93, 9.82], "score": 370.0 }, "section": "cvl-board-garden" }], "letterDisplay": [{ "id": 0, "arch": [11.885, 75.95, 3.3, 3.618], "box": [3.709, 81.09, 19.624, 17.516], "detected": { "frame": [64.65, 76.2, 6.53, 14.11], "score": 315.0 }, "section": "cvl-board-rest" }, { "id": 1, "arch": [31.13, 76.142, 3.3, 3.618], "box": [23.303, 81.09, 19.624, 17.516], "detected": { "frame": [71.18, 76.2, 6.9, 14.11], "score": 315.0 }, "section": "cvl-board-rest" }, { "id": 2, "arch": [52.768, 76.262, 3.3, 3.618], "box": [43.92, 81.09, 19.624, 17.516], "detected": { "frame": [78.24, 76.2, 6.9, 14.11], "score": 296.0 }, "section": "cvl-board-rest" }], "letterDeck": [{ "id": 0, "box": [66.61, 81.234, 19.624, 17.516], "detected": { "frame": [86.23, 76.2, 6.45, 14.36], "score": 198.6 }, "section": "cvl-board-rest" }], "rudder": [{ "id": 0, "box": [3.171, 73.998, 15.242, 21.847], "origin": [49.902, 57.274], "centre": [10.775, 86.511], "tipRadius": [8.704, 12.475], "detected": { "circle": [3.04, 69.52, 6.53, 21.91], "score": 171.6, "ringRadiusPt": 87.0, "colourRadiusPt": 82.6, "wedgeBorders": [31, 152], "tipAngles": [30.9, 150.2, 271.3] }, "section": "cvl-board-map" }], "lund": [{ "id": 0, "box": [89.469, 60.926, 8.418, 12.053], "section": "cvl-board-map" }], "exoticDisplay": [], "scoreTrack": [], "mapLocationRings": [{ "id": "Uppsala", "box": [73.082, 39.289, 6.016, 8.612], "confidence": "high", "detected": { "centre": [1012, 405] }, "section": "cvl-board-map" }, { "id": "Gällivare", "box": [20.377, 21.314, 6.016, 8.612], "confidence": "high", "detected": { "centre": [311, 238] }, "section": "cvl-board-map" }, { "id": "Borlänge", "box": [69.398, 61.679, 6.016, 8.612], "confidence": "high", "detected": { "centre": [963, 613] }, "section": "cvl-board-map" }, { "id": "Tärnaby", "box": [27.894, 50.807, 6.016, 8.612], "confidence": "high", "detected": { "centre": [411, 512] }, "section": "cvl-board-map" }, { "id": "Boden", "box": [35.339, 25.404, 6.016, 8.612], "confidence": "high", "detected": { "centre": [510, 276] }, "section": "cvl-board-map" }, { "id": "Jokkmokk", "box": [15.037, 34.553, 6.016, 8.612], "confidence": "high", "detected": { "centre": [240, 361] }, "section": "cvl-board-map" }, { "id": "Åre", "box": [44.211, 61.356, 6.016, 8.612], "confidence": "high", "detected": { "centre": [628, 610] }, "section": "cvl-board-map" }, { "id": "Umeå", "box": [51.728, 32.938, 6.016, 8.612], "confidence": "high", "detected": { "centre": [728, 346] }, "section": "cvl-board-map" }, { "id": "sketch0", "box": [25.79, 6.351, 8.421, 12.056], "confidence": "medium", "detected": { "centre": [399, 115], "score": 183, "anchorDistance": 6 }, "section": "cvl-board-map" }, { "id": "sketch1", "box": [27.894, 35.091, 8.421, 12.056], "confidence": "medium", "detected": { "centre": [427, 382], "score": 183, "anchorDistance": 9 }, "section": "cvl-board-map" }, { "id": "sketch2", "box": [43.308, 44.564, 8.421, 12.056], "confidence": "medium", "detected": { "centre": [632, 470], "score": 183, "anchorDistance": 3 }, "section": "cvl-board-map" }, { "id": "sketch3", "box": [60.377, 46.286, 8.421, 12.056], "confidence": "medium", "detected": { "centre": [859, 486], "score": 185, "anchorDistance": 3 }, "section": "cvl-board-map" }] }, "cvl-player-board": { "instruments": [{ "id": "glasses", "box": [2.83, 48.2, 7.72, 17.48] }, { "id": "magnifier", "box": [13.97, 35.23, 7.72, 17.47] }, { "id": "microscope", "box": [31.69, 25.79, 7.72, 17.47] }, { "id": "crate", "box": [40.53, 54.93, 8.5, 16.51] }], "librarySpaces": [{ "id": "0,0", "box": [56.84, 10.88, 15.94, 27.9] }, { "id": "0,1", "box": [56.84, 39.49, 15.94, 27.9] }, { "id": "1,0", "box": [76.33, 10.88, 15.94, 27.9] }, { "id": "1,1", "box": [76.33, 39.49, 15.94, 27.9] }], "researcherNodes": [{ "id": "0,0", "box": [51.52, 1.76, 4.04, 6.46] }, { "id": "1,0", "box": [72.64, 2.64, 4.04, 6.46] }, { "id": "2,0", "box": [94.77, 1.62, 4.04, 6.46] }, { "id": "0,1", "box": [51.61, 35.83, 4.04, 6.46] }, { "id": "1,1", "box": [72.54, 36.12, 4.04, 6.46] }, { "id": "2,1", "box": [93.85, 34.51, 4.04, 6.46] }, { "id": "0,2", "box": [51.79, 71.81, 4.04, 6.46] }, { "id": "1,2", "box": [72.54, 71.81, 4.04, 6.46] }, { "id": "2,2", "box": [94.58, 70.63, 4.04, 6.46] }], "notebook": [{ "id": "anatomy", "markers": [[58.28, 79.63, 2.82, 4.51], [62.71, 79.63, 2.82, 4.51]] }, { "id": "structure", "markers": [[73.39, 79.63, 2.82, 4.51], [77.81, 79.63, 2.82, 4.51]] }, { "id": "morphology", "markers": [[88.58, 79.63, 2.82, 4.51], [93.01, 79.63, 2.82, 4.51]] }, { "id": "behavior", "markers": [[58.28, 86.2, 2.82, 4.51], [62.71, 86.2, 2.82, 4.51]] }, { "id": "growth", "markers": [[73.39, 86.2, 2.82, 4.51], [77.81, 86.2, 2.82, 4.51]] }, { "id": "development", "markers": [[88.58, 86.2, 2.82, 4.51], [93.01, 86.2, 2.82, 4.51]] }, { "id": "environment", "markers": [[58.28, 92.7, 2.82, 4.51], [62.71, 92.7, 2.82, 4.51]] }, { "id": "soil", "markers": [[73.39, 92.7, 2.82, 4.51], [77.81, 92.7, 2.82, 4.51]] }, { "id": "nutrition", "markers": [[88.58, 92.7, 2.82, 4.51], [93.01, 92.7, 2.82, 4.51]] }], "lensSlots": [{ "id": 0, "box": [0.68, 84.84, 7.83, 12.52] }, { "id": 1, "box": [8.66, 84.84, 7.83, 12.52] }, { "id": 2, "box": [17.57, 84.84, 7.83, 12.52] }, { "id": 3, "box": [25.66, 84.84, 7.83, 12.52] }, { "id": 4, "box": [33.73, 84.84, 7.83, 12.52] }, { "id": 5, "box": [41.63, 84.84, 7.83, 12.52] }], "flowerSupply": [{ "id": 1, "box": [18.8, 9.8, 6.1, 9.2] }, { "id": 2, "box": [26.8, 9.8, 6.1, 9.2] }, { "id": 3, "box": [34.8, 9.8, 6.1, 9.2] }] }, "cvl-character-boards": { "taxonomyTrack": [{ "id": 0, "box": [45.0, 65.59, 10.62, 3.99] }, { "id": 1, "box": [76.69, 72.81, 10.62, 3.99] }, { "id": 2, "box": [75.43, 86.42, 10.62, 3.99] }, { "id": 3, "box": [42.79, 92.8, 10.62, 3.99] }, { "id": 4, "box": [12.25, 85.28, 10.62, 3.99] }, { "id": 5, "box": [13.62, 72.19, 10.62, 3.99] }] } };

/** gameinfos.jsonc player_colors (yellow, red, blue, purple, rulebook p.3 order) = column of the colour in cvl-pieces. [VERIFY] column order of cvl-basic-lenses. */
const PLAYER_COLOURS = ['eba30d', 'e62a28', '23b5cc', '6a2381'];
/** The board is cropped (score track removed) and split in 3 sheets, left to right; each is a slot host with the same id. */
const BOARD_SECTIONS = ['cvl-board-map', 'cvl-board-garden', 'cvl-board-rest'];
/** px per sprite px of the board sections: the map (1330 px sprite) is 740 px wide (_Table.scss --board-scale). */
const BOARD_SCALE = 740 / 1330;
/** Width in px of a deck shown in a display row. */
const ROW_DECK_WIDTH = 60;
/**
 * Flower tile size in px in the player board's tray compartments: the player board is 740 - 20 px (whiteblock
 * padding) minus the character board share (_Table.scss .cvl-player-boards) = ~583 x 365 px; a compartment is
 * 6.1 x 9.2 % (~35 x 33 px): the square tiles fill its height, flush (DiscardDeck without shift).
 */
const FLOWER_PX = 33;
/** Flower pile counter diameter in px (bga-cards sizes it in % of the card's width + height). */
const FLOWER_COUNTER_PX = 18;
/** Deck location (gamedatas.decks) => sprite sheet whose back the pile shows. */
const DECK_SHEETS = {
    sampleDeck: 'cvl-samples', sketchDeck: 'cvl-sketches', exoticDeck: 'cvl-exotic-samples', lensSupply: 'cvl-upgraded-lenses',
    turnOrderStack: 'cvl-turn-order-tiles', voyageDeck: 'cvl-voyages', letterDeck: 'cvl-letters', bookDeck: 'cvl-books',
};
/**
 * Colour column of a player colour code: the exact match, else the nearest of the 4 piece colours by hue (tables
 * created before the colours changed, or any other colour code BGA hands out). Without this every unknown code
 * fell back to column 0 (yellow).
 */
function nearestColour(code) {
    if (!code) {
        return 0;
    }
    const exact = PLAYER_COLOURS.indexOf(code.toLowerCase());
    if (exact >= 0) {
        return exact;
    }
    const hsl = (hex) => {
        const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.substring(i, i + 2), 16) / 255);
        const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
        let h = 0;
        if (d) {
            h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
        }
        return { h: (h * 60 + 360) % 360, l: (max + min) / 2, s: d };
    };
    const c = hsl(code);
    const dist = (o) => {
        const t = hsl(o);
        const dh = Math.min(Math.abs(c.h - t.h), 360 - Math.abs(c.h - t.h));
        return dh + Math.abs(c.l - t.l) * 60;
    };
    return PLAYER_COLOURS.reduce((best, o, i) => dist(o) < dist(PLAYER_COLOURS[best]) ? i : best, 0);
}
class Table {
    constructor(game) {
        this.game = game;
        /**
         * bga-cards decks by element id, kept across refreshes: a refresh re-attaches the same element and only updates
         * its count / cards, so decks don't flash (destroying and recreating them did, e.g. on Undo).
         */
        this.decks = {};
        /** Element ids the player can click (class cvl-selectable) / has selected (cvl-selected); kept across refreshes. */
        this.selectable = [];
        this.selected = [];
        /** The sample being placed by the current player (PlaceSampleAction): its library space and rotation. */
        this.samplePlacement = null;
        /** Called with the id of a clicked selectable element (set by the client states). */
        this.onSelect = null;
        /**
         * Colour column (gameinfos order) of a player's pieces. Player id 0 = the setup card's dummy pieces (2-3 players):
         * "one set of unused player markers" (rulebook p.7), so the first colour no player has.
         */
        this.colourIndex = (playerId) => {
            if (!playerId) {
                const used = Object.values(this.data.players).map(p => nearestColour(p.color));
                return Math.max(0, PLAYER_COLOURS.findIndex((_, i) => !used.includes(i)));
            }
            return nearestColour(this.data.players[playerId]?.color);
        };
        this.flowerManager = new BgaCards.Manager({
            type: 'cvl-flower-card',
            animationManager: this.game.animationManager,
            cardWidth: FLOWER_PX,
            cardHeight: FLOWER_PX,
            getId: (tile) => `cvl-tile-${tile.id}`,
            isCardVisible: () => true,
            setupFrontDiv: (tile, div) => {
                div.classList.add('cvl-sprite', 'cvl-flower');
                div.dataset.sheet = 'cvl-flowers';
                div.dataset.index = `${flowerIndex(tile, this.colourIndex(tile.owner ?? 0))}`;
            },
        });
        document.getElementById('cvl-game').insertAdjacentHTML('beforeend', `
            <div id="cvl-table">
                <div id="cvl-board-toolbar"></div>
                <div id="cvl-board-area" data-view="all">
                    ${BOARD_SECTIONS.map(s => `<div id="${s}" class="cvl-board-section cvl-sprite cvl-slot-host" data-sheet="${s}" data-index="0"></div>`).join('')}
                    <div id="cvl-displays"></div>
                </div>
                <div id="cvl-player-areas"></div>
            </div>
        `);
        document.getElementById('cvl-table').addEventListener('click', (event) => {
            const element = event.target.closest('.cvl-selectable');
            if (element && this.onSelect) {
                event.stopPropagation();
                this.onSelect(element.id);
            }
        });
        this.render();
    }
    /** Redraws the table from gamedatas (after a notification changed it); the selection is kept. */
    async refresh() {
        const before = this.positions();
        // deck elements are detached here (with their cards) and re-attached by render()
        for (const section of BOARD_SECTIONS) {
            document.getElementById(section).innerHTML = '';
        }
        for (const id of ['cvl-displays', 'cvl-board-toolbar', 'cvl-player-areas']) {
            document.getElementById(id).innerHTML = '';
        }
        this.render();
        await this.animateMoves(before);
    }
    /**
     * Movable things and their screen position: wooden pieces with an animKey, and tiles (id cvl-tile-<id>) outside
     * bga-cards stocks (those animate themselves).
     */
    positions() {
        const result = new Map();
        document.querySelectorAll('#cvl-table [data-anim-key], #cvl-table .cvl-tile[id^="cvl-tile-"]').forEach(element => {
            if (!element.closest('.card-stock')) {
                result.set(element.dataset.animKey ?? element.id, element.getBoundingClientRect());
            }
        });
        return result;
    }
    /**
     * FLIP: everything that is somewhere else after a redraw slides from its old place to its new one (the explorer
     * along the map, the researcher to its globe, speech tokens along a track, lenses to an instrument, a sample into
     * the library, ...). New and removed things just appear / disappear.
     */
    async animateMoves(before) {
        if (!this.game.bga.gameui.bgaAnimationsActive()) {
            return;
        }
        const duration = this.game.getAnimationDuration();
        const animations = [];
        for (const [key, after] of this.positions()) {
            const old = before.get(key);
            const element = (document.querySelector(`#cvl-table [data-anim-key="${key}"]`) ?? document.getElementById(key));
            if (!old || !element || element.offsetWidth === 0) {
                continue;
            }
            // screen px -> the element's own px (zoom scales both)
            const scale = after.width / element.offsetWidth || 1;
            const dx = (old.left - after.left) / scale;
            const dy = (old.top - after.top) / scale;
            if (Math.abs(dx) < 1 && Math.abs(dy) < 1) {
                continue;
            }
            // on top of everything while it travels
            const slot = (element.closest('.cvl-slot') ?? element);
            const zIndex = slot.style.zIndex;
            slot.style.zIndex = '1000';
            const animation = element.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], { duration, easing: 'ease-in-out' });
            animations.push(animation.finished.catch(() => null).then(() => slot.style.zIndex = zIndex));
        }
        await Promise.all(animations);
    }
    /**
     * Moves a player's taxonomy marker one space at a time (clockwise) from step `from` to step `to`, `stepMs` per
     * space. The table is redrawn afterwards by the caller, so the marker ends on its rendered space.
     */
    async animateTaxonomy(playerId, from, to, stepMs) {
        const slot = document.getElementById(`cvl-taxonomy-${playerId}`);
        const track = SLOTS['cvl-character-boards']?.['taxonomyTrack'] ?? [];
        if (!slot || !track.length || to <= from) {
            return;
        }
        slot.style.transition = `left ${stepMs}ms ease-in-out, top ${stepMs}ms ease-in-out`;
        for (let step = from + 1; step <= to; step++) {
            const [x, y] = track[step % track.length].box;
            slot.style.left = `${x}%`;
            slot.style.top = `${y}%`;
            await new Promise(resolve => setTimeout(resolve, stepMs));
        }
    }
    /** Marks elements (by id) as selectable / selected; `onSelect` receives the clicks. */
    setSelection(selectable, selected = []) {
        this.selectable = selectable;
        this.selected = selected;
        this.applySelection();
    }
    clearSelection() {
        this.setSelection([]);
        this.onSelect = null;
    }
    applySelection() {
        document.querySelectorAll('#cvl-table .cvl-selectable, #cvl-table .cvl-selected').forEach(e => e.classList.remove('cvl-selectable', 'cvl-selected'));
        this.selectable.forEach(id => document.getElementById(id)?.classList.add('cvl-selectable'));
        this.selected.forEach(id => document.getElementById(id)?.classList.add('cvl-selected'));
    }
    get data() {
        return this.game.gamedatas;
    }
    pieceColour(playerId) {
        return this.colourIndex(playerId);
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
    /** Board slots carry the section (sheet) they are in; positions are % of that section. */
    sectionOf(slot) {
        return document.getElementById(slot.section ?? BOARD_SECTIONS[0]);
    }
    /** Place on the board: the slot's section is the host. */
    onBoard(slot, box, content, classes) {
        return this.place(this.sectionOf(slot), box, content, classes);
    }
    /** Fill a group's slots (by index) with items, or show the items in a labelled row if the group has no positions. */
    board(group, label, items, render, slotOf = (_, i) => i, deck) {
        const slots = this.slots('cvl-board', group);
        if (slots) {
            items.forEach((item, i) => {
                const slot = slots[slotOf(item, i)];
                if (slot) {
                    this.onBoard(slot, slot.box, render(item), `cvl-slot-${group}`);
                }
            });
        }
        else {
            this.row(document.getElementById('cvl-displays'), `cvl-${group}`, label, items.map(render), deck);
        }
    }
    /** A labelled row of items; `deck` (a deck location) puts that face-down deck, with its bga-cards counter, first. */
    row(parent, id, label, items, deck) {
        const row = document.createElement('div');
        row.id = id;
        row.classList.add('cvl-row');
        row.innerHTML = `<div class="cvl-row-label cvl-banner">${label}</div><div class="cvl-row-items"></div>`;
        const content = row.querySelector('.cvl-row-items');
        if (deck && DECK_SHEETS[deck]) {
            content.append(this.rowDeck(`cvl-deck-${deck}`, DECK_SHEETS[deck], this.data.decks[deck] ?? 0));
        }
        content.append(...items);
        parent.appendChild(row);
    }
    render() {
        this.renderBoard();
        for (const playerId of this.data.turnOrder) {
            this.renderPlayer(Number(playerId));
        }
        this.applySelection();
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
        for (const tile of this.tilesIn('university')) {
            const slot = tracks?.[arg(tile)];
            slot?.scoringTile && this.onBoard(slot, slot.scoringTile, t(tile), 'cvl-slot-scoring');
        }
        for (const tile of this.tilesIn('achievement')) {
            // red side = the scoring tile's back in cvl-scoring-tiles [VERIFY]
            const div = sprite('cvl-scoring-tiles', tile.typeArg - 1, { back: true, id: `cvl-tile-${tile.id}`, classes: 'cvl-tile cvl-tile-Scoring' });
            const slot = achievements?.[arg(tile)];
            slot?.tile && this.onBoard(slot, slot.tile, div, 'cvl-slot-achievement');
        }
        // garden flowers (setup card dummies at 2-3 players; players' flowers later)
        const garden = this.slots('cvl-board', 'garden');
        for (const tile of this.tilesIn('garden')) {
            const div = t(tile); // the flower token sprite is in its owner's colour (dummies: the unused colour)
            const slot = garden?.[arg(tile)];
            slot && this.onBoard(slot, slot.box, div, 'cvl-slot-garden');
        }
        // one-time reward spaces: a click target each (OneTimeRewardAction), with the marker of whoever took it
        const rewardSlots = this.slots('cvl-board', 'mapOneTimeRewards') ?? [];
        for (const slot of rewardSlots) {
            const playerId = this.data.oneTimeRewards?.[slot.location]?.[`${slot.space}`];
            const element = this.onBoard(slot, slot.box, playerId !== undefined ? this.marker(Number(playerId)) : null, 'cvl-slot-marker cvl-slot-one-time');
            element.id = Table.oneTimeId(slot.location, slot.space);
        }
        // map nodes (sample / sketch locations, Lund): click targets for explorer moves (ExploreAction)
        for (const node of this.mapNodes()) {
            const slot = this.explorerSlot(node);
            if (slot) {
                // sample locations and Lund are round rings; sketch locations are square sketch spaces
                const shape = node.startsWith('sketch') ? 'cvl-slot-node-sketch' : 'cvl-slot-node-ring';
                this.onBoard(slot, slot.box, null, `cvl-slot-node ${shape}`).id = Table.nodeId(node);
            }
        }
        // turn order: markers on the spaces above the top tile
        const toSlots = this.slots('cvl-board', 'turnOrderSpaces') ?? [];
        for (const [playerId, space] of Object.entries(this.data.turnOrderSpaces ?? {})) {
            const slot = toSlots[space];
            slot && this.onBoard(slot, slot.box, this.marker(Number(playerId)), 'cvl-slot-marker cvl-slot-turn-order-marker');
        }
        // decks on their printed spaces (backs + count): turn order tiles, sketches (3 piles, rulebook p.6 step 8), letters
        const toTile = this.slots('cvl-board', 'turnOrderTile')?.[0];
        if (toTile) {
            // counter at the bottom: the centre is covered by the face-up tile's reward spaces
            this.deck(toTile, 'cvl-turn-order-deck', 'cvl-turn-order-tiles', this.data.decks['turnOrderStack'] ?? 0, 'cvl-slot-turn-order', 'bottom');
            // the top tile lies face up: the microscope's turn order tokens go on its 4 spaces (left to right)
            const top = this.data.turnOrderTile;
            if (top) {
                this.onBoard(toTile, toTile.box, t(top), 'cvl-slot-turn-order-tile');
                const [x, y, w, h] = toTile.box;
                // round spaces on the printed reward icons, measured on the punchboard: icon centres at 16 / 39 / 62 /
                // 85 % of the tile width and 45 % of its height, icons ~19 % of the tile width. The slot is a square
                // in px: its height in % is converted with the section's aspect ratio.
                const [sectionW, sectionH] = SHEETS[toTile.section]?.size ?? [1, 1];
                const sw = w * 0.19;
                const sh = sw * sectionW / sectionH;
                [0.16, 0.39, 0.62, 0.85].forEach((centre, space) => {
                    const playerId = this.data.nextTurnOrder?.[`${space}`];
                    const token = playerId ? this.piece(Number(playerId), 'turn-order', `turn-order-${playerId}`) : null;
                    const slot = this.onBoard(toTile, [x + w * centre - sw / 2, y + h * 0.45 - sh / 2, sw, sh], token, 'cvl-slot-turn-order-space');
                    slot.id = `cvl-turn-order-space-${space}`;
                });
            }
        }
        const sketchDecks = this.slots('cvl-board', 'sketchDecks') ?? [];
        const sketchCount = this.data.decks['sketchDeck'] ?? 0;
        sketchDecks.forEach((slot, i) => {
            // one shared deck in the rules engine, shown as 3 piles: split the count as evenly as possible
            const pile = Math.floor(sketchCount / sketchDecks.length) + (i < sketchCount % sketchDecks.length ? 1 : 0);
            this.deck(slot, `cvl-sketch-deck-${i}`, 'cvl-sketches', pile, 'cvl-slot-sketch-deck');
        });
        const letterDeck = this.slots('cvl-board', 'letterDeck')?.[0];
        if (letterDeck) {
            this.deck(letterDeck, 'cvl-letter-deck', 'cvl-letters', this.data.decks['letterDeck'] ?? 0, 'cvl-slot-letter-deck');
        }
        // rudder in its cut-out: 3 arms, 120 deg per step (rulebook p.23 "Turn the rudder"), random start (setup).
        // Unrotated, the arm tips already line up with the borders of the red / green / blue wedges; the sprite turns
        // around its pivot (slot `origin`, % of the sprite), which sits on the centre of the cut-out.
        const rudder = this.slots('cvl-board', 'rudder')?.[0];
        if (rudder) {
            const div = singlePieceSprite('rudder');
            if (rudder.origin) {
                div.style.transformOrigin = `${rudder.origin[0]}% ${rudder.origin[1]}%`;
            }
            div.style.rotate = `${((this.data.rudder ?? 0) % 3) * 120}deg`;
            const slot = this.onBoard(rudder, rudder.box, div, 'cvl-slot-rudder');
            if (rudder.centre) {
                // the cut-out centre (% of the section), for the layout spec: the pivot must sit on it
                slot.dataset.centre = `${rudder.centre[0]},${rudder.centre[1]}`;
            }
        }
        // explorers, grouped per location: Lund on its ring, sketch locations on their sketch slot, sample locations on
        // their tile
        const byLocation = {};
        for (const playerId of this.data.turnOrder) {
            const location = this.data.pieces[`${playerId}`]?.explorer ?? 'Lund';
            (byLocation[location] ?? (byLocation[location] = [])).push(Number(playerId));
        }
        for (const [location, players] of Object.entries(byLocation)) {
            const slot = this.explorerSlot(location);
            if (slot) {
                const explorers = document.createElement('div');
                explorers.classList.add('cvl-explorers');
                explorers.append(...players.map(p => this.piece(p, 'explorer', `explorer-${p}`)));
                this.onBoard(slot, slot.box, explorers, 'cvl-slot-explorers');
            }
        }
        // The score track is cropped from the board art: scores are shown in the player panels (BGA score counter).
        // speech tokens on the university tracks (lecture_<track> = space index, 0 = leftmost)
        const trackNames = ['green', 'orange', 'purple'];
        (tracks ?? []).forEach((track, i) => {
            const bySpace = {};
            for (const playerId of this.data.turnOrder) {
                const pos = Number(this.data.players[playerId]?.[`lecture_${trackNames[i]}`] ?? 0);
                (bySpace[pos] ?? (bySpace[pos] = [])).push(Number(playerId));
            }
            for (const [pos, players] of Object.entries(bySpace)) {
                const box = track.spaces?.[Number(pos)];
                box && this.stack(this.sectionOf(track), box, players.map(p => this.piece(p, 'speech', `speech-${p}-${trackNames[i]}`)), 'cvl-slot-speech');
            }
        });
        // remaining displays (no board slots in the estimates)
        const d = document.getElementById('cvl-displays');
        this.row(d, 'cvl-voyage-display', _('Voyage cards'), this.cardsIn('voyageDisplay').map(c), 'voyageDeck');
        this.row(d, 'cvl-book-display', _('Books'), this.cardsIn('bookDisplay').map(c), 'bookDeck');
        this.renderToolbar();
    }
    /** Above the board: the round, and buttons to show the whole board or one of its sections. */
    renderToolbar() {
        const toolbar = document.getElementById('cvl-board-toolbar');
        toolbar.innerHTML = `<div id="cvl-round" class="cvl-banner">${_('Round')} ${this.data.round} / 5</div><div class="cvl-board-views"></div>`;
        const area = document.getElementById('cvl-board-area');
        const views = [['all', _('All')], ['map', _('Map')], ['garden', _('Garden')], ['universities', _('Universities')]];
        const buttons = views.map(([view, label]) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.view = view;
            button.innerText = label;
            button.classList.add('bgabutton', view === area.dataset.view ? 'bgabutton_blue' : 'bgabutton_gray');
            button.addEventListener('click', () => {
                area.dataset.view = view;
                buttons.forEach(b => {
                    b.classList.toggle('bgabutton_blue', b === button);
                    b.classList.toggle('bgabutton_gray', b !== button);
                });
            });
            return button;
        });
        toolbar.querySelector('.cvl-board-views').append(...buttons);
    }
    /**
     * The board slot an explorer stands on: 'Lund' = the start ring, a sample location name = its tile, a sketch
     * location ('sketch<n>' or 'sketch-<n>', n = 0-3) = its sketch slot.
     */
    explorerSlot(location) {
        if (location === 'Lund') {
            return this.slots('cvl-board', 'lund')?.[0] ?? null;
        }
        // sketch locations: the sketch space itself (as big as the sketch lying there)
        const sketch = /^sketch-?(\d+)$/i.exec(location);
        if (sketch) {
            return this.slots('cvl-board', 'mapSketchSpaces')?.[Number(sketch[1])] ?? null;
        }
        // sample locations: the coloured ring with the arrow (slot group mapLocationRings); else the sample tile
        const ring = this.slots('cvl-board', 'mapLocationRings')?.find(s => s.id === location);
        if (ring) {
            return ring;
        }
        return this.slots('cvl-board', 'mapSamples')?.find(s => s.name === location) ?? null;
    }
    /** Map nodes: the 8 sample locations, the 4 sketch locations ("sketch<n>") and Lund. */
    mapNodes() {
        const samples = (this.slots('cvl-board', 'mapSamples') ?? []).map(s => s.name);
        const sketches = (this.slots('cvl-board', 'mapSketchSpaces') ?? []).map((_, i) => `sketch${i}`);
        return [...samples, ...sketches, 'Lund'];
    }
    /** Element id of a map node's click target (location names may contain non-ASCII letters: encoded). */
    static nodeId(node) {
        return `cvl-node-${encodeURIComponent(node).replace(/%/g, '_')}`;
    }
    static oneTimeId(location, space) {
        return `cvl-one-time-${encodeURIComponent(location).replace(/%/g, '_')}-${space}`;
    }
    static librarySpaceId(playerId, space) {
        return `cvl-library-${playerId}-${space.replace(',', '-')}`;
    }
    static globeId(playerId, globe) {
        return `cvl-globe-${playerId}-${globe.replace(',', '-')}`;
    }
    /** Size in px (before zoom) of a board slot box: sections are drawn at BOARD_SCALE x their sprite size. */
    slotPx(slot, box) {
        const size = SHEETS[slot.section ?? BOARD_SECTIONS[0]]?.size ?? [1, 1];
        return [box[2] / 100 * size[0] * BOARD_SCALE, box[3] / 100 * size[1] * BOARD_SCALE];
    }
    /** A face-down deck on a board slot: a bga-cards Deck (built-in counter) drawn at the slot's size. */
    deck(slot, id, sheet, count, classes, counterPosition = 'center') {
        const cached = this.decks[id];
        const element = cached?.element ?? document.createElement('div');
        element.id = id;
        this.onBoard(slot, slot.box, element, classes);
        if (cached) {
            this.updateCount(cached.stock, count);
        }
        else {
            const [w, h] = this.slotPx(slot, slot.box);
            this.decks[id] = { element, stock: this.game.pileManager.createDeck(element, sheet, count, w, h, counterPosition) };
        }
    }
    /** A face-down deck in a row (displays without a board position): a bga-cards Deck with its counter. */
    rowDeck(id, sheet, count) {
        const cached = this.decks[id];
        if (cached) {
            this.updateCount(cached.stock, count);
            return cached.element;
        }
        const element = document.createElement('div');
        element.id = id;
        element.classList.add('cvl-row-deck');
        this.decks[id] = { element, stock: null };
        // created once the row is in the DOM (bga-cards needs the element there)
        setTimeout(() => this.decks[id].stock = this.game.pileManager.createDeck(element, sheet, count, ROW_DECK_WIDTH));
        return element;
    }
    updateCount(stock, count) {
        if (stock && stock.getCardNumber() !== count) {
            stock.setCardNumber(count);
        }
    }
    /** Player marker (wooden disc); player id 0 = setup card dummy. */
    marker(playerId, animKey) {
        return this.piece(playerId, 'marker', animKey);
    }
    /** A wooden piece; `animKey` (stable across redraws) lets refresh() slide it to its new place (animateMoves). */
    piece(playerId, kind, animKey) {
        const div = pieceSprite(kind, this.pieceColour(playerId));
        if (animKey) {
            div.dataset.animKey = animKey;
        }
        return div;
    }
    /**
     * A box (% of the player board) for a piece `widthPct` wide (% of the board width), keeping the sprite's
     * proportions; `anchorY` = which part of the piece sits on `y` (0.5 = its centre, 1 = its bottom).
     */
    pieceBox(sheet, x, y, widthPct, anchorY) {
        const [sw, sh] = SHEETS[sheet]?.size ?? [1, 1];
        const [bw, bh] = SHEETS['cvl-player-board']?.size ?? [1, 1];
        const heightPct = widthPct * (sh / sw) * (bw / bh);
        return [x - widthPct / 2, y - heightPct * anchorY, widthPct, heightPct];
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
        area.classList.add('cvl-player-area', 'whiteblock');
        area.style.setProperty('--player-color', `#${player.color}`);
        // header: name on the rulebook banner, then the resource counters (token art + number)
        const counter = (key, sheet, index, label) => `
            <div class="cvl-counter" data-res="${key}" title="${label}">
                <div class="cvl-sprite cvl-counter-icon" data-sheet="${sheet}" data-index="${index}"></div>
                <span id="cvl-${key}-${playerId}" class="cvl-counter-value">${player[key] ?? 0}</span>
            </div>`;
        area.innerHTML = `
            <div class="cvl-player-header">
                <div class="cvl-player-name cvl-banner"></div>
                <div class="cvl-counters">
                    ${counter('containers', 'cvl-resources', 1, _('Containers'))}
                    ${counter('tools', 'cvl-resources', 0, _('Tools'))}
                    ${counter('coins', 'cvl-coins', 0, _('Coins'))}
                </div>
            </div>
            <div class="cvl-player-columns">
                <div class="cvl-player-boards">
                    <div class="cvl-character-column"></div>
                    <div class="cvl-player-board-column">
                        <div id="cvl-player-board-${playerId}" class="cvl-player-board cvl-sprite cvl-slot-host" data-sheet="cvl-player-board" data-index="0"></div>
                    </div>
                </div>
                <div class="cvl-player-side"></div>
            </div>`;
        area.querySelector('.cvl-player-name').innerText = player.name;
        document.getElementById('cvl-player-areas').appendChild(area);
        // character board: starter side, marked S (rulebook p.5 step 2) = the punchboard front; the base game
        // character doesn't matter (the advanced side is the back)
        const character = sprite('cvl-character-boards', this.colourIndex(playerId), { classes: 'cvl-character-board cvl-slot-host' });
        area.querySelector('.cvl-character-column').appendChild(character);
        // taxonomy marker: a player marker on its taxonomy track space (counter `taxonomy`, 0 = top / start, clockwise)
        const taxonomy = SLOTS['cvl-character-boards']?.['taxonomyTrack'] ?? [];
        if (taxonomy.length) {
            const space = taxonomy[((Number(player.taxonomy) || 0) % taxonomy.length + taxonomy.length) % taxonomy.length];
            this.place(character, space.box, this.marker(playerId, `taxonomy-${playerId}`), 'cvl-slot-marker cvl-slot-taxonomy').id = `cvl-taxonomy-${playerId}`;
        }
        const board = area.querySelector('.cvl-player-board');
        const t = (tile) => tileSprite(tile, this.colourIndex);
        const slots = (group) => SLOTS['cvl-player-board']?.[group] ?? [];
        // work table: click targets on the instruments (lens placement), lenses on instruments / crate, available
        // lenses in the slots at the bottom
        for (const slot of slots('instruments').filter(s => s.id !== 'crate')) {
            this.place(board, slot.box, null, 'cvl-slot-instrument').id = `cvl-instrument-${playerId}-${slot.id}`;
        }
        for (const tile of this.tilesIn('workTable', pid)) {
            const slot = slots('instruments').find(s => s.id === tile.position);
            slot && this.place(board, slot.box, t(tile), 'cvl-slot-lens cvl-slot-lens-instrument');
        }
        this.tilesIn('lensPool', pid).forEach((tile, i) => {
            const slot = slots('lensSlots')[i];
            slot && this.place(board, slot.box, t(tile), 'cvl-slot-lens');
        });
        // library: a click target per space (PlaceSampleAction), samples on their space turned `side` quarter turns
        // clockwise, a player marker on every covered corner (corner position = printed corner + rotation)
        for (const slot of slots('librarySpaces')) {
            this.place(board, slot.box, null, 'cvl-slot-library-space').id = Table.librarySpaceId(playerId, slot.id);
        }
        for (const tile of this.tilesIn('library', pid)) {
            const slot = slots('librarySpaces').find(s => s.id === tile.position);
            if (!slot) {
                continue;
            }
            const div = t(tile);
            div.style.rotate = `${(tile.side ?? 0) * 90}deg`;
            this.place(board, slot.box, div, 'cvl-slot-sample');
            const [x, y, w, h] = slot.box;
            const size = 0.2;
            for (const corner of this.data.coveredCorners?.[`${tile.id}`] ?? []) {
                const position = (Number(corner) + (tile.side ?? 0)) % 4;
                const cx = position === 1 || position === 2 ? x + w * (1 - size) : x;
                const cy = position >= 2 ? y + h * (1 - size) : y;
                this.place(board, [cx, cy, w * size, h * size], this.marker(playerId), 'cvl-slot-marker cvl-slot-covered-corner');
            }
        }
        // a sample waiting to be placed (starting sample, a taken sample): pre-placed on the first free library space;
        // while its owner places it (PlaceSampleAction), on the chosen space and rotation, with the rotate buttons
        const pending = this.tilesIn('newSample', pid);
        if (pending.length) {
            const taken = this.tilesIn('library', pid).map(tile => tile.position);
            const free = slots('librarySpaces').map(s => s.id).filter(id => !taken.includes(id));
            // PlaceSampleAction places one sample at a time: only the first pending one gets the chosen space and rotate
            // controls. `free` follows the library space order (LibraryRules::SPACES), as the server's free spaces do.
            pending.forEach((tile, i) => {
                const placing = this.samplePlacement?.playerId === playerId && i === 0 ? this.samplePlacement : null;
                const slot = slots('librarySpaces').find(s => s.id === (placing?.space ?? free[i]));
                if (!slot) {
                    return;
                }
                const div = t(tile);
                div.style.rotate = `${(placing?.rotation ?? 0) * 90}deg`;
                const element = this.place(board, slot.box, div, 'cvl-slot-sample cvl-slot-sample-pending');
                if (placing) {
                    element.insertAdjacentHTML('beforeend', `
                        <div id="cvl-rotate-controls">
                            <button id="cvl-rotate-left" class="bgabutton bgabutton_gray"><i class="fa6 fa6-arrow-rotate-left"></i></button>
                            <button id="cvl-rotate-right" class="bgabutton bgabutton_gray"><i class="fa6 fa6-arrow-rotate-right"></i></button>
                        </div>`);
                    const rotate = (delta) => (e) => {
                        e.stopPropagation();
                        placing.rotation = (placing.rotation + delta + 4) % 4;
                        div.style.rotate = `${placing.rotation * 90}deg`;
                    };
                    element.querySelector('#cvl-rotate-left').addEventListener('click', rotate(-1));
                    element.querySelector('#cvl-rotate-right').addEventListener('click', rotate(1));
                }
            });
        }
        // researcher globes: click targets (ResearchAction)
        for (const globe of slots('researcherNodes')) {
            this.place(board, globe.box, null, 'cvl-slot-globe').id = Table.globeId(playerId, globe.id);
        }
        // researcher: twice the old size (1.1 x the globe width), standing on its globe (feet just below the centre)
        const researcher = slots('researcherNodes').find(s => s.id === this.data.pieces[pid]?.researcher);
        if (researcher) {
            const [x, y, w, h] = researcher.box;
            this.place(board, this.pieceBox('cvl-piece-researcher', x + w / 2, y + h * 0.7, w * 1.1, 1), this.piece(playerId, 'researcher', `researcher-${playerId}`), 'cvl-slot-researcher');
        }
        // notebook: knowledge markers
        for (const k of slots('notebook')) {
            const count = Number(player[`knowledge_${k.id}`] ?? 0);
            k.markers.slice(0, count).forEach((box) => this.place(board, box, this.marker(playerId), 'cvl-slot-marker'));
        }
        // turn order token on the microscope (p.5 step 6) while no lens covers it: centred in the lens hole (measured
        // on img/cvl-player-board.jpg: centre 35.5 / 37.3 %), below the printed 3× (y 27.8-30.7 %)
        if (!this.tilesIn('workTable', pid).some(t => t.position === 'microscope')) {
            this.place(board, this.pieceBox('cvl-piece-turn-order', 35.5, 37.3, 4.6, 0.5), this.piece(playerId, 'turn-order', `turn-order-${playerId}`), 'cvl-slot-turn-order-token');
        }
        const side = area.querySelector('.cvl-player-side');
        // above the player board: sketches (p.11) and fully researched samples (p.13)
        const sketches = this.tilesIn('sketches', pid);
        if (sketches.length) {
            this.row(side, `cvl-sketches-${playerId}`, _('Sketches'), sketches.map(t));
        }
        const researched = this.tilesIn('researched', pid);
        if (researched.length) {
            this.row(side, `cvl-researched-${playerId}`, _('Fully researched samples'), researched.map(t));
        }
        const discarded = this.tilesIn('discardedLenses', pid);
        if (discarded.length) {
            this.row(side, `cvl-discarded-lenses-${playerId}`, _('Discarded lenses'), discarded.map(t));
        }
        this.row(side, `cvl-books-${playerId}`, _('Unwritten books'), this.cardsIn('unwrittenBooks', pid).map(c => cardSprite(c)));
        // voyage cards with the ship on its harbour (route positions follow in P5)
        this.row(side, `cvl-voyages-${playerId}`, _('Voyage cards'), this.cardsIn('voyages', pid).map(card => {
            const div = cardSprite(card);
            if (this.data.pieces[pid]?.ships?.[`${card.id}`] !== undefined) {
                const ship = this.piece(playerId, 'ship', `ship-${playerId}-${card.id}`);
                ship.classList.add('cvl-ship-on-card');
                div.appendChild(ship);
            }
            return div;
        }));
        // ships and player markers are unlimited: no personal supply, a piece is created where it is placed
        // flower tiles: a pile per bloom count on the player board sections with 1, 2, 3 dots
        for (const section of slots('flowerSupply')) {
            const id = `cvl-flowers-${playerId}-${section.id}`;
            const tiles = this.tilesIn('flowerSupply', pid).filter(tile => tile.typeArg === Number(section.id));
            const cached = this.decks[id];
            const element = cached?.element ?? document.createElement('div');
            element.id = id;
            element.classList.add('cvl-flower-pile');
            this.place(board, section.box, element, 'cvl-slot-flowers');
            if (cached) {
                // sync the pile with gamedatas: only the changed tiles are added / removed
                const ids = tiles.map(tile => Number(tile.id));
                const current = cached.stock.getCards();
                cached.stock.removeCards(current.filter(tile => !ids.includes(Number(tile.id))));
                cached.stock.addCards(tiles.filter(tile => !current.some(c => Number(c.id) === Number(tile.id))));
                continue;
            }
            // a pile that sits flush in its compartment (no random shift / rotation), with a readable counter
            const deck = new BgaCards.DiscardDeck(this.flowerManager, element, {
                maxHorizontalShift: 0,
                maxVerticalShift: 0,
                maxRotation: 0,
                counter: { show: true, position: 'bottom', extraClasses: 'round', size: FLOWER_COUNTER_PX / (2 * FLOWER_PX) * 100 },
            });
            deck.addCards(tiles);
            this.decks[id] = { element, stock: deck };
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
        this.restart = () => { };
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
                case 'ChooseLensAction':
                    this.initChooseLens(args.action.actionArgs);
                    break;
                case 'GainRewardAction':
                    this.initGainReward(args.action.actionArgs);
                    break;
                case 'GainLensAction':
                    this.initPickTile(args.action.actionArgs.tileIds);
                    break;
                case 'TurnOrderTokenAction':
                    this.initTurnOrderToken(args.action.actionArgs);
                    break;
                case 'DiscardLensesAction':
                    this.initDiscardLenses(args.action.actionArgs);
                    break;
                case 'PlaceSampleAction':
                    this.initPlaceSample(args.action.actionArgs);
                    break;
                case 'ExploreAction':
                    this.initExplore(args.action.actionArgs);
                    break;
                case 'OneTimeRewardAction':
                    this.initOneTimeReward(args.action.actionArgs);
                    break;
                case 'InvestigateAction':
                    this.initInvestigate(args.action.actionArgs);
                    break;
                case 'ResearchAction':
                    this.initResearch(args.action.actionArgs);
                    break;
                case 'ResolveRewardsAction':
                    this.initResolveRewards(args.action.actionArgs);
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
    perform(input) {
        this.bga.actions.performAction('actPerformAction', { input: JSON.stringify(input) });
    }
    /** Selection on the table: `onSelect` receives the clicked element id; the selection is cleared on exit. */
    select(ids, onSelect, selected = []) {
        const table = this.game.table;
        table.setSelection(ids, selected);
        table.onSelect = onSelect;
        this.addExit(() => table.clearSelection());
    }
    /**
     * Place a lens: click an available lens, then a free instrument (the wild lens also asks for the action to copy,
     * 1 coin). The lens is picked where it is, on the player board.
     */
    initChooseLens(args) {
        const playerId = this.bga.players.getCurrentPlayerId();
        const lensIds = args.tileIds.map(id => `cvl-tile-${id}`);
        const instrumentIds = args.instruments.map(i => `cvl-instrument-${playerId}-${i}`);
        let tileId = null;
        const instrumentButtons = (wildAction) => {
            this.bga.statusBar.removeActionButtons();
            const labels = { glasses: _('Glasses (1×)'), magnifier: _('Magnifier (2×)'), microscope: _('Microscope (3×)') };
            for (const instrument of args.instruments) {
                this.addActionButton(labels[instrument], () => place(instrument, wildAction), { id: `cvl-instrument-button-${instrument}` });
            }
            this.addActionButton(_('Cancel'), () => this.restart(), { color: 'secondary' });
        };
        const place = (instrument, wildAction) => this.perform({ tileId, instrument, wildAction });
        const isWild = (id) => this.game.gamedatas.tiles.find(t => Number(t.id) === id)?.typeArg === 6
            && this.game.gamedatas.tiles.find(t => Number(t.id) === id)?.type === 'BasicLens';
        const chooseLens = (id) => {
            tileId = id;
            if (isWild(id)) {
                this.bga.statusBar.setTitle(_('Wild lens (1 coin): choose the action to copy'));
                this.bga.statusBar.removeActionButtons();
                for (const action of args.wildActions) {
                    this.addActionButton(`${iconHtml(action.lens)} ${_(action.name)}`, () => chooseInstrument(action.lens), { id: `cvl-wild-${action.lens}` });
                }
                this.addActionButton(_('Cancel'), () => this.restart(), { color: 'secondary' });
                this.select([], () => { }, [`cvl-tile-${id}`]);
            }
            else {
                chooseInstrument();
            }
        };
        const chooseInstrument = (wildAction) => {
            this.bga.statusBar.setTitle(_('Choose an instrument'));
            instrumentButtons(wildAction);
            this.select(instrumentIds, (id) => place(id.split('-').pop(), wildAction), [`cvl-tile-${tileId}`]);
        };
        this.restart = () => {
            tileId = null;
            this.bga.statusBar.removeActionButtons();
            this.bga.statusBar.setTitle(_('Choose a lens'));
            this.select(lensIds, (id) => chooseLens(Number(id.replace('cvl-tile-', ''))));
            this.addUndoButtons();
        };
        this.select(lensIds, (id) => chooseLens(Number(id.replace('cvl-tile-', ''))));
    }
    /** Re-adds the undo buttons after the status bar was cleared (sub-steps of a choice). */
    addUndoButtons() {
        const args = this.bga.gameui.gamedatas.gamestate.args;
        if (args?.canUndoMoves) {
            this.addActionButton(`<i class="fa6 fa6-arrow-rotate-left"></i> ${_("Undo")}`, () => this.bga.actions.performAction('actUndoLast'), { color: 'alert', classes: 'jj-undo-button' });
        }
    }
    /**
     * A reward with a choice: one button per option (tool or container, track, knowledge type, a pair of tracks, a
     * visited location, a sample corner). Options pointing at something on the table are also picked there.
     */
    initGainReward(args) {
        const onTable = {};
        args.options.forEach((option, i) => {
            let label;
            if (option.type.includes('+')) {
                label = option.type.split('+').map(t => iconHtml(t)).join(' ');
            }
            else if (option.type.startsWith('location:') || option.type.startsWith('buy:')) {
                // option.type carries the location's input key; option.name is its printed name
                const location = option.name;
                label = option.icon ? `${location} ${iconHtml(option.icon)}` : location;
                onTable[Table.nodeId(location)] = option.type;
            }
            else if (option.type.startsWith('corner:')) {
                label = option.icon ? iconHtml(option.icon) : _(option.name);
            }
            else {
                label = iconName(option.type) ? iconHtml(option.type) : _(option.name);
            }
            this.addActionButton(label, () => this.perform({ option: option.type }), { id: `cvl-reward-${i}` });
        });
        if (Object.keys(onTable).length) {
            this.select(Object.keys(onTable), (id) => this.perform({ option: onTable[id] }));
        }
    }
    /**
     * Place a sample in the library (SpecialRulings R10 / p.11): choose the orientation with buttons showing the turned
     * sample, then click a free library space on the player board.
     */
    initPlaceSample(args) {
        // the sample is pre-placed on the first free library space (Table.samplePlacement), with rotate buttons above
        // it; clicking another free space moves it there; Confirm placement sends space + rotation
        const playerId = this.bga.players.getCurrentPlayerId();
        const table = this.game.table;
        const spaceIds = args.spaces.map(s => Table.librarySpaceId(playerId, s));
        const placement = { playerId, space: args.spaces[0], rotation: 0 };
        table.samplePlacement = placement;
        const others = () => spaceIds.filter(id => id !== Table.librarySpaceId(playerId, placement.space));
        const pick = async (id) => {
            placement.space = args.spaces[spaceIds.indexOf(id)];
            table.setSelection(others(), [`cvl-tile-${args.tileId}`]);
            await table.refresh();
        };
        table.refresh().then(() => this.select(others(), pick, [`cvl-tile-${args.tileId}`]));
        // no comma in the input: see LibraryRules::fromInput
        this.addActionButton(_('Confirm placement'), () => this.perform({ space: placement.space.replace(',', '_'), rotation: placement.rotation }), { id: 'cvl-confirm-placement' });
        this.addExit(() => {
            // tear the placement UI down at once (also when no notification follows, e.g. an error)
            table.samplePlacement = null;
            table.refresh();
        });
    }
    /** Explore: click an adjacent map node to move there (paying the path cost), or stay. */
    initExplore(args) {
        // the input is the node's ASCII key (MapRules::inputKey): BGA rejects non-ASCII letters in action input
        const ids = {};
        for (const { node, key, cost } of args.moves) {
            ids[Table.nodeId(node)] = key;
        }
        // moves are picked on the map only; staying is a button (SpecialRulings R14: not in Lund)
        if (args.canStay) {
            this.addActionButton(_('Stay and investigate here'), () => this.perform({ node: '' }), { id: 'cvl-move-stay', color: 'secondary' });
        }
        this.select(Object.keys(ids), (id) => this.perform({ node: ids[id] }), [Table.nodeId(args.explorer)]);
    }
    /** First visit: click a free one-time reward space at the location (its reward in the button). */
    initOneTimeReward(args) {
        const ids = {};
        for (const { space, reward } of args.spaces) {
            ids[Table.oneTimeId(args.location, space)] = space;
            const r = typeof reward === 'string' ? { type: reward, amount: 1 } : reward;
            this.addActionButton(r ? `${r.amount} ${iconHtml(r.type)}` : `${space + 1}`, () => this.perform({ space }), { id: `cvl-one-time-button-${space}` });
        }
        this.select(Object.keys(ids), (id) => this.perform({ space: ids[id] }));
    }
    /** Investigate a sample location: the location reward, or pay containers for the sample (picked on the map). */
    initInvestigate(args) {
        const r = typeof args.reward === 'string' ? { type: args.reward, amount: 1 } : args.reward;
        this.addActionButton(r ? `${_('Location reward')}: ${r.amount} ${iconHtml(r.type)}` : _('Location reward'), () => this.perform({ choice: 'reward' }), { id: 'cvl-investigate-reward' });
        if (!args.sampleTileId) {
            return;
        }
        // the sample is always offered while a tile lies there; disabled with the reason when it can't be taken
        const button = this.addActionButton(`${_('Take the sample')} (${args.cost} ${iconHtml('container')})`, () => this.perform({ choice: 'sample' }), { id: 'cvl-investigate-sample', disabled: !args.canTakeSample });
        if (args.canTakeSample) {
            this.select([`cvl-tile-${args.sampleTileId}`], () => this.perform({ choice: 'sample' }));
        }
        else if (args.sampleBlocked) {
            button.insertAdjacentHTML('afterbegin', `<i class="fa6 fa6-ban"></i> `);
            this.game.tooltipManager.addCustomTooltip(button.id, `<i class="fa6 fa6-ban"></i> ${_(args.sampleBlocked)}`, {});
        }
    }
    /** Several rewards at once (SpecialRulings R13): the player picks which one resolves first. */
    initResolveRewards(args) {
        args.rewards.forEach((reward, index) => {
            // compound rewards (lecture pairs "a+b") show each icon
            const icons = reward.type.split('+').map(t => iconHtml(t)).join(' ');
            this.addActionButton(`${reward.amount} ${icons}`, () => this.perform({ index }), { id: `cvl-resolve-${index}` });
        });
    }
    /** Research: click an adjacent globe for the researcher (its reward in the button). */
    initResearch(args) {
        const playerId = this.bga.players.getCurrentPlayerId();
        const ids = {};
        // globes are picked on the player board only
        for (const { globe } of args.globes) {
            ids[Table.globeId(playerId, globe)] = globe;
        }
        this.select(Object.keys(ids), (id) => this.perform({ globe: ids[id].replace(',', '_') }));
    }
    /** Pick a tile where it is on the table (e.g. an upgraded lens in the display). */
    initPickTile(tileIds) {
        this.select(tileIds.map(id => `cvl-tile-${id}`), (id) => this.perform({ tileId: Number(id.replace('cvl-tile-', '')) }));
    }
    /** Microscope: an open space on the turn order tile (its reward in the button). */
    initTurnOrderToken(args) {
        this.select(args.spaces.map(s => `cvl-turn-order-space-${s.space}`), (id) => this.perform({ space: Number(id.split('-').pop()) }));
        const ordinals = [_('1st'), _('2nd'), _('3rd'), _('4th')];
        for (const { space, reward } of args.spaces) {
            const label = reward ? `${ordinals[space]}: ${reward.amount} ${iconHtml(reward.type)}` : ordinals[space];
            this.addActionButton(label, () => this.perform({ space }), { id: `cvl-turn-order-button-${space}` });
        }
    }
    /** Income phase: select exactly `count` lenses from the slots to discard (2 points + 1 coin each). */
    initDiscardLenses(args) {
        const chosen = [];
        const ids = args.tileIds.map(id => `cvl-tile-${id}`);
        const confirm = this.addActionButton(_('Discard'), () => this.perform({ tileIds: chosen }), { id: 'cvl-discard-lenses', disabled: true });
        const toggle = (id) => {
            const tileId = Number(id.replace('cvl-tile-', ''));
            const i = chosen.indexOf(tileId);
            i >= 0 ? chosen.splice(i, 1) : chosen.length < args.count && chosen.push(tileId);
            this.game.table.setSelection(ids, chosen.map(c => `cvl-tile-${c}`));
            confirm.disabled = chosen.length !== args.count;
            confirm.classList.toggle('disabled', confirm.disabled);
        };
        this.select(ids, toggle);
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

/**
 * One `notif_<name>` async method per backend notification; the method name must match the name PHP sends.
 * State changes update gamedatas, then the table is redrawn from it (Table.refresh; animations follow later).
 */
class NotificationManager {
    constructor(game) {
        this.game = game;
    }
    async notif_gameLog() {
        // JUST HERE SO IT IS ANIMATED
    }
    /** MoveTilesCommand / refills: tiles with their new location, and the deck counts. */
    async notif_tilesMoved(args) {
        const data = this.game.gamedatas;
        const ids = args.tiles.map(t => Number(t.id));
        data.tiles = [...data.tiles.filter(t => !ids.includes(Number(t.id))), ...args.tiles.filter(t => t.location !== 'box')];
        data.decks = args.decks ?? data.decks;
        await this.game.table.refresh();
    }
    /** SetTableDataCommand: a public global (turn order, next turn order, ...) as gamedatas[key]. */
    async notif_tableData(args) {
        this.game.gamedatas[args.key] = args.value;
        await this.game.table.refresh();
    }
    /** PlayerCounter changes (resources, taxonomy, lectures, knowledge): gamedatas.players[id][name]. */
    async notif_setPlayerCounter(args) {
        const player = this.game.gamedatas.players[args.playerId];
        if (player && args.name === 'taxonomy' && args.value > args.oldValue && this.game.bga.gameui.bgaAnimationsActive()) {
            // the marker walks space by space (an undo, a negative change, just jumps back)
            const stepMs = Math.max(150, Math.min(400, this.game.getAnimationDuration()));
            await this.game.table.animateTaxonomy(Number(args.playerId), Number(args.oldValue), Number(args.value), stepMs);
        }
        if (player && args.name !== 'score') {
            player[args.name] = args.value;
            await this.game.table.refresh();
        }
    }
    /** TableCounter changes (round, rudder). */
    async notif_setTableCounter(args) {
        this.game.gamedatas[args.name] = args.value;
        await this.game.table.refresh();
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

/** Deck counter diameter in px (smaller on small piles). */
const COUNTER_PX = 22;
/**
 * Face-down decks (sketches, letters, turn order tiles, ...) as bga-cards `Deck` stocks, so they get the built-in
 * deck counter, thickness and shuffle animation.
 * bga-cards sizes a Deck and its cards from the manager's `cardWidth` / `cardHeight` (px), so there is one bga-cards
 * manager per pile size: the deck is drawn at exactly that size (never stretched by CSS). A pile's top card is a fake
 * card whose back is the back sprite of its sheet.
 */
class PileManager {
    constructor(game) {
        this.game = game;
        this.managers = {};
        this.sheets = {};
    }
    manager(width, height) {
        var _a;
        const key = `${width}x${height}`;
        return (_a = this.managers)[key] ?? (_a[key] = new BgaCards.Manager({
            type: 'cvl-pile',
            animationManager: this.game.animationManager,
            cardWidth: width,
            cardHeight: height,
            getId: (card) => card.id,
            isCardVisible: () => false,
            setupBackDiv: (card, div) => {
                const data = SHEETS[card.sheet];
                div.classList.add('cvl-sprite');
                div.dataset.sheet = card.sheet;
                div.dataset.index = `${(data?.fronts ?? 0) + (data?.backOf?.[0] ?? 0)}`;
            },
            fakeCardGenerator: (deckId) => ({ id: `${deckId}-top`, sheet: this.sheets[deckId] }),
        }));
    }
    /**
     * Turn `element` (empty, with an id, in the DOM) into a face-down deck of `count` cards of `sheet`, drawn at
     * `width` px (height from the sheet's proportions, or `height`), with the bga-cards counter (hidden when empty).
     */
    createDeck(element, sheet, count, width, height, counterPosition = 'center') {
        const size = SHEETS[sheet]?.size ?? [1, 1];
        const w = Math.round(width);
        const h = Math.round(height ?? width * size[1] / size[0]);
        this.sheets[element.id] = sheet;
        element.classList.add('cvl-pile-deck'); // not `cvl-pile`: that is the class bga-cards puts on the card elements
        element.dataset.sheet = sheet;
        // counter diameter: bga-cards makes it `size` % of (width + height); aim for ~22 px, at most 45 % of the short side
        const counterPx = Math.min(COUNTER_PX, Math.min(w, h) * 0.45);
        return new BgaCards.Deck(this.manager(w, h), element, {
            cardNumber: count,
            autoUpdateCardNumber: true,
            counter: { show: true, position: counterPosition, extraClasses: 'round', hideWhenEmpty: true, size: counterPx / (w + h) * 100 },
        });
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
        this.pileManager = new PileManager(this);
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
                // reward types / counters / lens actions as icons (Actions/Game/Rewards vocabulary)
                for (const key of ['resource', 'lens']) {
                    if (args[key] !== undefined && args[key] !== null) {
                        args[key] = iconHtml(args[key]);
                    }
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
