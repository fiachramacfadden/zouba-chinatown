"""Stage 3: the eye texture, painted by code. One 2048 x 1024 image:
  left half   the iris, seen straight on (the shader looks it up where the refracted view ray meets the iris)
  right half  the white of the eye, front hemisphere, as seen along the pupil axis (veins, yellowing toward the corners)

    python3 tools/people/hero/build_eyes.py [character]      -> public/textures/hero/<name>_eye.webp
Character knobs: EYES = dict(iris=(r, g, b) sRGB mid colour, age=years, seed=n)."""
import importlib
import os
import sys

import numpy as np
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake  # noqa: E402
from skin import srgb2lin, lin2srgb  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))


def iris(n, colour, age, rng):
    """Linear RGB iris disc (n x n), radius 1 at the limbus. The pupil is cut by the shader so it can dilate."""
    g = (np.arange(n) + 0.5) / n * 2 - 1
    x, y = np.meshgrid(g, -g)
    r = np.hypot(x, y)
    a = np.arctan2(y, x)
    # radial fibres: noise that is fine round the circle and long along the radius, in a few scales
    def fibres(n_ang, n_rad, seed):
        t = np.random.default_rng(seed).standard_normal((n_rad, n_ang))
        t = ndimage.gaussian_filter(t, (n_rad * 0.18, 0.8), mode=("nearest", "wrap"))
        t = (t - t.mean()) / t.std()
        ai = (a / (2 * np.pi) % 1.0) * n_ang
        ri = np.clip(r, 0, 1) * (n_rad - 1)
        return ndimage.map_coordinates(t, [ri, ai], order=1, mode="wrap")
    f = 0.55 * fibres(220, 24, 1) + 0.35 * fibres(520, 30, 2) + 0.2 * fibres(1100, 40, 3)
    # the collarette: a wavy ring about a third of the way out, paler, with the fibres changing character across it
    wav = 0.36 + 0.035 * fibres(9, 4, 4) + 0.012 * fibres(40, 4, 5)
    coll = np.exp(-((r - wav) / 0.045) ** 2)
    inner = bake.smooth(wav - r, -0.02, 0.06)
    # crypts: dark lozenges mostly just outside the collarette
    cr = np.zeros_like(r)
    for _ in range(46):
        ca, rr = rng.uniform(0, 2 * np.pi), rng.uniform(0.40, 0.74)
        da = np.angle(np.exp(1j * (a - ca)))
        cr = np.maximum(cr, np.exp(-((da * rr / rng.uniform(0.018, 0.045)) ** 2 + ((r - rr) / rng.uniform(0.05, 0.13)) ** 2)))
    # contraction furrows: faint concentric arcs in the outer half
    furrow = 0.5 * np.sin(r * 34 + 2.0 * fibres(6, 3, 6)) * bake.smooth(r, 0.5, 0.75)
    base = srgb2lin(np.array(colour) / 255.0)
    v = 1.0 + 0.42 * f + 0.55 * coll - 0.5 * cr + 0.10 * furrow - 0.25 * inner
    v = np.clip(v, 0.15, 2.6)
    col = base[None, None, :] * v[..., None]
    # warmer and paler at the collarette, darker toward the edge (the limbal ring), a brown ruff at the pupil edge
    col = col * (1 + coll[..., None] * np.array([0.35, 0.22, 0.05]))
    col *= (1 - 0.72 * bake.smooth(r, 0.80, 1.0))[..., None]
    # with age: the arcus, a blue-grey haze just inside the limbus, strongest above and below
    arc = np.exp(-((r - 0.90) / 0.055) ** 2) * np.clip((age - 45) / 30, 0, 1) * 0.5 * (0.55 + 0.45 * np.abs(np.sin(a)))
    col = col * (1 - 0.5 * arc[..., None]) + np.array([0.30, 0.33, 0.38]) * 0.34 * arc[..., None]
    return np.clip(col, 0, 1), r


def sclera(n, age, rng):
    """Linear RGB of the white: n x n over x, y in -1..1 (unit eyeball, seen along the pupil axis)."""
    g = (np.arange(n) + 0.5) / n * 2 - 1
    x, y = np.meshgrid(g, -g)
    r = np.hypot(x, y)
    yel = np.clip((age - 30) / 50, 0, 1)
    base = np.array([0.66, 0.63, 0.59]) * (1 - yel * np.array([0.02, 0.05, 0.16]))
    col = np.broadcast_to(base, (n, n, 3)).copy()
    # yellower and pinker toward the corners (where the eye is open to light and dust), greyer under the lids
    side = bake.smooth(np.abs(x), 0.45, 0.95)
    col *= 1 - side[..., None] * np.array([0.03, 0.10, 0.22]) * (0.6 + 0.8 * yel)
    blot = bake.noise2(n, 60, 400, 5) * 0.012
    col *= (1 + blot)[..., None]
    # veins: branching red threads that start at the corners and thin toward the iris
    vein = np.zeros((n, n), np.float32)
    def draw(p, ang, w, length, depth):
        pts = []
        for i in range(int(length)):
            pts.append(p.copy())
            ang += rng.normal(0, 0.11)
            p = p + np.array([np.cos(ang), np.sin(ang)]) * 1.5
            if depth < 3 and rng.random() < 0.012:
                draw(p.copy(), ang + rng.choice([-1, 1]) * rng.uniform(0.3, 0.8), w * 0.7, length * rng.uniform(0.3, 0.6), depth + 1)
        pts = np.array(pts)
        ok = (pts[:, 0] > 1) & (pts[:, 0] < n - 2) & (pts[:, 1] > 1) & (pts[:, 1] < n - 2)
        pts = pts[ok]
        if len(pts) == 0:
            return
        k = np.linspace(1, 0.25, len(pts)) * w
        np.maximum.at(vein, (pts[:, 1].astype(int), pts[:, 0].astype(int)), k)
    for _ in range(int(26 + 30 * yel)):
        sx = rng.choice([-1, 1])
        ang0 = rng.uniform(-1.0, 1.0)
        start = np.array([0.5 + sx * 0.49 * np.cos(ang0), 0.5 + 0.49 * np.sin(ang0)]) * n
        aim = np.arctan2(n / 2 - start[1], n / 2 - start[0]) + rng.normal(0, 0.35)
        draw(start, aim, rng.uniform(0.35, 1.0), n * rng.uniform(0.07, 0.2), 0)
    vein = ndimage.gaussian_filter(vein, 0.9) * 2.2 + ndimage.gaussian_filter(vein, 3.5) * 2.0
    vein = np.clip(vein, 0, 1) * bake.smooth(r, 0.50, 0.66)[...]  # none over the cornea
    col = col * (1 - vein[..., None] * np.array([0.10, 0.62, 0.60]))
    # a faint pink flush where the vessels are dense
    flush = ndimage.gaussian_filter(vein, 14)
    col *= 1 - flush[..., None] * np.array([0.0, 0.28, 0.25])
    return np.clip(col, 0, 1)


def main(name):
    from PIL import Image

    char = importlib.import_module(f"characters.{name}")
    k = dict(iris=(74, 44, 26), age=58, seed=11)
    k.update(getattr(char, "EYES", {}))
    rng = np.random.default_rng(k["seed"])
    n = 1024
    ir, _ = iris(n, k["iris"], k["age"], rng)
    sc = sclera(n, k["age"], rng)
    im = (lin2srgb(np.concatenate([ir, sc], 1)) * 255 + 0.5).astype(np.uint8)
    out = f"{ROOT}/public/textures/hero/{name}_eye.webp"
    os.makedirs(os.path.dirname(out), exist_ok=True)
    Image.fromarray(im).save(out, quality=92, method=6)
    print(f"{os.path.relpath(out, ROOT)} {os.path.getsize(out) / 1e6:.2f} MB")
    if os.environ.get("HERO_DEBUG"):
        Image.fromarray(im).save(f"{ROOT}/out/hero/eye_debug.png")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "auntie")
