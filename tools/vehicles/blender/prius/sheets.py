"""Assemble the review sheets of the Blender Prius from renders.sh's output (and gameshot.mjs's screenshots).
   python3 sheets.py <rend dir> <refs dir> <game dir> <text.json> <out dir>
text.json: per sheet {"title", "sub", "numbers": [...], "differs": [...]} (written by hand after looking).
Uses tools/vehicles/hero/sheet.py for the layout; every sheet is a JPEG under 2000 px wide."""
import json, os, subprocess, sys
from PIL import Image

R, REFS, GAME, TXT, OUT = sys.argv[1:6]
HERE = os.path.dirname(os.path.abspath(__file__))
SHEET = os.path.join(HERE, '..', '..', 'hero', 'sheet.py')
text = json.load(open(TXT))
os.makedirs(OUT, exist_ok=True)
tmp = os.path.join(R, 'sheet_tmp'); os.makedirs(tmp, exist_ok=True)


def comp(photo, render, out):
    a = Image.open(photo).convert('RGBA'); b = Image.open(render)
    if b.size != a.size:
        b = b.resize(a.size)
    c = a.copy(); c.alpha_composite(b); c.convert('RGB').save(out, quality=94)
    return out


def sheet(key, tiles, cols, tw, th):
    t = text[key]
    spec = dict(out=os.path.join(OUT, key + '.jpg'), title=t['title'], sub=t['sub'], cols=cols, tileW=tw, tileH=th,
                tiles=tiles, numbers=t['numbers'], differs=t['differs'])
    p = os.path.join(tmp, key + '.json'); json.dump(spec, open(p, 'w'))
    subprocess.run([sys.executable, SHEET, p], check=True)
    im = Image.open(spec['out'])
    if max(im.size) > 1990:  # under 2000 px on both sides
        k = 1990 / max(im.size)
        im.convert('RGB').resize((int(im.width * k), int(im.height * k)), Image.LANCZOS).save(spec['out'], quality=88)


ph_f = os.path.join(REFS, 'set2/taxi_other/taxi_other_09.jpg'); ph_r = os.path.join(REFS, 'set2/taxi_ioniq/taxi_ioniq_09.jpg')
cf = comp(ph_f, os.path.join(R, 'photo_front.png'), os.path.join(tmp, 'comp_front.jpg'))
cr = comp(ph_r, os.path.join(R, 'photo_rear.png'), os.path.join(tmp, 'comp_rear.jpg'))
BF = [100, 300, 1100, 1000]; BR = [0, 220, 1900, 1080]
sheet('herocar_photo_pairs', [
    dict(img=ph_f, cap='photograph: Strides Taxi SHB5597G, 2025-08-12, CC BY-SA 4.0, LN9267 (maroon; shape only)', crop=BF),
    dict(img=cf, cap='Blender render through the solved camera, composited on the same photograph (its street reflected)', crop=BF),
    dict(img=ph_r, cap='photograph: ComfortDelGro SH9179S, 2024-05-03, CC BY 4.0, S5A-0043 (panning shot)', crop=BR),
    dict(img=cr, cap='Blender render through the solved camera, composited on the same photograph', crop=BR),
    dict(img=ph_f, cap='photograph, nose', crop=[250, 560, 830, 960]),
    dict(img=cf, cap='render, nose', crop=[250, 560, 830, 960]),
], 2, 960, 640)
sheet('herocar_studio', [dict(img=os.path.join(R, 'orbit_%d.png' % i), cap=c) for i, c in enumerate(
    ['front three-quarter', 'rear three-quarter (right side)', 'front', 'rear', 'side', 'from above'])], 3, 640, 360)
sheet('herocar_closeups', [dict(img=os.path.join(R, 'close_%s.png' % n), cap=n) for n in
                           ('headlamp', 'tail', 'door', 'wheel', 'mirror', 'grille')], 3, 640, 448)
sheet('herocar_reference', [dict(img=os.path.join(R, 'reference.png'), cap='Cycles, CPU, %s samples, denoised: the ceiling of this model with these materials' % text['herocar_reference'].get('spp', '384'))], 1, 1800, 1012)
g = [os.path.join(GAME, f) for f in ('beside.png', 'front_quarter.png', 'rear_quarter.png') if os.path.exists(os.path.join(GAME, f))]
if g:
    sheet('herocar_game', [dict(img=p, cap=os.path.basename(p)[:-4].replace('_', ' ') + ', in the game street (WebGL, software rendering on the build machine)') for p in g], 1 if len(g) == 1 else 2, 960, 600)
print('sheets written to', OUT)
