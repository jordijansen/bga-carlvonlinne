import {Game} from "../Game";
import {BgaCards} from "../libs";
import {SHEETS} from "../SpriteData";

/** A face-down card of a pile: only its back is ever shown (the deck content stays hidden). */
export interface PileCard {
    id: string;
    /** Sprite sheet of the component (misc/sprites.json). */
    sheet: string;
}

/**
 * Face-down decks (sketches, letters, turn order tiles, ...) as bga-cards `Deck` stocks, so they get the built-in
 * deck counter, thickness and shuffle animation. One manager for every kind of pile: a pile's top card is a fake card
 * whose back is the back sprite of its sheet. The pile takes the size of its container (a board slot or a row cell).
 */
export class PileManager extends BgaCards.Manager<PileCard> {
    private sheets: Record<string, string> = {};

    constructor(game: Game) {
        super({
            type: 'cvl-pile',
            animationManager: game.animationManager,
            // nominal size: the real size comes from the container (CSS, .cvl-pile)
            cardWidth: 100,
            cardHeight: 100,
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
     * Turn `element` (empty, with an id) into a face-down deck of `count` cards of `sheet`, with the bga-cards counter.
     * Empty decks show nothing (counter hidden).
     */
    public createDeck(element: HTMLElement, sheet: string, count: number): InstanceType<typeof BgaCards.Deck<PileCard>> {
        this.sheets[element.id] = sheet;
        const size = SHEETS[sheet]?.size;
        if (size) {
            element.style.aspectRatio = `${size[0]} / ${size[1]}`; // the deck takes the component's proportions
        }
        element.classList.add('cvl-pile-deck'); // not `cvl-pile`: that is the class bga-cards puts on the card elements
        element.dataset.sheet = sheet;
        return new BgaCards.Deck<PileCard>(this, element, {
            cardNumber: count,
            autoUpdateCardNumber: true,
            counter: {show: true, position: 'center', extraClasses: 'round', hideWhenEmpty: true, size: 30},
        });
    }
}
