# Hero objects in the game: the `heroObjects` switch

State 2026-12-09, branch `am-objects`. Off by default; the old builders are untouched behind it.

- On: `?heroObjects=1` in the address, or `localStorage['zb.heroObjects'] = '1'`. `?heroObjects=0` turns
  a stored switch off again. Same form as `heroGround`, `herotrees` and `hero` on their branches.
- Code: `src/game/objects/switch.ts` (`heroObjectsEnabled()`, `lowTierNow()`, the night registry
  `registerNightObject()` / `setHeroObjectsNight()`, called from `GameEngine.toggleTimeOfDay()`).
- When the owner accepts the sheets, flip the default in its own commit (one line in `switch.ts`).

## What is wired, where, and what it replaces

| Object | Replaces (old path, kept behind the switch) | Call site | When |
| --- | --- | --- | --- |
| Market kiosk (`objects/kiosk.ts`), now in 6 open variants + 1 shut | the boxes, cube "goods" quads, fascia quads and glass of `buildPagodaStalls()` | `src/game/greenery.ts` `addHeroKiosks()`, from the same placement walk (bay 4.5 m instead of 2.9 m, aisle check 3.5 m instead of 3.1 m) | always |
| Stall dressing (`objects/stallDressing.ts`), 8 kits | nothing (new) | same | always |
| Kiosk fascias (`objects/kioskFascia.ts`), 10 names + the baked one | the fascia atlas `kioskSignAtlas()` | same | always |
| A-frame (`objects/shopSigns.ts` `buildAFrame`) | the flat menu card, `goodsCard(..., kind 5)` | `src/game/shophouses.ts`, five-foot-way props | always |
| Potted kumquat (`objects/kumquat.ts`) | the flat plants card, `goodsCard(..., kind 6)` | same | **New Year only** (`seasonFor().season === 'cny'`); the card stays on other days, because a kumquat on an ordinary day would be decor out of season |
| Red barrel lanterns (`objects/redLantern.ts`), two strings of five + tassels | nothing (new) | same, after the loop | **New Year only**, and **only on the one shophouse they are photographed on** (north side of Pagoda St at the MRT canopy's New Bridge Rd end; Pagoda Street entrance 2025-02-24 (01), (02), `lamp_post_4`). No other photo in the set shows this lantern, so no other front gets one |
| Steel bollard, island bollard (`objects/groundKit.ts`) | `lowBollardGeometry()`, `islandPostGeometry()` | `src/game/ltaFurniture.ts`, bollards block; turned so the reflective sheet faces the nearest kerb | always |
| Bus shelter, totem sign, printed faces (`objects/busStopKit.ts`) | canopy, columns, panels, poster box, route panel, bench, pole and flag of `buildLtaBusStop()` | `src/game/busStop.ts` (pad, bin, BUS box, Maxwell link, colliders kept; totem collider widened to 0.74 m) | always |

Kept names for the prop system: the bollards' street level is still `ltaBollards` (L0 / L2 added as
companions in `propCatalog.ts`), so cars still knock them over. Kiosk, dressing, fascia, lantern and
kumquat parts are not props. A-frames are not yet knockable (they need a `tumble` kind; see
`notes/shopSigns.md`).

Night: kiosks (one shared uniform), lanterns (`setRedLanternsNight`), bus shelters and faces register
with the night registry; `toggleTimeOfDay()` flips them all.

## Not wired, and why

- **Hanging sign** (`buildHangSign`): one invented name is baked into its face, and every blade sign
  in the game carries its own shop's name from the blade atlas. Swapping it in would replace 91 real
  names with one invented one. Needs its face to take the blade atlas tile first.
- **Tactile tiles, kerb units, gullies, access covers** (ground kit): they need the road mesh's own
  kerb strip and the civic tactile boxes removed first or they z-fight (blockers 2 and 3 in
  `notes/ground.md`); not attempted.
- **Heritage lamp, standard column, signal heads, street-name blades, litter bin**: already in the game
  from the earlier passes (not behind this switch).

## Proof

Sheets in `docs/objects/sheets/`: `stalls_street.jpg` (game frame beside the dated photograph at the
same framing, before and after), `stalls_variety.jpg` (the variants, kits and names at close range),
`wired_objects.jpg` (each wired object in a real game frame). Numbers and "still differs" lists are on
the sheets and in `notes/stalls.md`.
