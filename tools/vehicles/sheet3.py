"""Before / after / reference sheet for one vehicle.

  python3 tools/vehicles/sheet3.py <out.jpg> <title> <note> <rows.json>

rows.json: [{"label": "...", "before": "path.png" | null, "after": "path.png", "ref": "photo.jpg" | null,
             "crop": [x0, y0, x1, y1] | null, "cite": "Commons title, date",
             "reflabel": "heading for the third tile (optional)"}, ...]
The reference photographs are read from outside the repository (a look-only checkout); only the cropped,
reduced tile goes into the sheet. Keeps the JPEG under 600 KB. Needs Pillow.
"""
import io, json, os, sys
from PIL import Image, ImageDraw, ImageFont

out, title, note, rows_file = sys.argv[1:5]
rows = json.load(open(rows_file))
TW = int(os.environ.get('TILE', 560))
TH = TW * 10 // 16

def font(n):
    for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'):
        if os.path.exists(p):
            return ImageFont.truetype(p, n)
    return ImageFont.load_default()

def fit(im):
    """Letterbox into a TW x TH tile."""
    k = min(TW / im.width, TH / im.height)
    im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    t = Image.new('RGB', (TW, TH), (10, 10, 10))
    t.paste(im, ((TW - im.width) // 2, (TH - im.height) // 2))
    return t

def tile(path, crop=None, missing='not rendered'):
    if not path or not os.path.exists(path):
        t = Image.new('RGB', (TW, TH), (34, 34, 34))
        ImageDraw.Draw(t).text((16, 16), missing, fill=(190, 190, 190), font=font(15))
        return t
    im = Image.open(path).convert('RGB')
    if crop:
        im = im.crop(tuple(crop))
    return fit(im)

head, lab = 78, 40
S = Image.new('RGB', (3 * TW, head + len(rows) * (TH + lab)), (18, 18, 18))
d = ImageDraw.Draw(S)
d.text((12, 8), title, fill=(245, 245, 245), font=font(24))
d.text((12, 44), note, fill=(242, 179, 61), font=font(13))
for r, row in enumerate(rows):
    y = head + r * (TH + lab)
    S.paste(tile(row.get('before'), None, 'no render from this camera before'), (0, y + lab))
    S.paste(tile(row.get('after')), (TW, y + lab))
    S.paste(tile(row.get('ref'), row.get('crop'), row.get('noref', 'no photograph of this view in the reference set')), (2 * TW, y + lab))
    d.text((8, y + 4), f"{row['label']}  ·  before", fill=(200, 200, 200), font=font(14))
    d.text((TW + 8, y + 4), f"{row['label']}  ·  after", fill=(200, 200, 200), font=font(14))
    d.text((2 * TW + 8, y + 4), row.get('reflabel', 'reference photograph (crop)'), fill=(200, 200, 200), font=font(14))
    d.text((2 * TW + 8, y + 22), row.get('cite', ''), fill=(150, 150, 150), font=font(11))
q = 86
while True:
    buf = io.BytesIO()
    S.save(buf, 'JPEG', quality=q, optimize=True)
    if buf.tell() < 590_000 or q <= 36:
        break
    q -= 4
os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
open(out, 'wb').write(buf.getvalue())
print(out, S.size, f'{buf.tell() // 1024} KB q{q}')
