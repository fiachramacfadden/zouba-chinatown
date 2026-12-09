#!/usr/bin/env python3
"""Review sheets of the hero shophouse, one JPEG under 600 kB and 2000 px a side each, into docs/facades/shots/hero/.

  node tools/workshop/capture.mjs heroShophouse ...   (the shots listed in hero_sheets.json)
  python3 tools/facades/herosheets.py [sheet ...]

Reads the captures in $ZB_OUT/workshop/heroShophouse/ and tools/facades/hero_sheets.json (what goes on each
sheet, its numbers and its "still differs" list). With ZB_REFS=<checkout of refs-lookonly> it also writes
the versions that show the photograph beside or under the render into $ZB_OUT/facades/ (never committed:
photographs are look-only)."""
import io, json, math, os, re, sys, textwrap
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
OUT = os.environ.get('ZB_OUT', os.path.join(REPO, 'out'))
CAP = os.path.join(OUT, 'workshop', 'heroShophouse')
DST = os.path.join(REPO, 'docs', 'facades', 'shots', 'hero')
REFS = os.environ.get('ZB_REFS')
CFG = json.load(open(os.path.join(HERE, 'hero_sheets.json')))
STATS = json.load(open(os.path.join(CAP, 'stats.json'))) if os.path.exists(os.path.join(CAP, 'stats.json')) else {}
PHOTO = 'set4/shop_signs/shop_signs_07.jpg'

def font(size, bold=False):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else ''), '/System/Library/Fonts/Helvetica.ttc', 'C:/Windows/Fonts/arial.ttf']:
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()

W, PAD, BG, FG, DIM, HI = 2400, 12, (24, 25, 27), (236, 236, 232), (165, 167, 165), (255, 214, 120)
F, FB, FS = font(21), font(30, True), font(18)

def quote(t):
    def look(m):
        v = STATS
        for k in m.group(1).split('.'):
            v = v.get(k, '?') if isinstance(v, dict) else '?'
        return f'{v:,}' if isinstance(v, int) else str(v)
    return re.sub(r'\{([\w.\-:]+)\}', look, t)

def load(name):
    p = name if os.path.isabs(name) else os.path.join(CAP, name if name.endswith(('.png', '.jpg')) else 'after-lod0-' + name + '.png')
    if not os.path.exists(p):
        im = Image.new('RGB', (1600, 1000), (60, 40, 40))
        ImageDraw.Draw(im).text((30, 30), 'missing: ' + name, font=FB, fill=FG)
        return im
    return Image.open(p).convert('RGB')

# ---- the photograph's camera, in the unit's frame (tools/workshop/objects/heroShophouse.json, shot "photo")
CAM = dict(pos=np.array([-6.36, 1.6, 5.99]), target=np.array([0.79, 5.6, 0.26]), up=np.array([-0.172, 0.895, 0.411]), fov=28.1)
def project(p, w, h):
    f = CAM['target'] - CAM['pos']; f /= np.linalg.norm(f)
    r = np.cross(f, CAM['up']); r /= np.linalg.norm(r)
    u = np.cross(r, f)
    d = np.asarray(p, float) - CAM['pos']
    z = d @ f
    k = (h / 2) / math.tan(math.radians(CAM['fov'] / 2))
    return (w / 2 + (d @ r) / z * k, h / 2 - (d @ u) / z * k)

def massing_overlay(im):
    """measured points (crosses) and where the model has them (circles) on the render from the photo's camera"""
    pts = json.load(open(os.path.join(HERE, 'pagoda71_points.json')))
    im = im.copy(); d = ImageDraw.Draw(im); w, h = im.size
    res = []
    for p in pts:
        if 'not built' in p['note'] or 'sight line' in p['note']:
            continue
        m = project([p['measured'][0], p['measured'][1], p['out']], w, h)
        b = project([p['built'][0], p['built'][1], p['out']], w, h)
        res.append(math.hypot(m[0] - b[0], m[1] - b[1]))
        d.line([m, b], fill=(255, 60, 60), width=2)
        d.line([(m[0] - 6, m[1]), (m[0] + 6, m[1])], fill=(255, 235, 0), width=2); d.line([(m[0], m[1] - 6), (m[0], m[1] + 6)], fill=(255, 235, 0), width=2)
        d.ellipse([b[0] - 4, b[1] - 4, b[0] + 4, b[1] + 4], outline=(0, 255, 255), width=2)
    res.sort()
    STATS['overlay'] = dict(points=len(res), median=round(res[len(res) // 2], 1), p90=round(res[int(len(res) * 0.9)], 1), worst=round(res[-1], 1), width=w)
    return im

def photo(crop=None):
    if not REFS:
        return None
    im = Image.open(os.path.join(REFS, PHOTO)).convert('RGB')
    return im.crop(crop) if crop else im

def panel(it, w, refs):
    name = it['img']
    if name == 'photo+points':
        im = massing_overlay(load('photo'))
    elif name == 'photo+blend':
        r = load('photo'); ph = photo()
        if ph is None: return None
        im = Image.blend(ph.resize(r.size, Image.LANCZOS), r, 0.5)
    elif name.startswith('ref:'):
        if not refs or not REFS: return None
        im = photo(tuple(it['crop']))
    else:
        im = load(name)
        if 'crop' in it:
            x0, y0, x1, y1 = it['crop']; im = im.crop((int(x0 * im.width), int(y0 * im.height), int(x1 * im.width), int(y1 * im.height)))
    return im.resize((w, int(w * im.height / im.width)), Image.LANCZOS)

def build(name, refs=False):
    s = CFG[name]
    blocks = []
    for row in s['rows']:
        items = [it for it in row if refs or not (it['img'].startswith('ref:') or it['img'] == 'photo+blend')]
        if not items: continue
        w = (W - PAD * (len(items) + 1)) // len(items)
        ims = [panel(it, w, refs) for it in items]
        pairs = [(im, it) for im, it in zip(ims, items) if im is not None]
        if not pairs: continue
        hmax = min(max(im.height for im, _ in pairs), int(w * 1.0))
        blocks.append([(im.crop((0, 0, im.width, min(im.height, hmax))), it, w) for im, it in pairs])
    # text
    def wrap(lines, width, bullet):
        out = []
        for i, l in enumerate(lines):
            l = quote(l)
            ww = textwrap.wrap(l, width)
            out += [(f'{i + 1}. ' if bullet == 'n' else '- ') + ww[0]] + ['   ' + x for x in ww[1:]]
        return out
    numbers = wrap(s.get('numbers', []), 104, '-')
    differs = wrap(s.get('differs', []), 104, 'n')
    lh = 26
    th = max(len(numbers), len(differs)) * lh + 70
    H = 70 + sum(max(im.height for im, _, _ in b) + 34 + PAD for b in blocks) + th + PAD
    sh = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(sh)
    d.text((PAD, 16), quote(s['title']), font=FB, fill=FG)
    y = 70
    for b in blocks:
        x = PAD
        rowh = max(im.height for im, _, _ in b)
        for im, it, w in b:
            sh.paste(im, (x, y))
            d.text((x + 2, y + rowh + 6), quote(it.get('cap', it['img'])), font=FS, fill=HI if it['img'].startswith('ref:') else DIM)
            x += w + PAD
        y += rowh + 34 + PAD
    d.text((PAD, y), 'Numbers', font=F, fill=HI); d.text((W // 2 + PAD, y), 'Still differs, worst first', font=F, fill=HI)
    for i, l in enumerate(numbers): d.text((PAD, y + 34 + i * lh), l, font=FS, fill=FG)
    for i, l in enumerate(differs): d.text((W // 2 + PAD, y + 34 + i * lh), l, font=FS, fill=FG)
    if refs:
        os.makedirs(os.path.join(OUT, 'facades'), exist_ok=True)
        dst = os.path.join(OUT, 'facades', name + '_with_photo.jpg'); limit = 1500_000
    else:
        os.makedirs(DST, exist_ok=True)
        dst = os.path.join(DST, name + '.jpg'); limit = 595_000
    img, q = sh, 88
    # no side over 2000 px
    if max(img.size) > 1990:
        k = 1990 / max(img.size)
        img = img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)
    while True:
        buf = io.BytesIO(); img.save(buf, 'JPEG', quality=q, optimize=True)
        if buf.tell() <= limit: break
        if q > 62: q -= 6
        else: img = img.resize((int(img.width * 0.9), int(img.height * 0.9)), Image.LANCZOS); q = 80
    open(dst, 'wb').write(buf.getvalue())
    print(f'{os.path.relpath(dst, REPO)}: {img.width}x{img.height}, q{q}, {buf.tell() // 1024} kB')

if __name__ == '__main__':
    massing_overlay(load('photo'))  # fills STATS['overlay'] for every sheet
    for n in (sys.argv[1:] or list(CFG)):
        build(n)
        if REFS: build(n, True)
