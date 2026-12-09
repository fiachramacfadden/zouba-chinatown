"""Stage 4: hair. Grows hair over the scalp of the character's head mesh and writes it as strand cards.

    python3 tools/people/hero/build_hair.py [character]
      -> public/models/hero/<name>_hair_lod0.glb, _lod1.glb     (cards skinned to the Head bone)
      -> public/textures/hero/<name>_hair.webp                  (strand atlas: R shade, G unused, B strand id, A coverage)

What is grown, and why each is there:
  locks      soft set curls: each is two crossed ribbons of about forty hairs winding round a guide that creeps along
             the combing direction. Curl size, pitch, handedness and flatness vary by lock and by region; the curl
             opens toward the tip (a perm loosens at the ends) and some tips kick out.
  flyaways   single hairs that leave the mass and arc away from it.
  frizz      short kinked single hairs over the outer surface: the halo against a light.
  baby hairs short fine hairs along the whole hairline (forehead, temples, in front of the ear, nape), so the edge of
             the hair is hairs and not the edge of a shape.
  cap        the scalp's own triangles pushed out a few millimetres, solid hair, fading to nothing at the hairline.
Every card vertex carries how exposed it is (0 buried under other hair .. 1 on the outside): the shader darkens the
buried ones, which is the shadow of hair on hair. Grey is laid by lock: streaks at the temples and the front hairline,
a sprinkle elsewhere, and the shader adds the regrowth band next to the scalp.
uv2 = (exposure, or below -0.5 for the cap; kind + grey share * 0.99) with kind 0 hair, 1 brow, 2 facial fuzz, 3 fine.
Character knobs: HAIR = dict(...), see DEFAULT."""
import importlib
import os
import sys

import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake  # noqa: E402
import build_body as bb  # noqa: E402
import glbio  # noqa: E402
import landmarks  # noqa: E402

ROOT = bb.ROOT
DEFAULT = dict(
    locks=2400,            # hero level (each is two crossed ribbons)
    length=(0.055, 0.100), # metres of hair per lock
    curl_r=(0.0060, 0.0135),# curl radius
    pitch=(0.016, 0.032),  # advance of the curl per turn
    lift=0.0030,           # clearance of the curls over the scalp
    width=(0.0070, 0.0115),# ribbon width
    grey=0.22,             # share of grey hairs overall; streaks at the temples and front come on top
    fringe=0.6,            # shorter over the forehead (0 none .. 1 half length)
    flyaways=240, frizz=1100, baby=950,
    seed=17,
)
COLS = 8                   # atlas columns: 0-2 locks, 3 wispy lock, 4 cap, 5 one hair, 6 a few hairs, 7 spare
CW = 1.0 / COLS


def scalp_mask(P, L):
    """Signed height above the hairline (metres, + inside the hair) at points P; same line as the skin bake uses."""
    u = L["face_h"] / 0.105
    eye_y = L["eye_l"][1]
    az = np.degrees(np.arctan2(np.abs(P[:, 0]), P[:, 2] - 0.045))
    ear = L["ear_l"][1]
    hl = np.interp(az, [0, 35, 60, 78, 95, 120, 180], [L["hairline"][1], L["hairline"][1] - 0.008 * u, L["hairline"][1] - 0.046 * u, ear + 0.016 * u, ear + 0.014 * u, ear - 0.030 * u, ear - 0.050 * u])
    return P[:, 1] - hl + bake.noise3(P, 7, 91, 2) * 0.004


def strand_atlas(n=1024, seed=3):
    """Eight strips side by side (u), hair running down v; 2n x n. RGBA float 0..1."""
    rng = np.random.default_rng(seed)
    w = 2 * n // COLS
    img = np.zeros((n, 2 * n, 4), np.float32)
    yy = (np.arange(n) + 0.5) / n
    xs = np.arange(w)[None, :]
    for var in range(7):
        dense, single, few = var == 4, var == 5, var == 6
        ns = 170 if dense else 1 if single else 4 if few else (46, 38, 54, 14)[var]
        for _ in range(ns):
            x0 = 0.5 if single else rng.uniform(0.03, 0.97) if dense else rng.uniform(0.2, 0.8) if few else float(np.clip(rng.normal(0.5, 0.2), 0.06, 0.94))
            amp, fr, ph = rng.uniform(0.0, 0.05), rng.uniform(1.5, 4), rng.uniform(0, 6.28)
            if single:
                amp = 0.0
            # hairs in a lock end at different lengths and fan apart toward the tip
            end = 1.0 if (dense or single) else rng.uniform(0.5, 1.0)
            wd = w * 0.22 if single else rng.uniform(1.0, 1.7) * (1.5 if dense else 2.0 if few else 1.0)  # pixels half width
            shade, sid = rng.uniform(0.55, 1.0), rng.random()
            fan = 0.0 if (dense or single) else 0.55
            xc = (x0 + amp * np.sin(yy * fr * 6.28 + ph) + (x0 - 0.5) * fan * (yy ** 2)) * w
            d = np.abs(xs - xc[:, None])
            taper = np.clip((end - yy) / (0.3 if single else 0.12), 0, 1) ** 0.6
            a = np.clip(1.2 - d / (wd * (0.35 + 0.65 * taper[:, None])), 0, 1) * (taper[:, None] > 0)
            sl = img[:, var * w:(var + 1) * w]
            over = a > sl[..., 3]
            for c, val in enumerate((shade, 0.0, sid)):
                sl[..., c] = np.where(over, val, sl[..., c])
            sl[..., 3] = np.maximum(sl[..., 3], a)
    return img


def exposure(pts, centre, seed=0):
    """How exposed each point of the hair is, 0 buried .. 1 outermost: within a patch of the head (a bin of
    directions from the head's centre), the share of the hair that lies further out than the point."""
    flat = pts.reshape(-1, 3)
    rel = flat - centre
    r = np.linalg.norm(rel, axis=1)
    d = rel / r[:, None]
    out = np.zeros(len(flat))
    rng = np.random.default_rng(seed)
    for k in range(3):
        nb = 520
        i = np.arange(nb) + 0.5
        phi = np.arccos(1 - 2 * i / nb)
        th = np.pi * (1 + 5 ** 0.5) * i + rng.uniform(0, 6.28)
        dirs = np.stack([np.cos(th) * np.sin(phi), np.cos(phi), np.sin(th) * np.sin(phi)], 1)
        _, b = cKDTree(dirs).query(d)
        o = np.lexsort((-r, b))
        bs = b[o]
        start = np.r_[0, np.nonzero(np.diff(bs))[0] + 1]
        cnt = np.diff(np.r_[start, len(bs)])
        rank = np.arange(len(bs)) - np.repeat(start, cnt)
        frac = rank / np.maximum(np.repeat(cnt, cnt), 1)
        e = np.zeros(len(flat))
        e[o] = np.exp(-3.2 * frac)
        out += e / 3
    return out.reshape(pts.shape[:-1])


def grow(char, head, L, hero=True):
    k = dict(DEFAULT, **getattr(char, "HAIR", {}))
    rng = np.random.default_rng(k["seed"])
    P, N, T = head["pos"], head["nrm"], head["tris"]
    kd = cKDTree(P)
    # roots: random points on scalp triangles, by area
    tc = P[T].mean(axis=1)
    tin = scalp_mask(tc, L) > 0.002
    # thinner right at the hairline: the edge of a head of hair is never a line
    tri_area = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1)
    area = tri_area * tin * np.clip(scalp_mask(tc, L) / 0.012, 0.25, 1)
    n_l = int(k["locks"] * (1.0 if hero else 0.3))

    def scatter(n, wts):
        ti = rng.choice(len(T), n, p=wts / wts.sum())
        r1, r2 = rng.random(n), rng.random(n)
        s1 = np.sqrt(r1)
        bc = np.stack([1 - s1, s1 * (1 - r2), s1 * r2], 1)
        return (P[T[ti]] * bc[:, :, None]).sum(axis=1)

    roots = scatter(n_l, area)
    crown = L["top"] + np.array([0.012, -0.012, -0.03])  # a little off centre, as crowns are
    part = 1.0 if rng.random() < 0.5 else -1.0            # the side the front is brushed toward

    def frame(g, swirl=None):
        """Scalp point, normal and combing direction under points g."""
        _, i = kd.query(g, workers=-1)
        n = N[i]
        f = P[i] - crown
        f[:, 1] -= 0.03  # combed down as well as away from the crown
        front = np.clip((P[i][:, 2] - 0.03) / 0.06, 0, 1) * np.clip(1 - np.abs(P[i][:, 0]) / 0.07, 0, 1)
        f[:, 0] += part * 0.07 * front  # the fringe is swept to one side, not straight down
        f -= (f * n).sum(1, keepdims=True) * n
        f /= np.maximum(np.linalg.norm(f, axis=1, keepdims=True), 1e-9)
        if swirl is not None:
            e2 = np.cross(f, n)
            f = f * np.cos(swirl)[:, None] + e2 * np.sin(swirl)[:, None]
        return P[i], n, f

    length = rng.uniform(*k["length"], n_l)
    # shorter at the nape and over the ears, and a short fringe
    h_in = scalp_mask(roots, L)
    az = np.degrees(np.arctan2(np.abs(roots[:, 0]), roots[:, 2] - 0.045))
    edge = np.clip(h_in / 0.03, 0.6, 1)
    length *= np.where(az < 50, 1 - k["fringe"] * 0.5 * (1 - np.clip(h_in / 0.05, 0, 1)), edge)
    layer = rng.random(n_l)  # 0 close to the scalp .. 1 outermost
    # curl size: by region (the rollers were not all one size, and the back has been slept on), then by lock
    region = bake.noise3(roots, 34, 61, 2)
    size = np.exp(0.38 * region) * rng.lognormal(0, 0.18, n_l)
    rmax = (k["curl_r"][0] + (k["curl_r"][1] - k["curl_r"][0]) * (0.25 + 0.75 * layer)) * size
    rmax = np.minimum(rmax, k["curl_r"][1] * 1.15)
    rmax *= np.clip(h_in / 0.03, 0.45, 1) ** 0.6  # tighter, flatter curls at the edge of the hair
    pitch = rng.uniform(*k["pitch"], n_l) * np.exp(0.35 * bake.noise3(roots, 40, 62, 2))
    # flattened where the head has lain on it (a patch at the back, off centre) and close to the sides
    slept = np.clip(bake.noise3(roots + [0.02, 0, 0], 48, 63, 2) * 2.2 + 0.15, 0, 1) * np.clip((0.03 - roots[:, 2]) / 0.05, 0, 1)
    flat = np.clip(rng.uniform(0.45, 1.0, n_l) - 0.55 * slept, 0.18, 1)
    wave = rng.random(n_l) < 0.3       # a third are waves lying on the head, not coils
    flat = np.where(wave, flat * 0.35, flat)
    hand = np.where(rng.random(n_l) < 0.5 + 0.3 * np.sign(bake.noise3(roots, 26, 31, 1)), 1.0, -1.0)
    swirl = bake.noise3(roots, 30, 64, 2) * 0.9 + rng.normal(0, 0.28, n_l)  # combing direction wanders
    kick = (rng.random(n_l) < 0.10) * rng.uniform(0.2, 0.6, n_l)             # tips that stand away from the mass
    # every lock starts on the scalp side of its curl (phase pi), so hair leaves the head along it, not straight out
    phase = np.pi + rng.normal(0, 0.35, n_l)
    width = rng.uniform(*k["width"], n_l) * (1.0 if hero else 1.9)
    nseg = 18 if hero else 9
    step = length / nseg
    g = roots.copy()
    pts = np.zeros((n_l, nseg + 1, 3))
    axis_out = np.zeros((n_l, nseg + 1, 3))
    pts[:, 0] = roots
    s0, n0, f0 = frame(g, swirl)
    axis_out[:, 0] = n0
    for j in range(1, nseg + 1):
        t = j / nseg
        sp, n, f = frame(g, swirl)
        grow_in = np.clip(t / 0.22, 0, 1) ** 0.8
        loose = 1 + 0.45 * t * t                       # the curl opens toward the tip
        r = rmax * grow_in * loose * (1 + 0.12 * np.sin(phase * 3 + t * 9))
        lift = (k["lift"] * (0.4 + 1.6 * layer) + r * flat) * grow_in * (1 - 0.30 * t * t) + 0.0012 + kick * 0.012 * max(0.0, t - 0.7) / 0.3
        e2 = np.cross(f, n)
        # the hair's arc length goes mostly into the curl; less so toward the tip, where it runs straighter
        turn = step / np.sqrt(np.maximum(r, 0.002) ** 2 + (pitch * loose ** 1.5 / 6.283) ** 2)
        phase += hand * turn
        adv = turn * pitch * loose ** 1.5 / 6.283
        g = sp + f * adv[:, None]
        cen = sp + n * lift[:, None]
        pts[:, j] = cen + (n * (np.cos(phase) * flat)[:, None] + e2 * np.sin(phase)[:, None]) * r[:, None]
        axis_out[:, j] = n * np.cos(phase)[:, None] + e2 * np.sin(phase)[:, None]
    # a little disorder
    pts[:, 1:] += rng.normal(0, 0.0009, (n_l, nseg, 3)).cumsum(axis=1) * 0.3
    pts = clear(pts, kd, P, N, L)
    # grey by lock: streaks at the temples and at the front hairline, a sprinkle elsewhere. A streak is whole
    # locks gone grey side by side, which is what makes grey read from across a street
    streak = np.clip(1.25 * np.exp(-((az - 68) / 20) ** 2) * np.clip(1 - h_in / 0.075, 0, 1) + 0.8 * np.exp(-(az / 26) ** 2) * np.clip(1 - h_in / 0.04, 0, 1), 0, 1)
    streak *= np.clip(0.55 + 1.6 * bake.noise3(roots, 18, 65, 2), 0, 1.3)
    grey_p = np.clip(k["grey"] * rng.lognormal(0, 0.7, n_l).clip(0.1, 3) * 0.7 + streak * rng.uniform(0.35, 0.8, n_l) * (k["grey"] / 0.22), 0, 0.9)
    centre = np.array([0.0, L["eye_l"][1] + 0.03, 0.04])
    h = dict(pts=pts, out=axis_out, width=width, grey=grey_p, variant=rng.integers(0, 3, n_l), centre=centre, n=n_l, nseg=nseg, roots=roots)

    # ---- single hairs
    scale = 1.0 if hero else 0.3
    fat = 1.0 if hero else 2.2

    def walk(start, d0, nrm0, length_m, nseg, curl, bend, gravity=0.0, hug=None):
        """Single hairs from start points: direction d0, wandering (curl: radians per step of random turning),
        bending steadily by `bend`, optionally held `hug` metres above the skin."""
        n = len(start)
        out = np.zeros((n, nseg + 1, 3))
        out[:, 0] = start
        d = d0 / np.maximum(np.linalg.norm(d0, axis=1, keepdims=True), 1e-9)
        stepv = (length_m / nseg)[:, None]
        bv = rng.normal(0, 1, (n, 3)) * bend
        for j in range(1, nseg + 1):
            d = d + bv * stepv / 0.01 + rng.normal(0, curl, (n, 3)) - np.array([0, gravity, 0]) * stepv / 0.01
            d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
            out[:, j] = out[:, j - 1] + d * stepv
            if hug is not None:
                dd, ii = kd.query(out[:, j], workers=-1)
                hgt = ((out[:, j] - P[ii]) * N[ii]).sum(1)
                want = hug * (0.3 + 0.7 * j / nseg)
                out[:, j] += N[ii] * (want - hgt)[:, None] * 0.7
                d -= (d * N[ii]).sum(1, keepdims=True) * N[ii] * 0.6
        return out

    singles = []
    ex_l = exposure(pts, centre)
    # flyaways: leave an outer lock somewhere along it and arc away
    n_f = int(k["flyaways"] * scale)
    li_ = rng.choice(n_l, n_f, p=(ex_l.mean(1) ** 2) / (ex_l.mean(1) ** 2).sum())
    sj = rng.integers(nseg // 3, nseg, n_f)
    st = pts[li_, sj]
    _, n_, f_ = frame(st)
    tang = pts[li_, sj] - pts[li_, sj - 1]
    d0 = tang / np.linalg.norm(tang, axis=1, keepdims=True) + n_ * rng.uniform(0.05, 0.6, n_f)[:, None] + rng.normal(0, 0.3, (n_f, 3))
    fl = walk(st, d0, n_, rng.uniform(0.012, 0.036, n_f), 10, 0.10, 0.14, gravity=0.03)
    singles.append(dict(pts=fl, width=np.full(n_f, 0.00021 * fat), variant=np.where(rng.random(n_f) < 0.25, 6, 5), grey=(rng.random(n_f) < np.clip(grey_p[li_] * 1.3, 0, 1)).astype(float), kind=0, twist=True))
    # frizz: short kinked hairs standing out of the outer surface
    n_z = int(k["frizz"] * scale)
    li_ = rng.choice(n_l, n_z, p=(ex_l.mean(1) ** 3) / (ex_l.mean(1) ** 3).sum())
    sj = rng.integers(nseg // 2, nseg + 1, n_z)
    st = pts[li_, sj]
    _, n_, f_ = frame(st)
    d0 = n_ * rng.uniform(0.3, 1.0, n_z)[:, None] + rng.normal(0, 0.6, (n_z, 3))
    fz = walk(st, d0, n_, rng.uniform(0.005, 0.016, n_z), 6, 0.38, 0.25)
    singles.append(dict(pts=fz, width=np.full(n_z, 0.00019 * fat), variant=np.full(n_z, 5), grey=(rng.random(n_z) < np.clip(grey_p[li_] * 1.5 + 0.08, 0, 1)).astype(float), kind=0, twist=True))
    # baby hairs: all round the hairline, short, fine, lying along the skin and lifting at the tip
    n_b = int(k["baby"] * scale)
    band = tri_area * np.exp(-0.5 * ((scalp_mask(tc, L) - 0.002) / 0.0045) ** 2)
    rb = scatter(n_b, band)
    _, n_, f_ = frame(rb, rng.normal(0, 0.7, n_b))
    azb = np.degrees(np.arctan2(np.abs(rb[:, 0]), rb[:, 2] - 0.045))
    # at the forehead they grow forward and down then curl back; at the temples back toward the ear; at the nape down
    d0 = f_ * rng.uniform(0.4, 1.0, n_b)[:, None] + n_ * 0.15 + np.stack([np.zeros(n_b), -0.35 * (azb < 100), np.zeros(n_b)], 1)
    bb_ = walk(rb, d0, n_, rng.uniform(0.006, 0.020, n_b) * np.where(azb > 60, 1.3, 1.0), 6, 0.22, 0.35, hug=rng.uniform(0.0004, 0.0022, n_b))
    gb = np.clip(0.25 + 0.5 * np.exp(-((azb - 68) / 22) ** 2) + 0.25 * np.exp(-(azb / 26) ** 2), 0, 1)
    singles.append(dict(pts=bb_, width=np.full(n_b, 0.00017 * fat), variant=np.full(n_b, 5), grey=(rng.random(n_b) < gb).astype(float), kind=3, twist=True))
    for sgl in singles:
        sgl["pts"] = clear(sgl["pts"], kd, P, N, L, 0.0003)
    h["singles"] = singles
    return h


def clear(pts, kd, P, N, L, gap=0.0015):
    """Never inside the head, never over the face below the fringe line."""
    shp = pts.shape
    flat = pts.reshape(-1, 3).copy()
    dd, ii = kd.query(flat, workers=-1)
    inside = ((flat - P[ii]) * N[ii]).sum(1)
    flat += N[ii] * np.clip(gap - inside, 0, None)[:, None]
    pts = flat.reshape(shp)
    brow_y = L["brow_l"][1] + 0.012
    low = (pts[..., 2] > L["glabella"][2] - 0.03) & (pts[..., 1] < brow_y) & (np.abs(pts[..., 0]) < 0.06)
    pts[..., 1] = np.where(low, brow_y + (pts[..., 1] - brow_y) * 0.15, pts[..., 1])
    return pts


def ribbons(pts, outv, width, variant, info_x, info_y, centre, rng, twist=False, cross=False, taper=0.22):
    """Ribbons along centre lines. pts (n, k, 3); outv (n, k, 3) or None; width, variant (n); info_x (n, k) or (n);
    info_y (n). cross: a second ribbon at right angles to the first (a lock keeps its body seen edge on); twist:
    the ribbon turns about its own length (a single hair must never present only its edge)."""
    n_l, k = pts.shape[0], pts.shape[1]
    tan = np.gradient(pts, axis=1)
    tan /= np.maximum(np.linalg.norm(tan, axis=2, keepdims=True), 1e-12)
    ho = pts - centre
    ho /= np.linalg.norm(ho, axis=2, keepdims=True)
    if outv is None:
        outv = ho
    side = np.cross(tan, outv)
    side /= np.maximum(np.linalg.norm(side, axis=2, keepdims=True), 1e-12)
    side2 = np.cross(tan, side)
    ts = np.linspace(0, 1, k)
    if twist:
        a = rng.uniform(0, 6.28, n_l)[:, None] + ts[None, :] * rng.uniform(1.5, 4.0, n_l)[:, None]
        side, side2 = side * np.cos(a)[..., None] + side2 * np.sin(a)[..., None], side2
    prof = (0.5 + 0.5 * np.sin(np.pi * np.clip(ts * 0.9 + 0.1, 0, 1)) ** 0.8) * np.clip((1 - ts) / taper, 0.12, 1) ** 0.7  # narrowing to the tip (the atlas ends each hair)
    info_x = np.broadcast_to(np.asarray(info_x, float).reshape(n_l, -1), (n_l, k))
    out = []
    base = 0
    for ci, sd in enumerate((side, side2) if cross else (side,)):
        wv = width[:, None] * prof[None, :] * 0.5 * (1.0 if ci == 0 else 0.8)
        a_ = pts - sd * wv[..., None]
        b_ = pts + sd * wv[..., None]
        pos = np.concatenate([a_, b_], axis=1).reshape(-1, 3)
        # shading normal: mostly "out of the head", a little of the card's own, so a head of hair shades as a volume
        cn = np.cross(sd, tan)
        cn *= np.sign((cn * ho).sum(axis=2, keepdims=True) + 1e-9)
        nrm = ho * 0.7 + cn * 0.3
        nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
        nrm = np.concatenate([nrm, nrm], axis=1).reshape(-1, 3)
        var = variant if ci == 0 else np.where(variant < 3, (variant + 1 + rng.integers(0, 2, n_l)) % 3, variant)
        u0 = var[:, None] * CW + 0.003
        flip = rng.random(n_l)[:, None] < 0.5
        ua = np.where(flip, u0 + CW - 0.006, u0) + 0 * ts[None, :]
        ub = np.where(flip, u0, u0 + CW - 0.006) + 0 * ts[None, :]
        v = np.broadcast_to(ts[None, :], (n_l, k))
        uv = np.stack([np.concatenate([ua, ub], axis=1), np.concatenate([v, v], axis=1)], -1).reshape(-1, 2)
        uv2 = np.stack([np.concatenate([info_x, info_x], axis=1).reshape(-1), np.repeat(info_y, 2 * k)], 1)
        b0 = (np.arange(n_l) * 2 * k)[:, None]
        i = np.arange(k - 1)[None, :]
        t1 = np.stack([b0 + i, b0 + i + 1, b0 + k + i], -1)
        t2 = np.stack([b0 + i + 1, b0 + k + i + 1, b0 + k + i], -1)
        tris = np.concatenate([t1, t2], axis=1).reshape(-1, 3) + base
        base += len(pos)
        out.append((pos, nrm, uv, uv2, tris))
    return tuple(np.concatenate([o[c] for o in out]) for c in range(5))


def cards(h, rng, hero=True):
    """All the hair's ribbons: locks (crossed at the hero level) and the single hairs."""
    ex = exposure(np.concatenate([h["pts"].reshape(-1, 3)] + [s["pts"].reshape(-1, 3) for s in h["singles"]]), h["centre"])
    n0 = h["pts"].shape[0] * h["pts"].shape[1]
    parts = [ribbons(h["pts"], h["out"], h["width"], h["variant"], ex[:n0].reshape(h["pts"].shape[:2]), h["grey"] * 0.99, h["centre"], rng, cross=hero)]
    o = n0
    for s in h["singles"]:
        m = s["pts"].shape[0] * s["pts"].shape[1]
        e = np.maximum(ex[o:o + m].reshape(s["pts"].shape[:2]), 0.6)  # a hair that has left the mass is in the open
        parts.append(ribbons(s["pts"], None, s["width"], s["variant"], e, s["kind"] + s["grey"] * 0.99, h["centre"], rng, twist=s["twist"], taper=0.5))
        o += m
    base = 0
    out = [[], [], [], [], []]
    for p in parts:
        for c in range(4):
            out[c].append(p[c])
        out[4].append(p[4] + base)
        base += len(p[0])
    return tuple(np.concatenate(x) for x in out)


def cap(head, L, rng, hero=True):
    """The close under-layer: the scalp's own triangles pushed out a few millimetres, mapped to the solid variant
    with the hair running away from the crown."""
    P, N, T = head["pos"], head["nrm"], head["tris"]
    sm = scalp_mask(P, L)
    keep = (sm[T] > -0.004).all(axis=1)
    t = T[keep]
    used = np.unique(t)
    re = np.full(len(P), -1)
    re[used] = np.arange(len(used))
    p, n = P[used], N[used]
    off = 0.0035 * np.clip(sm[used] / 0.012, 0, 1) + bake.noise3(p, 9, 5, 2) * 0.0012 * np.clip(sm[used] / 0.01, 0, 1)
    pos = p + n * off[:, None]
    crown = L["top"] + np.array([0.012, -0.012, -0.03])
    d = np.linalg.norm(p - crown, axis=1)
    ang = np.arctan2(p[:, 0] - crown[0], p[:, 2] - crown[2])
    uv = np.stack([4 * CW + 0.003 + (((ang / 6.283 * 23) % 1.0) * (CW - 0.006)), d / 0.07], 1)
    uv2 = np.stack([-1.0 - np.clip(1 - (sm[used] + bake.noise3(p, 3.5, 6, 2) * 0.004) / 0.011, 0, 1), np.clip(0.2 + 0.3 * np.exp(-((np.degrees(np.arctan2(np.abs(p[:, 0]), p[:, 2] - 0.045)) - 70) / 30) ** 2), 0, 1)], 1)
    return pos, n, uv, uv2, re[t]


def main(name):
    from PIL import Image

    char = importlib.import_module(f"characters.{name}")
    b, v, skel, bones, Wm, expr = bb.build(name)
    L = landmarks.find(b, v)
    out = f"{ROOT}/public/models/hero"
    for li in (0, 1):
        parts, _, _ = bb.hero_parts(name, b, v, Wm, {}, li)
        head = parts["head"]
        rng = np.random.default_rng(5 + li)
        h = grow(char, head, L, hero=li == 0)
        pos, nrm, uv, uv2, tris = cards(h, rng, hero=li == 0)
        cp, cn, cuv, cuv2, ct = cap(head, L, rng, hero=li == 0)
        g = glbio.GlbWriter()
        root, skin = bb.write_skeleton(g, skel, bones)
        hb = bones.index("Head")
        for part, (p_, n_, uv_, uv2_, t_) in (("hair", (pos, nrm, uv, uv2, tris)), ("haircap", (cp, cn, cuv, cuv2, ct))):
            ji = np.zeros((len(p_), 4), np.int64)
            ji[:, 0] = hb
            jw = np.zeros((len(p_), 4))
            jw[:, 0] = 1
            m = g.mesh(f"{name}_{part}", p_, n_, t_, uv=uv_, uv2=uv2_, joints=ji, weights=jw, material="hero_hair")
            g.node(f"{name}_{part}", root, mesh=m, skin=skin)
            print(f"  lod{li} {part}: {len(p_)} vertices, {len(t_)} triangles")
        path = f"{out}/{name}_hair_lod{li}.glb"
        g.save(path)
        print(f"  -> {os.path.relpath(path, ROOT)} {os.path.getsize(path) / 1e6:.2f} MB ({h['n']} locks)")
    at = strand_atlas()
    tp = f"{ROOT}/public/textures/hero/{name}_hair.webp"
    Image.fromarray((at * 255 + 0.5).astype(np.uint8), "RGBA").save(tp, lossless=True, method=6, exact=True)
    print(f"  {os.path.relpath(tp, ROOT)} {os.path.getsize(tp) / 1e6:.2f} MB")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "auntie")
