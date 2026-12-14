import {Game} from "../Game";
import {UndoGameState} from "./UndoGameState";

/**
 * The UI of the pending action: one branch per PHP action that needs input (`args.action.type` is the PHP short class
 * name). Input goes back with `this.bga.actions.performAction('actPerformAction', {input: JSON.stringify({...})})`.
 * Register cleanup (selection modes, click handlers) with `addExit`; it runs when the state is left.
 */
export class PlayerPerformAction extends UndoGameState {
    private onExit: () => void = null;

    constructor(game: Game, bga: Bga<CarlVonLinnePlayer, CarlVonLinneGamedatas>) {
        super(game, bga);
    }

    onEnteringState(args: {action: Action}, isCurrentPlayerActive: boolean) {
        console.log('entering action', args);
        if (isCurrentPlayerActive) {
            document.getElementById('jj-perform-action-additional-description')?.remove();
            $('generalactions').insertAdjacentHTML('afterbegin', `<i id="jj-perform-action-additional-description">${args.action.additionalActionDescription ? ` [${_(args.action.additionalActionDescription)}]` : ''}</i>`)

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
            }

            if (args.action.canSkip) {
                this.addActionButton(_('Skip'), () => this.bga.actions.performAction('actSkipAction', {actionId: args.action.id}), {color: 'secondary', classes: 'jj-skip-button'})
            }

            super.onEnteringState(args, isCurrentPlayerActive);
        }
    }

    protected addExit(fn: () => void) {
        const previous = this.onExit;
        this.onExit = () => {
            fn();
            previous?.();
        };
    }

    private perform(input: any) {
        this.bga.actions.performAction('actPerformAction', {input: JSON.stringify(input)});
    }

    /** Selection on the table: `onSelect` receives the clicked element id; the selection is cleared on exit. */
    private select(ids: string[], onSelect: (id: string) => void, selected: string[] = []) {
        const table = this.game.table;
        table.setSelection(ids, selected);
        table.onSelect = onSelect;
        this.addExit(() => table.clearSelection());
    }

    /**
     * Place a lens: click an available lens, then a free instrument (the wild lens also asks for the action to copy,
     * 1 coin). The lens is picked where it is, on the player board.
     */
    private initChooseLens(args: { tileIds: number[], instruments: string[], wildActions: { lens: number, name: string }[] }) {
        const playerId = this.bga.players.getCurrentPlayerId();
        const lensIds = args.tileIds.map(id => `cvl-tile-${id}`);
        const instrumentIds = args.instruments.map(i => `cvl-instrument-${playerId}-${i}`);
        let tileId: number | null = null;

        const instrumentButtons = (wildAction?: number) => {
            this.bga.statusBar.removeActionButtons();
            const labels: Record<string, string> = {glasses: _('Glasses (1×)'), magnifier: _('Magnifier (2×)'), microscope: _('Microscope (3×)')};
            for (const instrument of args.instruments) {
                this.addActionButton(labels[instrument], () => place(instrument, wildAction), {id: `cvl-instrument-button-${instrument}`});
            }
            this.addActionButton(_('Cancel'), () => this.restart(), {color: 'secondary'});
        };
        const place = (instrument: string, wildAction?: number) => this.perform({tileId, instrument, wildAction});
        const isWild = (id: number) => this.game.gamedatas.tiles.find(t => Number(t.id) === id)?.typeArg === 6
            && this.game.gamedatas.tiles.find(t => Number(t.id) === id)?.type === 'BasicLens';

        const chooseLens = (id: number) => {
            tileId = id;
            if (isWild(id)) {
                this.bga.statusBar.setTitle(_('Wild lens (1 coin): choose the action to copy'));
                this.bga.statusBar.removeActionButtons();
                for (const action of args.wildActions) {
                    this.addActionButton(_(action.name), () => chooseInstrument(action.lens), {id: `cvl-wild-${action.lens}`});
                }
                this.addActionButton(_('Cancel'), () => this.restart(), {color: 'secondary'});
                this.select([], () => {}, [`cvl-tile-${id}`]);
            } else {
                chooseInstrument();
            }
        };
        const chooseInstrument = (wildAction?: number) => {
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

    private restart: () => void = () => {};

    /** Re-adds the undo buttons after the status bar was cleared (sub-steps of a choice). */
    private addUndoButtons() {
        const args = this.bga.gameui.gamedatas.gamestate.args as any;
        if (args?.canUndoMoves) {
            this.addActionButton(`<i class="fa6 fa6-arrow-rotate-left"></i> ${_("Undo")}`, () => this.bga.actions.performAction('actUndoLast'), {color: 'alert', classes: 'jj-undo-button'});
        }
    }

    /** A reward with a choice: one button per option (tool or container, track, knowledge type). */
    private initGainReward(args: { options: { type: string, name: string }[] }) {
        for (const option of args.options) {
            this.addActionButton(_(option.name), () => this.perform({option: option.type}), {id: `cvl-reward-${option.type}`});
        }
    }

    /** Pick a tile where it is on the table (e.g. an upgraded lens in the display). */
    private initPickTile(tileIds: number[]) {
        this.select(tileIds.map(id => `cvl-tile-${id}`), (id) => this.perform({tileId: Number(id.replace('cvl-tile-', ''))}));
    }

    /** Microscope: an open space on the turn order tile (its reward in the button). */
    private initTurnOrderToken(args: { spaces: { space: number, reward: Reward | null }[] }) {
        this.select(args.spaces.map(s => `cvl-turn-order-space-${s.space}`), (id) => this.perform({space: Number(id.split('-').pop())}));
        const names: Record<string, string> = {
            coin: _('coin(s)'), tool: _('tool(s)'), container: _('container(s)'), taxonomy: _('taxonomy step(s)'),
            lecture_green: _('green lecture(s)'), lecture_orange: _('orange lecture(s)'), lecture_purple: _('purple lecture(s)'),
        };
        for (const {space, reward} of args.spaces) {
            const label = reward ? `${space + 1}: ${reward.amount} ${names[reward.type] ?? reward.type}` : `${space + 1}`;
            this.addActionButton(label, () => this.perform({space}), {id: `cvl-turn-order-button-${space}`});
        }
    }

    /** Income phase: select exactly `count` lenses from the slots to discard (2 points + 1 coin each). */
    private initDiscardLenses(args: { tileIds: number[], count: number }) {
        const chosen: number[] = [];
        const ids = args.tileIds.map(id => `cvl-tile-${id}`);
        const confirm = this.addActionButton(_('Discard'), () => this.perform({tileIds: chosen}), {id: 'cvl-discard-lenses', disabled: true});
        const toggle = (id: string) => {
            const tileId = Number(id.replace('cvl-tile-', ''));
            const i = chosen.indexOf(tileId);
            i >= 0 ? chosen.splice(i, 1) : chosen.length < args.count && chosen.push(tileId);
            this.game.table.setSelection(ids, chosen.map(c => `cvl-tile-${c}`));
            confirm.disabled = chosen.length !== args.count;
            confirm.classList.toggle('disabled', confirm.disabled);
        };
        this.select(ids, toggle);
    }

    private initChoose1Action(args: { action: Action }) {
        let lastButton = null;
        (args.action.actionArgs.actions ?? []).forEach(action => {
            if (lastButton != null) {
                lastButton.insertAdjacentHTML('afterend', `<span style="margin-left: 10px;">${_('or')}</span>`)
            }
            lastButton = this.addActionButton(this.bga.gameui.format_string_recursive(_(action.description), action.descriptionArgs), () => this.bga.actions.performAction('actPerformAction', {input: JSON.stringify({actionId: action.id})}), {
                disabled: action.disabled,
                id: `jj-action-button-${action.id}`
            })
            if (action.disabled && action.disabledReason) {
                lastButton.insertAdjacentHTML('afterbegin', `<i class="fa6 fa6-ban"></i> `)
                this.game.tooltipManager.addCustomTooltip(lastButton.id, `<i class="fa6 fa6-ban"></i> ${_(action.disabledReason)}`, {})
            }
        })
    }

    onLeavingState(args: {action: Action}, isCurrentPlayerActive: boolean) {
        if (this.onExit) {
            this.onExit();
            this.onExit = null;
        }
        super.onLeavingState(args, isCurrentPlayerActive);
    }
}
