# Crowd density and behaviour (switch `heroCrowd`)

Hero brief: `docs/playbook/hero_briefs/crowd_density.md` (branch `am-hyperaudit`). Ledger row "Crowd density and
behaviour", scored 1/10 on 2026-12-09.

**Opt-in:** `?heroCrowd=1` or `localStorage['zb.heroCrowd'] = '1'`. Off by default; with it off the old street
walkers run exactly as before and none of this is built. `?clock=HH:MM` and `?day=weekday|saturday|sunday` set the
crowd's clock (default 12:30 by day, 20:00 at night, weekday); `window.__crowd.setClock(h, day)` changes it live.

## What it does

| Part | File | What |
|---|---|---|
| Plan | `src/game/crowd/crowdPlan.ts` | People per 100 m2 per street by hour and day, activity shares, group sizes, who is out (tourists, locals, elders, office workers, workers, children), walking speeds, budgets per tier. Pure data, checked in node by `scripts/crowd-plan-check.ts` against the photo counts in `MEASURE.md` |
| Places | `src/game/crowd/crowdSpots.ts` | Where people stop: Pagoda St stall fronts, shop fronts by trade (browse), bakeries, cafes and bak kwa shops (queues), shop doors (staff), five-foot-way stools (sitters). The stools are real moulded-plastic geometry (about 900 triangles), one instanced mesh |
| Director | `src/game/crowd/crowdDirector.ts` | Every person is an agent on a street lane: walks, stops at stalls and shop fronts and turns to the goods, queues, walks on round corners. Groups walk together (couples side by side, families with children, a loose file for a guided group) and stop together; a companion turns to the leader now and then. Standing groups talk at the edge of the street; sitters on stools; staff in doorways. Bumped by the player, an agent waits; walkers step round the player |
| Near crowd | engine (`GameEngine.ts`, `heroCrowd.ts` glue) | The agents nearest the camera get a full skinned person from the engine's own factory: the same Rocketbox bodies, faces, clothes, colour variants, props (phones, umbrellas, bags, plastic bags, backpacks, trolleys) and reactions as everyone else. Tourists get caps (about a third). Bodies are cached and reused as the camera moves |
| Far crowd | `src/game/crowd/farCrowd.ts` | Beyond the tier's people distance: the same people baked once through their walk cycle into static meshes, drawn instanced (one draw call per look, frame and material). Looks are chosen by who and sex, so a person keeps the same kind of body across the hand-off. No sprites, no silhouettes |
| Hand-off | `src/game/crowd/fade.ts` | Near body and far copy dissolve into each other (screen-door dither, both opaque) over the last 6 m of the people distance, and a new body dissolves in over 0.6 s. The far crowd also stands in for people with no body yet (being made, or over the tier's cap), but never nearer than 30 m |
| Maxwell | `maxwellHall.ts` `mxSeating`, `hawker/tableDressing.ts` | Seats taken follow the hour (`hawkerOccupancy`: 0.26 at 14:07, about 0.75 at lunch), spread over the whole hall, capped 70 / 160 / 300 by tier; table food always matches the people at it. Set at load from `?clock=` (default 12:30). The engine adds the hall's aisles as crowd lanes (walkers between the stall fronts and the tables) |
| Temple forecourt | `buddhaTooth.ts` `userData.forecourt` | Three crowd lines on the Buddha Tooth Relic Temple forecourt and at the foot of its steps (temple class) |
| Variety | `crowdCatalog.ts` `headOf`, `CrowdDirector.bindOne` | Crowd bodies are recombined and 45 of them share 32 heads: the picker and the body cache avoid the same face within 30 m, not just the same body name. Tourists are 40% East Asian-looking, 8% South Asian, the rest Western, African and mixed (they were all Western before) |
| Behaviour | `crowdDirector.ts` | A minute of street life is simulated whenever the clock is set (people already at stalls, queueing, pausing). Five spread lines on pedestrian streets; pauses (look up at a shophouse, check a phone, wait); pace drifts about 7%; walkers overtake slower people ahead; delivery riders walk alone; groups of six or more are tour groups. Umbrellas follow the weather (`umbrellaWeather` in `peopleLook.ts`): most people in rain, mostly older women in the midday sun. Half the street workers are delivery riders (coloured tee and box) |

## Levels of detail and budgets

| Tier | Full bodies (cap) | Full bodies to | Far crowd to | Far instances (cap) | Far looks x walk frames | New bodies per frame |
|---|---|---|---|---|---|---|
| low | 40 | 45 m | 110 m | 160 | 4 x 4 (+ standing) | 1 |
| medium | 120 | 65 m | 160 m | 320 | 8 x 6 (+ standing) | 2 |
| high | 250 | 110 m | 220 m | 500 | 12 x 8 (+ standing) | 3 |

Full bodies keep the engine's own animation LOD (every frame within 30 m, 15 Hz beyond) and shadow distance.
Measured memory, draw calls and frame cost are in the stage sheets (`docs/playbook/shots/crowds/`).

## Tools

```sh
npx tsx scripts/crowd-plan-check.ts                                   # plan against the photo counts
ZB_SOFTWARE_GL=1 ZB_CHROME=<chromium> ZB_QUERY=heroCrowd=1 ZB_DUMP=1 ZB_FRAMES=8 \
  node tools/crowds/capture.mjs out/crowds/x/x tools/crowds/views.json  # frames, counts, agents near each view
CROWD_RENDERS=out/crowds CROWD_REFS=<refs checkout> python3 tools/crowds/sheet.py <spec.json> <out.jpg>
# stage 2 sheets: matched views (tools/crowds/views.stage2.json; Maxwell at 14:07 needs clock=14:07 in ZB_QUERY,
# tools/crowds/views.maxwell.json), crowd on and off per tier at the Pagoda view (views.perf.json)
```

## Coordination

- `am-heroperson` owns the body, face, skin and clothing of one person (the hero). This branch only decides how
  many people there are, who, where and doing what; it uses the crowd bodies as they are. When the hero method
  reaches the crowd bodies, they appear here without change.
- Hands, props held in a hand and finger poses: the existing `PeopleLife` layer (`peopleLook.ts`), unchanged.
- Pagoda St stalls (`am-objects`): stall-holders inside the kiosks are theirs; shoppers in front are here.

## Stage 2 (2026-12-09): where it stands

Sheets: `docs/playbook/shots/crowds/crowds_stage2_matched.jpg` (game beside the dated photo at the same hour and day),
`crowds_stage2_life.jpg` (behaviours, the hand-off band, lunch at Maxwell), `crowds_stage2_tiers.jpg` (memory, draw
calls and crowd CPU per tier, crowd on and off). Notes and counts behind them: `stage2_notes.json`. Built and judged on
the combined build (am-integrate4 with the am-objects stalls merged in).

| View (medium) | Game, by eye | Photo | Share |
|---|---|---|---|
| Pagoda St, Mon 11:23 | 15 | 25 | 60% |
| Smith St at Trengganu St, Mon 11:50 | 18 | 18 | 100% |
| Maxwell, Tue 14:07 | about 30 | 45 | 67% |
| Buddha Tooth Relic Temple forecourt, Sun 10:12 | about 4 | 16 | 25% |

Score 3/10 (builder's estimate, was 1/10); gap to 10: 7. Crowd cost at the Pagoda camera, on minus off (SwiftShader
renderer + GPU RSS): low +389 MB, medium +586 MB, high +726 MB, over the 120 / 300 / 600 MB share on every tier; cuts
are listed on the tier sheet. Still differs, worst first, is on each sheet.
