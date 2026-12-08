"""Contact sheet: one labelled grid from many screenshots.

  python3 tools/shots/sheet.py out.jpg <cols> <tile width px> img [img...]

Each image is "file" (label = file name) or "file=label". Needs Pillow (pip install pillow).
"""
import sys
from PIL import Image, ImageDraw
from _font import font

if len(sys.argv) < 5:
    sys.exit(__doc__)
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
items = [a.split('=', 1) if '=' in a else [a, a.split('/')[-1].rsplit('.', 1)[0]] for a in sys.argv[4:]]
ims = [Image.open(f).convert('RGB') for f, _ in items]
h = int(w * ims[0].height / ims[0].width)
rows = (len(ims) + cols - 1) // cols
lab = 30
S = Image.new('RGB', (cols * w, rows * (h + lab)), (16, 16, 16))
d = ImageDraw.Draw(S)
f = font(20)
for i, (im, (_, label)) in enumerate(zip(ims, items)):
    x, y = (i % cols) * w, (i // cols) * (h + lab)
    S.paste(im.resize((w, h)), (x, y + lab))
    d.text((x + 8, y + 5), label, fill=(242, 179, 61), font=f)
S.save(out, quality=86)
print(out, S.size)
