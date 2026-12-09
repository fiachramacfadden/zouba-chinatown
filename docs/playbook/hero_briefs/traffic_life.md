# Hero brief: traffic life (density, flow, behaviour)

**Ledger row:** score **1/10**, priority 135 (screen time 5 x closeness 3 x gap 9), **unowned**.
Sheet: `docs/playbook/shots/audit/vehicles.jpg` (row "Traffic life"). Switch: `heroTraffic`.

## Why

Vehicle models are owned (`am-herocar`, `am-vehicles`); how many there are and how they move is not. The
whole district runs **10 cars and 4 buses, all on South Bridge Rd** (`laneSpecs`,
`src/game/singaporeWorld.ts` around 658-690). New Bridge Rd, Eu Tong Sen St, Neil Rd, Maxwell Rd, Kreta Ayer
Rd, Keong Saik Rd, Upper Cross St are empty. No photo of Chinatown has empty arterials at midday.

Gaps, worst first:
1. 10 cars and 4 buses on one road; every other road empty.
2. No queues at lights, no turning, no taxis stopping, no deliveries double-parked.
3. Parked cars never leave or arrive.
4. No brake lights, indicators, horns visible or audible in sync with behaviour.

## Scope

In: the traffic **system** for the district: a lane graph from the LTA lane markings
(`public/data/open/lane_markings.json`, `arrow_markings.json`, kerb-fitted roads from `src/game/kerbFit.ts`),
signal-phase following (`src/game/trafficSignals.ts`), car-following and gap acceptance, turning at
junctions, bus-stop dwell, taxi pick-up at stands, kerbside loading, parking in and out of the lots in
`parking_lots`, density by road class and time of day, and pooling so the count can rise without new
allocations. Brake lights and indicators driven by behaviour.

Out: vehicle bodies and liveries (owned), driving physics of the player car (`src/game/drive/`), crash
effects.

## References

Have: `set7/street/Light_trails_at_night_-_Chinatown_-_Singapore.jpg`,
`set7/street/Chinatown,_Singapore,_at_night_-_20050204.jpg`, `set7/street/Smith_Street,_Singapore,_-_20070516.jpg`
(stills only), `set2/*` and `bus_*` for the mix.

Still missing (needed before tuning):
- Vehicle counts per lane per minute on South Bridge Rd, New Bridge Rd and Eu Tong Sen St at 08:00, 12:00,
  18:00, 22:00. LTA publishes traffic volume data (check `docs/realism/DATA_AUDIT.md` for licence notes);
  otherwise ask the owner for 2-minute phone videos at those roads.
- Share of taxis, private cars, motorcycles, vans, lorries and buses per road (from the same videos).

## Measure first

| What | How |
|---|---|
| Vehicles per lane per minute, by hour | counts above |
| Headway in queue (bumper gap) and at speed | video frames, scale by car length 4.6 m |
| Signal cycle and phase lengths at SBR / Maxwell / Neil | video, or `trafficSignals.ts` if already measured |
| Bus dwell time per stop | video |
| Mix by type | counts |

## Build

- Lane graph with lane-change and turn connectors at each junction, generated from the data, checked by a
  gate that every lane ends somewhere legal.
- Intelligent-driver model for following, gap acceptance for turns and merges, stop lines from the paint
  data, yielding to the player car and to pedestrians on crossings.
- Pooled vehicles: medium 60 moving vehicles within 250 m, high 120, low 25; beyond the draw range they
  simulate as points only.
- Behaviour drives lamps: brake lights, indicators before turns and lane changes, hazards when stopped
  kerbside.
- Opt-in via `?heroTraffic=1`; the old 10-car spine stays the default until accepted.

| Level | Distance | Content |
|---|---|---|
| 0 | under 60 m | full car model, wheels turning, lamps from behaviour |
| 1 | 60-200 m | LOD body, lamps as emissive only |
| 2 | 200 m+ | simulated, not drawn (or impostor headlights at night) |

Budget share: CPU under 1.5 ms per frame on medium for 60 vehicles; memory low 40 MB, medium 90 MB,
high 150 MB (mostly shared car models).

## Audit views

```json
{"n":"hero_traffic_sbr","x":-9.5,"z":4.5,"hdg":223,"pitch":0},
{"n":"hero_traffic_nbr","x":-60,"z":300,"hdg":0,"pitch":5},
{"n":"hero_traffic_night","x":-9.5,"z":4.5,"hdg":0,"pitch":5,"night":true}
```

Also a 10 s frame-sequence sheet (one frame per second) at the SBR / Maxwell junction showing a full
signal cycle beside the reference video stills.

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
7. **Opt-in switch.** Behind `?heroTraffic=1` or `localStorage['zb.heroTraffic'] = '1'`, default off, the old path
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

1. Counts and mix table; lane graph sheet (top view, every lane coloured).
2. SBR + Maxwell + Neil junction running at measured density; cycle sheet.
3. Whole district; parked cars arrive and leave; night sheet.

## Where this sits

Ranked in `docs/playbook/HYPERREAL_LEDGER.md` (audit of 2026-12-09). Re-score the row there when a stage lands.
