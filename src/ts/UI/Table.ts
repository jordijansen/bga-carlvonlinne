import {Game} from "../Game";
import {cardSprite, sprite, tileSprite} from "./Sprite";
import {SLOTS} from "../SlotData";

/**
 * Static rendering of the whole setup (no interaction, no animations yet).
 * Components are placed on the board / player board slots from misc/slots.json (estimated from the PDF geometry,
 * verified by the user in P1b). Slot groups that weren't found (zero size) fall back to labelled rows under the board.
 */
type Box = [number, number, number, number];

/** gameinfos.jsonc player_colors, in the punchboard's colour column order. [VERIFY] column order of cvl-basic-lenses. */
const PLAYER_COLOURS = ['ffa500', '0000ff', 'ff0000', '982fff'];
/** Colour of the setup card's dummy markers / flowers (2-3 players): an unused grey. */
const DUMMY_COLOUR = '9e9e9e';

export class Table {
    constructor(private game: Game) {
        document.getElementById('cvl-game')!.insertAdjacentHTML('beforeend', `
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

    private get data() {
        return this.game.gamedatas;
    }

    private colourIndex = (playerId: number) => Math.max(0, PLAYER_COLOURS.indexOf(this.data.players[playerId]?.color));

    private colourOf(playerId: number) {
        return playerId ? `#${this.data.players[playerId]?.color ?? DUMMY_COLOUR}` : `#${DUMMY_COLOUR}`;
    }

    private tilesIn(location: string, locationArg?: string | null): Tile[] {
        return this.data.tiles
            .filter(t => t.location === location && (locationArg === undefined || t.locationArg === locationArg))
            .sort((a, b) => (Number(a.locationArg) - Number(b.locationArg)) || a.order - b.order);
    }

    private cardsIn(location: string, locationArg?: string | null): Card[] {
        return this.data.cards
            .filter(c => c.location === location && (locationArg === undefined || c.locationArg === locationArg))
            .sort((a, b) => (Number(a.locationArg) - Number(b.locationArg)) || a.order - b.order);
    }

    /** The slot boxes of a group, or null when the group has no usable position (falls back to a row). */
    private slots(sheet: string, group: string): any[] | null {
        const slots = SLOTS[sheet]?.[group];
        return slots?.length && slots.every(s => !s.box || s.box[2] > 0) ? slots : null;
    }

    /** An absolutely positioned slot element (% of the host) holding `content`. */
    private place(host: HTMLElement, box: Box, content: HTMLElement | null, classes: string) {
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
    private board<T>(group: string, label: string, items: T[], render: (item: T) => HTMLElement, slotOf: (item: T, i: number) => number = (_, i) => i, deck?: string) {
        const slots = this.slots('cvl-board', group);
        const host = document.getElementById('cvl-board')!;
        if (slots) {
            items.forEach((item, i) => {
                const slot = slots[slotOf(item, i)];
                if (slot) {
                    this.place(host, slot.box, render(item), `cvl-slot-${group}`);
                }
            });
        } else {
            this.row(document.getElementById('cvl-displays')!, `cvl-${group}`, label, items.map(render), deck ? this.data.decks[deck] : undefined);
        }
    }

    private row(parent: HTMLElement, id: string, label: string, items: HTMLElement[], deckCount?: number) {
        const row = document.createElement('div');
        row.id = id;
        row.classList.add('cvl-row');
        row.innerHTML = `<div class="cvl-row-label">${label}${deckCount !== undefined ? ` <span class="cvl-deck-count">(${deckCount})</span>` : ''}</div><div class="cvl-row-items"></div>`;
        row.querySelector('.cvl-row-items')!.append(...items);
        parent.appendChild(row);
    }

    private render() {
        this.renderBoard();
        for (const playerId of this.data.turnOrder) {
            this.renderPlayer(Number(playerId));
        }
    }

    private renderBoard() {
        const t = (tile: Tile) => tileSprite(tile, this.colourIndex);
        const c = (card: Card) => cardSprite(card);
        const arg = (x: { locationArg: string | null }) => Number(x.locationArg);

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
        const host = document.getElementById('cvl-board')!;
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
            this.place(host, toTile.box, sprite('cvl-turn-order-tiles', 0, {back: true}), 'cvl-slot-turn-order');
        }

        // explorers in Lund: next to the map's start (rightmost location); [VERIFY] Lund position
        const explorers = document.createElement('div');
        explorers.classList.add('cvl-explorers');
        for (const playerId of this.data.turnOrder) {
            explorers.appendChild(this.piece(Number(playerId), 'explorer'));
        }
        this.place(host, [36.5, 52, 3, 6], explorers, 'cvl-slot-lund');

        // remaining displays (no board slots in the estimates)
        const d = document.getElementById('cvl-displays')!;
        this.row(d, 'cvl-voyage-display', _('Voyage cards'), this.cardsIn('voyageDisplay').map(c), this.data.decks['voyageDeck']);
        this.row(d, 'cvl-book-display', _('Books'), this.cardsIn('bookDisplay').map(c), this.data.decks['bookDeck']);
        d.insertAdjacentHTML('beforeend', `<div class="cvl-row"><div class="cvl-row-label">${_('Round')} ${this.data.round} / 5</div></div>`);
    }

    private marker(playerId: number) {
        const div = document.createElement('div');
        div.classList.add('cvl-marker');
        div.style.setProperty('--player-color', this.colourOf(playerId));
        return div;
    }

    private piece(playerId: number, kind: string) {
        const div = this.marker(playerId);
        div.classList.add(`cvl-${kind}`);
        return div;
    }

    private renderPlayer(playerId: number) {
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
        (area.querySelector('.cvl-player-name') as HTMLElement).innerText = player.name;
        document.getElementById('cvl-player-areas')!.appendChild(area);

        // character board: base side (rulebook p.5 step 2); [VERIFY] which sprite is which character / side
        area.querySelector('.cvl-character-column')!.appendChild(sprite('cvl-character-boards', this.colourIndex(playerId), {back: true, classes: 'cvl-character-board'}));

        const board = area.querySelector('.cvl-player-board') as HTMLElement;
        const t = (tile: Tile) => tileSprite(tile, this.colourIndex);
        const slots = (group: string) => SLOTS['cvl-player-board']?.[group] ?? [];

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
            k.markers.slice(0, count).forEach((box: Box) => this.place(board, box, this.marker(playerId), 'cvl-slot-marker'));
        }

        const side = area.querySelector('.cvl-player-side') as HTMLElement;
        this.row(side, `cvl-books-${playerId}`, _('Unwritten books'), this.cardsIn('unwrittenBooks', pid).map(c => cardSprite(c)));
        this.row(side, `cvl-voyages-${playerId}`, _('Voyage cards'), this.cardsIn('voyages', pid).map(c => cardSprite(c)));
        this.row(side, `cvl-flowers-${playerId}`, _('Flowers'), this.tilesIn('flowerSupply', pid).map(t));
        const r = (key: keyof CarlVonLinnePlayer, label: string) => `<span class="cvl-res" data-res="${String(key)}">${label}: ${player[key]}</span>`;
        side.insertAdjacentHTML('beforeend', `<div class="cvl-resources">
            ${r('containers', _('Containers'))} ${r('tools', _('Tools'))} ${r('coins', _('Coins'))} ${r('taxonomy', _('Taxonomy'))}</div>`);
    }
}
