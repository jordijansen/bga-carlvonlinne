"""Estimate slot positions from the print PDFs' geometry -> misc/slots.json, plus numbered overlay previews.

    misc/tools/.venv/bin/python misc/tools/estimate-slots.py

All positions are % of the trimmed sprite (left, top, width, height), so they apply to the rendered sheets.
Each group has a `confidence` (high: read from a cut-out / text; medium: inferred from icon images; low: guessed)
and `verified: false` until the user checks misc/previews/slots-*.jpg and corrects misc/slots.json by hand.
Re-running never overwrites a group already marked verified.
"""
import json, pathlib, sys
import numpy as np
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


def rudder_geometry():
    """Pivot (px) and arm tips of the rudder sprite (img/cvl-piece-rudder.webp): the 3 arm tips lie on one circle around
    the pivot (circumcentre of the 3 farthest points in the 3 arm directions)."""
    a = np.asarray(Image.open(ROOT / 'img/cvl-piece-rudder.webp').convert('RGBA'))
    ys, xs = np.nonzero(a[..., 3] > 128)
    cy, cx = ys.mean(), xs.mean()
    ang = (np.degrees(np.arctan2(ys - cy, xs - cx)) + 360) % 360
    prof = np.zeros(360)
    np.maximum.at(prof, ang.astype(int), np.hypot(xs - cx, ys - cy))
    arms = sorted(range(360), key=lambda d: -prof[d])
    dirs = []
    for d in arms:  # 3 directions at least 60 deg apart
        if all(min(abs(d - e), 360 - abs(d - e)) > 60 for e in dirs):
            dirs.append(d)
        if len(dirs) == 3:
            break
    tips = []
    for d in dirs:
        m = np.minimum(abs(ang - d), 360 - abs(ang - d)) < 20
        r = np.hypot(xs[m] - cx, ys[m] - cy)
        i = int(np.argmax(r))
        tips.append((float(xs[m][i]), float(ys[m][i])))
    (x1, y1), (x2, y2), (x3, y3) = tips
    dd = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2))
    ux = ((x1 ** 2 + y1 ** 2) * (y2 - y3) + (x2 ** 2 + y2 ** 2) * (y3 - y1) + (x3 ** 2 + y3 ** 2) * (y1 - y2)) / dd
    uy = ((x1 ** 2 + y1 ** 2) * (x3 - x2) + (x2 ** 2 + y2 ** 2) * (x1 - x3) + (x3 ** 2 + y3 ** 2) * (x2 - x1)) / dd
    radius = float(np.mean([np.hypot(x - ux, y - uy) for x, y in tips]))
    angles = sorted(round((np.degrees(np.arctan2(y - uy, x - ux)) + 360) % 360, 1) for x, y in tips)
    return a.shape[1], a.shape[0], ux, uy, radius, angles


def wedge_geometry(page, centre_pt, ring_r_pt):
    """Colour wheel under the rudder: border angles between the red / green / blue wedges and the outer radius of the
    colour (median over all angles), around the cut-out centre. Angles clockwise from the right (image coordinates)."""
    import colorsys
    S = 3
    pix = page.get_pixmap(matrix=pymupdf.Matrix(S, S), clip=page.trimbox)
    img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.h, pix.w, pix.n)[..., :3].astype(float) / 255
    cx, cy, R = centre_pt[0] * S, centre_pt[1] * S, ring_r_pt * S

    def col(x, y):
        xi, yi = int(x), int(y)
        if not (0 <= xi < pix.w and 0 <= yi < pix.h):
            return '.'
        h, l, s = colorsys.rgb_to_hls(*img[yi, xi])
        if s < 0.25 or l > 0.85 or l < 0.12:
            return '.'
        return 'R' if (h < 0.05 or h > 0.93) else 'G' if 0.2 < h < 0.45 else 'B' if 0.5 < h < 0.72 else '.'

    labels, outer = [], []
    for deg in range(360):
        c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg))
        votes = [col(cx + R * f * c, cy + R * f * s) for f in np.linspace(0.45, 0.9, 10)]
        v = [x for x in votes if x != '.']
        lab = max('RGB', key=v.count) if v else '.'
        labels.append(lab)
        if lab != '.':
            fr = [f for f in np.linspace(0.5, 1.3, 81) if col(cx + R * f * c, cy + R * f * s) == lab]
            if fr:
                outer.append(max(fr))
    borders = [d for d in range(360) if labels[d] != '.' and labels[d - 1] != '.' and labels[d] != labels[d - 1]]
    return borders, float(np.median(outer)) * ring_r_pt


def rudder_slot(page, ring, W, H):
    """Rudder slot: the sprite is placed so its pivot is on the ring centre and its tip radius = the colour's outer radius.
    `box` = the unrotated sprite box (board %), `origin` = pivot (% of the sprite) for the CSS rotation."""
    t = page.trimbox
    cx_pct, cy_pct = ring[1] + ring[3] / 2, ring[2] + ring[4] / 2
    centre_pt = (cx_pct / 100 * W, cy_pct / 100 * H)
    ring_r_pt = ring[3] / 100 * W / 2
    sw, sh, px, py, tip_r, tip_angles = rudder_geometry()
    borders, colour_r_pt = wedge_geometry(page, centre_pt, ring_r_pt)
    k = colour_r_pt / tip_r  # pt per sprite px
    left, top = centre_pt[0] - px * k, centre_pt[1] - py * k
    return {'id': 0,
            'box': [round(left / W * 100, 3), round(top / H * 100, 3), round(sw * k / W * 100, 3), round(sh * k / H * 100, 3)],
            'origin': [round(px / sw * 100, 3), round(py / sh * 100, 3)],
            'centre': [round(cx_pct, 3), round(cy_pct, 3)],
            'tipRadius': [round(colour_r_pt / W * 100, 3), round(colour_r_pt / H * 100, 3)],
            'detected': {'circle': list(ring[1:5]), 'score': ring[0], 'ringRadiusPt': round(ring_r_pt, 1),
                         'colourRadiusPt': round(colour_r_pt, 1), 'wedgeBorders': borders, 'tipAngles': tip_angles}}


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

    # detected shapes (misc/tools/shapes.py): squares / circles by edge strength along their outline
    from shapes import Page as ShapePage
    shapes = ShapePage(A / 'Linne - Board V34.pdf')

    def centred(found, w_pt, h_pt):
        """A component box (w x h pt) centred on a detected shape (x%, y%, w%, h%)."""
        cx, cy = found[1] + found[3] / 2, found[2] + found[4] / 2
        return [round(cx - w_pt / W * 100 / 2, 2), round(cy - h_pt / H * 100 / 2, 2), round(w_pt / W * 100, 2), round(h_pt / H * 100, 2)]

    # sketch decks: 3 framed squares (~66 pt) at the top right of the map (rulebook p.6 step 8)
    sd = sorted([r for r in shapes.squares(range(58, 70, 2), (27, 36), (5, 20), 3, 30) if r[0] > 200], key=lambda r: r[1])
    g['sketchDecks'] = group('sketchDecks', 'medium' if len(sd) == 3 else 'low',
                             [{'id': i, 'box': centred(r, SKETCH_PT, SKETCH_PT), 'detected': {'square': list(r[1:5]), 'score': r[0]}} for i, r in enumerate(sd)],
                             'Detected 3 framed squares at the top of the map; deck backs centred on them.')

    # map sketch spaces: the 4 plain framed squares (~62 pt) with near-identical art, outside the sample tiles
    excl = [s['box'] for s in tiles] + [[28.5, 6.5, 8.5, 6.5]]
    sk = [c for c in shapes.squares(range(58, 68, 2), (2, 38.1), (8.3, 91.7), 12, 30)
          if not any(b[0] <= c[1] + c[3] / 2 <= b[0] + b[2] and b[1] <= c[2] + c[4] / 2 <= b[1] + b[3] for b in excl)]
    sk = [c for c in sk if (c[1], c[2]) in {(12.01, 13.98), (24.2, 47.98), (12.76, 38.04), (18.2, 46.6)}] or sk[1:5]
    sk.sort(key=lambda c: (c[2], c[1]))
    g['mapSketchSpaces'] = group('mapSketchSpaces', 'medium',
                                 [{'id': i, 'box': centred(c, SKETCH_PT, SKETCH_PT), 'detected': {'square': list(c[1:5]), 'score': c[0]}} for i, c in enumerate(sk)],
                                 'Detected: 4 plain framed ~62 pt squares on the map whose art is near-identical (thumbnail difference 9-22 vs 46+ for other frames). Order top to bottom; [VERIFY] which is which sketch location.')

    # ponds (3, right of the garden): pond tile in the top part (detected ~60 pt square), sketch in the bottom part.
    # Rows 0 and 1 are clear detections; row 2 is searched around the same spacing.
    # ponds: one tall frame (~66 x 140 pt) per garden row, right of the garden. Pond tile in the top half,
    # the pond's sketch in the bottom half (rulebook p.6 steps 14-15).
    frames = sorted(shapes.rects([(w, h) for w in range(60, 76, 2) for h in range(126, 146, 2)], (59.5, 61), (8.3, 75), 3, 30),
                    key=lambda r: r[2])
    pond_slots, sketch_slots = [], []
    for i, f in enumerate(frames):
        fx, fy, fw, fh = f[1], f[2], f[3], f[4]
        top = (0, fx, fy, fw, fh / 2, 0)
        bottom = (0, fx, fy + fh / 2, fw, fh / 2, 0)
        pond_slots.append({'id': i, 'box': centred(top, POND_PT, POND_PT), 'detected': {'frame': [fx, fy, fw, fh], 'score': f[0]}})
        sketch_slots.append({'id': i, 'box': centred(bottom, SKETCH_PT, SKETCH_PT), 'detected': {'frame': [fx, fy, fw, fh], 'score': f[0]}})
    conf = 'medium' if len(frames) == 3 and min(f[0] for f in frames) > 150 else 'low'
    g['ponds'] = group('ponds', conf, pond_slots,
                       'Detected the 3 pond frames (~66 x 140 pt, edge score 215-225); pond tile centred in the top half.')
    g['pondSketches'] = group('pondSketches', conf, sketch_slots,
                              'Same pond frames; the pond sketch centred in the bottom half.')

    # garden: 6 columns x 6 lines (3 rows of 2 lines, 12 spaces per row). The reward icons printed on the spaces
    # (~26 pt squares) are detected and clustered into columns / lines; a space = the grid pitch around each centre.
    def clusters(vals, gap):
        out = []
        for v in sorted(vals):
            if out and v - out[-1][-1] < gap:
                out[-1].append(v)
            else:
                out.append([v])
        return [sum(c) / len(c) for c in out if len(c) >= 3]

    icons = [r for r in shapes.squares(range(24, 36, 2), (41.5, 59.5), (14, 73), 160, 10) if r[0] > 100]
    cols = clusters([r[1] + r[3] / 2 for r in icons], 0.9)
    lines = clusters([r[2] + r[4] / 2 for r in icons], 2.5)
    if len(cols) == 6 and len(lines) == 6:
        pitch_x = (cols[-1] - cols[0]) / 5
        pitch_y = (lines[-1] - lines[0]) / 5
        conf, note = 'medium', (f'36 spaces (3 rows x 12). Detected the reward icons on the spaces: 6 columns x 6 lines '
                                f'(pitch {pitch_x / 100 * W:.0f} x {pitch_y / 100 * H:.0f} pt); a flower tile (90 % of the pitch) is centred on each icon. '
                                '`bed` (which flower bed) and `reward` to fill in.')
    else:
        cols, lines = [43.3, 46.1, 49.5, 52.2, 55.4, 58.2], [19.1, 29.0, 39.0, 48.1, 58.2, 67.8]
        pitch_x, pitch_y = 3.0, 9.8
        conf, note = 'low', '36 spaces (3 rows x 12). Detection incomplete: fallback grid.'
    fw, fh = pitch_x * 0.9, pitch_y * 0.9
    garden = [{'id': li * 6 + ci, 'row': li // 2, 'bed': None, 'reward': None,
               'box': [round(c - fw / 2, 2), round(l - fh / 2, 2), round(fw, 2), round(fh, 2)]}
              for li, l in enumerate(lines) for ci, c in enumerate(cols)]
    g['garden'] = group('garden', conf, garden, note)
    # garden reward tiles: 3 portrait frames (~82 x 126 pt) in a column left of the garden (rulebook p.6 step 11)
    rewards = sorted([r for r in shapes.rects([(w, h) for w in range(76, 92, 4) for h in range(120, 140, 4)], (37.5, 39.5), (8.3, 91.7), 6, 30)
                      if r[0] > 250], key=lambda r: r[2])[:3]
    g['gardenRewardTiles'] = group('gardenRewardTiles', 'medium' if len(rewards) == 3 else 'low',
                                   [{'id': s, 'shape': s, 'box': centred(r, 81, 129), 'detected': {'frame': list(r[1:5]), 'score': r[0]}}
                                    for s, r in zip(['T', 'square', 'L'], rewards)],
                                   'Detected 3 portrait frames left of the garden (edge score 345-375); tiles centred on them. '
                                   '[VERIFY] which shape goes in which frame (assumed T, square, L top to bottom).')

    # university tracks: rows at the multiplier texts; scoring tile at the end
    mult = sorted({round(s['bbox'][1]) for s in sp if s['text'].strip() in ('1×', '2×', '3×') and s['bbox'][0] > t.x0 + W * 0.6})
    tracks = []
    for i, y in enumerate(mult[:3]):
        yy = (y - t.y0) / H * 100
        tracks.append({'id': i, 'track': ['green', 'orange', 'purple'][i], 'spaces': [[round(64.0 + k * 2.8, 2), round(yy - 1.2, 2), 1.3, 4.3] for k in range(9)],
                       'multipliers': {'1x': 68.2, '2x': 76.6, '3x': 85.0, '4x': 89.3},
                       'scoringTile': [90.2, round(yy - 3.0, 2), SCORING_PT / W * 100, SCORING_PT / H * 100]})
    # track spaces: each row is a start circle (~28 pt, very strong edge) followed by evenly spaced circles (~38 pt).
    # Detected circles are fitted to a regular pitch (least squares), so spaces hidden by art are filled in.
    for i, tr in enumerate(tracks):
        yc = 23.1 + i * 17.55
        found = [r for r in shapes.circles(range(26, 44, 2), (63.3, 90.5), (yc - 4, yc - 1), 40, 10, step=1) if r[0] > 150]
        pts = sorted((r[1] + r[3] / 2, r[2] + r[4] / 2, r[0]) for r in found)
        start = max((p for p in pts if p[0] < 67), key=lambda p: p[2], default=None)
        rest = [p for p in pts if p[0] > 67.5]
        if not start or len(rest) < 8:
            continue
        pitch, x1 = 1.39, rest[0][0]
        for _ in range(3):  # assign each detection to a space index, refit x1 / pitch
            ks = [round((p[0] - x1) / pitch) for p in rest]
            design = np.array([[1, k] for k in ks], dtype=float)
            x1, pitch = np.linalg.lstsq(design, np.array([p[0] for p in rest]), rcond=None)[0]
        while x1 - pitch > start[0] + 1.5:  # spaces between the start circle and the first detection (hidden by art)
            x1 -= pitch
        n = int(round((89.35 - x1) / pitch)) + 1  # last space under the 4x multiplier (x 89.35 %)
        ys = float(np.median([p[1] for p in rest]))
        dw, dh = 38 / W * 100, 38 / H * 100
        tr['spaces'] = [[round(start[0] - dw / 2, 2), round(start[1] - dh / 2, 2), round(dw, 2), round(dh, 2)]] + \
                       [[round(x1 + k * pitch - dw / 2, 2), round(ys - dh / 2, 2), round(dw, 2), round(dh, 2)] for k in range(n)]
        tr['detected'] = {'start': [round(start[0], 2), round(start[1], 2)], 'pitch': round(float(pitch), 3), 'spaces': n,
                          'circles': len(rest), 'residual': round(float(np.max([abs(p[0] - (x1 + round((p[0] - x1) / pitch) * pitch)) for p in rest])), 2)}

    # scoring tile at the end of each track: the strongest ~62 pt square near x 90.8 %, rows evenly spaced like the tracks
    ends = []
    for i, tr in enumerate(tracks):
        yc = 17.89 + i * 17.5
        found = shapes.squares(range(58, 68, 2), (89.5, 92), (yc - 3 - 4, yc + 3 - 4), 1, 10)
        if found and found[0][0] > 150:
            tr['scoringTile'] = centred(found[0], SCORING_PT, SCORING_PT)
            ends.append(found[0][0])
    fitted = [tr['detected']['spaces'] + 1 for tr in tracks if tr.get('detected')]
    g['universityTracks'] = group('universityTracks', 'medium' if len(fitted) == 3 else 'low', tracks,
                                  f'Spaces: start circle + circles fitted to a regular pitch (~37 pt) up to the 4x multiplier; '
                                  f'{fitted} spaces per track (index 0 = start). Spaces hidden by art are filled in by the pitch. '
                                  f'Colour order (green, orange, purple top to bottom) [VERIFY]. Scoring tile: '
                                  f'{len(ends)} of 3 track-end squares detected (scores {[round(e) for e in ends]}).')

    # achievements: 4 rows x 3 claim spaces (6 / 3 / 1 points, SpecialRulings R5)
    claims = sorted([im for im in imgs if im['xref'] == 29], key=lambda im: (im['rect'].y0, im['rect'].x0))
    # achievement tiles: 4 detected ~74 pt squares in the column right of the tracks (x ~94.4 %), top to bottom
    ach_sq = sorted(shapes.squares(range(66, 82, 2), (93, 96), (8.3, 91.7), 4, 30), key=lambda r: r[2])
    ach = []
    for r in range(4):
        row = claims[r * 3:(r + 1) * 3]
        sq = ach_sq[r] if len(ach_sq) == 4 else None
        ach.append({'id': r, 'tile': centred(sq, SCORING_PT, SCORING_PT) if sq else [91.0, round(row[0]['pct'][1] - 2.5, 2), SCORING_PT / W * 100, SCORING_PT / H * 100],
                    'detected': {'square': list(sq[1:5]), 'score': sq[0]} if sq else None,
                    'claims': [{'points': p, 'box': im['pct']} for p, im in zip([6, 3, 1], row)]})
    g['achievements'] = group('achievements', 'medium', ach,
                              'Claim spaces from the 6/3/1 icons; achievement tile centred on the detected square in the right column (edge score 186-223).')

    # turn order: 4 marker spaces (texts 1-4) and the tile below them
    to = sorted([s for s in sp if s['font'].startswith('MADEM') and s['text'].strip() in '1234' and abs((s['bbox'][1] - t.y0) / H * 100 - 75.2) < 1],
                key=lambda s: s['bbox'][0])
    g['turnOrderSpaces'] = group('turnOrderSpaces', 'medium', [{'id': i, 'box': box(t, s['bbox'][0] - 6, s['bbox'][1] - 2, 22, 22)} for i, s in enumerate(to)],
                                 'Marker spaces above the turn order tile (printed 1-4).')
    tot = shapes.rects([(w, h) for w in range(150, 176, 4) for h in range(44, 60, 2)], (38.5, 50), (74, 92), 1, 20)
    if tot and tot[0][0] > 250:
        g['turnOrderTile'] = group('turnOrderTile', 'medium', [{'id': 0, 'box': centred(tot[0], 163, 51), 'detected': {'frame': list(tot[0][1:5]), 'score': tot[0][0]}}],
                                   f'Turn order tile stack: detected frame under the marker spaces (edge score {tot[0][0]:.0f}).')
    else:
        g['turnOrderTile'] = group('turnOrderTile', 'low', [{'id': 0, 'box': [42.5, 78.0, 163 / W * 100, 51 / H * 100]}], 'Turn order tile stack under the marker spaces.')
    # upgraded lens display: 4 circular spaces (~76 pt) at the bottom of the garden section, detected
    lens = sorted(shapes.circles(range(70, 86, 2), (45, 63.3), (72, 91.7), 4, 40), key=lambda r: r[1])
    ok = len(lens) == 4 and max(r[2] for r in lens) - min(r[2] for r in lens) < 1.5 and min(r[0] for r in lens) > 150
    g['lensDisplay'] = group('lensDisplay', 'medium' if ok else 'low',
                             [{'id': i, 'box': centred(r, LENS_PT, LENS_PT), 'detected': {'circle': list(r[1:5]), 'score': r[0]}} for i, r in enumerate(lens)],
                             'Detected 4 circular spaces in one row (edge score 300-410); lens tokens centred on them.' if ok
                             else 'Detection uncertain: circles found but not 4 in one row.')
    # letter display: arch rewards around y 71%, cards below
    # arch reward numbers (mixed fonts) on one line around y 72.3 %, right half of the board
    arches = sorted([s for s in sp if s['text'].strip().isdigit() and abs((s['bbox'][1] - t.y0) / H * 100 - 72.3) < 0.5
                     and (s['bbox'][0] - t.x0) / W > 0.6 and (s['bbox'][0] - t.x0) / W < 0.9], key=lambda s: s['bbox'][0])
    # letter cards: the card frame (~180 x 112 pt) under each arch reward, detected near the arch's x
    letters, scores = [], []
    for i, s in enumerate(arches[:3]):
        arch = box(t, s['bbox'][0] - 12, s['bbox'][1] - 4, 30, 24)
        cx = arch[0] + arch[2] / 2
        found = shapes.rects([(w, h) for w in range(172, 186, 2) for h in range(110, 122, 2)], (cx - 5, cx - 1.5), (73, 79), 1, 8)
        if found and found[0][0] > 200:
            f = found[0]
            fx, fy = f[1] + f[3] / 2, f[2] + f[4] / 2
            card = [round(fx - LETTER_PT[0] / W * 50, 2), round(fy - LETTER_PT[1] / H * 50, 2), round(LETTER_PT[0] / W * 100, 2), round(LETTER_PT[1] / H * 100, 2)]
            letters.append({'id': i, 'arch': arch, 'box': card, 'detected': {'frame': list(f[1:5]), 'score': f[0]}})
            scores.append(round(f[0]))
        else:
            letters.append({'id': i, 'arch': arch, 'box': box(t, (s['bbox'][0] + s['bbox'][2]) / 2 - LETTER_PT[0] / 2, t.y0 + H * 0.78, *LETTER_PT), 'detected': None})
    g['letterDisplay'] = group('letterDisplay', 'medium' if len(scores) == 3 else 'low', letters,
                               f'{len(arches[:3])} arch rewards read from the text; card frames detected under {len(scores)} of them '
                               f'(edge scores {scores}); letter cards centred on the frames.')
    # letter deck: the card frame right of the 3 display frames (rulebook p.7 step 19)
    ld = shapes.rects([(w, h) for w in range(170, 190, 2) for h in range(108, 122, 2)], (84, 95), (70, 82), 1, 30)
    if ld and ld[0][0] > 150:
        f = ld[0]
        fx, fy = f[1] + f[3] / 2, f[2] + f[4] / 2
        g['letterDeck'] = group('letterDeck', 'medium', [{'id': 0, 'box': [round(fx - LETTER_PT[0] / W * 50, 2), round(fy - LETTER_PT[1] / H * 50, 2),
                                                                        round(LETTER_PT[0] / W * 100, 2), round(LETTER_PT[1] / H * 100, 2)],
                                                          'detected': {'frame': list(f[1:5]), 'score': f[0]}}],
                                f'Letter deck: detected card frame right of the display (edge score {f[0]:.0f}).')
    # rudder: the circular cut-out in the lower-left corner of the map (rulebook p.6 step 4), detected (~164 pt ring);
    # the wooden rudder (48 mm = 136 pt) is centred on it
    rud = shapes.circles(range(150, 176, 6), (2, 12), (65, 95), 1, 20, step=2)
    if rud:
        g['rudder'] = group('rudder', 'medium' if rud[0][0] > 120 else 'low', [rudder_slot(page, rud[0], W, H)],
                            'Rudder: pivot on the centre of the detected cut-out ring; sized so the arm tips reach the outer edge of '
                            'the red / green / blue wedges (measured); unrotated, the tips lie on the wedge borders. `origin` = pivot in % of the sprite.')
    # Lund (explorer start, rulebook p.6 step 10): its ring measured on img/cvl-board-map.webp (centre 93.68 / 66.95 %
    # of the map section, radius 56 of 1330 x 929 px), converted to the whole board
    g['lund'] = group('lund', 'medium', [{'id': 0, 'box': [34.35, 59.12, 3.0, 10.06]}],
                      'Explorer start ring of Lund, measured on img/cvl-board-map.webp.')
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
    # flower supply and lens notches: measured on the hand-edited img/cvl-player-board.jpg (the PDF cut-out is the
    # whole tray, not its 3 compartments; the lens notches have no outlines in the PDF)
    g['flowerSupply'] = group('flowerSupply', 'high', [{'id': i + 1, 'box': [x0, 9.8, round(x1 - x0, 2), 9.2]}
                                                       for i, (x0, x1) in enumerate([(18.8, 24.9), (26.8, 32.9), (34.8, 40.9)])],
                              'Measured on img/cvl-player-board.jpg: the 3 tray compartments marked 1, 2, 3 dots (left to right).')
    lw, lh = 71 / t.width * 100, 71 / t.height * 100
    g['lensSlots'] = group('lensSlots', 'high', [{'id': i, 'box': [round(x - lw / 2, 2), round(91.1 - lh / 2, 2), round(lw, 2), round(lh, 2)]}
                                                 for i, x in enumerate([4.6, 12.58, 21.49, 29.57, 37.65, 45.55])],
                           'Measured on img/cvl-player-board.jpg: 6 lens notches (ring centres), a 71 pt lens centred on each.')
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


# ---------------- character board (starter side) ----------------

def character_board():
    """Taxonomy track: 6 spaces around the wheel, measured on img/cvl-character-boards.webp (identical on the 4 starter
    sides). Wheel centre 50 / 81.2 % of the 320 x 852 px sprite, spaces between radius 100 and 132 px; dividers at
    32, 92, 152, 214, 273, 329 deg clockwise from the top, so space 0 (top, the start) is centred at 0 deg."""
    import math
    w, h, cx, cy, r, size = 320, 852, 160, 0.812 * 852, 116, 34
    angles = [0.5, 62, 122, 183, 243.5, 301]
    slots = []
    for i, a in enumerate(angles):
        x, y = cx + r * math.sin(math.radians(a)), cy - r * math.cos(math.radians(a))
        slots.append({'id': i, 'box': [round((x - size / 2) / w * 100, 2), round((y - size / 2) / h * 100, 2),
                                       round(size / w * 100, 2), round(size / h * 100, 2)]})
    return {'taxonomyTrack': group('taxonomyTrack', 'medium', slots,
                                   'Taxonomy track spaces clockwise from the top (0 = start); measured on the starter side sprite.')}


def main():
    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    new = {'cvl-board': board(), 'cvl-player-board': player_board(), 'cvl-character-boards': character_board()}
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
