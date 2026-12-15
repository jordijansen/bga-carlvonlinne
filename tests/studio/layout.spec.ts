import {expect, test} from '@playwright/test';
import {expectNoGameErrors, openTable, tableId} from './studio';

/**
 * Layout checks that don't need a human eye. Read-only: no game action is sent.
 * Decks (bga-cards Deck, PileManager): the deck is drawn at its slot's size, its top card fills it, and the
 * built-in counter fits inside it.
 */
/** The player board is the hand-made img/cvl-player-board.jpg: its image loads and keeps the 1089 x 681 proportions. */
test('player board image loads', async ({page}) => {
    const {game, errors} = await openTable(page, tableId());
    const res = await game.evaluate(async () => {
        const board = document.querySelector('.cvl-player-board') as HTMLElement | null;
        if (!board) return null;
        const url = getComputedStyle(board).backgroundImage.replace(/^url\("?|"?\)$/g, '');
        const img = new Image();
        img.src = url;
        await img.decode().catch(() => null);
        const b = board.getBoundingClientRect();
        return {url, natural: [img.naturalWidth, img.naturalHeight], ratio: b.width / b.height};
    });
    console.log(JSON.stringify(res));
    expect(res, 'player board drawn').not.toBeNull();
    expect(res!.url).toContain('cvl-player-board.jpg');
    expect(res!.natural).toEqual([1089, 681]);
    expect(Math.abs(res!.ratio - 1089 / 681)).toBeLessThan(0.02);
    expectNoGameErrors(errors);
});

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

/**
 * Wooden pieces (wooden components PDF):
 *  - the rudder turns around its pivot, which sits on the centre of the cut-out (slot data-centre, % of the section);
 *  - every player's pieces use one colour column (sprite index), different per player (the colour code of the player
 *    is matched to the nearest piece colour, so any colour code BGA hands out still gives distinct colours).
 */
test('wooden pieces are drawn in the players\' colours, rudder on its cut-out', async ({page}) => {
    const {game, errors} = await openTable(page, tableId());
    const res = await game.evaluate(() => {
        const rudder = document.querySelector('.cvl-piece-rudder') as HTMLElement | null;
        const slot = rudder?.parentElement as HTMLElement | null;
        const section = slot?.parentElement as HTMLElement | null;
        let pivot = null, centre = null;
        if (rudder && slot && section && slot.dataset.centre) {
            // the pivot = transform-origin of the rudder (does not move when rotating). Rotation doesn't change layout,
            // so the element's layout box = its unrotated box: offsetLeft / offsetWidth within the (unrotated) slot.
            // transform-origin is in CSS px of the element; convert with the zoom scale (slot rect px / offset px).
            const style = getComputedStyle(rudder);
            const [ox, oy] = style.transformOrigin.split(' ').map(parseFloat);
            const sr = slot.getBoundingClientRect();
            const scale = sr.width / slot.offsetWidth;
            pivot = {x: sr.x + (rudder.offsetLeft + ox) * scale, y: sr.y + (rudder.offsetTop + oy) * scale};
            const sb = section.getBoundingClientRect();
            const [cx, cy] = slot.dataset.centre.split(',').map(Number);
            centre = {x: sb.x + cx / 100 * sb.width, y: sb.y + cy / 100 * sb.height};
        }
        const players: Record<string, Record<string, string[]>> = {};
        document.querySelectorAll('.cvl-player-area').forEach(area => {
            const pid = area.id.replace('cvl-player-area-', '');
            players[pid] = {};
            area.querySelectorAll('.cvl-piece').forEach(p => {
                const e = p as HTMLElement;
                (players[pid][e.dataset.sheet!] ??= []).push(e.dataset.index!);
            });
        });
        const colours = Object.values((window as any).gameui.gamedatas.players).map((p: any) => p.color);
        return {pivot, centre, rotate: rudder?.style.rotate, players, colours};
    });
    console.log(JSON.stringify(res));
    expect(res.pivot && res.centre, 'rudder drawn with a cut-out centre').toBeTruthy();
    expect(Math.abs(res.pivot!.x - res.centre!.x) <= 2 && Math.abs(res.pivot!.y - res.centre!.y) <= 2,
        `rudder pivot on the cut-out centre: ${JSON.stringify(res)}`).toBe(true);
    expect(['0deg', '120deg', '240deg']).toContain(res.rotate);
    const columns = Object.entries(res.players).map(([pid, sheets]) => {
        const all = Object.values(sheets).flat();
        expect(all.length, `player ${pid} has pieces`).toBeGreaterThan(0);
        expect(new Set(all).size, `player ${pid}: all pieces in one colour ${JSON.stringify(sheets)}`).toBe(1);
        return all[0];
    });
    expect(new Set(columns).size, `each player its own colour ${JSON.stringify(res.players)}`).toBe(columns.length);
    expectNoGameErrors(errors);
});

/**
 * "All" board view: a section that wraps to a new row starts at the map's left edge (grid per width tier in
 * _Table.scss), so the university section sits under the map, not left-aligned with the supplies beside it.
 */
for (const width of [1100, 1400, 1700, 2200]) {
    test(`board sections align with the map at ${width} px`, async ({page}) => {
        await page.setViewportSize({width, height: 1000});
        const {game, errors} = await openTable(page, tableId());
        const boxes = await game.evaluate(() => Object.fromEntries(['cvl-board-map', 'cvl-board-garden', 'cvl-board-rest', 'cvl-displays']
            .map(id => {
                const b = document.getElementById(id)!.getBoundingClientRect();
                return [id, {left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right)}];
            })));
        console.log(width, JSON.stringify(boxes));
        const map = boxes['cvl-board-map'];
        const centre = (b: {left: number, right: number}) => (b.left + b.right) / 2;
        // one column (the garden under the map): every section centred on the map
        const oneColumn = boxes['cvl-board-garden'].top > map.top + 10;
        for (const id of ['cvl-board-garden', 'cvl-board-rest']) {
            const box = boxes[id];
            if (oneColumn) {
                expect(Math.abs(centre(box) - centre(map)), `${id} centred under the map (one column)`).toBeLessThanOrEqual(1);
            } else if (box.top > map.top + 10) {
                expect(Math.abs(box.left - map.left), `${id} on a new row starts at the map's left edge`).toBeLessThanOrEqual(1);
            } else {
                expect(box.left, `${id} next to the map`).toBeGreaterThanOrEqual(map.right - 1);
            }
        }
        expectNoGameErrors(errors);
    });
}

/** Toolbar: the round banner on the board's left edge, the view buttons centred on the page (user feedback P3). */
for (const width of [1100, 1700]) {
    test(`round banner left-aligned with the board, view buttons centred at ${width} px`, async ({page}) => {
        await page.setViewportSize({width, height: 1000});
        const {game, errors} = await openTable(page, tableId());
        const r = await game.evaluate(() => {
            const box = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
            const map = box('#cvl-board-map'), round = box('#cvl-round'), views = box('.cvl-board-views'), area = box('#cvl-board-area');
            return {mapLeft: map.left, roundLeft: round.left, viewsCentre: (views.left + views.right) / 2, areaCentre: (area.left + area.right) / 2};
        });
        console.log(width, JSON.stringify(r));
        expect(Math.abs(r.roundLeft - r.mapLeft), 'round banner on the board edge').toBeLessThanOrEqual(2);
        expect(Math.abs(r.viewsCentre - r.areaCentre), 'view buttons centred').toBeLessThanOrEqual(2);
        expectNoGameErrors(errors);
    });
}
