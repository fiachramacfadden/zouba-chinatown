"""Hero ground: offline generator for the few detail textures the hero street surface uses.

Everything is made here from numbers (no photographs, no scans):

  public/textures/hero/asphalt_a.webp   1024 px = 0.5 m, tileable (lossless)
      R  albedo of the surface (0..1, scaled to reflectance in the shader)
      G  height (0..1 over AS_RELIEF_MM)
      B  stone-top mask (1 on an exposed stone face, 0 in the mortar): where tyres polish and strip binder
      A  per-stone random (tints granite grains, picks which stones are polished or loose)
  public/textures/hero/asphalt_n.webp   1024 px, tileable (lossless)
      RG normal XY of the height (OpenGL, +Y up the texture), B cavity (height above its local mean),
      A fine mortar grain
  public/textures/hero/micro.webp       1024 px = 0.32 m, tileable (lossless)
      R  concrete paver face: exposed fine aggregate and pores (height)
      G  fired clay face: grog, pits, drag marks (height)
      B  joint sand: grains (albedo)
      A  granite / precast kerb face: crystals (albedo)

Asphalt: a dense-graded wearing course with crushed granite, nominal 14 mm (LTA W3B grading band,
see docs/ground/REFS.md). Stones are placed largest first by random sequential addition on a torus
(so the tile wraps), sizes drawn from the grading band by area, shapes are angular crushed polygons
(5 to 9 corners, some flaky), tops rolled flat, set in a mastic of sand, filler and bitumen with its
own grain and voids.

usage: python3 tools/hero_ground/gen_textures.py [out dir, default public/textures/hero]
"""
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

OUT = sys.argv[1] if len(sys.argv) > 1 else 'public/textures/hero'
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(20261209)

N = 1024
TILE_M = 0.5
PX_MM = TILE_M * 1000 / N  # 0.488 mm per pixel
AS_RELIEF_MM = 6.0


def wrap_blur(a, s):
    return ndimage.gaussian_filter(a, s, mode='wrap')


def fbm(n, octaves, base, gain=0.5, seed=0):
    """tileable value-noise fBm on an n x n torus, `base` cells across at the first octave"""
    r = np.random.default_rng(seed)
    out = np.zeros((n, n), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        c = base * (2 ** o)
        g = r.random((c, c)).astype(np.float32)
        # cubic spline through the lattice, wrapped: no blocky steps that a threshold would turn into squares
        up = ndimage.zoom(g, n / c, order=3, mode='grid-wrap', grid_mode=True).astype(np.float32)
        out += amp * (up - up.mean()) / (up.std() + 1e-6)
        tot += amp
        amp *= gain
    return out / tot


# ---------------------------------------------------------------------------------------- asphalt
def grading_sizes():
    """Equivalent diameters (mm) of the coarse stones visible in 0.25 m2 of surface, largest first.
    W3B-like band: by surface area about 18 % 10-14 mm, 22 % 6.3-10, 17 % 3.35-6.3, 9 % 1.7-3.35
    (the rest is mortar: sand, filler and bitumen, drawn as grain)."""
    area = (TILE_M * 1000) ** 2
    bands = [(10.0, 14.0, 0.17), (6.3, 10.0, 0.21), (3.35, 6.3, 0.16), (1.7, 3.35, 0.09)]
    sizes = []
    for lo, hi, frac in bands:
        target = area * frac
        acc = 0.0
        while acc < target:
            d = math.exp(rng.uniform(math.log(lo), math.log(hi)))
            sizes.append(d)
            acc += math.pi * d * d / 4 * 0.52  # the angular polygons fill about half their circle
    sizes.sort(reverse=True)
    return sizes


def stone_polygon(d_px):
    k = rng.integers(5, 10)
    ang = np.sort(rng.uniform(0, 2 * math.pi, k))
    # crushed granite: angular, some flaky / elongated
    rad = rng.uniform(0.62, 1.0, k)
    elong = 1.0 + (rng.random() < 0.3) * rng.uniform(0.2, 0.7)
    rot = rng.uniform(0, math.pi)
    xs = np.cos(ang) * rad * elong
    ys = np.sin(ang) * rad / elong
    c, s = math.cos(rot), math.sin(rot)
    r = d_px / 2
    return [(r * (x * c - y * s), r * (x * s + y * c)) for x, y in zip(xs, ys)]


def make_asphalt():
    H = np.zeros((N, N), np.float32)          # height in mm
    A = np.zeros((N, N), np.float32)          # albedo
    M = np.zeros((N, N), np.float32)          # stone-top mask
    R = np.zeros((N, N), np.float32)          # per-stone random
    occ = np.zeros((N, N), bool)
    sizes = grading_sizes()
    placed = 0
    SS = 3  # supersample for polygon edges
    for d in sizes:
        d_px = d / PX_MM
        poly = stone_polygon(d_px)
        ext = int(math.ceil(max(max(abs(x), abs(y)) for x, y in poly))) + 2
        sz = 2 * ext + 1
        img = Image.new('L', (sz * SS, sz * SS), 0)
        ImageDraw.Draw(img).polygon([((x + ext + 0.5) * SS, (y + ext + 0.5) * SS) for x, y in poly], fill=255)
        mask = np.asarray(img.resize((sz, sz), Image.BOX), np.float32) / 255.0
        hard = mask > 0.5
        # gap of mortar round every stone: at least ~0.4 mm
        grow = ndimage.binary_dilation(hard, iterations=1)
        for _ in range(80):
            cx, cy = rng.integers(0, N, 2)
            ys = (np.arange(sz) + cy - ext) % N
            xs = (np.arange(sz) + cx - ext) % N
            if occ[np.ix_(ys, xs)][grow].any():
                continue
            occ[np.ix_(ys, xs)] |= grow
            # rolled stone: flat top, rounded shoulders; embedment varies (some proud, some sunk)
            dist = ndimage.distance_transform_edt(np.pad(hard, 1))[1:-1, 1:-1] * PX_MM
            shoulder = min(1.6, d * 0.22)
            top = rng.uniform(0.35, 1.0) * min(3.2, 0.9 + d * 0.16)
            prof = top * (1 - np.exp(-dist / max(shoulder, 0.3))) ** 0.7
            # crushed faces: two or three gentle facets across the top
            gx, gy = np.meshgrid(np.arange(sz) - ext, np.arange(sz) - ext)
            fac = np.zeros_like(prof)
            for _f in range(rng.integers(1, 4)):
                a = rng.uniform(0, 2 * math.pi)
                fac = np.maximum(fac, (np.cos(a) * gx + np.sin(a) * gy) * PX_MM * rng.uniform(0.04, 0.12))
            prof = prof + 0.18 + np.minimum(fac, prof * 0.5) * 0.4
            sub = np.ix_(ys, xs)
            Hs = H[sub]
            H[sub] = np.where(mask > 0.02, np.maximum(Hs, prof * mask), Hs)
            # granite: mostly mid grey, some warm pink-grey, a few dark and a few pale
            t = rng.random()
            alb = (0.50 + 0.18 * rng.standard_normal() * 0.5) if t < 0.62 else \
                  (0.56 + 0.06 * rng.random()) if t < 0.80 else \
                  (0.30 + 0.08 * rng.random()) if t < 0.92 else (0.70 + 0.08 * rng.random())
            As = A[sub]
            A[sub] = np.where(mask > 0.5, alb, As)
            Ms = M[sub]
            M[sub] = np.where(mask > 0.02, np.maximum(Ms, np.clip(dist / max(shoulder, 0.3), 0, 1) * mask), Ms)
            Rs = R[sub]
            R[sub] = np.where(mask > 0.5, rng.random(), Rs)
            placed += 1
            break
    stone = M > 0.02
    # granite crystals inside the stones: feldspar, quartz, dark mica flecks at 0.5 to 3 px
    cr = fbm(N, 3, 128, 0.6, 7)
    mica = (fbm(N, 2, 256, 0.5, 8) > 1.25).astype(np.float32)
    A = np.where(stone, A * (1 + 0.16 * cr) * (1 - 0.55 * mica), A)
    # mortar: sand grains (0.15 to 1.2 mm), filler, bitumen; voids where the mix did not close
    sand = fbm(N, 3, 256, 0.55, 11)
    mort_h = 0.05 + 0.10 * np.clip(sand, -2, 3) + 0.06 * fbm(N, 3, 64, 0.5, 12)
    voids = fbm(N, 3, 32, 0.6, 13)
    vmask = np.clip((voids - 1.55) * 3.0, 0, 1)
    mort_h = mort_h - 1.4 * vmask
    mort_a = 0.25 + 0.05 * sand + 0.03 * fbm(N, 2, 32, 0.5, 14)
    mort_a = mort_a * (1 - 0.6 * vmask)
    H = np.where(stone, np.maximum(H, mort_h), mort_h)
    A = np.where(M > 0.35, A, mort_a * (1 - np.clip(M / 0.35, 0, 1)) + A * np.clip(M / 0.35, 0, 1))
    print(f'asphalt: {placed} stones of {len(sizes)} drawn, coverage {stone.mean():.2f}')
    return H, A, M, R, sand


def normals(Hmm, scale_mm_per_px):
    gx = (np.roll(Hmm, -1, 1) - np.roll(Hmm, 1, 1)) / (2 * scale_mm_per_px)
    gy = (np.roll(Hmm, -1, 0) - np.roll(Hmm, 1, 0)) / (2 * scale_mm_per_px)
    # image row grows down; texture v grows up (flipY on load): +Y of the texture is -row
    nx, ny, nz = -gx, gy, np.ones_like(gx)
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    return nx / l, ny / l


def save_rgba(path, chans):
    """Alpha is stored as 0.25..1 (the shader maps it back): browsers decode images premultiplied, and
    colour under a near-zero alpha would not survive. `exact` keeps WebP from rewriting such pixels."""
    chans = [np.clip(c, 0, 1) for c in chans]
    chans[3] = 0.25 + 0.75 * chans[3]
    arr = np.stack(chans, -1)
    Image.fromarray((arr * 255 + 0.5).astype(np.uint8), 'RGBA').save(path, lossless=True, quality=100, method=6, exact=True)
    print(path, os.path.getsize(path) // 1024, 'KB')


H, A, M, Rn, sand = make_asphalt()
nx, ny = normals(H, PX_MM)
cav = H - wrap_blur(H, 6)
save_rgba(f'{OUT}/asphalt_a.webp', [A, H / AS_RELIEF_MM, M, Rn])
save_rgba(f'{OUT}/asphalt_n.webp', [nx * 0.5 + 0.5, ny * 0.5 + 0.5, np.clip(0.5 + cav * 0.35, 0, 1), np.clip(0.5 + sand * 0.2, 0, 1)])

# ------------------------------------------------------------------------------------------ micro
MICRO_M = 0.32
mpx = MICRO_M * 1000 / N  # 0.31 mm per pixel
# concrete paver face: worn wearing layer, exposed fine aggregate (1 to 4 mm), pores (0.3 to 1.5 mm)
agg = np.zeros((N, N), np.float32)
for d_mm, count in ((3.5, 260), (2.2, 900), (1.2, 2600)):
    r = d_mm / mpx / 2
    ys, xs = rng.integers(0, N, count), rng.integers(0, N, count)
    pts = np.zeros((N, N), np.float32)
    pts[ys, xs] = rng.uniform(0.5, 1.0, count)
    k = int(2 * r) | 1
    yy, xx = np.mgrid[:k, :k] - k // 2
    disk = (xx * xx + yy * yy) <= r * r
    agg = np.maximum(agg, ndimage.grey_dilation(pts, footprint=disk, mode='wrap'))
agg = wrap_blur(agg, 0.8)
pores = np.clip((fbm(N, 2, 256, 0.5, 21) - 1.6) * 2.0, 0, 1)
conc = 0.5 + 0.25 * (agg - 0.4) + 0.12 * fbm(N, 4, 64, 0.55, 22) - 0.5 * pores
# fired clay: grog specks, small pits, drag marks of the extrusion die along one axis
grog = fbm(N, 3, 128, 0.6, 31)
drag = wrap_blur(rng.standard_normal((N, N)).astype(np.float32), (0.6, 18))
drag = drag / (drag.std() + 1e-6)
clay = 0.5 + 0.1 * grog + 0.08 * drag - 0.45 * np.clip((fbm(N, 2, 128, 0.5, 33) - 1.7) * 2.0, 0, 1)
# joint sand grains: quartz sand with dark and pale grains
sandA = 0.5 + 0.22 * fbm(N, 2, 512, 0.4, 41) + 0.1 * fbm(N, 2, 64, 0.5, 42)
# granite crystals for the kerbs (precast kerb faces use the same channel, softened in the shader)
gr = 0.5 + 0.2 * fbm(N, 2, 256, 0.6, 51) - 0.35 * (fbm(N, 2, 256, 0.5, 52) > 1.3) + 0.25 * (fbm(N, 2, 128, 0.5, 53) > 1.5)
save_rgba(f'{OUT}/micro.webp', [conc, clay, sandA, gr])
