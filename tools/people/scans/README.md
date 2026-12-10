# Scanned people on the crowd rig (test tooling)

This puts a downloaded full-body scan (CC BY or CC0 only; see the licence log) on the crowd's shared skeleton, so every crowd clip drives it.

1. `bl_scanrig.py` (Blender, `-b -t 6`): `blender -b -t 6 --python bl_scanrig.py -- <scan.glb> <work> <height m> <bones.json> [--rot deg] [--up axis] [--keep-arm name]`
   - stands the scan up, removes any turntable base and loose crumbs;
   - takes the joints from the scan's own rig when it has one (Mixamo, Real-Avatar and similar names), otherwise measures them from the body;
   - decimates to about 20k triangles, makes fresh UVs and bakes the colour from the full scan;
   - weights by bone heat on a voxel proxy, falling back to the mesh itself.
   - `bones.json` is `assemble.BONES` from `tools/people/crowd/assemble.py` dumped as JSON.
2. `assemble_scan.py <work> <out.glb> --sex m|f --no-normal`: fits the crowd skeleton with `crowd/assemble.py`, bleeds the texture, writes an opaque single-sided material with WebP maps, then runs gltfpack.
3. `lineup.py`: a walking line-up at 3, 6, 10 and 15 m in the Pagoda St frame (`scan:<file>:<m|f>` or `rbx:<body>`).

Scan files are not kept in the repo: put them in `public/models/_scans/` (git-excluded).
