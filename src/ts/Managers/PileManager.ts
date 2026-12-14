import {Game} from "../Game";
import {BgaCards} from "../libs";
import {SHEETS} from "../SpriteData";

/** A face-down card of a pile: only its back is ever shown (the deck content stays hidden). */
export interface PileCard {
    id: string;
    /** Sprite sheet of the component (misc/sprites.json). */
    sheet: string;
}

type PileDeck = InstanceType<typeof BgaCards.Deck<PileCard>>;

/** Deck counter diameter in px (smaller on small piles). */
const COUNTER_PX = 22;

/**
 * Face-down decks (sketches, letters, turn order tiles, ...) as bga-cards `Deck` stocks, so they get the built-in
 * deck counter, thickness and shuffle animation.
 * bga-cards sizes a Deck and its cards from the manager's `cardWidth` / `cardHeight` (px), so there is one bga-cards
 * manager per pile size: the deck is drawn at exactly that size (never stretched by CSS). A pile's top card is a fake
 * card whose back is the back sprite of its sheet.
 */
export class PileManager {
    private managers: Record<string, InstanceType<typeof BgaCards.Manager<PileCard>>> = {};
    private sheets: Record<string, string> = {};

    constructor(private game: Game) {
    }

    private manager(width: number, height: number) {
        const key = `${width}x${height}`;
        return this.managers[key] ??= new BgaCards.Manager<PileCard>({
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
            fakeCardGenerator: (deckId) => ({id: `${deckId}-top`, sheet: this.sheets[deckId]}),
        });
    }

    /**
     * Turn `element` (empty, with an id, in the DOM) into a face-down deck of `count` cards of `sheet`, drawn at
     * `width` px (height from the sheet's proportions, or `height`), with the bga-cards counter (hidden when empty).
     */
    public createDeck(element: HTMLElement, sheet: string, count: number, width: number, height?: number, counterPosition: 'center' | 'bottom' = 'center'): PileDeck {
        const size = SHEETS[sheet]?.size ?? [1, 1];
        const w = Math.round(width);
        const h = Math.round(height ?? width * size[1] / size[0]);
        this.sheets[element.id] = sheet;
        element.classList.add('cvl-pile-deck'); // not `cvl-pile`: that is the class bga-cards puts on the card elements
        element.dataset.sheet = sheet;
        // counter diameter: bga-cards makes it `size` % of (width + height); aim for ~22 px, at most 45 % of the short side
        const counterPx = Math.min(COUNTER_PX, Math.min(w, h) * 0.45);
        return new BgaCards.Deck<PileCard>(this.manager(w, h), element, {
            cardNumber: count,
            autoUpdateCardNumber: true,
            counter: {show: true, position: counterPosition, extraClasses: 'round', hideWhenEmpty: true, size: counterPx / (w + h) * 100},
        });
    }
}
