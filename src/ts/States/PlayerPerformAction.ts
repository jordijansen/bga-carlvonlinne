import {Game} from "../Game";
import {UndoGameState} from "./UndoGameState";
import {iconHtml, iconName} from "../UI/Icons";
import {Table} from "../UI/Table";
import {tileSprite} from "../UI/Sprite";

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
                    this.addActionButton(`${iconHtml(action.lens)} ${_(action.name)}`, () => chooseInstrument(action.lens), {id: `cvl-wild-${action.lens}`});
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

    /**
     * A reward with a choice: one button per option (tool or container, track, knowledge type, a pair of tracks, a
     * visited location, a sample corner). Options pointing at something on the table are also picked there.
     */
    private initGainReward(args: { options: { type: string, name: string, icon?: string | null }[] }) {
        const onTable: Record<string, string> = {};
        args.options.forEach((option, i) => {
            let label: string;
            if (option.type.includes('+')) {
                label = option.type.split('+').map(t => iconHtml(t)).join(' ');
            } else if (option.type.startsWith('location:') || option.type.startsWith('buy:')) {
                // option.type carries the location's input key; option.name is its printed name
                const location = option.name;
                label = option.icon ? `${location} ${iconHtml(option.icon)}` : location;
                onTable[Table.nodeId(location)] = option.type;
            } else if (option.type.startsWith('corner:')) {
                label = option.icon ? iconHtml(option.icon) : _(option.name);
            } else {
                label = iconName(option.type) ? iconHtml(option.type) : _(option.name);
            }
            this.addActionButton(label, () => this.perform({option: option.type}), {id: `cvl-reward-${i}`});
        });
        if (Object.keys(onTable).length) {
            this.select(Object.keys(onTable), (id) => this.perform({option: onTable[id]}));
        }
    }

    /**
     * Place a sample in the library (SpecialRulings R10 / p.11): choose the orientation with buttons showing the turned
     * sample, then click a free library space on the player board.
     */
    private initPlaceSample(args: { tileId: number, spaces: string[] }) {
        // 1. click a free library space: the sample is previewed there; 2. rotate it with the buttons floating above
        // it; 3. Confirm. Clicking another space moves the preview.
        const playerId = this.bga.players.getCurrentPlayerId();
        const tile = this.game.gamedatas.tiles.find(t => Number(t.id) === Number(args.tileId));
        let rotation = 0;
        let space: string | null = null;
        let confirm: HTMLButtonElement | null = null;
        const spaceIds = args.spaces.map(s => Table.librarySpaceId(playerId, s));
        const clear = () => {
            document.getElementById('cvl-sample-preview')?.remove();
            document.getElementById('cvl-rotate-controls')?.remove();
        };
        const show = () => {
            clear();
            const host = space ? document.getElementById(Table.librarySpaceId(playerId, space)) : null;
            if (!host || !tile) {
                return;
            }
            const div = tileSprite(tile, () => 0);
            div.id = 'cvl-sample-preview';
            div.classList.add('cvl-sample-preview');
            div.style.rotate = `${rotation * 90}deg`;
            host.appendChild(div);
            host.insertAdjacentHTML('beforeend', `
                <div id="cvl-rotate-controls">
                    <button id="cvl-rotate-left" class="bgabutton bgabutton_gray"><i class="fa6 fa6-arrow-rotate-left"></i></button>
                    <button id="cvl-rotate-right" class="bgabutton bgabutton_gray"><i class="fa6 fa6-arrow-rotate-right"></i></button>
                </div>`);
            const rotate = (delta: number) => (e: Event) => {
                e.stopPropagation();
                rotation = (rotation + delta + 4) % 4;
                (document.getElementById('cvl-sample-preview') as HTMLElement).style.rotate = `${rotation * 90}deg`;
            };
            document.getElementById('cvl-rotate-left')!.addEventListener('click', rotate(-1));
            document.getElementById('cvl-rotate-right')!.addEventListener('click', rotate(1));
        };
        const pick = (id: string) => {
            space = args.spaces[spaceIds.indexOf(id)];
            this.game.table.setSelection(spaceIds.filter(s => s !== id), [id, `cvl-tile-${args.tileId}`]);
            show();
            confirm ??= this.addActionButton(_('Confirm placement'), () => {
                // no comma in the input: see LibraryRules::fromInput
                this.perform({space: space!.replace(',', '_'), rotation});
            }, {id: 'cvl-confirm-placement'});
        };
        this.select(spaceIds, pick, [`cvl-tile-${args.tileId}`]);
        this.addExit(clear);
    }

    /** Explore: click an adjacent map node to move there (paying the path cost), or stay. */
    private initExplore(args: { explorer: string, moves: { node: string, key: string, cost: number }[], canStay: boolean }) {
        // the input is the node's ASCII key (MapRules::inputKey): BGA rejects non-ASCII letters in action input
        const ids: Record<string, string> = {};
        for (const {node, key, cost} of args.moves) {
            ids[Table.nodeId(node)] = key;
        }
        // moves are picked on the map only; staying is a button (SpecialRulings R14: not in Lund)
        if (args.canStay) {
            this.addActionButton(_('Stay and investigate here'), () => this.perform({node: ''}), {id: 'cvl-move-stay', color: 'secondary'});
        }
        this.select(Object.keys(ids), (id) => this.perform({node: ids[id]}), [Table.nodeId(args.explorer)]);
    }

    /** First visit: click a free one-time reward space at the location (its reward in the button). */
    private initOneTimeReward(args: { location: string, spaces: { space: number, reward: any }[] }) {
        const ids: Record<string, number> = {};
        for (const {space, reward} of args.spaces) {
            ids[Table.oneTimeId(args.location, space)] = space;
            const r = typeof reward === 'string' ? {type: reward, amount: 1} : reward;
            this.addActionButton(r ? `${r.amount} ${iconHtml(r.type)}` : `${space + 1}`, () => this.perform({space}), {id: `cvl-one-time-button-${space}`});
        }
        this.select(Object.keys(ids), (id) => this.perform({space: ids[id]}));
    }

    /** Investigate a sample location: the location reward, or pay containers for the sample (picked on the map). */
    private initInvestigate(args: { reward: any, sampleTileId: number | null, cost: number, canTakeSample: boolean, sampleBlocked: string | null }) {
        const r = typeof args.reward === 'string' ? {type: args.reward, amount: 1} : args.reward;
        this.addActionButton(r ? `${_('Location reward')}: ${r.amount} ${iconHtml(r.type)}` : _('Location reward'),
            () => this.perform({choice: 'reward'}), {id: 'cvl-investigate-reward'});
        if (!args.sampleTileId) {
            return;
        }
        // the sample is always offered while a tile lies there; disabled with the reason when it can't be taken
        const button = this.addActionButton(`${_('Take the sample')} (${args.cost} ${iconHtml('container')})`,
            () => this.perform({choice: 'sample'}), {id: 'cvl-investigate-sample', disabled: !args.canTakeSample});
        if (args.canTakeSample) {
            this.select([`cvl-tile-${args.sampleTileId}`], () => this.perform({choice: 'sample'}));
        } else if (args.sampleBlocked) {
            button.insertAdjacentHTML('afterbegin', `<i class="fa6 fa6-ban"></i> `);
            this.game.tooltipManager.addCustomTooltip(button.id, `<i class="fa6 fa6-ban"></i> ${_(args.sampleBlocked)}`, {});
        }
    }

    /** Several rewards at once (SpecialRulings R13): the player picks which one resolves first. */
    private initResolveRewards(args: { rewards: Reward[] }) {
        args.rewards.forEach((reward, index) => {
            // compound rewards (lecture pairs "a+b") show each icon
            const icons = reward.type.split('+').map(t => iconHtml(t)).join(' ');
            this.addActionButton(`${reward.amount} ${icons}`, () => this.perform({index}), {id: `cvl-resolve-${index}`});
        });
    }

    /** Research: click an adjacent globe for the researcher (its reward in the button). */
    private initResearch(args: { globes: { globe: string, reward: any }[] }) {
        const playerId = this.bga.players.getCurrentPlayerId();
        const ids: Record<string, string> = {};
        // globes are picked on the player board only
        for (const {globe} of args.globes) {
            ids[Table.globeId(playerId, globe)] = globe;
        }
        this.select(Object.keys(ids), (id) => this.perform({globe: ids[id].replace(',', '_')}));
    }

    /** Pick a tile where it is on the table (e.g. an upgraded lens in the display). */
    private initPickTile(tileIds: number[]) {
        this.select(tileIds.map(id => `cvl-tile-${id}`), (id) => this.perform({tileId: Number(id.replace('cvl-tile-', ''))}));
    }

    /** Microscope: an open space on the turn order tile (its reward in the button). */
    private initTurnOrderToken(args: { spaces: { space: number, reward: Reward | null }[] }) {
        this.select(args.spaces.map(s => `cvl-turn-order-space-${s.space}`), (id) => this.perform({space: Number(id.split('-').pop())}));
        const ordinals = [_('1st'), _('2nd'), _('3rd'), _('4th')];
        for (const {space, reward} of args.spaces) {
            const label = reward ? `${ordinals[space]}: ${reward.amount} ${iconHtml(reward.type)}` : ordinals[space];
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
