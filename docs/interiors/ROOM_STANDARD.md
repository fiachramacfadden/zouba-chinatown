# Room standard (walk-in shop interiors)

How the kaya-toast room (`src/interiors/places/yakun*.ts`) is built, written so the next room (a
medical hall, a provision shop, an office, a clinic) can be built to the same standard in one pass.
This file grows with each item of the room's brief; this pass covers the working counter (the kopi
station and toast grill, redone after the owner's review) and the hook for table settings.

## The bar and the test

A render beside a dated photograph at the same framing, focal length and light, that a viewer cannot
tell apart. Every pass ends with a sheet: BEFORE and AFTER from the same cameras, the photograph crop
(look-only, in an uncommitted copy of the sheet), numbers, and what still differs, worst first. Old
objects still in frame are named as untouched.

Workshop: `tools/workshop/objects/yakunRoom.json` holds every camera. Capture with
`node tools/workshop/capture.mjs yakunRoom --variant after --lods 0 --shots <names>`; a BEFORE from an
earlier commit is captured in a worktree of that commit with `ZB_OUT=<dir>` (README there). The
counter sheet is `python3 tools/interiors/stationSheet.py <before dir> [refs checkout]`.

## What made the difference at the counter (lessons)

1. **Metal must have something to reflect.** Indoors the sky reflection is (rightly) shut out, so every
   metal was reflecting nothing and read as grey plastic. `room/stainless.ts roomEnv()` raytraces a box
   room (tiled dado and grout, a maroon band, a shelf of coloured tins, tube lamps in the ceiling, the
   bright door, a quarry floor) into a 256 x 128 float panorama; the counter materials carry it as their
   own `envMap` and define `ZB_OWN_ENV`, which tells the lighting (`src/game/worldAO.ts`) to keep their
   reflection instead of replacing it with the room's flat leak. Its strength against the lamps is
   `ENV_K` in `room/setup.ts` (3.4, set by eye against the kopi-pot photograph).
2. **Stainless is a surface, not a colour.** `steelTile()` bakes a 0.5 m repeat: grain along u at three
   scales, wiped arcs, fingerprints in hands of three or four, splashes of dried drops with chalky rims,
   scratches mostly along the grain, faint grease. Keep all of these faint: the first version had them
   strong and read as a cartoon of dirt. The material is physical with anisotropy along the grain.
3. **Sheet metal is never flat.** `dent()` pushes a subdivided part (`panel()`) a fraction of a millimetre
   along its normal from a noise field and bends the normals by the field's slope, plus a few sharp
   knocks per square metre: reflections wobble as on real doors and pots. Grime is a vertex shade
   (darker at the kick, round the pulls).
4. **Food is shape first, then surface.** A slice of bread is the crowned outline of a sandwich loaf,
   a ring of crust, a top that curls with heat (`toastKit.ts sliceGeo`), not a box. Its face is crumb:
   cellular pores of three sizes stretched along the rise, browning in blotches from the edges in,
   wire marks only where the clamp touched. Butter is pale (not yellow), soft-cornered, with knife drag on
   cut faces; it sits on its opened foil.
5. **Wet and dirty is its own material.** `spills.ts` marks (runs, pools, drops, rings, smears, streaks)
   are glossy transparent decals that reflect the room; the colour per mark (milk, coffee, water, kaya,
   grease) is the vertex colour, so one shape serves all. Soot and ash use the matt decal sheet.
6. **Clutter is the realism.** The photographs of working counters are packed edge to edge. Every
   working surface needs things in use, things waiting, things spilt and things that do not belong.

## The counter kit (`src/interiors/room`)

| File | What it gives a room |
| --- | --- |
| `stainless.ts` | `steelTile`, `roomEnv`, `dent`, `panel`, `uvSteel`, `steel(kit, geo, m, opts)` (adds a part in the `steel` material: room-space uv, dents, grime), `floorGrime` |
| `larder.ts` | the larder atlas (1024, `FOOD` regions): toast faces, crusts, butter, foil, kaya, three milk-tin labels, a tin lid, milk, coffee, sugar, sock cotton, wet terry, rag, bread bag, charcoal, embers, ash, sooted steel, cast iron, old aluminium, enamel, egg, egg-tray pulp, charcoal sack, palm fan, PE chopping board, plastics, timber, crumbs, kopi-powder and malt labels. `paintLarder(bk)` |
| `spills.ts` | `bakeSpills()` (512 sheet), `spill(kit, kind, m, w, h, colour, alpha)`, `spillFlat`, colours `MILK COFFEE WATER KAYA GREASE TEA` |
| `toastKit.ts` | `softBox`, `sliceGeo`, `slice(kit, m, 'raw' or 'light' or 'done' or 'kaya', variant)`, `charcoalGrill` (returns rack height), `toastClamp`, `butterPlate`, `knife`, `kayaTub`, `crumbs`, `board`, `bagLoaf` |
| `backBar.ts` | `steelBench` (top with turned-down front edge, upstand, carcass, hinged pressed doors, pulls, hinges, bullet feet; `skip` leaves bays for a built-in), `steelShelf`, `sinkBowl`, `chillerDoors`, `kettle`, `gasRing`, `kopiPot` (stainless or old aluminium), `kopiSock` (in a pot or on a hook), `milkTin` (sealed, punched, open with spoon and drip), `antMoat`, `rag`, `hungCloth`, `bagBundle`, `hangRail`, `eggPot`, `sugarTub`, `crumbsOf`, `spoonTub`, `cupStack`, `powderTin`, `maltTin` |
| `tableHook.ts` | `setTableSettingBuilder(f)`, `tableSetting(kit, place, standIn)`: the drop-in point for table settings |

A room turns the kit on with `counter: true` in its `openRoom()` paint (`room/setup.ts`). That registers
`steel`, `food`, `foodLit` (embers, emissive from the atlas) and `wet` at levels 0 and 1, and plain
untextured stand-ins at level 2. Samplers of their own: steel 3 (albedo and roughness, normal and
metalness, the room panorama), food 3, foodLit 2, wet 2; all within the five allowed.

Builders stand at a matrix with the origin on the surface they sit on and their front toward +z; they
return early at level 2 and keep only the big shapes at level 1.

## Table settings (drop-in)

Table settings are built separately (the hero food work) and replace the room's stand-ins without
touching the rooms. A room asks for each place with `tableSetting(kit, place, standIn)`; a registered
builder (`setTableSettingBuilder`) that returns true takes the place. `place` gives the room, the
matrix (origin on the table top in front of the diner, +z toward the diner), what the room wants there
(`set`, `eating`, `done`, `kopi`, `iced`, `chope`, `empty`), a seed, whether someone sits there, and the
level of detail. The builder draws into the room's kit with the room's materials (`set`, `food`,
`steel`, `wet`, `glass`, `decal`) or registers its own. Ya Kuan's places are `PLACES` in
`places/yakunTables.ts` (the first five seated) plus the pick-up point on the counter.

## Numbers (Ya Kuan, whole room from the door, after this pass)

| Level | Triangles | Draw calls | Textures | Texture memory |
| --- | --- | --- | --- | --- |
| 0 | 430 324 | 77 (room kit 60) | 23 | 75.3 MB (room kit 55.8 MB) |
| 1 | 52 982 | 51 (room kit 34) | 21 | 35.7 MB (room kit 10.1 MB) |
| 2 | 2 318 | 30 (room kit 13) | 15 | 30.3 MB (room kit 1.8 MB) |

Before this pass, level 0 was 331 294 triangles, 55 draw calls, 17 textures, 60.5 MB. The counter adds
the steel tile (512), the larder atlas (1024, two textures), the spill sheet (512) and the panorama.
Room build at level 0 is about 2.5 s in software WebGL (bake 2 s), done once when the player comes near.
