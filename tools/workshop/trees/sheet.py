#!/usr/bin/env python3
"""Review sheet for the hero trees: a grid of studio captures with captions, a numbers block and an
honest 'still differs' list (worst first). JPEG under 600 kB.

  python3 tools/workshop/trees/sheet.py <spec.json>

spec: {"out": "docs/trees/shots/hero/tree_bark.jpg", "title": "...", "cols": 2, "width": 1800,
       "score": "4/10 ...", "tiles": [{"img": "out/trees/angsana/bark40.png", "cap": "..."}],
       "numbers": ["..."], "differs": ["..."], "refs": ["..."]}
A tile's "img" may start with "refs:" for a look-only reference photo in the refs-lookonly worktree
($ZB_REFS, default /tmp/refs: git worktree add /tmp/refs origin/refs-lookonly); the photo is only
ever pasted into the sheet, never committed. "crop": [x0, y0, x1, y1] as fractions crops a tile.
The sheet's longer side is kept under 2000 px.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

spec = json.load(open(sys.argv[1]))
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
W = spec.get('width', 1800)
cols = spec.get('cols', 2)
pad = 14


def font(size, bold=False):
    for f in ['/usr/share/fonts/truetype/dejavu/DejaVuSans' + ('-Bold' if bold else '') + '.ttf',
              '/usr/share/fonts/dejavu/DejaVuSans' + ('-Bold' if bold else '') + '.ttf']:
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


F_T, F_C, F_B = font(30, True), font(17), font(18)


def wrap(text, f, width, draw):
    out, line = [], ''
    for w in text.split(' '):
        t = (line + ' ' + w).strip()
        if draw.textlength(t, font=f) > width and line:
            out.append(line)
            line = w
        else:
            line = t
    if line:
        out.append(line)
    return out


tiles = spec['tiles']
tw = (W - pad * (cols + 1)) // cols
dummy = ImageDraw.Draw(Image.new('RGB', (10, 10)))
rows = []
for i in range(0, len(tiles), cols):
    row = []
    for t in tiles[i:i + cols]:
        src = t['img']
        if src.startswith('refs:'):
            src = os.path.join(os.environ.get('ZB_REFS', '/tmp/refs'), src[5:])
        im = Image.open(src if os.path.isabs(src) else os.path.join(REPO, src)).convert('RGB')
        if t.get('crop'):
            x0, y0, x1, y1 = t['crop']
            im = im.crop((int(x0 * im.width), int(y0 * im.height), int(x1 * im.width), int(y1 * im.height)))
        span = t.get('span', 1)
        w = tw * span + pad * (span - 1)
        h = int(im.height * w / im.width)
        im = im.resize((w, h), Image.LANCZOS)
        cap = wrap(t.get('cap', ''), F_C, w, dummy)
        row.append((im, cap))
    rows.append(row)

blocks = []
for key, head in [('numbers', 'Numbers'), ('differs', 'Still differs (worst first)'), ('refs', 'References (links only, see docs/trees/REFS.md)')]:
    items = spec.get(key) or []
    if not items:
        continue
    lines = []
    for k, it in enumerate(items):
        pre = f'{k + 1}. ' if key == 'differs' else '- '
        ls = wrap(pre + it, F_B, W - 2 * pad, dummy)
        lines += ls
    blocks.append((head, lines))

score = spec.get('score')
score_lines = wrap('Score: ' + score, font(22, True), W - 2 * pad, dummy) if score else []
H = pad + 44 + 28 * len(score_lines)
for row in rows:
    H += max(im.height + 8 + 21 * len(cap) for im, cap in row) + pad
for head, lines in blocks:
    H += 30 + 23 * len(lines) + pad
sheet = Image.new('RGB', (W, H), (246, 245, 241))
d = ImageDraw.Draw(sheet)
d.text((pad, pad), spec['title'], font=F_T, fill=(20, 20, 20))
y = pad + 44
for l in score_lines:
    d.text((pad, y), l, font=font(22, True), fill=(150, 30, 20))
    y += 28
for row in rows:
    x = pad
    rh = 0
    for im, cap in row:
        sheet.paste(im, (x, y))
        cy = y + im.height + 6
        for l in cap:
            d.text((x, cy), l, font=F_C, fill=(40, 40, 40))
            cy += 21
        rh = max(rh, cy - y)
        x += im.width + pad
    y += rh + pad
for head, lines in blocks:
    d.text((pad, y), head, font=font(21, True), fill=(20, 20, 20))
    y += 30
    for l in lines:
        d.text((pad, y), l, font=F_B, fill=(30, 30, 30))
        y += 23
    y += pad

if max(sheet.size) >= 2000:
    k = 1999 / max(sheet.size)
    sheet = sheet.resize((int(sheet.width * k), int(sheet.height * k)), Image.LANCZOS)
out = os.path.join(REPO, spec['out'])
os.makedirs(os.path.dirname(out), exist_ok=True)
q = 88
while True:
    sheet.save(out, 'JPEG', quality=q, optimize=True, progressive=True)
    if os.path.getsize(out) < 600 * 1024 or q < 40:
        break
    q -= 6
    if q < 64 and max(sheet.size) > 1400:
        sheet = sheet.resize((int(sheet.width * 0.85), int(sheet.height * 0.85)), Image.LANCZOS)
print(out, os.path.getsize(out) // 1024, 'kB', 'q', q)
