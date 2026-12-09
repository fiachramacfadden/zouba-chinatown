"""Readers for the MakeHuman / MPFB2 base mesh data (CC0 assets) and the small amount of mesh maths
the hero pipeline needs. Nothing here is specific to one character.

The data is NOT in this repository. Fetch it once (see tools/people/README.md):

    git clone --depth 1 https://github.com/makehumancommunity/mpfb2 <dir>     # assets are CC0
    export HERO_MH=<dir>/src/mpfb/data

Units: the base mesh is in decimetres, Y up, facing +Z. Everything returned here is in metres.
"""
import gzip
import json
import os

import numpy as np

MH = os.environ.get("HERO_MH", "/home/user/heroSrc/mpfb2/src/mpfb/data")
SCALE = 0.1  # decimetres -> metres


class Base:
    """The hm08 base mesh: vertices, quads with per-corner UV indices, face groups, vertex groups."""

    def __init__(self):
        v, vt, faces, fuv, fgroup = [], [], [], [], []
        groups = []
        g = -1
        with open(f"{MH}/3dobjs/base.obj") as f:
            for line in f:
                if line.startswith("v "):
                    v.append([float(x) for x in line.split()[1:4]])
                elif line.startswith("vt "):
                    vt.append([float(x) for x in line.split()[1:3]])
                elif line.startswith("g "):
                    name = line.split()[1]
                    if name not in groups:
                        groups.append(name)
                    g = groups.index(name)
                elif line.startswith("f "):
                    c = [p.split("/") for p in line.split()[1:]]
                    assert len(c) == 4, "base mesh is all quads"
                    faces.append([int(p[0]) - 1 for p in c])
                    fuv.append([int(p[1]) - 1 for p in c])
                    fgroup.append(g)
        self.v = np.array(v, np.float64) * SCALE
        self.vt = np.array(vt, np.float64)
        self.faces = np.array(faces, np.int32)
        self.fuv = np.array(fuv, np.int32)
        self.fgroup = np.array(fgroup, np.int32)
        self.groups = groups
        vg = json.load(open(f"{MH}/mesh_metadata/basemesh_vertex_groups.json"))
        self.vgroups = {}
        for k, ranges in vg.items():
            idx = np.concatenate([np.arange(a, b + 1) for a, b in ranges])
            self.vgroups[k] = idx
        self.n = len(self.v)

    def uv_islands(self):
        """Island id of every face (connected parts of the UV layout)."""
        import scipy.sparse as sp
        from scipy.sparse.csgraph import connected_components

        nuv = len(self.vt)
        a = np.concatenate([self.fuv[:, k] for k in range(4)])
        c = np.concatenate([self.fuv[:, (k + 1) % 4] for k in range(4)])
        g = sp.coo_matrix((np.ones(len(a)), (a, c)), shape=(nuv, nuv))
        _, lab = connected_components(g, directed=False)
        return lab[self.fuv[:, 0]]

    def group_faces(self, *names):
        ids = [self.groups.index(n) for n in names if n in self.groups]
        return np.nonzero(np.isin(self.fgroup, ids))[0]

    def joint(self, v, name):
        """Centre of a joint helper cube in the (morphed) vertex array v."""
        return v[self.vgroups[name]].mean(axis=0)


_target_cache = {}


def target(rel):
    """A target as (indices, deltas in metres). rel is relative to data/targets, without .target.gz."""
    if rel in _target_cache:
        return _target_cache[rel]
    p = f"{MH}/targets/{rel}.target.gz"
    idx, d = [], []
    with gzip.open(p, "rt") as f:
        for line in f:
            if not line.strip() or line.startswith("#"):
                continue
            a = line.split()
            idx.append(int(a[0]))
            d.append([float(a[1]), float(a[2]), float(a[3])])
    r = (np.array(idx, np.int64), np.array(d, np.float64).reshape(-1, 3) * SCALE)
    _target_cache[rel] = r
    return r


def has_target(rel):
    return os.path.exists(f"{MH}/targets/{rel}.target.gz")


def apply(v, rel, w=1.0):
    if abs(w) < 1e-6:
        return
    i, d = target(rel)
    v[i] += d * w


def dense(n, rel, w=1.0):
    out = np.zeros((n, 3))
    i, d = target(rel)
    out[i] = d * w
    return out


def _tri(x):
    """Weights of (min, average, max) for a 0..1 slider with 0.5 = average."""
    return {"min": max(0.0, 1 - 2 * x), "average": 1 - abs(2 * x - 1), "max": max(0.0, 2 * x - 1)}


def age_weights(age):
    """MakeHuman's age slider: 0 baby, 0.1875 child, 0.5 young (25 years), 1 old (90 years)."""
    if age < 0.5:
        old = 0.0
        baby = max(0.0, 1 - age * 5.333)
        young = max(0.0, (age - 0.1875) * 3.2)
        child = max(0.0, min(1.0, 5.333 * age) - young)
    else:
        child = baby = 0.0
        old = max(0.0, age * 2 - 1)
        young = 1 - old
    return {"baby": baby, "child": child, "young": young, "old": old}


def macro(v, gender=0.0, age=0.5, muscle=0.5, weight=0.5, height=0.5, proportions=0.5, race=None, cup=0.5, firmness=0.5):
    """Apply MakeHuman's macro targets to v in place. gender 0 = female, 1 = male."""
    race = race or {"asian": 1.0}
    gw = {"female": 1 - gender, "male": gender}
    aw = age_weights(age)
    mw = {k + "muscle": w for k, w in _tri(muscle).items()}
    ww = {k + "weight": w for k, w in _tri(weight).items()}
    hw = {"minheight": max(0.0, 1 - 2 * height), "maxheight": max(0.0, 2 * height - 1)}
    pw = {"uncommonproportions": max(0.0, 1 - 2 * proportions), "idealproportions": max(0.0, 2 * proportions - 1)}
    cw = {k + "cup": w for k, w in _tri(cup).items()}
    fw = {k + "firmness": w for k, w in _tri(firmness).items()}
    for r, rw in race.items():
        for g, gv in gw.items():
            for a, av in aw.items():
                apply(v, f"macrodetails/{r}-{g}-{a}", rw * gv * av)
    for g, gv in gw.items():
        for a, av in aw.items():
            for m, mv in mw.items():
                for w_, wv in ww.items():
                    k = gv * av * mv * wv
                    if k < 1e-6:
                        continue
                    apply(v, f"macrodetails/universal-{g}-{a}-{m}-{w_}", k)
                    for h, hv in hw.items():
                        apply(v, f"macrodetails/height/{g}-{a}-{m}-{w_}-{h}", k * hv)
                    for p, pv in pw.items():
                        rel = f"macrodetails/proportions/{g}-{a}-{m}-{w_}-{p}"
                        if has_target(rel):
                            apply(v, rel, k * pv)
                    if g == "female":
                        for c, cv in cw.items():
                            for fi, fv in fw.items():
                                rel = f"breast/female-{a}-{m}-{w_}-{c}-{fi}"
                                if has_target(rel):
                                    apply(v, rel, k * cv * fv)


# ------------------------------------------------------------------------------------- mesh maths


def tri_normals(v, tris):
    """Area-weighted vertex normals."""
    n = np.zeros_like(v)
    a, b, c = v[tris[:, 0]], v[tris[:, 1]], v[tris[:, 2]]
    fn = np.cross(b - a, c - a)
    for k in range(3):
        np.add.at(n, tris[:, k], fn)
    l = np.linalg.norm(n, axis=1, keepdims=True)
    return n / np.maximum(l, 1e-20)


def quads_to_tris(q):
    return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


def subdivision_matrix(n, quads):
    """Catmull-Clark as a sparse matrix S (new verts = S @ old verts) plus the new quads.
    New vertex order: the n originals (moved), then one per face, then one per edge.
    Boundary edges and vertices use the crease rules, so open borders (eye sockets, garment hems) keep their shape."""
    import scipy.sparse as sp

    F = len(quads)
    e = np.concatenate([quads[:, [0, 1]], quads[:, [1, 2]], quads[:, [2, 3]], quads[:, [3, 0]]])
    es = np.sort(e, axis=1)
    key = es[:, 0].astype(np.int64) * n + es[:, 1]
    uniq, inv, counts = np.unique(key, return_inverse=True, return_counts=True)
    E = len(uniq)
    ev = np.stack([uniq // n, uniq % n], axis=1)
    fe = inv.reshape(4, F).T  # edge index of each face side
    boundary = counts == 1
    # face points
    rows = np.repeat(np.arange(F), 4)
    Sf = sp.csr_matrix((np.full(4 * F, 0.25), (rows, quads.ravel())), shape=(F, n))
    # edge points: interior = (v0 + v1 + f0 + f1) / 4, boundary = (v0 + v1) / 2
    Aev = sp.csr_matrix((np.ones(2 * E), (np.repeat(np.arange(E), 2), ev.ravel())), shape=(E, n))
    Aef = sp.csr_matrix((np.ones(4 * F), (fe.ravel(), np.repeat(np.arange(F), 4))), shape=(E, F))
    wb = sp.diags(np.where(boundary, 0.5, 0.25))
    wi = sp.diags(np.where(boundary, 0.0, 0.25))
    Se = wb @ Aev + wi @ (Aef @ Sf)
    # vertex points
    val = np.asarray(Aev.sum(axis=0)).ravel()  # edges per vertex
    Avf = sp.csr_matrix((np.ones(4 * F), (quads.ravel(), rows)), shape=(n, F))
    nf = np.asarray(Avf.sum(axis=1)).ravel()
    vb = np.zeros(n, bool)
    vb[ev[boundary].ravel()] = True
    kk = np.maximum(val, 1)
    # interior: (Fbar + 2 Rbar + (k - 3) P) / k, with Rbar the mean of edge midpoints
    Fbar = sp.diags(1.0 / np.maximum(nf, 1)) @ Avf @ Sf
    Avv = (Aev.T @ Aev).tolil()
    Avv.setdiag(0)
    Avv = Avv.tocsr()
    Rbar = sp.diags(1.0 / kk) @ (0.5 * Avv + 0.5 * sp.diags(val))
    Sv_int = sp.diags(1.0 / kk) @ (Fbar + 2 * Rbar + sp.diags(kk - 3.0))
    # boundary: 3/4 P + 1/8 (two boundary neighbours)
    Abv = sp.csr_matrix((np.ones(2 * boundary.sum()), (np.repeat(np.arange(boundary.sum()), 2), ev[boundary].ravel())), shape=(int(boundary.sum()), n))
    Bvv = (Abv.T @ Abv).tolil()
    Bvv.setdiag(0)
    Bvv = Bvv.tocsr()
    Sv_b = 0.75 * sp.identity(n) + 0.125 * Bvv
    loose = val == 0
    Sv = sp.diags((~vb & ~loose).astype(float)) @ Sv_int + sp.diags(vb.astype(float)) @ Sv_b + sp.diags(loose.astype(float))
    S = sp.vstack([Sv, Sf, Se]).tocsr()
    fp = n + np.arange(F)
    ep = n + F + fe
    nq = np.stack([
        np.stack([quads[:, 0], ep[:, 0], fp, ep[:, 3]], 1),
        np.stack([quads[:, 1], ep[:, 1], fp, ep[:, 0]], 1),
        np.stack([quads[:, 2], ep[:, 2], fp, ep[:, 1]], 1),
        np.stack([quads[:, 3], ep[:, 3], fp, ep[:, 2]], 1),
    ], 1).reshape(-1, 4)
    subdivision_matrix.last_edges = ev  # edge point k (vertex n + F + k) lies between these two vertices
    return S, nq.astype(np.int32)


def uv_subdivision(nuv, fuv):
    """Linear (not smoothed) subdivision of the UV layout that matches subdivision_matrix's quad order."""
    import scipy.sparse as sp

    F = len(fuv)
    e = np.concatenate([fuv[:, [0, 1]], fuv[:, [1, 2]], fuv[:, [2, 3]], fuv[:, [3, 0]]])
    es = np.sort(e, axis=1)
    key = es[:, 0].astype(np.int64) * nuv + es[:, 1]
    uniq, inv = np.unique(key, return_inverse=True)
    E = len(uniq)
    ev = np.stack([uniq // nuv, uniq % nuv], axis=1)
    fe = inv.reshape(4, F).T
    Sf = sp.csr_matrix((np.full(4 * F, 0.25), (np.repeat(np.arange(F), 4), fuv.ravel())), shape=(F, nuv))
    Se = sp.csr_matrix((np.full(2 * E, 0.5), (np.repeat(np.arange(E), 2), ev.ravel())), shape=(E, nuv))
    S = sp.vstack([sp.identity(nuv), Sf, Se]).tocsr()
    fp = nuv + np.arange(F)
    ep = nuv + F + fe
    nq = np.stack([
        np.stack([fuv[:, 0], ep[:, 0], fp, ep[:, 3]], 1),
        np.stack([fuv[:, 1], ep[:, 1], fp, ep[:, 0]], 1),
        np.stack([fuv[:, 2], ep[:, 2], fp, ep[:, 1]], 1),
        np.stack([fuv[:, 3], ep[:, 3], fp, ep[:, 2]], 1),
    ], 1).reshape(-1, 4)
    return S, nq.astype(np.int32)


def weld_corners(faces, fuv):
    """Unique (vertex, uv) pairs -> render vertices. Returns (vmap, uvmap, new faces)."""
    key = faces.astype(np.int64) * (int(fuv.max()) + 1) + fuv
    uniq, inv = np.unique(key.ravel(), return_inverse=True)
    k = int(fuv.max()) + 1
    return (uniq // k).astype(np.int64), (uniq % k).astype(np.int64), inv.reshape(faces.shape).astype(np.int32)
