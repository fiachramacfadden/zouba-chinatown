#!/usr/bin/env python3
"""Review sheets of the hero landmarks: docs/landmarks/shots/hero/<name>.jpg (JPEG under 600 kB).

    python3 tools/landmarks/heroSheet.py <sheet>            # one sheet from tools/landmarks/heroSheets.json
    python3 tools/landmarks/heroSheet.py all
    ZB_REFS=<dir holding origin/refs-lookonly> python3 tools/landmarks/heroSheet.py --photos <sheet>

Each sheet in heroSheets.json: title, images [[path under out/workshop/, caption], ...], columns,
numbers [lines] (may quote stats.json as {after-lod0.tris}), differs [worst first], score.
An image path "ref:set5/temple/<file>" is a dated reference photograph (origin/refs-lookonly). Photographs are
look-only and never committed: without --photos those cells show the photograph's name and date only and the
sheet goes to docs/landmarks/shots/hero/; with --photos (ZB_REFS set) the photograph is pasted beside the
render and the sheet goes to out/landmarks/<name>_with_photos.jpg, which git ignores. Both stay under 2000 px.
"""
import json, os, re, sys
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(REPO, 'out', 'workshop')
DEST = os.path.join(REPO, 'docs', 'landmarks', 'shots', 'hero')
PHOTOS = '--photos' in sys.argv
REFS = os.environ.get('ZB_REFS', '')
if PHOTOS:
    DEST = os.path.join(REPO, 'out', 'landmarks')


def font(sz, bold=False):
    for f in (['DejaVuSans-Bold.ttf'] if bold else []) + ['DejaVuSans.ttf']:
        for d in ['/usr/share/fonts/truetype/dejavu']:
            p = os.path.join(d, f)
            if os.path.exists(p):
                return ImageFont.truetype(p, sz)
    return ImageFont.load_default()


def stats_lookup(obj):
    p = os.path.join(OUT, obj, 'stats.json')
    return json.load(open(p)) if os.path.exists(p) else {}


def fill(text, stats):
    def rep(m):
        cur = stats
        for k in m.group(1).split('.'):
            cur = cur.get(k, {}) if isinstance(cur, dict) else {}
        return str(cur) if cur != {} else m.group(0)
    return re.sub(r'\{([\w\-.]+)\}', rep, text)


def wrap(draw, text, f, width):
    words, lines, cur = text.split(' '), [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if draw.textlength(t, font=f) > width and cur:
            lines.append(cur)
            cur = w
        else:
            cur = t
    if cur:
        lines.append(cur)
    return lines


def build(name, spec):
    W = 1960
    cols = spec.get('columns', 2)
    cw = (W - 30 * (cols + 1)) // cols
    imgs = []
    for path, cap in spec['images']:
        if path.startswith('ref:'):
            rp = os.path.join(REFS, path[4:])
            if PHOTOS and os.path.exists(rp):
                im = Image.open(rp).convert('RGB')
            else:
                # look-only: the committed sheet names the photograph instead of showing it
                im = Image.new('RGB', (1280, 960), (44, 44, 48))
                dd = ImageDraw.Draw(im)
                y0 = 380
                for ln in wrap(dd, 'Reference photograph (look only, not committed): ' + os.path.basename(path[4:]), font(34), 1180):
                    dd.text((50, y0), ln, font=font(34), fill=(200, 200, 200))
                    y0 += 44
            ch = int(im.height * cw / im.width)
            imgs.append((im.resize((cw, ch), Image.LANCZOS), cap))
            continue
        p = os.path.join(OUT, path)
        if not os.path.exists(p):
            print('  missing', p)
            continue
        im = Image.open(p).convert('RGB')
        ch = int(im.height * cw / im.width)
        imgs.append((im.resize((cw, ch), Image.LANCZOS), cap))
    stats = stats_lookup(spec.get('object', 'heroTemple'))
    fT, fH, fB, fS = font(40, True), font(26, True), font(22), font(19)
    tmp = Image.new('RGB', (W, 100))
    d0 = ImageDraw.Draw(tmp)
    # text blocks
    nums = [fill(t, stats) for t in spec.get('numbers', [])]
    diffs = spec.get('differs', [])
    if 'score' in spec:
        nums = [f"Score {spec['score']} / 10, gap to 10: {round(10 - spec['score'], 1)}. 10 = a stranger cannot tell the frame from the photograph."] + nums
    refs = spec.get('refs', [])
    colw = (W - 90) // 2
    nl = sum(len(wrap(d0, t, fB, colw - 20)) for t in nums)
    dl = sum(len(wrap(d0, f'{i + 1}. {t}', fB, colw - 20)) for i, t in enumerate(diffs))
    rl = sum(len(wrap(d0, t, fS, W - 80)) for t in refs)
    rows = [imgs[i:i + cols] for i in range(0, len(imgs), cols)]
    H = 200 + sum(max(im.height for im, _ in r) + 130 for r in rows) + 60 + max(nl, dl) * 30 + 40 + (rl * 25 + 50 if refs else 0) + 40
    S = Image.new('RGB', (W, H), (24, 24, 26))
    d = ImageDraw.Draw(S)
    d.text((30, 26), spec['title'], font=fT, fill=(240, 236, 226))
    ys = 78
    for ln in wrap(d, spec.get('subtitle', ''), fS, W - 60):
        d.text((30, ys), ln, font=fS, fill=(170, 170, 170))
        ys += 24
    y = ys + 16
    for r in rows:
        x = 30
        for im, cap in r:
            S.paste(im, (x, y))
            for k, ln in enumerate(wrap(d, fill(cap, stats), fS, cw)):
                d.text((x, y + im.height + 8 + 24 * k), ln, font=fS, fill=(210, 210, 210))
            x += cw + 30
        y += max(im.height for im, _ in r) + 30 + 24 * max(len(wrap(d, fill(c, stats), fS, cw)) for _, c in r)
    y += 10
    d.text((30, y), 'Numbers', font=fH, fill=(255, 214, 120))
    d.text((60 + colw, y), 'Still differs (worst first)', font=fH, fill=(255, 140, 120))
    y0 = y + 40
    yy = y0
    for t in nums:
        for ln in wrap(d, t, fB, colw - 20):
            d.text((30, yy), ln, font=fB, fill=(225, 225, 225))
            yy += 30
    yy2 = y0
    for i, t in enumerate(diffs):
        for j, ln in enumerate(wrap(d, f'{i + 1}. {t}', fB, colw - 20)):
            d.text((60 + colw + (0 if j == 0 else 26), yy2), ln, font=fB, fill=(225, 225, 225))
            yy2 += 30
    y = max(yy, yy2) + 30
    if refs:
        d.text((30, y), 'References (look only, links in docs/landmarks/REFS.md)', font=fH, fill=(150, 200, 255))
        y += 36
        for t in refs:
            for ln in wrap(d, t, fS, W - 80):
                d.text((30, y), ln, font=fS, fill=(190, 190, 190))
                y += 25
    S = S.crop((0, 0, W, min(H, y + 30)))
    if max(S.size) > 1990:
        k = 1990 / max(S.size)
        S = S.resize((int(S.width * k), int(S.height * k)), Image.LANCZOS)
    os.makedirs(DEST, exist_ok=True)
    out = os.path.join(DEST, name + ('_with_photos' if PHOTOS else '') + '.jpg')
    for q in (88, 82, 76, 70, 64, 58, 50):
        S.save(out, quality=q, optimize=True, progressive=True)
        if os.path.getsize(out) < 600 * 1024:
            break
    if os.path.getsize(out) >= 600 * 1024:
        S2 = S.resize((S.width * 3 // 4, S.height * 3 // 4), Image.LANCZOS)
        S2.save(out, quality=70, optimize=True, progressive=True)
    print(f'{name}: {out} {os.path.getsize(out) // 1024} kB, {S.width}x{S.height}')


if __name__ == '__main__':
    sheets = json.load(open(os.path.join(HERE, 'heroSheets.json')))
    args = [a for a in sys.argv[1:] if a != '--photos']
    names = list(sheets) if args == ['all'] else args
    for n in names:
        build(n, sheets[n])
