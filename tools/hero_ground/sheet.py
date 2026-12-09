"""Hero-ground review sheets.

usage: python3 tools/hero_ground/sheet.py <sheet name> [<sheet name> ...]
       python3 tools/hero_ground/sheet.py all

Each sheet is described in tools/hero_ground/sheets.json:
  {"title": .., "cols": 2, "rows": [[{"img": "<file in out/hero>", "cap": ".."}, ...], ...],
   "crop": {"<img>": [x0, y0, x1, y1]},             optional crops (pixel box of the 1280 x 800 capture)
   "swatches": [{"label": .., "rgb": [r, g, b]}],   colours measured in reference photographs (numbers only)
   "numbers": [".."], "differs": [".."] (worst first), "refs": [".."]}
Captions may quote numbers from out/hero/stats.json as {key.path}.
Output: docs/ground/shots/hero/<name>.jpg, under 600 KB.

Reference photographs are never pasted into a committed sheet; only numbers measured from them
(swatches, luminance) and their links. With ZB_REFS=<refs checkout> and "refimg" entries the tool also
writes out/hero/<name>-with-photo.jpg for looking at, which is not committed.
"""
import json, os, sys, re
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'shots'))
from _font import font  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
OUTD = os.path.join(os.environ.get('ZB_OUT', os.path.join(REPO, 'out')), 'hero')
DOCS = os.path.join(REPO, 'docs', 'ground', 'shots', 'hero')
SHEETS = json.load(open(os.path.join(HERE, 'sheets.json')))
STATS = json.load(open(os.path.join(OUTD, 'stats.json'))) if os.path.exists(os.path.join(OUTD, 'stats.json')) else {}

W = 1800
PAD = 14
F_T, F_C, F_S = font(30), font(17), font(16)


def quote(s):
    def rep(m):
        cur = STATS
        for k in m.group(1).split('.'):
            if isinstance(cur, list):
                cur = cur[int(k)]
            elif isinstance(cur, dict) and k in cur:
                cur = cur[k]
            else:
                return '?'
        return str(cur)
    return re.sub(r'\{([^}]+)\}', rep, s)


def wrap(d, text, f, width):
    out, line = [], ''
    for w in text.split(' '):
        t = (line + ' ' + w).strip()
        if d.textlength(t, font=f) > width and line:
            out.append(line)
            line = w
        else:
            line = t
    if line:
        out.append(line)
    return out


def build(name, with_photo=False):
    sp = SHEETS[name]
    cols = sp.get('cols', 2)
    cw = (W - PAD * (cols + 1)) // cols
    blocks = []
    probe = ImageDraw.Draw(Image.new('RGB', (10, 10)))
    for row in sp['rows']:
        ims = []
        for it in row:
            if 'refimg' in it:
                if not with_photo:
                    continue
                p = os.path.join(os.environ.get('ZB_REFS', '/tmp/refs'), it['refimg'])
            else:
                p = os.path.join(OUTD, it['img'])
            if not os.path.exists(p):
                print('missing', p)
                continue
            im = Image.open(p).convert('RGB')
            box = it.get('crop') or sp.get('crop', {}).get(it.get('img', ''))
            if box:
                im = im.crop(tuple(box))
            ims.append((im, quote(it.get('cap', ''))))
        if not ims:
            continue
        n = len(ims)
        w = (W - PAD * (n + 1)) // n if n > cols else cw
        scaled = [(im.resize((w, int(im.height * w / im.width)), Image.LANCZOS), cap) for im, cap in ims]
        h = max(s.height for s, _ in scaled)
        caph = max(len(wrap(probe, cap, F_C, w)) for _, cap in scaled) * 22 + 6
        blocks.append((scaled, w, h, caph))
    text_w = W - 2 * PAD
    sections = []
    if sp.get('swatches'):
        sections.append(('Measured in the reference photographs (numbers only)', None))
    for key, title in (('numbers', 'Numbers'), ('differs', 'Still differs from the photographs (worst first)'), ('refs', 'References (links in docs/ground/REFS.md)')):
        if sp.get(key):
            sections.append((title, [quote(x) for x in sp[key]]))
    lines_h = 0
    for title, items in sections:
        lines_h += 34
        if items:
            for i, t in enumerate(items):
                lines_h += 21 * len(wrap(probe, ('%d. ' % (i + 1) if 'differs' in title.lower() else '- ') + t, F_S, text_w)) + 2
        else:
            lines_h += 60
    H = 60 + sum(b[2] + b[3] + PAD for b in blocks) + lines_h + PAD * 2
    img = Image.new('RGB', (W, H), (246, 245, 242))
    d = ImageDraw.Draw(img)
    d.text((PAD, 14), sp['title'], fill=(20, 20, 20), font=F_T)
    y = 60
    for scaled, w, h, caph in blocks:
        x = PAD
        for s, cap in scaled:
            img.paste(s, (x, y))
            for k, ln in enumerate(wrap(d, cap, F_C, w)):
                d.text((x, y + s.height + 4 + k * 22), ln, fill=(30, 30, 30), font=F_C)
            x += w + PAD
        y += h + caph + PAD
    for title, items in sections:
        d.text((PAD, y + 6), title, fill=(110, 30, 20) if 'differs' in title.lower() else (20, 20, 20), font=font(20))
        y += 34
        if items is None:
            x = PAD
            for sw in sp['swatches']:
                d.rectangle([x, y, x + 54, y + 34], fill=tuple(sw['rgb']))
                d.text((x + 60, y + 2), sw['label'], fill=(30, 30, 30), font=F_S)
                d.text((x + 60, y + 20), 'sRGB %d %d %d' % tuple(sw['rgb']), fill=(90, 90, 90), font=font(13))
                x += 60 + int(d.textlength(sw['label'], font=F_S)) + 30
                if x > W - 300:
                    x = PAD
                    y += 44
            y += 60
            continue
        for i, t in enumerate(items):
            pre = ('%d. ' % (i + 1)) if 'differs' in title.lower() else '- '
            for k, ln in enumerate(wrap(d, pre + t, F_S, text_w)):
                d.text((PAD + (18 if k else 0), y), ln, fill=(40, 40, 40), font=F_S)
                y += 21
            y += 2
    img = img.crop((0, 0, W, min(H, y + PAD)))
    os.makedirs(DOCS, exist_ok=True)
    out = os.path.join(DOCS, name + '.jpg') if not with_photo else os.path.join(OUTD, name + '-with-photo.jpg')
    q = 86
    while True:
        img.save(out, quality=q, optimize=True, progressive=True)
        if os.path.getsize(out) < 600 * 1024 or q < 40:
            break
        if q > 60:
            q -= 6
        else:
            img = img.resize((int(img.width * 0.9), int(img.height * 0.9)), Image.LANCZOS)
    print(out, os.path.getsize(out) // 1024, 'KB', 'q', q)


names = list(SHEETS) if sys.argv[1:] == ['all'] else sys.argv[1:]
for n in names:
    build(n)
    if os.environ.get('ZB_REFS') and any('refimg' in it for row in SHEETS[n]['rows'] for it in row):
        build(n, with_photo=True)
