"""Blender: turn one downloaded human scan into a crowd-rig-ready mesh (fair scan bake-off).

  blender -b -t 6 --python bl_scanrig.py -- <scan.glb> <work dir> <height m> <bones.json> [--tris 20000] [--tex 2048] [--rot 0]

Writes <work>/mesh.npz (per-corner pos/nrm/uv/vid in glTF axes, per-vertex weights on the crowd bones),
<work>/joints.json (MakeHuman-named joints, glTF axes, what tools/people/crowd/assemble.py fits the crowd skeleton to),
<work>/albedo.png and <work>/normal.png (baked from the full scan onto a clean low-poly UV layout), <work>/info.json.

Steps: rest pose; join; drop any turntable base; stand on the origin facing glTF +Z at the given height; joints from
the scan's own rig when it has one, otherwise measured from the body; decimate; fresh UVs; bake colour + normal from
the full-detail scan (Cycles, selected to active); weights by bone heat on a watertight voxel proxy, copied across.
"""
import bpy, bmesh, sys, os, json, math, re
import numpy as np
from mathutils import Vector, Matrix

a = sys.argv[sys.argv.index('--') + 1:]
SRC, WORK, HEIGHT, BONES_JSON = a[0], a[1], float(a[2]), a[3]
opt = lambda k, d: type(d)(a[a.index(k) + 1]) if k in a else d
TRIS, TEX, ROT = opt('--tris', 20000), opt('--tex', 2048), opt('--rot', 0.0)
KEEP_ARM, UP = opt('--keep-arm', ''), opt('--up', '')
os.makedirs(WORK, exist_ok=True)
BONES = json.load(open(BONES_JSON))
info = {'src': os.path.basename(SRC)}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene
arms = [o for o in scene.objects if o.type == 'ARMATURE']
for o in arms:
    o.data.pose_position = 'REST'
bpy.context.view_layer.update()

# ---- the scan's own rig (rest pose), by joint name -------------------------------------------------------------
def clean(n):
    n = n.split(':')[-1]
    return re.sub(r'_\d+$', '', n)

src_j = {}
for o in arms:
    for b in o.data.bones:
        src_j[clean(b.name)] = o.matrix_world @ b.head_local
info['src_bones'] = len(src_j)

# ---- one mesh, rest pose, no rig ---------------------------------------------------------------------------------
meshes = [o for o in scene.objects if o.type == 'MESH']
if KEEP_ARM:
    # a file holding several characters: keep only the meshes bound to the named rig, and that rig's joints
    keep = [o for o in meshes if any(m.type == 'ARMATURE' and m.object and KEEP_ARM in m.object.name for m in o.modifiers)]
    for o in meshes:
        if o not in keep:
            bpy.data.objects.remove(o)
    meshes = keep
    src_j = {}
    for o in arms:
        if KEEP_ARM in o.name:
            for b in o.data.bones:
                src_j[clean(b.name)] = o.matrix_world @ b.head_local
    info['keep_arm'] = KEEP_ARM
for o in meshes:
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        if m.type == 'ARMATURE':
            bpy.ops.object.modifier_apply(modifier=m.name)
        else:
            o.modifiers.remove(m)
for o in meshes:
    mw = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mw
for o in [o for o in scene.objects if o.type != 'MESH']:
    bpy.data.objects.remove(o)
bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
hi = bpy.context.view_layer.objects.active
hi.name = 'hi'
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for vg in list(hi.vertex_groups):
    hi.vertex_groups.remove(vg)
# upright: the rig's hips-to-head line, or the given axis, becomes +Z
up = None
hn = next((n for n in ('Head', 'head_JNT') if n in src_j), None)
pn = next((n for n in ('Hips', 'hips_JNT') if n in src_j), None)
if hn and pn:
    up = (src_j[hn] - src_j[pn]).normalized()
if UP:
    up = Vector({'x': (1, 0, 0), '-x': (-1, 0, 0), 'y': (0, 1, 0), '-y': (0, -1, 0), 'z': (0, 0, 1), '-z': (0, 0, -1)}[UP])
if up is not None and up.z < 0.95:
    R = up.rotation_difference(Vector((0, 0, 1))).to_matrix().to_4x4()
    hi.data.transform(R)
    for n in src_j:
        src_j[n] = R @ src_j[n]
    info['upright'] = [round(x, 3) for x in up]


def verts(o):
    n = len(o.data.vertices)
    co = np.empty(n * 3, np.float32)
    o.data.vertices.foreach_get('co', co)
    return co.reshape(-1, 3)


def xform(o, M):
    o.data.transform(M)
    o.data.update()


for _base_pass in range(3):
    V = verts(hi)
    # ---- turntable base: a wide flat slab under the feet -------------------------------------------------------------
    z0, z1 = V[:, 2].min(), V[:, 2].max()
    H0 = z1 - z0
    bins = np.linspace(z0, z0 + 0.25 * H0, 101)
    cut = None
    wid = []
    for i in range(100):
        s = V[(V[:, 2] >= bins[i]) & (V[:, 2] < bins[i + 1])]
        w = min(np.ptp(s[:, 0]), np.ptp(s[:, 1])) if len(s) > 3 else 0  # a base is wide both ways, spread feet only across
        wid.append(w)
    if wid[0] > 0.25 * H0 or wid[1] > 0.25 * H0:
        # the base is the run of wide slabs from the bottom; cut just above its last wide slab
        last = 0
        for i in range(100):
            if wid[i] > 0.25 * H0:
                last = i
            elif i > last + 4:
                break
        cut = bins[last + 1] + 0.003 * H0
    if cut is not None:
        bm = bmesh.new()
        bm.from_mesh(hi.data)
        gone = [v for v in bm.verts if v.co.z < cut]
        bmesh.ops.delete(bm, geom=gone, context='VERTS')
        bm.to_mesh(hi.data)
        bm.free()
        # and any loose bits left of the base
        V = verts(hi)
        info['base_cut'] = float((cut - z0) / H0)
        print('BASE removed below', round(float((cut - z0) / H0), 3), 'of the height')

# drop small loose islands (scan crumbs, floating base remnants); weld first, scans are often triangle soup
bm = bmesh.new()
bm.from_mesh(hi.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5 * H0)
bm.verts.ensure_lookup_table()
seen = set()
parts = []
for v in bm.verts:
    if v.index in seen:
        continue
    st, comp = [v], []
    seen.add(v.index)
    while st:
        x = st.pop()
        comp.append(x)
        for e in x.link_edges:
            y = e.other_vert(x)
            if y.index not in seen:
                seen.add(y.index)
                st.append(y)
    parts.append(comp)
big = max(len(p) for p in parts)
crumbs = [v for p in parts if len(p) < max(30, big * 0.002) for v in p]
if crumbs:
    bmesh.ops.delete(bm, geom=crumbs, context='VERTS')
bm.to_mesh(hi.data)
bm.free()
info['crumbs'] = len(crumbs)

# ---- stand it up: scale to height, feet on z=0, facing -Y (glTF +Z) ------------------------------------------------
V = verts(hi)
lo_, hi_ = V.min(0), V.max(0)
k = HEIGHT / (hi_[2] - lo_[2])
xform(hi, Matrix.Translation((0, 0, 0)) @ Matrix.Diagonal((k, k, k, 1)) @ Matrix.Translation(Vector((-(lo_[0] + hi_[0]) / 2, -(lo_[1] + hi_[1]) / 2, -lo_[2]))))
for n in src_j:
    p = src_j[n]
    src_j[n] = Vector(((p.x - (lo_[0] + hi_[0]) / 2) * k, (p.y - (lo_[1] + hi_[1]) / 2) * k, (p.z - lo_[2]) * k))
H = HEIGHT


def rotz(deg):
    R = Matrix.Rotation(math.radians(deg), 4, 'Z')
    xform(hi, R)
    for n in src_j:
        src_j[n] = R @ src_j[n]


if ROT:
    rotz(ROT)
V = verts(hi)
# facing: the feet reach forward of the ankles; with a rig, the left side is +X
feet = V[V[:, 2] < 0.04 * H]
ank = V[(V[:, 2] > 0.06 * H) & (V[:, 2] < 0.09 * H)]
facing = 'auto'
lhand = next((src_j[n] for n in src_j if re.fullmatch(r'(LeftHand|Left wrist|l_hand|LeftForeArm)', n)), None)
if lhand is not None:
    if lhand.x < 0:
        rotz(180)
        facing = 'rig-flip'
elif len(feet) and len(ank):
    fwd = (ank[:, 1].mean() - feet[:, 1].min()) - (feet[:, 1].max() - ank[:, 1].mean())
    if fwd < 0 and not ROT:
        rotz(180)
        facing = 'feet-flip'
info['facing'] = facing
V = verts(hi)
# centre on the pelvis
pel = V[(V[:, 2] > 0.48 * H) & (V[:, 2] < 0.56 * H) & (np.abs(V[:, 0]) < 0.13 * H)]
if len(pel) < 10:
    pel = V
c = Vector(((pel[:, 0].min() + pel[:, 0].max()) / 2, (pel[:, 1].min() + pel[:, 1].max()) / 2, 0))
xform(hi, Matrix.Translation(-c))
for n in src_j:
    src_j[n] = src_j[n] - c
V = verts(hi)
print('STAND', 'scale', round(k, 4), 'facing', facing, 'verts', len(V))
def snap(tag):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.color_type = 'TEXTURE'
    sc.render.resolution_x, sc.render.resolution_y = 256, 384
    cam = bpy.data.objects.get('dbgcam') or bpy.data.objects.new('dbgcam', bpy.data.cameras.new('dbgcam'))
    if cam.name not in sc.collection.objects:
        sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.4; cam.data.clip_end = 50
    for i, (loc, rot) in enumerate((((0, -8, 1), (90, 0, 0)), ((8, 0, 1), (90, 0, 90)))):
        cam.location = loc; cam.rotation_euler = [math.radians(x) for x in rot]
        sc.render.filepath = os.path.join(WORK, f'{tag}_{i}.png')
        bpy.ops.render.render(write_still=True)
snap('stand')

# ---- joints (MakeHuman names), Blender axes --------------------------------------------------------------------
J = {}


def mid(s):
    return Vector(((s[:, 0].min() + s[:, 0].max()) / 2, (s[:, 1].min() + s[:, 1].max()) / 2, (s[:, 2].min() + s[:, 2].max()) / 2))


def slab(zc, dz, xmin=-9, xmax=9):
    return V[(V[:, 2] > zc - dz) & (V[:, 2] < zc + dz) & (V[:, 0] > xmin) & (V[:, 0] < xmax)]


def torso(f):
    s = slab(f * H, 0.012 * H, -0.12 * H, 0.12 * H)
    m = mid(s)
    return Vector((0.0, m.y, f * H))


SRCMAP = [  # MH joint, candidate source names (any rig)
    ('spine05', ['Hips', 'hips_JNT', 'Hips']),
    ('neck01', ['Neck', 'neck_JNT']),
    ('head', ['Head', 'head_JNT']),
]
for side, S, s, rt, ny in (('L', 'Left', 'l', 'Left', 'l'), ('R', 'Right', 'r', 'Right', 'r')):
    SRCMAP += [
        (f'clavicle.{side}', [f'{S}Shoulder', f'{rt} shoulder', f'{ny}_shoulder_JNT']),
        (f'upperarm01.{side}', [f'{S}Arm', f'{rt} arm', f'{ny}_arm_JNT']),
        (f'lowerarm01.{side}', [f'{S}ForeArm', f'{rt} elbow', f'{ny}_forearm_JNT']),
        (f'wrist.{side}', [f'{S}Hand', f'{rt} wrist', f'{ny}_hand_JNT']),
        (f'upperleg01.{side}', [f'{S}UpLeg', f'{rt} leg', f'{ny}_upleg_JNT']),
        (f'lowerleg01.{side}', [f'{S}Leg', f'{rt} knee', f'{ny}_leg_JNT']),
        (f'foot.{side}', [f'{S}Foot', f'{rt} ankle', f'{ny}_foot_JNT']),
        (f'toe2-1.{side}', [f'{S}ToeBase', f'{rt} toe', f'{ny}_toebase_JNT']),
    ]
    fn = [('Thumb', 'Thumb', 'Thumb'), ('Index', 'IndexFinger', 'Index'), ('Middle', 'MiddleFinger', 'Middle'), ('Ring', 'RingFinger', 'Ring'), ('Pinky', 'LittleFinger', 'Pinky')]
    for fi, (mx, rtn, nyn) in enumerate(fn):
        for seg in range(3):
            rts = seg if mx == 'Thumb' else seg + 1
            SRCMAP.append((f'finger{fi + 1}-{seg + 1}.{side}', [f'{S}Hand{mx}{seg + 1}', f'{rtn}{rts}_{side}', f'{ny}_hand{nyn}{seg + 1}_JNT']))
        SRCMAP.append((f'tip{fi + 1}.{side}', [f'{S}Hand{mx}4']))
used = 0
for mhn, cands in SRCMAP:
    for cn in cands:
        if cn in src_j:
            J[mhn] = src_j[cn].copy()
            used += 1
            break
info['joints_from_rig'] = used
print('RIG joints used', used)

# measured joints for whatever the rig did not give
if 'spine05' not in J:
    J['spine05'] = torso(0.52)
if 'neck01' not in J:
    J['neck01'] = torso(0.83)
if 'head' not in J:
    J['head'] = torso(0.885)
for i, f in enumerate((0.18, 0.38, 0.60, 0.80)):
    p = J['spine05'].lerp(J['neck01'], f)
    t = torso(p.z / H)
    J[['spine04', 'spine03', 'spine02', 'spine01'][i]] = Vector((0, (t.y + p.y) / 2, p.z))


def ring(p, axis, r):
    d = V - np.array(p)
    t = d @ np.array(axis)
    perp = d - np.outer(t, axis)
    s = V[(np.abs(t) < 0.012 * H) & (np.linalg.norm(perp, axis=1) < r)]
    return Vector(s.mean(0)) if len(s) > 8 else Vector(p)


for side, sg in (('L', 1), ('R', -1)):
    sh = J.get(f'upperarm01.{side}') or Vector((sg * 0.10 * H, torso(0.80).y, 0.815 * H))
    J.setdefault(f'clavicle.{side}', Vector((sg * 0.02 * H, sh.y, sh.z - 0.01 * H)))
    J[f'upperarm01.{side}'] = sh
    if f'wrist.{side}' not in J:
        side_v = V[(sg * V[:, 0] > 0.16 * H) & (V[:, 2] > 0.25 * H)]
        dd = np.linalg.norm(side_v - np.array(sh), axis=1) if len(side_v) else np.zeros(0)
        if len(side_v) and dd.max() > 0.3 * H:
            tip = Vector(side_v[dd.argmax()])
        else:
            # arms hanging at the sides: follow the arm's cross-sections outside the torso
            def armc(f, lo_x):
                s_ = V[(np.abs(V[:, 2] - f * H) < 0.01 * H) & (sg * V[:, 0] > lo_x * H) & (sg * V[:, 0] < 0.3 * H)]
                return mid(s_) if len(s_) > 5 else Vector((sg * 0.17 * H, 0, f * H))
            e_ = armc(0.63, 0.115)
            w_ = armc(0.485, 0.11)
            tip = w_ + (w_ - e_).normalized() * 0.105 * H
            info['arms'] = 'down'
        ax = (tip - sh).normalized()
        wr = tip - ax * 0.105 * H
        el = sh.lerp(wr, 0.56)
        el = ring(el, ax, 0.06 * H)
        wr = ring(wr, ax, 0.05 * H)
        J[f'lowerarm01.{side}'] = el
        J[f'wrist.{side}'] = wr
        J[f'_tip.{side}'] = tip
    if f'finger3-1.{side}' not in J:
        wr = J[f'wrist.{side}']
        tip = J.get(f'_tip.{side}') or (wr + (wr - J[f'lowerarm01.{side}']).normalized() * 0.105 * H)
        h = (tip - wr)
        L = h.length
        h.normalize()
        fwd = Vector((0, -1, 0))
        fwd = (fwd - h * fwd.dot(h)).normalized()
        for fi, off in ((2, 0.30), (3, 0.10), (4, -0.10), (5, -0.30)):
            base = wr + h * 0.45 * L + fwd * off * 0.09 * L / 0.25
            for seg in range(3):
                J[f'finger{fi}-{seg + 1}.{side}'] = base + h * (0.17 * L * seg)
            J[f'tip{fi}.{side}'] = base + h * 0.53 * L
        th = (h + fwd).normalized()
        b = wr + h * 0.12 * L + fwd * 0.1 * L
        for seg in range(3):
            J[f'finger1-{seg + 1}.{side}'] = b + th * 0.17 * L * seg
        J[f'tip1.{side}'] = b + th * 0.5 * L
    for fi in range(1, 6):
        if f'tip{fi}.{side}' not in J:
            p2, p3 = J[f'finger{fi}-2.{side}'], J[f'finger{fi}-3.{side}']
            J[f'tip{fi}.{side}'] = p3 + (p3 - p2)
    # legs
    J.setdefault(f'upperleg01.{side}', Vector((sg * 0.058 * H, J['spine05'].y, 0.505 * H)))
    if f'lowerleg01.{side}' not in J:
        s = slab(0.285 * H, 0.012 * H, *((0.0, 0.2 * H) if sg > 0 else (-0.2 * H, 0.0)))
        m = mid(s)
        J[f'lowerleg01.{side}'] = Vector((m.x, m.y, 0.285 * H))
    if f'foot.{side}' not in J:
        s = slab(0.075 * H, 0.008 * H, *((0.0, 0.2 * H) if sg > 0 else (-0.2 * H, 0.0)))
        m = mid(s)
        J[f'foot.{side}'] = Vector((m.x, m.y, 0.05 * H))
    ft = V[(V[:, 2] < 0.04 * H) & (sg * V[:, 0] > 0)]
    toe = Vector(ft[ft[:, 1].argmin()]) if len(ft) else J[f'foot.{side}'] + Vector((0, -0.08 * H, -0.04 * H))
    toe.z = 0.015 * H
    an = J[f'foot.{side}']
    J.setdefault(f'toe2-1.{side}', an.lerp(toe, 0.72))
    J[f'toe2-1.{side}'].z = min(J[f'toe2-1.{side}'].z, 0.025 * H)
    J[f'toe2-3.{side}'] = toe
    J[f'toe3-1.{side}'] = J[f'toe2-1.{side}']
    J[f'toe4-1.{side}'] = J[f'toe2-1.{side}']
J['_top'] = Vector((J['head'].x, J['head'].y, H))

# ---- armature on the crowd bones (Blender axes) for weighting ------------------------------------------------------
def jp(spec):
    if spec == 'TOP':
        return J['_top']
    if isinstance(spec, list):
        v = Vector()
        for s in spec:
            v += jp(s)
        return v / len(spec)
    kk, b = spec.split(':')
    if kk == 't':
        f = re.match(r'finger(\d)-3\.(\w)', b)
        if f:
            return J[f'tip{f.group(1)}.{f.group(2)}']
        if b.startswith('toe2-3'):
            return J[b]
    return J[b]


child_of = {}
for name, parent, pos, mode, aim in BONES:
    if parent and parent not in child_of:
        child_of[parent] = name
amd = bpy.data.armatures.new('rig')
arm = bpy.data.objects.new('rig', amd)
scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
eb = {}
NEXT = {'Pelvis': 'Spine', 'Spine': 'Spine1', 'Spine1': 'Spine2', 'Spine2': 'Neck', 'Neck': 'Head', 'Head': 'HeadTop_End'}
pos_of = {n: jp(p) for n, _, p, _, _ in BONES}
for name, parent, pos, mode, aim in BONES:
    b = amd.edit_bones.new(name)
    b.head = pos_of[name]
    if aim:
        t = jp(aim)
    elif name in NEXT:
        t = pos_of[NEXT[name]]
    else:
        t = pos_of[name] + Vector((0, 0, 0.04 * H))
    if (t - b.head).length < 0.004 * H:
        t = b.head + Vector((0, 0, 0.01 * H))
    b.tail = t
    b.use_deform = name not in ('Bip01', 'HeadTop_End')
    if parent:
        b.parent = eb[parent]
    eb[name] = b
bpy.ops.object.mode_set(mode='OBJECT')

# ---- low-poly copy: decimate, fresh UVs -------------------------------------------------------------------------
bpy.ops.object.select_all(action='DESELECT')
lo = hi.copy()
lo.data = hi.data.copy()
lo.name = 'lo'
scene.collection.objects.link(lo)
bpy.context.view_layer.objects.active = lo
lo.select_set(True)
# weld cracks first so decimation and the proxy see one surface
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.0005 * H)
bpy.ops.mesh.delete_loose()
bpy.ops.object.mode_set(mode='OBJECT')
tris0 = sum(len(p.vertices) - 2 for p in hi.data.polygons)
if tris0 > TRIS:
    d = lo.modifiers.new('dec', 'DECIMATE')
    d.ratio = TRIS / tris0
    d.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')
tri = lo.modifiers.new('tri', 'TRIANGULATE')
bpy.ops.object.modifier_apply(modifier='tri')
info['tris_src'] = tris0
info['tris'] = len(lo.data.polygons)
while lo.data.uv_layers:
    lo.data.uv_layers.remove(lo.data.uv_layers[0])
lo.data.uv_layers.new(name='UV')
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0.004, area_weight=0.0, scale_to_bounds=False)
bpy.ops.uv.pack_islands(margin=0.004, rotate=True)
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.shade_smooth()

# ---- bake colour and normal from the full scan -------------------------------------------------------------------
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 4
scene.render.bake.use_selected_to_active = True
scene.render.bake.cage_extrusion = 0.012 * H
scene.render.bake.max_ray_distance = 0.03 * H
scene.render.bake.margin = 24
scene.render.bake.margin_type = 'EXTEND'

for m in hi.data.materials:
    if not m:
        continue
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    if bsdf is not None:
        bc = bsdf.inputs['Base Color']
        if bc.is_linked:
            nt.links.new(bc.links[0].from_socket, em.inputs['Color'])
        else:
            em.inputs['Color'].default_value = bc.default_value
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])

lo.data.materials.clear()
bm_ = bpy.data.materials.new('bake')
bm_.use_nodes = True
lo.data.materials.append(bm_)
imgs = {}
for kind in ('albedo', 'normal'):
    im = bpy.data.images.new(kind, TEX, TEX, alpha=False, float_buffer=False)
    if kind == 'normal':
        im.colorspace_settings.name = 'Non-Color'
    imgs[kind] = im
node = bm_.node_tree.nodes.new('ShaderNodeTexImage')
bm_.node_tree.nodes.active = node
bpy.ops.object.select_all(action='DESELECT')
hi.select_set(True)
lo.select_set(True)
bpy.context.view_layer.objects.active = lo
for kind, btype in (('albedo', 'EMIT'), ('normal', 'NORMAL')):
    node.image = imgs[kind]
    bpy.ops.object.bake(type=btype, normal_space='TANGENT')
    imgs[kind].filepath_raw = os.path.join(WORK, kind + '.png')
    imgs[kind].file_format = 'PNG'
    imgs[kind].save()
    print('BAKED', kind)

# ---- weights: bone heat on a watertight proxy, copied to the low mesh -------------------------------------------
bpy.ops.object.select_all(action='DESELECT')
px = lo.copy()
px.data = lo.data.copy()
px.name = 'proxy'
scene.collection.objects.link(px)
bpy.context.view_layer.objects.active = px
px.select_set(True)
r = px.modifiers.new('vox', 'REMESH')
r.mode = 'VOXEL'
r.voxel_size = 0.008 * H
bpy.ops.object.modifier_apply(modifier='vox')
if len(px.data.polygons) > 40000:
    d = px.modifiers.new('dec', 'DECIMATE')
    d.ratio = 40000 / len(px.data.polygons)
    bpy.ops.object.modifier_apply(modifier='dec')
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
empty_px = sum(1 for v in px.data.vertices if not v.groups)
info['proxy_unweighted'] = empty_px
print('PROXY', len(px.data.vertices), 'unweighted', empty_px)
if len(px.data.vertices) < 3000 or empty_px > 0.02 * len(px.data.vertices):
    # the voxel proxy failed (open or inside-out shell): bone heat on the welded low mesh itself
    bpy.data.objects.remove(px)
    px = lo.copy()
    px.data = lo.data.copy()
    px.name = 'proxy2'
    scene.collection.objects.link(px)
    bpy.ops.object.select_all(action='DESELECT')
    px.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    empty_px = sum(1 for v in px.data.vertices if not v.groups)
    if empty_px > 0.2 * len(px.data.vertices):
        for vg in list(px.vertex_groups):
            px.vertex_groups.remove(vg)
        bpy.ops.object.parent_set(type='ARMATURE_ENVELOPE')
        empty_px = sum(1 for v in px.data.vertices if not v.groups)
        info['weights'] = 'envelope'
    info['proxy'] = 'self'
    info['proxy_unweighted'] = empty_px
    print('PROXY2', len(px.data.vertices), 'unweighted', empty_px)
bpy.ops.object.select_all(action='DESELECT')
for b in BONES:
    if b[0] not in ('Bip01', 'HeadTop_End'):
        lo.vertex_groups.new(name=b[0])
dt = lo.modifiers.new('dt', 'DATA_TRANSFER')
dt.object = px
dt.use_vert_data = True
dt.data_types_verts = {'VGROUP_WEIGHTS'}
dt.vert_mapping = 'POLYINTERP_NEAREST'
dt.layers_vgroup_select_src = 'ALL'
dt.layers_vgroup_select_dst = 'NAME'
bpy.context.view_layer.objects.active = lo
lo.select_set(True)
bpy.ops.object.modifier_apply(modifier='dt')

# ---- export -------------------------------------------------------------------------------------------------------
me = lo.data
names = [vg.name for vg in lo.vertex_groups]
W = np.zeros((len(me.vertices), len(names)), np.float32)
for v in me.vertices:
    for g in v.groups:
        W[v.index, g.group] = g.weight
nl = len(me.loops)
vid = np.empty(nl, np.int64)
me.loops.foreach_get('vertex_index', vid)
co = verts(lo)
nrm = np.empty(nl * 3, np.float32)
me.corner_normals.foreach_get('vector', nrm)
nrm = nrm.reshape(-1, 3)
uv = np.empty(nl * 2, np.float32)
me.uv_layers[0].data.foreach_get('uv', uv)
uv = uv.reshape(-1, 2)
gl = lambda p: np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)
np.savez(os.path.join(WORK, 'mesh.npz'), pos=gl(co[vid]), nrm=gl(nrm), uv=np.stack([uv[:, 0], 1 - uv[:, 1]], 1), vid=vid, w=W, wnames=np.array(names))
jo = {}
for kk, v in J.items():
    p = np.array([[v.x, v.y, v.z]])
    jo[kk] = gl(p)[0].tolist()
info['zero_weight_verts'] = int((W.sum(1) == 0).sum())
json.dump({'joints': jo, 'height': H}, open(os.path.join(WORK, 'joints.json'), 'w'))
json.dump(info, open(os.path.join(WORK, 'info.json'), 'w'))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'rig.blend'))
print('SCANRIG_OK', json.dumps(info))
