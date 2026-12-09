#!/usr/bin/env python3
"""Crowd review sheet: game frames beside dated reference photos with people counts, numbers and a 'still differs'
list. Photos are look-only (refs-lookonly); they appear as crops inside the sheet and are never committed.

  python3 tools/crowds/sheet.py <spec.json> <out.jpg>

spec: {"title": str, "rows": [{"game": png, "ref": jpg or null, "game2": png (a second game frame instead of a
       photo), "label": str, "count": str, "refLabel": str, "refCount": str}],
       "numbers": [str], "differs": [str], "width": 1900}
Paths in the spec are relative to the environment variables CROWD_RENDERS (game) and CROWD_REFS (photos).
"""
import json
import os
import sys
import textwrap

from PIL import Image, ImageDraw, ImageFont

FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'


def font(sz, bold=False):
    try:
        return ImageFont.truetype(BOLD if bold else FONT, sz)
    except OSError:
        return ImageFont.load_default()


def fit(im, w, h):
    """Centre-crop to the w:h aspect, then scale."""
    iw, ih = im.size
    a = w / h
    if iw / ih > a:
        nw = int(ih * a)
        im = im.crop(((iw - nw) // 2, 0, (iw - nw) // 2 + nw, ih))
    else:
        nh = int(iw / a)
        im = im.crop((0, (ih - nh) // 2, iw, (ih - nh) // 2 + nh))
    return im.resize((w, h), Image.LANCZOS)


def main():
    spec = json.load(open(sys.argv[1]))
    out = sys.argv[2]
    R = os.environ.get('CROWD_RENDERS', '.')
    P = os.environ.get('CROWD_REFS', '.')
    W = spec.get('width', 1900)
    pw = (W - 3 * 12) // 2
    ph = int(pw * 0.62)
    title_h = 56
    rows = spec['rows']
    lab_h = 112
    f_t, f_l, f_s, f_b = font(26, True), font(19, True), font(16), font(17, True)

    def wrapped(lines, width_chars):
        out_lines = []
        for ln in lines:
            out_lines += textwrap.wrap(ln, width_chars) or ['']
        return out_lines

    num_lines = wrapped(spec.get('numbers', []), 118)
    dif_lines = wrapped(spec.get('differs', []), 118)
    text_h = 40 + 22 * (len(num_lines) + len(dif_lines)) + 60
    H = title_h + len(rows) * (ph + lab_h + 12) + text_h
    sheet = Image.new('RGB', (W, H), (22, 22, 24))
    d = ImageDraw.Draw(sheet)
    d.text((12, 14), textwrap.shorten(spec['title'], 130, placeholder='...'), font=f_t, fill=(240, 240, 240))
    y = title_h
    for r in rows:
        g = Image.open(os.path.join(R, r['game'])).convert('RGB')
        if r.get('wide'):
            # one panel across both columns (a frame strip); contain, not crop: a strip is read edge to edge
            k = min((2 * pw + 12) / g.width, ph / g.height)
            g2 = g.resize((int(g.width * k), int(g.height * k)), Image.LANCZOS)
            sheet.paste(g2, (12 + (2 * pw + 12 - g2.width) // 2, y + (ph - g2.height) // 2))
        else:
            sheet.paste(fit(g, pw, ph), (12, y))
        if r.get('game2'):
            g2 = Image.open(os.path.join(R, r['game2'])).convert('RGB')
            sheet.paste(fit(g2, pw, ph), (24 + pw, y))
        if r.get('wide') or (r.get('game2') and not r.get('ref')):
            pass
        elif r.get('ref'):
            p = Image.open(os.path.join(P, r['ref'])).convert('RGB')
            sheet.paste(fit(p, pw, ph), (24 + pw, y))
        else:
            d.rectangle((24 + pw, y, 24 + 2 * pw, y + ph), fill=(60, 30, 30))
            d.text((44 + pw, y + ph // 2 - 12), r.get('refNote', 'no reference photo at this framing in the sets'), font=f_l, fill=(240, 220, 220))
        col_chars = 2 * 104 if r.get('wide') else 104
        d.text((12, y + ph + 6), textwrap.shorten(r['label'], col_chars - 14, placeholder='...'), font=f_l, fill=(255, 210, 120))
        for k, ln in enumerate(textwrap.wrap(r.get('count', ''), col_chars)[:3]):
            d.text((12, y + ph + 32 + 22 * k), ln, font=f_s, fill=(220, 220, 220))
        if r.get('refLabel'):
            d.text((24 + pw, y + ph + 6), textwrap.shorten(r['refLabel'], 90, placeholder='...'), font=f_l, fill=(160, 200, 255))
        if r.get('refCount'):
            for k, ln in enumerate(textwrap.wrap(r['refCount'], 104)[:3]):
                d.text((24 + pw, y + ph + 32 + 22 * k), ln, font=f_s, fill=(220, 220, 220))
        y += ph + lab_h + 12
    d.text((12, y + 4), 'Numbers', font=f_b, fill=(255, 210, 120))
    y += 30
    for ln in num_lines:
        d.text((12, y), ln, font=f_s, fill=(225, 225, 225))
        y += 22
    y += 8
    d.text((12, y), 'Still differs (worst first)', font=f_b, fill=(255, 140, 120))
    y += 28
    for ln in dif_lines:
        d.text((12, y), ln, font=f_s, fill=(225, 225, 225))
        y += 22
    # under 2000 px on the long side, JPEG
    if max(sheet.size) > 1990:
        k = 1990 / max(sheet.size)
        sheet = sheet.resize((int(sheet.width * k), int(sheet.height * k)), Image.LANCZOS)
    q = 86
    sheet.save(out, quality=q, optimize=True)
    while os.path.getsize(out) > 590_000 and q > 50:
        q -= 6
        sheet.save(out, quality=q, optimize=True)
    print(out, sheet.size, os.path.getsize(out) // 1024, 'KB')


if __name__ == '__main__':
    main()
