import {SHEETS, NAME_BOXES} from "../SpriteData";

/** Tile type => sprite sheet (misc/sprites.json). */
export const TILE_SHEETS: Record<string, string> = {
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

export const CARD_SHEETS: Record<string, string> = {
    Book: 'cvl-books',
    Voyage: 'cvl-voyages',
    Letter: 'cvl-letters',
};

/** A sprite element: `index` is the 0-based front index; `back` shows that front's back side instead. */
export function sprite(sheet: string, index: number, opts: { back?: boolean, classes?: string, id?: string, width?: string } = {}): HTMLDivElement {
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
export function addSampleName(div: HTMLElement, sheet: string, index: number, name: string | undefined) {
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
const BASIC_LENS_SPRITE: Record<number, number> = {1: 2, 2: 1, 3: 3, 4: 4, 5: 5, 6: 0};

/** Tile => sprite (front), with the sample name overlay for sample tiles. */
export function tileSprite(tile: Tile, playerColourIndex: (playerId: number) => number, width?: string): HTMLDivElement {
    const sheet = TILE_SHEETS[tile.type];
    if (!sheet) {
        return flower(tile, playerColourIndex(tile.owner ?? 0), width);
    }
    // basic lenses: one sprite per lens type (identical for every colour, deduplicated); the owner is a coloured ring.
    // The punchboard rows are wild, research, explore, correspond, grow, sail (matched against the rulebook's action
    // icons); LENS_* typeArgs are explore 1, research 2, correspond 3, grow 4, sail 5, wild 6
    const index = tile.type === 'BasicLens' ? BASIC_LENS_SPRITE[tile.typeArg] ?? 0 : tile.typeArg - 1;
    const div = sprite(sheet, index, {id: `cvl-tile-${tile.id}`, classes: `cvl-tile cvl-tile-${tile.type}`, width});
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

/** Wooden piece kinds = sheets cvl-piece-<kind> (rulebook p.3), one column per colour in gameinfos order. */
/** Wooden pieces in the player colours: sheets cvl-piece-<kind> (wooden components PDF), one sprite per colour. */
export type PieceKind = 'speech' | 'turn-order' | 'marker' | 'ship' | 'explorer' | 'researcher';

/** A wooden piece sprite. `colourIndex` = index of the colour in gameinfos player_colors (yellow, red, blue, purple). */
export function pieceSprite(kind: PieceKind, colourIndex: number, classes = ''): HTMLDivElement {
    return sprite(`cvl-piece-${kind}`, Math.max(0, colourIndex), {classes: `cvl-piece cvl-piece-${kind} ${classes}`});
}

/** Single wooden pieces (one sprite): the rudder, Linné's sample markers, Baret's ship (advanced game). */
export function singlePieceSprite(kind: 'rudder' | 'linne-marker' | 'baret-ship', classes = ''): HTMLDivElement {
    return sprite(`cvl-piece-${kind}`, 0, {classes: `cvl-piece cvl-piece-${kind} ${classes}`});
}

/**
 * Flower tokens (wooden components PDF): per colour 6 sprites, the light-side fronts with 1, 2, 3 blooms, then the
 * cultivated backs with 2, 3, 4 blooms (misc/sprites.json cvl-flowers layout). typeArg = light-side blooms.
 */
export function flowerIndex(tile: Tile, colourIndex: number): number {
    return Math.max(0, colourIndex) * 6 + (tile.side ? 3 : 0) + (tile.typeArg - 1);
}

function flower(tile: Tile, colourIndex: number, width?: string): HTMLDivElement {
    const div = sprite('cvl-flowers', flowerIndex(tile, colourIndex), {id: `cvl-tile-${tile.id}`, classes: 'cvl-tile cvl-flower', width});
    div.dataset.blooms = `${tile.typeArg + (tile.side ? 1 : 0)}`;
    div.dataset.side = `${tile.side}`;
    return div;
}

/** Voyage typeArgs 21-24 (starting cards, marked S) are in their own sheet. */
function cardSheet(card: Card): [string, number] {
    if (card.type === 'Voyage' && card.typeArg >= (SHEETS['cvl-starting-voyages']?.firstPage ?? 21)) {
        return ['cvl-starting-voyages', card.typeArg - SHEETS['cvl-starting-voyages'].firstPage];
    }
    return [CARD_SHEETS[card.type], card.typeArg - 1];
}

export function cardSprite(card: Card, width?: string): HTMLDivElement {
    const [sheet, index] = cardSheet(card);
    const div = sprite(sheet, index, {id: `cvl-card-${card.id}`, classes: `cvl-card cvl-card-${card.type}`, width});
    div.title = card.title ?? card.follower ?? '';
    return div;
}
