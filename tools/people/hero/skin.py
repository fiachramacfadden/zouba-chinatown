"""Human skin, baked from code. One recipe for every character: the parameters (age, tone, sun, oil) come from
the character file. Sizes are millimetres on the surface.

Maps written for a surface (all in the surface's own UV atlas):
  albedo   sRGB colour
  normal   tangent space, matches three.js's derivative frame (see bake.normal_map)
  packed   R ambient occlusion, G roughness, B thinness (light through ears, nose wings), A specular level
"""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

import bake
from bake import smooth

MM = 0.001


def lin2srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x < 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def srgb2lin(x):
    x = np.asarray(x, float)
    return np.where(x < 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


# Absorption of the two pigments per RGB band (relative). Melanin takes blue hardest; haemoglobin takes green and
# blue and leaves red, which is why blood shows as red and veins as blue-grey.
SIGMA_MEL = np.array([0.55, 1.05, 1.75])
SIGMA_HEM = np.array([0.10, 1.25, 0.95])
DERMIS = np.array([0.90, 0.84, 0.78])  # linear reflectance of skin with no pigment


def skin_colour(mel, hem, sallow=0.0):
    """Linear RGB from pigment amounts (arrays)."""
    c = DERMIS[None, :] * np.exp(-mel[:, None] * SIGMA_MEL[None, :]) * np.exp(-hem[:, None] * SIGMA_HEM[None, :])
    if np.ndim(sallow) or sallow:
        c = c * np.exp(-np.asarray(sallow)[..., None] * np.array([0.0, 0.10, 0.55])[None, :])
    return c


def polyline(points, spacing_mm=0.25):
    """Resample a polyline (Catmull-Rom through the points) at an even spacing."""
    p = np.asarray(points, float)
    if len(p) < 2:
        return p
    q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    out = []
    for i in range(len(p) - 1):
        p0, p1, p2, p3 = q[i], q[i + 1], q[i + 2], q[i + 3]
        n = max(2, int(np.linalg.norm(p2 - p1) / (spacing_mm * MM)))
        t = np.linspace(0, 1, n, endpoint=False)[:, None]
        out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(p[-1:])
    return np.concatenate(out)


class Curves:
    """A set of named creases: polylines on the surface with a depth and width along them."""

    def __init__(self, surf):
        self.surf = surf
        self.P, self.sid, self.t, self.depth, self.width = [], [], [], [], []
        self.n = 0

    def add(self, pts, depth_mm, width_mm, taper=(0.25, 0.25), snap=True, spacing=0.2):
        p = polyline(pts, spacing)
        if snap:
            p = self.surf.snap(p)[0]
        t = np.linspace(0, 1, len(p))
        k = smooth(t, 0, max(taper[0], 1e-6)) * (1 - smooth(t, 1 - max(taper[1], 1e-6), 1))
        self.P.append(p)
        self.sid.append(np.full(len(p), self.n))
        self.t.append(t)
        self.depth.append(depth_mm * (0.25 + 0.75 * k))
        self.width.append(width_mm * (0.5 + 0.5 * k))
        self.n += 1
        return self

    def field(self):
        self.Pc = np.concatenate(self.P)
        self.dc, self.wc = np.concatenate(self.depth), np.concatenate(self.width)
        return bake.Field(self.Pc, np.concatenate(self.sid))

    def groove(self, q, reach=4.0):
        """Height (mm, negative) of the creases at points q: a narrow V with a soft shoulder."""
        f = self.field()
        d, i = f.nearest(q, reach)
        hit = np.isfinite(d)
        h = np.zeros(len(q), np.float32)
        w, dep = self.wc[i[hit]], self.dc[i[hit]]
        x = d[hit] / w
        h[hit] = -dep * (0.7 * np.exp(-x * x * 2.2) + 0.3 * np.exp(-x * x * 0.22))
        return h, np.where(hit, d, np.inf)


def ndimage_blur(hs, values, mm):
    return hs.tex.blur_mm(values, mm)


def thin_out(P, r_mm):
    """Drop points closer than r to an earlier point (cheap blue noise). r_mm may be per point."""
    r = np.broadcast_to(np.asarray(r_mm, float), (len(P),)) * MM
    kd = cKDTree(P)
    pairs = kd.query_pairs(float(r.max()), output_type="ndarray")
    if len(pairs) == 0:
        return np.ones(len(P), bool)
    d = np.linalg.norm(P[pairs[:, 0]] - P[pairs[:, 1]], axis=1)
    close = d < np.minimum(r[pairs[:, 0]], r[pairs[:, 1]])
    keep = np.ones(len(P), bool)
    keep[pairs[close, 1]] = False  # the later of each pair goes; good enough, and order-independent of texture size
    return keep


def blobs(q, centres, radius_mm, seed, rough=0.45, soft=0.25):
    """Irregular spots: 0..1 coverage of points q by blobs (per-blob radius), edges broken up by noise."""
    out = np.zeros(len(q), np.float32)
    which = np.zeros(len(q), np.int64)
    if len(centres) == 0:
        return out, which
    radius_mm = np.broadcast_to(np.asarray(radius_mm, float), (len(centres),))
    kd = cKDTree(centres)
    rmax = float(radius_mm.max()) * 1.6
    d, i = kd.query(q, distance_upper_bound=rmax * MM, workers=-1)
    hit = np.isfinite(d)
    r = radius_mm[i[hit]]
    n = bake.noise3(q[hit], np.maximum(r.mean() * 0.9, 0.6), seed, octaves=3)
    x = d[hit] / MM / r * (1 + rough * n)
    out[hit] = 1 - smooth(x, 1 - soft, 1 + soft)
    which[hit] = i[hit]
    return out, which


class SkinBase:
    """What every skin bake shares: the texels, a surface to grow lines on, the character's knobs."""

    DEFAULT = dict(
        tone=(198, 152, 120),   # mean sRGB of sunlit cheek skin
        age=58,                 # years: drives wrinkle depth and count, spots, pore size
        sun=0.6,                # lifetime sun: spots, mottling, melasma (0..1)
        oil=0.5,                # sebum: specular level and smoothness of the T-zone (0..1)
        flush=0.5,              # redness of cheeks, nose, ears (0..1)
        seed=7,
    )

    def __init__(self, char, s, res, masks_dir, seed_offset=0):
        self.k = dict(self.DEFAULT, **getattr(char, "SKIN", {}))
        self.s, self.res = s, res
        self.rng = np.random.default_rng(self.k["seed"] + seed_offset)
        self.tex = bake.Texels(s, res)
        t = self.tex
        self.P = t.P.astype(np.float64)
        self.N = t.N.astype(np.float64)
        # surface samples for growing lines
        # (a random subset: a regular one leaves a lattice that shows up as ripples in the lines)
        sub = np.sort(self.rng.choice(len(self.P), size=min(len(self.P), 1_600_000), replace=False))
        self.surf = bake.Surface(self.P[sub], self.N[sub])
        self.masks_dir = masks_dir
        self.age_k = float(np.clip((self.k["age"] - 25) / 45.0, 0, 1.2))  # 0 at 25, 1 at 70
        tgt = srgb2lin(np.array(self.k["tone"]) / 255.0)
        A = np.stack([SIGMA_MEL, SIGMA_HEM], 1)
        m0, h0 = np.linalg.lstsq(A, -np.log(tgt / DERMIS), rcond=None)[0]
        self.m0, self.h0 = m0, max(h0, 0.05)

    def base_mask(self, name):
        """One of the base mesh's own mask textures (lips, eyelids, ears, face ...) at the texels, 0..1."""
        from PIL import Image

        m = np.asarray(Image.open(f"{self.masks_dir}/mpfb_{name}.jpg").convert("L"), np.float32) / 255.0
        uvb = self.tex.interp(self.s["uv_base"])
        x = uvb[:, 0] * m.shape[1] - 0.5
        y = (1 - uvb[:, 1]) * m.shape[0] - 0.5
        return ndimage.map_coordinates(m, [y, x], order=1, mode="nearest")

    def near(self, pts, mm):
        """Gaussian falloff (1 at the points, sigma mm) of the distance to a point set."""
        pts = np.atleast_2d(pts)
        d, _ = cKDTree(pts).query(self.P, workers=-1)
        return np.exp(-0.5 * (d / (mm * MM)) ** 2).astype(np.float32), d / MM

    def seeds(self, weight, spacing_mm):
        """Points spread over a weighted region about spacing_mm apart."""
        w = np.clip(weight, 0, 1).astype(np.float64)
        area = bake.area_mm2(self.tex, w)
        n = int(area / (spacing_mm ** 2) * 1.6)
        if n < 1:
            return np.zeros((0, 3))
        i = bake.scatter(self.tex, n, w, self.rng)
        p = self.P[i]
        return p[thin_out(p, spacing_mm * 0.75)]

    def tangent(self, n, axis):
        """Unit tangent closest to a world axis."""
        a = np.broadcast_to(np.asarray(axis, float), n.shape)
        t = a - (a * n).sum(1, keepdims=True) * n
        return t / np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)

    def grow(self, sets, weight, spacing, dir_fn, length, depth, width, wobble=0.25, branch=True):
        """Fine lines over a region: appends (points, id, t, depth, width) to sets."""
        rng = self.rng
        sd = self.seeds(weight, spacing)
        if len(sd) == 0:
            return
        ln = rng.uniform(length[0], length[1], len(sd))
        seed_n = int(rng.integers(1, 10000))

        def wob(p, n, f=dir_fn, k=wobble, sn=seed_n):
            d = f(p, n)
            d = d - (d * n).sum(1, keepdims=True) * n
            d = d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
            side = np.cross(n, d)
            return d + side * (k * 1.6 * bake.noise3(p, 2.2, sn, 2))[:, None]

        P, sid, t = bake.strokes(self.surf, sd, wob, ln, 0.15, rng, 0.0)
        # depth is uneven along a real line (deep where the skin folds most, fading in and out), and lines differ
        # a great deal from one to the next: a few deep ones among many faint
        per = rng.uniform(depth[0], depth[1], len(sd)) * rng.lognormal(0, 0.45, len(sd)).clip(0.3, 2.6)
        along = 0.55 + 0.9 * np.clip(0.5 + bake.noise3(P, 2.6, seed_n + 3, 2), 0, 1)
        dp = per[sid] * np.sin(np.pi * t) ** 0.7 * 1.3 * along
        wd = rng.uniform(width[0], width[1], len(sd))[sid]
        sets.append((P, sid, t, dp, wd))
        # branches: about a third of the lines fork, the branch leaving at 30 to 60 degrees and running shorter
        # and shallower; where two lines meet the skin is cut into the lozenges older skin shows
        nb = int(len(sd) * 0.38)
        if nb > 4 and branch:
            pick = rng.choice(len(sd), nb, replace=False)
            at = rng.uniform(0.2, 0.8, len(sd))
            best = np.full(len(sd), -1)
            err = np.full(len(sd), 9.0)
            e = np.abs(t - at[sid])
            o = np.argsort(e)[::-1]
            best[sid[o]] = o  # the last write per stroke is its smallest error
            bp = P[best[pick]]
            ang = np.radians(rng.uniform(30, 60, 1)[0])

            def fork(p, n, sn=seed_n):
                d = wob(p, n)
                d = d - (d * n).sum(1, keepdims=True) * n
                d = d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
                side = np.cross(n, d)
                sg = np.where(bake.noise3(p, 3.1, sn + 7, 1) > 0, 1.0, -1.0)[:, None]
                return d * np.cos(ang) + side * np.sin(ang) * sg

            P2, sid2, t2 = bake.strokes(self.surf, bp, fork, ln[pick] * rng.uniform(0.25, 0.55, nb), 0.15, rng, 0.0, both=False)
            dp2 = per[pick][sid2] * 0.75 * (1 - t2) ** 0.8
            wd2 = rng.uniform(width[0], width[1], nb)[sid2] * 0.85
            sets.append((P2, sid2, t2, dp2, wd2))

    def carve(self, h, cav, sets, reach=0.7):
        """Cut fine-line sets into a height field (mm) and its cavity map."""
        for (sp, sid, t, dp, wd) in sets:
            f = bake.Field(sp, sid)
            d, i = f.nearest(self.P, reach)
            hit = np.isfinite(d)
            x = d[hit] / wd[i[hit]]
            gg = dp[i[hit]] * np.exp(-x * x * 1.6)
            h[hit] -= gg
            cav[hit] = np.maximum(cav[hit], np.clip(gg / 0.12, 0, 1))


class HeadSkin(SkinBase):
    """Bakes the head. `char.SKIN` gives the knobs; anything missing takes the default in SkinBase."""

    def __init__(self, char, s, L, res, masks_dir, occ_mesh=None):
        super().__init__(char, s, res, masks_dir)
        self.L = L
        self.regions()

    # ------------------------------------------------------------------ regions
    def regions(self):
        L, P, N = self.L, self.P, self.N
        R = {}
        u = L["face_h"] / 0.105  # face size relative to the average woman
        self.u = u
        R["lips"] = self.base_mask("lips")
        R["lidmask"] = self.base_mask("eyelids")
        R["ear"] = self.base_mask("ears")
        R["face"] = self.base_mask("face")
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        ax = np.abs(x)
        eye_y = L["eye_l"][1]
        brow_y = L["brow_l"][1]
        frontal = smooth(N[:, 2], -0.1, 0.5)
        # which parts of the atlas are the inside of the mouth and the eye sockets (their own islands)
        uv = self.tex.interp(self.s["uv"])
        R["inner"] = self.tex.interp(self.s["extra"]["inner"]).astype(np.float32)
        skin = 1 - R["inner"]
        lid_pts = np.concatenate([polyline(self._loop(L["lid_l"]), 0.3), polyline(self._loop(L["lid_r"]), 0.3)])
        g, d_lid = self.near(lid_pts, 6)
        self.d_lid = d_lid
        lip_pts = polyline(self._loop(L["lip_line"], closed=False), 0.3)
        self.lip_pts = lip_pts
        _, d_lipline = self.near(lip_pts, 5)
        self.d_lipline = d_lipline
        R["eye_area"] = smooth(d_lid, 24 * u, 6 * u) * skin
        R["under_eye"] = smooth(d_lid, 16 * u, 4 * u) * smooth(y, eye_y - 0.001, eye_y - 0.006) * skin * smooth(ax, 0.046 * u, 0.038 * u)
        R["upper_lid"] = smooth(d_lid, 11 * u, 3 * u) * smooth(y, eye_y + 0.002, eye_y + 0.006) * skin * smooth(y, brow_y - 0.002, brow_y - 0.008)
        out = np.where(x[:, None] > 0, L["canthus_out_l"][None, :], L["canthus_out_r"][None, :])
        rel = P - out
        lat = rel[:, 0] * np.sign(x)
        d_out = np.linalg.norm(rel, axis=1) / MM
        ang = np.degrees(np.arctan2(rel[:, 1], np.maximum(np.hypot(lat, rel[:, 2]), 1e-6) * np.sign(lat)))
        R["crow"] = smooth(lat, 0.001, 0.006) * smooth(d_out, 30 * u, 14 * u) * smooth(np.abs(ang - 2), 62, 40) * skin
        self.canthus, self.crow_ang, self.d_out = out, ang, d_out
        R["forehead"] = smooth(y, brow_y + 0.003, brow_y + 0.012) * frontal * skin
        R["glabella"] = np.exp(-0.5 * ((x / 0.011) ** 2 + ((y - (brow_y - 0.002)) / 0.012) ** 2)) * frontal * skin
        # nose: distance to the ridge (nasion to tip) and the wings
        ridge = polyline([L["nasion"], (L["nasion"] + L["nose_tip"]) / 2 + [0, 0, 0.004], L["nose_tip"]], 0.5)
        wings = np.concatenate([ridge, [L["ala_l"], L["ala_r"]], polyline([L["ala_l"], L["nose_tip"], L["ala_r"]], 0.5)])
        _, d_nose = self.near(wings, 8)
        R["nose"] = smooth(d_nose, 13 * u, 6 * u) * smooth(y, L["subnasale"][1] - 0.004, L["subnasale"][1] + 0.002) * skin
        tip, _ = self.near(np.array([L["nose_tip"], L["ala_l"], L["ala_r"]]), 9 * u)
        R["nose_tip"] = tip * skin
        cheek_c = np.array([[0.047 * u, eye_y - 0.036 * u, 0], [-0.047 * u, eye_y - 0.036 * u, 0]])
        cheek_c = self.surf.snap(cheek_c + [0, 0, 0.11])[0]
        self.cheek_c = cheek_c
        R["cheek"], _ = self.near(cheek_c, 21 * u)
        R["cheek"] *= skin
        malar = np.array([[0.050 * u, eye_y - 0.022 * u, 0.11], [-0.050 * u, eye_y - 0.022 * u, 0.11]])
        R["malar"], _ = self.near(self.surf.snap(malar)[0], 15 * u)
        R["malar"] *= skin
        R["chin"], _ = self.near(L["chin"], 15 * u)
        R["chin"] *= skin
        R["perioral"] = smooth(d_lipline, 22 * u, 8 * u) * (1 - R["lips"]) * skin * smooth(y, L["subnasale"][1] + 0.004, L["subnasale"][1] - 0.002)
        R["upper_lip"] = R["perioral"] * smooth(y, L["mouth"][1] - 0.001, L["mouth"][1] + 0.003)
        R["neck"] = smooth(y, L["menton"][1] + 0.012, L["menton"][1] - 0.004) * smooth(z, L["chin"][2] - 0.01, L["chin"][2] - 0.03) * skin
        # scalp: above a hairline that runs from the forehead round over the ears to the nape
        c = np.array([0.0, eye_y + 0.02, 0.045])
        az = np.degrees(np.arctan2(ax, z - c[2]))  # 0 front, 180 back
        hl = np.interp(az, [0, 35, 60, 78, 95, 120, 180], [L["hairline"][1], L["hairline"][1] - 0.008 * u, L["hairline"][1] - 0.046 * u, L["ear_l"][1] + 0.016 * u, L["ear_l"][1] + 0.014 * u, L["ear_l"][1] - 0.030 * u, L["ear_l"][1] - 0.050 * u])
        edge = bake.noise3(P, 5, 91, 2) * 0.003
        R["scalp"] = smooth(y - hl + edge, -0.006, 0.006) * (1 - R["ear"]) * skin
        self.hairline_h = y - hl
        R["temple"] = np.exp(-0.5 * (((ax - 0.062 * u) / 0.014) ** 2 + ((y - (eye_y + 0.012)) / 0.02) ** 2)) * skin * (1 - R["scalp"])
        R["tzone"] = np.clip(R["forehead"] * np.exp(-0.5 * (x / 0.03) ** 2) + R["nose"] + 0.7 * R["chin"], 0, 1)
        for k in R:
            R[k] = np.clip(R[k], 0, 1).astype(np.float32)
        R["skin"] = skin.astype(np.float32)
        self.R = R

    def _loop(self, pts, closed=True):
        """Order the points of a margin loop by angle round their centre."""
        c = pts.mean(axis=0)
        a = np.arctan2(pts[:, 1] - c[1], pts[:, 0] - c[0])
        o = np.argsort(a)
        p = pts[o]
        return np.concatenate([p, p[:1]]) if closed else p[np.argsort(p[:, 0])]

    # ------------------------------------------------------------------ relief
    def creases(self):
        """The named creases of an ageing face, as curves on the surface. Depths here are what the normal map
        carries; the broad forms around them (fold, bag, jowl) are in the geometry (sculpt.py)."""
        L, u, a = self.L, self.u, self.age_k
        C = Curves(self.surf)
        rng = self.rng
        up, fw = np.array([0, 1, 0.0]), np.array([0, 0, 1.0])
        for sx, s in ((1, "l"), (-1, "r")):
            X = np.array([sx, 0, 0.0])
            ala, M = L[f"ala_{s}"], L[f"mouth_{s}"]
            j = rng.uniform(-1, 1, 6) * 0.0012
            # nasolabial fold: from beside the wing, bowing out, past the mouth corner
            C.add([ala + X * 0.002 + up * 0.007, ala + X * (0.004 + j[0]) - up * 0.003, (ala * 0.45 + M * 0.55) + X * (0.012 + j[1]) + fw * 0.01,
                   M + X * (0.012 + j[2]) + up * 0.004, M + X * 0.013 - up * 0.006], 0.16 * a + 0.04, 1.7, (0.25, 0.45))
            # the alar crease, sharp at the bottom of the groove the geometry carries
            C.add([ala - X * 0.0045 + up * 0.0115 * u, ala + X * 0.001 + up * 0.0085 * u, ala + X * 0.0032 + up * 0.003 * u, ala + X * 0.0022 - up * 0.0028 * u, ala - X * 0.003 - up * 0.0048 * u], 0.30, 0.6, (0.3, 0.3))
            # marionette line and the small crease at the corner of the mouth
            C.add([M + X * 0.0045 - up * 0.002, M + X * (0.008 + j[3]) - up * 0.011, M + X * 0.0085 - up * 0.022], 0.14 * a, 1.4, (0.25, 0.5))
            C.add([M + X * 0.0005, M + X * 0.0035 - up * 0.0012, M + X * 0.0065 - up * 0.004], 0.25 * a + 0.08, 0.5, (0.05, 0.6))
            # under the eye: the lid-cheek crease and the tear trough
            ci, co, lo, ey = L[f"canthus_in_{s}"], L[f"canthus_out_{s}"], L[f"lid_lo_{s}"], L[f"eye_{s}"]
            C.add([ci - up * 0.004 * u, lo - up * 0.0065 * u - X * 0.003, lo - up * 0.0075 * u + X * 0.004, co - up * 0.0045 * u + X * 0.002], 0.26 * a + 0.05, 0.9, (0.3, 0.35))
            C.add([ci - up * 0.0025 - X * 0.001, ci - up * 0.008 * u + X * 0.003, lo - up * 0.013 * u + X * 0.002, lo - up * 0.016 * u + X * 0.010], 0.20 * a, 1.6, (0.2, 0.5))
            C.add([ci - up * 0.0015 + X * 0.002, lo - up * 0.0035 * u, co - up * 0.002 * u], 0.12 * a + 0.04, 0.45, (0.3, 0.3))
            # upper lid crease, low and partly hooded
            upl = L[f"lid_up_{s}"]
            C.add([ci + up * 0.003 + X * 0.001, upl + up * 0.0042 * u - X * 0.004, upl + up * 0.0048 * u + X * 0.003, co + up * 0.0035 * u + X * 0.003, co + X * 0.008 - up * 0.001], 0.32, 0.55, (0.3, 0.3))
            # crow's feet: a fan from the outer corner
            for ang, ln, dp in ((-38, 13, 0.22), (-17, 17, 0.30), (4, 15, 0.26), (24, 13, 0.24), (44, 9, 0.15)):
                ang = np.radians(ang + rng.uniform(-5, 5))
                d = X * np.cos(ang) + up * np.sin(ang) - fw * 0.55
                d /= np.linalg.norm(d)
                bend = up * rng.uniform(-0.0015, 0.0015)
                st = co + d * 0.0045
                C.add([st, st + d * ln * 0.5 * MM * u + bend, st + d * ln * MM * u + bend * 2.5], dp * a + 0.03, 0.5, (0.2, 0.6))
            # in front of the ear: two vertical lines
            e = L[f"ear_{s}"]
            for k in range(2):
                o = e + fw * (0.026 + 0.004 * k) - X * 0.006
                C.add([o + up * 0.012, o + up * 0.002 + fw * 0.001, o - up * 0.012], 0.16 * a, 0.6, (0.4, 0.4))
            # glabellar lines, one beside each brow head
            g = L["glabella"]
            C.add([g + X * (0.0065 + j[4]) - up * 0.008, g + X * 0.0058 + up * 0.001, g + X * 0.0075 + up * 0.010], 0.26 * a, 0.7, (0.4, 0.5))
        # forehead: long broken rows
        by, hy = L["brow_l"][1], L["hairline"][1]
        for r, fy in enumerate((0.20, 0.40, 0.60, 0.79)):
            y = by + (hy - by) * fy
            x = -0.052 * u + rng.uniform(0, 0.006)
            while x < 0.050 * u:
                ln = rng.uniform(0.022, 0.048)
                xs = np.linspace(x, min(x + ln, 0.054 * u), 6)
                arch = 0.0035 * np.cos(np.clip(xs / (0.05 * u), -1, 1) * 1.2) - 0.002
                # rows are not ruled: each piece tilts, sags, and starts a little above or below its neighbour
                tilt = rng.uniform(-0.06, 0.06) * (xs - xs.mean())
                pts = np.stack([xs, y + arch + tilt + rng.uniform(-0.0022, 0.0022) + rng.uniform(-0.0009, 0.0009, 6), np.full(6, 0.2)], 1)
                C.add(pts, (0.30 if r in (1, 2) else 0.2) * a * rng.uniform(0.35, 1.25), rng.uniform(0.5, 0.9), (0.3, 0.3))
                x += ln + rng.uniform(-0.007, 0.010)
        # across the root of the nose, the crease above the chin, and under the lower lip
        n_ = L["nasion"]
        C.add([n_ + [-0.008, 0.001, 0], n_ + [0, -0.001, 0], n_ + [0.008, 0.001, 0]], 0.18 * a, 0.7, (0.4, 0.4))
        lm = L["labiomental"]
        C.add([lm + [-0.016, 0.003, 0], lm + [-0.008, 0.0005, 0], lm, lm + [0.008, 0.0005, 0], lm + [0.016, 0.003, 0]], 0.18 * a, 1.8, (0.4, 0.4))
        # the philtrum edges soften with age: nothing to add. Neck rings live on the body's atlas.
        return C

    def fine_lines(self):
        """Fine wrinkles: many short lines grown along each region's own direction. -> list of (points, id, t, depth, width)."""
        R, L, u, a, rng = self.R, self.L, self.u, self.age_k, self.rng
        up = np.array([0, 1, 0.0])
        sets = []

        def grow(weight, spacing, dir_fn, length, depth, width, wobble=0.25):
            self.grow(sets, weight, spacing, dir_fn, length, depth, width, wobble)

        horiz = lambda p, n: self.tangent(n, [1, 0, 0])
        vert = lambda p, n: self.tangent(n, [0, 1, 0])

        def ring(p, n):  # round the nearer eye
            c = np.where(p[:, :1] > 0, self.L["eye_l"][None, :], self.L["eye_r"][None, :])
            return np.cross(n, p - c)

        def radial_canthus(p, n):
            c = np.where(p[:, :1] > 0, self.L["canthus_out_l"][None, :], self.L["canthus_out_r"][None, :])
            return self.tangent(n, 0) if False else (p - c)

        def radial_mouth(p, n):
            c = self.L["mouth"] - np.array([0, 0, 0.02])
            return p - c

        def diag(sign):
            def f(p, n):
                d = np.stack([np.sign(p[:, 0]) * 0.55 * sign, -np.ones(len(p)), np.zeros(len(p))], 1)
                return d - (d * n).sum(1, keepdims=True) * n
            return f

        grow(R["forehead"] * (1 - R["scalp"]), 1.5, horiz, (6, 22), (0.02, 0.09 * a + 0.02), (0.12, 0.22))
        grow(R["glabella"], 1.6, vert, (4, 9), (0.02, 0.07 * a), (0.12, 0.2))
        grow(R["crow"], 1.1, radial_canthus, (5, 14), (0.03, 0.12 * a + 0.02), (0.10, 0.2), 0.3)
        grow(R["under_eye"], 0.95, ring, (4, 12), (0.03, 0.10 * a + 0.02), (0.10, 0.18), 0.35)
        grow(R["under_eye"], 1.6, diag(1), (3, 7), (0.02, 0.05 * a), (0.10, 0.16), 0.3)
        grow(R["upper_lid"], 0.8, ring, (4, 12), (0.03, 0.09 * a + 0.02), (0.09, 0.15), 0.3)
        grow(R["upper_lip"], 1.3, radial_mouth, (3, 8), (0.02, 0.09 * a), (0.10, 0.2), 0.2)
        grow(R["perioral"] * (1 - R["upper_lip"]), 2.0, radial_mouth, (3, 7), (0.02, 0.05 * a), (0.10, 0.2), 0.2)
        ch = np.clip(R["cheek"] * 1.3, 0, 1) * (1 - R["nose"]) * (1 - R["under_eye"])
        grow(ch, 1.8, diag(1), (4, 12), (0.015, 0.05 * a), (0.10, 0.2), 0.3)
        grow(ch, 2.4, diag(-1), (3, 8), (0.01, 0.035 * a), (0.10, 0.18), 0.3)
        grow(R["chin"], 2.0, lambda p, n: self.tangent(n, rng.normal(size=3)), (2, 5), (0.02, 0.05 * a), (0.12, 0.2), 0.4)
        grow(R["neck"], 1.6, horiz, (6, 20), (0.02, 0.07 * a), (0.12, 0.22), 0.25)
        # lips: grooves across the vermilion
        grow(R["lips"], 0.5, vert, (2.5, 6), (0.05, 0.16), (0.10, 0.22), 0.15)
        return sets

    def pores(self):
        """Pore positions with radius and depth (mm). Larger and deeper on the nose and inner cheeks, and with age."""
        R, a, rng = self.R, self.age_k, self.rng
        big = np.clip(R["nose"] * 1.0 + R["cheek"] * (1 - R["under_eye"]) * 0.8 + 0.5 * R["chin"] + 0.35 * R["forehead"], 0, 1)
        none = np.clip(R["lips"] + R["inner"] + 0.8 * R["lidmask"] + R["scalp"], 0, 1)
        w = (0.35 + 0.65 * big) * (1 - none)
        pitch = 0.62
        area = bake.area_mm2(self.tex, w)
        n = int(area / pitch ** 2 * 1.5)
        i = bake.scatter(self.tex, n, w, rng)
        p = self.P[i]
        keep = thin_out(p, pitch * 0.72)
        p, i = p[keep], i[keep]
        b = big[i]
        r = (0.06 + 0.085 * b * (0.6 + 0.5 * a)) * rng.lognormal(0, 0.45, len(p))
        d = (0.028 + 0.095 * b * (0.5 + 0.6 * a)) * rng.lognormal(0, 0.6, len(p))
        # on an older cheek the pores are pulled into teardrops down and outward as the skin slackens; elsewhere round
        ch = (R["cheek"] * (1 - R["nose"]))[i]
        self.pore_long = 1 + (0.6 + 2.2 * a) * ch * rng.uniform(0.3, 1.0, len(p))
        dv = np.stack([np.sign(p[:, 0]) * 0.45, -np.ones(len(p)), np.zeros(len(p))], 1)
        dv += rng.normal(0, 0.25, dv.shape)
        nn = self.N[i]
        dv -= (dv * nn).sum(1, keepdims=True) * nn
        self.pore_dir = dv / np.maximum(np.linalg.norm(dv, axis=1, keepdims=True), 1e-9)
        return p, r, d

    def height(self):
        """Fine relief in millimetres at every texel, and the cavity it implies (0 flat .. 1 deep)."""
        P = self.P
        h = np.zeros(len(P), np.float32)
        cav = np.zeros(len(P), np.float32)
        skin = self.R["skin"]
        # 1. named creases
        self.C = self.creases()
        g, self.d_crease = self.C.groove(P, 5.0)
        h += g * skin
        cav = np.maximum(cav, np.clip(-g / 0.35, 0, 1))
        # 2. fine lines
        self.carve(h, cav, self.fine_lines())
        # 3. pores
        pp, pr, pd = self.pores()
        self.pore_n = len(pp)
        d, i = cKDTree(pp).query(P, distance_upper_bound=0.7 * MM, workers=-1)
        hit = np.isfinite(d)
        off = (P[hit] - pp[i[hit]]) / MM
        al = (off * self.pore_dir[i[hit]]).sum(1)
        ac = np.sqrt(np.maximum((off * off).sum(1) - al * al, 0))
        x = np.hypot(al / self.pore_long[i[hit]], ac) / pr[i[hit]]
        pit = pd[i[hit]] * np.exp(-x * x)
        h[hit] -= pit
        self.pore_pit = np.zeros(len(P), np.float32)
        self.pore_pit[hit] = pit / 0.08
        cav = np.maximum(cav, np.clip(self.pore_pit, 0, 1))
        # 4. unevenness: soft lumps a few millimetres across, more with age
        lump = (bake.noise3(P, 5.0, 11, 3) * 0.035 + bake.noise3(P, 1.6, 12, 2) * 0.016) * (0.5 + 0.7 * self.age_k)
        h += lump * skin * (1 - self.R["lips"])
        # the chin's pebbled surface (the muscle under it pulls the skin into dimples)
        h += -0.05 * smooth(bake.noise3(P, 1.9, 13, 2), 0.05, 0.5) * self.R["chin"] * (0.4 + 0.8 * self.age_k) * skin
        # raised moles
        mc, mi = self.mole_setup()
        h += mc * self.mole_raise[mi] * skin
        # 5. the scalp and the inside surfaces stay smooth here
        self.cav = cav * skin
        return h

    # ------------------------------------------------------------------ colour
    def pigments(self):
        """Melanin, haemoglobin and sallowness at every texel."""
        R, P, L, k, a, rng, u = self.R, self.P, self.L, self.k, self.age_k, self.rng, self.u
        m0, h0 = self.m0, self.h0
        sun = k["sun"]
        mel = np.full(len(P), m0, np.float32)
        hem = np.full(len(P), h0, np.float32)
        # broad mottling, stronger with sun and age
        mott = bake.noise3(P, 16, 21, 3) * 0.06 + bake.noise3(P, 5.5, 22, 3) * 0.065 + bake.noise3(P, 1.8, 23, 2) * 0.05 + bake.noise3(P, 0.7, 24, 2) * 0.03
        mel += mott * (0.5 + sun * (0.5 + a))
        # darker round the eyes and at the mouth corners; paler under the chin and behind the ears
        mel += 0.10 * R["eye_area"] * (0.6 + 0.4 * R["under_eye"]) + 0.05 * R["upper_lid"]
        corners, _ = self.near(np.array([L["mouth_l"], L["mouth_r"]]) - [0, 0.004, 0], 8)
        mel += 0.07 * corners * (1 - R["lips"])
        mel -= 0.10 * R["neck"]
        # melasma-like patches over the cheekbones (common on sun-exposed East Asian skin in middle age)
        patch = smooth(bake.noise3(P, 9, 31, 4), -0.15, 0.55)
        mel += (0.10 + 0.14 * a) * sun * R["malar"] * patch
        # age spots: irregular flat brown marks, a few millimetres, mostly cheeks, temples and forehead sides
        wsp = np.clip(R["malar"] * 1.2 + R["temple"] * 1.0 + R["cheek"] * 0.6 + 0.35 * R["forehead"], 0, 1) * (1 - R["eye_area"] * 0.7) * (1 - R["lips"]) * (1 - R["scalp"])
        n_big = int(round(34 * sun * a * 1.5))
        ib = bake.scatter(self.tex, n_big, wsp, rng)
        cb = P[ib]
        rb = rng.lognormal(np.log(1.25), 0.45, n_big)
        cov, wh = blobs(P, cb, rb, 41)
        strength = rng.uniform(0.10, 0.34, n_big)
        mel += cov * strength[wh] * (0.75 + 0.25 * bake.noise3(P, 0.9, 42, 2))
        self.spots = cov
        # small freckle-like marks
        n_s = int(round(420 * sun * (0.4 + a)))
        is_ = bake.scatter(self.tex, n_s, np.clip(wsp + 0.25 * R["face"] * R["skin"], 0, 1), rng)
        cov2, wh2 = blobs(P, P[is_], rng.lognormal(np.log(0.38), 0.4, n_s), 43, rough=0.3, soft=0.5)
        mel += cov2 * rng.uniform(0.05, 0.20, n_s)[wh2]
        # moles are laid on in albedo() (mole_setup): a mole is a clump of pigment cells, not more of the skin's
        # own melanin, and painting it as melanin turned it orange
        # blood: cheeks, nose, ears, chin, lid margins
        fl = k["flush"]
        hem += fl * (0.14 * R["cheek"] + 0.10 * R["nose_tip"] * R["nose"] + 0.26 * R["ear"] + 0.08 * R["chin"] + 0.05 * R["forehead"])
        hem += 0.10 * smooth(self.d_lid, 3.5, 0.5) * R["skin"]
        hem += (bake.noise3(P, 7, 51, 3) * 0.035 + bake.noise3(P, 2.2, 52, 2) * 0.02) * (0.6 + fl)
        hem -= 0.03 * R["neck"]
        # fine red threads on the cheeks and beside the nose
        thr = np.clip(R["cheek"] * (1 - R["under_eye"]) + R["nose_tip"], 0, 1)
        sd = self.seeds(thr, 5.5 / max(0.4, fl + 0.3 * a))
        if len(sd):
            sp, sid, t = bake.strokes(self.surf, sd, lambda p, n: self.tangent(n, rng.normal(size=(len(p), 3))), rng.uniform(1.5, 5, len(sd)), 0.15, rng, 0.6)
            d, i = bake.Field(sp, sid).nearest(P, 0.4)
            hit = np.isfinite(d)
            hem[hit] += 0.22 * np.exp(-(d[hit] / 0.07) ** 2) * np.sin(np.pi * t[i[hit]])
        # under the eyes: thin skin over dark muscle and veins reads blue-brown
        self.venous = 0.16 * R["under_eye"] + 0.25 * smooth(self.d_lid, 9, 2) * R["skin"] + 0.3 * R["temple"] * 0.3
        sallow = 0.10 + 0.05 * bake.noise3(P, 12, 61, 2) + 0.05 * a
        return mel, hem, sallow

    def mole_setup(self):
        """Moles and the flat warty marks of older skin, where a face has them: never mirrored, never on the fold
        lines, more on the side and lower half, one or two that everyone who knows her would name. The character
        file may list them (SKIN['moles']: x mm from the midline (+ her left), y mm above the eye line, radius mm,
        darkness 0..1, raised mm); otherwise four are drawn from where they are common."""
        if hasattr(self, "mole_cov"):
            return self.mole_cov, self.mole_i
        L, rng = self.L, np.random.default_rng(self.k["seed"] + 500)
        spec = self.k.get("moles")
        if spec is None:
            side = 1 if rng.random() < 0.5 else -1
            spec = [(side * rng.uniform(34, 44), rng.uniform(-30, -22), rng.uniform(0.8, 1.2), 0.9, 0.10),    # outer cheek
                    (-side * rng.uniform(26, 32), rng.uniform(-62, -56), rng.uniform(0.6, 0.9), 0.8, 0.0),   # beside the chin
                    (side * rng.uniform(50, 56), rng.uniform(-48, -40), rng.uniform(1.0, 1.5), 0.75, 0.16),  # jaw, in front of the ear
                    (-side * rng.uniform(46, 52), rng.uniform(14, 22), rng.uniform(1.6, 2.4), 0.38, 0.05)]   # temple: flat, pale brown
        spec = np.array(spec, float)
        eye_y = L["eye_l"][1]
        pts = np.stack([spec[:, 0] * MM, eye_y + spec[:, 1] * MM, np.full(len(spec), 0.25)], 1)
        # drop each onto the face from in front (nearest surface point to a ray is close enough at this scale)
        xy = cKDTree(self.P[:, :2] * [1, 1]).query(pts[:, :2], k=64)[1]
        self.moles = np.array([self.P[row][self.P[row][:, 2].argmax()] for row in xy])
        self.mole_r, self.mole_dark, self.mole_raise = spec[:, 2], spec[:, 3], spec[:, 4]
        self.mole_cov, self.mole_i = blobs(self.P, self.moles, self.mole_r, 44, rough=0.22, soft=0.35)
        return self.mole_cov, self.mole_i

    def brows(self):
        """Eyebrow hairs as lines: returns coverage 0..1 at the texels and a height bump. Sparser and with some
        grey for an older face; hairs rise at the inner end and lie outwards along the arch."""
        L, u, rng, P = self.L, self.u, self.rng, self.P
        cov = np.zeros(len(P), np.float32)
        grey = np.zeros(len(P), np.float32)
        for sx, s in ((1, "l"), (-1, "r")):
            b0 = L[f"brow_{s}"]
            X, up = np.array([sx, 0, 0.0]), np.array([0, 1, 0.0])
            # the arch: inner end, peak two thirds out, tail
            arch = polyline([b0 - X * 0.019 * u - up * 0.0035, b0 - X * 0.008 * u, b0 + X * 0.006 * u + up * 0.0012, b0 + X * 0.017 * u - up * 0.0018, b0 + X * 0.024 * u - up * 0.0065], 0.3)
            arch = self.surf.snap(arch + [0, 0, 0.03])[0]
            ta = np.linspace(0, 1, len(arch))
            n = int(540 * u)
            f = rng.beta(1.3, 1.6, n)  # denser toward the inner two thirds
            i = np.clip((f * (len(arch) - 1)).astype(int), 0, len(arch) - 1)
            half = (0.0033 * (1 - f) ** 1.4 + 0.0007) * u
            off = rng.normal(0, 0.5, n).clip(-1.2, 1.2) * half
            seeds = arch[i] + up[None, :] * off[:, None]
            fpos = f.copy()

            def dir_fn(p, n_):
                # nearest arch parameter decides the lay of the hair
                _, j = cKDTree(arch).query(p)
                tt = ta[j][:, None]
                dv = X[None, :] * (0.30 + 1.0 * tt) + up[None, :] * (1.25 * (1 - tt) ** 1.3 - 0.50 * tt)
                jit = bake.noise3(p, 5.0, 77, 2)[:, None] * 0.35
                dv = dv + up[None, :] * jit + X[None, :] * jit * 0.3
                # hairs above the arch lean down to it, those below lean up
                dv += up[None, :] * (-(p[:, 1] - arch[j, 1]) / 0.004)[:, None] * 0.35 * tt
                return dv

            ln = rng.uniform(5.0, 9.5, n) * (1 - 0.35 * fpos) * u
            sp, sid, t = bake.strokes(self.surf, seeds, dir_fn, ln, 0.15, rng, 0.08, both=False)
            wd = rng.uniform(0.10, 0.16, n)[sid] * (1 - 0.8 * t ** 2)
            d, j = bake.Field(sp, sid).nearest(P, 0.3)
            hit = np.isfinite(d)
            texel = 1.0 / self.tex.px_per_mm[hit]
            weff = np.maximum(wd[j[hit]], 0.75 * texel)
            c = (1 - smooth(d[hit], weff * 0.5, weff * 1.5)) * np.minimum(1, wd[j[hit]] / weff * 1.6)
            cov[hit] = np.maximum(cov[hit], c)
            is_grey = (rng.random(n) < 0.14)[sid]
            grey[hit] = np.where(c > 0.02, is_grey[j[hit]], grey[hit])
        return cov, grey

    def albedo(self):
        R, P = self.R, self.P
        mel, hem, sallow = self.pigments()
        lips = R["lips"]
        # lips: little melanin, much blood, drier and paler with age; the edge is soft
        lipn = bake.noise3(P, 1.3, 71, 3)
        lips = smooth(ndimage_blur(self, lips, 0.6), 0.12, 0.8)
        mel_l = self.m0 * 1.12 + 0.07 * lipn
        hem_l = self.h0 + 0.15 + 0.06 * lipn
        mel = mel * (1 - lips) + mel_l * lips
        hem = hem * (1 - lips) + hem_l * lips
        col = skin_colour(mel, hem, sallow * (1 - lips))
        # hold the recipe to the character's tone: the mean over the open face is the tone asked for
        wf = (R["face"] * R["skin"] * (1 - lips) * (1 - R["eye_area"])).astype(np.float64)
        mean = (col * wf[:, None]).sum(0) / wf.sum()
        self.gain = srgb2lin(np.array(self.k["tone"]) / 255.0) / mean
        col = col * self.gain[None, :]
        # The pigment model overstates how far colour swings from place to place: cheeks and patches came out a
        # saturated orange that no photograph of sunlit or shaded skin on Pagoda St shows (measured there, 2025-02-24:
        # shaded skin keeps about 0.4 of its red in blue; ours kept 0.1). Variation about the tone is compressed.
        tone_lin = srgb2lin(np.array(self.k["tone"]) / 255.0)[None, :]
        keep_v = np.where(lips[:, None] > 0.5, 0.8, 0.55)
        col = tone_lin * np.power(np.clip(col / tone_lin, 1e-4, None), keep_v)
        v = self.venous[:, None]
        col = col * (1 - v * np.array([0.14, 0.10, 0.02])[None, :])
        # pores and creases take a little colour (dirt, oxidised sebum, and less light getting out)
        col *= (1 - (0.07 + 0.05 * R["nose"]) * np.clip(self.pore_pit, 0, 1.5))[:, None]
        mc, mi = self.mole_setup()
        mcol = np.array([0.060, 0.034, 0.024])[None, :] * (0.8 + 0.4 * bake.noise3(P, 0.35, 45, 2))[:, None]
        mw = (mc * self.mole_dark[mi] * R["skin"])[:, None]
        col = col * (1 - mw) + mcol * mw
        # scalp under the hair: paler skin peppered with follicles
        sc = R["scalp"][:, None]
        fol = smooth(bake.noise3(P, 0.55, 81, 1), 0.15, 0.6)[:, None]
        scalp_col = col * 1.08 * (1 - 0.55 * fol) + np.array([0.012, 0.010, 0.010]) * fol
        col = col * (1 - sc) + scalp_col * sc
        # brows
        bc, bg = self.brows()
        self.brow_cov = bc
        # the skin under a brow is a shade darker (follicles, and the pencil many women of her age use)
        under = np.clip(self.tex.blur_mm(bc, 1.6) * 2.2, 0, 1)[:, None]
        col = col * (1 - 0.32 * under) + np.array([0.05, 0.04, 0.035]) * 0.32 * under
        hair = np.where(bg[:, None] > 0.5, np.array([0.42, 0.40, 0.38])[None, :], np.array([0.028, 0.022, 0.018])[None, :])
        col = col * (1 - bc[:, None] * 0.45) + hair * bc[:, None] * 0.45
        # the inside of the mouth and the sockets: wet mucosa
        inn = R["inner"][:, None]
        muc = np.array([0.42, 0.10, 0.09])[None, :] * (0.8 + 0.2 * bake.noise3(P, 3, 85, 2)[:, None])
        col = col * (1 - inn) + muc * inn
        return np.clip(col, 0, 1)

    def packed(self, ao, thick_m):
        """R ambient occlusion, G roughness, B thinness, A specular level."""
        R, P, k = self.R, self.P, self.k
        oil = k["oil"]
        rough = 0.52 - 0.13 * oil * R["tzone"] - 0.04 * R["cheek"] + 0.03 * bake.noise3(P, 3.0, 95, 3)
        rough = rough * (1 - R["lips"]) + (0.36 + 0.05 * bake.noise3(P, 0.8, 96, 2)) * R["lips"]
        rough += 0.07 * R["neck"] + 0.06 * self.cav + 0.05 * self.spots
        rough = rough * (1 - R["inner"]) + 0.18 * R["inner"]
        rough += 0.08 * R["scalp"]
        spec = 0.78 + 0.22 * oil * R["tzone"] - 0.10 * R["neck"]
        spec = spec * (1 - 0.55 * np.clip(self.cav, 0, 1))
        spec = spec * (1 - 0.35 * self.brow_cov)
        spec = np.where(R["inner"] > 0.5, 1.0, spec)
        thin = np.exp(-thick_m / 0.0045)
        thin = np.clip(thin * (0.25 * R["ear"] + 0.55 * np.maximum(R["ear"], R["nose_tip"] * R["nose"])) + 0.04 * R["lidmask"], 0, 1) * np.clip(ao, 0, 1) ** 2  # only ears, nose wings and lids let light through
        return np.stack([np.clip(ao, 0, 1), np.clip(rough, 0.05, 1), thin, np.clip(spec, 0, 1)], 1)


def save_maps(tex, out_prefix, albedo_lin, height_mm, packed, quality=93):
    from PIL import Image

    a = (lin2srgb(tex.image(albedo_lin)) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(a).save(f"{out_prefix}_albedo.webp", quality=quality, method=6)
    n = bake.normal_map(height_mm * MM, tex)
    Image.fromarray((n * 255 + 0.5).astype(np.uint8)).save(f"{out_prefix}_normal.webp", quality=96, method=6, exact=True)
    p = (tex.image(packed) * 255 + 0.5).astype(np.uint8)
    k = 2 if tex.res > 2048 else 1
    Image.fromarray(p, "RGBA").resize((tex.rw // k, tex.rh // k), Image.LANCZOS).save(f"{out_prefix}_packed.webp", quality=92, method=6, exact=True)
    return a, n, p


def detail_tile(res=512, size_mm=12.8, seed=5):
    """The skin's micro-relief as a tiling normal map: the mesh of fine furrows that cuts skin into polygons a
    third of a millimetre across, with a grain on the plateaux. Returns (normal 0..1, size in mm)."""
    rng = np.random.default_rng(seed)
    cell = 0.34
    n = int((size_mm / cell) ** 2)
    pts = rng.uniform(0, size_mm, (n * 2, 2))
    # tile, then thin for an even spread
    def tiled(p):
        return np.concatenate([p + [dx * size_mm, dy * size_mm] for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
    kd = cKDTree(pts, boxsize=size_mm)
    pairs = kd.query_pairs(cell * 0.62, output_type="ndarray")
    keep = np.ones(len(pts), bool)
    keep[pairs[:, 1]] = False
    pts = pts[keep]
    g = (np.arange(res) + 0.5) / res * size_mm
    q = np.stack(np.meshgrid(g, g), -1).reshape(-1, 2)
    d, _ = cKDTree(pts, boxsize=size_mm).query(q, k=2, workers=-1)
    edge = (d[:, 1] - d[:, 0]).reshape(res, res)  # 0 on the furrow between two cells
    px = res / size_mm
    h = -0.020 * np.exp(-(edge / 0.035) ** 2)  # mm
    # a second, finer and fainter net, and grain
    pts2 = rng.uniform(0, size_mm, (n * 5, 2))
    d2, _ = cKDTree(pts2, boxsize=size_mm).query(q, k=2, workers=-1)
    h += -0.006 * np.exp(-((d2[:, 1] - d2[:, 0]).reshape(res, res) / 0.02) ** 2)
    h += 0.0025 * bake.noise2(res, 2, 8, seed + 1)
    h = ndimage.gaussian_filter(h, 0.6, mode="wrap")
    hx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * px
    hy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * px
    nrm = np.stack([-hx, -hy, np.ones_like(hx)], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    return nrm * 0.5 + 0.5, size_mm


class BodySkin(SkinBase):
    """Bakes the skin that shows below the head: neck and upper chest, arms, hands, shins, feet.
    J: joint positions by MakeHuman joint name (metres); the surface carries region weights in s['extra']['r_*']."""

    def __init__(self, char, s, J, res, masks_dir):
        super().__init__(char, s, res, masks_dir, seed_offset=100)
        self.J = J
        self.regions()

    def regions(self):
        P, N, J = self.P, self.N, self.J
        R = {k[2:]: np.clip(self.tex.interp(v), 0, 1).astype(np.float32) for k, v in self.s["extra"].items() if k.startswith("r_")}
        R["nail"] = np.clip(self.base_mask("fingernails") + self.base_mask("toenails"), 0, 1)
        side = np.where(P[:, 0] > 0, "l", "r")
        self.left = P[:, 0] > 0
        # hands: the back faces the way the nails do
        dorsal = np.zeros(len(P), np.float32)
        knuckle = np.zeros(len(P), np.float32)
        self.finger_axis = np.zeros((len(P), 3))
        self.knuckle_pts = []
        for s_ in ("l", "r"):
            m = (side == s_) & (R["hand"] > 0.01)
            if not m.any():
                continue
            nm = m & (R["nail"] > 0.5)
            dn = N[nm].mean(axis=0) if nm.any() else np.array([0, 0, 1.0])
            dn /= np.linalg.norm(dn)
            dorsal[m] = smooth((N[m] * dn).sum(1), -0.25, 0.35)
            # finger joints: knuckles get creases across the finger, on the back
            segs, pts = [], []
            for f in range(1, 6):
                chain = [J[f"joint-{s_}-finger-{f}-{k}"] for k in range(1, 5)]
                for a, b_ in zip(chain[:-1], chain[1:]):
                    segs.append((a, b_))
                pts += chain[1:3] if f > 1 else chain[1:3]
                if f > 1:
                    pts.append(chain[0])
            pts = np.array(pts)
            self.knuckle_pts.append(pts)
            d, i = cKDTree(pts).query(P[m])
            knuckle[m] = np.exp(-0.5 * (d / 0.0065) ** 2)
            # nearest finger segment gives the axis the creases run across
            mid = np.array([(a + b_) / 2 for a, b_ in segs])
            ax = np.array([(b_ - a) / np.linalg.norm(b_ - a) for a, b_ in segs])
            _, j = cKDTree(mid).query(P[m])
            self.finger_axis[m] = ax[j]
        R["dorsal"] = dorsal * R["hand"]
        R["palm"] = (1 - dorsal) * R["hand"]
        R["knuckle"] = knuckle * R["hand"]
        # arms: the outer side takes the sun; elbows are rough
        out = np.zeros(len(P), np.float32)
        elbow = np.zeros(len(P), np.float32)
        self.limb_axis = np.zeros((len(P), 3))
        self.limb_axis[:, 1] = 1
        for s_, sx in (("l", 1), ("r", -1)):
            m = (side == s_) & (R["arm"] > 0.01)
            if not m.any():
                continue
            sh, el, wr = J[f"joint-{s_}-shoulder"], J[f"joint-{s_}-elbow"], J[f"joint-{s_}-hand"]
            ax = np.where((((P[m] - el) @ (wr - el)) > 0)[:, None], (wr - el) / np.linalg.norm(wr - el), (el - sh) / np.linalg.norm(el - sh))
            self.limb_axis[m] = ax
            # outward and backward faces are the sunny, hairier side
            out[m] = smooth(N[m, 0] * sx * 0.7 - N[m, 2] * 0.5 + N[m, 1] * 0.3, -0.3, 0.5)
            back = el + np.array([0, 0, -0.03])
            elbow[m] = np.exp(-0.5 * (np.linalg.norm(P[m] - back, axis=1) / 0.028) ** 2) * smooth(-N[m, 2], -0.2, 0.5)
            mh = (side == s_) & (R["hand"] > 0.01)
            self.limb_axis[mh & (knuckle < 0.05)] = (J[f"joint-{s_}-finger-3-1"] - wr) / np.linalg.norm(J[f"joint-{s_}-finger-3-1"] - wr)
        R["outer"], R["elbow"] = out * R["arm"], elbow * R["arm"]
        # neck: front and sides; the V of the chest takes sun
        ny = J["joint-neck"][1]
        R["chest"] = R["neck"] * smooth(P[:, 1], ny - 0.02, ny - 0.06) * smooth(N[:, 2], 0.0, 0.5)
        R["throat"] = R["neck"] * smooth(P[:, 1], ny - 0.04, ny) * smooth(N[:, 2], -0.4, 0.3)
        R["sole"] = R["foot"] * smooth(-N[:, 1], 0.3, 0.8)
        R["skin"] = np.ones(len(P), np.float32)
        self.R = R

    def height(self):
        R, P, N, a, rng, J = self.R, self.P, self.N, self.age_k, self.rng, self.J
        h = np.zeros(len(P), np.float32)
        cav = np.zeros(len(P), np.float32)
        sets = []
        vis = 1 - R["covered"]
        around = lambda p, n: np.cross(n, self.limb_axis[self.surf.kd.query(p, workers=-1)[1] % len(self.limb_axis)]) if False else np.cross(n, self._axis_at(p))
        along = lambda p, n: self._axis_at(p)
        horiz = lambda p, n: self.tangent(n, [1, 0, 0])
        # crepe: fine lines that run round the limbs and neck, crossed by a fainter set along them
        limb = np.clip(R["arm"] + R["leg"], 0, 1) * vis
        self.grow(sets, limb, 1.7, around, (4, 14), (0.012, 0.045 * a + 0.01), (0.10, 0.2), 0.35)
        self.grow(sets, limb, 2.6, along, (3, 9), (0.008, 0.03 * a), (0.10, 0.18), 0.35)
        self.grow(sets, R["elbow"], 1.1, around, (5, 16), (0.04, 0.16 * a + 0.03), (0.15, 0.3), 0.4)
        # neck: horizontal crepe; chest: fine diagonal crinkles from the sun
        nk = R["neck"] * vis
        self.grow(sets, nk * (1 - R["chest"]), 1.4, lambda p, n: np.cross(n, np.broadcast_to([0, 1.0, 0], p.shape)), (6, 22), (0.02, 0.07 * a + 0.01), (0.12, 0.22), 0.3)
        self.grow(sets, R["chest"], 1.8, lambda p, n: self.tangent(n, [np.sign(1), 1, 0]) * 1.0, (4, 12), (0.015, 0.05 * a), (0.1, 0.2), 0.5)
        self.grow(sets, R["chest"], 2.2, lambda p, n: self.tangent(n, [-1, 1, 0]), (4, 10), (0.01, 0.04 * a), (0.1, 0.2), 0.5)
        # backs of the hands: a net of fine lines; knuckles: deep creases across the finger
        dz = R["dorsal"] * (1 - R["nail"])
        self.grow(sets, dz * (1 - R["knuckle"]), 1.1, around, (3, 9), (0.02, 0.06 * a + 0.015), (0.09, 0.16), 0.4)
        self.grow(sets, dz * (1 - R["knuckle"]), 1.5, along, (3, 8), (0.015, 0.05 * a + 0.01), (0.09, 0.16), 0.4)
        kn = lambda p, n: np.cross(n, self._finger_axis_at(p))
        self.grow(sets, dz * R["knuckle"], 0.75, kn, (3, 9), (0.05, 0.16 * a + 0.05), (0.12, 0.26), 0.5)
        # palms and the undersides of the fingers: flexion creases and the papillary ridges' coarse pattern
        self.grow(sets, R["palm"] * R["knuckle"], 1.0, kn, (4, 12), (0.06, 0.16), (0.15, 0.3), 0.25)
        self.grow(sets, R["palm"] * (1 - R["knuckle"]), 2.6, lambda p, n: self.tangent(n, rng.normal(size=3)), (5, 18), (0.03, 0.10), (0.14, 0.28), 0.5)
        ft = R["foot"] * (1 - R["nail"]) * (1 - R["sole"])
        self.grow(sets, ft, 1.6, lambda p, n: self.tangent(n, [1, 0, 0]), (3, 10), (0.015, 0.05 * a + 0.01), (0.1, 0.2), 0.4)
        self.carve(h, cav, sets)
        # neck rings: two or three long creases right round the front
        C = Curves(self.surf)
        ny = J["joint-neck"][1]
        for k, dy in enumerate((0.018, -0.004, -0.024)):
            ang = np.linspace(-1.35, 1.35, 9)
            c = np.array([0, ny + dy, J["joint-neck"][2] + 0.01])
            pts = c + np.stack([np.sin(ang) * 0.07, 0.004 * np.cos(ang * 1.3) + rng.uniform(-0.0015, 0.0015, 9), np.cos(ang) * 0.08], 1)
            C.add(pts, (0.22 if k == 1 else 0.15) * a + 0.04, 1.0, (0.3, 0.3))
        g, _ = C.groove(P, 4.0)
        h += g * R["neck"]
        cav = np.maximum(cav, np.clip(-g / 0.3, 0, 1) * R["neck"])
        self.C = C
        # veins on the backs of the hands and feet, and tendons: soft raised cords
        self.vein = np.zeros(len(P), np.float32)
        for region, n_v, hgt in ((R["dorsal"] * (1 - R["knuckle"] * 0.7), 9, 0.30), (R["foot"] * (1 - R["sole"]), 7, 0.18)):
            sd = self.seeds(region * (1 - R["nail"]), 9.0)
            if len(sd) == 0:
                continue
            ln = rng.uniform(18, 45, len(sd))
            sp, sid, t = bake.strokes(self.surf, sd, lambda p, n: self._axis_at(p) + np.cross(n, self._axis_at(p)) * (bake.noise3(p, 9, 7, 2) * 0.9)[:, None], ln, 0.3, rng, 0.0)
            d, i = bake.Field(sp, sid).nearest(P, 3.5)
            hit = np.isfinite(d)
            w = 0.9 + 0.4 * np.sin(np.pi * t[i[hit]])
            vv = np.exp(-(d[hit] / w) ** 2) * np.sin(np.pi * t[i[hit]]) ** 0.5
            self.vein[hit] = np.maximum(self.vein[hit], vv * region[hit])
            h[hit] += hgt * (0.4 + 0.6 * a) * vv * region[hit]
        # pores and follicles: small and shallow everywhere, a little larger on the outer forearm
        w = vis * (1 - R["nail"]) * (1 - R["palm"]) * (1 - R["sole"])
        n = int(bake.area_mm2(self.tex, w) / 0.9 ** 2 * 1.4)
        i = bake.scatter(self.tex, n, w, rng)
        pp = P[i]
        keep = thin_out(pp, 0.65)
        pp, i = pp[keep], i[keep]
        pr = (0.05 + 0.03 * R["outer"][i]) * rng.lognormal(0, 0.25, len(pp))
        pd = (0.012 + 0.02 * R["outer"][i]) * rng.lognormal(0, 0.3, len(pp))
        d, j = cKDTree(pp).query(P, distance_upper_bound=0.4 * MM, workers=-1)
        hit = np.isfinite(d)
        h[hit] -= pd[j[hit]] * np.exp(-(d[hit] / MM / pr[j[hit]]) ** 2)
        self.pore_n = len(pp)
        # nails: smooth plates with faint lengthwise ridges, sunk a little at the folds
        nail = R["nail"]
        ridge = 0.012 * (0.4 + a) * np.sin((P * np.cross(self._finger_axis_at(P), N)).sum(1) / (0.55 * MM))
        h = h * (1 - nail) + ridge * nail
        edge = np.clip(nail * (1 - nail) * 4, 0, 1)
        h -= 0.10 * edge
        cav = np.maximum(cav * (1 - nail), edge * 0.6)
        h += (bake.noise3(P, 6.0, 211, 3) * 0.03 + bake.noise3(P, 1.8, 212, 2) * 0.012) * (0.5 + 0.7 * a) * (1 - nail)
        self.cav = cav
        return h

    def _axis_at(self, p):
        _, i = self.surf.kd.query(p, workers=-1)
        if not hasattr(self, "_ax_s"):
            _, j = cKDTree(self.P).query(self.surf.P, workers=-1)
            self._ax_s = self.limb_axis[j]
            self._fax_s = self.finger_axis[j]
        return self._ax_s[i]

    def _finger_axis_at(self, p):
        self._axis_at(p[:1])
        _, i = self.surf.kd.query(p, workers=-1)
        a = self._fax_s[i]
        return np.where((np.abs(a).sum(1) < 1e-6)[:, None], self._ax_s[i], a)

    def albedo(self):
        R, P, a, k, rng = self.R, self.P, self.age_k, self.k, self.rng
        sun = k["sun"]
        mel = np.full(len(P), self.m0, np.float32)
        hem = np.full(len(P), self.h0, np.float32)
        mott = bake.noise3(P, 22, 121, 3) * 0.05 + bake.noise3(P, 6, 122, 3) * 0.045 + bake.noise3(P, 1.8, 123, 2) * 0.03
        mel += mott * (0.5 + sun * (0.5 + a))
        # sun: outer arms, backs of hands, the V of the chest, tops of the feet; palms, soles and inner arms are pale
        mel += sun * (0.16 * R["outer"] + 0.14 * R["dorsal"] + 0.10 * R["chest"] + 0.08 * R["foot"] * (1 - R["sole"]))
        mel -= 0.10 * R["arm"] * (1 - R["outer"]) + 0.42 * (R["palm"] + R["sole"]) + 0.06 * R["throat"]
        mel += 0.20 * R["elbow"] + 0.10 * R["knuckle"] * R["dorsal"]
        hem += 0.10 * R["palm"] + 0.08 * R["knuckle"] * R["dorsal"] + 0.05 * R["elbow"] + 0.10 * R["sole"] + 0.05 * R["chest"]
        hem += (bake.noise3(P, 8, 131, 3) * 0.03 + bake.noise3(P, 2.5, 132, 2) * 0.02)
        hem += 0.07 * smooth(bake.noise3(P, 5, 133, 3), 0.1, 0.6) * R["palm"]  # the mottled pink of a palm
        # age spots: backs of the hands and forearms above all, some on the chest
        wsp = np.clip(R["dorsal"] * 1.4 + R["outer"] * 0.8 + R["chest"] * 0.7 + 0.3 * R["foot"] * (1 - R["sole"]), 0, 1) * (1 - R["nail"]) * (1 - R["covered"])
        n_big = int(round(bake.area_mm2(self.tex, wsp) / 420 * sun * a * 1.5))
        ib = bake.scatter(self.tex, n_big, wsp, rng)
        rb = rng.lognormal(np.log(1.4), 0.45, n_big)
        cov, wh = blobs(P, P[ib], rb, 141)
        mel += cov * rng.uniform(0.10, 0.36, n_big)[wh] * (0.75 + 0.25 * bake.noise3(P, 0.9, 142, 2))
        self.spots = cov
        n_s = int(round(bake.area_mm2(self.tex, wsp) / 45 * sun * (0.4 + a)))
        is_ = bake.scatter(self.tex, n_s, wsp, rng)
        cov2, wh2 = blobs(P, P[is_], rng.lognormal(np.log(0.4), 0.4, n_s), 143, rough=0.3, soft=0.5)
        mel += cov2 * rng.uniform(0.05, 0.2, n_s)[wh2]
        sallow = 0.10 + 0.05 * bake.noise3(P, 14, 161, 2) + 0.05 * a
        col = skin_colour(mel, hem, sallow)
        # the same gain the head needed to land on the character's tone (so head and neck meet in colour)
        col = col * self.k.get("_gain", np.ones(3))[None, :]
        # same compression of the pigment swings as on the head (see HeadSkin.albedo)
        tone_lin = srgb2lin(np.array(self.k["tone"]) / 255.0)[None, :]
        col = tone_lin * np.power(np.clip(col / tone_lin, 1e-4, None), 0.55)
        # veins: blue-green under thin skin
        v = self.vein[:, None]
        col = col * (1 - v * np.array([0.20, 0.10, 0.03])[None, :])
        # nails: pink plate, pale lunula toward the root and a whitish free edge are left to the nail's own gloss; yellowed a little with age
        nail = R["nail"][:, None]
        nc = skin_colour(np.full(len(P), self.m0 * 0.35), np.full(len(P), self.h0 + 0.22), 0.16 + 0.1 * a) * 1.05
        col = col * (1 - nail) + nc * nail
        col *= (1 - 0.18 * np.clip(self.cav, 0, 1) * (1 - R["nail"]))[:, None]
        return np.clip(col, 0, 1)

    def packed(self, ao, thick_m):
        R, P = self.R, self.P
        rough = 0.60 + 0.03 * bake.noise3(P, 3.0, 195, 3) - 0.06 * R["palm"] + 0.10 * R["elbow"] + 0.06 * self.cav + 0.05 * R["sole"]
        rough = rough * (1 - R["nail"]) + 0.24 * R["nail"]
        spec = (0.72 - 0.1 * R["elbow"]) * (1 - 0.5 * np.clip(self.cav, 0, 1))
        spec = spec * (1 - R["nail"]) + 1.0 * R["nail"]
        thin = np.clip(np.exp(-thick_m / 0.004) * 0.6 * R["hand"], 0, 1)
        return np.stack([np.clip(ao, 0, 1), np.clip(rough, 0.05, 1), thin, np.clip(spec, 0, 1)], 1)
