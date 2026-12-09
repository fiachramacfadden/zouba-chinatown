#!/usr/bin/env python3
"""Builds one review sheet of the hero person as a JPEG under 600 kB and under 2000 px on its longer side.

  python3 tools/people/sheet.py <sheet>          # tools/people/sheets/<sheet>.json -> docs/people/shots/hero/<sheet>.jpg

The sheet file: {"title", "sub", "rows": [{"h": px, "items": [{"img": "<set>/<shot>", "cap": "...", "crop": [x0,y0,x1,y1] (0..1)}]}],
"numbers": [...], "score": [n, "what the score rests on"], "differs": [...] (worst first), "refs": [...]}. A
reference photograph crop is an image like any other (put it under $ZB_OUT/hero/ref/; it is never committed) and
its caption carries its credit. Captions and numbers may quote the capture
statistics as {set/shot.key}. Images are the captures in $ZB_OUT/hero/ (tools/people/capture.mjs). Needs Pillow."""
import io, json, os, re, sys, textwrap
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(os.environ.get('ZB_OUT', os.path.join(REPO, 'out')), 'hero')


def font(size, bold=False):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else ''), '/System/Library/Fonts/Helvetica.ttc', 'C:/Windows/Fonts/arial.ttf']:
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()


_stats = {}


def stat(m):
    ref, key = m.group(1).rsplit('.', 1)
    s, shot = ref.split('/')
    if s not in _stats:
        p = os.path.join(OUT, s, 'stats.json')
        _stats[s] = json.load(open(p)) if os.path.exists(p) else {}
    v = _stats[s].get(shot, {}).get(key, '?')
    return f'{v:,}' if isinstance(v, int) else str(v)


def quote(t):
    return re.sub(r'\{([\w/\-]+\.\w+)\}', stat, t)


def main():
    name = sys.argv[1]
    cfg = json.load(open(os.path.join(HERE, 'sheets', name + '.json')))
    W, pad, bg, fg, dim = 2400, 10, (24, 25, 27), (236, 236, 232), (165, 167, 165)
    F, FB, FS = font(21), font(30, True), font(18)
    blocks = []

    def text_block(lines, f, fill, width=200, gap=5):
        out = []
        for ln in lines:
            out += textwrap.wrap(ln, width) or ['']
        h = (f.size + gap) * len(out) + 6
        im = Image.new('RGB', (W, h), bg)
        d = ImageDraw.Draw(im)
        for i, ln in enumerate(out):
            d.text((pad, 3 + i * (f.size + gap)), ln, font=f, fill=fill)
        return im

    blocks.append(text_block([cfg['title']], FB, fg))
    if cfg.get('sub'):
        blocks.append(text_block([quote(cfg['sub'])], F, dim, 215))
    for row in cfg['rows']:
        h = row['h']
        ims = []
        for it in row['items']:
            p = os.path.join(OUT, it['img'] + ('' if it['img'].endswith(('.png', '.jpg')) else '.png'))
            if os.path.exists(p):
                im = Image.open(p).convert('RGB')
                if 'crop' in it:
                    c = it['crop']
                    im = im.crop((int(c[0] * im.width), int(c[1] * im.height), int(c[2] * im.width), int(c[3] * im.height)))
                im = im.resize((max(1, int(im.width * h / im.height)), h), Image.LANCZOS)
            else:
                im = Image.new('RGB', (int(h * 0.7), h), (60, 40, 40))
                ImageDraw.Draw(im).text((10, 10), 'missing ' + it['img'], font=FS, fill=fg)
            ims.append((im, quote(it.get('cap', ''))))
        total = sum(i.width for i, _ in ims) + pad * (len(ims) + 1)
        k = min(1.0, W / total)
        if k < 1:
            ims = [(i.resize((int(i.width * k), int(i.height * k)), Image.LANCZOS), c) for i, c in ims]
            h = int(h * k)
        caph = max(len(textwrap.wrap(c, max(8, int(i.width / (FS.size * 0.56))))) for i, c in ims) * (FS.size + 4) + 8
        im = Image.new('RGB', (W, h + caph), bg)
        d = ImageDraw.Draw(im)
        x = (W - (sum(i.width for i, _ in ims) + pad * (len(ims) - 1))) // 2
        for i, c in ims:
            im.paste(i, (x, 0))
            for li, ln in enumerate(textwrap.wrap(c, max(8, int(i.width / (FS.size * 0.56))))):
                d.text((x + 2, h + 4 + li * (FS.size + 4)), ln, font=FS, fill=dim)
            x += i.width + pad
        blocks.append(im)
    if cfg.get('numbers'):
        blocks.append(text_block(['Numbers'], font(23, True), fg))
        blocks.append(text_block([quote(n) for n in cfg['numbers']], F, fg, 215))
    if cfg.get('score'):
        sc, why = cfg['score']
        blocks.append(text_block([f'Score: {sc:g} / 10. Gap to 10: {10 - sc:g}. (10 = a stranger cannot tell the render from a photograph.)'], font(23, True), (255, 214, 130)))
        blocks.append(text_block([quote(why)], F, fg, 215))
    if cfg.get('differs'):
        blocks.append(text_block(['Still differs from a photograph (worst first)'], font(23, True), fg))
        blocks.append(text_block([f'{i + 1}. {quote(t)}' for i, t in enumerate(cfg['differs'])], F, fg, 215))
    if cfg.get('refs'):
        blocks.append(text_block(['Judged beside (look-only, links in docs/people/REFS.md): ' + '; '.join(cfg['refs'])], FS, dim, 250))
    Ht = sum(b.height for b in blocks) + pad * (len(blocks) + 1)
    sheet = Image.new('RGB', (W, Ht), bg)
    y = pad
    for b in blocks:
        sheet.paste(b, (0, y))
        y += b.height + pad
    out = os.path.join(REPO, 'docs', 'people', 'shots', 'hero', name + '.jpg')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    scale = min(1.0, 1990 / max(W, Ht))
    while True:
        im = sheet if scale == 1 else sheet.resize((int(W * scale), int(Ht * scale)), Image.LANCZOS)
        for qv in (88, 84, 80, 76, 72, 68):
            buf = io.BytesIO()
            im.save(buf, 'JPEG', quality=qv, optimize=True, progressive=True)
            if buf.tell() < 590_000:
                open(out, 'wb').write(buf.getvalue())
                print(f'{os.path.relpath(out, REPO)}: {im.width}x{im.height}, q{qv}, {buf.tell() // 1024} kB')
                return
        scale *= 0.9


if __name__ == '__main__':
    main()
