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


AMOUNT_FONTS = ('MADEMountain', 'Salsa')
_COIN = []


def COIN_ART():
    """Pixels of the coin icon on the turn order tiles (punchboard xref 1049, verified by the user in P2)."""
    if not _COIN:
        from icons import RasterLegend
        _COIN.append(RasterLegend.pixels(pymupdf.open(A / 'Carl Linne - Punchboard - v5 front.pdf'), 1049))
    return _COIN[0]


def icon_reward(raster, doc, page, im, sp, tile):
    """One icon on a tile -> {reward, confidence, source}; the amount is a printed number on / next to the icon."""
    b = pymupdf.Rect(im['bbox'])
    rtype, label, dist, margin = raster.match_margin(doc, im['xref'])
    near = pymupdf.Rect(b.x0 - b.width * 0.3, b.y0 - b.height * 0.3, b.x1 + b.width * 0.5, b.y1 + b.height * 0.3)
    texts = [s['text'].strip() for s in sp if near.contains(pymupdf.Rect(s['bbox']).irect.tl) and tile.contains(pymupdf.Rect(s['bbox']).irect.tl)]
    nums = [s['text'].strip().replace('×', '').replace('≠', '') for s in sp if s['font'].startswith(AMOUNT_FONTS)
            and near.contains(pymupdf.Rect(s['bbox']).irect.tl) and tile.contains(pymupdf.Rect(s['bbox']).irect.tl)]
    amount = int(nums[0]) if nums and nums[0].isdigit() else 1
    # the punchboard coin is the legend's "Gain point(s)" look-alike: compare with the turn order tiles' coin art
    if rtype == 'points' and float(np.abs(raster.pixels(doc, im['xref']) - COIN_ART()).mean()) < 8:
        rtype, label, dist, margin = 'coin', 'coin (same art as the turn order coin)', 0.0, 99.0
    # "any track" and "two different tracks" share the icon: the printed "2≠" marks the second
    if rtype in ('lecture_two', 'lecture_any'):
        two = any('≠' in t for t in texts)
        rtype, label, margin = ('lecture_two', 'Any two different tracks (2≠)', 99.0) if two else ('lecture_any', 'Any track', 99.0)
        if two:
            amount = 1
    confidence = 'high' if rtype and dist < 10 and margin >= 4 else 'medium' if rtype and dist < 18 else 'low'
    reward = None if rtype is None else (rtype if rtype.startswith('knowledge_') and amount == 1 else {'type': rtype, 'amount': amount})
    return {'reward': reward, 'confidence': confidence, 'source': f'raster "{label}" distance {dist} margin {margin}'}


def tile_icons(raster, doc, page, tile, max_share=0.4):
    for im in page.get_image_info(xrefs=True):
        b = pymupdf.Rect(im['bbox'])
        if im['xref'] and tile.contains(b.irect.tl) and b.width <= tile.width * max_share:
            yield im, ((b.x0 + b.x1) / 2 - tile.x0) / tile.width, ((b.y0 + b.y1) / 2 - tile.y0) / tile.height


def samples(raster):
    """Basic (45) and starting (6) samples, same tile order as extract-data.py (pages 1-3, 145 pt die cuts).
    corners: [top-left, top-right, bottom-right, bottom-left]; a knowledge corner is the knowledge type, a reward
    corner {type, amount}, an empty corner null. cost: the container icons in the left column."""
    doc = pymupdf.open(A / 'Carl Linne - Punchboard - v5 front.pdf')
    tiles = [(pn, r) for pn in (1, 2, 3) for r, _ in diecut_paths(doc[pn - 1]) if round(r.width) == 145]
    sps = {pn: spans(doc[pn - 1]) for pn in (1, 2, 3)}
    out = {'samples': [], 'startingSamples': []}
    for i, (pn, r) in list(enumerate(tiles))[:45] + list(enumerate(tiles))[63:69]:
        page = doc[pn - 1]
        corners = [None] * 4
        corner_info = [None] * 4
        cost = 0
        for im, cx, cy in tile_icons(raster, doc, page, r):
            est = icon_reward(raster, doc, page, im, sps[pn], r)
            rtype = est['reward'] if isinstance(est['reward'], str) else (est['reward'] or {}).get('type')
            if cx < 0.2 and 0.25 < cy < 0.7 and rtype == 'pay_container':
                cost += 1
                continue
            if 0.25 < cy < 0.7 or 0.3 < cx < 0.7:
                continue  # placement diagram (starting samples) and other art
            corner = (0 if cx < 0.5 else 1) if cy < 0.5 else (3 if cx < 0.5 else 2)
            corners[corner] = est['reward']
            corner_info[corner] = {'confidence': est['confidence'], 'source': est['source']}
        starting = i >= 63
        entry = {'typeArg': (i - 63 if starting else i) + 1, 'corners': corners,
                 'confidence': min((c['confidence'] for c in corner_info if c), key=['low', 'medium', 'high'].index, default='high'),
                 'cornerSources': corner_info}
        if not starting:
            entry['cost'] = cost
        out['startingSamples' if starting else 'samples'].append(entry)
    return out


def sketches(raster):
    """36 sketches (page 4, 61 pt die cuts, sprite order): one reward each (a paid sketch: also its cost)."""
    doc = pymupdf.open(A / 'Carl Linne - Punchboard - v5 front.pdf')
    page = doc[3]
    sp = spans(page)
    out = []
    for i, r in enumerate([r for r, _ in diecut_paths(page) if round(r.width) == 61]):
        rewards, costs, info = [], [], []
        for im, cx, cy in tile_icons(raster, doc, page, r, 0.8):
            est = icon_reward(raster, doc, page, im, sp, r)
            reward = est['reward'] if isinstance(est['reward'], dict) else {'type': est['reward'], 'amount': 1}
            (costs if str(reward['type']).startswith('pay_') else rewards).append(reward)
            info.append(est)
        out.append({'typeArg': i + 1, 'reward': rewards[0] if len(rewards) == 1 else rewards or None,
                    'cost': costs or None,
                    'confidence': min((e['confidence'] for e in info), key=['low', 'medium', 'high'].index, default='low'),
                    'sources': [e['source'] for e in info]})
    return out


def board_map(raster):
    """Map data (board % coordinates, as misc/slots.json): per sample location the reward beside its name and its 4
    one-time rewards (slots mapOneTimeRewards), per sketch space its location reward, and the path graph.
    Paths are raster art without a vector trace: detected as dotted lines between the location rings (dotted_paths)."""
    import numpy as np
    doc = pymupdf.open(A / 'Linne - Board V34.pdf')
    page = doc[0]
    t = page.trimbox
    sp = spans(page)
    slots = json.loads((ROOT / 'misc/slots.json').read_text())['cvl-board']
    pct = lambda r: (((r.x0 + r.x1) / 2 - t.x0) / t.width * 100, ((r.y0 + r.y1) / 2 - t.y0) / t.height * 100)
    centre = lambda b: (b[0] + b[2] / 2, b[1] + b[3] / 2)
    names = {s['text'].strip(): pct(pymupdf.Rect(s['bbox'])) for s in sp if s['text'].strip() in LOCATIONS}

    one_time = {loc: [None] * 4 for loc in LOCATIONS}
    location_reward, sketch_reward, path_icons = {}, {}, []
    sketch_spaces = [centre(s['box']) for s in slots['mapSketchSpaces']['slots']]
    for im in page.get_image_info(xrefs=True):
        r = pymupdf.Rect(im['bbox'])
        x, y = pct(r)
        if x > 38.1 or not im['xref'] or r.width > 60:
            continue
        est = icon_reward(raster, doc, page, im, sp, t)
        rtype = est['reward'] if isinstance(est['reward'], str) else (est['reward'] or {}).get('type')
        if rtype == 'sketch' and y < 14:
            continue  # the 3 sketch deck spaces
        if rtype == 'pay_coin':
            path_icons.append({'at': [round(x, 2), round(y, 2)], 'cost': (est['reward'] or {}).get('amount', 1), 'estimate': est})
            continue
        slot = next((s for s in slots['mapOneTimeRewards']['slots']
                     if s['box'][0] - 0.5 <= x <= s['box'][0] + s['box'][2] + 0.5 and s['box'][1] - 0.5 <= y <= s['box'][1] + s['box'][3] + 0.5), None)
        if slot:
            one_time[slot['location']][slot['space']] = {**est}
            continue
        loc, dist = min(((n, ((x - nx) ** 2 + (y - ny) ** 2) ** 0.5) for n, (nx, ny) in names.items()), key=lambda d: d[1])
        sk, sdist = min(((i, ((x - sx) ** 2 + (y - sy) ** 2) ** 0.5) for i, (sx, sy) in enumerate(sketch_spaces)), key=lambda d: d[1])
        if sdist < dist:
            sketch_reward[sk] = {**est, 'distance': round(sdist, 1)}
        else:
            location_reward[loc] = {**est, 'distance': round(dist, 1)}

    # path graph: nodes = the coloured location rings (mapLocationRings), sketch spaces and Lund
    rings = {r['id']: centre(r['box']) for r in slots.get('mapLocationRings', {}).get('slots', []) if not r['id'].startswith('sketch')}
    nodes = {s['name']: rings.get(s['name'], centre(s['box'])) for s in slots['mapSamples']['slots']}
    nodes.update({f'sketch{i}': c for i, c in enumerate(sketch_spaces)})
    nodes['Lund'] = centre(slots['lund']['slots'][0]['box'])
    paths = dotted_paths(nodes, path_icons)
    return {
        'mapLocations': [{'location': loc, 'reward': (location_reward.get(loc) or {}).get('reward'),
                          'oneTime': [(o or {}).get('reward') for o in one_time[loc]],
                          'confidence': min([(location_reward.get(loc) or {'confidence': 'low'})['confidence']] +
                                            [(o or {'confidence': 'low'})['confidence'] for o in one_time[loc]], key=['low', 'medium', 'high'].index)}
                         for loc in LOCATIONS],
        'sketchLocations': [{'space': i, 'reward': (sketch_reward.get(i) or {}).get('reward'),
                             'confidence': (sketch_reward.get(i) or {'confidence': 'low'})['confidence']} for i in range(len(sketch_spaces))],
        'mapPaths': paths,
        'mapNodes': {k: [round(v[0], 2), round(v[1], 2)] for k, v in nodes.items()},
        'pathCostIcons': [{'at': i['at'], 'cost': i['cost']} for i in path_icons],
    }


# pairs the user reported as not adjacent (a dotted line runs past, but they don't connect)
NOT_ADJACENT = [{'Uppsala', 'Umeå'}]


def dotted_paths(nodes, path_icons):
    """Paths = the dotted lines between location rings (user, P3). On img/cvl-board-map.webp, per pair of nodes the
    straight line between the rings is scored by the periodicity of its brightness (dots: autocorrelation peak at a
    6-30 px spacing, best of small sideways offsets). Pairs whose line runs through another ring are skipped. Edges
    under a path cost icon are kept first; then the others from the strongest down (score >= 0.33), skipping any that
    cross an edge already kept (a map is planar). Low confidence: check misc/previews/icons-map.jpg."""
    import numpy as np
    from scipy import ndimage
    sec = json.loads((ROOT / 'misc/sprites.json').read_text())['cvl-board-map']['section']
    img = np.asarray(Image.open(ROOT / 'img/cvl-board-map.webp').convert('L'), dtype=float)
    H, W = img.shape
    px = {k: ((x - sec[0]) / sec[2] * W, (y - sec[1]) / sec[3] * H) for k, (x, y) in nodes.items()}
    radius = {k: 56 if k == 'Lund' else 45 if k.startswith('sketch') else 40 for k in px}
    keys = list(px)

    def seg_dist(p, a, b):
        a, b, p = np.array(a), np.array(b), np.array(p)
        ab = b - a
        u = max(0.0, min(1.0, float((p - a) @ ab) / float(ab @ ab)))
        return float(np.linalg.norm(p - (a + u * ab)))

    def score(i, j):
        (x1, y1), (x2, y2) = px[i], px[j]
        d = float(np.hypot(x2 - x1, y2 - y1))
        t0, t1 = (radius[i] + 8) / d, 1 - (radius[j] + 8) / d
        if t1 <= t0:
            return 0.0
        ts = np.linspace(t0, t1, int(d * (t1 - t0)))
        nx, ny = -(y2 - y1) / d, (x2 - x1) / d
        best = 0.0
        for off in range(-10, 11, 2):
            prof = ndimage.map_coordinates(img, [y1 + (y2 - y1) * ts + ny * off, x1 + (x2 - x1) * ts + nx * off], order=1)
            prof = prof - ndimage.uniform_filter1d(prof, 25)
            p = prof - prof.mean()
            ac = np.correlate(p, p, 'full')[len(p) - 1:]
            ac /= ac[0] + 1e-9
            best = max(best, float(ac[6:31].max()) if len(ac) > 31 else 0.0)
        return best

    cand = []
    for a in range(len(keys)):
        for b in range(a + 1, len(keys)):
            i, j = keys[a], keys[b]
            if np.hypot(*np.subtract(px[i], px[j])) > 480:
                continue
            if any(seg_dist(px[k], px[i], px[j]) < radius[k] + 5 for k in keys if k not in (i, j)):
                continue
            if {i, j} in NOT_ADJACENT:
                continue
            cand.append((score(i, j), i, j))

    def crosses(e, f):
        if len({e[1], e[2], f[1], f[2]}) < 4:
            return False
        p1, p2, p3, p4 = [np.array(px[n]) for n in (e[1], e[2], f[1], f[2])]
        side = lambda a, b, c: np.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
        return side(p1, p2, p3) != side(p1, p2, p4) and side(p3, p4, p1) != side(p3, p4, p2)

    costs = {}
    for icon in path_icons:
        ix = ((icon['at'][0] - sec[0]) / sec[2] * W, (icon['at'][1] - sec[1]) / sec[3] * H)
        e = min(cand, key=lambda e: seg_dist(ix, px[e[1]], px[e[2]]))
        costs[(e[1], e[2])] = icon['cost']
    chosen = []
    for e in sorted(cand, key=lambda e: (-((e[1], e[2]) in costs), -e[0])):
        if (e[1], e[2]) not in costs and e[0] < 0.33:
            continue
        if not any(crosses(e, f) for f in chosen):
            chosen.append(e)
    return [{'between': [e[1], e[2]], 'cost': costs.get((e[1], e[2]), 0), 'confidence': 'low',
             'source': f'dotted line score {e[0]:.2f}' + (', cost icon on it' if (e[1], e[2]) in costs else '')}
            for e in sorted(chosen, key=lambda e: (e[1], e[2]))]


def library_globes(raster):
    """Reward per researcher globe "x,y" (misc/slots.json researcherNodes), player board V23 A page 1."""
    doc = pymupdf.open(A / 'Linne - Player board V23 - A.pdf')
    page = doc[0]
    t = page.trimbox
    sp = spans(page)
    nodes = json.loads((ROOT / 'misc/slots.json').read_text())['cvl-player-board']['researcherNodes']['slots']
    found = {}
    for im in page.get_image_info(xrefs=True):
        r = pymupdf.Rect(im['bbox'])
        x = ((r.x0 + r.x1) / 2 - t.x0) / t.width * 100
        y = ((r.y0 + r.y1) / 2 - t.y0) / t.height * 100
        if x < 50 or y > 78 or not im['xref'] or r.width > 60:
            continue  # the notebook below the library is not a globe
        node = min(nodes, key=lambda n: (n['box'][0] + n['box'][2] / 2 - x) ** 2 + (n['box'][1] + n['box'][3] / 2 - y) ** 2)
        if node['id'] not in found:  # a composite icon: the first part names the reward
            found[node['id']] = icon_reward(raster, doc, page, im, sp, t)
    return [{'globe': n['id'], 'reward': (found.get(n['id']) or {}).get('reward'),
             'confidence': (found.get(n['id']) or {'confidence': 'low'})['confidence'],
             'source': (found.get(n['id']) or {}).get('source', 'no icon')} for n in nodes]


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


def label(r):
    if r is None:
        return '-'
    if isinstance(r, str):
        return r.replace('knowledge_', 'K:')
    if isinstance(r, list):
        return '+'.join(label(x) for x in r)
    return f"{r['type']}x{r['amount']}"


def preview_tiles(data):
    """misc/previews/icons-samples.jpg / icons-sketches.jpg: each tile with its estimate (red = low confidence)."""
    from PIL import ImageDraw, ImageFont
    font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 12)
    doc = pymupdf.open(A / 'Carl Linne - Punchboard - v5 front.pdf')
    out = ROOT / 'misc/previews'
    tiles = [(pn, r) for pn in (1, 2, 3) for r, _ in diecut_paths(doc[pn - 1]) if round(r.width) == 145]
    groups = [('samples', [(tiles[i], s) for i, s in enumerate(data['samples'])] +
               [(tiles[63 + i], {**s, 'typeArg': f"S{s['typeArg']}"}) for i, s in enumerate(data['startingSamples'])], 160)]
    page4 = doc[3]
    groups.append(('sketches', [((4, r), s) for r, s in zip([r for r, _ in diecut_paths(page4) if round(r.width) == 61], data['sketches'])], 120))
    for name, items, cell in groups:
        cols = 8
        sheet = Image.new('RGB', (cols * cell, -(-len(items) // cols) * (cell + 60)), 'white')
        d = ImageDraw.Draw(sheet)
        for i, ((pn, r), est) in enumerate(items):
            pix = doc[pn - 1].get_pixmap(matrix=pymupdf.Matrix(cell / r.width, cell / r.width), clip=r)
            x, y = (i % cols) * cell, (i // cols) * (cell + 60)
            sheet.paste(Image.frombytes('RGB', (pix.width, pix.height), pix.samples), (x, y))
            colour = 'red' if est['confidence'] == 'low' else 'black'
            if name == 'samples':
                text = f"#{est['typeArg']} cost {est.get('cost', '-')}\nTL {label(est['corners'][0])}  TR {label(est['corners'][1])}\n" \
                       f"BL {label(est['corners'][3])}  BR {label(est['corners'][2])}"
            else:
                text = f"#{est['typeArg']} {label(est['reward'])}\ncost {label(est['cost'])}"
            d.text((x + 2, y + cell + 2), text, fill=colour, font=font)
        sheet.save(out / f'icons-{name}.jpg', quality=85)


def preview_map(data):
    """misc/previews/icons-map.jpg: the map with the estimated paths (lines, cost on the line), location rewards,
    one-time rewards and sketch location rewards written on it. Paths are the least certain part: check them."""
    from PIL import ImageDraw, ImageFont
    font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 15)
    doc = pymupdf.open(A / 'Linne - Board V34.pdf')
    page = doc[0]
    t = page.trimbox
    clip = pymupdf.Rect(t.x0, t.y0, t.x0 + t.width * 0.381, t.y1)
    scale = 2.0
    pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), clip=clip)
    img = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
    d = ImageDraw.Draw(img)
    to_px = lambda p: ((t.x0 + t.width * p[0] / 100 - clip.x0) * scale, (t.y0 + t.height * p[1] / 100 - clip.y0) * scale)
    nodes = data['mapNodes']
    for path in data['mapPaths']:
        a, b = to_px(nodes[path['between'][0]]), to_px(nodes[path['between'][1]])
        d.line([a, b], fill='red', width=4)
        if path['cost']:
            d.text(((a[0] + b[0]) / 2 + 6, (a[1] + b[1]) / 2), f"cost {path['cost']}", fill='red', font=font)
    for name, p in nodes.items():
        x, y = to_px(p)
        d.ellipse([x - 8, y - 8, x + 8, y + 8], fill='red')
        d.text((x + 10, y - 20), name, fill='blue', font=font)
    for loc in data['mapLocations']:
        x, y = to_px(nodes[loc['location']])
        d.text((x + 10, y), f"reward {label(loc['reward'])}\n1x: " + ', '.join(label(o) for o in loc['oneTime']), fill='blue', font=font)
    for sk in data['sketchLocations']:
        x, y = to_px(nodes[f"sketch{sk['space']}"])
        d.text((x + 10, y), f"reward {label(sk['reward'])}", fill='blue', font=font)
    img.save(ROOT / 'misc/previews/icons-map.jpg', quality=85)


def preview(data):
    preview_tiles(data)
    preview_map(data)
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
        **samples(raster),
        'sketches': sketches(raster),
        **board_map(raster),
        'libraryGlobes': library_globes(raster),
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
