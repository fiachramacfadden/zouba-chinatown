# Hero landmark method

How the Buddha Tooth Relic Temple was built as a hero landmark (`src/game/landmarks/hero/`), written so
that Sri Mariamman Temple, Thian Hock Keng and Masjid Jamae can be built the same way. Everything is code:
geometry, sculpture, textures and lights. Nothing is imported.

## 1. References first, then a measurement table

1. Collect dated photographs (front, both corners, roof close-ups, brackets or ornament close-ups, doors,
   lanterns, night) and published facts in `docs/landmarks/REFS.md`, links only. Photographs are looked at,
   never committed, never traced.
2. Measure. Scale pixels by something of known size near the facade (a person at the steps, a standard
   door, a tile), from at least two photographs taken from different places; record each value with its
   method and error. Published figures (height, storeys) override photo estimates.
3. Put the numbers the model uses in one place in the builder and record them with `dim()`;
   `tools/landmarks/heroDims.ts` writes `docs/landmarks/MEASUREMENTS.md`, model beside reference, so the
   table cannot drift from the code. Aim for 120+ rows.
4. Where a style has a building code, use it for the parts no photograph resolves: the Yingzao Fashi
   module for Chinese brackets (cai and fen, `dougong.ts`), the Shilpa canons for gopuram tiers, the
   column orders for the mosque's classical hall. Mark those rows as rule-derived.

## 2. Build pieces as real geometry, repeat by instancing

`batch.ts` collects geometry per material and per repeated part. `B.add(material, geometry, tint, occlusion)`
merges one-off pieces (one draw call per material); `B.proto(key, material, geometry)` returns a placer
for a repeated part, built as one `InstancedMesh` with a colour per copy. Every vertex carries a colour
(tint x baked occlusion), so a handful of shared materials covers the whole building.

The temple's kit, reusable for other Chinese buildings (Thian Hock Keng):

| Module | What it does |
|---|---|
| `roof.ts` | Roofs as the lower envelope of curved slopes: concave section (juzhe), corner lift and plan sweep, hips traced numerically, hip / hip-and-gable / pyramid, skirt eaves cut flat (`cap`), deep roofs turned 90 degrees. Tiles laid as rigid pieces in rows, fanned at the corners; ridges as rigid segments; gilt chiwei; gables with bargeboards and hanging fish; fascia, flying and eave rafters with gilt caps; soffit. `fitRoof` sets the eave so the deck rests on the bracket purlin. |
| `tiles.ts` | Pan, cover, end-disc and drip tiles, ridge segment; uv into the glaze atlas |
| `dougong.ts` | Five-step bracket set built from the Yingzao Fashi pieces (cap block, arms with curved ends, blocks), corner sets; rows and rings with architrave and wall-plane beams |
| `parts.ts` | Columns with entasis and lotus bases, bay walls, barred windows, studded doors, balustrades, steps, lanterns, incense urn |
| `lion.ts` | A signed-distance sculpt meshed by marching cubes, mirrored for the pair |
| `nameBoard.ts` | Run-time lettered board with carved relief, gilt frame |

For Sri Mariamman Temple the same `Batch` holds the gopuram tiers; its figures are sculpted like `lion.ts`
(signed-distance sculpts; `tools/landmarks` already bakes such statuary). For Masjid Jamae: the minarets as
`lathe` stacks, the facade mouldings as `sweep` profiles.

## 3. Materials: a few shared sets, weathering in the shader

Texture sets are baked in code (`tools/workshop/bake/recipes/heroTemple.ts`, run with
`node tools/workshop/bake.mjs heroTemple`) into `public/textures/objects/hero_*.webp`, each with a half-size
`.lo` copy for the low tier:

| Set | Mapped | Content |
|---|---|---|
| glaze | atlas per tile | glaze lightness with pooling, crazing, pinholes, rim chips showing the biscuit; OM end disc; drip tile; ridge course |
| paint | 1 m tiles, metric uv | lacquer film: brush drag, hairline crazing (3 cm and 1.2 cm networks), flakes showing the putty ground |
| gold | 0.24 m tiles | gold leaf in 8 cm squares, overlaps, wrinkles, burnish, losses to red bole |
| stone | 2 m tiles | bush-hammered light grey granite grains |
| weather | world-projected | low and fine noise and bird-mark splats, shared by all |

Per material: albedo, normal, ORM (occlusion, roughness, metal or "film" mask) and the weather map: 4
samplers (limit 5). Weathering added in the 2026-12-09 pass, all in world space in the shader and placed by
the building's own lines: chalking of sun-faded lacquer (`chalk`), soot and rain runs on walls below each
ledge and eave line (`drip`, using the wash heights as the ledge list), dirt and a little moss in the pan
tiles' channels (`moss`, own material `glazePan`), and a per-piece red (`varyRed` in `batch.ts`: value
+-5 %, a drift between crimson and brick) on every lacquered piece and bracket set. Painted outlines on the
brackets were asked for but appear in none of the set5 photographs (the sets are plain red lacquer), so
none were added. The film mask keeps chips and flakes their own colour while the rest is tinted per
vertex or per instance. `heroMaterials.ts` adds, in world space: sun fading on faces open to the sky, dust
on upward faces (heavy under eaves: bracket tops), algae at the foot, bird marks on ledges. Per material
amounts live in `MATS` (`batch.ts`). A new building adds sets only for finishes it really has (Sri
Mariamman: painted stucco; Masjid Jamae: lime render).

## 4. Night

`setHeroLights()` takes up to 24 spot lights in world space (column uplights, eave washes from the
balcony lines, a beam on the spire) and an analytic wash rising from each ledge and eave line. They are
summed in the physical BRDF of the hero materials only, switched by the game's time of day
(`window.__zb.timeOfDay`), like `src/game/floodLights.ts`, so the rest of the city pays nothing.

Matched to the 2024-05-14 19:29 photograph (set5) under the game's night grade from `am-realism`
(exposure 1.2, warm highlights, saturation 1.12; the temple's own colours are not graded separately):

- the wash is a deep warm orange (about 2300 K): lit white panels read peach, red frames orange-red;
- each material weights the wash on walls and on faces turned down (`washWall`, `washUnder` in `MATS`, the
  same split as `floodLights.ts`): soffits and bracket sets brightest, walls softer, the white balcony fascias
  (`fascia`) nearly unlit because the ledge lamps sit on top of them and aim up;
- windows glow warm yellow (`#ffcf78`) behind bars that take almost no wash, so they read yellow, not green;
- the hall seen through the open doors is dark with a little warm light.

## 5. Levels of detail, streaming and budgets

`heroTempleSteps(W, D, level)` builds the whole building at one level as a generator; every storey, bracket
ring, roof slope and merge run is its own step (about 240 steps for the hero level, the longest about 50 ms in
node on the first, cold steps and under 25 ms after; `npx tsx tools/landmarks/heroSteps.ts 0`).
`buildHeroTempleLocal` runs it in one go (workshop, tests). `Batch.buildSteps` merges each material in runs of
up to 65,535 vertices (one step each, 16-bit indices).

`HeroLod` (in `buddhaToothHero.ts`) replaces `THREE.LOD`:

| Slot | Content | Shown | Casts into the sun's shadow map |
|---|---|---|---|
| 0 hero | every tile, rafter and bracket below 16 m; light bracket sets and 16-sided column bases above (never nearer than about 20 m from the street) | to 50 m | no (the proxy does) |
| 1 near | tile-row strips with the gilt end discs, light bracket sets, bars, boards | 50-125 m | no (the proxy does) |
| 2 mid | no brackets or bars, plain balustrades, 8-sided columns | 125-315 m | yes |
| 3 far | storey blocks and coarse roof surfaces | beyond 315 m | yes |

- **Distances** are measured to the building's box (halls, porch, roofs; not the forecourt), so the hero level
  shows from across South Bridge Rd and from the side streets alike, with 3 m of hysteresis.
- **No pops:** a switch cross-fades the two levels over 0.6 s with a complementary ordered dither (`heroFade`,
  one uniform per slot in every hero material and the name boards): each pixel is drawn by exactly one level.
- **No stand-ins:** until the hero level is ready the near level stays; it is the same building at lower
  detail, never a placeholder.
- **Built across frames:** the hero level is started 150 m out, 4 ms of script a frame, then its shaders are
  compiled with `renderer.compileAsync` (parallel where the driver can), then its buffers are uploaded about
  6 MB a frame (each mesh is drawn once with an empty draw range, which makes three upload it) before it is
  allowed to show. It is dropped again beyond 260 m. The low tier never builds it.
- **The first sight costs nothing:** the textures (`initTexture`, one a frame) and the near, mid and far
  buffers are uploaded in the first frames after load wherever the camera is.
- **Shadow proxy:** the mid level's merged meshes (about 0.13 M triangles) cast the shadow for the hero and near
  levels, drawing nothing in the colour pass (draw range 0 in `onBeforeRender`).
- **Engine passes:** the temple group is tagged `userData.noBatch`; the engine's static batching, instance
  chunking and small-caster passes skip it. They used to take parts of whichever level was shown at load
  out of the level switching (the upper roofs' tile pieces, the upper bracket sets and rafters went missing
  from the hero level, and pieces of other levels were drawn for ever). `tools/landmarks/heroProbe.mjs`
  fails if any part the builder made is missing from the live level or drawn outside the temple.

Numbers are on the `temple_perf` sheet; `tools/landmarks/heroInGame.mjs` walks the camera out along the axis
and records the level, draw calls and triangles per distance, and the build log.

## 6. Workshop and sheets

`tools/workshop/entries/heroTemple.ts` and `tools/workshop/objects/heroTemple.json` show the building alone
under the game's sky, sun and post chain. `node tools/workshop/capture.mjs heroTemple --shots a,b`
captures; `--night` lights it as the game's night. `python3 tools/landmarks/heroSheet.py <sheet>` makes the
sheets from `tools/landmarks/heroSheets.json` (images, numbers, the "still differs" list, worst first,
reference links). Each stage is pushed with its sheet; the next pass starts from the top of the lists.

## 7. Game integration

Opt-in: `?heroTemple=1` or `localStorage['zb.heroTemple'] = '1'`. `buildHeroTemple(scene, ring)` takes
the OSM outline like the builder it replaces and keeps its frame, footprint and collision rectangles.

## 8. Lessons from the first building

- Measure LOD distances to the building's box, not to a point (the plot is deep, the pavilions stand high).
- Keep the engine's whole-scene passes (static batching, instance chunking) off a building that switches its
  own levels, and check the live scene against what the builder made (`heroProbe.mjs`).
- Build, compile and upload a level before it may show; cross-fade levels; never show a placeholder.
- Instanced detail that never comes nearer than about 20 m (upper bracket rows, upper column bases) uses the
  light version even at the hero level.
- Weld marching-cubes output (`mergeVertices`); it is a triangle soup otherwise.
- Instanced tiles, rafters and bars should not cast into the sun's shadow map: the roof deck under them
  casts the roof's shadow, and the shadow pass otherwise doubles the hero level's triangles.
- Single-sided roof decks vanish from below: the near level's roof material is double-sided.
- Keep a dimension table generated from the code (`dim()`), and sheets with an honest "still differs"
  list, worst first; restart each pass at the top of the lists.
