#!/usr/bin/env python3
"""Review sheets for the Chinatown Food Street hero run (src/game/foodStreetHero.ts).

  FS_RENDERS=out/fs FS_REFS=/tmp/refs python3 tools/audit/foodstreet_sheet.py <cfg.json> <out.jpg>

cfg.json: {"title": str, "score": str, "rows": [[label, [[image, caption], ...]], ...],
           "numbers": [str, ...], "differs": [str, ...]}
An image is "render:<path under FS_RENDERS>" or "ref:<path under FS_REFS>[@x0,y0,x1,y1]" (crop box
in fractions of the photo). Reference photos are look-only: they appear inside the sheet as crops and
are never committed on their own. Output: JPEG with its longest side under 2000 px, quality chosen to stay < 600 kB.
"""
import json
import os
import sys
import textwrap

from PIL import Image, ImageDraw, ImageFont

W = 1920
PAD = 12
BG = (24, 24, 26)
FG = (235, 235, 230)
DIM = (170, 170, 165)


def font(size, bold=False):
    for f in (["DejaVuSans-Bold.ttf", "DejaVuSans.ttf"] if bold else ["DejaVuSans.ttf"]):
        for d in ("/usr/share/fonts/truetype/dejavu/", "/usr/share/fonts/dejavu/", ""):
            try:
                return ImageFont.truetype(d + f, size)
            except OSError:
                pass
    return ImageFont.load_default()


def load(spec):
    kind, rest = spec.split(":", 1)
    crop = None
    if "@" in rest:
        rest, box = rest.rsplit("@", 1)
        crop = [float(v) for v in box.split(",")]
    root = os.environ.get("FS_RENDERS" if kind == "render" else "FS_REFS", ".")
    im = Image.open(os.path.join(root, rest)).convert("RGB")
    if crop:
        w, h = im.size
        im = im.crop((int(crop[0] * w), int(crop[1] * h), int(crop[2] * w), int(crop[3] * h)))
    return im


def fit(im, w, h):
    s = min(w / im.width, h / im.height)
    return im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)


def main():
    cfg = json.load(open(sys.argv[1]))
    out = sys.argv[2]
    f_t, f_l, f_c, f_b = font(30, True), font(20, True), font(16), font(17)
    blocks = []
    for label, shots in cfg["rows"]:
        n = len(shots)
        cw = (W - PAD * (n + 1)) // n
        ch = int(cw * 0.625)
        ims = [(fit(load(s), cw, ch), c) for s, c in shots]
        h = 30 + max(i.height for i, _ in ims) + 26
        blocks.append((label, ims, cw, h))
    wrap = lambda t, n: textwrap.wrap(t, n) or [""]
    num_lines = [l for t in cfg.get("numbers", []) for l in wrap(t, 95)]
    dif_lines = [l for i, t in enumerate(cfg.get("differs", [])) for l in wrap(f"{i + 1}. {t}", 95)]
    text_h = 40 + 22 * max(len(num_lines), len(dif_lines))
    H = 70 + sum(b[3] for b in blocks) + text_h + PAD
    sheet = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(sheet)
    d.text((PAD, 14), cfg["title"], fill=FG, font=f_t)
    d.text((PAD, 50), cfg.get("score", ""), fill=(255, 200, 90), font=f_b)
    y = 80
    for label, ims, cw, h in blocks:
        d.text((PAD, y), label, fill=FG, font=f_l)
        x = PAD
        for im, cap in ims:
            sheet.paste(im, (x, y + 28))
            d.text((x, y + 30 + im.height), cap, fill=DIM, font=f_c)
            x += cw + PAD
        y += h
    half = (W - 3 * PAD) // 2
    d.text((PAD, y + 4), "Numbers", fill=FG, font=f_l)
    d.text((2 * PAD + half, y + 4), "Still differs from the photos (worst first)", fill=FG, font=f_l)
    for i, l in enumerate(num_lines):
        d.text((PAD, y + 34 + 22 * i), l, fill=DIM, font=f_c)
    for i, l in enumerate(dif_lines):
        d.text((2 * PAD + half, y + 34 + 22 * i), l, fill=DIM, font=f_c)
    # longest side under 2000 px
    if max(sheet.size) > 1990:
        k = 1990 / max(sheet.size)
        sheet = sheet.resize((int(sheet.width * k), int(sheet.height * k)), Image.LANCZOS)
    q = 90
    while True:
        sheet.save(out, "JPEG", quality=q, optimize=True)
        if os.path.getsize(out) < 600_000 or q <= 50:
            break
        q -= 6
    print(out, sheet.size, os.path.getsize(out) // 1024, "kB", "q", q)


if __name__ == "__main__":
    main()
