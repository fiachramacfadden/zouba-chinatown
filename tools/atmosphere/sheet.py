"""Atmosphere sheets: per view, the game before (am-realism + am-heroground), the game with ?atmo=1, and the dated
reference photograph (look-only, from origin/refs-lookonly; never committed: it is only drawn into the JPEG),
with measured numbers, the score out of 10, the gap to 10 and the 'still differs' list, worst first.

  python3 tools/atmosphere/sheet.py <sheet.json> <out.jpg>

sheet.json: {"title", "refs": <refs root>, "before": <png prefix>, "after": <png prefix>,
             "beforeStats": <stats.json>, "afterStats": <stats.json>,
             "rows": [{"view", "ref", "refDate", "score", "differs": [...]}]}
Numbers per image: mean luma (0-255), luma of the bottom third (ground), p95 luma, mean saturation, and for the
game the draw calls and the atmosphere's instance counts. JPEG under 2000 px wide.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageStat

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "shots"))
from _font import font  # noqa: E402

W = 1960
COL = 470
H = 294


def fit(im, w, h):
    """centre-crop to the aspect, then resize (the photo is framed like the game, not stretched)"""
    iw, ih = im.size
    a = w / h
    if iw / ih > a:
        nw = int(ih * a)
        im = im.crop(((iw - nw) // 2, 0, (iw - nw) // 2 + nw, ih))
    else:
        nh = int(iw / a)
        im = im.crop((0, (ih - nh) // 2, iw, (ih - nh) // 2 + nh))
    return im.resize((w, h), Image.LANCZOS)


def numbers(im):
    g = im.convert("L")
    w, h = g.size
    ground = g.crop((0, h * 2 // 3, w, h))
    hist = g.histogram()
    tot = sum(hist)
    acc, p95 = 0, 255
    for i, c in enumerate(hist):
        acc += c
        if acc >= tot * 0.95:
            p95 = i
            break
    sat = ImageStat.Stat(im.convert("HSV").split()[1]).mean[0]
    return {"luma": round(ImageStat.Stat(g).mean[0]), "ground": round(ImageStat.Stat(ground).mean[0]), "p95": p95, "sat": round(sat)}


def main():
    cfg = json.load(open(sys.argv[1]))
    out = sys.argv[2]
    bs = json.load(open(cfg["beforeStats"])) if os.path.exists(cfg.get("beforeStats", "")) else {}
    as_ = json.load(open(cfg["afterStats"])) if os.path.exists(cfg.get("afterStats", "")) else {}
    rows = cfg["rows"]
    rowH = H + 26
    textW = W - 3 * COL - 40
    sheet = Image.new("RGB", (W, 70 + rowH * len(rows)), (24, 24, 26))
    d = ImageDraw.Draw(sheet)
    f1, f2, f3 = font(26), font(15), font(13)
    d.text((16, 14), cfg["title"], font=f1, fill=(240, 240, 240))
    for c, lab in enumerate(["game before (am-realism + am-heroground)", "game, ?atmo=1", "dated photograph (look-only)"]):
        d.text((16 + c * (COL + 8), 50), lab, font=f3, fill=(170, 170, 175))
    for r, row in enumerate(rows):
        y = 70 + r * rowH
        v = row["view"]
        ims = []
        for c, src in enumerate([f"{cfg['before']}_{v}.png", f"{cfg['after']}_{v}.png", os.path.join(os.environ.get("ATMO_REFS", cfg["refs"]), row["ref"])]):
            if os.path.exists(src):
                im = fit(Image.open(src).convert("RGB"), COL, H)
                sheet.paste(im, (16 + c * (COL + 8), y))
                ims.append(numbers(im))
            else:
                d.rectangle((16 + c * (COL + 8), y, 16 + c * (COL + 8) + COL, y + H), outline=(90, 90, 90))
                d.text((26 + c * (COL + 8), y + 10), "missing", font=f2, fill=(200, 80, 80))
                ims.append(None)
        x = 16 + 3 * (COL + 8) + 6
        d.text((x, y), f"{v}", font=f2, fill=(240, 240, 240))
        d.text((x, y + 20), f"ref {row['ref'][:44]}", font=f3, fill=(170, 170, 175))
        d.text((x, y + 36), f"   {row.get('refDate', '')}", font=f3, fill=(170, 170, 175))
        sc = row.get("score")
        d.text((x, y + 56), f"score {sc}/10   gap to 10: {10 - sc}", font=f2, fill=(255, 210, 120))
        lines = []
        for lab, n in zip(["before", "atmo", "photo"], ims):
            if n:
                lines.append(f"{lab:6s} luma {n['luma']:3d} ground {n['ground']:3d} p95 {n['p95']:3d} sat {n['sat']:3d}")
        b, a = bs.get(v, {}), as_.get(v, {})
        if b or a:
            lines.append(f"draw calls {b.get('calls', '?')} -> {a.get('calls', '?')}")
        at = (a.get("atmo") or {})
        if at.get("rain"):
            rr = at["rain"]
            lines.append(f"drops {rr.get('rain')} splash {rr.get('splash')} drips {rr.get('drip')} steam {at.get('steam')}")
        yy = y + 80
        for ln in lines:
            d.text((x, yy), ln, font=f3, fill=(200, 200, 205))
            yy += 16
        d.text((x, yy + 2), "still differs (worst first):", font=f3, fill=(240, 160, 140))
        yy += 18
        for i, t in enumerate(row.get("differs", [])):
            words, cur = t.split(), f"{i + 1}. "
            for wd in words:
                if d.textlength(cur + wd + " ", font=f3) > textW:
                    d.text((x, yy), cur, font=f3, fill=(220, 220, 220))
                    yy += 15
                    cur = "   "
                cur += wd + " "
            d.text((x, yy), cur, font=f3, fill=(220, 220, 220))
            yy += 15
            if yy > y + H + 20:
                break
    sheet.save(out, quality=84, optimize=True)
    print(out, sheet.size, os.path.getsize(out) // 1024, "KB")


if __name__ == "__main__":
    main()
