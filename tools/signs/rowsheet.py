#!/usr/bin/env python3
"""The 'row' sheet: a run of eight neighbouring shopfronts in the game itself, today's signs beside
the new ones from the same cameras, by day and by night, with the district numbers of both builds.

  python3 tools/signs/rowsheet.py <before prefix> <after prefix> [out.jpg]

The prefixes are those given to tools/signs/row.mjs (run once against a build of the base branch
and once against this branch)."""
import io, json, os, sys, textwrap
from PIL import Image, ImageDraw, ImageFont

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
before, after = sys.argv[1], sys.argv[2]
out = sys.argv[3] if len(sys.argv) > 3 else os.path.join(REPO, 'docs/signs/shots/row.jpg')
def font(size, bold=False):
    try: return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else ''), size)
    except Exception: return ImageFont.load_default()
F, FB, FS = font(22), font(30, True), font(19)
W, pad = 2400, 12
cw = (W - pad * 3) // 2
def img(p):
    if not os.path.exists(p):
        im = Image.new('RGB', (cw, cw * 9 // 16), (50, 50, 52)); ImageDraw.Draw(im).text((20, 20), 'missing: ' + os.path.basename(p), font=F, fill=(230, 230, 230)); return im
    im = Image.open(p).convert('RGB')
    return im.resize((cw, cw * im.height // im.width), Image.LANCZOS)
rows = []
for night in ('', '_night'):
    for v in 'ABC':
        rows.append(('%s, shopfronts %s (%s)' % ('NIGHT' if night else 'DAY', {'A': '1 to 3', 'B': '3 to 6', 'C': '6 to 8'}[v], 'left: the build before; right: with the new signs'), [img('%s_row%s%s.png' % (before, v, night)), img('%s_row%s%s.png' % (after, v, night))]))
def load(p):
    try: return json.load(open(p + '_stats.json'))
    except Exception: return {'meshes': {}, 'layer': None}
sb, sa = load(before), load(after)
def meshes(s):
    t = []
    tot_tris = tot_bytes = 0
    for name, e in sorted(s['meshes'].items()):
        b = sum(x['bytes'] for x in e['textures'])
        tot_tris += e['tris']; tot_bytes += b
        t.append('    %s: %d mesh(es), %s triangles, textures %s (%.1f MB)' % (name, e['meshes'], format(int(e['tris']), ','), (', '.join(x['size'] for x in e['textures']) if len(e['textures']) <= 3 else '%d face textures (albedo, normal, ORM per sign) and the shared hardware set' % len(e['textures'])) or 'shared', b / 1048576))
    t.append('    total: %s triangles, %.1f MB of sign textures' % (format(int(tot_tris), ','), tot_bytes / 1048576))
    return t
text = ['District numbers (whole build, high tier; measured in the running game by tools/signs/row.mjs)', '  BEFORE: flat boards in three atlases'] + meshes(sb) + ['  AFTER: sign meshes present at the last camera'] + meshes(sa)
L = sa.get('layer')
if L:
    text += ['  AFTER, the sign layer: %d signs; far level %s triangles in all, one %s atlas at %s px/m (%.1f MB with mips);' % (L['signs'], format(int(L['farTris']), ','), L['farAtlas'], L['farPpm'], L['farAtlasBytes'] / 1048576),
             '    every sign at LOD 0 would be %s triangles, at LOD 1 %s, at LOD 2 %s; near textures held at once: peak %.1f MB (signs within %s)' % (format(int(L['lodTris'][0]), ','), format(int(L['lodTris'][1]), ','), format(int(L['lodTris'][2]), ','), L['nearBytesPeak'] / 1048576, 'the near radius'),
             '    by type: ' + ', '.join('%s %d' % kv for kv in sorted(L['byType'].items(), key=lambda kv: -kv[1]))]
wrapped = []
for t in text: wrapped += textwrap.wrap(t, 205, subsequent_indent='        ') or ['']
H = 70 + sum(40 + r[1][0].height + pad for r in rows) + len(wrapped) * 26 + 30
sheet = Image.new('RGB', (W, H), (24, 25, 27)); g = ImageDraw.Draw(sheet)
g.text((pad, 16), 'Row: eight neighbouring shopfronts on Mosque Street, the signs before and after, day and night', font=FB, fill=(236, 236, 232))
y = 70
for label, ims in rows:
    g.text((pad, y + 6), label, font=F, fill=(160, 162, 160)); y += 40
    x = pad
    for im, cap in zip(ims, ('before', 'after')):
        sheet.paste(im, (x, y)); g.text((x + 8, y + 6), cap, font=FS, fill=(255, 255, 255), stroke_width=2, stroke_fill=(0, 0, 0)); x += im.width + pad
    y += ims[0].height + pad
for t in wrapped:
    g.text((pad, y), t, font=FS, fill=(200, 200, 196)); y += 26
scale = 1.0
while True:
    im = sheet if scale == 1 else sheet.resize((int(W * scale), int(H * scale)), Image.LANCZOS)
    for q in (84, 78, 72, 66, 60):
        buf = io.BytesIO(); im.save(buf, 'JPEG', quality=q, optimize=True, progressive=True)
        if buf.tell() < 575 * 1024:
            open(out, 'wb').write(buf.getvalue()); print('%s: %dx%d, quality %d, %d kB' % (out, im.width, im.height, q, buf.tell() // 1024)); sys.exit(0)
    scale *= 0.9
