"""Garment making for the hero pipeline: everything that is not specific to one garment.

  pose_matrices / lbs / inv_lbs   put the body in the pose the cloth is draped in, and bring the cloth back
  body_sdf                        signed distance grid of a point-and-normal surface (what the cloth collides with)
  Mesh                            a quad mesh cut from the base mesh's body-suit helper, subdivided
  constraints                     stretch, shear and bend pairs for the solver (native/cloth.c)
"""
import numpy as np
import scipy.sparse as sp
from scipy.spatial import cKDTree

import mhlib

SIDES = (("Left", "l", 1), ("Right", "r", -1))


def rot_z(deg):
    a = np.radians(deg)
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]])


def pose_matrices(skel, bones, arm_down_deg):
    """Per-bone 4x4 that takes the bind pose to the drape pose: both arms lowered about the shoulder joint."""
    M = np.tile(np.eye(4), (len(bones), 1, 1))
    for S, s, sx in SIDES:
        piv = skel[f"{S}Arm"][1][:3, 3]
        R = rot_z(-arm_down_deg * sx)
        m = np.eye(4)
        m[:3, :3] = R
        m[:3, 3] = piv - R @ piv
        for i, n in enumerate(bones):
            if n in (f"{S}Arm", f"{S}ForeArm", f"{S}Hand") or n.startswith(f"Bip01_{S[0]}_Finger"):
                M[i] = m
    return M


def top4(W):
    """The four largest weights per vertex, renormalised, as a dense matrix again (what the exported mesh will use)."""
    idx = np.argsort(-W, axis=1)[:, :4]
    w = np.take_along_axis(W, idx, axis=1)
    w = w / np.maximum(w.sum(axis=1, keepdims=True), 1e-9)
    out = np.zeros_like(W)
    np.put_along_axis(out, idx, w, axis=1)
    return out


def blend(W, M):
    return np.einsum("vb,bij->vij", W, M)


def lbs(P, W, M):
    A = blend(W, M)
    return np.einsum("vij,vj->vi", A[:, :3, :3], P) + A[:, :3, 3]


def inv_lbs(P, W, M):
    A = blend(W, M)
    return np.einsum("vij,vj->vi", np.linalg.inv(A[:, :3, :3]), P - A[:, :3, 3])


def body_sdf(points, normals, lo, hi, voxel=0.004, band=0.035):
    """Signed distance (metres, + outside) on a grid, from surface samples with outward normals.
    Returns (grid (nz, ny, nx) float32, origin). Beyond the band the value is +-band."""
    nx, ny, nz = (np.ceil((np.asarray(hi) - lo) / voxel).astype(int) + 1)
    gx = lo[0] + np.arange(nx) * voxel
    gy = lo[1] + np.arange(ny) * voxel
    gz = lo[2] + np.arange(nz) * voxel
    Z, Y, X = np.meshgrid(gz, gy, gx, indexing="ij")
    q = np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1)
    kd = cKDTree(points)
    d, i = kd.query(q, distance_upper_bound=band, workers=-1)
    hit = np.isfinite(d)
    out = np.full(len(q), max(band, 0.035), np.float32)
    pl = ((q[hit] - points[i[hit]]) * normals[i[hit]]).sum(1)
    # near the surface the tangent plane of the nearest sample is the better estimate; far away, the distance
    out[hit] = np.where(d[hit] < 0.012, pl, np.sign(pl) * d[hit])
    # voxels deep inside (no sample within the band) must read as inside: flood from the outside
    from scipy import ndimage
    g = out.reshape(nz, ny, nx)
    far = ~hit.reshape(nz, ny, nx)
    lab, n = ndimage.label(far)
    if n > 1:
        outside = np.unique(np.concatenate([lab[0].ravel(), lab[-1].ravel(), lab[:, 0].ravel(), lab[:, -1].ravel(), lab[:, :, 0].ravel(), lab[:, :, -1].ravel()]))
        inside = far & ~np.isin(lab, outside)
        g[inside] = -band
    return g, np.array(lo, float)


def sdf_union(a, b):
    return np.minimum(a, b)


class Mesh:
    """A quad mesh with per-vertex skin weights. Vertex order after subdivide(): the old vertices first."""

    def __init__(self, P, quads, W, extra=None):
        self.P, self.quads, self.W = np.asarray(P, float), np.asarray(quads, np.int32), W
        self.extra = extra or {}

    @staticmethod
    def from_group(b, v, Wm, group="helper-tights"):
        bf = b.group_faces(group)
        used = np.unique(b.faces[bf])
        re = np.full(b.n, -1)
        re[used] = np.arange(len(used))
        return Mesh(v[used], re[b.faces[bf]], Wm[used])

    def subdivide(self, times=1):
        m = self
        for _ in range(times):
            S, nq = mhlib.subdivision_matrix(len(m.P), m.quads)
            m = Mesh(S @ m.P, nq, S @ m.W, {k: S @ x for k, x in m.extra.items()})
            m.S = S
        return m

    def keep(self, face_mask):
        """Sub-mesh of the chosen faces. Returns (mesh, old vertex index of each new vertex)."""
        q = self.quads[face_mask]
        used = np.unique(q)
        re = np.full(len(self.P), -1)
        re[used] = np.arange(len(used))
        return Mesh(self.P[used], re[q], self.W[used], {k: x[used] for k, x in self.extra.items()}), used

    def edges(self):
        """Unique edges (E, 2), and how many faces use each."""
        q = self.quads
        e = np.concatenate([q[:, [0, 1]], q[:, [1, 2]], q[:, [2, 3]], q[:, [3, 0]]])
        e = np.sort(e, axis=1)
        u, c = np.unique(e, axis=0, return_counts=True)
        return u, c

    def boundary_vertices(self):
        u, c = self.edges()
        return np.unique(u[c == 1])

    def boundary_loops(self):
        """Ordered vertex loops of the open edges."""
        u, c = self.edges()
        bd = u[c == 1]
        nxt = {}
        for a, b_ in bd:
            nxt.setdefault(a, []).append(b_)
            nxt.setdefault(b_, []).append(a)
        seen, loops = set(), []
        for start in nxt:
            if start in seen:
                continue
            loop, prev, cur = [start], None, start
            seen.add(start)
            while True:
                cand = [x for x in nxt[cur] if x != prev and x not in seen]
                if not cand:
                    break
                prev, cur = cur, cand[0]
                loop.append(cur)
                seen.add(cur)
            loops.append(np.array(loop))
        return loops

    def normals(self, P=None):
        return mhlib.tri_normals(self.P if P is None else P, mhlib.quads_to_tris(self.quads))

    def adjacency(self):
        u, _ = self.edges()
        n = len(self.P)
        return sp.coo_matrix((np.ones(len(u) * 2), (np.concatenate([u[:, 0], u[:, 1]]), np.concatenate([u[:, 1], u[:, 0]]))), shape=(n, n)).tocsr()

    def smooth(self, x, iters=1, lam=0.5, fixed=None):
        """Laplacian smoothing of a per-vertex array over the mesh."""
        A = self.adjacency()
        deg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
        x = np.asarray(x, float).copy()
        for _ in range(iters):
            avg = (A @ x) / (deg[:, None] if x.ndim > 1 else deg)
            new = x + lam * (avg - x)
            if fixed is not None:
                new[fixed] = x[fixed]
            x = new
        return x


def constraints(mesh, rest_P, stretch=1e-8, shear=3e-6, bend=4e-4):
    """Pairs, rest lengths and compliances: quad edges (stretch), diagonals (shear) and, through every vertex,
    its opposite neighbours (bend)."""
    q = mesh.quads
    u, _ = mesh.edges()
    diag = np.concatenate([q[:, [0, 2]], q[:, [1, 3]]])
    # opposite neighbours: pairs of a vertex's neighbours that do not share a face with each other through it
    n = len(mesh.P)
    A = mesh.adjacency().tolil()
    face_pair = set()
    for f in q:
        for i in range(4):
            a, b_ = f[(i + 3) % 4], f[(i + 1) % 4]  # the two neighbours of f[i] inside this face
            face_pair.add((f[i], min(a, b_), max(a, b_)))
    bends = []
    for i in range(n):
        nb = A.rows[i]
        if len(nb) < 3 or len(nb) > 5:
            continue
        for ai in range(len(nb)):
            for bi in range(ai + 1, len(nb)):
                a, b_ = nb[ai], nb[bi]
                if (i, min(a, b_), max(a, b_)) in face_pair:
                    continue
                # opposite means roughly in line through i
                da, db = rest_P[a] - rest_P[i], rest_P[b_] - rest_P[i]
                if (da * db).sum() < -0.5 * np.linalg.norm(da) * np.linalg.norm(db):
                    bends.append((a, b_))
    bends = np.array(bends, np.int32).reshape(-1, 2)
    cons = np.concatenate([u, diag, bends]).astype(np.int32)
    rest = np.linalg.norm(rest_P[cons[:, 0]] - rest_P[cons[:, 1]], axis=1)
    comp = np.concatenate([np.full(len(u), stretch), np.full(len(diag), shear), np.full(len(bends), bend)])
    # shuffle so the solver does not sweep the mesh in one direction
    o = np.random.default_rng(1).permutation(len(cons))
    return cons[o], rest[o], comp[o]


class Polar:
    """A body part's surface as radius over (angle, height) round a straight axis, for building loose envelopes."""

    def __init__(self, pts, origin, axis, ref, n_ang=96, step=0.006, t_range=None):
        self.o, self.a = np.asarray(origin, float), np.asarray(axis, float) / np.linalg.norm(axis)
        r0 = np.asarray(ref, float) - (np.asarray(ref, float) @ self.a) * self.a
        self.e1 = r0 / np.linalg.norm(r0)
        self.e2 = np.cross(self.a, self.e1)
        t, th, r = self.coords(pts)
        self.t0, self.t1 = (t.min(), t.max()) if t_range is None else t_range
        self.step, self.n_ang = step, n_ang
        nt = int(np.ceil((self.t1 - self.t0) / step)) + 1
        tab = np.full((nt, n_ang), np.nan)
        ti = np.clip(((t - self.t0) / step).round().astype(int), 0, nt - 1)
        ai = (((th / (2 * np.pi)) % 1.0) * n_ang).astype(int) % n_ang
        ok = (t >= self.t0 - step) & (t <= self.t1 + step)
        flat = np.full(nt * n_ang, -1.0)
        np.maximum.at(flat, ti[ok] * n_ang + ai[ok], r[ok])
        tab = flat.reshape(nt, n_ang)
        tab[tab < 0] = np.nan
        # fill gaps round the ring, then along the axis
        for row in tab:
            good = ~np.isnan(row)
            if good.sum() >= 3:
                idx = np.arange(n_ang)
                row[~good] = np.interp(idx[~good], np.concatenate([idx[good] - n_ang, idx[good], idx[good] + n_ang]), np.tile(row[good], 3))
        for c in range(n_ang):
            col = tab[:, c]
            good = ~np.isnan(col)
            if good.any():
                col[~good] = np.interp(np.arange(nt)[~good], np.arange(nt)[good], col[good])
        from scipy import ndimage
        self.tab = ndimage.gaussian_filter(np.nan_to_num(tab), (1.2, 1.5), mode=("nearest", "wrap"))

    def coords(self, p):
        d = np.asarray(p, float) - self.o
        t = d @ self.a
        x, y = d @ self.e1, d @ self.e2
        return t, np.arctan2(y, x), np.hypot(x, y)

    def point(self, t, th, r):
        return self.o + np.outer(t, self.a) + (np.cos(th) * r)[:, None] * self.e1 + (np.sin(th) * r)[:, None] * self.e2

    def radius(self, t, th, tab=None):
        from scipy import ndimage
        tab = self.tab if tab is None else tab
        ti = np.clip((t - self.t0) / self.step, 0, tab.shape[0] - 1)
        ai = ((th / (2 * np.pi)) % 1.0) * self.n_ang
        return ndimage.map_coordinates(tab, [ti, ai], order=1, mode="grid-wrap")

    def hull_rows(self, tab=None):
        """Each ring replaced by its convex hull (cloth bridges hollows)."""
        tab = self.tab if tab is None else tab
        from scipy.spatial import ConvexHull
        th = (np.arange(self.n_ang) + 0.5) / self.n_ang * 2 * np.pi
        out = tab.copy()
        for k, row in enumerate(tab):
            pts = np.stack([np.cos(th) * row, np.sin(th) * row], 1)
            try:
                h = ConvexHull(pts)
            except Exception:
                continue
            hv = pts[h.vertices]
            ang = np.arctan2(hv[:, 1], hv[:, 0])
            o = np.argsort(ang)
            hv, ang = hv[o], ang[o]
            # radius of the hull polygon along each direction
            a2 = np.concatenate([ang, ang[:1] + 2 * np.pi])
            h2 = np.concatenate([hv, hv[:1]])
            tq = np.where(th < ang[0], th + 2 * np.pi, th)
            j = np.clip(np.searchsorted(a2, tq) - 1, 0, len(hv) - 1)
            p0, p1 = h2[j], h2[j + 1]
            dirs = np.stack([np.cos(th), np.sin(th)], 1)
            e = p1 - p0
            den = dirs[:, 0] * e[:, 1] - dirs[:, 1] * e[:, 0]
            num = p0[:, 0] * e[:, 1] - p0[:, 1] * e[:, 0]
            hr = np.where(np.abs(den) > 1e-9, num / np.where(np.abs(den) > 1e-9, den, 1), row)
            out[k] = np.where((hr >= row - 1e-6) & (hr <= row.max() * 1.02), hr, row)
        return out


# ------------------------------------------------------------------------------------------------ unwrapping

TILE = 0.16  # metres of cloth one repeat of a print covers


def wrap(a):
    return (a + np.pi) % (2 * np.pi) - np.pi


class Pattern:
    """A draped garment with its pattern coordinates: every face belongs to a panel, and every face corner has a
    position on that panel in metres (u across the cloth, v up the cloth). The print is laid in these
    coordinates, so it has its true size everywhere and breaks at the seams as a sewn garment's does."""

    def __init__(self, mesh, panel, angle, height, radius, seam_at=None):
        """panel: per face id. angle: (n_panels, n_vertices) angle of each vertex round its panel's axis, already
        turned so the seam is at +-pi. height: (n_panels, n_vertices) metres up the panel. radius: per panel."""
        q = mesh.quads
        F = len(q)
        a = angle[panel[:, None], q]  # (F, 4)
        ref = a[:, :1]
        a = ref + wrap(a - ref)
        mean = a.mean(axis=1, keepdims=True)
        a = a - 2 * np.pi * np.round(mean / (2 * np.pi))  # every face's centre within (-pi, pi]
        u = a * np.asarray(radius)[panel][:, None]
        v = height[panel[:, None], q]
        key = np.stack([q.ravel().astype(np.int64), np.repeat(panel, 4).astype(np.int64), np.round(u.ravel() * 2e4).astype(np.int64)], 1)
        uniq, inv = np.unique(key, axis=0, return_inverse=True)
        self.fuv = inv.reshape(F, 4).astype(np.int32)
        self.uv = np.zeros((len(uniq), 2))
        self.uv[inv] = np.stack([u.ravel(), v.ravel()], 1)
        self.mesh, self.panel = mesh, np.asarray(panel)

    def subdivide(self, times=1):
        m, fuv, uv, panel = self.mesh, self.fuv, self.uv, self.panel
        for _ in range(times):
            S, nq = mhlib.subdivision_matrix(len(m.P), m.quads)
            Su, nfuv = mhlib.uv_subdivision(len(uv), fuv)
            m = Mesh(S @ m.P, nq, S @ m.W, {k: S @ x for k, x in m.extra.items()})
            fuv, uv, panel = nfuv, Su @ uv, np.repeat(panel, 4)
        out = Pattern.__new__(Pattern)
        out.mesh, out.fuv, out.uv, out.panel = m, fuv, uv, panel
        return out

    def render(self):
        """Render vertices (one per position-and-pattern-corner): dict with pos, W, uvm (metres), quads, panel."""
        m = self.mesh
        vmap, uvmap, rq = mhlib.weld_corners(m.quads, self.fuv)
        nrm = m.normals()
        vpanel = np.zeros(len(vmap), int)
        vpanel[rq.ravel()] = np.repeat(self.panel, 4)
        return dict(pos=m.P[vmap], nrm=nrm[vmap], W=m.W[vmap], uvm=self.uv[uvmap], quads=rq, panel=self.panel, vpanel=vpanel, vsrc=vmap)


def atlas(r, pad=0.012, extra_rows=()):
    """Lay the panels out in one square: (uv1 per render vertex in 0..1 with v down, metres per uv unit, boxes).
    extra_rows: [(name, width_m, height_m)] of further strips to reserve room for (collar, placket...)."""
    boxes = []
    for p in np.unique(r["vpanel"]):
        m = r["vpanel"] == p
        lo, hi = r["uvm"][m].min(0), r["uvm"][m].max(0)
        boxes.append([f"panel{p}", lo, hi - lo])
    items = [(n, w, h) for n, lo, (w, h) in [(b[0], b[1], b[2]) for b in boxes]] + list(extra_rows)
    width = max(max(w for _, w, _ in items) + 2 * pad, np.sqrt(sum((w + 2 * pad) * (h + 2 * pad) for _, w, h in items)) * 1.16)
    # shelves: widest first
    order = sorted(range(len(items)), key=lambda i: -items[i][2])
    x = y = shelf = 0.0
    place = {}
    for i in order:
        n, w, h = items[i]
        if x + w + 2 * pad > width + 1e-9:
            x, y, shelf = 0.0, y + shelf, 0.0
        place[n] = (x + pad, y + pad)
        x += w + 2 * pad
        shelf = max(shelf, h + 2 * pad)
    size = max(width, y + shelf)
    layout = dict(size=size, panels={int(b[0][5:]): (place[b[0]][0], place[b[0]][1], b[1][0], b[1][1] + b[2][1]) for b in boxes})
    return atlas_apply(r, layout), size, layout


def atlas_apply(r, layout):
    """Second UV set of a render surface from a layout made by atlas() (so every level of detail shares the maps)."""
    uv1 = np.zeros((len(r["pos"]), 2))
    for p, (ox, oy, u0, vtop) in layout["panels"].items():
        m = r["vpanel"] == p
        uv1[m, 0] = (ox + r["uvm"][m, 0] - u0) / layout["size"]
        uv1[m, 1] = (oy + (vtop - r["uvm"][m, 1])) / layout["size"]  # v down: the top of the panel first
    return np.clip(uv1, 0, 1)


def coarsen(pattern, n_coarse_src, src_vert, src_face):
    """The garment one subdivision coarser, for a lower level of detail: every quad of the level below whose four
    children were all kept. pattern: the fine Pattern; src_vert / src_face: where its vertices and faces came from
    in the uncut subdivided mesh (children of face f are 4f .. 4f+3, old vertices keep their index)."""
    m = pattern.mesh
    parent = src_face // 4
    child = src_face % 4
    order = np.lexsort((child, parent))
    par_s, ch_s = parent[order], child[order]
    full = np.nonzero((np.bincount(par_s, minlength=par_s.max() + 1) == 4))[0]
    first = np.searchsorted(par_s, full)
    idx = order[first[:, None] + np.arange(4)[None, :]]  # (n, 4): fine faces of each kept parent, by child number
    quads = m.quads[idx, 0]  # corner 0 of child i is the parent's own corner i
    fuv = pattern.fuv[idx, 0]
    used = np.unique(quads)
    re = np.full(len(m.P), -1)
    re[used] = np.arange(len(used))
    cm = Mesh(m.P[used], re[quads], m.W[used], {k: x[used] for k, x in m.extra.items()})
    out = Pattern.__new__(Pattern)
    uu = np.unique(fuv)
    ru = np.full(len(pattern.uv), -1)
    ru[uu] = np.arange(len(uu))
    out.mesh, out.fuv, out.uv, out.panel = cm, ru[fuv].astype(np.int32), pattern.uv[uu], pattern.panel[idx[:, 0]]
    return out
