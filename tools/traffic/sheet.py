#!/usr/bin/env python3
"""Traffic sheet: game frame beside the dated reference photo at the same framing, with the counts
from both, the numbers, and the 'still differs' list worst first.

    python3 tools/traffic/sheet.py spec.json out.jpg

spec.json: {"title", "game": png, "before": png (optional), "photo": jpg, "photoCrop": [l,t,r,b] (fractions),
"photoLabel", "gameLabel", "numbers": [lines], "differs": [lines], "score": "1 -> 2 / 10"}
Photos are look-only: they appear inside the sheet, never committed on their own.
"""
import json, sys, textwrap
from PIL import Image, ImageDraw, ImageFont

spec = json.load(open(sys.argv[1]))
out = sys.argv[2]
W = 1960
F = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
FB = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
f_t, f_h, f_s = ImageFont.truetype(FB, 26), ImageFont.truetype(FB, 18), ImageFont.truetype(F, 15)

def fit(path, w, h, crop=None):
    im = Image.open(path).convert('RGB')
    if crop:
        l, t, r, b = crop
        im = im.crop((int(l * im.width), int(t * im.height), int(r * im.width), int(b * im.height)))
    # cover the box at its aspect, centred
    s = max(w / im.width, h / im.height)
    im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)
    x0, y0 = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((x0, y0, x0 + w, y0 + h))

panels = [('game', spec['gameLabel'])]
if spec.get('before'):
    panels.insert(0, ('before', spec.get('beforeLabel', 'before (default build)')))
for k in spec.get('extra', []):
    panels.append((k['key'], k['label']))
    spec[k['key']] = k['path']
if spec.get('photo'):
    panels.append(('photo', spec['photoLabel']))
n = len(panels)
pw = (W - 20 * (n + 1)) // n
ph = int(pw * spec.get('aspect', 0.625))

def wrap(lines, width):
    outl = []
    for l in lines:
        outl += textwrap.wrap(l, width) or ['']
    return outl

nums = wrap(spec.get('numbers', []), 92)
dif = wrap(spec.get('differs', []), 92)
H = 70 + 30 + ph + 30 + max(len(nums), len(dif)) * 21 + 60
img = Image.new('RGB', (W, H), (20, 21, 24))
d = ImageDraw.Draw(img)
d.text((20, 18), spec['title'], font=f_t, fill=(240, 240, 240))
d.text((W - 20 - d.textlength(spec.get('score', ''), font=f_t), 18), spec.get('score', ''), font=f_t, fill=(255, 200, 90))
x = 20
for key, label in panels:
    src = spec[key]
    im = fit(src, pw, ph, spec.get('photoCrop') if key == 'photo' else None)
    img.paste(im, (x, 100))
    d.text((x, 74), label, font=f_h, fill=(210, 210, 210))
    x += pw + 20
y = 100 + ph + 24
d.text((20, y), 'Numbers', font=f_h, fill=(140, 200, 255))
d.text((W // 2 + 10, y), 'Still differs (worst first)', font=f_h, fill=(255, 140, 120))
y += 28
for i, l in enumerate(nums):
    d.text((20, y + i * 21), l, font=f_s, fill=(225, 225, 225))
for i, l in enumerate(dif):
    d.text((W // 2 + 10, y + i * 21), l, font=f_s, fill=(225, 225, 225))
img.save(out, quality=82, optimize=True)
print(out, img.size)
