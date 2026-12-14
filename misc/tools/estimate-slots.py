"""Estimate slot positions from the print PDFs' geometry -> misc/slots.json, plus numbered overlay previews.

    misc/tools/.venv/bin/python misc/tools/estimate-slots.py

All positions are % of the trimmed sprite (left, top, width, height), so they apply to the rendered sheets.
Each group has a `confidence` (high: read from a cut-out / text; medium: inferred from icon images; low: guessed)
and `verified: false` until the user checks misc/previews/slots-*.jpg and corrects misc/slots.json by hand.
Re-running never overwrites a group already marked verified.
"""
import json, pathlib, sys
import pymupdf
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from diecuts import diecut_paths, spans  # noqa: E402
from strip_cut import strip_cut_lines  # noqa: E402

A = pathlib.Path(json.loads((ROOT / 'misc/tools/sheets.json').read_text())['assetsDir'])
OUT = ROOT / 'misc/slots.json'
PREVIEWS = ROOT / 'misc/previews'

# sizes in pt, from the punchboard die cuts
SAMPLE_PT, SKETCH_PT, LENS_PT, SCORING_PT, POND_PT, LETTER_PT = 145, 61, 71, 71, 56, (179, 116)


def pct(t, x, y):
    return round((x - t.x0) / t.width * 100, 2), round((y - t.y0) / t.height * 100, 2)


def box(t, x, y, w, h):
    """[left, top, width, height] in % from pt values."""
    l, tp = pct(t, x, y)
    return [l, tp, round(w / t.width * 100, 2), round(h / t.height * 100, 2)]


def images(page):
    t = page.trimbox
    res = []
    for i in page.get_image_info(xrefs=True):
        b = pymupdf.Rect(i['bbox'])
        res.append({'xref': i['xref'], 'rect': b, 'pct': box(t, b.x0, b.y0, b.width, b.height)})
    return res


def detect_square(page, near, size_range=(136, 160), search=(-130, 30, -230, 90)):
    """The printed square outline (sample space) near a point: maximises edge strength along a square's border.
    `near` = (x, y) in pt (page coordinates); search window (dx0, dx1, dy0, dy1) relative to it. Returns (Rect, score)."""
    import numpy as np
    from scipy import ndimage
    t = page.trimbox
    pix = page.get_pixmap(matrix=pymupdf.Matrix(1, 1), clip=t)
    a = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.h, pix.w, pix.n)[..., :3].mean(axis=2)
    cv = np.cumsum(np.abs(ndimage.sobel(a, 1)), axis=0)  # vertical edges, summed down columns
    ch = np.cumsum(np.abs(ndimage.sobel(a, 0)), axis=1)  # horizontal edges, summed along rows
    H, W = a.shape
    nx, ny = near[0] - t.x0, near[1] - t.y0

    def score(x, y, s):
        if x < 0 or y < 0 or x + s >= W or y + s >= H:
            return -1
        return (cv[y + s, x] - cv[y, x] + cv[y + s, x + s] - cv[y, x + s] + ch[y, x + s] - ch[y, x] + ch[y + s, x + s] - ch[y + s, x]) / (4 * s)

    best = max(((score(x, y, s), x, y, s) for s in range(size_range[0], size_range[1], 2)
                for y in range(int(ny + search[2]), int(ny + search[3]), 2) for x in range(int(nx + search[0]), int(nx + search[1]), 2)))
    _, bx, by, bs = best  # refine at 1 pt
    best = max(((score(x, y, s), x, y, s) for s in range(bs - 2, bs + 3) for y in range(by - 2, by + 3) for x in range(bx - 2, bx + 3)))
    sc, x, y, s = best
    return pymupdf.Rect(t.x0 + x, t.y0 + y, t.x0 + x + s, t.y0 + y + s), float(sc)


def group(name, confidence, slots, note=''):
    return {'confidence': confidence, 'verified': False, 'note': note, 'slots': slots}


# ---------------- main board ----------------

def board():
    page = pymupdf.open(A / 'Linne - Board V34.pdf')[0]
    t = page.trimbox
    sp = spans(page)
    imgs = images(page)
    W, H = t.width, t.height
    g = {}

    # map: sample tiles from the location names (upper row: name under the tile, lower row: name above it);
    # one-time reward spaces = the column of small icons just left of the tile
    names = {s['text'].strip(): s for s in sp if s['font'].startswith('Alegreya')}
    tiles, rewards = [], []
    order = ['Borlänge', 'Jokkmokk', 'Umeå', 'Tärnaby', 'Boden', 'Gällivare', 'Uppsala', 'Åre']  # Constants::MAP_LOCATIONS
    for i, n in enumerate(order):
        s = names[n]
        # the printed sample space: a square outline above (upper row) or below the name, detected in the art;
        # the tile (145 pt) is centred on it
        square, sc = detect_square(page, ((s['bbox'][0] + s['bbox'][2]) / 2, (s['bbox'][1] + s['bbox'][3]) / 2))
        cx, cy = (square.x0 + square.x1) / 2, (square.y0 + square.y1) / 2
        r = pymupdf.Rect(cx - SAMPLE_PT / 2, cy - SAMPLE_PT / 2, cx + SAMPLE_PT / 2, cy + SAMPLE_PT / 2)
        tiles.append({'id': i, 'name': n, 'box': box(t, r.x0, r.y0, r.width, r.height),
                      'detected': {'square': box(t, square.x0, square.y0, square.width, square.height), 'score': round(sc)}})
        col = sorted([im for im in imgs if 18 < im['rect'].width < 36 and r.x0 - 55 < im['rect'].x0 < r.x0 - 5
                      and r.y0 - 10 < im['rect'].y0 < r.y1], key=lambda im: im['rect'].y0)
        for j, im in enumerate(col):
            rewards.append({'id': f'{i}-{j}', 'location': n, 'space': j, 'box': im['pct']})
    g['mapSamples'] = group('mapSamples', 'high', tiles,
                            'Sample tile centred on the printed square outline (detected: edge strength along a ~140 pt square near the location name).')
    g['mapOneTimeRewards'] = group('mapOneTimeRewards', 'medium', rewards,
                                   'Icon column left of each sample tile, top to bottom (space 0 = top). Setup cards block the top / bottom ones.')

    # paths with a coin cost: coin icons on the map + the nearest number
    nums = [s for s in sp if s['font'].startswith('Salsa') and s['text'].strip().isdigit()]
    paths = []
    for im in [im for im in imgs if im['xref'] == 53]:
        c = im['rect']
        n = min(nums, key=lambda s: abs(s['bbox'][0] - c.x0) + abs(s['bbox'][1] - c.y0))
        paths.append({'id': len(paths), 'cost': int(n['text']), 'between': None, 'box': im['pct']})
    g['mapPathCosts'] = group('mapPathCosts', 'medium', paths, 'Coin icons on map paths with the printed cost. `between` (the two locations) still to fill in.')

    # sketch decks: 3 slots at the top of the map
    decks = sorted([im for im in imgs if im['xref'] == 43 and im['rect'].y0 < H * 0.2], key=lambda im: im['rect'].x0)
    g['sketchDecks'] = group('sketchDecks', 'medium', [{'id': i, 'box': im['pct']} for i, im in enumerate(decks)], '3 sketch deck slots, top of the map.')
    g['mapSketchSpaces'] = group('mapSketchSpaces', 'low', [{'id': i, 'box': [36.0 + i * 0, 10 + i * 20, SKETCH_PT / W * 100, SKETCH_PT / H * 100]} for i in range(4)],
                                 'NOT FOUND in the geometry: placeholder column. Please mark the 4 sketch locations.')

    # ponds (3, right of the garden) + pond sketch below each
    ponds = sorted([im for im in imgs if im['xref'] == 43 and im['rect'].y0 > H * 0.2], key=lambda im: im['rect'].y0)
    g['ponds'] = group('ponds', 'medium', [{'id': i, 'box': box(t, im['rect'].x0, im['rect'].y0, POND_PT, POND_PT)} for i, im in enumerate(ponds)],
                       'Pond tile per garden row (top part of the pond).')
    g['pondSketches'] = group('pondSketches', 'low', [{'id': i, 'box': box(t, im['rect'].x0, im['rect'].y0 + POND_PT + 4, SKETCH_PT, SKETCH_PT)} for i, im in enumerate(ponds)],
                              'Sketch under each pond (bottom part).')

    # garden: 6 columns x 6 lines (3 rows of 2 lines, 12 spaces per row), from the reward icons on the spaces
    cols = [42.6, 45.6, 48.8, 51.6, 54.7, 57.5]
    lines = [16.3, 26.2, 36.6, 46.3, 56.5, 65.6]
    garden = [{'id': li * 6 + ci, 'row': li // 2, 'bed': None, 'reward': None, 'box': [c, l, 2.4, 7.6]}
              for li, l in enumerate(lines) for ci, c in enumerate(cols)]
    g['garden'] = group('garden', 'low', garden, '36 spaces (3 rows x 12). Grid inferred from the reward icons; `bed` (which flower bed) and `reward` to fill in.')
    g['gardenRewardTiles'] = group('gardenRewardTiles', 'low', [{'id': s, 'shape': s, 'box': [38.2, 14 + i * 21, 81 / W * 100, 129 / H * 100]}
                                                              for i, s in enumerate(['T', 'square', 'L'])], 'Left of the garden, one per shape (order guessed).')

    # university tracks: rows at the multiplier texts; scoring tile at the end
    mult = sorted({round(s['bbox'][1]) for s in sp if s['text'].strip() in ('1×', '2×', '3×') and s['bbox'][0] > t.x0 + W * 0.6})
    tracks = []
    for i, y in enumerate(mult[:3]):
        yy = (y - t.y0) / H * 100
        tracks.append({'id': i, 'track': ['green', 'orange', 'purple'][i], 'spaces': [[round(64.0 + k * 2.8, 2), round(yy - 1.2, 2), 1.3, 4.3] for k in range(9)],
                       'multipliers': {'1x': 68.2, '2x': 76.6, '3x': 85.0, '4x': 89.3},
                       'scoringTile': [90.2, round(yy - 3.0, 2), SCORING_PT / W * 100, SCORING_PT / H * 100]})
    g['universityTracks'] = group('universityTracks', 'low', tracks, 'Rows from the 1x/2x/3x texts; space count and colour order guessed.')

    # achievements: 4 rows x 3 claim spaces (6 / 3 / 1 points, SpecialRulings R5)
    claims = sorted([im for im in imgs if im['xref'] == 29], key=lambda im: (im['rect'].y0, im['rect'].x0))
    ach = []
    for r in range(4):
        row = claims[r * 3:(r + 1) * 3]
        y = row[0]['pct'][1]
        ach.append({'id': r, 'tile': [91.0, round(y - 2.5, 2), SCORING_PT / W * 100, SCORING_PT / H * 100],
                    'claims': [{'points': p, 'box': im['pct']} for p, im in zip([6, 3, 1], row)]})
    g['achievements'] = group('achievements', 'medium', ach, 'Claim spaces read from the 6/3/1 texts (high); tile position left of them guessed.')

    # turn order: 4 marker spaces (texts 1-4) and the tile below them
    to = sorted([s for s in sp if s['font'].startswith('MADEM') and s['text'].strip() in '1234' and abs((s['bbox'][1] - t.y0) / H * 100 - 75.2) < 1],
                key=lambda s: s['bbox'][0])
    g['turnOrderSpaces'] = group('turnOrderSpaces', 'medium', [{'id': i, 'box': box(t, s['bbox'][0] - 6, s['bbox'][1] - 2, 22, 22)} for i, s in enumerate(to)],
                                 'Marker spaces above the turn order tile (printed 1-4).')
    g['turnOrderTile'] = group('turnOrderTile', 'low', [{'id': 0, 'box': [42.5, 78.0, 163 / W * 100, 51 / H * 100]}], 'Turn order tile stack under the marker spaces.')
    g['lensDisplay'] = group('lensDisplay', 'low', [{'id': i, 'box': [51.0 + i * 3.0, 80.0, LENS_PT / W * 100, LENS_PT / H * 100]} for i in range(4)],
                             'NOT FOUND: 4 circular spaces at the bottom of the board, placeholder.')
    # letter display: arch rewards around y 71%, cards below
    # arch reward numbers (mixed fonts) on one line around y 72.3 %, right half of the board
    arches = sorted([s for s in sp if s['text'].strip().isdigit() and abs((s['bbox'][1] - t.y0) / H * 100 - 72.3) < 0.5
                     and (s['bbox'][0] - t.x0) / W > 0.6 and (s['bbox'][0] - t.x0) / W < 0.9], key=lambda s: s['bbox'][0])
    g['letterDisplay'] = group('letterDisplay', 'low',
                               [{'id': i, 'arch': box(t, s['bbox'][0] - 12, s['bbox'][1] - 4, 30, 24),
                                 'box': box(t, (s['bbox'][0] + s['bbox'][2]) / 2 - LETTER_PT[0] / 2, t.y0 + H * 0.78, *LETTER_PT)}
                                for i, s in enumerate(arches[:3])],
                               f'{len(arches[:3])} arch rewards read from the text (bottom right); cards assumed centred below them.')
    g['lund'] = group('lund', 'low', [{'id': 0, 'box': [36.5, 52.0, 3.0, 6.0]}],
                      'NOT FOUND: explorers start in Lund (rightmost map location); placeholder.')
    g['exoticDisplay'] = group('exoticDisplay', 'low', [{'id': i, 'box': [2.5 + i * 0, 0, 0, 0]} for i in range(4)],
                               'NOT FOUND: stack + 3 tiles, top-left corner. Please mark them.')

    # score track: printed numbers around the edge (high)
    score = {}
    for s in sp:
        if s['font'].startswith('AveriaSerif') and s['text'].strip().isdigit():
            v = int(s['text'].strip())
            score[v] = box(t, s['bbox'][0] - 4, s['bbox'][1] - 4, 24, 24)
    g['scoreTrack'] = group('scoreTrack', 'high' if len(score) > 50 else 'medium',
                            [{'id': v, 'box': b} for v, b in sorted(score.items())], f'{len(score)} printed numbers; the others interpolated later.')
    return g


# ---------------- player board ----------------

def player_board():
    doc = pymupdf.open(A / 'Linne - Player board V23 - A.pdf')
    cut = doc[1]  # page 2: cut-outs only
    t = cut.trimbox
    g = {}
    cuts = [r for r, _ in diecut_paths(cut, min_size=10)]
    inst = sorted([r for r in cuts if round(r.width) == 70], key=lambda r: r.x0)
    crate = [r for r in cuts if round(r.width) == 77]
    names = ['glasses', 'magnifier', 'microscope']
    g['instruments'] = group('instruments', 'high',
                             [{'id': n, 'box': box(t, r.x0, r.y0, r.width, r.height)} for n, r in zip(names, inst)] +
                             [{'id': 'crate', 'box': box(t, r.x0, r.y0, r.width, r.height)} for r in crate],
                             'Lens cut-outs on the eyepieces (1x glasses, 2x magnifier, 3x microscope) and the crate.')
    # library: 2 tall cut-outs = 2 columns of 2 sample spaces; researcher nodes = globes 3 x 3
    libs = sorted([r for r in cuts if round(r.width) == 149], key=lambda r: r.x0)
    spaces = []
    for c, r in enumerate(libs):
        for row in range(2):
            spaces.append({'id': f'{c},{row}', 'box': box(t, r.x0 + 2, r.y0 + row * r.height / 2 + 2, r.width - 4, r.height / 2 - 4)})
    g['librarySpaces'] = group('librarySpaces', 'high', spaces, 'Sample spaces "col,row" (2 x 2, max 4 samples).')
    page = doc[0]
    # globes around the 2 x 2 sample spaces: cluster their x / y positions into a 3 x 3 grid (one globe icon is smaller)
    globes = [im for im in images(page) if 18 < im['rect'].width < 35 and im['pct'][0] > 50 and im['pct'][1] < 75]

    def clusters(values, gap=5.0):
        out = []
        for v in sorted(values):
            if out and v - out[-1][-1] < gap:
                out[-1].append(v)
            else:
                out.append([v])
        return [sum(c) / len(c) for c in out]

    xs, ys = clusters([im['pct'][0] for im in globes]), clusters([im['pct'][1] for im in globes])
    gw, gh = 31 / t.width * 100, 31 / t.height * 100
    nodes = [{'id': f'{x},{y}', 'box': [round(xs[x], 2), round(ys[y], 2), round(gw, 2), round(gh, 2)]}
             for y in range(len(ys)) for x in range(len(xs))]
    g['researcherNodes'] = group('researcherNodes', 'medium', nodes,
                                 f'Globes = researcher positions "x,y" ({len(xs)} x {len(ys)}) around the sample spaces; the centre "1,1" is the start.')
    marks = sorted([r for r in cuts if round(r.width) == 26], key=lambda r: (round(r.y0), r.x0))
    know = []
    order = ['anatomy', 'structure', 'morphology', 'behavior', 'growth', 'development', 'environment', 'soil', 'nutrition']
    for k in range(9):
        pair = marks[k * 2:k * 2 + 2]
        know.append({'id': order[k], 'markers': [box(t, r.x0, r.y0, r.width, r.height) for r in pair]})
    g['notebook'] = group('notebook', 'medium', know, '2 marker spaces per knowledge; column = realm (red, green, blue), row = phylum, guessed from the rulebook icon list.')
    g['lensSlots'] = group('lensSlots', 'low', [{'id': i, 'box': [2.5 + i * 7.9, 83.0, 7.8, 12.5]} for i in range(6)],
                           'Available lenses at the bottom of the work table; placeholder row.')
    return g


# ---------------- overlays ----------------

COLOURS = {'high': (0, 200, 0), 'medium': (255, 160, 0), 'low': (255, 0, 0)}


def overlay(name, pdf, page_no, groups, scale=1.0):
    doc = pymupdf.open(A / pdf)
    strip_cut_lines(doc)
    page = doc[page_no]
    pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), clip=page.trimbox)
    img = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', max(10, int(12 * scale)))
    except OSError:
        font = ImageFont.load_default()
    W, H = img.size

    def rect(b, colour, label):
        if not b or b[2] <= 0:
            return
        x0, y0 = b[0] / 100 * W, b[1] / 100 * H
        draw.rectangle([x0, y0, x0 + b[2] / 100 * W, y0 + b[3] / 100 * H], outline=colour, width=2)
        draw.text((x0 + 2, y0 + 1), label, fill=colour, font=font)

    for gname, g in groups.items():
        c = COLOURS[g['confidence']]
        for s in g['slots']:
            label = f"{gname[:10]}:{s['id']}"
            rect(s.get('box'), c, label)
            for k in ('tile', 'scoringTile', 'arch'):
                rect(s.get(k), c, f"{gname[:10]}:{s['id']}:{k}")
            for j, m in enumerate(s.get('markers', [])):
                rect(m, c, f"{s['id'][:4]}{j}")
            for cl in s.get('claims', []):
                rect(cl['box'], c, str(cl['points']))
            for j, sb in enumerate(s.get('spaces', [])):
                rect(sb, c, str(j))
    PREVIEWS.mkdir(parents=True, exist_ok=True)
    img.save(PREVIEWS / f'slots-{name}.jpg', quality=85)


def main():
    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    new = {'cvl-board': board(), 'cvl-player-board': player_board()}
    for sheet, groups in new.items():  # keep verified groups
        for gname, g in groups.items():
            if old.get(sheet, {}).get(gname, {}).get('verified'):
                groups[gname] = old[sheet][gname]
    new['_doc'] = ('Generated by misc/tools/estimate-slots.py; boxes are [left, top, width, height] in % of the sprite. '
                   'Correct a group by hand and set "verified": true (re-running keeps verified groups).')
    OUT.write_text(json.dumps(new, indent=1, ensure_ascii=False))
    overlay('board', 'Linne - Board V34.pdf', 0, new['cvl-board'], scale=1.6)
    overlay('player-board', 'Linne - Player board V23 - A.pdf', 0, new['cvl-player-board'], scale=2.0)
    for sheet, groups in new.items():
        if sheet.startswith('_'):
            continue
        for gname, g in groups.items():
            print(f"{sheet} {gname}: {len(g['slots'])} slots, {g['confidence']}{' (verified)' if g['verified'] else ''}")


if __name__ == '__main__':
    main()
