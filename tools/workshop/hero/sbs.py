#!/usr/bin/env python3
"""Quick side by side for working: render | reference crop, same height. Output goes to out/ (never committed).
   sbs.py <item> <shot> [--tag t] [--h 700]     (ZB_REFS = checkout of the look-only refs branch)"""
import json, os, sys
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)); repo = os.path.abspath(os.path.join(here, '..', '..', '..'))
a = sys.argv[1:]; item, shot = a[0], a[1]
opt = lambda n, d: a[a.index('--' + n) + 1] if '--' + n in a else d
tag = opt('tag', ''); Hh = int(opt('h', 700))
refs = json.load(open(os.path.join(here, 'refs.json')))
r = refs.get(item, {}).get(shot)
im = Image.open(os.path.join(repo, 'out', 'hero', item, shot + ('-' + tag if tag else '') + '.png')).convert('RGB')
ims = [im]
if r:
    ref = Image.open(os.path.join(os.environ.get('ZB_REFS', '/tmp/refs'), r['file'])).convert('RGB')
    if r.get('crop'): ref = ref.crop(tuple(r['crop']))
    ims.append(ref)
ims = [i.resize((round(i.width * Hh / i.height), Hh), Image.LANCZOS) for i in ims]
out = Image.new('RGB', (sum(i.width for i in ims) + 8 * (len(ims) - 1), Hh), (20, 20, 20))
x = 0
for i in ims: out.paste(i, (x, 0)); x += i.width + 8
p = os.path.join(repo, 'out', 'hero', item, 'sbs-' + shot + ('-' + tag if tag else '') + '.jpg')
out.save(p, quality=88); print(p)
