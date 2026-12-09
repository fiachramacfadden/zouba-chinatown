"""Baked-GI comparison sheet: one row per view from tools/shots/gi_views.mjs, plus a reference photo.

  python3 tools/shots/gi_sheet.py out.jpg <shots dir> <view>[:<ref photo>[:<ref label>]] [...]

Tiles: live without probes | live with probes | probe light alone | path-traced photo mode | reference.
Reference photos are look-only (never committed): a centre crop to the tile's aspect is pasted.
The JPEG quality steps down until the file is under 600 KB.
"""
import os
import sys
from PIL import Image, ImageDraw
from _font import font

if len(sys.argv) < 4:
    sys.exit(__doc__)
out, d = sys.argv[1], sys.argv[2]
TW, TH, LAB = 400, 250, 26
cols = [('off', 'live, no baked GI'), ('gi', 'live + baked GI'), ('gionly', 'baked GI light only'), ('photo', 'path-traced (photo mode)')]
rows = [a.split(':') for a in sys.argv[3:]]
S = Image.new('RGB', (TW * 5, len(rows) * (TH + LAB)), (16, 16, 16))
dr = ImageDraw.Draw(S)
f = font(15)


def cover(im, w, h):
    im = im.convert('RGB')
    s = max(w / im.width, h / im.height)
    im = im.resize((max(w, round(im.width * s)), max(h, round(im.height * s))), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))


for r, row in enumerate(rows):
    v = row[0]
    y = r * (TH + LAB)
    for c, (k, label) in enumerate(cols):
        p = os.path.join(d, f'{v}_{k}.png')
        if os.path.exists(p):
            S.paste(cover(Image.open(p), TW, TH), (c * TW, y + LAB))
        dr.text((c * TW + 6, y + 4), f'{v}: {label}', fill=(242, 179, 61), font=f)
    if len(row) > 1 and os.path.exists(row[1]):
        S.paste(cover(Image.open(row[1]), TW, TH), (4 * TW, y + LAB))
        dr.text((4 * TW + 6, y + 4), 'reference: ' + (row[2] if len(row) > 2 else os.path.basename(row[1]))[:44], fill=(140, 200, 255), font=f)
q = 88
while True:
    S.save(out, quality=q, optimize=True)
    if os.path.getsize(out) < 600 * 1024 or q <= 50:
        break
    q -= 6
print(out, S.size, os.path.getsize(out) // 1024, 'KB', 'q', q)
