"""Fit a sparse Catmull-Clark cage to the measured skin.

The measured network (export_chart.ts) is right to +-12..50 mm (REFS.md grades) but, interpolated densely, it
prints that noise as ripples in the reflections. A production surface comes from a sparse cage: here one cage
line on every key row and feature column of the network and one between each pair (about 65 x 23 per half),
creased on the measured creases. The cage is solved by least squares so that its limit surface (subdivision is
linear in the cage) lies on the measured skin, with closest-point correspondences re-found a few times so the
surface may slide along itself, plus a small bending term on the cage. Detail shorter than a cage span cannot be
represented, which is the point: the panels come out taut."""
import json, os
import numpy as np
import bpy
from scipy.spatial import cKDTree
import scipy.sparse as sp, scipy.sparse.linalg as sl
from blx import g2b, mesh_obj


class Chart:
    def __init__(self, path):
        raw = open(path, 'rb').read()
        h = json.loads(raw[:4096].decode())
        self.h = h
        NU, NV = h['NU'], h['NV']
        o = 4096
        self.P = np.frombuffer(raw, np.float32, NU * NV * 3, o).reshape(NU, NV, 3).astype(float); o += NU * NV * 12
        self.R = np.frombuffer(raw, np.uint8, NU * NV, o).reshape(NU, NV); o += NU * NV
        self.D = np.frombuffer(raw, np.float32, NU * NV, o).reshape(NU, NV).astype(float)
        self.regions = h['regions']
        self.tree = None

    def at(self, I, J):
        """Skin point (game frame) at chart (I, J), bilinear in the raster."""
        h = self.h
        a = np.clip(np.asarray(I, float) / h['I1'] * (h['NU'] - 1), 0, h['NU'] - 1.000001)
        b = np.clip(np.asarray(J, float) / h['J1'] * (h['NV'] - 1), 0, h['NV'] - 1.000001)
        a0, b0 = np.floor(a).astype(int), np.floor(b).astype(int)
        fa, fb = (a - a0)[..., None], (b - b0)[..., None]
        P = self.P
        return (P[a0, b0] * (1 - fa) * (1 - fb) + P[a0 + 1, b0] * fa * (1 - fb) + P[a0, b0 + 1] * (1 - fa) * fb + P[a0 + 1, b0 + 1] * fa * fb)

    def kdtree(self):
        if self.tree is None:
            self.tree = cKDTree(self.P.reshape(-1, 3))
        return self.tree

    def lookup(self, X):
        """Nearest skin samples of game-frame points X (x folded onto the left half): index, region, inside distance, chart (I, J)."""
        Xf = np.array(X, float); Xf[:, 0] = np.abs(Xf[:, 0])
        d, k = self.kdtree().query(Xf)
        NV = self.h['NV']
        a, b = k // NV, k % NV
        I = a / (self.h['NU'] - 1) * self.h['I1']; J = b / (NV - 1) * self.h['J1']
        return k, self.R.reshape(-1)[k], self.D.reshape(-1)[k], I, J, d


def cage_lines(C, extra=1):
    """Chart positions of the cage lines: every key line and `extra` evenly between neighbours."""
    nI = len(C['rows']); nJ = 12
    rows = []
    for I in range(nI - 1):
        rows += [I + k / (extra + 1) for k in range(extra + 1)]
    rows.append(nI - 1)
    cols = []
    for J in range(nJ - 1):
        cols += [J + k / (extra + 1) for k in range(extra + 1)]
    cols.append(nJ - 1)
    return np.array(rows, float), np.array(cols, float)


def crease_lookup(C):
    """Sharpness along key column J over a chart row interval, and along key row I over a column interval,
    from the fine-net crease tables."""
    rp, cp = np.array(C['rowPos']), np.array(C['colPos'])
    cc, cr = C['creaseCol'], C['creaseRow']
    def col(J, i0, i1):
        j = int(np.argmin(abs(cp - J)))
        if abs(cp[j] - J) > 1e-6:
            return 0.0
        mids = (rp[:-1] + rp[1:]) / 2
        sel = (mids >= i0 - 1e-9) & (mids <= i1 + 1e-9)
        v = np.array(cc[j])[sel]
        return float(v.mean()) if len(v) else 0.0
    def row(I, j0, j1):
        i = int(np.argmin(abs(rp - I)))
        if abs(rp[i] - I) > 1e-6:
            return 0.0
        mids = (cp[:-1] + cp[1:]) / 2
        sel = (mids >= j0 - 1e-9) & (mids <= j1 + 1e-9)
        v = np.array(cr[i])[sel]
        return float(v.mean()) if len(v) else 0.0
    return col, row


def make_cage(chart, C, extra=1, name='body', crease_scale=1.0):
    """Full (both halves) cage mesh; the right half mirrors the left, the centre column is shared. Topology does
    not depend on positions (no merge), so the subdivision is a fixed linear map."""
    rI, cJ = cage_lines(C, extra)
    nr, nc = len(rI), len(cJ)
    II, JJ = np.meshgrid(rI, cJ, indexing='ij')
    X = chart.at(II, JJ)
    X[:, 0, 0] = 0
    nfull = nr * nc + nr * (nc - 1)
    def fid(i, jj):  # jj in -(nc-1)..(nc-1); negative = right half (x < 0)
        return i * nc + jj if jj >= 0 else nr * nc + i * (nc - 1) + (-jj - 1)
    V = np.zeros((nfull, 3)); uv = np.zeros((nfull, 2))
    for i in range(nr):
        for jj in range(-(nc - 1), nc):
            p = X[i, abs(jj)].copy()
            if jj < 0: p[0] = -p[0]
            V[fid(i, jj)] = p
            uv[fid(i, jj)] = (0.5 + 0.5 * jj / (nc - 1) * (1 if jj >= 0 else 1), rI[i] / rI[-1])
    faces = []
    for i in range(nr - 1):
        for jj in range(-(nc - 1), nc - 1):
            faces.append((fid(i, jj), fid(i, jj + 1), fid(i + 1, jj + 1), fid(i + 1, jj)))
    ob = mesh_obj(name, g2b(V), faces, uvs=uv)
    me = ob.data
    p = me.polygons[(nr // 2) * (2 * nc - 2) + nc]
    if p.normal.z < 0:
        for q in me.polygons:
            q.flip()
    colS, rowS = crease_lookup(C)
    cr = me.attributes.get('crease_edge') or me.attributes.new('crease_edge', 'FLOAT', 'EDGE')
    ek = {tuple(sorted(e.vertices)): e.index for e in me.edges}
    vals = np.zeros(len(me.edges))
    for jj in range(-(nc - 1), nc):
        j = abs(jj)
        for i in range(nr - 1):
            s = colS(cJ[j], rI[i], rI[i + 1])
            if s > 0:
                vals[ek[tuple(sorted((fid(i, jj), fid(i + 1, jj))))]] = min(1.0, s * crease_scale)
    for i in range(nr):
        for jj in range(-(nc - 1), nc - 1):
            j0, j1 = sorted((abs(jj), abs(jj + 1)))
            s = rowS(rI[i], cJ[j0], cJ[j1])
            if s > 0:
                vals[ek[tuple(sorted((fid(i, jj), fid(i, jj + 1))))]] = min(1.0, s * crease_scale)
    cr.data.foreach_set('value', vals)
    ob['nr'], ob['nc'] = nr, nc
    # half -> full maps (index of the half vertex, x sign)
    Q = np.zeros(nfull, int); sg = np.ones(nfull)
    for i in range(nr):
        for jj in range(-(nc - 1), nc):
            Q[fid(i, jj)] = i * nc + abs(jj); sg[fid(i, jj)] = -1 if jj < 0 else 1
    ob['fid'] = None
    return ob, X, (rI, cJ, Q, sg, fid)


def _eval_coords(ob, level):
    s = ob.modifiers.get('subd') or ob.modifiers.new('subd', 'SUBSURF')
    s.levels = level; s.render_levels = level; s.use_creases = True; s.boundary_smooth = 'PRESERVE_CORNERS'
    s.use_limit_surface = True; s.quality = 3
    dg = bpy.context.evaluated_depsgraph_get()
    me = ob.evaluated_get(dg).data
    out = np.zeros(len(me.vertices) * 3)
    me.vertices.foreach_get('co', out)
    return out.reshape(-1, 3)


def subdivision_matrix(ob, fid, level=3):
    """Sparse S (full limit vertices x full cage vertices), found by pushing basis vectors through the modifier:
    cage vertices coloured so that same-coloured ones never share support; a second pass labels them."""
    me = ob.data
    n = len(me.vertices)
    base = np.zeros(n * 3); me.vertices.foreach_get('co', base)
    nr, nc = ob['nr'], ob['nc']
    rows, cols, vals = [], [], []
    m = None
    for a in range(5):
        for b in range(5):
            g = [fid(i, jj) for i in range(a, nr, 5) for jj in range(-(nc - 1), nc) if (jj + nc) % 5 == b]
            co = np.zeros((n, 3)); co[g, 0] = 1.0; co[g, 1] = np.arange(1, len(g) + 1)
            me.vertices.foreach_set('co', co.ravel()); me.update()
            E = _eval_coords(ob, level)
            m = len(E)
            nz = np.nonzero(np.abs(E[:, 0]) > 1e-10)[0]
            lab = np.rint(E[nz, 1] / E[nz, 0]).astype(int) - 1
            ok = (lab >= 0) & (lab < len(g))
            rows += list(nz[ok]); cols += [g[l] for l in lab[ok]]; vals += list(E[nz[ok], 0])
    me.vertices.foreach_set('co', base); me.update()
    return sp.csr_matrix((vals, (rows, cols)), shape=(m, n))


def fit_cage(ob, chart, maps, level=3, iters=4, bend=2e-3, anchor=0.0):
    """Least-squares fit of the (half) cage so the full limit surface lies on the measured skin, closest points
    re-found each iteration. Returns rms and max distance (m)."""
    rI, cJ, Q, sg, fid = maps
    nr, nc = ob['nr'], ob['nc']
    nh = nr * nc
    S = subdivision_matrix(ob, fid, level)
    nfull = len(Q)
    Pq = sp.csr_matrix((np.ones(nfull), (np.arange(nfull), Q)), shape=(nfull, nh))
    Px = sp.csr_matrix((sg, (np.arange(nfull), Q)), shape=(nfull, nh))
    Sy = (S @ Pq).tocsr(); Sx = (S @ Px).tocsr()
    me = ob.data
    full = np.zeros(nfull * 3); me.vertices.foreach_get('co', full); full = full.reshape(-1, 3)
    c = np.zeros((nh, 3))
    for i in range(nr):
        for j in range(nc):
            c[i * nc + j] = full[fid(i, j)]
    c0 = c.copy()
    cr = np.zeros(len(me.edges)); me.attributes['crease_edge'].data.foreach_get('value', cr)
    ek = {tuple(sorted(e.vertices)): cr[e.index] for e in me.edges}
    E = lambda a, b: ek.get(tuple(sorted((fid(*a), fid(*b)))), 0)
    R, Cc, Vv = [], [], []; e = 0
    for i in range(nr):
        for j in range(nc):
            k = i * nc + j
            if 0 < j < nc - 1 and max(E((i, j), (i + 1, j)) if i < nr - 1 else 0, E((i, j), (i - 1, j)) if i > 0 else 0) < 0.3:
                R += [e] * 3; Cc += [k - 1, k, k + 1]; Vv += [1, -2, 1]; e += 1
            if 0 < i < nr - 1 and max(E((i, j), (i, j + 1)) if j < nc - 1 else 0, E((i, j), (i, j - 1)) if j > 0 else 0) < 0.3:
                R += [e] * 3; Cc += [k - nc, k, k + nc]; Vv += [1, -2, 1]; e += 1
    B = sp.csr_matrix((Vv, (R, Cc)), shape=(e, nh))
    print('bend terms', e, 'cage', nh)
    hold = np.zeros(nh, bool)
    hold[:nc] = True; hold[(nr - 1) * nc:] = True; hold[np.arange(nr) * nc + nc - 1] = True
    W = sp.diags(np.where(hold, 50.0, anchor))
    def limit(c):
        return np.stack([Sx @ c[:, 0], Sy @ c[:, 1], Sy @ c[:, 2]], 1)
    for it in range(iters + 1):
        L = limit(c)
        Lg = np.stack([L[:, 0], L[:, 2], -L[:, 1]], 1)
        k, _, _, _, _, d = chart.lookup(Lg)
        print('fit iter', it, 'rms %.4f max %.4f m' % (np.sqrt((d ** 2).mean()), d.max()))
        if it == iters:
            break
        T = chart.P.reshape(-1, 3)[k].copy(); T[:, 0] *= np.sign(Lg[:, 0] + 1e-12)
        Tb = np.stack([T[:, 0], -T[:, 2], T[:, 1]], 1)
        for a, Sa in enumerate((Sx, Sy, Sy)):
            A = (Sa.T @ Sa + bend * (B.T @ B) + W).tocsc()
            c[:, a] = sl.spsolve(A, Sa.T @ Tb[:, a] + W @ c0[:, a])
        c[np.arange(nr) * nc, 0] = 0.0
        print('  moved rms %.4f, bending %.3e, data diag %.3e' % (np.sqrt(((c - c0) ** 2).sum(1).mean()), np.abs(B @ c).mean(), (Sy.T @ Sy).diagonal().mean()))
    for f in range(nfull):
        p = c[Q[f]].copy(); p[0] *= sg[f]; full[f] = p
    me.vertices.foreach_set('co', full.ravel()); me.update()
    return float(np.sqrt((d ** 2).mean())), float(d.max())
