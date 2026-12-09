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

## Second pass (deeper): what changed, and where to read it

The sections below describe the first pass. The second pass rebuilt most objects against further
look-only photographs (`set3/` and backgrounds of `set2/`); each object's note now has the
photographs used, the measurements, the numbers and an "Integration" section (call site replaced
on every branch, signature, cost per level, instance counts, collision, night hook, blockers),
and each sheet prints what was checked against which photograph. Where a note and a section
below disagree, the note is current.

| Object | Note | What the second pass did | Triangles LOD 0 / 1 / 2 |
| --- | --- | --- | --- |
| 1 heritage lamp post | `notes/heritageLamp.md` | lantern redone to `lamp_post_2`, `_3` (open scrolled brackets and a finial instead of a glazed lower tier, LED module), touch-up paint, panes that mirror the sky, the festive rod and light drops as an optional part (`festive: true`, `buildLampFestive()`), night state; also seen in an earlier bronze livery in `set2/lantern_signs/lantern_signs_07.jpg` | twin 40,700 / 7,190 / 380; festive part 8,086 / 868 / 104 |
| 2a traffic-signal pole | `notes/signalPole.md` | heads, cowls, brackets and post to `set3/push_button_signal` 01, 03, 05, 08 and `traffic_light_1`; LED-dot lenses with a state per aspect, pedestrian figures and countdown (`objects/signalLens.ts`); the galvanised box above the pedestrian head belonged to the street-name sign and is gone; no photograph shows a backing board, so none is built | assembly 23,800 / 4,358 / 484 |
| 2b standard column | `notes/stdLamp.md` | no longer without a photograph: found in the backgrounds of `set2/bus_dd_enviro500/bus_dd_enviro500_03.jpg` and `_07.jpg`, `set2/police/police_02.jpg`, `set3/bus_stop_sg/bus_stop_sg_01.jpg`; rebuilt as an octagonal three-length shaft with a black foot, number plate (`buildStdLampDigit`), bent arm and LED lantern (`led: true`), night state | single 3,920 / 852 / 98 |
| 3 street-name sign | `notes/streetSign.md` | not reworked (merged from `am-signs`); integration note only | see section 3 |
| 4 litter bin | `notes/litterBin.md` | third pass: rebuilt as the round drum of `set3/bus_stop_sg/bus_stop_sg_07.jpg` (base, cover with bead and three cut openings, domed lid, off-centre stainless dish, emblem, grey bag) | 24,592 / 3,400 / 544 |
| 5 ground furniture | `notes/ground.md` | not reworked; integration note only | see the note |
| 6 market kiosk | `notes/kiosk.md` | stock rebuilt as real items to `set3/kiosk_goods/kiosk_goods_03.jpg` and `lamp_post_2.jpg` (bagged keyring cards on pegboard hooks, magnets, plush, tote bags, T-shirts, fans, charms, snacks, beam lanterns: 869 items in 190 designs, `objects/kioskGoods.ts`), stool, cash box, wall fan, LED battens with a night state, cables, flaking posts; far levels are painted panels; second sheet `shots/kiosk_goods.jpg` | 155,060 / 1,364 / 440 |
| 7 A-frame, hanging sign | `notes/shopSigns.md` | A-frame as a mitred aluminium snap frame with a bowed reflective cover (`aframeCover`) and bent legs; hanging sign unchanged | A-frame 3,836 / 236 / 32; sign 3,140 / 868 / 112 |
| 8 bus stop | `notes/busStop.md` | pole sign rebuilt as the two-post totem of `set3/bus_stop_sg/bus_stop_sg_01.jpg` with colours from `_07`; route panel laid out as `_05` with a route per service; roof on its own texture set; glass, benches, light fittings, night state | one stop 29,580 / 3,186 / 544 |
| 9 potted kumquat | `notes/pottedKumquat.md` | third pass: curved waxy leaves with matt undersides, yellowing and damaged leaves, dimpled fruit with a calyx, crumpled bows, glazed stoneware pot | 92,584 / 2,752 / 196 |
| 10 red lantern | `notes/redLantern.md` | third pass: cloth skin (sag between ribs, weave tile, fading, tide marks, dust), a real woven knot, frayed tassel | string of five: 52,484 / 2,624 / 720 |

All of them together on a street: workshop scene `street_set`, sheet `shots/street_set.jpg`.

## Third pass (2026-12-09): a street of stalls, and the objects in the game

- **Pagoda St stalls** (ledger row 1): six kiosk variants and a shut one (`KIOSK_VARIANTS` in
  `objects/kiosk.ts`), eight dressing kits (`objects/stallDressing.ts`: cartons, trolley, tarps,
  stool, crate, umbrella or broom, the stall-holder's things), ten painted fascias plus the baked one
  (`objects/kioskFascia.ts`); 66 kiosks on Pagoda St, no neighbour sharing a variant, kit or name.
  Note: `notes/stalls.md`. Workshop scene `kioskRow`.
- **In the game behind `?heroObjects=1`**: kiosks, A-frames, kumquats and the photographed
  barrel-lantern strings (New Year only), steel and island bollards, the bus-stop kit. Note:
  `notes/wiring.md` (what replaces what, what is not wired and why).
- Sheets with game frames beside the dated photographs: `sheets/stalls_street.jpg`,
  `sheets/stalls_variety.jpg`, `sheets/wired_objects.jpg` (`tools/workshop/gamesheet.py`; game frames
  from `tools/audit/capture.mjs`). Unlike `shots/`, these sheets carry small look-only crops of the
  photographs with their credits, as the ledger's audit sheets do; no photo file is in the repo.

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

Code: `src/game/objects/streetSign.ts` (plates, free end, holder) and `streetNameFace()` in
`src/game/ltaSignFaces.ts` (green, border line, lettering); surfaces:
`tools/workshop/bake/recipes/ssign.ts`; workshop entry `tools/workshop/entries/streetSign.ts`;
typeface strip `tools/workshop/fontStrip.py`; sheet: `shots/streetSign.jpg`.

| Page | Date | Licence | Shows |
| --- | --- | --- | --- |
| the owner's three reference photographs (stock, not copied) and `owner/street_sign_uppcross_2026.jpg` in the look-only branch | 2026 | look-only | plate shape, border, two plates, lettering, mounting |
| https://commons.wikimedia.org/wiki/File:Singapore_Traffic-signs_Warning-sign-03.jpg | 2015-02-20 | CC BY-SA 3.0 (CEphoto, Uwe Aranas) | a Maxwell Rd sign nearly edge-on (top left, out of focus): pale edge band, border line, fixings |

### Measured proportions (the owner's measurements; H = plate height)

| What | Real sign | Built (constant) |
| --- | --- | --- |
| Plate | flat green plate, constant height, length follows the name; about 4.5 H long for "Pagoda St" | H = 0.22 m; "Pagoda St" comes to 0.978 m = 4.44 H; never shorter than 4.0 H (`NAME_PLATE.minLen`) |
| End at the post | square (at most a tiny radius) | square, inside the holder |
| Free end | NOT a half-round: each corner rounded at 0.28 to 0.35 H, a straight vertical edge of 0.3 to 0.45 H between them | radius 0.30 H = 66 mm, straight edge 0.40 H (`SSIGN.corner`, the one number to tune) |
| Border | thin white line all round, about 0.04 H in from the edge and 0.03 H thick, following the corner radius and the square corners | `NAME_PLATE.borderIn` 0.04, `borderW` 0.03 |
| Colour | mid, slightly bluish traffic green, about #0f7a5a to #138060 in sun; older plates duller and yellower; lettering and border very slightly off-white | albedo #0a735a (renders about #107752 in the workshop sun), white #f1f3ec |
| Two plates | English above, Chinese beneath, the same height and length, about 0.15 H apart (an older style has a smaller separate Chinese plate: not built) | both 0.22 m, gap 0.033 m (`SSIGN.gap`) |
| English lettering | mixed case, road type abbreviated ("Pagoda St", "Upp Cross St", "New Bridge Rd"); a humanist sans at medium weight, letter-spaced 0.10 to 0.15 em, cap height about 0.5 H, centred vertically, clear of both ends | Rosario Medium, tracking 0.12 em, cap height 0.50 H, margins 0.42 H from the free end and 0.27 H from the holder |
| Chinese lettering | medium Hei face, widely spaced (about one character-width apart on a short name) | 0.50 H characters, up to one character-width apart, tighter on long names |
| Mount | a white or grey box-section holder the plate end slides into, on the side of a round post (the brown or olive lamp column on heritage streets) | pale sleeve 45 mm long, 6 mm proud, two fixings a side; the arm and bands of the sign system fix it to the post |
| Finish | thin sheet with a folded or boxed edge (pale band), slight retro-reflective sheen, light weathering | 22 mm folded edge in pale grey, sign-face roughness 0.38, a little dust under the top edge and faint runs |

From the look-only Upp Cross St photograph (about 220 px wide at the sign): the free-end corner
reads 0.29 to 0.35 H with a straight edge of about 0.4 H, so 0.30 stands; the letters are round
and open (the o is about as wide as the x-height, the x-height about 0.64 of the cap height), which
is a humanist sans of ordinary to slightly narrow width, wide-spaced, rather than a strongly
condensed face.

### Typeface

No official statement of the typeface was found. Published accounts attribute the green
street-name signs introduced in the early 2000s to Rotis (Otl Aicher, 1988; the sans-leaning
Semi Sans cut matches the photograph); it is proprietary, so it is not used. (Wikipedia notes the
other road signs use an unnamed face close to Charles Wright; the LTA identity typeface is the
MRT's, not the street signs'.) Sources: https://remembersingapore.org/old-bus-stops-street-name-signs/ ,
https://en.wikipedia.org/wiki/Road_signs_in_Singapore ,
https://en.wikipedia.org/wiki/List_of_public_signage_typefaces .

Openly licensed candidates were set in "Pagoda St", "China St", "Church St", "Pickering St" and
"Cross St" at one cap height and 0.12 em tracking (the strip in the sheet): Asap Condensed Medium,
Barlow Semi Condensed Medium, Fira Sans Condensed Medium, PT Sans Narrow, Encode Sans Condensed
Medium, Saira Semi Condensed Medium, IBM Plex Sans Condensed Medium, Carrois Gothic, Gudea and
Rosario Medium (Cabin Condensed, Alegreya Sans, Ropa Sans, Scada, Molengo and others were looked
at and dropped earlier).

**Chosen: Rosario Medium** (Omnibus-Type; SIL Open Font Licence 1.1). Why: it has every letterform
on the list (double-storey a, single-storey g with an open tail, t with a slanted cut at the top
of the stem, round dots on i, a narrow S, x-height 0.68 of the cap height against about 0.64
measured), its strokes have the slight modulation and flared endings of the real lettering, and its
round C, o and p match the photograph's letter widths, so "Pagoda St" at 0.12 em comes to the
measured 4.5 H plate without squeezing. The condensed candidates have the right skeleton in places
but uniform, engineered strokes and letters visibly narrower than the photograph's (Asap and Encode
Condensed are closest of those; Barlow, Saira and Plex are squarer; Fira is too heavy; PT Sans
Narrow too light and narrow). Carrois Gothic and Gudea have the width but plainer, more geometric
forms.

Bundled as `public/fonts/Rosario-Medium-latin.woff2` (the wght 500 instance of the variable font,
subset to Basic Latin, 7.5 kB) with `public/fonts/Rosario-OFL.txt`. Chinese: the repo bundles no
Chinese font, so the plates use the device's Hei face (PingFang SC, Noto Sans SC, Heiti SC,
Microsoft YaHei, WenQuanYi Zen Hei) at weight 500.

Drawn only after the font is in: `loadSignFonts()` is awaited with the furniture data
(`loadLtaFurnitureData`), `nameFontReady()` is true only when the canvas measures three glyphs to
the widths in the font's own advance table (a fallback face fails that), plate lengths come from
that table rather than from the canvas, and `buildSignAtlas()` redraws the name plates if it was
ever called before the font arrived. The workshop entry refuses to render otherwise and writes the
measured widths to `stats.json` (printed in the sheet). `node tools/workshop/fontProof.mjs` builds the
atlas on purpose before the font has loaded and shows the guard redrawing it (in the sheet); it
fails if the guard does not fire.

Numbers (the sheet's sign: two plates and two holders, with the stand-in post, arm and bands of
256 triangles): LOD 0 2,276 triangles, LOD 1 828, LOD 2 548. Per plate (body + free end) 374 /
178 / 38; per holder 636 / 108 / 108. One 512 set `ssign` plus the shared powder-coat tile (4, 3
and 1 samplers per material).

In the game: names unchanged (`ltaNameBlade`, `ltaNameBladeCap`, `ltaNameBladeCn`,
`ltaNameBladeCnCap`, `ltaNameCleat`, with `L0` and `L2` forms; `buildStreetSignPart`,
`streetSignGeometry`, `streetNameFace`, `SSIGN`, `SSIGN_RECTS`); the `cleat` part is now the
holder. Street names and Chinese names are the game data's own; only the rendering changed.

Falls short: see the sheet (typeface is a near match, not the real one; system Chinese font;
holder and depth estimated; not yet seen in the running game on a GPU).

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
| 4 litter bin | `notes/litterBin.md` | `shots/litterBin.jpg` | one: `set3/bus_stop_sg/bus_stop_sg_07.jpg` | yes (`litterBins`, three levels) |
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

## 12. Maxwell Food Centre hall (`maxwellFloor`, `maxwellStall`, `maxwellAisle`)

Look-only photographs in the refs checkout, `set3/hawker_maxwell/` (files 01 to 08; file 09 is
People's Park Complex and was not used). All taken 2024-05-14 by Bahnfrend, CC BY-SA 4.0.

| Page | Shows (for the hall) |
| --- | --- |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(04).jpg | end bay: red-brown floor with cream bands, green tables with red stools, a closed stall with its shutter down beside three open ones, arched and rectangular fascia lightboxes, a lit menu lightbox filling a stall's side, a glass-door chiller and crates at a drinks stall, the orange trusses, lanterns and fans |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(05).jpg | the main aisle looking down the hall: two rows of red lanterns, cream cylinder pendants, white three-blade fans, orange trusses under grey corrugated sheet, orange columns at the stall line, ochre floor with a red-brown band at the right, about one stall in three shuttered |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(06).jpg | the same aisle with the cleaner's trolley (black, three shelves, stacked red, orange and green bowls) |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(07).jpg | one open stall front from 2 m: curved-top fascia lightbox, lit menu lightboxes above and beside the counter, stainless counter with a stack of dark trays under it, yellow tilt bins, stacked bowls, an urn, a wall shelf, bags on hooks, the drain grating, a blue drum and tubs on the floor; stall number on a black plate at the pilaster head |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(08).jpg | drinks stalls: glass-door chillers lit inside, crates of bottles stacked in front, coconuts and cane on show, a small lit price board on a stand |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(09).jpg | across an aisle: ochre field, cream band, red-brown band, recessed access cover, a hanging hexagonal tray-return sign in blue, hanging banners, a closed stall, a steel wire rack and yellow crates at a stall side |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(10).jpg | the aisle with blue stools: a tray-return shelf with brown trays at a stall front, wall fans on the trusses, a boxed duct, a fruit-juice stall with a bulb-edged sign and a lit fruit display |
| https://commons.wikimedia.org/wiki/File:Maxwell_Food_Centre,_2024_(11).jpg | a narrower aisle: shuttered runs of two and three stalls, a queue pole with a "Please Q here" card, a flat trolley, bins, crates of bottles, sugar cane standing in a tub |

Web search, 2026-12-09. The search tool returned titles and snippets only; no page or image on
these hosts could be opened from the build machine, so none of these was looked at. They are
recorded as leads for whoever can open them, not as sources of anything built:
- https://commons.wikimedia.org/wiki/Category:Maxwell_Food_Centre (lists "Maxwell Food Centre Interior 2025-09-12.jpg")
- https://commons.wikimedia.org/wiki/File:Lunch_time_at_Maxwell_Food_Centre.JPG (2013, the hall at lunch)
- https://en.wikipedia.org/wiki/Maxwell_Food_Centre (history, 103 stalls after the 2001 renovation)
- https://www.roots.gov.sg/places/places-landing/Places/surveyed-sites/maxwell-road-food-centre
- https://www.roots.gov.sg/stories-landing/stories/Hawker-Centres/Maxwell-Road-Food-Centre
- https://eresources.nlb.gov.sg/infopedia/articles/SIP_926_2005-01-24.html
- https://www.ricemedia.co/current-affairs-features-midnight-maxwell-food-centre-shadow-lucrative-hawker-business/ (the hall at midnight: most stalls shut)
- https://www.lighting.co.jp/news/detail/111 (a 2022 lighting project: the hall's light at night comes mostly from the stall signs and stall interiors)
- https://mothership.sg/2022/06/maxwell-food-centre-mice (a photograph of the roof beams)
- https://danielfooddiary.com/2024/08/04/maxwellfoodcentresg/ and https://eatbook.sg/maxwell-food-centre-guide/ (stall fronts; stall opening hours)
- https://www.nea.gov.sg/media/news/news/index/tray-return-initiative-to-roll-out-to-all-hawker-centres (tray-return racks; separate halal and non-halal stations)
- https://mustsharenews.com/halal-tray-return/ (paired racks with header signs)

Second pass (the owner's review of the aisle sheet beside these photographs), and set 8 in the refs
checkout, `set8/chickenrice/` (look-only; licences as listed in its SOURCES.txt). Used:
- https://commons.wikimedia.org/wiki/File:Tiantian_chixrice.JPG (2008-03-22, CC BY-SA 3.0) and
  https://commons.wikimedia.org/wiki/File:Tian_Tian_Hainanese_Chicken_Rice,_Singapore.JPG (2008-08, CC BY-SA 1.0):
  the famous chicken-rice stall at Maxwell: a blue arched fascia, a full-width strip of lit dish
  photographs, the right side of the opening and the counter front papered with framed press cuttings,
  magazine covers, certificates and a yellow "recommended" poster; poached chickens hanging behind glass.
  Built for every named stall of the game as an invented press board (no real paper or award named).
- https://commons.wikimedia.org/wiki/File:Singapore_food_-_Tian_Tian_chicken_rice_Nov_2016.jpg (2016-11-16, CC BY-SA 4.0),
  https://commons.wikimedia.org/wiki/File:Hainanese_chicken_rice_in_Singapore.jpg (2015-05-06, CC BY-SA 4.0),
  https://commons.wikimedia.org/wiki/File:Food_天天海南雞飯,_麥士威熟食中心,_隨拍,_新加坡,_Tian_Tian_Hainanese_Chicken_Rice,_Maxwell_Food_Centre,_Snapshot,_Singapore_(23591563750).jpg (2015-12-16, CC BY-SA 2.0):
  the plate (green or yellow melamine, sliced chicken shingled on a mound of rice, cucumber, chilli in a
  saucer, a bowl of soup). The plate is the am-table builder's and was left as it is.
- https://commons.wikimedia.org/wiki/File:Newton_Food_Centre_food_stalls.jpg (2025, CC BY-SA 4.0): another
  centre's stall fronts, for how much is stacked outside them (crates, cartons, coolers) and the fans.
- Roof steel colour sampled in 2024 (02), (05), (06), (08) under the roof: median about (106, 55, 20),
  10th to 90th percentile (65, 40, 31) to (209, 53, 10). Floor in the same photographs: median about
  (90, 88, 62); whole-frame median luma 74 to 95.

What the hall is made of, with measurements, and what was built from it: `notes/maxwellHall.md`.

## Objects with no photograph at all

After the second pass: the push-button unit, the lit countdown, an arrow aspect and the post foot
(2a), tactile paving and the dropped kerb (5), and the last half metre of the heritage lamp post (1).
These were built from what such objects certainly have and are marked unverified on their sheets.
