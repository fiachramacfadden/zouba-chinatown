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
samplers (limit 5). The film mask keeps chips and flakes their own colour while the rest is tinted per
vertex or per instance. `heroMaterials.ts` adds, in world space: sun fading on faces open to the sky, dust
on upward faces (heavy under eaves: bracket tops), algae at the foot, bird marks on ledges. Per material
amounts live in `MATS` (`batch.ts`). A new building adds sets only for finishes it really has (Sri
Mariamman: painted stucco; Masjid Jamae: lime render).

## 4. Night

`setHeroLights()` takes up to 24 spot lights in world space (column uplights, eave washes from the
balcony lines, lantern light, a beam on the spire). They are summed in the physical BRDF of the hero
materials only, switched by the game's time of day (`window.__zb.timeOfDay`), like
`src/game/floodLights.ts`, so the rest of the city pays nothing. Lantern silk and interior glow are emissive.

## 5. Levels of detail and budgets

`heroTempleSteps(W, D, level)` builds the whole building at one level as a generator that yields between
sections; `buildHeroTempleLocal` runs it in one go. A `THREE.LOD` placed on the middle of the front (not the
plot's centre: the Buddha Tooth plot is 76 m deep) picks the level, `HERO_LOD` = 0, 55, 130, 320 m:

| Level | Content | Materials | Temple: triangles / geometry |
|---|---|---|---|
| 0 hero | every tile, rafter, bracket, bar, stud; high roofs use lighter tiles | all maps | 3.23 M / 27 MB |
| 1 near | roof decks with one strip per tile row, light bracket sets, bars, boards | no normal map | 1.09 M / 19.2 MB |
| 2 mid | no brackets or bars, plain balustrades, 8-sided columns | albedo only | 0.31 M / 7.4 MB |
| 3 far | storey blocks and coarse roof surfaces | albedo only | 7 k / 0.6 MB |

Levels 1-3 are built at load, and so is the hero lions' marching-cubes mesh (the one heavy single step). The hero level is built only on approach: a sentinel mesh's
`onBeforeRender` starts the generator 160 m out and runs about 6 ms of it per frame; when done it is added
at distance 0 and the near level moves to 55 m; beyond 260 m it is removed and its geometry disposed
(geometry shared by every build is marked `userData.keep`). The low tier never builds it. Texture sets are
shared by all levels and all hero buildings (65 MB, or about 16 MB as the low tier's `.lo` sets).
Sheet: `docs/landmarks/shots/hero/temple_lods.jpg`.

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

- Measure LOD distances from the front, not the plot's centre.
- Weld marching-cubes output (`mergeVertices`); it is a triangle soup otherwise.
- Instanced tiles, rafters and bars should not cast into the sun's shadow map: the roof deck under them
  casts the roof's shadow, and the shadow pass otherwise doubles the hero level's triangles.
- Single-sided roof decks vanish from below: the near level's roof material is double-sided.
- Keep a dimension table generated from the code (`dim()`), and sheets with an honest "still differs"
  list, worst first; restart each pass at the top of the lists.
