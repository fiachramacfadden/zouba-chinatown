"""Everything on the Prius that is not the cut skin: lamp internals, grille slats and recesses, wheels and tyres,
mirrors, handles, plates, roof sign, cabin, livery decals. All in the game frame via blx.G / g2b.

Positions are the measured ones used by the game build (src/game/vehicles/hero/*.ts, REFS.md)."""
import math, os
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from blx import G, g2b, mesh_obj

AXLE_F, AXLE_R, WHEEL_Y = 1.35, -1.35, 0.3092
TRACK_F, TRACK_R = 1.53, 1.54


def bm_obj(bm, name, mat=None, smooth=True, coll=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    if smooth:
        me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    (coll or bpy.context.scene.collection).objects.link(ob)
    if mat is not None:
        me.materials.append(mat)
    return ob


def region_faces(body, regions, names):
    """Copy of the body faces of the given regions (before hems: only faces that are not part of a hem are
    returned, identified by lying on the skin)."""
    ids = [regions.index(n) for n in names]
    bm = bmesh.new(); bm.from_mesh(body.data)
    lay = bm.faces.layers.int.get('region')
    kill = [f for f in bm.faces if f[lay] not in ids]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    return bm


# ---------------------------------------------------------------- lamps and openings

def lamp_box(body, regions, name, region, depth, mat_back, mat_wall, inset=0.0):
    """A lamp housing behind a lens region: the lens surface pushed back along its normals by `depth`, closed to
    the lens edge by walls."""
    bm = region_faces(body, regions, [region])
    # drop the hem/flange faces (they face sideways): keep faces whose normal agrees with their neighbours' mean
    bm.normal_update()
    # the lens's outward direction: area-weighted normal of the faces that face away from the car's middle (the
    # panel shells' inner faces point the other way and must not cancel it)
    cmid = Vector((0, 0, 0.75))
    nmean = Vector((0, 0, 0))
    for f in bm.faces:
        if f.normal.dot((f.calc_center_median() - cmid).normalized()) > 0.2:
            nmean += f.normal * f.calc_area()
    nmean.normalize()
    # keep only the lens face itself (its rolled edge and flange turn away from the mean normal)
    side = [f for f in bm.faces if f.normal.dot(nmean) < 0.75]
    bmesh.ops.delete(bm, geom=side, context='FACES')
    bm.verts.ensure_lookup_table()
    edge = [e for e in bm.edges if e.is_boundary]
    bverts = set(v for e in edge for v in e.verts)
    cen = sum((v.co for v in bm.verts), Vector()) / max(1, len(bm.verts))
    # push back along a blend of the local and mean normals, and draw the border 6 mm in, so the housing stays
    # behind the lens and inside the opening wherever the lens wraps a corner
    dirs = {}
    for v in bm.verts:
        d = (v.normal + nmean * 1.5).normalized()
        dirs[v] = d
    lens_pos = {v: v.co.copy() for v in bm.verts}
    for v in bm.verts:
        v.co = v.co - dirs[v] * depth
        if v in bverts:
            v.co = v.co + (cen - v.co).normalized() * 0.006
    res = bmesh.ops.extrude_edge_only(bm, edges=edge)
    for g in res['geom']:
        if isinstance(g, bmesh.types.BMVert):
            src = [e.other_vert(g) for e in g.link_edges if e.other_vert(g) in lens_pos]
            if src:
                o = src[0]
                g.co = lens_pos[o] - dirs[o] * 0.004 + (cen - lens_pos[o]).normalized() * 0.003
    wall_faces = [g for g in res['geom'] if isinstance(g, bmesh.types.BMFace)]
    for f in wall_faces:
        f.material_index = 1
    bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f not in wall_faces])
    bm.normal_update()
    ob = bm_obj(bm, name)
    ob.data.materials.append(mat_back); ob.data.materials.append(mat_wall)
    return ob, nmean


def region_stats(body, regions, region):
    bm = region_faces(body, regions, [region])
    P = np.array([v.co[:] for v in bm.verts]); N = np.array([v.normal[:] for v in bm.verts]); bm.free()
    return P, N


def recess(body, regions, region, depth_fn, field=None, fade=0.008):
    """Push a region's faces back along their normals by depth_fn(game point) (grille slats as corrugation)."""
    me = body.data
    reg = np.zeros(len(me.polygons), int); me.attributes['region'].data.foreach_get('value', reg)
    rid = regions.index(region)
    vs = set()
    for p in me.polygons:
        if reg[p.index] == rid:
            vs.update(p.vertices)
    vs = sorted(vs)
    co = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    nr = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('normal', nr); nr = nr.reshape(-1, 3)
    G_ = np.stack([co[vs, 0], co[vs, 2], -co[vs, 1]], 1)
    k = np.ones(len(vs))
    if field is not None:
        sd = field.signed(G_, np.full(len(vs), rid))
        k = np.clip(sd / fade, 0, 1) ** 0.5
    for i, v in enumerate(vs):
        co[v] -= nr[v] * depth_fn(G_[i]) * k[i]
    me.vertices.foreach_set('co', co.ravel()); me.update()


# ---------------------------------------------------------------- wheels

def _spin(profile, segs=96, axis_x=True):
    """Revolve a profile [(r, x)] about the wheel axis (game x). Returns a bmesh in the wheel's local frame
    (x along the axle, outward positive)."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, r, 0.0)) for r, x in profile]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(1, 0, 0), angle=2 * math.pi, steps=segs, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.normal_update()
    return bm


def tyre_profile():
    """195/65R15 section: 126.75 mm sidewall, 195 mm width; tread with four circumferential grooves, shoulder
    blocks, a sidewall bulge, the bead on a 15-inch seat. (r, x) with x outward from the centre plane."""
    R, r0, W = 0.31725, 0.1905 + 0.006, 0.195
    pts = []
    # inner bead to outer bead across the tread; build one side and mirror
    side = [(r0, 0.082), (r0 + 0.015, 0.088), (0.235, 0.097), (0.262, 0.0985), (0.285, 0.096), (0.301, 0.09), (0.311, 0.08), (0.315, 0.07)]
    tread_x = [0.07, 0.062, 0.061, 0.052, 0.051, 0.03, 0.029, 0.018, 0.017, 0.0]
    tread_r = [R - 0.0015, R, R - 0.008, R - 0.008, R, R, R - 0.008, R - 0.008, R, R]
    half = side + list(zip(tread_r, tread_x))
    full = half + [(r, -x) for r, x in reversed(half[:-1])]
    return full


def wheel(name, centre, left, coll, mats):
    """Tyre, 15-inch five-double-spoke alloy, cap, disc and caliper; left: outer face toward +x."""
    s = 1 if left else -1
    obs = []
    bm = _spin(tyre_profile(), 128)
    obs.append(bm_obj(bm, name + '_tyre', mats['tyre'], coll=coll))
    # rim barrel and flange
    prof = [(0.183, -0.08), (0.191, -0.083), (0.196, -0.078), (0.19, -0.07), (0.176, -0.05), (0.172, 0.0), (0.176, 0.05), (0.19, 0.068), (0.197, 0.074), (0.199, 0.079), (0.192, 0.083), (0.181, 0.078)]
    bm = _spin(prof, 96)
    obs.append(bm_obj(bm, name + '_rim', mats['alloy'], coll=coll))
    # face: dished disc between hub and rim with ten windows in five pairs
    bm = bmesh.new()
    nseg, nr = 240, 9
    rr = np.linspace(0.035, 0.178, nr)
    def dish(r):
        return 0.058 + 0.012 * (1 - (r / 0.178) ** 2) - 0.02 * max(0, (r - 0.15) / 0.028) ** 2
    grid = []
    for i, r in enumerate(rr):
        row = []
        for k in range(nseg):
            a = 2 * math.pi * k / nseg
            row.append(bm.verts.new((dish(r), r * math.cos(a), r * math.sin(a))))
        grid.append(row)
    def open_at(r, a):
        # five double spokes: pair centres every 72 deg, each spoke 9 deg wide, pair gap 7 deg, windows elsewhere
        if r < 0.07 or r > 0.165:
            return False
        ph = (math.degrees(a) % 72.0) - 36.0
        w = 4.6 + 3.0 * (r - 0.07) / 0.1  # spokes widen toward the rim
        in_spoke = abs(abs(ph) - 4.8 - (r - 0.07) * 18) < w / 2 if abs(ph) < 30 else False
        return not in_spoke
    for i in range(nr - 1):
        for k in range(nseg):
            r, a = (rr[i] + rr[i + 1]) / 2, 2 * math.pi * (k + 0.5) / nseg
            if open_at(r, a):
                continue
            bm.faces.new((grid[i][k], grid[i][(k + 1) % nseg], grid[i + 1][(k + 1) % nseg], grid[i + 1][k]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.012)
    bm.normal_update()
    ob = bm_obj(bm, name + '_face', mats['alloy'], coll=coll)
    m = ob.modifiers.new('sub', 'SUBSURF'); m.levels = 1; m.render_levels = 2
    obs.append(ob)
    # hub, lug nuts, cap
    bm = _spin([(0.0, 0.074), (0.025, 0.074), (0.03, 0.07), (0.036, 0.06), (0.04, 0.03)], 48)
    obs.append(bm_obj(bm, name + '_cap', mats['alloyDark'], coll=coll))
    # dark inner barrel behind the spokes and the brake disc
    bm = _spin([(0.17, -0.07), (0.17, 0.045), (0.05, 0.045)], 64)
    obs.append(bm_obj(bm, name + '_barrel', mats['steelDark'], coll=coll))
    bm = _spin([(0.06, 0.0), (0.1275, 0.0), (0.1275, 0.025), (0.06, 0.025)], 72)
    obs.append(bm_obj(bm, name + '_disc', mats['disc'], coll=coll))
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(0.05, 0.06, 0.11), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0.012, 0.0, 0.0), verts=bm.verts)
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(30 if left else 30), 3, 'X'), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0.0, 0.11 * math.sin(math.radians(30)), 0.11 * math.cos(math.radians(30))), verts=bm.verts)
    obs.append(bm_obj(bm, name + '_caliper', mats['caliper'], smooth=False, coll=coll))
    # place: local x -> game x (outward), local y/z in the wheel plane
    cx, cy, cz = centre
    M = Matrix(((s, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
    T = Matrix.Translation(Vector(G(cx, cy, cz)))
    toB = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # local (x, y, z) game -> Blender
    for o in obs:
        o.data.transform(toB @ M)
        if not left:
            o.data.flip_normals()
        o.matrix_world = T
    return obs


# ---------------------------------------------------------------- small parts

def rounded_box(name, size, r, mat, coll=None, sub=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    ob = bm_obj(bm, name, mat, coll=coll)
    b = ob.modifiers.new('bev', 'BEVEL'); b.width = r; b.segments = 3; b.limit_method = 'NONE'
    if sub:
        m = ob.modifiers.new('sub', 'SUBSURF'); m.levels = sub; m.render_levels = sub
    return ob


def surface_point(bvh, eye_g, dir_g):
    """Ray from a game-frame point along a game-frame direction onto the body: hit point and normal (game)."""
    o = Vector(G(*eye_g)); d = Vector(G(*dir_g)).normalized()
    loc, n, _, _ = bvh.ray_cast(o, d)
    if loc is None:
        return None, None
    return np.array([loc.x, loc.z, -loc.y]), np.array([n.x, n.z, -n.y])


def frame_matrix(p_g, n_g, up_g=(0, 1, 0)):
    """Blender matrix with local Z along the game normal, local Y toward game up projected."""
    n = Vector(G(*n_g)).normalized(); up = Vector(G(*up_g))
    x = up.cross(n).normalized(); y = n.cross(x)
    M = Matrix((x, y, n)).transposed().to_4x4()
    M.translation = Vector(G(*p_g))
    return M


def mirror_pod(name, left, mats, coll):
    """Door mirror: paint cap on a black skirt, glass on the back, black arm to a foot on the door's sail."""
    s = 1 if left else -1
    obs = []
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=28, radius=1.0)
    for v in bm.verts:
        x, y, z = v.co  # x across (outboard), y up (Blender z), z fwd (Blender -y) -- build in game local then convert
        ux, uy, uz = v.co.x, v.co.z, -v.co.y
        sq = lambda a, e: math.copysign(abs(a) ** e, a)
        tap = 1 - 0.16 * max(0.0, ux)
        zz = sq(uz, 0.8) * 0.07 * (1 - 0.3 * max(0, ux)) if uz >= 0 else -min(abs(uz) ** 0.8 * 0.07, 0.034)
        gx, gy, gz = sq(ux, 0.62) * 0.11, sq(uy, 0.7) * 0.065 * tap + 0.004 * ux, zz - 0.018
        v.co = Vector(G(gx, gy, gz))
    bm.normal_update()
    cap = bm_obj(bm, name + '_cap', mats['paint'], coll=coll)
    obs.append(cap)
    # glass: an ellipse disc on the back face
    bm = bmesh.new()
    ring = [bm.verts.new(G(0.1 * 0.86 * math.cos(a), 0.06 * 0.86 * math.sin(a), -0.05)) for a in np.linspace(0, 2 * math.pi, 48, endpoint=False)]
    bm.faces.new(ring[::-1])
    obs.append(bm_obj(bm, name + '_glass', mats['chrome'], coll=coll))
    # arm
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=G(0.11, 0.028, 0.05), verts=bm.verts)
    bmesh.ops.translate(bm, vec=G(-0.085, -0.045, 0.0), verts=bm.verts)
    arm = bm_obj(bm, name + '_arm', mats['blackSatin'], coll=coll)
    b = arm.modifiers.new('bev', 'BEVEL'); b.width = 0.008; b.segments = 3
    obs.append(arm)
    head = (0.97, 1.035, 0.78); yaw = 0.1
    R = Matrix.Rotation(yaw * s, 4, 'Z')
    for o in obs:
        if not left:
            o.data.transform(Matrix.Scale(-1, 4, (1, 0, 0))); o.data.flip_normals()
        o.matrix_world = Matrix.Translation(Vector(G(s * head[0], head[1], head[2]))) @ R
    return obs


# ---------------------------------------------------------------- textures drawn in code

def text_texture(path, size, draw):
    from PIL import Image, ImageDraw
    im = Image.new('RGBA', size, (0, 0, 0, 0))
    draw(im, ImageDraw.Draw(im))
    im.save(path)
    return path


def font(sz, bold=True, italic=False):
    from PIL import ImageFont
    n = 'LiberationSans-' + ('Bold' if bold else 'Regular') + ('Italic' if italic else '')
    n = n.replace('-RegularItalic', '-Italic').replace('-BoldItalic', '-BoldItalic')
    return ImageFont.truetype('/usr/share/fonts/truetype/liberation/%s.ttf' % n, sz)


def plate_texture(path, text):
    def d(im, dr):
        W, H = im.size
        dr.rounded_rectangle((0, 0, W - 1, H - 1), radius=18, fill=(8, 8, 9, 255))
        dr.rounded_rectangle((10, 10, W - 11, H - 11), radius=12, outline=(70, 70, 72, 255), width=4)
        f = font(150)
        w = dr.textlength(text, font=f)
        dr.text(((W - w) / 2, H / 2 - 80), text, font=f, fill=(236, 236, 232, 255))
    return text_texture(path, (1040, 220), d)


def livery_texture(path):
    """Atlas (2048 x 1024, 1 px = 0.5 mm): wordmark with swoosh, the zig tile with BOOK NOW, hotline."""
    def d(im, dr):
        f = font(120, True, True)
        dr.text((20, 30), 'COMFORT', font=f, fill=(255, 255, 255, 255))
        w = dr.textlength('COMFORT', font=f)
        dr.text((20 + w, 30), 'DELGRO', font=f, fill=(242, 92, 30, 255))
        # swoosh under the wordmark: a long sliver, orange over white
        L = 20 + w + dr.textlength('DELGRO', font=f)
        dr.polygon([(int(L * 0.42), 185), (L, 160), (L - 10, 178), (int(L * 0.46), 196)], fill=(242, 92, 30, 255))
        dr.polygon([(int(L * 0.40), 198), (L - 12, 182), (L - 22, 196), (int(L * 0.44), 206)], fill=(255, 255, 255, 255))
        # zig tile (0.24 x 0.24 m = 480 px)
        x0, y0 = 40, 300
        dr.rounded_rectangle((x0, y0, x0 + 480, y0 + 480), radius=70, fill=(255, 255, 255, 255))
        dr.rounded_rectangle((x0 + 22, y0 + 22, x0 + 458, y0 + 458), radius=54, fill=(10, 60, 190, 255))
        fz = font(250)
        dr.text((x0 + 240 - dr.textlength('zig', font=fz) / 2, y0 + 80), 'zig', font=fz, fill=(255, 255, 255, 255))
        fb = font(78, False)
        dr.text((x0 + 240 - dr.textlength('BOOK NOW', font=fb) / 2, y0 + 510), 'BOOK NOW', font=fb, fill=(255, 255, 255, 255))
        fh = font(90)
        dr.text((700, 330), '6552 1111', font=fh, fill=(255, 255, 255, 255))
    return text_texture(path, (2048, 1024), d)


def decal(body, name, region_names, regions, view, centre, size, atlas_box, mat, side_sign=1, lift=0.0004, coll=None):
    """Vinyl laid on the body: the body faces of the given panels inside the art's box in a view, lifted off the
    paint by `lift`, UVs from the view (planar), mapped into the atlas box (u0, v0, u1, v1). The edges stand a
    further 0.15 mm proud (vinyl edge lift)."""
    bm = region_faces(body, regions, region_names)
    bm.normal_update()
    cz, cy = centre; w, h = size
    def ab(p):  # game point -> art coords (0..1)
        gx, gy, gz = p.x, p.z, -p.y
        if view == 'side':
            a = (cz + w / 2 - gz) / w if side_sign > 0 else (gz - (cz - w / 2)) / w
            return a, (gy - (cy - h / 2)) / h, gx * side_sign
        a = (cz + w / 2 - gx) / w  # rear: cz is x
        return a, (gy - (cy - h / 2)) / h, -gz
    kill = []
    for f in bm.faces:
        if f.normal.dot(Vector(G(side_sign, 0, 0) if view == 'side' else G(0, 0, -1))) < 0.3:
            kill.append(f); continue
        c = ab(f.calc_center_median())
        if not (-0.02 < c[0] < 1.02 and -0.02 < c[1] < 1.02) or c[2] < 0:
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    if not bm.faces:
        bm.free(); return None
    for l in list(bm.loops.layers.uv.values())[1:]:
        bm.loops.layers.uv.remove(l)
    uv = bm.loops.layers.uv.active or bm.loops.layers.uv.new('UVMap')
    u0, v0, u1, v1 = atlas_box
    edge = set(v for e in bm.edges if e.is_boundary for v in e.verts)
    for v in bm.verts:
        v.co += v.normal * (lift + (0.00015 if v in edge else 0.0))
    for f in bm.faces:
        for l in f.loops:
            a, b, _ = ab(l.vert.co)
            l[uv].uv = (u0 + (u1 - u0) * a, v0 + (v1 - v0) * b)
    return bm_obj(bm, name, mat, coll=coll)
