#!/usr/bin/env python3
"""contact.py out.jpg a b c d: four captures of the hero shophouse on one page, for a quick look."""
import sys
from PIL import Image, ImageDraw
d = 'out/workshop/heroShophouse/'
names = sys.argv[2:]
ims = [Image.open(d + (n if n.endswith('.png') else 'after-lod0-' + n + '.png')).convert('RGB').resize((960, 600)) for n in names]
cols = 2
sh = Image.new('RGB', (960 * cols, 600 * ((len(ims) + 1) // cols)))
for i, im in enumerate(ims):
    sh.paste(im, ((i % cols) * 960, (i // cols) * 600))
    ImageDraw.Draw(sh).text(((i % cols) * 960 + 8, (i // cols) * 600 + 6), names[i], fill=(255, 255, 0))
sh.save(sys.argv[1], quality=88)
