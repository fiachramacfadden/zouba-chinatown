"""Texture baking for the hero pipeline: everything a per-texel bake needs, with all sizes in millimetres on the
surface (not in pixels), so a recipe gives the same result at any texture size and on any character.

  Texels(surface, res)        position, normal and texel density for every texel of a UV-mapped surface
  Field(points)               nearest-feature queries (strokes, dots) through a KD-tree
  strokes(...)                lines grown over the surface along a direction field (wrinkles, hairs, capillaries)
  noise2 / noise3             band-limited noise (2D tiling by FFT; 3D value noise for seam-free fields)
  normal_map(height, texels)  tangent-space normal map that matches three.js's derivative tangent frame
"""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

import native


class Texels:
    def __init__(self, s, res, tri_mask=None):
        """s: surface dict (pos, nrm, uv with v down, tris). res: size, or (width, height). tri_mask: which triangles own texels."""
        self.rw, self.rh = (res, res) if np.isscalar(res) else res
        self.res = max(self.rw, self.rh)
        tris = s["tris"] if tri_mask is None else s["tris"][tri_mask]
        self.tris = tris
        face, bary = native.raster_uv(s["uv"], tris, self.rw, self.rh)
        self.mask = face >= 0
        self.face = face
        self.idx = np.nonzero(self.mask.ravel())[0]
        f = face.ravel()[self.idx]
        w0, w1 = bary.reshape(-1, 2)[self.idx].T
        self.w = np.stack([w0, w1, 1 - w0 - w1], 1).astype(np.float32)
        self.corners = tris[f]
        self.P = self.interp(s["pos"]).astype(np.float32)
        n = self.interp(s["nrm"])
        self.N = (n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)).astype(np.float32)
        # texel density (uv units per metre) per triangle, as three.js's derivative frame sees it: max(|grad u|, |grad v|)
        p0, p1, p2 = (s["pos"][tris[:, k]] for k in range(3))
        u0, u1, u2 = (s["uv"][tris[:, k]] for k in range(3))
        e1, e2 = p1 - p0, p2 - p0
        d1, d2 = u1 - u0, u2 - u0
        nn = np.cross(e1, e2)
        a2 = np.maximum((nn * nn).sum(1), 1e-30)
        # gradient of a scalar g over the triangle: (dg1 (e2 x n) + dg2 (n x e1)) / |n|^2
        c1, c2 = np.cross(e2, nn), np.cross(nn, e1)
        gu = (d1[:, :1] * c1 + d2[:, :1] * c2) / a2[:, None]
        gv = (d1[:, 1:] * c1 + d2[:, 1:] * c2) / a2[:, None]
        dens = np.maximum(np.linalg.norm(gu, axis=1), np.linalg.norm(gv, axis=1))
        # texels per metre, as the geometric mean of the two axes (for areas and blurs)
        tpm = np.sqrt(np.maximum(np.linalg.norm(np.cross(gu, gv), axis=1), 1e-12) * self.rw * self.rh)
        # smooth per vertex so the normal map has no facet steps
        acc = np.zeros(len(s["pos"]))
        cnt = np.zeros(len(s["pos"]))
        for k in range(3):
            np.add.at(acc, tris[:, k], dens)
            np.add.at(cnt, tris[:, k], 1)
        self.vdens = acc / np.maximum(cnt, 1)
        self.dens = self.interp(self.vdens).astype(np.float32)
        acc[:] = 0
        for k in range(3):
            np.add.at(acc, tris[:, k], tpm)
        self.px_per_mm = (self.interp(acc / np.maximum(cnt, 1)) / 1000.0).astype(np.float32)

    def interp(self, vattr):
        """A per-vertex attribute at every covered texel."""
        a = np.asarray(vattr)
        c = self.corners
        if a.ndim == 1:
            return a[c[:, 0]] * self.w[:, 0] + a[c[:, 1]] * self.w[:, 1] + a[c[:, 2]] * self.w[:, 2]
        return a[c[:, 0]] * self.w[:, :1] + a[c[:, 1]] * self.w[:, 1:2] + a[c[:, 2]] * self.w[:, 2:3]

    def image(self, values, fill=0.0, pad=True):
        """Values at covered texels -> (res, res[, c]) image, edges dilated so mip levels do not bleed the fill."""
        v = np.asarray(values)
        shape = (self.rw * self.rh,) + v.shape[1:]
        im = np.full(shape, fill, np.float32)
        im[self.idx] = v
        im = im.reshape((self.rh, self.rw) + v.shape[1:])
        if pad:
            ind = ndimage.distance_transform_edt(~self.mask, return_distances=False, return_indices=True)
            im = im[ind[0], ind[1]]
        return im

    def sample(self, image):
        """An image's values at the covered texels (nearest)."""
        return image.reshape((self.rw * self.rh,) + image.shape[2:])[self.idx]

    def blur_mm(self, values, mm):
        """Gaussian blur of a per-texel scalar by a surface distance (uses the mean texel density)."""
        sig = mm * float(np.median(self.px_per_mm))
        m = self.mask.astype(np.float32)
        im = self.image(values, pad=False)
        num = ndimage.gaussian_filter(im, sig)
        den = ndimage.gaussian_filter(m, sig)
        return self.sample(num / np.maximum(den, 1e-6))


def normal_map(height_m, tex, extra_xy=None):
    """Tangent-space normal map (res, res, 3 in 0..1) from a height in metres at the covered texels."""
    h = tex.image(height_m)
    # central differences in uv units (v down), then to a slope with the texel density
    hu = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * tex.rw
    hv = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * tex.rh
    # three.js's frame is T = grad u / D, B = grad v / D with D = max(|grad u|, |grad v|), and the tilted normal
    # is N - (h_u grad u + h_v grad v) = N - D (h_u T + h_v B): so the map's xy is -D (h_u, h_v).
    d = tex.image(tex.dens)
    x, y = -hu * d, -hv * d
    if extra_xy is not None:
        x, y = x + extra_xy[..., 0], y + extra_xy[..., 1]
    n = np.stack([x, y, np.ones_like(x)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


# ------------------------------------------------------------------------------------------ noise

def noise2(res, lo, hi, seed, slope=1.0):
    """Tiling band-pass noise, zero mean, unit variance. lo, hi: wavelengths in pixels (features between them)."""
    rng = np.random.default_rng(seed)
    f = np.fft.rfft2(rng.standard_normal((res, res)))
    fy = np.fft.fftfreq(res)[:, None]
    fx = np.fft.rfftfreq(res)[None, :]
    r = np.sqrt(fx * fx + fy * fy)
    r[0, 0] = 1e-9
    band = (r > 1.0 / hi) & (r < 1.0 / lo)
    f *= band * r ** (-slope)
    out = np.fft.irfft2(f, s=(res, res))
    return (out / max(out.std(), 1e-12)).astype(np.float32)


def _hash3(ix, iy, iz, seed):
    h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 974711) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFF) / 16777215.0


def value3(p, seed=0):
    """Smooth value noise in 3D, 0..1, period 1 in p's units."""
    p = np.asarray(p, np.float64)
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * (3 - 2 * f)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out = out + w * _hash3(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return out


def noise3(p_m, mm, seed=0, octaves=3, gain=0.5):
    """Fractal noise over 3D positions (metres): features of about `mm` millimetres. Roughly -1..1, seam-free."""
    out = 0
    amp, tot = 1.0, 0.0
    q = np.asarray(p_m, np.float64) * (1000.0 / mm)
    for o in range(octaves):
        out = out + amp * (value3(q * (2 ** o) + 17.3 * o, seed + o) * 2 - 1)
        tot += amp
        amp *= gain
    return (out / tot * 1.8).astype(np.float32)


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------------------------------ surface features

class Surface:
    """Dense samples of a surface, for snapping points back onto it and reading its normal."""

    def __init__(self, P, N):
        self.P, self.N = np.asarray(P, np.float64), np.asarray(N, np.float64)
        self.kd = cKDTree(self.P)

    def snap(self, p):
        _, i = self.kd.query(p, workers=-1)
        return self.P[i], self.N[i], i


def strokes(surf, seeds, dir_fn, length_mm, step_mm=0.12, rng=None, wobble=0.0, both=True):
    """Grow one line from each seed along dir_fn(points, normals) -> unit tangent-ish vectors.
    length_mm: per-seed full length. Returns (points (M,3), stroke id (M), t (M) 0..1 along the stroke)."""
    rng = rng or np.random.default_rng(0)
    S = len(seeds)
    length_mm = np.broadcast_to(np.asarray(length_mm, float), (S,))
    nmax = int(np.ceil(length_mm.max() / step_mm / (2 if both else 1)))
    step = step_mm / 1000.0
    out = []
    for sgn in ((1, -1) if both else (1,)):
        p, n, _ = surf.snap(seeds)
        prev = None
        alive = np.ones(S, bool)
        ph = rng.uniform(0, 6.283, S)
        for k in range(nmax):
            d = dir_fn(p, n)
            d = d - (d * n).sum(1, keepdims=True) * n
            if wobble:
                side = np.cross(n, d)
                d = d + side * (wobble * np.sin(ph + k * step_mm * 0.9))[:, None]
            d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-12)
            if prev is None:
                d = d * sgn
            else:
                flip = (d * prev).sum(1) < 0
                d[flip] *= -1
            prev = d
            p, n, _ = surf.snap(p + d * step)
            dist = (k + 1) * step_mm
            half = length_mm / (2 if both else 1)
            alive = dist <= half
            if not alive.any():
                break
            t = 0.5 + sgn * dist / length_mm if both else dist / length_mm
            out.append((p[alive].copy(), np.nonzero(alive)[0], t[alive]))
    if both:
        p, n, _ = surf.snap(seeds)
        out.append((p, np.arange(S), np.full(S, 0.5)))
    P = np.concatenate([o[0] for o in out])
    sid = np.concatenate([o[1] for o in out])
    t = np.concatenate([o[2] for o in out])
    order = np.lexsort((t, sid))
    return P[order], sid[order], t[order]


class Field:
    """Nearest-feature lookups. Points are stroke samples (ordered along each stroke) or loose dots."""

    def __init__(self, P, sid=None):
        self.P = np.asarray(P, np.float64)
        self.sid = sid
        self.kd = cKDTree(self.P)

    def nearest(self, q, max_mm):
        """Distance in mm to the nearest feature (inf beyond max_mm) and that feature's point index."""
        d, i = self.kd.query(q, distance_upper_bound=max_mm / 1000.0, workers=-1)
        hit = np.isfinite(d)
        i = np.where(hit, i, 0)
        if self.sid is not None and hit.any():
            # distance to the two segments around the nearest sample, so lines are smooth and not beaded
            qq = np.asarray(q, np.float64)[hit]
            ii = i[hit]
            best = d[hit].copy()
            for o in (-1, 1):
                j = np.clip(ii + o, 0, len(self.P) - 1)
                same = self.sid[j] == self.sid[ii]
                a, b = self.P[ii], self.P[j]
                ab = b - a
                tt = np.clip(((qq - a) * ab).sum(1) / np.maximum((ab * ab).sum(1), 1e-18), 0, 1)
                dd = np.linalg.norm(qq - (a + ab * tt[:, None]), axis=1)
                best = np.where(same, np.minimum(best, dd), best)
            d[hit] = best
        return np.where(hit, d * 1000.0, np.inf), i


def scatter(tex, n, weight, rng):
    """n random covered texels drawn with probability ~ weight / texel density^2 (uniform over the surface)."""
    w = np.maximum(weight, 0) / np.maximum(tex.px_per_mm.astype(np.float64) ** 2, 1e-9)
    w = w / w.sum()
    i = rng.choice(len(w), size=n, replace=True, p=w)
    return i


def area_mm2(tex, weight=None):
    a = 1.0 / np.maximum(tex.px_per_mm.astype(np.float64), 1e-9) ** 2
    return float((a if weight is None else a * weight).sum())
