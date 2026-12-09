"""Leaf atlases and bark textures, drawn by code (numpy + Pillow; no Blender needed).

leaf_atlas(sp)  -> RGBA image, 2 x 2 cells: mature, older/darker, young flush, ageing (yellowing,
                   insect-chewed). Each cell holds one whole leaf (a compound leaf with its rachis,
                   or a simple leaf with its petiole; for palms one pinna), petiole at the bottom
                   centre of the cell, tip toward the top. Colour is dilated past the outline so
                   mip levels never bleed dark fringes.
bark_set(sp)    -> (albedo RGB, normal RGB), tileable in both directions (periodic noise made in the
                   frequency domain), +v up the trunk.
"""
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

# ------------------------------------------------------------------ periodic noise


def pnoise(n, scale_u, scale_v, rng, octaves=1, gain=0.5):
    """tileable band-limited noise, n x n, features ~ n/scale px across (u) and n/scale_v (v)"""
    out = np.zeros((n, n))
    amp = 1.0
    fy = np.fft.fftfreq(n)[:, None] * n
    fx = np.fft.fftfreq(n)[None, :] * n
    for o in range(octaves):
        su, sv = scale_u * 2 ** o, scale_v * 2 ** o
        filt = np.exp(-((fx / su) ** 2 + (fy / sv) ** 2))
        w = rng.normal(size=(n, n))
        f = np.real(np.fft.ifft2(np.fft.fft2(w) * filt))
        f /= f.std() + 1e-9
        out += f * amp
        amp *= gain
    return out / (out.std() + 1e-9)


def pvoronoi(n, cells_u, cells_v, rng):
    """tileable Voronoi: distance to nearest and second-nearest feature (F1, F2), cell id"""
    m = cells_u * cells_v
    pts = np.stack([rng.random(m) * n, rng.random(m) * n], 1)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    f1 = np.full((n, n), 1e9, np.float32)
    f2 = np.full((n, n), 1e9, np.float32)
    cid = np.zeros((n, n), np.int32)
    sx = n / cells_u
    sy = n / cells_v
    for i, (px, py) in enumerate(pts):
        dx = np.abs(xx - px)
        dx = np.minimum(dx, n - dx) / sx
        dy = np.abs(yy - py)
        dy = np.minimum(dy, n - dy) / sy
        d = np.sqrt(dx * dx + dy * dy)
        closer = d < f1
        f2 = np.where(closer, f1, np.minimum(f2, d))
        cid = np.where(closer, i, cid)
        f1 = np.where(closer, d, f1)
    return f1, f2, cid


def height_to_normal(h, strength):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * strength
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * strength
    nz = np.ones_like(h)
    # image rows run down; +v is up the trunk, so the y slope flips
    nn = np.stack([-gx, gy, nz], -1)
    nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
    return ((nn * 0.5 + 0.5) * 255).astype(np.uint8)


def _lerp3(a, b, t):
    a = np.asarray(a, float) / 255
    b = np.asarray(b, float) / 255
    return a + (b - a) * t[..., None]


def bark_set(sp, n=1024, seed=7):
    rng = np.random.default_rng(seed)
    b = sp["bark"]
    pat = b["pattern"]
    lich_n = pnoise(n, 6, 6, rng, 3)
    if pat in ("fissured", "deepfissure", "furrowed"):
        # long ridges along the trunk, interlacing: ridged noise stretched along v
        su, sv = {"fissured": (16, 3), "deepfissure": (11, 2.2), "furrowed": (20, 2.5)}[pat]
        a = pnoise(n, su, sv, rng, 3, 0.45)
        warp = pnoise(n, 4, 4, rng, 2)
        a = np.roll(a, 0, 0) + 0.35 * warp
        ridge = 1 - np.abs(np.tanh(a * 0.9))
        fiss = np.clip((ridge - 0.12) / 0.5, 0, 1) ** (0.6 if pat == "deepfissure" else 0.9)
        breaks = pnoise(n, 10, 22, rng, 2)
        plates = np.clip(fiss * (1 - 0.35 * np.clip(breaks - 1.0, 0, 1)), 0, 1)
        fine = pnoise(n, 90, 25, rng, 2)
        h = plates + 0.06 * fine
        t = np.clip(0.15 + 0.85 * h + 0.08 * fine, 0, 1)
        col = np.where(t[..., None] < 0.5, _lerp3(b["dark"], b["base"], t * 2), _lerp3(b["base"], b["light"], (t - 0.5) * 2))
        strength = 14 * b["relief"]
    elif pat == "flaky":
        f1, f2, cid = pvoronoi(n, 9, 14, rng)
        edge = np.clip((f2 - f1) * 6, 0, 1)
        tone = (np.sin(cid * 12.9898) * 43758.5453) % 1
        fine = pnoise(n, 70, 40, rng, 2)
        h = edge * (0.6 + 0.4 * tone) + 0.05 * fine
        t = np.clip(0.25 + 0.6 * tone + 0.1 * fine, 0, 1)
        col = np.where(t[..., None] < 0.5, _lerp3(b["dark"], b["base"], t * 2), _lerp3(b["base"], b["light"], (t - 0.5) * 2))
        col *= (0.55 + 0.45 * edge)[..., None]
        strength = 10 * b["relief"]
    elif pat == "smooth":
        mott = pnoise(n, 8, 5, rng, 3)
        fine = pnoise(n, 120, 60, rng, 2)
        # lenticels: short horizontal dashes
        f1, f2, cid = pvoronoi(n, 40, 70, rng)
        lent = np.clip(1 - f1 * 3.2, 0, 1) * ((cid % 3) == 0)
        h = 0.5 + 0.05 * fine - 0.25 * lent + 0.05 * mott
        t = np.clip(0.5 + 0.18 * mott + 0.05 * fine, 0, 1)
        col = np.where(t[..., None] < 0.5, _lerp3(b["dark"], b["base"], t * 2), _lerp3(b["base"], b["light"], (t - 0.5) * 2))
        col = col * (1 - 0.35 * lent[..., None])
        strength = 6 * b["relief"]
    elif pat == "palm":
        yy = np.mgrid[0:n, 0:n][0] / n
        rings = 0.5 + 0.5 * np.cos(yy * 2 * math.pi * 7 + 0.3 * pnoise(n, 3, 3, rng))
        rings = rings ** 6
        fine = pnoise(n, 60, 90, rng, 2)
        mott = pnoise(n, 5, 5, rng, 2)
        h = 0.5 - 0.3 * rings + 0.04 * fine
        t = np.clip(0.55 + 0.15 * mott + 0.06 * fine - 0.25 * rings, 0, 1)
        col = np.where(t[..., None] < 0.5, _lerp3(b["dark"], b["base"], t * 2), _lerp3(b["base"], b["light"], (t - 0.5) * 2))
        strength = 8 * b["relief"]
    else:
        raise ValueError(pat)
    # crustose lichen patches and a little algal green, as on every street trunk here
    lich = np.clip((lich_n - 1.0) * 1.5, 0, 1)
    col = col * (1 - 0.45 * lich[..., None]) + np.array([0.58, 0.6, 0.54]) * 0.45 * lich[..., None]
    alg = np.clip((pnoise(n, 4, 4, rng, 2) - 0.8), 0, 1)
    col = col * (1 - 0.25 * alg[..., None]) + np.array([0.2, 0.24, 0.14]) * 0.25 * alg[..., None]
    alb = (np.clip(col, 0, 1) ** 1.0 * 255).astype(np.uint8)
    nor = height_to_normal(h, strength)
    return Image.fromarray(alb, "RGB"), Image.fromarray(nor, "RGB")


# ------------------------------------------------------------------ leaves


def _blade(length, width, widest=0.45, tip=0.2, base=0.5, steps=28):
    """leaf outline (closed polygon) along +y from (0,0) to (0,length)"""
    left, right = [], []
    for i in range(steps + 1):
        t = i / steps
        # width profile: sin-ish with the widest point at `widest`, acuminate tip, rounded base
        if t < widest:
            w = math.sin(t / widest * math.pi / 2) ** base
        else:
            w = math.cos((t - widest) / (1 - widest) * math.pi / 2) ** (1 + tip * 2)
        w *= width / 2
        left.append((-w, t * length))
        right.append((w, t * length))
    return right + left[::-1]


def _halfw(t, width, widest=0.45, tip=0.2, base=0.5):
    if t < widest:
        w = math.sin(t / widest * math.pi / 2) ** base
    else:
        w = math.cos((t - widest) / (1 - widest) * math.pi / 2) ** (1 + tip * 2)
    return w * width / 2


def _xf(pts, ox, oy, ang, s=1.0):
    c, si = math.cos(ang), math.sin(ang)
    return [(ox + s * (x * c - y * si), oy + s * (x * si + y * c)) for x, y in pts]


class Painter:
    def __init__(self, size, rng):
        self.S = size
        self.img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.img)
        self.rng = rng

    def leaflet(self, ox, oy, ang, length, width, col, chew=False, widest=0.45, tip=0.25):
        """a leaflet with midrib and looping secondary veins; (ox, oy) is its base, ang from +y"""
        rng = self.rng
        jit = rng.normal(0, 0.06, 3)
        c = np.clip(np.array(col) * (1 + jit[0]) + np.array([jit[1], jit[2], 0]) * 18, 0, 255)
        poly = _xf(_blade(length, width, widest, tip), ox, oy, ang)
        if chew and rng.random() < 0.5:
            # an insect bite: a notch cut from one edge
            k = rng.integers(6, len(poly) // 2 - 4)
            cx, cy = poly[k]
            poly = poly[:k] + [((cx + ox) * 0.5 + (cx - ox) * 0.1, (cy + oy) * 0.5)] + poly[k + 2:]
        self.d.polygon(poly, fill=tuple(int(v) for v in c) + (255,))
        # midrib (paler) and secondaries
        vein = tuple(int(min(255, v * 1.22 + 10)) for v in c) + (255,)
        tipx, tipy = _xf([(0, length * 0.97)], ox, oy, ang)[0]
        self.d.line([(ox, oy), (tipx, tipy)], fill=vein, width=max(1, int(width * 0.06)))
        nv = 7
        for i in range(1, nv):
            t = i / nv * 0.9
            for side in (-1, 1):
                a0 = _xf([(0, t * length)], ox, oy, ang)[0]
                t2 = min(0.97, t + 0.1)
                wl = _halfw(t2, width, widest, tip) * 0.8
                a1 = _xf([(side * wl, t2 * length)], ox, oy, ang)[0]
                self.d.line([a0, a1], fill=vein[:3] + (200,), width=max(1, int(width * 0.025)))

    def rachis(self, pts, col, w):
        self.d.line(pts, fill=tuple(int(v) for v in col) + (255,), width=max(1, int(w)), joint="curve")


def _leaf_cell(sp, P, x0, y0, S, col, kind_age):
    """draw one whole leaf into the cell with lower-left (x0, y0) in image coordinates (y down)"""
    L = sp["leaf"]
    rng = P.rng
    kind = L["kind"]
    bx, by = x0 + S / 2, y0 + S - S * 0.03
    chew = kind_age == 3
    stalk = tuple(int(v * 0.8) for v in col)
    if kind == "simple":
        # a leafy twig: small simple leaves are drawn as sprays (leaves crowded toward the tip)
        wid = 0.6 if sp["sci"].startswith("Planch") else 0.45
        top = by - S * 0.62
        P.rachis([(bx, by), (bx + S * 0.02, top)], tuple(int(v * 0.55) for v in stalk), S * 0.012)
        n = 9
        for i in range(n):
            t = i / (n - 1)
            yy = by + (top - by) * (0.25 + 0.75 * t)
            side = -1 if i % 2 else 1
            ln = S * (0.36 + 0.1 * t) * rng.uniform(0.85, 1.1)
            ang = math.pi + side * math.radians(70 - 45 * t + rng.normal() * 8)
            c = col if rng.random() > 0.15 else tuple(v * 0.85 for v in col)
            P.leaflet(bx, yy, ang, ln, ln / L["lw"], c, chew and i % 3 == 0, widest=wid)
        P.leaflet(bx + S * 0.02, top + S * 0.02, math.pi, S * 0.38, S * 0.38 / L["lw"], col, False, widest=wid)
    elif kind == "pinnate":
        n = L["leaflets"]
        top = by - S * 0.95
        P.rachis([(bx, by), (bx + rng.normal() * S * 0.01, top + S * 0.12)], stalk, S * 0.01)
        pairs = n // 2
        ll = S * 0.3 if n <= 9 else S * 0.22
        lw = ll / L["lw"]
        for i in range(pairs):
            t = 0.16 + 0.68 * i / max(1, pairs - 1 if n % 2 else pairs)
            yy = by + (top + S * 0.12 - by) * t
            for side in (-1, 1):
                off = 0.03 * side * S if i % 2 else 0
                P.leaflet(bx, yy + off, math.pi + side * math.radians(58 - 10 * t), ll * (0.8 + 0.3 * t), lw * (0.8 + 0.3 * t), col, chew)
        if n % 2:
            P.leaflet(bx, top + S * 0.14, math.pi, ll, lw, col, chew)
    elif kind == "bipinnate":
        top = by - S * 0.95
        P.rachis([(bx, by), (bx, top + S * 0.05)], stalk, S * 0.008)
        pinnae = 4 if L["leaflets"] <= 4 else 6
        for i in range(pinnae):
            t = 0.2 + 0.75 * i / (pinnae - 1)
            yy = by + (top - by) * t
            for side in (-1, 1):
                ang = side * math.radians(62 - 25 * t)
                plen = S * (0.42 - 0.18 * t)
                ex, ey = bx + math.sin(ang) * plen, yy - math.cos(ang) * plen
                P.rachis([(bx, yy), (ex, ey)], stalk, S * 0.004)
                nl = max(3, int(L["leaflets"] * 1.6))
                ll = plen * (0.38 if L["leaflets"] > 4 else 0.55)
                for j in range(nl):
                    u = (j + 0.6) / (nl + 0.2)
                    px, py = bx + (ex - bx) * u, yy + (ey - yy) * u
                    for s2 in (-1, 1):
                        P.leaflet(px, py, math.pi + ang + s2 * math.radians(70), ll * (1.0 - 0.3 * u), ll / L["lw"] * (1.0 - 0.3 * u), col, chew, widest=0.5, tip=0.0)
    elif kind == "palmate":
        hub = (bx, by - S * 0.32)
        P.rachis([(bx, by), hub], stalk, S * 0.012)
        n = L["leaflets"]
        for i in range(n):
            a = math.pi + (i - (n - 1) / 2) * math.radians(44)
            ln = S * (0.6 if i == n // 2 else 0.5 - 0.06 * abs(i - n // 2))
            P.leaflet(hub[0], hub[1], a, ln, ln / L["lw"], col, chew)
    elif kind == "palm":
        # one pinna: a long narrow strap with a keel, drawn across the cell's height
        P.leaflet(bx, by, math.pi, S * 0.96, S * 0.96 * L["width"] / L["length"] * 3.2, col, chew, widest=0.35, tip=0.6)
    else:
        raise ValueError(kind)


def _dilate(img, it=24):
    a = np.asarray(img).astype(np.float32)
    rgb, al = a[..., :3], a[..., 3:] / 255
    acc = rgb * al
    w = al.copy()
    for _ in range(it):
        acc2 = (np.roll(acc, 1, 0) + np.roll(acc, -1, 0) + np.roll(acc, 1, 1) + np.roll(acc, -1, 1)) / 4
        w2 = (np.roll(w, 1, 0) + np.roll(w, -1, 0) + np.roll(w, 1, 1) + np.roll(w, -1, 1)) / 4
        acc = np.where(w > 0.5, acc, acc2)
        w = np.where(w > 0.5, w, w2)
        w = np.minimum(w * 1.0001, 1)
    out = acc / np.maximum(w, 1e-4)
    out = np.where(al > 0.5, rgb, out)
    return Image.fromarray(np.concatenate([np.clip(out, 0, 255), a[..., 3:]], -1).astype(np.uint8), "RGBA")


def _spray_cell(sp, cell, col, k, rng):
    """compound and palmate leaves: a shoot tip carrying 3-5 whole leaves, fanned, as one card"""
    S = cell
    P1 = Painter(S, rng)
    _leaf_cell(sp, P1, 0, 0, S, col, k)
    one = P1.img
    out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(out)
    L = sp["leaf"]
    n = {"pinnate": 5, "bipinnate": 3, "palmate": 3}[L["kind"]]
    bx, by = S / 2, S * 0.985
    top = S * 0.56
    stalk = tuple(int(v * 0.5) for v in col) + (255,)
    d.line([(bx, by), (bx, top)], fill=stalk, width=max(2, S // 140))
    order = list(range(n))
    for j in order:
        t = j / max(1, n - 1)
        # leaves alternate up the twig, the youngest at the tip pointing up
        side = -1 if j % 2 else 1
        ang = side * (60 - 50 * t) + rng.normal() * 6 if j < n - 1 else rng.normal() * 5
        sc = (0.44 + 0.08 * t) * rng.uniform(0.9, 1.0)
        ax, ay = bx, by + (top - by) * (0.15 + 0.85 * t)
        w = int(S * sc)
        im = one.resize((w, w), Image.LANCZOS)
        # rotate about the petiole (bottom centre)
        big = Image.new("RGBA", (w * 2, w * 2), (0, 0, 0, 0))
        big.paste(im, (w // 2, 0))
        big = big.rotate(ang, resample=Image.BICUBIC, center=(w, w))
        out.alpha_composite(big, (int(ax - w), int(ay - w)))
    return out


def leaf_atlas(sp, size=1024, seed=3):
    rng = np.random.default_rng(seed)
    SS = 2
    P = Painter(size * SS, rng)
    L = sp["leaf"]
    cols = [L["mature"], tuple(v * 0.82 for v in L["old"]), L["flush"], (
        L["mature"][0] * 0.6 + 120 * 0.4, L["mature"][1] * 0.75 + 100 * 0.25, L["mature"][2] * 0.6)]
    cell = size * SS // 2
    for k in range(4):
        cx, cy = (k % 2) * cell, (k // 2) * cell
        if L["kind"] in ("pinnate", "bipinnate", "palmate"):
            P.img.alpha_composite(_spray_cell(sp, cell, cols[k], k, rng), (cx, cy))
        else:
            _leaf_cell(sp, P, cx, cy, cell, cols[k], k)
    img = P.img.resize((size, size), Image.LANCZOS)
    # fine mottling across every blade
    a = np.asarray(img).astype(np.float32)
    m = pnoise(size, 60, 60, rng, 2)
    a[..., :3] *= (1 + 0.06 * m)[..., None]
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGBA")
    return _dilate(img)


def litter_atlas(sp, size=512, seed=5):
    """2 x 2: a fallen (dry, curled) leaflet or leaf, a second tone, the fruit seen from above, a flower"""
    rng = np.random.default_rng(seed)
    SS = 2
    P = Painter(size * SS, rng)
    lit = sp["litter"]
    L = sp["leaf"]
    cell = size * SS // 2
    dry = lit["leaf"]
    for k, col in enumerate([dry, tuple(v * 0.7 for v in dry)]):
        cx = k * cell
        if L["kind"] == "palm":
            P.leaflet(cx + cell / 2, cell * 0.98, math.pi, cell * 0.95, cell * 0.12, col)
        else:
            ll = cell * 0.8
            P.leaflet(cx + cell / 2, cell * 0.9, math.pi + rng.normal() * 0.2, ll, ll / max(1.6, L.get("lw", 2.0)), col, True)
    # fruit
    pc = lit["pod"]
    ox, oy = cell * 0.5, cell * 1.5
    shape = lit["podShape"]
    if shape == "disc":
        r = cell * 0.4
        P.d.ellipse([ox - r, oy - r, ox + r, oy + r], fill=tuple(int(v) for v in pc) + (255,))
        r2 = r * 0.35
        P.d.ellipse([ox - r2, oy - r2, ox + r2, oy + r2], fill=tuple(int(v * 0.75) for v in pc) + (255,))
    elif shape in ("flat", "rod"):
        w = cell * (0.16 if shape == "flat" else 0.09)
        P.d.rounded_rectangle([ox - w, oy - cell * 0.45, ox + w, oy + cell * 0.45], radius=w, fill=tuple(int(v) for v in pc) + (255,))
    else:
        for i in range(5):
            r = cell * 0.08
            x, y = ox + rng.normal() * cell * 0.15, oy + rng.normal() * cell * 0.15
            P.d.ellipse([x - r, y - r, x + r, y + r], fill=tuple(int(v * rng.uniform(0.8, 1.1)) for v in pc) + (255,))
    # flower (petals round a centre) in the last cell
    fc = lit["flower"]
    if sum(fc) > 0:
        ox, oy = cell * 1.5, cell * 1.5
        for i in range(5):
            a = i * 2 * math.pi / 5
            P.leaflet(ox, oy, a, cell * 0.36, cell * 0.24, fc, widest=0.6, tip=0.0)
        r = cell * 0.07
        P.d.ellipse([ox - r, oy - r, ox + r, oy + r], fill=(150, 110, 40, 255))
    img = P.img.resize((size, size), Image.LANCZOS)
    return _dilate(img)
