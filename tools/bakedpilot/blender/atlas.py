"""Unique-UV atlas for lightmaps and baked surface sets, at one texel density everywhere.

Charts: faces grown from a seed across shared edges while their normal stays within 45 degrees of the seed's
(so a chamfer joins the face it rounds off, a moulding's faces split at their corners). Each chart is
projected flat onto its seed plane at true scale, and the charts' rectangles are shelf-packed into the square
atlas; a binary search finds the largest texel density at which everything fits with `pad` texels around
each chart. (Blender's smart-project packing squashed islands when run headless; this is deterministic.)
"""
import math
import bmesh
import numpy as np


DENSITY = {'interior': 0.3, 'clay': 0.45, 'stock': 0.5, 'glass': 0.25, 'glow': 0.25, 'floor_tile': 0.8}


def unwrap(me, res, pad=3, name='atlas', max_angle=60.0, max_extent=4.0):
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bm.normal_update()
    nF = len(bm.faces)
    normals = np.array([f.normal[:] for f in bm.faces], dtype=np.float64)
    areas = np.array([f.calc_area() for f in bm.faces])
    cents = np.array([f.calc_center_median()[:] for f in bm.faces], dtype=np.float64)
    order = np.argsort(-areas)
    chart_of = -np.ones(nF, dtype=np.int64)
    cmin = math.cos(math.radians(max_angle))
    charts = []
    for seed in order:
        if chart_of[seed] >= 0:
            continue
        cid = len(charts)
        n0 = normals[seed]
        if np.linalg.norm(n0) < 0.5:
            n0 = np.array([0.0, 0.0, 1.0])
        chart_of[seed] = cid
        c0 = cents[seed]
        stack = [seed]
        members = []
        while stack:
            fi = stack.pop()
            members.append(fi)
            f = bm.faces[fi]
            for e in f.edges:
                for g in e.link_faces:
                    gi = g.index
                    # big flat areas (paving, long walls) are cut into charts of at most max_extent metres
                    if chart_of[gi] < 0 and np.dot(normals[gi], n0) > cmin and np.abs(cents[gi] - c0).max() < max_extent:
                        chart_of[gi] = cid
                        stack.append(gi)
        mname = me.materials[bm.faces[seed].material_index].name if len(me.materials) else ''
        charts.append((n0, members, DENSITY.get(mname, 1.0)))
    # project
    uvl = bm.loops.layers.uv.get(name) or bm.loops.layers.uv.new(name)
    proj = []
    for n0, members, dens in charts:
        n = n0 / (np.linalg.norm(n0) or 1)
        ref = np.array([0.0, 0.0, 1.0]) if abs(n[2]) < 0.9 else np.array([1.0, 0.0, 0.0])
        u = np.cross(ref, n)
        u /= np.linalg.norm(u)
        v = np.cross(n, u)
        pts = []
        for fi in members:
            for l in bm.faces[fi].loops:
                c = l.vert.co
                pts.append((c[0] * u[0] + c[1] * u[1] + c[2] * u[2], c[0] * v[0] + c[1] * v[1] + c[2] * v[2]))
        P = np.array(pts)
        mn = P.min(axis=0)
        sz = P.max(axis=0) - mn
        # lay long charts horizontally (better shelves)
        rot = sz[1] > sz[0]
        if rot:
            P = P[:, ::-1]
            mn = mn[::-1]
            sz = sz[::-1]
        # texel density per material: rooms seen through openings and the roof get fewer texels
        proj.append((members, (P - mn) * dens, sz * dens))

    def pack(k):
        """Shelf-pack at k texels per metre; returns placements or None if it does not fit."""
        idx = sorted(range(len(proj)), key=lambda i: -(proj[i][2][1]))
        x = y = shelf_h = 0
        place = [None] * len(proj)
        for i in idx:
            w = int(math.ceil(proj[i][2][0] * k)) + 2 * pad
            h = int(math.ceil(proj[i][2][1] * k)) + 2 * pad
            if w > res:
                return None
            if x + w > res:
                y += shelf_h
                x = 0
                shelf_h = 0
            if y + h > res:
                return None
            place[i] = (x, y)
            x += w
            shelf_h = max(shelf_h, h)
        return place

    lo, hi = 0.05, 2000.0
    best = None
    for _ in range(24):
        mid = math.sqrt(lo * hi)
        p = pack(mid)
        if p is None:
            hi = mid
        else:
            lo, best = mid, p
    if best is None:
        raise RuntimeError('atlas: %d charts do not fit in %d px even at the lowest density' % (len(proj), res))
    k = lo
    place = best
    used = 0.0
    for (members, P, sz), (x0, y0) in zip(proj, place):
        j = 0
        for fi in members:
            for l in bm.faces[fi].loops:
                px, py = P[j]
                l[uvl].uv = ((x0 + pad + px * k) / res, (y0 + pad + py * k) / res)
                j += 1
        used += (sz[0] * k) * (sz[1] * k)
    bm.to_mesh(me)
    bm.free()
    return {'charts': len(charts), 'texels_per_m': round(k, 1), 'texel_cm': round(100.0 / k, 2), 'fill': round(used / (res * res), 3)}


def split_small(ob, max_dim=0.8):
    """Split ob into (big, small): small = connected pieces whose bounding box is under max_dim metres
    (louvre blades, balusters, dentils, modillions, shop stock). Small pieces get vertex-baked light."""
    import bpy
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    # components by shared vertices
    parent = list(range(len(bm.verts)))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a
    for e in bm.edges:
        a, b = find(e.verts[0].index), find(e.verts[1].index)
        if a != b:
            parent[a] = b
    co = np.array([v.co[:] for v in bm.verts])
    root = np.array([find(i) for i in range(len(bm.verts))])
    order = np.argsort(root)
    small_root = set()
    r_sorted = root[order]
    cuts = np.flatnonzero(np.diff(r_sorted)) + 1
    for grp in np.split(order, cuts):
        c = co[grp]
        if (c.max(axis=0) - c.min(axis=0)).max() < max_dim:
            small_root.add(int(root[grp[0]]))
    small_faces = [f.index for f in bm.faces if int(root[f.verts[0].index]) in small_root]
    bm.free()
    sm = set(small_faces)
    ob_small = ob.copy()
    ob_small.data = me.copy()
    ob_small.name = ob.name + 'v'
    ob_small.data.name = me.name + 'v'
    bpy.context.scene.collection.objects.link(ob_small)
    for o, keep_small in ((ob, False), (ob_small, True)):
        b2 = bmesh.new()
        b2.from_mesh(o.data)
        b2.faces.ensure_lookup_table()
        kill = [f for f in b2.faces if (f.index in sm) != keep_small]
        bmesh.ops.delete(b2, geom=kill, context='FACES')
        b2.to_mesh(o.data)
        b2.free()
    return ob, ob_small
