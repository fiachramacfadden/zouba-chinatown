# Hero brief: animals and birds

**Ledger row:** score **0/10**, priority 120 (screen time 4 x closeness 3 x gap 10), **unowned**.
Sheet: `docs/playbook/shots/audit/people.jpg` (row "Animals and birds"). Switch: `heroBirds`.

## Why

There are no animals anywhere in the code: no rock pigeons on the paving, no Javan mynas on lamp heads and
hawker tables, no house crows, no sparrows in the trees, no shop cats. In Chinatown they are in almost
every street frame and on every hawker centre floor; their absence is felt even when the eye does not
name it.

## Scope

In, one species per stage: **(1) rock pigeon** (flocks on Pagoda St paving and Maxwell floor, walk, peck,
take off when the player comes within 2-3 m, land on ledges and lamp heads), **(2) Javan myna** (pairs,
hopping, on tables at Maxwell after diners leave), (3) house sparrow in trees and five-foot ways,
(4) one shop cat asleep in a five-foot way. Plus the traces: droppings on ledges and lamp heads under
perches (a decal set placed where perches are).

Out: insects (later), the roast ducks behind stall glass (food).

## Current code

None. New module `src/game/fauna/` with a flock simulation (boids with ground and perch states), perches
collected from ledge, lamp-head and canopy geometry, and a scare radius around the player and cars.

## References

Have: none in the sets (some street photos show pigeons at very small size; check
`set7/street/Pagoda_Street,_Singapore,_2025_(01..03).jpg` and `set3/hawker_maxwell/*`).

Still missing (needed before modelling): rock pigeon and Javan myna in Singapore at 1-3 m (side, top, in
flight, landing), a pigeon flock on paving, mynas on a hawker table, a shop cat in a five-foot way. Ask the
owner for phone photos and 10 s videos (flight and walk cycles), or source CC-BY images through the
usual look-only process.

## Measure first

| What | Value to confirm |
|---|---|
| Pigeon body length / wingspan | about 0.32 m / 0.65 m |
| Myna body length | about 0.25 m |
| Flock size on Pagoda St at midday | count in videos |
| Flight start distance from people | video |
| Walk cadence, peck rate, wingbeat frequency | video frames |

## Build

- Geometry: one hero mesh per species with real feather groups (primary and secondary feathers as
  geometry in flight; folded wing shape at rest), skinned with a small rig (spine, neck, head, wings,
  tail, legs); feet as geometry.
- Materials: albedo, normal, ORM, iridescence mask for pigeon neck (4 textures); eyes as separate small
  mesh with refraction.
- Animation: walk, peck, head bob, take-off, flap, glide, land, preen; blended by the flock state.
- LOD: hero rig under 8 m; reduced rig 8-40 m; vertex-animated instanced impostor beyond 40 m.

Budget share: low 15 MB with at most 20 birds, medium 40 MB / 80 birds, high 60 MB / 200 birds; CPU under
0.5 ms on medium.

## Audit views

```json
{"n":"hero_birds_pagoda","x":36,"z":277,"hdg":-61,"pitch":-8},
{"n":"hero_birds_close","x":36,"z":277,"hdg":-61,"pitch":-30,"h":1.2},
{"n":"hero_birds_maxwell","x":-24,"z":-68.8,"hdg":90,"pitch":-10}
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
7. **Opt-in switch.** Behind `?heroBirds=1` or `localStorage['zb.heroBirds'] = '1'`, default off, the old path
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

1. Reference and measurement sheet (with the missing list). 2. Pigeon in the workshop: rest, walk and
flight frames beside the photos. 3. Pigeon flocks in game with scare behaviour; frame strip. 4. Myna.
5. Sparrows, cat, droppings.

## Where this sits

Ranked in `docs/playbook/HYPERREAL_LEDGER.md` (audit of 2026-12-09). Re-score the row there when a stage lands.
