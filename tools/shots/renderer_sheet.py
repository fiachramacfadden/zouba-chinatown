"""Renderer comparison sheet, one per view: the WebGL frame before (the base build), the WebGL frame after
(temporal AA, lens), the WebGPU frame after, and the dated reference photo; under them, 200% crops of the
same edge region from each render (nearest-neighbour, so the aliasing is visible as it is on screen), the
measured numbers, the score and the 'still differs' list.

  python3 tools/shots/renderer_sheet.py <sheet.json> <out dir>

sheet.json:
  {"views": [{"n": "pagoda_midday_east", "title": "...", "photo": "set7/street/x.jpg", "photo_label": "...",
              "crop": [x, y, w, h],             # in the 1280 x 800 frame
              "score": {"before": 2.5, "webgl": 3, "webgpu": 2}, "differs": ["...", ...]}],
   "columns": [{"key": "before", "label": "...", "png": "dir/before_{n}.png", "stats": "dir/before_stats.json"}, ...]}
Photos are look-only and never committed: "photo" is a path inside the refs-lookonly checkout. With
ZB_REFS=<that checkout> the photo is drawn into the sheet (keep that sheet local); without it the column is a
placeholder naming the file, so the committed sheet points at the reference without containing it.
Needs Pillow.
"""
import json
import os
import sys
from PIL import Image, ImageDraw
from _font import font

if len(sys.argv) < 3:
    sys.exit(__doc__)
cfg = json.load(open(sys.argv[1]))
out_dir = sys.argv[2]
os.makedirs(out_dir, exist_ok=True)
COLW, COLH = 640, 400
PAD = 16
f_h = font(30)
f_l = font(20)
f_s = font(17)
cols = cfg["columns"]


def load_stats(path):
    if not path or not os.path.exists(path):
        return {}
    return {r["view"]: r for r in json.load(open(path))}


stats = {c["key"]: load_stats(c.get("stats")) for c in cols}


def fit(im, w, h):
    im = im.convert("RGB")
    s = min(w / im.width, h / im.height)
    im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)
    bg = Image.new("RGB", (w, h), (24, 24, 26))
    bg.paste(im, ((w - im.width) // 2, (h - im.height) // 2))
    return bg


def wrap(draw, text, fnt, width):
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if draw.textlength(t, font=fnt) > width and cur:
            lines.append(cur)
            cur = w
        else:
            cur = t
    if cur:
        lines.append(cur)
    return lines


for v in cfg["views"]:
    n = v["n"]
    ncol = len(cols) + 1
    W = PAD + ncol * (COLW + PAD)
    crop = v.get("crop")
    cw, ch = (crop[2] * 2, crop[3] * 2) if crop else (0, 0)
    ccols = len(cols)
    # crops are scaled to fit one column each
    cs = min(1.0, COLW / cw) if cw else 1
    crop_h = int(ch * cs) if crop else 0
    diffs = v.get("differs", [])
    tmp = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    diff_lines = []
    for i, d in enumerate(diffs):
        ls = wrap(tmp, f"{i + 1}. {d}", f_s, W - 2 * PAD)
        diff_lines += ls
    H = PAD + 44 + COLH + 34 + 96 + (crop_h + 40 if crop else 0) + 40 + 26 * len(diff_lines) + PAD
    sheet = Image.new("RGB", (W, H), (14, 14, 16))
    d = ImageDraw.Draw(sheet)
    d.text((PAD, PAD), v.get("title", n), font=f_h, fill=(240, 240, 240))
    y0 = PAD + 44
    for i, c in enumerate(cols + [{"key": "photo", "label": v.get("photo_label", "dated photo")}]):
        x = PAD + i * (COLW + PAD)
        refs = os.environ.get("ZB_REFS")
        if c["key"] == "photo":
            path = os.path.join(refs, v["photo"]) if refs and v.get("photo") else None
        else:
            path = c["png"].format(n=n)
        if c["key"] == "photo" and not path:
            d.rectangle([x, y0, x + COLW, y0 + COLH], fill=(40, 40, 44), outline=(90, 90, 90))
            d.text((x + 12, y0 + 10), "PHOTO (not embedded: look-only)", font=f_l, fill=(230, 230, 230))
            ty = y0 + 50
            for ln in wrap(d, f"refs-lookonly: {v.get('photo', '?')}", f_s, COLW - 24) + wrap(d, v.get("photo_label", ""), f_s, COLW - 24):
                d.text((x + 12, ty), ln, font=f_s, fill=(200, 200, 200))
                ty += 24
        elif path and os.path.exists(path):
            im = Image.open(path)
            sheet.paste(fit(im, COLW, COLH), (x, y0))
            if crop and c["key"] != "photo":
                # mark the crop region
                s = min(COLW / im.width, COLH / im.height)
                ox = x + (COLW - im.width * s) / 2
                oy = y0 + (COLH - im.height * s) / 2
                d.rectangle([ox + crop[0] * s, oy + crop[1] * s, ox + (crop[0] + crop[2]) * s, oy + (crop[1] + crop[3]) * s], outline=(255, 210, 0), width=2)
        else:
            d.rectangle([x, y0, x + COLW, y0 + COLH], outline=(90, 90, 90))
            d.text((x + 20, y0 + COLH // 2), "not captured", font=f_l, fill=(200, 80, 80))
        d.text((x, y0 + COLH + 6), c["label"], font=f_l, fill=(230, 230, 230))
        st = stats.get(c["key"], {}).get(n)
        sc = v.get("score", {}).get(c["key"])
        ty = y0 + COLH + 34
        if sc is not None:
            d.text((x, ty), f"score {sc}/10, gap to 10: {round(10 - sc, 1)}", font=f_l, fill=(255, 210, 0))
            ty += 26
        if st:
            line1 = f"{st.get('renderer')} {st.get('tier')} aa={st.get('aa')}: {st.get('fps')} fps, p50 {st.get('p50ms')} ms, p95 {st.get('p95ms')} ms"
            line2 = f"draw calls {st.get('calls')}, tris {round((st.get('tris') or 0) / 1e6, 2)} M, heap {st.get('heapMB')} MB, GPU proc {st.get('gpuMB')} MB"
            d.text((x, ty), line1, font=f_s, fill=(190, 190, 190))
            d.text((x, ty + 22), line2, font=f_s, fill=(190, 190, 190))
    y = y0 + COLH + 34 + 96
    if crop:
        d.text((PAD, y), "200% crops of the marked region (nearest neighbour): edges, thin lines, aliasing", font=f_l, fill=(230, 230, 230))
        y += 30
        for i, c in enumerate(cols):
            x = PAD + i * (COLW + PAD)
            path = c["png"].format(n=n)
            if not os.path.exists(path):
                continue
            im = Image.open(path).convert("RGB")
            sx, sy = im.width / 1280, im.height / 800
            box = (int(crop[0] * sx), int(crop[1] * sy), int((crop[0] + crop[2]) * sx), int((crop[1] + crop[3]) * sy))
            cr = im.crop(box).resize((cw, ch), Image.NEAREST)
            if cs < 1:
                cr = cr.resize((int(cw * cs), int(ch * cs)), Image.NEAREST)
            sheet.paste(cr, (x, y))
        y += crop_h + 10
    d.text((PAD, y), "Still differs from the photo (worst first):", font=f_l, fill=(255, 140, 120))
    y += 30
    for ln in diff_lines:
        d.text((PAD, y), ln, font=f_s, fill=(220, 220, 220))
        y += 26
    out = os.path.join(out_dir, f"sheet_{n}.jpg")
    sheet.save(out, quality=88)
    print(out)
