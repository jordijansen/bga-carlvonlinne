"""Find printed spaces (square or circular outlines) in a PDF page's art, by edge strength along the outline.

    from shapes import Page
    pg = Page(pdf_path, page_index)
    pg.squares(sizes, x_range, y_range, top_n, min_dist)   # [(score, x%, y%, w%, h%, size_pt)]
    pg.circles(diameters, x_range, y_range, top_n, min_dist)

Ranges are % of the trim box. Square score = weakest of the 4 sides (a real frame has all 4 sides), so
corners of large art don't win. Circle score = mean edge strength sampled along the circumference.
Used by estimate-slots.py; results are estimates for the user to verify (overlays in misc/previews).
"""
import numpy as np
import pymupdf
from scipy import ndimage


class Page:
    def __init__(self, path, index=0):
        self.page = pymupdf.open(path)[index]
        self.t = self.page.trimbox
        pix = self.page.get_pixmap(matrix=pymupdf.Matrix(1, 1), clip=self.t)
        a = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.h, pix.w, pix.n)[..., :3].mean(axis=2)
        self.H, self.W = a.shape
        gx, gy = ndimage.sobel(a, 1), ndimage.sobel(a, 0)
        self.mag = np.hypot(gx, gy)
        self.cv = np.cumsum(np.abs(gx), 0)
        self.ch = np.cumsum(np.abs(gy), 1)

    def _window(self, xr, yr):
        return (int(xr[0] / 100 * self.W), int(xr[1] / 100 * self.W), int(yr[0] / 100 * self.H), int(yr[1] / 100 * self.H))

    def _result(self, cands, top_n, min_dist):
        cands.sort(reverse=True)
        keep = []
        for c in cands:
            if all(abs(c[1] - k[1]) > min_dist or abs(c[2] - k[2]) > min_dist for k in keep):
                keep.append(c)
            if len(keep) >= top_n:
                break
        return [(round(sc, 1), round(x / self.W * 100, 2), round(y / self.H * 100, 2), round(s / self.W * 100, 2), round(s / self.H * 100, 2), s)
                for sc, x, y, s in keep]

    def squares(self, sizes, xr, yr, top_n=10, min_dist=20):
        x0, x1, y0, y1 = self._window(xr, yr)
        cands = []
        for s in sizes:
            Y, X = self.H - s - 1, self.W - s - 1
            cv, ch = self.cv, self.ch
            sides = np.stack([cv[s:s + Y, :X] - cv[:Y, :X], cv[s:s + Y, s:s + X] - cv[:Y, s:s + X],
                              ch[:Y, s:s + X] - ch[:Y, :X], ch[s:s + Y, s:s + X] - ch[s:s + Y, :X]]) / s
            m = sides.min(0)[y0:min(y1, Y), x0:min(x1, X)]
            for idx in np.argsort(m, axis=None)[::-1][:3000]:
                y, x = divmod(int(idx), m.shape[1])
                cands.append((float(m[y, x]), x + x0, y + y0, s))
        return self._result(cands, top_n, min_dist)

    def circles(self, diameters, xr, yr, top_n=10, min_dist=20, step=2):
        x0, x1, y0, y1 = self._window(xr, yr)
        cands = []
        for dmt in diameters:
            r = dmt / 2
            ang = np.linspace(0, 2 * np.pi, 72, endpoint=False)
            ox, oy = np.round(r + r * np.cos(ang)).astype(int), np.round(r + r * np.sin(ang)).astype(int)
            ys = np.arange(y0, min(y1, self.H - dmt - 1), step)
            xs = np.arange(x0, min(x1, self.W - dmt - 1), step)
            if not len(ys) or not len(xs):
                continue
            YY, XX = np.meshgrid(ys, xs, indexing='ij')
            # score = median along the circumference: a full ring, not one strong arc
            vals = np.stack([self.mag[YY + dy, XX + dx] for dx, dy in zip(ox, oy)])
            m = np.median(vals, axis=0)
            for idx in np.argsort(m, axis=None)[::-1][:2000]:
                i, j = divmod(int(idx), m.shape[1])
                cands.append((float(m[i, j]), int(xs[j]), int(ys[i]), dmt))
        return self._result(cands, top_n, min_dist)
