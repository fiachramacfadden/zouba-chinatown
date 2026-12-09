# Hero brief: crowd density and behaviour

**Ledger row:** score **1/10**, priority 135 (screen time 5 x closeness 3 x gap 9), **unowned**.
Sheet: `docs/playbook/shots/audit/people.jpg` (row "Crowd density and behaviour"). Switch: `heroCrowd`.

## Why

`am-heroperson` is building one person to photograph level; nobody owns **how many people there are and
what they do**. Pagoda St at midday shows 3 people in frame; the 2025 photo at the same framing shows about
25. The crowd today: 18 South Bridge Rd stroller paths plus at most 34 street walkers and companions
(`src/game/GameEngine.ts` around 1728-1760, `buildStreetWalks` in `src/game/peopleLook.ts`), resident bodies
capped per tier (`src/game/crowdCatalog.ts`).

Gaps, worst first:
1. About 3 people in a frame where the photo has about 25.
2. No groups stopping at stalls, no queues, nobody sitting in the five-foot ways.
3. Nobody shops, eats, smokes, phones, carries shopping or pushes a trolley.
4. No visible time-of-day curve (morning market, lunch, evening tourists).

## Scope

In: the population and behaviour layer: people per street per hour, groups (pairs, families, tour groups
following a flag), stops at stalls and shop fronts, browsing, queuing at hawker stalls and Ya Kun, sitting
(stools, kerbs, five-foot-way chairs), standing and talking, phone use, carrying (shopping bags, umbrellas,
backpacks), shop-keepers in doorways, delivery workers with trolleys. Instancing and animation LOD to make
the count affordable (crowd impostors beyond 40 m).

Out: the body, face, clothing fidelity of one person (`am-heroperson`), hands (separate class).

## References

Have: `set7/street/Pagoda_Street,_Singapore,_2025_(01).jpg`, `(02)`, `(03)`,
`set7/street/Pagoda_Street_Chinatown_Singapore.jpg`, `set7/street/Chinatown,_Singapore,_at_night_-_20140214.jpg`,
`set7/street/Smith_Street,_Singapore,_2018_(01..05).jpg`, `set3/hawker_maxwell/*`.

Still missing: people counts per street per hour (ask the owner for 1-minute phone videos on Pagoda, Smith
and South Bridge Rd at 09:00, 12:00, 15:00, 19:00, 21:00); a tour group; a morning market scene on
Trengganu St; a hawker-stall queue at Maxwell at lunch.

## Measure first

| What | How |
|---|---|
| People visible per 100 m2 of street, by hour | count in dated photos and videos; rectify by paver grid |
| Share walking / standing / sitting / browsing | same frames |
| Group size distribution | same |
| Walking speed by kind | video, scale by paver size |
| Dwell time at a stall | video |

## Build

- A density map per street and hour from the measured table, feeding spawn and despawn just outside view.
- Activity points authored from the data: stall fronts, shop doors, benches, kerb edges, queues at counters
  (`window.__interiors.counters()` gives ordering points), five-foot-way chairs.
- Behaviour graph per person: walk, stop and browse (head turns to goods), pick up and put back, queue,
  sit, chat in pairs facing each other, take a phone photo of the lanterns.
- Animation and draw LOD: full skinning under 25 m, reduced bone set 25-60 m, baked animated impostors
  60 m+; budget the count by tier: low 40, medium 120, high 250 people within 150 m.
- Props in hand from a small kit with real geometry (bags, umbrellas, phones, cups).

Budget share: low 120 MB, medium 300 MB, high 600 MB; CPU under 2 ms per frame on medium.

## Audit views

```json
{"n":"hero_crowd_pagoda","x":36,"z":277,"hdg":-61,"pitch":2},
{"n":"hero_crowd_smith_night","x":7.5,"z":124,"hdg":-60.5,"pitch":3,"night":true},
{"n":"hero_crowd_maxwell","x":-24,"z":-68.8,"hdg":90,"pitch":0}
```

Count people in each frame and put the count beside the reference count on the sheet.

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
7. **Opt-in switch.** Behind `?heroCrowd=1` or `localStorage['zb.heroCrowd'] = '1'`, default off, the old path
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

1. Count table by street and hour; activity-point map sheet.
2. Pagoda St at midday at measured density; count sheet beside the 2025 photo.
3. Behaviours (browse, queue, sit, chat) with a frame strip; night density.
4. All streets and Maxwell; memory and frame-time numbers per tier.

## Where this sits

Ranked in `docs/playbook/HYPERREAL_LEDGER.md` (audit of 2026-12-09). Re-score the row there when a stage lands.
