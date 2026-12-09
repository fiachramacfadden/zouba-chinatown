"""Build the high-poly hero Prius in Blender, entirely from code.
   python build.py -- <work dir with cage.json, chart.bin> [out.blend]
The .blend is a working file (not committed); render.py and bake.py open it."""
import sys, os, json, time, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..', 'lib'), HERE]
import bpy, bmesh, numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from blx import reset, G, g2b, collection
from fit import Chart, make_cage, fit_cage
from body import cut, MAT, GLASS
from look import materials, image_material, principled
import parts as P

args = sys.argv[sys.argv.index('--') + 1:]
W = args[0]
OUT = args[1] if len(args) > 1 else os.path.join(W, 'prius_hi.blend')
LEVEL = int(os.environ.get('LEVEL', '4'))
t0 = time.time()
log = lambda *a: print('[build %5.0fs]' % (time.time() - t0), *a, flush=True)
s = reset()
M = materials()
C = json.load(open(os.path.join(W, 'cage.json')))
chart = Chart(os.path.join(W, 'chart.bin'))
regions = chart.regions

# ---------------------------------------------------------------- body
cage, X, maps = make_cage(chart, C, name='body_cage')
rms, mx = fit_cage(cage, chart, maps, bend=100.0)
log('cage fitted: limit surface %.1f mm rms, %.1f mm max from the measured skin' % (rms * 1000, mx * 1000))
body = cut(cage, chart, level=LEVEL, name='body', log=log)
cage.hide_render = True; cage.hide_viewport = True
cage['fit_rms_mm'], cage['fit_max_mm'] = rms * 1000, mx * 1000
# materials by region; glass frit bands; dark glass behind the B-pillar (the fleet's tinted rear glass)
names = list(M)
for n in names:
    body.data.materials.append(M[n])
me = body.data
reg = np.zeros(len(me.polygons), int); me.attributes['region'].data.foreach_get('value', reg)
mi = np.array([names.index(MAT[regions[r]]) for r in reg])
for k, r in enumerate(reg):
    if regions[r] in ('doorR_glass', 'quarter_glass', 'backlight', 'lowerGlass'):
        mi[k] = names.index('glassTint')
# frit: faces of the windscreen and backlight within 30 mm of their edge
cen = np.array([p.center[:] for p in me.polygons])
from body import Field, b2g
fld = Field(chart)
glass_ids = [regions.index(n) for n in ('windscreen', 'backlight', 'lowerGlass')]
sel = np.isin(reg, glass_ids)
if sel.any():
    sg = fld.signed(b2g(cen[sel]), reg[sel])
    fr = np.nonzero(sel)[0][sg < 0.03]
    mi[fr] = names.index('frit')
me.polygons.foreach_set('material_index', mi); me.update()
log('body: %d faces' % len(me.polygons))

# grille: the lower intake pushed back 28 mm with five slats standing 6 mm proud of the opening's floor
def intake_depth(g):
    y = g[1]
    slat = 0.0
    for yc in (0.262, 0.29, 0.318, 0.346, 0.374):
        slat = max(slat, max(0.0, 1 - abs(y - yc) / 0.0055) ** 0.6)
    return 0.028 - 0.022 * slat
from body import Field as _F
_fld = _F(chart)
P.recess(body, regions, 'intakeFace', intake_depth, _fld)
P.recess(body, regions, 'slotFace', lambda g: 0.012, _fld, 0.004)

coll = collection('parts')
bvh = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())

# ---------------------------------------------------------------- lamps
for side in (1,):
    hl, n = P.lamp_box(body, regions, 'headlamp_housing', 'headlampLens', 0.07, M['lampBack'], M['lampBlack'])
    tl, _ = P.lamp_box(body, regions, 'taillamp_housing', 'tailLampLens', 0.05, M['lampRed'], M['lampBlack'])
    tc, _ = P.lamp_box(body, regions, 'taillamp_clear_housing', 'tailLampClear', 0.04, M['lampBack'], M['lampBlack'])
    fp, _ = P.lamp_box(body, regions, 'fog_housing', 'fogLens', 0.035, M['lampBack'], M['lampBlack'])
# projector, its chrome ring, and the dark blade of the headlamp: placed from the lens outline
Pl, Nl = P.region_stats(body, regions, 'headlampLens')
for s_ in (1, -1):
    Q = Pl[(Pl[:, 0] * s_) > 0]
    if not len(Q):
        continue
    g = b2g(Q)
    # the projector sits in the outer, upper end of the lamp, ~85 mm back from the lens
    out = g[np.argsort(-np.abs(g[:, 0]))[: max(10, len(g) // 6)]].mean(0)
    cen_ = g.mean(0)
    pc = cen_ + (out - cen_) * 0.45 - np.array([0, 0, 0.06]) + np.array([-s_ * 0.03, 0.005, 0.0])
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=0.03)
    o = P.bm_obj(bm, 'projector_%d' % s_, M['lensClear'], coll=coll); o.location = Vector(G(*pc))
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=32, radius1=0.04, radius2=0.032, depth=0.03)
    o = P.bm_obj(bm, 'projector_ring_%d' % s_, M['chrome'], coll=coll); o.location = Vector(G(pc[0], pc[1], pc[2] - 0.01)); o.rotation_euler = (math.radians(90), 0, 0)
    # blade: a dark band along the lower inner edge of the lamp (the slim black strip seen in the photographs)
    lo = g[g[:, 1] < np.percentile(g[:, 1], 30)]
    lo = lo[np.argsort(lo[:, 2])]
    if len(lo) > 4:
        bm = bmesh.new()
        pts = lo[:: max(1, len(lo) // 24)]
        prev = None
        for p in pts:
            a = bm.verts.new(G(p[0] * 0.995, p[1] + 0.004, p[2] - 0.012)); b = bm.verts.new(G(p[0] * 0.99, p[1] + 0.022, p[2] - 0.03))
            if prev:
                bm.faces.new((prev[0], prev[1], b, a))
            prev = (a, b)
        P.bm_obj(bm, 'headlamp_blade_%d' % s_, M['lampBlack'], coll=coll)
# tail lamp light guide: a red tube along the lamp outline, 12 mm inside the lens
Pt, _ = P.region_stats(body, regions, 'tailLampLens')
log('lamps done')

# ---------------------------------------------------------------- wheels, arch liners, underbody
for name, z, tr, left in (('wheel_FL', AX := P.AXLE_F, P.TRACK_F, True), ('wheel_FR', P.AXLE_F, P.TRACK_F, False), ('wheel_RL', P.AXLE_R, P.TRACK_R, True), ('wheel_RR', P.AXLE_R, P.TRACK_R, False)):
    x = (tr / 2) * (1 if left else -1)
    P.wheel(name, (x, P.WHEEL_Y, z), left, collection(name), M)
for z in (P.AXLE_F, P.AXLE_R):
    for sx in (1, -1):
        bm = bmesh.new()
        segs = 40
        ring = []
        for k in range(segs + 1):
            a = math.radians(-20 + 220 * k / segs)
            r = 0.39
            ring.append([bm.verts.new(G(sx * x0, P.WHEEL_Y + r * math.sin(a), z + r * math.cos(a))) for x0 in (0.6, 0.868)])
        for k in range(segs):
            bm.faces.new((ring[k][0], ring[k][1], ring[k + 1][1], ring[k + 1][0]))
        P.bm_obj(bm, 'arch_liner', M['blackGrain'], coll=coll)
bm = bmesh.new()
for (a, b) in [((-0.82, 0.17, 2.15), (0.82, 0.17, -2.1))]:
    vs = [bm.verts.new(G(*p)) for p in ((a[0], a[1], a[2]), (b[0], a[1], a[2]), (b[0], a[1], b[2]), (a[0], a[1], b[2]))]
    bm.faces.new(vs)
P.bm_obj(bm, 'underbody', M['underbody'], coll=coll)

# ---------------------------------------------------------------- mirrors, handles
for left in (True, False):
    P.mirror_pod('mirror_%s' % ('L' if left else 'R'), left, M, coll)
for zc, yc in ((-0.02, 0.827), (-1.095, 0.938)):
    for sx in (1, -1):
        p, n = P.surface_point(bvh, (sx * 1.5, yc, zc), (-sx, 0, 0))
        if p is None:
            continue
        o = P.rounded_box('handle', G(0.022, 0.2, 0.03), 0.009, M['paint'], coll=coll)
        o.matrix_world = P.frame_matrix(p + n * 0.006, n)
        o.rotation_euler = o.matrix_world.to_euler()
        o.scale = (1, 1, 1)
        o.data.transform(Matrix.Rotation(math.radians(90), 4, 'Z'))

# ---------------------------------------------------------------- plates, emblems
tex = os.path.join(W, 'tex'); os.makedirs(tex, exist_ok=True)
pm = image_material('plate', P.plate_texture(os.path.join(tex, 'plate.png'), 'SHD 3187M'), rough=0.25, coat=0.6, alpha=False)
for zdir, y, name in ((1, 0.447, 'plate_F'), (-1, 0.783, 'plate_R')):
    p, n = P.surface_point(bvh, (0, y, 3.0 * zdir), (0, 0, -zdir))
    bm = bmesh.new()
    w, h = 0.52, 0.11
    vs = [bm.verts.new((x, 0, yy)) for x, yy in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]
    f = bm.faces.new(vs if zdir > 0 else vs[::-1])
    uv = bm.loops.layers.uv.new('UVMap')
    for l, (u, v) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1)) if zdir > 0 else ((1, 1), (0, 1), (0, 0), (1, 0))):
        l[uv].uv = (u, v)
    o = P.bm_obj(bm, name, pm, smooth=False, coll=coll)
    o.location = Vector(G(0, y, p[2] + zdir * 0.012)) if p is not None else Vector(G(0, y, 2.3 * zdir))
    bk = P.rounded_box(name + '_back', (0.53, 0.006, 0.118), 0.002, M['blackSatin'], coll=coll, sub=0)
    bk.location = o.location + Vector(G(0, 0, -zdir * 0.0035))
    if zdir < 0:
        o.rotation_euler = (0, 0, 0)
for zdir, y, name in ((1, 0.578, 'emblem_F'), (-1, 0.924, 'emblem_R')):
    p, n = P.surface_point(bvh, (0, y, 3.0 * zdir), (0, 0, -zdir))
    if p is None:
        continue
    bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=True, segments=48, radius=1.0)
    bmesh.ops.scale(bm, vec=(0.06, 0.045 if zdir > 0 else 0.04, 1), verts=bm.verts)
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.008)
    o = P.bm_obj(bm, name, M['chrome'], coll=coll)
    o.matrix_world = Matrix.Translation(Vector(G(*(p + n * 0.006)))) @ Matrix.Rotation(math.radians(90 * zdir), 4, 'X')
    m = o.modifiers.new('bev', 'BEVEL'); m.width = 0.003; m.segments = 2

# ---------------------------------------------------------------- roof sign
p, n = P.surface_point(bvh, (0, 3, 0.22), (0, -1, 0))
if p is not None:
    o = P.rounded_box('sign', G(0.5, 0.19, 0.09), 0.02, M['paint'], coll=coll)
    o.location = Vector(G(0, p[1] + 0.07, 0.22))
    def sign_tex(im, dr):
        dr.rectangle((0, 0, im.size[0], im.size[1]), fill=(6, 30, 10, 255))
        f = P.font(150)
        dr.text((im.size[0] / 2 - dr.textlength('TAXI', font=f) / 2, 10), 'TAXI', font=f, fill=(60, 255, 100, 255))
    sm = image_material('signLED', P.text_texture(os.path.join(tex, 'sign.png'), (1024, 192), sign_tex), rough=0.2, alpha=False, emission=2.0)
    for zz in (1, -1):
        bm = bmesh.new()
        vs = [bm.verts.new(G(x, p[1] + 0.07 + yy, 0.22 + zz * 0.0952)) for x, yy in ((-0.17, -0.025), (0.17, -0.025), (0.17, 0.025), (-0.17, 0.025))]
        f = bm.faces.new(vs if zz > 0 else vs[::-1])
        uv = bm.loops.layers.uv.new('UVMap')
        for l, (u, v) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1)) if zz > 0 else ((1, 1), (0, 1), (0, 0), (1, 0))):
            l[uv].uv = (u, v)
        P.bm_obj(bm, 'sign_face', sm, smooth=False, coll=coll)

# ---------------------------------------------------------------- cabin (dark; seen through the glass)
cab = collection('cabin')
def cbox(name, c, size, r, mat):
    o = P.rounded_box(name, G(*size) and (size[0], size[2], size[1]), r, mat, coll=cab)
    o.location = Vector(G(*c))
    return o
for sx in (1, -1):
    cbox('seat_base', (sx * 0.37, 0.4, -0.05), (0.5, 0.14, 0.5), 0.04, M['fabric'])
    o = cbox('seat_back', (sx * 0.37, 0.72, -0.32), (0.5, 0.6, 0.12), 0.05, M['fabric']); o.rotation_euler = (math.radians(-14), 0, 0)
    cbox('headrest', (sx * 0.37, 1.1, -0.38), (0.26, 0.17, 0.1), 0.04, M['fabric'])
    cbox('headrest_r', (sx * 0.4, 1.04, -1.2), (0.24, 0.15, 0.09), 0.04, M['fabric'])
cbox('rear_bench', (0, 0.42, -0.95), (1.3, 0.16, 0.5), 0.05, M['fabric'])
o = cbox('rear_back', (0, 0.72, -1.2), (1.3, 0.55, 0.12), 0.05, M['fabric']); o.rotation_euler = (math.radians(-20), 0, 0)
cbox('dash', (0, 0.82, 0.78), (1.45, 0.24, 0.55), 0.06, M['dash'])
cbox('floor', (0, 0.22, -0.3), (1.5, 0.04, 2.6), 0.01, M['dash'])
cbox('parcel', (0, 0.98, -1.65), (1.35, 0.03, 0.5), 0.01, M['dash'])
bpy.ops.mesh.primitive_torus_add(major_radius=0.18, minor_radius=0.016, location=G(-0.37, 0.93, 0.48), rotation=(math.radians(90 - 25), 0, 0))
sw = bpy.context.active_object; sw.name = 'steering_wheel'; sw.data.materials.append(M['dash'])
# inner shell: the skin above the sills pushed 25 mm inward and turned to face the cabin; headliner over the roof
bm = bmesh.new(); bm.from_mesh(body.data)
lay = bm.faces.layers.int.get('region')
# every opaque panel is backed, so a shut line shows darkness, not sky (lamps and glass are left open)
keep = {regions.index(n) for n in regions if MAT[n] not in ('glass', 'lensClear', 'lensRed')} - {regions.index('intakeFace'), regions.index('slotFace')}
bm.normal_update()
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[lay] not in keep or f.normal.length < 0.5], context='FACES')
# outer faces only (the panel shells' inner faces and rims point elsewhere): keep faces whose normal agrees with
# the direction from the car's middle
cmid = Vector((0, 0, 0.75))
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.dot((f.calc_center_median() - cmid).normalized()) < -0.2], context='FACES')
bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges[:])
bm.normal_update()
for v in bm.verts:
    v.co -= v.normal * 0.012
bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
for f in bm.faces:
    f.material_index = 1 if f[lay] == regions.index('roof') else 0
inner = P.bm_obj(bm, 'inner_shell', M['dash'], coll=cab); inner.data.materials.append(M['headliner'])
dm = inner.modifiers.new('dec', 'DECIMATE'); dm.ratio = 0.08
log('parts done')

# ---------------------------------------------------------------- livery
atlas = P.livery_texture(os.path.join(tex, 'livery.png'))
vm = image_material('vinyl', atlas, rough=0.35, coat=0.3)
A = lambda x0, y0, x1, y1: (x0 / 2048, 1 - y1 / 1024, x1 / 2048, 1 - y0 / 1024)
for sgn in (1, -1):
    P.decal(body, 'decal_wordmark', ['doorF', 'doorR'], regions, 'side', (0.25, 0.665), (0.78, 0.131), A(16, 24, 1150, 214), vm, sgn, coll=coll)
    P.decal(body, 'decal_tile', ['doorR', 'doorF'], regions, 'side', (-0.465, 0.62), (0.24, 0.3), A(40, 300, 520, 900), vm, sgn, coll=coll)
P.decal(body, 'decal_rear_word', ['tailgate_lower', 'bumperR'], regions, 'rear', (0.225, 0.905), (0.34, 0.057), A(16, 24, 1150, 214), vm, coll=coll)
P.decal(body, 'decal_rear_tel', ['tailgate_lower', 'bumperR'], regions, 'rear', (-0.187, 0.924), (0.2, 0.045), A(690, 330, 1130, 440), vm, coll=coll)
log('livery done')

bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)
log('saved', OUT)
