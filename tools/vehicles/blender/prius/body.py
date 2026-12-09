"""Cut the subdivided Prius skin into its panels, glass and lamp lenses with real shut lines.

Every high-poly vertex is looked up on the measured skin raster (chart.bin) to find which panel it belongs to and
how far it lies inside that panel's outline. Faces take the panel of their centre; the mesh is split along panel
borders; every panel's border vertices are then slid along the surface onto the iso-line `half gap + edge radius`
of their own outline (a few Newton steps on the interpolated distance field), so the cut follows the measured
line, not the mesh. Every panel is then given its 1.2 mm thickness (Solidify with rims): the shut line is a
1 mm gap between two panel edges with depth behind it, closed further in by the dark inner shell (build.py).
An extruded rolled hem was tried first and dropped: on 40 k border vertices it folded where three panels meet.
"""
import math
import numpy as np
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HALF_GAP = 0.0003       # with the 0.2 mm snap margin: 1.0 mm between panels
THICK = 0.0012          # panel shell thickness

PAINT = {'bumperF', 'bonnet', 'wingF', 'doorF', 'doorR', 'quarter', 'fuelFlap', 'bumperR', 'tailgate_lower', 'roof', 'tailgate_upper'}
GLASS = {'windscreen', 'doorF_glass', 'doorR_glass', 'quarter_glass', 'aPillar_light', 'backlight', 'lowerGlass'}
LENS = {'headlampLens': 'lensClear', 'tailLampClear': 'lensClear', 'fogLens': 'lensClear', 'tailLampLens': 'lensRed'}
MAT = {**{k: 'paint' for k in PAINT}, **{k: 'glass' for k in GLASS}, **LENS,
       'bumperR_lower': 'blackGrain', 'intakeFace': 'blackGrain', 'slotFace': 'blackGloss', 'cowl': 'blackGrain',
       'quarter_garnish': 'blackGloss', 'aPillar_garnish': 'blackGloss', 'doorF_frame': 'blackSatin', 'doorR_frame': 'blackSatin'}
# per-region edge treatment: (half gap, edge radius, flange depth)
EDGE = {k: (HALF_GAP,) for k in MAT}  # half gap per region
for k in GLASS:
    EDGE[k] = (0.0012,)   # glass sits in a 2-3 mm black rubber channel
for k in LENS:
    EDGE[k] = (0.0006,)
EDGE['intakeFace'] = EDGE['slotFace'] = (0.0,)


def b2g(V):
    return np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1)


def g2bv(V):
    return np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1)


class Field:
    """Signed distance inside region A at arbitrary points: nearest raster sample plus a tangent-plane linear
    fit over its neighbours (the raster spacing is ~2 mm; the fit brings the error well under 0.3 mm)."""

    def __init__(self, chart):
        self.c = chart
        self.NU, self.NV = chart.h['NU'], chart.h['NV']
        self.P = chart.P.reshape(-1, 3)
        self.R = chart.R.reshape(-1)
        self.D = chart.D.reshape(-1)

    def signed(self, Xg, A):
        """Xg: game-frame points (x folded internally); A: region index per point. Returns s (m, + inside A)."""
        Xf = Xg.copy(); Xf[:, 0] = np.abs(Xf[:, 0])
        _, k = self.c.kdtree().query(Xf)
        NV = self.NV
        a, b = k // NV, k % NV
        a = np.clip(a, 1, self.NU - 2); b = np.clip(b, 1, NV - 2)
        k0 = a * NV + b
        def s_at(kk):
            return np.where(self.R[kk] == A, self.D[kk], -self.D[kk])
        s0 = s_at(k0)
        du = (s_at(k0 + NV) - s_at(k0 - NV)) / 2; dv = (s_at(k0 + 1) - s_at(k0 - 1)) / 2
        Pu = (self.P[k0 + NV] - self.P[k0 - NV]) / 2; Pv = (self.P[k0 + 1] - self.P[k0 - 1]) / 2
        d = Xf - self.P[k0]
        # solve [Pu Pv] [x y]^T ~= d (least squares, 2x2 normal equations)
        a11 = (Pu * Pu).sum(1); a12 = (Pu * Pv).sum(1); a22 = (Pv * Pv).sum(1)
        b1 = (Pu * d).sum(1); b2 = (Pv * d).sum(1)
        det = a11 * a22 - a12 * a12 + 1e-18
        x = (a22 * b1 - a12 * b2) / det; y = (a11 * b2 - a12 * b1) / det
        # where the linear fit straddles a corner of the region (|ds| jumps), fall back to the sample
        lin = s0 + du * x + dv * y
        ok = (np.abs(du) < 0.004) & (np.abs(dv) < 0.004)
        return np.where(ok, lin, s0)


def subdivide_apply(ob, level):
    s = ob.modifiers.get('subd') or ob.modifiers.new('subd', 'SUBSURF')
    s.levels = level; s.render_levels = level; s.use_limit_surface = True; s.quality = 3
    s.use_creases = True; s.boundary_smooth = 'PRESERVE_CORNERS'; s.uv_smooth = 'NONE'
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    return me


def cut(ob_cage, chart, level=4, name='body_hi', log=print, island_min=None):
    regions = chart.regions
    if island_min is None:
        island_min = 12 * 4 ** (level - 3)
    me = subdivide_apply(ob_cage, level)
    bm = bmesh.new(); bm.from_mesh(me)
    bm.faces.ensure_lookup_table(); bm.verts.ensure_lookup_table()
    # BVH of the uncut surface for re-projection
    bvh = BVHTree.FromBMesh(bm)
    # ---- face regions from face centres
    # the cage carries its chart position as UVs (u = 0.5 + 0.5 J / J1 on either half, v = I / I1, linear inside
    # each cage face), so a face's panel is read straight off the raster at its chart position: exact on the
    # cage lines that are outlines (the bonnet's front edge is key row F7), no nearest-point jumps over creases
    h = chart.h
    uvl = bm.loops.layers.uv.active
    UV = np.array([np.mean([l[uvl].uv[:] for l in f.loops], 0) for f in bm.faces])
    Jc = np.abs(UV[:, 0] - 0.5) * 2 * h['J1']; Ic = UV[:, 1] * h['I1']
    a = np.clip(np.rint(Ic / h['I1'] * (h['NU'] - 1)).astype(int), 0, h['NU'] - 1)
    b = np.clip(np.rint(Jc / h['J1'] * (h['NV'] - 1)).astype(int), 0, h['NV'] - 1)
    Rf = chart.R[a, b].astype(int).copy()
    # unknown (outside every outline: underside returns) -> nearest known neighbour over a few passes
    for _ in range(6):
        bad = np.nonzero(Rf == 255)[0]
        if not len(bad):
            break
        for fi in bad:
            for e in bm.faces[fi].edges:
                for g in e.link_faces:
                    if Rf[g.index] != 255:
                        Rf[fi] = Rf[g.index]; break
                if Rf[fi] != 255:
                    break
    Rf[Rf == 255] = regions.index('bumperR_lower')
    # despeckle: a face whose neighbours mostly disagree takes the majority (removes single-face islands)
    for _ in range(2):
        newR = Rf.copy()
        for f in bm.faces:
            nb = [g.index for e in f.edges for g in e.link_faces if g is not f]
            vals, cnt = np.unique(Rf[nb], return_counts=True)
            if cnt.max() >= 3 and vals[cnt.argmax()] != Rf[f.index]:
                newR[f.index] = vals[cnt.argmax()]
        Rf = newR
    # small islands (slivers where three outlines meet, raster noise) join the region around them
    adj = [[g.index for e in f.edges for g in e.link_faces if g is not f] for f in bm.faces]
    for _ in range(2):
        seen = np.zeros(len(Rf), bool)
        for f0 in range(len(Rf)):
            if seen[f0]:
                continue
            comp, stack, r = [], [f0], Rf[f0]
            seen[f0] = True
            while stack:
                f = stack.pop(); comp.append(f)
                for g in adj[f]:
                    if not seen[g] and Rf[g] == r:
                        seen[g] = True; stack.append(g)
            if len(comp) < island_min:
                cs = set(comp)
                nb = [Rf[g] for f in comp for g in adj[f] if g not in cs]
                if nb:
                    vals, cnt = np.unique(nb, return_counts=True)
                    Rf[comp] = vals[cnt.argmax()]
    lay = bm.faces.layers.int.new('region')
    for f in bm.faces:
        f[lay] = int(Rf[f.index])
    # ---- the skin's own open edges (arch lips, sill, bumper lower edges) are marked before the split
    olay = bm.verts.layers.int.new('open')
    for v in bm.verts:
        v[olay] = 1 if v.is_boundary else 0
    # ---- split along region borders
    border = [e for e in bm.edges if len(e.link_faces) == 2 and e.link_faces[0][lay] != e.link_faces[1][lay]]
    bmesh.ops.split_edges(bm, edges=border)
    bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    # ---- border vertices of every piece (including the mesh's own open edges)
    bverts = [v for v in bm.verts if v.is_boundary]
    log('cut: %d faces, %d border verts' % (len(bm.faces), len(bverts)))
    vreg = np.array([v.link_faces[0][lay] for v in bverts])
    field = Field(chart)
    # inward tangent per border vertex
    def inward(v):
        t = Vector((0, 0, 0))
        for e in v.link_edges:
            if e.is_boundary:
                f = e.link_faces[0]
                d = (e.other_vert(v).co - v.co).normalized()
                w = f.normal.cross(d)
                if (f.calc_center_median() - v.co).dot(w) < 0:
                    w = -w
                t += w
        return t.normalized() if t.length > 1e-12 else Vector((0, 0, 0))
    open_edge = np.array([v[olay] == 1 for v in bverts])
    targets = np.array([EDGE[regions[r]][0] + 0.0002 for r in vreg])
    # neighbours along each border loop (same piece)
    bnb = {}
    for v in bverts:
        bnb[v] = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
    def smooth_border(k=0.5):
        newco = {}
        for v in bverts:
            nb = bnb[v]
            if v[olay] == 1 or len(nb) != 2:
                continue
            newco[v] = v.co.lerp((nb[0].co + nb[1].co) / 2, k)
        for v, p in newco.items():
            loc, *_ = bvh.find_nearest(p)
            if loc is not None:
                v.co = loc
    for it in range(6):
        for _ in range(2):
            smooth_border(0.4)
        X = np.array([v.co[:] for v in bverts])
        s = field.signed(b2g(X), vreg)
        step = np.clip(targets - s, -0.004, 0.004)
        step[open_edge] = 0.0  # the skin's own edges (arch lips, sill, bumper lower edges) stay
        T = [inward(v) for v in bverts]
        mx = 0
        for v, t, st in zip(bverts, T, step):
            if st == 0:
                continue
            p = v.co + t * float(st)
            loc, n, _, _ = bvh.find_nearest(p)
            if loc is not None:
                v.co = loc
            mx = max(mx, abs(st))
        log('  snap %d: max move %.2f mm' % (it, mx * 1000))
    # relax the first ring inside each border a little so snapped borders do not leave thin slivers
    ring = set()
    for v in bverts:
        for e in v.link_edges:
            o = e.other_vert(v)
            if not o.is_boundary:
                ring.add(o)
    for _ in range(2):
        for v in ring:
            avg = sum((e.other_vert(v).co for e in v.link_edges), Vector()) / len(v.link_edges)
            loc, *_ = bvh.find_nearest(v.co.lerp(avg, 0.5))
            if loc is not None:
                v.co = loc
    bm.normal_update()
    out = bpy.data.meshes.new(name)
    bm.to_mesh(out); bm.free()
    out.shade_smooth()
    ob = bpy.data.objects.new(name, out)
    bpy.context.scene.collection.objects.link(ob)
    # ---- panel thickness: every panel is a 1.2 mm shell; at each cut its rim is the panel edge, and smooth
    #      shading across the rim gives it the rounded look of a rolled edge (the bake carries it to the game)
    sol = ob.modifiers.new('panel', 'SOLIDIFY')
    sol.thickness = THICK; sol.offset = -1.0; sol.use_rim = True; sol.use_even_offset = False
    sol.use_quality_normals = False; sol.nonmanifold_thickness_mode = 'FIXED'
    dg = bpy.context.evaluated_depsgraph_get()
    me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    ob.modifiers.clear(); old = ob.data; ob.data = me2; bpy.data.meshes.remove(old)
    log('panels: %d faces with their thickness' % len(me2.polygons))
    return ob
