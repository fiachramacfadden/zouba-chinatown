"""Baked-pilot sheets: per view, the game before (am-integrate4), the game after (?bakedPilot=1) and the
Cycles reference render (the ceiling the bake should approach), with score, gap to 10 and the
still-differs list from sheets.json.

  python3 tools/bakedpilot/sheet.py <before dir> <after dir> <ref dir> <out dir>

The committed sheets carry no photograph (the reference set is look-only). With ZB_REFS=<checkout of
origin/refs-lookonly> a second set with the dated photograph beside each view is written to
<out dir>/../_with_photo/ (out/ by default: not committed).
"""
import json
import os
import sys
import textwrap

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'shots'))
from _font import font  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
BG = (24, 26, 28)
FG = (232, 232, 228)
DIM = (160, 162, 160)


def panel(path, w, h):
    if path and os.path.exists(path):
        im = Image.open(path).convert('RGB')
        r = max(w / im.width, h / im.height)
        im = im.resize((int(im.width * r + 0.5), int(im.height * r + 0.5)), Image.LANCZOS)
        x0 = (im.width - w) // 2
        y0 = (im.height - h) // 2
        return im.crop((x0, y0, x0 + w, y0 + h))
    im = Image.new('RGB', (w, h), (50, 50, 50))
    ImageDraw.Draw(im).text((20, h // 2), 'missing: ' + str(path), fill=FG, font=font(18))
    return im


def wrap_lines(items, width):
    out = []
    for i, t in enumerate(items):
        lines = textwrap.wrap(t, width)
        for j, l in enumerate(lines):
            out.append(('%d. ' % (i + 1) if j == 0 else '    ') + l)
    return out


def sheet(v, before, after, ref, photo, out):
    PW, PH = 800, 500
    cols = [('Before: the game on am-integrate4', before), ('After: the game, ?bakedPilot=1', after), ('Cycles reference (path traced, same camera)', ref)]
    if photo:
        cols.append(('Dated photograph: ' + v['photo']['file'], photo))
    n = len(cols)
    W = PW * min(n, 2) + 30
    rows_img = (n + 1) // 2
    f_t, f_l, f_s = font(26), font(19), font(17)
    differs = wrap_lines(v['still_differs'], 150 if n > 2 else 95)
    notes = wrap_lines(v.get('numbers', []), 150 if n > 2 else 95)
    H = 60 + rows_img * (PH + 34) + 40 + 22 * (len(differs) + len(notes) + 6)
    im = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(im)
    d.text((14, 14), v['title'], fill=FG, font=f_t)
    for i, (label, path) in enumerate(cols):
        x = 10 + (i % 2) * (PW + 10)
        y = 60 + (i // 2) * (PH + 34)
        im.paste(panel(path, PW, PH), (x, y + 28))
        d.text((x, y + 4), label, fill=DIM, font=f_l)
    y = 60 + rows_img * (PH + 34) + 10
    d.text((14, y), 'Score %s / 10 (before %s). Gap to 10: %s' % (v['score_after'], v['score_before'], v['gap']), fill=FG, font=f_l)
    y += 30
    ph = v['photo']
    d.text((14, y), 'Reference: %s (%s, %s, %s), look-only, not in this file.' % (ph['file'], ph['date'], ph['licence'], ph['author']), fill=DIM, font=f_s)
    y += 26
    for l in notes:
        d.text((14, y), l, fill=DIM, font=f_s)
        y += 22
    y += 6
    d.text((14, y), 'Still differs, worst first:', fill=FG, font=f_l)
    y += 26
    for l in differs:
        d.text((14, y), l, fill=FG, font=f_s)
        y += 22
    im = im.crop((0, 0, W, y + 14))
    im.save(out, quality=88)
    print('wrote', out)


def main():
    before, after, ref, outdir = sys.argv[1:5]
    os.makedirs(outdir, exist_ok=True)
    spec = json.load(open(os.path.join(HERE, 'sheets.json')))
    refs = os.environ.get('ZB_REFS')
    for v in spec['views']:
        n = v['n']
        sheet(v, os.path.join(before, 'before_' + n + '.png'), os.path.join(after, 'after_' + n + '.png'), os.path.join(ref, n + '.png'), None, os.path.join(outdir, n + '.jpg'))
        if refs:
            wp = os.path.join(outdir, '..', '_with_photo')
            if 'docs' in os.path.abspath(outdir).split(os.sep):
                wp = os.path.join(HERE, '..', '..', 'out', 'bakedpilot_with_photo')
            os.makedirs(wp, exist_ok=True)
            sheet(v, os.path.join(before, 'before_' + n + '.png'), os.path.join(after, 'after_' + n + '.png'), os.path.join(ref, n + '.png'),
                  os.path.join(refs, v['photo']['path']), os.path.join(wp, n + '_with_photo.jpg'))


if __name__ == '__main__':
    main()
