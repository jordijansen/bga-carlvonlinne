import {Game} from "../Game";
import {cardSprite, sprite, tileSprite} from "./Sprite";

/**
 * P1: static rendering of the whole setup (no interaction, no animations).
 * Map sample slots are positioned from the board PDF's location-name text (% of the board, misc/tools: board text
 * positions); all other board / player-board slots are laid out in labelled rows until their exact positions are
 * transcribed (icon data, CLAUDE.md plan P1).
 */
const MAP_LABELS: Record<string, [number, number]> = {
    // location name => [x%, y%] of the name on cvl-board (Linne - Board V34.pdf text layer)
    'Borlänge': [29.1, 69.7], 'Jokkmokk': [6.9, 45.6], 'Umeå': [27.0, 37.3], 'Tärnaby': [14.1, 61.7],
    'Boden': [19.9, 27.8], 'Gällivare': [6.6, 27.7], 'Uppsala': [34.4, 37.8], 'Åre': [21.9, 70.0],
};
/** Same order as Constants::MAP_LOCATIONS (LOCATION_MAP locationArg). */
const MAP_LOCATIONS = ['Borlänge', 'Jokkmokk', 'Umeå', 'Tärnaby', 'Boden', 'Gällivare', 'Uppsala', 'Åre'];
/** gameinfos.jsonc player_colors, in the punchboard's colour column order. [VERIFY] column order of cvl-basic-lenses. */
const PLAYER_COLOURS = ['ffa500', '0000ff', 'ff0000', '982fff'];

export class Table {
    private root: HTMLElement;

    constructor(private game: Game) {
        this.root = document.getElementById('cvl-game')!;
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

    private get data() {
        return this.game.gamedatas;
    }

    private colourIndex = (playerId: number) => Math.max(0, PLAYER_COLOURS.indexOf(this.data.players[playerId]?.color));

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

    private render() {
        this.renderMap();
        this.renderDisplays();
        for (const playerId of this.data.turnOrder) {
            this.renderPlayer(Number(playerId));
        }
    }

    private renderMap() {
        const slots = document.getElementById('cvl-map-slots')!;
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

    private row(parent: HTMLElement, id: string, label: string, items: HTMLElement[], deckCount?: number) {
        const row = document.createElement('div');
        row.id = id;
        row.classList.add('cvl-row');
        row.innerHTML = `<div class="cvl-row-label">${label}${deckCount !== undefined ? ` <span class="cvl-deck-count">(${deckCount})</span>` : ''}</div><div class="cvl-row-items"></div>`;
        row.querySelector('.cvl-row-items')!.append(...items);
        parent.appendChild(row);
    }

    private renderDisplays() {
        const d = document.getElementById('cvl-displays')!;
        const decks = this.data.decks;
        const tiles = (loc: string) => this.tilesIn(loc).map(t => tileSprite(t, this.colourIndex));
        const cards = (loc: string) => this.cardsIn(loc).map(c => cardSprite(c));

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
        const turnOrder = sprite('cvl-turn-order-tiles', 0, {back: true, classes: 'cvl-turn-order-stack'});
        this.row(d, 'cvl-turn-order', `${_('Round')} ${this.data.round} · ${_('Turn order tiles')}`, [turnOrder], decks['turnOrderStack']);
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
                    <div class="cvl-player-board cvl-sprite" data-sheet="cvl-player-board-a" data-index="0"></div>
                </div>
                <div class="cvl-player-side"></div>
            </div>`;
        (area.querySelector('.cvl-player-name') as HTMLElement).innerText = player.name;
        document.getElementById('cvl-player-areas')!.appendChild(area);

        // character board: base side (rulebook p.5 step 2); [VERIFY] which sprite is which character / side
        area.querySelector('.cvl-character-column')!.appendChild(sprite('cvl-character-boards', this.colourIndex(playerId), {back: true, classes: 'cvl-character-board'}));

        const side = area.querySelector('.cvl-player-side') as HTMLElement;
        const tiles = (loc: string) => this.tilesIn(loc, pid).map(t => tileSprite(t, this.colourIndex));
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
        const r = (key: keyof CarlVonLinnePlayer, label: string) => `<span class="cvl-res" data-res="${String(key)}">${label}: ${player[key]}</span>`;
        side.insertAdjacentHTML('beforeend', `<div class="cvl-resources">
            ${r('containers', _('Containers'))} ${r('tools', _('Tools'))} ${r('coins', _('Coins'))} ${r('taxonomy', _('Taxonomy'))}
            · ${_('Explorer')}: ${this.data.pieces[pid]?.explorer ?? ''}</div>`);
    }
}
