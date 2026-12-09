"""Before / after sheet for one vehicle: the same fixed cameras side by side.

  python3 tools/vehicles/sheet.py <out.jpg> <title> <header note> <beforeDir> <afterDir> <vehicle> [cams]

Keeps the JPEG under 600 KB (quality stepped down until it fits). Needs Pillow.
"""
import io, os, sys
from PIL import Image, ImageDraw, ImageFont

out, title, note, bdir, adir, v = sys.argv[1:7]
cams = (sys.argv[7] if len(sys.argv) > 7 else 'front34,side,rear34,front,driver,wheel,interior').split(',')
TW = int(os.environ.get('TILE', 640))

def font(n):
    for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'):
        if os.path.exists(p):
            return ImageFont.truetype(p, n)
    return ImageFont.load_default()

def tile(d, cam):
    p = os.path.join(d, f'{v}_{cam}.png')
    if not os.path.exists(p):
        im = Image.new('RGB', (1600, 1000), (40, 40, 40))
        ImageDraw.Draw(im).text((40, 40), 'not rendered', fill=(200, 200, 200), font=font(48))
        return im
    return Image.open(p).convert('RGB')

single = bdir == '-'
cols = 1 if single else 2
th = TW * 1000 // 1600
head, lab = 84, 26
S = Image.new('RGB', (cols * TW, head + len(cams) * (th + lab)), (18, 18, 18))
d = ImageDraw.Draw(S)
d.text((12, 8), title, fill=(245, 245, 245), font=font(26))
d.text((12, 46), note, fill=(242, 179, 61), font=font(15))
for r, cam in enumerate(cams):
    y = head + r * (th + lab)
    for c, (dd, name) in enumerate(([(adir, 'after')] if single else [(bdir, 'before'), (adir, 'after')])):
        S.paste(tile(dd, cam).resize((TW, th), Image.LANCZOS), (c * TW, y + lab))
        d.text((c * TW + 8, y + 4), f'{cam}  ·  {name}', fill=(200, 200, 200), font=font(15))
q = 88
while True:
    buf = io.BytesIO()
    S.save(buf, 'JPEG', quality=q, optimize=True)
    if buf.tell() < 590_000 or q <= 40:
        break
    q -= 4
os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
open(out, 'wb').write(buf.getvalue())
print(out, S.size, f'{buf.tell() // 1024} KB q{q}')
