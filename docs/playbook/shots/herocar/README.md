# Hero taxi built in Blender: sheets (2026-12-09)

Method: `docs/pipeline/BLENDER_VEHICLES.md`. Code: `tools/vehicles/blender/`. Game: `?heroTaxi=1`
(`src/game/vehicles/hero/gltfTaxi.ts`; the earlier code-built car is `?heroTaxi=ts`). Sources: `SOURCES.md`.

| Sheet | What | Score | Gap to 10 |
|---|---|---|---|
| `herocar_photo_pairs.jpg` | Cycles render through both solved photo cameras, composited on the same photographs, beside them | 3.5 | 6.5 |
| `herocar_studio.jpg` | six angles in a street HDRI | 4 | 6 |
| `herocar_closeups.jpg` | headlamp, tail lamp, door shut line, wheel, mirror, grille | 3 | 7 |
| `herocar_reference.jpg` | Cycles reference, 256 samples (the ceiling of this model) | 4 | 6 |
| `herocar_game.jpg` | the parked taxi in the game street (software WebGL, functional only; paint mottled, see sheet) | 2.5 | 7.5 |

Honest overall: about 3.5 / 10, no better than the code-built car's 4 / 10 yet. What improved: taut, calm
panels from a fitted sparse cage (no more lumpy, kinked highlights), real 1 mm shut lines with sheet thickness
instead of thick black bands, flush glass in a channel with a dark cabin and frit, a proper wheel and tyre,
plates and livery as vinyl. What got no better or worse: the lamps (dark and boxy), crumpled borders where three
outlines meet at the headlamp and tail lamp, soft bonnet creases, grey glass from a low-resolution, non-Singapore
HDRI. Worst first lists are on each sheet.

## Levels of detail (public/models/hero, meshopt + KTX2)

| Level | Shown | Triangles | Draw calls | File | GPU textures (transcoded, with mips) |
|---|---|---|---|---|---|
| lod0 | the one taxi nearest the camera, within 9 m | 135,509 | 38 | 10.3 MB | 16.6 MB (normal 3072, occlusion 2048, livery 2048 x 1024, peel 512, plate, sign) |
| lod1 | to 30 m | 35,264 | 38 | 4.9 MB | 6.9 MB (normal 2048, the rest capped at 1024) |
| lod2 | beyond | 10,001 | 38 | 1.6 MB | 2.0 MB (normal 1024, the rest capped at 512) |

High-poly source (not shipped): 3.53 M triangles in 84 objects. The hero level is 135 k triangles against the
150 k aimed for: the panel shells' inward faces were dropped from the game mesh after decimation. In the game
(`window.__heroTaxi.stats()`, software WebGL) the levels report 2.98 / 0.84 / 0.25 MB of geometry and 20.5 / 7.8 /
2.0 MB of textures (the in-game count takes every transcoded texture at 1 byte per texel).
