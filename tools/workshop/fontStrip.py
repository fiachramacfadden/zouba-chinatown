#!/usr/bin/env python3
"""Comparison strip of openly licensed typefaces for the street-name plates (docs/objects/REFS.md,
object 3): five street names in each candidate at the same cap height and letter-spacing, white on
the plate green.

  python3 tools/workshop/fontStrip.py [out.png]

Downloads the candidates from github.com/google/fonts into $ZB_OUT/workshop/fonts/ (not committed;
all are SIL Open Font Licence 1.1) and writes $ZB_OUT/workshop/streetSign/fontstrip.png. Needs Pillow."""
import os, sys, urllib.parse, urllib.request
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(os.environ.get('ZB_OUT', os.path.join(REPO, 'out')), 'workshop')
BASE = 'https://raw.githubusercontent.com/google/fonts/main/ofl/'
# (label, path under ofl/, variable-font axis values or None, chosen)
FONTS = [
    ('Rosario Medium  (CHOSEN)', 'rosario/Rosario[wght].ttf', [500], True),
    ('Asap Condensed Medium', 'asapcondensed/AsapCondensed-Medium.ttf', None, False),
    ('Barlow Semi Condensed Medium', 'barlowsemicondensed/BarlowSemiCondensed-Medium.ttf', None, False),
    ('Fira Sans Condensed Medium', 'firasanscondensed/FiraSansCondensed-Medium.ttf', None, False),
    ('PT Sans Narrow', 'ptsansnarrow/PT_Sans-Narrow-Web-Regular.ttf', None, False),
    ('Encode Sans Condensed Medium', 'encodesanscondensed/EncodeSansCondensed-Medium.ttf', None, False),
    ('Saira Semi Condensed Medium', 'sairasemicondensed/SairaSemiCondensed-Medium.ttf', None, False),
    ('IBM Plex Sans Condensed Medium', 'ibmplexsanscondensed/IBMPlexSansCondensed-Medium.ttf', None, False),
    ('Carrois Gothic', 'carroisgothic/CarroisGothic-Regular.ttf', None, False),
    ('Gudea', 'gudea/Gudea-Regular.ttf', None, False),
]
WORDS = ['Pagoda St', 'China St', 'Church St', 'Pickering St', 'Cross St']
CAP, TRACK, W, LABEL, ROW = 46, 0.12, 2376, 380, 84

def get(rel):
    d = os.path.join(OUT, 'fonts')
    os.makedirs(d, exist_ok=True)
    p = os.path.join(d, os.path.basename(rel))
    if not os.path.exists(p):
        urllib.request.urlretrieve(BASE + urllib.parse.quote(rel), p)
    return p

def face(path, axes, px):
    f = ImageFont.truetype(path, px)
    if axes:
        f.set_variation_by_axes(axes)
    return f

def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(OUT, 'streetSign', 'fontstrip.png')
    lab = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 20) if os.path.exists('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf') else ImageFont.load_default()
    im = Image.new('RGB', (W, ROW * len(FONTS) + 12), (15, 122, 90))
    g = ImageDraw.Draw(im)
    for i, (name, rel, axes, chosen) in enumerate(FONTS):
        path = get(rel)
        # em size that gives the same cap height in every face (height of a flat capital H)
        probe = face(path, axes, 1000)
        b = probe.getbbox('H', anchor='ls')
        px = round(CAP * 1000 / -b[1])
        f = face(path, axes, px)
        y = i * ROW + ROW - 20
        if chosen:
            g.rectangle([0, i * ROW + 4, W - 1, (i + 1) * ROW + 6], fill=(10, 104, 78), outline=(241, 243, 236))
        g.text((14, y - CAP // 2 - 12), name, font=lab, fill=(225, 238, 230))
        x = LABEL
        for w in WORDS:
            for ch in w:
                g.text((x, y), ch, font=f, fill=(241, 243, 236), anchor='ls')
                x += f.getlength(ch) + TRACK * px
            x += 46
    os.makedirs(os.path.dirname(out), exist_ok=True)
    im.save(out)
    print(os.path.relpath(out, REPO), im.size)

main()
