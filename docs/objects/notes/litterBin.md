# 4. Green public litter bin (`litterBin`)

- Geometry: `src/game/objects/litterBin.ts` (`buildLitterBin()`, `litterBinGeometry(q)`, `LBIN`, `LBIN_RECTS`).
- Surfaces: `tools/workshop/bake/recipes/lbin.ts` -> `public/textures/objects/lbin_a.webp`, `lbin_n.webp`, `lbin_o.webp` (1024).
- Workshop: `tools/workshop/objects/litterBin.json`, `tools/workshop/entries/litterBin.ts`. Sheet: `docs/objects/shots/litterBin.jpg`.

## Third pass: rebuilt as the round drum of the photograph

The square hooded bin of the first two passes was a guess and the wrong shape. It is replaced by
the bin in `set3/bus_stop_sg/bus_stop_sg_07.jpg` (look-only; Singapore Expo bus stop, 2024-12-03,
CC BY-SA 4.0, LN9267), at about x 440-760, y 840-1200 of the 1920 x 1440 file.

### Measured (bin about 143 px across; scale from the bus-stop pole beside it, about 4.2 mm per px horizontally and 4.7 mm per px vertically at the camera's roughly 22-27 degree downward view)

| What | Photograph | Built |
| --- | --- | --- |
| Plan | round | round |
| Height | about 1.5 to 1.55 times the diameter | 0.974 m on 0.61 m (1.6; the bin sits at the edge of a wide-angle frame, which widens it) |
| Base | a wide bucket, the bottom quarter, nearly as wide as the bead | 0.61 m across, 0.25 m tall, rolled rim |
| Bead | a rolled bead at the foot of the cover, proud of both | 0.63 m across, 58 mm tall |
| Cover | tapers in a little towards the top | 0.60 m at the bead to 0.566 m under the lid |
| Lid | a shallow dome with a rounded edge that overhangs the wall | 0.58 m across, 60 mm edge, dome rising 5.5 mm |
| Openings | right one from 22 to 79 degrees round the drum, left one from -45 degrees past the silhouette; so three, 120 degrees apart; wider than tall, rounded | three, 54 degrees (0.27 m) wide, 0.215 m tall, 80 mm corners, top 14 mm under the lid skirt, cut through a 6 mm wall with an eased lip |
| Dish | pressed stainless, about 0.27 m across, well behind the axis | flange 0.268 m, bowl 0.19 m, drain hole 40 mm, centre 0.12 m behind and 0.02 m left of the axis |
| Slot | a small dark slot to the right of and behind the dish | 32 x 7 mm key slot |
| Emblem | a faint round moulded emblem under the right opening, about 0.1 m | a ring and an invented tree crest in relief under each opening |
| Colour | #127d6f mid-wall, #208e7e towards the light, #025f53 on the shaded base | albedo #08655d to #2a8a83, top chalked paler |
| Wear | white flecks just under the bead and on the top, grey dust and ash on the top, bright dish flange, grey ash in the bowl | built; plus kick scuffs low on the base, damp at the foot, runs under the openings |
| Inside | a pale grey bag fills the lower part of the openings | grey bag folded over an inner hoop at 0.8 m |

Web search for the model (2026-12-09): no official drawing found. The closest retail listings
of round polyethylene street bins sold in Singapore (Ausko P151: 600 mm across, 972 mm tall;
MP9/FT: 400 x 965 mm, with an ash-tray top) agree with the measured envelope. The listing pages
(eezee.sg) could not be opened from the build machine; the figures are from the search results.
NEA states it places more than 11,000 litter bins in public areas, mostly at bus stops and busy
pavements (https://www.nea.gov.sg/media/readers-letters/index/there-are-more-than-10-000-trash-cans-across-the-island).
No further dated photographs could be downloaded (image hosts are blocked from the build machine).

### Construction

Base (lathe, rolled rim); cover: bead (lathe), wall as three 120-degree patches whose inner
edges are the openings' outlines and outer edges meet plain rings above and below vertex for
vertex, so the holes are clean at any distance; the reveal of each opening (eased outer lip, 6 mm
cut face, inner lip); the cover's inner wall with the same openings; lid edge (lathe) and domed
top as an annulus round the off-centre dish, mapped flat from above into its own square, with a
slope that meets the edge's last chord (no crease line); the stainless dish (flange, rolled edge,
bowl, drain hole); lid underside, inner hoop with a folded grey bag, base floor.
Far level: plain wall, the openings painted into the wall's unused texels.

### Numbers (measured)

| Level | Triangles | Samplers |
| --- | --- | --- |
| LOD 0 (to 9 m) | 24,592 | 4 |
| LOD 1 (to 30 m) | 3,400 | 3 |
| LOD 2 | 544 | 1 |

One part, one material. Textures: `lbin` 1024 x 3 (3 of the 5 allowed), shared `detail_plastic`.

### Names

Kept: `buildLitterBin`, `litterBinGeometry`, `LBIN`, `LBIN_RECTS` (new contents). Gone:
`lbinFrontZ`, `lbinHoodLen`. New: `LBIN_SEAM`, `lbinU`, `lbinWallR`, `lbinWallV`, `lbinOpenSd`,
`lbinNearestOpen`, `LID_TOP_R`, `lbinDomeY`. The game's call site and prop names are unchanged
(`litterBins`, `litterBinsL0`, `litterBinsL2`); the collider radius 0.3 m still fits (0.315 m at
the bead).

### Still differs

See the sheet. Chiefly: one photograph from one side; three openings inferred from two; emblem
invented; no sticker or bin number; the render's wall is more even than the photograph's.

## Integration (second pass, before the rebuild)

Unchanged this pass, as instructed, but the reason given for that no longer holds: a photograph
of the green public street bin does exist in the look-only set. `set3/litter_bin_sg/` has none
(`litter_bin_sg_01.jpg` four coloured two-wheel wheelie bins beside a planter, `_02.jpg` two blue
four-wheel recycling containers of July 2026, `_04.jpg` a dark blue four-wheel recycling container
with a yellow hatch, `_05.jpg` a blue and a green household wheelie bin on a verge), but
`set3/bus_stop_sg/bus_stop_sg_07.jpg` (Singapore Expo bus stop, 2024-12-03, CC BY-SA 4.0, LN9267)
shows one beside the shelter at about x 500-670, y 895-1160 of the 1920 x 1440 file.

What that photograph shows, against what is built:

| | Photograph | Built |
| --- | --- | --- |
| Plan | round drum | rounded rectangle, 0.5 x 0.42 m |
| Shape | a plain cylinder on a slightly wider skirt that takes the bottom quarter, with a step between them; flat-domed top | tapered body on a recessed plinth under a separate hood |
| Openings | two (at least) upright ovals in the upper side wall | two rectangular slots 300 x 130 mm in the hood |
| Top | a stainless stub-out dish in the middle of the top | a stub-out dish (kept) |
| Colour | blue-green: sampled #127d6f mid-wall, #208e7e towards the light, #025f53 on the skirt (12 px patches at 600,1040; 650,1050; 600,1130) | dark green, yellower |
| Door, label | none visible on the side shown; a faint round moulded emblem on the wall | hinged service door with lock, white label |

So the built bin is the wrong shape. It was not rebuilt in this pass because the instruction was
to leave it; rebuilding it to this photograph is the first thing to do next (one view, so the far
side, the foot and the inside would still be unverified).

- Replaces: the private `litterBin()` geometry in `src/game/streetFurniture.ts` (line 35 on
  `origin/main`, `origin/am-integrate2`, `origin/am-props`, `origin/am-realism` and
  `origin/am-facades`) and its call `inst(litterBin(), mat, bins, 'litterBins')` (line 336 on all
  five). On this branch the swap is already made: `addInstancedLods({ scene, obj: buildLitterBin(),
  matrices, name: (_p, lod) => 'litterBins' + (lod === 1 ? '' : 'L' + lod) })` at
  `src/game/streetFurniture.ts` line 339.
- Signature: `buildLitterBin(): DetailObject`; `litterBinGeometry(q: 0 | 1 | 2)`.
- Cost: 7,710 / 698 / 164 triangles; one draw call per level; `lbin_a/n/o` at 1024 (3 x 5.6 MB
  decoded with mips = 16.7 MB) plus the shared 256 plastic tile; 4 / 3 / 1 samplers.
- How many: bins are placed by rule, not from data: one every 23 m (major roads) or 31 m (minor)
  along each side of every carriageway, thinned by the clearance tests in
  `buildStreetFurniture()`, which returns the count as `bins`. A 150 m street with both sides
  walked gets 8 to 12 before thinning. At the far level 12 bins are 1,968 triangles; the two
  nearest at LOD 0 add 15,420.
- Collision and knock-over: `queueStaticCollider(p.x, p.z, 0.3, 'bin')` per bin; prop kind `bin`
  in `props/propCatalog.ts` has `bodies: ['litterBins']` and
  `companions: ['litterBinsL0', 'litterBinsL2']`, so a hit bin disappears at every level and the
  prop system's tumbling body takes over.
- Night: none.
- Blocker: none now. The earlier one (street furniture built before a call that reset the
  level-of-detail sets) is gone: `resetObjectLods()` is called once at the start of
  `buildPhotorealisticSingapore()` (`src/game/singaporeWorld.ts` line 308). On the other branches
  that call does not exist yet, so it arrives with this branch.
