"""An embroidered botanical fabric for 红乐 (Alice Hong)'s dress: a tileable swatch, our own design.

A rich red to raspberry ground (a solid, lined fabric: nothing sheer) under an all-over pattern of
  - pale beige branching stems in chain stitch,
  - gold fan leaves in satin stitch (stitches radiating from the stalk),
  - cream five-petal flowers with a gold centre,
  - deep-red sprigs of small pointed leaves.
Placement is random (seeded) on a torus, so the swatch tiles; nothing is traced from any photograph or textile.

  swatch(px, metres, seed) -> colour (sRGB 0..1, HxWx3), height (0..1, raised thread), thread (0..1 weight)

Run directly to write a preview: python3 tools/hongle-embroidery.py <out.png> [px]
"""
import math
import sys

import numpy as np
from PIL import Image

GROUND_A = np.array([0.62, 0.05, 0.10])    # rich red
GROUND_B = np.array([0.70, 0.08, 0.26])    # raspberry
GOLD = np.array([0.80, 0.60, 0.22])
GOLD_HI = np.array([0.93, 0.78, 0.40])
CREAM = np.array([0.90, 0.85, 0.74])
BEIGE = np.array([0.82, 0.74, 0.60])
DEEP = np.array([0.40, 0.03, 0.08])


def _noise(n, scale, rng):
    """Smooth tileable noise in [-1, 1] (a random field on a coarse torus grid, cubic-resampled with wrap)."""
    g = max(2, n // scale)
    small = rng.random((g, g)).astype(np.float32)
    big = np.tile(small, (3, 3))
    im = Image.fromarray((big * 255).astype(np.uint8)).resize((3 * n, 3 * n), Image.BICUBIC)
    a = np.asarray(im).astype(np.float32)[n:2 * n, n:2 * n] / 127.5 - 1
    return a


class Canvas:
    """Colour, height and thread weight on a torus of n x n px; motifs are stamped with wrap-around."""

    def __init__(self, n):
        self.n = n
        self.col = np.zeros((n, n, 3), np.float32)
        self.h = np.zeros((n, n), np.float32)
        self.w = np.zeros((n, n), np.float32)

    def stamp(self, cx, cy, r, fn):
        """fn(dx, dy) over a (2r+1)^2 patch centred at (cx, cy) -> (alpha, colour, height), composited over."""
        r = int(math.ceil(r))
        dy, dx = np.mgrid[-r:r + 1, -r:r + 1].astype(np.float32)
        fx, fy = cx - math.floor(cx), cy - math.floor(cy)
        a, c, h = fn(dx - fx, dy - fy)
        if a is None or not np.any(a > 0):
            return
        xs = (np.arange(-r, r + 1) + int(math.floor(cx))) % self.n
        ys = (np.arange(-r, r + 1) + int(math.floor(cy))) % self.n
        ix = np.ix_(ys, xs)
        a3 = a[..., None]
        self.col[ix] = self.col[ix] * (1 - a3) + c * a3
        self.h[ix] = np.maximum(self.h[ix] * (1 - a), h * a)
        self.w[ix] = np.maximum(self.w[ix], a)


def _soft(d, edge=0.9):
    """Antialiased inside test: d is a signed distance in px (negative inside)."""
    return np.clip(0.5 - d / edge, 0, 1)


def stem(cv, pts, width, rng):
    """Chain stitch along a polyline: a beige cord of small overlapping loops."""
    seg_len = 0.0
    for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]):
        L = math.hypot(x1 - x0, y1 - y0)
        steps = max(1, int(L / (width * 0.9)))
        for k in range(steps):
            t = k / steps
            cx, cy = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            ang = math.atan2(y1 - y0, x1 - x0)
            ca, sa = math.cos(ang), math.sin(ang)
            ph = seg_len

            def loop(dx, dy, ca=ca, sa=sa):
                u = dx * ca + dy * sa
                v = -dx * sa + dy * ca
                d = np.hypot(u / (width * 0.75), v / (width * 0.5)) - 1
                a = _soft(d * width * 0.5)
                ring = np.clip(1 - np.abs(np.hypot(u / (width * 0.75), v / (width * 0.5)) - 0.55) * 2.2, 0, 1)
                h = 0.55 + 0.45 * ring
                c = BEIGE[None, None, :] * (0.82 + 0.25 * ring[..., None])
                return a, c, h

            cv.stamp(cx, cy, width * 1.2, loop)
            seg_len += L / steps


def fan_leaf(cv, x, y, size, ang, rng):
    """A fan-shaped leaf (a broad wedge with a scalloped rim) in gold satin stitch radiating from the stalk."""
    spread = rng.uniform(0.55, 0.8)       # half-angle of the fan, radians
    lobes = rng.integers(5, 8)
    ca, sa = math.cos(ang), math.sin(ang)

    def fn(dx, dy):
        u = dx * ca + dy * sa             # along the leaf
        v = -dx * sa + dy * ca
        rr = np.hypot(u, v)
        th = np.arctan2(v, u)
        rim = size * (0.86 + 0.14 * np.abs(np.cos(th / spread * lobes * math.pi / 2)))
        inside = (np.abs(th) < spread) & (u > 0)
        d = np.where(inside, rr - rim, 99)
        d = np.maximum(d, (np.abs(th) - spread) * rr)
        a = _soft(d) * (rr > size * 0.08)
        # satin stitches: fine radial threads, light catching every other
        st = 0.5 + 0.5 * np.cos(th * size * 1.1)
        h = 0.6 + 0.4 * st
        shade = 0.85 + 0.25 * st[..., None] * (rr / size)[..., None]
        c = GOLD[None, None, :] * shade + (GOLD_HI - GOLD)[None, None, :] * np.clip(st - 0.6, 0, 1)[..., None]
        vein = np.clip(1 - np.abs(v) / 1.1, 0, 1) * (u > 0) * (rr < rim * 0.9)
        c = c * (1 - 0.35 * vein[..., None])
        return a, c, h

    cv.stamp(x, y, size * 1.05, fn)


def flower(cv, x, y, size, rot, rng):
    """A five-petal flower in cream satin stitch with a small gold centre."""

    def fn(dx, dy):
        rr = np.hypot(dx, dy)
        th = np.arctan2(dy, dx) + rot
        petal = size * (0.55 + 0.45 * np.abs(np.cos(th * 2.5)) ** 0.6)
        d = rr - petal
        a = _soft(d)
        st = 0.5 + 0.5 * np.cos((th * 2.5 % math.pi - math.pi / 2) * size * 0.9)
        h = 0.55 + 0.45 * st
        c = CREAM[None, None, :] * (0.86 + 0.18 * st[..., None])
        edge = np.clip(1 - (petal - rr) / 1.6, 0, 1) * (rr < petal)
        c = c * (1 - 0.18 * edge[..., None])
        centre = _soft(rr - size * 0.2)
        c = c * (1 - centre[..., None]) + (GOLD * 0.9)[None, None, :] * centre[..., None]
        h = np.maximum(h, centre * 0.9)
        return a, c, h

    cv.stamp(x, y, size * 1.05, fn)


def sprig(cv, x, y, size, ang, rng):
    """A deep-red sprig: a short stalk with small pointed leaves in pairs."""
    n_leaf = int(rng.integers(3, 6))
    stalk = [(x + math.cos(ang) * size * t, y + math.sin(ang) * size * t) for t in np.linspace(0, 1, 6)]
    for (x0, y0), (x1, y1) in zip(stalk[:-1], stalk[1:]):
        ca0, sa0 = math.cos(ang), math.sin(ang)

        def st_fn(dx, dy, ca0=ca0, sa0=sa0):
            v = -dx * sa0 + dy * ca0
            u = dx * ca0 + dy * sa0
            a = _soft(np.abs(v) - 0.9 * size / 40) * (np.abs(u) < size / 10)
            return a, DEEP[None, None, :] * 0.9, 0.5 + 0 * a

        cv.stamp((x0 + x1) / 2, (y0 + y1) / 2, size / 9, st_fn)
    for k in range(n_leaf):
        t = (k + 0.5) / n_leaf
        px, py = x + math.cos(ang) * size * t, y + math.sin(ang) * size * t
        for side in (-1, 1):
            la = ang + side * rng.uniform(0.6, 1.0)
            ln = size * rng.uniform(0.3, 0.42) * (1.15 - 0.4 * t)
            ca, sa = math.cos(la), math.sin(la)

            def fn(dx, dy, ca=ca, sa=sa, ln=ln):
                u = dx * ca + dy * sa
                v = -dx * sa + dy * ca
                half = ln * 0.42 * np.clip(np.sin(np.clip(u / ln, 0, 1) * math.pi), 0, 1) ** 0.7
                d = np.where((u > 0) & (u < ln), np.abs(v) - half, 99)
                a = _soft(d)
                st = 0.5 + 0.5 * np.cos(v * 2.2 + u * 0.6)
                h = 0.5 + 0.4 * st
                c = DEEP[None, None, :] * (0.85 + 0.3 * st[..., None])
                return a, c, h

            cv.stamp(px, py, ln * 1.1, fn)


def swatch(px=2048, metres=0.6, seed=11):
    """The fabric over `metres` x `metres`, as px x px; tiles seamlessly."""
    rng = np.random.default_rng(seed)
    n = px
    k = px / metres / 1000.0               # px per mm
    cv = Canvas(n)
    # ground: red to raspberry in broad soft drifts, a faint weave
    m = 0.5 + 0.5 * _noise(n, int(n / 3), rng)
    m = np.clip((m - 0.25) / 0.5, 0, 1)
    ground = GROUND_A[None, None, :] * (1 - m[..., None]) + GROUND_B[None, None, :] * m[..., None]
    yy, xx = np.mgrid[0:n, 0:n]
    weave = 0.5 + 0.5 * np.sin(xx * 2 * math.pi / max(2, round(0.5 * k))) * np.sin(yy * 2 * math.pi / max(2, round(0.5 * k)))
    ground = ground * (0.96 + 0.05 * weave[..., None]) * (1 + 0.05 * _noise(n, int(n / 12), rng)[..., None])
    cv.col[:] = ground
    # branching stems: random walks from seeds spread over the torus
    tips = []
    n_stem = int(20 * (metres / 0.6) ** 2)
    for _ in range(n_stem):
        x, y = rng.uniform(0, n), rng.uniform(0, n)
        ang = rng.uniform(0, 2 * math.pi)
        branches = [(x, y, ang, 0)]
        while branches:
            x, y, ang, depth = branches.pop()
            pts = [(x, y)]
            L = rng.uniform(90, 180) * k / (1 + depth * 0.5)
            steps = 8
            for _s in range(steps):
                ang += rng.normal(0, 0.18)
                x += math.cos(ang) * L / steps
                y += math.sin(ang) * L / steps
                pts.append((x, y))
            stem(cv, pts, (4.6 if depth == 0 else 3.4) * k, rng)
            tips.append((x, y, ang))
            # leaves and sprigs along the way
            for (sx, sy) in pts[2::3]:
                if rng.random() < 0.6:
                    fan_leaf(cv, sx, sy, rng.uniform(22, 32) * k, ang + rng.choice([-1, 1]) * rng.uniform(0.5, 1.2), rng)
            if depth < 2:
                for _b in range(int(rng.integers(1, 3))):
                    branches.append((x, y, ang + rng.choice([-1, 1]) * rng.uniform(0.4, 0.9), depth + 1))
    for (x, y, ang) in tips:
        r = rng.random()
        if r < 0.45:
            fan_leaf(cv, x, y, rng.uniform(26, 36) * k, ang, rng)
        elif r < 0.75:
            flower(cv, x, y, rng.uniform(15, 21) * k, rng.uniform(0, 6.3), rng)
    # loose sprigs and a few lone flowers in the gaps
    for _ in range(int(55 * (metres / 0.6) ** 2)):
        sprig(cv, rng.uniform(0, n), rng.uniform(0, n), rng.uniform(40, 65) * k, rng.uniform(0, 2 * math.pi), rng)
    for _ in range(int(10 * (metres / 0.6) ** 2)):
        flower(cv, rng.uniform(0, n), rng.uniform(0, n), rng.uniform(13, 18) * k, rng.uniform(0, 6.3), rng)
    return np.clip(cv.col, 0, 1), np.clip(cv.h, 0, 1), np.clip(cv.w, 0, 1)


if __name__ == "__main__":
    out = sys.argv[1]
    px = int(sys.argv[2]) if len(sys.argv) > 2 else 1024
    c, h, w = swatch(px, 0.6 * px / 2048 if False else 0.6)
    Image.fromarray((c * 255).astype(np.uint8)).save(out)
    Image.fromarray((h * 255).astype(np.uint8)).save(out.replace(".png", "_h.png"))
