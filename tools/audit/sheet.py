"""Audit sheet: one row per element class, game render | reference photo | score and gaps.
   python3 tools/audit/sheet.py docs/playbook/shots/audit/audit.json <group> <out.jpg>
Groups are the keys of "groups" in audit.json (rows = classes in that group) plus "seasonal".
Paths: render relative to $AUDIT_RENDERS, ref relative to $AUDIT_REFS (look-only, never committed).
The JPEG is re-encoded until it is under 600 KB."""
import io, json, os, sys, textwrap
from PIL import Image, ImageDraw, ImageFont
spec, group, out = sys.argv[1], sys.argv[2], sys.argv[3]
J = json.load(open(spec))
G = J[group] if group in J and 'rows' in J[group] else {'title': J['groups'][group], 'rows': [c for c in J['classes'] if c['group'] == group]}
R, F = os.environ.get('AUDIT_RENDERS', '.'), os.environ.get('AUDIT_REFS', '.')
def font(sz, bold=False):
    for p in ['/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc' if bold else '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
              '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if bold else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']:
        if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default()
CW, CH, TW = 560, 350, 520
rows = G['rows']; HDR = 54
S = Image.new('RGB', (CW * 2 + TW, HDR + len(rows) * (CH + 8)), (24, 24, 26)); d = ImageDraw.Draw(S)
d.text((12, 10), G['title'] + '  |  game (SwiftShader, high tier) vs reference photo (look-only)  |  score: can a viewer tell? 10 = cannot', fill='white', font=font(17, True))
def fit(path, box):
    im = Image.open(path).convert('RGB'); w, h = im.size; bw, bh = box
    s = max(bw / w, bh / h); im = im.resize((max(1, int(w * s)), max(1, int(h * s))), Image.LANCZOS)
    x, y = (im.width - bw) // 2, (im.height - bh) // 2
    return im.crop((x, y, x + bw, y + bh))
for i, r in enumerate(rows):
    y = HDR + i * (CH + 8)
    for j, (base, key) in enumerate([(R, 'render'), (F, 'ref')]):
        p = r.get(key)
        if p and os.path.exists(os.path.join(base, p)): S.paste(fit(os.path.join(base, p), (CW, CH)), (j * CW, y))
        else: d.rectangle([j * CW, y, j * CW + CW - 1, y + CH - 1], fill=(60, 30, 30)); d.text((j * CW + 20, y + CH // 2), 'NO REFERENCE IN SETS' if key == 'ref' else 'NOT IN GAME', fill='white', font=font(22, True))
    x0 = CW * 2 + 14; sc = r['score']
    col = (220, 60, 50) if sc < 3 else (230, 160, 40) if sc < 5 else (90, 190, 90)
    d.text((x0, y + 4), r['cls'], fill='white', font=font(19, True))
    d.text((x0, y + 30), f'{sc}/10', fill=col, font=font(34, True))
    d.text((x0 + 110, y + 44), (r.get('ref') or 'missing').split('/')[0] + '/' + os.path.basename(r.get('ref') or '')[:34], fill=(170, 170, 170), font=font(12))
    ty = y + 82
    for k, g in enumerate(r['gaps'][:6]):
        for ln in textwrap.wrap(f'{k + 1}. {g}', 58):
            if ty > y + CH - 16: break
            d.text((x0, ty), ln, fill=(230, 230, 230), font=font(14)); ty += 18
q = 85
while True:
    b = io.BytesIO(); S.save(b, 'JPEG', quality=q, optimize=True)
    if b.tell() < 600 * 1024 or q < 30: break
    q -= 7
open(out, 'wb').write(b.getvalue()); print(out, S.size, b.tell() // 1024, 'KB q', q)
