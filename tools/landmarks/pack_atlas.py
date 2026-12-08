#!/usr/bin/env python3
# Encodes the raw atlases written by build_*.mjs: <dir>/<name>_rgb.raw + _nrm.raw -> <dest>/<name>_color.jpg, _normal.jpg (+ half-size _lo variants)
import sys, json
from PIL import Image
src, dest, name = sys.argv[1], sys.argv[2], sys.argv[3]
d = json.load(open(f'{src}/{name}_atlas.json'))
for kind, outn in (('rgb', 'color'), ('nrm', 'normal')):
    im = Image.frombytes('RGB', (d['w'], d['h']), open(f'{src}/{name}_{kind}.raw', 'rb').read())
    im.save(f'{dest}/{name}_{outn}.jpg', quality=90, subsampling=0)
    im.resize((d['w'] // 2, d['h'] // 2), Image.LANCZOS).save(f'{dest}/{name}_{outn}_lo.jpg', quality=88, subsampling=0)
    print(outn, im.size)
