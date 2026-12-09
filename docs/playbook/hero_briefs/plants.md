# Hero brief: shrubs, flowerbeds and potted plants

**Ledger row:** score **2/10**, priority 128 (screen time 4 x closeness 4 x gap 8), **unowned** (trees are
`am-herotrees`; the potted kumquat is an `am-objects` hero not yet wired). Sheet:
`docs/playbook/shots/audit/green.jpg`. Switch: `heroPlants`.

## Why

The South Bridge Rd median, every road verge and most five-foot ways carry low planting seen at 1-4 m. The
median ixora reads as a solid green slab with red dots; five-foot-way pots are a few crossed leaf cards.

Gaps, worst first:
1. Median ixora is a solid green block with painted-on red dots; no individual shrubs, no soil gaps.
2. Potted plants are a few crossed cards in a plain pot.
3. No mixed planters, plastic pots, dead leaves, or climbers on facades.
4. Grass is a flat bright carpet with no wear or patches.

## Scope

In, one species family at a time in this order: **(1) Ixora hedge on the median and verges**, (2) the
five-foot-way pot cluster (money plant, snake plant, bougainvillea in plastic and glazed pots, the
shop-front lucky bamboo), (3) roadside grass with worn edges. Builders: `src/game/greenery.ts`
(`buildRoadGreenery` 1344, `plantVerges` 1055, flowerbed and shrub atlases), `src/game/shophouses.ts`
(`potPlant`, used around 697 and 1233), soft drive-through in `src/game/props/softZones.ts`.

Out: trees (`am-herotrees`), the kumquat (`am-objects`, wire it in as part of stage 2 only if the owner
of `am-objects` agrees).

## References

Have: `set7/street/Smith_Street,_Singapore,_2014_(02).JPG` (verge and planters),
`set7/street/A_five_foot_way_in_Singapore.jpg` (pots), `set3/five_foot_way/five_foot_way_02.jpg`,
`set7/street/Bury_Road,_Singapore_(2025)_wet.jpg` (verge grass), `set5/angsana/*` (verge context).

Still missing: close-ups of the SBR median ixora (flowers, leaf, the cut line, soil and drip line); a
five-foot-way pot cluster on Temple or Pagoda St; NParks planting palette for Chinatown roads.

## Measure first

| What | How |
|---|---|
| Hedge height, width, trimmed profile | scale by kerb 0.15 m and bollard height |
| Leaf length, flower cluster diameter (ixora 8-12 cm clusters) | close-up |
| Pot sizes and count per unit | five-foot-way photos, scale by floor tile |
| Grass wear zones near crossings and bus stops | street photos |

## Build

- Shrubs grown as branch skeletons with real leaf geometry at hero level (ixora: opposite leaves, flower
  clusters as instanced florets), clipped to the measured hedge profile, with gaps showing mulch and soil.
- Leaf material: albedo, normal, ORM, translucency (thickness) map: 4 textures. Flowers: albedo, normal,
  ORM. Pots: glazed ceramic and plastic sets, 3 textures each, with soil, stains and chips.
- Wind motion in the vertex shader, amplitude from the references (hedges barely move, bamboo sways).

| Level | Distance | Content |
|---|---|---|
| 0 | under 5 m | leaves and florets as geometry |
| 1 | 5-25 m | clumps of leaf cards with normals bent to the clump |
| 2 | 25 m+ | current atlas mesh, colour matched |

Budget share: low 30 MB, medium 80 MB, high 140 MB; at most +15 draw calls on medium.

## Audit views

```json
{"n":"hero_plants_median","x":-9.5,"z":4.5,"hdg":223,"pitch":-12},
{"n":"hero_plants_close","x":-6,"z":0,"hdg":200,"pitch":-30,"h":1.5},
{"n":"hero_plants_ffw","pre":"<ffw scan from views.audit2.json>","hdg":119,"pitch":-10}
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
7. **Opt-in switch.** Behind `?heroPlants=1` or `localStorage['zb.heroPlants'] = '1'`, default off, the old path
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

1. References and measurements sheet. 2. One hedge metre in the workshop, raking light, beside the
close-up. 3. Median and verges in game. 4. Pot cluster kit and placement in five-foot ways.

## Where this sits

Ranked in `docs/playbook/HYPERREAL_LEDGER.md` (audit of 2026-12-09). Re-score the row there when a stage lands.
