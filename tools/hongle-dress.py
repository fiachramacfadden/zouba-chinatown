"""Repaints Rocketbox textures for 红乐: Female_Adult_11's knit dress becomes a plain red dress (sleeveless,
knee length, a little silk sheen), the knee boots become bare calves and black flats, and her skin is a fair,
warm East Asian tone. Her face is Female_Adult_03's head texture (the Rocketbox heads share one UV layout),
re-toned to the same skin.

One-off asset step; the outputs are converted into public/models/rb/Female_Adult_11_Hongle.glb.

  python3 tools/hongle-dress.py <dir with the f011 body and f003 head TGAs> <out dir> [size]

With a size (2048 for the HD set in public/models/rbhd, see tools/rocketbox-hd.py) all four maps are written at
that size.

tools/hongle-mesh.json holds the bind-pose positions and UVs of Female_Adult_11's body and head meshes (y up,
+z forward, metres): every texel is given its 3D position, which places the waist, the shoe line and the
neckline (the head mesh carries the neck and a V of upper chest).

tools/hongle-armmask.png is the body's skin weight to the upper arm and forearm bones in atlas space; where it
reaches 30% the sleeve becomes bare arm, which puts the armholes just inside the shoulder joints.

Writes body_color.png, body_normal.png, head_color.png (1024 px) and head_normal.png (512 px). Atlas pixel
coordinates are 2048 px.
"""
import json
import sys

import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
SIZE = int(sys.argv[3]) if len(sys.argv) > 3 else None
C_PX, N_PX = SIZE or 1024, SIZE or 512  # colour maps and the body normal; the head normal
HERE = __file__.rsplit("/", 1)[0]

RED = np.array([0.64, 0.055, 0.085])  # a clear, slightly cool red under even light (sRGB)
SKIN = np.array([226, 186, 158]) / 255  # fair, warm East Asian skin, mean over the face and arms (sRGB)
BLACK = np.array([0.05, 0.045, 0.045])  # leather flats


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


def retone(img, mask, target):
    """Scales the masked pixels per channel so their mean becomes target, keeping all their detail."""
    k = target / np.maximum(img[mask].mean(0), 1e-3)
    img[mask] = np.clip(img[mask] * k[None, :], 0, 1)
    return k


# ------------------------------------------------------------------------------------------------ the body

mesh = json.load(open(f"{HERE}/hongle-mesh.json"))
col = load("f011_body_color.tga")
nor = load("f011_body_normal.tga")
H, W = col.shape[:2]
pos = raster(mesh["rb_body"], H)
has = ~np.isnan(pos[..., 0])
yy, xx = np.mgrid[0:H, 0:W]
r, g, b = col[..., 0], col[..., 1], col[..., 2]
lum = 0.2126 * r + 0.7152 * g + 0.0722 * b

skin_tex = SKIN[None, None, :] * (1 + 0.03 * noise(96, 1, W)[..., None] + 0.018 * noise(24, 2, W)[..., None] + 0.01 * noise(4, 3, W)[..., None])
skin_tex[..., 0] *= 1 + 0.012 * noise(64, 4, W)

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
# Plain red: only the broad light and shade of the knit's folds survive (no ribbing, no waistband).
lo = blur(lum, 22)
shade = np.clip(lo / max(1e-3, lo[dress].mean()), 0.75, 1.25) ** 0.85
_py = np.nan_to_num(pos[..., 1])
WAIST = np.clip(1 - np.abs(_py - 1.105) / 0.085, 0, 1) * has  # the knit's waistband sat in the belt's shadow
shade = shade * (1 - WAIST) + WAIST
shade *= 1 + 0.012 * noise(6, 7, W)  # the faint slub of silk
shade[belt] = 0.97  # the belt is sunk inside the dress by the converter; even, in case an edge shows
out[fabric] = np.clip(RED[None, :] * shade[fabric][:, None], 0, 1)
# a turned hem: a hair darker along the bottom edge and the armholes
near_arm = np.asarray(Image.fromarray((sleeves * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))) > 127
out[dress & near_arm] *= 0.88

# Bare arms and calves.
out[sleeves] = skin_tex[sleeves]
legs_skin = leg_cols & (yy >= 1240) & (yy < 1745) & is_skin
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

# Black leather flats, cut low: the instep and ankle above the shoe's top line are bare. The line runs low
# over the instep and rises to the heel counter.
kf = np.clip(blur(lum, 3) / max(1e-3, lum[foot].mean()), 0.6, 1.8) ** 0.8
out[foot] = np.clip(BLACK[None, :] * kf[foot][:, None], 0, 1)
bare_foot = np.zeros((H, W), bool)
for _sel in (foot & has & (np.nan_to_num(pos[..., 0]) > 0), foot & has & (np.nan_to_num(pos[..., 0]) < 0)):
    q = pos[_sel]
    za = q[q[:, 1] > 0.08][:, 2].mean() if (q[:, 1] > 0.08).any() else q[:, 2].mean()
    cut = 0.062 - 0.03 * np.clip((q[:, 2] - za) / 0.07, 0, 1)
    bare = q[:, 1] > cut
    rim = ~bare & (q[:, 1] > cut - 0.003)
    c = out[_sel]
    c[bare] = skin_tex[_sel][bare] * 0.97
    c[rim] = BLACK * 0.6
    out[_sel] = c
    m = np.zeros(_sel.sum(), bool)
    m[bare] = True
    bare_foot[np.where(_sel)[0][m], np.where(_sel)[1][m]] = True
out[sole] = np.array([0.035, 0.032, 0.032])

# One skin tone everywhere: hands, arms, legs and feet re-toned to the same fair mean as the face.
# (the arms and insteps are painted in it already; the hands, legs and calves keep their own detail)
body_skin = (is_skin | calf | legs_skin) & ~fabric & ~sleeves & ~bare_foot & ~foot & ~sole & anything
body_skin &= (out[..., 0] - out[..., 2] > 0.06) & (out.mean(-1) > 0.12)
retone(out, body_skin, SKIN)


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


bleed(out, sleeves | calf | foot | sole | fabric | is_skin)

# Normals: the dress is smooth (only the broad folds stay), arms, calves and insteps are skin.
flat = np.array([0.5, 0.5, 1.0])
grain = 0.01 * noise(4, 5, W)
nout = nor.copy()
soft = blur(nor, 16)
nout[fabric] = soft[fabric] * 0.45 + flat * 0.55
_wf = WAIST[..., None] * fabric[..., None]
nout = nout * (1 - _wf) + flat * _wf
fw = np.where(sleeves | bare_foot, 1.0, np.where(calf, np.clip((yy - TOP) / 90.0, 0, 1), 0.0))[..., None]
target = np.stack([0.5 + grain, 0.5 - grain, np.ones_like(grain)], -1)
nout = nout * (1 - fw) + target * fw

Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).resize((C_PX, C_PX), Image.LANCZOS).save(f"{OUT}/body_color.png")
Image.fromarray((np.clip(nout, 0, 1) * 255).astype(np.uint8)).resize((C_PX, C_PX), Image.LANCZOS).save(f"{OUT}/body_normal.png")

# ------------------------------------------------------------------------------------------------ the head
# Female_Adult_03's face, with its skin re-toned to match. Her painted bob is left under the long hair.
hc = load("f003_head_color.tga")
hl = hc.mean(-1)
h_skin = (hc[..., 0] - hc[..., 2] > 0.06) & (hl > 0.12)
w = np.clip(blur(h_skin.astype(np.float32), 3), 0, 1)[..., None]  # blend at the hairline and the lips
# matched on the lit skin (cheeks, forehead, neck), so the shading and the make-up keep their contrast
lit = h_skin & (hl > np.percentile(hl[h_skin], 55))
k = SKIN / np.maximum(hc[lit].mean(0), 1e-3)
hout = hc * (1 - w) + np.clip(hc * k[None, None, :], 0, 1) * w
# The neckline: a soft scoop across the head mesh's chest, rising towards the shoulders.
hp = raster(mesh["rb_head"], hc.shape[0])
X, Y = np.nan_to_num(hp[..., 0]), np.nan_to_num(hp[..., 1], nan=9)
neck_line = 1.386 + 7.0 * X ** 2
cloth = ~np.isnan(hp[..., 0]) & (Y < neck_line)
hshade = np.ones_like(hl)  # her own chest's painted shading would read as a darker patch on the dress
hout[cloth] = np.clip(RED[None, :] * 1.12 * hshade[cloth][:, None], 0, 1)  # the head is lit a shade darker
hout[cloth & (Y > neck_line - 0.004)] *= 0.92  # the turned edge
# carry the cloth out over the island edges no triangle centre covers, so the edge has no line of skin
_cm = cloth.astype(np.float32)
_grow = (blur(_cm, 24) > 0.002) & np.isnan(hp[..., 0])
_fill = np.stack([blur(hout[..., c] * _cm, 24) for c in range(3)], -1) / np.maximum(blur(_cm, 24), 1e-5)[..., None]
hout[_grow] = np.clip(_fill[_grow], 0, 1)
Image.fromarray((np.clip(hout, 0, 1) * 255).astype(np.uint8)).resize((C_PX, C_PX), Image.LANCZOS).save(f"{OUT}/head_color.png")
hn = load("f003_head_normal.tga")
_cf = np.clip(blur(cloth.astype(np.float32), 3) * 1.5, 0, 1)[..., None]
hn = hn * (1 - _cf) + np.array([0.5, 0.5, 1.0]) * _cf  # smooth cloth, not skin
Image.fromarray((np.clip(hn, 0, 1) * 255).astype(np.uint8)).resize((N_PX, N_PX), Image.LANCZOS).save(f"{OUT}/head_normal.png")
print("dress px", int(dress.sum()), "sleeves", int(sleeves.sum()), "skin k body", np.round(SKIN / np.maximum(1e-3, col[is_skin].mean(0)), 2), "head k", np.round(k, 2))
