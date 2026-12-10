"""Dump die-cut shapes (magenta strokes) per page with the text inside each. Usage: diecuts.py <pdf> [pages]"""
import pymupdf, sys, json
MAGENTA = (0.93, 0.0, 0.55)
def diecut_paths(page, min_size=20):
    """Die-cut shapes as (rect, drawing), deduplicated, in reading order (rows of ~10 pt, then x)."""
    out = []
    for dr in page.get_drawings():
        c = tuple(round(x, 2) for x in (dr.get('color') or ()))
        r = dr['rect']
        if c == MAGENTA and min_size < r.width < page.rect.width * 0.9:
            if not any(abs(r.x0 - u.x0) < 2 and abs(r.y0 - u.y0) < 2 and abs(r.width - u.width) < 2 for u, _ in out):
                out.append((r, dr))
    return sorted(out, key=lambda t: (round(t[0].y0 / 10), t[0].x0))

def diecuts(page, min_size=20):
    return [r for r, _ in diecut_paths(page, min_size)]
def spans(page):
    """Text spans only (TEXTFLAGS_TEXT: no image blocks, which are slow on these image-heavy pages)."""
    d = page.get_text('dict', flags=pymupdf.TEXTFLAGS_TEXT)
    return [s for b in d['blocks'] for l in b.get('lines', []) for s in l['spans'] if s['text'].strip()]
if __name__ == '__main__':
    d = pymupdf.open(sys.argv[1])
    pages = [int(x) for x in sys.argv[2].split(',')] if len(sys.argv) > 2 else range(1, len(d) + 1)
    for pn in pages:
        p = d[pn - 1]
        ss = spans(p)
        print(f'== page {pn}')
        for i, r in enumerate(diecuts(p)):
            inside = [s for s in ss if r.contains(pymupdf.Rect(s['bbox']).irect.tl)]
            txt = ' | '.join(f"{s['text'].strip()}<{s['font'][:6]}>" for s in inside)
            print(f'  {i:2d} [{r.x0:.0f},{r.y0:.0f} {r.width:.0f}x{r.height:.0f}] {txt}')
