#!/usr/bin/env python3
"""Review sheet for the hero vehicle: tiles of renders (and reference crops) with captions, then numbers and
an honest 'still differs' list. JPEG kept under 600 kB.

    python3 tools/vehicles/hero/sheet.py <spec.json>

spec: {"out": path, "title": str, "sub": str, "cols": n, "tileW": px, "tileH": px,
       "tiles": [{"img": path, "cap": str, "crop": [x0,y0,x1,y1]?}], "numbers": [str], "differs": [str]}
"""
import json, sys, os, textwrap
from PIL import Image, ImageDraw, ImageFont

def font(size, bold=False):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else ''), '/usr/share/fonts/truetype/liberation/LiberationSans-%s.ttf' % ('Bold' if bold else 'Regular')]:
        if os.path.exists(p): return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def fit(im, w, h):
    r = min(w / im.width, h / im.height)
    im = im.resize((max(1, int(im.width * r)), max(1, int(im.height * r))), Image.LANCZOS)
    out = Image.new('RGB', (w, h), (14, 14, 16)); out.paste(im, ((w - im.width) // 2, (h - im.height) // 2)); return out

def main():
    spec = json.load(open(sys.argv[1]))
    cols, tw, th = spec.get('cols', 2), spec.get('tileW', 800), spec.get('tileH', 500)
    tiles = spec['tiles']; rows = (len(tiles) + cols - 1) // cols
    W = cols * tw; cap_h = 26
    f_t, f_s, f_c, f_b = font(26, True), font(14), font(13), font(14)
    wrap = max(60, int(W / 7.6))
    text = []
    for head, key in (('Numbers', 'numbers'), ('Still differs (worst first)', 'differs')):
        if spec.get(key):
            text.append((head, True))
            for i, line in enumerate(spec[key]):
                for j, l in enumerate(textwrap.wrap(('%d. ' % (i + 1) if key == 'differs' else '- ') + line, wrap)): text.append((('   ' if j else '') + l, False))
            text.append(('', False))
    head_h = 74; text_h = len(text) * 19 + 16
    H = head_h + rows * (th + cap_h) + text_h
    sheet = Image.new('RGB', (W, H), (14, 14, 16)); d = ImageDraw.Draw(sheet)
    d.text((14, 10), spec['title'], fill=(240, 240, 240), font=f_t)
    d.text((14, 46), spec.get('sub', ''), fill=(230, 170, 80), font=f_s)
    for i, t in enumerate(tiles):
        x, y = (i % cols) * tw, head_h + (i // cols) * (th + cap_h)
        if t.get('img') and os.path.exists(t['img']):
            im = Image.open(t['img']).convert('RGB')
            if t.get('crop'): im = im.crop(tuple(t['crop']))
            sheet.paste(fit(im, tw - 4, th), (x + 2, y + cap_h))
        d.text((x + 8, y + 5), t.get('cap', ''), fill=(200, 200, 205), font=f_c)
    y = head_h + rows * (th + cap_h) + 8
    for line, bold in text:
        d.text((14, y), line, fill=(235, 235, 235) if bold else (190, 190, 195), font=font(14, True) if bold else f_b); y += 19
    out = spec['out']; os.makedirs(os.path.dirname(out), exist_ok=True)
    q = 88
    while True:
        sheet.save(out, quality=q, optimize=True)
        if os.path.getsize(out) < 590_000 or q <= 30: break
        q -= 5
    if os.path.getsize(out) >= 600_000:
        sheet = sheet.resize((int(W * 0.8), int(H * 0.8)), Image.LANCZOS); sheet.save(out, quality=60, optimize=True)
    print(out, os.path.getsize(out) // 1024, 'kB', 'q', q, sheet.size)
main()
