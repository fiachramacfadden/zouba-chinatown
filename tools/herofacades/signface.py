# The face of a vertical lightbox sign: characters stacked in framed panels (look of the v04 photo's sign).
#   python3 signface.py <units.json> <unit id> <out.png>
import json, sys
from PIL import Image, ImageDraw, ImageFont
cfg = json.load(open(sys.argv[1])); s = cfg['units'][sys.argv[2]].get('sign')
if not s: sys.exit(0)
FONTS = ['/System/Library/Fonts/STHeiti Medium.ttc', '/System/Library/Fonts/PingFang.ttc', '/System/Library/Fonts/Hiragino Sans GB.ttc']
f = None
for p in FONTS:
    try: f = ImageFont.truetype(p, 150); break
    except Exception: pass
cn = s['cn']; n = len(cn)
W, H = 256, 256 * n
im = Image.new('RGB', (W, H), s['bg']); d = ImageDraw.Draw(im)
for i, ch in enumerate(cn):
    y0 = i * 256
    d.rounded_rectangle((14, y0 + 14, W - 14, y0 + 242), 18, outline=s['fg'], width=6)
    d.ellipse((W - 40, y0 + 118, W - 22, y0 + 136), fill=s['fg'])
    d.text((W / 2, y0 + 128), ch, fill=s['fg'], font=f, anchor='mm')
im = im.transpose(Image.FLIP_TOP_BOTTOM).transpose(Image.FLIP_TOP_BOTTOM)
im.save(sys.argv[3])
print('sign', sys.argv[2], im.size)
