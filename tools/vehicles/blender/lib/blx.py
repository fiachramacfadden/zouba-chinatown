"""Small helpers for driving Blender from code (bpy 4.5 LTS).

Frames: the game's vehicle frame is metres, +x the car's left, +y up, +z forward, origin on the ground under the
middle of the wheelbase. Blender is Z-up, so a game point (x, y, z) lives at Blender (x, -z, y); the glTF exporter's
+Y-up conversion maps it straight back, so exported nodes are in the game frame with no extra transform.
"""
import json, math
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector


def G(x, y, z):
    """Game frame -> Blender frame."""
    return (x, -z, y)


def g2b(P):
    P = np.asarray(P, float)
    return np.stack([P[..., 0], -P[..., 2], P[..., 1]], -1)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.scale_length = 1.0
    return s


def mesh_obj(name, verts, faces, coll=None, smooth=True, uvs=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.update()
    if smooth:
        me.shade_smooth()
    if uvs is not None:
        uv = me.uv_layers.new(name='UVMap')
        loops = np.zeros(len(me.loops) * 2)
        vi = np.zeros(len(me.loops), int)
        me.loops.foreach_get('vertex_index', vi)
        uvs = np.asarray(uvs, float)
        uv.data.foreach_set('uv', uvs[vi].ravel())
    ob = bpy.data.objects.new(name, me)
    (coll or bpy.context.scene.collection).objects.link(ob)
    return ob


def collection(name):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if c.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(c)
    return c


def set_active(ob):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)


def apply_modifiers(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    for m in list(ob.modifiers):
        ob.modifiers.remove(m)
    old = ob.data
    ob.data = me
    bpy.data.meshes.remove(old)
    return ob


def tri_count(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = ob.evaluated_get(dg).to_mesh()
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    ob.evaluated_get(dg).to_mesh_clear()
    return n


# ---------------------------------------------------------------- cameras solved on the photographs

def photo_camera(name, cam_json, scale=1.0, crop=None):
    """A Blender camera reproducing a camera solved by tools/vehicles/hero/measure/solve.py (OpenCV axes,
    principal point at the image centre, x_cam = R x_world + t, world = the game's vehicle frame)."""
    c = json.load(open(cam_json))
    R = np.array(c['R']).reshape(3, 3)
    t = np.array(c['t'])
    eye = -R.T @ t
    M = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)  # game -> Blender
    cx, cy, cz = M @ R[0], -(M @ R[1]), -(M @ R[2])
    mw = Matrix(((cx[0], cy[0], cz[0], 0), (cx[1], cy[1], cz[1], 0), (cx[2], cy[2], cz[2], 0), (0, 0, 0, 1)))
    mw.translation = Vector(M @ eye)
    cd = bpy.data.cameras.new(name)
    cd.sensor_fit = 'HORIZONTAL'
    cd.sensor_width = 36.0
    cd.lens = c['f'] * 36.0 / c['W']
    cd.clip_start = 0.05
    cd.clip_end = 500
    ob = bpy.data.objects.new(name, cd)
    ob.matrix_world = mw
    bpy.context.scene.collection.objects.link(ob)
    return ob, c


def look_camera(name, eye, target, lens=50.0):
    cd = bpy.data.cameras.new(name)
    cd.lens = lens
    cd.clip_start = 0.05
    ob = bpy.data.objects.new(name, cd)
    bpy.context.scene.collection.objects.link(ob)
    e = Vector(G(*eye)); t = Vector(G(*target))
    d = (t - e).normalized()
    ob.matrix_world = Matrix.Translation(e) @ d.to_track_quat('-Z', 'Y').to_matrix().to_4x4()
    return ob
