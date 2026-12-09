#!/usr/bin/env python3
"""Review sheets of a walk-in room from its workshop captures.

  python3 tools/workshop/roomSheet.py <object> [out dir]

Reads $ZB_OUT/workshop/<object>/ (tools/workshop/capture.mjs: day captures, and night ones tagged
`night`) and tools/workshop/objects/<object>.json. Writes two JPEGs under 600 kB each:
  <prefix>_room.jpg     BEFORE and AFTER from the room cameras (`roomShots`), day-lamps and night
  <prefix>_details.jpg  the close-ups (`detailShots`), BEFORE and AFTER
each with the numbers from stats.json and the lists `numbers`, `fallsShort`, `detailsFallShort`.
Needs Pillow."""
import io, json, os, sys, textwrap
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(os.environ.get('ZB_OUT', os.path.join(REPO, 'out')), 'workshop')

def font(size, bold=False):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else ''), '/System/Library/Fonts/Helvetica.ttc', 'C:/Windows/Fonts/arial.ttf']:
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            pass
    return ImageFont.load_default()

def main():
    obj = sys.argv[1]
    cfg = json.load(open(os.path.join(HERE, 'objects', obj + '.json')))
    d = os.path.join(OUT, obj)
    stats = json.load(open(os.path.join(d, 'stats.json')))
    outdir = sys.argv[2] if len(sys.argv) > 2 else os.path.join(REPO, 'docs', 'interiors', 'shots')
    os.makedirs(outdir, exist_ok=True)
    prefix = cfg.get('sheetPrefix', obj)
    W, pad, bg, fg, dim = 2400, 10, (24, 25, 27), (236, 236, 232), (165, 167, 165)
    F, FB, FS = font(21), font(30, True), font(18)

    def img(name, w):
        p = os.path.join(d, name + '.png')
        if not os.path.exists(p):
            im = Image.new('RGB', (w, int(w * 0.625)), (50, 50, 52))
            ImageDraw.Draw(im).text((16, 16), 'missing: ' + name, font=FS, fill=fg)
            return im
        im = Image.open(p).convert('RGB')
        return im.resize((w, int(w * im.height / im.width)), Image.LANCZOS)

    def numbers():
        out = []
        b = stats.get('before-lod0')
        if b:
            out.append('BEFORE: %s triangles, %s draw calls, %s textures, %s MB of texture' % (b['tris'], b['meshes'], b['textures'], b['textureMB']))
        for l in (0, 1, 2):
            a = stats.get('after-lod%d' % l)
            if a:
                extra = ''
                if 'textureBytes' in a:
                    extra = ' (room kit: %s draws, %.1f MB baked in %d ms)' % (a.get('draws', '?'), a['textureBytes'] / 1048576, a.get('bakeMs', 0))
                out.append('AFTER level %d: %s triangles, %s draw calls, %s textures, %s MB of texture, at most %s samplers of its own per material, built in %s ms%s' % (l, a['tris'], a['meshes'], a['textures'], a['textureMB'], a['maxSamplersPerMaterial'], a.get('roomBuildMs', '?'), extra))
        return out + cfg.get('numbers', [])

    def sheet(title, rows, lists, path):
        blocks = []
        for label, items in rows:
            h = max(im.height for im, _ in items)
            blocks.append(('row', label, items, h))
        text = []
        for head, lines in lists:
            if not lines:
                continue
            text.append((head, True))
            for ln in lines:
                for k, part in enumerate(textwrap.wrap(ln, 205) or ['']):
                    text.append((('- ' if k == 0 else '  ') + part, False))
            text.append(('', False))
        H = 70 + sum(h + 62 for _, _, _, h in blocks) + len(text) * 25 + 30
        im = Image.new('RGB', (W, H), bg)
        dr = ImageDraw.Draw(im)
        dr.text((pad, 14), title, font=FB, fill=fg)
        y = 64
        for _, label, items, h in blocks:
            dr.text((pad, y), label, font=F, fill=fg)
            y += 30
            x = pad
            for pic, cap in items:
                im.paste(pic, (x, y))
                dr.text((x + 4, y + pic.height + 3), cap, font=FS, fill=dim)
                x += pic.width + pad
            y += h + 32
        for ln, bold in text:
            dr.text((pad, y), ln, font=font(21, True) if bold else FS, fill=fg if bold else dim)
            y += 25
        for q in (88, 84, 80, 76, 72, 68, 64, 60, 55, 50, 45, 40):
            buf = io.BytesIO()
            im.save(buf, 'JPEG', quality=q, optimize=True)
            if buf.tell() < 590000:
                break
        open(path, 'wb').write(buf.getvalue())
        print('%s  %d kB (quality %d)' % (os.path.relpath(path, REPO), buf.tell() // 1024, q))

    col = (W - pad * 5) // 4
    rows = []
    for s, cap in cfg['roomShots']:
        rows.append((cap, [(img('before-lod0-' + s, col), 'BEFORE, day (lamps and skylight)'), (img('after-lod0-' + s, col), 'AFTER, day'), (img('before-lod0-' + s + '-night', col), 'BEFORE, night (lamps only)'), (img('after-lod0-' + s + '-night', col), 'AFTER, night')]))
    lodrow = [(img('after-lod%d-%s' % (l, cfg.get('lodShot', 'door')), col), 'level %d' % l) for l in (0, 1, 2)]
    if any(os.path.exists(os.path.join(d, 'after-lod%d-%s.png' % (l, cfg.get('lodShot', 'door')))) for l in (1, 2)):
        rows.append(('AFTER: the three levels of detail from the door camera', lodrow))
    sheet(cfg['title'], rows, [('Numbers', numbers()), ('Done so far', cfg.get('done', [])), ('What still differs from a photograph', cfg.get('fallsShort', []))], os.path.join(outdir, prefix + '_room.jpg'))

    rows = []
    shots = cfg['detailShots']
    for i in range(0, len(shots), 2):
        items = []
        for s, cap in shots[i:i + 2]:
            items.append((img('before-lod0-' + s, col), 'BEFORE: ' + cap))
            items.append((img('after-lod0-' + s, col), 'AFTER: ' + cap))
        rows.append(('', items))
    big = (W - pad * 3) // 2
    for i in range(0, len(cfg.get('detailBig', [])), 2):
        rows.append(('', [(img('after-lod0-' + s, big), 'AFTER: ' + cap) for s, cap in cfg['detailBig'][i:i + 2]]))
    sheet(cfg['title'] + ': close-ups', rows, [('Numbers', numbers()), ('What still differs from a photograph', cfg.get('detailsFallShort', cfg.get('fallsShort', [])))], os.path.join(outdir, prefix + '_details.jpg'))

main()
