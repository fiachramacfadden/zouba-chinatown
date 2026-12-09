"""Stage 4: hair. Grows locks over the scalp of the character's head mesh and writes them as strand cards.

    python3 tools/people/hero/build_hair.py [character]
      -> public/models/hero/<name>_hair_lod0.glb, _lod1.glb     (cards skinned to the Head bone)
      -> public/textures/hero/<name>_hair.webp                  (strand atlas: R shade, G grey strand, B strand id, A coverage)

A lock is a ribbon a few millimetres wide carrying about ten separate hairs in the atlas; it leaves the scalp, lifts,
and winds round a guide line that creeps along the combing direction (a perm: the curl takes up most of the length,
so ten centimetres of hair stays within three of its root). Under the locks a close cap of the same hair hides
the scalp between them, thinner at the parting. Character knobs: HAIR = dict(...), see DEFAULT."""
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
    locks=2600,            # hero level
    length=(0.060, 0.095), # metres of hair per lock
    curl_r=(0.0050, 0.0088),# curl radius
    pitch=(0.009, 0.014),  # advance of the curl per turn
    lift=0.0032,           # clearance of the curls over the scalp
    width=(0.0050, 0.0080),# ribbon width
    grey=0.24,             # share of grey hairs, more at the temples
    fringe=0.6,            # shorter over the forehead (0 none .. 1 half length)
    seed=17,
)


def scalp_mask(P, L):
    """Signed height above the hairline (metres, + inside the hair) at points P; same line as the skin bake uses."""
    u = L["face_h"] / 0.105
    eye_y = L["eye_l"][1]
    az = np.degrees(np.arctan2(np.abs(P[:, 0]), P[:, 2] - 0.045))
    ear = L["ear_l"][1]
    hl = np.interp(az, [0, 35, 60, 78, 95, 120, 180], [L["hairline"][1], L["hairline"][1] - 0.008 * u, L["hairline"][1] - 0.046 * u, ear + 0.016 * u, ear + 0.014 * u, ear - 0.030 * u, ear - 0.050 * u])
    return P[:, 1] - hl + bake.noise3(P, 7, 91, 2) * 0.004


def strand_atlas(n=1024, seed=3):
    """Four lock variants side by side (u), hair running down v. RGBA float 0..1."""
    rng = np.random.default_rng(seed)
    w = n // 4
    img = np.zeros((n, n, 4), np.float32)
    yy = (np.arange(n) + 0.5) / n
    for var in range(4):
        dense = var == 3  # the fourth is the close cap: solid coverage
        ns = 170 if dense else (46, 38, 54)[var]
        for _ in range(ns):
            x0 = rng.uniform(0.03, 0.97) if dense else float(np.clip(rng.normal(0.5, 0.2), 0.06, 0.94))
            amp, fr, ph = rng.uniform(0.0, 0.05), rng.uniform(1.5, 4), rng.uniform(0, 6.28)
            start = 0.0
            end = 1.0 if dense else rng.uniform(0.6, 1.0)
            wd = rng.uniform(1.0, 1.7) * (1.5 if dense else 1.0)  # pixels half width
            shade, grey, sid = rng.uniform(0.55, 1.0), float(rng.random() < 0.5), rng.random()
            xc = (x0 + amp * np.sin(yy * fr * 6.28 + ph) + (x0 - 0.5) * 0.25 * (yy ** 2) * (0 if dense else 1)) * w
            xs = np.arange(w)[None, :]
            d = np.abs(xs - xc[:, None])
            taper = np.clip((end - yy) / 0.12, 0, 1) ** 0.6
            a = np.clip(1.2 - d / (wd * (0.35 + 0.65 * taper[:, None])), 0, 1) * (taper[:, None] > 0)
            sl = img[:, var * w:(var + 1) * w]
            over = a > sl[..., 3]
            for c, val in enumerate((shade, grey, sid)):
                sl[..., c] = np.where(over, val, sl[..., c])
            sl[..., 3] = np.maximum(sl[..., 3], a)
    return img


def grow(char, head, L, hero=True):
    k = dict(DEFAULT, **getattr(char, "HAIR", {}))
    rng = np.random.default_rng(k["seed"])
    P, N, T = head["pos"], head["nrm"], head["tris"]
    kd = cKDTree(P)
    sm = scalp_mask(P, L)
    # roots: random points on scalp triangles, by area
    tc = P[T].mean(axis=1)
    tin = scalp_mask(tc, L) > 0.002
    # thinner right at the hairline: the edge of a head of hair is never a line
    area = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1) * tin * np.clip(scalp_mask(tc, L) / 0.012, 0.25, 1)
    n_l = int(k["locks"] * (1.0 if hero else 0.26))
    ti = rng.choice(len(T), n_l, p=area / area.sum())
    r1, r2 = rng.random(n_l), rng.random(n_l)
    s1 = np.sqrt(r1)
    bc = np.stack([1 - s1, s1 * (1 - r2), s1 * r2], 1)
    roots = (P[T[ti]] * bc[:, :, None]).sum(axis=1)
    crown = L["top"] + np.array([0.012, -0.012, -0.03])  # a little off centre, as crowns are
    up = np.array([0, 1.0, 0])

    def frame(g):
        """Scalp point, normal and combing direction under points g."""
        _, i = kd.query(g, workers=-1)
        n = N[i]
        f = P[i] - crown
        f[:, 1] -= 0.03  # combed down as well as away from the crown
        f -= (f * n).sum(1, keepdims=True) * n
        f /= np.maximum(np.linalg.norm(f, axis=1, keepdims=True), 1e-9)
        return P[i], n, f

    length = rng.uniform(*k["length"], n_l)
    # shorter at the nape and over the ears, and a short fringe
    h_in = scalp_mask(roots, L)
    az = np.degrees(np.arctan2(np.abs(roots[:, 0]), roots[:, 2] - 0.045))
    edge = np.clip(h_in / 0.03, 0.6, 1)
    length *= np.where(az < 50, 1 - k["fringe"] * 0.5 * (1 - np.clip(h_in / 0.05, 0, 1)), edge)
    layer = rng.random(n_l)  # 0 close to the scalp .. 1 outermost
    rmax = (k["curl_r"][0] + (k["curl_r"][1] - k["curl_r"][0]) * (0.25 + 0.75 * layer) * rng.uniform(0.7, 1.1, n_l))
    rmax *= np.clip(h_in / 0.03, 0.45, 1) ** 0.6  # tighter, flatter curls at the edge of the hair
    pitch = rng.uniform(*k["pitch"], n_l)
    hand = np.where(bake.noise3(roots, 22, 31, 1) > 0, 1.0, -1.0)
    # every lock starts on the scalp side of its curl (phase pi), so hair leaves the head along it, not straight out
    phase = np.pi + rng.normal(0, 0.35, n_l)
    width = rng.uniform(*k["width"], n_l) * (1.0 if hero else 2.3)
    nseg = 22 if hero else 9
    step = length / nseg
    g = roots.copy()
    pts = np.zeros((n_l, nseg + 1, 3))
    axis_out = np.zeros((n_l, nseg + 1, 3))
    pts[:, 0] = roots
    s0, n0, f0 = frame(g)
    axis_out[:, 0] = n0
    travelled = np.zeros(n_l)
    for j in range(1, nseg + 1):
        t = j / nseg
        sp, n, f = frame(g)
        grow_in = np.clip(t / 0.22, 0, 1) ** 0.8
        r = rmax * grow_in * (1 + 0.12 * np.sin(phase * 3 + t * 9))
        lift = (k["lift"] * (0.4 + 1.6 * layer) + r) * grow_in + 0.0012
        e2 = np.cross(f, n)
        # the hair's arc length goes mostly into the curl
        turn = step / np.sqrt(np.maximum(r, 0.002) ** 2 + (pitch / 6.283) ** 2)
        phase += hand * turn
        adv = turn * pitch / 6.283
        g = sp + f * adv[:, None]
        cen = sp + n * lift[:, None]
        pts[:, j] = cen + (n * np.cos(phase)[:, None] + e2 * np.sin(phase)[:, None]) * r[:, None] + f * (travelled + adv)[:, None] * 0
        axis_out[:, j] = n * np.cos(phase)[:, None] + e2 * np.sin(phase)[:, None]
        travelled += adv
    # a little disorder
    pts[:, 1:] += rng.normal(0, 0.0007, (n_l, nseg, 3)).cumsum(axis=1) * 0.3
    # never inside the head, never over the face below the fringe line
    flat = pts.reshape(-1, 3)
    dd, ii = kd.query(flat, workers=-1)
    inside = ((flat - P[ii]) * N[ii]).sum(1)
    push = np.clip(0.0015 - inside, 0, None)
    flat += N[ii] * push[:, None]
    pts = flat.reshape(n_l, nseg + 1, 3)
    brow_y = L["brow_l"][1] + 0.012
    low = (pts[..., 2] > L["glabella"][2] - 0.03) & (pts[..., 1] < brow_y) & (np.abs(pts[..., 0]) < 0.06)
    pts[..., 1] = np.where(low, brow_y + (pts[..., 1] - brow_y) * 0.15, pts[..., 1])
    grey_p = np.clip(k["grey"] * (0.6 + 1.3 * np.exp(-((az - 70) / 30) ** 2) + 0.5 * np.exp(-(az / 25) ** 2)), 0, 0.9)
    return dict(pts=pts, out=axis_out, width=width, layer=layer, grey=grey_p, variant=rng.integers(0, 3, n_l), centre=np.array([0.0, L['eye_l'][1] + 0.03, 0.04]), n=n_l, nseg=nseg, roots=roots, root_n=n0)


def cards(h, rng):
    """Ribbons from lock centre lines. uv: atlas coordinates; uv2: (layer, grey share); colour not used."""
    pts, outv = h["pts"], h["out"]
    n_l, k = pts.shape[0], pts.shape[1]
    tan = np.gradient(pts, axis=1)
    tan /= np.maximum(np.linalg.norm(tan, axis=2, keepdims=True), 1e-12)
    side = np.cross(tan, outv)
    side /= np.maximum(np.linalg.norm(side, axis=2, keepdims=True), 1e-12)
    ts = np.linspace(0, 1, k)
    wv = h["width"][:, None] * ((0.5 + 0.5 * np.sin(np.pi * np.clip(ts * 0.9 + 0.1, 0, 1)) ** 0.8) * np.clip((1 - ts) / 0.22, 0.04, 1) ** 0.7)[None, :] * 0.5  # to a point at the tip: no square ends
    a = pts - side * wv[..., None]
    b_ = pts + side * wv[..., None]
    pos = np.concatenate([a, b_], axis=1).reshape(-1, 3)
    # shading normal: mostly "out of the head", a little of the card's own, so a head of hair shades as a volume
    cn = np.cross(side, tan)
    cn *= np.sign((cn * outv).sum(axis=2, keepdims=True) + 1e-9)
    centre = h["centre"]
    ho = pts - centre
    ho /= np.linalg.norm(ho, axis=2, keepdims=True)
    nrm = ho * 0.7 + cn * 0.3
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
    nrm = np.concatenate([nrm, nrm], axis=1).reshape(-1, 3)
    u0 = h["variant"][:, None] * 0.25 + 0.004
    flip = rng.random(n_l)[:, None] < 0.5
    ua = np.where(flip, u0 + 0.242, u0) + 0 * ts[None, :]
    ub = np.where(flip, u0, u0 + 0.242) + 0 * ts[None, :]
    v = np.broadcast_to(ts[None, :], (n_l, k))
    uv = np.stack([np.concatenate([ua, ub], axis=1), np.concatenate([v, v], axis=1)], -1).reshape(-1, 2)
    uv2 = np.stack([np.repeat(h["layer"], 2 * k), np.repeat(h["grey"], 2 * k)], 1)
    base = (np.arange(n_l) * 2 * k)[:, None]
    i = np.arange(k - 1)[None, :]
    t1 = np.stack([base + i, base + i + 1, base + k + i], -1)
    t2 = np.stack([base + i + 1, base + k + i + 1, base + k + i], -1)
    tris = np.concatenate([t1, t2], axis=1).reshape(-1, 3)
    return pos, nrm, uv, uv2, tris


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
    uv = np.stack([0.752 + (((ang / 6.283 * 23) % 1.0) * 0.24), d / 0.07], 1)
    uv2 = np.stack([-1.0 - np.clip(1 - sm[used] / 0.009, 0, 1), np.clip(0.2 + 0.3 * np.exp(-((np.degrees(np.arctan2(np.abs(p[:, 0]), p[:, 2] - 0.045)) - 70) / 30) ** 2), 0, 1)], 1)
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
        pos, nrm, uv, uv2, tris = cards(h, rng)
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
