# Baked pilot: sources

State as of 2026-12-09. Everything the pilot is built from, with licence. Nothing here is a photograph of
the place: the geometry is written in code (`blender/*.py`) from measurements, and the photographs are
look-only references.

## Software

| What | Version | Licence | Where from |
|---|---|---|---|
| Blender as a Python module (`bpy`), Cycles, OpenImageDenoise | 4.5.17 LTS | GPL-3.0-or-later (outputs are ours) | PyPI `bpy==4.5.17` (official Blender Foundation build), installed with Python 3.11 |
| KTX-Software (`toktx`) | 4.3.2 | Apache-2.0 | https://github.com/KhronosGroup/KTX-Software/releases/tag/v4.3.2 |
| glTF-Transform (`@gltf-transform/core`, `/extensions`, `/functions`) | 4.5.1 | MIT | npm |
| meshoptimizer (simplifier, encoder) | 1.3.0 | MIT | npm |
| Basis Universal transcoder (`public/basis/`) | as shipped with three r172 | Apache-2.0 | `node_modules/three/examples/jsm/libs/basis/` |

## Scanned materials (all CC0 1.0)

The pilot uses the 1K copies already in the repository (`public/textures/pbr/`, logged in `CREDITS.md`).
Poly Haven and ambientCG could not be reached from the cloud machine that ran the pilot (the network
policy answered 403), so no new sets were downloaded. `fetch_sources.sh` fetches the 2K originals for a
sharper re-bake where those hosts are reachable (not run here).

| Used for | File in repo | Original | Licence |
|---|---|---|---|
| Plaster walls (luminance modulates the paint) | `facade_plaster_diff.jpg`, `_nor_gl.jpg` | Poly Haven `painted_plaster_wall`, https://polyhaven.com/a/painted_plaster_wall | CC0 |
| Mouldings, pilasters, capitals | `civ_render_diff.jpg`, `_nor.jpg` | ambientCG `PaintedPlaster017`, https://ambientcg.com/view?id=PaintedPlaster017 | CC0 |
| Painted timber (shutters, frames, joists), bare wood under chipped paint | `tpl_timber_diff.jpg`, `_nor.jpg` | ambientCG `Wood066`, https://ambientcg.com/view?id=Wood066 | CC0 |
| Clay roof tiles | `clay_roof_diff.jpg`, `_nor_gl.jpg` | Poly Haven `clay_roof_tiles_02`, https://polyhaven.com/a/clay_roof_tiles_02 | CC0 |
| Walkway quarry tiles (grain under the procedural tile pattern) | `tpl_terracotta_diff.jpg` | ambientCG `GlazedTerracotta001`, https://ambientcg.com/view?id=GlazedTerracotta001 | CC0 |
| Granite step and kerb | `tpl_granite_diff.jpg`, `_nor.jpg` | ambientCG `Granite005A`, https://ambientcg.com/view?id=Granite005A | CC0 |
| Street pavers (grey concrete herringbone, Pagoda St) | `pave_atlas_diff.jpg`, `pave_atlas_nr.jpg` (grey half) | ambientCG `PavingStones110`, https://ambientcg.com/view?id=PavingStones110 | CC0 |
| Sky light (path traced into the lightmaps) | `public/textures/env_kloofendal_48d_1k.hdr`, processed exactly as the game lights with it (`processDayHdr` in `src/game/renderPipeline.ts`, exported by `export_sky.ts`) | Poly Haven `kloofendal_48d_partly_cloudy_puresky` (Greg Zaal, Jarod Guest), https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky | CC0 |

The HDRI is a South African partly cloudy sky, not a Singapore one: Poly Haven has no Singapore sky. It is
the sky the game already lights with, so the pilot matches its neighbours; a measured Singapore sky is on
the still-differs list.

Procedural (no source file): grime in corners (ambient occlusion), chipped paint on arrises (inside
occlusion), rain streaks under each ledge, soot bands, splash-back and algae at the foot of walls, paver
stains and chewing gum, drain gratings, quarry-tile layout. All in `blender/materials.py`.

## Measurements and data

| What | Source | Licence |
|---|---|---|
| Plot fronts and party lines of the ten units | `public/data/open/conserved_buildings.json` (URA Master Plan 2025 conserved buildings, data.gov.sg, fetched 2026-12-06), extracted to `plots.json` | Singapore Open Data Licence v1.0 |
| Street centre line (the frame) | OSM via `public/data/chinatown_real.json` (as `streetscape.ts`) | ODbL 1.0 |
| Elevation of a Late-style unit (storey heights, bays, openings, pilasters, entablature bands, leaf layout, paints) | 71 Pagoda St record, branch `am-heroshophouse`: `src/game/facades/hero/units/pagoda71.ts`, `docs/facades/HERO_MEASUREMENTS.md` (measured from Commons "Singapore (SG), China Town, Pagoda Street -- 2019 -- 4505.jpg", Dietmar Rabich, 2019-11-04, CC BY-SA 4.0, look-only) | ours |
| Kiosk size and pitch (4.4 m with deck, 2.4 m deep, 0.9 m apron, every 4.5 m) | branch `am-objects`, `docs/objects/notes/kiosk.md` | ours |
| Game sun (2026-12-08 12:30 SGT), sun intensity 3.6, sun colour, sky processing | `src/game/renderPipeline.ts`, `src/game/GameEngine.ts` on am-integrate4 | ours |

## Reference photographs (look-only, `origin/refs-lookonly`, never committed)

| File (set7/street/) | Date | Licence, author | Used for |
|---|---|---|---|
| `Pagoda_Street,_Singapore,_2025_(01).jpg` | 2025-02-24 11:23 | CC BY-SA 4.0, Bahnfrend | street view east: kiosk rows, paving, facade palette |
| `Pagoda_Street,_Singapore,_2025_(02).jpg`, `(03).jpg` | 2025-02-24 11:46, 11:47 | CC BY-SA 4.0, Bahnfrend | palette (salmon, cream, red), shutters, kiosks |
| `Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4505.jpg` | 2019-11-04 | CC BY-SA 4.0, Dietmar Rabich | facade at about 6 m (the measured 71 Pagoda St) |
| `Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4507.jpg`, `4504`, `4515` | 2019-11-04 | CC BY-SA 4.0, Dietmar Rabich | palette (green shutters, ochre, turquoise), street mix |
| `Five_foot_way_in_Chinatown,_Singapore_-_20121017.jpg` | 2012-10-17 | CC BY 2.0 | the five-foot way view (old: to re-check against a newer photograph) |
