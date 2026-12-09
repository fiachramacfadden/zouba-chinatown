"""Joins captures side by side for a quick look: python3 tools/people/shots/clothes_strip.py <set> <out.jpg> a b c [--h 700]"""
import os, sys
from PIL import Image
a = sys.argv[1:]
h = int(a[a.index('--h') + 1]) if '--h' in a else 700
names = [x for x in a[2:] if not x.startswith('--') and not x.isdigit()]
root = os.path.join(os.environ.get('ZB_OUT', 'out'), 'hero', a[0])
ims = [Image.open(os.path.join(root, n + '.png')).convert('RGB') for n in names]
ims = [i.resize((int(i.width * h / i.height), h), Image.LANCZOS) for i in ims]
o = Image.new('RGB', (sum(i.width for i in ims), h))
x = 0
for i in ims:
    o.paste(i, (x, 0)); x += i.width
o.save(a[1], quality=88)
