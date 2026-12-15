import {Game} from "../Game";
import {cardSprite, flowerIndex, pieceSprite, PieceKind, singlePieceSprite, sprite, tileSprite} from "./Sprite";
import {BgaCards} from "../libs";
import {SLOTS} from "../SlotData";
import {SHEETS} from "../SpriteData";

/**
 * Static rendering of the whole setup (no interaction, no animations yet).
 * Components are placed on the board / player board slots from misc/slots.json (estimated from the PDF geometry,
 * verified by the user in P1b). Slot groups that weren't found (zero size) fall back to labelled rows under the board.
 */
type Box = [number, number, number, number];

/** gameinfos.jsonc player_colors (yellow, red, blue, purple, rulebook p.3 order) = column of the colour in cvl-pieces. [VERIFY] column order of cvl-basic-lenses. */
export const PLAYER_COLOURS = ['eba30d', 'e62a28', '23b5cc', '6a2381'];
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
const DECK_SHEETS: Record<string, string> = {
    sampleDeck: 'cvl-samples', sketchDeck: 'cvl-sketches', exoticDeck: 'cvl-exotic-samples', lensSupply: 'cvl-upgraded-lenses',
    turnOrderStack: 'cvl-turn-order-tiles', voyageDeck: 'cvl-voyages', letterDeck: 'cvl-letters', bookDeck: 'cvl-books',
};

/**
 * Colour column of a player colour code: the exact match, else the nearest of the 4 piece colours by hue (tables
 * created before the colours changed, or any other colour code BGA hands out). Without this every unknown code
 * fell back to column 0 (yellow).
 */
export function nearestColour(code: string | undefined): number {
    if (!code) {
        return 0;
    }
    const exact = PLAYER_COLOURS.indexOf(code.toLowerCase());
    if (exact >= 0) {
        return exact;
    }
    const hsl = (hex: string) => {
        const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.substring(i, i + 2), 16) / 255);
        const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
        let h = 0;
        if (d) {
            h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
        }
        return {h: (h * 60 + 360) % 360, l: (max + min) / 2, s: d};
    };
    const c = hsl(code);
    const dist = (o: string) => {
        const t = hsl(o);
        const dh = Math.min(Math.abs(c.h - t.h), 360 - Math.abs(c.h - t.h));
        return dh + Math.abs(c.l - t.l) * 60;
    };
    return PLAYER_COLOURS.reduce((best, o, i) => dist(o) < dist(PLAYER_COLOURS[best]) ? i : best, 0);
}

export class Table {
    /** Flower tiles in the player board's supply piles (bga-cards AllVisibleDeck per section). */
    private flowerManager: InstanceType<typeof BgaCards.Manager<Tile>>;
    /**
     * bga-cards decks by element id, kept across refreshes: a refresh re-attaches the same element and only updates
     * its count / cards, so decks don't flash (destroying and recreating them did, e.g. on Undo).
     */
    private decks: Record<string, { element: HTMLElement, stock: any }> = {};
    /** Element ids the player can click (class cvl-selectable) / has selected (cvl-selected); kept across refreshes. */
    private selectable: string[] = [];
    private selected: string[] = [];
    /** The sample being placed by the current player (PlaceSampleAction): its library space and rotation. */
    public samplePlacement: { playerId: number, space: string, rotation: number } | null = null;
    /** Called with the id of a clicked selectable element (set by the client states). */
    public onSelect: ((id: string) => void) | null = null;

    constructor(private game: Game) {
        this.flowerManager = new BgaCards.Manager<Tile>({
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
        document.getElementById('cvl-game')!.insertAdjacentHTML('beforeend', `
            <div id="cvl-table">
                <div id="cvl-board-toolbar"></div>
                <div id="cvl-board-area" data-view="all">
                    ${BOARD_SECTIONS.map(s => `<div id="${s}" class="cvl-board-section cvl-sprite cvl-slot-host" data-sheet="${s}" data-index="0"></div>`).join('')}
                    <div id="cvl-displays"></div>
                </div>
                <div id="cvl-player-areas"></div>
            </div>
        `);
        document.getElementById('cvl-table')!.addEventListener('click', (event) => {
            const element = (event.target as HTMLElement).closest('.cvl-selectable');
            if (element && this.onSelect) {
                event.stopPropagation();
                this.onSelect(element.id);
            }
        });
        this.render();
    }

    /** Redraws the table from gamedatas (after a notification changed it); the selection is kept. */
    public async refresh() {
        const before = this.positions();
        // deck elements are detached here (with their cards) and re-attached by render()
        for (const section of BOARD_SECTIONS) {
            document.getElementById(section)!.innerHTML = '';
        }
        for (const id of ['cvl-displays', 'cvl-board-toolbar', 'cvl-player-areas']) {
            document.getElementById(id)!.innerHTML = '';
        }
        this.render();
        await this.animateMoves(before);
    }

    /**
     * Movable things and their screen position: wooden pieces with an animKey, and tiles (id cvl-tile-<id>) outside
     * bga-cards stocks (those animate themselves).
     */
    private positions(): Map<string, DOMRect> {
        const result = new Map<string, DOMRect>();
        document.querySelectorAll<HTMLElement>('#cvl-table [data-anim-key], #cvl-table .cvl-tile[id^="cvl-tile-"]').forEach(element => {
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
    private async animateMoves(before: Map<string, DOMRect>) {
        if (!this.game.bga.gameui.bgaAnimationsActive()) {
            return;
        }
        const duration = this.game.getAnimationDuration();
        const animations: Promise<unknown>[] = [];
        for (const [key, after] of this.positions()) {
            const old = before.get(key);
            const element = (document.querySelector(`#cvl-table [data-anim-key="${key}"]`) ?? document.getElementById(key)) as HTMLElement | null;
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
            const slot = (element.closest('.cvl-slot') ?? element) as HTMLElement;
            const zIndex = slot.style.zIndex;
            slot.style.zIndex = '1000';
            const animation = element.animate([{translate: `${dx}px ${dy}px`}, {translate: '0px 0px'}], {duration, easing: 'ease-in-out'});
            animations.push(animation.finished.catch(() => null).then(() => slot.style.zIndex = zIndex));
        }
        await Promise.all(animations);
    }

    /**
     * Moves a player's taxonomy marker one space at a time (clockwise) from step `from` to step `to`, `stepMs` per
     * space. The table is redrawn afterwards by the caller, so the marker ends on its rendered space.
     */
    public async animateTaxonomy(playerId: number, from: number, to: number, stepMs: number) {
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
    public setSelection(selectable: string[], selected: string[] = []) {
        this.selectable = selectable;
        this.selected = selected;
        this.applySelection();
    }

    public clearSelection() {
        this.setSelection([]);
        this.onSelect = null;
    }

    private applySelection() {
        document.querySelectorAll('#cvl-table .cvl-selectable, #cvl-table .cvl-selected').forEach(e => e.classList.remove('cvl-selectable', 'cvl-selected'));
        this.selectable.forEach(id => document.getElementById(id)?.classList.add('cvl-selectable'));
        this.selected.forEach(id => document.getElementById(id)?.classList.add('cvl-selected'));
    }

    private get data() {
        return this.game.gamedatas;
    }

    /**
     * Colour column (gameinfos order) of a player's pieces. Player id 0 = the setup card's dummy pieces (2-3 players):
     * "one set of unused player markers" (rulebook p.7), so the first colour no player has.
     */
    private colourIndex = (playerId: number) => {
        if (!playerId) {
            const used = Object.values(this.data.players).map(p => nearestColour(p.color));
            return Math.max(0, PLAYER_COLOURS.findIndex((_, i) => !used.includes(i)));
        }
        return nearestColour(this.data.players[playerId]?.color);
    };

    private pieceColour(playerId: number) {
        return this.colourIndex(playerId);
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

    /** Board slots carry the section (sheet) they are in; positions are % of that section. */
    private sectionOf(slot: { section?: string }) {
        return document.getElementById(slot.section ?? BOARD_SECTIONS[0])!;
    }

    /** Place on the board: the slot's section is the host. */
    private onBoard(slot: any, box: Box, content: HTMLElement | null, classes: string) {
        return this.place(this.sectionOf(slot), box, content, classes);
    }

    /** Fill a group's slots (by index) with items, or show the items in a labelled row if the group has no positions. */
    private board<T>(group: string, label: string, items: T[], render: (item: T) => HTMLElement, slotOf: (item: T, i: number) => number = (_, i) => i, deck?: string) {
        const slots = this.slots('cvl-board', group);
        if (slots) {
            items.forEach((item, i) => {
                const slot = slots[slotOf(item, i)];
                if (slot) {
                    this.onBoard(slot, slot.box, render(item), `cvl-slot-${group}`);
                }
            });
        } else {
            this.row(document.getElementById('cvl-displays')!, `cvl-${group}`, label, items.map(render), deck);
        }
    }

    /** A labelled row of items; `deck` (a deck location) puts that face-down deck, with its bga-cards counter, first. */
    private row(parent: HTMLElement, id: string, label: string, items: HTMLElement[], deck?: string) {
        const row = document.createElement('div');
        row.id = id;
        row.classList.add('cvl-row');
        row.innerHTML = `<div class="cvl-row-label cvl-banner">${label}</div><div class="cvl-row-items"></div>`;
        const content = row.querySelector('.cvl-row-items')!;
        if (deck && DECK_SHEETS[deck]) {
            content.append(this.rowDeck(`cvl-deck-${deck}`, DECK_SHEETS[deck], this.data.decks[deck] ?? 0));
        }
        content.append(...items);
        parent.appendChild(row);
    }

    private render() {
        this.renderBoard();
        for (const playerId of this.data.turnOrder) {
            this.renderPlayer(Number(playerId));
        }
        this.applySelection();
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
        for (const tile of this.tilesIn('university')) {
            const slot = tracks?.[arg(tile)];
            slot?.scoringTile && this.onBoard(slot, slot.scoringTile, t(tile), 'cvl-slot-scoring');
        }
        for (const tile of this.tilesIn('achievement')) {
            // red side = the scoring tile's back in cvl-scoring-tiles [VERIFY]
            const div = sprite('cvl-scoring-tiles', tile.typeArg - 1, {back: true, id: `cvl-tile-${tile.id}`, classes: 'cvl-tile cvl-tile-Scoring'});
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
                const [x, y, w, h] = toTile.box as Box;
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
        const byLocation: Record<string, number[]> = {};
        for (const playerId of this.data.turnOrder) {
            const location = this.data.pieces[`${playerId}`]?.explorer ?? 'Lund';
            (byLocation[location] ??= []).push(Number(playerId));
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
            const bySpace: Record<number, number[]> = {};
            for (const playerId of this.data.turnOrder) {
                const pos = Number(this.data.players[playerId]?.[`lecture_${trackNames[i]}`] ?? 0);
                (bySpace[pos] ??= []).push(Number(playerId));
            }
            for (const [pos, players] of Object.entries(bySpace)) {
                const box = track.spaces?.[Number(pos)];
                box && this.stack(this.sectionOf(track), box, players.map(p => this.piece(p, 'speech', `speech-${p}-${trackNames[i]}`)), 'cvl-slot-speech');
            }
        });

        // remaining displays (no board slots in the estimates)
        const d = document.getElementById('cvl-displays')!;
        this.row(d, 'cvl-voyage-display', _('Voyage cards'), this.cardsIn('voyageDisplay').map(c), 'voyageDeck');
        this.row(d, 'cvl-book-display', _('Books'), this.cardsIn('bookDisplay').map(c), 'bookDeck');
        this.renderToolbar();
    }

    /** Above the board: the round, and buttons to show the whole board or one of its sections. */
    private renderToolbar() {
        const toolbar = document.getElementById('cvl-board-toolbar')!;
        toolbar.innerHTML = `<div id="cvl-round" class="cvl-banner">${_('Round')} ${this.data.round} / 5</div><div class="cvl-board-views"></div>`;
        const area = document.getElementById('cvl-board-area')!;
        const views: [string, string][] = [['all', _('All')], ['map', _('Map')], ['garden', _('Garden')], ['universities', _('Universities')]];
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
        toolbar.querySelector('.cvl-board-views')!.append(...buttons);
    }

    /**
     * The board slot an explorer stands on: 'Lund' = the start ring, a sample location name = its tile, a sketch
     * location ('sketch<n>' or 'sketch-<n>', n = 0-3) = its sketch slot.
     */
    private explorerSlot(location: string): any | null {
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
    private mapNodes(): string[] {
        const samples = (this.slots('cvl-board', 'mapSamples') ?? []).map(s => s.name as string);
        const sketches = (this.slots('cvl-board', 'mapSketchSpaces') ?? []).map((_, i) => `sketch${i}`);
        return [...samples, ...sketches, 'Lund'];
    }

    /** Element id of a map node's click target (location names may contain non-ASCII letters: encoded). */
    public static nodeId(node: string) {
        return `cvl-node-${encodeURIComponent(node).replace(/%/g, '_')}`;
    }

    public static oneTimeId(location: string, space: number) {
        return `cvl-one-time-${encodeURIComponent(location).replace(/%/g, '_')}-${space}`;
    }

    public static librarySpaceId(playerId: number, space: string) {
        return `cvl-library-${playerId}-${space.replace(',', '-')}`;
    }

    public static globeId(playerId: number, globe: string) {
        return `cvl-globe-${playerId}-${globe.replace(',', '-')}`;
    }

    /** Size in px (before zoom) of a board slot box: sections are drawn at BOARD_SCALE x their sprite size. */
    private slotPx(slot: any, box: Box): [number, number] {
        const size = SHEETS[slot.section ?? BOARD_SECTIONS[0]]?.size ?? [1, 1];
        return [box[2] / 100 * size[0] * BOARD_SCALE, box[3] / 100 * size[1] * BOARD_SCALE];
    }

    /** A face-down deck on a board slot: a bga-cards Deck (built-in counter) drawn at the slot's size. */
    private deck(slot: any, id: string, sheet: string, count: number, classes: string, counterPosition: 'center' | 'bottom' = 'center') {
        const cached = this.decks[id];
        const element = cached?.element ?? document.createElement('div');
        element.id = id;
        this.onBoard(slot, slot.box, element, classes);
        if (cached) {
            this.updateCount(cached.stock, count);
        } else {
            const [w, h] = this.slotPx(slot, slot.box);
            this.decks[id] = {element, stock: this.game.pileManager.createDeck(element, sheet, count, w, h, counterPosition)};
        }
    }

    /** A face-down deck in a row (displays without a board position): a bga-cards Deck with its counter. */
    private rowDeck(id: string, sheet: string, count: number): HTMLElement {
        const cached = this.decks[id];
        if (cached) {
            this.updateCount(cached.stock, count);
            return cached.element;
        }
        const element = document.createElement('div');
        element.id = id;
        element.classList.add('cvl-row-deck');
        this.decks[id] = {element, stock: null};
        // created once the row is in the DOM (bga-cards needs the element there)
        setTimeout(() => this.decks[id].stock = this.game.pileManager.createDeck(element, sheet, count, ROW_DECK_WIDTH));
        return element;
    }

    private updateCount(stock: any, count: number) {
        if (stock && stock.getCardNumber() !== count) {
            stock.setCardNumber(count);
        }
    }

    /** Player marker (wooden disc); player id 0 = setup card dummy. */
    private marker(playerId: number, animKey?: string) {
        return this.piece(playerId, 'marker', animKey);
    }

    /** A wooden piece; `animKey` (stable across redraws) lets refresh() slide it to its new place (animateMoves). */
    private piece(playerId: number, kind: PieceKind, animKey?: string) {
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
    private pieceBox(sheet: string, x: number, y: number, widthPct: number, anchorY: number): Box {
        const [sw, sh] = SHEETS[sheet]?.size ?? [1, 1];
        const [bw, bh] = SHEETS['cvl-player-board']?.size ?? [1, 1];
        const heightPct = widthPct * (sh / sw) * (bw / bh);
        return [x - widthPct / 2, y - heightPct * anchorY, widthPct, heightPct];
    }

    /** Several pieces sharing one slot (e.g. score tokens on the same space), slightly offset. */
    private stack(host: HTMLElement, box: Box, pieces: HTMLElement[], classes: string) {
        pieces.forEach((piece, i) => {
            const slot = this.place(host, [box[0] + i * box[2] * 0.25, box[1] - i * box[3] * 0.2, box[2], box[3]], piece, classes);
            slot.style.zIndex = `${10 + i}`;
        });
    }

    private renderPlayer(playerId: number) {
        const player = this.data.players[playerId];
        const pid = `${playerId}`;
        const area = document.createElement('div');
        area.id = `cvl-player-area-${playerId}`;
        area.classList.add('cvl-player-area', 'whiteblock');
        area.style.setProperty('--player-color', `#${player.color}`);
        // header: name on the rulebook banner, then the resource counters (token art + number)
        const counter = (key: string, sheet: string, index: number, label: string) => `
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
        (area.querySelector('.cvl-player-name') as HTMLElement).innerText = player.name;
        document.getElementById('cvl-player-areas')!.appendChild(area);

        // character board: starter side, marked S (rulebook p.5 step 2) = the punchboard front; the base game
        // character doesn't matter (the advanced side is the back)
        const character = sprite('cvl-character-boards', this.colourIndex(playerId), {classes: 'cvl-character-board cvl-slot-host'});
        area.querySelector('.cvl-character-column')!.appendChild(character);
        // taxonomy marker: a player marker on its taxonomy track space (counter `taxonomy`, 0 = top / start, clockwise)
        const taxonomy = SLOTS['cvl-character-boards']?.['taxonomyTrack'] ?? [];
        if (taxonomy.length) {
            const space = taxonomy[((Number(player.taxonomy) || 0) % taxonomy.length + taxonomy.length) % taxonomy.length];
            this.place(character, space.box, this.marker(playerId, `taxonomy-${playerId}`), 'cvl-slot-marker cvl-slot-taxonomy').id = `cvl-taxonomy-${playerId}`;
        }

        const board = area.querySelector('.cvl-player-board') as HTMLElement;
        const t = (tile: Tile) => tileSprite(tile, this.colourIndex);
        const slots = (group: string) => SLOTS['cvl-player-board']?.[group] ?? [];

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
            const [x, y, w, h] = slot.box as Box;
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
            const free = slots('librarySpaces').map(s => s.id as string).filter(id => !taken.includes(id));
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
                    const rotate = (delta: number) => (e: Event) => {
                        e.stopPropagation();
                        placing.rotation = (placing.rotation + delta + 4) % 4;
                        div.style.rotate = `${placing.rotation * 90}deg`;
                    };
                    element.querySelector('#cvl-rotate-left')!.addEventListener('click', rotate(-1));
                    element.querySelector('#cvl-rotate-right')!.addEventListener('click', rotate(1));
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
            k.markers.slice(0, count).forEach((box: Box) => this.place(board, box, this.marker(playerId), 'cvl-slot-marker'));
        }

        // turn order token on the microscope (p.5 step 6) while no lens covers it: centred in the lens hole (measured
        // on img/cvl-player-board.jpg: centre 35.5 / 37.3 %), below the printed 3× (y 27.8-30.7 %)
        if (!this.tilesIn('workTable', pid).some(t => t.position === 'microscope')) {
            this.place(board, this.pieceBox('cvl-piece-turn-order', 35.5, 37.3, 4.6, 0.5), this.piece(playerId, 'turn-order', `turn-order-${playerId}`), 'cvl-slot-turn-order-token');
        }

        const side = area.querySelector('.cvl-player-side') as HTMLElement;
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
                const current: Tile[] = cached.stock.getCards();
                cached.stock.removeCards(current.filter(tile => !ids.includes(Number(tile.id))));
                cached.stock.addCards(tiles.filter(tile => !current.some(c => Number(c.id) === Number(tile.id))));
                continue;
            }
            // a pile that sits flush in its compartment (no random shift / rotation), with a readable counter
            const deck = new BgaCards.DiscardDeck<Tile>(this.flowerManager, element, {
                maxHorizontalShift: 0,
                maxVerticalShift: 0,
                maxRotation: 0,
                counter: {show: true, position: 'bottom', extraClasses: 'round', size: FLOWER_COUNTER_PX / (2 * FLOWER_PX) * 100},
            });
            deck.addCards(tiles);
            this.decks[id] = {element, stock: deck};
        }
    }
}
