# Integration 4: the rebuilt street objects in the running game

Branch `am-integrate4`, from `origin/am-integrate3` (b02b33b). Date: 2026-12-09.
Everything below was run on a cloud machine with no GPU: headless Chromium 1243 with SwiftShader
(software WebGL 2, 4 CPU cores, 15 GB), test server from `tools/gates/serve.sh`
(`GOOGLE_MAPS_API_KEY= GEMINI_API_KEY=invalid ZB_NO_TTS=1`, so no Google tiles).

## 1. Merges

| # | Branch | Commit merged | Merge commit | Conflicts |
|---|---|---|---|---|
| 1 | am-realism | 326f6e5 | c64b34e | none |
| 2 | am-signs | 6a89e30 | ce5edc8 | `public/data/open/SOURCES.md`, `src/game/GameEngine.ts` |
| 3 | am-table | afa5fab | ed364b0 | `tools/workshop/README.md`, `tools/workshop/sheet.py` |
| 4 | am-objects | e41bb8a | 906ba72 | `tools/workshop/README.md`, `tools/workshop/sheet.py` |
| 5 | am-shopsigns | d15c59c | 7f9b1a7 | `public/data/open/SOURCES.md` |

am-objects moved on while this ran (d20ce49 when the session started, e41bb8a when it was merged:
two commits, the street_set workshop scene and REFS/README notes). am-shopsigns likewise
(50c40ce, then d15c59c: sign types 2 to 8 and the district sign layer). The commits named above are
the ones merged. Not merged, as instructed: am-vehicles, am-herocar, am-heroperson,
am-heroshophouse, am-heroground, am-maxwell, am-yakun.

How the branches relate: am-objects already contains am-signs (merged at 1d1ebdd); am-table and
am-shopsigns each contain an earlier am-objects. So step 2 brought in the first object pass
(heritage lamp, standard column, signals, litter bin, ground kit, `objects/lod.ts`) along with the
street-name sign, and steps 3 to 5 mostly added what was new on each branch.

### Conflict resolutions

- **SOURCES.md** (steps 2 and 5): both sides appended sections at the end. Kept all of them, in
  order: driving model and sound, day sky (am-realism), street objects and the street-name
  typeface (am-signs), shop-sign typefaces (am-shopsigns).
- **GameEngine.ts** (step 2): imports only. Kept `ccSpillLights` (am-realism's Chinatown Complex
  spill) and added `updateObjectLods` (am-signs). The frame-loop call `updateObjectLods(camera)`
  merged without conflict.
- **tools/workshop/sheet.py** (steps 3 and 4): three features met in one function. Kept all three:
  `sheetTop` rows first (am-signs), then either the object's own `sheetRows` layout (am-table) or
  the standard rows unless `topOnly` (am-objects), then `sheetMore` rows (am-objects).
- **tools/workshop/README.md** (steps 3 and 4): kept every paragraph from both sides.

## 2. What is wired where

Every object below is drawn through `objects/lod.ts` (`addInstancedLods`): one instanced mesh per
part for the far level over the whole district, and per ground cell instanced meshes for the close
and street levels, switched by camera distance. The level-of-detail sets are reset once at the
start of the world build (`resetObjectLods()` at the top of `buildPhotorealisticSingapore`).
Counts are read from the built game (`window` probes, medium tier).

| Object | Where in the street | Replaces | Code | Count in the game |
|---|---|---|---|---|
| Heritage lamp post (second pass) | every surveyed post on the heritage roads (`HERITAGE_ROADS`), twin heads on Pagoda St and Trengganu St; festive-light fixings on the Pagoda St posts (`PAS10`), as the sheet names | the first pass (already wired by am-signs) | `ltaFurniture.ts` lamp block | 20 posts with fixings |
| Standard street-light column | every other surveyed lamp post (arterials full size, side roads 0.82) | the old separate lens mesh (`stdLampGeometry` and `lensMat`, deleted): the column now carries its own LED board and flat glass (`led: true`), lit at night by its `setNight`; LTA number label per column (`buildStdLampDigit`) | `ltaFurniture.ts` | 373 single-arm, 14 twin-arm; 586 label figures |
| Traffic signals | every surveyed aspect, grouped by post | the private `signalLensMesh()` (deleted) and the plain posts | `ltaFurniture.ts`: housings to the measured fit (`SIGNAL_REAL`: 130 mm post, heads 0.156 / 0.152 m off the axis, vehicle head raised to 3.2 m where a pedestrian head shares the post), `buildSignalLenses` (LED rings, cowl glow, standing / walking man, countdown; same phase data as before, night gain by `setNight`), `buildSignalPost` per height | 70 posts, 204 vehicle lenses, 94 pedestrian lenses |
| Bus stop | the eight stops in `chinatown_real.json`, including South Bridge Rd (Opp Sri Mariamman, Maxwell Stn Exit 2) | the inline canopy, columns, screens, poster box, route panel, bench and pole sign in `busStop.ts` | `buildBusShelter` and `buildBusPoleSign` instanced over all stops (`finishBusStops`), `buildBusStopFaces` per stop; pad, bin, BUS box, Maxwell link kept; colliders moved to the new totem | 8 shelters, 8 totems |
| Kiosk | Pagoda St, both shopfront sides, the bays the old loop found (same junction, MRT and Heritage Centre exclusions), now 4.5 m apart for the 4.2 m kiosk | `buildPagodaStalls`' merged stalls and its two atlases (deleted) | `greenery.ts`, cell 6 m so only the nearest kiosks go to the close level; on the low tier the close level starts at 7 m (its note) | 66 kiosks |
| Red barrel lanterns | strings of five with the tassel, two per front, under the first upper storey of about one restaurant front in three on Pagoda, Temple, Smith and Mosque Streets (the streets the sheet counts) | nothing (new) | `shophouses.ts`; night glow from `setRedLanternsNight` | 410 lanterns, 82 tassels |
| Potted kumquat | cafe and hotel doors, where the flat "plants" goods card was | `goodsCard(kind 6)` | `shophouses.ts`, solid on foot (0.2 m) | 92 |
| A-frame menu board | restaurant, bar and eatery fronts by the column line, where the flat menu card was | `goodsCard(kind 5)` | `shophouses.ts`, a knock-over prop (`aframe` in `propCatalog.ts`) | 419 |
| Litter bin | every bin `buildStreetFurniture()` places | the private `litterBin()` (already swapped by am-signs) | `streetFurniture.ts` | 263 |
| Street-name sign | every surveyed LTA street-name sign | the old half-round blades (am-signs) | `ltaFurniture.ts` | as surveyed |
| Hawker table settings | all 144 tables of Maxwell hall, 62 diners | the am-props dressing and the hall's far stand-in | `hawker/tableDressing.ts`, `tableFar.ts` (am-table, already wired on its branch) | `npm run test:table-layout` passes |
| Shop signs (carved timber board and types 2 to 8) | every named shopfront: name board where the survey puts it, vertical signs on the piers, valances, pillar signs, small notices | the old flat boards and blades, kept only as the fallback if the sign typefaces fail to load | `shophouses.ts` and `signs/layer.ts` (am-shopsigns, already wired on its branch) | 693 named records |

Night: everything new switches from the game's own time of day (`window.__zb.timeOfDay`) in an
`onBeforeRender` hook that does nothing unless the state changed, the way the heritage lamps
already did, so `GameEngine.toggleTimeOfDay()` was not touched. Bus-stop fittings join the
night-light pool (`lampLights`) after the furniture pass that resets it.

Props: new parts are companions of the props they belong to (`propCatalog.ts`): the column's lens,
glass and number figures and the festive fixings fall with the lamp; the signal lenses, glow and
post fall with a pedestrian-only signal post (the old unit pole stays as the prop's body, inside
the new post); the A-frame is a new tumbling prop.

### Fixed on the way

- **Texture limit** (`src/game/facadeKit.ts`, `keongSaikWedge.ts`): the new texture check found
  two materials on the Keong Saik wedge with 7 textures of their own (16 samplers in all, exactly
  the WebGL 2 floor). This was already so on am-integrate3. `plasterize()` has a new option
  `ownSurface`: a material with its own normal and roughness maps takes only the plaster's colour
  and grime, not its second normal and roughness maps. The wedge's skin and white paint now carry
  5. The look changes a little (one layer of plaster relief instead of two).
- **Shot tool** (`tools/shots/views.mjs`): a view may set `light` (`day`, `dusk`, `night`); the
  tool waits for the street to be built, closes the opening card and waits for the GPU warm-up
  before the first view. Without that, play-time detail (Maxwell's close-up dressing, which is
  built only after the warm-up) was never in the pictures on a slow machine.
- **memprof** (`tools/perf/memprof.mjs`): waits for the whole street (world, people, cars,
  batching, warm-up) before sampling, up to 5 minutes, and says so when it is still not complete.

## 3. The texture check

`tools/gates/texunits.mjs` (`npm run gate:texunits`, `run.sh texunits`). It loads the game, waits
for the street, makes every object visible, compiles the whole scene (`renderer.compile`, so far
levels of detail and hidden objects are compiled too), puts everything back, and then for every
material counts:

- its own textures: every texture on the material and in its compiled program's uniforms, except
  what the engine binds for all lit materials (shadow maps, the scene environment, the area-light
  tables, and the engine-wide `zb*` uniforms: world AO, night, glow, GI volumes, room light);
- the program's active samplers, read from WebGL.

It fails if any material has more than 5 textures of its own (`OWN_MAX`), if any program has more
than 16 samplers (`UNITS`, the WebGL 2 minimum), if a program does not link, or on a shader error
or page error. It lists programs sitting exactly at 16 as warnings.

Result on the final build: PASS (table in section 4). On am-integrate3 and after every merge
before the fix it failed on the Keong Saik wedge (section 2, "Fixed on the way").

## 4. Gates

Checks before every push (all passed at every push): `npx tsc --noEmit -p .`,
`npm run validate:lexicon` (643 entries), `npm run test:quiz-gate` (791 generators, no untaught
word quizzable), `npm run build`; `git grep -il` for the forbidden name printed nothing. Also
passing at the end: `npm run test:table-layout` (new with am-table), `npm run test:word-budget`
(788 strings), `node tools/signs/check.mjs` (693 named records, no mixed character sets).

Browser gates, after each merge (`run.sh boot texunits`, one build snapshot per merge):

| After | boot | texunits |
|---|---|---|
| am-integrate3 (base) | PASS | FAIL (Keong Saik wedge, 7 textures, pre-existing) |
| 1 am-realism | PASS | FAIL (same two materials) |
| 2 am-signs | PASS | FAIL (same) |
| 3 am-table | PASS | FAIL (same) |
| 4 am-objects | PASS | FAIL (same) |
| wiring, wedge fix, 5 am-shopsigns | PASS | **PASS**: 1,541 materials, 599 programs; own textures per material 0: 493, 1: 682, 2: 129, 3: 171, 4: 36, 5: 30; most samplers in one program 16 |

At 16 samplers, the WebGL 2 floor, sit 24 `MeshPhysicalMaterial`s with a map, an emissive map and a
clearcoat map (3 of their own), the parked fleet's (`parkedFleetNear`, `Far`, `Lorry`) and 12 more
of the same kind; nothing added by this branch. Vehicles belong to am-vehicles and were not touched.

The last code commit (object textures release their page copies, after the full gate run) was
checked again on its own build: boot PASS, texunits PASS, memory in section 5, the kiosk and
lantern views re-shot with every texture drawn.

The full set (`run.sh all ui missions`) was run on the base (am-integrate3) and on the final merge
(7f9b1a7), side by side on the same machine at the same time, so they had the same conditions:

| Gate | am-integrate3 | am-integrate4 |
|---|---|---|
| openA | FAIL, 12 pass / 9 fail | FAIL, 12 / 9 |
| openB | FAIL, 13 / 8 | FAIL (time limit), 11 / 9 |
| openC | FAIL (time limit), 13 / 11 | FAIL, 12 / 12 |
| openD | FAIL (time limit), 7 / 18 | FAIL (time limit), 7 / 17 |
| jack_all | FAIL, crashes at the first case | FAIL, the same |
| learn | FAIL (time limit), 12 / 7 | FAIL (time limit), 13 / 7 |
| order | FAIL (time limit) | FAIL (time limit) |
| first10 | FAIL (time limit), 6 / 6 | FAIL (time limit), 7 / 9 |
| bus_ride | FAIL, crashes at the start | FAIL, the same |
| lessons | FAIL, 0 / 4 | FAIL, 0 / 4 |
| radio | FAIL, 0 / 2 | FAIL, 0 / 2 |
| story | FAIL, 0 / 2 | FAIL, 0 / 2 |
| ui | FAIL, 0 / 4 | FAIL, 0 / 4 |
| missions | FAIL, 24 / 16 | FAIL, 24 / 16 |

**None of these gates pass on this machine, on the base either.** Software GL draws a frame in
seconds, so every check that walks, drives or waits for a frame-rate times out or reads "0.1 m
walked"; the Chromium processes also drop out now and then and the gate runner retries.
`lessons`, `radio`, `story` and `ui` (the `tests/` scripts) launch Chrome without the software-GL
flags and get "Error creating WebGL context" on both builds. `jack_all` and `bus_ride` read a
vehicle before it has spawned. `missions` is known to be out of step with the current missions
(tools/gates/README.md). What can be said: the two builds fail the same checks; every open gate
reports **no page errors and no shader compile errors** on both; the differences in the counts
are which checks the time limit cut off (openB/openC: the taxi ride at the end), except:

- `first10` "title screen loads and offers Enter to start" passes on the base and fails on the
  final build. The check gives the title 90 s to show its Start button, which needs the whole
  street. Load time measured the same way on both (`tools/perf/loadtime.mjs`): "Putting up the
  signs and signals" at 76.5 s on the base and 88.7 s on the final build, the end of the build at
  79.5 s and 94.6 s: the merged street takes about 15 s (about 19 %) longer to build here, which
  pushes it past 90 s. On a machine with a GPU both are far under the limit, but the build is
  heavier: kiosks, sign layer, bus-stop faces and table dressing are built on the main thread.
  This needs the real gates on a GPU machine before the branch is taken further.
- `learn` passes "bus-stop" on the final build and not on the base.

The real-GPU run of `npm run gate:all` is the one that matters and could not be made here.

## 5. Memory

Measured with `tools/perf/memprof.mjs` (Chrome, 1280 x 800, tier pinned, at the start point by
Maxwell Rd), all numbers in MB. On this machine there is no GPU process to read and no macOS
`phys_footprint`, so the budget's own measure (docs/perf/BUDGETS.md) cannot be taken here. What is
reported is memprof's in-page account: textures (GPU estimate, every texture with its mips,
uploaded or not), the page's copies of texture pixels, geometry arrays, instance data, render
targets and the JS heap. Their sum overstates the real footprint (the GPU estimate counts close-level
textures that have not been uploaded yet), but it is the same measure before and after.

**Before and after, the street fully built and the GPU warm-up done** (`ZB_BUILD_WAIT=1200000`;
the warm-up releases the page copies of static textures, so a sample before it is meaningless):

| Tier | Build | Textures on GPU | Texture page copies | Geometry | Instance data | Render targets | JS heap | **Sum** | Textures |
|---|---|---|---|---|---|---|---|---|---|
| low | am-integrate3 | 1384 | 338 | 404 | 9.0 | 85 | 698 | **2918** | 1000 |
| low | am-integrate4 | 1454 | 384 | 346 | 10.0 | 85 | 693 | **2972** | 1022 |
| medium | am-integrate3 | 1809 | 386 | 471 | 10.6 | 110 | 788 | **3575** | 1107 |
| medium | am-integrate4 | 1960 | 444 | 427 | 11.8 | 110 | 817 | **3770** | 1145 |
| high | am-integrate3 | 1877 | 441 | 464 | 10.6 | 206 | 807 | **3806** | 1224 |
| high | am-integrate4 | 2050 | 521 | 431 | 11.8 | 206 | 815 | **4034** | 1260 |

Change: low +54 MB (+1.9 %), medium +195 MB (+5.5 %), high +228 MB (+6.0 %).

Against the budgets (low 1.2 GB, medium 2.5 GB, high 4 GB) this in-page sum is over on low and
medium **on am-integrate3 already** (2.9 and 3.6 GB), and high goes from 3.81 to 4.03 GB. The sum
is an upper bound, not the footprint; the real figure has to be read on a Mac with
`npm run perf:mem` (ENGINE=webkit) before anyone can say a tier is over. Read as an upper bound,
high now touches its budget.

Where the change comes from (medium, by owner, before to after):

- Maxwell's table dressing (am-table): +46 MB of textures on the GPU and +34 MB of page copies
  (the setting atlases painted in code), +15 MB geometry. Built only near the hall.
- Street-object texture sets (am-objects): about 10.7 MB each on the GPU per 1024 set with mips
  (standard column, heritage base and top, signals, bus shelter and roof, litter bin, kiosk sets,
  lantern, kumquat, A-frame), shared by every instance; textures do not grow with the count.
- Shop signs (am-shopsigns): the old 2048 x 12288 shop-sign atlas (128 MB) is no longer drawn; the
  sign layer paints per-sign textures as signs come near: shophouse textures -74 MB.
- Geometry: the old Pagoda St stalls were one merged mesh of 1.94 million vertices (67 MB); the
  instanced kiosk costs a few MB. Geometry -44 MB on medium, -58 MB on low.
- One fix in this branch: the object texture sets kept their decoded page copies after upload
  (most first draw at a close level, after the engine's own release sweeps).
  `objects/materials.ts` now releases each after its first upload (`releaseAfterUpload`); measured
  on medium, page copies 473 to 444 MB, the rest goes as close levels are first drawn.
- Instancing: every repeated object is instanced (one draw per part per level per cell, the far
  level one draw per part for the district); no per-instance materials or textures except each bus
  stop's two printed sheets, which are drawn at half size beyond 40 m (a quarter of the memory).

**After each merge** (first pass, waiting at most 5 minutes for the street: on medium and high the
GPU warm-up had not finished, so page copies are not yet released there and only the low rows and
the GPU and geometry columns compare):

| After | low tex GPU / geo | medium tex GPU / geo | high tex GPU / geo |
|---|---|---|---|
| base | 1389 / 405 | 1765 / 495 | 1834 / 488 |
| am-realism | 1389 / 400 | 1741 / 496 | 1835 / 483 |
| am-signs | 1461 / 403 | 1822 / 499 | 1918 / 486 |
| am-table | 1506 / 399 | 1834 / 485 | 1917 / 480 |
| am-objects (not yet wired) | 1506 / 399 | 1834 / 485 | 1880 / 469 |
| wiring + am-shopsigns | 1358 / 379 | 1842 / 429 | 1882 / 416 |

These single samples move by a few per cent from run to run (which people and cars are loaded,
whether Maxwell's dressing is up at the sample).

## 6. Shots

From the game itself (`tools/shots/views.mjs` with `docs/integrate4/views.json`, medium tier,
1280 x 800, no Google tiles), before = am-integrate3 (b02b33b), after = am-integrate4. JPEG in
`docs/integrate4/shots/`, `before_<view>.jpg` and `after_<view>.jpg`.

| View | Place (world x, z; heading) | What to look at |
|---|---|---|
| `01_pagoda_midday_east` | Pagoda St, -60, 223, looking east, eye 1.7 m | midday light (am-realism), kiosks, lamp posts, shop signs |
| `02_pagoda_midday_west` | Pagoda St, 0, 257, looking west | the other way |
| `03_pagoda_lamps_lanterns` | Pagoda St east of Trengganu St | heritage posts with festive fixings, a red lantern string, vertical shop signs |
| `04_southbridge_busstop_signals` | South Bridge Rd, Opp Sri Mariamman stop (05069) | the new shelter, totem, signals |
| `05_pagoda_trengganu_corner` | Trengganu St looking at the Pagoda St corner | the corner (see below on its street-name sign) |
| `05b_smith_street_name_sign` | Trengganu / Smith St, south end | the nearest surveyed street-name sign: plates with the 0.30 corner, Rosario lettering |
| `06_maxwell_tables` | Maxwell hall, in the aisle with diners, eye 2.9 m | trays landscape to each diner, drinks on the table; before: trays turned a quarter and over the rim |
| `07_pagoda_kiosk` | in front of one kiosk | the kiosk at the close level; before: the old merged stall |
| `08_pagoda_dusk` | as 01 at dusk | the dusk state am-realism adds; before: the base had no dusk, so its night is shown |

`sheet_before_after.jpg` puts the pairs side by side. The base has no `setTimeOfDay`; for its
"dusk" the tool toggled to night, its only evening state.

## 7. Left out, and why

- **A street-name sign at the Pagoda St / Trengganu St corner.** The game places street-name signs
  only where LTA's survey (`public/data/open/traffic_signs.json`) has one, and it has none there:
  the nearest sign of any kind is a clearway plate 6.6 m away, the nearest street-name sign is at
  Trengganu St's south end, about 118 m away. Adding a hand-placed one would have gone against the
  survey-only rule the street furniture follows, so the shot shows the corner as it is and a second
  shot shows the nearest surveyed name sign. If the owner wants one at the corner, it is one entry
  in a list of hand-placed signs.
- **Hanging light-box sign** (`buildHangSign`, am-objects): its note says it carries one invented
  name and is fit only for unnamed units; am-shopsigns' vertical signs now cover the projecting
  signs of named shops. Not placed.
- **Ground kit** (steel and island bollards, tactile tiles, kerb units, gully, access cover):
  not in this task's list, and its note lists open blockers (bollards have no heading; flat pieces
  need a lift; kerb units would z-fight with the road mesh's kerb). Not placed.
- **Kiosk light pool, red-lantern wash, bus-stop real lights**: optional per the notes (real point
  lights near the player). Not added: the game's lighting budget is in the lamp pool, which the
  bus-stop fittings now join; the kiosks and lanterns glow by themselves at night.
- **Litter bin rebuild**: its note says the built bin is the wrong shape against one photograph;
  that is object work, not integration. Wired as it is.
- **Real lights / GPU checks**: nothing here was seen on a GPU. Every object's note says the same.
  The shots are SwiftShader renders.
- **Vehicles at the sampler limit** (16, the WebGL 2 floor, warnings from texunits): am-vehicles'
  materials, not merged here.
- **Branches not merged**: am-vehicles, am-herocar, am-heroperson, am-heroshophouse,
  am-heroground, am-maxwell, am-yakun, as instructed.
- **Load time**: the merged street builds about 19 % slower here (section 4). Not addressed.
