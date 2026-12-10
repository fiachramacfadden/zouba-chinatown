"""Draw a labelled pixel grid over a reference photo (for reading correspondence pixels by eye).
Output goes wherever you point it; never into the repo (reference photos are look-only).

    python3 tools/framematch/gridref.py <photo> <out.jpg> [step=100]
"""
import sys
from PIL import Image, ImageDraw, ImageFont

src, out = sys.argv[1], sys.argv[2]
step = int(sys.argv[3]) if len(sys.argv) > 3 else 100
im = Image.open(src).convert('RGB')
d = ImageDraw.Draw(im)
try:
    f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 14)
except OSError:
    f = ImageFont.load_default()
W, H = im.size
for x in range(0, W, step // 2):
    major = x % step == 0
    d.line([(x, 0), (x, H)], fill=(255, 255, 0) if major else (0, 255, 255), width=1)
    if major:
        for y in range(0, H, 300):
            d.text((x + 2, y + 2), str(x), fill=(255, 0, 255), font=f)
for y in range(0, H, step // 2):
    major = y % step == 0
    d.line([(0, y), (W, y)], fill=(255, 255, 0) if major else (0, 255, 255), width=1)
    if major:
        for x in range(0, W, 300):
            d.text((x + 2, y + 2), str(y), fill=(255, 0, 255), font=f)
im.save(out, quality=88)
