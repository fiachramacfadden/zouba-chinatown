#!/usr/bin/env python3
"""The review sheet of the kopi station and toast grill redo (kaya-toast room, items 3 again).

  python3 tools/interiors/stationSheet.py <before dir> [refs dir]

<before dir> holds the captures of the station as it was (the same cameras, made at the earlier commit
with ZB_OUT=<dir> node tools/workshop/capture.mjs yakunRoom --variant after --lods 0 --shots ...).
The AFTER captures are read from out/workshop/yakunRoom/. Writes docs/interiors/shots/yakun_station.jpg
(BEFORE | AFTER, numbers, what still differs). With a refs dir (a checkout of refs-lookonly) it also
writes out/workshop/yakunRoom/yakun_station_refs.jpg with the photograph crop beside each pair: that one
is for looking at only and is never committed (the photographs are not ours to copy into the repo).
"""
import json, os, sys, textwrap
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
AFTER = os.path.join(ROOT, 'out/workshop/yakunRoom')
BEFORE = sys.argv[1]
REFS = sys.argv[2] if len(sys.argv) > 2 else None
CFG = json.load(open(os.path.join(ROOT, 'tools/workshop/objects/yakunRoom.json')))

def font(size, bold=False):
    p = '/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else '')
    return ImageFont.truetype(p, size) if os.path.exists(p) else ImageFont.load_default()

K = 'set6/kaya/'
ROWS = [
    # shot, caption, reference photograph and its crop (look-only), what the photograph shows
    ('station', 'the kopi station: kettles on gas rings, pots and socks, milk tins in water, cups', K + 'Drinks_stall_in_a_coffee_shop_in_Singapore_-_20131030.jpg', (380, 230, 1280, 720), 'drinks stall, 2013 (CC0)'),
    ('grill', 'the charcoal grill, the bread board, kaya and butter', K + 'Kopi_uncle.jpg', (0, 0, 1280, 1300), 'kopi uncle, 2023 (CC BY-SA 4.0)'),
    ('grilltop', 'into the grill: coals on their ash, embers, toast in wire clamps', None, None, ''),
    ('toastmacro', 'toast close: raw, toasted, spread with kaya; crumbs on a worn board', K + 'Kaya_toast_from_Ya_Kun_Kaya_Toast,_Singapore_-_20160813.jpg', (100, 60, 1240, 900), 'kaya toast, 2016 (CC BY-SA 4.0)'),
    ('butter', 'butter cut from a foil-wrapped block; kaya in an enamel tub', K + 'Kaya_toast_with_butter_set,_Ya_Kun_Kaya_Toast,_KLIA1,_2025_(01).jpg', (180, 540, 680, 960), 'kaya butter toast, 2025 (CC BY-SA 4.0)'),
    ('tins', 'milk tins (invented brands) stood in water, a pot and its sock', K + 'Kopi_uncle.jpg', (0, 100, 380, 1150), 'tins on the shelf, 2023 (CC BY-SA 4.0)'),
    ('potmacro', 'the long-spout pots: stainless as in the photograph, old aluminium', K + 'Stainless_Steel_Kopi_Pot_(1).jpg', (0, 560, 1280, 1707), 'stainless kopi pot, c.1970s (CC BY 4.0)'),
    ('doors', 'the bench doors: pressed stainless, dents, grime round the pulls', None, None, ''),
    ('uncle', 'the back wall: shelf of tins, the rail of socks, ladle and cloth', K + 'Kopi_uncle.jpg', (0, 0, 1280, 1920), 'kopi uncle, 2023 (CC BY-SA 4.0)'),
]

def tile(path, w, h):
    if not path or not os.path.exists(path):
        im = Image.new('RGB', (w, h), (40, 40, 40))
        ImageDraw.Draw(im).text((10, h // 2), 'no capture', fill=(160, 160, 160), font=font(16))
        return im
    im = Image.open(path).convert('RGB')
    r = max(w / im.width, h / im.height)
    im = im.resize((int(im.width * r + 0.5), int(im.height * r + 0.5)), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))

def build(with_refs):
    cols = 3 if with_refs else 2
    W = 1500
    cw = (W - 8 * (cols + 1)) // cols
    ch = int(cw * 0.625)
    stats = json.load(open(os.path.join(AFTER, 'stats.json')))
    before_stats = json.load(open(os.path.join(BEFORE, 'stats.json'))) if os.path.exists(os.path.join(BEFORE, 'stats.json')) else {}
    lines = []
    def num(label, s):
        if not s:
            return
        lines.append('- %s: %s triangles, %s draw calls (room kit %s), %s textures, %.1f MB of texture, at most %s samplers of its own per material, room built in %s ms' % (label, f"{s['tris']:,}".replace(',', ' '), s['meshes'], s.get('draws', '?'), s['textures'], s['textureMB'], s['maxSamplersPerMaterial'], s.get('roomBuildMs', '?')))
    num('BEFORE (level 0)', before_stats.get('after-lod0'))
    for L in (0, 1, 2):
        num('AFTER level %d' % L, stats.get('after-lod%d' % L))
    falls = CFG.get('stationFallShort', [])
    head = 70
    body = (ch + 34) * len(ROWS) + 8
    foot = 120 + 22 * (2 * len(lines) + 3 * len(falls) + 8)
    sheet = Image.new('RGB', (W, head + body + foot), (24, 25, 27))
    d = ImageDraw.Draw(sheet)
    d.text((10, 14), 'Ya Kuan Kaya Toast: the kopi station and toast grill, redone (same cameras, room lamps, day)', fill=(235, 235, 235), font=font(28, True))
    d.text((10, 48), 'BEFORE: the station as pushed in 1d24b7d.  AFTER: this commit.' + ('  REF: the photograph, look-only (this sheet is not committed).' if with_refs else '  The photographs it was judged against are listed under each row (refs-lookonly, not copied here).'), fill=(170, 170, 170), font=font(17))
    y = head
    for shot, cap, ref, box, refcap in ROWS:
        x = 8
        imgs = [tile(os.path.join(BEFORE, 'after-lod0-%s.png' % shot), cw, ch), tile(os.path.join(AFTER, 'after-lod0-%s.png' % shot), cw, ch)]
        caps = ['BEFORE: ' + cap, 'AFTER: ' + cap]
        if with_refs:
            if ref and os.path.exists(os.path.join(REFS, ref)):
                im = Image.open(os.path.join(REFS, ref)).convert('RGB').crop(box)
                im.save('/tmp/_ref.png')
                imgs.append(tile('/tmp/_ref.png', cw, ch))
            else:
                imgs.append(tile(None, cw, ch))
            caps.append('REF: ' + (refcap or 'no photograph of this in the set'))
        for im, c in zip(imgs, caps):
            sheet.paste(im, (x, y))
            d.text((x + 4, y + ch + 6), c[:110], fill=(200, 200, 200), font=font(15))
            x += cw + 8
        if not with_refs and ref:
            d.text((x - cw - 4, y + ch + 6 + 0), '', fill=(0, 0, 0))
        y += ch + 34
    y += 10
    d.text((10, y), 'Numbers (whole room, door camera)', fill=(235, 235, 235), font=font(20, True))
    y += 30
    for l in lines:
        for i, part in enumerate(textwrap.wrap(l, 150)):
            d.text((14 if i == 0 else 28, y), part, fill=(205, 205, 205), font=font(16))
            y += 22
    if not with_refs:
        refs = sorted({r[2].split('/')[-1] + ' (' + r[4] + ')' for r in ROWS if r[2]})
        y += 6
        for part in textwrap.wrap('Judged against (refs-lookonly/set6/kaya): ' + '; '.join(refs), 170):
            d.text((10, y), part, fill=(170, 170, 170), font=font(14))
            y += 20
    y += 8
    d.text((10, y), 'What still differs from the photographs (worst first)', fill=(235, 235, 235), font=font(20, True))
    y += 30
    for f in falls:
        for i, part in enumerate(textwrap.wrap(f, 150)):
            d.text((14 if i == 0 else 28, y), ('- ' if i == 0 else '') + part, fill=(205, 205, 205), font=font(16))
            y += 22
    sheet = sheet.crop((0, 0, W, y + 16))
    return sheet

def save(im, path):
    q = 88
    while True:
        im.save(path, quality=q, optimize=True)
        if os.path.getsize(path) < 590_000 or q < 40:
            break
        q -= 4
    print(path, os.path.getsize(path), 'bytes, quality', q)

save(build(False), os.path.join(ROOT, 'docs/interiors/shots/yakun_station.jpg'))
if REFS:
    save(build(True), os.path.join(AFTER, 'yakun_station_refs.jpg'))
