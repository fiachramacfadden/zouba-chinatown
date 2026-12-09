# Baked pilot: Pagoda St built in Blender by code, path-traced lighting baked, shown in three.js

What it is, how it compares and what it costs: `docs/playbook/shots/bakedpilot/` and (if adopted)
`docs/pipeline/BAKED.md`. This file is how to run it.

## Setup (once per machine; nothing here is committed)

```sh
python3.11 -m venv /opt/bvenv && /opt/bvenv/bin/pip install bpy==4.5.17 numpy pillow   # Blender 4.5 LTS as a module
curl -LO https://github.com/KhronosGroup/KTX-Software/releases/download/v4.3.2/KTX-Software-4.3.2-Linux-x86_64.tar.bz2
tar xjf KTX-Software-4.3.2-Linux-x86_64.tar.bz2 && export PATH=$PWD/KTX-Software-4.3.2-Linux-x86_64/bin:$PATH
(cd tools/bakedpilot && npm install)                                                      # glTF-Transform, meshoptimizer
```

No GPU is needed: Cycles runs on the CPU.

## Run

```sh
npx tsx tools/bakedpilot/export_sky.ts /opt/bp                    # the game's day sky + sun, as the game lights
B=/opt/bvenv/bin/python
$B tools/bakedpilot/blender/build_scene.py --out /opt/bp/scene.blend   # geometry, materials, sun, sky; writes public/models/bakedpilot/pilot.json
$B tools/bakedpilot/blender/bake.py --blend /opt/bp/scene.blend --out /opt/bp/bake \
   --res 4096,4096,2048 --lmres 2048,2048,1024 --samples 192 --vsamples 48
$B tools/bakedpilot/blender/export.py --blend /opt/bp/bake/baked.blend --out /opt/bp/raw.glb
PILOT_UNPREMULTIPLIED=1 node tools/bakedpilot/pack.mjs /opt/bp/bake /opt/bp/raw.glb public/models/bakedpilot
                                                                  # (the flag repairs lightmaps from the first bake.py only)
$B tools/bakedpilot/blender/render_view.py --blend /opt/bp/scene.blend --views tools/bakedpilot/views.bakedpilot.json \
   --out /opt/bp/ref --samples 256                                 # Cycles reference of the sheet views
```

Then the game with `?bakedPilot=1` (or `localStorage['zb.bakedPilot'] = '1'`). `?bakedPilotDebug=diffuse|direct|specular`
shows one shading term of the pilot. To tell a bake fault from a packing or game fault, render each baked map
through the exported UVs in Blender (import the GLB after stripping meshopt and KTX2 with glTF-Transform).

| File | What it does |
|---|---|
| `plots.json` | The ten URA plots of the stretch in the street frame (t along the OSM centre line of Pagoda St from A, s to its north side) |
| `blender/geo.py` | Geometry sink: chamfered boxes, swept mouldings, lathe, tubes, louvre blades; per-vertex paint, unit-frame position (for weathering) and age |
| `blender/shophouse.py` | One Late-style unit from a record: walkway (piers, beam, joisted ceiling, quarry tiles, granite step), shop with stock and tube lights, arched first storey with fanlights, balustrades, panelled pilasters and capitals, measured entablature (dentils, modillions, corona), second storey with hoods and fluted pilasters, top cornice, fascia, pan-and-cover clay roof, gutter and downpipe, party walls |
| `blender/units.py` | The ten records (paints, open shutters, age) |
| `blender/materials.py` | Cycles materials: scanned CC0 sets x paint, plus procedural grime, chipped edges, rain streaks, soot, splash-back, algae, paver stains |
| `blender/build_scene.py` | Builds the stretch, the paving, drain gratings, covers and kiosk stand-ins (bake occluders), the sun and the sky |
| `blender/atlas.py` | Unique-UV atlas at one texel density; splits off small parts (vertex-lit) |
| `blender/bake.py` | Bakes colour, ORM, normal, sky and sun lightmaps, AO and bent normals; OpenImageDenoise; vertex light for small parts |
| `blender/export.py` | glTF export (geometry and attributes) |
| `pack.mjs` | Levels of detail (meshopt simplifier), KTX2 (UASTC + Zstandard), meshopt compression, quantization |
| `lightmap8.py` | Lightmap PNG to straight 8-bit for toktx; repairs the first bake's alpha-divided maps and sun-bounce fireflies |
| `blender/render_view.py` | Cycles render of the game's cameras (reference, and a backface check: `--debug backface`) |
| `export_sky.ts` | The game's processed day sky and sun direction for the Cycles world |
| `views.mjs`, `views.bakedpilot.json`, `views.before.json` | Game captures (copy of `tools/shots/views.mjs` with `ZB_QUERY`, `--no-sandbox`, memory numbers) |
| `sheet.py`, `sheets.json` | The comparison sheets |
| `SOURCES.md`, `fetch_sources.sh` | Every source and licence; fetch of the 2K originals |
