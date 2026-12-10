# Vehicles: what was rebuilt, numbers, what is still short

Sheets are in `shots/`. Raw numbers: `stats-before.json`, `stats-after.json`. Photographs, citations and
measured dimensions: `REFS.md`.

## Second pass (against reference photographs)

| Vehicle | State | Sheet |
| --- | --- | --- |
| Double-decker | Rebuilt as the Alexander Dennis Enviro500 MMC (facelift), measured from photographs; second pass on glazing, livery, rear, detail, dirt and seats | `shots/bus-double_pass2.jpg`, `shots/bus-double_pass2-details.jpg`, `shots/bus-double_pass2-cabin.jpg` (first pass: `shots/bus-double_before-after.jpg`, `shots/bus-double_driver.jpg`) |
| Single-decker | Rebuilt as the Mercedes-Benz Citaro (two-door rigid) from photographs; second pass on proportions, glazing, front, lamps, livery, rear, detail, dirt and seats | `shots/bus-single_pass2.jpg`, `shots/bus-single_pass2-details.jpg`, `shots/bus-single_pass2-cabin.jpg` (first pass: `shots/bus-single_before-after.jpg`) |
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

Triangles: near 122k (79k without the walk-in cabin: detail 37k, four wheels 21k, glass 8k, skins and body
13k; cabin 43k, down from 47k), mid 31k, far 276. Draw calls near 41, mid 27, far 4. Textures near 12 (the
liveried sides, the ends, two destination boards, the cabin atlases, the shared orange-peel normal map); no
material has more than two of its own (a skin: its artwork and the orange-peel map). Before this pass: near
106k (58k without the cabin), mid 29k, far 264.

Second pass (sheets `shots/bus-single_pass2.jpg`, `-details.jpg`, `-cabin.jpg`), built with the
double-decker's methods (`bus/busPanels.ts`; the Citaro's own layout in `bus/citaroLivery.ts`, its glazing
and flat artwork in `bus/citaroExterior.ts`):

- Proportions re-measured (see `REFS.md`). The roof skin is 2.92 m up, not 3.08 m: 3.08 m is the type's
  height over the air-conditioning pod. The body was 0.16 m too tall. Roof edge radius 0.07 m (was 0.2),
  front dome 0.17 m (was 0.3). The exit door moved back to stand between the body pillars just ahead of the
  rear wheel arch (6.25-7.6 m from the nose; it was 5.75-7.0 m); the cabin plan follows it (same 37 seats).
- Glazing. The side band, the windscreen with the destination box, the glazing round both front corners and
  the rear upper panel are cut out of the skins; one tinted glass sheet sits 9 mm inside, and behind it a
  black backing with the clear openings in it. The band is clear from the sill (1.35 m) to 2.45 m with an
  opaque black strip above it to the roof edge, as photographed; panes sit on the measured pillars (1.95,
  3.55, 5.0, 6.1, 7.6, 9.3, 10.45 m). Tint: saloon 0.93, cab 0.84, windscreen 0.64, door leaves 0.8; clear
  from a seat.
- The front. The screen pillars are slim body-colour strips on the corners; the glass carries on round each
  corner (the cab window offside, a quarter light ahead of the front door on the kerb side). On the offside
  the foot of the glazing drops 0.33 m down a steep diagonal into the cab window, which has a sliding pane
  in a frame under a fixed light. The foot of the mask is a shallow curve with the two-part stripe (white
  line over a silver-grey band) under it, corner to corner. The centre of the nose is a pressed-in panel
  (real geometry: set back 17 mm with a chamfer all round), the bumper line and corner sections under it.
- Lamps: swept glass clusters low on the corners, pointed toward the centre: a bright tray behind a clear
  cover with a side lamp, a projector with a lit ring, a main-beam reflector and the amber indicator.
- Mirrors as photographed: kerb side a thick arm sweeping forward and down from the roof corner to a tall
  head; offside a shorter head on a stub off the pillar. Two pantograph wipers parked level across the foot
  of the screen from spindles near the corners.
- Livery layout: stripe under the glazing (broken by the doors on the kerb side, stepping up 0.13 m over the
  engine bay and running round the rear), the mark under the stripe ahead of the exit door with the
  wheelchair sign after it. Colours, mark, tagline, sign, display and route are the game's.
- Stripes, shut lines, the bead where paint meets glass, pane joints, door seals and door jambs are thin
  geometry. Side repeater ahead of the front arch, low markers, grilles behind the rear axle (a small one
  kerb side, the tall engine-bay one offside), filler flap, towing-eye cover.
- Roof: the front pod nearly the full width with steep sides from 0.95 to 4.7 m, the aft one 8.1-9.5 m.
- Rear, as the fleet treats its rears (photographs of other models): glazed upper panel with the window and
  the route number behind the glass, the stripe carried round, the mark with its tagline on the engine
  door, lamp stacks on the corners under clear covers, the yellow plate low in the bumper in a dark recess.
- Wheels: dull grey steel on the steer axle with red loose-nut pointers, a brighter dished wheel on the
  drive axle, sidewall lettering blocks between moulded bands.
- Dirt painted into the skins: road film, the plume behind each wheel, brake dust round the arches, rain
  runs under the stripe, soot under the grilles, a few stone chips. Orange peel in the clear coat.
- Seat fabric (owner's decision, after the second pass): the single-decker carries exactly the double-decker's
  seat fabric - the pale blue `lta` moquette (`#9db9d6`) with red priority seats (`#9b3a4d`), the same canvas
  texture and pattern scale, the same priority rule (the first two lower-deck rows, and the folded seat in
  the wheelchair bay). The blue / mauve / red weave of the older fleet is retired. Both schemes take the
  values from one shared constant in `bus/busInterior.ts`. Seat shapes unchanged. Sheet:
  `shots/bus-single_pass2-cabin.jpg` (before / after, with the double-decker from the same cameras).
- Cabin (floor and steel poles untouched, owner's decision): the moulded seat of
  `bus/busSeatsDouble.ts` in place of the rounded blocks (instanced, 380 triangles a seat against 530),
  bell pushes with a raised lip, cable gland and a small stop lamp, light strips broadened in a slim
  aluminium frame, two framed inspection covers in the gangway floor. Door glass tinted as the saloon's.
- Far level: the dark core reaches forward behind the cut-out front, so the hull does not look hollow.

Changed for the driving branch to know about: nothing in names, pivots or hooks (mesh names, wheel nodes,
`userData.front` / `axle`, `zbBus`, `busInterior`, `driverDoor`, door leaves, `busLampGlow` with
`zbLamp`). Values that moved: `BUS_DIMS.single.H` 3.08 to 2.92; `LAYOUT.single` (bands 1.35-2.45,
`doorTop` 2.42, exit door 6.25-7.6 m, so its leaves and `busPlan('single').doors[1]`, the wheelchair bay
and the rear steps sit 0.5-0.6 m further back); `ROOF_R.single`, `DOME.single`. Length, width, axles, wheel
positions and the front door are as they were. `CITARO_VENTS` became `citaroVents(kerb)`;
`CITARO_PILLARS` is new; the old block seat geometry is gone from `busInterior.ts` (both types use
`busSeatsDouble.ts`); the skins' dirt function takes an optional `chips` count (the double-decker's
result is unchanged: its front and rear three-quarter renders match the earlier ones to within 4 pixels).

Still short on the single-decker:

- Length, width, overhangs and wheelbase are still the O530's figures as recalled. The photographs agree
  with them to about 0.2 m by ratio, which is the limit of that method; not read from a document.
- No photograph shows a Citaro's rear. The treatment is the fleet's, from other models; the window's size,
  the lamp arrangement (four round lamps in a stack on each corner), the engine door and its vent are the
  type's as recalled and are not checked.
- No photograph shows the offside in lush green (the offside photographs are in older colours). That the
  stripe follows the cab window's dip, where the mark sits on the offside and that the sill steps up at the
  rear on that side too are carried over from the kerb side.
- Glass has no visible edge thickness. Shut lines, seals and joints are strips on the surface, not gaps.
  Only the nose's centre panel is pressed into the skin; the bumper's corner sections, the dome and the
  skirt flaps are flat skins with lines on them.
- Lamp units are generic round ones in a plain tray; the real cluster's reflector shapes and the fluted
  indicator lens are not matched. The lamp cover is flat glass on the skin's curve.
- Doors are the game's sliding framed leaves; the real ones are inward-gliding with their own shape.
- Through the windscreen the cabin reads brighter than in the photographs (the cabin's fill light).
- In the viewer's plain surroundings the glass and lacquer have little to reflect. Not judged in the street.
- Wheel radius (0.5 m against 0.48 m), skirt height (0.32 m against about 0.28 m) and the black arch lips
  are the shared values. The front hub is a plain dome.
- Not added because the game never had them (listed in `REFS.md`): operator name, the maker's star and
  model script, the side destination display in the first kerb-side pane, hazard triangles on the mirror
  heads, the stickers by the doors, the speed disc on the rear.
- Cabin: there is no photograph of a Citaro saloon or cab in the set, so nothing inside is checked against
  one. The seat is the double-decker's shape. The floor's colour and flecks were left alone, so "floor
  texture" amounts to the two framed covers. No notices were added beyond those already there. Poles,
  linings, straps and the cab are the first pass's.
- Near level 122k with the cabin in view (it was 106k): the exterior grew by 21k, the cabin shrank by 4k.
- Mid and far were rendered and looked at once each (front and rear three-quarter); the far level's lamp
  openings are see-through holes.
- Not run in the full game: type check, the two scripts, the build and viewer stills only. The moved exit
  door changes where passengers board and stand; that was checked in stills, not by riding.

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

## Hero taxi (opt-in)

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

**Costs.** Level 3 is built before the fleet (about 2 s); levels 2 and 1 follow in steps behind it, and the
loading's GPU warm-up waits for them (never past 23 s), so none of them is built in play. Level 0, for the one
taxi within HERO_DIST, is built the first time a taxi comes within 25 m of the camera, a step on each quick
frame (about 4.5 s of work in node, no step over about 0.6 s); until then that taxi shows level 1. The hero taxi casts its shadow from the lofted Prius's coarse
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
