# Hero brief: ground-floor shop fronts and see-in rooms

**Ledger row:** score **2/10**, priority 200 (screen time 5 x closeness 5 x gap 8), **unowned**.
Sheet: `docs/playbook/shots/audit/signs_decor.jpg` (row "Ground-floor shop fronts and see-in rooms").
Switch: `heroShopfront`.

## Why this is first among the unowned

Every street frame has 10-30 shop fronts at 2-15 m, and the player walks past them at under a metre in the
five-foot way. Today most units are closed flat grey roller shutters at midday, and open ones show box rooms
with a few flat products. In every dated photo of Pagoda, Temple, Trengganu and Smith St the ground floor is
open, lit and spilling goods. This single class decides whether a street reads as a photograph.

Gaps, worst first (from the audit):
1. Most units are closed flat grey shutters at midday; real units are open, lit and spill goods onto the
   five-foot way.
2. Open units are box rooms with flat products: no depth, clutter or people working.
3. Glazing has no reflection, dirt or posters; door frames and roller-shutter boxes are missing.
4. No AC, prices or payment stickers (NETS, Visa, PayNow); no drinks fridges facing the street.

## Scope

In: one **hero shop front module**: the opening between two piers. That means the roller-shutter box and
its guides, the shutter rolled up (with the rolled drum visible) or down (with real corrugations, padlock,
graffiti and stickers), the door and glazing frames, the threshold step, the first 3 m of room behind it
(shelving, counter, fridge, goods), the fascia's underside, and the goods spill line on the five-foot way.
Do it as one parametric unit for **three shop types**: souvenir, provision/medical hall, eating house.

Out: the signboard above (owned by `am-shopsigns`), the facade above the five-foot way
(`am-heroshophouse`), the deep walk-in interiors (separate brief `walkin_shops.md`), and lighting at night
beyond each unit's own lamps (`am-realism`).

## Current code

- Unit records: `src/game/shopfrontData.ts`, `src/game/shopfrontUnitsData.ts` (x, z, normal, kind, names).
- Ground-floor art: `src/game/shopfrontArt.ts` (`buildShopAtlases`, canvas atlases of 32 unit types).
- Mounts and openings: `src/game/shophouses.ts` around 1149-1233, `src/game/shopRooms/openings.ts`.
- See-in rooms: `src/game/shopRooms/system.ts` (`ROOM_LOD`, kinds kopitiam, shelfShop, diningRoom,
  counterShop, wedgeRoom, kiosk), textures in `roomTex.ts`, lights in `roomLight.ts`.
- The closed-shutter state: grep `shutter` in `shopfrontArt.ts` and `shopRooms/`.

## References

Have (look-only):
- `set7/street/Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4504.jpg`, `_4505`, `_4507`, `_4515`
- `set7/street/Pagoda_Street,_Singapore,_2025_(01).jpg`, `(02)`, `(03)`; `lamp_post/lamp_post_1.jpg`, `_2`
- `set7/street/Victoria_Gift_Centre,_Pagoda_Street,_Singapore_-_20100504.jpg` (night)
- `set3/kiosk_goods/*`, `set3/five_foot_way/*`, `set4/shop_signs/*` (for the fascia line only)

Still missing (ask the owner):
- Straight-on photos of 10 shop fronts, open and closed, on Pagoda, Temple and Trengganu St, 2025.
- A roller shutter close-up (guides, box, padlock) and a shop threshold close-up.
- One medical hall and one eating-house front, straight on, by day and by night.

## Measure first

| What | How |
|---|---|
| Opening width and height between piers | scale by door height 2.1 m and pier spacing (unit records) |
| Shutter box depth and height, guide section | close-up photo; scale by padlock / handle |
| Threshold step height (often 1-3 steps) | scale by kerb 0.15 m |
| Goods spill depth onto five-foot way | count paver rows from the Pagoda 2025 photos |
| Share of units open at 12:00, at 20:00 | count in every dated street photo; record per street |
| Goods per metre of frontage (racks, boxes) | count in the 2025 Pagoda photos |

## Build

- **Geometry:** shutter slats as real corrugation (not a normal map) within 3 m; the rolled drum,
  guides, bottom bar and lock; frames with section and gasket; glass with thickness; shelving with real
  boards; goods as instanced real items from a small kit (boxed tea, bagged snacks, magnets cards, T-shirts
  on hangers, fans) laid out by a placement function that never intersects and never floats.
- **Materials (each at most 5 own textures):** painted galvanised steel (albedo, normal, ORM, grime mask),
  aluminium frames (albedo, normal, ORM), glass (roughness/dirt map + sticker atlas), goods atlas (albedo,
  normal, ORM), floor threshold tile (albedo, normal, ORM).
- **State:** open, half-open (shutter at 1 m), closed; by time of day from the counts you measured.
  Units on Pagoda/Trengganu/Smith are open 10:00-22:00 unless the data says otherwise.
- **Night:** each open unit gets its own warm or cool light (fluorescent tubes vs LED spots, chosen per type)
  feeding the existing baked night pools; glass and fridges glow.

| Level | Distance | Content |
|---|---|---|
| 0 hero | under 6 m | corrugations, goods as items, glass with stickers, room 3 m deep |
| 1 near | 6-25 m | shutter as normal map, goods as clustered meshes, room as parallax card |
| 2 far | 25-80 m | current atlas, upgraded with photo-matched colour and open/closed ratio |

Budget share: low 60 MB, medium 150 MB, high 250 MB (textures plus geometry), at most +40 draw calls on
medium in a street view.

## Audit views (add to `tools/audit/views.audit.json` and re-score)

```json
{"n":"hero_shopfront_day","x":36,"z":277,"hdg":-20,"pitch":-4},
{"n":"hero_shopfront_ffw","pre":"<the ffw scan from views.audit2.json>","hdg":-61,"pitch":2},
{"n":"hero_shopfront_night","x":36,"z":277,"hdg":-61,"pitch":2,"night":true}
```

## The hero method for this run (do not skip any step)

1. **One element per run.** Only the class named above. Anything else you notice goes in the run's
   "still differs" list or a note for the ledger, not into code.
2. **References before modelling.** Work from the look-only sets on `refs-lookonly`
   (`git worktree add /tmp/refs origin/refs-lookonly`; read `REFS.md` and each folder's `SOURCES.txt`).
   Never commit a photo; crops inside review sheets are fine. Where the sets lack a view you need, list it
   under "References still missing" in your first sheet and ask the owner for phone photos; do not model from
   memory.
3. **Measure, then build.** Scale each photo by something of known size in the same plane (door 2.1 m,
   five-foot way 1.5 m minimum depth, kerb 0.15 m, adult 1.6-1.75 m, LTA lane 3.0-3.4 m, paver 0.2 x 0.1 m).
   Record every number the model uses in one table (value, photo, method, error) next to the code and in
   your docs folder. Two photos per number where possible.
4. **Real geometry** for everything a person would notice at the closest camera distance (0.75 m in
   five-foot ways, 1.6 m in conversation, 3.7 m chase): edges, rims, seams, fixings, thickness. No painted-on
   depth for anything that casts a shadow at that range.
5. **Authored PBR materials.** Albedo, normal, ORM (occlusion, roughness, metal), plus at most two more
   maps: **at most 5 own textures per material**. Bake them in code (`tools/workshop/bake.mjs` with a
   recipe under `tools/workshop/bake/recipes/`), write a half-size `.lo` copy for the low tier, and author
   wear from the references (where dirt collects, what fades, what chips), not from generic noise.
6. **Levels of detail.** At least three levels with switch distances measured on screen (the hero level
   only where the camera really gets close). The low tier never builds the hero level. Record triangles,
   draw calls and texture MB per level on the LOD sheet.
7. **Opt-in switch.** Behind `?heroShopfront=1` or `localStorage['zb.heroShopfront'] = '1'`, default off, the old path
   untouched, until the owner accepts the sheet. Then the switch flips to default on in a separate commit.
8. **Memory budgets.** Whole game, page plus GPU: **low 1.2 GB, medium 2.5 GB, high 4 GB**
   (`docs/perf/BUDGETS.md`). This element's share is given below; measure with `npm run perf:mem` before
   and after, per tier, and put both numbers on the sheet. If a tier goes over, cut on low first.
9. **Side-by-side sheets with numbers.** JPEG under 600 KB in your docs `shots/hero/` folder: game frame
   beside the reference at the same framing (use `tools/audit/capture.mjs` with the views below so the
   ledger can re-score it), a close-up under raking light, the LOD strip, the numbers (sizes, counts, MB,
   draw calls, frame cost), and a **"still differs" list, worst first**. Push each stage with its sheet.
10. **Done** means: the ledger framing scores **7 or more** when judged by someone who did not build it,
    every number is inside budget on all three tiers, `npx tsc --noEmit -p .`, `npm run build` and
    `npm run gate:boot` pass, and the row in `docs/playbook/HYPERREAL_LEDGER.md` (via
    `docs/playbook/shots/audit/audit.json`) is updated with the new score, sheet and remaining gaps.

## Stages and sheets

1. Measurement table and reference sheet with the missing list.
2. One souvenir unit at hero level in the workshop beside the 2025 Pagoda crop.
3. Three types and three states; LOD strip with numbers.
4. In game behind `?heroShopfront=1` on Pagoda St only; street sheet day and night.
5. All conserved streets; ledger re-score.

## Where this sits

Ranked in `docs/playbook/HYPERREAL_LEDGER.md` (audit of 2026-12-09). Re-score the row there when a stage lands.
