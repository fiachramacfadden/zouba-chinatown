# Hero brief: walk-in shops (medical hall, Lim Chee Guan, souvenir, Tong Ah, convenience store)

**Ledger row:** score **2/10**, priority 120 (screen time 3 x closeness 5 x gap 8), **unowned** (Ya Kun is
`am-yakun`). Sheet: `docs/playbook/shots/audit/food_interiors.jpg`. Switch: `heroShops`.

## Why

The player walks into these rooms to learn and buy; the camera is at 1-4 m from every surface. Today they
are clean boxes with shelves of repeated texture blocks, flat light and still staff. The souvenir-shop
view even spawns inside a display unit.

Gaps, worst first:
1. Rooms are clean boxes; shelves hold repeated texture blocks rather than goods.
2. Light is flat: no fridge glow, no fluorescent tube character, no daylight from the door.
3. Staff stand still behind counters.
4. Collision and display geometry overlap (souvenir shop).

## Scope

In: **one room per stage, medical hall first** (`src/interiors/places/shops.ts` id `medhall`, front
(106.3, 347.4)), then Lim Chee Guan (`limcheeguan`), souvenir (`souvenir`), Tong Ah (`tongah`),
convenience store (`seven`). For each: room shell with real finishes (terrazzo, old tiles, timber
cabinets with glass doors, drawer walls in the medical hall), goods as real items laid out by a placement
function, lighting fixtures that are the lights, staff behaviour (weighing, wrapping, ringing up), sound
cues. Builders: `src/interiors/kit.ts` (`Builder`, `RoomAtlas`), `src/interiors/goods.ts`,
`src/interiors/walkinLight.ts`.

Out: Ya Kun (`am-yakun`), the see-in shopfront rooms (brief `shop_fronts.md`), food on plates
(`am-herofood`).

## References

Have: `set3/kiosk_goods/*` (souvenir goods density), `set7/street/Victoria_Gift_Centre,_Pagoda_Street,_Singapore_-_20100504.jpg`,
`set3/kopitiam_interior/*`, `set4/shop_signs/shop_signs_05.jpg` (Lim Chee Guan front),
`set7/street/Singapore_2014-01-25_(12848733274).jpg` (interior through a door).

Still missing: interiors of a Chinatown medical hall (drawer wall, counter, scales, jars), a bak kwa shop
counter and grill, a souvenir shop aisle, Tong Ah ground floor, a Singapore 7-Eleven aisle. Ask the owner
for phone photos (wide, counter, a shelf straight on, the ceiling).

## Measure first

| What | How |
|---|---|
| Room width and depth | unit records give the shell; photos give fit-out |
| Shelf heights, depths, drawer sizes in the medical hall | scale by a drawer handle / jar |
| Goods per shelf metre | count |
| Light colour and fixtures per room | photo white balance and fixture count |

## Build

- Shell: real thickness, skirting, ceiling fixtures and AC cassettes, floor material per shop.
- Goods kit: jars, boxed herbs, bagged bak kwa, magnets, keychains, bottles and cans, each with real
  shape and label atlas; placement never intersects; light dust and price tags.
- Materials, at most 5 textures each: terrazzo, timber cabinet, glazed tile, glass with dirt, label atlas.
- Light: one real fixture model per lamp, baked indirect for the room plus the existing walk-in light rig.
- LOD: room built only within 25 m (already the case); hero goods within 6 m; impostor shelves beyond.

Budget share per room in view: low 50 MB, medium 120 MB, high 200 MB; rooms are built one at a time.

## Audit views

```json
{"n":"hero_medhall","room":["medhall",0.5,0.15,0.5,0.9,1.3]},
{"n":"hero_medhall_counter","room":["medhall",0.5,0.6,0.5,0.95,1.1]},
{"n":"hero_souvenir","room":["souvenir",0.3,0.1,0.6,0.9,1.3]}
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
7. **Opt-in switch.** Behind `?heroShops=1` or `localStorage['zb.heroShops'] = '1'`, default off, the old path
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

1. References and measurement sheet per room (with the missing list). 2. Medical hall shell, drawer wall
and counter beside photos. 3. Goods and light. 4. Staff behaviour. 5. Next room.

## Where this sits

Ranked in `docs/playbook/HYPERREAL_LEDGER.md` (audit of 2026-12-09). Re-score the row there when a stage lands.
