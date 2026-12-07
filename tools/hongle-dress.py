"""Repaints the Rocketbox Female_Adult_11 body and head textures for 红乐: the brown knit dress becomes a
deep red silk qipao (cheongsam) with gold piping and frog buttons, sleeveless and knee length with modest
side slits; the knee boots become bare calves and black low heels.

One-off asset step; the outputs are converted into public/models/rb/Female_Adult_11_Hongle.glb.

  python3 tools/hongle-dress.py <dir with the f011 body and head TGAs> <out dir>

The design is laid out on the body in metres, not in the texture atlas: tools/hongle-mesh.json holds the
bind-pose positions and UVs of the body and head meshes (y up, +z forward, the wearer's right at -x), and
every texel is given its 3D position by rasterising those triangles. The mandarin collar and the top of the
diagonal front opening (大襟) fall on the head mesh, which carries the neck and the upper chest.

tools/hongle-armmask.png is the body's skin weight to the upper arm and forearm bones in atlas space; where
it reaches 30% the sleeve becomes bare arm, which puts the armholes just inside the shoulder joints.

Writes body_color.png, body_normal.png, head_color.png (1024 px) and head_normal.png (512 px). Atlas pixel coordinates are 2048 px.
"""
import json
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.spatial import cKDTree

SRC, OUT = sys.argv[1], sys.argv[2]
HERE = __file__.rsplit("/", 1)[0]

RED = np.array([0.56, 0.065, 0.10])  # deep Chinese red silk under even light (sRGB)
GOLD = np.array([0.86, 0.63, 0.25])  # gold piping and frogs
SKIN = np.array([188, 133, 96]) / 255  # matched to the face, neck and hands
BLACK = np.array([0.05, 0.045, 0.045])  # leather low heels
PIPE = 0.0032  # piping half width, metres


def load(name):
    return np.asarray(Image.open(f"{SRC}/{name}").convert("RGB")).astype(np.float32) / 255


def blur(a, r):
    """Approximate Gaussian blur (three box passes per axis) on a float array (2D, or 3D per channel)."""
    if a.ndim == 3:
        return np.stack([blur(a[..., c], r) for c in range(a.shape[2])], -1)
    a = a.astype(np.float32)
    k = max(1, int(r))
    for axis in (0, 1):
        for _ in range(3):
            c = np.cumsum(np.pad(a, [(k + 1, k) if i == axis else (0, 0) for i in range(2)], mode="edge"), axis=axis)
            hi = np.take(c, np.arange(2 * k + 1, c.shape[axis]), axis=axis)
            lo = np.take(c, np.arange(0, c.shape[axis] - 2 * k - 1), axis=axis)
            a = (hi - lo) / (2 * k + 1)
    return a


def noise(scale, seed, n_px):
    """Smooth value noise in [-1, 1] at about `scale` px."""
    rng = np.random.default_rng(seed)
    n = n_px // scale + 2
    small = Image.fromarray(((rng.random((n, n)) * 255)).astype(np.uint8))
    big = small.resize((n_px + scale * 2, n_px + scale * 2), Image.BICUBIC).crop((scale, scale, n_px + scale, n_px + scale))
    big = big.filter(ImageFilter.GaussianBlur(scale / 3))
    return np.asarray(big).astype(np.float32) / 127.5 - 1


def raster(mesh, n):
    """3D bind-pose position of every texel of an n x n atlas (NaN where no triangle maps)."""
    P = np.array(mesh["pos"]).reshape(-1, 3)
    U = np.array(mesh["uv"]).reshape(-1, 2)
    I = np.array(mesh["idx"]).reshape(-1, 3)
    pos = np.full((n, n, 3), np.nan, np.float32)
    for t in I:
        uv = np.stack([U[t, 0], 1 - U[t, 1]], -1) * n  # glTF UV to TGA rows
        p = P[t]
        x0, y0 = np.floor(uv.min(0)).astype(int)
        x1, y1 = np.ceil(uv.max(0)).astype(int)
        xs, ys = np.meshgrid(np.arange(max(x0, 0), min(x1 + 1, n)), np.arange(max(y0, 0), min(y1 + 1, n)))
        px = np.stack([xs + 0.5, ys + 0.5], -1).reshape(-1, 2)
        a, b, c = uv
        v0, v1 = b - a, c - a
        den = v0[0] * v1[1] - v1[0] * v0[1]
        if abs(den) < 1e-12:
            continue
        q = px - a
        l1 = (q[:, 0] * v1[1] - v1[0] * q[:, 1]) / den
        l2 = (v0[0] * q[:, 1] - q[:, 0] * v0[1]) / den
        l0 = 1 - l1 - l2
        ok = (l0 >= -0.03) & (l1 >= -0.03) & (l2 >= -0.03)
        pos[px[ok, 1].astype(int), px[ok, 0].astype(int)] = l0[ok, None] * p[0] + l1[ok, None] * p[1] + l2[ok, None] * p[2]
    return pos


def brocade_tile(T=256):
    """Tone-on-tone brocade: a round flower medallion and small cloud scrolls, 1 on the motif, 0 off it."""
    S = 4
    im = Image.new("L", (T * S, T * S), 0)
    d = ImageDraw.Draw(im)
    W = T * S

    def flower(cx, cy, r):
        for k in range(6):
            a = k * np.pi / 3
            px, py = cx + np.cos(a) * r * 0.55, cy + np.sin(a) * r * 0.55
            d.ellipse([px - r * 0.42, py - r * 0.42, px + r * 0.42, py + r * 0.42], fill=255)
        d.ellipse([cx - r * 0.3, cy - r * 0.3, cx + r * 0.3, cy + r * 0.3], fill=0)
        d.ellipse([cx - r * 0.16, cy - r * 0.16, cx + r * 0.16, cy + r * 0.16], fill=255)

    def cloud(cx, cy, r):
        w = max(2, int(r * 0.22))
        for dx, s in ((-r * 0.7, 0.8), (0, 1.0), (r * 0.7, 0.8)):
            rr = r * 0.45 * s
            d.arc([cx + dx - rr, cy - rr, cx + dx + rr, cy + rr], 180, 360, fill=255, width=w)
        d.line([cx - r * 1.15, cy, cx + r * 1.15, cy], fill=255, width=w)

    for ox in (-W, 0, W):
        for oy in (-W, 0, W):
            flower(ox + W * 0.25, oy + W * 0.25, W * 0.17)
            flower(ox + W * 0.75, oy + W * 0.75, W * 0.17)
            cloud(ox + W * 0.75, oy + W * 0.27, W * 0.11)
            cloud(ox + W * 0.25, oy + W * 0.77, W * 0.11)
    return np.asarray(im.resize((T, T), Image.LANCZOS)).astype(np.float32) / 255


TILE = brocade_tile()
PERIOD = 0.075  # metres per brocade repeat
ZC = -0.03  # body axis, z


def brocade(p):
    """Brocade value at 3D points, wrapped round the body like printed cloth (cylindrical coordinates)."""
    u = np.arctan2(p[..., 0], p[..., 2] - ZC) * 0.14 / PERIOD
    v = -p[..., 1] / PERIOD
    T = TILE.shape[0]
    iu = np.floor(np.mod(u, 1) * T).astype(int) % T
    iv = np.floor(np.mod(v, 1) * T).astype(int) % T
    return TILE[iv, iu]


def silk(p, shade):
    """Red silk: the original fabric's broad light and shade, a faint brocade and a little slub."""
    b = np.nan_to_num(brocade(p))
    c = RED[None, :] * shade[:, None]
    c = c * (1 + 0.11 * b)[:, None]
    c[:, 0] *= 1 + 0.03 * b  # the satin motif catches a little more red
    return c


def gold(t):
    """Gold cord, round in section: t is 0 at the centre and 1 at the edge."""
    t = np.clip(t, 0, 1)
    return GOLD[None, :] * (0.62 + 0.42 * (1 - t ** 2))[:, None]


# ---------------------------------------------------------------------------------------------- the design

# The diagonal opening, from the collar at the centre front down to the wearer's right armpit (x, y).
DAJIN = np.array([[0.0, 1.448], [-0.03, 1.44], [-0.065, 1.418], [-0.095, 1.388], [-0.12, 1.35], [-0.137, 1.31], [-0.146, 1.27]])
FROG_T = [0.17, 0.42, 0.64]  # frog buttons along it (fraction of its length); one more closes the collar
SLIT_TOP = 0.705  # side slits reach about 12 cm above the hem


def normals(pos):
    """Unit surface normals of a position raster (sign arbitrary)."""
    p = np.nan_to_num(pos)
    n = np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0))
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-12)


def on_surface(line, pts, nrm):
    """Drapes the (x, y) polyline onto the front of the body: 1 mm steps, each lifted to the frontmost surface
    point under it. Returns the 3D points, their unit tangents and the surface normals there."""
    seg = np.linalg.norm(np.diff(line, axis=0), axis=1)
    n = int(seg.sum() / 0.001)
    cum = np.concatenate([[0], np.cumsum(seg)])
    f = np.linspace(0, cum[-1], n)
    xy = np.stack([np.interp(f, cum, line[:, 0]), np.interp(f, cum, line[:, 1])], -1)
    tree = cKDTree(pts[:, :2])
    out, nn = [], []
    for q in xy:
        r = 0.003
        idx = tree.query_ball_point(q, r)
        while not idx:
            r *= 1.5
            idx = tree.query_ball_point(q, r)
        j = idx[int(np.argmax(pts[idx, 2]))]
        out.append(pts[j]); nn.append(nrm[j])
    c = np.array(out)
    for _ in range(25):  # smooth the depth (the frontmost point jumps about on the side of the bust)
        c[1:-1, 2] = (c[:-2, 2] + 2 * c[1:-1, 2] + c[2:, 2]) / 4
    t = np.gradient(c, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    nn = np.array(nn)
    nn *= np.sign(nn[:, 2:3] + 1e-9)  # outward is forward here
    return c, t, nn


def frog(p, c, t, n):
    """Frog button (盘扣) on the surface at c: a coiled loop each side of the opening (tangent t), joined
    across it by a cord with a knot. Returns (inside mask, 0..1 cord section) for the points p."""
    across = np.cross(n, t)
    d = p - c
    a, b, h = d @ across, d @ t, d @ n
    r_cord = 0.0017
    bar = np.where(np.abs(a) < 0.013, np.abs(b) / r_cord, 9)
    ring = np.full(len(p), 9.0)
    for s in (-1, 1):
        rr = np.hypot((a - s * 0.0135) / 1.25, b)
        ring = np.minimum(ring, np.abs(rr - 0.0042) / r_cord)
        ring = np.minimum(ring, rr / 0.0019)  # coiled centre
    knot = np.hypot(a, b) / 0.0032
    tt = np.minimum(np.minimum(bar, ring), knot)
    return (tt < 1) & (np.abs(h) < 0.012), tt


# ------------------------------------------------------------------------------------------------ the body

mesh = json.load(open(f"{HERE}/hongle-mesh.json"))
col = load("f011_body_color.tga")
nor = load("f011_body_normal.tga")
H, W = col.shape[:2]
pos = raster(mesh["rb_body"], H)
has = ~np.isnan(pos[..., 0])
hc = load("f011_head_color.tga")
HH = hc.shape[0]
hp = raster(mesh["rb_head"], HH)
hh = ~np.isnan(hp[..., 0])
# the diagonal opening, draped on the front of the body and the head mesh's chest
_fp = np.concatenate([pos[has], hp[hh]])
_fn = np.concatenate([normals(pos)[has], normals(hp)[hh]])
_sel = (_fp[:, 2] > ZC) & (_fp[:, 1] > 1.2)
CURVE, CURVE_T, CURVE_N = on_surface(DAJIN, _fp[_sel], _fn[_sel])
CURVE_TREE = cKDTree(CURVE)
FROGS = [(CURVE[int(f * (len(CURVE) - 1))], CURVE_T[int(f * (len(CURVE) - 1))], CURVE_N[int(f * (len(CURVE) - 1))]) for f in FROG_T]
yy, xx = np.mgrid[0:H, 0:W]
r, g, b = col[..., 0], col[..., 1], col[..., 2]
lum = 0.2126 * r + 0.7152 * g + 0.0722 * b

skin_tex = SKIN[None, None, :] * (1 + 0.035 * noise(96, 1, W)[..., None] + 0.02 * noise(24, 2, W)[..., None] + 0.012 * noise(4, 3, W)[..., None])
skin_tex[..., 0] *= 1 + 0.015 * noise(64, 4, W)

is_skin = (lum > 0.3) & (r - b > 0.18)
cross = (xx >= 740) & (xx <= 1365)
anything = col.max(axis=2) > 0.004  # the atlas background is pure black
dress = cross & ~is_skin & (anything | has)  # the deepest rib grooves are near black too
underwear = (yy > 1190) & ((xx < 700) | (xx > 1348)) & (b >= r - 0.01) & (lum < 0.1)
arm_w = blur(np.asarray(Image.open(f"{HERE}/hongle-armmask.png").convert("L")).astype(np.float32) / 255, 6)
sleeves = (arm_w >= 0.3) & anything & ~is_skin & ~underwear
leg_cols = (xx < 700) | (xx > 1348)
foot = ((xx >= 330) & (xx <= 700) | (xx >= 1348) & (xx <= 1718)) & (yy < 600) & (yy >= 240) & (lum < 0.4) & anything & ~is_skin
sole = ((xx >= 330) & (xx <= 700) | (xx >= 1348) & (xx <= 1718)) & (yy < 240) & (lum > 0.015)
belt = leg_cols & (yy >= 560) & (yy < 840) & anything & ~foot & ~sole  # the belt, its loops and buckle
# The knit's V neck was painted skin on the body too (round the head mesh's chest): close it.
dress |= cross & is_skin & has & (np.nan_to_num(pos[..., 1]) > 1.2) & ~sleeves
dress &= ~sleeves
fabric = dress | belt

out = col.copy()
# Silk keeps only the broad light and shade of the knit (folds, not ribbing).
lo = blur(lum, 22)
shade = np.clip(lo / max(1e-3, lo[dress].mean()), 0.72, 1.3) ** 0.9
# the knit's waistband sat in the belt's shadow: no band of shade round the waist on the silk
_py = np.nan_to_num(pos[..., 1])
WAIST = np.clip(1 - np.abs(_py - 1.105) / 0.085, 0, 1) * has
shade = shade * (1 - WAIST) + WAIST
shade *= 1 + 0.015 * noise(6, 7, W)  # slub
shade[belt] = 0.97  # the belt is sunk inside the dress by the converter; even, in case an edge shows
out[fabric] = np.clip(silk(pos[fabric], shade[fabric]), 0, 1)
out[belt & np.isnan(pos[..., 0])] = RED * 0.9

# Bare arms and calves (as before the qipao: see git history of this tool for the derivation).
out[sleeves] = skin_tex[sleeves]
legs_skin = leg_cols & (yy >= 1240) & (yy < 1745) & is_skin
out[legs_skin] = np.clip(col[legs_skin] * (SKIN / np.array([171, 114, 81]) * 255)[None, :] * 0.98, 0, 1)
TOP = 1640
calf = leg_cols & (yy >= TOP) & anything & ~sole & ~foot
src_ok = (anything & leg_cols).astype(np.float32)
d = np.maximum(yy - TOP, 0)
d = np.where((d // 60) % 2 == 0, d % 60, 60 - d % 60)
src_rows = np.clip(TOP - 1 - d, 0, H - 1)
mir = out[src_rows, xx]
mok = src_ok[src_rows, xx]
wsum = np.maximum(blur(mok, 24), 1e-3)
low = np.stack([blur(mir[..., c] * mok, 24) / wsum for c in range(3)], -1)
detail = np.clip(mir / np.maximum(low, 1e-3), 0.7, 1.3)
base = out[legs_skin & (yy >= TOP - 50) & (yy < TOP)].mean(0)
calf_col = base[None, None, :] * (1 + 0.7 * (detail - 1)) * (1 + 0.02 * noise(96, 6, W))[..., None]
wb = np.clip((yy - TOP) / 55.0, 0, 1)[..., None]
out[calf] = np.clip(out[calf] * (1 - wb[calf]) + calf_col[calf] * wb[calf], 0, 1)
gutter = leg_cols & ~anything & (yy >= 1600) & (yy < 1800) & (xx > 20) & (xx < W - 20)
out[gutter] = np.clip(calf_col[gutter], 0, 1)

# Black leather low heels: the leather's shading, a little stronger than on the brown boots.
kf = np.clip(blur(lum, 3) / max(1e-3, lum[foot].mean()), 0.6, 1.8) ** 0.8
out[foot] = np.clip(BLACK[None, :] * kf[foot][:, None], 0, 1)
# Low-cut court shoes, not boots: the instep and ankle above the shoe's top line are bare. The line runs low
# over the instep and rises to the heel counter.
_fz = {}
for _side, _sel in (("l", foot & has & (np.nan_to_num(pos[..., 0]) > 0)), ("r", foot & has & (np.nan_to_num(pos[..., 0]) < 0))):
    _q = pos[_sel]
    _za = _q[_q[:, 1] > 0.08][:, 2].mean() if (_q[:, 1] > 0.08).any() else _q[:, 2].mean()
    fwd = np.clip((_q[:, 2] - _za) / 0.07, 0, 1)
    cut = 0.062 - 0.03 * fwd
    bare = _q[:, 1] > cut
    rim = ~bare & (_q[:, 1] > cut - 0.003)
    c = out[_sel]
    c[bare] = skin_tex[_sel][bare] * 0.97
    c[rim] = BLACK * 0.6
    out[_sel] = c
    _fz[_side] = int(bare.sum())
out[sole] = np.array([0.035, 0.032, 0.032])

# --- trim, laid out in metres
D = dress & has
P = pos[D]
trim = np.zeros(len(P), bool)
tsec = np.ones(len(P))
skin_gap = np.zeros(len(P), bool)

# Hem: the lowest 6 mm all the way round (per angle bin, since the hem line is not quite level).
ang = np.arctan2(P[:, 0], P[:, 2] - ZC)
bins = np.clip(((ang + np.pi) / (2 * np.pi) * 48).astype(int), 0, 47)
hem_y = np.full(48, np.inf)
np.minimum.at(hem_y, bins, P[:, 1])
dh = P[:, 1] - hem_y[bins]
m = dh < 2 * PIPE
trim |= m
tsec = np.where(m, np.abs(dh - PIPE) / PIPE, tsec)

# Armholes: within one cord width of the bare arm.
arm_pts = pos[sleeves & has][::3]
dist_arm, _ = cKDTree(arm_pts).query(P, distance_upper_bound=0.02)
m = dist_arm < 2 * PIPE
trim |= m
tsec = np.where(m, np.minimum(tsec, np.abs(dist_arm - PIPE) / PIPE), tsec)

# Side slits: a narrow gap of skin at each side seam, piped on both edges and across the top.
rad = np.hypot(P[:, 0], P[:, 2] - ZC)
side = rad * np.minimum(np.abs(ang - np.pi / 2), np.abs(ang + np.pi / 2))  # arc distance from the side line
hem_here = hem_y[bins]
in_slit_h = P[:, 1] < SLIT_TOP
gap_w = 0.0035 * np.clip((SLIT_TOP - P[:, 1]) / 0.03, 0, 1)  # closes to a point at the top
gap = in_slit_h & (side < gap_w)
skin_gap |= gap
edge = in_slit_h & ~gap & (side < gap_w + 2 * PIPE)
trim |= edge
tsec = np.where(edge, np.minimum(tsec, np.abs(side - gap_w - PIPE) / PIPE), tsec)

# The diagonal opening and its frogs, on the front.
dd, _ = CURVE_TREE.query(P, distance_upper_bound=0.05)
m = dd < PIPE
trim |= m
tsec = np.where(m, np.minimum(tsec, dd / PIPE), tsec)
frog_m = np.zeros(len(P), bool)
frog_t = np.ones(len(P))
for c, t, n in FROGS:
    fm, ft = frog(P, c, t, n)
    frog_m |= fm
    frog_t = np.where(fm, np.minimum(frog_t, ft), frog_t)

body_cloth, body_cloth_pos = out[D].copy(), P
cols = out[D]
cols[skin_gap] = skin_tex[D][skin_gap]
cols[trim] = gold(tsec[trim])
cols[frog_m] = gold(frog_t[frog_m]) * 1.04
# a soft shadow on the cloth beside the piping
near = ~trim & ~frog_m & ~skin_gap & ((dd < 2.2 * PIPE) | (dist_arm < 3 * PIPE) | (dh < 3 * PIPE))
cols[near] *= 0.86
out[D] = np.clip(cols, 0, 1)
piped = np.zeros((H, W), bool)
piped[D] = trim | frog_m


def bleed(img, mask, px=8):
    """Fill a few pixels of the black atlas background beyond the islands, so mipmaps do not pull in seams."""
    m = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(px / 2))
    mf = np.asarray(m).astype(np.float32) / 255
    layers = []
    for c in range(3):
        L = Image.fromarray((img[..., c] * mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(px / 2))
        layers.append(np.asarray(L).astype(np.float32) / 255)
    fill = np.stack(layers, -1) / np.maximum(mf, 1e-4)[..., None]
    where = ~anything & (mf > 0.02)
    img[where] = np.clip(fill[where], 0, 1)


bleed(out, sleeves | calf | foot | sole | fabric)

# Normals: silk is smooth (only the broad folds stay), arms and calves are skin, the piping is a raised cord.
flat = np.array([0.5, 0.5, 1.0])
grain = 0.01 * noise(4, 5, W)
nout = nor.copy()
soft = blur(nor, 16)
nout[fabric] = soft[fabric] * 0.45 + flat * 0.55
_wf = WAIST[..., None] * fabric[..., None]
nout = nout * (1 - _wf) + flat * _wf
fw = np.where(sleeves, 1.0, np.where(calf, np.clip((yy - TOP) / 90.0, 0, 1), 0.0))[..., None]
target = np.stack([0.5 + grain, 0.5 - grain, np.ones_like(grain)], -1)
nout = nout * (1 - fw) + target * fw
cord = blur(piped.astype(np.float32), 2)
gy, gx = np.gradient(cord)
nout[..., 0] = np.clip(nout[..., 0] - gx * 1.5, 0, 1)
nout[..., 1] = np.clip(nout[..., 1] + gy * 1.5, 0, 1)

Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(f"{OUT}/body_color.png")
Image.fromarray((np.clip(nout, 0, 1) * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(f"{OUT}/body_normal.png")
np.save(f"{OUT}/pos_body.npy", pos[::2, ::2])

# ------------------------------------------------------------------------------------------------ the head
# The head mesh carries the neck and a V of upper chest under the body's neckline: the mandarin collar goes
# round the neck and the qipao covers the chest below it.

hl = 0.2126 * hc[..., 0] + 0.7152 * hc[..., 1] + 0.0722 * hc[..., 2]
NECK_Z = -0.06
X, Y, Z = hp[..., 0], hp[..., 1], hp[..., 2]
neck = hh & (np.hypot(X, Z - NECK_Z) < 0.085) & (Y < 1.505)
neck &= ~((Z > 0.0) & (Y > 1.47))  # not the chin
back = np.clip((-0.015 - Z) / 0.09, 0, 1)
c_top = 1.474 + 0.016 * back  # the collar rises towards the nape
c_bot = c_top - 0.036
# the collar's front opening: a small V at the centre front, widening towards the top edge
open_w = np.where(Z > NECK_Z, 0.0015 + 0.009 * np.clip((Y - c_bot) / (c_top - c_bot), 0, 1), -1)
collar = neck & (Y <= c_top) & (Y >= c_bot) & (np.abs(X) > open_w)
chest = hh & (Y < c_bot) & (np.hypot(X, Z - NECK_Z) < 0.2)
hout = hc.copy()
hlo = blur(hl, 14)
hshade = np.clip(hlo / max(1e-3, hlo[chest | collar].mean()), 0.75, 1.25) ** 0.9
cloth = collar | chest
hout[cloth] = np.clip(silk(hp[cloth], hshade[cloth]), 0, 1)
# match the body's cloth where the two meshes meet round the neckline
def _zone(q):
    return (q[..., 1] > 1.36) & (q[..., 1] < 1.42) & (np.abs(q[..., 0]) < 0.08) & (q[..., 2] > ZC)
_bm = body_cloth[_zone(body_cloth_pos)].mean(0)
_hm = hout[chest & _zone(np.nan_to_num(hp))].mean(0)
hout[cloth] = np.clip(hout[cloth] * (_bm / _hm)[None, :], 0, 1)
# collar piping: top edge, bottom edge and both sides of the front opening
Q = hp[collar]
t_top = np.abs(Q[:, 1] - (c_top[collar] - PIPE)) / PIPE
t_bot = np.abs(Q[:, 1] - (c_bot[collar] + PIPE * 0.6)) / (PIPE * 0.6)
t_open = np.where(Q[:, 2] > NECK_Z, np.abs(np.abs(Q[:, 0]) - open_w[collar] - PIPE) / PIPE, 9)
tq = np.minimum(np.minimum(t_top, t_bot), t_open)
cq = hout[collar]
cq[tq < 1] = gold(tq[tq < 1])
hout[collar] = cq
# the top of the diagonal opening and the collar frog on the chest
Cp = hp[chest]
dd, _ = CURVE_TREE.query(Cp, distance_upper_bound=0.05)
cc = hout[chest]
m = dd < PIPE
cc[m] = gold(dd[m] / PIPE)
cc[~m & (dd < 2.2 * PIPE)] *= 0.86
hout[chest] = cc
NQ = hp[neck]
_front_neck = NQ[(NQ[:, 2] > NECK_Z) & (np.abs(NQ[:, 0]) < 0.004) & (np.abs(NQ[:, 1] - 1.454) < 0.004)]
_c = _front_neck[np.argmax(_front_neck[:, 2])]
fm, ft = frog(NQ, _c, np.array([0.0, 1.0, 0.0]), np.array([0.0, 0.0, 1.0]))
fm &= NQ[:, 2] > NECK_Z
nq = hout[neck]
nq[fm] = gold(ft[fm]) * 1.04
hout[neck] = nq
for c, t, n in FROGS:
    fm, ft = frog(Cp, c, t, n)
    cc = hout[chest]
    cc[fm] = gold(ft[fm]) * 1.04
    hout[chest] = cc
# Texels along the island edges that no triangle centre covers still sample into the cloth when filtered:
# carry the cloth colour out over them, so the neckline has no thin line of skin.
_cm = cloth.astype(np.float32)
_grow = (blur(_cm, 24) > 0.002) & ~hh
_w = np.maximum(blur(_cm, 24), 1e-5)
_fill = np.stack([blur(hout[..., c] * _cm, 24) for c in range(3)], -1) / _w[..., None]
hout[_grow] = np.clip(_fill[_grow], 0, 1)
Image.fromarray((np.clip(hout, 0, 1) * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(f"{OUT}/head_color.png")
# Head normals: the cloth is smooth silk, not skin with pores (else the chest under the collar shades
# differently from the body's cloth around it).
hn = load("f011_head_normal.tga")
_cf = np.clip(blur(cloth.astype(np.float32), 3) * 1.5, 0, 1)[..., None]
hn = hn * (1 - _cf) + np.array([0.5, 0.5, 1.0]) * _cf
Image.fromarray((np.clip(hn, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(f"{OUT}/head_normal.png")
np.save(f"{OUT}/pos_head.npy", hp[::2, ::2])
print("dress px", int(dress.sum()), "belt", int(belt.sum()), "sleeves", int(sleeves.sum()), "trim", int(trim.sum()), "frogs", int(frog_m.sum()),
      "slit", int(skin_gap.sum()), "collar", int(collar.sum()), "chest", int(chest.sum()))
