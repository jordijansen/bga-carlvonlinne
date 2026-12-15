"""Icon recognition by image similarity against the rulebook's icon legend (rulebook p.36: icon + label).

    from icons import IconMatcher
    m = IconMatcher()
    m.match(page, rect)  -> (label, distance)   # distance < ~25 is a good match, > 45 is a guess

Each legend icon is rendered to a small greyscale + colour fingerprint; a candidate area is rendered the same
way and compared. Used by misc/tools/estimate-*.py to turn icon-only data (rewards, costs) into estimates.
"""
import json, pathlib, sys
import numpy as np
import pymupdf
from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from diecuts import spans  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
A = pathlib.Path(json.loads((ROOT / 'misc/tools/sheets.json').read_text())['assetsDir'])
SIZE = 20


def fingerprint(page, rect):
    pix = page.get_pixmap(matrix=pymupdf.Matrix(4, 4), clip=rect)
    img = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
    # crop to the non-background content so position / padding don't matter
    a = np.asarray(img.convert('L'), dtype=np.int16)
    bg = np.median(np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]))
    ys, xs = np.nonzero(np.abs(a - bg) > 30)
    if len(xs) > 10:
        img = img.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    return np.asarray(img.resize((SIZE, SIZE)), dtype=np.float32)


class IconMatcher:
    def __init__(self):
        doc = pymupdf.open(A / 'Carl von Linne  Rulebook v11.pdf')
        page = doc[35]
        sp = [s for s in spans(page) if len(s['text'].strip()) > 2]
        self.legend = []
        for im in page.get_image_info():
            r = pymupdf.Rect(im['bbox'])
            if not (8 < r.width < 60):
                continue
            # label: nearest text to the right, on the same line (multi-line labels: join the lines below)
            right = [s for s in sp if s['bbox'][0] >= r.x1 - 2 and abs((s['bbox'][1] + s['bbox'][3]) / 2 - (r.y0 + r.y1) / 2) < r.height]
            if not right:
                continue
            first = min(right, key=lambda s: s['bbox'][0] - r.x1 + abs(s['bbox'][1] - r.y0))
            if first['bbox'][0] - r.x1 > 40:
                continue
            lines = [s['text'].strip() for s in sp if abs(s['bbox'][0] - first['bbox'][0]) < 3 and 0 <= s['bbox'][1] - first['bbox'][1] < 22]
            label = ' '.join(dict.fromkeys(lines))
            self.legend.append((label, fingerprint(page, r)))

    def match(self, page, rect):
        f = fingerprint(page, rect)
        best = min(((label, float(np.abs(f - g).mean())) for label, g in self.legend), key=lambda x: x[1])
        return best[0], round(best[1], 1)


class RasterLegend:
    """Matches embedded raster icons (same art as the rulebook legend, p.36) by their image data: much more
    reliable than IconMatcher for icons placed as images. Labels are taken from the text centred on the icon's row."""
    # legend label (lines joined with ' | ') => reward type (vocabulary: modules/php/Actions/Game/Rewards.php).
    # Checked in order: specific labels first ('Pay container' before 'Container').
    TYPES = [
        ('Pay coin', 'pay_coin'), ('Gain coin', 'coin'), ('Pay container', 'pay_container'), ('Container', 'container'),
        ('Pay tool', 'pay_tool'), ('Tools', 'tool'), ('Gain point', 'points'), ('Taxonomy', 'taxonomy'),
        ('Lens token', 'lens'), ('Green track', 'lecture_green'), ('Orange track', 'lecture_orange'),
        ('Purple track', 'lecture_purple'), ('Any two different tracks', 'lecture_two'), ('Any track', 'lecture_any'),
        ('Red knowledge: | anatomy', 'knowledge_anatomy'), ('Red knowledge: | behavior', 'knowledge_behavior'),
        ('Red knowledge: | environment', 'knowledge_environment'), ('Red knowledge: | any', 'knowledge_vertebrate'),
        ('Green knowledge: | structure', 'knowledge_structure'), ('Green knowledge: | growth', 'knowledge_growth'),
        ('Green knowledge: | soil', 'knowledge_soil'), ('Green knowledge: | any', 'knowledge_plant'),
        ('Blue knowledge: | morphology', 'knowledge_morphology'), ('Blue knowledge: | development', 'knowledge_development'),
        ('Blue knowledge: | nutrition', 'knowledge_nutrition'), ('Blue knowledge: | any', 'knowledge_invertebrate'),
        ('Gain any knowledge', 'knowledge_any'), ('Exchange', 'knowledge_exchange'),
        ('Sketch – vertebrate', 'sketch_vertebrate'), ('Sketch – plant', 'sketch_plant'),
        ('Sketch – invertebrate', 'sketch_invertebrate'), ('Any sketch', 'sketch'), ('unpublished sketch', 'sketch_trigger'),
        ('Sample – any', 'sample'), ('Exotic sample', 'exotic'), ('visited location', 'buy_sample'),
        ("tile's corner", 'research_corner'), ('Location reward', 'location_reward'),
        ('Voyage card', 'voyage'), ('Book card', 'book'), ('Draw a letter', 'letter_draw'),
        ('Letter from display', 'letter'), ('Send one', 'letter_send'), ('written letters', 'letter_send'),
        ('Plant a cultivated', 'plant_cultivated'),
        ('Plant a flower', 'plant'), ('Cultivate', 'cultivate'), ('One sail action', 'sail'),
        ('Explore', 'explore'), ('Research', 'research'), ('Correspond', 'correspond'), ('Grow', 'grow'),
        ('Sail', 'sail'), ('Wild action', 'wild'), ('Turn order token', 'turn_order'),
    ]

    def __init__(self):
        self.doc = pymupdf.open(A / 'Carl von Linne  Rulebook v11.pdf')
        page = self.doc[35]
        sp = [s for s in spans(page) if s['text'].strip()]
        self.legend = []
        for im in page.get_image_info(xrefs=True):
            b = im['bbox']
            if not im['xref'] or b[2] - b[0] > 80:
                continue
            # label: the text right of the icon, on its row; a second line of the same block is appended
            cy = (b[1] + b[3]) / 2
            first = [s for s in sp if b[2] - 2 <= s['bbox'][0] < b[2] + 15 and abs((s['bbox'][1] + s['bbox'][3]) / 2 - cy) < 9]
            if not first:
                continue
            f = min(first, key=lambda s: s['bbox'][1])
            lines = [s['text'].strip() for s in sorted(sp, key=lambda s: s['bbox'][1])
                     if abs(s['bbox'][0] - f['bbox'][0]) < 3 and 0 <= s['bbox'][1] - f['bbox'][1] < 20]
            self.legend.append((' | '.join(dict.fromkeys(lines)), self.pixels(self.doc, im['xref'])))

    @staticmethod
    def pixels(doc, xref):
        import io
        data = doc.extract_image(xref)['image']
        return np.asarray(Image.open(io.BytesIO(data)).convert('RGBA').resize((32, 32)), dtype=np.float32)

    def match(self, doc, xref):
        """-> (reward type or None, label, distance); distance < ~15 is a good match."""
        rtype, label, dist, _ = self.match_margin(doc, xref)
        return rtype, label, dist

    def match_margin(self, doc, xref):
        """-> (reward type, label, distance, margin): margin = distance to the best icon of another type (a small
        margin means two legend icons look alike and the match is uncertain)."""
        f = self.pixels(doc, xref)
        ranked = sorted(((l, float(np.abs(f - g).mean())) for l, g in self.legend), key=lambda x: x[1])
        label, dist = ranked[0]
        rtype = self.type_of(label)
        other = next((d for l, d in ranked[1:] if self.type_of(l) != rtype), dist + 99)
        return rtype, label, round(dist, 1), round(other - dist, 1)

    def type_of(self, label):
        return next((t for k, t in self.TYPES if k in label), None)


if __name__ == '__main__':
    m = IconMatcher()
    print(len(m.legend), 'legend icons:', [l for l, _ in m.legend])
