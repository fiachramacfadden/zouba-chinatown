# 5. Ground furniture: bollards, tactile paving, kerbs, gully grating, access cover

Code: `src/game/objects/groundKit.ts` (geometry, builders) and `src/game/objects/kitGround.ts`
(new kit helpers: `extrudeX`, `capX`, `planarXZ`, `flatTop`, `stadiumBar`).
Surfaces: `tools/workshop/bake/recipes/ground.ts` -> `public/textures/objects/ground_{a,n,o}.webp`.
Workshop: `tools/workshop/objects/ground.json`, `tools/workshop/entries/ground.ts`.
Sheet: `docs/objects/shots/ground.jpg` (side by side with the photographs:
`ZB_REFS=<refs checkout> python3 tools/workshop/sheet.py ground` -> `out/workshop/ground/sheet-with-refs.jpg`, not committed).

## Photographs used (look-only, Wikimedia Commons; nothing from them is in the repo)

| Page | Date | Licence, author | What it shows |
| --- | --- | --- | --- |
| https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(03).jpg | 2025-02-24 | CC BY-SA 4.0, Bahnfrend | bottom right: a cast access cover of ribbed square panels in a concrete surround, set in herringbone clay pavers |
| https://commons.wikimedia.org/wiki/File:Pagoda_Street_entrance,_Chinatown_MRT_Station,_2025_(02).jpg | 2025-02-24 | CC BY-SA 4.0, Bahnfrend | paver-filled recessed covers with steel edge frames, a slot grating by the walkway, a small marker plate (looked at, not built) |
| https://commons.wikimedia.org/wiki/File:(SGP-Singapore)_SBS_Transit_SG6338A_974_2024-08-09.jpg | 2024-08-09 | CC BY 4.0, S5A-0 | bottom right: black and white painted kerb units, two bar gratings in the concrete channel, the kerb's side opening behind one, double yellow lines |
| https://commons.wikimedia.org/wiki/File:(SGP-Singapore)_SBS_Transit_SG6351K_974_2024-08-03.jpg | 2024-08-02 | "Attribution" (as stated on the file page) | bottom right: a galvanised bollard with a yellow sheet carrying a black chevron, at a bus bay |
| https://commons.wikimedia.org/wiki/File:SBS_Transit_Mercedes-Benz_Citaro_(SBS6033S)_on_Service_120.jpg | 2018-03-09 | CC BY 2.0, Jeriel Lim | bottom right: three stout white bollards with grey domed caps and a yellow and black diagonal band; a yellow painted kerb |
| https://commons.wikimedia.org/wiki/File:(SGP-Singapore)_ComfortDelgro_Hyundai_Ioniq_SHC7628H_2026-03-19.jpg | 2026-03-19 | CC BY 4.0, S5A-0 | top: painted kerb from above, the paint worn to a speckle on the top, whole on the face; joints; leaf litter at the foot |
| https://commons.wikimedia.org/wiki/File:(SGP-Singapore)_ComfortDelgro_Hyundai_Ioniq_SH8772K_2026-01-20.jpg | 2026-01-20 | CC BY 4.0, S5A-0 | an unpainted concrete kerb with a battered face (looked at for the bare unit) |

No photograph in the set shows tactile paving, a dropped crossing kerb, or a steel kerb bollard in
Chinatown itself.

## Read off the photographs

- Access cover: 6 by 5 square panels inside a border band, raised ribs between them, pebbled
  relief in every panel, dark iron worn bright on the high points, a concrete surround about one
  paver width (100 mm) wide, darker and mossy at its outer edge. Size judged against the
  200 x 100 mm pavers beside it: about 0.90 x 0.75 m (not better than +-15 %).
- Kerb: a flat top and a slightly battered road face, a rounded arris, one paint colour per unit,
  black and white alternating; the top's paint is worn to a salt-and-pepper speckle while the
  face stays whole. Unit length is about that of the grating beside it; taken as 600 mm.
- Gully: a rectangular bar grating in the concrete channel a few centimetres off the kerb face,
  11 or 12 light bars at right angles to the kerb with dark gaps, the kerb unit behind it open at
  the foot. Length about half the bus wheel beside it (about 0.5 m).
- Island bollard: height about 2.6 times its diameter; from the top: dome and neck 0.16, band
  0.30, white 0.32 of a 0.78 m height if the body is 0.30 m; about five black stripes visible
  across the face, rising to the right.
- Chevron bollard: the sheet spans the visible width of the tube and is about 1.3 diameters tall,
  its top about half a diameter under the cap.

## Built

- `buildSteelBollard()`: 150 mm tube (the game's size, 0.85 m), pressed cap with a weld bead,
  uneven grout collar, chevron sheet with relief, scrapes, rain marks, rust at the weld and foot.
- `buildIslandBollard()`: body, sheet band 1 mm proud, recessed neck, separate mushroom cap.
- `buildTactileTile('warn' | 'dir')`: 300 mm tile with a 2 mm arris; 36 truncated domes or four
  round-ended bars as real geometry at LOD 0, in the normal map beyond.
- `buildKerbUnit(kind)`: `bare`, `white`, `black`, `dropL`, `dropR`, `flush`, `inlet`; 592 mm
  units at a 600 mm pitch, the mortar set back in the joint, a side opening with lintel, soffit
  and jambs on the inlet unit.
- `buildGully()`: apron slab with an arris, flat frame, 11 bars 10 x 30 mm, two cross rods, a
  0.28 m pit with silt and leaves.
- `buildAccessCover()`: surround, frame, a real 4 mm gap, plate, rib grid, two key slots.
- Surfaces: concrete with stones, blow holes, broken arrises, damp feet; road paint worn by
  traffic on tops and arrises, tyre rub on the faces; cast iron with pebbled relief, bright wear,
  grit in the low places; galvanised steel with spangle, bloom and rust; yellow tiles scuffed on
  the studs and dirty round their feet. Everything is painted in metres from the texel's position.

Tiles share one texture: turn warning tiles by quarter turns and guidance tiles by half turns
when placing them (the workshop entry does) so marks do not repeat in a row.

## Numbers (measured with `triCount`, LOD 0 / 1 / 2)

| Piece | LOD 0 | LOD 1 | LOD 2 | LOD switch (m) |
| --- | --- | --- | --- | --- |
| steel bollard | 1,824 | 156 | 36 | 10, 36 |
| island bollard | 2,240 | 280 | 128 | 10, 40 |
| warning tile | 2,170 | 10 | 2 | 7, 30 |
| guidance tile | 442 | 10 | 2 | 7, 30 |
| kerb unit (bare, white, black, flush) | 52 | 24 | 4 | 9, 40 |
| dropping kerb unit | 132 | 34 | 8 | 9, 40 |
| inlet kerb unit | 94 | 54 | 4 | 9, 40 |
| gully | 1,404 | 402 | 4 | 8, 30 |
| access cover | 506 | 112 | 2 | 8, 30 |

Textures: `ground_a`, `ground_n`, `ground_o` at 1024 (one atlas for the whole family) and the
shared 256 detail tiles `detail_concrete`, `detail_galv`, `detail_castpaint`. Samplers per
material: 4 at LOD 0, 3 at LOD 1, 1 at LOD 2.

## Names

New only; nothing existing was renamed or changed. Exports: `GROUND_RECTS`, `STEEL_BOLLARD`,
`ISLAND_BOLLARD`, `TACTILE`, `KERB`, `KERB_INLET`, `GULLY`, `COVER`, `groundGeometry()`,
`buildSteelBollard()`, `buildIslandBollard()`, `buildTactileTile()`, `buildKerbUnit()`,
`buildGully()`, `buildAccessCover()`. Part (mesh) names: `bollard`, `islandBollard`,
`tactileWarn`, `tactileDir`, `kerbBare` ... `kerbInlet`, `gully`, `accessCover`.

## Game

Not wired in. The game's kerb bollards (`ltaBollards` in `ltaFurniture.ts`, `kerbBollards` in
`streetFurniture.ts`) are placed with no heading, and the new bollard's chevron sheet has a front
(local +z, towards the road), so a swap needs each bollard's kerb direction as its yaw: with that,
`addInstancedLods({ scene, obj: buildSteelBollard(), matrices, name: (_p, lod) => 'ltaBollards' + (lod === 1 ? '' : 'L' + lod) })`
keeps the mesh name the prop system looks for. The game has no kerb units, gullies or covers as
objects today (kerbs are part of the road mesh, tactile strips are flat yellow boxes in
`civicLandmarks.ts`); the tiles, covers and gullies lie on the ground and need a small
`polygonOffset` or a 3 mm lift (they are modelled 3 to 4 mm proud) when placed on the game's paving.

## Still differs from the photographs, or unverified

See `fallsShort` in `tools/workshop/objects/ground.json` (the same list is printed on the sheet).

## Integration (second pass)

Unchanged this pass (no new photograph of tactile paving or a dropped kerb arrived).

| Piece | Replaces | Call |
| --- | --- | --- |
| steel bollard | `lowBollardGeometry()` placed as `ltaBollards` in `buildLtaFurniture()` (`src/game/ltaFurniture.ts` line 1384 here, 1440 on am-integrate2 / am-realism / am-facades, 1290 on am-props and main) and `bollard()` placed as `kerbBollards` in `buildStreetFurniture()` (`src/game/streetFurniture.ts` line 350 here, 342 elsewhere) | `addInstancedLods({ scene, obj: buildSteelBollard(), matrices, name: (_p, lod) => 'ltaBollards' + (lod === 1 ? '' : 'L' + lod) })` |
| island bollard | `islandPostGeometry()` placed as `ltaIslandPosts` (same function, next line) | same with `buildIslandBollard()` and `'ltaIslandPosts'` |
| tactile tiles | the flat yellow boxes of bucket `cTactile` in `src/game/civicLandmarks.ts` (material at line 1680, boxes from line 2430) | `buildTactileTile('warn' \| 'dir')`, one instance per 0.3 m tile |
| kerb units, gully, access cover | nothing: kerbs are part of the road mesh (`kerbFit.ts`, `roadSurface.ts`), and the game has no gullies or covers | `buildKerbUnit(kind)`, `buildGully()`, `buildAccessCover()` |

All return `DetailObject`. One atlas for the family: `ground_a/n/o` at 1024 (16.7 MB decoded with
mips) plus three shared 256 tiles; 4 / 3 / 1 samplers.

How many: `public/data/open/bollards.json` has 872 surveyed bollards in the map window (the
engine drops those inside a building or a collider); at the far level 872 x 36 = 31,392 triangles
in one draw call, and a street corner of 8 near ones adds 8 x 1,824 = 14,592 at LOD 0.
`kerb_lines.json` has 836 lines, 47,386 m in all: as 0.9 m kerb units that is about 52,650
units, 210,600 triangles at the far level, which is too many to add to the existing road mesh
kerb; kerb units are therefore only worth placing along the streets the player walks (Pagoda,
Trengganu, Temple, Smith, Sago: about 1,100 m of kerb, 1,220 units, 4,880 triangles far).
Gullies at 15 to 25 m along a kerb: about 55 on those streets (220 triangles far). Covers: about
one per 12 m of footway, 90 (180 triangles far).

Collision and knock-over: the bollard keeps its collider source `lta:bollard` and prop kind
`bollard`; add `ltaBollardsL0` and `ltaBollardsL2` as `companions` in `INSTANCED_KINDS`
(`src/game/props/propCatalog.ts` line 58), as was done for the bin. Tiles, kerbs, gullies and
covers do not collide (kerbs are already in the road's height field) and cannot be knocked over.

Night: none.

Blockers: (1) the surveyed bollards have no heading and the bollard's reflective band has a
front; each needs the direction to the nearest kerb line as its yaw. (2) Flat pieces need a 3 mm
lift or `polygonOffset` on the game's paving. (3) Kerb units over the road mesh's own kerb need
that kerb strip removed or they z-fight; not attempted.
