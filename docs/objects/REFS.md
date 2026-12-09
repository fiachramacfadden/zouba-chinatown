# Street objects: references and status

One object at a time, built in code (`src/game/objects/`), judged in the asset workshop
(`tools/workshop/README.md`). Sheets are in `docs/objects/shots/`. Reference photographs are on
Wikimedia Commons; they are looked at only and nothing from them is in the repo. No Google Street
View or Maps content is used.

**Reference photographs.** A look-only set from Wikimedia Commons is kept on the branch
`refs-lookonly` (its own `REFS.md` lists title, date, licence and author per file). They are opened
beside the renders and measured; no pixel of them is in this branch. The sheets in `shots/` therefore
show a placeholder where the photograph goes; `ZB_REFS=<checkout of refs-lookonly> python3
tools/workshop/sheet.py <object>` builds the side-by-side sheet into `out/` (not committed).
The build machine cannot reach Commons or any other image site (checked 2026-12-09: Commons,
Flickr, Unsplash, Pexels, Mapillary and the search engines are all blocked), so no further
photographs could be gathered; objects without a photograph say so below.

## 1. Heritage lamp post with swan-neck lanterns (Pagoda St, Trengganu St)

Code: `src/game/objects/heritageLamp.ts`; surfaces: `tools/workshop/bake/recipes/heritageLamp.ts`;
sheet: `shots/heritageLamp.jpg`.

| Page | Date | Licence | Shows |
| --- | --- | --- | --- |
| https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(01).jpg | 2025-02-24 | CC BY-SA 4.0 (Bahnfrend) | a post above the kiosk roofs, left side |
| https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(02).jpg | 2025-02-24 | CC BY-SA 4.0 (Bahnfrend) | the clearest head: arms, lanterns, ladder bar |
| https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(03).jpg | 2025-02-24 | CC BY-SA 4.0 (Bahnfrend) | column with stencilled 8, tape, outrigger rod |

What the photographs show, and what the earlier model had wrong: the posts are not black with
hexagonal lanterns on scrolled arms. They are slim plain round columns in a dark olive-grey paint,
about 4.2 m to a small head casting; one bent tube passes through the casting and forms a high
swan-neck on one side and a low one on the other; from each crook hangs a four-sided lantern with a
dark hipped roof, clear glass in a thin bar frame, a small lower tier and a knob. Under the head is a
short cross bar (ladder rest). One post carries a thin horizontal rod at about 2.7 m for the festive
light strings, with a wrap of white tape below it. The post number is stencilled in white straight
onto the column at about 2 m (an 8 in photo 03); there is no number plate.

Rebuilt to that: column, swaged joint, head casting with cross sleeve and set screws, tapering
swan-neck tube, lantern (coupling, cap, bell-cast roof with lip and rolled hips, frame, two tiers of
clear panes, tray, knob, white reflector, holder, opal lamp), ladder bar with ball ends, outrigger
rod on a banded clamp, tape wrap, old tape adhesive, rain streaks under every band, stencilled
figures 0-9 as decals driven by each post's LTA lamp number. The pale line round the fluted drum
was the atlas, not the bake: every flute row was its own strip one or two texels high; the drum is
now one strip.

Measured from photo 02 (column about 95 mm at the head): lantern 0.52 m across the eaves and 0.70 m
tall with its coupling; high crook 0.67 m above the casting and 0.61 m out; low crook 0.09 m above
and 0.44 m out; ladder bar 0.7 m below the casting.

Numbers (twin head): LOD 0 42,940 triangles, LOD 1 8,786, LOD 2 512; switch at 14 m and 45 m.
Eight textures of its own in total, at most 4 samplers on any material: hlamp_base and hlamp_top
(albedo, normal, ORM at 1024), hlamp_glass_a 256, hlamp_digits_a 512; plus the shared 256 detail.

Still differs or is unverified: the list on the sheet (chiefly: the bottom metre is hidden in every
photograph and is unverified).

Names: `HERITAGE_LANTERN` in `ltaFurniture.ts` is unchanged in shape; its values follow the new
head (reach 0.52 m, height 3.9 m: the posts are 4.85 m tall, not 6.6 m). `heritageLampGeometry()`
gains the part `'bulb'`. New: `buildLampDigit()`, `HLAMP_TIPS`, `HLAMP_NUMBER`. New mesh names:
`ltaLampBulb` (and `Twin`, `L0`, `L2` forms) and `ltaLampNo0` to `ltaLampNo9` (and `L0`), added to
the lamp entry in `props/propCatalog.ts`. `hlamp_glass_e.webp` is gone (the panes no longer glow;
the lamp inside does).

## 2a. Traffic-signal pole: vehicle head, pedestrian head, push button

Code: `src/game/objects/signalKit.ts`; surfaces: `tools/workshop/bake/recipes/signal.ts`; sheet:
`shots/signalPole.jpg`.

| Page | Date | Licence | Shows |
| --- | --- | --- | --- |
| https://commons.wikimedia.org/wiki/File:Singapore_Traffic-signs_Warning-sign-03.jpg | 2015-02-20 | CC BY-SA 3.0 (CEphoto, Uwe Aranas) | Maxwell Rd: pedestrian head from the front with its box bracket, vehicle heads from the side with their cowls and brackets, two posts, a street-name sign, a warning sign |

From the photograph: square black modules about 0.3 m, one per aspect; the pedestrian door is nearly
all aperture in a thin rim, with a small maker's label at the bottom left; the vehicle cowl is a
long tube cut away underneath; brackets, bands and bolts are galvanised; one post is dark grey paint
chipped to zinc, the other bare galvanised with a conical reducer. Not in any photograph: the push
button unit (generic here) and the front of a vehicle head.

Numbers (measured): vehicle head LOD 0 8,892 triangles, LOD 1 1,140, LOD 2 108; pedestrian head
5,172 / 668 / 108; push button 2,366 / 578 / 108; workshop post 832 / 168 / 12 (the sheet totals the
assembly: 17,422 / 2,714 / 496 with the stand-in lens discs). One shared 1024 set `signal` (three
textures) plus the shared 256 plastic detail tile; at most 4 samplers per material.

In the game: `ltaSignalHeads` and `ltaPedHeads` are now placed with three levels of detail (the
street level keeps those mesh names; `L0` and `L2` forms are new), the lit lenses are untouched,
and each pedestrian direction gets a push button at 1.1 m (`ltaPushButtons`, new). The private
`vehicleHeadGeometry()` and `pedHeadGeometry()` in `ltaFurniture.ts` are no longer called.

## 2b. Standard galvanised street-lighting column

Code: `src/game/objects/stdLamp.ts`; surfaces: `tools/workshop/bake/recipes/stdLamp.ts`; sheet:
`shots/stdLamp.jpg`.

**No photograph.** Nothing in the look-only set shows one close up. The envelope of the earlier
model is kept (so the lit diffuser mesh still fits) and only generic construction is added: flange
plate, four holding-down bolts with washers, nuts and stud ends, a fillet weld, flush door with
lock, arm spigot with set screws, lantern shell with cooling ribs and a flat glass. Surfaces:
spangled zinc, white bloom, dirt and scuffs in the bottom metre, rust starting on the nuts.
Unverified: shaft section, lantern model, door, labels.

Numbers (single arm): LOD 0 4,614 triangles, LOD 1 710, LOD 2 80; one 1024 set `slamp` plus the
shared galvanised tile. In the game `ltaLampStd` and `ltaLampTwin` keep their names at the street
level (`L0`, `L2` forms new); the lens meshes are unchanged.

## 3. Street-name sign

Code: `src/game/objects/streetSign.ts`; surfaces: `tools/workshop/bake/recipes/ssign.ts`; workshop
entry `tools/workshop/entries/streetSign.ts`; sheet: `shots/streetSign.jpg`.

| Page | Date | Licence | Shows |
| --- | --- | --- | --- |
| https://commons.wikimedia.org/wiki/File:Singapore_Traffic-signs_Warning-sign-03.jpg | 2015-02-20 | CC BY-SA 3.0 (CEphoto, Uwe Aranas) | the Maxwell Rd blade nearly edge-on (top left, out of focus) and a second blade far behind |

From the photograph: the blade is a box about 60 mm deep, not a sheet; both faces are dark green
with a thin pale border line and white lettering gone slightly yellow; the edge all round is a
plain grey band. That is what was missing from the flat planes of the game. Built: box body and
half-round free end with arrises, grey band, green faces with rain runs and chalking, galvanised
angle cleats with bolts at the pole end, for the English plate (0.22 m) and the Chinese plate
(0.20 m) beneath it. The lettering stays the game's sign faces, now 1 mm off each face of the box.

Numbers (the sheet's sign: two blades and two cleats, with the stand-in post): LOD 0 2,720
triangles, LOD 1 1,184, LOD 2 952 as captured (these include the workshop's plain post, arm and
bands, 400-odd triangles). One 512 set `ssign` plus the shared powder-coat tile.

In the game: `FaceSpec` gains `bladeLens`; `pushFace()` gains an optional thickness; new meshes
`ltaNameBlade`, `ltaNameBladeCap`, `ltaNameBladeCn`, `ltaNameBladeCnCap`, `ltaNameCleat` (and `L0`,
`L2` forms), listed in `POLE_ATTACHMENTS`.

Falls short: see the sheet (one blurred photograph; mounting not rebuilt; lettering unchanged).

## 6. Pagoda St street-market kiosk with its goods

Code: `src/game/objects/kiosk.ts`; surfaces: `tools/workshop/bake/recipes/kiosk.ts` (structure) and
`kgoods.ts` (the packs); entry `tools/workshop/entries/kiosk.ts`; sheet: `shots/kiosk.jpg`.

| Page | Date | Licence | Shows |
| --- | --- | --- | --- |
| https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(01).jpg | 2025-02-24 | CC BY-SA 4.0 (Bahnfrend) | a gift kiosk at close range: posts, deck, leaning fascia with floodlights, unit plate PSSF-64, walls of carded goods, white tiered racks, a table of boxes |
| https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(02).jpg | 2025-02-24 | CC BY-SA 4.0 (Bahnfrend) | kiosks on both sides: fans, hanging charms, peeling post bases, glazed roof lantern |

Built from them: a 4.2 x 2.4 m bay on a raised board deck that runs out under the canopy; square
posts with base plates and fixings, paint peeling to rust in the bottom half metre; ring beam,
glass clerestory, flat roof, a fascia leaning out on the front with three floodlights on swan arms
and the red unit plate; slat walls at the back and one side hung with about 950 cards on hooks
(runs of three or four of a design, a few hooks sold out, each card hanging slightly askew); two
white tiered racks with raked shelves of stacked boxes, price tickets and three steps of standing
packs; a table of stacked boxes. The 64 packs are invented designs (no real brand or mascot).

Numbers (measured): LOD 0 30,326 triangles, LOD 1 11,040, LOD 2 1,542. Six textures of its own on
two materials (`kiosk` and `kgoods`, three each at 1024), at most 4 samplers per material.

Not wired into the game (the street uses the kiosks in `greenery.ts`); no names changed.
Falls short: the list on the sheet. In one line: the density is there, the variety and the soft
goods (bags, plush, fans, blister packs) are not, and the artwork is too clean.

## 7. A-frame menu board and hanging shop sign

Code: `src/game/objects/shopSigns.ts`; surfaces: `tools/workshop/bake/recipes/ssigns.ts`; entry
`tools/workshop/entries/shopSigns.ts`; sheet: `shots/shopSigns.jpg`.

| Page | Date | Licence | Shows |
| --- | --- | --- | --- |
| https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(03).jpg | 2025-02-24 | CC BY-SA 4.0 (Bahnfrend) | two aluminium A-frame poster stands |
| https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(01).jpg | 2025-02-24 | CC BY-SA 4.0 (Bahnfrend) | a black A-frame with a printed list |
| https://commons.wikimedia.org/wiki/File:Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4505.jpg | 2019-11-04 | CC BY-SA 4.0 (Dietmar Rabich) | a vertical blue light-box sign on a shophouse |

Built: an A-frame of two 0.6 x 0.9 m poster panels (frame bars, corner buttons, back sheet and
rails) on square-tube legs with rubber feet, pinned hinges at the top, a folding stay each side
with rivets; one face a bilingual menu of eight dishes, the other three set meals. A vertical light
box 0.5 x 1.9 x 0.16 m with brushed frame, cap plate, two printed faces (Chinese down the middle,
English down the side, the unit number in red), two arms on bolted plates and a conduit.

Numbers (measured): A-frame LOD 0 7,096 triangles, LOD 1 2,600, LOD 2 220; hanging sign 3,140 /
868 / 112. One shared 1024 set `ssigns`. Not wired into the game. Falls short: the sheet's list.

## 4, 5, 8, 9, 10

Each has its own note with photographs used, measurements, measured triangle counts and what
falls short:

| Object | Note | Sheet | Photograph? | In the game? |
| --- | --- | --- | --- | --- |
| 4 litter bin | `notes/litterBin.md` | `shots/litterBin.jpg` | none shows one | yes (`litterBins`, three levels) |
| 5 bollards, tactile paving, kerbs, gully, access cover | `notes/ground.md` | `shots/ground.jpg` | cover, kerb, gully, two bollards; none for tactile paving or the dropped kerb | no |
| 8 bus stop | `notes/busStop.md` | `shots/busStop.jpg` | two partial shelter views from elsewhere on the island; none of a pole sign or route panel | no |
| 9 potted kumquat | `notes/pottedKumquat.md` | `shots/pottedKumquat.jpg` | one small, half-hidden view | no |
| 10 red hanging lantern | `notes/redLantern.md` | `shots/redLantern.jpg` | two distant views | no |

Where those notes say `resetObjectLods()` in `ltaFurniture.ts` stands in the way of wiring: it has
since moved to the start of `buildPhotorealisticSingapore()`, so any builder may add a set.

## 11. Hawker-centre table with a full setting (Maxwell Food Centre)

Code: `src/game/hawker/tableLayout.ts` (placement), `tableGeo.ts`, `tableFood.ts`, `tableTex.ts`,
`tableSet.ts`, `tableFar.ts`, `tableDressing.ts`; check: `npm run test:table-layout`; sheet:
`shots/hawkerTable.jpg`; notes: `notes/hawkerTable.md`.

Look-only photographs (branch `refs-lookonly`, `set3/hawker_maxwell/` and `set3/kopitiam_interior/`;
none is in this branch):

| Page | Date | Licence | Shows |
| --- | --- | --- | --- |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(04).jpg | 2024-05-14 | CC BY-SA 4.0 (Bahnfrend) | a green table from 3 m with a diner: top thickness and rounded edge, braces under the top, the square haunch, red stools on their own posts, a dark brown tray lying landscape before her, terracotta floor |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(05).jpg | 2024-05-14 | CC BY-SA 4.0 (Bahnfrend) | the main aisle: orange tables, yellow stools, ochre floor tiles; table to stool proportions |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(06).jpg | 2024-05-14 | CC BY-SA 4.0 (Bahnfrend) | the cleaner's trolley: dark trays, solid red, orange and green melamine bowls and plates; drinks on a table |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(07).jpg | 2024-05-14 | CC BY-SA 4.0 (Bahnfrend) | tables down the aisle beside the stalls |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(08).jpg | 2024-05-14 | CC BY-SA 4.0 (Bahnfrend) | one empty table square on: five or six stools, the pedestal and haunch, stool cones |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(09).jpg | 2024-05-14 | CC BY-SA 4.0 (Bahnfrend) | people eating: a tray before a diner, plates and glasses straight on the table |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(10).jpg | 2024-05-14 | CC BY-SA 4.0 (Bahnfrend) | a table from above with blue stools, round advertising stickers and a tent card; the tray return rack with brown and black trays |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(11).jpg | 2024-05-14 | CC BY-SA 4.0 (Bahnfrend) | a table from behind a diner; two men eating from bowls with chopsticks, drinks beside them |
| https://commons.wikimedia.org/wiki/File:Kaya_toast_with_butter_set,_Ya_Kun_Kaya_Toast,_KLIA1,_2025_(01).jpg | 2025-02-23 | CC BY-SA 4.0 (Bahnfrend) | a tray from above (not at Maxwell): pebbled brown tray with a rolled rim, kopi cup and saucer, an iced drink in a tall glass, plates inside the rim |

Web search, 2026-12-09 (text pages reachable; no image site): no page gives the size of a hawker
tray. Kept for context on tray return, which is why trays leave the tables:
- https://www.nea.gov.sg/media/news/news/index/tray-return-initiative-to-roll-out-to-all-hawker-centres
- https://www.nea.gov.sg/media/news/advisories/index/cleaner-tables-in-hawker-centres-and-coffeeshops
- https://sfa.gov.sg/newsroom/press-releases/nea-sfa-media-advisory--stepped-up-enforcement-against-table-littering-from-1-june-2023

What the photographs show, and what the earlier model had wrong: see `notes/hawkerTable.md`
(measurements table). In short: the table is about 1.0 m across with a thick one-piece top; the
stools stand close in, each on its own post and concrete cone; trays lie landscape before the
diner and wholly on the table. No photograph shows a setting from closer than about 3 m, so the
fine detail of the tableware is the ordinary form of each object.

## Objects with no photograph at all

Standard lamp column (2b), push-button unit (2a), litter bin (4), tactile paving and dropped kerb
(5), bus-stop pole sign and route panel (8), and the bottom metre of the heritage lamp post (1).
These were built from what such objects certainly have and are marked unverified on their sheets.
