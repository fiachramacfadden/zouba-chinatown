# Baked pilot: Pagoda St built in Blender by code, lit by path-traced bakes, shown in the game

State as of 2026-12-09, branch `am-bakedpilot` (cut from `origin/am-integrate4`). Switch: `?bakedPilot=1`
(or `localStorage['zb.bakedPilot'] = '1'`). How to re-run: `tools/bakedpilot/README.md`. Every source and
licence: `tools/bakedpilot/SOURCES.md`.

## What was built

- **One stretch of Pagoda St**, the ten URA plots between t = 77 and 110.6 m along the street's OSM centre
  line (both rows: four units on the north side, six on the south), with the paving from t = 74 to 113 m.
  Built entirely by Python in Blender 4.5 LTS (`bpy`, headless, CPU): no capture, no photogrammetry.
- **Units** from the measured 71 Pagoda St record (am-heroshophouse) scaled to each plot's frontage:
  five-foot way (piers with plinths and caps, beam, joisted ceiling, quarry tiles, granite step), shop with
  folding doors, shelves and tube lights, arched first storey (fanlights with ring and spokes, archivolts,
  keystones, turned balusters, louvred and panelled leaves hinged open or shut per unit, glazed inner
  doors), panelled pilasters with capitals, the measured entablature (architrave, 0.101 m dentils,
  0.25 m modillions, corona, cymatium), second storey with hoods, sills and fluted pilasters, top cornice,
  fascia, pan-and-cover clay roof, gutter and downpipe, party walls with coping. Every box edge is
  chamfered (no razor edges); weighted normals; mouldings are swept profiles with real depth.
- **Street**: grey concrete herringbone (the same CC0 scan as the game), drain gratings along each step,
  two covers. The kiosks are the game's own kiosk object (am-objects), placed by the pilot in front of
  its walkways; their volumes are in the bake as occluders, so their shade is on the paving and walls.
- **Materials**: CC0 scans (Poly Haven, ambientCG; the repo's 1K copies) x per-unit paint, plus
  procedural corner dirt, chipped arrises, rain streaks under every ledge, soot bands, splash-back and
  algae, paver stains and gum, baked into one texture set per row (colour, ORM, normal).
- **Light**: Cycles path tracing (CPU), OpenImageDenoise. Per row: a sky lightmap (the game's own day sky,
  processed exactly as the game lights with it, with its bounces), a sun-bounce lightmap, the direct sun
  at the game's 12:30 position (soft, path-traced contact shadows), AO and bent normals. Small parts
  (louvre blades, balusters, dentils, stock: 350 k triangles) carry the same terms per vertex.
- **In the game** (`src/game/bakedPilot.ts`): glTF 2.0 with KTX2 (UASTC) surface textures and meshopt
  compression, two levels of detail, its own shading: irradiance only from the bakes (sky x the scene's
  environment intensity, sun terms x the sun's intensity); at the baked sun position the baked direct sun
  replaces the shadow-mapped diffuse, at any other sun position the dynamic directional light takes over,
  so the clock still works; specular from the scene's environment and the dynamic sun, occluded by the
  baked AO. The procedural fronts, the plain-building layer and the game's kiosks are left out of the
  stretch; collision comes from the pilot's plots and piers.

## Sheets (`bp*.jpg` here)

Each sheet: the game before (am-integrate4, frozen build), the game after (`?bakedPilot=1`, frozen
build), and the Cycles reference render of the same camera (the ceiling the bake should approach), with
score, gap to 10 and the still-differs list. The dated photograph is look-only: the committed sheets do not
carry it; `ZB_REFS=<refs-lookonly checkout> python3 tools/bakedpilot/sheet.py ...` writes the versions
with the photograph beside each view to `out/bakedpilot_with_photo/` (not committed).

| View | Camera | Before | After | Gap to 10 |
|---|---|---|---|---|
| `bp1_pagoda_midday_east` | street, eye 1.65 m, looking east along the stretch | 3 | 3.5 | 6.5 |
| `bp2_fivefootway` | south walkway, eye 1.5 m | 2 | 2 | 8 |
| `bp3_facade_6m` | 6 m from a south front, eye 1.65 m, looking up | 2.5 | 3 | 7 |
| `bp4_facade_h6` | south row from 6 m up across the street | 2 | 4 | 6 |

Cameras: `tools/bakedpilot/views.bakedpilot.json` (after) and `views.before.json` (before: the walkway
and 6 m cameras are set from the game's own south front, which stands 2.3 m nearer the centre line than
the URA plot line the pilot is built on; a top-down shot of the before build confirmed it).

## Numbers

| | |
|---|---|
| Bake | 8,571 s (2 h 23 min) wall clock on 4 CPU cores, Cycles CPU, while sharing the machine with game captures. Per row about 1 h (sky lightmap 2048 px at 192 samples: 21 and 27 min; sun bounce 96 samples: 11 and 14 min; direct sun 48: 5 and 6 min; AO and bent normal 24: 2 to 4 min each; colour, roughness and normal at 4096 px: 3 to 5 min each); ground 12 min; vertex light for the small parts 12 min. Denoising: 3 to 5 s per lightmap. |
| Texel size | lightmaps: north row 3.6 cm, south row 4.3 cm, ground 3.0 cm (2048, 2048, 1024 px); colour, ORM and normal at twice that resolution in the bake (4096 px colour shipped, 2048 px ORM and normal) |
| Files | 49 MB in `public/models/bakedpilot/`: `pagoda_pilot.glb` 41.7 MB (surface textures 28 MB as KTX2 UASTC + Zstandard, geometry the rest, meshopt + quantized), lightmaps and bent normals 9.6 MB (KTX2 UASTC + Zstandard), `pilot.json` 4 kB |
| Triangles | 515 k at full detail (big surfaces 165 k, small parts 350 k); 70 k at the second level (beyond 50 m from the middle of the stretch; small parts dropped beyond 90 m). The meshopt simplifier is pinned by the atlas seams: a third level got no further than the second and was dropped |
| Draw calls | 9 for the whole stretch at full detail (per row: surfaces, glass, tube lights, small parts; ground) plus the same again for the sun's shadow map. View 1: 992 before, 1,047 after |
| Memory (medium tier, Chrome, in-page estimate by `tools/perf/memprof.mjs`) | before: textures 1,842 MB GPU, geometry 432 MB, render targets 110 MB, JS heap 800 MB. With the pilot: textures +88 MB, geometry +29 MB, heap +119 MB (the KTX2 data is kept on the page after upload: releasing it is an easy saving). |
| Budgets | low 1.2 GB, medium 2.5 GB, high 4 GB (page + GPU). The build was already over the medium budget before the pilot (about 3.2 GB on this measure); the pilot adds about 0.24 GB for 34 m of street. At this density the whole Chinatown core (about 3 km of frontage) would need roughly 21 GB: the method does not scale as it stands (see below). |
| Load | 225 s to transcode and place in the software renderer used for the captures (no GPU here); not measured on a GPU |

Measured with SwiftShader (no GPU on the cloud machine); frame times were not measured.

## Verdict

The pipeline works end to end, entirely by code: Blender scene from data and measurements, path-traced
bakes, glTF/KTX2/meshopt, loaded behind a switch with the clock still working. Where the pilot is the
subject of the frame (view 4) it is clearly better than the procedural fronts it replaces: the right
typology with real depth, soft sky light, contact shade in every recess. In the whole-frame views the gain
is half a point: the frame is dominated by what the pilot does not touch (empty street, real-time
kiosks, no signage or clutter on the new fronts) and the baked surfaces still read as a clean model at
street distance. It does **not** yet clearly beat the current frames, so `docs/pipeline/BAKED.md` is not
written; `tools/bakedpilot/README.md` documents how to run it.

What would have to change before it is used for more streets:

1. **Content first**: signs, floodlights, cables, AC units, lanterns, shop interiors with real stock
   (the pilot's shops are shelves of coloured boxes: a stand-in at arm's length, a regression against the
   game's shop rooms that must be fixed before any wider use) and people. Lighting cannot carry a frame
   that is empty.
2. **Cost per metre**: 1.4 MB of files and about 7 MB of memory per metre of street, 4 min of CPU bake per
   metre. Needed: shared trim sheets and tiling detail instead of unique colour for every surface, unique
   lightmaps only at 4 to 8 cm, instanced repeated parts (leaves, balusters, capitals) lit by probes, a real
   far level (the meshopt simplifier is pinned by the atlas seams and only reached 2.3x), GPU baking.
3. **Weathering** is too faint at street distance and too regular up close: drive it from a few dated
   photographs per unit, not one procedural recipe.
4. **Sky**: the game's HDRI is not a Singapore sky; a measured local sky would change every bake.
5. **Bake hygiene (found and repaired in this pilot)**: the first game frames showed bright blocky patches on
   shaded walls. Two causes, both in the bake output, not in the game: Blender's PNG writer divides RGB
   by alpha, so the sun-bounce map (alpha = direct sun) and the bent normals (alpha = occlusion) were
   stored as RGB / alpha; and at 96 samples single bright bounce paths off the sunlit street were grown
   into saturated blobs by the denoiser. `tools/bakedpilot/lightmap8.py` repairs the committed bake
   (multiplies back by alpha, caps sun bounce at a physical 2 units, replaces outliers by their
   neighbourhood mean); `bake.py` now writes straight PNGs with Pillow. Next bake: 256+ samples or a lower
   indirect clamp for the sun bounce, and no repair step. Found by rendering each baked channel through
   the exported UVs in Blender (the method is worth keeping: it separates bake, packing and game faults).

## Still differs (whole stretch, worst first)

1. People: none in the pilot's frames; the street in the dated photographs is crowded.
2. The fronts carry no signage, blade signs, floodlights, cables, AC units, lanterns or plants.
3. Shop interiors are shelves of plain coloured boxes (stand-in).
4. Paint too clean and even; weathering faint at street distance; paints chosen from the street's palette,
   not matched to each house number.
5. Kiosks are the game's real-time objects, not baked, and every kiosk is the same shop.
6. Capitals, consoles and keystones are simplified masses; glass is flat black; rooms behind windows are
   dark boxes.
7. Light from the game's (non-Singapore) sky; no camera character (lens, grain, motion).
8. Outside the stretch everything is the integrate4 game, untouched.
