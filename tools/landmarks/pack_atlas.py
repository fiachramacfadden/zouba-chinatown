#!/usr/bin/env python3
# Encodes the raw atlases written by build_*.mjs: <dir>/<name>_rgb.raw + _nrm.raw -> <dest>/<name>_color.jpg, _normal.jpg (+ half-size _lo variants)
import sys, json
from PIL import Image
src, dest, name = sys.argv[1], sys.argv[2], sys.argv[3]
d = json.load(open(f'{src}/{name}_atlas.json'))
from PIL import ImageEnhance
for kind, outn in (('rgb', 'color'), ('nrm', 'normal')):
    im = Image.frombytes('RGB', (d['w'], d['h']), open(f'{src}/{name}_{kind}.raw', 'rb').read())
    if kind == 'rgb':  # enamel that has seen the sun: a little less saturated, lifted mid-tones (the references are pastel)
        im = ImageEnhance.Color(im).enhance(0.86).point(lambda v: int(255 * ((v / 255) ** 0.9) * 0.97 + 6))
    if kind == 'nrm' and d['w'] > 2048:  # relief needs half the colour resolution
        im = im.resize((d['w'] // 2, d['h'] // 2), Image.LANCZOS)
    im.save(f'{dest}/{name}_{outn}.jpg', quality=90, subsampling=0)
    im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(f'{dest}/{name}_{outn}_lo.jpg', quality=88, subsampling=0)
    print(outn, im.size)
