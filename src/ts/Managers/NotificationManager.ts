import {Game} from "../Game";

/**
 * One `notif_<name>` async method per backend notification; the method name must match the name PHP sends.
 * State changes update gamedatas, then the table is redrawn from it (Table.refresh; animations follow later).
 */
export class NotificationManager {
    constructor(private game: Game) {

    }

    public async notif_gameLog() {
        // JUST HERE SO IT IS ANIMATED
    }

    /** MoveTilesCommand / refills: tiles with their new location, and the deck counts. */
    public async notif_tilesMoved(args: { tiles: Tile[], decks: Record<string, number> }) {
        const data = this.game.gamedatas;
        const ids = args.tiles.map(t => Number(t.id));
        data.tiles = [...data.tiles.filter(t => !ids.includes(Number(t.id))), ...args.tiles.filter(t => t.location !== 'box')];
        data.decks = args.decks ?? data.decks;
        await this.game.table.refresh();
    }

    /** SetTableDataCommand: a public global (turn order, next turn order, ...) as gamedatas[key]. */
    public async notif_tableData(args: { key: string, value: any }) {
        (this.game.gamedatas as any)[args.key] = args.value;
        await this.game.table.refresh();
    }

    /** PlayerCounter changes (resources, taxonomy, lectures, knowledge): gamedatas.players[id][name]. */
    public async notif_setPlayerCounter(args: SetPlayerCounterArgs) {
        const player = this.game.gamedatas.players[args.playerId];
        if (player && args.name === 'taxonomy' && args.value > args.oldValue && this.game.bga.gameui.bgaAnimationsActive()) {
            // the marker walks space by space (an undo, a negative change, just jumps back)
            const stepMs = Math.max(150, Math.min(400, this.game.getAnimationDuration()));
            await this.game.table.animateTaxonomy(Number(args.playerId), Number(args.oldValue), Number(args.value), stepMs);
        }
        if (player && args.name !== 'score') {
            (player as any)[args.name] = args.value;
            await this.game.table.refresh();
        }
    }

    /** TableCounter changes (round, rudder). */
    public async notif_setTableCounter(args: SetTableCounterArgs) {
        (this.game.gamedatas as any)[args.name] = args.value;
        await this.game.table.refresh();
    }

    public async notif_finalScoring(args: { scores: Record<number, ScoreBreakdown> }) {
        this.game.gamedatas.scores = args.scores;
        this.game.bga.gameArea.removeLastTurnBanner();
        await this.game.scoreSheet.setScores(args.scores);
    }
}
