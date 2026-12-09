"""Late-style three-storey Pagoda St shophouse, built from a record (dict) by code.

Numbers are the measured record of 71 Pagoda St on branch am-heroshophouse
(src/game/facades/hero/units/pagoda71.ts, docs/facades/HERO_MEASUREMENTS.md), scaled across to each plot's
URA frontage. Unit frame: x along the front from the left party line (as seen from the street), y into the
building (facade plane y = 0, street at y < 0), z up from the street paving.

Materials (names are the keys of materials.py): plaster, trim, timber, timber_panel, glass, clay, metal,
floor_tile, granite, interior, shopfront, sign, glow.
"""
import math
from geo import mat_translate, mat_rot_z, mat_mul

ARC_N = 14  # segments of a semicircular head


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def lerp(a, b, t):
    return a + (b - a) * t


class Unit:
    def __init__(self, rec, W):
        self.r = rec
        self.W = W
        s = W / 4.48  # across-scale from the measured unit
        self.s = s
        self.ffw = rec.get('ffw', {'floor': 0.15, 'depth': 2.0, 'pier': 0.46, 'beam': 0.42})
        self.F1 = 3.26
        self.F2 = 6.8
        self.EAVE = 10.0
        self.bp = 1.22 * s
        self.openW1 = min(0.76 * s, 1.05)
        self.openW2 = min(0.78 * s, 1.05)


def wall_with_openings(S, mat, x0, x1, z0, z1, ops, y=0.0):
    """Facade wall in the plane y, x0..x1, z0..z1, minus openings.
    ops: list of dicts {xc, w, zb, zt, arch}: zt = springing for arches (semicircle above), head for flat."""
    ops = sorted(ops, key=lambda o: o['xc'])
    # vertical piers between openings (full height)
    xs = [x0]
    for o in ops:
        xs += [o['xc'] - o['w'] / 2, o['xc'] + o['w'] / 2]
    xs.append(x1)
    for i in range(0, len(xs), 2):
        a, b = xs[i], xs[i + 1]
        if b - a > 1e-4:
            S.poly(mat, [(a, y, z0), (b, y, z0), (b, y, z1), (a, y, z1)])
    for o in ops:
        a, b = o['xc'] - o['w'] / 2, o['xc'] + o['w'] / 2
        if o['zb'] > z0 + 1e-4:
            S.poly(mat, [(a, y, z0), (b, y, o['zb']), (a, y, o['zb'])][:0] or [(a, y, z0), (b, y, z0), (b, y, o['zb']), (a, y, o['zb'])])
        if not o['arch']:
            if z1 > o['zt'] + 1e-4:
                S.poly(mat, [(a, y, o['zt']), (b, y, o['zt']), (b, y, z1), (a, y, z1)])
        else:
            r = o['w'] / 2
            xc, zs = o['xc'], o['zt']
            top = z1
            # boundary path: left side up, top across, right side down (parametrised by length)
            Lside = top - zs
            Ltot = 2 * Lside + 2 * r
            def bnd(f):
                d = f * Ltot
                if d <= Lside:
                    return (xc - r, zs + d)
                d -= Lside
                if d <= 2 * r:
                    return (xc - r + d, top)
                d -= 2 * r
                return (xc + r, top - d)
            N = ARC_N
            for i in range(N):
                t0, t1 = i / N, (i + 1) / N
                a0, a1 = math.pi * (1 - t0), math.pi * (1 - t1)
                p0 = (xc + r * math.cos(a0), zs + r * math.sin(a0))
                p1 = (xc + r * math.cos(a1), zs + r * math.sin(a1))
                q0, q1 = bnd(t0), bnd(t1)
                # arc runs left to right over the top: (p0, q0, q1, p1) is counter-clockwise seen from the street
                pts = [(p0[0], y, p0[1]), (p1[0], y, p1[1]), (q1[0], y, q1[1]), (q0[0], y, q0[1])]
                # drop the degenerate corner at the springing
                clean = []
                for p in pts:
                    if not clean or (abs(clean[-1][0] - p[0]) + abs(clean[-1][2] - p[2])) > 1e-5:
                        clean.append(p)
                if len(clean) >= 3:
                    S.poly(mat, clean)


def opening_outline(o, n=ARC_N):
    """Points around an opening, counter-clockwise seen from the street, starting bottom-left."""
    a, b = o['xc'] - o['w'] / 2, o['xc'] + o['w'] / 2
    pts = [(a, o['zb']), (b, o['zb'])]
    if o['arch']:
        r = o['w'] / 2
        for i in range(n + 1):
            ang = math.pi * i / n
            pts.append((o['xc'] + r * math.cos(ang), o['zt'] + r * math.sin(ang)))
    else:
        pts += [(b, o['zt']), (a, o['zt'])]
    return pts


def reveal(S, mat, o, depth, bev=0.012):
    """Reveal (jamb, sill and head) from the facade back to depth, with a small chamfer at the arris."""
    pts = opening_outline(o)
    n = len(pts)
    cx = o['xc']
    cz = (o['zb'] + o['zt']) / 2
    for i in range(n):
        p, q = pts[i], pts[(i + 1) % n]
        if abs(p[0] - q[0]) + abs(p[1] - q[1]) < 1e-6:
            continue
        # chamfer: inset towards the opening centre by bev at y = 0 -> y = bev
        def inset(pt, d):
            dx, dz = cx - pt[0], cz - pt[1]
            L = math.hypot(dx, dz) or 1
            # inward normal of the outline is not radial for rectangles: use axis-aligned for straight sides
            return pt
        # main reveal face (normal pointing into the opening)
        S.poly(mat, [(p[0], 0.0, p[1]), (p[0], depth, p[1]), (q[0], depth, q[1]), (q[0], 0.0, q[1])][::-1])


def moulding_box_ring(S, mat, o, out, w, bev=0.006):
    """Architrave-like flat band standing out `out` around the opening sides and head (w wide)."""
    a, b = o['xc'] - o['w'] / 2, o['xc'] + o['w'] / 2
    if not o['arch']:
        S.box(mat, a - w, a, -out, 0, o['zb'], o['zt'] + w, bev)
        S.box(mat, b, b + w, -out, 0, o['zb'], o['zt'] + w, bev)
        S.box(mat, a, b, -out, 0, o['zt'], o['zt'] + w, bev)


def archivolt(S, mat, xc, zs, r_in, width, out, n=ARC_N + 4):
    """Half-round-faced moulding around an arch (between radii r_in and r_in + width, standing out `out`)."""
    prof = []  # (stand-off y, radial offset d)
    m = 6
    for k in range(m + 1):
        a = math.pi * k / m
        d = r_in + width * (1 - math.cos(a)) / 2
        yy = -out * math.sin(a) - 0.004
        prof.append((yy, d))
    # path: semicircle, outward normals radial
    rows = []
    for (yy, d) in prof:
        row = []
        for i in range(n + 1):
            ang = math.pi * i / n
            row.append((xc + d * math.cos(ang), yy, zs + d * math.sin(ang)))
        rows.append(row)
    S.quad_strip(mat, rows[::-1])


def louvred_leaf(S, x0, x1, z0, z1, thick, paint_frame, paint_blade, rec_parts, stile=0.064, rail=0.085, pitch=0.045):
    """Shutter leaf in its own frame: x0..x1 wide, z0..z1 tall, y from 0 (outside face) to thick.
    rec_parts: [(kind 'p' panel | 'l' louvres, relative height)]."""
    S.box('timber', x0, x0 + stile, 0, thick, z0, z1, 0.004, paint=paint_frame)
    S.box('timber', x1 - stile, x1, 0, thick, z0, z1, 0.004, paint=paint_frame)
    tot = sum(h for _, h in rec_parts)
    H = z1 - z0 - rail * (len(rec_parts) + 1)
    z = z0
    S.box('timber', x0 + stile, x1 - stile, 0, thick, z, z + rail, 0.004, paint=paint_frame)
    z += rail
    for kind, h in rec_parts:
        hh = H * h / tot
        if kind == 'p':
            # raised and fielded panel: a flat board set back, with a raised field
            S.box('timber', x0 + stile, x1 - stile, thick * 0.35, thick * 0.65, z, z + hh, 0.002, paint=paint_blade)
            m = min(0.03, hh * 0.15)
            S.box('timber', x0 + stile + m, x1 - stile - m, thick * 0.2, thick * 0.35, z + m, z + hh - m, 0.004, paint=paint_blade)
        else:
            nb = max(2, int(hh / pitch))
            for k in range(nb):
                zc = z + (k + 0.5) * hh / nb
                S.tilted_board('timber', x0 + stile - 0.004, x1 - stile + 0.004, thick * 0.5, zc, thick * 1.1, 0.008, -0.75, bev=0.002, paint=paint_blade)
        z += hh
        S.box('timber', x0 + stile, x1 - stile, 0, thick, z, z + rail, 0.004, paint=paint_frame)
        z += rail


def leaf_at(S, hinge_x, y, z0, z1, w, angle, side, thick, pf, pb, parts):
    """A leaf hinged at hinge_x (at depth y), opening outwards by angle (0 = shut). side -1: hinge on the left."""
    # leaf local: x from 0..w away from the hinge, y 0..thick; rotate about z at the hinge
    a = angle * (1 if side < 0 else -1)
    M = mat_mul(mat_translate(hinge_x, y, 0), mat_rot_z(-a))
    if side > 0:
        M = mat_mul(M, [[-1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]])
    S.push(M)
    # a mirrored leaf flips winding: build it with x negated instead of mirroring the matrix
    S.pop()
    S.push(mat_mul(mat_translate(hinge_x, y, 0), mat_rot_z(-a if side < 0 else a)))
    if side < 0:
        louvred_leaf(S, 0, w, z0, z1, thick, pf, pb, parts)
    else:
        louvred_leaf(S, -w, 0, z0, z1, thick, pf, pb, parts)
    S.pop()


def baluster_row(S, x0, x1, y, z0, h, paint, pitch=0.12):
    n = max(2, int((x1 - x0) / pitch))
    S.box('trim', x0, x1, y - 0.06, y + 0.06, z0, z0 + 0.08, 0.01, paint=paint)
    S.box('trim', x0, x1, y - 0.065, y + 0.065, z0 + h - 0.07, z0 + h, 0.012, paint=paint)
    prof = [(0.022, 0.0), (0.022, 0.04), (0.03, 0.08), (0.045, 0.22), (0.035, 0.36), (0.018, 0.47), (0.022, 0.53), (0.03, 0.56), (0.03, 0.6)]
    hb = h - 0.15
    sc = hb / 0.6
    for k in range(n):
        x = x0 + (k + 0.5) * (x1 - x0) / n
        S.lathe('trim', (x, y, z0 + 0.08), [(r, hh * sc) for r, hh in prof], seg=8, paint=paint)


def capital(S, xc, w, out, z0, h, paint, cap_w=None):
    """Composite-style capital simplified to its masses: astragal, bell (two tiers of leaves as stepped
    blocks), volutes as rolls at the corners, abacus."""
    cw = cap_w or w * 1.45
    S.box('trim', xc - w / 2 - 0.01, xc + w / 2 + 0.01, -out - 0.012, 0, z0, z0 + h * 0.1, 0.006, paint=paint)
    S.box('trim', xc - w / 2, xc + w / 2, -out - 0.02, 0, z0 + h * 0.1, z0 + h * 0.45, 0.012, paint=paint)
    S.box('trim', xc - (w + cw) / 4, xc + (w + cw) / 4, -out - 0.035, 0, z0 + h * 0.45, z0 + h * 0.75, 0.014, paint=paint)
    for sx in (-1, 1):
        x = xc + sx * (cw / 2 - 0.035)
        S.cylinder('trim', (x, -out - 0.045, z0 + h * 0.74), (x, 0, z0 + h * 0.74), 0.032, seg=10, paint=paint)
    S.box('trim', xc - cw / 2, xc + cw / 2, -out - 0.05, 0, z0 + h * 0.8, z0 + h, 0.01, paint=paint)


def pilaster(S, xc, w, out, z0, z1, ped_h, cap_h, paint, kind='panelled', cap_w=None):
    S.box('trim', xc - w / 2 - 0.025, xc + w / 2 + 0.025, -out - 0.02, 0, z0, z0 + ped_h, 0.01, paint=paint)
    S.box('trim', xc - w / 2 - 0.035, xc + w / 2 + 0.035, -out - 0.03, 0, z0 + ped_h - 0.03, z0 + ped_h, 0.008, paint=paint)
    zs0, zs1 = z0 + ped_h, z1 - cap_h
    S.box('trim', xc - w / 2, xc + w / 2, -out, 0, zs0, zs1, 0.008, paint=paint)
    if kind == 'panelled':
        S.box('trim', xc - w / 2 + 0.035, xc + w / 2 - 0.035, -out - 0.012, -out + 0.001, zs0 + 0.08, zs1 - 0.08, 0.005, paint=paint)
    elif kind == 'fluted':
        for k in range(3):
            x = xc - w / 2 + w * (k + 1) / 4
            S.cylinder('trim', (x, -out - 0.002, zs0 + 0.06), (x, -out - 0.002, zs1 - 0.06), 0.012, seg=8, paint=paint)
    capital(S, xc, w, out, zs1, cap_h, paint, cap_w)


def modillion(S, x, w, z0, z1, out, paint):
    """Console under the corona: a block with a scrolled (stepped) underside."""
    S.box('trim', x - w / 2, x + w / 2, -out, 0, z1 - (z1 - z0) * 0.45, z1, 0.008, paint=paint)
    S.box('trim', x - w / 2 + 0.01, x + w / 2 - 0.01, -out * 0.62, 0, z0, z1 - (z1 - z0) * 0.45, 0.012, paint=paint)
    S.cylinder('trim', (x - w / 2 + 0.01, -out + 0.03, z1 - (z1 - z0) * 0.45), (x + w / 2 - 0.01, -out + 0.03, z1 - (z1 - z0) * 0.45), 0.03, seg=8, paint=paint)


def build_unit(S, rec, W, left_party=True, right_party=True, end_left=False, end_right=False):
    U = Unit(rec, W)
    P = rec['paint']
    wall = srgb(P['wall'])
    trim = srgb(P.get('trim', P['wall']))
    accent = srgb(P['accent']) if P.get('accent') else trim
    join = srgb(P['joinery'])
    panel = srgb(P['panel'])
    sash = srgb(P.get('sash', '#eef0e8'))
    pier = srgb(P.get('pier', P['wall']))
    fl = U.ffw['floor']
    D = U.ffw['depth']
    F1, F2, EAVE = U.F1, U.F2, U.EAVE
    BEAM_B = 2.84
    S.wear = rec.get('age', 0.5)

    # ------------------------------------------------------------ five-foot way
    S.push(paint=srgb(rec.get('floor_col', '#8c4a36')))
    S.poly('floor_tile', [(0.0, 0.02, fl), (W, 0.02, fl), (W, D, fl), (0.0, D, fl)])
    S.pop()
    # front step: granite edge (kerb) at the walkway front
    S.push(paint=srgb('#8f8d88'))
    S.box('granite', 0.0, W, -0.30, 0.02, 0.0, fl, 0.012, skip=('-z',))
    S.pop()
    # piers on the party lines (each unit builds its left one; the last also its right)
    pw = U.ffw['pier']
    for xp, own in ((0.0, left_party), (W, right_party)):
        if not own:
            continue
        a, b = xp - pw / 2, xp + pw / 2
        if end_left and xp == 0.0:
            a, b = 0.0, pw
        if end_right and xp == W:
            a, b = W - pw, W
        S.push(paint=pier)
        S.box('plaster', a - 0.03, b + 0.03, -0.09, 0.43, fl, fl + 0.32, 0.015)   # plinth
        S.box('plaster', a, b, -0.06, 0.40, fl + 0.32, BEAM_B - 0.2, 0.014)
        S.box('trim', a - 0.025, b + 0.025, -0.085, 0.425, BEAM_B - 0.2, BEAM_B - 0.12, 0.01, paint=trim)
        S.pop()
    # beam over the pier line and the floor edge (front face flush with the wall above, set forward 2 cm)
    S.push(paint=wall)
    S.box('plaster', 0.0, W, -0.04, 0.32, BEAM_B, F1, 0.015)
    S.pop()
    # walkway ceiling: boards on joists
    S.push(paint=srgb(rec.get('ceiling', '#efe9dc')))
    S.poly('plaster', [(0.0, 0.32, F1 - 0.12), (0.0, D + 0.02, F1 - 0.12), (W, D + 0.02, F1 - 0.12), (W, 0.32, F1 - 0.12)])
    nj = max(3, int(W / 0.45))
    for k in range(nj):
        x = (k + 0.5) * W / nj
        S.box('timber', x - 0.04, x + 0.04, 0.32, D, F1 - 0.30, F1 - 0.12, 0.008, paint=srgb(rec.get('ceiling', '#efe9dc')))
    S.pop()
    # tube light under the ceiling
    S.box('glow', W / 2 - 0.6, W / 2 + 0.6, 1.0, 1.04, F1 - 0.34, F1 - 0.31, 0.004, paint=(1, 1, 1))

    # shopfront wall at the back of the walkway, with its opening
    sf = rec.get('shop', {})
    ow = min(sf.get('openW', 3.3) * (W / 4.48), W - 0.9)
    oh = sf.get('headH', 2.45)
    so = {'xc': W / 2, 'w': ow, 'zb': fl, 'zt': fl + oh, 'arch': False}
    S.push(paint=srgb(rec.get('sf_wall', P['wall'])))
    S.push(mat_translate(0, D, 0))
    # wall plane faces the street (-y); build at y = 0 of a frame shifted to D
    wall_with_openings(S, 'plaster', 0.0, W, fl, F1 - 0.12, [so])
    reveal(S, 'plaster', so, 0.12)
    S.pop()
    S.pop()
    # signboard over the shop opening (board with raised border; letters are added by signs.py)
    sg = sf.get('sign')
    if sg:
        S.push(paint=srgb(sg['bg']))
        S.box('sign', W / 2 - min(ow * 0.5, 1.7), W / 2 + min(ow * 0.5, 1.7), D - 0.07, D - 0.01, fl + oh + 0.06, min(F1 - 0.4, fl + oh + 0.5), 0.01)
        S.pop()
    # folding timber doors pushed back to the sides of the opening
    jc = srgb(sf.get('door', '#5b3a29'))
    for side in (-1, 1):
        x = W / 2 + side * (ow / 2 - 0.05)
        for k in range(3):
            xx = x - side * k * 0.06
            S.box('timber', xx - 0.025, xx + 0.025, D + 0.12 + k * 0.012, D + 0.52 + k * 0.012, fl, fl + oh - 0.02, 0.005, paint=jc)
    # the shop inside: a room with shelves and stock, lit by its tube lights
    S.push(paint=srgb(rec.get('shop_wall', '#d8d2c4')))
    RD = 5.0
    x0i, x1i = W / 2 - ow / 2 - 0.3, W / 2 + ow / 2 + 0.3
    y0i, y1i = D + 0.12, D + RD
    S.poly('interior', [(x0i, y1i, fl), (x1i, y1i, fl), (x1i, y1i, 3.1), (x0i, y1i, 3.1)])
    S.poly('interior', [(x0i, y0i, fl), (x0i, y1i, fl), (x0i, y1i, 3.1), (x0i, y0i, 3.1)])
    S.poly('interior', [(x1i, y0i, fl), (x1i, y0i, 3.1), (x1i, y1i, 3.1), (x1i, y1i, fl)])
    S.poly('interior', [(x0i, y0i, 3.1), (x0i, y1i, 3.1), (x1i, y1i, 3.1), (x1i, y0i, 3.1)])
    S.poly('floor_tile', [(x0i, y0i, fl), (x1i, y0i, fl), (x1i, y1i, fl), (x0i, y1i, fl)], paint=srgb('#9a9286'))
    S.pop()
    for k in range(2):
        y = D + 1.4 + k * 2.0
        S.box('glow', W / 2 - 0.6, W / 2 + 0.6, y, y + 0.04, 3.02, 3.06, 0.004, paint=(1, 1, 1))
    import random
    rnd = random.Random(rec.get('seed', 1) * 7919)
    stock = [srgb(c) for c in ('#b8312f', '#d9a441', '#2f6f9f', '#e8e2d0', '#6a8f3a', '#7a2f5a', '#c86b2a', '#3a3a3a')]
    for side in (-1, 1):
        xs0 = (x0i + 0.05) if side < 0 else (x1i - 0.45)
        xs1 = xs0 + 0.4
        S.box('timber', xs0, xs1, y0i + 0.3, y1i - 0.3, fl, 2.3, 0.006, paint=srgb('#6b4a33'))
        for lvl in range(5):
            z = fl + 0.25 + lvl * 0.42
            S.box('timber', xs0 - 0.01, xs1 + 0.01, y0i + 0.3, y1i - 0.3, z, z + 0.025, 0.003, paint=srgb('#7a573c'))
            y = y0i + 0.35
            while y < y1i - 0.4:
                w = rnd.uniform(0.08, 0.28)
                h = rnd.uniform(0.1, 0.34)
                d = rnd.uniform(0.15, 0.35)
                c = rnd.choice(stock)
                xa = xs0 + 0.02 if side < 0 else xs1 - 0.02 - d
                S.box('stock', xa, xa + d, y, y + w, z + 0.025, z + 0.025 + h, 0.006, paint=c)
                y += w + rnd.uniform(0.005, 0.05)
    # counter
    S.box('timber', W / 2 - 0.7, W / 2 + 0.7, y1i - 1.4, y1i - 0.9, fl, fl + 0.95, 0.01, paint=srgb('#5a3b2a'))

    # ------------------------------------------------------------ first storey
    st1 = rec['storeys'][0]
    st2 = rec['storeys'][1]
    ow1 = U.openW1
    bays = [W / 2 + (i - 1) * U.bp for i in range(3)]
    ops1 = [{'xc': x, 'w': ow1, 'zb': F1, 'zt': F1 + 2.285 - (0.38 - ow1 / 2), 'arch': True} for x in bays]
    S.push(paint=wall)
    wall_with_openings(S, 'plaster', 0.0, W, F1, F2 - 0.135, ops1)
    for o in ops1:
        reveal(S, 'plaster', o, 0.2)
    S.pop()
    # rooms behind the openings (dark, so the eye stops at a ceiling and a back wall, not at nothing)
    S.push(paint=srgb('#b9b1a3'))
    for o in ops1 + []:
        pass
    S.poly('interior', [(0.15, 3.5, F1), (W - 0.15, 3.5, F1), (W - 0.15, 3.5, F2 - 0.3), (0.15, 3.5, F2 - 0.3)])
    S.poly('interior', [(0.15, 0.2, F2 - 0.3), (0.15, 3.5, F2 - 0.3), (W - 0.15, 3.5, F2 - 0.3), (W - 0.15, 0.2, F2 - 0.3)])
    S.poly('interior', [(0.15, 0.2, F1 + 0.001), (W - 0.15, 0.2, F1 + 0.001), (W - 0.15, 3.5, F1 + 0.001), (0.15, 3.5, F1 + 0.001)], paint=srgb('#6e5440'))
    S.pop()
    opens = st1.get('open', [0] * 6)
    LEAF1 = st1['leaf']
    for i, o in enumerate(ops1):
        a, b = o['xc'] - o['w'] / 2, o['xc'] + o['w'] / 2
        lw = o['w'] / 2
        hz = o['zt']
        # frame in the reveal
        S.box('timber', a, a + 0.05, 0.2, 0.27, F1, hz, 0.005, paint=join)
        S.box('timber', b - 0.05, b, 0.2, 0.27, F1, hz, 0.005, paint=join)
        S.box('timber', a, b, 0.2, 0.27, hz - 0.05, hz + 0.01, 0.005, paint=join)
        # leaves hinged on the frame, opening into the street side (Singapore French windows open out)
        angL = opens[2 * i] if 2 * i < len(opens) else 0
        angR = opens[2 * i + 1] if 2 * i + 1 < len(opens) else 0
        leaf_at(S, a + 0.05, 0.2 - 0.036 if angL < 0.05 else 0.0, F1 + 0.02, hz - 0.05, lw - 0.05, angL * 1.0, -1, 0.034, join, panel, LEAF1)
        leaf_at(S, b - 0.05, 0.2 - 0.036 if angR < 0.05 else 0.0, F1 + 0.02, hz - 0.05, lw - 0.05, angR * 1.0, 1, 0.034, join, panel, LEAF1)
        # glazed inner doors behind (shut), and the fanlight
        S.box('timber', a + 0.05, b - 0.05, 0.34, 0.38, F1, F1 + 0.1, 0.004, paint=sash)
        S.box('timber', o['xc'] - 0.025, o['xc'] + 0.025, 0.34, 0.38, F1, hz - 0.05, 0.004, paint=sash)
        S.poly('glass', [(a + 0.05, 0.37, F1 + 0.1), (b - 0.05, 0.37, F1 + 0.1), (b - 0.05, 0.37, hz - 0.05), (a + 0.05, 0.37, hz - 0.05)])
        # fanlight: glass, frame ring, hub and spokes
        r = o['w'] / 2
        pts = [(o['xc'] + (r - 0.02) * math.cos(math.pi * k / ARC_N), 0.25, hz + (r - 0.02) * math.sin(math.pi * k / ARC_N)) for k in range(ARC_N + 1)]
        S.poly('glass', [(x, 0.25, z) for (x, _, z) in pts])
        S.push(paint=sash)
        for k in range(ARC_N):
            a0, a1 = math.pi * k / ARC_N, math.pi * (k + 1) / ARC_N
            for rr, ww in ((r - 0.03, 0.03), (r * 0.55, 0.02)):
                p0 = (o['xc'] + rr * math.cos(a0), hz + rr * math.sin(a0))
                p1 = (o['xc'] + rr * math.cos(a1), hz + rr * math.sin(a1))
                S.cylinder('timber', (p0[0], 0.23, p0[1]), (p1[0], 0.23, p1[1]), ww / 2, seg=6, cap=False)
        for k in range(1, 6):
            ang = math.pi * k / 6
            S.cylinder('timber', (o['xc'] + 0.08 * math.cos(ang), 0.23, hz + 0.08 * math.sin(ang)), (o['xc'] + (r - 0.03) * math.cos(ang), 0.23, hz + (r - 0.03) * math.sin(ang)), 0.008, seg=6, cap=False)
        S.cylinder('timber', (o['xc'], 0.21, hz), (o['xc'], 0.25, hz), 0.08, seg=12)
        S.pop()
        # archivolt and keystone
        S.push(paint=accent)
        archivolt(S, 'trim', o['xc'], hz, r + 0.0, 0.08, 0.07)
        S.box('trim', o['xc'] - 0.06, o['xc'] + 0.06, -0.09, 0, hz + r - 0.02, hz + r + 0.16, 0.01)
        S.pop()
        # balustrade in the opening
        baluster_row(S, a + 0.02, b - 0.02, 0.06, F1, 0.84, trim)
        # floodlight and fixings are not built (see the still-differs list)
    # bay pilasters between the openings
    for k in range(4):
        if k == 0:
            x = (0.0 + bays[0] - ow1 / 2) / 2 + 0.07
        elif k == 3:
            x = (W + bays[2] + ow1 / 2) / 2 - 0.07
        else:
            x = (bays[k - 1] + bays[k]) / 2
        if k in (0, 3):
            continue
        pilaster(S, x, 0.2 * min(1.2, U.s), 0.07, F1, ops1[0]['zt'], 0.22, 0.3, accent if P.get('accent') else trim, 'panelled')
    # party pilasters with their big capitals
    for xp, own in ((0.0, left_party), (W, right_party)):
        if not own:
            continue
        xc = xp
        if end_left and xp == 0.0:
            xc = 0.14
        if end_right and xp == W:
            xc = W - 0.14
        pilaster(S, xc, 0.28, 0.13, F1, 6.13, 0.3, 0.43, trim, 'plain', cap_w=0.6)
    # entablature: architrave, dentils, modillions, corona, cymatium (measured bands)
    S.push(paint=trim)
    S.sweep_x('trim', [(0.0, 6.33), (-0.03, 6.33), (-0.03, 6.36), (-0.06, 6.36), (-0.06, 6.37), (0.0, 6.37)], 0.0, W, cap=False)
    nd = int(W / 0.101)
    for k in range(nd):
        x = (k + 0.5) * W / nd
        S.box('trim', x - 0.028, x + 0.028, -0.1, 0, 6.37, 6.46, 0.006)
    S.sweep_x('trim', [(0.0, 6.46), (-0.1, 6.46), (-0.1, 6.47), (-0.12, 6.475), (0.0, 6.475)], 0.0, W, cap=False)
    nm = int(W / 0.25)
    for k in range(nm):
        x = (k + 0.5) * W / nm
        modillion(S, x, 0.13 * 0.8, 6.475, 6.545, 0.27, trim)
    S.sweep_x('trim', [(0.0, 6.545), (-0.3, 6.545), (-0.3, 6.6), (-0.32, 6.6), (-0.36, 6.64), (-0.36, 6.665), (0.0, 6.665)], 0.0, W, cap=True)
    S.pop()
    S.push(paint=wall)
    # wall band between the cornice and the second-storey floor is part of the storey wall above

    # ------------------------------------------------------------ second storey
    ow2 = U.openW2
    ops2 = [{'xc': x, 'w': ow2, 'zb': F2 + 0.02, 'zt': F2 + 0.02 + 2.3, 'arch': False} for x in bays]
    wall_with_openings(S, 'plaster', 0.0, W, F2 - 0.135, EAVE - 0.45, ops2)
    for o in ops2:
        reveal(S, 'plaster', o, 0.16)
    S.pop()
    S.push(paint=srgb('#b9b1a3'))
    S.poly('interior', [(0.15, 3.5, F2), (W - 0.15, 3.5, F2), (W - 0.15, 3.5, 9.6), (0.15, 3.5, 9.6)])
    S.poly('interior', [(0.15, 0.16, 9.6), (0.15, 3.5, 9.6), (W - 0.15, 3.5, 9.6), (W - 0.15, 0.16, 9.6)])
    S.poly('interior', [(0.15, 0.16, F2 + 0.021), (W - 0.15, 0.16, F2 + 0.021), (W - 0.15, 3.5, F2 + 0.021), (0.15, 3.5, F2 + 0.021)], paint=srgb('#6e5440'))
    S.pop()
    opens2 = st2.get('open', [0] * 6)
    LEAF2 = st2['leaf']
    for i, o in enumerate(ops2):
        a, b = o['xc'] - o['w'] / 2, o['xc'] + o['w'] / 2
        S.box('timber', a, a + 0.05, 0.16, 0.23, o['zb'], o['zt'], 0.005, paint=join)
        S.box('timber', b - 0.05, b, 0.16, 0.23, o['zb'], o['zt'], 0.005, paint=join)
        S.box('timber', a, b, 0.16, 0.23, o['zt'] - 0.05, o['zt'], 0.005, paint=join)
        angL = opens2[2 * i] if 2 * i < len(opens2) else 0
        angR = opens2[2 * i + 1] if 2 * i + 1 < len(opens2) else 0
        leaf_at(S, a + 0.05, 0.16 - 0.036 if angL < 0.05 else 0.0, o['zb'] + 0.01, o['zt'] - 0.05, o['w'] / 2 - 0.05, angL, -1, 0.034, join, panel, LEAF2)
        leaf_at(S, b - 0.05, 0.16 - 0.036 if angR < 0.05 else 0.0, o['zb'] + 0.01, o['zt'] - 0.05, o['w'] / 2 - 0.05, angR, 1, 0.034, join, panel, LEAF2)
        S.poly('glass', [(a + 0.05, 0.3, o['zb']), (b - 0.05, 0.3, o['zb']), (b - 0.05, 0.3, o['zt'] - 0.05), (a + 0.05, 0.3, o['zt'] - 0.05)])
        # sill ledge and hood moulding
        S.push(paint=trim)
        S.box('trim', a - 0.06, b + 0.06, -0.06, 0.02, o['zb'] - 0.06, o['zb'], 0.012)
        S.sweep_x('trim', [(0.0, o['zt'] + 0.04), (-0.04, o['zt'] + 0.04), (-0.04, o['zt'] + 0.1), (-0.08, o['zt'] + 0.13), (-0.08, o['zt'] + 0.16), (0.0, o['zt'] + 0.16)], a - 0.1, b + 0.1, cap=True)
        S.box('trim', a - 0.06, a, -0.03, 0, o['zb'], o['zt'] + 0.04, 0.008)
        S.box('trim', b, b + 0.06, -0.03, 0, o['zb'], o['zt'] + 0.04, 0.008)
        S.pop()
    for k in (1, 2):
        x = (bays[k - 1] + bays[k]) / 2
        pilaster(S, x, 0.2 * min(1.2, U.s), 0.06, F2 - 0.135, ops2[0]['zt'] + 0.05, 0.56, 0.2, accent if P.get('accent') else trim, 'fluted')
    for xp, own in ((0.0, left_party), (W, right_party)):
        if not own:
            continue
        xc = xp
        if end_left and xp == 0.0:
            xc = 0.14
        if end_right and xp == W:
            xc = W - 0.14
        pilaster(S, xc, 0.28, 0.1, F2 - 0.135, EAVE - 0.5, 0.5, 0.25, trim, 'plain', cap_w=0.42)
    # top cornice under the eave
    S.push(paint=trim)
    S.sweep_x('trim', [(0.0, EAVE - 0.47), (-0.05, EAVE - 0.47), (-0.05, EAVE - 0.42), (-0.12, EAVE - 0.36), (-0.12, EAVE - 0.3), (-0.2, EAVE - 0.24), (-0.2, EAVE - 0.18), (0.0, EAVE - 0.18)], 0.0, W, cap=True)
    S.pop()
    S.push(paint=wall)
    S.poly('plaster', [(0.0, 0.0, EAVE - 0.18), (W, 0.0, EAVE - 0.18), (W, 0.0, EAVE + 0.05), (0.0, 0.0, EAVE + 0.05)])
    S.pop()

    # ------------------------------------------------------------ roof
    pitch = rec.get('roof_pitch', 0.47)
    ov = 0.42
    run = 5.6
    ze = EAVE + 0.05
    # fascia board
    S.push(paint=srgb(P.get('fascia', '#5a3a30')))
    S.box('timber', 0.0, W, -ov - 0.03, -ov, ze - 0.18, ze + 0.04, 0.006)
    S.poly('timber', [(0.0, -ov, ze - 0.18), (0.0, 0.0, ze - 0.18), (W, 0.0, ze - 0.18), (W, -ov, ze - 0.18)])  # eave soffit
    S.pop()
    # clay pan-and-cover tiles: a corrugated sheet following the slope, tile courses as steps
    tw = 0.2
    n = max(4, int(W / tw))
    rows = []
    nl = 24
    for k in range(n * 6 + 1):
        x = W * k / (n * 6)
        ph = (k % 6) / 6.0
        bump = 0.035 * max(0.0, math.sin(ph * 2 * math.pi)) - 0.012 * max(0.0, -math.sin(ph * 2 * math.pi))
        row = []
        for j in range(nl + 1):
            d = -ov - 0.06 + (run + ov + 0.06) * j / nl
            z = ze + 0.03 + (d + ov) * math.tan(pitch)
            # courses: a small step every 0.24 m down the slope
            cz = 0.012 * ((d * 4.2) % 1.0)
            row.append((x, d, z + bump + cz))
        rows.append(row)
    S.push(paint=srgb(rec.get('roof', '#a9573a')))
    S.quad_strip('clay', rows, flip=True)
    # eave end of the tiles (cover-tile ends)
    for k in range(n):
        x = W * (k + 0.25) / n
        S.cylinder('clay', (x + tw * 0.25, -ov - 0.07, ze + 0.02), (x + tw * 0.25, -ov + 0.05, ze + 0.02 + 0.12 * math.tan(pitch)), 0.045, seg=8)
    S.pop()
    # gutter (half-round) and downpipe
    S.push(paint=srgb(P.get('gutter', '#e9e8ec')))
    S.cylinder('metal', (0.0, -ov - 0.1, ze - 0.06), (W, -ov - 0.1, ze - 0.06), 0.065, seg=10)
    if left_party:
        x = 0.22 if not end_left else 0.32
        S.cylinder('metal', (x, -ov - 0.1, ze - 0.1), (x, -0.2, ze - 0.5), 0.045, seg=8)
        S.cylinder('metal', (x, -0.2, ze - 0.5), (x, -0.2, fl + 0.1), 0.045, seg=8)
        for z in (3.0, 5.0, 7.5, 9.0):
            S.box('metal', x - 0.06, x + 0.06, -0.26, 0.0, z, z + 0.04, 0.004)
    S.pop()
    # party walls rising through the roof, with coping
    for xp, own in ((0.0, left_party), (W, right_party)):
        if not own:
            continue
        S.push(paint=wall)
        a, b = xp - 0.15, xp + 0.15
        if end_left and xp == 0.0:
            a, b = 0.0, 0.3
        if end_right and xp == W:
            a, b = W - 0.3, W
        prof = []
        S.box('plaster', a, b, -0.1, run, ze - 0.2, ze + 0.25, 0.015)
        # sloping top
        S.push(mat_mul(mat_translate(0, -0.1, ze + 0.25), [[1, 0, 0, 0], [0, math.cos(pitch), 0, 0], [0, math.sin(pitch), 1, 0], [0, 0, 0, 1]]))
        S.box('plaster', a, b, 0.0, (run + 0.1), -0.25, 0.32, 0.015)
        S.box('trim', a - 0.03, b + 0.03, -0.03, (run + 0.1), 0.32, 0.38, 0.012, paint=trim)
        S.pop()
        S.pop()
    # end walls of the row (the side of the end unit is seen down the street)
    S.push(paint=wall)
    if end_left:
        S.poly('plaster', [(0.0, 0.0, F1), (0.0, 0.0, ze), (0.0, run, ze + run * math.tan(pitch)), (0.0, run, F1)])
        S.poly('plaster', [(0.0, D, 0.0), (0.0, D, F1), (0.0, run, F1), (0.0, run, 0.0)])
    if end_right:
        S.poly('plaster', [(W, 0.0, F1), (W, run, F1), (W, run, ze + run * math.tan(pitch)), (W, 0.0, ze)])
        S.poly('plaster', [(W, D, 0.0), (W, run, 0.0), (W, run, F1), (W, D, F1)])
    S.pop()
    return U
