"""Build every sprite sheet in img/ from the print PDFs, driven by misc/tools/sheets.json.

    misc/tools/.venv/bin/python misc/tools/render.py            # build all sheets + misc/sprites.json
    misc/tools/.venv/bin/python misc/tools/render.py --preview  # also write misc/previews/kinds-<sheet>.jpg contact sheets
    misc/tools/.venv/bin/python misc/tools/render.py --only cvl-samples,cvl-board

Re-runnable: same input -> same sheets. Text is kept (all components are language independent),
except the English names on sample tiles: those text spans are redacted (text only, art kept)
and written to misc/sprites.json (`names`) so the client can show them translated.
"""
import json, sys, pathlib, subprocess, argparse, hashlib
import numpy as np
import pymupdf
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from diecuts import diecut_paths, spans  # noqa: E402
from strip_cut import strip_cut_lines  # noqa: E402

CFG = json.loads((ROOT / 'misc/tools/sheets.json').read_text())
ASSETS = pathlib.Path(CFG['assetsDir'])
OUT = ROOT / CFG['out']
PREVIEWS = ROOT / 'misc/previews'
NAME_FONT = 'Alegreya-Bold'


# ---------- helpers ----------

def pix_to_image(pix):
    mode = 'RGBA' if pix.alpha else 'RGB'
    return Image.frombytes(mode, (pix.width, pix.height), pix.samples)


def render_clip(page, rect, scale, alpha=False):
    return pix_to_image(page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), clip=rect, alpha=alpha)).convert('RGBA')


def path_polygons(drawing, origin, scale):
    """Flatten a die-cut drawing (lines, beziers, rects, quads) into polygons in sprite pixel coordinates."""
    polys, cur = [], []

    def pt(p):
        return ((p.x - origin.x) * scale, (p.y - origin.y) * scale)

    def flush():
        nonlocal cur
        if len(cur) > 2:
            polys.append(cur)
        cur = []

    for item in drawing['items']:
        op = item[0]
        if op == 'l':
            a, b = item[1], item[2]
            if cur and (abs(cur[-1][0] - pt(a)[0]) > 1 or abs(cur[-1][1] - pt(a)[1]) > 1):
                flush()
            if not cur:
                cur.append(pt(a))
            cur.append(pt(b))
        elif op == 'c':
            p0, p1, p2, p3 = item[1:5]
            if cur and (abs(cur[-1][0] - pt(p0)[0]) > 1 or abs(cur[-1][1] - pt(p0)[1]) > 1):
                flush()
            if not cur:
                cur.append(pt(p0))
            for t in np.linspace(0, 1, 12)[1:]:
                x = (1 - t) ** 3 * p0.x + 3 * (1 - t) ** 2 * t * p1.x + 3 * (1 - t) * t ** 2 * p2.x + t ** 3 * p3.x
                y = (1 - t) ** 3 * p0.y + 3 * (1 - t) ** 2 * t * p1.y + 3 * (1 - t) * t ** 2 * p2.y + t ** 3 * p3.y
                cur.append(pt(pymupdf.Point(x, y)))
        elif op == 're':
            flush()
            r = item[1]
            polys.append([pt(r.tl), pt(r.tr), pt(r.br), pt(r.bl)])
        elif op == 'qu':
            flush()
            q = item[1]
            polys.append([pt(q.ul), pt(q.ur), pt(q.lr), pt(q.ll)])
    flush()
    return polys


def cut_image(page, rect, drawing, scale):
    """Render a die-cut piece with transparency outside its cut line."""
    img = render_clip(page, rect, scale)
    mask = Image.new('L', img.size, 0)
    draw = ImageDraw.Draw(mask)
    for poly in path_polygons(drawing, rect.tl, scale):
        draw.polygon(poly, fill=255)
    if mask.getbbox() is None or np.asarray(mask).mean() < 40:  # open path: keep the full rect
        mask = Image.new('L', img.size, 255)
    img.putalpha(mask)
    return img


def fingerprint(img, size=24, step=20):
    a = np.asarray(img.convert('RGBA').resize((size, size)), dtype=np.int16)
    return a // step


def same_art(a, b, tol=6.0):
    return float(np.abs(fingerprint(a).astype(np.int16) - fingerprint(b)).mean()) * 20 < tol


def cluster(images):
    """Group near-identical images; returns list of (representative image, member indexes)."""
    groups = []
    for i, img in enumerate(images):
        for g in groups:
            if same_art(g[0], img):
                g[1].append(i)
                break
        else:
            groups.append((img, [i]))
    return groups


def build_sheet(name, images, cols=None):
    """Grid of equal cells. Images smaller than the cell are centred with transparent padding (never stretched)."""
    w = max(i.width for i in images)
    h = max(i.height for i in images)
    cols = cols or min(len(images), max(1, int(round((len(images) * h / w) ** 0.5 * 1.2))))
    rows = -(-len(images) // cols)
    sheet = Image.new('RGBA', (cols * w, rows * h), (0, 0, 0, 0))
    for i, img in enumerate(images):
        img = img.convert('RGBA')
        sheet.paste(img, ((i % cols) * w + (w - img.width) // 2, (i // cols) * h + (h - img.height) // 2), img)
    return sheet, {'cols': cols, 'rows': rows, 'sprite': [w, h], 'count': len(images)}


def repeats_front(back, fronts):
    """A back that shows the same art as a front (double-sided print), also when mirrored."""
    return any(same_art(back, f) or same_art(back.transpose(Image.FLIP_LEFT_RIGHT), f) for f in fronts)


def check_not_hand_edited(path):
    """Images in sheets.json `handEdited` are edited by the user by hand: never write them (ask the user for changes)."""
    if pathlib.Path(path).name in CFG.get('handEdited', []):
        raise SystemExit(f'{path} is hand-edited by the user (sheets.json handEdited): ask the user to change it, never overwrite it')


def save_webp(name, sheet, quality=82):
    OUT.mkdir(exist_ok=True)
    check_not_hand_edited(OUT / f'{name}.webp')
    check_not_hand_edited(OUT / f'{name}.jpg')
    png = OUT / f'{name}.png'
    webp = OUT / f'{name}.webp'
    sheet.save(png)
    subprocess.run(['cwebp', '-quiet', '-q', str(quality), '-alpha_q', '100', '-m', '6', str(png), '-o', str(webp)], check=True)
    png.unlink()
    return webp


def preview(name, sheet):
    PREVIEWS.mkdir(parents=True, exist_ok=True)
    s = sheet.copy()
    s.thumbnail((1600, 1600))
    bg = Image.new('RGB', s.size, (255, 0, 255))
    bg.paste(s, mask=s.split()[3])
    bg.save(PREVIEWS / f'kinds-{name}.jpg', quality=80)


# ---------- English names on sample tiles ----------

_SPANS = {}


def remove_english_names(doc, page_no, rect):
    """Redact the English-name spans inside `rect` (text only); return [{text, box}] with box in % of the tile."""
    page = doc[page_no - 1]
    key = (id(doc), page_no)
    if key not in _SPANS:
        _SPANS[key] = spans(page)
    names = []
    for s in _SPANS[key]:
        b = pymupdf.Rect(s['bbox'])
        if s['font'] != NAME_FONT or not rect.contains(b.irect.tl) or s['text'].strip() in CFG['punchboard']['locationNames']:
            continue
        names.append({'text': s['text'].strip(), 'box': [round((b.x0 - rect.x0) / rect.width * 100, 1), round((b.y0 - rect.y0) / rect.height * 100, 1),
                                                        round(b.width / rect.width * 100, 1), round(b.height / rect.height * 100, 1)],
                      'size': round(s['size'] / rect.height * 100, 2)})
        shrink = b.height * 0.2
        page.add_redact_annot(pymupdf.Rect(b.x0, b.y0 + shrink, b.x1, b.y1 - shrink), fill=False)
    if len(names) > 1:  # a name over several lines: one entry, union of the boxes
        x0 = min(n['box'][0] for n in names); y0 = min(n['box'][1] for n in names)
        x1 = max(n['box'][0] + n['box'][2] for n in names); y1 = max(n['box'][1] + n['box'][3] for n in names)
        names = [{'text': ' '.join(n['text'] for n in sorted(names, key=lambda n: n['box'][1])),
                  'box': [x0, y0, round(x1 - x0, 1), round(y1 - y0, 1)], 'size': names[0]['size'], 'lines': len(names)}]
    return names


# ---------- builders ----------

def build_cards(name, spec, index):
    front = pymupdf.open(ASSETS / spec['front'])
    back = pymupdf.open(ASSETS / spec['back'])
    scale = spec['scale']
    # optional page range [first, last] (1-based): several sheets from one PDF (e.g. starting / regular voyage cards)
    first, last = spec.get('pages', [1, len(front)])
    fronts = [render_clip(front[i], front[i].trimbox, scale) for i in range(first - 1, last)]
    backs_all = [render_clip(back[i], back[i].trimbox, scale) for i in range(first - 1, min(last, len(back)))]
    mode = spec['backPages']
    if mode == 'all':
        backs, back_of = backs_all, list(range(len(backs_all)))
    else:
        if isinstance(mode, list):
            backs_all = [backs_all[p - 1] for p in mode]
        groups = cluster(backs_all)
        backs = [g[0] for g in groups]
        back_of = [0] * len(fronts)
        for gi, (_, members) in enumerate(groups):
            for m in members:
                if m < len(back_of):
                    back_of[m] = gi
    sheet, meta = build_sheet(name, fronts + backs, spec.get('cols'))
    meta.update({'file': f'img/{name}.webp', 'fronts': len(fronts), 'backs': len(backs), 'backOf': back_of,
                 'firstPage': first, 'sources': {'front': spec['front'], 'back': spec['back'], 'pages': [first, last]}})
    index[name] = meta
    return sheet


def build_board(name, spec, index):
    """One board page. Optional `crop` (px at render scale, all sides) and `sections` (split points in % of the
    uncropped trim width): each section becomes its own sheet; `section` in the index = its box in % of the trim,
    so slot positions measured on the whole board can be converted (gen-sprite-code.py)."""
    doc = pymupdf.open(ASSETS / spec['file'])
    page = doc[spec['pages'][0] - 1]
    img = render_clip(page, page.trimbox, spec['scale'])
    W, H = img.size
    crop = spec.get('crop', 0)
    img = img.crop((crop, crop, W - crop, H - crop))
    sections = spec.get('sections') or [{'name': name}]
    sheets = {}
    x0 = crop
    for i, sec in enumerate(sections):
        x1 = round(sec['x1'] / 100 * W) if 'x1' in sec else W - crop
        part = img.crop((x0 - crop, 0, x1 - crop, img.height))
        sheet, meta = build_sheet(sec['name'], [part], 1)
        meta.update({'file': f"img/{sec['name']}.webp", 'sources': [f"{spec['file']}#{spec['pages'][0]}"],
                     'section': [round(x0 / W * 100, 3), round(crop / H * 100, 3), round((x1 - x0) / W * 100, 3), round((H - 2 * crop) / H * 100, 3)],
                     'sectionOf': name})
        index[sec['name']] = meta
        sheets[sec['name']] = sheet
        x0 = x1
    return sheets


def classify(rule, page_no, cuts):
    w, h = rule['size']
    # exact rounded size: 56 pt (containers / tools) and 57 pt (1-coin) pieces differ by 1 pt only
    sel = [(i, r, d) for i, (r, d) in enumerate(cuts) if round(r.width) == w and round(r.height) == h]
    if 'index' in rule:
        lo, hi = rule['index']
        sel = sel[lo:hi + 1]
    if 'xMin' in rule:
        sel = [t for t in sel if t[1].x0 >= rule['xMin']]
    if 'xMax' in rule:
        sel = [t for t in sel if t[1].x0 < rule['xMax']]
    return sel


def mirror_match(front_rect, front_page, back_cuts, back_page):
    """The back of a punchboard piece: same size, mirrored horizontally on the back sheet."""
    fx = (front_rect.x0 + front_rect.x1) / 2 / front_page.rect.width
    fy = (front_rect.y0 + front_rect.y1) / 2 / front_page.rect.height
    best, dist = None, 1e9
    for r, d in back_cuts:
        if abs(r.width - front_rect.width) > 3 or abs(r.height - front_rect.height) > 3:
            continue
        bx = 1 - (r.x0 + r.x1) / 2 / back_page.rect.width
        by = (r.y0 + r.y1) / 2 / back_page.rect.height
        dd = (bx - fx) ** 2 + (by - fy) ** 2
        if dd < dist:
            best, dist = (r, d), dd
    return best if dist < 0.0015 else None


def build_punchboard(index, only):
    pb = CFG['punchboard']
    # Geometry (die-cut shapes, text positions) comes from the original PDFs; pixels from copies
    # without die lines (strokes in the CUT spot colour, see strip_cut.py).
    geo_front = pymupdf.open(ASSETS / pb['front'])
    geo_back = pymupdf.open(ASSETS / pb['back'])
    front = pymupdf.open(ASSETS / pb['front'])
    clean = pymupdf.open(ASSETS / pb['front'])  # also has the English sample names redacted
    back = pymupdf.open(ASSETS / pb['back'])
    for doc in (front, clean, back):
        strip_cut_lines(doc)
    scale = pb['scale']
    pieces = {}  # kind -> list of dicts
    for rule in pb['kinds']:
        kind = rule['kind']
        for page_no in rule.get('pages', [rule.get('page')]):
            cuts = diecut_paths(geo_front[page_no - 1])
            for i, r, d in classify(rule, page_no, cuts):
                names = remove_english_names(clean, page_no, r) if kind in pb['removeEnglishNames'] else []
                pieces.setdefault(kind, []).append({'page': page_no, 'cut': i, 'rect': r, 'drawing': d, 'names': names,
                                                    'dedupe': rule.get('dedupe', False), 'rotate': rule.get('rotate', 0)})
    for p in clean:
        p.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=pymupdf.PDF_REDACT_LINE_ART_NONE)
    sheets = {}
    for kind, items in pieces.items():
        name = f'cvl-{kind}'
        if only and name not in only:
            continue
        # kind options (sheets.json punchboard.kindOptions): keep / exclude fronts (indexes in punchboard order),
        # dedupe identical fronts, backs: all (default) | one (a single shared back) | none
        opts = pb.get('kindOptions', {}).get(kind, {})
        if 'keep' in opts:
            items = [it for i, it in enumerate(items) if i in opts['keep']]
        if 'exclude' in opts:
            items = [it for i, it in enumerate(items) if i not in opts['exclude']]
        fronts, backs = [], []
        for it in items:
            src = clean if it['names'] else front
            img = cut_image(src[it['page'] - 1], it['rect'], it['drawing'], scale)
            m = mirror_match(it['rect'], geo_front[it['page'] - 1], diecut_paths(geo_back[it['page'] - 1]), geo_back[it['page'] - 1])
            bimg = cut_image(back[it['page'] - 1], m[0], m[1], scale) if m else None
            if it['rotate']:  # printed rotated: turn upright (the mirrored back turns the other way)
                img = img.rotate(it['rotate'], expand=True, resample=Image.BICUBIC)
                bimg = bimg.rotate(-it['rotate'], expand=True, resample=Image.BICUBIC) if bimg else None
            fronts.append(img)
            backs.append(bimg)
        meta_extra = {}
        if items[0]['dedupe'] or opts.get('dedupe'):
            groups = cluster(fronts)
            fronts = [g[0] for g in groups]
            backs = [backs[g[1][0]] for g in groups]
            meta_extra = {'copies': [len(g[1]) for g in groups], 'members': [g[1] for g in groups]}
        if 'keepAfterDedupe' in opts:  # e.g. coins: only the first (1-coin) design
            keep = opts['keepAfterDedupe']
            fronts = [f for i, f in enumerate(fronts) if i in keep]
            backs = [b for i, b in enumerate(backs) if i in keep]
            for k in ('copies', 'members'):
                if k in meta_extra:
                    meta_extra[k] = [v for i, v in enumerate(meta_extra[k]) if i in keep]
        back_mode = opts.get('backs', 'all')
        if opts.get('dropBacksRepeatingFront', True):
            backs = [None if b is not None and repeats_front(b, fronts) else b for b in backs]
        present = [b for b in backs if b is not None]
        if back_mode == 'none' or not present:
            back_imgs, back_of = [], [None] * len(fronts)
        elif back_mode == 'one':
            back_imgs, back_of = [present[0]], [0] * len(fronts)
        else:
            back_groups = cluster(present)
            back_imgs = [g[0] for g in back_groups]
            back_of = [next((gi for gi, g in enumerate(back_groups) if b is not None and same_art(g[0], b)), None) for b in backs]
        if opts.get('label'):  # icon label per front (e.g. which action a lens shows), matched against the rulebook legend
            from icons import IconMatcher
            matcher = IconMatcher()
            firsts = [items[m[0]] for m in meta_extra['members']] if 'members' in meta_extra else items
            meta_extra['labels'] = [list(matcher.match(geo_front[it['page'] - 1], it['rect'])) for it in firsts]
        sheet, meta = build_sheet(name, fronts + back_imgs, opts.get('cols'))
        meta.update({'file': f'img/{name}.webp', 'fronts': len(fronts), 'backs': len(back_imgs), 'backOf': back_of,
                     'sources': [f"front#{it['page']}/{it['cut']}" for it in items] if 'members' not in meta_extra else 'deduplicated', **meta_extra})
        if any(it['names'] for it in items):
            meta['names'] = [it['names'] for it in items]
        index[name] = meta
        sheets[name] = sheet
    return sheets


def build_wooden_pieces(index, only):
    """Wooden pieces + flower tokens from the manufacturer's wooden components PDF (sheets.json woodenPieces)."""
    from scipy import ndimage
    cfg = CFG['woodenPieces']
    doc = pymupdf.open(ASSETS / cfg['file'])
    scale = cfg['scale']
    rows = cfg['rows']

    def render(page, clip):
        pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), clip=pymupdf.Rect(*clip), alpha=True)
        return np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.h, pix.w, 4).copy()

    def biggest(a):
        """The largest opaque shape in a render, cropped to it (labels / stray marks dropped)."""
        lab, n = ndimage.label(a[..., 3] > 20)
        if not n:
            return None
        sizes = ndimage.sum(np.ones(lab.shape), lab, range(1, n + 1))
        i = int(np.argmax(sizes)) + 1
        sl = ndimage.find_objects(lab)[i - 1]
        crop = a[sl].copy()
        crop[..., 3] = np.where(lab[sl] == i, crop[..., 3], 0)
        return Image.fromarray(crop, 'RGBA')

    def meta(name, n, extra):
        return {'file': f'img/{name}.webp', 'fronts': n, 'backs': 0, 'backOf': [], 'sources': f"{cfg['file']}", **extra}

    sheets = {}
    page = doc[0]
    H = page.rect.height
    # rows: split the page height between the colour rows by the pieces' vertical positions
    row_bands = [(40, 140), (140, 235), (235, 325), (325, 420)]
    for kind, (x0, x1) in cfg['kinds'].items():
        name = f'cvl-piece-{kind}'
        if only and name not in only:
            continue
        imgs = []
        for (y0, y1) in row_bands:
            img = biggest(render(page, (x0, y0, x1, y1)))
            if img is None:
                raise SystemExit(f'{name}: no piece in band {y0}-{y1}')
            imgs.append(img)
        sheet, m = build_sheet(name, imgs, len(imgs))
        m.update(meta(name, len(imgs), {'colours': rows}))
        index[name] = m
        sheets[name] = sheet
    for kind, box in cfg['extras'].items():
        name = f'cvl-piece-{kind}'
        if only and name not in only:
            continue
        sheet, m = build_sheet(name, [biggest(render(page, box))], 1)
        m.update(meta(name, 1, {}))
        index[name] = m
        sheets[name] = sheet

    f = cfg['flowers']
    if not only or 'cvl-flowers' in only:
        fp = doc[f['page'] - 1]
        s = f['size']
        imgs = []
        for y in f['rowsY']:
            for x in f['frontsX'] + f['backsX']:
                imgs.append(Image.fromarray(render(fp, (x, y, x + s, y + s)), 'RGBA'))
        sheet, m = build_sheet('cvl-flowers', imgs, 6)
        m.update(meta('cvl-flowers', len(imgs), {'colours': rows, 'layout': 'colour * 6 + (cultivated ? 3 : 0) + (light-side blooms - 1)',
                                                  'note': f['note']}))
        index['cvl-flowers'] = m
        sheets['cvl-flowers'] = sheet
    return sheets


# Reward icons for logs and buttons: the raster images of the rulebook's icon legend (p.36), by image xref, in sprite
# index order. The client maps reward types to these names (src/ts/UI/Icons.ts).
ICONS = [
    ('coin', 953), ('container', 969), ('tool', 959), ('points', 991), ('taxonomy', 987), ('lens', 990),
    ('lecture_green', 937), ('lecture_orange', 958), ('lecture_purple', 971), ('lecture_any', 963),
    ('knowledge_any', 950), ('turn_order', 974),
    ('explore', 960), ('research', 1007), ('correspond', 965), ('grow', 1008), ('sail', 964), ('wild', 949),
    # one icon per knowledge type and per realm ("any knowledge of that realm")
    ('knowledge_anatomy', 1015), ('knowledge_behavior', 940), ('knowledge_environment', 943), ('knowledge_vertebrate', 944),
    ('knowledge_structure', 1016), ('knowledge_growth', 941), ('knowledge_soil', 945), ('knowledge_plant', 946),
    ('knowledge_morphology', 939), ('knowledge_development', 942), ('knowledge_nutrition', 947), ('knowledge_invertebrate', 948),
    # P3 / P4 reward types
    ('lecture_two', 980), ('location_reward', 983), ('buy_sample', 992), ('research_corner', 985),
    ('sketch_trigger', 952), ('letter_draw', 988), ('letter_send', 994), ('lens_token', 990),
]


def build_icons(index, only):
    if only and 'cvl-icons' not in only:
        return {}
    # Each icon is a CMYK JPEG with a separate soft mask (alpha) image: combine both and convert to RGB, at the
    # embedded resolution (~120-170 px, the best the rulebook has). extract_image() alone drops the mask.
    doc = pymupdf.open(ASSETS / 'Carl von Linne  Rulebook v11.pdf')
    smasks = {x[0]: x[1] for page in doc for x in page.get_images(full=True)}
    images = []
    for _, xref in ICONS:
        pix = pymupdf.Pixmap(doc, xref)
        if pix.colorspace and pix.colorspace.n != 3:
            pix = pymupdf.Pixmap(pymupdf.csRGB, pix)
        if smasks.get(xref):
            pix = pymupdf.Pixmap(pix, pymupdf.Pixmap(doc, smasks[xref]))
        img = Image.frombytes('RGBA' if pix.alpha else 'RGB', (pix.width, pix.height), pix.samples).convert('RGBA')
        images.append(img.crop(img.getbbox()) if img.getbbox() else img)
    sheet, meta = build_sheet('cvl-icons', images, cols=6)
    index['cvl-icons'] = {**meta, 'file': 'img/cvl-icons.webp', 'fronts': len(images), 'backs': 0, 'backOf': [None] * len(images),
                          'names': [], 'icons': [n for n, _ in ICONS], 'sources': 'rulebook p.36 icon legend (raster images)'}
    index['cvl-icons'].pop('names')
    return {'cvl-icons': sheet}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preview', action='store_true')
    ap.add_argument('--only', default='')
    args = ap.parse_args()
    only = set(x for x in args.only.split(',') if x)
    index_path = ROOT / 'misc/sprites.json'
    index = json.loads(index_path.read_text()) if only and index_path.exists() else {}
    sheets = {}
    for name, spec in CFG['cards'].items():
        if not only or name in only:
            sheets[name] = build_cards(name, spec, index)
    for name, spec in CFG['boards'].items():
        parts = [s['name'] for s in spec.get('sections', [])] or [name]
        if not only or name in only or any(p in only for p in parts):
            for old in [k for k, v in index.items() if v.get('sectionOf') == name or k == name]:
                index.pop(old)  # a sectioned board replaces its old whole-board sheet
            sheets.update(build_board(name, spec, index))
    sheets.update(build_punchboard(index, only))
    sheets.update(build_wooden_pieces(index, only))
    sheets.update(build_icons(index, only))
    for name, sheet in sheets.items():
        webp = save_webp(name, sheet, CFG.get('quality', {}).get(name, 82))
        index[name]['bytes'] = webp.stat().st_size
        index[name]['sha1'] = hashlib.sha1(webp.read_bytes()).hexdigest()[:12]
        if args.preview:
            preview(name, sheet)
        print(f"{name}: {index[name]['count']} sprites {index[name]['sprite']} -> {webp.stat().st_size / 1e6:.2f} MB")
    # hand-made sheets (sheets.json external): only read their size, never write them
    for name, spec in CFG.get('external', {}).items():
        if name.startswith('_'):
            continue
        path = ROOT / spec['file']
        with Image.open(path) as im:
            size = list(im.size)
        index[name] = {'file': spec['file'], 'cols': 1, 'rows': 1, 'sprite': size, 'count': 1, 'fronts': 1, 'backs': 0,
                       'backOf': [], 'external': True, 'bytes': path.stat().st_size,
                       'sha1': hashlib.sha1(path.read_bytes()).hexdigest()[:12], 'sources': 'hand-made by the user'}
    index_path.write_text(json.dumps(dict(sorted(index.items())), indent=1, ensure_ascii=False))
    total = sum(v['bytes'] for v in index.values())
    print(f'total {total / 1e6:.2f} MB in {len(index)} sheets')


if __name__ == '__main__':
    main()
