"""Bake the pilot stretch: per group (N row, S row, ground) one unique-UV atlas carrying

  albedo     DIFFUSE colour (scanned texture x paint x baked weathering)          sRGB 8-bit
  orm        R = ambient occlusion (cosine-weighted sky visibility), G = roughness  linear 8-bit
  normal     tangent-space normal (scanned normal maps + procedural bump)         linear 8-bit
  lm_sky     irradiance from the game's day sky incl. its bounces (path traced)    RGB, sqrt(E / EMAX)
  lm_sun     irradiance from the sun's bounces (indirect only)                     RGB, sqrt(E / EMAX)
             A = direct sun irradiance at the baked time (soft shadows), sqrt(E / EMAX)
  bent       bent normal (direction of least occlusion, world frame of the game)   RGB = n * 0.5 + 0.5

E is irradiance in the game's units (a DirectionalLight of intensity 3.6 gives E = 3.6 square-on);
Cycles bakes E / pi, so values are multiplied by pi here. EMAX = 8 (as GI_E_MAX in giVolume.ts).
Every lightmap is denoised with OpenImageDenoise (compositor Denoise node, HDR).

  python bake.py --blend scene.blend --out dir [--res 4096,4096,2048] [--lmres 2048,2048,1024] [--samples 256]
"""
import argparse
import json
import math
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy  # noqa: E402
import numpy as np  # noqa: E402

EMAX = 8.0
GROUPS = ('N', 'S', 'G')
LOG = {}


def log(*a):
    print('[bake]', *a, flush=True)


def ctx_obj(ob):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def apply_modifiers(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    me.name = old.name
    bpy.data.meshes.remove(old)


def atlas_uv(ob, res):
    import atlas
    me = ob.data
    t = time.time()
    info = atlas.unwrap(me, res, pad=3)
    me.uv_layers.active = me.uv_layers['atlas']
    me.uv_layers['atlas'].active_render = True
    log(ob.name, 'atlas UVs', info, round(time.time() - t, 1), 's')
    return info


def new_image(name, res, float_buffer=False, colour=True):
    im = bpy.data.images.get(name)
    if im:
        bpy.data.images.remove(im)
    im = bpy.data.images.new(name, res, res, alpha=True, float_buffer=float_buffer)
    im.colorspace_settings.name = 'sRGB' if colour and not float_buffer else 'Non-Color'
    if float_buffer:
        im.colorspace_settings.name = 'Non-Color'
    return im


def set_target(ob, im):
    """Make `im` the active image node in every material of ob (the bake target)."""
    for slot in ob.material_slots:
        m = slot.material
        nt = m.node_tree
        nd = nt.nodes.get('__bake')
        if nd is None:
            nd = nt.nodes.new('ShaderNodeTexImage')
            nd.name = '__bake'
            uv = nt.nodes.new('ShaderNodeUVMap')
            uv.uv_map = 'atlas'
            nt.links.new(uv.outputs[0], nd.inputs[0])
        nd.image = im
        nt.nodes.active = nd


def bake(ob, kind, im, passes=None, margin=8):
    set_target(ob, im)
    ctx_obj(ob)
    sc = bpy.context.scene
    sc.render.bake.margin = margin
    sc.render.bake.margin_type = 'EXTEND'
    sc.render.bake.use_clear = True
    if passes is not None:
        sc.render.bake.use_pass_direct = 'DIRECT' in passes
        sc.render.bake.use_pass_indirect = 'INDIRECT' in passes
        sc.render.bake.use_pass_color = 'COLOR' in passes
    if kind == 'NORMAL':
        sc.render.bake.normal_space = 'TANGENT'
    t = time.time()
    bpy.ops.object.bake(type=kind, uv_layer='atlas')
    dt = time.time() - t
    log(ob.name, kind, passes, im.size[0], round(dt, 1), 's')
    return dt


def pixels(im):
    a = np.empty(im.size[0] * im.size[1] * 4, dtype=np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4)


def denoise(im):
    """OpenImageDenoise through the compositor of a scratch scene (HDR, prefilter accurate)."""
    res = im.size[0]
    sc = bpy.data.scenes.get('__dn') or bpy.data.scenes.new('__dn')
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 1
    sc.render.resolution_x = sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    if sc.camera is None:
        cam = bpy.data.objects.new('__dncam', bpy.data.cameras.new('__dncam'))
        sc.collection.objects.link(cam)
        sc.camera = cam
    sc.use_nodes = True
    nt = sc.node_tree
    nt.nodes.clear()
    i = nt.nodes.new('CompositorNodeImage')
    i.image = im
    d = nt.nodes.new('CompositorNodeDenoise')
    d.use_hdr = True
    d.prefilter = 'ACCURATE'
    c = nt.nodes.new('CompositorNodeComposite')
    v = nt.nodes.new('CompositorNodeViewer')
    nt.links.new(i.outputs[0], d.inputs['Image'])
    nt.links.new(d.outputs[0], c.inputs[0])
    nt.links.new(d.outputs[0], v.inputs[0])
    sc.render.use_compositing = True
    sc.render.use_sequencer = False
    sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.render.image_settings.color_depth = '32'
    tmp = os.path.join(OUT, '__dn.exr')
    sc.render.filepath = tmp
    t = time.time()
    bpy.ops.render.render(write_still=True, scene=sc.name)
    r = bpy.data.images.load(tmp)
    r.colorspace_settings.name = 'Non-Color'
    out = pixels(r).copy()
    bpy.data.images.remove(r)
    os.remove(tmp)
    log('denoised', im.name, round(time.time() - t, 1), 's')
    return out


def save_png(arr, path, colour=False, bits=8):
    """arr: H x W x 4 float in [0, 1] (bottom row first, as Blender stores it). Written straight with
    Pillow, 8-bit: Blender's own PNG writer divides RGB by alpha (it treats alpha as coverage), which
    destroys data kept in the alpha channel (direct sun, occlusion)."""
    from PIL import Image
    a = np.clip(np.asarray(arr, dtype=np.float32)[::-1] * 255 + 0.5, 0, 255).astype(np.uint8)
    Image.fromarray(a, 'RGBA').save(path)


def set_world(mode):
    """mode: 'sky' (the game's day sky), 'black', 'white' (unit radiance), 'dir' (radiance = dir*0.5+0.5)."""
    w = bpy.context.scene.world
    nt = w.node_tree
    bg = [n for n in nt.nodes if n.type == 'BACKGROUND'][0]
    env = [n for n in nt.nodes if n.type == 'TEX_ENVIRONMENT'][0]
    for l in list(bg.inputs[0].links):
        nt.links.remove(l)
    if mode == 'sky':
        nt.links.new(env.outputs[0], bg.inputs[0])
        bg.inputs[1].default_value = 1.0
    elif mode == 'black':
        bg.inputs[0].default_value = (0, 0, 0, 1)
        bg.inputs[1].default_value = 0.0
    elif mode == 'white':
        bg.inputs[0].default_value = (1, 1, 1, 1)
        bg.inputs[1].default_value = 1.0
    elif mode == 'dir':
        tc = nt.nodes.get('__tc') or nt.nodes.new('TextureCoordinate' if False else 'ShaderNodeTexCoord')
        tc.name = '__tc'
        vm = nt.nodes.get('__vm') or nt.nodes.new('ShaderNodeVectorMath')
        vm.name = '__vm'
        vm.operation = 'MULTIPLY_ADD'
        vm.inputs[1].default_value = (0.5, 0.5, 0.5)
        vm.inputs[2].default_value = (0.5, 0.5, 0.5)
        nt.links.new(tc.outputs['Generated'], vm.inputs[0])
        nt.links.new(vm.outputs[0], bg.inputs[0])
        bg.inputs[1].default_value = 1.0


def set_glow(on):
    m = bpy.data.materials.get('glow')
    if m:
        m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 6.0 if on else 0.0


def set_glass_bake(transparent):
    """For light bakes the panes let light through (rooms behind windows are lit through the glass)."""
    m = bpy.data.materials.get('glass')
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Transmission Weight'].default_value = 1.0 if transparent else 0.0
    b.inputs['Roughness'].default_value = 0.0 if transparent else 0.08


OUT = '/opt/bp/bake'


def main():
    global OUT
    ap = argparse.ArgumentParser()
    ap.add_argument('--blend', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--res', default='4096,4096,2048')
    ap.add_argument('--lmres', default='2048,2048,1024')
    ap.add_argument('--samples', type=int, default=256)
    ap.add_argument('--surface-samples', type=int, default=8)
    ap.add_argument('--vsamples', type=int, default=48)
    ap.add_argument('--groups', default='N,S,G')
    ap.add_argument('--skip-surface', action='store_true')
    args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
    OUT = args.out
    os.makedirs(OUT, exist_ok=True)
    T = time.time()
    bpy.ops.wm.open_mainfile(filepath=args.blend)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.use_denoising = False
    sun = bpy.data.objects['sun']
    res = dict(zip(GROUPS, [int(x) for x in args.res.split(',')]))
    lmres = dict(zip(GROUPS, [int(x) for x in args.lmres.split(',')]))
    groups = args.groups.split(',')
    stats = {'samples': args.samples, 'groups': {}}
    import atlas as atl
    vgroups = []
    for g in groups:
        ob = bpy.data.objects['bp_' + g]
        apply_modifiers(ob)
        if g in ('N', 'S'):
            big, small = atl.split_small(ob)
            vgroups.append(g + 'v')
            stats['groups'][g + 'v'] = {'tris': sum(len(p.vertices) - 2 for p in small.data.polygons), 'verts': len(small.data.vertices), 'times': {}}
        info = atlas_uv(ob, lmres[g])
        stats['groups'][g] = {'atlas': info, 'tris': sum(len(p.vertices) - 2 for p in ob.data.polygons), 'res': res[g], 'lmres': lmres[g], 'times': {}}
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'baked.blend'), compress=True)
    # ------------------------------------------------------------ surface sets (colour, roughness, normal)
    if not args.skip_surface:
        set_world('sky')
        sun.hide_render = False
        set_glow(False)
        set_glass_bake(False)
        sc.cycles.samples = args.surface_samples
        for g in groups:
            ob = bpy.data.objects['bp_' + g]
            R = res[g]
            st = stats['groups'][g]['times']
            im = new_image(g + '_albedo', R, colour=True)
            st['albedo'] = bake(ob, 'DIFFUSE', im, {'COLOR'})
            im.filepath_raw = os.path.join(OUT, g + '_albedo.png')
            im.file_format = 'PNG'
            im.save()
            rough = new_image(g + '_rough', R, float_buffer=True)
            st['rough'] = bake(ob, 'ROUGHNESS', rough)
            nrm = new_image(g + '_normal', R, colour=False)
            st['normal'] = bake(ob, 'NORMAL', nrm)
            nrm.filepath_raw = os.path.join(OUT, g + '_normal.png')
            nrm.file_format = 'PNG'
            nrm.save()
            np.save(os.path.join(OUT, g + '_rough.npy'), pixels(rough)[:, :, 0].astype(np.float16))
    # ------------------------------------------------------------ light
    sc.cycles.samples = args.samples
    sc.cycles.max_bounces = 8
    sc.cycles.diffuse_bounces = 6
    sc.cycles.glossy_bounces = 2
    sc.cycles.transmission_bounces = 4
    sc.cycles.transparent_max_bounces = 8
    sc.cycles.sample_clamp_indirect = 10.0
    set_glass_bake(True)
    for g in groups:
        ob = bpy.data.objects['bp_' + g]
        R = lmres[g]
        st = stats['groups'][g]['times']
        # sky (and its bounces); the shop tube lights are on
        set_world('sky')
        sun.hide_render = True
        set_glow(True)
        sc.cycles.samples = args.samples
        im = new_image(g + '_lmsky', R, float_buffer=True)
        st['lm_sky'] = bake(ob, 'DIFFUSE', im, {'DIRECT', 'INDIRECT'})
        sky = denoise(im)
        # sun, bounce only
        set_world('black')
        sun.hide_render = False
        set_glow(False)
        sc.cycles.samples = max(16, args.samples // 2)
        im = new_image(g + '_lmsunind', R, float_buffer=True)
        st['lm_sun_ind'] = bake(ob, 'DIFFUSE', im, {'INDIRECT'})
        sind = denoise(im)
        sc.cycles.samples = max(16, args.samples // 4)
        im = new_image(g + '_lmsundir', R, float_buffer=True)
        st['lm_sun_dir'] = bake(ob, 'DIFFUSE', im, {'DIRECT'})
        sdir = denoise(im)
        # occlusion and bent normal: no bounces, unit sky and a sky coloured by direction
        sun.hide_render = True
        sc.cycles.max_bounces = 0
        sc.cycles.diffuse_bounces = 0
        set_world('white')
        sc.cycles.samples = max(16, args.samples // 8)
        im = new_image(g + '_ao', R, float_buffer=True)
        st['ao'] = bake(ob, 'DIFFUSE', im, {'DIRECT'})
        ao = denoise(im)
        set_world('dir')
        im = new_image(g + '_dir', R, float_buffer=True)
        st['bent'] = bake(ob, 'DIFFUSE', im, {'DIRECT'})
        dv = denoise(im)
        sc.cycles.max_bounces = 8
        sc.cycles.diffuse_bounces = 6
        # ---------------------------------------------------- encode
        PI = math.pi
        enc = lambda v: np.sqrt(np.clip(v * PI / EMAX, 0, 1))  # noqa: E731
        lm = np.ones_like(sky)
        lm[..., :3] = enc(sky[..., :3])
        save_png(lm, os.path.join(OUT, g + '_lm_sky.png'), bits=16)
        ls = np.ones_like(sky)
        ls[..., :3] = enc(sind[..., :3])
        ls[..., 3] = enc(sdir[..., :3].mean(axis=2))
        save_png(ls, os.path.join(OUT, g + '_lm_sun.png'), bits=16)
        a = np.clip(ao[..., 0], 1e-4, 1)
        bent = (dv[..., :3] - 0.5 * a[..., None]) * 2.0  # = integral of visible dir * cos / pi
        # Blender street frame -> game world (x west, y up, z north)
        sys.path.insert(0, HERE)
        from build_scene import b_dir_to_world
        bx, by, bz = bent[..., 0], bent[..., 1], bent[..., 2]
        wx, wy, wz = b_dir_to_world((bx, by, bz))
        L = np.sqrt(wx * wx + wy * wy + wz * wz) + 1e-6
        bn = np.ones_like(sky)
        bn[..., 0] = wx / L * 0.5 + 0.5
        bn[..., 1] = wy / L * 0.5 + 0.5
        bn[..., 2] = wz / L * 0.5 + 0.5
        bn[..., 3] = np.clip(a, 0, 1)
        save_png(bn, os.path.join(OUT, g + '_bent.png'))
        # orm: R = AO, G = roughness, B = 0 (no metal)
        if os.path.exists(os.path.join(OUT, g + '_rough.npy')):
            rgh = np.load(os.path.join(OUT, g + '_rough.npy')).astype(np.float32)
            if rgh.shape != a.shape:
                # nearest resample of the AO to the surface resolution
                k = rgh.shape[0] // a.shape[0]
                aa = np.kron(a, np.ones((k, k), np.float32))
            else:
                aa = a
            orm = np.zeros(rgh.shape + (4,), np.float32)
            orm[..., 0] = np.clip(aa, 0, 1)
            orm[..., 1] = np.clip(rgh, 0.03, 1)
            orm[..., 3] = 1
            save_png(orm, os.path.join(OUT, g + '_orm.png'))
        stats['groups'][g]['range'] = {
            'sky_E_p99': float(np.percentile(sky[..., :3] * PI, 99)), 'sunind_E_p99': float(np.percentile(sind[..., :3] * PI, 99)),
            'sundir_E_max': float((sdir[..., :3] * PI).max()), 'ao_mean': float(a.mean())}
        log(g, stats['groups'][g]['range'])
    # ------------------------------------------------------------ small parts: light baked to vertex colours
    for g in vgroups:
        ob = bpy.data.objects['bp_' + g]
        st = stats['groups'][g]['times']
        me = ob.data
        def vbake(name, passes, world, sun_on, glow, bounces=True):
            a = me.color_attributes.get(name) or me.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
            me.color_attributes.active_color = a
            set_world(world)
            sun.hide_render = not sun_on
            set_glow(glow)
            sc.cycles.max_bounces = 8 if bounces else 0
            sc.cycles.diffuse_bounces = 6 if bounces else 0
            ctx_obj(ob)
            sc.cycles.samples = 4 if passes == {'COLOR'} else args.vsamples
            sc.render.bake.use_pass_direct = 'DIRECT' in passes
            sc.render.bake.use_pass_indirect = 'INDIRECT' in passes
            sc.render.bake.use_pass_color = 'COLOR' in passes
            t = time.time()
            bpy.ops.object.bake(type='DIFFUSE', target='VERTEX_COLORS')
            st[name] = round(time.time() - t, 1)
            log(ob.name, 'vertex', name, st[name], 's')
            arr = np.empty(len(a.data) * 4, np.float32)
            a.data.foreach_get('color', arr)
            return a, arr.reshape(-1, 4)
        set_glass_bake(False)
        _, alb = vbake('_alb', {'COLOR'}, 'sky', True, False)
        set_glass_bake(True)
        _, vs = vbake('_lsky', {'DIRECT', 'INDIRECT'}, 'sky', False, True)
        _, vi = vbake('_lsun', {'INDIRECT'}, 'black', True, False)
        _, vd = vbake('__lsd', {'DIRECT'}, 'black', True, False)
        _, va = vbake('__lao', {'DIRECT'}, 'white', False, False, bounces=False)
        PI = math.pi
        enc = lambda v: np.sqrt(np.clip(v * PI / EMAX, 0, 1))  # noqa: E731
        for name, rgb, alpha in (('_lsky', enc(vs[:, :3]), np.clip(va[:, :3].mean(1), 0, 1)), ('_lsun', enc(vi[:, :3]), enc(vd[:, :3].mean(1)))):
            a = me.color_attributes[name]
            out = np.c_[rgb, alpha].astype(np.float32)
            a.data.foreach_set('color', out.ravel())
        for n in ('__lsd', '__lao'):
            me.color_attributes.remove(me.color_attributes[n])
        sc.cycles.max_bounces = 8
        sc.cycles.diffuse_bounces = 6
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'baked.blend'), compress=True)
    stats['total_s'] = round(time.time() - T, 1)
    json.dump(stats, open(os.path.join(OUT, 'bake_stats.json'), 'w'), indent=1)
    log('done', stats['total_s'], 's')


if __name__ == '__main__':
    main()
