"""The things the hero wears and carries that are not cloth: reading glasses on a neck cord (worn and hanging),
the woven striped market bag with its shopping, and a coin purse. All geometry and textures are made here.

    python3 tools/people/hero/build_props.py [character]
        -> public/models/hero/<name>_props_lod0.glb, _lod1.glb     (skinned parts + the free-hanging bag)
        -> public/textures/hero/prop_wear.webp, prop_leaf.webp, prop_news.webp

Parts that follow one bone (glasses on the head, glasses on the chest, purse in the right hand) are written as
skinned meshes in her rest pose with a single weight, cords with blended weights, so the runtime only has to
attach the file to her skeleton. The bag is a plain node ("bag", origin at the grip) that the runtime hangs
from her left hand as a pendulum. Weave, braid and webbing are drawn by the shader (heroProps.ts) from the
mesh's uv, which is in METRES along and across the material."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake  # noqa: E402
import build_body as bb  # noqa: E402
import glbio  # noqa: E402
import landmarks  # noqa: E402
import native  # noqa: E402
import props_geo as G  # noqa: E402

ROOT = bb.ROOT
MM = 0.001


# ------------------------------------------------------------------------------------------ glasses
LENS_A, LENS_B = 0.0245, 0.0128   # half width, half height of a lens (half-eye readers)
LENS_CX, LENS_CY = 0.0335, -0.004  # lens centre in the glasses' frame (origin: middle of the bridge, x to her left, z forward)
R_FRONT, R_BACK, T_CENTRE = 0.105, 0.21, 0.0026  # a plus lens of about +2 dioptres


def lens_outline(th):
    """Radius of the lens shape at angle th (0 = temple side, 90 deg = top) for the LEFT lens: a soft rectangle, flatter on top."""
    c, s = np.cos(th), np.sin(th)
    n = np.where(s > 0, 3.0, 2.5)
    return (np.abs(c / LENS_A) ** n + np.abs(s / LENS_B) ** n) ** (-1.0 / n)


def lens_z(d2, front):
    if front:
        return T_CENTRE / 2 - (R_FRONT - np.sqrt(R_FRONT ** 2 - d2))
    return -T_CENTRE / 2 - (R_BACK - np.sqrt(R_BACK ** 2 - d2))


def edge_point(th, out=0.0, zf=0.5):
    """A point on the rim of the left lens (out: metres outside the edge; zf 0 back .. 1 front of the lens edge)."""
    r = lens_outline(th) + out
    x, y = np.cos(th) * r, np.sin(th) * r
    d2 = x * x + y * y
    z = lens_z(d2, False) * (1 - zf) + lens_z(d2, True) * zf
    return np.stack([LENS_CX + x, LENS_CY + y, z], -1)


def glasses(lod, fit):
    """Parts of the glasses in their own frame. fit: dict(hinge=(x, y, z), ear=(x, y, z)) in the same frame for the left side."""
    seg, rings = (64, 12) if lod == 0 else (28, 5)
    tn = 10 if lod == 0 else 6
    P = {}
    th = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    rr = lens_outline(th)
    f = np.linspace(0, 1, rings + 1)[1:] ** 0.8

    def face(front):
        x = np.concatenate([[0], (f[:, None] * (rr * np.cos(th))[None, :]).ravel()])
        y = np.concatenate([[0], (f[:, None] * (rr * np.sin(th))[None, :]).ravel()])
        z = lens_z(x * x + y * y, front)
        pos = np.stack([LENS_CX + x, LENS_CY + y, z], 1)
        tris = []
        for j in range(seg):
            tris.append([0, 1 + j, 1 + (j + 1) % seg])
        for i in range(rings - 1):
            a = 1 + i * seg + np.arange(seg)
            b = 1 + i * seg + (np.arange(seg) + 1) % seg
            tris += np.stack([a, a + seg, b + seg], 1).tolist() + np.stack([a, b + seg, b], 1).tolist()
        m = G.mesh(pos, np.array(tris), np.stack([x / LENS_A * 0.5 + 0.5, y / LENS_B * 0.5 + 0.5], 1))
        return m if front else G.flip(m)

    edge = np.stack([edge_point(th, 0, 0.0), edge_point(th, 0, 1.0)], 1)  # (seg, 2, 3)
    em = G.grid(edge, np.stack(np.meshgrid(np.linspace(0, 1, seg), [0, 1], indexing="ij"), -1), close_u=True)
    if (em["nrm"][0] @ (em["pos"][0] - [LENS_CX, LENS_CY, 0])) < 0:
        em = G.flip(em)
    P["glasses_lens"] = G.merge([face(True), face(False)])
    P["glasses_lens_edge"] = em
    # top rim: a fine flattened wire from below the temple corner, over the top, down to the nose side
    a0, a1 = np.radians(-28), np.radians(206)
    ta = np.linspace(a0, a1, 60 if lod == 0 else 26)
    rim_path = edge_point(ta, 0.0004, 0.5)
    rim = G.sweep(rim_path, G.circle(0.00058, tn, 0.00085), up=(0, 0, 1), uv_scale=(1, 1))
    # the nylon line that holds the lens from below
    tb = np.linspace(a1, 2 * np.pi + a0, 40 if lod == 0 else 14)
    nylon = G.tube(edge_point(tb, 0.00005, 0.5), 0.00028, 5, up=(0, 0, 1), caps=False)
    P["glasses_nylon"] = nylon
    metal = [rim]
    # bridge: one wire, arched up and a little forward
    b0 = edge_point(np.radians(152), 0.0006, 0.6)
    bpath, _ = G.resample([b0, [b0[0] * 0.5, b0[1] + 0.0022, b0[2] + 0.0012], [0, b0[1] + 0.0030, b0[2] + 0.0016], [-b0[0] * 0.5, b0[1] + 0.0022, b0[2] + 0.0012], b0 * [-1, 1, 1]], 24 if lod == 0 else 10)
    bridge = G.sweep(bpath, G.circle(0.0006, tn, 0.0008), up=(0, 0, 1))
    # pad arm and pad
    pa0 = edge_point(np.radians(196), 0.0004, 0.3)
    pad_c = np.array([0.0092, LENS_CY - 0.0045, -0.0078])
    apath, _ = G.resample([pa0, pa0 + [-0.0015, -0.001, -0.004], pad_c + [0.0018, 0.001, -0.0005], pad_c + [0.0006, 0, 0.0002]], 14 if lod == 0 else 6)
    arm = G.tube(apath, 0.00045, 6, up=(0, 1, 0))
    pad = G.lathe([[np.sin(t) * 1.0, np.cos(t)] for t in np.linspace(0, np.pi, 9 if lod == 0 else 5)], 14 if lod == 0 else 8)
    pad = G.xform(pad, s=[0.0034, 0.0011, 0.0062])
    # the pad faces the side of the nose: its thin axis points in and back
    nrm = np.array([-0.80, 0.10, -0.59])
    nrm /= np.linalg.norm(nrm)
    ax = np.cross([0, 1, 0], nrm)
    R = G.rot(ax, np.arccos(nrm[1])) @ G.rot([0, 1, 0], 0.3)
    pad = G.xform(pad, R, t=pad_c)
    P["glasses_pad"] = pad
    # end piece: the rim's temple corner turns back to the hinge
    hinge = np.asarray(fit["hinge"], float)
    e0 = edge_point(np.radians(24), 0.0005, 0.5)
    epath, _ = G.resample([e0, [hinge[0] - 0.0030, hinge[1], e0[2] + 0.0004], [hinge[0] - 0.0004, hinge[1], hinge[2] + 0.0030], hinge + [0, 0, 0.0008]], 16 if lod == 0 else 7)
    endp = G.sweep(epath, G.circle(0.0007, tn, 0.001), up=(0, 0, 1))
    # hinge: three knuckles on a pin, a slotted screw on top
    kn = []
    hh = 0.0046
    for i in range(3):
        y0 = hinge[1] - hh / 2 + i * hh / 3 + 0.00008
        y1 = hinge[1] - hh / 2 + (i + 1) * hh / 3 - 0.00008
        r = 0.00125
        k = G.lathe([[0.0001, y0], [r * 0.92, y0], [r, y0 + 0.00012], [r, y1 - 0.00012], [r * 0.92, y1], [0.0001, y1]], 12 if lod == 0 else 6)
        kn.append(G.xform(k, t=[hinge[0], 0, hinge[2]]))
    screw = G.lathe([[0.0001, 0.00038], [0.00078, 0.00034], [0.00092, 0.00016], [0.00092, 0], [0.0001, 0]], 12 if lod == 0 else 6)
    screw = G.xform(screw, t=[hinge[0], hinge[1] + hh / 2, hinge[2]])
    slot = G.xform(G.box(0.0015, 0.00012, 0.00028), G.rot([0, 1, 0], 0.6), t=[hinge[0], hinge[1] + hh / 2 + 0.00036, hinge[2]])
    P["glasses_dark"] = slot
    # temple: a wire to the top of the ear, an acetate tip that bends down behind it
    ear = np.asarray(fit["ear"], float)
    tip1 = ear + [-0.0012, -0.012, -0.013]
    tip2 = ear + [-0.0030, -0.028, -0.019]
    wpath, _ = G.resample([hinge + [0.0004, 0, -0.0010], hinge * 0.5 + ear * 0.5 + [0.0006, 0, 0], ear + [0, 0.0012, 0.012]], 20 if lod == 0 else 6)
    wire = G.sweep(wpath, G.circle(0.0005, tn, 0.00075), up=(0, 1, 0))
    tpath, _ = G.resample([ear + [0, 0.0012, 0.020], ear + [0, 0.0016, 0.004], ear + [-0.0004, -0.0015, -0.0065], tip1, tip2], 30 if lod == 0 else 10)
    tt = np.linspace(0, 1, len(tpath))
    sc = np.stack([0.75 + 0.35 * np.sin(np.pi * np.clip(tt * 1.1, 0, 1)), 0.8 + 0.4 * np.sin(np.pi * np.clip(tt * 1.1, 0, 1))], 1)
    sc[-1] *= 0.55
    sc[-2] *= 0.88
    tipm = G.sweep(tpath, G.circle(0.0011, tn, 0.0019), up=(0, 1, 0), scale=sc)
    P["glasses_tip"] = tipm
    # the cord's rubber loop, pushed over the end of the tip
    lpath, _ = G.resample([tpath[-5], tpath[-3], tpath[-1], tpath[-1] + (tpath[-1] - tpath[-3]) * 0.8], 8)
    loop = G.sweep(lpath, G.circle(0.0021, tn, 0.0027), up=(0, 1, 0), scale=np.array([1, 1, 0.95, 0.9, 0.8, 0.6, 0.45, 0.4]))
    P["glasses_rubber"] = loop
    metal += [bridge, arm, endp, wire, screw] + kn
    P["glasses_metal"] = G.merge(metal)
    out = {}
    for k, m in P.items():
        if k in ("glasses_dark",):
            out[k] = G.merge([m, G.mirror_x(m)])
        elif k == "glasses_metal":
            # the bridge is already whole: mirror everything else
            rest = G.merge([rim, arm, endp, wire, screw] + kn)
            out[k] = G.merge([bridge, rest, G.mirror_x(rest)])
        else:
            out[k] = G.merge([m, G.mirror_x(m)])
    cord_end = tpath[-1] + (tpath[-1] - tpath[-3]) * 0.8
    return out, cord_end


class Body:
    """The skin of the rest pose, for putting things against it."""

    def __init__(self, name):
        self.b, self.v, self.skel, self.bones, self.Wm, self.expr = bb.build(name)
        parts, head, body = bb.hero_parts(name, self.b, self.v, self.Wm, {}, 1)
        self.pos = np.concatenate([parts["head"]["pos"], parts["body"]["pos"]]).astype(np.float32)
        self.tris = np.concatenate([parts["head"]["tris"], parts["body"]["tris"] + len(parts["head"]["pos"])]).astype(np.int32)
        self.L = landmarks.find(self.b, self.v)

    def cast(self, o, d, maxd=2.0):
        o = np.atleast_2d(np.asarray(o, np.float32))
        d = np.broadcast_to(np.asarray(d, np.float32), o.shape).copy()
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        t = native.raycast(self.pos, self.tris, o, d, maxd)
        return np.where(t < maxd, t, np.inf)

    def front_z(self, x, y):
        """z of the front surface at (x, y)."""
        o = np.stack([np.atleast_1d(x), np.atleast_1d(y), np.full(np.size(x), 1.0)], 1)
        return 1.0 - self.cast(o, [0, 0, -1])

    def radial(self, p, axis_xz, clear, pull=None):
        """Push points out to at least `clear` from the surface, measured along the horizontal ray from a vertical
        axis. pull (per point, 0..1): how far a point hanging clear of the surface is drawn in to rest on it."""
        p = np.asarray(p, float).copy()
        ax = np.stack([np.full(len(p), axis_xz[0]), p[:, 1], np.full(len(p), axis_xz[1])], 1)
        d = p - ax
        r = np.linalg.norm(d, axis=1)
        d /= np.maximum(r[:, None], 1e-9)
        o = ax + d * 0.6
        t = self.cast(o, -d, 0.6)
        rs = 0.6 - t  # radius of the surface along that ray
        rs = np.where(np.isfinite(rs), rs, 0)
        need = rs + clear
        r2 = np.maximum(r, need)
        if pull is not None:
            r2 = r2 + (need - r2) * np.asarray(pull) * (rs > 0)
        return ax + d * r2[:, None]


def cord_mesh(path, lod, r=0.00105):
    n = max(8, int(len(path)))
    return G.tube(path, r, 8 if lod == 0 else 5, up=(0, 0, 1), caps=True, uv_scale=(1, 1))


def weights_for(n_bones, bones, spec, npts):
    """spec: {bone: (npts,) weight}. Returns (npts, n_bones)."""
    W = np.zeros((npts, n_bones))
    for k, w in spec.items():
        W[:, bones.index(k)] = w
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9)


# ------------------------------------------------------------------------------------------ bag
BAG_W, BAG_D, BAG_H, BAG_DROP = 0.37, 0.13, 0.30, 0.175  # width, depth, height of the body; grip height above the top edge
STRAP_X, STRAP_W = 0.088, 0.021


def bag_section(v, nu):
    """Cross-section at height fraction v: (nu, 2) points (x, z), evenly spaced along a perimeter that never
    changes length (woven plastic does not stretch): the side panels fold in as the mouth closes."""
    c = BAG_D / 2 * (1 - 0.42 * bake.smooth(np.array([v]), 0.35, 1.0)[0])
    fold = np.sqrt(max((BAG_D / 2) ** 2 - c * c, 0))
    w = BAG_W / 2
    poly = np.array([[-w, c], [w, c], [w - fold, 0], [w, -c], [-w, -c], [-w + fold, 0]])
    seg = np.concatenate([poly, poly[:1]])
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(seg, axis=0), axis=1))])
    s = (np.arange(nu) / nu) * L[-1]
    pts = np.stack([np.interp(s, L, seg[:, 0]), np.interp(s, L, seg[:, 1])], 1)
    # round the corners: a circular blur of about a centimetre along the perimeter
    k = max(1, int(round(0.011 / (L[-1] / nu))))
    ker = np.exp(-0.5 * (np.arange(-3 * k, 3 * k + 1) / k) ** 2)
    ker /= ker.sum()
    for a in range(2):
        pts[:, a] = np.convolve(np.concatenate([pts[-3 * k:, a], pts[:, a], pts[:3 * k, a]]), ker, mode="valid")
    return pts, s, L[-1]


def bag_surface(lod):
    nu, nv = (260, 72) if lod == 0 else (96, 26)
    P = np.zeros((nu, nv, 3))
    UV = np.zeros((nu, nv, 2))
    vs = np.linspace(0, 1, nv)
    rng = np.random.default_rng(4)
    for j, v in enumerate(vs):
        pts, s, per = bag_section(v, nu)
        y = v * BAG_H
        # what is inside pushes the lower half out; the mouth is drawn toward the handles and sags between and beside them
        x, z = pts[:, 0], pts[:, 1]
        nrm = np.stack([np.gradient(z), -np.gradient(x)], 1)
        nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
        if (nrm * pts).sum() < 0:
            nrm = -nrm
        bulge = 0.012 * np.sin(np.pi * min(v * 1.25, 1.0)) ** 1.3 * (0.6 + 0.4 * np.cos(x / (BAG_W / 2) * 1.3)) * (np.abs(z) > 0.02)
        bulge = bulge + 0.006 * np.exp(-((x + 0.07) / 0.07) ** 2 - ((v - 0.55) / 0.25) ** 2) * (z > 0)  # the parcel's corner
        px = x + nrm[:, 0] * bulge
        pz = z + nrm[:, 1] * bulge
        lift = 0.010 * (np.exp(-((np.abs(x) - STRAP_X) / 0.035) ** 2) - 0.75) * (np.abs(z) > 0.015) - 0.020 * (np.abs(z) < 0.02)
        py = y + lift * v ** 2.5 - 0.004 * np.cos(x / (BAG_W / 2) * 1.5) * (1 - v) ** 3
        P[:, j] = np.stack([px, py, pz], 1)
        UV[:, j] = np.stack([s, np.full(nu, y)], 1)
    # creases and dents: the plastic keeps every fold it has ever had
    flat = P.reshape(-1, 3)
    n0 = G.normals(flat, G.grid(P, close_u=True)["tris"])
    d = bake.noise3(flat, 70, 31, 3) * 0.0035 + bake.noise3(flat * [1, 0.35, 1], 22, 32, 2) * 0.0012
    top = np.repeat(vs[None, :], nu, 0).reshape(-1)
    d *= 0.5 + 0.8 * top
    P = (flat + n0 * d[:, None]).reshape(nu, nv, 3)
    # uv seam: repeat the first column at u = perimeter
    P2 = np.concatenate([P, P[:1]], 0)
    UV2 = np.concatenate([UV, UV[:1] + [per, 0]], 0)
    body = G.grid(P2, UV2)
    n = body["nrm"].reshape(nu + 1, nv, 3)
    avg = n[0] + n[-1]
    avg /= np.linalg.norm(avg, axis=1, keepdims=True)
    n[0] = n[-1] = avg
    cen = flat.mean(axis=0)
    if ((body["pos"] - cen) * body["nrm"]).sum() < 0:
        body = G.flip(body)
    # bottom: the base sags a little between its edges
    nb = 7 if lod == 0 else 4
    ring = P2[:, 0]
    core = ring.copy()
    core[:, 0] = np.clip(core[:, 0], -(BAG_W - BAG_D) / 2 * 0.9, (BAG_W - BAG_D) / 2 * 0.9)
    core[:, 2] = 0
    B = np.zeros((nu + 1, nb, 3))
    BU = np.zeros((nu + 1, nb, 2))
    for i in range(nb):
        t = i / (nb - 1)
        B[:, i] = ring * (1 - t) + core * t
        B[:, i, 1] = ring[:, 1] - 0.007 * np.sin(t * np.pi / 2)
        BU[:, i] = UV2[:, 0] + [0, -t * BAG_D / 2]
    bot = G.grid(B, BU)
    if bot["nrm"][:, 1].mean() > 0:
        bot = G.flip(bot)
    return G.merge([body, bot]), P2, UV2, per


def strap(P2, UV2, side, lod):
    """One handle: webbing sewn to a face of the bag (side +1 front, -1 back), up to the grip and down again."""
    nu, nv = P2.shape[:2]
    # the face's surface under each foot of the strap
    def on_panel(x, yf):
        col = P2[:, int(round(yf * (nv - 1)))]
        m = (col[:, 2] * side > 0.012)
        i = np.nonzero(m)[0][np.abs(col[m, 0] - x).argmin()]
        return col[i], i
    top_y = BAG_H
    G_y = BAG_H + BAG_DROP
    pts, tw = [], []
    for sx in (-1, 1):
        leg = []
        for yf in (0.74, 0.82, 0.90, 0.97, 1.0):
            p, _ = on_panel(sx * STRAP_X, yf)
            leg.append(p + [0, 0, side * 0.0016])
        t0 = leg[-1]
        leg += [t0 + [sx * -0.006, 0.045, -side * 0.012], [sx * 0.060, G_y - 0.060, side * 0.012], [sx * 0.036, G_y - 0.018, side * 0.0055], [sx * 0.020, G_y - 0.0025 - (0.0016 if side < 0 else 0), side * 0.003]]
        twl = [0, 0, 0, 0, 0, 0.08, 0.3, 0.95, np.pi / 2]
        if sx > 0:
            leg, twl = leg[::-1], twl[::-1]
        pts += leg
        tw += [t * (-sx) * side for t in twl]
    n = 150 if lod == 0 else 48
    path, length = G.resample(np.array(pts, float), n)
    # twist resampled along the same parameter
    raw = np.array(pts, float)
    sraw = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(raw, axis=0), axis=1))])
    spath = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    twp = np.interp(spath / spath[-1], sraw / sraw[-1], tw)
    hw, ht = STRAP_W / 2, 0.0007
    prof = np.array([[-hw, -ht * 0.6], [-hw * 0.96, -ht], [hw * 0.96, -ht], [hw, -ht * 0.6], [hw, ht * 0.6], [hw * 0.96, ht], [-hw * 0.96, ht], [-hw, ht * 0.6]])
    m = G.sweep(path, prof, up=(0, 0, side), twist=twp, caps=True)
    # uv: metres along, metres across (the sweep gives the profile's perimeter: fold it so both faces read 0..width)
    k = len(prof) + 1
    across = np.array([0, 0.0008, STRAP_W - 0.0008, STRAP_W, STRAP_W, STRAP_W - 0.0008, 0.0008, 0, 0])
    m["uv"][: n * k, 1] = np.tile(across, n)
    # box stitches at both feet: a rectangle with a cross, in thread
    st = []
    T, S, N = G.frames(path, (0, 0, side))
    dash = G.box(0.0024, 0.00045, 0.0005)
    for foot in (0, 1):
        # the stitched length is the part of the path lying on the panel
        ids = np.nonzero((path[:, 1] < top_y - 0.004) & ((path[:, 0] < 0) if foot == 0 else (path[:, 0] > 0)))[0]
        if len(ids) < 4:
            continue
        a, b = ids.min(), ids.max()
        y0, y1 = path[a], path[b]
        if y0[1] > y1[1]:
            y0, y1 = y1, y0
        Lz = np.linalg.norm(y1 - y0) - 0.006
        along = (y1 - y0) / np.linalg.norm(y1 - y0)
        acr = np.cross(along, [0, 0, side])
        acr /= np.linalg.norm(acr)
        base = y0 + along * 0.003 + np.array([0, 0, side * (ht + 0.0002)])
        w2 = hw - 0.0022
        lines = [((-w2, 0), (w2, 0)), ((-w2, Lz), (w2, Lz)), ((-w2, 0), (-w2, Lz)), ((w2, 0), (w2, Lz)), ((-w2, 0), (w2, Lz)), ((w2, 0), (-w2, Lz))]
        step = 0.0034 if lod == 0 else 0.007
        for (ax0, ay0), (ax1, ay1) in lines:
            ln = np.hypot(ax1 - ax0, ay1 - ay0)
            for q in np.arange(step / 2, ln, step):
                u = q / ln
                pa = base + acr * (ax0 + (ax1 - ax0) * u) + along * (ay0 + (ay1 - ay0) * u)
                dirv = acr * (ax1 - ax0) + along * (ay1 - ay0)
                dirv /= np.linalg.norm(dirv)
                R = np.stack([dirv, np.array([0, 0, side * 1.0]), np.cross(dirv, [0, 0, side])], 1)
                st.append(G.xform(dash, R, t=pa))
    return m, (G.merge(st) if st else None)


def leaf(length, width, bend, cup, seed, lod):
    """A leaf blade: lattice along the midrib, drooping and cupped. uv 0..1 (u across, v along) for the leaf texture."""
    nl, nw = (14, 7) if lod == 0 else (6, 3)
    rng = np.random.default_rng(seed)
    t = np.linspace(0, 1, nl)
    s = np.linspace(-1, 1, nw)
    ang = np.cumsum(np.full(nl, bend / nl))
    mid = np.stack([np.zeros(nl), np.cumsum(np.cos(ang)) * length / nl, np.cumsum(np.sin(ang)) * length / nl], 1)
    P = np.zeros((nw, nl, 3))
    ruff = rng.normal(0, 1, (nw, nl))
    for i, sv in enumerate(s):
        P[i] = mid + np.stack([np.full(nl, sv * width / 2), np.zeros(nl), np.zeros(nl)], 1)
        up = np.stack([np.zeros(nl), -np.sin(ang), np.cos(ang)], 1)
        P[i] += up * (cup * sv * sv * width / 2 + 0.004 * ruff[i] * abs(sv) * np.sin(np.pi * t) * 1.0)[:, None]
    uv = np.stack(np.meshgrid((s + 1) / 2, t, indexing="ij"), -1)
    return G.grid(P, uv)


def bag_contents(lod):
    rng = np.random.default_rng(9)
    H = BAG_H
    out = {}
    # the dark hollow between things
    g = np.linspace(-1, 1, 9)
    X, Z = np.meshgrid(g * (BAG_W / 2 - 0.02), g * 0.036, indexing="ij")
    Pf = np.stack([X, np.full_like(X, H - 0.085) + 0.01 * np.sin(X * 30), Z], -1)
    fill = G.grid(Pf, np.stack([X, Z], -1))
    if fill["nrm"][:, 1].mean() < 0:
        fill = G.flip(fill)
    out["bag_fill"] = fill
    # a parcel wrapped in newspaper
    pb = G.rounded_box(0.165, 0.085, 0.060, 0.016, 5 if lod == 0 else 2)
    pb["pos"] += pb["nrm"] * (bake.noise3(pb["pos"], 30, 5, 3) * 0.004)[:, None]
    pb["uv"] = np.stack([pb["pos"][:, 0] / 0.13 + 0.5 + pb["pos"][:, 2] * 3.0, pb["pos"][:, 1] / 0.13 + 0.5 + pb["pos"][:, 2] * 2.0], 1)
    pb["nrm"] = G.normals(pb["pos"], pb["tris"])
    out["bag_parcel"] = G.xform(pb, G.rot([0, 0, 1], 0.16) @ G.rot([0, 1, 0], 0.08), t=[-0.075, H - 0.030, 0.002])
    # the knot of a pink plastic carrier bag
    kb = G.lathe([[np.sin(t) * (1 + 0.0 * t), np.cos(t)] for t in np.linspace(0.02, np.pi - 0.02, 12 if lod == 0 else 6)], 18 if lod == 0 else 9)
    kb = G.xform(kb, s=[0.036, 0.028, 0.030])
    kb["pos"] += kb["nrm"] * (bake.noise3(kb["pos"], 9, 7, 3) * 0.0045)[:, None]
    parts = [G.xform(kb, t=[0.030, H - 0.012, 0.0])]
    for sg in (-1, 1):
        ear_path, _ = G.resample([[0.030, H + 0.008, 0], [0.030 + sg * 0.012, H + 0.030, 0.004 * sg], [0.030 + sg * 0.030, H + 0.046, 0.010 * sg], [0.030 + sg * 0.042, H + 0.040, 0.014 * sg]], 10 if lod == 0 else 5)
        e = G.sweep(ear_path, G.circle(0.006, 8 if lod == 0 else 5, 0.0025), up=(0, 0, 1), scale=np.linspace(0.8, 1.6, len(ear_path)) * np.array([1.0] * (len(ear_path) - 1) + [0.4]))
        e["pos"] += e["nrm"] * (bake.noise3(e["pos"], 6, 8, 2) * 0.0015)[:, None]
        parts.append(e)
    pk = G.merge(parts)
    pk["nrm"] = G.normals(pk["pos"], pk["tris"])
    out["bag_pink"] = pk
    # kai lan: a bunch of stalks with leaves over the rim at one end
    stems, leaves = [], []
    for i in range(7 if lod == 0 else 5):
        base = np.array([0.105 + rng.uniform(-0.03, 0.04), H - 0.16, rng.uniform(-0.02, 0.02)])
        lean = np.array([rng.uniform(-0.05, 0.09), 0, rng.uniform(-0.05, 0.05)])
        top = base + [0, 0.17 + rng.uniform(0, 0.05), 0] + lean
        sp, _ = G.resample([base, base * 0.5 + top * 0.5 + [0, 0, rng.uniform(-0.01, 0.01)], top], 8 if lod == 0 else 4)
        stems.append(G.tube(sp, 0.0048, 7 if lod == 0 else 5, scale=np.linspace(1.0, 0.55, len(sp)), caps=True, uv_scale=(1, 1)))
        for k in range(3 if lod == 0 else 2):
            Lf = rng.uniform(0.11, 0.17)
            lf = leaf(Lf, Lf * rng.uniform(0.42, 0.55), rng.uniform(0.5, 1.5), rng.uniform(-0.25, 0.25), int(rng.integers(1e6)), lod)
            yaw = rng.uniform(0, 2 * np.pi)
            R = G.rot([0, 1, 0], yaw) @ G.rot([1, 0, 0], rng.uniform(-0.2, 0.35)) @ G.rot([0, 1, 0], rng.uniform(-0.6, 0.6))
            at = sp[-1 - k] + [0, -0.01 * k, 0]
            leaves.append(G.xform(lf, R, t=at))
    out["bag_stems"] = G.merge(stems)
    out["bag_leaves"] = G.merge(leaves)
    # spring onions at the other end: hollow leaves that taper to a point, a few nodding over
    on = []
    for i in range(9 if lod == 0 else 5):
        base = np.array([-0.150 + rng.uniform(-0.012, 0.03), H - 0.20, rng.uniform(-0.02, 0.02)])
        lean = np.array([rng.uniform(-0.05, 0.015), 0, rng.uniform(-0.035, 0.035)])
        hgt = 0.31 + rng.uniform(0, 0.09)
        nod = rng.uniform(0.0, 1.0) ** 2 * 0.06
        ctrl = [base]
        for q in (0.3, 0.6, 0.8, 0.93, 1.0):
            ctrl.append(base + [0, hgt * q - nod * max(q - 0.7, 0) ** 2 * 22, 0] + lean * q ** 1.6 * (1 + 3 * nod * q ** 3))
        sp, ln = G.resample(ctrl, 22 if lod == 0 else 7)
        t = np.linspace(0, 1, len(sp))
        m = G.tube(sp, 0.0030, 7 if lod == 0 else 4, ry=0.0022, scale=(1.0 - 0.9 * t ** 2.6) * (0.8 + 0.4 * rng.random()), caps=True)
        m["uv"][:, 0] = np.clip(m["uv"][:, 0] / ln, 0, 1)  # 0 at the root .. 1 at the tip
        on.append(m)
    out["bag_onion"] = G.merge(on)
    return out


def bag(lod):
    body, P2, UV2, per = bag_surface(lod)
    parts = {"bag_body": body}
    hs, st = [], []
    for side in (1, -1):
        m, s = strap(P2, UV2, side, lod)
        hs.append(m)
        if s is not None:
            st.append(s)
    parts["bag_strap"] = G.merge(hs)
    if st:
        parts["bag_stitch"] = G.merge(st)
    # the bound top edge: a tape folded over the rim
    rim = P2[:, -1]
    n = G.normals(P2.reshape(-1, 3), G.grid(P2)["tris"]).reshape(P2.shape)[:, -1]
    path = rim[:-1] + [0, -0.0035, 0]
    step = 1 if lod == 0 else 2
    path = np.concatenate([path[::step], path[:1]])
    tape = G.sweep(path, G.circle(0.0016, 8 if lod == 0 else 5, 0.0062), up=(0, 1, 0), caps=False)
    tape["uv"] = tape["uv"]
    parts["bag_binding"] = tape
    parts.update(bag_contents(lod))
    # origin at the grip
    g = np.array([0, BAG_H + BAG_DROP, 0])
    return {k: G.xform(m, t=-g) for k, m in parts.items()}


# ------------------------------------------------------------------------------------------ purse
PURSE_W, PURSE_H, PURSE_T = 0.108, 0.072, 0.021


def purse(lod):
    """A zipped pouch in its own frame: x along the zip, y up, z through. Origin at the centre."""
    nx, ny = (40, 26) if lod == 0 else (14, 9)
    out = {}
    gx = np.linspace(-1, 1, nx)
    gy = np.linspace(-1, 1, ny)
    X, Y = np.meshgrid(gx, gy, indexing="ij")
    rx = 1 - 0.0 * X
    # a pillow: full in the middle, pinched to a seam round three sides and to the zip along the top
    prof = (1 - np.abs(X) ** 3.2) ** 0.55 * (1 - np.clip(-Y, 0, 1) ** 3.2) ** 0.55 * (1 - np.clip(Y, 0, 1) ** 2.2) ** 0.7
    # rounded lower corners
    cr = np.clip((np.abs(X) - 0.72) / 0.28, 0, 1) ** 2 + np.clip((-Y - 0.60) / 0.40, 0, 1) ** 2
    shrink = np.where(cr > 1, 1 / np.sqrt(np.maximum(cr, 1e-9)), 1.0)
    faces = []
    for sg in (1, -1):
        Px = X * PURSE_W / 2 * np.where((np.abs(X) > 0.72) & (Y < -0.6), 0.72 + (np.abs(X) - 0.72) * shrink, np.abs(X)) / np.maximum(np.abs(X), 1e-9)
        Py = Y * PURSE_H / 2 * np.where((np.abs(X) > 0.72) & (Y < -0.6), (0.60 + (-Y - 0.60) * shrink) / np.maximum(-Y, 1e-9), 1.0)
        Pz = sg * (PURSE_T / 2 * prof + 0.0006)
        P = np.stack([Px, Py, Pz], -1)
        flat = P.reshape(-1, 3)
        dz = bake.noise3(flat + [0, 0, sg], 18, 77, 3) * 0.0012 * prof.reshape(-1)
        P = (flat + np.array([0, 0, sg])[None, :] * dz[:, None]).reshape(nx, ny, 3)
        m = G.grid(P, np.stack([Px + (0.2 if sg < 0 else 0), Py], -1))
        if m["nrm"][:, 2].mean() * sg < 0:
            m = G.flip(m)
        faces.append(m)
    out["purse_body"] = G.merge(faces)
    # zip: tape, teeth, slider, pull
    y = PURSE_H / 2
    tape = G.xform(G.box(PURSE_W * 0.97, 0.0016, 0.0085), t=[0, y + 0.0002, 0])
    tape["uv"] = np.stack([tape["pos"][:, 0], tape["pos"][:, 2]], 1)
    out["purse_tape"] = tape
    teeth = []
    pitch = 0.0016 if lod == 0 else 0.004
    tooth = G.box(pitch * 0.55, 0.0011, 0.0024)
    for i, x in enumerate(np.arange(-PURSE_W * 0.45, PURSE_W * 0.40, pitch)):
        teeth.append(G.xform(tooth, t=[x, y + 0.0013, 0.0005 * (1 if i % 2 else -1)]))
    stop = G.xform(G.box(0.003, 0.0016, 0.0042), t=[-PURSE_W * 0.46, y + 0.0014, 0])
    sx = PURSE_W * 0.385
    slider = G.xform(G.rounded_box(0.0072, 0.0034, 0.0064, 0.0011, 3 if lod == 0 else 1), t=[sx, y + 0.0022, 0])
    bail = G.tube(G.resample([[sx - 0.002, y + 0.0036, 0], [sx, y + 0.0056, 0], [sx + 0.002, y + 0.0036, 0]], 7)[0], 0.0005, 6, up=(0, 0, 1))
    # the pull tab hangs down the front face
    tab_path, _ = G.resample([[sx, y + 0.0050, 0.0006], [sx + 0.001, y + 0.0030, 0.0055], [sx + 0.002, y - 0.006, 0.0085], [sx + 0.003, y - 0.016, 0.0098]], 10 if lod == 0 else 5)
    tab = G.sweep(tab_path, np.array([[-0.0026, -0.0005], [0.0026, -0.0005], [0.0026, 0.0005], [-0.0026, 0.0005]]), up=(0, 0, 1), scale=np.linspace(0.75, 1.0, len(tab_path)))
    out["purse_metal"] = G.merge(teeth + [stop, slider, bail, tab])
    return out


# ------------------------------------------------------------------------------------------ textures
def textures():
    from PIL import Image
    from scipy import ndimage

    out = f"{ROOT}/public/textures/hero"
    os.makedirs(out, exist_ok=True)
    # wear: R, G the slope of old creases (a tiling normal's xy), B scuffs and dirt
    n = 1024
    h = bake.noise2(n, 90, 500, 1, 1.6) * 1.0
    ridg = np.abs(bake.noise2(n, 60, 300, 2, 1.2))
    h = h * 0.5 - np.exp(-(ridg / 0.12) ** 2) * 1.6 + bake.noise2(n, 6, 30, 3) * 0.05
    hx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 2.2
    hy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 2.2
    sc = np.clip(bake.noise2(n, 4, 40, 4) * 0.35 + bake.noise2(n, 60, 400, 5) * 0.55 + 0.25, 0, 1)
    im = np.stack([np.clip(hx * 0.5 + 0.5, 0, 1), np.clip(hy * 0.5 + 0.5, 0, 1), sc], -1)
    Image.fromarray((im * 255 + 0.5).astype(np.uint8)).save(f"{out}/prop_wear.webp", quality=90, method=6)
    # leaf: colour with a soft-toothed outline in alpha, a pale midrib and side veins
    w, hgt = 256, 512
    gx = (np.arange(w) + 0.5) / w * 2 - 1
    gy = (np.arange(hgt) + 0.5) / hgt
    X, Y = np.meshgrid(gx, gy)
    half = 0.94 * np.sin(np.pi * np.clip(Y, 0, 1) ** 0.62) ** 0.75 * (1 + 0.035 * np.sin(Y * 70) + 0.02 * bake.noise2(512, 20, 80, 9)[:hgt, :w])
    half = np.where(Y < 0.07, 0.10 + half * 0.4, half)  # the stalk end
    alpha = np.clip((half - np.abs(X)) * 40, 0, 1)
    base = np.array([0.030, 0.105, 0.040])
    col = np.broadcast_to(base, (hgt, w, 3)).copy()
    col *= (1 + 0.22 * bake.noise2(512, 12, 120, 10)[:hgt, :w] * 0.6)[..., None]
    vein = np.exp(-(X / 0.035) ** 2) * (1.2 - Y * 0.7)
    for k in range(9):
        y0 = 0.10 + k * 0.095
        d = (Y - y0) - np.abs(X) * 0.62
        vein = np.maximum(vein, np.exp(-(d / 0.007) ** 2) * (np.abs(X) < half * 0.92) * (0.75 - 0.4 * np.abs(X)))
    col = col * (1 - vein[..., None] * 0.2) + np.array([0.30, 0.42, 0.22]) * vein[..., None] * 0.5
    col *= (1 - 0.35 * np.clip(1 - (half - np.abs(X)) * 6, 0, 1) * 0.4)[..., None]
    rgba = np.concatenate([np.clip(col, 0, 1) ** (1 / 2.2), alpha[..., None]], -1)
    Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), "RGBA").save(f"{out}/prop_leaf.webp", quality=92, method=6, exact=True)
    # newsprint: columns of grey "type", a headline, a picture block, folds. No real text.
    n = 512
    rng = np.random.default_rng(3)
    paper = np.full((n, n), 0.70) + bake.noise2(n, 3, 30, 11) * 0.02 + bake.noise2(n, 80, 400, 12) * 0.03
    ink = np.zeros((n, n))
    colw = n // 5
    for c in range(5):
        x0 = c * colw + 6
        yy = 10
        while yy < n - 8:
            if rng.random() < 0.012:
                hh = min(int(rng.integers(40, 90)), n - 8 - yy)
                ink[yy:yy + hh, x0:x0 + colw - 12] = np.maximum(ink[yy:yy + hh, x0:x0 + colw - 12], 0.35 + 0.3 * ndimage.gaussian_filter(rng.random((hh, colw - 12)), 5))
                yy += hh + 8
                continue
            big = rng.random() < 0.05
            lh = 7 if big else 3
            x = x0
            while x < x0 + colw - 14:
                wl = int(rng.integers(3, 11)) * (2 if big else 1)
                ink[yy:yy + lh - 1, x:min(x + wl, x0 + colw - 12)] = 0.85 if big else 0.7
                x += wl + (4 if big else 2)
            yy += lh + (5 if big else 2)
    ink = ndimage.gaussian_filter(ink, 0.6)
    g = np.clip(paper * (1 - ink * 0.85), 0, 1)
    rgb = np.stack([g, g * 0.985, g * 0.94], -1)
    Image.fromarray((np.clip(rgb, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)).save(f"{out}/prop_news.webp", quality=88, method=6)
    for f in ("prop_wear", "prop_leaf", "prop_news"):
        print(f"  {f}.webp {os.path.getsize(f'{out}/{f}.webp') / 1e3:.0f} kB")


# ------------------------------------------------------------------------------------------ assembly
def build(name="auntie"):
    body = Body(name)
    L, skel, bones = body.L, body.skel, body.bones
    nb = len(bones)
    # --- where the glasses sit when worn: low on the nose, tilted so the temples reach the tops of the ears
    b, v = body.b, body.v
    from PIL import Image
    import mhlib
    msk = np.asarray(Image.open(f"{mhlib.MH}/textures/mpfb_ears.jpg").convert("L"), np.float32) / 255
    bf = b.group_faces("body")
    vuv = np.zeros((b.n, 2))
    vuv[b.faces[bf].ravel()] = b.vt[b.fuv[bf].ravel()]
    ear_v = v[(msk[np.clip(((1 - vuv[:, 1]) * 2048).astype(int), 0, 2047), np.clip((vuv[:, 0] * 2048).astype(int), 0, 2047)] > 0.5) & (v[:, 0] > 0.02)]
    top = ear_v[ear_v[:, 1] > ear_v[:, 1].max() - 0.005]
    ear_top = np.array([top[:, 0].min() + 0.0005, ear_v[:, 1].max() - 0.0015, top[:, 2].mean() + 0.004])
    # the root of the ear's top, against the skull: cast in from the side just above the ear
    xs = 0.3 - body.cast([[0.3, ear_top[1] + 0.004, ear_top[2]]], [-1, 0, 0])[0]
    ear_w = np.array([xs + 0.0016, ear_top[1] + 0.0025, ear_top[2]])
    ny = L["nasion"][1] - 0.0165
    nz = body.front_z([0.0], [ny])[0]
    O = np.array([0.0, ny, nz + 0.0052])
    hinge_g = np.array([LENS_CX + LENS_A + 0.0052, LENS_CY + 0.0085, -0.0048])
    # tilt about x so that the straight temple, from the hinge, passes over the ear
    for _ in range(8):
        d = ear_w - O
        # solve tilt t: R(t) @ (hinge_g + s * [0,0,-1]) hits the ear's y at the ear's z
        best = None
        for t in np.linspace(0, 0.5, 501):
            R = G.rot([1, 0, 0], t)
            h = R @ hinge_g
            dirv = R @ np.array([0, 0, -1.0])
            s = (d[2] - h[2]) / dirv[2]
            err = abs(h[1] + dirv[1] * s - d[1])
            if best is None or err < best[0]:
                best = (err, t)
        tilt = best[1]
        break
    Rw = G.rot([1, 0, 0], tilt)
    Mw = np.eye(4)
    Mw[:3, :3] = Rw
    Mw[:3, 3] = O
    ear_g = np.linalg.inv(Mw) @ np.append(ear_w, 1)
    print(f"  glasses: bridge at {np.round(O, 4)}, tilt {np.degrees(tilt):.1f} deg, ear rest {np.round(ear_w, 4)} -> frame {np.round(ear_g[:3], 4)}")
    # --- hanging: on the chest, front bar low, temples up toward the neck
    hang_y = skel["Spine2"][1][1, 3] - 0.070
    cz = body.front_z(np.array([0.0, 0.03, -0.03]), np.full(3, hang_y)).max()
    hang_t = np.radians(68)
    Rh = G.rot([1, 0, 0], hang_t)
    Mh = np.eye(4)
    Mh[:3, :3] = Rh
    out = {}
    for lod in (0, 1):
        gl, cord_end = glasses(lod, dict(hinge=hinge_g, ear=ear_g[:3]))
        g = glbio.GlbWriter()
        root, skin = bb.write_skeleton(g, skel, bones)
        tris_total = {}

        def add_skinned(nm, m, W, mat):
            ji, jw = bb.top4(W)
            mi = g.mesh(nm, m["pos"], m["nrm"], m["tris"], uv=m["uv"], joints=ji, weights=jw, material=mat)
            g.node(nm, root, mesh=mi, skin=skin)
            tris_total[nm] = len(m["tris"])

        def one(bone, n):
            return weights_for(nb, bones, {bone: np.ones(n)}, n)

        # worn
        for k, m in gl.items():
            mw = G.xform(m, Mw)
            add_skinned(f"worn_{k}", mw, one("Head", len(mw["pos"])), k)
        # hanging: lowest point of the tilted frame clears the blouse by 12 mm
        probe = G.xform(G.merge(list(gl.values())), Mh)
        Mh2 = Mh.copy()
        Mh2[:3, 3] = [0, hang_y - probe["pos"][:, 1].min() - 0.03, 0]
        pr = G.xform(G.merge(list(gl.values())), Mh2)
        # push forward until every vertex is 12 mm clear of the chest
        zs = body.front_z(pr["pos"][::7, 0], pr["pos"][::7, 1])
        zs = np.where(np.isfinite(zs), zs, -1)
        Mh2[2, 3] = float((zs + 0.012 - pr["pos"][::7, 2]).max())
        for k, m in gl.items():
            mh = G.xform(m, Mh2)
            add_skinned(f"hang_{k}", mh, one("Spine2", len(mh["pos"])), k)
        # cords
        npts = 90 if lod == 0 else 30
        neck = skel["Neck"][1][:3, 3]
        axis = (0.0, neck[2] - 0.004)
        # worn: from each tip down behind the neck, lying on the nape
        endw = (Mw @ np.append(cord_end, 1))[:3]
        ctrl = [endw, endw + [-0.004, -0.030, -0.018], [endw[0] * 0.72, neck[1] + 0.020, neck[2] - 0.052], [endw[0] * 0.36, neck[1] - 0.012, neck[2] - 0.074], [0, neck[1] - 0.022, neck[2] - 0.080]]
        ctrl = ctrl + [c * np.array([-1, 1, 1]) for c in ctrl[-2::-1]]
        path, ln = G.resample(np.array(ctrl), npts)
        tp_ = np.linspace(0, 1, npts)
        pull = np.clip((0.5 - np.abs(tp_ - 0.5)) / 0.16, 0, 1) ** 1.5
        path[3:-3] = body.radial(path[3:-3], axis, 0.0028, pull[3:-3])
        path = np.stack([np.convolve(np.pad(path[:, k], 2, mode="edge"), np.ones(5) / 5, mode="valid") for k in range(3)], 1)
        cm = cord_mesh(path, lod)
        per = len(cm["pos"]) // npts if len(cm["pos"]) % npts == 0 else None
        ringn = (8 if lod == 0 else 5) + 1
        tpar = np.linspace(0, 1, npts)
        hang = 1 - np.abs(tpar * 2 - 1)  # 0 at the tips, 1 at the middle of the back
        wv = np.zeros((len(cm["pos"]), 3))
        d_ = np.linalg.norm(cm["pos"][:, None, :] - path[None, ::3, :], axis=2).argmin(1) * 3
        hv = hang[np.clip(d_, 0, npts - 1)]
        W = weights_for(nb, bones, {"Head": np.clip(1 - hv * 2.2, 0, 1), "Neck": np.clip(1 - np.abs(hv - 0.45) * 2.5, 0, 1), "Spine2": np.clip(hv * 2.2 - 1.0, 0, 1)}, len(cm["pos"]))
        add_skinned("worn_cord", cm, W, "glasses_cord")
        cord_len_worn = ln
        # hanging: round the back of the neck, over the collar bones, down to the tips
        tipsh = (Mh2 @ np.append(cord_end, 1))[:3]
        nb_y = neck[1] + 0.012
        ctrl = [tipsh, tipsh + [0.004, 0.030, 0.002], [0.052, nb_y - 0.060, neck[2] + 0.045], [0.060, nb_y - 0.020, neck[2] + 0.004], [0.046, nb_y + 0.006, neck[2] - 0.040], [0.0, nb_y + 0.012, neck[2] - 0.062]]
        ctrl = ctrl + [c * np.array([-1, 1, 1]) for c in ctrl[-2::-1]]
        path, ln = G.resample(np.array(ctrl), npts)
        # sit on the body: the neck part by rays from the neck's axis, the chest part by rays from the front
        up_part = path[:, 1] > nb_y - 0.075
        path[up_part] = body.radial(path[up_part], axis, 0.004)
        lo = ~up_part
        zf = body.front_z(path[lo, 0], path[lo, 1])
        path[lo, 2] = np.maximum(path[lo, 2], np.where(np.isfinite(zf), zf, -1) + 0.012)
        path[0], path[-1] = tipsh, tipsh * [-1, 1, 1]
        path = np.stack([np.convolve(np.pad(path[:, k], 3, mode="edge"), np.ones(7) / 7, mode="valid") for k in range(3)], 1)
        cm = cord_mesh(path, lod)
        d_ = np.linalg.norm(cm["pos"][:, None, :] - path[None, ::3, :], axis=2).argmin(1) * 3
        yv = path[np.clip(d_, 0, npts - 1), 1]
        wn = np.clip((yv - (nb_y - 0.05)) / 0.05, 0, 1)
        W = weights_for(nb, bones, {"Neck": wn * 0.7, "Spine2": 1 - wn * 0.7}, len(cm["pos"]))
        add_skinned("hang_cord", cm, W, "glasses_cord")
        # --- purse, held in the right hand (built in the hand bone's frame, moved to the rest pose)
        pu = purse(lod)
        Hm = skel["RightHand"][1]
        Rp = G.rot([1, 0, 0], np.radians(90)) @ G.rot([0, 0, 1], np.radians(90))  # zip along the hand's z (across the palm), faces toward the palm
        Mp = np.eye(4)
        Mp[:3, :3] = Rp
        Mp[:3, 3] = PURSE_AT
        for k, m in pu.items():
            mm = G.xform(G.xform(m, Mp), Hm)
            add_skinned(k, mm, one("RightHand", len(mm["pos"])), k)
        # --- the bag: plain meshes under one node, origin at the grip
        bg = bag(lod)
        bn = g.node("bag", root)
        for k, m in bg.items():
            mi = g.mesh(k, m["pos"], m["nrm"], m["tris"], uv=m["uv"], material=k)
            g.node(k, bn, mesh=mi)
            tris_total[k] = len(m["tris"])
        g.j["nodes"][bn]["extras"] = {"height": BAG_H, "drop": BAG_DROP, "width": BAG_W, "depth": BAG_D, "com": BAG_DROP + BAG_H * 0.62, "cordWorn": cord_len_worn}
        path_out = f"{ROOT}/public/models/hero/{name}_props_lod{lod}.glb"
        g.save(path_out)
        grp = {}
        for k, n_ in tris_total.items():
            key = "glasses (one state)" if k.startswith("worn_") else "glasses hanging copy" if k.startswith("hang_") else k.split("_")[0]
            grp[key] = grp.get(key, 0) + n_
        print(f"  lod{lod}: {sum(tris_total.values()):,} triangles in the file {grp} -> {os.path.relpath(path_out, ROOT)} {os.path.getsize(path_out) / 1e6:.2f} MB")
        out[lod] = tris_total
    return out


# where the purse's centre sits in the right hand bone's frame (x toward the fingers, y out of the palm, z across it)
PURSE_AT = [0.072, 0.026, 0.004]

if __name__ == "__main__":
    textures()
    build(sys.argv[1] if len(sys.argv) > 1 else "auntie")
