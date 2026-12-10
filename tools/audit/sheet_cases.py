#!/usr/bin/env python3
"""Contact sheet of the scene audit's worst cases (crops taken by scene_audit.mjs with ZB_SHOTS).

  python3 tools/audit/sheet_cases.py <audit.json> <out.jpg> [max cases]

Each tile: the crop, the category, the mesh responsible (its build step), the measure and the world position.
"""
import json
import sys
import textwrap

from PIL import Image, ImageDraw, ImageFont

rep = json.load(open(sys.argv[1]))
out = sys.argv[2]
N = int(sys.argv[3]) if len(sys.argv) > 3 else 30


def font(n):
    for f in ('/System/Library/Fonts/Helvetica.ttc', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'):
        try:
            return ImageFont.truetype(f, n)
        except OSError:
            pass
    return ImageFont.load_default()


F, FS = font(17), font(14)
cases = [c for c in rep.get('shots', []) if c.get('shot')]
# interleave the categories so the sheet shows the worst of each first
by = {}
for c in cases:
    by.setdefault(c['cat'], []).append(c)
order = []
while any(by.values()) and len(order) < N:
    for k in list(by):
        if by[k]:
            order.append(by[k].pop(0))
        if len(order) >= N:
            break


def measure(c):
    k = c['cat']
    if k == 'occluder':
        return f"{c.get('occluderSrc')} covers {round(c.get('covered', 0) * 100)}% of {c.get('front', '')[:38]}"
    if k == 'zfight':
        return f"{c.get('area')} m2 coplanar: {c.get('a', '')[:30]} / {c.get('b', '')[:30]}"
    if k == 'backface':
        return f"{c.get('kind', '')[:40]}: {c.get('what', '')[:40]}"
    if k == 'opencaster':
        return f"{'two-sided ' if c.get('double') else ''}open wall {c.get('openWallArea')} m2: {c.get('what', '')[:40]}"
    if k == 'floating':
        return f"{c.get('kind')} {'floats ' + str(c.get('gap')) if c.get('gap') else 'sunk ' + str(c.get('sunk'))} m: {c.get('what', '')[:40]}"
    if k == 'groundgap':
        return f"wall {c.get('worst')} m off the ground: {c.get('what', '')[:40]}"
    if k == 'flatfacade':
        return f"flat {c.get('area')} m2 wall{' (painted)' if c.get('painted') else ''}: {c.get('what', '')[:40]}"
    return c.get('what', '')[:60]


TW, TH = 480, 375
cols = 5
rows = (len(order) + cols - 1) // cols
sheet = Image.new('RGB', (cols * (TW + 8) + 8, 70 + rows * (TH + 92)), (20, 20, 22))
d = ImageDraw.Draw(sheet)
d.text((12, 16), f"Scene audit: worst {len(order)} cases ({rep.get('when', '')[:16]}), crops from the live game", font=font(26), fill=(240, 240, 235))
for i, c in enumerate(order):
    x = 8 + (i % cols) * (TW + 8)
    y = 64 + (i // cols) * (TH + 92)
    try:
        im = Image.open(c['shot']).convert('RGB').resize((TW, TH), Image.LANCZOS)
    except Exception:
        im = Image.new('RGB', (TW, TH), (60, 20, 20))
    sheet.paste(im, (x, y))
    d.rectangle([x, y, x + 150, y + 24], fill=(0, 0, 0))
    d.text((x + 6, y + 3), f"{i + 1}. {c['cat']}", font=F, fill=(255, 210, 120))
    lines = textwrap.wrap(measure(c), 62)[:2] + [f"at {c.get('at')}  site {c.get('site')}"]
    for j, l in enumerate(lines):
        d.text((x + 2, y + TH + 4 + j * 19), l, font=FS, fill=(225, 225, 220))
sheet.save(out, quality=84)
print('wrote', out, sheet.size, len(order), 'cases')
