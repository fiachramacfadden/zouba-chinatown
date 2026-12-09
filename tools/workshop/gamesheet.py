#!/usr/bin/env python3
"""Game-frame sheets: game frame beside a dated reference photo at the same framing, with numbers
and a "still differs" list, as one JPEG under 2000 px wide (docs/objects/sheets/).

    python3 tools/workshop/gamesheet.py <spec.json> <out.jpg>

spec: {"title": str, "width": 1900, "rows": [{"label": str, "cells": [{"img": path, "cap": str,
       "crop": [x0, y0, x1, y1] (optional), "ref": true (optional: a reference crop; credit in cap)}]}],
       "text": [{"head": str, "lines": [str, ...]}]}
Image paths are relative to the env var SHEET_ROOT (default: the current directory); reference
photographs are read from ZB_REFS (a checkout of refs-lookonly) and only their crops end up in the
sheet, scaled down, with the credit line under each (look-only: no photo file enters the repo).
"""
import json, os, sys, textwrap
from PIL import Image, ImageDraw, ImageFont

FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
FONTB = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'


def font(sz, bold=False):
    try:
        return ImageFont.truetype(FONTB if bold else FONT, sz)
    except OSError:
        return ImageFont.load_default()


def main():
    spec = json.load(open(sys.argv[1]))
    out = sys.argv[2]
    W = min(1990, spec.get('width', 1900))
    root = os.environ.get('SHEET_ROOT', '.')
    refs = os.environ.get('ZB_REFS', '')
    pad, gap = 14, 8
    bg, fg, dim = (24, 24, 27), (236, 236, 232), (170, 170, 165)
    blocks = []  # (height, draw fn)

    def text_block(head, lines, size=17):
        f, fb = font(size), font(size + 3, True)
        cw = int((W - 2 * pad) / (size * 0.56))
        wrapped = []
        for l in lines:
            wrapped += textwrap.wrap(l, cw, subsequent_indent='   ') or ['']
        h = (size + 8) + len(wrapped) * (size + 5) + 10

        def draw(im, y):
            d = ImageDraw.Draw(im)
            d.text((pad, y), head, font=fb, fill=fg)
            yy = y + size + 10
            for l in wrapped:
                d.text((pad, yy), l, font=f, fill=dim if l.startswith('   ') else fg)
                yy += size + 5
        return h, draw

    t_h, t_draw = text_block(spec['title'], spec.get('subtitle', []), 16)
    blocks.append((t_h, t_draw))
    for row in spec['rows']:
        cells = row['cells']
        n = len(cells)
        cw = (W - 2 * pad - gap * (n - 1)) // n
        ims = []
        for c in cells:
            p = os.path.join(refs, c['img']) if c.get('ref') else os.path.join(root, c['img'])
            try:
                im = Image.open(p).convert('RGB')
            except OSError:
                im = Image.new('RGB', (cw, int(cw * 0.62)), (50, 50, 54))
                ImageDraw.Draw(im).text((10, 10), 'missing: ' + c['img'], font=font(16), fill=fg)
            if c.get('crop'):
                im = im.crop(tuple(c['crop']))
            ims.append(im)
        hs = [int(im.height * cw / im.width) for im in ims]
        H = max(hs)
        lab = 24 if row.get('label') else 0

        def draw(sheet, y, ims=ims, hs=hs, cw=cw, cells=cells, row=row, lab=lab):
            d = ImageDraw.Draw(sheet)
            if lab:
                d.text((pad, y), row['label'], font=font(17, True), fill=fg)
            for i, (im, h, c) in enumerate(zip(ims, hs, cells)):
                x = pad + i * (cw + gap)
                sheet.paste(im.resize((cw, h), Image.LANCZOS), (x, y + lab))
                cap = c.get('cap', '')
                if cap:
                    f = font(14)
                    tw = d.textlength(cap, font=f)
                    capw = min(cw - 8, tw + 10)
                    d.rectangle([x, y + lab, x + capw, y + lab + 20], fill=(0, 0, 0))
                    d.text((x + 5, y + lab + 2), cap if tw < cw - 12 else cap[: int(len(cap) * (cw - 20) / tw)] + '…', font=f, fill=(255, 255, 255))
        blocks.append((H + lab + gap, draw))
    for t in spec.get('text', []):
        blocks.append(text_block(t['head'], t['lines']))
    total = sum(h for h, _ in blocks) + 2 * pad
    sheet = Image.new('RGB', (W, total), bg)
    y = pad
    for h, dr in blocks:
        dr(sheet, y)
        y += h
    # both sides under 2000 px
    if max(sheet.size) > 1990:
        k = 1990 / max(sheet.size)
        sheet = sheet.resize((int(sheet.width * k), int(sheet.height * k)), Image.LANCZOS)
    q = 88
    while True:
        sheet.save(out, quality=q, optimize=True)
        if os.path.getsize(out) < 1_400_000 or q < 55:
            break
        q -= 6
    print(out, sheet.size, os.path.getsize(out) // 1024, 'kB')


if __name__ == '__main__':
    main()
