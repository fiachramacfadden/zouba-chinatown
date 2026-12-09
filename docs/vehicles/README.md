# Vehicles: what was rebuilt, numbers, what is still short

Sheets are in `shots/`. Raw numbers: `stats-before.json`, `stats-after.json`. Photographs, citations and
measured dimensions: `REFS.md`.

## Second pass (against reference photographs)

| Vehicle | State | Sheet |
| --- | --- | --- |
| Double-decker | Rebuilt as the Alexander Dennis Enviro500 MMC (facelift), measured from photographs; second pass on glazing, livery, rear, detail, dirt and seats | `shots/bus-double_pass2.jpg`, `shots/bus-double_pass2-details.jpg`, `shots/bus-double_pass2-cabin.jpg` (first pass: `shots/bus-double_before-after.jpg`, `shots/bus-double_driver.jpg`) |
| Single-decker | Rebuilt as the Mercedes-Benz Citaro (two-door rigid) from photographs | `shots/bus-single_before-after.jpg` |
| Taxi | Rebuilt as the Toyota Prius (XW50) on a cut-panel body, from photographs | `shots/taxi_pass2.jpg` |
| Police car, cars, van, lorry | As the first pass left them (below); not yet rebuilt against photographs | `shots/*_before-after.jpg` |

### Double-decker (Enviro500 MMC)

Triangles: near 167k (97k without the walk-in cabin: detail 43k, six wheels 31k, glass 9k, skins and body
14k; cabin 71k, down from 92k), mid 34k, far 472. Draw calls near 44, mid 29, far 4. Textures near 13 (the
liveried sides 2625 x 1672, the ends 1650 x 1075, destination boards, cabin atlases, one 128 x 128
orange-peel normal map used by both skins); no material has more than two of its own (a skin: its artwork
and the orange-peel map).

Second pass (sheets `shots/bus-double_pass2.jpg`, `-details.jpg`, `-cabin.jpg`):

- Glazing and livery. The dark surface is no longer black paint with holes. The whole offside "Z" (upper
  band, both diagonals, the lower saloon glazing), the cab panel, both kerb-side bands, the front mask from
  the foot of the windscreen up and the rear upper band are cut out of the skins; one tinted glass sheet
  sits 9 mm inside, and behind it a black backing (geometry, `bus/e500Exterior.ts`) with the clear openings
  in it. So the diagonals and the windows reflect as one glazed surface, as photographed. Tint is dark from
  the street (saloon 0.9, cab 0.84, upper screen 0.8, windscreen 0.58, door leaves 0.8), still clear from a seat.
- The layout lives in `bus/e500Livery.ts` and is used by both the artwork and the geometry. Corrected
  against the photographs: the stripe under the upper glazing does not cross the head of the diagonals;
  window pillars are 0.12 m (were 0.16); the cab window is nearly the full height of its panel, with a
  sliding-pane frame and the small flap behind it; the stripe's hook at the front corner stops a third of
  the way down the lamp blade; the line between the blades is a broad tapered bright moulding.
- Pinstripes, panel shut lines, the bead where paint meets glass, sealant joints between panes, door seals
  and bumper / engine-door joints are thin geometry on the skin (sharp at any distance), cut on the skin's
  own columns where the front leans. They are still surface strips, not recesses.
- Offside mirror: a tall head on a short stub off the screen pillar (the kerb-side one stays on its long arm).
- Lamps: clear projector units in black shrouds set back in the blade's tray behind the cover, a lit ring
  round the dipped beam; a clear cover over each tail-lamp stack.
- Wheels: grey painted steel gone dull, rust-brown hubs, red loose-nut pointers, raised sidewall lettering
  blocks (illegible, as at this range) between two moulded bands.
- Dirt (painted into the skins over opaque paint only): road film building to the skirt, the plume behind
  each wheel, brake dust round the arches, rain runs under the glazing and the roof edge, soot under the
  engine grilles, stone chips. Lacquer has a faint orange peel (clear-coat normal map).
- Rear. No photograph of an Enviro500's rear exists in the set. From the fleet's single-deckers
  (`set3/bus_rear` 02-05) come: the yellow plate low in the bumper in a dark recess (it was above the engine
  door), the mark with its tagline on the rear panel, the black glazed upper rear (the speed disc on the
  kerb side is left for the owner to decide). Still the type's arrangement as recalled, unchecked: the number box under the upper window, the
  lamp stacks' height, the engine door grille, the roof grille.
- Cabin. Seats rebuilt (`bus/busSeatsDouble.ts`, instanced): one-piece shell with a recessed back panel and
  a rim round the padding, waisted back pad with a lumbar swell, dished cushion with a rolled front, a broad
  handle across the head. Colours, moquette, floor and poles are untouched (owner's decision). Gangway poles
  now sweep out into the ceiling rail; the cove light strips are broad; the staircase enclosure is one
  moulded panel following the flight (it was eight stepped blocks); the underfloor rails and shaft no longer
  stand through the lower floor.
- `tools/vehicles/capture.mjs` accepts named custom cameras (`name=x,y,z,tx,ty,tz,fov`).

Changed for the driving branch to know about (second pass): nothing in names, pivots or hooks. Mesh names,
wheel nodes, `userData.front` / `axle`, `zbBus`, `busInterior`, `driverDoor`, door leaves are as before.
`busGlass` now also covers the areas between the decks (still one mesh, `renderOrder` 1). `skinRows` and
`sideStations` moved from `transit.ts` to `bus/busSpec.ts` (exported); `endStations` added there.

From the first pass (still true):

- `BUS_DIMS.double` is 12.5 x 2.55 x 4.3 m with axles at z = 3.6, -1.6, -3.1; the centre axle is
  single-tyred (`TWIN_AXLE`); doors at 0.86-1.98 m and 5.5-6.72 m from the nose.
- The body follows `endPoint` / `endCurve` / `sideSpan` and the front's rake (`rakeAt`); `domeDeform`
  applies both to anything built on the bus.
- Bus glass is one material with tint and opacity per vertex; captains wear the uniform shirt; plates are
  black on white at the front, black on yellow at the rear.

Still short on the double-decker:

- The rear is not checked against a photograph of this model (see above).
- Skins are still textures with cut-outs (about 5 mm a texel): the cut edges are hidden under geometry beads
  and stripes, but the mark, small type and dirt soften in an extreme close-up. Shut lines are strips on the
  surface, not real gaps; glass has no visible edge thickness.
- In the viewer's plain surroundings the paint and glass have little to reflect, so the lacquer reads
  flatter than the photographs and the orange peel is barely visible. Not judged in the game's street.
- Wheel radius (0.5 m against 0.48 m) and skirt height (0.32 m against about 0.25 m) are still the shared
  values the cabin's wheel housings are built on.
- Lamp units are generic round projectors; the real cluster's exact optics, the maker's lower grille
  texture and the roof's fittings behind the first two metres are not matched to anything.
- Three-door body in the photographs, two doors in the game (kept: the cabin plan and boarding depend on it).
- Cabin: the seat's handle is a plain tube (the real one has a ribbed grip); walls and ceiling are lighter
  than the photographed greys; no next-stop screens or notices were added beyond those already there; bell
  pushes are as the first pass left them. The lower saloon and the staircase are not checked against a
  photograph (none of this model). The seat scheme itself differs from the photographed Tower Transit
  saloons by the owner's decision (the offside photographs of SBS Transit buses do show pale blue seats).
- Near level 167k with the cabin in view (suggested 60-90k): the cabin is 71k, the exterior 97k.
- No maker's badge, operator name or fleet numerals (not in the game before; not added).
- Not run in the full game: type check, the two scripts, the build and viewer stills only. The mid and far
  levels were counted, not looked at in this pass.

### Single-decker (Citaro)

Triangles: near 106k (about 50k without the cabin), mid 29k, far 264. Draw calls near 41, mid 27, far 4.
Textures near 10.

Changed: `BUS_DIMS.single` is 11.95 x 2.55 x 3.08 m with axles at z = 3.27 and -2.575 (was 12.0 x 2.5 x
3.2, axles 3.45, -2.6); doors at 0.74-1.98 m and 5.75-7.0 m; the glazing band is 1.3-2.62 m. Hooks and
names as for the double-decker. The artwork no longer says "Yutong E12" (the body is not one).

Still short on the single-decker:

- Overall length, overhang and wheelbase are recalled figures for the O530, not confirmed from a document.
- Headlamps are three round units in a rectangular opening; the real clusters are swept glass units.
- The rear is not checked against a photograph.
- The cabin is the first pass's (steel poles, blue and violet seats); only its glazing and doors moved.
  Not compared with the interior photographs (those in the set are other models).
- Same texture-skin limits as the double-decker.

### Taxi (Toyota Prius XW50)

Sheet: `shots/taxi_pass2.jpg` (before / after / photograph: front and rear three-quarter, side, headlamp, tail,
wheel, interior). Livery, roof sign, door markings, badges and plate are the game's, unchanged (compare the
side row).

What was built:

- `carPanels.ts`, a panel cutter for the lofted bodies, usable by every body style: outlines given as distance
  fields over the body's charts are cut into the skin as a quadtree. A window becomes a tinted pane sunk 4 mm
  in a rubber seal, with an inner face on the door glass; a lamp becomes a clear cover over a tub; a shut line
  becomes a 4.4 mm channel with walls. Also `drape` / `locate*` (lay a flat outline or a part on the skin),
  `ringLettering` and `tyreGeometry` (lettered, treaded tyre) and `paneMaterial` (glass with tint and opacity
  per vertex, reflections kept at full strength) in `carModels.ts`.
- `vehicles/priusBody.ts`: the Prius's surfacing (bonnet creases, shoulder ledge, door sweep, arch flares) as
  `BodySpec.relief`, and every outline once, used for the cut, for the baked artwork of the lighter levels and
  to place the parts: slim headlamps (projector in a chrome bezel, reflector, amber strip, light guide down the
  tick), LED pods, slot and intake with slats, tall tail lamps with light guides and a clear section, the
  upright glass under the spoiler, plate recesses, handle scoops with grip bars, door / bonnet / tailgate /
  bumper / fuel-flap shut lines, screen borders and pillar appliques as cut gloss black.
- `BodySpec.fineBelt`: the belt chart and the texture's u by true arc length, so artwork on the nose and tail
  faces is to scale and keeps its texel density (the Prius only; other styles are sampled as before).
- Material swatches in the last rows of the baked maps (`SW`, `swatchUV`): lamp internals, trim and seals are
  part of the body mesh and its one material, and glow with the lamps at night. No texture was added.
- Wheels: flush silver aero cover with ten vents and a centre cap over the steel wheel's nuts and brake disc,
  rim lip, tyre with shoulder blocks, three grooves and the size moulded in the wall (right-side wheels get a
  mirrored copy so it reads).
- Paint: orange peel as a procedural wobble of the lacquer normal (all car bodies); a dirt layer on the taxi
  (film low on the body, spray behind the wheels, speckle, stone chips on the nose, rain streaks).
- Cabin: lining with open window apertures (pale headlining, dark below), so you can see out; the Prius's
  centre instrument strip with lit figures, upright centre screen, taxi meter with red figures, booking screen
  on a mount, card reader and printer. The driver is the game's everyday local; hands on the rim (sheet).
- Mirrors as rounded pods on a foot under the sail, with glass and repeater.

Numbers (one taxi, no driver): near 75.7k triangles (skin, inlays and painted parts 38k; glass 9k; cabin and
trim 10k; four wheels 15k; rest sign and plates), mid 4.8k, far 428. Draw calls near 12, mid 7, far 7.
Textures 7, 24.9 MB, as before; no material has more of its own than it had. The near level is a little over
the 50-70k asked for.

Hooks: wheel nodes, `userData.front`, rotation order, `zbDoorInfo`, `zbCockpit`, `zbSteeringWheel` /
`zbSteeringColumn`, `near` / `far`, `vehicleKind`, `driverDoorSpan` and `doorGlazing` are unchanged (the door
shut lines are cut straight at the planes the door rig uses). Changed or added:

- The taxi's glass mesh uses `paneMaterial()` and carries an rgba `color` attribute; `StyleAssets.glassMat`
  says which material a style's glass wants (`sedan.ts` and the parked fleet in `vehicles.ts` read it).
- Right-side taxi wheels use their own geometry object (mirrored lettering); `wheelGeometry` has a `mirrored`
  argument and an `'aero'` design.
- Prius wheel-arch radius 0.385 -> 0.368 m, nose and tail plan slightly squarer, nose bottom lower; axles,
  wheel radius, length, width and height as they were.
- `loftGeometry` holds the underside's texture row just past the sill for every style (same colour as before).

Still short on the taxi:

- The nose is still too round and soft: the real bumper has hard vertical creases at the pods, a sharper beak
  and a longer, flatter bonnet; the tail's corners and the crease under the glass are softer than the car's.
  Creases can only be as sharp as the 5-6 cm base grid lets them shade.
- Tail lamps are flush lenses; the real ones stand proud as sculpted fins. The lamp's dark upper lens and
  the exact split of red and clear are approximate.
- Headlamp internals are simplified (one projector, a flat reflector shelf).
- Shut lines have no rolled edge (walls are dark, 8 mm deep, no floor). Door seals are not modelled apart from
  the window rubber. The baked artwork still draws the same lines for the lighter levels, about 3 mm a texel.
- The wheel cover is flat with slim vents, read from a motion-blurred photograph; the vent pattern is a guess.
  No brake dust on the wheels; dirt is the same on both sides of the car (one mirrored layer).
- Seats, console and door cards are still soft-edged boxes; no seat-belt, no stitching. The cabin was not
  checked against a photograph (none of a Prius taxi cabin in the set).
- The cut body is the taxi's only: a privately painted Prius in the parked fleet gets it too, but saloons,
  SUVs, the police car, van and lorry are as they were.
- Not run in the full game or at night in this pass: type check, the two scripts, the build and viewer stills.
- Near level 75.7k against the 50-70k asked.

### Driver pose, every vehicle type

Checked in the viewer with the driver the game seats (an everyday local in cars, the uniformed captain in
buses): both hands closed on the rim in the double-decker, single-decker, taxi, saloon, executive saloon,
SUV, hatch, lorry and police car. In the MPV and van the fixed interior camera sits inside the dashboard, so
the hands are only partly in view there; not confirmed. In the cars the driver sits low: from the front
only the top of the head clears the scuttle. Not corrected in this pass.

## First pass (before photographs were available)

Render your own: `node tools/vehicles/capture.mjs out/vehicles [vehicles] [cams] [lod]` (headless Chromium,
software WebGL), then `python3 tools/vehicles/sheet.py`. The viewer is `tools/vehicles/viewer.html`.

## Triangle budgets and why

| Vehicle | near | mid | far | Reason |
| --- | --- | --- | --- | --- |
| Double-decker | 160k (65k without the cabin) | 27k | 350 | The walk-in two-deck cabin (seats, poles, linings, stairs) is about 90k of the near level and is only drawn within 45 m, for at most one or two buses. Outside it the hull and fittings are 65k. |
| Single-decker | 105k (55k without the cabin) | 23k | 250 | As above, one deck. |
| Cars, taxi, van | 47-50k | 7-9k | 430 | Near is one or two cars round the player; mid is the coarse body with lighter wheels; far (past 90 m) is a low hull and drum wheels. |
| Lorry | 66k | 38k | 38k | Not yet given lighter levels (see below). |
| Police car | 49k | 49k | 49k | Always drawn in full, as before (there is one). |

The double-decker near level is above the 60-90k suggested in the brief. The cabin was already 130k before
this pass; seat shells, poles and seat backs were thinned to make room for the exterior. Getting under 90k
with the cabin in view needs the seats rebuilt at about half their current count of triangles.

Near-level triangles before this pass: double-decker 136k, single-decker 75k, cars 31-33k, lorry 48k, police car 32k. Before, buses had one lighter level (20k, cabin dropped) and cars one (13k); there was no far level.

## Draw calls and textures (near level, one vehicle, no driver)

| Vehicle | calls before | calls after | textures before | after | texture memory before | after |
| --- | --- | --- | --- | --- | --- | --- |
| Double-decker | 38 | 44 | 9 | 12 | 32.9 MB | 33.7 MB |
| Single-decker | 35 | 41 | 8 | 11 | 26.0 MB | 26.8 MB |
| Taxi | 11 | 12 | 7 | 7 | 24.9 MB | 24.9 MB |
| Saloon and the other cars | 10 | 11 | 5 | 5 | 9.1 MB | 9.1 MB |
| Lorry | 12 | 13 | 6 | 6 | 9.1 MB | 9.1 MB |
| Police car | 16 | 17 | 6 | 6 | 24.1 MB | 24.1 MB |

No material gained a texture of its own beyond one: the destination boards are one small texture each on an
unlit material; everything else added is vertex-coloured geometry on the existing palette material (two
tiny lookup textures). Far level: bus 4 calls, car 7.

## Names, pivots and hooks (for the newer driving branch)

Kept as they were: each wheel is a child of the vehicle group with `userData.front` true / false,
`rotation.order = 'YXZ'`, steer about y and spin about x, position at the hub; `group.userData.zbDoorInfo`;
`userData.isBus`, `halfLen`, `halfWid`, `driverDoor`, `zbBus.doors`, `zbBus.screens`; the `busInterior`
group; `near` / `far` lists on cars; `vehicleKind`.

Added:

- `group.userData.zbCockpit`: the driving position (steering-wheel node, hip point, pedal points).
- `zbSteeringColumn` (holder with the rake) and `zbSteeringWheel` (turns about its local z). The wheel
  carries `userData.zbNoDent` and `userData.zbDoorPart`, so the crash-dent pass and the door splitter leave it.
- `zbDoorInfo.seat` is now set per body style (it was read by the engine but never set).
- `zbBus.setLod(0 | 1 | 2)` and `BusParts.setLod`; `SedanParts.setLod` (optional).
- Bus meshes are now named (`busBody`, `busSides`, `busEnds`, `busDetail`, `busGlass`, `busLampGlow`, ...).
  `busLampGlow` carries `userData.zbLamp`.

Changed:

- Bus wheels use the shared palette material instead of their own; drive and tag wheels are a twin (the
  inner tyre is part of the same mesh, extending inboard of the hub).
- The bus `seatBones().hips` now finds the `Pelvis` bone (it matched nothing before, so seat height used a
  fixed 0.95 m). Seated people sit a few centimetres differently.
- The lower-deck floor stops at the wheel housings, and the housings are open toward the wheel.
- The bus end artwork has real openings for lamp units and destination boards; the lamps are no longer in
  the end texture's glow map.

Not merged with the driving branch in this pass: it was read for the hooks above, not built against.

## Hero taxi (opt-in)

**2026-12-09: `?heroTaxi=1` now loads the car built in Blender** (`docs/pipeline/BLENDER_VEHICLES.md`,
`src/game/vehicles/hero/gltfTaxi.ts`, three GLB levels in `public/models/hero/`, sheets in
`docs/playbook/shots/herocar/`). The code-built car described below stays available as `?heroTaxi=ts`.

The code-built Prius of `src/game/vehicles/hero/` (see `HERO_METHOD.md`) can stand in for the game's blue
taxi. It is **off by default**. Sheet: `shots/hero/hero_lods.jpg`.

**The switch.** Add `?heroTaxi=1` to the game's address. The hook is three places, all commented:

- `src/game/sedan.ts`: `heroTaxiReady()` fetches `vehicles/hero/game.ts` (a separate chunk of about 240 kB)
  only when the parameter is present, and the first line of `buildSedan()` hands the blue Prius taxi
  (`style: 'prius'`, `livery: 'cdg'`) to it once it is ready. Without the parameter the promise resolves at
  once, the module is never fetched and `buildSedan()` is as it was.
- `src/game/GameEngine.ts`: one line, `await heroTaxiReady()`, before the fleet is made.
- `src/game/vehicles/hero/game.ts`: the adapter. It returns what the lofted taxi returns: a group whose four
  road wheels are direct children (`userData.front`, steer about y, roll about x, right-hand ones mirrored),
  `userData.zbCockpit` (the shared driving position; the hero steering wheel turns about its own z on a
  holder named `zbSteeringColumn`), `userData.zbDoorInfo`, and the two front doors as ready-made door rigs on
  their real hinges (`userData.zbDoorRig` the driver's, `zbDoorRigL` the other), so the entry sequence
  opens the hero door instead of cutting one out of the body.

**Levels of detail** (`lod.ts`; `buildHeroTaxi({ lod })`). One set of surfaces serves all four: the skin is
tessellated at the level's tolerance (normals come from the surface, so reflections do not move), parts are
dropped by `maxLod` (set by the builders, or by name in `lod.ts` where they do not), fixed-density parts are
thinned by vertex clustering (`simplify.ts`), and the survivors are merged by node and material. Below
level 0 plain materials are folded into one vertex-coloured material.

| Level | For | Skin tolerance / longest edge | Triangles | Draw calls | Geometry | Textures |
|---|---|---|---|---|---|---|
| 0 hero | the one hero taxi nearest the camera within 9 m (the car the player is in or beside) | 1.5 mm / 100 mm | 599,155 | 265 | 26.8 MB | 40.4 MB (34) |
| 1 near | to 28 m | 5 mm / 200 mm | 72,214 | 58 | 2.8 MB | 25.5 MB (19) |
| 2 mid | to 75 m | 16 mm / 400 mm | 14,538 | 16 | 0.61 MB | 14.0 MB (4) |
| 3 far | beyond | as mid, then clustered on a 12 cm grid | 1,934 | 4 | 0.08 MB | 1.0 MB (1) |

Counted by `npx tsx tools/vehicles/hero/lodstats.ts` as the game builds them (merged, no shadow casters).
Geometry is vertices x attribute bytes plus indices; textures are width x height x 4 x 4/3. Built once and
shared by every hero taxi: all four together are 30.3 MB of geometry and 42.7 MB of textures (levels share
textures; the livery atlas, 2048 x 1024, is 10.7 MB of it, and each car adds its own plate, 0.3 MB).
The numbers move a little whenever a builder changes; run the script.

- Level 0 carries the near level's tyre (grooved, no tread blocks or sidewall lettering) to stay inside
  600,000. `tyres: 'full'` gives 726,440. The workshop's studio build (no `lod`: skin at 0.15 mm, full
  tyres, unmerged) is 1,188,891 triangles in 432 meshes and is for stills.
- What each level drops: 1 the rolled hems, gap floors, jambs, door seals, glass thickness, brake parts,
  intake slats, button legends; 2 the cabin down to seats and dashboard, lamp optics, wipers, glass seals,
  emblems, plate frames, every metal's shine; 3 the cabin, livery, plates, see-through glass and turning
  wheels (they are baked into the body).
- **Texture units.** No hero material uses more than 2 textures of its own (colour and normal map, colour and
  emissive map, or the plate's colour and bump map); the limit is 5, since the engine's lights, shadows and
  environment take about 10 of the 16 units. Level 0 has 89 materials, 31 of them textured; the paint, glass
  and tyre shaders use none. `lodstats.ts` lists every texture of every material.

**Costs.** Levels 3, 2 and 1 are built before the fleet (about 10 s of main-thread work in headless
Chromium, in steps); level 0 follows in the background (7 to 8 s, the longest single step about 3 s) and until
it is there the nearest taxi stays at level 1. The hero taxi casts its shadow from the lofted Prius's coarse
body, so none of its own triangles enter the shadow pass.

**Checked in the running game** (`tools/vehicles/hero/gamecheck.mjs`, headless Chrome with software
rendering): the three blue taxis are swapped; with the player beside the parked taxi it shows level 0 and no
other car does; F opens the hero driver's door on its hinge and seats the player; the four wheels roll, the
front pair steer, the steering wheel and the brake hubs turn with them; F gets out; with the flag off there is
no hero taxi and the module is not loaded.

**Limits.**

- Only the blue taxi. The yellow one stays lofted (the hero paint and livery are blue), as does every other car.
- Not measured on a real GPU: frame rate, the pause when level 0 first shows (its shaders compile then), the
  time added to loading. Popping between levels was not watched in motion; the switch is instant, with 12 %
  of slack so a car on a boundary does not flicker.
- The driver's body in the hero cabin was not seen (the glass mirrors the sky from the chase camera); only the
  numbers were checked (wheel hub, hip and feet are the game's own driving position).
- No crash dents or broken glass on the hero taxi (its geometry is shared and is marked `zbNoDent`). Its
  lamps do not follow the game's night switch; the roof sign is always lit.
- Rear doors, bonnet and tailgate are hinged at level 0 but nothing in the game opens them.
- Level 0 goes to the taxi nearest the camera, not to a "player is inside" flag.
- The by-name rules in `lod.ts` (`MAXLOD_RULES`) must follow the builders' part names.

### Judging the hero taxi beside photographs (2026-12-09)

Sheets: `shots/hero/hero_studio.jpg` (the assembled car through the two solved photograph cameras, beside
the photographs) and `shots/hero/hero_interior.jpg` (the cabin beside the dated cabin photographs of
`refs-lookonly` set9/prius_interior). Each states a score out of 10 and the gap to 10.

- **Roadside set** (`tools/vehicles/hero/street.ts`, `env=street` in the hero viewer; workshop only, not in
  the game). Asphalt with worn lane lines and double yellow lines, a granite kerb, a paved footpath behind a
  green pedestrian railing, a verge with trees, slab blocks beyond, and a sun (`sun=azimuth,elevation,power`).
  The car's reflections are a cube map photographed from the car's own place in that set. Sun to sky is set
  near 5:1 on the road (sun 9, sky 0.45). The set is a backdrop: its trees and blocks are crude and are named
  as such on the sheet.
- **Panes that were opaque.** The black printed band round the windscreen and the rear glass was asked to be
  50 and 40 mm wide, but a chart outline only knows its distance out to 30 mm (the size of its hash cells), so
  the band covered the whole pane and both looked like dark sheets. The bands are now 28 and 26 mm and the
  cabin is seen through both. Anything else cut with `inset(<chart outline>, d)` must keep `d` under 30 mm.
- **Glass.** How much a pane hides of what is behind it is now its Fresnel reflectance (4 % face on, rising
  toward grazing), not the brightness of whatever it reflects; the side and rear tint is lighter (0.34).
- **Shut lines in the shadow.** In a still the sun drew every 3 mm gap as a bright thread across the car's
  shadow. The studio build (no `lod`) now carries `shadow_hull`: the skin less its glazing, 6 mm behind the
  panels, drawn to nothing and casting the shadow (about 28,000 triangles; not in any game level, where the
  hero taxi's shadow comes from the lofted body as before). It does not follow an opened door.
- **Cabin rebuilt against photographs** (`dash.ts`, `doorCards.ts`, `cabinLight.ts`, `seats.ts`, `interior.ts`):
  tiered dash with the long centre instrument hood, floating tapered stack, pale shift panel with the blue
  knob, three-spoke wheel with the pale lower spoke, moulded door cards on the door nodes (armrest, pull,
  release, switch pack, speaker grille, pocket). Proportions are ratios read off the photographs (about
  +-10 %; no cabin camera was solved). Level 0 draw calls rose from 219 to 265, largely the occluded twins
  of the shared materials; folding the occlusion hook into `heroMaterial` would win about 25 back.
- **Cabin light** (`cabinLight.ts`). The cabin and the opaque body are voxelised at 3 cm and each cabin vertex
  gets its share of sky over 98 directions, written into the vertex colour the car already carries, so
  footwells and the under-dash go dark with no texture and the value survives merging and clustering.
  Baked with the doors shut (1.0 to 1.5 s at level 0); `?cabinAo=0` in the viewer turns it off. Interior
  stills now need exposure about 4. Wear (dash dust, screen prints, sill scuffs, polished bolster, mat heel
  patch) is procedural from the vehicle-space position.
- **Paint noise names.** The paint and glass shaders use their own `heroH` / `heroN` / `heroG`; they do not
  share a name with the world's occlusion shader or with the `zbCarHash` / `zbCarNoise` pair of the lofted
  cars, so the clash fixed on `am-vehicles` cannot occur here.

## Still short of the bar

- Reference: nothing was compared with a photograph.
- Car bodies: still the lofted shell with baked artwork. Lamps, grilles, shut lines and badges on cars are
  still painted, the glass is a cut-out of the shell with no thickness, and the body surfacing is unchanged.
  This pass gave cars real seats, dashboard, console, steering wheel, column, pedals, door cards, deeper
  wheels with calipers and tread, wiper arms, a belt moulding, exhaust and underside. Side by side the car
  exteriors look almost the same as before.
- Buses: the sides are still flat liveried skins; shut lines on the skirt are thin raised strips, not cuts;
  no door-leaf seals or handles were added; the staircase, stop buttons, bells and poles are as they were.
- Driver: the hands follow the rim to about 77 degrees of wheel and then the rim slides through them (no
  hand-over-hand). The thumb closes only roughly. Checked on one male body in the viewer's bind pose, not
  in the running game with its idle clip, and not on a female body.
- Passengers: hands-on-lap added for seated bus passengers; not rendered or checked.
- Lorry and police car have no lighter levels. Parked instanced cars keep their old far mesh.
- Materials: bus paint is now lacquered (clear coat); car paint, glass and rubber are as they were. No
  normal maps, no dirt on cars.
- Nothing was run in the full game: checks were the type check, the two scripts, the build and stills.
