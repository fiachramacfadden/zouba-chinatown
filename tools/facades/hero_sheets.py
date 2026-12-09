#!/usr/bin/env python3
"""Review sheets of the hero shophouse, one JPEG under 600 kB each, into docs/facades/shots/hero/.

  ZB_REFS=<checkout of the look-only reference branch> python3 tools/facades/hero_sheets.py [sheet ...]

Reads tools/facades/hero_sheets.json (what goes on each sheet) and the captures in
out/workshop/heroShophouse/ (tools/workshop/capture.mjs heroShophouse ...). A cell is one of
  {"img": "<capture name>", "cap": "...", "crop": [x0, y0, x1, y1] (fractions, optional)}
  {"ref": "<key in refs>", "crop": [x0, y0, x1, y1] (pixels of the photograph), "cap": "..."}
  {"overlay": {"img": ..., "ref": ...}, "cap": "..."}   the render laid half-and-half over the photograph
  {"edges": {"img": ..., "ref": ...}, "cap": "..."}     the render's edges drawn on the photograph
Captions and number lines may quote stats.json: {after-lod0.hero.tris}.
A reference cell needs ZB_REFS; without it the cell says so. The photograph credit is printed on the sheet.
Needs Pillow."""
import io, json, os, re, sys, textwrap
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
CAP = os.path.join(os.environ.get('ZB_OUT', os.path.join(REPO, 'out')), 'workshop', 'heroShophouse')
REFS = os.environ.get('ZB_REFS', '')
DEST = os.path.join(REPO, 'docs', 'facades', 'shots', 'hero')
BG, FG, DIM, HOT = (24, 25, 27), (236, 236, 232), (160, 162, 160), (240, 190, 90)


def font(size, bold=False):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else ''), '/System/Library/Fonts/Helvetica.ttc', 'C:/Windows/Fonts/arial.ttf']:
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()


F, FB, FS = font(21), font(30, True), font(18)
cfg = json.load(open(os.path.join(HERE, 'hero_sheets.json')))
stats = json.load(open(os.path.join(CAP, 'stats.json'))) if os.path.exists(os.path.join(CAP, 'stats.json')) else {}


def quote(s):
    def get(m):
        v = stats
        for k in m.group(1).split('.'):
            v = v.get(k, {}) if isinstance(v, dict) else {}
        return ('{:,}'.format(v) if isinstance(v, int) else str(v)) if v != {} else '?'
    return re.sub(r'\{([\w\-.:]+)\}', get, s)


def missing(w, what):
    im = Image.new('RGB', (w, int(w * 0.6)), (52, 52, 55))
    ImageDraw.Draw(im).text((16, 16), what, font=FS, fill=FG)
    return im


def cap_img(name, crop=None):
    p = os.path.join(CAP, name + '.png')
    if not os.path.exists(p):
        return None
    im = Image.open(p).convert('RGB')
    if crop:
        im = im.crop((int(crop[0] * im.width), int(crop[1] * im.height), int(crop[2] * im.width), int(crop[3] * im.height)))
    return im


def ref_img(key, crop=None):
    if not REFS:
        return None
    p = os.path.join(REFS, cfg['refs'][key]['file'])
    if not os.path.exists(p):
        return None
    im = Image.open(p).convert('RGB')
    return im.crop(tuple(crop)) if crop else im


def cell(c, w):
    if 'img' in c:
        im = cap_img(c['img'], c.get('crop'))
        im = im or missing(w, 'missing capture: ' + c['img'])
    elif 'ref' in c:
        im = ref_img(c['ref'], c.get('crop'))
        im = im or missing(w, 'reference photograph (set ZB_REFS): ' + c['ref'])
    else:
        k = 'overlay' if 'overlay' in c else 'edges'
        a, b = cap_img(c[k]['img']), ref_img(c[k]['ref'])
        if not a or not b:
            im = missing(w, 'needs the capture and the photograph: ' + c[k]['img'])
        else:
            a = a.resize(b.size, Image.LANCZOS)
            if k == 'overlay':
                im = Image.blend(b, a, 0.5)
            else:
                e = a.convert('L').filter(ImageFilter.GaussianBlur(1)).filter(ImageFilter.FIND_EDGES).point(lambda v: 255 if v > 26 else 0)
                red = Image.new('RGB', b.size, (255, 40, 30))
                im = Image.composite(red, b, e)
            if c.get('crop'):
                im = im.crop(tuple(c['crop']))
    h = int(im.height * w / im.width)
    return im.resize((w, h), Image.LANCZOS)


def wrap(d, text, f, width):
    out = []
    for para in text.split('\n'):
        line = ''
        for word in para.split(' '):
            t = (line + ' ' + word).strip()
            if d.textlength(t, font=f) > width and line:
                out.append(line)
                line = word
            else:
                line = t
        out.append(line)
    return out


def build(name):
    sh = cfg['sheets'][name]
    W, pad = 2200, 12
    parts = []  # (image or ('text', lines, font, colour))
    probe = ImageDraw.Draw(Image.new('RGB', (10, 10)))
    used_refs = set()
    for row in sh['rows']:
        n = len(row)
        cw = (W - pad * (n + 1)) // n
        ims = [cell(c, cw) for c in row]
        for c in row:
            for k in ('ref',):
                if k in c:
                    used_refs.add(c[k])
            for k in ('overlay', 'edges'):
                if k in c:
                    used_refs.add(c[k]['ref'])
        h = min(max(i.height for i in ims), sh.get('rowMax', 900))
        caps = [wrap(probe, quote(c.get('cap', '')), FS, cw - 8) for c in row]
        ch = max(len(c) for c in caps) * 23 + 8
        strip = Image.new('RGB', (W, h + ch), BG)
        d = ImageDraw.Draw(strip)
        for i, im in enumerate(ims):
            x = pad + i * (cw + pad)
            if im.height > h:
                t = (im.height - h) // 2
                im = im.crop((0, t, cw, t + h))
            strip.paste(im, (x, 0))
            for k, line in enumerate(caps[i]):
                d.text((x + 2, h + 4 + k * 23), line, font=FS, fill=DIM)
        parts.append(strip)
    text = []
    text.append((sh['title'], FB, FG))
    if sh.get('intro'):
        text += [(l, F, FG) for l in wrap(probe, quote(sh['intro']), F, W - 2 * pad)]
    tail = []
    if sh.get('numbers'):
        tail.append(('Numbers', F, HOT))
        for n in sh['numbers']:
            tail += [(('  ' if k else '- ') + l, FS, FG) for k, l in enumerate(wrap(probe, quote(n), FS, W - 2 * pad - 30))]
    if sh.get('untouched'):
        tail.append(('In frame but not part of this object', F, HOT))
        for n in sh['untouched']:
            tail += [(('  ' if k else '- ') + l, FS, FG) for k, l in enumerate(wrap(probe, n, FS, W - 2 * pad - 30))]
    tail.append(('Still differs, worst first', F, HOT))
    for i, n in enumerate(sh['differs']):
        tail += [(('   ' if k else '%d. ' % (i + 1)) + l, FS, FG) for k, l in enumerate(wrap(probe, n, FS, W - 2 * pad - 40))]
    for r in sorted(used_refs):
        tail.append(('Photograph: ' + cfg['refs'][r]['credit'], FS, DIM))

    def block(lines):
        h = sum(f.size + 9 for _, f, _ in lines) + 14
        im = Image.new('RGB', (W, h), BG)
        d = ImageDraw.Draw(im)
        y = 8
        for t, f, col in lines:
            d.text((pad, y), t, font=f, fill=col)
            y += f.size + 9
        return im
    parts = [block(text)] + parts + [block(tail)]
    H = sum(p.height for p in parts) + pad
    sheet = Image.new('RGB', (W, H), BG)
    y = 0
    for p in parts:
        sheet.paste(p, (0, y))
        y += p.height
    os.makedirs(DEST, exist_ok=True)
    out = os.path.join(DEST, name + '.jpg')
    scale = 1.0
    while True:
        im = sheet if scale == 1.0 else sheet.resize((int(W * scale), int(H * scale)), Image.LANCZOS)
        for q in (86, 80, 74, 68, 62, 56):
            buf = io.BytesIO()
            im.save(buf, 'JPEG', quality=q, optimize=True, progressive=True)
            if buf.tell() < 590 * 1024:
                open(out, 'wb').write(buf.getvalue())
                print('%s: %dx%d, quality %d, %d kB' % (os.path.relpath(out, REPO), im.width, im.height, q, buf.tell() // 1024))
                return
        scale *= 0.88


if __name__ == '__main__':
    for n in sys.argv[1:] or list(cfg['sheets']):
        build(n)
