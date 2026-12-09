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
| Far crowd | `src/game/crowd/farCrowd.ts` | Beyond the tier's people distance: the same people baked once through their walk cycle into static meshes, drawn instanced (one draw call per look, frame and material). No sprites, no silhouettes, never inside the people distance |

## Levels of detail and budgets

| Tier | Full bodies (cap) | Full bodies to | Far crowd to | Far instances (cap) | Far looks x walk frames | New bodies per frame |
|---|---|---|---|---|---|---|
| low | 40 | 45 m | 110 m | 160 | 3 x 3 (+ standing) | 1 |
| medium | 120 | 65 m | 160 m | 320 | 4 x 4 (+ standing) | 2 |
| high | 250 | 110 m | 220 m | 500 | 6 x 6 (+ standing) | 3 |

Full bodies keep the engine's own animation LOD (every frame within 30 m, 15 Hz beyond) and shadow distance.
Measured memory, draw calls and frame cost are in the stage sheets (`docs/playbook/shots/crowds/`).

## Tools

```sh
npx tsx scripts/crowd-plan-check.ts                                   # plan against the photo counts
ZB_SOFTWARE_GL=1 ZB_CHROME=<chromium> ZB_QUERY=heroCrowd=1 ZB_DUMP=1 ZB_FRAMES=8 \
  node tools/crowds/capture.mjs out/crowds/x/x tools/crowds/views.json  # frames, counts, agents near each view
CROWD_RENDERS=out/crowds CROWD_REFS=<refs checkout> python3 tools/crowds/sheet.py <spec.json> <out.jpg>
```

## Coordination

- `am-heroperson` owns the body, face, skin and clothing of one person (the hero). This branch only decides how
  many people there are, who, where and doing what; it uses the crowd bodies as they are. When the hero method
  reaches the crowd bodies, they appear here without change.
- Hands, props held in a hand and finger poses: the existing `PeopleLife` layer (`peopleLook.ts`), unchanged.
- Pagoda St stalls (`am-objects`): stall-holders inside the kiosks are theirs; shoppers in front are here.
