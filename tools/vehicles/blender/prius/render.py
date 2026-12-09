"""Render the built Prius (build.py's .blend) with Cycles on the CPU.
   python render.py -- <blend> <out.png> <view> [W H spp]
view: photo:<cam.json>  (solved photograph camera; film transparent with a shadow catcher, for compositing
      onto the photograph's own street), or orbit:<eye x,y,z>:<target x,y,z>:<lens mm>
env: HDRI path in $HDRI (default: city), sun as azimuth/elevation degrees in $SUN ("az,el"; az from +z toward +x)."""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..', 'lib'), HERE]
import bpy
from mathutils import Vector
from blx import photo_camera, look_camera, G
from look import cycles

import numpy as np, json


def projection_env(c, photo, radius=15.0):
    """The photograph projected from its solved camera onto a proxy of its street (ground plus a 15 m dome), seen
    only by reflection and bounce rays: the car reflects the real street it stands in. Proxy faces the camera did
    not see are removed, so those rays fall through to the HDRI."""
    import bmesh
    R = np.array(c['R']).reshape(3, 3); t = np.array(c['t']); f = c['f']; Wp, Hp = c['W'], c['H']
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=192, v_segments=96, radius=radius)
    for v in bm.verts:
        if v.co.z < 0:
            v.co.z = -0.002  # flatten the lower half onto the ground
    uv = bm.loops.layers.uv.new('UVMap')
    kill = []
    for fc in bm.faces:
        ok = True
        for l in fc.loops:
            p = l.vert.co
            g = np.array([p.x, p.z, -p.y])
            q = R @ g + t
            if q[2] <= 0.1:
                ok = False; break
            u, w = f * q[0] / q[2] + Wp / 2, f * q[1] / q[2] + Hp / 2
            if not (-2 <= u <= Wp + 2 and -2 <= w <= Hp + 2):
                ok = False; break
            l[uv].uv = (u / Wp, 1 - w / Hp)
        if not ok:
            kill.append(fc)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new('street_proxy'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('street_proxy', me); bpy.context.scene.collection.objects.link(ob)
    m = bpy.data.materials.new('street_proxy'); m.use_nodes = True; nt = m.node_tree
    for n in list(nt.nodes): nt.nodes.remove(n)
    o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission')
    tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(photo); tx.extension = 'EXTEND'
    e.inputs['Strength'].default_value = float(os.environ.get('PROXY_STR', '1.0'))
    nt.links.new(tx.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], o.inputs[0])
    me.materials.append(m)
    ob.visible_camera = False; ob.visible_shadow = False


a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.open_mainfile(filepath=a[0])
s = bpy.context.scene
out, view = a[1], a[2]
W = int(a[3]) if len(a) > 3 else 1280
H = int(a[4]) if len(a) > 4 else 720
spp = int(a[5]) if len(a) > 5 else 64
hdri = os.environ.get('HDRI')
az, el = (float(x) for x in os.environ.get('SUN', '60,55').split(','))
# world
w = bpy.data.worlds.new('env'); s.world = w; w.use_nodes = True; nt = w.node_tree
bg = nt.nodes['Background']
env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(hdri, check_existing=True)
tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
mp.inputs['Rotation'].default_value = (0, 0, math.radians(float(os.environ.get('HDRI_ROT', '0'))))
nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], env.inputs[0]); nt.links.new(env.outputs[0], bg.inputs[0])
bg.inputs['Strength'].default_value = float(os.environ.get('ENV_STR', '1.0'))
# sun: direction the light travels is from (az, el) toward the car
ld = bpy.data.lights.new('sun', 'SUN'); ld.energy = float(os.environ.get('SUN_STR', '5.0')); ld.angle = math.radians(0.53); ld.color = (1.0, 0.95, 0.88)
so = bpy.data.objects.new('sun', ld); s.collection.objects.link(so)
d = Vector(G(math.sin(math.radians(az)) * math.cos(math.radians(el)), math.sin(math.radians(el)), math.cos(math.radians(az)) * math.cos(math.radians(el))))
so.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
# ground
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
gp = bpy.context.active_object; gp.name = 'ground'
gm = bpy.data.materials.new('ground'); gm.use_nodes = True
gb = gm.node_tree.nodes['Principled BSDF']; gb.inputs['Base Color'].default_value = (0.09, 0.09, 0.09, 1); gb.inputs['Roughness'].default_value = 0.85
gp.data.materials.append(gm)
transparent = view.startswith('photo:')
if transparent:
    gp.is_shadow_catcher = True
    gp.visible_glossy = False
    cam, c = photo_camera('cam', view.split(':', 1)[1])
    if os.environ.get('PHOTO'):
        projection_env(c, os.environ['PHOTO'])
    W, H = int(c['W'] * float(os.environ.get('SCALE', '1'))), int(c['H'] * float(os.environ.get('SCALE', '1')))
else:
    _, e, t, lens = view.split(':')
    cam = look_camera('cam', tuple(float(x) for x in e.split(',')), tuple(float(x) for x in t.split(',')), float(lens))
s.camera = cam
cycles(s, W, H, samples=spp, transparent=transparent)
if os.environ.get('VIEW'):
    s.view_settings.view_transform = os.environ['VIEW']; s.view_settings.look = 'None'
s.cycles.use_adaptive_sampling = True
s.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
if os.environ.get('BORDER'):
    x0, x1, y0, y1 = (float(v) for v in os.environ['BORDER'].split(','))
    s.render.use_border = True; s.render.use_crop_to_border = True
    s.render.border_min_x, s.render.border_max_x, s.render.border_min_y, s.render.border_max_y = x0, x1, 1 - y1, 1 - y0
s.render.filepath = out
bpy.ops.render.render(write_still=True)
