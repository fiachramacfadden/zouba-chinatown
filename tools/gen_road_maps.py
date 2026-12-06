"""Offline generator for the road surface maps (src/game/roadSurface.ts).

usage: python3 tools/gen_road_maps.py <dir with Poly Haven asphalt_pit_lane 1k JPGs> public/textures/pbr
  the input dir holds pit_diff.jpg, pit_nor_gl.jpg, pit_rough.jpg, pit_disp.jpg
  (https://polyhaven.com/a/asphalt_pit_lane, CC0); then convert road_damage.png to lossless WebP:
  cwebp -lossless -q 100 -m 6 road_damage.png -o road_damage.webp

asphalt_fine.jpg   : R = albedo (luminance, sRGB), G = roughness, B = height  (from Poly Haven asphalt_pit_lane, 2 m tile)
asphalt_fine_nor.jpg: OpenGL normal (same source)
road_damage.png    : tileable 48 m x 48 m distance fields, 2048 px
                     R = distance to the nearest open crack (0..0.25 m)
                     G = distance to the nearest sealed-crack centreline (0..0.25 m)
                     B = signed distance to patch-repair edges (128 = edge, >128 inside, 0.4 m range)
"""
import sys, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

DL, OUT = sys.argv[1], sys.argv[2]
rng = np.random.default_rng(20261206)

# ---------------------------------------------------------------- fine asphalt
d = np.asarray(Image.open(f'{DL}/pit_diff.jpg').convert('RGB')).astype(np.float32) / 255.0
lum = (0.2126 * d[..., 0] + 0.7152 * d[..., 1] + 0.0722 * d[..., 2])
# remove the low-frequency blotches so the tile does not repeat visibly; macro tone comes from the shader
low = ndimage.gaussian_filter(lum, 40, mode='wrap')
hi = lum - low
hi = hi / hi.std()
alb = np.clip(0.5 + hi * 0.115, 0, 1)  # mean 0.5, gentle aggregate contrast; scaled in the shader
rough = np.asarray(Image.open(f'{DL}/pit_rough.jpg').convert('L')).astype(np.float32) / 255.0
rough = np.clip(0.5 + (rough - rough.mean()) / (rough.std() + 1e-6) * 0.12, 0, 1)
disp = np.asarray(Image.open(f'{DL}/pit_disp.jpg').convert('L')).astype(np.float32) / 255.0
disp = disp - ndimage.gaussian_filter(disp, 40, mode='wrap')
disp = np.clip(0.5 + disp / (disp.std() + 1e-6) * 0.18, 0, 1)
pack = np.stack([alb, rough, disp], -1)
Image.fromarray((pack * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/asphalt_fine.jpg', quality=88)
nor = Image.open(f'{DL}/pit_nor_gl.jpg').convert('RGB')
nor.save(f'{OUT}/asphalt_fine_nor.jpg', quality=88)

# ---------------------------------------------------------------- damage fields
N = 2048
TILE = 48.0
ppm = N / TILE
SS = 2  # supersample the line raster for a smoother distance field
NS = N * SS

def walk(x, y, ang, length, wander, step=0.05):
    # angle wanders around its heading (mean-reverting), so cracks run long and only kink locally
    base = ang
    pts = [(x, y)]
    n = int(length / step)
    for i in range(n):
        ang += -0.06 * (ang - base) + rng.normal(0, wander)
        base += rng.normal(0, 0.012)  # slow change of course
        x += math.cos(ang) * step
        y += math.sin(ang) * step
        j = rng.normal(0, 0.006)
        pts.append((x - math.sin(ang) * j, y + math.cos(ang) * j))
    return pts

cracks, sealed = [], []
# long meandering cracks, mostly along one of two road-ish directions, with short branches
for i in range(70):
    x, y = rng.uniform(0, TILE, 2)
    base = rng.choice([0.0, math.pi / 2]) + rng.normal(0, 0.35)
    L = rng.uniform(2.5, 16.0)
    pts = walk(x, y, base, L, 0.05)
    target = sealed if rng.random() < 0.3 else cracks
    target.append(pts)
    # branches
    for j in range(rng.poisson(L / 5.0)):
        k = rng.integers(0, len(pts))
        bx, by = pts[k]
        ba = base + rng.choice([-1, 1]) * rng.uniform(0.5, 1.3)
        cracks.append(walk(bx, by, ba, rng.uniform(0.4, 3.0), 0.08))
# a few fine hairline clusters (block cracking)
for i in range(6):
    cx, cy = rng.uniform(0, TILE, 2)
    for k in range(rng.integers(4, 9)):
        a = rng.uniform(0, math.pi * 2)
        cracks.append(walk(cx + rng.normal(0, 0.8), cy + rng.normal(0, 0.8), a, rng.uniform(0.5, 2.2), 0.1))
# long straight-ish sealed transverse / longitudinal joints
for i in range(8):
    x, y = rng.uniform(0, TILE, 2)
    base = rng.choice([0.0, math.pi / 2]) + rng.normal(0, 0.08)
    sealed.append(walk(x, y, base, rng.uniform(5, 18), 0.015))

def raster(lines):
    im = Image.new('L', (NS, NS), 0)
    dr = ImageDraw.Draw(im)
    s = ppm * SS
    for pts in lines:
        p = [(px * s, py * s) for px, py in pts]
        for ox in (-NS, 0, NS):
            for oy in (-NS, 0, NS):
                dr.line([(a + ox, b + oy) for a, b in p], fill=255, width=1)
    return np.asarray(im) > 0

def dist_field(mask, rng_m):
    # wrap: distance on a 3x3 tile then crop the centre
    big = np.tile(~mask, (3, 3))
    dist = ndimage.distance_transform_edt(big)[NS:2 * NS, NS:2 * NS] / (ppm * SS)
    dist = dist.reshape(N, SS, N, SS).min(axis=(1, 3))
    return np.clip(dist / rng_m, 0, 1)

R = dist_field(raster(cracks), 0.25)
G = dist_field(raster(sealed), 0.25)

# patch repairs: rotated rectangles, some L-shaped, signed distance to the edge
pm = Image.new('L', (NS, NS), 0)
dr = ImageDraw.Draw(pm)
s = ppm * SS
for i in range(16):
    cx, cy = rng.uniform(0, TILE, 2)
    w, h = rng.uniform(0.8, 3.2), rng.uniform(0.7, 2.4)
    if rng.random() < 0.25:  # utility trench: long and narrow
        w, h = rng.uniform(4, 9), rng.uniform(0.5, 0.9)
    a = rng.choice([0.0, math.pi / 2]) + rng.normal(0, 0.05)
    ca, sa = math.cos(a), math.sin(a)
    corners = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    poly = [((cx + x * ca - y * sa) * s, (cy + x * sa + y * ca) * s) for x, y in corners]
    for ox in (-NS, 0, NS):
        for oy in (-NS, 0, NS):
            dr.polygon([(px + ox, py + oy) for px, py in poly], fill=255)
inside = np.asarray(pm) > 0
big = np.tile(inside, (3, 3))
din = ndimage.distance_transform_edt(big)[NS:2 * NS, NS:2 * NS]
dout = ndimage.distance_transform_edt(~big)[NS:2 * NS, NS:2 * NS]
sd = (din - dout) / (ppm * SS)
sd = sd.reshape(N, SS, N, SS).mean(axis=(1, 3))
B = np.clip(0.5 + sd / 0.4 * 0.5, 0, 1)

img = np.stack([R, G, B], -1)
Image.fromarray((img * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/road_damage.png', optimize=True)
print('ok', len(cracks), len(sealed))
