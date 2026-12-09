"""Cycles render of game camera views (tools/bakedpilot/views.bakedpilot.json) from a pilot .blend.

  python render_view.py --blend scene.blend --views views.json --out dir [--only name] [--samples 128]
                        [--debug backface] [--res 1280x800] [--baked]

The camera is the game's: position (x, h, z) in the world frame, heading as views.mjs (dx = -sin, dz = cos),
pitch, and a VERTICAL field of view (three.js). The street paving (Z = 0 here) is at game y = 0.12.
--baked renders the exported look (baked textures, emission-only shading) instead of the full path trace.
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
import mathutils  # noqa: E402
from build_scene import world_to_b, world_dir_to_b  # noqa: E402

GROUND_Y = 0.12


def set_camera(scene, v, res):
    cam = scene.camera
    if cam is None:
        cd = bpy.data.cameras.new('cam')
        cam = bpy.data.objects.new('cam', cd)
        scene.collection.objects.link(cam)
        scene.camera = cam
    bx, by = world_to_b(v['x'], v['z'])
    cam.location = (bx, by, v.get('h', 1.7) - GROUND_Y)
    a = math.radians(v['hdg'])
    p = math.radians(v.get('pitch', 0))
    d = (-math.sin(a) * math.cos(p), math.sin(p), math.cos(a) * math.cos(p))
    db = mathutils.Vector(world_dir_to_b(d)).normalized()
    cam.rotation_euler = db.to_track_quat('-Z', 'Y').to_euler()
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.angle = math.radians(v.get('fov', 60))
    cam.data.clip_start = 0.05
    cam.data.clip_end = 2000
    scene.render.resolution_x, scene.render.resolution_y = res


def debug_backface():
    m = bpy.data.materials.new('dbg')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    g = nt.nodes.new('ShaderNodeNewGeometry')
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.inputs[6].default_value = (0.8, 0.8, 0.8, 1)
    mix.inputs[7].default_value = (1, 0, 0, 1)
    nt.links.new(g.outputs['Backfacing'], mix.inputs['Factor'])
    b = nt.nodes.new('ShaderNodeBsdfDiffuse')
    nt.links.new(mix.outputs[2], b.inputs[0])
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(b.outputs[0], o.inputs[0])
    for ob in bpy.data.objects:
        if ob.type == 'MESH':
            for i in range(len(ob.material_slots)):
                ob.material_slots[i].material = m


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--blend', required=True)
    ap.add_argument('--views', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--only', default='')
    ap.add_argument('--samples', type=int, default=128)
    ap.add_argument('--res', default='1280x800')
    ap.add_argument('--debug', default='')
    ap.add_argument('--exposure', type=float, default=0.0)
    ap.add_argument('--hide', default='')
    ap.add_argument('--proxies', default='shadow')
    args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
    bpy.ops.wm.open_mainfile(filepath=args.blend)
    scene = bpy.context.scene
    res = tuple(int(x) for x in args.res.split('x'))
    if args.debug == 'backface':
        debug_backface()
    for ob in bpy.data.objects:
        if ob.name in ['bp_' + h for h in args.hide.split(',') if h]:
            ob.hide_render = True
        # the kiosk stand-ins shade the street but are not drawn (the game draws its own kiosks there)
        if ob.name == 'bp_K' and args.proxies == 'shadow':
            ob.hide_render = False
            ob.visible_camera = False
            ob.visible_glossy = False
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 3
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.sample_clamp_indirect = 8.0
    # the game grades with ACES at exposure 1.2 (DAY_EXPOSURE); Blender's nearest is AgX at +0.26 EV
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = math.log2(1.2) + args.exposure
    os.makedirs(args.out, exist_ok=True)
    views = json.load(open(args.views))
    for v in views:
        if args.only and v['n'] not in args.only.split(','):
            continue
        set_camera(scene, v, res)
        scene.render.filepath = os.path.join(args.out, v['n'] + ('_' + args.debug if args.debug else '') + '.png')
        t = time.time()
        bpy.ops.render.render(write_still=True)
        print('rendered', v['n'], round(time.time() - t, 1), 's')


if __name__ == '__main__':
    main()
