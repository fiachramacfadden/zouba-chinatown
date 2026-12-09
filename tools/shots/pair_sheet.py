#!/usr/bin/env python3
"""Game frame beside a dated reference photo at the same framing, with numbers and a 'still differs' list.

usage: python3 tools/shots/pair_sheet.py spec.json out.jpg

spec.json:
  {"title": "...", "width": 1900,
   "rows": [{"label": "...", "game": "frame.png", "ref": "set3/hawker_maxwell/hawker_maxwell_02.jpg",
             "crop": [x0, y0, x1, y1] (optional), "refNote": "2024-05-14, CC BY-SA 4.0 (author)",
             "stats": {"game": "...", "ref": "..."}}],
   "text": [["Numbers", ["line", ...]], ["Still differs (worst first)", ["...", ...]]]}

Reference photos are look-only and never committed: they are read from $ZB_REFS (a checkout of the
refs-lookonly branch). Without it the photo cell says where the photo is. The output is a JPEG no wider than
`width` (default 1900 px) so it stays under 2000 px.
"""
import json
import os
import sys
import textwrap

from PIL import Image, ImageDraw, ImageFont


def font(size):
    for f in [os.environ.get('ZB_SHEET_FONT', ''), '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/System/Library/Fonts/Helvetica.ttc']:
        if f and os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def luma_stats(im):
    g = im.convert('L')
    h = g.histogram()
    n = sum(h)
    mean = sum(i * c for i, c in enumerate(h)) / n
    return mean


def main():
    spec = json.load(open(sys.argv[1]))
    out = sys.argv[2]
    W = spec.get('width', 1900)
    pad = 12
    cell_w = (W - pad * 3) // 2
    F, FS, FT = font(22), font(15), font(28)
    refs = os.environ.get('ZB_REFS', '')
    blocks = []
    for row in spec['rows']:
        game = Image.open(row['game']).convert('RGB')
        gh = int(game.height * cell_w / game.width)
        game = game.resize((cell_w, gh), Image.LANCZOS)
        ref_path = os.path.join(refs, row['ref']) if refs else ''
        if ref_path and os.path.exists(ref_path):
            ref = Image.open(ref_path).convert('RGB')
            if row.get('crop'):
                ref = ref.crop(tuple(row['crop']))
            ref = ref.resize((cell_w, int(ref.height * cell_w / ref.width)), Image.LANCZOS)
            ref = ref.crop((0, 0, cell_w, min(ref.height, gh))) if ref.height > gh else ref
            rmean = luma_stats(ref)
        else:
            ref = Image.new('RGB', (cell_w, gh), (40, 40, 44))
            ImageDraw.Draw(ref).text((16, 16), 'PHOTO (look-only, not embedded)\n' + row['ref'], fill=(220, 220, 220), font=FS)
            rmean = None
        h = max(gh, ref.height)
        blk = Image.new('RGB', (W, h + 64), (24, 24, 28))
        d = ImageDraw.Draw(blk)
        d.text((pad, 6), row['label'], fill=(240, 240, 240), font=F)
        blk.paste(game, (pad, 36))
        blk.paste(ref, (pad * 2 + cell_w, 36))
        gmean = luma_stats(game)
        st = row.get('stats', {})
        d.text((pad + 8, 40), f"GAME  mean luma {gmean:.0f}  {st.get('game', '')}", fill=(255, 255, 120), font=FS)
        d.text((pad * 2 + cell_w + 8, 40), f"PHOTO {row.get('refNote', '')}" + (f"  mean luma {rmean:.0f}" if rmean is not None else '') + f"  {st.get('ref', '')}", fill=(255, 255, 120), font=FS)
        blocks.append(blk.crop((0, 0, W, 36 + h + 4)))
    text_imgs = []
    for head, lines in spec.get('text', []):
        wrapped = []
        for ln in lines:
            wrapped += textwrap.wrap(ln, max(60, W // 8 - 8), subsequent_indent='    ') or ['']
        h = 34 + 20 * len(wrapped) + 10
        t = Image.new('RGB', (W, h), (24, 24, 28))
        d = ImageDraw.Draw(t)
        d.text((pad, 6), head, fill=(255, 210, 120), font=F)
        for i, ln in enumerate(wrapped):
            d.text((pad, 36 + 20 * i), ln, fill=(225, 225, 225), font=FS)
        text_imgs.append(t)
    title = Image.new('RGB', (W, 46), (24, 24, 28))
    ImageDraw.Draw(title).text((pad, 8), spec['title'], fill=(255, 255, 255), font=FT)
    parts = [title] + blocks + text_imgs
    sheet = Image.new('RGB', (W, sum(p.height for p in parts)), (24, 24, 28))
    y = 0
    for p in parts:
        sheet.paste(p, (0, y))
        y += p.height
    sheet.save(out, quality=86, optimize=True)
    print(out, sheet.size)


if __name__ == '__main__':
    main()
