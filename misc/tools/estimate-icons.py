"""Estimate icon-only setup data -> misc/icon-estimates.json, for the user to verify / correct.

    misc/tools/.venv/bin/python misc/tools/estimate-icons.py

- turnOrderTiles: reward per marker space (0 = leftmost) on each of the 5 tiles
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
from icons import IconMatcher  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
A = pathlib.Path(json.loads((ROOT / 'misc/tools/sheets.json').read_text())['assetsDir'])
LOCATIONS = ['Borlänge', 'Jokkmokk', 'Umeå', 'Tärnaby', 'Boden', 'Gällivare', 'Uppsala', 'Åre']  # Constants::MAP_LOCATIONS
GOOD_MATCH = 25.0


def turn_order(matcher):
    page = pymupdf.open(A / 'Carl Linne - Punchboard - v5 front.pdf')[4]
    tiles = [r for r, _ in diecut_paths(page) if round(r.width) == 163]
    sp = spans(page)
    out = []
    for i, r in enumerate(tiles, 1):
        icons = sorted([pymupdf.Rect(im['bbox']) for im in page.get_image_info()
                        if r.contains(pymupdf.Rect(im['bbox']).irect.tl) and pymupdf.Rect(im['bbox']).width < r.width * 0.5], key=lambda b: b.x0)
        nums = [(s['text'].strip(), s['bbox'][0]) for s in sp if r.contains(pymupdf.Rect(s['bbox']).irect.tl)]
        spaces = [{'space': 0, 'reward': None, 'confidence': 'medium', 'source': 'no icon on the leftmost space'}]
        for j, b in enumerate(icons, 1):
            label, dist = matcher.match(page, b)
            amount = next((int(n) for n, x in nums if b.x0 - 2 <= x <= b.x1 + 12 and n.isdigit()), None)
            if j == 1:
                # rulebook p.9 example: the second space gives 1 coin
                spaces.append({'space': j, 'reward': {'type': 'coin', 'amount': amount or 1}, 'confidence': 'high' if i == 1 else 'medium',
                               'source': f'rulebook p.9 example (icon match "{label}", distance {dist})'})
            else:
                spaces.append({'space': j, 'reward': {'type': label, 'amount': amount or 1},
                               'confidence': 'medium' if dist < GOOD_MATCH else 'low', 'source': f'icon match distance {dist}'})
        out.append({'typeArg': i, 'spaces': spaces})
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
    matcher = IconMatcher()
    data = {
        '_doc': 'Generated by misc/tools/estimate-icons.py. Estimates to verify; copy corrected values to misc/component-data-manual.json.',
        'turnOrderTiles': turn_order(matcher),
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
        print('turn order', t['typeArg'], [(s['space'], (s['reward'] or {}).get('type'), s['confidence']) for s in t['spaces']])
    for c in data['setupCards']:
        print(f"setup card {c['card']} ({c['players']}p): blocked {c['blocked']}, {len(c['flowers'])} flowers {[ (f['space'], f['side'][0]) for f in c['flowers']]}")


if __name__ == '__main__':
    main()
