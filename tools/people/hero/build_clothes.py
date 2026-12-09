"""Stage 5: clothes. A blouse, slacks and sandals as separate cloth meshes on the crowd's skeleton.

    python3 tools/people/hero/build_clothes.py [character] [--fast]
      -> public/models/hero/<name>_clothes_lod0.glb, _lod1.glb and public/textures/hero/<name>_{blouse,slacks,sandal}_*.webp

How a garment is made (docs/people/notes_clothes.md has the reasoning):
  1. cut it from the base mesh's body-suit helper (which follows every body morph), subdivided twice;
  2. give it a loose rest shape: an envelope that hangs from the widest part above (cloth bridges hollows), with ease;
  3. drape it with the cloth solver over the body in a relaxed pose (arms lowered), slacks first, blouse over them;
  4. bring it back to the bind pose through its own skin weights, so the folds are right when her arms are down;
  5. unwrap in true size (the print never stretches), add hems, collar, placket and buttons, bake occlusion and wear.
"""
import importlib
import os
import sys
import time

import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_body as bb  # noqa: E402
import cloth  # noqa: E402
import glbio  # noqa: E402
import mhlib  # noqa: E402
import native_cloth  # noqa: E402
from cloth import Mesh, Polar  # noqa: E402
import cloth_trim as ct  # noqa: E402
import cloth_paint as cp  # noqa: E402
import cloth_sandal  # noqa: E402

ROOT = bb.ROOT
OUT = bb.OUT
ARM_DOWN = 28.0  # degrees the arms are lowered from the bind pose for the drape


def sm(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Body:
    """The body the clothes are made for: dense surface samples, bone weights, joints, the drape pose."""

    def __init__(self, name):
        self.name = name
        self.b, self.v, self.skel, self.bones, self.Wm, _ = bb.build(name)
        b, v = self.b, self.v
        s = bb.surface(b, v, self.Wm, {}, 2)
        self.P, self.N, self.W = s["pos"], s["nrm"], s["W"]
        self.tris = s["tris"]
        self.col = {n: i for i, n in enumerate(self.bones)}
        self.M = cloth.pose_matrices(self.skel, self.bones, ARM_DOWN)
        self.J = lambda n: b.joint(v, n)

    def w(self, W, *names):
        """Summed weight of the bones whose name contains any of the given parts."""
        idx = [i for i, n in enumerate(self.bones) if any(k in n for k in names)]
        return W[:, idx].sum(axis=1)

    def posed(self):
        """Posed body samples for collision, without forearms and hands (they would dent the cloth at the hips)."""
        W4 = cloth.top4(self.W)
        Pp = cloth.lbs(self.P, W4, self.M)
        Np = mhlib.tri_normals(Pp, self.tris)
        keep = self.w(self.W, "ForeArm", "Hand", "Finger") < 0.5
        return Pp[keep], Np[keep]


def stiff_edges(mesh, rest_P, reach=(2, 3, 5, 8), neck_reach=(2, 3, 5, 8, 13, 21)):
    """Extra constraints along the open edges: a hem is two or three layers of cloth and a neckline has interfacing,
    so neither ripples like a raw edge. Returns (pairs, rest lengths, compliances)."""
    pairs, comp = [], []
    loops = mesh.boundary_loops()
    top = max(range(len(loops)), key=lambda i: rest_P[loops[i]][:, 1].mean())
    for i, l in enumerate(loops):
        n = len(l)
        for k in (neck_reach if i == top else reach):
            if k >= n // 2:
                continue
            pairs.append(np.stack([l, np.roll(l, -k)], 1))
            comp.append(np.full(n, 0.0 if i == top else 2e-6))
    pairs = np.concatenate(pairs).astype(np.int32)
    return pairs, np.linalg.norm(rest_P[pairs[:, 0]] - rest_P[pairs[:, 1]], axis=1), np.concatenate(comp)


def drape(mesh, rest_P, start_P, pinned, sdf, origin, voxel, thick, frames, fast=False, bend=4e-4, gravity=4.0, friction=0.6):
    """Run the cloth to rest. Gravity is gentler than the real thing: with a fixed number of solver passes a heavy
    cloth stretches, and the shape of a hanging fold does not depend on how hard it is pulled."""
    cons, rest, comp = cloth.constraints(mesh, rest_P, bend=bend)
    ec, er, ek = stiff_edges(mesh, rest_P)
    cons, rest, comp = np.concatenate([cons, ec]), np.concatenate([rest, er]), np.concatenate([comp, ek])
    invm = np.ones(len(rest_P), np.float32)
    invm[pinned] = 0
    t0 = time.time()
    x, sp = native_cloth.simulate(start_P, invm, thick, cons, rest, comp, sdf, origin, voxel, frames=frames // (3 if fast else 1), substeps=30, damping=0.03, friction=friction, gravity=gravity)
    # finish without weight so what stretch is left relaxes
    x, sp = native_cloth.simulate(x, invm, thick, cons, rest, comp, sdf, origin, voxel, frames=12, substeps=30, damping=0.001, friction=1.0, gravity=0.0)
    u, _ = mesh.edges()
    strain = np.linalg.norm(x[u[:, 0]] - x[u[:, 1]], axis=1) / np.maximum(np.linalg.norm(rest_P[u[:, 0]] - rest_P[u[:, 1]], axis=1), 1e-9)
    print(f"    draped {len(rest_P):,} points, {len(cons):,} constraints, {time.time() - t0:.0f} s, edge strain mean {strain.mean():.3f} p99 {np.percentile(strain, 99):.3f}")
    return x


def largest_piece(mesh, face_mask):
    """The face mask reduced to its largest connected piece."""
    import scipy.sparse as sp
    from scipy.sparse.csgraph import connected_components

    q = mesh.quads[face_mask]
    n = len(mesh.P)
    a = np.concatenate([q[:, 0], q[:, 1], q[:, 2]])
    c = np.concatenate([q[:, 1], q[:, 2], q[:, 3]])
    _, lab = connected_components(sp.coo_matrix((np.ones(len(a)), (a, c)), shape=(n, n)), directed=False)
    fl = lab[q[:, 0]]
    best = np.bincount(fl).argmax()
    out = np.zeros(len(mesh.quads), bool)
    out[np.nonzero(face_mask)[0][fl == best]] = True
    return out


def project_boundary(mesh, E, cuts):
    """Put the cut edges exactly on their lines. cuts: list of (f(P) -> signed metres, direction(P) -> unit vectors)."""
    bd = mesh.boundary_vertices()
    if len(bd) == 0:
        return E
    F = np.stack([np.abs(f(E[bd])) for f, _ in cuts], 1)
    which = F.argmin(axis=1)
    out = E.copy()
    for k, (f, g) in enumerate(cuts):
        m = bd[(which == k) & (F[:, k] < 0.012)]
        if len(m):
            for _ in range(3):
                out[m] -= g(out[m]) * f(out[m])[:, None]
    return out


# ------------------------------------------------------------------------------------------------ slacks

def make_slacks(body, level=2, fast=False):
    b, v = body.b, body.v
    m = Mesh.from_group(b, v, body.Wm).subdivide(level)
    P, N = m.P, m.normals()
    y = P[:, 1]
    WAIST, HEM_Y = 0.955, 0.094
    E = P.copy()
    side_of = np.where(P[:, 0] > 0, 1, -1)
    t_hem = {}
    tleg = np.zeros(len(P))
    legs = {}
    for S, s, sx in cloth.SIDES:
        H, A = body.J(f"joint-{s}-upper-leg"), body.J(f"joint-{s}-ankle")
        ax = A - H
        L = np.linalg.norm(ax)
        leg_pts = body.P[(body.w(body.W, f"{S}UpLeg", f"{S}Leg") > 0.5) & (body.P[:, 0] * sx > 0)]
        pol = Polar(leg_pts, H, ax, [0, 0, 1], n_ang=64, step=0.008, t_range=(0.0, L))
        legs[s] = pol
        t, th, r = pol.coords(P)
        mine = side_of == sx
        tleg[mine] = t[mine]
        t_hem[s] = (H[1] - HEM_Y) / (H[1] - A[1]) * L
        # a straight leg: from the top of the thigh the tube narrows evenly to a 40 cm hem
        t0 = (H[1] - 0.69) / (H[1] - A[1]) * L
        R0 = float(pol.radius(np.full(64, t0), np.linspace(0, 2 * np.pi, 64, endpoint=False)).mean()) + 0.008
        Rhem = 0.059
        taper = R0 + (Rhem - R0) * np.clip((t - t0) / (t_hem[s] - t0), 0, 1)
        Rb = pol.radius(t, th) + 0.010
        Rt = np.maximum(Rb, taper)
        tube = pol.point(t, th, Rt)
        tube[:, 0] = np.maximum(tube[:, 0] * sx, 0.004) * sx  # the legs do not cross the midline
        k = sm(y, 0.73, 0.64) * mine
        E = E * (1 - k[:, None]) + tube * k[:, None]
    # hips and seat: the body-suit pushed out a little
    hip = sm(y, 0.62, 0.72)
    E += N * (0.007 * hip * sm(y, WAIST + 0.01, WAIST - 0.06) + 0.0015)[:, None]
    fc = P[m.quads].mean(axis=1)
    ftl = tleg[m.quads].mean(axis=1)
    fside = np.where(fc[:, 0] > 0, "l", "r")
    hemt = np.where(fside == "l", t_hem["l"], t_hem["r"])
    farm = body.w(m.W, "Arm", "Hand", "Finger")[m.quads].mean(axis=1)
    keep = (fc[:, 1] < WAIST) & ((fc[:, 1] > 0.70) | (ftl < hemt)) & (fc[:, 1] > 0.05) & (farm < 0.3)
    kept = largest_piece(m, keep)
    g, used = m.keep(kept)
    g.src_vert, g.src_face = used, np.nonzero(kept)[0]
    Eg = E[used]
    tg = tleg[used]
    sg = np.where(Eg[:, 0] > 0, 1.0, -1.0)

    def f_waist(p):
        return WAIST - p[:, 1]

    def f_hem(p):
        return p[:, 1] - HEM_Y

    up = lambda p: np.tile([0, 1.0, 0], (len(p), 1))
    Eg = project_boundary(g, Eg, [(f_waist, lambda p: -up(p)), (f_hem, up)])
    g.P = Eg
    g.rest = Eg.copy()
    # pattern: one panel per leg (with its half of the seat), unwrapped round the leg's axis, seam at the inseam
    fx = Eg[g.quads].mean(axis=1)[:, 0]
    panel = (fx < 0).astype(int)
    ang = np.zeros((2, len(Eg)))
    hgt = np.zeros((2, len(Eg)))
    for k, s in enumerate(("l", "r")):
        t, th, _ = legs[s].coords(Eg)
        lateral = np.arctan2(1.0 if s == "l" else -1.0, 0.0)  # the angle of +x (left) or -x (right) from the front
        ang[k] = cloth.wrap(th * (1 if legs[s].e2[0] > 0 else -1) - lateral)
        hgt[k] = -t
    g.pattern = cloth.Pattern(g, panel, ang, hgt, [0.085, 0.085])
    return g, dict(waist=WAIST, hem=HEM_Y, legs=legs)


def sim_slacks(body, g, sdf, origin, voxel, fast=False):
    E = g.P
    pinned = np.nonzero(E[:, 1] > 0.935)[0]
    x = drape(g, E, E, pinned, sdf, origin, voxel, 0.0035, 150, fast, bend=3e-4)
    return x


# ------------------------------------------------------------------------------------------------ blouse

def make_blouse(body, level=2):
    b, v = body.b, body.v
    m = Mesh.from_group(b, v, body.Wm).subdivide(level)
    P, N = m.P, m.normals()
    x, y, z = P.T
    m.extra = {f"wa_{s}": body.w(m.W, f"{S}Arm", f"{S}ForeArm", f"{S}Hand", f"Bip01_{S[0]}_Finger") for S, s, sx in cloth.SIDES}
    HEM_Y, Y_HANG = 0.775, 1.165
    Z0 = 0.03
    wa = {s: body.w(m.W, f"{S}Arm", f"{S}ForeArm", f"{S}Hand", f"Bip01_{S[0]}_Finger") for S, s, sx in cloth.SIDES}
    arm = np.maximum(wa["l"], wa["r"])
    torso_pts = body.P[(body.w(body.W, "Arm", "Hand", "Finger") < 0.25) & (body.P[:, 1] > 0.6) & (body.P[:, 1] < 1.42)]
    pol = Polar(torso_pts, [0, 0.6, Z0], [0, 1, 0], [0, 0, 1], n_ang=120, step=0.006, t_range=(0.0, 0.82))
    tab = pol.tab.copy()
    k_hang = int((Y_HANG - 0.6) / pol.step)
    # below the bust and shoulder blades the cloth hangs from the widest ring above it, and bridges hollows
    for k in range(k_hang - 1, -1, -1):
        tab[k] = np.maximum(tab[k], tab[k + 1])
    hull = pol.hull_rows(tab)
    t, th, r = pol.coords(P)
    ease = np.interp(y, [HEM_Y, 0.95, Y_HANG, 1.24], [0.038, 0.026, 0.013, 0.006])
    r_env = pol.radius(t, th, hull) + ease
    env = pol.point(t, th, np.maximum(r_env, r))
    kb = sm(y, Y_HANG + 0.07, Y_HANG - 0.01)
    E = P * (1 - kb[:, None]) + env * kb[:, None] + N * (0.002 * (1 - kb))[:, None]
    # sleeves: a tube round the upper arm, wider at the hem
    sleeve = {}
    tarm = np.zeros(len(P))
    for S, s, sx in cloth.SIDES:
        Sh, El = body.J(f"joint-{s}-shoulder"), body.J(f"joint-{s}-elbow")
        ax = El - Sh
        L = np.linalg.norm(ax)
        arm_pts = body.P[(body.w(body.W, f"{S}Arm", f"{S}ForeArm") > 0.6) & (body.P[:, 0] * sx > 0)]
        pa = Polar(arm_pts, Sh, ax, [0, 1, 0], n_ang=48, step=0.008, t_range=(0.0, L))
        ta, tha, ra = pa.coords(P)
        t_hem = 0.60 * L
        rr = pa.radius(np.full(48, 0.3 * L), np.linspace(0, 2 * np.pi, 48, endpoint=False))
        Rs = float(rr.max()) + 0.016 + 0.012 * np.clip(ta / t_hem, 0, 1)
        tube = pa.point(ta, tha, np.maximum(Rs, ra + 0.008))
        k = sm(wa[s], 0.35, 0.8) * sm(ta, 0.0, 0.05)
        E = E * (1 - k[:, None]) + tube * k[:, None]
        mine = wa[s] > 0.02
        tarm[mine] = ta[mine]
        sleeve[s] = dict(pol=pa, t_hem=t_hem, L=L)
    # neckline: a hole round the base of the neck (an ellipse round the neck's own leaning axis), with a short V
    # in front where the top button is left open
    NC = np.array([0, 1.325, 0.030])
    na = np.array([0, np.cos(np.radians(18)), np.sin(np.radians(18))])
    RX, RZ = 0.064, 0.070
    V_Y, V_TAN = 1.225, 0.40

    RY = 0.040

    def f_neck(p):
        d = p - NC
        along = d @ na
        fwd = d @ np.array([0, -na[2], na[1]])
        along = np.minimum(along, 0)  # above its middle the hole is a column: nothing of the garment goes up the neck
        return (np.sqrt((d[:, 0] / RX) ** 2 + (fwd / RZ) ** 2 + (along / RY) ** 2) - 1) * 0.064

    def g_neck(p):
        d = p - NC
        along = d @ na
        fwd = d @ np.array([0, -na[2], na[1]])
        along = np.minimum(along, 0)
        g = np.stack([d[:, 0] / RX ** 2, np.zeros(len(p)), np.zeros(len(p))], 1) + np.outer(fwd / RZ ** 2, [0, -na[2], na[1]]) + np.outer(along / RY ** 2, na)
        return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)

    def f_vee(p):
        f = np.abs(p[:, 0]) - (p[:, 1] - V_Y) * V_TAN
        return np.where((p[:, 2] > 0.04) & (p[:, 1] > V_Y - 0.03), f, 1.0)

    def f_hem(p):
        return p[:, 1] - HEM_Y

    fc = P[m.quads].mean(axis=1)
    farm = arm[m.quads].mean(axis=1)
    ft = tarm[m.quads].mean(axis=1)
    fside = np.where(fc[:, 0] > 0, "l", "r")
    fhem = np.where(fside == "l", sleeve["l"]["t_hem"], sleeve["r"]["t_hem"])
    in_sleeve = farm > 0.5
    keep = np.where(in_sleeve, ft < fhem, (fc[:, 1] > HEM_Y) & (f_neck(fc) > 0) & (f_vee(fc) > 0))
    g, used = m.keep(largest_piece(m, keep))
    Eg = E[used]

    def f_sleeve(p):
        out = np.full(len(p), 1.0)
        for S, s, sx in cloth.SIDES:
            pa = sleeve[s]["pol"]
            ta, _, _ = pa.coords(p)
            mine = (p[:, 0] * sx > 0.10)
            out[mine] = (sleeve[s]["t_hem"] - ta)[mine]
        return out

    def g_sleeve(p):
        gdir = np.zeros_like(p)
        for S, s, sx in cloth.SIDES:
            mine = p[:, 0] * sx > 0
            gdir[mine] = -sleeve[s]["pol"].a
        return gdir

    up = lambda p: np.tile([0, 1.0, 0], (len(p), 1))
    g_vee = lambda p: np.stack([np.sign(p[:, 0]), np.zeros(len(p)), np.zeros(len(p))], 1)
    Eg = project_boundary(g, Eg, [(f_hem, up), (f_neck, g_neck), (f_vee, g_vee), (f_sleeve, g_sleeve)])
    g.P = Eg
    # the skirt of the blouse belongs to the pelvis more than to the thighs, or it would split when she walks
    W = g.W.copy()
    below = sm(Eg[:, 1], 0.90, 0.80)
    legw = body.w(W, "UpLeg", "Leg")
    for i, n in enumerate(body.bones):
        if "UpLeg" in n or n.endswith("Leg"):
            W[:, i] *= 1 - 0.4 * below
    W[:, body.col["Pelvis"]] += 0.4 * below * legw
    g.W = g.smooth(W, 4, 0.5)
    g.W /= g.W.sum(axis=1, keepdims=True)
    g.rest = Eg.copy()
    g.extra.update(rx=Eg[:, 0], ry=Eg[:, 1], rz=Eg[:, 2])
    # pattern: the body of the blouse unwrapped round the trunk with its seam down the centre front (under the
    # placket), and each sleeve round its arm with the seam underneath
    farm_l, farm_r = g.extra["wa_l"][g.quads].mean(axis=1), g.extra["wa_r"][g.quads].mean(axis=1)
    panel = np.where(farm_l > 0.5, 1, np.where(farm_r > 0.5, 2, 0))
    ang = np.zeros((3, len(Eg)))
    hgt = np.zeros((3, len(Eg)))
    _, th, _ = pol.coords(Eg)
    ang[0] = cloth.wrap(th * (1 if pol.e2[0] > 0 else -1) - np.pi)  # 0 at the back, +-pi at the front; + toward her left
    hgt[0] = Eg[:, 1]
    rad = [0.150]
    for k, s in enumerate(("l", "r")):
        pa = sleeve[s]["pol"]
        ta, tha, _ = pa.coords(Eg)
        ang[k + 1] = tha  # 0 on top of the arm, +-pi underneath
        hgt[k + 1] = -ta
        rad.append(0.066)
    g.pattern = cloth.Pattern(g, panel, ang, hgt, rad)
    return g, dict(hem=HEM_Y, sleeve=sleeve, neck=(NC, na, RX, RZ, RY), vee=(V_Y, V_TAN), Z0=Z0, pol=pol, hull=hull, f_vee=f_vee, R0=rad[0], Rs=rad[1])


def sim_blouse(body, g, sdf, origin, voxel, fast=False):
    W4 = cloth.top4(g.W)
    E = g.P
    start = cloth.lbs(E, W4, body.M)
    x = drape(g, E, start, np.zeros(0, int), sdf, origin, voxel, 0.0035, 220, fast, bend=2.5e-4, friction=0.75)
    return cloth.inv_lbs(x, W4, body.M), x, W4


def underwear(body, binfo):
    """What she wears under the blouse, as collision samples only: a smooth cup over the bust, so the blouse drapes
    as it does over a bra and not over bare skin."""
    from scipy import ndimage
    pol = binfo["pol"]
    tab = pol.hull_rows(pol.tab)
    soft = ndimage.gaussian_filter(tab, (0.02 / pol.step, 0.02 / (2 * np.pi * 0.12 / pol.n_ang)), mode=("nearest", "wrap"))
    shell = np.maximum(soft, tab - 0.002) + 0.005
    ts = np.arange(1.02, 1.215, 0.003) - 0.6
    th = (np.arange(240) + 0.5) / 240 * 2 * np.pi
    T, TH = np.meshgrid(ts, th, indexing="ij")
    r = pol.radius(T.ravel(), TH.ravel(), shell)
    front = np.cos(TH.ravel()) > -0.2  # the cup and the band at the sides; the back is left to the body
    fade = sm(T.ravel() + 0.6, 1.02, 1.05) * sm(T.ravel() + 0.6, 1.215, 1.185)
    r = r - 0.006 * (1 - fade)
    p = pol.point(T.ravel(), TH.ravel(), r)[front]
    n = (p - np.stack([np.zeros(len(p)), p[:, 1], np.full(len(p), binfo["Z0"])], 1))
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    return cloth.lbs(p, np.tile(np.eye(len(body.bones))[body.col["Spine1"]], (len(p), 1)), body.M), n


# ------------------------------------------------------------------------------------------------ sewn details

def blouse_details(body, blouse, binfo, r, pm):
    """Hems, placket, V binding, collar and buttons on the draped blouse. r: its render surface; pm: the same
    surface as a quad mesh (for its open edges). Returns (trim surface, buttons surface)."""
    T = cloth.TILE
    trim = ct.Trim()
    R0, Rs = binfo["R0"], binfo["Rs"]
    torso = ct.Surf(r, 0)
    front = ct.Surf(r, 0, period=2 * np.pi * R0, centre=np.pi * R0)
    ct.hem(trim, torso, -np.pi * R0, np.pi * R0, binfo["hem"], +1, 0.020, T)
    for k, s in enumerate(("l", "r")):
        ct.hem(trim, ct.Surf(r, k + 1), -np.pi * Rs, np.pi * Rs, -binfo["sleeve"][s]["t_hem"], +1, 0.020, T)
    V_Y = binfo["vee"][0]
    ct.placket(trim, front, np.pi * R0, V_Y - 0.003, binfo["hem"] + 0.0015, 0.028, T)
    # the neck opening: its edge splits into the two sides of the V and the neckline proper
    loops = pm.boundary_loops()
    loop = max(loops, key=lambda l: pm.P[l][:, 1].mean())
    rest = np.stack([pm.extra["rx"], pm.extra["ry"], pm.extra["rz"]], 1)[loop]
    start = int(np.argmin(pm.P[loop][:, 1]))
    loop = np.roll(loop, -start)
    rest = np.roll(rest, -start, axis=0)
    is_v = np.abs(binfo["f_vee"](rest)) < 0.003
    is_v[0] = True
    neck_idx = np.nonzero(~is_v)[0]
    a, b_ = neck_idx[0], neck_idx[-1]
    shell = ct.Shell(r)
    P = pm.P[loop]
    NC, na = binfo["neck"][0], binfo["neck"][1]
    vc = np.array([0, V_Y + 0.05, P[0, 2] - 0.02])
    ct.binding(trim, P[: a + 1], shell, vc, 0.010, T)
    ct.binding(trim, np.concatenate([P[b_:], P[:1]]), shell, vc, 0.010, T)
    ct.collar(trim, P[a - 1: b_ + 2], shell, NC, na, T)
    # buttons down the placket
    vs = np.arange(V_Y - 0.022, binfo["hem"] + 0.045, -0.078)
    p, n, W = front(np.full(len(vs), np.pi * R0), vs)
    bP, bN, bT, bC, bW = [], [], [], [], []
    k = 0
    for i in range(len(vs)):
        bp, bn, bt, bc = ct.button(p[i] + n[i] * 0.0022, n[i], np.array([0, 1.0, 0]))
        bP.append(bp); bN.append(bn); bT.append(bt + k); bC.append(bc); bW.append(np.tile(W[i], (len(bp), 1)))
        k += len(bp)
    cols = np.array([[0.86, 0.87, 0.90, 1], [0.30, 0.36, 0.56, 1]])
    buttons = dict(pos=np.concatenate(bP), nrm=np.concatenate(bN), tris=np.concatenate(bT), W=np.concatenate(bW), color=cols[np.concatenate(bC)])
    return trim.result(), buttons, len(vs)


def slacks_details(slacks, sinfo, r):
    trim = ct.Trim()
    for k, s in enumerate(("l", "r")):
        pol = sinfo["legs"][s]
        t_hem = (pol.o[1] - sinfo["hem"]) / (pol.o[1] - (pol.o + pol.a)[1])
        ct.hem(trim, ct.Surf(r, k), -np.pi * 0.085, np.pi * 0.085, -t_hem, +1, 0.026, cloth.TILE, band="wide")
    return trim.result()


def trim_textures():
    """cloth_trim_normal.webp and cloth_trim_packed.webp: four bands of stitching, tiling along the seam."""
    W, H = 1024, 128
    spec = {"hem": dict(rows=(0.86,), fold_edge=True), "placket": dict(rows=(0.115, 0.885), fold_edge=False), "edge": dict(rows=(0.45,), fold_edge=True), "wide": dict(rows=(0.90,), fold_edge=True)}
    nrm, pk = [], []
    for i, (name, (v0, v1, width)) in enumerate(ct.BANDS.items()):
        n, mask = cp.stitch_trim(W, H, ct.TRIM_REPEAT * 1000, width * 1000, seed=3 + i, **spec[name])
        nrm.append(n)
        pk.append(np.stack([np.ones_like(mask), np.zeros_like(mask), mask * 0.9], -1))
    out = f"{ROOT}/public/textures/hero"
    cp.save_raw(f"{out}/cloth_trim_normal.webp", np.concatenate(nrm), quality=95)
    cp.save_raw(f"{out}/cloth_trim_packed.webp", np.concatenate(pk), quality=92)


# ------------------------------------------------------------------------------------------------ baked maps

def bake_garment(name, nm, r, occ_V, occ_T, posed, seams, creases=(), res=2048, seed=1, crumple_k=1.0):
    """The garment's own maps in its second UV set: <name>_<nm>_normal.webp (seams, pressed creases, the small
    wrinkles cloth keeps) and _packed.webp (R occlusion in the drape pose, G wear, B unused).
    seams / creases: lists of (panel, u in metres) lines running up the panel."""
    import bake
    import native
    from scipy import ndimage

    s = dict(pos=r["pos"], nrm=r["nrm"], uv=r["uv1"], tris=r["tris"])
    tex = bake.Texels(s, res)
    pn = mhlib.tri_normals(posed, r["tris"])
    ao_v, _, _ = native.occlusion(occ_V, occ_T, posed, pn, rays=96, maxd=0.10, bias=1.5e-3, want_thick=False)
    # the inside of the cloth is lit too (it is thin): do not let self-shadowing from the other face go black
    ao_in, _, _ = native.occlusion(occ_V, occ_T, posed, -pn, rays=32, maxd=0.10, bias=1.5e-3, want_thick=False)
    ao = tex.interp(np.maximum(ao_v, 0.0) * 0.85 + 0.15 * ao_in)
    uvm = tex.interp(r["uvm"])
    panel = np.rint(tex.interp(r["vpanel"].astype(float))).astype(int)
    k = float(np.median(tex.px_per_mm))  # px per mm
    h = np.zeros(len(tex.P), np.float32)  # mm
    wear = np.zeros(len(tex.P), np.float32)
    # the wrinkles cloth keeps from being worn, washed and folded: soft at two scales, plus a few pressed fold lines
    def field(lo_mm, hi_mm, sd):
        return tex.sample(bake.noise2(res, lo_mm * k, hi_mm * k, sd))
    crumple = np.abs(field(9, 40, seed)) - 0.6
    h += crumple_k * (0.10 * crumple + 0.05 * field(4, 12, seed + 1) + 0.025 * (np.abs(field(2, 6, seed + 2)) - 0.6))
    rng = np.random.default_rng(seed)
    v0, v1 = uvm[:, 1].min(), uvm[:, 1].max()
    for _ in range(4):  # folded in a drawer: faint straight lines across
        vv = rng.uniform(v0 + 0.05, v1 - 0.05)
        d = (uvm[:, 1] - vv) * 1000 + 3 * field(30, 120, seed + 7)
        h += -0.07 * np.exp(-(d / 1.3) ** 2) * (0.6 + 0.4 * field(20, 80, seed + 8))
    seam_all = np.zeros(len(h), np.float32)
    for p, u in seams:
        d = np.abs(uvm[:, 0] - u) * 1000
        m = panel == p
        groove = np.exp(-(d / 0.55) ** 2)
        ridge = np.exp(-((d - 1.7) / 1.1) ** 2)
        h += np.where(m, -0.28 * groove + 0.16 * ridge, 0)
        seam_all = np.maximum(seam_all, np.where(m, ridge + groove, 0))
    for p, u in creases:  # a pressed crease that has softened: a low ridge, broken up
        d = np.abs(uvm[:, 0] - u) * 1000
        m = panel == p
        keep = np.clip(0.55 + 0.6 * field(25, 90, seed + 11), 0, 1)
        h += np.where(m, 0.22 * np.exp(-(d / 2.2) ** 2) * keep, 0)
        wear += np.where(m, 0.22 * np.exp(-(d / 1.6) ** 2) * keep, 0)
    # where two panels meet in the atlas there is a seam as well: a darker line of shadow along every island edge
    edge = ndimage.distance_transform_edt(tex.mask)
    edge = tex.sample(edge) / k  # mm from the island edge
    h += -0.20 * np.exp(-(edge / 0.8) ** 2) + 0.10 * np.exp(-((edge - 2.2) / 1.2) ** 2)
    wear += 0.22 * np.clip(seam_all, 0, 1) + 0.10 * np.exp(-((edge - 2.2) / 1.5) ** 2) + 0.05 * crumple_k * np.clip(crumple, 0, 1) + 0.04 * np.clip(field(40, 200, seed + 3), 0, 1)
    ao = ao * (1 - 0.25 * np.exp(-(edge / 0.9) ** 2))
    nrm = bake.normal_map(h * 0.001, tex)
    pk = tex.image(np.stack([np.clip(ao ** 0.9, 0, 1), np.clip(wear, 0, 1), np.zeros_like(ao)], 1))
    out = f"{ROOT}/public/textures/hero/{name}_{nm}"
    cp.save_raw(f"{out}_normal.webp", nrm, quality=92)
    cp.save_raw(f"{out}_packed.webp", pk, quality=90)
    from PIL import Image
    for suffix in ("normal", "packed"):
        Image.open(f"{out}_{suffix}.webp").resize((res // 2, res // 2), Image.LANCZOS).save(f"{out}_{suffix}_1k.webp", quality=90, method=6)
    print(f"  {nm} maps: {res} px, {k:.2f} px/mm, occlusion mean {ao.mean():.2f}")


# ------------------------------------------------------------------------------------------------ what is covered

COVER_MARGIN = 0.022  # metres of body kept inside every opening, so no edge of the cut can be seen


def cover_rule(sinfo, binfo):
    """The openings of the outfit as plain numbers: enough to tell, for any point of the body in its bind pose,
    whether cloth covers it. The same numbers go into the clothes file for the runtime."""
    NC, na, RX, RZ, RY = binfo["neck"]
    return dict(
        margin=COVER_MARGIN, legHem=sinfo["hem"], neck=dict(c=NC.tolist(), a=na.tolist(), rx=RX, rz=RZ, ry=RY), vee=dict(y=binfo["vee"][0], tan=binfo["vee"][1]),
        sleeves={s: dict(o=d["pol"].o.tolist(), a=d["pol"].a.tolist(), t=d["t_hem"]) for s, d in binfo["sleeve"].items()},
    )


def covered_points(P, arm_w, rule):
    """arm_w: (n, 2) weight of the left and right arm chains (upper arm to fingers) at each point."""
    mg = rule["margin"]
    P = np.asarray(P, float)
    x, y, z = P.T
    nk = rule["neck"]
    c, a = np.array(nk["c"]), np.array(nk["a"])
    d = P - c
    rr = np.sqrt((d[:, 0] / (nk["rx"] + mg)) ** 2 + ((d @ np.array([0, -a[2], a[1]])) / (nk["rz"] + mg)) ** 2 + (np.minimum(d @ a, 0) / (nk["ry"] + mg)) ** 2)
    out_neck = rr > 1
    vee = rule["vee"]
    out_vee = ~((z > 0.04) & (y > vee["y"] - 0.03 - mg)) | (np.abs(x) - (y - vee["y"] + mg / vee["tan"]) * vee["tan"] > mg)
    cov = (y > rule["legHem"] + mg) & out_neck & out_vee
    for k, s in enumerate(("l", "r")):
        sl = rule["sleeves"][s]
        t = (P - np.array(sl["o"])) @ np.array(sl["a"])
        is_arm = arm_w[:, k] > 0.5
        cov = np.where(is_arm, t < sl["t"] - mg, cov)
    return cov


def covered_faces(b, v, name="auntie"):
    """Boolean mask over b.faces: faces of the 'body' group that the clothes cover completely (with a margin) and
    can be left out of the body mesh. Neck, the V inside the collar, arms below the sleeve hems, hands, ankles and
    feet stay. Needs the outfit's numbers from a finished build (out/hero/<name>_clothes_rule.json)."""
    import json
    rule = json.load(open(f"{OUT}/{name}_clothes_rule.json"))
    bones, Wm = bb.weights(b)
    arm = np.stack([sum(Wm[:, i] for i, n in enumerate(bones) if n in (f"{S}Arm", f"{S}ForeArm", f"{S}Hand") or n.startswith(f"Bip01_{S[0]}_Finger")) for S in ("Left", "Right")], 1)
    cov = covered_points(v, arm, rule)
    body = np.zeros(len(b.faces), bool)
    body[b.group_faces("body")] = True
    head = np.zeros(len(b.faces), bool)
    for m in bb.head_islands(b).values():
        head |= m
    return body & ~head & cov[b.faces].all(axis=1)


# ------------------------------------------------------------------------------------------------ export

def write_part(gw, root, skin, name, P, N, tris, W, uv=None, uv2=None, material="cloth", color=None):
    ji, jw = bb.top4(W)
    mesh = gw.mesh(name, P, N, tris, uv=uv, uv2=uv2, joints=ji, weights=jw, material=material, color=color)
    gw.node(name, root, mesh=mesh, skin=skin)


def main(name, fast=False):
    t0 = time.time()
    body = Body(name)
    Pp, Np = body.posed()
    lo, hi = Pp.min(0) - 0.08, Pp.max(0) + 0.08
    lo[1] = 0.02
    voxel = 0.004
    sdf, origin = cloth.body_sdf(Pp, Np, lo, hi, voxel)
    print(f"  body: {len(Pp):,} samples, grid {sdf.shape}, {time.time() - t0:.0f} s")
    slacks, sinfo = make_slacks(body)
    xs = sim_slacks(body, slacks, sdf, origin, voxel, fast)
    slacks.P = xs
    ns = slacks.normals()
    sdf2 = cloth.sdf_union(sdf, cloth.body_sdf(xs, ns, lo, hi, voxel)[0])
    blouse, binfo = make_blouse(body)
    up_, un_ = underwear(body, binfo)
    sdf2 = cloth.sdf_union(sdf2, cloth.body_sdf(up_, un_, lo, hi, voxel, band=0.012)[0])
    xb, xb_posed, W4 = sim_blouse(body, blouse, sdf2, origin, voxel, fast)
    blouse.P = xb
    np.savez_compressed(f"{OUT}/{name}_clothes_sim.npz", slacks_P=slacks.P, slacks_q=slacks.quads, slacks_W=slacks.W, blouse_P=blouse.P, blouse_q=blouse.quads, blouse_W=W4, blouse_posed=xb_posed)
    os.makedirs(f"{ROOT}/public/models/hero", exist_ok=True)
    trim_textures()
    soles, straps, buckles = [], [], []
    for S, s_, sx in cloth.SIDES:
        so, st, bk = cloth_sandal.build(body, S, s_, sx)
        soles.append(so)
        straps.append(st)
        if bk is not None:
            buckles.append(bk)

    def join(ps, keys):
        out, k = {}, 0
        tr = []
        for p in ps:
            tr.append(p["tris"] + k)
            k += len(p["pos"])
        for key in keys:
            out[key] = np.concatenate([p[key] for p in ps])
        out["tris"] = np.concatenate(tr)
        return out

    so = join(soles, ("pos", "nrm", "W", "color", "uv0"))
    st = join(straps, ("pos", "nrm", "W", "uv0", "uv1"))
    import json
    rule = cover_rule(sinfo, binfo)
    json.dump(rule, open(f"{OUT}/{name}_clothes_rule.json", "w"))
    layouts, parts, details = {}, {}, {}
    for lod in (0, 1):
        gw = glbio.GlbWriter()
        root, skin = bb.write_skeleton(gw, body.skel, body.bones)
        total = 0
        for nm, g in (("slacks", slacks), ("blouse", blouse)):
            g.pattern.mesh = g  # the draped positions
            if nm == "blouse":
                pat = g.pattern.subdivide(1) if lod == 0 else g.pattern
            else:
                pat = g.pattern if lod == 0 else cloth.coarsen(g.pattern, None, g.src_vert, g.src_face)
            r = pat.render()
            if lod == 0:
                r["uv1"], size, layouts[nm] = cloth.atlas(r)
            else:
                r["uv1"] = cloth.atlas_apply(r, layouts[nm])
            r["uv0"] = np.stack([r["uvm"][:, 0], -r["uvm"][:, 1]], 1) / cloth.TILE
            r["tris"] = mhlib.quads_to_tris(r["quads"])
            write_part(gw, root, skin, f"{name}_{nm}", r["pos"], r["nrm"], r["tris"], r["W"], uv=r["uv0"], uv2=r["uv1"], material=f"hero_{nm}")
            total += len(r["tris"])
            print(f"  lod{lod} {nm}: {len(r['pos']):,} vertices, {len(r['tris']):,} triangles")
            if lod == 0:
                parts[nm] = r
                if nm == "blouse":
                    details[nm] = blouse_details(body, g, binfo, r, pat.mesh)
                else:
                    details[nm] = (slacks_details(g, sinfo, r),)
            tr = details[nm][0]
            if nm == "slacks" and lod == 0:
                # a hem strip moves exactly as the cloth it is sewn to: weights from the nearest point of the
                # garment (the strip's own lookup went wrong at the inseam and the hem tore into teeth at the ankle)
                from scipy.spatial import cKDTree
                tr["W"] = parts[nm]["W"][cKDTree(parts[nm]["pos"]).query(tr["pos"])[1]]
                # and it lies on that cloth: a strip vertex that the pattern lookup put somewhere else (it happens
                # where the strip crosses the inseam) is brought back, and any triangle still stretched is dropped
                dd, ii = cKDTree(parts[nm]["pos"]).query(tr["pos"])
                far = dd > 0.004
                tr["pos"][far] = parts[nm]["pos"][ii[far]] + parts[nm]["nrm"][ii[far]] * 0.0005
                e = tr["pos"][tr["tris"]]
                longest = np.max([np.linalg.norm(e[:, i] - e[:, (i + 1) % 3], axis=1) for i in range(3)], axis=0)
                print(f"  slacks hem strip: {int(far.sum())} stray vertices brought back, {int((longest > 0.02).sum())} stretched triangles dropped")
                tr["tris"] = tr["tris"][longest <= 0.02]
            if nm == "blouse":
                buttons = details[nm][1]
                write_part(gw, root, skin, f"{name}_buttons", buttons["pos"], buttons["nrm"], buttons["tris"], buttons["W"], material="hero_button", color=buttons["color"])
                total += len(buttons["tris"])
            write_part(gw, root, skin, f"{name}_{nm}_trim", tr["pos"], tr["nrm"], tr["tris"], tr["W"], uv=tr["uv0"], uv2=tr["uv1"], material=f"hero_{nm}_trim")
            total += len(tr["tris"])
            if lod == 0:
                print(f"  {nm} trim: {len(tr['tris']):,} triangles" + (f", {details[nm][2]} buttons {len(details[nm][1]['tris']):,} triangles" if nm == "blouse" else ""))
        write_part(gw, root, skin, f"{name}_sandal_sole", so["pos"], so["nrm"], so["tris"], so["W"], uv=so["uv0"], material="hero_sandal_sole", color=so["color"])
        write_part(gw, root, skin, f"{name}_sandal_strap", st["pos"], st["nrm"], st["tris"], st["W"], uv=st["uv0"], uv2=st["uv1"], material="hero_sandal_strap")
        if buckles:
            bk = join(buckles, ("pos", "nrm", "W", "uv0", "color"))
            write_part(gw, root, skin, f"{name}_sandal_buckle", bk["pos"], bk["nrm"], bk["tris"], bk["W"], uv=bk["uv0"], material="hero_sandal_buckle", color=bk["color"])
        total += len(so["tris"]) + len(st["tris"])
        gw.j["nodes"][root]["extras"] = {"cover": rule, "lift": cloth_sandal.SOLE}
        path = f"{ROOT}/public/models/hero/{name}_clothes_lod{lod}.glb"
        gw.save(path)
        print(f"  -> {os.path.relpath(path, ROOT)} {os.path.getsize(path) / 1e6:.2f} MB, {total:,} triangles (sandals {len(so['tris']) + len(st['tris']):,})")
    # baked maps, with occlusion taken in the drape pose (arms down), against the body and every garment
    Pb = cloth.lbs(body.P, cloth.top4(body.W), body.M)
    posed = {k: cloth.lbs(parts[k]["pos"], cloth.top4(parts[k]["W"]), body.M) for k in ("blouse", "slacks")}
    occ_V = np.concatenate([Pb, posed["blouse"], posed["slacks"]])
    occ_T = np.concatenate([body.tris, parts["blouse"]["tris"] + len(Pb), parts["slacks"]["tris"] + len(Pb) + len(posed["blouse"])])
    R0 = binfo["R0"]
    bake_garment(name, "blouse", parts["blouse"], occ_V, occ_T, posed["blouse"], seams=[(0, np.pi * R0 / 2), (0, -np.pi * R0 / 2)], seed=1, crumple_k=0.45)
    bake_garment(name, "slacks", parts["slacks"], occ_V, occ_T, posed["slacks"], seams=[(0, 0.0), (1, 0.0)],
                 creases=[(p, u) for p in (0, 1) for u in (np.pi * 0.085 / 2, -np.pi * 0.085 / 2)], seed=5)
    from PIL import Image
    pr = f"{ROOT}/public/textures/hero/{name}_blouse_print"
    cp.save_rgb(f"{pr}.webp", cp.floral_print(palette=getattr(importlib.import_module(f"characters.{name}"), "BLOUSE_PRINT", None)))
    Image.open(f"{pr}.webp").resize((1024, 1024), Image.LANCZOS).save(f"{pr}_1k.webp", quality=90, method=6)
    for kind, pitch, relief in (("plain", 0.2857, 1.0), ("twill", 0.32, 1.2)):
        w, _ = cp.weave(kind=kind, pitch_mm=pitch, relief=relief)
        cp.save_raw(f"{ROOT}/public/textures/hero/cloth_{kind}.webp", w, lossless=True)
    print(f"  done in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    a = sys.argv[1:]
    main(next((x for x in a if not x.startswith("--")), "auntie"), "--fast" in a)
