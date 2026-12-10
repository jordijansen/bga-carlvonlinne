"""Extract the text-readable component data into misc/component-data.json.

    misc/tools/.venv/bin/python misc/tools/extract-data.py

Only what is in the PDFs' text layers: names, ids, printed numbers (with their position on the card,
in % of the trimmed card, so they can be matched to icons later). Icons (rewards, costs drawn as
symbols, map paths) are not text: those fields are null and listed under "todo"; fill them in by
hand in misc/component-data-manual.json (merged over this file by the game data generator, P1).
`sprite` = index in the matching misc/sprites.json sheet. Re-runnable: same PDFs -> same JSON.
"""
import json, pathlib, sys
import pymupdf

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from diecuts import diecut_paths, spans  # noqa: E402

CFG = json.loads((ROOT / 'misc/tools/sheets.json').read_text())
A = pathlib.Path(CFG['assetsDir'])
LOCATIONS = CFG['punchboard']['locationNames']


def numbers_in(sp, rect):
    """Printed numbers / multipliers inside rect, with position in % of rect."""
    out = []
    for s in sp:
        t = s['text'].strip()
        b = pymupdf.Rect(s['bbox'])
        if rect.contains(b.irect.tl) and not s['font'].startswith(('Alegreya', 'Averia', 'Olivia')):
            out.append({'text': t, 'x': round((b.x0 - rect.x0) / rect.width * 100), 'y': round((b.y0 - rect.y0) / rect.height * 100)})
    return out


def text_in(sp, rect, font_prefix, italic=None):
    res = []
    for s in sp:
        b = pymupdf.Rect(s['bbox'])
        if not rect.contains(b.irect.tl) or not s['font'].startswith(font_prefix):
            continue
        if italic is not None and ('Italic' in s['font']) != italic:
            continue
        res.append(s['text'].strip())
    return res


def samples():
    doc = pymupdf.open(A / CFG['punchboard']['front'])
    cuts = {pn: [r for r, _ in diecut_paths(doc[pn - 1]) if round(r.width) == 145] for pn in (1, 2, 3)}
    sp = {pn: spans(doc[pn - 1]) for pn in (1, 2, 3)}
    tiles = [(pn, r) for pn in (1, 2, 3) for r in cuts[pn]]

    def tile(pn, r, kind, i):
        bold = [t for t in text_in(sp[pn], r, 'Alegreya-Bold') if t not in LOCATIONS]
        loc = [t for t in text_in(sp[pn], r, 'Alegreya-Bold') if t in LOCATIONS]
        return {'kind': kind, 'sprite': i, 'name': ' '.join(bold), 'latin': ' '.join(text_in(sp[pn], r, 'Alegreya', italic=True)).strip(),
                'location': loc[0] if loc else None, 'printed': numbers_in(sp[pn], r)}

    basic = [tile(pn, r, 'sample', i) for i, (pn, r) in enumerate(tiles[:45])]
    for i, t in enumerate(basic):  # punchboard order: 15 vertebrates, 15 plants, 15 invertebrates
        t['realm'] = ['vertebrate', 'plant', 'invertebrate'][i // 15]
        t['corners'] = None  # [top-left, top-right, bottom-right, bottom-left]: reward / knowledge / null
        t['cost'] = None     # containers (icon)
    exotic = [tile(pn, r, 'exotic', i) for i, (pn, r) in enumerate(tiles[45:63])]
    for t in exotic:
        t['realm'] = None
        t['knowledge'] = None
        t['condition'] = {'type': 'exploreLocation', 'location': t['location']} if t['location'] else None
    starting = [tile(pn, r, 'starting', i) for i, (pn, r) in enumerate(tiles[63:69])]
    for i, t in enumerate(starting):
        t['realm'] = ['vertebrate', 'plant', 'invertebrate'][i // 2]
        nums = [s['text'].strip() for s in sp[3] if s['font'].startswith('AveriaSerif') and pymupdf.Rect(t and tiles[63 + i][1]).contains(pymupdf.Rect(s['bbox']).irect.tl)]
        t['number'] = int(nums[0]) if nums else None  # matches the starting book's number
        t['corners'] = None
    return basic, exotic, starting


def cards(file, parse):
    doc = pymupdf.open(A / file)
    return [parse(i, spans(p), p.trimbox) for i, p in enumerate(doc)]


def book(i, sp, t):
    ids = [s['text'].strip() for s in sp if s['text'].strip().startswith('B') and s['text'].strip()[1:].isdigit()]
    titles = [s['text'].strip() for s in sp if s['font'].startswith('AveriaSerif') and not (s['text'].strip().startswith('B') and s['text'].strip()[1:].isdigit()) and not s['text'].strip().isdigit()]
    big = [s['text'].strip() for s in sp if s['font'].startswith('AveriaSerif') and s['text'].strip().isdigit()]
    title = ' '.join(titles)
    return {'sprite': i, 'id': ids[0] if ids else None, 'title': title, 'starting': title == 'Disputatio',
            'startingNumber': int(big[0]) if big and title == 'Disputatio' else None,
            'printed': numbers_in(sp, t), 'colour': None, 'cost': None, 'reward': None, 'appendix': None}


def voyage(i, sp, t):
    names = [s['text'].strip() for s in sp if s['font'].startswith('AveriaSerif')]
    starting = any(s['text'].strip() == 'S' and s['size'] > 25 for s in sp)
    return {'sprite': i, 'follower': ' '.join(names), 'starting': starting, 'printed': numbers_in(sp, t), 'route': None, 'destination': None}


def letter(i, sp, t):
    return {'sprite': i, 'colour': ['red', 'green', 'purple', 'blue'][i // 10], 'printed': numbers_in(sp, t), 'reward': None, 'arch': None}


def solo(i, sp, t):
    locs = [s['text'].strip() for s in sp if s['text'].strip() in LOCATIONS]
    return {'sprite': i, 'locations': locs, 'printed': numbers_in(sp, t), 'action': None, 'arrow': None, 'rows': None, 'tracks': None, 'pick': None}


def main():
    basic, exotic, starting = samples()
    data = {
        '_doc': 'Generated by misc/tools/extract-data.py from the print PDFs (text layers only). Do not edit: put hand-transcribed icon data in misc/component-data-manual.json.',
        'samples': basic, 'exoticSamples': exotic, 'startingSamples': starting,
        'books': cards('Carl Linne - Book cards - front.pdf', book),
        'voyages': cards('Linne - Students - 16 Front.pdf', voyage),
        'letters': cards('Letter cards 14.pdf', letter),
        'soloCards': cards('Linne - solo cards v6.pdf', solo),
        'todo': [
            'samples: corners (rewards / knowledge per corner), container cost',
            'exoticSamples: realm, knowledge, condition (except the 4 named-location ones)',
            'startingSamples: corners',
            'books: colour, knowledge / sketch cost, reward bar, appendix cost + points',
            'voyages: route graph (spaces, rewards, coloured rims), destination reward',
            'letters: colour order [VERIFY assumed 10 per colour in page order], reward, payment, display arch rewards (board)',
            'soloCards: action, arrow, rows, track priority, display pick',
            'board: locations graph + path costs, one-time rewards, sketch locations, garden beds / spaces / rewards / rows, track bonuses + multipliers, turn order spaces, rudder',
            'player boards: library globes, instrument bonuses, notebook, taxonomy track',
            'punchboard tokens: sketches, upgraded lenses, scoring tiles, turn order tiles, garden reward tiles, ponds, start tiles, solo lenses, advanced character tokens',
        ],
    }
    out = ROOT / 'misc/component-data.json'
    out.write_text(json.dumps(data, indent=1, ensure_ascii=False))
    for k, v in data.items():
        if isinstance(v, list) and k != 'todo':
            print(f'{k}: {len(v)}')


if __name__ == '__main__':
    main()
