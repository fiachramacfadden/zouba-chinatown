# Vehicles built in Blender, by code

How the hero taxi (Toyota Prius XW50, ComfortDelGro livery) is now built, written so buses, lorries and
motorbikes can follow the same steps. Everything is driven by scripts; no `.blend` file is kept or committed
(the build writes one to a scratch folder for the render and bake steps). Code: `tools/vehicles/blender/`.
Game loader: `src/game/vehicles/hero/gltfTaxi.ts`. Sheets: `docs/playbook/shots/herocar/`.

Owner decision this follows (DISTRICT_PLAYBOOK.md, 2026-12-09): no capture; code-built, but in a proper
modelling toolchain, with production rendering technique.

## Toolchain

| Tool | Version | Use | Licence |
|---|---|---|---|
| Blender, as the official `bpy` module from PyPI | 4.5.17 LTS | modelling (subdivision surfaces, bmesh), Cycles CPU renders, normal and occlusion bakes, glTF export | GPL; what it produces is ours |
| Python 3.11 venv, numpy, scipy, Pillow | | cage fitting (sparse least squares), raster look-ups, textures drawn in code, sheets | BSD / MIT-CMU |
| glTF Transform 4, meshoptimizer, ktx2-encoder 0.6 (Basis Universal), sharp | | meshopt geometry, KTX2 textures, texture caps per level | MIT / Apache-2.0 |

Install (no GPU needed; the build machine had none):

```
python3.11 -m venv /opt/bl/venv && /opt/bl/venv/bin/pip install bpy==4.5.17 numpy scipy pillow
mkdir -p /opt/kt && cd /opt/kt && npm init -y && npm i ktx2-encoder@0.6.0 @gltf-transform/core@4 \
  @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp
```

The official Linux tarball (download.blender.org) was blocked by the build machine's network policy; the `bpy`
wheel is the same Blender build packaged as a Python module by the Blender Foundation, and runs headless.

## The steps (Prius)

```
W=<scratch>
npx tsx tools/vehicles/blender/export_chart.ts $W                       # 1. measured net -> cage.json, chart.bin (6 min)
LEVEL=4 /opt/bl/venv/bin/python tools/vehicles/blender/prius/build.py -- $W $W/hi.blend      # 2-5 (2 min)
/opt/bl/venv/bin/python tools/vehicles/blender/prius/zebra.py -- $W $W/zebra.png           # surface check
tools/vehicles/blender/prius/renders.sh $W/hi.blend <refs-lookonly checkout> <hdri.exr> $W/rend   # 6. sheets' renders
/opt/bl/venv/bin/python tools/vehicles/blender/prius/bake.py -- $W/hi.blend $W/exp 4096     # 7. levels + bakes (3 min)
cp tools/vehicles/blender/compress.mjs /opt/kt/ && node /opt/kt/compress.mjs $W/exp public/models/hero   # 8.
```

### 1. Measurements in, as a chart (`export_chart.ts`)

The measuring work stays where it was (`HERO_METHOD.md` §1: cameras solved on dated photographs from the rims
and plates, 152 measured points, the curve network in `skin.ts`). `export_chart.ts` hands Blender two things:

- `cage.json`: the network's fine control net without the crease bundles, and the crease sharpness of every
  feature line (shoulder, bonnet creases, belt, bumper edges ...).
- `chart.bin`: a raster over the skin's chart (key row I x feature column J, 2600 x 720 samples, about 2 mm):
  per sample the skin point, the panel it belongs to and the metric distance inside that panel's outline. The
  outlines are exactly those of `panels.ts` (bonnet, lamps, glass, door cuts in side view, fuel flap ...).

### 2. A sparse cage fitted to the measurements (`fit.py`)

Interpolating the measured nodes densely (the game skin's method) prints their 12-50 mm measurement noise as
ripples: that is the lumpy, kinked highlight of the earlier car. A production surface comes from a sparse cage:
one cage line on every key row and feature column and one between each pair (65 x 23 per half), creased with
Blender edge creases on the measured creases. Subdivision is linear in the cage, so the limit surface is
`S @ cage`; `S` is found by pushing basis vectors through the Subdivision Surface modifier (cage vertices
coloured so their supports do not overlap, a second pass labels them). The cage is then solved by sparse least
squares: limit points onto their closest measured skin points (re-found four times, so the surface may slide
along itself), plus a bending term on the cage. Prius: bending weight 100 (the data term's diagonal is ~30),
limit surface 3.8 mm rms, 24 mm worst from the measured skin, i.e. inside the measurement error.

Lessons: build the cage as one explicit symmetric mesh (a Mirror modifier merges by distance, so the topology,
and with it `S`, changes with the positions); judge with `zebra.py` (light rings, mirror paint, four angles).

### 3. Panels cut with real shut lines (`body.py`)

The fitted cage is subdivided (level 4: 0.9 M faces, UVs left linear so every face knows its exact chart
position). Each face takes the panel at its chart position (read straight off the raster: outlines that are
cage lines, like the bonnet's front edge on key row F7, come out exact); small islands join their surroundings;
the mesh is split along panel borders. Every border vertex is slid along the surface onto the iso-line
`half gap + 0.2 mm` of its own outline (Newton steps on the raster's distance, linearised over its neighbours),
with the border loop smoothed between steps. Then every panel gets its 1.2 mm sheet thickness (Solidify with
rims): a shut line is a 1.0 mm gap between two panel edges with depth behind it; glass sits in a 2.8 mm channel,
lenses 1.6 mm. A dark inner shell 12 mm behind every opaque panel closes the gaps to the light. The cut follows
the measured line, not the mesh.

Lessons: an extruded rolled hem on 40 k border vertices folded where three panels meet, and a nearest-point
panel look-up flips across sharp creases; both were replaced as above.

### 4. Parts (`parts.py`)

Lamp housings are the lens region pushed back along its normals and walled to the lens edge (chrome back for the
headlamp and fog pods, dark red behind the red lens); projectors and the dark blade are placed from the lens
outline. The lower grille is the intake region pushed back with five slats left standing (a corrugation
along height); the upper slot is recessed. Wheels are revolved profiles (195/65R15 tyre with four grooves and
a bulged sidewall; 15-inch rim; a dished five-double-spoke face with real windows; disc, caliper, cap) on the
published track and wheelbase. Mirrors, handles, plates, emblems, the roof sign, a dark cabin (seats,
headrests, dash, inner shell with headliner) follow. Livery: vinyl laid on the panels it covers, lifted
0.4 mm with its edges a further 0.15 mm proud, UVs from the side or rear view into an atlas drawn in code.

### 5. Materials (`look.py`)

Paint: Principled base (ComfortDelGro blue), metallic flake (Voronoi-tilted base normal), clear coat with orange
peel (noise in the coat normal), road film rising from the sills. Glass: a thin sheet (tinted transmission
mixed with a mirror by Fresnel), privacy tint behind the B-pillar, black frit band on the windscreen and
backlight. Lenses: clear or red thin glass over their housings.

### 6. Renders for the sheets (`render.py`, `renders.sh`)

Cycles on the CPU. Through a solved photo camera the film is transparent, the ground is a shadow catcher, and
the photograph itself is projected from its camera onto a proxy of its street (ground plus a 15 m dome) that
only reflection and bounce rays see: the car reflects the real street it is composited into. What the camera
did not see falls through to the HDRI. The composite goes onto the photograph beside the untouched photograph.

### 7. Levels of detail and bakes (`bake.py`)

| Level | Body skin | Everything else | Normal map | Occlusion |
|---|---|---|---|---|
| lod0 (hero, the one car near the camera) | 118 k triangles | 70 k, decimated in proportion | 4096 baked, shipped 3072 | 2048, baked on lod0 |
| lod1 (to 30 m) | 30 k | 18 k | 2048 | lod0's, capped at 1024 |
| lod2 (beyond) | 6 k | 3.5 k | 1024 | capped at 512 |

The body skin of each level is the high-poly cut skin decimated (symmetric, triangle collapse), less the panel
shells' inward faces, laid out on the skin's own chart UVs (carried from the cage through the subdivision: one
continuous island per half; Smart UV Project shattered the cut skin into thousands of islands at its panel rims
and the game showed the seams as marbling), and baked from the high-poly skin (tangent-space normal,
selected-to-active, 4 mm cage):
the shut lines, panel edges and crease radii live in the normal map. Road film is vertex colour (glTF COLOR_0).
Orange peel is a 512 px tiling clear-coat normal map (Cycles; off in the game for now, see §8). Export materials are plain Principled (glTF: clearcoat,
alpha-blended glass, emissive sign). Each level is one GLB: node `body` and four wheel nodes whose origins are
the wheel centres.

### 8. Compression (`compress.mjs`)

dedup, prune, weld, reorder, quantise, then KTX2 (UASTC for normal maps, ETC1S q160 for the rest, with mips)
and meshopt. Two traps: the Basis encoder marks textures sRGB by default, so normal and occlusion maps must be
encoded with `isInputSRGB: false, isSetKTX2SRGBTransferFunc: false` (else the game decodes them as colour and
bends every normal); and it refuses images over ~12.6 Mpix, so the hero level's 4096 normal map is shipped at
3072. Blender's glTF exporter also drops a Mapping node's tiling, so the orange-peel clear-coat map would span
the whole car on the chart UVs and print as marbling: the game leaves it off (`gltfTaxi.ts`; next step: give
the skin a second, tiled UV set for it). Blender's `.001` name suffixes are stripped from nodes. The game loads them with GLTFLoader + MeshoptDecoder + KTX2Loader (transcoder in
`public/libs/basis/`, copied from three).

## For the next vehicle (bus, lorry, motorbike)

1. Measure as in `HERO_METHOD.md` §1 and write the curve network (rows across, columns along, every named line
   a row or column, creases marked). A bus is mostly flat panels: fewer rows, more creases, and windows as
   outlines in side view.
2. Copy `export_chart.ts` and change the outline list (`REGIONS`) to the vehicle's panels, glass and lamps.
3. Copy `prius/`: `build.py` (part list), `parts.py` (lamps, wheels: a bus has 22.5-inch steel wheels and
   twin rears; a motorbike's tank and fairings are separate cages, each fitted the same way), `look.py` (paint).
4. Check `zebra.py` before cutting; raise or lower the bending weight until the rings are calm but the fit stays
   inside the measurement error.
5. Render through the solved photo cameras, write the sheet with a score and the still-differs list, then bake,
   compress and load behind a switch.

Budgets used here: hero 135 k triangles (150 k aimed for) / 38 draw calls; mid 35 k; far 10 k. A bus may take more triangles at
lod0 (it is long) but must keep the far level near 10 k.

## Known limits of this first pass

See the still-differs lists on the sheets. In short: the cage is fitted to a network measured from two
photographs, so the nose and tail corners are still only as good as those measurements; the doors are part of
the one body mesh (they do not open in the game yet); the far level still draws 38 primitives; flake is in the
Cycles material only.
