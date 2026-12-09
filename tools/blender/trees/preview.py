"""Path-traced studio preview of an exported tree (for checking the look, not for the sheets).

    venv/bin/python tools/blender/trees/preview.py <species dir> <glb> <out.png> [view] [w h] [samples]
view: 'side' (whole tree, 1.7 m eye, ~1.3 x height away), 'under' (1.7 m under the crown looking up
at ~35 deg), 'close' (crown edge from 6 m).
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector


def mat(name, d, leaf):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bs = nt.nodes["Principled BSDF"]
    col = nt.nodes.new("ShaderNodeVertexColor")
    col.layer_name = "Col"
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(col.outputs["Color"], sep.inputs[0])
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(os.path.join(d, "leaf.png" if leaf else "bark_a.png"))
    mul = nt.nodes.new("ShaderNodeMix")
    mul.data_type = "RGBA"
    mul.blend_type = "MULTIPLY"
    mul.inputs[0].default_value = 1.0
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value = 0.55 if leaf else 0.5
    nt.links.new(sep.outputs["Red"], mr.inputs["Value"])
    cc = nt.nodes.new("ShaderNodeCombineColor")
    for k in range(3):
        nt.links.new(mr.outputs["Result"], cc.inputs[k])
    nt.links.new(tex.outputs["Color"], mul.inputs[6])
    nt.links.new(cc.outputs[0], mul.inputs[7])
    nt.links.new(mul.outputs[2], bs.inputs["Base Color"])
    if leaf:
        nt.links.new(tex.outputs["Alpha"], bs.inputs["Alpha"])
        bs.inputs["Roughness"].default_value = 0.5
        bs.inputs["Subsurface Weight"].default_value = 0.0
        # thin translucent blade
        tr = nt.nodes.new("ShaderNodeBsdfTranslucent")
        nt.links.new(mul.outputs[2], tr.inputs["Color"])
        mx = nt.nodes.new("ShaderNodeMixShader")
        mx.inputs[0].default_value = 0.25
        out = nt.nodes["Material Output"]
        tp = nt.nodes.new("ShaderNodeBsdfTransparent")
        mx2 = nt.nodes.new("ShaderNodeMixShader")
        nt.links.new(bs.outputs[0], mx.inputs[1])
        nt.links.new(tr.outputs[0], mx.inputs[2])
        nt.links.new(tex.outputs["Alpha"], mx2.inputs[0])
        nt.links.new(tp.outputs[0], mx2.inputs[1])
        nt.links.new(mx.outputs[0], mx2.inputs[2])
        nt.links.new(mx2.outputs[0], out.inputs["Surface"])
    else:
        bs.inputs["Roughness"].default_value = 0.9
        nm = nt.nodes.new("ShaderNodeNormalMap")
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = bpy.data.images.load(os.path.join(d, "bark_n.png"))
        tn.image.colorspace_settings.name = "Non-Color"
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs[0], bs.inputs["Normal"])
    return m


def main():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    d, glb, out = a[0], a[1], a[2]
    if not os.path.exists(os.path.join(d, "leaf.png")):
        # encoded species folder: redraw the textures (deterministic) into a scratch folder
        import tempfile
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import textures
        from species import SPECIES
        sp = SPECIES[os.path.basename(os.path.normpath(d))]
        d = tempfile.mkdtemp()
        textures.leaf_atlas(sp, 1024).save(os.path.join(d, "leaf.png"))
        ba, bn = textures.bark_set(sp, 1024)
        ba.save(os.path.join(d, "bark_a.png"))
        bn.save(os.path.join(d, "bark_n.png"))
    view = a[3] if len(a) > 3 else "side"
    W, H = (int(a[4]), int(a[5])) if len(a) > 5 else (800, 600)
    spp = int(a[6]) if len(a) > 6 else 32
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = spp
    sc.cycles.use_denoising = True
    sc.cycles.transparent_max_bounces = 32
    sc.cycles.max_bounces = 4
    sc.view_settings.view_transform = "AgX"
    sc.render.resolution_x, sc.render.resolution_y = W, H
    bpy.ops.import_scene.gltf(filepath=glb)
    for o in sc.objects:
        o.select_set(o.type == "MESH")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ml, mb = mat("leaf", d, True), mat("bark", d, False)
    zs = []
    rs = []
    for o in sc.objects:
        if o.type != "MESH":
            continue
        o.data.materials.clear()
        o.data.materials.append(ml if o.name.startswith("leaves") else mb)
        if "Col" not in o.data.color_attributes and len(o.data.color_attributes):
            # the importer names COLOR_0 'Color'
            o.data.color_attributes[-1].name = "Col"
        for c in o.data.color_attributes:
            if c.name in ("Color", "Col_0"):
                c.name = "Col"
        P = np.array([v.co for v in o.data.vertices])
        zs.append(P[:, 2].max())
        rs.append(np.hypot(P[:, 0], P[:, 1]).max())
    h, r = max(zs), max(rs)
    # ground: pale concrete
    bpy.ops.mesh.primitive_plane_add(size=200)
    g = sc.objects[-1] if sc.objects[-1].type == "MESH" else bpy.context.active_object
    gm = bpy.data.materials.new("g")
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.32, 0.31, 0.29, 1)
    bpy.context.active_object.data.materials.append(gm)
    # sky and sun: Singapore late morning
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    sky = w.node_tree.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "NISHITA"
    sky.sun_elevation = math.radians(58)
    sc.view_settings.exposure = -1.3
    sky.sun_rotation = math.radians(120)
    sky.air_density = 1.6
    sky.dust_density = 2.0
    w.node_tree.links.new(sky.outputs[0], w.node_tree.nodes["Background"].inputs[0])
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.25
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 24 if view == "under" else 35
    if view == "side":
        dist = max(h, 2 * r) * 1.25
        cam.location = (dist, -dist * 0.35, 1.7)
        tgt = Vector((0, 0, h * 0.45))
    elif view == "under":
        cam.location = (r * 0.35, -r * 0.2, 1.7)
        tgt = Vector((r * 0.9, r * 0.3, h * 0.75))
    else:
        cam.location = (r + 6, -2, 3)
        tgt = Vector((r * 0.6, 0, h * 0.6))
    dvec = tgt - cam.location
    cam.rotation_euler = dvec.to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = out
    bpy.ops.render.render(write_still=True)


main()
