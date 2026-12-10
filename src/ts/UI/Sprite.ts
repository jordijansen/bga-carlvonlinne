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
    label.classList.add('cvl-sample-name', 'bga-autofit');
    label.style.left = `${box[0]}%`;
    label.style.top = `${box[1]}%`;
    label.style.width = `${box[2]}%`;
    label.style.height = `${box[3]}%`;
    label.innerText = _(name);
    div.appendChild(label);
}

/** Tile => sprite (front), with the sample name overlay for sample tiles. */
export function tileSprite(tile: Tile, playerColourIndex: (playerId: number) => number, width?: string): HTMLDivElement {
    const sheet = TILE_SHEETS[tile.type];
    if (!sheet) {
        return flower(tile, width);
    }
    let index = tile.typeArg - 1;
    if (tile.type === 'BasicLens') {
        // [VERIFY] grid: one row per lens type, one column per player colour (misc/tools/sheets.json)
        index = (tile.typeArg - 1) * 4 + playerColourIndex(tile.owner);
    }
    const div = sprite(sheet, index, {id: `cvl-tile-${tile.id}`, classes: `cvl-tile cvl-tile-${tile.type}`, width});
    div.dataset.typeArg = `${tile.typeArg}`;
    if (tile.type === 'Sample' || tile.type === 'ExoticSample' || tile.type === 'StartingSample') {
        addSampleName(div, sheet, index, tile.name);
        div.title = tile.latin ?? '';
    }
    return div;
}

/** Flower tiles are not in the print assets: drawn in CSS, in the owner's colour, with the number of blooms. */
function flower(tile: Tile, width?: string): HTMLDivElement {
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

export function cardSprite(card: Card, width?: string): HTMLDivElement {
    const sheet = CARD_SHEETS[card.type];
    const div = sprite(sheet, card.typeArg - 1, {id: `cvl-card-${card.id}`, classes: `cvl-card cvl-card-${card.type}`, width});
    div.title = card.title ?? card.follower ?? '';
    return div;
}
