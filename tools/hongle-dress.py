"""Repaints the Rocketbox Female_Adult_11 body texture for 红乐: the brown knit dress becomes pink and
sleeveless (sleeves painted as bare arms), the knee boots become bare calves and white heels.

One-off asset step; the outputs are converted into public/models/rb/Female_Adult_11_Hongle.glb.

  python3 tools/hongle-dress.py <dir with f011_body_color.tga and f011_body_normal.tga> <out dir>

tools/hongle-armmask.png is the body's skin weight to the upper arm and forearm bones in atlas space
(rasterised from the FBX during conversion, interpolated across triangles); where it reaches 25% the sleeve
becomes bare arm, which puts the armholes just inside the shoulder joints.

Writes body_color.png and body_normal.png (1024 px). Atlas regions are in 2048 px texture coordinates.
"""
import sys

import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
col = np.asarray(Image.open(f"{SRC}/f011_body_color.tga").convert("RGB")).astype(np.float32) / 255
nor = np.asarray(Image.open(f"{SRC}/f011_body_normal.tga").convert("RGB")).astype(np.float32) / 255
H, W = col.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]
r, g, b = col[..., 0], col[..., 1], col[..., 2]
lum = 0.2126 * r + 0.7152 * g + 0.0722 * b

PINK = np.array([0xE4, 0x86, 0xA0]) / 255  # dress fabric under even light
SKIN = np.array([188, 133, 96]) / 255  # matched to the face, neck and hands
WHITE = np.array([0.93, 0.92, 0.9])


def blur(a, r):
    """Approximate Gaussian blur (three box passes per axis) on a float array."""
    a = a.astype(np.float32)
    k = max(1, int(r))
    for axis in (0, 1):
        for _ in range(3):
            c = np.cumsum(np.pad(a, [(k + 1, k) if i == axis else (0, 0) for i in range(2)], mode="edge"), axis=axis)
            hi = np.take(c, np.arange(2 * k + 1, c.shape[axis]), axis=axis)
            lo = np.take(c, np.arange(0, c.shape[axis] - 2 * k - 1), axis=axis)
            a = (hi - lo) / (2 * k + 1)
    return a


def noise(scale, seed):
    """Smooth value noise in [-1, 1] at about `scale` px."""
    rng = np.random.default_rng(seed)
    n = W // scale + 2
    small = Image.fromarray(((rng.random((n, n)) * 255)).astype(np.uint8))
    big = small.resize((W + scale * 2, H + scale * 2), Image.BICUBIC).crop((scale, scale, W + scale, H + scale))
    big = big.filter(ImageFilter.GaussianBlur(scale / 3))
    return np.asarray(big).astype(np.float32) / 127.5 - 1


# Fine skin: soft blotches, finer variation and a grain of pores, very low amplitude.
skin_tex = SKIN[None, None, :] * (1 + 0.035 * noise(96, 1)[..., None] + 0.02 * noise(24, 2)[..., None] + 0.012 * noise(4, 3)[..., None])
skin_tex[..., 0] *= 1 + 0.015 * noise(64, 4)  # a touch of redness here and there

is_skin = (lum > 0.3) & (r - b > 0.18)
is_knit = (lum < 0.3) & (lum > 0.04) & (r - b > 0.035)

cross = (xx >= 740) & (xx <= 1365)
sleeve_band = (yy >= 820) & (yy <= 1240) & ~cross
dress = cross & ~is_skin & (lum > 0.02)
anything = col.max(axis=2) > 0.004  # the atlas background is pure black
underwear = (yy > 1190) & ((xx < 700) | (xx > 1348)) & (b >= r - 0.01) & (lum < 0.1)
arm_w = np.asarray(Image.open(__file__.rsplit("/", 1)[0] + "/hongle-armmask.png").convert("L")).astype(np.float32) / 255
arm_w = blur(arm_w, 6)
arm_mask = arm_w >= 0.3
sleeves = arm_mask & anything & ~is_skin & ~underwear
# Knee boots: shafts below the knees in the leg islands, the feet and the soles top left and right.
leg_cols = (xx < 700) | (xx > 1348)
shaft = leg_cols & (yy >= 1745) & anything & ~(is_skin & (yy < 1765))
foot = ((xx >= 330) & (xx <= 700) | (xx >= 1348) & (xx <= 1718)) & (yy < 600) & (yy >= 240) & (lum < 0.4) & anything & ~is_skin
sole = ((xx >= 330) & (xx <= 700) | (xx >= 1348) & (xx <= 1718)) & (yy < 240) & (lum > 0.015)

out = col.copy()
# Dress: keep the knit's light and shade (ratio to the mean), in pink.
k = np.clip(lum / max(1e-3, lum[dress].mean()), 0.35, 1.8) ** 0.85
out[dress] = np.clip(PINK[None, :] * k[dress][:, None], 0, 1)
# The armhole edge: a turned hem, a shade darker, along the dress side of the arm boundary.
near_arm = np.asarray(Image.fromarray((sleeves * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))) > 127
dress &= ~sleeves
hem = dress & near_arm
out[hem] *= 0.82
# Bare arms and calves.
out[sleeves] = skin_tex[sleeves]
legs_skin = leg_cols & (yy >= 1240) & (yy < 1745) & is_skin
out[legs_skin] = np.clip(col[legs_skin] * (SKIN / np.array([171, 114, 81]) * 255)[None, :] * 0.98, 0, 1)
knee = legs_skin & (yy >= 1690)
# Calves: the knee and shin skin above, mirrored down across the old boot tops (so the two meet without a
# line), keeping only its fine detail over an even tone; blended in over the 55 rows above the boot line (which carry a painted cuff shadow).
TOP = 1640
calf = leg_cols & (yy >= TOP) & anything & ~sole & ~foot
src_ok = (anything & leg_cols).astype(np.float32)
d = np.maximum(yy - TOP, 0)
d = np.where((d // 60) % 2 == 0, d % 60, 60 - d % 60)  # ping-pong through the plain shin rows above the line
src_rows = np.clip(TOP - 1 - d, 0, H - 1)
mir = out[src_rows, xx]
mok = src_ok[src_rows, xx]


wsum = np.maximum(blur(mok, 24), 1e-3)
low = np.stack([blur(mir[..., c] * mok, 24) / wsum for c in range(3)], -1)
detail = np.clip(mir / np.maximum(low, 1e-3), 0.7, 1.3)
base = out[legs_skin & (yy >= TOP - 50) & (yy < TOP)].mean(0)
calf_col = base[None, None, :] * (1 + 0.7 * (detail - 1)) * (1 + 0.02 * noise(96, 6))[..., None]
wb = np.clip((yy - TOP) / 55.0, 0, 1)[..., None]
out[calf] = np.clip(out[calf] * (1 - wb[calf]) + calf_col[calf] * wb[calf], 0, 1)
shaft = calf
# Fill the black gutter between the knee and calf islands too, so mipmaps never mix a dark line into the seam.
gutter = leg_cols & ~anything & (yy >= 1600) & (yy < 1800) & (xx > 20) & (xx < W - 20)
out[gutter] = np.clip(calf_col[gutter], 0, 1)

# White leather heels: keep the leather's shading.
kf = np.clip(blur(lum, 3) / max(1e-3, lum[foot].mean()), 0.8, 1.2) ** 0.5
out[foot] = np.clip(WHITE[None, :] * kf[foot][:, None], 0, 1)
ks = np.clip(blur(lum, 3) / max(1e-3, lum[sole].mean()), 0.8, 1.2) ** 0.5
out[sole] = np.clip(np.array([0.86, 0.84, 0.8])[None, :] * ks[sole][:, None], 0, 1)

# Bleed the repainted islands a few pixels into the black background, so mipmaps do not pull dark seams in.
def bleed(img, mask, px=8):
    m = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(px / 2))
    mf = np.asarray(m).astype(np.float32) / 255
    layers = []
    for c in range(3):
        L = Image.fromarray((img[..., c] * mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(px / 2))
        layers.append(np.asarray(L).astype(np.float32) / 255)
    fill = np.stack(layers, -1) / np.maximum(mf, 1e-4)[..., None]
    where = ~anything & (mf > 0.02)
    img[where] = np.clip(fill[where], 0, 1)


bleed(out, sleeves | shaft | foot | sole | dress)

# Normals: arms and calves are skin (flat apart from a faint grain); shoes keep their leather.
flat = np.array([0.5, 0.5, 1.0])
grain = 0.01 * noise(4, 5)
nout = nor.copy()
fw = np.where(sleeves, 1.0, np.where(shaft, np.clip((yy - TOP) / 90.0, 0, 1), 0.0))[..., None]
target = np.stack([0.5 + grain, 0.5 - grain, np.ones_like(grain)], -1)
nout = nout * (1 - fw) + target * fw

Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(f"{OUT}/body_color.png")
Image.fromarray((np.clip(nout, 0, 1) * 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(f"{OUT}/body_normal.png")
print("dress px", int(dress.sum()), "sleeves", int(sleeves.sum()), "shaft", int(shaft.sum()), "foot", int(foot.sum()), "sole", int(sole.sum()))
