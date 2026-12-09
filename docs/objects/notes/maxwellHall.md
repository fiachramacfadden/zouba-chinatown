# 12. Maxwell Food Centre hall (`maxwellFloor`, `maxwellStall`, `maxwellAisle`)

One hall, taken in depth: the floor, one stall bay as a parametric builder applied to every stall,
what hangs under the roof, the fixtures, and static dressing. Sheets:
`docs/objects/shots/maxwellFloor.jpg`, `maxwellStall.jpg`, `maxwellAisle.jpg`. References:
`docs/objects/REFS.md`, section 12.

## What the real hall is made of (eight photographs, 2024-05-14)

Sizes are ratios off the photographs with a stool seat (31 cm), a table (1.0 m) and a standing
adult (1.65 to 1.75 m) as the units. "File" is the number in the Commons title, 2024 (04) to (11).

| Element | In the photographs | Estimate |
| --- | --- | --- |
| Roof structure | Steel trusses painted orange (a red-orange, like red oxide with more yellow), not dark: flat bottom chord, pitched top chords, verticals and crossed diagonals in light angle sections, square gusset plates at every node with visible bolts; a truss at every stall division. Purlins the same orange. Files 04 to 11 | bottom chord about 4.6 to 5.0 m above the floor; trusses about 3 m apart; span about 16 m |
| Roof covering | Grey corrugated metal sheet, seen from below between the purlins, darker than the sky; strips of translucent sheet let daylight in near the ridge and at the eaves (bright bands in files 05, 10, 11) | sheet reads mid grey (about 45 to 55 percent) in shade; never brighter than the trusses except where translucent |
| How light enters | Open sides and ends (the far end of every aisle is blown out), translucent roof strips, and the stalls themselves: lightbox fascias, lit menu boards and tube lights under each fascia. Pendants are on by day but add little | |
| Columns | Orange square steel columns at the stall line, one every second stall, running up to the truss; notices and a fire-alarm sounder fixed to some (files 05, 06) | about 20 cm square, about 6 m apart |
| Floor | 30 cm glazed ochre tiles with dark joints in the seating field; red-brown tile bands along some stall fronts between single rows of pale cream tile; red-brown end bay with cream bands; a slotted drain grating at the foot of the stall fronts; one recessed access cover | see `hawker/hallFloor.ts` and the floor sheet |
| Stall bay | Masonry cubicle open to the aisle. Beige-tiled pilasters; a roller-shutter box over the opening; the counter across about two thirds of the width | bay 2.4 to 2.9 m wide; opening to about 2.2 m; counter top 0.88 to 0.92 m; about 3 m deep |
| Fascia | A lightbox over each opening, tilted forward, most with a segmental (curved) top and a dark returned edge, some flat rectangles, one with a border of bulbs. Chinese name large, English under it, a dish photograph at one or both ends, the unit number small at a corner. A black angled plate with the stall number at the pilaster head (file 07: "45", "46") | 2.3 to 2.6 m wide, 0.75 to 0.95 m high; bottom edge about 2.3 m above the floor; projects 0.3 to 0.5 m |
| Menu boards | Lit boxes: a strip under the fascia across the opening, and often a tall one filling the bay beside the counter, each a grid of dish photographs with numbers and prices (file 07: about 30 dishes). Drinks stalls have printed price lists. A tube light under the fascia washes the counter | strip about 0.45 m high; side panel about 1.0 x 1.3 m |
| Counter | Stainless, with a shelf below holding a stack of dark trays; on it stacked bowls, yellow tilt-front bins, an urn or rice cooker, a payment stand with a QR card, hand-written notices; hygiene grade card and licence on the wall; bags of takeaway boxes hanging | |
| Behind | White or cream wall tile, a steel wall shelf, cooking kit by trade, a glass-door chiller at drinks stalls, blue drums and lidded tubs on the floor | |
| Closed stalls | Roller shutter down in pale grey or cream slats, the fascia still in place and unlit, a lantern still hanging; about one stall in three or four at 2 pm on a Tuesday (files 05, 06, 09, 11) | |
| Lanterns | Round red paper lanterns with gold caps and a yellow tassel, in two rows down each aisle from the bottom chords, one per truss in each row; a smaller one at each stall front under the fascia corner | aisle lanterns about 45 cm across, bottom about 3.4 m above the floor; stall lanterns about 25 cm |
| Fans | White three-blade ceiling fans on long down-rods, two rows per aisle, staggered with the lamps; white wall fans on some trusses and columns (files 10, 11) | sweep about 1.4 m; blades about 3.3 m above the floor |
| Lamps | Cream cylinder pendants with a small domed cap (the shape of a paper lantern shade), on short rods from the bottom chord, in two rows | about 25 cm across, 30 cm tall |
| Hanging signs | A blue hexagonal board, "Tray Return Point" with a pictogram and an arrow; green exit signs; long printed banners hung from the trusses; a small "Dish washing room" sign on the end wall | hexagon about 0.9 m across at about 3.2 m |
| Tables and stools | One-piece round tops, orange in seven photographs of eight with yellow stools, orange with blue stools in one aisle (files 10, 11), green with red stools in the end bay (file 04); five or six stools; each stool on its own post | see `notes/hawkerTable.md` |
| Tray return | Brown trays stacked on a stainless shelf unit against a stall front (file 10); the hanging hexagon sign marks the station | |
| Cleaner's trolley | Black plastic, three shelves, four castors, stacked melamine bowls on top, trays below (file 06) | about 1.0 x 0.5 x 0.95 m |
| Bins and loose kit | Dark green wheelie bin at the end wall (file 04), black bin bags at stall sides, blue drums, stacked beer crates, a flat hand trolley, yellow and blue crates, a steel wire rack (files 07 to 11) | |
| Signs and notices | No-smoking plates, a "camera in operation" plate, a television on the end wall (file 04); "Clear your table" posters on pilasters (file 07) | |

Two things in the brief that the photographs contradict, built to the photographs: the roof
structure is orange, not dark (the dark thing overhead is the underside of the sheeting); and the
floor is ochre and red-brown and cream together, not one pale colour.

## Item 1: the floor

`src/game/hawker/hallFloor.ts`, called from `maxwellHall.ts` ("Floors" and "Floor marks").

- `bakeHallFloor()` paints one 1024 atlas: three 1.2 m blocks of 4 x 4 tiles (ochre, red-brown,
  cream) and four 1.2 m lengths of drain grating; normal and roughness at 512.
- `floorKind(plan, x, z)` says which tile lies at a point (the layout); `floorWear()` how worn it
  is there (walking lanes, stall fronts, kitchens). `hallFloorGeometry()` cuts the slab on the
  30 cm grid into the fewest quads per 1.2 m block, so every joint lines up across colours.
- `hallFloorMarks()` places grease by stall trade, spills by table, mop swirls in the lanes, wet
  patches at drinks stalls and entrances, an access cover per quarter and floor traps;
  `floorMarkGeometry()` merges them into two meshes (dry, wet) over one 512 decal atlas.
- Removed: the two plain tile planes, the exterior's separate corridor planes, and the dressing's
  per-stall grate and wet quads.

Numbers (whole floor, every level of detail): 7,938 triangles, 3 draw calls, 9.8 MB of texture
with mipmaps (before: 10 triangles, 5 draw calls, 11.2 MB).

For the lighting agent: the tile material (`mxFloor`) is a MeshStandardMaterial with a roughness
map (0.30 on clean glaze, about 0.9 in the joints); it has no environment map of its own, so it
reflects whatever `scene.environment` or a hall probe gives it. The wet patches (`mxFloorWet`,
roughness 0.05) are where a lamp's reflection should show. `singaporeWorld.ts` still lays its
granite slab 6 mm below; it is hidden and could be dropped.

## Item 2: the stall bay

| File | What it holds |
| --- | --- |
| `src/game/hawker/stallBay.ts` | The bay. `makeBayShell()` (name atlases, price-label atlas, tile and shutter materials, the emissive list), `emitBayShell()` (cubicle, pilasters, fascia lightbox, menu strip, back-wall board, tubes, or `emitBayShutter()`), `bayPlan()` (per-bay choices shared by all levels), `emitBayFarExtras()`, `makeBayExtras()` / `dressBayExtras()` (hood, sink, shelves, trays, bins, payment stand, cash box, queue pole, stools, drums, tubs, cloths, bags, kopi kit), `paintPrintAtlas()` (the printed cards) |
| `src/game/hawker/stallFar.ts` | `emitBayFarKit()`: counter and trade kit as plain shapes (moved out of `maxwellHall.ts`) |
| `src/game/hawker/maxwellDressing.ts` | `makeBayDresser()`: the earlier close-up dressing of a unit as a function (counter, display case, hanging meats, crockery, cooking kit by trade, chiller, wall furniture), now also calling the extras |
| `src/game/hawker/stallWorkshop.ts`, `tools/workshop/entries/maxwellStall.ts` | One bay alone at each level; `?bay=<trade or closed or index>` |
| `src/game/maxwellStalls.ts` | Which units are shut: `closed` (all day) and `shutsInEvening()` |

The trade (`def.props`) drives the kit: wok and burner, soup or porridge pots, noodle baskets,
steamers, rice cooker and hanging birds, satay trough, prata griddle, biryani pot, kopi urns with
sock filters and a mug rack, cane press, coconuts, ice shaver, chillers. The stall's name fills the
lightbox; its dishes fill the menu strip and the back-wall board, each photograph over its own
name and price. Names and dishes are read from the data and not altered.

Levels: 0 = shell + dressing with every prop (about 62,000 triangles for the roast-meat stall);
1 = the same with small props culled (9,300); 2 = shell + far kit (1,020). A closed bay is 150.
The shell (292 triangles) is drawn at every level, merged across the hall by material.

Stalls shut: 17 of 104 all day (16%). `setMaxwellNight(true)` (called from the engine's day/night
switch beside `setHallShaftsDay`) drops the shutters of 32 more and turns their lightboxes off:
47% shut at night. The 2024 photographs, taken at 2 pm, show a quarter to a third shut; stall
hours published for the real centre run from mid-morning to between 2.30 pm and 8 pm. The
ordering layer still lists the evening-shut stalls at night (it reads `closed` only).

Signature changes: `MaxwellHallOutputs` gained optional `stallTubes` and `emissive`;
`hawkerArt.drawStallSign()` is new (`paintStallSign()` is unchanged); `maxwellStallLayout()` now
marks 17 units closed instead of 6, so `maxwellFoodStalls()` returns 87 stalls instead of 98 (the
indices in the `mx-<n>` ids do not move). `buildMaxwellHall()` itself is unchanged.

### For the lighting agent

Nothing in the hall's lighting system or exposure was changed. What is emissive, with the values
set (day) and suggested (night), is listed in `out.emissive` / `mg.userData.mxEmissive`:

| Name | What | Day | Night |
| --- | --- | --- | --- |
| `mxSignLit0..8` | fascia lightboxes of stalls open all hours (nine atlases) | 0.62 | 0.8 |
| `mxSignEvening0..8` | the same for stalls that shut in the evening; `setMaxwellNight` zeroes them | 0.62 | 0 |
| `mxMenuPhotos`, `mxMenuLabels` | menu strips and back-wall boards | 0.5 | 0.65 |
| `mxTubes` | fluorescent tubes: one under each fascia, two on each stall ceiling | 1.6 | 2.2 |
| `mxFridgeFront` | far-level chiller fronts | 0.45 | 0.8 |
| `mxEndPoster` | menu posters on the row ends | 0.5 | 0.9 |

All are MeshStandardMaterials whose emissive map is their colour map, so they are lit surfaces
that also take light; none is an unlit MeshBasicMaterial any more (the old signs and menus were,
which is why they washed out). `out.stallTubes` (`mg.userData.mxStallTubes`) gives the hall-local
position of every lit tube, three per open stall (261): the place for real lights or for baked
light, a cool white of about 4000 K. The tube under the fascia is what lights the counter and the
customer's face; the two inside light the kit. Shuttered stalls have none. Still to hook up in
the close-up dressing (not in the list because they are created with it): chiller interiors
(`fridgeInside`, 0.38), chiller headers (0.9), the lit can labels (0.32).

## Item 3: under the roof

`src/game/hawker/hallRoof.ts`: `roofPlan()` says where everything hangs (the hall calls it through
`maxwellHall.maxwellRoofPlan()`, and so does the close-up dressing, so both levels agree).

- Roof sheet: the underside is now its own material, the same corrugation in a shaded mid grey
  (`#8f9190`), so it no longer outshines the trusses; the top stays pale zinc. The translucent
  strips were emissive 0.9 and are 0.3 by day, 0 at night (`mxSkylight`). The pendant's lit
  opening was an unlit white disc and is an emissive surface (`mxPendant`, 0.9 day, 2.0 night).
- Trusses: unchanged, and orange as in every photograph (see the survey above).
- Lanterns: 92 round red lanterns 45 cm across in two rows down each aisle, one per truss per row,
  on cords from the bottom chords, bottoms about 3.5 m above the floor; a 22 cm one at each of the
  104 pilaster heads. Close-up: pleated paper (128 x 256 texture), gold collars, tassel; far:
  70 and 38 triangles in the zone's vertex-coloured mesh.
- Pendants: 92 cream drums with a domed cap, two rows per aisle, midway between trusses.
- Fans: 46 white three-blade fans on 1.5 m rods, two staggered rows per aisle; each is now one mesh
  (it was four), still handed to the engine in `ceilingFans` to turn.
- Twin-tube battens down both side corridors (24; tubes use `mxTubes`), a conduit run with a
  junction box at every truss.
- Signs from one 512 atlas (`mxHallSigns`): four blue hexagonal tray-return signs, eight direction
  boards, four exit signs, eight long banners. Wording is invented except "Tray Return Point".

Not built: the white wall fans fixed to some trusses and columns, the boxed ventilation duct in
the aisle with blue stools (2024 (10)), the speakers and cameras on the chords, bird netting.

For the lighting agent: the eight `nightLights` point lights are where they were, untouched. The
lantern paper in the close-up dressing (`mxLanternPaper`, emissive 0.1) is where a lit lantern
would be raised at night if the hall's lanterns are to glow; in the photographs they are unlit
decoration by day. Fans cast no shadow of their own motion.

## Items 4 and 5: fixtures and static dressing

`src/game/hawker/hallFixtures.ts`: `fixturePlan()` (through `maxwellHall.maxwellFixturePlan()`),
`emitFixturesFar()` for the hall and `dressFixtures()` for the close-up dressing.

| What | How many | Where |
| --- | --- | --- |
| Tray-return station: a general rack and a halal rack (green trays and crockery) under header boards | 4 | one in each end bay, facing down the aisle |
| Cleaner's trolley: black, three shelves, cleared bowls, trays, cloth, spray | 4 | in the lanes between table rows |
| Wheelie bins, dark green | 8 | in pairs at the end bays |
| Hand-wash trough, two taps, soap, sign | 2 | against the outer row ends on the +x side |
| Plastic chairs | 10 | outside shut stalls |
| Fire extinguishers with their plates | 17 | every sixth pilaster |
| Hose reels | 4 | on the orange columns in the side corridors |
| Notices (no smoking, cameras, general) | 12 | on the corridor columns |
| Umbrellas hooked on table rims, folding umbrellas, totes, backpacks, wheeled shopping bags | 64 | at about a third of the tables, between the stools |
| Queue lines taped on the floor | 8 | at the named stalls; 6.4 m at the chicken-rice stall |

Tables and stools are the am-table builder, untouched: orange tops with yellow stools, blue
stools in some bays, green tops with red stools in the end bays; four stools a table (the
photographs show five or six). Plates left on tables and tissue packets keeping seats are that
builder's `left` and `chope` seat states, also untouched.

`isBlockedInMaxwellHall()` now also refuses the 18 circles in `fixturePlan().blocks` (stations,
trolleys, bins, basins), so nothing should walk through them. Chairs, queue poles, drums and tubs
do not block.

### For whoever wires people

- Queue: each named stall's line starts at `fixturePlan().queues[i]` (hall-local x, z), runs along
  the stall fronts in `dir` (+1 or -1 along z) for `len` metres; the tape on the floor marks it.
  The engine's existing queue spawns (`hawkerStanding` in `maxwellHall.ts`) already stand on the
  same line (0.85 m out from the front, 0.82 m apart). A queue pole with a "Please Q here" card
  stands at the counter's end of the named stalls and of 30% of the others (`stallBay.bayPlan`).
- Hawkers: the cook's spot is still stall-local (0.1, -1.25); the new sink is at the left wall
  (x -0.9, z -1.2), stools at (-0.35, -1.35), so a hawker standing at x 0 to 0.6 is clear.
- Diners: seats are unchanged. Bags and umbrellas sit on the table's axes, between the stools
  (which are on the diagonals), at 0.5 to 0.74 m from the centre; a diner's feet may touch a bag.
- Cleaners: the four trolleys are static; an animated cleaner would want to own one (remove it
  from `fixturePlan().trolleys` and its block).
- Evening: `shutsInEvening(unit)` says which stalls have their shutters down after
  `setMaxwellNight(true)`; their hawkers and queues should go with them, and the ordering layer
  should refuse them (it does not yet).
- Fans: `ceilingFans` are now 46 single meshes; turn them as before.

## Numbers, whole hall (workshop, camera mid-aisle, no people)

| Level | Triangles | Draw calls | Textures | Texture MB (with mipmaps) |
| --- | --- | --- | --- | --- |
| 2 (far) before | 230,813 | 1,085 | 208 | 148.6 |
| 2 (far) after | 227,562 | 275 | 42 | 111.0 |
| 1 before | 539,444 | 1,014 | 240 | 240.3 |
| 1 after | 632,393 | 454 | 75 | 184.2 |
| 0 before | 1,054,932 | 1,078 | 243 | 243.3 |
| 0 after | 1,151,307 | 531 | 77 | 187.0 |

"Before" is this branch's starting point (am-integrate3 with am-objects and am-table merged).
At most four samplers on any material. No third-party asset was added: every texture is painted
in code at load. The workshop draws with software WebGL; none of this was measured on a GPU or in
the running game, where the engine's static batcher and its own culling apply.

## What still falls short of the photographs

Listed on each sheet. The main ones: the look under the hall's real lighting is unverified (stall
interiors need lights at their tubes); no people; the trusses' columns and the clerestory are not
the real structure; no tall side menu panels; stall fronts are too uniform and too tidy; four
stools a table; the far-to-near switch pops.

## Second pass, after the owner's review of the aisle sheet

The review, beside the 2024 photographs: closer in layout but still clearly a game. Stall fronts
identical; pendants and fans evenly spaced; the roof steel too bright; the central block's ends still
the old cladding; everything too clean. Worked through in that order. The lighting agent's
am-realism (each stall lit from its own fittings, the hall lit by one analytic field) is merged, and
the workshop now applies that field (`maxwellLight.applyHallLight`) and the game's eye adaptation
under a roof (exposure x1.9 by day, `GameEngine`), so the sheets show what the game shows.

| Asked for | Built | Where |
| --- | --- | --- |
| Fascia heights and tilts vary | Per bay (`bayPlan().fascia`): height 0.62 to 1.12 m, bottom 2.26 to 2.46 m, 0.2 to 0.4 m out, tilt 1 to 25 degrees, box depth 0.14 to 0.28 m, a slight roll; 16% run over the pilasters, 14% are narrower and off centre, 14% are tall boxes hiding the shutter box; nine frame colours; 7% have a border of bulbs | `stallBay.ts` `frontPlan()`, `emitBayShell()` |
| Fronts otherwise alike | Shutter boxes in seven creams; 12% have no menu strip, the rest hang it at different drops, 40% tilted; 32% have a tall lit menu panel beside the counter (2024 (04)); 40% of menus have faded photographs (`mxMenuPhotosFaded`: desaturated, yellowed, lifted blacks, a shader tweak on the shared dish atlas, no new texture) | `stallBay.ts` |
| Crates, bottles, coconuts, tubs, carts spill into the aisle | Eleven kinds, chosen by trade: stacked bottle crates (top one full of bottles), shrink-wrapped water packs, young and trimmed coconuts heaped on crates, sugarcane bundles, styrofoam fish boxes, cartons, wheeled shopping trolleys, a flat hand truck with cartons, black refuse sacks, stacked stools, cool boxes. 1 to 2 at every open stall, 2 to 3 at drinks stalls, 0 to 2 at shut stalls, none at the named stalls (their queues). Drums now at 22% of stalls, tubs at 30% | `stallSpill.ts` (`spillPlan`, `emitSpillFar`, `makeSpillKit`, `dressSpill`), `stallBay.baySpill()` |
| Named stall like the set 8 chicken-rice photographs | Every named stall has a press board (invented cuttings, magazine covers, a certificate, a "recommended" poster) on the right of the opening and on the counter front; the payment stand moves in | `stallBay.ts` `paintPressAtlas()` (512) |
| Pendants and fans evenly spaced | 85 pendants (was 92): jittered 0.5 m across and 0.9 m along, drops varied, 35 the newer flat LED discs; 44 fans (was 46): off line, 17 an older cream model on shorter rods | `hallRoof.ts` `roofPlan()`, `ledDiscGeo`, `oldFanGeo` |
| Wall fans, ducts, speakers, cameras, cable trays | 12 oscillating wall fans on brackets at the stall-front edges (grey or cream, blades as a soft disc); a 30 m galvanised supply duct with diffusers along the -x aisle (2024 (10)); 10 horn and box speakers; 10 dome and bullet cameras; perforated cable trays with cable bundles over all four stall-front lines; each stall's cables looping down to its fascia; an older painted conduit run | `hallRoof.ts`, drawn in `maxwellHall.ts` |
| Roof steel too bright | Sampled: photographs median (106, 55, 20) under the roof, the previous pass (106, 28, 0). Paint `#bc7040` over a weathered paint texture (touch-ups, chalking, dust, rust weeps; 256 px, tiled per metre), purlins a fresher `#c67a48`, not metallic. Members are now rolled angles (chords two back to back) instead of solid square bars; purlins are lipped channels | `maxwellHall.ts` `steelPaintTex()`, `seg()` |
| Block ends still old cladding | The corner unit of each row opens on its side as well: corner pilasters, shutter box, a second lightbox with the unit's own name wrapped round the corner, a side counter with a sneeze guard, a lit menu strip and tube; a roller shutter if the unit is shut, and an evening shutter drawn only at night if it shuts in the evening. All twelve ends (hall ends and cross aisle) | `stallBay.ts` `emitBaySide()`; the cladding and its posters are gone |
| Grease on hoods | A film thickening to drips at the hood's lip (overlay shell with its own uv) and spatter with soot on the tiles behind the burner; the far hood is a greasier grey | `stallBay.ts` `greaseTex()` |
| Scuffed tiles at queues | The decal atlas grew to 512 x 1024 (16 more cells): heel scuffs, cracked and chipped tiles, rubbed glaze, shoe prints, three kinds of litter. Laid along every queue line, in front of every open counter, and under the tables | `hallFloor.ts` `DECAL`, `hallFloorMarks(..., queues)` |
| Stained table tops | The am-table furniture atlas: more and darker stains (chilli, soy, kopi), more cup rings, faint wipe arcs. A texture tweak only; the builder is untouched | `tableTex.ts` |

Signatures: `hallFloorMarks()` takes an optional fourth argument (queue lines); `emitBayShell()` is
unchanged in its arguments; new exports `baySpill`, `emitBaySide`, `stallSpill.*`, `ledDiscGeo`,
`oldFanGeo`, `wallFanGeo`; `RoofPlan` gained `wallFans`, `ducts`, `diffusers`, `speakers`,
`cameras`, `trays`, `drops`; `Hang.kind` now also marks the pendant and fan generation.

### For the lighting agent (second pass)

- Exposure: with your field and the eye adaptation, the workshop's aisle frame has a median luma
  of about 143 and the floor near (245, 210, 137); the 2024 photographs have 74 to 95 and a floor
  near (90, 88, 62). The hall reads overexposed and the colours wash toward yellow and pink. The
  adaptation target under the hall (1.9) or the hall's ambient look too high for the photographs.
- The trusses get too little light against the floor: in the photographs the steel is lit by the
  floor's bounce and the open sides; here the lamps throw down, so the steel sits at about 0.9 of
  its photographed brightness while the floor is about 2.5 times too bright.
- `uHlOpen` is set once from `maxwellStallLayout().closed`; the 32 stalls that shut in the evening
  (`shutsInEvening`) keep their stall light at night in front of a lowered shutter.
- New emissive: `mxMenuPhotosFaded` (0.42 day, 0.55 night, in `out.emissive`). The bulbs round 7% of
  the fascias and the wall-fan discs use existing materials (`mxTubes`, a plain translucent grey).
- The row-end side counters have a tube at 2.25 m, 0.5 m out from the side wall; the field's stall
  terms do not cover them (they sit past the rows' ends).

### For whoever wires people

- Nothing stands outside the eight named stalls any more, so their queues are clear. Elsewhere the
  spill stands 0.25 to 0.9 m out from the fronts on the side away from the queue pole; it does not
  block walking (`isBlockedInMaxwellHall` ignores it), so a walker may clip a crate stack.
- The row-end side counters are new places a hawker could stand behind (0.3 m in from the side wall).

### Numbers after the second pass (whole hall, workshop, camera mid-aisle, no people)

| Level | Triangles | Draw calls | Textures | Texture MB (with mipmaps) |
| --- | --- | --- | --- | --- |
| 2 (far) before (am-integrate3) | 230,813 | 1,085 | 208 | 148.6 |
| 2 (far) previous pass | 227,562 | 275 | 42 | 111.0 |
| 2 (far) now | 230,806 | 253 | 36 | 110.4 |
| 1 previous pass | 632,393 | 454 | 75 | 184.2 |
| 1 now | 677,455 | 452 | 70 | 183.9 |
| 0 previous pass | 1,151,307 | 531 | 77 | 187.0 |
| 0 now | 1,229,961 | 532 | 73 | 187.1 |

The far level stays inside the before figure: the truss web members are bars and the chords two
boxes (the ends of members and of the bay walls, never seen, are left out), gussets are plates, the
far lanterns are leaner. New textures: roof paint, hood grease and wall spatter at 256, press boards
at 512; the floor decal atlas is now 512 x 1024. At most four samplers on any material.

Still short of the photographs, worst first: the exposure inside the hall (see the lighting list);
no people; the real column and clerestory structure; four stools a table; clutter from a fixed list;
the row-end sides show a tiled wall rather than the unit's interior; grime as decals only; lanterns
and banners clean; the far-to-near switch pops.

## Third pass: performance, floor and table colour, columns, one-off clutter, wear

Sheet: `docs/objects/shots/maxwellThird.jpg` (12d). It shows game frames from the running game (medium tier,
SwiftShader) with the photo cells as placeholders. To put the photographs beside the frames, run
`ZB_REFS=<refs-lookonly checkout> python3 tools/shots/pair_sheet.py <spec> out.jpg`. That version is never
committed. Score **4/10** (was 3). Gap to 10: 6.

### Performance (measured with `tools/perf/maxwell.mjs`, SwiftShader, medium; no GPU here)

| Aisle camera, one frame | Before | After |
| --- | --- | --- |
| Main pass | 1,247 | 1,013 |
| Sun-shadow pass (every second frame before) | 442 | 0 inside the hall (redrawn when its box steps or every 30 frames) |
| Close-up dressing | 274 | 126 (59 BatchedMesh, 67 atlas or single sets) |
| Hall group | 128 | 74 |
| Stand-in zones | 55 | 55 |
| People (am-crowds) | 382 | 381 |
| City through the open ends | about 250 | about 250 |

Without people the frame is still about 630, so **the target of 400 is not met**. What is left is the city seen
through the open ends, the stand-in zones, the atlas-cell sets (BatchedMesh has no per-instance attributes) and
about 70 distinct hall materials (sign atlases and the like).

- `hawker/scatter.ts` `batch` mode: sets that share a material and vertex layout become one `BatchedMesh`. Plain
  colour, non-metal, non-clear-coat materials fold into one white material per look, and their colour moves to
  the instance. Visibility (zones, near, from) is per instance.
- `hawker/hallMerge.ts`: fans in one mesh per material, turned in the vertex shader. The engine's
  `ceilingFans` holds one driver object. Multi-material boxes draw one group per material. Loose meshes that
  share a material are merged. Interior meshes cast no sun shadow.
- `maxwellLight.ts` and `camera/sightFade.ts` handle `USE_BATCHING`.

Entering (`GameEngine.mxPrepare`): from `MX_PREBUILD_RANGE` (125 m) the dressing is built about 4 ms a frame
(`MaxwellDressing.step`; the table atlases bake region by region, `tableTex.ts *Steps`). Its programs then
compile six a frame, its textures upload one a frame, and its reflection probe renders one cube face a frame
with only the hall drawn and the sun map not redrawn (`probeSteps`). Only then does it join the scene.
`window.__mxPerf.stages` holds the longest single step of each stage. On SwiftShader:

| Step | Before | After |
| --- | --- | --- |
| Build | 764 ms in one frame | 931 ms over about 230 frames, longest step 138 ms (one atlas region) |
| Compile | 68 ms on scene add | longest chunk 110 ms (SwiftShader compiles synchronously) |
| Texture upload | on first draw | 17 ms per frame |
| Probe | 308 ms in one frame | 8.6 s per face (SwiftShader JIT-compiles programs at first draw; not representative) |

**Not verified on Metal.** Run `node tools/perf/maxwell.mjs` on the Mac and check that every stage stays
under 50 ms.

### Look

- Floor: the field tile is olive beige (albedo 106, 103, 72), against photo pixels of (93-99, 90-92, 59-66) at a
  frame mean of 87. It renders at (114-117, 107-108, 62-70) at a frame mean of 86-92; it rendered at
  (188, 159, 106) before. The red-brown and band tiles are duller.
- Tables: orange top `#d8801c`, which renders at (142, 73, 17); before it rendered brick red at (123, 46, 29).
- Six stools a table (`MX_SEAT_COUNT`), at most four places in use. Bags sit between the stools.
- Orange columns on all four stall lines, one every second stall, carrying an I-beam along each line at the
  bottom chord. The raised aisle roof with its open clerestory is not built.
- At the stall fronts (`stallSpill.ts`): handwritten cardboard notes (invented wording, propped against the
  counter or taped to a shutter), woven rice sacks with plain print bands, red mesh and clear produce bags,
  and mop buckets with wringers.
- Wear: lightbox faces yellowed and faded unevenly, with dust and grease along the top, runs, insects in the
  bottom of the box and tape scars. Pilaster tiles have dark grout, chipped corners and hairline cracks.

Still differs, worst first: see the sheet. In short: crowd density; the roof and clerestory; draw calls; light
(skylight patches too strong and blue, trusses too dark); blue stools at this framing; sparse, tidy clutter;
wear that repeats.
