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

### Police car (Toyota Corolla Altis E210)

Sheet: `shots/police-car_pass2.jpg` (before / after / photograph: front and rear three-quarter, side, headlamp
and grille, light bar, tail, wheel, markings from above, two interior views). The markings, plate, badge and
the light bar's layout, colours and flashing are the game's, unchanged (compare the side and from-above rows);
where the photographs differ they are listed in `REFS.md`.

The game's police car was the plain `sedan` body. Of the photographed cars that body is closest to the 2019-on
Corolla Altis (E210): a low nose with slim lamps joined across by a thin bar with the badge on it, a large
lower grille carrying the plate, pods at the bumper corners, a fast rear screen onto a short boot, and slim
tail lamps that reach into the boot lid. It is now that car, as its own body style `altis` (used only by the
police car, so the private saloons are untouched).

What was built:

- `vehicles/altisBody.ts`: the car's surfacing (bonnet crown between two creases, shoulder crease from the
  headlamp tip through the handles into the tail lamp, the crease low on the doors, arch flares, the bumper's
  step) as `BodySpec.relief`, and every outline once, used for the cut, the baked artwork of the lighter
  levels and to place the parts. Cut into the skin with the taxi's panel cutter (`carPanels.ts`): windscreen,
  rear screen and three panes a side sunk in rubber with printed borders, pillar appliques and the sail panel;
  slim headlamps behind clear covers (two projector lenses in bright bezels, a main-beam bowl, light guide
  along the lower edge, amber strip toward the wing); the gloss bar across the nose with its bright lower
  strip and the game's plain badge; the lower grille as a real opening with nine slats and the plate on a
  backing; the corner brackets with a fog lamp (lens in a bright ring) at each foot; tail lamps with two
  light-guide lines and a clear reversing section; the garnish across the lid with its bright strip; rear
  reflectors; plate recess; handle scoops with grip bars; door, sill, bonnet, boot lid, bumper and fuel-flap
  shut lines as real gaps.
- The body spec (`ALTIS` in `carModels.ts`): blunter nose in plan, the bonnet edge low and nearly level over
  the lamps, the nose leading at the top of the grille, fast rear screen, short high boot with a lip. Length,
  width, wheelbase, wheel size and the seat position are the saloon's, unchanged.
- Wheels: a sixteen-inch alloy with five split spokes on a dished face, open hub with the five nuts round a
  centre cap, rim lip, disc and caliper behind, a dusty barrel, on the lettered tyre (205/55R16 91V; the
  right-side wheels get the mirrored copy so it reads).
- Light bar, same layout and colours as before (blue on the driver's side, white centre, red on the left,
  smoked cover): now a tray with an aluminium edge and end caps on two rubber-footed brackets strapped to the
  roof edge, and inside the cover three LED modules to the front and three to the rear on each side plus one
  at each end, each a bright reflector tray in a frame with a row of optics; two white takedown modules each
  way in the middle. The optics, their lens strips and the coloured filter over them are the two flashing
  materials, so the chase code lights them exactly as it did the old blocks. Aerial on a sprung base; the
  camera dome on a ring.
- Cabin (through glass with thickness and from inside): lining with open window apertures, the saloon's
  dashboard, a data terminal on an arm beside the console (map, job list, status bar), the radio's control
  head with a lit display and a fist microphone on a coiled lead, a lights-and-siren switch box ahead of the
  selector, a forward camera by the mirror, door cards with armrests, pulls, speaker grilles and pockets on
  all four doors, front seat belts.
- Paint: the taxi's dirt layer (film low on the body, spray behind the wheels, speckle, stone chips, rain
  streaks) under the markings; orange peel in the lacquer as on every car body.
- Three levels, where there was one: near as above; mid is the coarse body with the baked face and tail,
  light wheels and the bar as plain blocks; far is a low hull, drum wheels, no plates or cover. The car picks
  its own level from the camera distance (mid past 45 m, far past 95 m, with a little slack so it does not
  flicker); `setLod` forces one.

Numbers (one car, no driver): near 80.0k triangles (skin, inlays and painted parts 36k; glass 6.6k; cabin and
trim 12.9k; four wheels 17.5k; steering wheel 2.4k; light bar and plates 1.7k; the hidden shadow body 2.2k), mid 7.0k,
far 642. Draw calls near 16, mid 12, far 10 (it was 17 at every distance). Textures 6, 24.1 MB, as before; no
texture was added and no material has more of its own than it had. The near level is over the 50-70k asked.

Hooks: `buildPoliceCar(plate)` still returns `group`, `wheels`, `red`, `blue`, `barY`, `bar`; the bar group
is where it was (roof centre at z = -0.35, turned by pi) so the chase code's glow sprites hang as before; the
two lens materials are still one `MeshBasicMaterial` per colour per car. Wheel nodes, `userData.front`,
rotation order and positions are unchanged, as are the cockpit nodes and the seat position (the engine's
`driverSeatOrigin('sedan')` for a stolen police car still lands on the seat). Changed or added:

- `PoliceCarParts.setLod(0 | 1 | 2)`; the car now changes level by itself (it was always drawn in full).
- Body style `altis` added to `ModelStyle` (`SPECS`, `STYLE_CFG`, glazing); wheel design `'alloy'`.
- The glass mesh uses `paneMaterial()` with an rgba `color` attribute, as the taxi's does.
- Right-side wheels use their own geometry object (mirrored lettering).
- The static bar parts are one mesh on the shared palette material (they were two meshes on two materials of
  their own); the white centre no longer has its own material.
- Wheel-arch radius 0.40 -> 0.385 m; plate heights follow the new body (front 0.44 m in the grille, rear
  0.795 m in the lid).
- The viewer seats a body in the force's blue for `v=police` (it seated an everyday local). In the game a
  pursuing car has no one modelled at the wheel; the officer appears when he gets out. That is unchanged.

Still short on the police car:

- It is recognisably the E210 in its lamps, bar, grille, brackets and tail, but the body under them is
  still the loft: the real nose is sharper and longer with hard creases down the bumper corners, the wings
  stand prouder over the wheels, the sill has a moulded skirt, and the rear bumper has a deep horizontal step
  and upright corner creases. The real glasshouse kicks up at the rear door; this one's belt is straight.
- Tail lamps are flush lenses with two light lines; the real ones are sculpted, with a dark upper lens and a
  C-shaped guide. Headlamp internals are simplified (two round projectors, where the real lamp has a row of
  small square ones).
- Door mirrors are the taxi's pod on a foot; no black base, no fold line. Wipers are flat bars. No door
  seals beyond the window rubber; shut lines have no rolled edge.
- The wheel is read from the force's older Altis (a five split-spoke alloy); spoke section and the cap are
  approximate. Brake dust is a tint in the barrel only. Dirt is the same on both sides.
- Near level 80k against the 50-70k asked.
- The bar's modules are a plausible generic LED bar, not a named product; no cable into the roof. The bar
  does not cast its own shadow on the roof (it did not before).
- Cabin: seats, console and dashboard are the saloon's soft-edged boxes; the terminal's screen is a few flat
  colour blocks; no stitching, no cage or rear-seat fit-out. No photograph of a patrol car's cabin was in the
  set, so the fit-out is from general knowledge, not checked against one.
- The red slash on the front wing now runs a few centimetres up over the wing's edge (the edge is lower on
  this body than on the old one), with a ragged top as before.
- Not run in the full game or at night in this pass: type check, the two scripts, the build and viewer
  stills only. The level switching by distance was exercised only through `setLod` in the viewer.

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
| Police car | 80k | 7k | 640 | Rebuilt as a cut body with a fitted cabin and bar (second pass); it now has the same three levels as the taxi, chosen by distance. |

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
| Police car | 16 | 16 (second pass; mid 12, far 10) | 6 | 6 | 24.1 MB | 24.1 MB |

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
