"""Estimate icon-only setup data -> misc/icon-estimates.json, for the user to verify / correct.

    misc/tools/.venv/bin/python misc/tools/estimate-icons.py

- turnOrderTiles: reward per marker space (0 = leftmost) on each of the 5 tiles
- universityTracks: bonus spaces (reward) and multiplier spaces per track, space indexes as in misc/slots.json
- setupCards: per card side (2 / 3 players): blocked one-time reward spaces per location (arrow up = top spaces,
  arrow down = bottom spaces, one marker per arrow) and the garden squares with a flower (light / dark side)
- startingPlacement: library spaces a starting sample may be placed on

Every entry has `confidence` (high / medium / low) and `source`. Once verified, copy the corrected values into
misc/component-data-manual.json (merged by gen-php-data.py); this file is regenerated and never read by the game.
"""
import json, pathlib, sys
import numpy as np
import pymupdf
from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from diecuts import diecut_paths, spans  # noqa: E402
from icons import RasterLegend  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
A = pathlib.Path(json.loads((ROOT / 'misc/tools/sheets.json').read_text())['assetsDir'])
LOCATIONS = ['Borlänge', 'Jokkmokk', 'Umeå', 'Tärnaby', 'Boden', 'Gällivare', 'Uppsala', 'Åre']  # Constants::MAP_LOCATIONS


def turn_order(raster):
    """Icons are raster images shared with the rulebook legend: matched by image data (RasterLegend)."""
    doc = pymupdf.open(A / 'Carl Linne - Punchboard - v5 front.pdf')
    page = doc[4]
    tiles = [r for r, _ in diecut_paths(page) if round(r.width) == 163]
    sp = spans(page)
    out = []
    for i, r in enumerate(tiles, 1):
        icons = sorted([im for im in page.get_image_info(xrefs=True)
                        if r.contains(pymupdf.Rect(im['bbox']).irect.tl) and pymupdf.Rect(im['bbox']).width < r.width * 0.5],
                       key=lambda im: im['bbox'][0])
        nums = [(s['text'].strip(), s['bbox'][0]) for s in sp if r.contains(pymupdf.Rect(s['bbox']).irect.tl)]
        spaces = [{'space': 0, 'reward': None, 'confidence': 'high', 'source': 'no icon on the leftmost space'}]
        for j, im in enumerate(icons, 1):
            b = pymupdf.Rect(im['bbox'])
            rtype, label, dist = raster.match(doc, im['xref'])
            # the coin icon is the only one without a close legend twin; rulebook p.9 example: the second space gives 1 coin
            if j == 1 and rtype in (None, 'points'):
                rtype, label = 'coin', f'{label} -> coin (rulebook p.9 example)'
            amount = next((int(n) for n, x in nums if b.x0 - 2 <= x <= b.x1 + 12 and n.isdigit()), 1)
            spaces.append({'space': j, 'reward': {'type': rtype, 'amount': amount},
                           'confidence': 'high' if dist < 15 or j == 1 else 'low', 'source': f'raster match "{label}" distance {dist}'})
        out.append({'typeArg': i, 'spaces': spaces})
    return out


def university_tracks(raster):
    """Bonus spaces + multipliers per track (green, orange, purple top to bottom), in misc/slots.json space indexes
    (0 = start circle). Icons above a track are placed over the space they belong to."""
    doc = pymupdf.open(A / 'Linne - Board V34.pdf')
    page = doc[0]
    t = page.trimbox
    slots = json.loads((ROOT / 'misc/slots.json').read_text())['cvl-board']['universityTracks']['slots']
    sp = spans(page)
    coin = next(im['xref'] for im in pymupdf.open(A / 'Carl Linne - Punchboard - v5 front.pdf')[4].get_image_info(xrefs=True) if im['xref'] == 1049)
    coin_pixels = raster.pixels(pymupdf.open(A / 'Carl Linne - Punchboard - v5 front.pdf'), coin)
    out = []
    for s in slots:
        centres = [x + w / 2 for x, y, w, h in s['spaces']]
        top = s['spaces'][1][1]
        nearest = lambda xp: min(range(1, len(centres)), key=lambda k: abs(centres[k] - xp))
        bonuses = []
        for im in page.get_image_info(xrefs=True):
            b = im['bbox']
            x, y, w = (b[0] - t.x0) / t.width * 100, (b[1] - t.y0) / t.height * 100, (b[2] - b[0]) / t.width * 100
            if not (65 < x < 88 and top - 13 < y < top - 7) or w > 1.15:
                continue  # multiplier banners (wider) and other rows
            rtype, label, dist = raster.match(doc, im['xref'])
            if float(np.abs(raster.pixels(doc, im['xref']) - coin_pixels).mean()) < 5:
                rtype, label, dist = 'coin', 'same art as the turn order coin', 0.0
            amount = next((int(q['text']) for q in sp if q['text'].strip().isdigit()
                           and b[0] - 2 <= q['bbox'][0] <= b[2] + 8 and b[1] - 2 <= q['bbox'][1] <= b[3]), 1)
            bonuses.append({'space': nearest(x + w / 2), 'reward': {'type': rtype, 'amount': amount},
                            'confidence': 'medium' if dist < 15 else 'low', 'source': f'raster match "{label}" distance {dist}'})
        multipliers = {str(nearest(x + 0.25)): int(m[0]) for m, x in s['multipliers'].items()}
        out.append({'track': s['track'], 'spaces': len(centres) - 1, 'bonuses': sorted(bonuses, key=lambda b: b['space']),
                    'multipliers': multipliers, 'confidence': 'medium',
                    'source': 'multiplier labels (1x-4x) mapped to the nearest space; the last space is the exclusive 4x space (rulebook p.9). '
                              'Coin amount 2 matches the rulebook p.9 example (3 green lectures -> 2 coins)'})
    return out


def setup_cards():
    """Front = 2-player side (printed 2), back = 3-player side (printed 3), one PDF page per card."""
    out = []
    for side, file in ((2, 'Setup cards 120×70 2 Front.pdf'), (3, 'Setup cards 120×70 2 Back.pdf')):
        doc = pymupdf.open(A / file)
        for pn, page in enumerate(doc, 1):
            t = page.trimbox
            rows = {s['text'].strip().replace('Borlange', 'Borlänge'): (s['bbox'][1] + s['bbox'][3]) / 2
                    for s in spans(page) if s['font'].startswith('Alegreya')}
            blocked = {loc: {'top': 0, 'bottom': 0} for loc in LOCATIONS}
            for dr in page.get_drawings():
                r = dr['rect']
                if not (10 < r.width < 20 and 9 < r.height < 16):
                    continue
                pix = page.get_pixmap(matrix=pymupdf.Matrix(8, 8), clip=r)
                a = 255 - np.asarray(Image.frombytes('RGB', (pix.width, pix.height), pix.samples).convert('L'), dtype=float)
                h = a.shape[0]
                up = (a[:h // 3] > 100).sum(axis=1).mean() < (a[-h // 3:] > 100).sum(axis=1).mean()  # narrow top = points up
                cy = (r.y0 + r.y1) / 2
                loc = min(rows, key=lambda n: abs(rows[n] - cy))
                blocked[loc]['top' if up else 'bottom'] += 1
            # garden scheme: light (xref 15) / dark (xref 16) squares on a 6 x 6 grid (same grid as misc/slots.json garden)
            squares = []
            for im in page.get_image_info(xrefs=True):
                if im['xref'] not in (15, 16) or (im['bbox'][0] - t.x0) / t.width < 0.4:
                    continue
                b = pymupdf.Rect(im['bbox'])
                x = ((b.x0 + b.x1) / 2 - t.x0) / t.width * 100
                y = ((b.y0 + b.y1) / 2 - t.y0) / t.height * 100
                col = int(round((x - 48.9) / 8.4))
                line = int(round((y - 13.5) / 14.4))
                squares.append({'space': max(0, min(5, line)) * 6 + max(0, min(5, col)), 'side': 'light' if im['xref'] == 15 else 'dark',
                                'at': [round(x, 1), round(y, 1)]})
            out.append({'card': pn, 'players': side,
                        'blocked': {k: v for k, v in blocked.items() if v['top'] or v['bottom']},
                        'flowers': sorted(squares, key=lambda s: s['space']),
                        'confidence': {'blocked': 'medium', 'flowers': 'low'},
                        'source': 'arrow shapes per location row (filled narrow-top = up); squares mapped to a 6 x 6 garden grid (spacing guessed)'})
    return out


def preview(data):
    """misc/previews/icons-turn-order.jpg and icons-setup-cards.jpg: the art with the estimated values written on it."""
    from PIL import ImageDraw, ImageFont
    font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 14)
    out = ROOT / 'misc/previews'
    out.mkdir(parents=True, exist_ok=True)

    page = pymupdf.open(A / 'Carl Linne - Punchboard - v5 front.pdf')[4]
    tiles = [r for r, _ in diecut_paths(page) if round(r.width) == 163]
    rows = []
    for r, t in zip(tiles, data['turnOrderTiles']):
        pix = page.get_pixmap(matrix=pymupdf.Matrix(3, 3), clip=r)
        img = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
        canvas = Image.new('RGB', (img.width, img.height + 80), 'white')
        canvas.paste(img)
        d = ImageDraw.Draw(canvas)
        for s in t['spaces']:
            rw = s['reward'] or {}
            d.text((8 + s['space'] * img.width // 4, img.height + 4),
                   f"{s['space']}: {str(rw.get('type', '-'))[:14]}\n x{rw.get('amount', '')} ({s['confidence']})", fill='black', font=font)
        d.text((4, 4), f"tile {t['typeArg']}", fill='red', font=font)
        rows.append(canvas)
    sheet = Image.new('RGB', (max(i.width for i in rows), sum(i.height for i in rows)), 'white')
    y = 0
    for i in rows:
        sheet.paste(i, (0, y)); y += i.height
    sheet.save(out / 'icons-turn-order.jpg', quality=85)

    board = pymupdf.open(A / 'Linne - Board V34.pdf')[0]
    t = board.trimbox
    clip = pymupdf.Rect(t.x0 + t.width * 0.63, t.y0, t.x1, t.y0 + t.height * 0.64)
    pix = board.get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5), clip=clip)
    img = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
    d = ImageDraw.Draw(img)
    slots = json.loads((ROOT / 'misc/slots.json').read_text())['cvl-board']['universityTracks']['slots']
    to_px = lambda xp, yp: ((t.x0 + t.width * xp / 100 - clip.x0) * 1.5, (t.y0 + t.height * yp / 100 - clip.y0) * 1.5)
    for s, tr in zip(slots, data['universityTracks']):
        bonus = {b['space']: b['reward'] for b in tr['bonuses']}
        for k, (x, y, w, h) in enumerate(s['spaces']):
            px, py = to_px(x, y + h)
            label = str(k) + (f"\n{bonus[k]['type'][:4]}{bonus[k]['amount']}" if k in bonus else '') + \
                (f"\n{tr['multipliers'][str(k)]}x" if str(k) in tr['multipliers'] else '')
            d.text((px, py + 2), label, fill='red', font=font)
    img.save(out / 'icons-university-tracks.jpg', quality=85)

    cards = []
    for side, file in ((2, 'Setup cards 120×70 2 Front.pdf'), (3, 'Setup cards 120×70 2 Back.pdf')):
        for pn, page in enumerate(pymupdf.open(A / file), 1):
            c = next(c for c in data['setupCards'] if c['card'] == pn and c['players'] == side)
            pix = page.get_pixmap(matrix=pymupdf.Matrix(2.5, 2.5), clip=page.trimbox)
            img = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
            d = ImageDraw.Draw(img)
            for f in c['flowers']:
                x, y = f['at'][0] / 100 * img.width, f['at'][1] / 100 * img.height
                d.text((x - 8, y - 8), f"{f['space']}{f['side'][0]}", fill='red', font=font)
            text = f"card {pn} / {side}p  blocked: " + ', '.join(f"{k} T{v['top']} B{v['bottom']}" for k, v in c['blocked'].items())
            canvas = Image.new('RGB', (img.width, img.height + 24), 'white')
            canvas.paste(img)
            ImageDraw.Draw(canvas).text((4, img.height + 4), text, fill='black', font=font)
            cards.append(canvas)
    sheet = Image.new('RGB', (cards[0].width * 2, cards[0].height * 4), 'white')
    for i, c in enumerate(cards):
        sheet.paste(c, ((i // 4) * c.width, (i % 4) * c.height))
    sheet.save(out / 'icons-setup-cards.jpg', quality=85)


def main():
    raster = RasterLegend()
    data = {
        '_doc': 'Generated by misc/tools/estimate-icons.py. Estimates to verify; copy corrected values to misc/component-data-manual.json.',
        'turnOrderTiles': turn_order(raster),
        'universityTracks': university_tracks(raster),
        'setupCards': setup_cards(),
        'startingPlacement': {
            'spaces': ['0,0', '0,1'], 'confidence': 'low',
            'source': 'rulebook p.5 step 11 "positions marked on the left side": read as the left library column; the tiles carry the same '
                      'placement diagram, so the rule is the same for all 6 starting samples',
        },
    }
    (ROOT / 'misc/icon-estimates.json').write_text(json.dumps(data, indent=1, ensure_ascii=False))
    preview(data)
    for t in data['turnOrderTiles']:
        print('turn order', t['typeArg'], [(s['space'], s['reward'], s['confidence']) for s in t['spaces']])
    for t in data['universityTracks']:
        print('track', t['track'], t['spaces'], t['multipliers'], [(b['space'], b['reward'], b['source']) for b in t['bonuses']])
    for c in data['setupCards']:
        print(f"setup card {c['card']} ({c['players']}p): blocked {c['blocked']}, {len(c['flowers'])} flowers {[ (f['space'], f['side'][0]) for f in c['flowers']]}")


if __name__ == '__main__':
    main()
