# Hero brief: Chinatown Food Street (Smith Street dining)

**Ledger row:** score **1/10**, priority 108 (screen time 3 x closeness 4 x gap 9), **unowned**.
Sheet: `docs/playbook/shots/audit/food_interiors.jpg` (row "Chinatown Food Street"). Switch: `heroFoodStreet`.

## Why

Smith Street under its canopy is one of the most photographed places in Chinatown: rows of tables, stall
carts, menus, fans and diners, busiest at night. In the game the street is nearly empty: a few coloured
stools at the far end. The canopy itself is plain white columns with flat brown panes.

Gaps, worst first:
1. Almost empty: the photo shows rows of tables, stall carts, menus and diners.
2. Stall carts missing.
3. No overhead fans and lights under the canopy; canopy structure too simple.
4. No night trade (the street's main hours).

## Scope

In: the Food Street as one ensemble: the stall carts (heritage-style carts with signboards, the open
kitchens behind), table and chair sets laid out on the street with the real aisle pattern, the canopy
structure (steel columns, trusses, glazing, gutters, fans and lights), menus and price boards, diners and
cooks (coordinate density with the crowd brief), the night lighting. Builder:
`src/game/foodStreet.ts` (`buildFoodStreetFurniture` 61, currently box geometry), canopy in the Smith St
streetscape (grep `canopy` in `src/game/streetscape.ts` and `src/game/shophouses.ts`).

Out: the shophouse facades (`am-heroshophouse`), food on plates (`am-herofood`), Maxwell (`am-maxwell`).

## References

Have: `set7/street/Smith_Street,_Singapore,_2018_(01).jpg` to `(05)` (tables, carts, canopy, day),
`set7/street/Smith_Street,_Chinatown_–_Singapore_(3180946019).jpg` (night dining),
`set7/street/Chinatown_at_night,_Singapore.jpg`, `set7/street/Smith_Street_2.JPG`,
`set7/street/Smith_Street,_Singapore,_2014.JPG`, `(02)`.

Still missing: Smith St 2025 at night (the current layout and furniture), a stall cart close-up, the canopy
structure close-up (column base, truss node, gutter).

## Measure first

| What | How |
|---|---|
| Canopy column spacing, height, truss depth | scale by shophouse pier spacing and door height |
| Table and chair sizes, aisle widths, sets per bay | 2018 photos, scale by chair seat height 0.45 m |
| Stall cart size and spacing | 2018 photos |
| Fans and lights per bay | count |
| Seat occupancy by hour | owner videos (shared with the crowd brief) |

## Build

- Canopy: real steel sections, bolted nodes, glazing with dirt and leaf litter, gutters and downpipes,
  ceiling fans that turn, lamps as fixtures.
- Carts: timber and steel carts with signboards (sign system from `am-shopsigns`), cooking kit behind,
  steam (shares the particle kit if built).
- Tables and chairs: the real moulded plastic and folding steel types, laid out per bay from the measured
  pattern, with condiments, tissue packets, trays.
- Materials, at most 5 textures each: painted steel, glass, timber cart, moulded plastic, table top.
- LOD: hero within 10 m, near 10-40 m (merged per bay), far as one merged block.

Budget share: low 40 MB, medium 100 MB, high 160 MB; at most +25 draw calls on medium.

## Audit views

```json
{"n":"hero_foodstreet_day","x":7.5,"z":124,"hdg":-60.5,"pitch":3},
{"n":"hero_foodstreet_close","x":20,"z":131,"hdg":-60,"pitch":-10},
{"n":"hero_foodstreet_night","x":7.5,"z":124,"hdg":-60.5,"pitch":3,"night":true}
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
7. **Opt-in switch.** Behind `?heroFoodStreet=1` or `localStorage['zb.heroFoodStreet'] = '1'`, default off, the old path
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

1. References and measurement sheet. 2. One canopy bay with tables and one cart in the workshop beside the
2018 crops. 3. Whole street by day. 4. Night trade with diners.

## Where this sits

Ranked in `docs/playbook/HYPERREAL_LEDGER.md` (audit of 2026-12-09). Re-score the row there when a stage lands.
