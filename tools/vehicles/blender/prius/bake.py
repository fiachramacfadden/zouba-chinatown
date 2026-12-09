"""Game levels of detail from the high-poly Prius, normal and occlusion maps baked from it, glTF export.
   python bake.py -- <hi.blend> <out dir> [tex size]
Writes <out>/prius_lod{0,1,2}.glb (uncompressed; compress.mjs adds meshopt and KTX2) and <out>/lods.json
(triangles, primitives, textures per level)."""
import sys, os, json, math, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..', 'lib'), HERE]
import bpy, bmesh, numpy as np
from mathutils import Vector

a = sys.argv[sys.argv.index('--') + 1:]
HI, OUT = a[0], a[1]
TEX = int(a[2]) if len(a) > 2 else 4096
os.makedirs(OUT, exist_ok=True)
t0 = time.time()
log = lambda *x: print('[bake %5.0fs]' % (time.time() - t0), *x, flush=True)
bpy.ops.wm.open_mainfile(filepath=HI)
s = bpy.context.scene
s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'

# per level: target triangles for the body skin, and the decimation ratio for everything else
LODS = [dict(name='lod0', body=118000, other=70000, tex=TEX), dict(name='lod1', body=30000, other=18000, tex=TEX // 2), dict(name='lod2', body=6000, other=3500, tex=TEX // 4)]
SKIP_LOD = {'lod2': ('cabin_detail',)}


def evaluated_copy(ob, name):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    me.transform(ob.matrix_world)
    o = bpy.data.objects.new(name, me)
    s.collection.objects.link(o)
    return o


_tc = {}


def evaluated_copy_cached(o):
    if o.name not in _tc:
        c = evaluated_copy(o, '_count'); _tc[o.name] = c
        c.hide_render = True; c.hide_set(True)
    return _tc[o.name]


def triangulate(ob):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method='BEAUTY', ngon_method='BEAUTY')
    bm.to_mesh(ob.data); bm.free()


def tris(ob):
    me = ob.data; me.calc_loop_triangles(); return len(me.loop_triangles)


def decimate(ob, ratio=None, target=None):
    n = tris(ob)
    r = ratio if ratio is not None else min(1.0, target / max(1, n))
    if r >= 0.999:
        return ob
    m = ob.modifiers.new('dec', 'DECIMATE'); m.ratio = r; m.use_collapse_triangulate = True
    m.use_symmetry = True; m.symmetry_axis = 'X'
    bpy.context.view_layer.objects.active = ob
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    ob.modifiers.clear(); old = ob.data; ob.data = me; bpy.data.meshes.remove(old)
    return ob


def select_only(obs, active):
    for o in s.objects:
        o.select_set(False)
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active


def export_material(src):
    """glTF-friendly stand-in for a Cycles material (same name + '_x')."""
    name = src.name + '_x'
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    spec = {
        'paint': dict(c=(0.0, 0.066, 0.63), r=0.3, mt=0.5, coat=1.0, cr=0.03),
        'glass': dict(c=(0.015, 0.02, 0.02), r=0.02, a=0.45),
        'glassTint': dict(c=(0.006, 0.008, 0.008), r=0.02, a=0.82),
        'lensClear': dict(c=(0.6, 0.6, 0.6), r=0.03, a=0.22),
        'lensRed': dict(c=(0.5, 0.0, 0.01), r=0.05, a=0.6),
        'frit': dict(c=(0.01, 0.01, 0.01), r=0.08),
    }.get(src.name)
    if spec is None:
        # copy the Principled inputs of simple materials
        sb = src.node_tree.nodes.get('Principled BSDF') if src.use_nodes else None
        if sb is not None:
            for k in ('Base Color', 'Roughness', 'Metallic', 'Coat Weight', 'Coat Roughness', 'Emission Color', 'Emission Strength', 'Alpha'):
                b.inputs[k].default_value = sb.inputs[k].default_value
            # image-textured materials: keep the image
            img = next((n for n in src.node_tree.nodes if n.type == 'TEX_IMAGE'), None)
            if img is not None:
                t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = img.image
                m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
                if src.surface_render_method != 'DITHERED' or img.image.name.startswith('livery'):
                    pass
                if img.image.name.startswith('livery'):
                    m.node_tree.links.new(t.outputs['Alpha'], b.inputs['Alpha']); m.surface_render_method = 'BLENDED'
                if 'sign' in img.image.name:
                    m.node_tree.links.new(t.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1.5
        return m
    b.inputs['Base Color'].default_value = (*spec['c'], 1)
    b.inputs['Roughness'].default_value = spec['r']
    b.inputs['Metallic'].default_value = spec.get('mt', 0.0)
    b.inputs['Coat Weight'].default_value = spec.get('coat', 0.0)
    b.inputs['Coat Roughness'].default_value = spec.get('cr', 0.03)
    if 'a' in spec:
        b.inputs['Alpha'].default_value = spec['a']
        m.surface_render_method = 'BLENDED'
    return m


def orange_peel_normal(path, n=512):
    """Tiling clear-coat orange-peel normal map: band-limited noise (wavelength ~3 mm at 0.25 m per tile)."""
    rng = np.random.default_rng(7)
    F = np.fft.fftfreq(n)[:, None] ** 2 + np.fft.fftfreq(n)[None, :] ** 2
    k = np.sqrt(F) * n
    spec = (rng.normal(size=(n, n)) + 1j * rng.normal(size=(n, n))) * np.exp(-((k - 70) / 30) ** 2)
    h = np.real(np.fft.ifft2(spec)); h /= np.abs(h).max()
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * 0.35; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * 0.35
    N = np.stack([-gx, -gy, np.ones_like(h)], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True)
    from PIL import Image
    Image.fromarray(((N * 0.5 + 0.5) * 255).astype(np.uint8)).save(path)
    return path


def dirt_colors(ob):
    """Road film low on the body as vertex colour (glTF COLOR_0 multiplies base colour): darker and browner
    toward the sills and the lower bumpers, streaked."""
    me = ob.data
    ca = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    co = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    y = co[:, 2]; z = -co[:, 1]
    k = np.clip((0.42 - y) / 0.3, 0, 1) ** 1.5
    streak = 0.65 + 0.35 * np.sin(z * 37.0 + np.sin(z * 11.0) * 2.0) * np.sin(y * 53.0)
    d = np.clip(k * streak, 0, 1) * 0.55
    col = np.stack([1 - d * 0.82, 1 - d * 0.84, 1 - d * 0.88, np.ones_like(d)], 1)
    ca.data.foreach_set('color', col.ravel())
    me.color_attributes.active_color = ca


body_hi = bpy.data.objects['body']
sources = [o for o in s.objects if o.type == 'MESH' and o.visible_get() and not o.hide_render and o.name not in ('body', 'body_cage')]
stats = {}
peel = bpy.data.images.load(orange_peel_normal(os.path.join(OUT, 'paint_peel_n.png')))
for L in LODS:
    lt = time.time()
    # ---------------- body skin
    low = evaluated_copy(body_hi, 'body_' + L['name'])
    decimate(low, target=L['body'])
    log(L['name'], 'body', tris(low), 'triangles')
    # the panel shells' inner faces only show through the gaps, which the inner shell already closes: drop them
    bm = bmesh.new(); bm.from_mesh(low.data); bm.normal_update()
    cmid = Vector((0, 0, 0.75))
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.dot((f.calc_center_median() - cmid).normalized()) < -0.25], context='FACES')
    bm.to_mesh(low.data); bm.free()
    # UVs for the baked maps: the skin's own chart (u = 0.5 +- 0.5 J / J1 for the two halves, v = I / I1), which
    # the subdivision carried from the cage: one continuous island per half. (Smart UV Project shattered the cut
    # skin into thousands of islands at its panel rims, and the game showed the seams as marbling.)
    uvs = np.zeros(len(low.data.loops) * 2); low.data.uv_layers['UVMap'].data.foreach_get('uv', uvs)
    uvs = uvs.reshape(-1, 2); uvs[:, 0] = 0.004 + uvs[:, 0] * 0.992; uvs[:, 1] = 0.004 + uvs[:, 1] * 0.992
    low.data.uv_layers['UVMap'].data.foreach_set('uv', uvs.ravel())
    # bake normal (and occlusion) from the high-poly skin
    nimg = bpy.data.images.new('prius_%s_normal' % L['name'], L['tex'], L['tex'], alpha=False, float_buffer=False)
    nimg.colorspace_settings.name = 'Non-Color'
    aimg = bpy.data.images.new('prius_%s_ao' % L['name'], L['tex'] // 2, L['tex'] // 2, alpha=False)
    aimg.colorspace_settings.name = 'Non-Color'
    bakemat = bpy.data.materials.new('bake_' + L['name']); bakemat.use_nodes = True
    tn = bakemat.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = nimg
    bakemat.node_tree.nodes.active = tn
    keep = list(low.data.materials)
    low.data.materials.clear(); low.data.materials.append(bakemat)
    mi = np.zeros(len(low.data.polygons), int); low.data.polygons.foreach_get('material_index', mi)
    low.data.polygons.foreach_set('material_index', np.zeros_like(mi))
    body_hi.hide_render = False
    select_only([body_hi, low], low)
    s.render.bake.use_selected_to_active = True
    s.render.bake.cage_extrusion = 0.004
    s.render.bake.max_ray_distance = 0.015
    s.render.bake.margin = 8
    s.render.bake.normal_space = 'TANGENT'
    s.cycles.samples = 1
    bpy.ops.object.bake(type='NORMAL')
    nimg.filepath_raw = os.path.join(OUT, nimg.name + '.png'); nimg.file_format = 'PNG'; nimg.save()
    log(L['name'], 'normal baked %d px' % L['tex'])
    if L['name'] == 'lod0':
        tn.image = aimg
        s.cycles.samples = 16
        s.render.bake.use_selected_to_active = False
        select_only([low], low)
        bpy.ops.object.bake(type='AO')
        aimg.filepath_raw = os.path.join(OUT, aimg.name + '.png'); aimg.file_format = 'PNG'; aimg.save()
        log(L['name'], 'occlusion baked')
        ao_img = aimg
    low.data.materials.clear()
    for m in keep:
        low.data.materials.append(m)
    low.data.polygons.foreach_set('material_index', mi)
    dirt_colors(low)
    # export materials for the body: normal map + occlusion on the painted and black surfaces
    for i, m in enumerate(list(low.data.materials)):
        x = export_material(m).copy(); x.name = '%s_%s' % (m.name, L['name'])
        b = x.node_tree.nodes['Principled BSDF']
        if m.name not in ('glass', 'glassTint', 'lensClear', 'lensRed'):
            t = x.node_tree.nodes.new('ShaderNodeTexImage'); t.image = nimg
            nm = x.node_tree.nodes.new('ShaderNodeNormalMap'); x.node_tree.links.new(t.outputs['Color'], nm.inputs['Color'])
            x.node_tree.links.new(nm.outputs['Normal'], b.inputs['Normal'])
            # occlusion: glTF exporter picks up a glTF Material Output group 'Occlusion' socket
            g = bpy.data.node_groups.get('glTF Material Output')
            if g is None:
                g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
                g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
            gn = x.node_tree.nodes.new('ShaderNodeGroup'); gn.node_tree = g
            ta = x.node_tree.nodes.new('ShaderNodeTexImage'); ta.image = ao_img
            sep = x.node_tree.nodes.new('ShaderNodeSeparateColor')
            x.node_tree.links.new(ta.outputs['Color'], sep.inputs[0]); x.node_tree.links.new(sep.outputs[0], gn.inputs['Occlusion'])
        if m.name == 'paint':
            t = x.node_tree.nodes.new('ShaderNodeTexImage'); t.image = peel
            tc = x.node_tree.nodes.new('ShaderNodeTexCoord'); mp = x.node_tree.nodes.new('ShaderNodeMapping')
            mp.inputs['Scale'].default_value = (14, 14, 1)
            x.node_tree.links.new(tc.outputs['UV'], mp.inputs[0]); x.node_tree.links.new(mp.outputs[0], t.inputs[0])
            pm = x.node_tree.nodes.new('ShaderNodeNormalMap'); pm.inputs['Strength'].default_value = 0.4
            x.node_tree.links.new(t.outputs['Color'], pm.inputs['Color']); x.node_tree.links.new(pm.outputs['Normal'], b.inputs['Coat Normal'])
        low.data.materials[i] = x
    # ---------------- everything else, decimated by ratio, joined per wheel and into one body mesh
    groups = {}
    tot = sum(tris(evaluated_copy_cached(o)) for o in sources)
    for o in sources:
        if L['name'] in SKIP_LOD and o.name.startswith(SKIP_LOD[L['name']]):
            continue
        if L['name'] == 'lod2' and o.users_collection[0].name == 'cabin' and not o.name.startswith(('seat_back', 'headrest', 'dash', 'inner_shell', 'rear_back')):
            continue
        c = evaluated_copy(o, o.name + '_' + L['name'])
        n = tris(c)
        if n > 64:
            decimate(c, target=max(48, n * L['other'] / tot))
        for i, m in enumerate(list(c.data.materials)):
            if m is not None:
                c.data.materials[i] = export_material(m)
        col = o.users_collection[0].name
        key = col if col.startswith('wheel_') else 'body'
        groups.setdefault(key, []).append(c)
    for c in groups.get('body', []):
        cl = c.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        cl.data.foreach_set('color', np.ones(len(c.data.vertices) * 4)); c.data.color_attributes.active_color = cl
    root = bpy.data.objects.new('prius_' + L['name'], None); s.collection.objects.link(root)
    select_only([low] + groups.get('body', []), low)
    bpy.ops.object.join()
    low.name = 'body'; low.data.name = 'body_' + L['name']; low.parent = root
    exported = [root, low]
    for k, obs in groups.items():
        if k == 'body':
            continue
        select_only(obs, obs[0]); bpy.ops.object.join()
        w = obs[0]
        # origin at the wheel centre so the game can spin and steer it
        me = w.data
        co = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        c = (co.min(0) + co.max(0)) / 2
        me.transform(__import__('mathutils').Matrix.Translation(Vector(-c)))
        w.location = Vector(c); w.name = k; w.data.name = k + '_' + L['name']; w.parent = root
        exported.append(w)
    for o in exported:
        if o.type == 'MESH':
            triangulate(o)
    # stats
    nt = sum(tris(o) for o in exported if o.type == 'MESH')
    prims = sum(len({p.material_index for p in o.data.polygons}) for o in exported if o.type == 'MESH')
    stats[L['name']] = dict(triangles=nt, primitives=prims, body_triangles=L['body'], normal_px=L['tex'], ao_px=TEX // 2 if L['name'] == 'lod0' else 0)
    select_only(exported, root)
    path = os.path.join(OUT, 'prius_%s.glb' % L['name'])
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_tangents=True,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_image_format='AUTO', export_yup=True)
    log(L['name'], 'exported', nt, 'triangles', prims, 'primitives', '%.0fs' % (time.time() - lt))
    for o in exported:
        o.hide_set(True); o.hide_render = True
        o.name = o.name + '_' + L['name']  # free the names for the next level (else Blender adds .001)
json.dump(stats, open(os.path.join(OUT, 'lods.json'), 'w'), indent=1)
log('done', stats)
