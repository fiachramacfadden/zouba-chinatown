"""Before / after / photo sheets for the scanned-material switch.

usage: python3 -I tools/scanmat/sheet.py <before prefix> <after prefix> <refs-lookonly checkout> <notes.json> <out dir>
  shots are <prefix>_<view>.png (tools/audit/capture.mjs from am-hyperaudit, or any capture with the same naming);
  notes.json: {"<view>": {"title", "photo", "photo_date", "score_before", "score_after", "differs": [..], "changed": [..]}}
Writes <out dir>/<view>.jpg (one row per view, under 2000 px wide) and <out dir>/overview.jpg.
Photos are look-only: they appear only inside these sheets, never committed as files.
"""
import json, os, sys, textwrap
from PIL import Image, ImageDraw, ImageFont

before, after, refs, notes_f, out = sys.argv[1:6]
notes = json.load(open(notes_f))
os.makedirs(out, exist_ok=True)
CW, CH, TW = 540, 338, 360


def font(sz):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/dejavu/DejaVuSans.ttf'):
        if os.path.exists(f):
            return ImageFont.truetype(f, sz)
    return ImageFont.load_default()


F, FB, FS = font(15), font(19), font(13)


def cell(path):
    im = Image.new('RGB', (CW, CH), (40, 40, 40))
    if path and os.path.exists(path):
        s = Image.open(path).convert('RGB')
        r = max(CW / s.width, CH / s.height)
        s = s.resize((round(s.width * r), round(s.height * r)), Image.LANCZOS)
        x, y = (s.width - CW) // 2, (s.height - CH) // 2
        im.paste(s.crop((x, y, x + CW, y + CH)))
    return im


def row(view, n):
    W = CW * 3 + TW
    im = Image.new('RGB', (W, CH + 34), 'white')
    d = ImageDraw.Draw(im)
    for i, (lab, p) in enumerate([('before (am-integrate4)', f'{before}_{view}.png'), ('after ?scanMat=1', f'{after}_{view}.png'),
                                  (f"photo {n['photo_date']}", os.path.join(refs, n['photo']))]):
        im.paste(cell(p), (i * CW, 30))
        d.text((i * CW + 6, 7), lab, fill='black', font=F)
    x = CW * 3 + 12
    d.text((x, 6), n['title'], fill='black', font=FB)
    y = 34
    d.text((x, y), f"score {n['score_before']} -> {n['score_after']} / 10, gap to 10: {10 - n['score_after']}", fill=(150, 0, 0), font=F)
    y += 24
    for head, items in (('changed', n.get('changed', [])), ('still differs (worst first)', n['differs'])):
        d.text((x, y), head + ':', fill='black', font=F)
        y += 20
        for it in items:
            for k, line in enumerate(textwrap.wrap(it, 46)):
                d.text((x + (0 if k == 0 else 12), y), ('- ' if k == 0 else '') + line, fill=(30, 30, 30), font=FS)
                y += 16
        y += 6
    d.text((x, CH + 14), os.path.basename(n['photo'])[:52], fill=(90, 90, 90), font=FS)
    return im


rows = []
for view, n in notes.items():
    if view.startswith('_'):
        continue
    r = row(view, n)
    r.save(os.path.join(out, f'{view}.jpg'), quality=85)
    rows.append(r)
ov = Image.new('RGB', (rows[0].width, sum(r.height for r in rows)), 'white')
y = 0
for r in rows:
    ov.paste(r, (0, y))
    y += r.height
s = min(1, 1990 / ov.width)
ov.resize((round(ov.width * s), round(ov.height * s)), Image.LANCZOS).save(os.path.join(out, 'overview.jpg'), quality=82)
print('sheets', len(rows), ov.size)
