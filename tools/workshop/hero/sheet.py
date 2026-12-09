#!/usr/bin/env python3
"""Review sheet for a hero-food item: renders beside the dated reference crops at the same framing,
then the numbers and the 'still differs from the photograph' list, worst first. No side passes
2000 px: a long sheet is cut into pages (<sheet>.jpg, <sheet>_2.jpg).
   ZB_REFS=<checkout of the look-only refs branch> python3 tools/workshop/hero/sheet.py <sheet>
Layout comes from tools/workshop/hero/sheets/<sheet>.json. Output: docs/food/shots/hero/<sheet>.jpg
(JPEG under 600 kB). The photographs are look-only: only crops inside the sheet are committed."""
import json, os, re, sys, textwrap
from PIL import Image, ImageDraw, ImageFont
here = os.path.dirname(os.path.abspath(__file__)); repo = os.path.abspath(os.path.join(here, '..', '..', '..'))
name = sys.argv[1]
cfg = json.load(open(os.path.join(here, 'sheets', name + '.json')))
REFS = os.environ.get('ZB_REFS', '/tmp/refs')
W = cfg.get('width', 2000); pad = 14
def font(sz, bold=False):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else ''), '/usr/share/fonts/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else '')]:
        if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default()
F, FB, FT = font(19), font(21, True), font(30, True)
stats = {}
for d in os.listdir(os.path.join(repo, 'out', 'hero')) if os.path.isdir(os.path.join(repo, 'out', 'hero')) else []:
    f = os.path.join(repo, 'out', 'hero', d, 'stats.json')
    if os.path.exists(f): stats[d] = json.load(open(f))
def quote(t):
    def look(m):
        v = stats
        for k in m.group(1).split('/'):
            v = v.get(k, '?') if isinstance(v, dict) else '?'
        return '{:,}'.format(v) if isinstance(v, int) else str(v)
    return re.sub(r'\{([\w./\-]+)\}', look, t)
def cell(c, w):
    if 'img' in c:
        im = Image.open(os.path.join(repo, 'out', 'hero', c['img'])).convert('RGB')
    else:
        im = Image.open(os.path.join(REFS, c['ref'])).convert('RGB')
    if c.get('crop'): im = im.crop(tuple(c['crop']))
    return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
blocks = []  # (kind, payload)
blocks.append(('title', cfg['title']))
for row in cfg['rows']:
    n = len(row['cells']); w = (W - pad * (n + 1)) // n
    ims = [cell(c, w) for c in row['cells']]
    h = row.get('h') or max(i.height for i in ims)
    ims = [i if i.height <= h else i.crop((0, (i.height - h) // 2, i.width, (i.height - h) // 2 + h)) for i in ims]
    blocks.append(('row', (row['label'], ims, [quote(c.get('cap', '')) for c in row['cells']], w, h)))
for key, head in (('numbers', 'Numbers'), ('differs', 'Still differs from the photograph, worst first'), ('notes', 'Notes')):
    if cfg.get(key): blocks.append(('list', (head, [quote(t) for t in cfg[key]], key == 'differs')))
def wrap(t, width_px, f=F):
    return textwrap.wrap(t, max(20, int(width_px / (f.size * (0.62 if f is FB else 0.53)))))
# measure
y = pad; plan = []
for kind, p in blocks:
    if kind == 'title': plan.append((y, kind, p)); y += 46
    elif kind == 'row':
        lab = wrap(p[0], W - 2 * pad, FB); plan.append((y, kind, p)); y += len(lab) * 27 + 6 + p[4]
        y += max(len(wrap(c, p[3])) for c in p[2]) * 24 + 16
    else:
        plan.append((y, kind, p)); y += 34
        for i, t in enumerate(p[1]): y += len(wrap(('%d. ' % (i + 1) if p[2] else '- ') + t, W - 2 * pad - 10)) * 24 + 4
        y += 12
sheet = Image.new('RGB', (W, y + pad), (247, 246, 243)); d = ImageDraw.Draw(sheet)
for y, kind, p in plan:
    if kind == 'title': d.text((pad, y), p, fill=(20, 20, 20), font=FT)
    elif kind == 'row':
        for l in wrap(p[0], W - 2 * pad, FB): d.text((pad, y), l, fill=(30, 30, 30), font=FB); y += 27
        y += 6; x = pad
        for im, cap in zip(p[1], p[2]):
            sheet.paste(im, (x, y)); yy = y + p[4] + 4
            for l in wrap(cap, p[3]): d.text((x, yy), l, fill=(70, 70, 70), font=F); yy += 24
            x += p[3] + pad
    else:
        d.text((pad, y), p[0], fill=(150, 40, 30) if p[2] else (30, 30, 30), font=FB); y += 34
        for i, t in enumerate(p[1]):
            for l in wrap(('%d. ' % (i + 1) if p[2] else '- ') + t, W - 2 * pad - 10): d.text((pad + 6, y), l, fill=(40, 40, 40), font=F); y += 24
            y += 4
# No side of a sheet may pass 2000 px: a long sheet is cut between blocks into pages
# (<name>.jpg, <name>_2.jpg, ...), each saved under 600 kB.
MAXH = 2000
starts = [p0[0] for p0 in plan] + [sheet.height]
cuts = [0]
for i in range(1, len(starts)):
    if starts[i] - cuts[-1] > MAXH - pad and starts[i - 1] > cuts[-1]: cuts.append(starts[i - 1] - pad // 2)
cuts.append(sheet.height)
base = os.path.join(repo, 'docs', 'food', 'shots', 'hero'); os.makedirs(base, exist_ok=True)
for n in range(2, 9):
    old = os.path.join(base, '%s_%d.jpg' % (name, n))
    if os.path.exists(old) and n > len(cuts) - 1: os.remove(old)
for n in range(len(cuts) - 1):
    page = sheet.crop((0, cuts[n], sheet.width, cuts[n + 1]))
    if page.height > MAXH: page = page.resize((page.width * MAXH // page.height, MAXH), Image.LANCZOS)
    out = os.path.join(base, name + ('' if n == 0 else '_%d' % (n + 1)) + '.jpg')
    q = 90
    while True:
        page.save(out, quality=q, optimize=True, progressive=True)
        if os.path.getsize(out) < 590000 or q <= 40: break
        q -= 4
        if q < 62 and page.width > 1500: page = page.resize((page.width * 9 // 10, page.height * 9 // 10), Image.LANCZOS)
    print(out, os.path.getsize(out) // 1000, 'kB', 'q', q, page.size)
