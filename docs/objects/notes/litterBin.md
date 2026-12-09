# 4. Green public litter bin (`litterBin`)

- Geometry: `src/game/objects/litterBin.ts` (`buildLitterBin()`, `litterBinGeometry(q)`), helpers in `src/game/objects/kitExtra.ts` (`loftRR`, `capRR`, `smoothRings`).
- Surfaces: `tools/workshop/bake/recipes/lbin.ts` -> `public/textures/objects/lbin_a.webp`, `lbin_n.webp`, `lbin_o.webp` (1024).
- Workshop: `tools/workshop/objects/litterBin.json`, `tools/workshop/entries/litterBin.ts`. Sheet: `docs/objects/shots/litterBin.jpg`.

## Reference photographs

None at the time of the first pass (see "Integration (second pass)" below: one has since turned up). Every folder of the look-only set was searched (lamp_post 1-5, traffic_light, bus_double, bus_single, bus_interior, taxi, police_car). The only bin anywhere is a red and yellow resort bin behind the car in taxi_6 (https://commons.wikimedia.org/wiki/File:ComfortDelGro_SHC8715H(Singapore_Taxi)_12-11-2023.jpg, 2023-11-12, CC BY-SA 4.0, LN9267), which is a different object and was not used. Image sites cannot be reached from the build machine. So nothing was measured from a photograph and the render was not compared with one.

## What was built

Kept from the earlier model (`litterBin()` in `src/game/streetFurniture.ts`): footprint 0.5 x 0.42 m, height just under 1 m, dark green, a hood with an opening front and back, a grey plinth, a white label on the front.

Added, as construction such a bin has:
- one-piece moulded body (rounded-rectangle loft, slight taper to the foot) on a recessed plinth;
- separate hood: 5 mm skirt lapping over the body, vertical wall, rounded shoulder and crown; two cut openings 300 x 130 mm with a 22 mm returned lip and a moulded bead; the inside of the hood is modelled, so the far opening shows through;
- inner container with a black bag folded over its rim and a bag floor 0.3 m down;
- front service door: a 3 mm joint (relief and dirt in the texture), two stainless butt hinges with knuckle and four rivets each, a round budget lock with a triangular spindle;
- pressed stainless stub-out dish on the crown with a perforated plate (5 mm holes at 10 mm pitch, in the texture);
- one printed label on the door (340 x 240 px for 240 x 170 mm).

Surfaces: through-coloured green polyethylene (chalking on top, pigment mottle, level rub marks, slanting scratches, pale knocks, rain runs from the skirt, sticky brown runs under the openings, damp growth at the foot, mould parting line on the sides, ash and melted stub burns round the dish, the ghost of a removed notice on the back); brushed stainless with ash and stub smears on the dish; creased black film for the bag; the label fades, yellows, is scratched and has a torn corner.

## Numbers (measured)

| Level | Triangles | Samplers per material |
| --- | --- | --- |
| LOD 0 (to 9 m) | 7,710 | 4 (albedo, normal, ORM, detail tile) |
| LOD 1 (to 30 m) | 698 | 3 |
| LOD 2 | 164 | 1 |

One part (`litterBin`), one material, one draw call per level. Textures: `lbin` 1024 x 3 maps, plus the shared `detail_plastic` 256 tile. The far level has no cut openings; the baker paints them dark into the hood's unused texels.

## Names

New: `buildLitterBin`, `litterBinGeometry`, `LBIN`, `LBIN_RECTS`, `lbinFrontZ`, `lbinHoodLen`; in kitExtra `loftRR`, `capRR`, `smoothRings`, `tube`, `blade`, `strip`, `rng`. Nothing existing was changed.

## Game

Not wired in. `streetFurniture.ts` still draws the old merged mesh `litterBins`. The swap is small (replace `inst(litterBin(), mat, bins, 'litterBins')` by `addInstancedLods({ scene, obj: buildLitterBin(), matrices, name: (_p, lod) => 'litterBins' + (lod === 1 ? '' : 'L' + lod) })` and add `litterBinsL0`, `litterBinsL2` as companions of the `bin` kind in `props/propCatalog.ts`), but `buildStreetscape()` runs before `buildLtaFurniture()`, which calls `resetObjectLods()` and would drop the set, so the reset has to move to the start of the world build first. Both files are shared, so this is left for integration.

## Still differs / unverified

- NO reference photograph: none of the look-only photos shows a Singapore public litter bin (the only bin in the set is a red and yellow resort bin in the background of a taxi photo, a different object), and the build machine cannot reach any image site. Nothing here was judged beside a photograph.
- Envelope (0.5 x 0.42 m, just under 1 m, dark green, hooded, opening front and back) is the earlier model's. Exact shape of the real bin (hood profile, opening size and which faces carry openings, taper) is unverified.
- Service door with two hinges and a triangular budget lock, the bagged inner container and the moulded bead round the openings are generic construction for a serviced street bin, not copied from the real one.
- Stub-out dish on the crown is from memory of such bins; its size, perforation and fixing are unverified, and bins in no-smoking zones have none.
- Label: wording (KEEP SINGAPORE CLEAN, a Chinese do-not-litter line, 'Littering is an offence'), pictogram and layout are generic. No agency logo, fine amount or bin number is shown because none could be checked.
- Colour is a guess at the usual dark green; wear (rub marks, runs under the openings, stub burns, damp growth at the foot, the ghost of a removed notice) is plausible, not observed.
- Not wired into the game: street furniture is built before buildLtaFurniture(), which calls resetObjectLods(), so an instanced-LOD set added in streetFurniture.ts would be dropped. The swap needs that reset moved; see the notes.
- Not yet seen in the running game on a GPU.

## Later: wired into the game

`streetFurniture.ts` now places the bins with `addInstancedLods()` (`litterBins` at the street level, `litterBinsL0` and `litterBinsL2` new, listed as companions of the bin prop). `resetObjectLods()` moved from `buildLtaFurniture()` to the start of `buildPhotorealisticSingapore()`, so sets added by any builder survive. The private `litterBin()` in `streetFurniture.ts` is no longer called.

## Integration (second pass)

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
