# Hero brief: motorcycles, scooters and bicycles

**Ledger row:** score **1/10**, priority 108 (screen time 3 x closeness 4 x gap 9), **unowned**
(`am-vehicles` and `am-herocar` cover cars and buses only). Sheet: `docs/playbook/shots/audit/vehicles.jpg`.
Switch: `heroTwoWheel`.

## Why

Motorcycles are a large share of Singapore traffic and food-delivery riders are everywhere in Chinatown;
bicycles stand in five-foot ways and racks. The game has a parked-only scooter at a few spots
(`src/game/motorcycle.ts` `buildMotorcycle` 91, used at GameEngine around 4441; the audit camera could not
find one in view) and low-detail bicycle cards in five-foot-way clutter (`src/game/props/clutter.ts`).

Gaps, worst first:
1. No motorcycles or scooters ride on any road.
2. Parked scooters are rare and low detail.
3. Bicycles in five-foot ways are cards; no bike racks with real bikes.
4. No delivery riders (insulated box, jacket colours of the delivery operators kept generic).

## Scope

In, one vehicle per stage: **(1) the 150 cc commuter motorcycle** (Honda/Yamaha class, the most common in
SG; invented badge), (2) the delivery scooter with top box and rider, (3) the city bicycle and a shared
bike (generic livery), (4) racks with bikes. Parked, ridden (with rider), and in traffic (hook into the
traffic brief's lane graph; until then ridden on the SBR spine).

Out: car traffic density (brief `traffic_life.md`), rider bodies beyond pose (people are
`am-heroperson`; use the crowd body with a riding pose).

## References

Have: `set2/van_lorry_sg/*` and `set2/cars_sg/*` (some motorcycles in frame), `set7/street/*`
(bicycles in five-foot ways, small).

Still missing (needed): 150 cc motorcycle and delivery scooter in Singapore, side and three-quarter, 1-3 m;
a rider in motion; bicycles parked in a Chinatown five-foot way; a public bike rack. Owner phone photos or
look-only CC images.

## Measure first

| What | Typical value to confirm |
|---|---|
| Motorcycle wheelbase / length / seat height | about 1.26 m / 1.95 m / 0.78 m |
| Wheel size | 17 in front and rear on commuters; 12-14 in on scooters |
| Top box size | about 0.4 x 0.4 x 0.3 m |
| Bicycle wheel, frame size | 26-28 in, 0.5 m frame |
| Share of motorcycles in SBR traffic | traffic counts (shared with the traffic brief) |

## Build

- Geometry: frame, engine block, exhaust with heat shield, forks, disc brakes, spoked or cast wheels with
  tyre tread, mirrors, plate (SG format, invented numbers), lamps with real lens depth; bicycle tubes,
  chain, spokes as geometry at hero level.
- Materials, at most 5 textures each: painted plastic, metal (chrome, cast alloy, black steel), rubber,
  seat vinyl, decals.
- Riding: wheel spin, lean in turns, rider pose and head turn; exhaust and brake lights.
- LOD: hero under 8 m (spokes, chain), near 8-40 m, far 40 m+ as a merged low mesh.

Budget share: low 20 MB, medium 50 MB, high 80 MB; at most 15 two-wheelers moving on medium.

## Audit views

```json
{"n":"hero_moto_parked","pre":"(()=>{const s=window.__zb.spots.find(s=>s.spot.kind==='motorcycle');if(!s)return null;const q=s.position;return {x:q.x+1.8,z:q.z+1.8,h:1.5,look:[q.x,0.6,q.z]}})()"},
{"n":"hero_moto_traffic","x":-9.5,"z":4.5,"hdg":223,"pitch":0},
{"n":"hero_bike_ffw","pre":"<ffw scan from views.audit2.json>","hdg":-61,"pitch":-5}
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
7. **Opt-in switch.** Behind `?heroTwoWheel=1` or `localStorage['zb.heroTwoWheel'] = '1'`, default off, the old path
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

1. References and measurements (with the missing list). 2. Motorcycle in the workshop beside photos,
raking light, LOD strip. 3. Ridden on SBR with rider. 4. Delivery scooter. 5. Bicycles and racks.

## Where this sits

Ranked in `docs/playbook/HYPERREAL_LEDGER.md` (audit of 2026-12-09). Re-score the row there when a stage lands.
