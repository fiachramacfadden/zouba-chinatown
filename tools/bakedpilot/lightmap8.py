"""Lightmap PNG (as written by bake.py) -> 8-bit straight-alpha PNG for toktx.

  python3 lightmap8.py <in.png> <out.png> [--unpremultiplied] [--despeckle]

--unpremultiplied repairs files written by the first bake.py (Blender's PNG writer divides RGB by alpha
on save: where the alpha held the direct sun or the occlusion, RGB came out as RGB / alpha, clipped at 1).
The true RGB is stored * alpha where alpha > 0 (alpha = 0 texels were written unchanged); texels that
clipped are filled with the mean of their valid neighbours. bake.py now writes straight PNGs with Pillow.

--despeckle (sun-bounce map): at 96 samples single very bright bounce paths off the sunlit street were
grown into saturated blobs by the denoiser. Bounce light cannot exceed about 2 units of irradiance here
(sun 3.6 x the brightest surface albedo, plus a second bounce), and it is smooth: the map is capped at
E = 2 and any texel above twice its 65-texel neighbourhood mean is replaced by that mean. The lasting fix
is more samples or a lower indirect clamp in bake.py.
"""
import sys

import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
fix = '--unpremultiplied' in sys.argv
a = np.asarray(Image.open(src).convert('RGBA')).astype(np.float32) / 255.0
if fix:
    rgb, al = a[..., :3], a[..., 3:4]
    clipped = (rgb.max(axis=2, keepdims=True) >= 254.5 / 255) & (al > 0) & (al < 0.999)
    rgb = np.where(al > 0, rgb * al, rgb)
    valid = (~clipped[..., 0]).astype(np.float32)
    h, w = valid.shape
    filled = rgb.copy()
    for r in (2, 4, 8, 16):
        if not clipped.any():
            break
        def box(x):
            c = np.cumsum(np.cumsum(np.pad(x, ((1, 0), (1, 0))), 0), 1)
            y0 = np.clip(np.arange(h) - r, 0, h); y1 = np.clip(np.arange(h) + r + 1, 0, h)
            x0 = np.clip(np.arange(w) - r, 0, w); x1 = np.clip(np.arange(w) + r + 1, 0, w)
            return c[y1][:, x1] - c[y0][:, x1] - c[y1][:, x0] + c[y0][:, x0]
        n = box(valid)
        for ch in range(3):
            m = box(filled[..., ch] * valid) / np.maximum(n, 1)
            filled[..., ch] = np.where(clipped[..., 0] & (n > 0), m, filled[..., ch])
        newly = clipped[..., 0] & (n > 0)
        valid = np.maximum(valid, newly.astype(np.float32))
        clipped = clipped & ~newly[..., None]
    a[..., :3] = filled
    print('repaired', src)
if '--despeckle' in sys.argv:
    E = (a[..., :3] ** 2) * 8.0
    L = E.mean(axis=2)
    cap = np.minimum(1.0, 2.0 / np.maximum(E.max(axis=2), 1e-6))
    E *= cap[..., None]
    L = E.mean(axis=2)
    h, w = L.shape
    cov = (a[..., 3] >= 0).astype(np.float64) * (L > 1e-6)
    def boxr(x, r):
        c = np.cumsum(np.cumsum(np.pad(x, ((1, 0), (1, 0))), 0), 1)
        y0 = np.clip(np.arange(h) - r, 0, h); y1 = np.clip(np.arange(h) + r + 1, 0, h)
        x0 = np.clip(np.arange(w) - r, 0, w); x1 = np.clip(np.arange(w) + r + 1, 0, w)
        return c[y1][:, x1] - c[y0][:, x1] - c[y1][:, x0] + c[y0][:, x0]
    n_fixed = 0
    for it in range(2):
        m = boxr(L * cov, 32) / np.maximum(boxr(cov, 32), 1)
        bad = (L > 2.0 * m + 0.05) & (cov > 0)
        n_fixed += int(bad.sum())
        E *= np.where(bad, m / np.maximum(L, 1e-6), 1.0)[..., None]
        L = E.mean(axis=2)
    a[..., :3] = np.sqrt(np.clip(E / 8.0, 0, 1))
    print('despeckled', src, 'capped', int((cap < 1).sum()), 'outliers', n_fixed)
Image.fromarray(np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8), 'RGBA').save(dst)
