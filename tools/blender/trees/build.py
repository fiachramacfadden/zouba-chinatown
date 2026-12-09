"""Build one species' trees in Blender (headless), bake their light, export glTF levels and impostors.

    python3.11 -m venv venv && venv/bin/pip install bpy==4.2.0 scipy pillow   # official Blender as a module
    venv/bin/python tools/blender/trees/build.py <species> [--variants N] [--out public/models/trees]
                     [--samples 32] [--imp 8x128] [--preview]

Per variant v (own seed, so every level of a tree shares one skeleton):
  <sp>/v<v>_hero.glb   every limb and twig, every leaf as a folded, arched card (3 x 3 vertices)
  <sp>/v<v>_mid.glb    limbs over ~3.5 cm, one leaf in three kept and enlarged, flat cards
  <sp>/v<v>_imp_a.png / _imp_n.png   hemi-octahedral impostor (N x N views) of the hero: albedo +
                       coverage; normal in the tree frame (glTF axes) + sky visibility in alpha
Per species: leaf.png (2 x 2 leaf atlas), bark_a.png, bark_n.png, litter.png, manifest.json.
encode.sh turns the PNGs into KTX2 and compresses the GLBs with meshopt.

Vertex data (glTF names): COLOR_0 = (sky visibility softened, sky visibility, translucency, 1),
path-traced in Cycles: each leaf and bark vertex is baked under the sky dome with every other leaf
(alpha-tested, partly translucent) and limb in the way, so inner leaves come out dark and outer
leaves lit, gaps between clumps stay bright. _WINDA = (level-1 limb phase, distance along it,
level-2 branch phase, distance along it); _WINDB (leaves) = (flutter phase, distance along the leaf
0..1, 0, 0). Axes: Blender z-up here; the exporter writes glTF y-up.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

import grow  # noqa: E402
import textures  # noqa: E402
from species import SPECIES  # noqa: E402

# ------------------------------------------------------------------ geometry helpers


def _perp(v):
    a = np.array([1.0, 0, 0]) if abs(v[0]) < 0.9 else np.array([0, 1.0, 0])
    p = np.cross(v, a)
    return p / np.linalg.norm(p)


class MeshBuf:
    def __init__(self):
        self.P, self.N, self.UV, self.WA, self.WB, self.F = [], [], [], [], [], []
        self.n = 0

    def add(self, P, N, UV, WA, WB, F):
        self.P.append(P)
        self.N.append(N)
        self.UV.append(UV)
        self.WA.append(WA)
        self.WB.append(WB)
        self.F.append(F + self.n)
        self.n += len(P)

    def arrays(self):
        cat = lambda L, w: np.concatenate(L) if L else np.zeros((0, w))
        return cat(self.P, 3), cat(self.N, 3), cat(self.UV, 2), cat(self.WA, 4), cat(self.WB, 4), (np.concatenate(self.F) if self.F else np.zeros((0, 3), int))


def chains(sk):
    """split the skeleton into chains that follow the heaviest child; each chain starts at its
    parent node (so the tube grows out of the limb it leaves)"""
    out = []
    stack = [(0, -1)]
    while stack:
        start, par = stack.pop()
        ch = [par] if par >= 0 else []
        i = start
        while True:
            ch.append(i)
            kids = sk.children[i]
            if not kids:
                break
            kids = sorted(kids, key=lambda k: -sk.weight[k])
            for k in kids[1:]:
                stack.append((k, i))
            i = kids[0]
        out.append(ch)
    return out


def bark_mesh(sk, sp, rmin, max_sides, flare=True, buf=None):
    b = sp["bark"]
    tile = b["tile"]
    buf = buf or MeshBuf()
    rng = np.random.default_rng(5)
    lobes = 5 + int(rng.integers(0, 3))
    lph = rng.uniform(0, 6.28)
    for ch in chains(sk):
        if len(ch) < 2:
            continue
        rad = sk.radius[np.array(ch)].copy()
        if ch[0] >= 0 and sk.parent[ch[1]] == ch[0] and len(ch) > 1 and ch[0] != 0 and sk.order[ch[1]] != sk.order[ch[0]]:
            rad[0] = rad[1] * 1.12  # branch collar
        keep = [k for k in range(len(ch)) if rad[k] >= rmin or k == 0]
        # stop at the first node thinner than rmin
        cut = len(ch)
        for k in range(1, len(ch)):
            if rad[k] < rmin:
                cut = k
                break
        if cut < 2:
            continue
        ids = ch[:cut]
        P = sk.pos[np.array(ids)].copy()
        R = rad[:cut].copy()
        trunk = ids[0] == 0
        if trunk and flare:
            # extra rings in the flare
            z = np.concatenate([[0, 0.12, 0.3, 0.6, 1.0], P[1:, 2][P[1:, 2] > 1.0]])
            Pn = np.array([np.interp(z, P[:, 2], P[:, k]) for k in range(3)]).T
            Rn = np.interp(z, P[:, 2], R)
            P, R = Pn, Rn
            ids = [0] * len(P)
            wa = np.zeros((len(P), 4))
        else:
            wa = sk.limb[np.array(ids)]
        sides = int(np.clip(round(2 * math.pi * R[0] / 0.045), 4, max_sides))
        if R[0] < 0.02:
            sides = min(sides, 4)
        # parallel-transport frames
        T = np.gradient(P, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
        Nf = _perp(T[0])
        Us = max(1, round(2 * math.pi * R[0] / tile))
        verts, nors, uvs, was = [], [], [], []
        vacc = 0.0
        for k in range(len(P)):
            if k > 0:
                Nf = Nf - T[k] * np.dot(Nf, T[k])
                Nf /= np.linalg.norm(Nf) + 1e-9
                vacc += np.linalg.norm(P[k] - P[k - 1]) / tile
            Bf = np.cross(T[k], Nf)
            th = np.arange(sides + 1) / sides * 2 * math.pi
            r = np.full(sides + 1, R[k])
            if trunk and flare:
                zz = P[k, 2]
                bt = b.get("buttress", 0.2)
                r = r * (1 + bt * 1.6 * math.exp(-zz / 0.45) * (0.55 + 0.45 * np.cos(lobes * th + lph)) + 0.25 * math.exp(-zz / 0.3))
                r = r * (1 + 0.04 * np.cos(3 * th + zz * 2))
            dirs = np.cos(th)[:, None] * Nf + np.sin(th)[:, None] * Bf
            verts.append(P[k] + dirs * r[:, None])
            nors.append(dirs)
            uvs.append(np.stack([th / (2 * math.pi) * Us, np.full(sides + 1, vacc)], 1))
            was.append(np.repeat(wa[k][None], sides + 1, 0))
        # close the tip with a point
        tip = P[-1] + T[-1] * R[-1] * 1.5
        verts.append(np.repeat(tip[None], sides + 1, 0))
        nors.append(np.repeat(T[-1][None], sides + 1, 0))
        uvs.append(np.stack([np.arange(sides + 1) / sides * Us, np.full(sides + 1, vacc + 0.02)], 1))
        was.append(np.repeat(wa[-1][None], sides + 1, 0))
        V = np.concatenate(verts)
        rings = len(verts)
        F = []
        s1 = sides + 1
        for k in range(rings - 1):
            a0 = k * s1
            a1 = (k + 1) * s1
            j = np.arange(sides)
            F.append(np.stack([a0 + j, a0 + j + 1, a1 + j + 1], 1))
            F.append(np.stack([a0 + j, a1 + j + 1, a1 + j], 1))
        buf.add(V, np.concatenate(nors), np.concatenate(uvs), np.concatenate(was), np.zeros((len(V), 4)), np.concatenate(F))
    return buf


def twig_tube(buf, p0, pts, r0, r1, wa, tile, sides=4):
    """a thin 4-sided twig along pts"""
    P = np.vstack([p0[None], pts])
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
    Nf = _perp(T[0])
    s = sides
    V, Nn, UV = [], [], []
    for k in range(len(P)):
        Nf = Nf - T[k] * np.dot(Nf, T[k])
        Nf /= np.linalg.norm(Nf) + 1e-9
        Bf = np.cross(T[k], Nf)
        th = np.arange(s + 1) / s * 2 * math.pi
        d = np.cos(th)[:, None] * Nf + np.sin(th)[:, None] * Bf
        r = r0 + (r1 - r0) * k / (len(P) - 1)
        V.append(P[k] + d * r)
        Nn.append(d)
        UV.append(np.stack([th / 6.283 * 0.25, np.full(s + 1, k * 0.1 / tile)], 1))
    F = []
    for k in range(len(P) - 1):
        j = np.arange(s)
        a0, a1 = k * (s + 1), (k + 1) * (s + 1)
        F.append(np.stack([a0 + j, a0 + j + 1, a1 + j + 1], 1))
        F.append(np.stack([a0 + j, a1 + j + 1, a1 + j], 1))
    V = np.concatenate(V)
    buf.add(V, np.concatenate(Nn), np.concatenate(UV), np.repeat(wa[None], len(V), 0), np.zeros((len(V), 4)), np.concatenate(F))


def leaf_card(buf, base, axis, wdir, nrm, length, halfw, cell, wfrac, arch, fold, wa, phase, rows=3, centre=None):
    """one leaf: a card from the petiole along `axis`, folded along the midrib and arched down"""
    cu, cv = (cell % 2) * 0.5, 1 - (cell // 2 + 1) * 0.5
    cols = 3
    P, N, UV, WB = [], [], [], []
    for r in range(rows):
        t = r / (rows - 1)
        # arch: the blade bends down toward its tip
        c = base + axis * length * t + np.array([0, 0, -1.0]) * arch * length * t * t
        for ccol in range(cols):
            s = ccol - 1
            p = c + wdir * s * halfw * (0.75 + 0.25 * math.sin(math.pi * max(t, 0.25)))
            if s == 0:
                p = p + nrm * fold * halfw
            P.append(p)
            n = nrm + wdir * s * fold * 0.9
            if centre is not None:
                rad = p - centre
                rad /= np.linalg.norm(rad) + 1e-9
                n = n * 0.45 + rad * 0.55 * (1 if np.dot(rad, nrm) >= 0 else -1)
            N.append(n / (np.linalg.norm(n) + 1e-9))
            u = cu + 0.5 * (0.5 + s * 0.5 * wfrac)
            v = cv + 0.5 * (0.015 + 0.975 * t)
            UV.append((u, v))
            WB.append((phase, t, 0, 0))
    F = []
    for r in range(rows - 1):
        for ccol in range(cols - 1):
            a = r * cols + ccol
            F.append((a, a + 1, a + cols + 1))
            F.append((a, a + cols + 1, a + cols))
    buf.add(np.array(P), np.array(N), np.array(UV), np.repeat(np.asarray(wa)[None], len(P), 0), np.array(WB, float), np.array(F))


def foliage(sk, sp, rng, hero=True, keep=1.0, grow_=1.0, twigs=True):
    """leaves on every shoot (and the shoot's twig in the hero). keep < 1 drops leaves (mid level),
    grow_ enlarges the ones kept so the crown keeps its density from afar"""
    L = sp["leaf"]
    leaves = MeshBuf()
    tw = MeshBuf()
    centre = np.array([0, 0, (sk.base + sk.height) * 0.5])
    wfrac = 1.0
    # simple leaves come as sprays of ~10 leaves on one card (textures.leaf_atlas)
    spray = {"simple": 3.2, "pinnate": 2.3, "bipinnate": 2.0, "palmate": 2.0}.get(L["kind"], 1.0)
    if L["kind"] == "palm":
        wfrac = 0.35
    meta = []
    R = max(sk.R, 1)
    for (node, d, length, rim) in sk.shoots:
        p0 = sk.pos[node]
        wa = sk.limb[node].copy()
        n = L["perShoot"]
        droop = L["hang"] * 0.35
        ts = (np.arange(n) + 0.5) / n
        curve = p0 + d[None] * (ts[:, None] * length) + np.array([0, 0, -1.0]) * droop * (ts[:, None] ** 2) * length
        if hero and twigs:
            twig_tube(tw, p0, curve[[n - 1]], max(0.003, min(0.008, sk.radius[node] * 0.6)), 0.0025, wa, sp["bark"]["tile"], sides=3)
        side = _perp(d)
        for k in range(n):
            if rng.random() > keep:
                continue
            phi = k * 2.39996 + rng.normal() * 0.3
            radial = math.cos(phi) * side + math.sin(phi) * np.cross(d, side)
            out = math.radians(rng.uniform(45, 70))
            axis = math.cos(out) * d + math.sin(out) * radial
            axis = axis + np.array([0, 0, -1.0]) * L["hang"] * rng.uniform(0.6, 1.3)
            axis /= np.linalg.norm(axis)
            up = np.array([0, 0, 1.0]) + (p0 - centre) / R * 0.8
            wdir = np.cross(axis, up)
            if np.linalg.norm(wdir) < 1e-3:
                wdir = _perp(axis)
            wdir /= np.linalg.norm(wdir)
            wdir = wdir * math.cos(rng.normal() * 0.35) + np.cross(axis, wdir) * math.sin(rng.normal() * 0.35)
            nrm = np.cross(wdir, axis)
            nrm /= np.linalg.norm(nrm)
            young = ts[k] > 0.8 and rng.random() < 0.35
            size = L["length"] * spray * rng.uniform(0.8, 1.15) * (0.75 if young else 1.0) * grow_
            u = rng.random()
            cell = 2 if young else (3 if u < 0.06 else (1 if u < 0.4 + 0.3 * (1 - rim) else 0))
            halfw = size * 0.5 * wfrac
            leaf_card(leaves, curve[k], axis, wdir, nrm, size, halfw, cell, wfrac, 0.18 if hero else 0.1, 0.12 if hero else 0.0, wa, rng.uniform(0, 6.28), rows=3 if hero else 2, centre=centre)
            meta.append(node)
    return leaves, tw, meta


# ------------------------------------------------------------------ palms


def palm(sp, seed, hero=True, keep=1.0):
    rng = np.random.default_rng(seed)
    d = sp["palmd"]
    H = sp["height"] * rng.uniform(0.92, 1.08)
    L = sp["leaf"]
    bark = MeshBuf()
    shaft = MeshBuf()
    leaves = MeshBuf()
    tile = sp["bark"]["tile"]
    # trunk: slight curve and lean, bulge (royal palms) a third of the way up, crownshaft on top
    trunkH = H - d["shaft"] - d["frondL"] * 0.25
    lean = rng.normal(size=2) * 0.02 * trunkH
    nz = 18 if hero else 8
    z = np.linspace(0, trunkH, nz)
    t = z / trunkH
    P = np.stack([lean[0] * t ** 1.5, lean[1] * t ** 1.5, z], 1)
    R = d["trunkR"] * (1 + 0.35 * np.exp(-z / 0.4) + d["bulge"] * np.exp(-((t - 0.4) / 0.25) ** 2) - 0.12 * t)
    sk = grow.Skeleton()
    n = len(P)
    sk.pos = P
    sk.radius = R
    sk.parent = np.arange(-1, n - 1)
    sk.children = [[i + 1] if i + 1 < n else [] for i in range(n)]
    sk.weight = np.ones(n)
    sk.order = np.zeros(n, int)
    sk.limb = np.zeros((n, 4))
    bark_mesh(sk, sp, 0.0, 16 if hero else 8, flare=False, buf=bark)
    # crownshaft: smooth green cylinder
    z2 = np.linspace(trunkH - 0.05, trunkH + d["shaft"], 6)
    top = P[-1]
    P2 = np.stack([np.full(6, top[0]), np.full(6, top[1]), z2], 1)
    R2 = d["shaftR"] * (1 + 0.1 * np.sin(np.linspace(0, math.pi, 6))) * np.linspace(1.05, 0.75, 6)
    sk2 = grow.Skeleton()
    sk2.pos, sk2.radius = P2, R2
    sk2.parent = np.arange(-1, 5)
    sk2.children = [[i + 1] if i + 1 < 6 else [] for i in range(6)]
    sk2.weight = np.ones(6)
    sk2.order = np.ones(6, int)
    sk2.limb = np.zeros((6, 4))
    bark_mesh(sk2, sp, 0.0, 16 if hero else 8, flare=False, buf=shaft)
    crown = P2[-1]
    F = d["fronds"]
    meta = []
    for f in range(F):
        age = f / (F - 1)  # 0 youngest (upright) .. 1 oldest (hanging)
        az = f * 2.39996 + rng.normal() * 0.1
        elev = math.radians(75 - 105 * age + rng.normal() * 6)
        dirh = np.array([math.cos(az), math.sin(az), 0])
        fl = d["frondL"] * rng.uniform(0.9, 1.1) * (0.75 if age < 0.1 else 1)
        steps = 14 if hero else 7
        s = np.linspace(0, 1, steps)
        # rachis: leaves the shaft at elev, arching down along its length
        droop = d["droop"] * (0.6 + age)
        ang = elev - droop * s ** 1.4 * 1.4
        seg = fl / (steps - 1)
        pts = [crown - dirh * d["shaftR"] * 0.3]
        for k in range(1, steps):
            a = ang[k]
            pts.append(pts[-1] + (dirh * math.cos(a) + np.array([0, 0, math.sin(a)])) * seg)
        pts = np.array(pts)
        wa = np.array([az % 6.283, 0, (az * 1.7) % 6.283, 0])
        # rachis as a thin tube
        twig_tube(shaft, pts[0], pts[1:], 0.045 if hero else 0.03, 0.008, wa, tile)
        # pinnae along both sides, one plane (Manila) or several (royal: plumose)
        npin = int(d["pinnae"] * (1 if hero else 0.4))
        for k in range(npin):
            if rng.random() > keep:
                continue
            u = 0.12 + 0.86 * (k + 0.5) / npin
            idx = u * (steps - 1)
            i0 = min(int(idx), steps - 2)
            fr = idx - i0
            p = pts[i0] * (1 - fr) + pts[i0 + 1] * fr
            tang = pts[i0 + 1] - pts[i0]
            tang /= np.linalg.norm(tang)
            sidev = np.cross(tang, np.array([0, 0, 1.0]))
            sidev /= np.linalg.norm(sidev) + 1e-9
            for sgn in (-1, 1):
                up_ = np.cross(sidev * sgn, tang)
                plu = d["plumose"] * (rng.choice([-0.8, 0.0, 0.8]) + rng.normal() * 0.2)
                ax = sidev * sgn * 0.85 + tang * 0.45 + np.array([0, 0, 1.0]) * plu * 0.7
                ax /= np.linalg.norm(ax)
                ln = d["pinnaL"] * (0.45 + 0.75 * math.sin(math.pi * min(1, u * 1.1))) * rng.uniform(0.9, 1.1) * (1 if hero else 1.25)
                wdir = np.cross(ax, up_)
                wdir /= np.linalg.norm(wdir) + 1e-9
                nrm = np.cross(wdir, ax)
                cell = 3 if age > 0.85 else (2 if age < 0.12 else (1 if rng.random() < 0.3 else 0))
                halfw = ln * 0.5 * 0.35
                leaf_card(leaves, p, ax, wdir, nrm, ln, halfw, cell, 0.35, 0.35 if hero else 0.25, 0.15 if hero else 0.0, wa * np.array([1, 0, 1, 0]) + np.array([0, u * fl, 0, u * fl]), rng.uniform(0, 6.28), rows=3 if hero else 2, centre=None)
                meta.append(f)
    out = grow.Skeleton()
    out.height = float(max(leaves.arrays()[0][:, 2].max(), crown[2]))
    out.crownR = float(np.hypot(leaves.arrays()[0][:, 0], leaves.arrays()[0][:, 1]).max())
    out.base = trunkH
    out.H = H
    return bark, shaft, leaves, out


# ------------------------------------------------------------------ Blender scene


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.use_denoising = False
    sc.render.use_persistent_data = True
    sc.cycles.transparent_max_bounces = 24
    sc.cycles.max_bounces = 3
    sc.cycles.diffuse_bounces = 2
    sc.cycles.transmission_bounces = 2
    return sc


def make_object(name, buf, with_wb):
    P, N, UV, WA, WB, F = buf.arrays()
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(P))
    me.vertices.foreach_set("co", P.astype(np.float32).ravel())
    me.loops.add(len(F) * 3)
    me.polygons.add(len(F))
    me.loops.foreach_set("vertex_index", F.astype(np.int32).ravel())
    me.polygons.foreach_set("loop_start", np.arange(0, len(F) * 3, 3, dtype=np.int32))
    me.polygons.foreach_set("loop_total", np.full(len(F), 3, np.int32))
    me.update()
    me.validate(clean_customdata=False)
    uvl = me.uv_layers.new(name="UVMap")
    uvl.data.foreach_set("uv", UV[F.ravel()].astype(np.float32).ravel())
    me.normals_split_custom_set_from_vertices([tuple(n) for n in N])
    a = me.color_attributes.new("_WINDA", "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", WA.astype(np.float32).ravel())
    if with_wb:
        b = me.attributes.new("_WINDB", "FLOAT2", "POINT")
        b.data.foreach_set("vector", WB[:, :2].astype(np.float32).ravel())
    c = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    me.color_attributes.active_color = c
    me.color_attributes.render_color_index = list(me.color_attributes).index(c)
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def sky_world(sc):
    w = bpy.data.worlds.new("sky")
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = -0.15
    mr.inputs["From Max"].default_value = 0.35
    mr.inputs["To Min"].default_value = 0.12  # ground bounce (pavement and road)
    mr.inputs["To Max"].default_value = 1.0
    bg = nt.nodes.new("ShaderNodeBackground")
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], bg.inputs["Strength"])
    nt.links.new(bg.outputs[0], out.inputs[0])
    # Generated coordinates of the world are the view direction
    return w


def bake_material(name, alpha_img=None, translucent=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    dif = nt.nodes.new("ShaderNodeBsdfDiffuse")
    dif.inputs["Color"].default_value = (0.8, 0.8, 0.8, 1)
    sh = dif.outputs[0]
    if translucent > 0:
        tr = nt.nodes.new("ShaderNodeBsdfTranslucent")
        tr.inputs["Color"].default_value = (0.8, 0.8, 0.8, 1)
        mx = nt.nodes.new("ShaderNodeMixShader")
        mx.inputs[0].default_value = translucent
        nt.links.new(sh, mx.inputs[1])
        nt.links.new(tr.outputs[0], mx.inputs[2])
        sh = mx.outputs[0]
    if alpha_img is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = alpha_img
        tex.interpolation = "Closest"
        tp = nt.nodes.new("ShaderNodeBsdfTransparent")
        mx2 = nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(tex.outputs["Alpha"], mx2.inputs[0])
        nt.links.new(tp.outputs[0], mx2.inputs[1])
        nt.links.new(sh, mx2.inputs[2])
        sh = mx2.outputs[0]
    nt.links.new(sh, out.inputs["Surface"])
    return m


def bake_sky(sc, objs, samples):
    """path-traced irradiance under the sky dome, into each object's 'Col' attribute"""
    sc.cycles.samples = samples
    sc.render.bake.target = "VERTEX_COLORS"
    for o in objs:
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        t = time.time()
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, target="VERTEX_COLORS")
        print(f"  bake {o.name}: {len(o.data.vertices)} verts, {time.time() - t:.1f} s", flush=True)


def read_col(o):
    a = o.data.color_attributes["Col"]
    c = np.zeros(len(a.data) * 4, np.float32)
    a.data.foreach_get("color", c)
    return c.reshape(-1, 4)


def write_col(o, C):
    o.data.color_attributes["Col"].data.foreach_set("color", C.astype(np.float32).ravel())


def finish_colours(objs, leaves_obj):
    """sky irradiance -> (softened sky, sky, translucency, 1), normalised on the leaves"""
    lc = read_col(leaves_obj)[:, :3].mean(1)
    ref = np.percentile(lc, 97) + 1e-4
    for o in objs:
        s = np.clip(read_col(o)[:, :3].mean(1) / ref, 0, 1)
        if o is leaves_obj:
            # average over each leaf's 9 vertices a little, so one card never shows a hard step
            if len(s) % 9 == 0:
                s = s * 0.6 + np.repeat(s.reshape(-1, 9).mean(1), 9) * 0.4
        soft = s ** 0.55
        trans = np.clip((s - 0.25) / 0.6, 0, 1)
        write_col(o, np.stack([soft, s, trans, np.ones_like(s)], 1))


def shed_shaded(o, rng, lo=0.1, hi=0.26, per=9):
    """leaves the bake finds in deep shade are shed, as real crowns shed them (self-pruning): this
    is what leaves the inner crown open, with sky holes between the clumps and layers"""
    import bmesh
    C = read_col(o)[:, 1]
    if len(C) % per:
        return 0
    s = C.reshape(-1, per).mean(1)
    # relative to this crown's own light: all of the darkest tenth goes, none above the 35th percentile
    lo_, hi_ = np.percentile(s, 10), np.percentile(s, 35)
    p = np.clip((hi_ - s) / max(hi_ - lo_, 1e-4), 0, 1)
    drop = rng.random(len(s)) < p
    if not drop.any():
        return 0
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    kill = [bm.verts[i] for c in np.nonzero(drop)[0] for i in range(c * per, c * per + per)]
    bmesh.ops.delete(bm, geom=kill, context="VERTS")
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()
    return int(drop.sum())


def copy_colour_by_nearest(src_objs, dst):
    """carry baked values onto another level (nearest baked vertex)"""
    from scipy.spatial import cKDTree
    P = np.concatenate([np.array([v.co for v in o.data.vertices]) for o in src_objs])
    C = np.concatenate([read_col(o) for o in src_objs])
    Q = np.array([v.co for v in dst.data.vertices])
    _, idx = cKDTree(P).query(Q, k=4)
    write_col(dst, C[idx].mean(1))


def export(objs, path):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_attributes=True, export_materials="NONE", export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_yup=True, export_normals=True, export_texcoords=True, export_apply=False)


def tris(o):
    return len(o.data.polygons)


# ------------------------------------------------------------------ impostor


def _decode(u, v):
    tx, ty = u * 2 - 1, v * 2 - 1
    x, z = (tx - ty) * 0.5, (tx + ty) * 0.5
    d = np.array([x, 1 - abs(x) - abs(z), z])
    return d / np.linalg.norm(d)


def _axes(d):
    up = np.array([0, 0, -1.0]) if abs(d[1]) > 0.999 else np.array([0, 1.0, 0])
    right = np.cross(up, d)
    right /= np.linalg.norm(right)
    u2 = np.cross(d, right)
    return right, u2 / np.linalg.norm(u2)


def g2b(v):
    """glTF (y up) -> Blender (z up)"""
    return np.array([v[0], -v[2], v[1]])


def impostor_materials(leaf_img, bark_img, bark_col, mode):
    """emission-only materials: mode 'alb' = albedo x crown light, 'nrm' = normal (glTF tree frame),
    'sky' = baked sky visibility"""
    mats = {}
    for kind in ("leaf", "bark"):
        m = bpy.data.materials.new(f"imp_{kind}_{mode}")
        m.use_nodes = True
        nt = m.node_tree
        for n in list(nt.nodes):
            nt.nodes.remove(n)
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        em = nt.nodes.new("ShaderNodeEmission")
        attr = nt.nodes.new("ShaderNodeVertexColor")
        attr.layer_name = "Col"
        sepc = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(attr.outputs["Color"], sepc.inputs[0])
        tex = None
        if kind == "leaf":
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.image = leaf_img
        if mode == "alb":
            if kind == "leaf":
                mul = nt.nodes.new("ShaderNodeMix")
                mul.data_type = "RGBA"
                mul.blend_type = "MULTIPLY"
                mul.inputs[0].default_value = 1.0
                nt.links.new(tex.outputs["Color"], mul.inputs[6])
                mr = nt.nodes.new("ShaderNodeMapRange")
                mr.inputs["To Min"].default_value = 0.6
                nt.links.new(sepc.outputs["Green"], mr.inputs["Value"])
                cc = nt.nodes.new("ShaderNodeCombineColor")
                for k in range(3):
                    nt.links.new(mr.outputs["Result"], cc.inputs[k])
                nt.links.new(cc.outputs[0], mul.inputs[7])
                nt.links.new(mul.outputs[2], em.inputs["Color"])
            else:
                em.inputs["Color"].default_value = bark_col
        elif mode == "nrm":
            geo = nt.nodes.new("ShaderNodeNewGeometry")
            sep = nt.nodes.new("ShaderNodeSeparateXYZ")
            # leaves: face the normal toward the camera (two-sided)
            flip = nt.nodes.new("ShaderNodeVectorMath")
            flip.operation = "SCALE"
            mrb = nt.nodes.new("ShaderNodeMapRange")
            mrb.inputs["To Min"].default_value = 1.0
            mrb.inputs["To Max"].default_value = -1.0
            nt.links.new(geo.outputs["Backfacing"], mrb.inputs["Value"])
            nt.links.new(geo.outputs["Normal"], flip.inputs[0])
            nt.links.new(mrb.outputs["Result"], flip.inputs["Scale"])
            nt.links.new(flip.outputs[0], sep.inputs[0])
            comb = nt.nodes.new("ShaderNodeCombineXYZ")
            neg = nt.nodes.new("ShaderNodeMath")
            neg.operation = "MULTIPLY"
            neg.inputs[1].default_value = -1
            nt.links.new(sep.outputs["Y"], neg.inputs[0])
            nt.links.new(sep.outputs["X"], comb.inputs["X"])
            nt.links.new(sep.outputs["Z"], comb.inputs["Y"])
            nt.links.new(neg.outputs[0], comb.inputs["Z"])
            enc = nt.nodes.new("ShaderNodeVectorMath")
            enc.operation = "MULTIPLY_ADD"
            enc.inputs[1].default_value = (0.5, 0.5, 0.5)
            enc.inputs[2].default_value = (0.5, 0.5, 0.5)
            nt.links.new(comb.outputs[0], enc.inputs[0])
            nt.links.new(enc.outputs[0], em.inputs["Color"])
        else:
            cc = nt.nodes.new("ShaderNodeCombineColor")
            for k in range(3):
                nt.links.new(sepc.outputs["Green"], cc.inputs[k])
            nt.links.new(cc.outputs[0], em.inputs["Color"])
        sh = em.outputs[0]
        if tex is not None:
            tp = nt.nodes.new("ShaderNodeBsdfTransparent")
            mx = nt.nodes.new("ShaderNodeMixShader")
            gt = nt.nodes.new("ShaderNodeMath")
            gt.operation = "GREATER_THAN"
            gt.inputs[1].default_value = 0.45
            nt.links.new(tex.outputs["Alpha"], gt.inputs[0])
            nt.links.new(gt.outputs[0], mx.inputs[0])
            nt.links.new(tp.outputs[0], mx.inputs[1])
            nt.links.new(sh, mx.inputs[2])
            sh = mx.outputs[0]
        nt.links.new(sh, out.inputs["Surface"])
        mats[kind] = m
    return mats


def render_impostor(sc, bark_objs, leaf_obj, leaf_img, bark_col, N, cell, outdir, tag):
    from PIL import Image
    P = np.concatenate([np.array([v.co for v in o.data.vertices]) for o in bark_objs + [leaf_obj]])
    lo, hi = P.min(0), P.max(0)
    ctr_b = (lo + hi) / 2
    rad = float(np.linalg.norm(hi - lo) / 2) * 1.0
    ctr_g = np.array([0.0, ctr_b[2], 0.0])  # the impostor is centred on the trunk axis
    rad = float(max(np.hypot(P[:, 0], P[:, 1]).max(), (hi[2] - lo[2]) / 2) * 1.02)
    cam_data = bpy.data.cameras.new("impcam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = rad * 2
    cam_data.clip_start = 0.1
    cam_data.clip_end = rad * 8
    cam = bpy.data.objects.new("impcam", cam_data)
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.resolution_x = sc.render.resolution_y = cell
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.image_settings.color_depth = "8"
    sc.view_settings.view_transform = "Standard"
    sc.cycles.samples = 6
    sc.cycles.max_bounces = 0
    sc.cycles.pixel_filter_width = 1.0
    w = sc.world
    sc.world = None
    atl = {}
    for mode in ("alb", "nrm", "sky"):
        mats = impostor_materials(leaf_img, None, bark_col, mode)
        leaf_obj.data.materials.clear()
        leaf_obj.data.materials.append(mats["leaf"])
        for o in bark_objs:
            o.data.materials.clear()
            o.data.materials.append(mats["bark"])
        A = Image.new("RGBA", (N * cell, N * cell), (0, 0, 0, 0))
        for j in range(N):
            for i in range(N):
                d = _decode(i / (N - 1), j / (N - 1))
                right, up = _axes(d)
                pos = ctr_g + d * rad * 3
                M = Matrix(np.column_stack([g2b(right), g2b(up), g2b(d)]).tolist()).to_4x4()
                M.translation = Vector(g2b(pos))
                cam.matrix_world = M
                fp = os.path.join(outdir, f"_imp_{tag}_{mode}.png")
                sc.render.filepath = fp
                bpy.ops.render.render(write_still=True)
                im = Image.open(fp).convert("RGBA").transpose(Image.FLIP_TOP_BOTTOM)
                A.paste(im, (i * cell, j * cell))
                os.remove(fp)
        atl[mode] = A
    sc.world = w
    alb = atl["alb"]
    a = np.asarray(alb).astype(np.float32)
    # fill transparent texels with the mean crown colour (mips fade to the crown's tone, not black)
    cov = a[..., 3] > 8
    mean = a[cov][:, :3].mean(0) if cov.any() else np.array([60, 80, 40])
    a[~cov, :3] = mean
    nrm = np.asarray(atl["nrm"]).astype(np.float32)
    sky = np.asarray(atl["sky"]).astype(np.float32)
    n_out = np.concatenate([np.where(cov[..., None], nrm[..., :3], np.array([128, 255, 128])), sky[..., :1]], -1)
    Image.fromarray(a.astype(np.uint8), "RGBA").save(os.path.join(outdir, f"{tag}_imp_a.png"))
    Image.fromarray(n_out.astype(np.uint8), "RGBA").save(os.path.join(outdir, f"{tag}_imp_n.png"))
    bpy.data.objects.remove(cam)
    return dict(radius=rad, centerY=float(ctr_g[1]), frames=N, cell=cell)


# ------------------------------------------------------------------ main


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("species")
    ap.add_argument("--variants", type=int, default=0)
    ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "..", "public", "models", "trees"))
    ap.add_argument("--samples", type=int, default=24)
    ap.add_argument("--imp", default="8x128")
    ap.add_argument("--noimp", action="store_true")
    ap.add_argument("--seed0", type=int, default=101)
    args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])
    sid = args.species
    sp = SPECIES[sid]
    outdir = os.path.abspath(os.path.join(args.out, sid))
    os.makedirs(outdir, exist_ok=True)
    nv = args.variants or sp["variants"]
    N, cell = (int(x) for x in args.imp.split("x"))
    t0 = time.time()
    leaf = textures.leaf_atlas(sp, 1024)
    leaf.save(os.path.join(outdir, "leaf.png"))
    ba, bn = textures.bark_set(sp, 1024)
    ba.save(os.path.join(outdir, "bark_a.png"))
    bn.save(os.path.join(outdir, "bark_n.png"))
    textures.litter_atlas(sp, 512).save(os.path.join(outdir, "litter.png"))
    bark_col = tuple(list(np.asarray(ba).reshape(-1, 3).mean(0) / 255 * 0.85) + [1.0])
    print(f"{sid}: textures {time.time() - t0:.1f} s", flush=True)
    manifest = dict(id=sid, name=sp["name"], sci=sp["sci"], genera=sp["genera"], palm=bool(sp.get("palm")), leaf=dict(kind=sp["leaf"]["kind"], lower=sp["leaf"]["lower"], gloss=sp["leaf"]["gloss"]), litter=sp["litter"], shaft=sp["bark"].get("shaft"), variants=[])
    for v in range(nv):
        seed = args.seed0 + v * 37
        sc = reset()
        sky_world(sc)
        rng = np.random.default_rng(seed + 1)
        tv = time.time()
        if sp.get("palm"):
            bark_b, shaft_b, leaves_b, info = palm(sp, seed, True)
            bark_m, shaft_m, leaves_m, _ = palm(sp, seed, False, keep=0.55)
            hb = [make_object("bark", bark_b, False), make_object("shaft", shaft_b, False)]
            hl = make_object("leaves", leaves_b, True)
            height, crownR = info.height, info.crownR
        else:
            sk = grow.grow(sp, seed)
            bark_b = bark_mesh(sk, sp, 0.022, 14)
            leaves_b, twigs_b, _ = foliage(sk, sp, rng, hero=True)
            hb = [make_object("bark", bark_b, False), make_object("twigs", twigs_b, False)]
            hl = make_object("leaves", leaves_b, True)
            height, crownR = sk.height, sk.crownR
        leaf_img = bpy.data.images.load(os.path.join(outdir, "leaf.png"))
        mb = bake_material("bake_bark")
        ml = bake_material("bake_leaf", leaf_img, 0.35)
        for o in hb:
            o.data.materials.append(mb)
        hl.data.materials.append(ml)
        print(f"  v{v}: grown and meshed {time.time() - tv:.1f} s; hero {sum(tris(o) for o in hb)} bark + {tris(hl)} leaf tris", flush=True)
        bake_sky(sc, hb + [hl], args.samples)
        finish_colours(hb + [hl], hl)
        if not sp.get("palm"):
            n0 = tris(hl)
            shed = shed_shaded(hl, np.random.default_rng(seed + 7))
            print(f"  shed {shed} leaf cards in deep shade ({n0} -> {tris(hl)} tris)", flush=True)
        # mid level from the same skeleton
        if sp.get("palm"):
            mbk = [make_object("bark_mid", bark_m, False), make_object("shaft_mid", shaft_m, False)]
            ml_o = make_object("leaves_mid", leaves_m, True)
        else:
            rng2 = np.random.default_rng(seed + 1)
            bm = bark_mesh(sk, sp, max(0.03, sk.radius[1] * 0.07), 9)
            lm, _, _ = foliage(sk, sp, rng2, hero=False, keep=0.38, grow_=1.45)
            mbk = [make_object("bark_mid", bm, False)]
            ml_o = make_object("leaves_mid", lm, True)
        for o in mbk + [ml_o]:
            copy_colour_by_nearest(hb + [hl], o)
        if not sp.get("palm"):
            shed_shaded(ml_o, np.random.default_rng(seed + 8), per=6)
        tag = f"v{v}"
        # impostor before the export renames anything
        imp = None
        if not args.noimp:
            ti = time.time()
            imp = render_impostor(sc, hb, hl, leaf_img, bark_col, N, cell, outdir, tag)
            print(f"  impostor {N}x{N}x{cell}: {time.time() - ti:.1f} s", flush=True)
        for o in hb + [hl] + mbk + [ml_o]:
            o.data.materials.clear()
        # names the game reads: 'bark' (+ 'twigs' / 'shaft') and 'leaves'
        export(hb + [hl], os.path.join(outdir, f"{tag}_hero.glb"))
        for o in mbk:
            o.name = o.name.replace("_mid", "")
        ml_o.name = "leaves"
        export(mbk + [ml_o], os.path.join(outdir, f"{tag}_mid.glb"))
        manifest["variants"].append(dict(seed=seed, height=round(height, 2), crownR=round(crownR, 2), hero=f"{tag}_hero.glb", mid=f"{tag}_mid.glb",
                                         tris=dict(hero=sum(tris(o) for o in hb) + tris(hl), mid=sum(tris(o) for o in mbk) + tris(ml_o), far=2),
                                         imp=dict(a=f"{tag}_imp_a.ktx2", n=f"{tag}_imp_n.ktx2", **imp) if imp else None))
        print(f"  v{v} done {time.time() - tv:.1f} s", flush=True)
    with open(os.path.join(outdir, "manifest.json"), "w") as f:
        json.dump(manifest, f, indent=1)
    print(f"{sid}: {time.time() - t0:.1f} s", flush=True)


if __name__ == "__main__":
    main()
