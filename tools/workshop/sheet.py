#!/usr/bin/env python3
"""Builds the review sheet of one workshop object: before, after at three distances, raking light,
levels of detail, numbers and reference links, as one JPEG under 600 kB.

  python3 tools/workshop/sheet.py <object> [out.jpg]

Reads the captures in $ZB_OUT/workshop/<object>/ (tools/workshop/capture.mjs) and objects.json.
Needs Pillow."""
import io, json, os, sys, textwrap
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(os.environ.get('ZB_OUT', os.path.join(REPO, 'out')), 'workshop')

def font(size, bold=False):
    for p in ([os.environ.get('ZB_SHEET_FONT')] if os.environ.get('ZB_SHEET_FONT') else []) + [
        '/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else ''),
        '/System/Library/Fonts/Helvetica.ttc', 'C:/Windows/Fonts/arial.ttf']:
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()

def main():
    # --part <name>: a second sheet of the same object, from cfg["parts"][name] laid over the object's
    # settings (its own title, sheetTop, numbers ...); written to <object>_<name>.jpg
    part = None
    if '--part' in sys.argv:
        i = sys.argv.index('--part')
        part = sys.argv[i + 1]
        del sys.argv[i:i + 2]
    obj = sys.argv[1]
    one = os.path.join(HERE, 'objects', obj + '.json')
    cfg = json.load(open(one)) if os.path.exists(one) else json.load(open(os.path.join(HERE, 'objects.json')))['objects'][obj]
    if part:
        cfg = {**cfg, **cfg['parts'][part]}
    d = os.path.join(OUT, obj)
    stats = json.load(open(os.path.join(d, 'stats.json')))
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(REPO, 'docs', 'objects', 'shots', obj + ('_' + part if part else '') + '.jpg')
    # "sheetWidth": build narrower than 2400 so the text stays readable on a sheet with many pictures
    W, pad, bg, fg, dim = cfg.get('sheetWidth', 2400), 12, (24, 25, 27), (236, 236, 232), (160, 162, 160)
    F, FB, FS = font(22), font(30, True), font(19)

    def img(name, w):
        p = os.path.join(d, name + '.png')
        if not os.path.exists(p):
            im = Image.new('RGB', (w, int(w * 0.625)), (50, 50, 52))
            ImageDraw.Draw(im).text((20, 20), 'missing: ' + name, font=F, fill=fg)
            return im
        im = Image.open(p).convert('RGB')
        return im.resize((w, int(w * im.height / im.width)), Image.LANCZOS)

    rows = []  # (label, [images])
    small = (W - pad * 5) // 4
    big = (W - pad * 3) // 2
    # sheetTop: rows placed first. Each item is a capture name ("img") or any file in the object's
    # output folder ("file"), at width "big", "small" or "full"; captions may quote stats.json with
    # {after-lod0.plate.corner} and the like.
    def quote(t):
        import re
        def look(m):
            v = stats
            for k in m.group(1).split('.'):
                v = v.get(k, '?') if isinstance(v, dict) else '?'
            return str(v)
        return re.sub(r'\{([\w.\-]+)\}', look, t)
    def panel(it):
        w = {'big': big, 'small': small, 'full': W - pad * 2}[it.get('w', 'big')]
        if 'file' in it:
            pth = os.path.join(d, it['file'])
            if os.path.exists(pth):
                im = Image.open(pth).convert('RGB')
                return im.resize((w, int(w * im.height / im.width)), Image.LANCZOS)
        return img(it.get('img', it.get('file', '?')), w)
    for r in cfg.get('sheetTop', []):
        rows.append((quote(r['label']), [(panel(it), quote(it.get('cap', ''))) for it in r['items']]))
    if cfg.get('sheetRows'):
        # the object lays out its own sheet: [[label, [[capture name, caption], ...]], ...]
        for label, shots in cfg['sheetRows']:
            wdt = (W - pad * (len(shots) + 1)) // len(shots)
            rows.append((label, [(img(n, wdt), c) for n, c in shots]))
    # "topOnly": only the sheetTop rows (a detail sheet beside the main one)
    elif not cfg.get('topOnly'):
        if not cfg.get('noBefore'):
            rows.append(('BEFORE (code at %s)' % cfg.get('baseNote', 'the base branch'), [(img('before-lod0-' + s, small), s) for s in ('context', 'threeq', 'close', 'rake')]))
        rows.append(('AFTER, LOD 0: context 5 m, three-quarter 2 m', [(img('after-lod0-context', big), 'context'), (img('after-lod0-threeq', big), 'threeq')]))
        rows.append(('AFTER, LOD 0: close-up 0.5 m, raking light', [(img('after-lod0-close', big), 'close'), (img('after-lod0-rake', big), 'rake')]))
        extra = [(img('after-lod0-' + s, small), s) for s in cfg.get('sheetExtra', [])][:4]
        if extra:
            rows.append(('AFTER, LOD 0: details', extra))
        rows.append(('AFTER: LOD 1 and LOD 2 at 2 m and at 5 m', [(img('after-lod1-threeq', small), 'LOD 1'), (img('after-lod2-threeq', small), 'LOD 2'), (img('after-lod1-context', small), 'LOD 1'), (img('after-lod2-context', small), 'LOD 2')]))
    # sheetMore: further rows after the standard ones (same form as sheetTop), e.g. night captures
    for r in cfg.get('sheetMore', []):
        rows.append((quote(r['label']), [(panel(it), quote(it.get('cap', ''))) for it in r['items']]))
    # Reference crops beside the render. The photographs are look-only: with ZB_REFS=<dir of the
    # refs-lookonly checkout> the crops are pasted in and the sheet goes to out/ (never commit
    # that one); without it the row lists what to look at.
    crops = [] if cfg.get('topOnly') else cfg.get('refCrops', [])
    refs_dir = os.environ.get('ZB_REFS')
    if crops:
        ims = []
        rh = 620
        for c in crops[:4]:
            fp = os.path.join(refs_dir, c['file']) if refs_dir else None
            if fp and os.path.exists(fp):
                im = Image.open(fp).convert('RGB').crop(tuple(c['box']))
                im = im.resize((max(1, int(im.width * rh / im.height)), rh), Image.LANCZOS)
                ims.append((im, 'PHOTO: ' + c['credit']))
            else:
                im = Image.new('RGB', (small, rh), (40, 41, 44))
                dr = ImageDraw.Draw(im)
                for i, t in enumerate(['reference photograph (look-only,', 'not stored in this branch):', c['file'], 'crop ' + str(c['box'])] + textwrap.wrap(c['credit'], 44)):
                    dr.text((14, 60 + i * 28), t, font=FS, fill=dim)
                ims.append((im, 'PHOTO (not embedded)'))
        used = sum(i.width for i, _ in ims) + pad * (len(ims) + 1)
        for name in cfg.get('refBeside', ['head']):
            p2 = os.path.join(d, 'after-lod0-%s.png' % name)
            if not os.path.exists(p2):
                continue
            im = Image.open(p2).convert('RGB')
            im = im.resize((int(im.width * rh / im.height), rh), Image.LANCZOS)
            if used + im.width + pad > W:
                break
            ims.append((im, 'RENDER: ' + name))
            used += im.width + pad
        rows.insert(0 if cfg.get('noBefore') else 1, ('REFERENCE beside the render' + ('' if refs_dir else ' (photographs are look-only: build with ZB_REFS=<refs checkout> to see them side by side; that sheet is not committed)'), ims))
        if refs_dir and len(sys.argv) <= 2:
            out = os.path.join(d, 'sheet-with-refs.jpg')

    def tri(k):
        s = stats.get(k)
        return '%s triangles, %s textures (%s MB decoded, at most %s samplers per material)' % (format(s['tris'], ','), s['textures'], s['textureMB'], s['maxSamplersPerMaterial']) if s else 'n/a'
    text = ['Numbers', '  before: ' + tri('before-lod0'), '  LOD 0: ' + tri('after-lod0'), '  LOD 1: ' + tri('after-lod1'), '  LOD 2: ' + tri('after-lod2')]
    for n in cfg.get('numbers', []):
        text.append('  ' + quote(n))
    # checked: what was compared with which photograph, and the measured numbers
    if cfg.get('checked'):
        text += ['', 'Checked against the photographs (file under the refs checkout: what was measured -> what was built)']
        for n in cfg['checked']:
            text.append('  - ' + quote(n))
    text += ['', 'References (links only; see %s)' % cfg.get('refsDoc', 'docs/objects/REFS.md')]
    for r in cfg.get('refs', []):
        text.append('  %s  [%s, %s]  %s' % (r['page'], r.get('date', 'date n/a'), r.get('licence', 'licence on the file page'), r.get('note', '')))
    text += ['', 'Still differs / not verified']
    for n in cfg.get('fallsShort', []):
        text.append('  - ' + n)
    wrapped = []
    for t in text:
        wrapped += textwrap.wrap(t, int(200 * W / 2400), subsequent_indent='      ') or ['']

    H = 70 + sum(40 + max(i.height for i, _ in r) + pad for _, r in rows) + len(wrapped) * 26 + 30
    sheet = Image.new('RGB', (W, H), bg)
    g = ImageDraw.Draw(sheet)
    g.text((pad, 16), cfg['title'], font=FB, fill=fg)
    y = 70
    for label, ims in rows:
        g.text((pad, y + 6), label, font=F, fill=dim)
        y += 40
        x = pad
        for im, cap in ims:
            sheet.paste(im, (x, y))
            g.text((x + 8, y + 6), cap, font=FS, fill=(255, 255, 255), stroke_width=2, stroke_fill=(0, 0, 0))
            x += im.width + pad
        y += max(i.height for i, _ in ims) + pad
    for t in wrapped:
        g.text((pad, y), t, font=FS, fill=fg if not t.startswith('  ') else dim)
        y += 26
    os.makedirs(os.path.dirname(out), exist_ok=True)
    scale = 1.0
    while True:
        im = sheet if scale == 1 else sheet.resize((int(W * scale), int(H * scale)), Image.LANCZOS)
        for q in (84, 78, 72, 66, 60):
            buf = io.BytesIO()
            im.save(buf, 'JPEG', quality=q, optimize=True, progressive=True)
            if buf.tell() < int(os.environ.get('ZB_SHEET_KB', '600')) * 1024:
                open(out, 'wb').write(buf.getvalue())
                print('%s: %dx%d, quality %d, %d kB' % (os.path.relpath(out, REPO), im.width, im.height, q, buf.tell() // 1024))
                return
        scale *= 0.9

main()
