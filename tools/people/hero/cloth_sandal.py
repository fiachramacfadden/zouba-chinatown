"""A comfort sandal built round a foot of the body mesh: a cushioned sole cut to the footprint with a moulded,
rimmed footbed, and two wide webbing straps that follow the top of the foot and close with a hook-and-loop tab.
Everything is measured off the foot, so it fits any character."""
import numpy as np
from scipy import ndimage

import cloth_trim as ct
import mhlib
import native

SOLE = 0.020  # metres the sole lifts the foot off the ground


def build(body, S, s, sx):
    """Returns {'sole': surface, 'straps': surface} for one foot, in the body's bind pose, with the ground at -SOLE."""
    J = body.J
    ank, toe = J(f"joint-{s}-ankle"), J(f"joint-{s}-toe-2-3")
    f = toe - ank
    f[1] = 0
    f /= np.linalg.norm(f)
    r = np.cross([0, 1.0, 0], f)  # to the foot's own right when seen from above... sign fixed below
    wfoot = body.w(body.W, f"{S}Foot", f"{S}ToeBase")
    m = (wfoot > 0.5) & (body.P[:, 0] * sx > 0) & (body.P[:, 1] < 0.11)
    FP = body.P[m]
    vid = np.nonzero(m)[0]
    re = np.full(len(body.P), -1)
    re[vid] = np.arange(len(vid))
    ft = body.tris[(re[body.tris] >= 0).all(axis=1)]
    ftris = re[ft]
    o = np.array([ank[0], 0.0, ank[2]])
    a = (FP - o) @ f
    c = (FP - o) @ r
    a0, a1 = a.min() - 0.007, a.max() + 0.011
    n_a = 56
    aa = np.linspace(a0, a1, n_a)
    low = FP[:, 1] < 0.035
    lo_c, hi_c = np.zeros(n_a), np.zeros(n_a)
    for i, av in enumerate(aa):
        sel = low & (np.abs(a - av) < 0.008)
        if sel.sum() < 3:
            sel = low & (np.abs(a - av) < 0.02)
        lo_c[i], hi_c[i] = c[sel].min(), c[sel].max()
    # the sole is a smoothed, slightly generous version of the footprint, rounded at toe and heel
    lo_c = ndimage.gaussian_filter1d(lo_c, 2.0) - 0.005
    hi_c = ndimage.gaussian_filter1d(hi_c, 2.0) + 0.005
    mid = (lo_c + hi_c) / 2
    half = (hi_c - lo_c) / 2
    t = (aa - a0) / (a1 - a0)
    round_ = np.sqrt(np.clip(1 - np.clip((0.07 - t) / 0.07, 0, 1) ** 2, 0, 1)) * np.sqrt(np.clip(1 - np.clip((t - 0.90) / 0.10, 0, 1) ** 2, 0, 1))
    half = np.maximum(half * np.maximum(round_, 0.32), 0.004)
    # ---- sole: top (footbed), rim, side wall, bottom
    n_c = 15
    cc = np.linspace(-1, 1, n_c)
    A, Cn = np.meshgrid(aa, cc, indexing="ij")
    Cw = mid[:, None] + half[:, None] * Cn
    top_xy = o + A[..., None] * f + Cw[..., None] * r
    # footbed height: just under the sole of the foot (so the arch is supported), with a raised rim
    org = top_xy.reshape(-1, 3) + np.array([0, -0.05, 0])
    hit = native.raycast(body.P[vid], ftris, org, np.tile([0, 1.0, 0], (len(org), 1)), 0.2).reshape(n_a, n_c)
    under = np.clip(hit - 0.05, 0.0, 0.011)
    under[hit >= 0.2] = 0.0
    under = ndimage.gaussian_filter(under, 1.0)
    rim = 0.0045 * np.abs(Cn) ** 6 + 0.003 * np.clip((0.10 - t) / 0.10, 0, 1)[:, None] ** 2  # edge lip and heel cup
    ytop = under - 0.0012 + rim
    top = top_xy.copy()
    top[..., 1] = ytop
    # wall: from the rim outward and down, the midsole bulging a little, to the outsole, then the flat bottom
    def ring(scale_out, y):
        Cr = mid[:, None] + (half[:, None] + scale_out) * np.sign(Cn[:, [0, -1]])
        p = o + A[:, [0, -1], None] * f + Cr[..., None] * r
        p[..., 1] = y
        return p  # (n_a, 2, 3): left and right edge
    rows_side = [(0.0, None), (0.0018, 0.000), (0.0026, -0.006), (0.0022, -0.013), (0.0030, -0.0145), (0.0030, -0.019), (0.0015, -SOLE)]
    surf = []
    for side_i in (0, 1):
        cols = []
        for so, y in rows_side:
            p = ring(so, 0.0)[:, side_i]
            p[:, 1] = top[:, 0 if side_i == 0 else -1, 1] if y is None else y
            cols.append(p)
        surf.append(np.stack(cols, 1))  # (n_a, rows, 3)
    # the outsole: chevron grooves 2.5 mm deep across the ball and heel, a smooth waist between them, worn
    # shallower under the heel's outer edge and the ball (where a sole wears first)
    aa2 = np.linspace(a0, a1, n_a * 4)
    bot_c = np.linspace(-1, 1, 25)
    Ab, Cb = np.meshgrid(aa2, bot_c, indexing="ij")
    mid2, half2 = np.interp(aa2, aa, mid), np.interp(aa2, aa, half)
    bot = o + Ab[..., None] * f + (mid2[:, None] + (half2[:, None] + 0.0015) * Cb)[..., None] * r
    tt = (Ab - a0) / (a1 - a0)
    zone = np.clip(1 - np.abs(tt - 0.25) / 0.2, 0, 1) + np.clip(1 - np.abs(tt - 0.74) / 0.22, 0, 1)
    wave = np.sin((Ab + 0.006 * np.abs(Cb)) * 2 * np.pi / 0.011)
    groove = np.clip((wave - 0.25) / 0.25, 0, 1) * np.clip(zone * 3, 0, 1) * (np.abs(Cb) < 0.9)
    worn = 1 - 0.6 * np.exp(-(((tt - 0.06) / 0.08) ** 2 + ((Cb * sx - 0.6) / 0.5) ** 2)) - 0.4 * np.exp(-(((tt - 0.72) / 0.1) ** 2 + (Cb / 0.7) ** 2))
    bot[..., 1] = -SOLE + 0.0025 * groove * np.clip(worn, 0.15, 1)
    P, T, col, uv = [], [], [], []
    k = 0

    def add(grid, colour, uvs):
        nonlocal k
        g = np.asarray(grid)
        P.append(g.reshape(-1, 3)); T.append(ct.grid_mesh(g) + k); col.append(np.broadcast_to(colour, (g.shape[0] * g.shape[1], 3)).copy()); uv.append(uvs.reshape(-1, 2))
        k += g.shape[0] * g.shape[1]

    tan, mid_col, rubber = np.array([0.40, 0.29, 0.20]), np.array([0.075, 0.06, 0.05]), np.array([0.03, 0.028, 0.027])
    # the footbed darkens where the foot presses and sweats (heel, ball, toes), and pales toward the rim
    press = np.clip(1 - (hit - 0.05) / 0.004, 0, 1) * (hit < 0.2)
    press = ndimage.gaussian_filter(press, 1.2)[..., None]
    bed = tan[None, None, :] * (1 - 0.45 * press) * (1 - 0.15 * (np.abs(Cn) ** 4)[..., None])
    P.append(top.reshape(-1, 3)); T.append(ct.grid_mesh(top) + k); col.append(bed.reshape(-1, 3)); uv.append(np.stack([A, Cw], -1).reshape(-1, 2) / 0.04); k += top.shape[0] * top.shape[1]
    for side_i in (0, 1):
        g = surf[side_i]
        cs = np.stack([tan * 0.8, mid_col, mid_col, mid_col, rubber, rubber, rubber])
        cg = np.broadcast_to(cs[None, :, :], g.shape).copy()
        P.append(g.reshape(-1, 3)); T.append(ct.grid_mesh(g) + k); col.append(cg.reshape(-1, 3))
        uu = np.stack([np.broadcast_to(aa[:, None], g.shape[:2]), g[..., 1]], -1) / 0.04
        uv.append(uu.reshape(-1, 2)); k += g.shape[0] * g.shape[1]
    k_bot = k
    add(bot, rubber, np.stack([Ab, mid2[:, None] + half2[:, None] * Cb], -1) / 0.04)
    col[-1][:] = rubber[None, :] * (1 - 0.55 * groove.reshape(-1, 1)) + np.array([0.035, 0.03, 0.024])[None, :] * (0.25 + 0.75 * (1 - np.clip(worn, 0, 1)).reshape(-1, 1))  # dust in the grooves, scuffed where worn
    # the blunt ends at toe and heel: the same wall, run across
    for e in (0, -1):
        cols = []
        for so, y in rows_side:
            Cr = mid[e] + (half[e] + so) * cc
            p = o + aa[e] * f + np.outer(Cr, r) + f * (so * (1 if e else -1))
            p[:, 1] = top[e, :, 1] if y is None else y
            cols.append(p)
        g = np.stack(cols, 1)
        cs = np.stack([tan * 0.8, mid_col, mid_col, mid_col, rubber, rubber, rubber])
        P.append(g.reshape(-1, 3)); T.append(ct.grid_mesh(g) + k); col.append(np.broadcast_to(cs[None, :, :], g.shape).reshape(-1, 3))
        uv.append((np.stack([np.broadcast_to(cc[:, None] * half[e], g.shape[:2]), g[..., 1]], -1) / 0.04).reshape(-1, 2)); k += g.shape[0] * g.shape[1]
    P = np.concatenate(P)
    T = np.concatenate(T)
    sole = dict(pos=P, tris=T, color=np.concatenate([np.concatenate(col), np.ones((len(P), 1))], 1), uv0=np.concatenate(uv))
    # ---- straps
    trim = ct.Trim()
    buckle_at = None
    L = a.max() - a.min()
    heel = a.min()
    axis_y = 0.022
    for (f0, f1, tab) in ((0.56, 0.74, True), (0.30, 0.47, True)):
        n_w, n_s = 7, 33
        ws = np.linspace(heel + f0 * L, heel + f1 * L, n_w)
        outer, inner = [], []
        for av in ws:
            i = np.clip(np.searchsorted(aa, av), 1, n_a - 1)
            cm, hw = mid[i], half[i]
            cen = o + av * f + cm * r + np.array([0, axis_y, 0])
            psi = np.linspace(-np.pi * 0.62, np.pi * 0.62, n_s)
            dirs = np.outer(np.sin(psi), r) + np.outer(np.cos(psi), [0, 1.0, 0])
            org = cen + dirs * 0.12
            d = native.raycast(body.P[vid], ftris, org, -dirs, 0.14)
            rad = np.where(d < 0.14, 0.12 - d, 0.02)
            rad = ndimage.gaussian_filter1d(np.maximum(rad, 0.015), 1.2)
            p = cen + dirs * (rad + 0.0012)[:, None]
            # the ends come down to the edge of the sole
            for end, sgn in ((0, -1), (-1, 1)):
                anchor = o + av * f + (cm + sgn * (hw + 0.0005)) * r + np.array([0, -0.004, 0])
                for j, wgt in enumerate((1.0, 0.65, 0.25)):
                    jj = j if end == 0 else n_s - 1 - j
                    p[jj] = p[jj] * (1 - wgt) + anchor * wgt + np.array([0, 0.011 * j, 0]) * wgt * 0.6 + r * sgn * 0.002 * j * wgt
            outer.append(p)
        outer = np.stack(outer)  # (n_w, n_s, 3)
        nrm = mhlib.tri_normals(outer.reshape(-1, 3), ct.grid_mesh(outer)).reshape(outer.shape)
        cen_all = (o + np.outer(ws, f) + np.array([0, axis_y, 0]))[:, None, :] + mid[np.clip(np.searchsorted(aa, ws), 1, n_a - 1)][:, None, None] * r
        sgn = np.sign(((outer - cen_all) * nrm).sum())
        nrm = nrm * (sgn if sgn != 0 else 1)
        th = 0.0026
        inner = outer - nrm * th
        # arc length along the strap for texture coordinates
        sl = np.concatenate([np.zeros((n_w, 1)), np.cumsum(np.linalg.norm(np.diff(outer, axis=1), axis=-1), axis=1)], 1)
        wv = (ws - ws[0])[:, None] * np.ones((1, n_s))
        width = ws[-1] - ws[0]
        uv0 = np.stack([sl, wv], -1) / 0.16
        uv1 = np.stack([sl / ct.TRIM_REPEAT, ct.band_v("placket", wv / width * ct.BANDS["placket"][2])], -1)
        W = np.zeros((n_w * n_s, body.W.shape[1]))
        trim.add(outer, W, uv0, uv1, ct.grid_mesh(outer))
        trim.add(inner, W, uv0, uv1 * [1, 0] + [0, ct.band_v("placket", 0.014)], ct.grid_mesh(inner))
        # edges
        for e in (0, -1):
            g = np.stack([outer[e], inner[e]])
            trim.add(g, np.zeros((2 * n_s, body.W.shape[1])), np.stack([uv0[e], uv0[e]]), np.stack([uv1[e], uv1[e]]) * [1, 0] + [0, ct.band_v("placket", 0.014)], ct.grid_mesh(g))
        if f0 < 0.4:  # the rear strap closes with a small frame buckle on the outer side of the foot
            jb = n_s - 6 if sx > 0 else 5
            c0 = outer[n_w // 2, jb] + nrm[n_w // 2, jb] * 0.0034
            along = outer[n_w // 2, jb + 1] - outer[n_w // 2, jb - 1]
            across = outer[-1, jb] - outer[0, jb]
            buckle_at = (c0, along / np.linalg.norm(along), across / np.linalg.norm(across), np.linalg.norm(across))
        if tab:  # the closing tab: a second layer over the outer side, ending in a rounded pull
            j0, j1 = (n_s - 13, n_s - 3) if sx > 0 else (3, 13)
            seg = outer[1:-1, j0:j1] + nrm[1:-1, j0:j1] * 0.0022
            uvt = np.stack([sl[1:-1, j0:j1], wv[1:-1, j0:j1]], -1) / 0.16
            uv1t = np.stack([sl[1:-1, j0:j1] / ct.TRIM_REPEAT, ct.band_v("placket", (wv[1:-1, j0:j1] - wv[1, 0]) / (wv[-2, 0] - wv[1, 0]) * ct.BANDS["placket"][2])], -1)
            trim.add(seg, np.zeros((seg.shape[0] * seg.shape[1], body.W.shape[1])), uvt, uv1t, ct.grid_mesh(seg))
            lip = np.stack([seg[:, [0, -1]], (seg - nrm[1:-1, j0:j1] * 0.002)[:, [0, -1]]])  # its two short ends
            for e in (0, 1):
                g = lip[:, :, e]
                trim.add(g, np.zeros((g.shape[0] * g.shape[1], body.W.shape[1])), np.zeros(g.shape[:2] + (2,)), np.zeros(g.shape[:2] + (2,)) + [0, ct.band_v("placket", 0.014)], ct.grid_mesh(g))
            for e in (0, -1):
                g = np.stack([seg[e], seg[e] - nrm[1:-1, j0:j1][e] * 0.002])
                trim.add(g, np.zeros((g.shape[0] * g.shape[1], body.W.shape[1])), np.zeros(g.shape[:2] + (2,)), np.zeros(g.shape[:2] + (2,)) + [0, ct.band_v("placket", 0.014)], ct.grid_mesh(g))
    straps = trim.result()
    buckle = _buckle(buckle_at) if buckle_at is not None else None
    # skin both to the foot: every vertex takes the weights of the nearest point of the foot
    from scipy.spatial import cKDTree
    kd = cKDTree(FP)
    Wf = body.W[vid]
    for part in (sole, straps) + ((buckle,) if buckle is not None else ()):
        _, i = kd.query(part["pos"])
        w = Wf[i].copy()
        # only foot and toe bones (a strap must not follow the shin)
        keep = np.array([("Foot" in n) or ("Toe" in n) for n in body.bones])
        w[:, ~keep] = 0
        z = w.sum(1) < 1e-6
        w[z, body.col[f"{S}Foot"]] = 1
        part["W"] = w / w.sum(1, keepdims=True)
        part["nrm"] = mhlib.tri_normals(part["pos"], part["tris"])
    return sole, straps, buckle


def _buckle(at):
    """A plain rectangular frame buckle with its prong: square-section wire, sized to the strap."""
    c, e_a, e_w, width = at
    n = np.cross(e_a, e_w)
    n /= np.linalg.norm(n)
    hw, hl, t = width * 0.5 + 0.0025, 0.0085, 0.0011
    P, T = [], []

    def bar(p0, p1):
        d = p1 - p0
        d = d / np.linalg.norm(d)
        s1 = np.cross(d, n)
        k = len(P) * 8
        for q in (p0, p1):
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                pts.append(q + s1 * a * t + n * b * t)
        base = len(pts) - 8
        for i in range(4):
            j = (i + 1) % 4
            tri.extend([[base + i, base + j, base + 4 + i], [base + j, base + 4 + j, base + 4 + i]])
        tri.extend([[base, base + 2, base + 1], [base, base + 3, base + 2], [base + 4, base + 5, base + 6], [base + 4, base + 6, base + 7]])

    pts, tri = [], []
    cs = [c + e_a * a * hl + e_w * b * hw for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for i in range(4):
        bar(cs[i], cs[(i + 1) % 4])
    bar(c - e_a * hl, c + e_a * hl * 0.95 + n * 0.0012)       # the prong, resting on the far bar
    bar(c - e_a * hl - e_w * hw * 0.5, c - e_a * hl + e_w * hw * 0.5)
    pos = np.array(pts)
    tris = np.array(tri)
    return dict(pos=pos, tris=tris, uv0=np.zeros((len(pos), 2)), color=np.tile([0.62, 0.58, 0.50, 1.0], (len(pos), 1)))
