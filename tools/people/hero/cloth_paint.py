"""Fabric textures painted by code: prints, weaves, stitching. Everything tiles; sizes are millimetres.

  floral_print(px, mm, palette, seed)  a small scattered floral, as from a rotary screen print on polyester
  weave(px, mm, kind)                  the thread structure as a normal map with height in alpha ('plain', 'twill')
  stitch_trim(px_w, px_h, ...)         a hem band: fold edge, one or two rows of lockstitch
"""
import numpy as np
from scipy import ndimage


def lin(c):
    c = np.asarray(c, float) / 255.0
    return np.where(c < 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x < 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def tile_noise(n, lo, hi, seed, slope=1.0):
    rng = np.random.default_rng(seed)
    f = np.fft.rfft2(rng.standard_normal((n, n)))
    fy = np.fft.fftfreq(n)[:, None]
    fx = np.fft.rfftfreq(n)[None, :]
    r = np.sqrt(fx * fx + fy * fy)
    r[0, 0] = 1e-9
    f *= ((r > 1.0 / hi) & (r < 1.0 / lo)) * r ** (-slope)
    o = np.fft.irfft2(f, s=(n, n))
    return o / max(o.std(), 1e-12)


def _stamp(canvas, alpha_fn, cx, cy, rad, colour, px):
    """Composite a shape (alpha_fn(dx, dy) in mm -> 0..1) centred at (cx, cy) mm, wrapping round the tile."""
    n = canvas.shape[0]
    r = int(np.ceil(rad * px)) + 2
    ix, iy = int(round(cx * px)), int(round(cy * px))
    xs = np.arange(ix - r, ix + r + 1)
    ys = np.arange(iy - r, iy + r + 1)
    dx = (xs + 0.5) / px - cx
    dy = (ys + 0.5) / px - cy
    DX, DY = np.meshgrid(dx, dy)
    a = np.clip(alpha_fn(DX, DY), 0, 1)
    col = colour(DX, DY) if callable(colour) else np.asarray(colour)[None, None, :]
    X, Y = np.meshgrid(xs % n, ys % n)
    canvas[Y, X] = canvas[Y, X] * (1 - a[..., None]) + col * a[..., None]


def floral_print(px_per_mm=12.8, size_mm=160.0, palette=None, seed=4):
    """Returns linear RGB (n, n, 3). A ground colour with scattered five-petal flowers, buds, leaves and specks."""
    rng = np.random.default_rng(seed)
    n = int(round(px_per_mm * size_mm))
    # colours of a blouse that has been through the wash a few hundred times: the ground has lost depth, the pinks
    # and yellows have gone chalky, nothing is brighter than the cloth's own white
    pal = palette or dict(ground=(88, 98, 124), petals=[(222, 214, 200), (200, 152, 144), (210, 188, 140), (228, 224, 216)], heart=(178, 142, 86), leaf=[(128, 146, 128), (110, 130, 120)], speck=(220, 216, 208), stem=(118, 136, 130))
    P = {k: (lin(v) if not isinstance(v, list) else [lin(c) for c in v]) for k, v in pal.items()}
    img = np.empty((n, n, 3))
    img[:] = P["ground"]
    soft = 0.12  # mm: how far the ink creeps at an edge

    def edge(d):  # d: signed distance-like (mm, + inside)
        return np.clip(d / soft + 0.5, 0, 1)

    # where things go: sprays of two or three flowers with leaves, spread evenly, every one at its own angle
    pts = []
    tries = 0
    while len(pts) < 26 and tries < 5000:
        tries += 1
        c = rng.uniform(0, size_mm, 2)
        if all(np.hypot(*(((c - q + size_mm / 2) % size_mm) - size_mm / 2)) > 24 for q in pts):
            pts.append(c)
    for c in pts:
        ang0 = rng.uniform(0, 2 * np.pi)
        k = rng.integers(1, 4)
        # stems first (under everything)
        heads = []
        for j in range(k):
            a = ang0 + rng.normal(0, 0.9) + j * 2.1
            L = rng.uniform(5, 12)
            h = c + L * np.array([np.cos(a), np.sin(a)])
            heads.append((h, a))
            wdt = 0.28

            def stem(DX, DY, a=a, L=L):
                # a gently curved line from the spray centre to the flower
                t = np.clip((DX * np.cos(a) + DY * np.sin(a)) / L, 0, 1)
                bend = 0.12 * L * np.sin(np.pi * t)
                px_ = t * L * np.cos(a) - bend * np.sin(a)
                py_ = t * L * np.sin(a) + bend * np.cos(a)
                return edge(wdt - np.hypot(DX - px_, DY - py_))

            _stamp(img, stem, c[0], c[1], L + 2, P["stem"], px_per_mm)
        # leaves
        for j in range(rng.integers(2, 5)):
            a = ang0 + rng.uniform(0, 2 * np.pi)
            L, Wd = rng.uniform(4.5, 8.5), rng.uniform(1.5, 2.6)
            off = rng.uniform(1.5, 6.0)
            lc = c + off * np.array([np.cos(a), np.sin(a)])
            colr = P["leaf"][rng.integers(0, 2)]

            def leaf(DX, DY, a=a, L=L, Wd=Wd):
                u = DX * np.cos(a) + DY * np.sin(a)
                v = -DX * np.sin(a) + DY * np.cos(a)
                t = np.clip(u / L, -0.2, 1.2)
                half = Wd * np.sin(np.pi * np.clip(t, 0, 1)) ** 0.8
                return edge(half - np.abs(v)) * (t > 0) * (t < 1)

            def leaf_col(DX, DY, a=a, colr=colr):
                v = -DX * np.sin(a) + DY * np.cos(a)
                rib = np.exp(-(v / 0.16) ** 2)[..., None]
                return colr[None, None, :] * (1 - 0.22 * rib) + 0.0

            _stamp(img, leaf, lc[0], lc[1], L + 1, leaf_col, px_per_mm)
        # flowers
        for h, a in heads:
            R = rng.uniform(3.6, 6.2)
            colr = P["petals"][rng.integers(0, len(P["petals"]))]
            ph = rng.uniform(0, 2 * np.pi)
            lob = rng.uniform(0.28, 0.42)
            reg = rng.normal(0, 0.12, 2)  # the screens never register exactly

            def flower(DX, DY, R=R, ph=ph, lob=lob):
                r = np.hypot(DX, DY)
                th = np.arctan2(DY, DX)
                rp = R * (1 - lob + lob * np.abs(np.cos(2.5 * (th - ph))) ** 0.6)
                return edge(rp - r)

            def flower_col(DX, DY, R=R, ph=ph, colr=colr):
                r = np.hypot(DX, DY)
                th = np.arctan2(DY, DX)
                # a second, darker screen draws the creases between petals and the shading toward the heart
                crease = np.exp(-((np.abs(np.cos(2.5 * (th - ph)))) / 0.10) ** 2) * np.clip(r / R, 0, 1)
                shade = 0.20 * np.exp(-(r / (0.45 * R)) ** 2) + 0.30 * crease
                return colr[None, None, :] * (1 - shade[..., None]) + P["ground"][None, None, :] * 0.25 * shade[..., None]

            _stamp(img, flower, h[0], h[1], R + 1, flower_col, px_per_mm)
            _stamp(img, lambda DX, DY, R=R: edge(0.20 * R - np.hypot(DX, DY)), h[0] + reg[0], h[1] + reg[1], R * 0.3 + 1, P["heart"], px_per_mm)
            for _ in range(5):  # stamens: dots round the heart
                aa = rng.uniform(0, 2 * np.pi)
                _stamp(img, lambda DX, DY: edge(0.22 - np.hypot(DX, DY)), h[0] + 0.33 * R * np.cos(aa), h[1] + 0.33 * R * np.sin(aa), 1, P["heart"] * 0.75, px_per_mm)
    # buds and specks between the sprays
    for _ in range(150):
        c = rng.uniform(0, size_mm, 2)
        if min(np.hypot(*(((c - q + size_mm / 2) % size_mm) - size_mm / 2)) for q in pts) < 13:
            continue
        if rng.random() < 0.35:
            R = rng.uniform(1.0, 1.7)
            colr = P["petals"][rng.integers(0, len(P["petals"]))]
            ph = rng.uniform(0, 6.28)
            _stamp(img, lambda DX, DY, R=R, ph=ph: edge(R * (0.7 + 0.3 * np.abs(np.cos(2 * (np.arctan2(DY, DX) - ph)))) - np.hypot(DX, DY)), c[0], c[1], R + 1, colr, px_per_mm)
        else:
            for _ in range(rng.integers(2, 5)):
                o = rng.normal(0, 1.6, 2)
                _stamp(img, lambda DX, DY: edge(rng.uniform(0.25, 0.42) - np.hypot(DX, DY)), c[0] + o[0], c[1] + o[1], 1, P["speck"], px_per_mm)
    # the ground is never perfectly even: dye take-up varies along the yarns, and the ink is thinner on thread tops
    yarn = ndimage.gaussian_filter(np.random.default_rng(seed + 1).standard_normal((n, n)), (0.6, 40), mode="wrap")
    yarn2 = ndimage.gaussian_filter(np.random.default_rng(seed + 2).standard_normal((n, n)), (40, 0.6), mode="wrap")
    img *= (1 + 0.035 * yarn / yarn.std() + 0.025 * yarn2 / yarn2.std() + 0.02 * tile_noise(n, 30, 300, seed + 3))[..., None]
    return np.clip(img, 0, 1)


def weave(px=512, size_mm=8.0, kind="plain", pitch_mm=0.2857, seed=2, relief=1.0):
    """Thread structure as (normal xyz in 0..1, height 0..1 in alpha). Tiles: the pitch is snapped to the tile."""
    nthreads = int(round(size_mm / pitch_mm))
    if kind == "plain":
        nthreads += nthreads % 2
    else:
        nthreads -= nthreads % 3
    p = px / nthreads  # pixels per thread
    g = (np.arange(px) + 0.5) / p
    U, V = np.meshgrid(g, g)
    iu, iv = np.floor(U).astype(int), np.floor(V).astype(int)
    fu, fv = U - iu - 0.5, V - iv - 0.5
    rng = np.random.default_rng(seed)
    wu = 1 + 0.10 * rng.standard_normal(nthreads)[iu % nthreads]  # threads differ in thickness
    wv = 1 + 0.10 * rng.standard_normal(nthreads)[iv % nthreads]
    warp_profile = np.sqrt(np.clip(1 - (fu / (0.46 * wu)) ** 2, 0, 1))  # warp threads run along v
    weft_profile = np.sqrt(np.clip(1 - (fv / (0.46 * wv)) ** 2, 0, 1))
    if kind == "plain":
        over = ((iu + iv) % 2) == 0  # warp on top in alternate cells
        wave_w = np.cos(np.pi * (V - 0.5 * ((iu % 2) == 0)))  # each warp rises and dips over the wefts
        wave_f = np.cos(np.pi * (U - 0.5 * ((iv % 2) == 1)))
    else:  # 2/1 twill: the warp floats over two wefts, stepping one thread each row: a diagonal rib
        k = (iu - iv) % 3
        over = k < 2
        wave_w = np.cos(2 * np.pi * ((V - iu) % 3 - 1.0) / 3)
        wave_f = np.cos(2 * np.pi * ((U - iv) % 3 - 2.5) / 3)
    hw = warp_profile * (0.62 + 0.38 * wave_w)
    hf = weft_profile * (0.62 + 0.38 * wave_f)
    h = np.maximum(hw, hf)
    top_is_warp = hw >= hf
    # fibres: fine streaks along each thread
    fib = np.where(top_is_warp, ndimage.gaussian_filter(rng.standard_normal((px, px)), (3.0, 0.5), mode="wrap"), ndimage.gaussian_filter(rng.standard_normal((px, px)), (0.5, 3.0), mode="wrap"))
    h = h + 0.05 * fib / fib.std()
    h = ndimage.gaussian_filter(h, 0.5, mode="wrap")
    h = (h - h.min()) / (h.max() - h.min())
    amp = 0.085 * relief  # mm: threads stand this proud
    k = px / size_mm
    hx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * k * amp
    hy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * k * amp
    nrm = np.stack([-hx, -hy, np.ones_like(h)], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    return np.concatenate([nrm * 0.5 + 0.5, h[..., None]], -1), nthreads


def stitch_trim(px_w=512, px_h=128, len_mm=40.0, width_mm=10.0, rows=(0.72,), stitch_mm=2.6, seed=3, fold_edge=True):
    """A band of hem seen from outside, tiling along u. v = 0 is the free (folded) edge.
    Returns (normal 0..1 (h, w, 3), mask (h, w): 1 on the thread)."""
    kx, ky = px_w / len_mm, px_h / width_mm
    x = (np.arange(px_w) + 0.5) / kx
    y = (np.arange(px_h) + 0.5) / ky
    X, Y = np.meshgrid(x, y)
    h = np.zeros((px_h, px_w))
    mask = np.zeros((px_h, px_w))
    if fold_edge:
        h += 0.25 * np.exp(-(Y / 0.5) ** 2)  # the fold stands a little proud, the hem's inner edge shows as a step
    nst = int(round(len_mm / stitch_mm))
    sl = len_mm / nst
    rng = np.random.default_rng(seed)
    for r in rows:
        yc = r * width_mm
        ph = (X / sl) % 1.0
        jit = 0.05 * rng.standard_normal(nst)[(X / sl).astype(int) % nst]
        # the thread lies on the cloth between needle holes and dives at each hole, pulling the cloth down
        on = np.sin(np.pi * ph) ** 0.35
        d = (Y - yc - jit)
        thread = np.exp(-(d / 0.16) ** 2) * on
        hole = np.exp(-(d / 0.25) ** 2) * np.exp(-((np.minimum(ph, 1 - ph) * sl) / 0.22) ** 2)
        pucker = np.exp(-(d / 0.9) ** 2)
        h += 0.18 * thread - 0.16 * hole - 0.10 * pucker
        mask = np.maximum(mask, thread)
        if fold_edge:
            h += 0.10 * bake_step(Y - (yc + 1.6), 0.35)
    hx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * kx
    hy = np.gradient(h, axis=0) * ky
    nrm = np.stack([-hx, -hy, np.ones_like(h)], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    return nrm * 0.5 + 0.5, np.clip(mask, 0, 1)


def bake_step(d, w):
    t = np.clip(-d / w * 0.5 + 0.5, 0, 1)
    return t * t * (3 - 2 * t)


def save_rgb(path, lin_rgb, quality=92):
    from PIL import Image
    Image.fromarray((srgb(lin_rgb) * 255 + 0.5).astype(np.uint8)).save(path, quality=quality, method=6)


def save_raw(path, arr01, lossless=False, quality=94):
    from PIL import Image
    a = (np.clip(arr01, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(a).save(path, lossless=lossless, quality=quality, method=6, exact=True)
