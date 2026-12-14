import {expect, test} from '@playwright/test';
import {expectNoGameErrors, openTable, tableId} from './studio';

/**
 * Layout checks that don't need a human eye. Read-only: no game action is sent.
 * Decks (bga-cards Deck, PileManager): the deck is drawn at its slot's size, its top card fills it, and the
 * built-in counter fits inside it.
 */
test('decks fill their slot, card and counter fit the deck', async ({page}) => {
    const {game, errors} = await openTable(page, tableId());
    const decks = await game.evaluate(() => {
        const box = (e: Element | null) => {
            if (!e) return null;
            const b = e.getBoundingClientRect();
            return {x: b.x, y: b.y, w: b.width, h: b.height};
        };
        return [...document.querySelectorAll('.cvl-pile-deck')].map(d => ({
            id: d.id,
            onSlot: d.parentElement?.classList.contains('cvl-slot') ?? false,
            empty: (d as HTMLElement).dataset.empty === 'true',
            deck: box(d),
            slot: box(d.parentElement),
            card: box(d.querySelector('.bga-cards_card')),
            side: box(d.querySelector('.bga-cards_card-side')),
            counter: box(d.querySelector('.bga-cards_card-counter')),
        }));
    });
    expect(decks.length).toBeGreaterThan(0);
    const px = (b: {w: number, h: number} | null) => b ? `${Math.round(b.w)}x${Math.round(b.h)}` : '-';
    console.log(decks.map(d => `${d.id}: slot ${px(d.slot)} deck ${px(d.deck)} card ${px(d.card)} counter ${px(d.counter)}`).join('\n'));
    const near = (a: number, b: number, tol = 2) => Math.abs(a - b) <= tol;
    for (const d of decks) {
        const label = `${d.id} ${JSON.stringify(d)}`;
        const deck = d.deck!;
        const slot = d.slot!;
        if (d.onSlot) {
            expect(near(deck.w, slot.w) && near(deck.h, slot.h), `deck = slot size: ${label}`).toBe(true);
        }
        if (!d.empty) {
            expect(d.card && near(d.card.w, deck.w) && near(d.card.h, deck.h), `card fills the deck: ${label}`).toBe(true);
            expect(d.side && near(d.side.w, deck.w) && near(d.side.h, deck.h), `card side fills the deck: ${label}`).toBe(true);
            const c = d.counter;
            expect(c && c.w > 8 && c.w <= Math.min(deck.w, deck.h) * 0.5 + 1
                && c.x >= deck.x - 1 && c.x + c.w <= deck.x + deck.w + 1
                && c.y >= deck.y - 1 && c.y + c.h <= deck.y + deck.h + 1, `counter inside the deck: ${label}`).toBe(true);
        }
    }
    expectNoGameErrors(errors);
});

/** Wooden pieces (wooden components PDF): the rudder sits on its cut-out; every piece sprite has art (non-zero size). */
test('wooden pieces are drawn', async ({page}) => {
    const {game, errors} = await openTable(page, tableId());
    const res = await game.evaluate(() => {
        const box = (e: Element | null) => {
            if (!e) return null;
            const b = e.getBoundingClientRect();
            return {w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2};
        };
        const rudder = document.querySelector('.cvl-piece-rudder');
        const pieces = [...document.querySelectorAll('.cvl-piece')].map(p => ({cls: p.className, ...box(p)!,
            bg: getComputedStyle(p).backgroundImage}));
        return {rudder: box(rudder), rudderSlot: box(rudder?.parentElement ?? null), pieces};
    });
    console.log(`rudder ${JSON.stringify(res.rudder)} slot ${JSON.stringify(res.rudderSlot)}; ${res.pieces.length} pieces`);
    expect(res.rudder, 'rudder drawn').not.toBeNull();
    expect(Math.abs(res.rudder!.cx - res.rudderSlot!.cx) <= 2 && Math.abs(res.rudder!.cy - res.rudderSlot!.cy) <= 2, 'rudder centred on its cut-out').toBe(true);
    for (const p of res.pieces) {
        expect(p.w > 4 && p.h > 4 && p.bg.includes('cvl-piece-'), `piece drawn: ${JSON.stringify(p)}`).toBe(true);
    }
    expectNoGameErrors(errors);
});
