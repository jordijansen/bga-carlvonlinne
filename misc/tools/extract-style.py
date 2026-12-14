"""Rulebook styling assets -> img/: the parchment page background and the section title banners.

Usage: misc/tools/.venv/bin/python misc/tools/extract-style.py
The images are stored rotated in the PDF; the orientation is picked by comparing with a render of the page.
"""
import pathlib
import numpy as np
import pymupdf
from PIL import Image

RULEBOOK = "/Users/jordijansen/work/bga/assets/Carl von Linne/Carl von Linne  Rulebook v11.pdf"
OUT = pathlib.Path(__file__).resolve().parents[2] / "img"

# (page index, image xref, output, max width)
ASSETS = [
    (1, 1266, "cvl-background.jpg", 1920),       # parchment spread behind every page
    (1, 3807, "cvl-banner-dark.png", None),      # chapter title banner (dark, cream text)
    (7, 10227, "cvl-banner-light.png", None),    # section title banner (parchment, dark text)
]
OPS = [Image.Transpose.TRANSPOSE, Image.Transpose.ROTATE_90, Image.Transpose.ROTATE_270, Image.Transpose.TRANSVERSE]


def load(doc, xref):
    info = doc.extract_image(xref)
    pix = pymupdf.Pixmap(doc, xref)
    if info.get("smask"):
        pix = pymupdf.Pixmap(pix, pymupdf.Pixmap(doc, info["smask"]))
    if pix.n - pix.alpha > 3:
        pix = pymupdf.Pixmap(pymupdf.csRGB, pix)
    mode = "RGBA" if pix.alpha else "RGB"
    return Image.frombytes(mode, (pix.width, pix.height), pix.samples)


def orient(doc, page, xref, image):
    bbox = next(i["bbox"] for i in doc[page].get_image_info(xrefs=True) if i["xref"] == xref)
    clip = pymupdf.Rect(bbox) & doc[page].rect
    pix = doc[page].get_pixmap(clip=clip, dpi=72)
    ref = np.asarray(Image.frombytes("RGB", (pix.width, pix.height), pix.samples).convert("L"), dtype=float)
    full = pymupdf.Rect(bbox)

    def score(op):
        img = image.transpose(op).convert("RGBA")
        bg = Image.new("RGBA", img.size, (255, 255, 255, 255))
        bg.alpha_composite(img)
        # crop the part of the image that is on the page
        w, h = img.size
        box = ((clip.x0 - full.x0) / full.width * w, (clip.y0 - full.y0) / full.height * h,
               (clip.x1 - full.x0) / full.width * w, (clip.y1 - full.y0) / full.height * h)
        a = np.asarray(bg.crop(tuple(int(v) for v in box)).convert("L").resize((pix.width, pix.height)), dtype=float)
        return np.abs(a - ref).mean()

    return image.transpose(min(OPS, key=score))


def main():
    doc = pymupdf.open(RULEBOOK)
    for page, xref, name, max_width in ASSETS:
        image = orient(doc, page, xref, load(doc, xref))
        if max_width and image.width > max_width:
            image = image.resize((max_width, round(image.height * max_width / image.width)), Image.LANCZOS)
        path = OUT / name
        if name.endswith(".jpg"):
            image.convert("RGB").save(path, quality=80, optimize=True, progressive=True)
        else:
            image.save(path, optimize=True)
        print(name, image.size, f"{path.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
