# Hero person: clothes (stage 5)

Blouse, slacks and sandals for the hero auntie, as separate cloth meshes on the crowd's skeleton. Everything is
made by code; nothing is taken from a store or a scan. Sheet: `docs/people/shots/hero/hero_clothes.jpg`.

## Rebuild

```sh
export HERO_MH=~/mpfb2/src/mpfb/data
python3 tools/people/hero/build_clothes.py auntie          # about 1.5 to 3 minutes; --fast drapes a third as long
tools/people/shots/clothes_retry.sh clothes                # stills (idle clip)  -> out/hero/clothes/
tools/people/shots/clothes_retry.sh clothes_walk           # walk frames, on a fresh page
python3 tools/people/sheet.py hero_clothes
```

Writes `public/models/hero/auntie_clothes_lod0.glb` and `_lod1.glb`, `public/textures/hero/auntie_blouse_{print,normal,packed}[_1k].webp`,
`auntie_slacks_{normal,packed}[_1k].webp`, `cloth_{plain,twill}.webp`, `cloth_trim_{normal,packed}.webp`, and
`out/hero/auntie_clothes_rule.json` (the openings of the outfit, read by `covered_faces()`).

| File | What it does |
| --- | --- |
| `hero/build_clothes.py` | The outfit: cut, rest shape, drape, sewn details, baked maps, export, `covered_faces()` |
| `hero/cloth.py` | Drape pose and skinning maths, signed-distance grid, quad mesh, constraints, pattern unwrap, atlas, coarsening |
| `hero/native/cloth.c`, `hero/native_cloth.py` | The cloth solver (position-based, compliant constraints, grid collision) |
| `hero/cloth_trim.py` | Hems, placket, edge binding, collar, buttons: strips built on the draped surface |
| `hero/cloth_paint.py` | Print, weaves and stitching painted by code |
| `hero/cloth_sandal.py` | A comfort sandal measured off the foot |
| `src/game/people/hero/heroClothes.ts` | Loads a level, binds it to her skeleton, cloth material, drops covered body triangles, lifts her by the sole |

## How a garment is made

1. **Cut.** The base mesh has a body-suit helper (`helper-tights`) that follows every body morph and carries skin
   weights. It is subdivided twice (5 mm quads) and the garment is the set of faces inside its outline: hem
   heights, a sleeve length along the arm, an ellipsoid round the base of the neck, a V at the front. The cut
   edges are then moved exactly onto those lines.
2. **Rest shape.** A garment is not skin-tight, so its rest shape is an envelope: below the bust and shoulder
   blades each ring takes the widest ring above it and its convex hull (cloth hangs from the widest point and
   bridges hollows), plus ease that grows toward the hem; sleeves are tubes round the arm; slack legs are tubes
   that narrow evenly from thigh to a 37 cm hem. Rest lengths of every constraint come from this shape.
3. **Drape.** The body is put in a relaxed pose (arms lowered 28 degrees; forearms and hands left out so they do
   not dent the cloth) and turned into a 4 mm signed-distance grid. An under-bust cup is added to it so the blouse
   falls as it does over underwear. The slacks are draped first (waist pinned), then added to the grid, then the
   blouse is draped over both. Hems and the neckline get extra long-range constraints: they are two or three
   layers of cloth and do not ripple like a raw edge. Gravity is 4 m/s2, not 9.8: with a fixed number of solver
   passes heavy cloth stretches, and a hanging fold's shape does not depend on how hard it is pulled.
4. **Back to the bind pose.** The draped cloth is un-posed through its own (four-bone) skin weights. So in the
   bind pose it looks odd under the arms, and with her arms down, which is how she is nearly always seen, it is
   exactly what the solver produced.
5. **Pattern.** Each garment is unwrapped in panels, in metres, from its rest shape: the blouse body round the
   trunk with the seam down the centre front (under the placket), sleeves round the arm, each slack leg round
   its leg with the seam at the inseam. The first UV set is these metres over the print repeat (16 cm), so the
   print has its true size and breaks at seams as a sewn garment's does. The second UV set packs the panels
   into one square for the garment's own maps.
6. **Sewn details.** Hems, placket, V binding and collar are separate strips built on the draped surface (by
   pattern coordinates, or along an open edge), a fraction of a millimetre proud, with a stitching map that tiles
   along the seam (`cloth_trim_*`, four bands: hem, placket, edge, wide hem). Buttons are small lathed meshes.
7. **Maps.** Print and weaves are painted (`cloth_paint.py`). Per garment: a normal map with side seams, panel
   edges, pressed creases and the small wrinkles cloth keeps; and a packed map with occlusion (taken in the
   drape pose against body and garments), wear and a thread channel.

## Runtime

`makeClothMaterial()` is a `MeshPhysicalMaterial` (sheen) with: the weave laid over the first UV set in true
size as a normal perturbation and a thread-scale darkening of the colour (faded out with distance before it can
shimmer), wear and sewing thread from the packed map. Own textures per material: at most 4.

The clothes file carries two numbers for the rest of the character:

- `cover`: the openings of the outfit. `heroClothes.ts` drops every body triangle whose three vertices are
  covered (2.2 cm inside every opening), so nothing can poke through. `covered_faces(b, v, name)` in
  `build_clothes.py` gives the same answer on the base mesh's faces for dropping them at build time; when the
  body file no longer has them the runtime step finds nothing to do.
- `lift`: the sandal sole (20 mm). `heroClothes.ts` raises her root by it so the soles meet the ground.

## Numbers

| | hero (lod0) | near (lod1) |
| --- | --- | --- |
| blouse | 130,064 tris | 32,516 |
| slacks | 32,592 | 8,072 |
| hems, placket, collar, binding | 11,230 | 11,230 |
| buttons (5) | 1,700 | 1,700 |
| sandals | 11,792 | 11,792 |
| total | 187,378 | 65,310 |
| file | 8.1 MB | 2.9 MB |
| textures on the GPU | about 120 MB | about 31 MB |

## For the rest of the cast

A new garment is a new outline (the cut lines), a new ease profile and a new print palette; the solve, the
unwrap, the trims and the maps are shared. `characters/<name>.py` may set `BLOUSE_PRINT` (a palette for
`floral_print`). A shirt for the uncle is the same blouse with less ease, a longer sleeve and a taller collar;
shorts are the slacks cut at the knee; a skirt can start from the `helper-skirt` group.

## Known shortfalls

See the sheet's list. The drape is still solved once and skinned. At run time (third pass) the free ends swing
on springs and the slacks crease at knee and hip by pose (`clothMotion` in `heroClothes.ts`), and the hands are
kept out of the trouser cloth (`handsClear`); the body of the blouse does not re-drape, sleeves do not crease at
the shoulder, and cloth does not collide with the bag. The trouser hem strip had about 280 vertices placed by a
wrong pattern lookup at the inseam (teeth at the ankle when the foot flexed): they are now brought back onto
the cloth at build time, and the strip takes its weights from the cloth.
