"""Before / after sheet: one row per view, BEFORE on the left, AFTER on the right.

  python3 tools/shots/ab_sheet.py <before dir> <after dir> out.jpg [view ...]

Views are the .png names (without .png) found in the after dir, or the ones listed. If a dir
holds stats.json ({"<view>": {"calls": .., "tris": .., "p50": ..}}), the numbers go in the label.
Needs Pillow.
"""
import json
import os
import sys
from PIL import Image, ImageDraw
from _font import font

if len(sys.argv) < 4:
    sys.exit(__doc__)
before, after, out = sys.argv[1:4]
views = sys.argv[4:] or sorted(f[:-4] for f in os.listdir(after) if f.endswith('.png'))
W, H = 800, 467
f = font(22)


def stats(d):
    p = os.path.join(d, 'stats.json')
    return json.load(open(p)) if os.path.exists(p) else {}


sb, sa = stats(before), stats(after)
rows = [v for v in views if os.path.exists(f'{after}/{v}.png')]
if not rows:
    sys.exit('no views found in ' + after)
o = Image.new('RGB', (W * 2, H * len(rows)), (0, 0, 0))
d = ImageDraw.Draw(o)
for i, v in enumerate(rows):
    for j, (dirn, st) in enumerate(((before, sb), (after, sa))):
        p = f'{dirn}/{v}.png'
        if os.path.exists(p):
            o.paste(Image.open(p).convert('RGB').resize((W, H)), (j * W, i * H))
        s = st.get(v) or {}
        lab = f"{'BEFORE' if j == 0 else 'AFTER'}  {v}"
        if s:
            lab += f"  {s.get('calls')} calls  {s.get('tris', 0) / 1e6:.2f}M tris  p50 {s.get('p50')}ms"
        d.rectangle((j * W, i * H, j * W + W, i * H + 30), fill=(0, 0, 0))
        d.text((j * W + 8, i * H + 4), lab, fill=(255, 255, 255), font=f)
o.save(out, quality=84)
print(out, o.size)
