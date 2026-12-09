"""Sewn details added to a draped garment: hems, placket, collar, edge bindings, buttons. Each is its own strip of
cloth built on the garment's surface (so it follows every fold), slightly proud of it, with its own stitching map."""
import numpy as np
from scipy.interpolate import LinearNDInterpolator
from scipy.spatial import cKDTree

import mhlib

# bands of the trim texture (cloth_trim.webp): name -> (v0, v1 in the texture, width in metres the band stands for)
BANDS = {"hem": (0.0, 0.25, 0.020), "placket": (0.25, 0.5, 0.028), "edge": (0.5, 0.75, 0.012), "wide": (0.75, 1.0, 0.026)}
TRIM_REPEAT = 0.040  # metres of seam one repeat of the trim texture covers


class Surf:
    """A panel of a draped garment as a function of its pattern coordinates: (u, v) in metres -> point, normal, weights."""

    def __init__(self, r, panel, period=None, centre=None):
        m = r["vpanel"] == panel
        uv = r["uvm"][m].copy()
        self.period, self.centre = period, centre
        if period:
            uv[:, 0] = self._wrap(uv[:, 0])
        self.ip = LinearNDInterpolator(uv, np.concatenate([r["pos"][m], r["nrm"][m]], 1))
        self.kd = cKDTree(uv)
        self.W = r["W"][m]
        self.lo, self.hi = uv.min(0), uv.max(0)

    def _wrap(self, u):
        return (u - self.centre + self.period / 2) % self.period - self.period / 2 + self.centre if self.period else u

    def __call__(self, u, v):
        q = np.stack([self._wrap(np.asarray(u, float)), np.asarray(v, float)], 1)
        out = self.ip(q)
        bad = np.isnan(out[:, 0])
        _, i = self.kd.query(q)
        if bad.any():  # just off the edge of the panel: take the nearest point of it
            out[bad] = self.ip(self.kd.data[i[bad]] * 0.999 + q[bad] * 0.001)
            still = np.isnan(out[:, 0])
            if still.any():
                out[still] = self.ip(self.kd.data[i[still]])
        n = out[:, 3:]
        n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        return out[:, :3], n, self.W[i]


def grid_mesh(rows, closed=False):
    """Triangles of a grid of points given as rows (R, C, 3); closed joins the last column to the first."""
    R, C = rows.shape[:2]
    idx = np.arange(R * C).reshape(R, C)
    cs = np.arange(C) if closed else np.arange(C - 1)
    a = idx[:-1][:, cs]
    b = idx[:-1][:, (cs + 1) % C]
    c = idx[1:][:, cs]
    d = idx[1:][:, (cs + 1) % C]
    return np.concatenate([np.stack([a, c, b], -1).reshape(-1, 3), np.stack([b, c, d], -1).reshape(-1, 3)])


class Trim:
    """Collects strips into one mesh: positions, normals, weights, uv0 (print) and uv1 (trim texture)."""

    def __init__(self):
        self.P, self.N, self.W, self.uv0, self.uv1, self.T = [], [], [], [], [], []
        self.n = 0

    def add(self, P, W, uv0, uv1, tris, flip=False):
        P = np.asarray(P, float).reshape(-1, 3)
        t = np.asarray(tris)
        if flip:
            t = t[:, ::-1]
        self.P.append(P)
        self.W.append(np.asarray(W).reshape(len(P), -1))
        self.uv0.append(np.asarray(uv0).reshape(-1, 2))
        self.uv1.append(np.asarray(uv1).reshape(-1, 2))
        self.T.append(t + self.n)
        self.N.append(mhlib.tri_normals(P, t))
        self.n += len(P)

    def result(self):
        if not self.P:
            return None
        return dict(pos=np.concatenate(self.P), nrm=np.concatenate(self.N), W=np.concatenate(self.W), uv0=np.concatenate(self.uv0), uv1=np.concatenate(self.uv1), tris=np.concatenate(self.T))


def band_v(name, across_m):
    """Texture v of a distance across a band (0 = the free edge)."""
    v0, v1, w = BANDS[name]
    return v0 + (v1 - v0) * np.clip(np.asarray(across_m) / w, 0.02, 0.97)


def hem(trim, surf, u0, u1, v_edge, inward, width, tile, band="hem", step=0.004, lift=0.0005, closed=True, outward_sign=1.0):
    """A turned-up hem along the line v = v_edge of a panel, from u0 to u1. inward: +1 if the garment lies at
    larger v. The strip covers `width` of the outside, wraps the edge and shows a little inside."""
    n = max(8, int(round((u1 - u0) / step)))
    us = np.linspace(u0, u1, n, endpoint=not closed)
    prof = [(width, lift, 0.0), (width * 0.55, lift * 1.2, 0.0), (0.0015, lift * 1.3, 0.0), (0.0002, 0.0, 0.0), (0.0015, -lift * 1.3, 0.0), (width * 0.7, -lift, 0.0)]
    rows, uv0, uv1, Ws = [], [], [], []
    for k, (acr, lf, _) in enumerate(prof):
        p, nrm, W = surf(us, np.full(n, v_edge + inward * max(acr, 0.0004)))
        if acr < 0.0005:  # the fold itself hangs a hair below the garment's own edge
            p0, _, _ = surf(us, np.full(n, v_edge + inward * 0.004))
            d = p - p0
            p = p + d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9) * 0.0006
        rows.append(p + nrm * lf * outward_sign)
        Ws.append(W)
        uv0.append(np.stack([us, -(v_edge + inward * acr) * np.ones(n)], 1) / tile)
        across = acr if k < 4 else 0.0005  # inside rows reuse the fold's part of the band
        uv1.append(np.stack([us / TRIM_REPEAT, band_v(band, across) * np.ones(n)], 1))
    rows = np.stack(rows)
    tris = grid_mesh(rows, closed)
    trim.add(rows, np.stack(Ws).reshape(len(prof) * n, -1), np.stack(uv0), np.stack(uv1), tris, flip=(inward * outward_sign > 0))


def placket(trim, surf, u_c, v_top, v_bot, width, tile, step=0.004, lift=0.0009):
    """The button band down the centre front: a strip `width` wide, two layers proud, stitched down both edges."""
    n = max(8, int(round((v_top - v_bot) / step)))
    vs = np.linspace(v_top, v_bot, n)
    offs = [-width / 2 - 0.0002, -width / 2, -width / 2 + 0.002, -width / 4, 0.0, width / 4, width / 2 - 0.002, width / 2, width / 2 + 0.0002]
    lifts = [0.0001, lift * 0.8, lift, lift, lift, lift, lift, lift * 0.8, 0.0001]
    cols, uv0, uv1, Ws = [], [], [], []
    for o, lf in zip(offs, lifts):
        p, nrm, W = surf(np.full(n, u_c + o), vs)
        cols.append(p + nrm * lf)
        Ws.append(W)
        uv0.append(np.stack([np.full(n, o), -vs], 1) / tile)  # the band is cut on the straight grain, its own piece
        uv1.append(np.stack([vs / TRIM_REPEAT, band_v("placket", np.full(n, o + width / 2))], 1))
    cols = np.stack(cols)
    trim.add(cols, np.stack(Ws).reshape(len(offs) * n, -1), np.stack(uv0), np.stack(uv1), grid_mesh(cols), flip=True)


class Shell:
    """Nearest-point lookups on a draped garment (for strips that are not laid out in pattern coordinates)."""

    def __init__(self, r):
        self.P, self.N, self.W = r["pos"], r["nrm"], r["W"]
        self.kd = cKDTree(self.P)

    def snap(self, p):
        _, i = self.kd.query(p)
        # the point of the surface's tangent plane under p, not just the nearest vertex
        d = p - self.P[i]
        q = p - (d * self.N[i]).sum(1, keepdims=True) * self.N[i]
        return q, self.N[i], self.W[i]


def edge_frame(loop_P, shell, away_from):
    """For an open boundary polyline: tangent, surface normal and the in-surface direction away from the opening."""
    t = np.gradient(loop_P, axis=0)
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
    _, n, W = shell.snap(loop_P)
    b = np.cross(n, t)
    b /= np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9)
    sgn = np.sign(((loop_P - away_from) * b).sum(1))
    sgn[sgn == 0] = 1
    # one sign for the whole line (the majority), so a stray vertex cannot flip the strip
    b *= np.sign(np.sum(sgn))
    return t, n, b, W


def resample(P, step):
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    n = max(4, int(round(d[-1] / step)))
    s = np.linspace(0, d[-1], n)
    return np.stack([np.interp(s, d, P[:, k]) for k in range(3)], 1), s


def smooth_line(P, iters=4):
    P = P.copy()
    for _ in range(iters):
        P[1:-1] = 0.25 * P[:-2] + 0.5 * P[1:-1] + 0.25 * P[2:]
    return P


def binding(trim, line, shell, away_from, width, tile, band="edge", lift=0.0006):
    """A narrow turned edge along an open boundary line (the V of a neckline)."""
    P, s = resample(smooth_line(line), 0.004)
    t, n, b, W = edge_frame(P, shell, away_from)
    prof = [(width, lift), (width * 0.5, lift * 1.3), (0.0, lift * 1.3), (-0.0004, 0.0), (0.0, -lift * 1.3), (width * 0.8, -lift)]
    rows, uv0, uv1, Ws = [], [], [], []
    for k, (acr, lf) in enumerate(prof):
        q, nn, WW = shell.snap(P + b * acr)
        rows.append(q + nn * lf)
        Ws.append(WW)
        uv0.append(np.stack([s, np.full(len(s), acr)], 1) / tile)
        uv1.append(np.stack([s / TRIM_REPEAT, band_v(band, max(acr, 0) if k < 3 else 0.0) * np.ones(len(s))], 1))
    rows = np.stack(rows)
    tr = grid_mesh(rows)
    trim.add(rows, np.stack(Ws).reshape(len(prof) * len(s), -1), np.stack(uv0), np.stack(uv1), tr)
    return P


def collar(trim, line, shell, centre, axis, tile, stand=0.019, back=0.044, point=0.066, lift=0.0024):
    """A shirt collar on a neckline (an open line from one front corner round the back to the other): a stand
    against the neck, a soft roll, and a leaf that falls onto the shoulders and ends in points at the front."""
    P, s = resample(smooth_line(line, 8), 0.004)
    P = smooth_line(P, 40)  # the collar is cut as a clean curve whatever small waves the draped edge has
    L = s[-1]
    t, n, b, W = edge_frame(P, shell, centre)
    f = np.abs(s / L - 0.5) * 2  # 0 at the centre back, 1 at the front ends
    e = f * f * (3 - 2 * f)
    width = back + (point - back) * np.clip((f - 0.45) / 0.55, 0, 1) ** 1.5
    axis = np.asarray(axis, float)
    rad = P - centre
    rad = rad - np.outer(rad @ axis, axis)
    rad /= np.maximum(np.linalg.norm(rad, axis=1, keepdims=True), 1e-9)
    up = axis[None, :] - rad * 0.12  # the stand leans in to the neck a little
    up /= np.linalg.norm(up, axis=1, keepdims=True)
    st = (stand * (1 - 0.30 * e))[:, None]  # lower at the front
    out = rad * 0.6 + b * 0.4  # which way the leaf falls
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    # at the front the leaf sweeps forward and down toward its point
    b2 = b + (t * np.sign(s / L - 0.5)[:, None]) * (0.55 * np.clip((f - 0.6) / 0.4, 0, 1))[:, None]
    b2 /= np.linalg.norm(b2, axis=1, keepdims=True)
    one = np.ones(len(s))

    def lay(dist, lf):
        q, nn, _ = shell.snap(P + b2 * np.asarray(dist)[:, None])
        return q + nn * np.asarray(lf)[:, None]

    top = P + up * st  # the fold line
    edge = smooth_line(lay(width, lift * one), 5)
    rows, across = [], []
    rows.append(P - up * 0.003 - rad * 0.002); across.append(-st[:, 0])        # inside foot of the stand
    rows.append(P + up * st * 0.6 - rad * 0.0025); across.append(-st[:, 0] * 0.4)
    rows.append(top - rad * 0.0015); across.append(-0.002 * one)
    rows.append(top + up * 0.0022 + out * 0.0020); across.append(0 * one)      # the roll
    rows.append(top + out * 0.0055 - up * 0.0015); across.append(0.005 * one)
    # the fall: from the roll down to the edge lying on the garment, bowed a little outward
    for k in (0.30, 0.55, 0.80):
        a = top + out * 0.0055 - up * 0.0015
        bow = np.sin(np.pi * k) * 0.0035
        rows.append(a * (1 - k) + edge * k + out * bow); across.append(0.005 + (width - 0.005) * k)
    rows.append(edge); across.append(width)                                    # the leaf's edge
    under = smooth_line(lay(width - 0.0008, (lift - 0.0012) * one), 5)
    rows.append(under); across.append(width)                                   # its thickness
    a = top + out * 0.0040 - up * 0.0030
    rows.append(a * 0.3 + under * 0.7); across.append(width * 0.7)
    rows = np.stack(rows)
    across = np.stack(across)
    _, _, WW = shell.snap(rows.reshape(-1, 3))
    uv0 = np.stack([np.broadcast_to(s, across.shape), across], -1) / tile
    edge_d = np.clip(width[None, :] - across, 0, None)
    uv1 = np.stack([np.broadcast_to(s, across.shape) / TRIM_REPEAT, band_v("edge", edge_d)], -1)
    trim.add(rows, WW, uv0, uv1, grid_mesh(rows))
    return P, width


def button(center, normal, up, radius=0.0056, seg=20):
    """A four-hole shirt button: (positions, normals, tris, colour id per vertex: 0 body, 1 thread)."""
    n = normal / np.linalg.norm(normal)
    u = up - (up @ n) * n
    u /= np.linalg.norm(u)
    w = np.cross(n, u)
    prof = np.array([(0.0, 0.55), (0.30, 0.50), (0.55, 0.60), (0.72, 1.0), (0.90, 1.55), (0.98, 1.80), (1.0, 1.45), (0.97, 0.5), (0.92, 0.0)])
    prof[:, 0] *= radius
    prof[:, 1] *= radius / 5.6 * 1.25
    ang = np.arange(seg) / seg * 2 * np.pi
    P = []
    for r, h in prof:
        P.append(center + n * h + np.outer(np.cos(ang) * r, w) + np.outer(np.sin(ang) * r, u))
    P = np.stack(P)
    tris = grid_mesh(P, closed=True)
    P = P.reshape(-1, 3)
    col = np.zeros(len(P), int)
    # thread: two bars across the middle, lying in the dish
    bars = []
    for sgn in (-1, 1):
        a = (w * 0.24 * sgn + u * 0.24) * radius
        b_ = (w * 0.24 * sgn - u * 0.24) * radius
        bars.append((a, b_))
    for a, b_ in bars:
        d = b_ - a
        side = np.cross(n, d)
        side = side / np.linalg.norm(side) * radius * 0.055
        h0, h1 = n * prof[0, 1] * 0.95, n * (prof[0, 1] + radius * 0.07)
        ring = [a - side, a + side, b_ + side, b_ - side]
        pts = np.array([center + p + h0 for p in ring] + [center + (p * 0.96) + h1 for p in ring])
        t = np.array([[4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]) + len(P)
        P = np.concatenate([P, pts])
        tris = np.concatenate([tris, t])
        col = np.concatenate([col, np.ones(8, int)])
    # the four holes: tiny dark pits drawn as discs just above the dish floor
    return P, mhlib.tri_normals(P, tris), tris, col
