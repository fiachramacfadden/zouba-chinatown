# Hero ground: how a street is surfaced from data

This is the method behind the hero street floor (`src/game/ground/hero/`). It was built on two 40 m
stretches, Pagoda Street (pedestrianised, market stalls) and South Bridge Road beside it (one-way
arterial), and is written so that any street in Singapore can be surfaced the same way, in three
passes, from the open data the game already carries. Nothing is modelled by hand and no photograph is
used as a texture.

The hero ground is **opt-in and off by default**: `?heroGround=1` in the URL, or
`localStorage['zb.heroGround'] = '1'` (`?heroGround=0` switches it off again). With it off, the
hero code is never loaded.

## The three passes

| Pass | Where | In | Out | Cost |
| --- | --- | --- | --- | --- |
| 1. Section | `tools/hero_ground/derive_streets.py` (offline) | a few lines per stretch in its `STRETCHES` table: where, how long, road or pedestrian, which paving | `public/data/hero_ground/stretches.json` (about 3 kB a stretch) | seconds |
| 2. Layout | `layout.ts` (load time, fixed seed) | the section | two RGBA8 textures in the stretch's own frame (2.5 cm a texel), and the lists of cracks, patches, covers, drips | about 1 s a stretch on a laptop |
| 3. Build | `index.ts` with `geometry.ts`, `materials.ts`, `objects.ts`, `scatter.ts`, `wet.ts` | section + layout | 6 to 9 draw calls a stretch | about 0.3 s a stretch |

### 1. Section (from data)

A stretch is a straight run of street with its own frame: origin `O`, direction `u`, `s` metres along
it, `c` metres to its left. The data pass reads, all clipped to the stretch:

| What | Layer (public/data/open) | Used for |
| --- | --- | --- |
| Kerb face line on each side, every metre; the raw kerb polylines | LTA `kerb_lines` | the carriageway's edge, the kerb sweep, side-street mouths (where the kerb turns away) |
| Lane markings by LTA type code | LTA `lane_markings` | thermoplastic lines (widths and dashes per type, `STYLE` in `index.ts`); lane edges (wheel paths, ruts, oil, cold joints) |
| Arrows, words | LTA `arrow_markings`, `word_markings` | arrows; (words: see "Still to do") |
| Crossings | LTA `road_crossings` | dropped kerb and tactile tiles |
| Lamp posts, trees, bollards, control boxes | LTA `lamp_posts`, NParks `trees`, LTA `bollards`, `control_boxes` | tree grates, where leaves fall, night light, litter |
| Facade line on each side, every metre | the game's building outlines (`chinatown_real.json`) | the footway's extent, drips from air-conditioners, grime at wall feet |

On a pedestrian street the LTA lane layer still carries the codes of the road it used to be (Pagoda
St has a double yellow `I` and zig-zag `K`); the data pass drops them (`dropped` in the JSON) and turns
the old kerb lines into the line of the covered drains, which stay where the roadside drains were.

To add a street: add a line to `STRETCHES` (origin and a point ahead on the kerb line, `s0`/`s1`,
`kind`, paving per side, `kerb: 'bw'` on LTA-painted main roads), run the script, done. The runtime
needs nothing else.

### 2. Layout (procedural, seeded, deterministic)

Everything that varies at the scale of millimetres to metres is decided once and stored in two small
textures the shaders read (`L1`, `L2`), so it never repeats and costs one texture fetch each:

| Channel | Content | Rule |
| --- | --- | --- |
| L1.r | distance to an open crack | transverse cracks every 6 to 14 m, hairline branches, edge cracking along the channel, one crocodile patch in a wheel path |
| L1.g | distance to a sealed crack | cold joints under every lane line (overbanded), half the transverse cracks |
| L1.b | signed distance to a patch edge | a utility trench reinstatement along the road with its service crossing to the kerb; saw-cut patches; squares of new asphalt round every cover |
| L1.a | water a spot can hold | depth below the smoothed surface (ruts, sags, channel), drained near gratings |
| L2.r | stains | oil where vehicles stand (bays, before stop lines, lane centres); spills on a pedestrian street |
| L2.g | wear | wheel paths (0.85 m each side of a lane centre); the walking line |
| L2.b | grime, silt, sand | channel, wall feet, kerb backs, round trees and gratings |
| L2.a | damp on a dry day | under air-conditioner drips (one per shophouse bay, 0.45 to 0.95 m out from the facade), round gratings |

The same `height(s, c)` function lifts the geometry: crown 35 mm (kept low because the engine's cars
ride a flat street), channel 8 mm deep at the kerb, ruts 3 to 6 mm, long waves of 3 mm, trenches
settled 6 mm; on a pedestrian street a 1:60 fall to the drain lines and root heave round tree pits.

### 3. Build

| Part | How | Dimensions (sources in `REFS.md`) |
| --- | --- | --- |
| Asphalt | displaced grid (0.2 m), hex-tiled aggregate (see below) with parallax, layout-driven cracks, sealant, patches, wheel-path polish, oil, grime, wet | W3B wearing course, granite to 13.2 mm |
| Thermoplastic | ribbons 3 mm thick with slumped edges and side skirts, beads, dirt, worn through in wheel paths (holes, not a fade) | 100 mm lane lines 2 m / 4 m; double yellow 2 x 100 mm; 150 / 300 mm yellow |
| Kerbs | precast units swept along the surveyed kerb line, each a little out of line, chips in both arrises, mortar joints; painted black and white per unit on main roads | 980 mm units + 20 mm joints, 25 mm chamfer, 150 mm upstand (the engine's footway level) |
| Covered drains | precast slabs, each rocked a little, mortar joints | 500 mm slabs, 10 mm joints, behind the kerb (0.30 to 0.95 m) |
| Gratings | real bars over a 0.4 m channel with silt and water seen through the gaps | 9 mm bars at 30 mm, 12 mm cross bars at 85 mm, angle frame |
| Covers | cast plates in frames, a few mm proud or sunk, relief patterns and cast words drawn in the shader, no real logos | sewer 0.86 x 0.66 m, valve 0.3 m, telecom 1.2 x 0.6 m, tree grate 1.2 m |
| Paving | analytic herringbone (unit id, bevel, rock, lift, cracked units, gum) with parallax, hex-tiled micro grain | 200 x 100 mm units at 45 deg, 3 to 4 mm sand joints |
| Tactile | real domes on 300 mm tiles behind a dropped kerb | domes 35 mm base, 25 mm top, 5 mm high, 50 mm centres |
| Leaves, litter | instanced, placed by the grime field and the trees | 320 leaves, about 25 items a stretch |

### No visible repetition

* **Hex tiling** (`glsl.ts`, after Mikkelsen 2022): each detail texture is read in three hexagonal cells,
  each with its own rotation and offset, blended with weights sharpened by the texture's own height
  (stones win over mortar, so the blend never ghosts).
* **The layout** is unique for the whole stretch, so cracks, patches, stains and wear never repeat.
* **Macro variation** is world-anchored noise (ageing of the binder, tonal drift), not a texture.
* **Pavers** are analytic: every unit has its own id, tone, rock and lift.

### Rain

The engine's rain amount (`nightParams.z`: live NEA weather, `?wet=`) drives the hero floors' own wet
model (`wet.ts`, `hgWetten` in `materials.ts`): a porous surface darkens before it shines, the tops of
the texture dry first, water stands where the layout says the surface can hold it, and a planar
reflection of the scene is drawn into a half-size target while the street is wet and a stretch is
within 90 m. The engine's generic rain pass skips these materials (`ZB_OWN_WET`).

## Budgets

Totals the game must stay within: low 1.2 GB, medium 2.5 GB, high 4 GB. Measured in the game with both
stretches built (`window.__heroGround.stats()`):

| Item | GPU memory | Shared? |
| --- | --- | --- |
| `asphalt_a`, `asphalt_n`, `micro` (1024 px RGBA8, mips) | 16 MB together | every stretch, every tier |
| L1 + L2 per stretch (2.5 cm texels; 4 cm on the low tier) | South Bridge Rd 16.6 MB (6.5 MB low), Pagoda St 11.4 MB (4.5 MB low) | per stretch |
| Planar reflection (RGBA16F, half width and height) | 4 MB at 1920 x 1080 | only while wet and within 90 m |
| Leaf atlas, lettering atlas (256 / 512 px) | 0.8 MB | shared |
| **Both stretches** | **about 49 MB high, 32 MB low** (4 % of the low-tier total) | |

Geometry: 184 000 triangles and 17 draw calls for both stretches (asphalt grid 33 000, kerbs with chipped
arrises about 40 000, tactile domes 26 000). Load: about 1 s of layout per stretch on the main thread
(a worker would take it off), 0.3 s of geometry. Disk: 7.5 MB of lossless WebP (lossy WebP's chroma
subsampling would mix the packed data channels).

Samplers of our own per material (the engine binds about 10 of 16): asphalt 5, paving 4, objects 4.

## Still to do to surface every street

* Curved stretches: the frame is straight; a curved street is several stretches, or the frame must
  follow a polyline (the layout texture would then be indexed by arc length).
* Junctions: kerb returns with radius, corner tactile, junction box markings.
* LTA word markings (`words`) and turn arrows (only straight arrows are drawn).
* Paving per street: a table of paver types by street (the data has no paving layer).
