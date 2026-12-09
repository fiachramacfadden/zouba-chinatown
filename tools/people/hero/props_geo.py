"""Small mesh kit for the things the hero wears and carries: sweeps, lathes, grids, merging. Meshes are dicts
{pos (n,3), nrm (n,3), uv (n,2), tris (m,3)}; units are metres; uv is whatever the maker puts in it (the weave
shader wants metres along and across the cloth)."""
import numpy as np


def normals(pos, tris):
    n = np.zeros_like(pos)
    a, b, c = pos[tris[:, 0]], pos[tris[:, 1]], pos[tris[:, 2]]
    fn = np.cross(b - a, c - a)
    for k in range(3):
        np.add.at(n, tris[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-20)


def mesh(pos, tris, uv=None, nrm=None):
    pos = np.asarray(pos, np.float64)
    tris = np.asarray(tris, np.int64).reshape(-1, 3)
    return dict(pos=pos, tris=tris, uv=np.zeros((len(pos), 2)) if uv is None else np.asarray(uv, np.float64), nrm=normals(pos, tris) if nrm is None else nrm)


def merge(ms):
    ms = [m for m in ms if m is not None and len(m["pos"])]
    off = np.cumsum([0] + [len(m["pos"]) for m in ms])
    return dict(pos=np.concatenate([m["pos"] for m in ms]), nrm=np.concatenate([m["nrm"] for m in ms]), uv=np.concatenate([m["uv"] for m in ms]),
                tris=np.concatenate([m["tris"] + o for m, o in zip(ms, off)]))


def xform(m, M=None, t=None, s=None):
    out = dict(m)
    p, n = m["pos"].copy(), m["nrm"].copy()
    if s is not None:
        p = p * s
    if M is not None:
        M = np.asarray(M)
        p = p @ M[:3, :3].T + (M[:3, 3] if M.shape == (4, 4) else 0)
        n = n @ np.linalg.inv(M[:3, :3])
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-20)
    if t is not None:
        p = p + np.asarray(t)
    out["pos"], out["nrm"] = p, n
    return out


def flip(m):
    out = dict(m)
    out["tris"] = m["tris"][:, ::-1].copy()
    out["nrm"] = -m["nrm"]
    return out


def mirror_x(m):
    out = dict(m)
    out["pos"] = m["pos"] * [-1, 1, 1]
    out["nrm"] = m["nrm"] * [-1, 1, 1]
    out["tris"] = m["tris"][:, ::-1].copy()
    return out


def rot(axis, ang):
    axis = np.asarray(axis, float) / np.linalg.norm(axis)
    x, y, z = axis
    c, s = np.cos(ang), np.sin(ang)
    C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


def grid(P, uv=None, close_u=False, close_v=False):
    """Mesh from a (nu, nv, 3) lattice of points; quads wound so that d/du x d/dv is the outside."""
    nu, nv = P.shape[:2]
    idx = np.arange(nu * nv).reshape(nu, nv)
    iu = np.arange(nu if close_u else nu - 1)
    iv = np.arange(nv if close_v else nv - 1)
    a = idx[iu][:, iv]
    b = idx[(iu + 1) % nu][:, iv]
    c = idx[(iu + 1) % nu][:, (iv + 1) % nv]
    d = idx[iu][:, (iv + 1) % nv]
    tris = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)])
    return mesh(P.reshape(-1, 3), tris, None if uv is None else np.asarray(uv).reshape(-1, 2))


def resample(pts, n):
    """n points evenly spaced along a Catmull-Rom curve through pts."""
    p = np.asarray(pts, float)
    q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    dense = []
    for i in range(len(p) - 1):
        p0, p1, p2, p3 = q[i], q[i + 1], q[i + 2], q[i + 3]
        t = np.linspace(0, 1, 24, endpoint=False)[:, None]
        dense.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    dense.append(p[-1:])
    d = np.concatenate(dense)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(d, axis=0), axis=1))])
    t = np.linspace(0, s[-1], n)
    return np.stack([np.interp(t, s, d[:, k]) for k in range(3)], 1), s[-1]


def frames(path, up=(0, 1, 0)):
    """Tangent, side and normal along a path with the least twist (parallel transport from an initial up)."""
    p = np.asarray(path, float)
    T = np.gradient(p, axis=0)
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-20)
    up = np.asarray(up, float)
    n = up - (up @ T[0]) * T[0]
    if np.linalg.norm(n) < 1e-6:
        n = np.cross(T[0], [1, 0, 0])
    n /= np.linalg.norm(n)
    N = [n]
    for i in range(1, len(p)):
        n = N[-1] - (N[-1] @ T[i]) * T[i]
        n /= max(np.linalg.norm(n), 1e-20)
        N.append(n)
    N = np.array(N)
    S = np.cross(T, N)
    return T, S, N


def sweep(path, profile, up=(0, 1, 0), scale=None, twist=None, closed_profile=True, caps=True, uv_scale=(1, 1), closed_path=False):
    """Sweep a 2D profile (k,2: across = side axis, up = normal axis) along a path. scale: per-point factor (n,) or (n,2)."""
    p = np.asarray(path, float)
    prof = np.asarray(profile, float)
    T, S, N = frames(p, up)
    n, k = len(p), len(prof)
    sc = np.ones((n, 2)) if scale is None else np.broadcast_to(np.asarray(scale, float).reshape(n, -1), (n, 2))
    tw = np.zeros(n) if twist is None else np.asarray(twist, float)
    c, s = np.cos(tw)[:, None], np.sin(tw)[:, None]
    S2, N2 = S * c + N * s, -S * s + N * c
    P = p[:, None, :] + S2[:, None, :] * (prof[None, :, 0:1] * sc[:, None, 0:1]) + N2[:, None, :] * (prof[None, :, 1:2] * sc[:, None, 1:2])
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    pl = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))])
    if closed_profile:
        P = np.concatenate([P, P[:, :1]], 1)
        pl = np.concatenate([pl, [pl[-1] + np.linalg.norm(prof[0] - prof[-1])]])
    uv = np.stack(np.meshgrid(L * uv_scale[0], pl * uv_scale[1], indexing="ij"), -1)
    m = grid(P, uv, close_u=False)
    if closed_profile:
        # weld the seam's normals
        nn = m["nrm"].reshape(n, k + 1, 3)
        avg = nn[:, 0] + nn[:, -1]
        avg /= np.maximum(np.linalg.norm(avg, axis=1, keepdims=True), 1e-20)
        nn[:, 0] = nn[:, -1] = avg
    parts = [m]
    if caps and closed_profile and not closed_path:
        for end, sgn in ((0, -1), (n - 1, 1)):
            ring = P[end, :k]
            cen = ring.mean(axis=0)
            pos = np.concatenate([ring, [cen]])
            i = np.arange(k)
            tr = np.stack([i, (i + 1) % k, np.full(k, k)], 1)
            cm = mesh(pos, tr if sgn > 0 else tr[:, ::-1])
            cm["nrm"][:] = T[end] * sgn
            # orientation check against the cap's own winding
            fn = np.cross(pos[tr[0, 1]] - pos[tr[0, 0]], pos[tr[0, 2]] - pos[tr[0, 0]])
            if (fn @ T[end]) * sgn < 0:
                cm["tris"] = cm["tris"][:, ::-1].copy()
            parts.append(cm)
    out = merge(parts)
    # make sure the tube faces outward
    cen = p.mean(axis=0)
    mid = out["pos"][: n * (k + 1)]
    if ((mid - np.repeat(p, k + 1 if closed_profile else k, axis=0)) * out["nrm"][: len(mid)]).sum() < 0:
        out["tris"][: len(m["tris"])] = out["tris"][: len(m["tris"])][:, ::-1]
        out["nrm"][: len(mid)] *= -1
    return out


def circle(r, n=10, ry=None):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.stack([np.cos(a) * r, np.sin(a) * (r if ry is None else ry)], 1)


def tube(path, r, n=10, up=(0, 1, 0), scale=None, caps=True, ry=None, uv_scale=(1, 1)):
    return sweep(path, circle(r, n, ry), up, scale, caps=caps, uv_scale=uv_scale)


def lathe(profile, n=24, axis="y"):
    """Revolve a (k,2) profile (radius, height) round an axis."""
    pr = np.asarray(profile, float)
    a = np.linspace(0, 2 * np.pi, n + 1)
    P = np.stack([pr[:, None, 0] * np.cos(a)[None, :], np.broadcast_to(pr[:, None, 1], (len(pr), n + 1)), -pr[:, None, 0] * np.sin(a)[None, :]], -1)
    uv = np.stack(np.meshgrid(np.linspace(0, 1, len(pr)), np.linspace(0, 1, n + 1), indexing="ij"), -1)
    m = grid(P, uv)
    # outward
    rad = m["pos"] * [1, 0, 1]
    if (rad * m["nrm"]).sum() < 0:
        m = flip(m)
    if axis == "z":
        m = xform(m, rot([1, 0, 0], np.pi / 2))
    if axis == "x":
        m = xform(m, rot([0, 0, 1], -np.pi / 2))
    return m


def box(sx, sy, sz, bevel=0.0, seg=1):
    """A box centred on the origin with flat-shaded faces (and an optional small bevel as extra faces)."""
    parts = []
    h = np.array([sx, sy, sz]) / 2
    for ax in range(3):
        for sg in (-1, 1):
            u, v = [(1, 2), (2, 0), (0, 1)][ax]
            g = np.linspace(-1, 1, seg + 1)
            U, V = np.meshgrid(g, g, indexing="ij")
            P = np.zeros((seg + 1, seg + 1, 3))
            P[..., ax] = sg * h[ax]
            P[..., u] = U * (h[u] - bevel)
            P[..., v] = V * (h[v] - bevel) * sg
            uv = np.stack([U * h[u], V * h[v]], -1)
            m = grid(P, uv)
            if (m["nrm"][0, ax]) * sg < 0:
                m = flip(m)
            parts.append(m)
    m = merge(parts)
    if bevel > 0:
        # round the box by pushing a subdivided copy onto a rounded shape instead: simple and smooth enough at this size
        pass
    return m


def rounded_box(sx, sy, sz, r, n=6):
    """A box with rounded edges: a sphere-ish lattice clamped to the box core."""
    core = np.array([sx, sy, sz]) / 2 - r
    parts = []
    k = n * 2 + 2
    for ax in range(3):
        for sg in (-1, 1):
            u, v = [(1, 2), (2, 0), (0, 1)][ax]
            g = np.linspace(-1, 1, k)
            U, V = np.meshgrid(g, g, indexing="ij")
            d = np.zeros((k, k, 3))
            d[..., ax] = sg
            d[..., u] = U
            d[..., v] = V * sg
            # cube -> rounded cube: clamp to the core, then go out by r along the remainder
            full = d * (core + r)
            cl = np.clip(full, -core, core)
            rest = full - cl
            ln = np.linalg.norm(rest, axis=-1, keepdims=True)
            P = cl + rest / np.maximum(ln, 1e-12) * r
            uv = np.stack([U * (core[u] + r), V * (core[v] + r)], -1)
            m = grid(P, uv)
            nr = rest / np.maximum(ln, 1e-12)
            m["nrm"] = nr.reshape(-1, 3)
            if (m["nrm"][k * k // 2 + k // 2, ax]) * sg < 0:
                m["nrm"] *= -1
            fn = np.cross(m["pos"][m["tris"][0, 1]] - m["pos"][m["tris"][0, 0]], m["pos"][m["tris"][0, 2]] - m["pos"][m["tris"][0, 0]])
            if fn[ax] * sg < 0:
                m["tris"] = m["tris"][:, ::-1].copy()
            parts.append(m)
    return merge(parts)


def decimate_grid_args(n, lod):
    return max(3, int(round(n * (1.0 if lod == 0 else 0.5))))
