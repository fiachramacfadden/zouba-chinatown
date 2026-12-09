"""Tone statistics of renders against dated photos, for choosing the tone curve.

  python3 tools/shots/tone_stats.py <image> [...]

Per image: luminance percentiles (5, 25, 50, 75, 95, of 255, Rec.709 weights on the sRGB values), the share of
clipped pixels (any channel >= 250), mean HSV saturation and mean saturation of the brightest fifth (a tone curve
that desaturates highlights, like AgX, shows there). The top 12% of a frame (mostly sky in street views) and the
HUD corners are left out so the street itself is compared. Needs Pillow and numpy.
"""
import sys
import numpy as np
from PIL import Image

rows = []
for path in sys.argv[1:]:
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    h, w, _ = im.shape
    im = im[int(h * 0.12):int(h * 0.9), int(w * 0.05):int(w * 0.95)]
    L = im[..., 0] * 0.2126 + im[..., 1] * 0.7152 + im[..., 2] * 0.0722
    mx = im.max(-1)
    mn = im.min(-1)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0)
    p = np.percentile(L, [5, 25, 50, 75, 95])
    hi = L >= np.percentile(L, 80)
    rows.append((path.split('/')[-1][:48], *[round(x) for x in p], round(float((mx >= 250).mean()) * 100, 1), round(float(sat.mean()), 3), round(float(sat[hi].mean()), 3)))
print(f"{'image':48} {'p5':>4} {'p25':>4} {'p50':>4} {'p75':>4} {'p95':>4} {'clip%':>6} {'sat':>6} {'satHi':>6}")
for r in rows:
    print(f"{r[0]:48} {r[1]:4} {r[2]:4} {r[3]:4} {r[4]:4} {r[5]:4} {r[6]:6} {r[7]:6} {r[8]:6}")
