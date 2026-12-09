#!/usr/bin/env python3
"""Tiles captured frames into one strip image (for looking at motion without opening every frame).
  python3 tools/people/motion_strip.py <set> <prefix> [--h 420] [--out name]   -> out/hero/<set>/<out or prefix>_strip.jpg"""
import glob, os, re, sys
from PIL import Image

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
a = sys.argv[1:]
s, prefix = a[0], a[1]
h = int(a[a.index('--h') + 1]) if '--h' in a else 420
name = a[a.index('--out') + 1] if '--out' in a else prefix
d = os.path.join(os.environ.get('ZB_OUT', os.path.join(REPO, 'out')), 'hero', s)
files = sorted(glob.glob(os.path.join(d, prefix + '*.png')), key=lambda f: [int(x) if x.isdigit() else x for x in re.split(r'(\d+)', f)])
ims = [Image.open(f).convert('RGB') for f in files]
ims = [i.resize((max(1, i.width * h // i.height), h), Image.LANCZOS) for i in ims]
o = Image.new('RGB', (sum(i.width for i in ims) + 4 * (len(ims) - 1), h), (20, 20, 22))
x = 0
for i in ims:
    o.paste(i, (x, 0))
    x += i.width + 4
out = os.path.join(d, name + '_strip.jpg')
o.save(out, quality=86)
print(out, o.size)
