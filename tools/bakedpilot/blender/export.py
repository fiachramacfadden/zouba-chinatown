"""Export the baked pilot to glTF 2.0 (geometry only; pack.mjs adds the KTX2 textures, LODs and meshopt).

  python export.py --blend bake/baked.blend --out pagoda_pilot_raw.glb

Meshes (glTF frame: x = metres along Pagoda St from t0, y up, z = s, metres to the north side):
  N, S, G     big surfaces: TEXCOORD_0 = 'tile' (metres, for the runtime detail map), TEXCOORD_1 = 'atlas'
              (baked colour, ORM, normal and the lightmaps). Materials: bp_<g> (opaque), bp_glass, bp_glow.
  Nv, Sv      small parts (louvre blades, balusters, dentils, stock): vertex attributes _ALB (baked colour),
              _LSKY (sky light, A = occlusion) and _LSUN (sun bounce, A = direct sun), all sqrt(E / 8) coded.
"""
import argparse
import os
import sys

import bpy


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--blend', required=True)
    ap.add_argument('--out', required=True)
    args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
    bpy.ops.wm.open_mainfile(filepath=args.blend)
    # scratch scenes (the denoiser's) must not end up in the file
    for sc in list(bpy.data.scenes):
        if sc.name.startswith('__'):
            bpy.data.scenes.remove(sc)
    keep = []
    for name in ('bp_N', 'bp_S', 'bp_G', 'bp_Nv', 'bp_Sv'):
        ob = bpy.data.objects.get(name)
        if ob is None:
            continue
        g = name[3:]
        me = ob.data
        for a in ('paint', 'lp', 'wear'):
            if a in me.attributes:
                me.attributes.remove(me.attributes[a])
        # baked colour and light in [0, 1] so they quantize to normalized integers
        import numpy as np
        for a in ('_alb', '_lsky', '_lsun'):
            if a in me.color_attributes:
                ca = me.color_attributes[a]
                arr = np.empty(len(ca.data) * 4, np.float32)
                ca.data.foreach_get('color', arr)
                ca.data.foreach_set('color', np.clip(arr, 0.0, 1.0))
        # one material per kind: opaque / glass / glow
        names = [m.name for m in me.materials]
        kinds = []
        for n in names:
            kinds.append('bp_glass' if n == 'glass' else 'bp_glow' if n == 'glow' else ('bp_vtx' if g.endswith('v') else 'bp_' + g))
        uniq = sorted(set(kinds))
        mats = []
        for k in uniq:
            m = bpy.data.materials.get(k) or bpy.data.materials.new(k)
            m.use_nodes = False
            mats.append(m)
        remap = [uniq.index(k) for k in kinds]
        idx = [0] * len(me.polygons)
        me.polygons.foreach_get('material_index', idx)
        idx = [remap[i] for i in idx]
        me.materials.clear()
        for m in mats:
            me.materials.append(m)
        me.polygons.foreach_set('material_index', idx)
        if 'atlas' in me.uv_layers:
            # order: tile first (TEXCOORD_0), atlas second (TEXCOORD_1)
            pass
        ob.name = g
        keep.append(ob)
    for ob in list(bpy.data.objects):
        if ob not in keep:
            bpy.data.objects.remove(ob)
    bpy.ops.export_scene.gltf(
        filepath=args.out, export_format='GLB', export_yup=True, export_apply=True,
        export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT',
        export_attributes=True, export_vertex_color='NONE', export_all_vertex_colors=False,
        export_image_format='NONE', export_extras=False, export_lights=False, export_cameras=False,
        use_selection=False)
    print('exported', args.out, os.path.getsize(args.out) // 1024, 'kB')


if __name__ == '__main__':
    main()
