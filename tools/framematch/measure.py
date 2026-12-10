"""Image measurements used by the frame-match sheets and the photo-camera calibration.

Everything works on 8-bit sRGB frames as they are seen (the reference JPEGs, the game's screenshots).
Renders are measured after the same JPEG re-encode the references went through (quality 88), so the
noise numbers compare like with like: Wikimedia's 1280 px thumbnails are downscaled and JPEG-compressed,
which removes most single-pixel noise.
"""
import io
import numpy as np
from PIL import Image

LW = np.array([0.2126, 0.7152, 0.0722], np.float32)


def arr(im):
    return np.asarray(im.convert('RGB'), dtype=np.float32) / 255


def jpeg(im, q=88):
    b = io.BytesIO()
    im.convert('RGB').save(b, 'JPEG', quality=q)
    b.seek(0)
    return Image.open(b).convert('RGB')


def luma(a):
    return a @ LW


def box3(x):
    p = np.pad(x, 1, mode='edge')
    return sum(p[i:i + x.shape[0], j:j + x.shape[1]] for i in range(3) for j in range(3)) / 9


# ---------------------------------------------------------------- regions (the sheet numbers)

REGIONS = {'top': (0, 1 / 3), 'middle': (1 / 3, 2 / 3), 'bottom': (2 / 3, 1)}


def region_stats(im):
    """Per region (top/middle/bottom third, and the whole frame): mean luma 0-255, mean RGB, contrast spread
    (p95 - p5 luma), mean saturation (HSV-style, 0-1)."""
    a = arr(im)
    H = a.shape[0]
    out = {}
    for name, (y0, y1) in list(REGIONS.items()) + [('frame', (0, 1))]:
        r = a[int(y0 * H):int(y1 * H)]
        l = luma(r)
        mx, mn = r.max(-1), r.min(-1)
        sat = (mx - mn) / np.maximum(mx, 1e-3)
        out[name] = {
            'L': round(float(l.mean() * 255), 1),
            'rgb': [round(float(v * 255), 1) for v in r.reshape(-1, 3).mean(0)],
            'spread': round(float((np.percentile(l, 95) - np.percentile(l, 5)) * 255), 1),
            'sat': round(float(sat.mean()), 3),
        }
    return out


# ---------------------------------------------------------------- noise

def flat_blocks(a, bs=8, keep=0.12):
    """Blocks with the least structure: lowest variance of the 3x3-smoothed luma (texture), not of the noise."""
    l = luma(a)
    sm = box3(l)
    H, W = (l.shape[0] // bs) * bs, (l.shape[1] // bs) * bs
    v = sm[:H, :W].reshape(H // bs, bs, W // bs, bs).var(axis=(1, 3))
    m = sm[:H, :W].reshape(H // bs, bs, W // bs, bs).mean(axis=(1, 3))
    thr = np.quantile(v, keep)
    return [(i * bs, j * bs) for i, j in zip(*np.where(v <= thr))], m


def noise_profile(im, bs=8):
    """Residual noise (luma minus its 3x3 mean, in 0-255) against brightness, from the flattest blocks.
    Returns {bin centre: sigma} for luma bins of width 0.1, and the spectral 'grain' ratio:
    noise power above 0.33 cycles/px over the power between 0.08 and 0.33 (lower = coarser grain)."""
    a = arr(im)
    l = luma(a)
    res = l - box3(l)
    blocks, _ = flat_blocks(a, bs)
    bins = {}
    hi = lo = 0.0
    fy = np.fft.fftfreq(bs)[:, None]
    fx = np.fft.fftfreq(bs)[None, :]
    fr = np.sqrt(fx * fx + fy * fy)
    for (y, x) in blocks:
        r = res[y:y + bs, x:x + bs]
        mean = l[y:y + bs, x:x + bs].mean()
        bins.setdefault(min(9, int(mean * 10)), []).append(r.std() * 255 * 1.125)  # 1.125: the 3x3 mean removes 1/9 of the variance
        P = np.abs(np.fft.fft2(r - r.mean())) ** 2
        hi += P[fr > 0.33].sum()
        lo += P[(fr > 0.08) & (fr <= 0.33)].sum()
    prof = {round(k / 10 + 0.05, 2): round(float(np.median(v)), 2) for k, v in sorted(bins.items()) if len(v) >= 6}
    return prof, (round(float(hi / lo), 3) if lo > 0 else None)


# ---------------------------------------------------------------- vignette

def radial_profile(im, nb=10):
    """Mean luma by normalised radius (0 centre, 1 corner), left-right symmetric, divided by the centre bin."""
    a = luma(arr(im.resize((320, round(320 * im.size[1] / im.size[0])))))
    H, W = a.shape
    y, x = np.mgrid[0:H, 0:W]
    r = np.hypot((x + 0.5 - W / 2) / (W / 2), (y + 0.5 - H / 2) / (H / 2)) / np.sqrt(2)
    prof = np.array([a[(r >= i / nb) & (r < (i + 1) / nb)].mean() if ((r >= i / nb) & (r < (i + 1) / nb)).any() else np.nan for i in range(nb)])
    return prof / prof[0]


def horizontal_falloff(im):
    """Luma of the outer tenth of the frame, left and right, against the central fifth, row by row.
    Rows are compared with themselves, so sky-above-ground does not count as vignette."""
    a = luma(arr(im.resize((320, round(320 * im.size[1] / im.size[0])))))
    W = a.shape[1]
    c = a[:, int(W * 0.4):int(W * 0.6)].mean(1)
    e = (a[:, :int(W * 0.1)].mean(1) + a[:, -int(W * 0.1):].mean(1)) / 2
    ok = c > 0.08
    return float(np.median(e[ok] / c[ok])) if ok.any() else None


# ---------------------------------------------------------------- highlights

def highlight_stats(im):
    """Share of clipped pixels (any channel >= 250/255), share of near-white (luma > 0.9), and the mean
    saturation of the brightest pixels (luma 0.8-0.95) against the mid-tones (0.35-0.6): a camera's
    highlight shoulder desaturates bright colours, a renderer with a hard clip keeps them saturated."""
    a = arr(im)
    l = luma(a)
    mx, mn = a.max(-1), a.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-3)
    clip = float((a.max(-1) >= 250 / 255).mean())
    hi = (l > 0.8) & (l < 0.95)
    mid = (l > 0.35) & (l < 0.6)
    return {
        'clipped': round(clip, 4),
        'near_white': round(float((l > 0.9).mean()), 4),
        'sat_hi': round(float(sat[hi].mean()), 3) if hi.sum() > 200 else None,
        'sat_mid': round(float(sat[mid].mean()), 3) if mid.sum() > 200 else None,
        'p99': round(float(np.percentile(l, 99) * 255), 1),
    }


# ---------------------------------------------------------------- chromatic aberration

def ca_estimate(im):
    """Lateral CA: the radial shift (px) of red against blue at strong edges in the outer ring of the frame,
    by 1-D least squares on the radial gradient. Returns the shift extrapolated to the corner (r = 1)."""
    a = arr(im)
    H, W = a.shape[:2]
    R, G, B = a[..., 0], a[..., 1], a[..., 2]
    gy, gx = np.gradient(G)
    y, x = np.mgrid[0:H, 0:W]
    dx, dy = (x - W / 2), (y - H / 2)
    rn = np.hypot(dx, dy) / np.hypot(W / 2, H / 2)
    ux, uy = dx / np.maximum(np.hypot(dx, dy), 1), dy / np.maximum(np.hypot(dx, dy), 1)
    gr = gx * ux + gy * uy  # radial gradient of green
    sel = (rn > 0.6) & (np.abs(gr) > 0.08)
    if sel.sum() < 300:
        return None
    # R(p) ~ G(p - s_r * u)  ->  R - G ~ -s_r * dG/dr ; same for B; report s_r - s_b at r = 1 (shift ~ r^3)
    w = rn[sel] ** 3
    g = gr[sel] * w
    sr = -float(((R - G)[sel] * g).sum() / (g * g * 1).sum()) if (g * g).sum() > 0 else 0
    sb = -float(((B - G)[sel] * g).sum() / (g * g).sum()) if (g * g).sum() > 0 else 0
    return round(sr - sb, 2)


# ---------------------------------------------------------------- white balance

def neutral_cast(im):
    """Chromaticity of bright, nearly neutral pixels (white walls, cloud, shutters in sun): r/g and b/g.
    1.0/1.0 is a neutral white balance; a warm cast shows as r/g > 1, b/g < 1."""
    a = arr(im)
    l = luma(a)
    mx, mn = a.max(-1), a.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-3)
    sel = (l > 0.45) & (l < 0.97) & (sat < 0.15)
    if sel.sum() < 200:
        sel = (l > 0.25) & (sat < 0.25)
    if sel.sum() < 200:
        return None
    m = a[sel].mean(0)
    return [round(float(m[0] / m[1]), 3), round(float(m[2] / m[1]), 3)]


def all_stats(im, recompress=False):
    if recompress:
        im = jpeg(im)
    np_, grain = noise_profile(im)
    return {
        'regions': region_stats(im),
        'noise': np_,
        'grain_ratio': grain,
        'vignette_edge_ratio': horizontal_falloff(im),
        'highlights': highlight_stats(im),
        'ca_px': ca_estimate(im),
        'neutral_rb': neutral_cast(im),
    }
