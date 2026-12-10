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


if __name__ == '__main__':
    m = IconMatcher()
    print(len(m.legend), 'legend icons:', [l for l, _ in m.legend])
