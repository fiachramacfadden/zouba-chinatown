"""The age sculpt: the broad forms an older face has that the base mesh's sliders do not give. Each form is a
displacement field in millimetres placed from the landmarks, so it follows any character's face; the character
file sets how strong each is (SCULPT = {...}, 0 = none, 1 = a face of about seventy).

Sharp creases at the bottom of these folds are in the normal map (skin.py, creases()); this file moves geometry.
"""
import numpy as np
from scipy.spatial import cKDTree

import bake
from skin import polyline, MM

DEFAULT = dict(nasolabial=0.7, marionette=0.6, jowl=0.6, eye_bag=0.6, tear_trough=0.6, hood=0.6, temple=0.5, buccal=0.4,
               brow_drop=0.4, lip_thin=0.5, corner_drop=0.5, neck=0.5, asymmetry=1.0, nose_droop=0.4, seed=3,
               alar=0.8, philtrum=0.5, lip_form=0.7, chin_pad=0.5, skew=1.0)


class Sculpt:
    def __init__(self, char, L, b=None, v=None):
        self.k = dict(DEFAULT, **getattr(char, "SCULPT", {}))
        self.L = L
        self.u = L["face_h"] / 0.105

    def _curve(self, P, pts, snap=False):
        """Distance (mm), parameter 0..1 and tangent of the nearest point of a curve. snap: lay the curve on the
        surface first (narrow forms: a curve floating a millimetre off the skin would miss it)."""
        c = polyline(pts, 0.5)
        if snap:
            c = P[cKDTree(P).query(c)[1]]
            for _ in range(3):
                c[1:-1] = (c[:-2] + 2 * c[1:-1] + c[2:]) / 4
        d, i = cKDTree(c).query(P, workers=-1)
        t = i / max(len(c) - 1, 1)
        tan = np.gradient(c, axis=0)
        tan /= np.maximum(np.linalg.norm(tan, axis=1, keepdims=True), 1e-12)
        return d / MM, t, tan[i], c[i]

    @staticmethod
    def _g(d, s):
        return np.exp(-0.5 * (d / s) ** 2)

    def __call__(self, P, N):
        L, u, k = self.L, self.u, self.k
        D = np.zeros_like(P)
        up, fw = np.array([0, 1, 0.0]), np.array([0, 0, 1.0])
        x, y, z = P[:, 0], P[:, 1], P[:, 2]
        # only the front of the head and the upper neck are touched
        near = (y > L["menton"][1] - 0.06) & (z > L["ear_l"][2] - 0.03)
        idx = np.nonzero(near)[0]
        p, n = P[idx], N[idx]
        d = np.zeros_like(p)
        rng = np.random.default_rng(self.k["seed"])
        asym = self.k["asymmetry"]
        for sx, s in ((1, "l"), (-1, "r")):
            X = np.array([sx, 0, 0.0])
            side = self._g(np.minimum(p[:, 0] * sx, 0) / MM, 6)  # fade across the midline
            a_side = 1 + asym * rng.uniform(-0.3, 0.3)  # the two halves of a face never age alike
            ala, M = L[f"ala_{s}"], L[f"mouth_{s}"]
            ci, co, lo, upl, ey = L[f"canthus_in_{s}"], L[f"canthus_out_{s}"], L[f"lid_lo_{s}"], L[f"lid_up_{s}"], L[f"eye_{s}"]
            # --- nasolabial fold: the cheek hangs over a groove that runs from the nose wing past the mouth corner
            pts = [ala + X * 0.002 + up * 0.007, ala + X * 0.004 - up * 0.003, (ala * 0.45 + M * 0.55) + X * 0.012 + fw * 0.01, M + X * 0.012 + up * 0.004, M + X * 0.013 - up * 0.006]
            dd, t, tan, cp = self._curve(p, pts)
            lat = np.cross(n, tan)
            sgn = ((p - cp) * lat).sum(1) / MM * sx  # + on the cheek side, in mm
            env = np.sin(np.pi * np.clip(t * 0.92 + 0.08, 0, 1)) ** 0.6
            w = k["nasolabial"] * a_side * side
            d += n * (-1.15 * self._g(dd, 1.9 * u) * env * w)[:, None] * MM
            bulge = self._g(sgn - 5.5 * u, 4.2 * u) * bake.smooth(sgn, -1.0, 2.5) * self._g(dd, 13 * u) * env
            d += (n * 1.15 + (-up) * 0.8)[:, :] * (bulge * w)[:, None] * MM
            flat = self._g(sgn + 4.0 * u, 3.0 * u) * bake.smooth(sgn, 1.5, -1.0) * env * self._g(dd, 10 * u)
            d += n * (-0.35 * flat * w)[:, None] * MM
            # --- alar crease: the groove where the nose wing meets the cheek, and the wing swelling inside it
            pts = [ala - X * 0.0045 + up * 0.0115 * u, ala + X * 0.001 + up * 0.0085 * u, ala + X * 0.0032 + up * 0.003 * u, ala + X * 0.0022 - up * 0.0028 * u, ala - X * 0.003 - up * 0.0048 * u]
            dd, t, tan, cp = self._curve(p, pts, snap=True)
            d += n * (-1.05 * self._g(dd, 1.25 * u) * np.sin(np.pi * np.clip(t * 0.9 + 0.05, 0, 1)) ** 0.5 * k["alar"] * side)[:, None] * MM
            wc = ala - X * 0.0035 + up * 0.0035 * u
            d += n * (0.55 * self._g(np.linalg.norm(p - wc, axis=1) / MM, 3.2 * u) * k["alar"] * side)[:, None] * MM
            # --- marionette line and jowl
            pts = [M + X * 0.0045 - up * 0.002, M + X * 0.008 - up * 0.011, M + X * 0.0085 - up * 0.022]
            dd, t, tan, cp = self._curve(p, pts)
            d += n * (-0.8 * self._g(dd, 2.0 * u) * np.sin(np.pi * np.clip(t, 0.05, 1)) ** 0.5 * k["marionette"] * a_side * side)[:, None] * MM
            jc = M + X * 0.017 * u - up * 0.026 * u
            dj = np.linalg.norm((p - jc) * [1, 1, 0.5], axis=1) / MM
            d += (n * 1.7 + (-up) * 1.6) * (self._g(dj, 10 * u) * k["jowl"] * a_side * side)[:, None] * MM
            pj = M + X * 0.007 * u - up * 0.030 * u
            d += n * (-0.9 * self._g(np.linalg.norm((p - pj) * [1, 1, 0.4], axis=1) / MM, 5 * u) * k["jowl"] * side)[:, None] * MM
            # --- corner of the mouth turns down a little and sits in a hollow
            dc = np.linalg.norm(p - (M + X * 0.003 - up * 0.002), axis=1) / MM
            d += (n * -0.7 + (-up) * 0.9) * (self._g(dc, 4.0 * u) * k["corner_drop"] * side)[:, None] * MM
            # --- under the eye: a bag (fat showing through) over the tear trough
            bc = lo - up * 0.0078 * u + X * 0.001
            rel = (p - bc) / MM
            bag = np.exp(-0.5 * ((rel[:, 0] / (9.5 * u)) ** 2 + (rel[:, 1] / (3.4 * u)) ** 2)) * bake.smooth(p[:, 2], ey[2] - 0.014, ey[2] - 0.006)
            d += n * (1.25 * bag * k["eye_bag"] * a_side)[:, None] * MM
            pts = [ci - up * 0.003 - X * 0.001, ci - up * 0.0085 * u + X * 0.003, lo - up * 0.0135 * u + X * 0.002, lo - up * 0.0165 * u + X * 0.011]
            dd, t, tan, cp = self._curve(p, pts)
            d += n * (-1.0 * self._g(dd, 2.6 * u) * (1 - 0.6 * t) * k["tear_trough"] * a_side * side)[:, None] * MM
            # --- upper lid: skin above the crease slides down and outward over it; the outer brow drops
            hc = upl + up * 0.0075 * u + X * 0.007 * u
            rel = (p - hc) / MM
            hood = np.exp(-0.5 * (((rel[:, 0] * sx) / (10 * u)) ** 2 + (rel[:, 1] / (4.2 * u)) ** 2)) * bake.smooth(p[:, 2], ey[2] - 0.016, ey[2] - 0.008)
            d += ((-up) * 1.9 + n * 0.9 + X * 0.5) * (hood * k["hood"] * a_side)[:, None] * MM
            bc2 = L[f"brow_{s}"] + X * 0.014 * u
            d += (-up) * (1.3 * self._g(np.linalg.norm(p - bc2, axis=1) / MM, 11 * u) * k["brow_drop"] * side)[:, None] * MM
            # --- temple and under the cheekbone hollow out as fat goes
            tc = np.array([sx * 0.060 * u, ey[1] + 0.014 * u, L["canthus_out_l"][2] - 0.022])
            d += n * (-1.5 * self._g(np.linalg.norm(p - tc, axis=1) / MM, 13 * u) * k["temple"])[:, None] * MM
            bcx = np.array([sx * 0.050 * u, ey[1] - 0.058 * u, L["mouth"][2] - 0.035])
            d += n * (-1.3 * self._g(np.linalg.norm(p - bcx, axis=1) / MM, 12 * u) * k["buccal"] * side)[:, None] * MM
        # --- lips thin and roll in; the red of the upper lip shortens
        lm = L["mouth"]
        rel = (p - lm) / MM
        lipz = np.exp(-0.5 * ((rel[:, 0] / (20 * u)) ** 2 + (rel[:, 1] / (7.5 * u)) ** 2)) * bake.smooth(p[:, 2], lm[2] - 0.024, lm[2] - 0.014)
        d += ((-fw) * 0.9 + up * (-np.tanh(rel[:, 1] / 2.0) * 0.55)[:, None]) * (lipz * k["lip_thin"])[:, None] * MM
        # --- philtrum: two soft columns from the base of the nose to the peaks of the upper lip, a shallow gutter between
        sn = L["subnasale"]
        vt = lm + up * 0.0068 * u  # top of the upper lip's red at the midline
        for sx in (1, -1):
            X = np.array([sx, 0, 0.0])
            dd, t, tan, cp = self._curve(p, [sn + X * 0.003 * u, (sn + vt) / 2 + X * 0.0042 * u, vt + X * 0.0052 * u + up * 0.001], snap=True)
            d += n * (0.42 * self._g(dd, 1.4 * u) * k["philtrum"])[:, None] * MM
        dd, t, tan, cp = self._curve(p, [sn - up * 0.001, (sn + vt) / 2, vt], snap=True)
        d += n * (-0.55 * self._g(dd, 2.1 * u) * np.sin(np.pi * np.clip(0.15 + 0.85 * t, 0, 1)) * k["philtrum"])[:, None] * MM
        # --- lips: the rolled edge of the upper lip with its bow, a tubercle at the middle, the lower lip in two
        # soft lobes, and the hollow between the lower lip and the chin
        lf = k["lip_form"]
        ml, mr = L["mouth_l"], L["mouth_r"]
        bow = [mr + up * 0.0008, mr * 0.55 + vt * 0.45 + up * 0.0022 * u, vt - np.array([0.0052 * u, -0.0011, 0]), vt - up * 0.0006,
               vt + np.array([0.0052 * u, 0.0011, 0]), ml * 0.55 + vt * 0.45 + up * 0.0022 * u, ml + up * 0.0008]
        dd, t, tan, cp = self._curve(p, bow, snap=True)
        d += n * (0.30 * self._g(dd, 1.0 * u) * np.sin(np.pi * t) ** 0.4 * lf)[:, None] * MM
        d += n * (0.30 * self._g(np.linalg.norm(p - (lm + up * 0.0028 * u), axis=1) / MM, 2.8 * u) * lf)[:, None] * MM
        for sx in (1, -1):
            lc = lm + np.array([sx * 0.0075 * u, -0.0042 * u, -0.002])
            d += n * (0.30 * self._g(np.linalg.norm((p - lc) * [0.7, 1, 1], axis=1) / MM, 3.6 * u) * lf)[:, None] * MM
        lbm = L["labiomental"]
        dd, t, tan, cp = self._curve(p, [lbm + [-0.015 * u, 0.0035, 0], lbm + [-0.007 * u, 0.0005, 0], lbm, lbm + [0.007 * u, 0.0005, 0], lbm + [0.015 * u, 0.0035, 0]], snap=True)
        d += n * (-0.75 * self._g(dd, 2.6 * u) * np.sin(np.pi * t) ** 0.6 * lf)[:, None] * MM
        # --- the chin's soft pad
        d += n * (0.9 * self._g(np.linalg.norm(p - L["chin"], axis=1) / MM, 8 * u) * k["chin_pad"])[:, None] * MM
        # --- a real face is skewed in a few definite ways, not only noisy: the nose leans, one mouth corner and one
        # brow sit lower, the jaw is fuller on one side, one cheek has dropped further
        sk = k["skew"]
        if sk:
            r2 = np.random.default_rng(self.k["seed"] + 101)
            sg = lambda: 1.0 if r2.random() < 0.5 else -1.0
            lat = np.array([1.0, 0, 0])
            a = sg()
            w_n = self._g(np.linalg.norm((p - L["nose_tip"]) * [1, 0.6, 1], axis=1) / MM, 11 * u)
            d += lat * (a * 1.15 * r2.uniform(0.7, 1.1) * w_n * sk)[:, None] * MM
            a = "l" if sg() > 0 else "r"
            d += (-up) * (1.25 * r2.uniform(0.7, 1.1) * self._g(np.linalg.norm(p - L[f"mouth_{a}"], axis=1) / MM, 8 * u) * sk)[:, None] * MM
            a = "l" if sg() > 0 else "r"
            d += up * (1.4 * r2.uniform(0.7, 1.1) * self._g(np.linalg.norm(p - (L[f"brow_{a}"] + up * 0.004), axis=1) / MM, 13 * u) * sk)[:, None] * MM
            a = sg()
            d += lat * (a * 1.5 * r2.uniform(0.6, 1.0) * self._g(np.linalg.norm(p - (L["chin"] - up * 0.004), axis=1) / MM, 24 * u) * sk)[:, None] * MM
            a = sg()
            ck = np.array([a * 0.045 * u, L["mouth"][1] + 0.012 * u, L["mouth"][2] - 0.03])
            d += (n * 0.9 + (-up) * 0.9) * (r2.uniform(0.7, 1.1) * self._g(np.linalg.norm(p - ck, axis=1) / MM, 13 * u) * sk)[:, None] * MM
        # --- the nose tip drops a little
        dn = np.linalg.norm(p - L["nose_tip"], axis=1) / MM
        d += ((-up) * 1.1 + fw * 0.3) * (self._g(dn, 8 * u) * k["nose_droop"])[:, None] * MM
        # --- under the chin: loose skin
        sm = L["menton"] + np.array([0, -0.004, -0.012])
        d += ((-up) * 2.2 + fw * 0.8) * (self._g(np.linalg.norm((p - sm) * [0.6, 1, 1], axis=1) / MM, 13 * u) * k["neck"])[:, None] * MM
        # --- nothing on a real face is symmetric: a slow drift of a millimetre or so
        if asym:
            for ax in range(3):
                d[:, ax] += bake.noise3(p, 38, self.k["seed"] * 10 + ax, 2) * 0.55 * MM * asym
            d += n * (bake.noise3(p, 14, self.k["seed"] * 10 + 5, 2) * 0.10 * MM * asym)[:, None]
        # fade out toward the back of the head and down the neck so the scalp, ears and body seam stay put
        fade = bake.smooth(p[:, 2], L["ear_l"][2] + 0.012, L["ear_l"][2] + 0.035) * bake.smooth(p[:, 1], L["menton"][1] - 0.012, L["menton"][1] + 0.004)
        # the eyeball must still fit the lids: nothing moves at the lid margins
        for s in ("l", "r"):
            dl, _ = cKDTree(polyline(L[f"lid_{s}"][np.argsort(np.arctan2(L[f"lid_{s}"][:, 1] - L[f"lid_{s}"][:, 1].mean(), L[f"lid_{s}"][:, 0] - L[f"lid_{s}"][:, 0].mean()))], 0.5)).query(p)
            fade = fade * bake.smooth(dl / MM, 1.0, 4.5)
        d = d * fade[:, None]
        # soften: a displacement field built from nearest-curve lookups has small steps; average over 2 mm
        kd = cKDTree(p)
        nb = kd.query_ball_point(p, 0.0022, workers=-1)
        cnt = np.array([len(q) for q in nb])
        flat_i = np.concatenate(nb)
        row = np.repeat(np.arange(len(p)), cnt)
        ds = np.zeros_like(d)
        np.add.at(ds, row, d[flat_i])
        D[idx] = ds / cnt[:, None]
        return D
