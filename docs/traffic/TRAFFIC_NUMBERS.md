# Hero traffic: numbers, sources and budgets

Branch `am-traffic` (cut from `am-hyperaudit`). Brief: `docs/playbook/hero_briefs/traffic_life.md`.
Switch: `?heroTraffic=1` or `localStorage['zb.heroTraffic'] = '1'`. Default off: the old ten-car South
Bridge Rd spine stays the default until the owner accepts the sheets.

Confidence as in the playbook: **H** read directly from a dated official dataset or photo, **M**
consistent but indirect, **L** inference (on the "to check" list, not presented as fact).

## What it is

| Part | File | What it does |
|---|---|---|
| Lane graph | `src/game/traffic/laneGraph.ts` | OSM junction topology + kerb-fitted geometry; lanes per way from the LTA lane paint (B/C lane lines, E/F/H centre lines) across the way, parking strips from the LTA lots, turn permissions from the LTA arrows; short OSM links inside big junctions folded into one junction; Bezier connectors lane to lane with turn type, crossing/merging conflicts and a priority rank |
| Simulation | `src/game/traffic/trafficSim.ts` | IDM car-following; signal stop lines from the LTA signal heads on the lens clock (`trafficSignals.ts`); junction gate (yellow-box rule, crossing connectors, priority by road class and turn); route choice by road class at each junction; lane changes (mandatory for the next turn, round stopped vehicles, discretionary); single-lane squeeze past a double-parked vehicle; taxi stops at LTA taxi stands and kerb drop-offs with hazards; deliveries double-parked with hazards; parked cars of the street dressing pulling out, others pulling into free lots; motorcycles filtering between queued lanes; density by hour; sources and sinks at the edge of the map extract; simulation LOD; far gridlock janitor |
| Drawing | `src/game/traffic/heroTraffic.ts` | Existing vehicle models only (owned by `am-vehicles` / `am-herocar`): level 0 pooled full models (wheels roll, front wheels steer, drivers and riders from the engine's pool); level 1 the coarse far bodies instanced per style; level 2 simulated only. Brake, high-level brake, indicators and hazards as one instanced emissive-quad mesh driven by behaviour |
| Engine | `src/game/GameEngine.ts` | Skips the spine cars when on; player, player car, engine buses and drivable spot cars are obstacles; hero vehicles are solid for the player car, ragdolls, walking; engine buses queue behind hero vehicles; pooled drivers sit in level-0 vehicles |
| Tools | `tools/traffic/` | `lanegraph.ts` (gate: every lane ends somewhere legal; `npm run gate:lanegraph`), `lane_sheet.py` (top view), `sim.ts` (headless run with the sheet numbers; `npm run sim:traffic -- <hour> <base> <minutes>`), `probe.mjs` (in-game numbers), `shots.mjs` (frames plus per-frame counts), `sheet.py` (side-by-side sheet), `views.traffic.json` |

## Inputs and their confidence

| Number | Value used | Source | Conf. |
|---|---|---|---|
| Lanes per way, lane positions | from paint on 146 of 364 ways; by width elsewhere (3.3 m lanes; one lane under 8.4 m) | LTA DataMall lane markings (`lane_markings.json`, fetched 2026-12-06) | H where painted, M by width |
| Turn permissions per lane | arrows on 306 lanes; else kerb lane L+S, median lane R+S, single lane all | LTA arrow markings (`arrow_markings.json`) | H / M |
| Stop lines, signal phases | stop line from LTA paint J, else crossing, else head; 60 s cycle, 24 s green, 3 s amber per group | LTA signal heads; cycle and split are the game's existing assumption (`trafficSignals.ts`) | position H, timing **L** |
| Taxi stands | 35 (22 stands, 10 stops, 3 pick-up) | LTA taxi stands (`taxi_stands.json`) | H |
| Parking | LTA car lots; the street dressing's parked cars at 80% occupancy | `parking_lots.json`, `parkedCars.ts` | H position / L occupancy |
| Vehicle mix (moving) | cars 55%, taxis 15%, motorcycles 13%, vans 11%, lorries 6% | LTA Annual Vehicle Statistics population shares (cars ~65%, motorcycles ~14%, goods vehicles ~15%, taxis ~1.3%, buses ~2%) from memory, with taxis weighted up for their daily mileage and the CBD fringe. **Not fetched**: data.gov.sg is unreachable from the build machine | **L** |
| Private colours | white 31, black 25, grey 15, silver 12, red 10, blue 4, other 3 % | existing `vehicles.ts` table (its Street View survey is under the Google review: replace with a non-Google count) | L |
| Density by hour | weekday curve relative to midday: 08:00 1.15, 12:00 1.0, 18:00 1.2, 22:00 0.5, 03:00 0.08 | general urban weekday profile, **not measured here** | **L** |
| Vehicles in the district at midday | 400 (medium, high), 240 (low) | tuned so arterial density is ~19-26 veh/lane-km at midday | L |
| Free speeds | primary 45, secondary 41, conservation streets 27, service 16 km/h (x 0.85-1.15 per driver) | 50 km/h limit; streets by eye from dated photos | L |
| Car following | IDM: a 1.5-2.0 m/s², b 2.2, T 1.1-1.6 s, s0 1.8-2.4 m; motorcycles a 2.6, T 0.9, s0 1.0; lorries a 1.0, b 1.6 | IDM literature values (Treiber et al.) | M |
| Dwell | taxi at a stand 12-52 s, drop-off 10-35 s, delivery 60-240 s, parked car 2-12 min | by inference | **L** |

**Still missing before tuning (from the brief, unchanged):** vehicle counts per lane per minute on South
Bridge Rd, New Bridge Rd and Eu Tong Sen St at 08:00, 12:00, 18:00, 22:00; mix per road; headways; signal
cycle and phase lengths at SBR / Maxwell / Neil; bus dwell. The LTA DataMall traffic-flow dataset needs an
account key; otherwise two-minute phone videos from the owner at those roads.

## Measured (headless, `tools/traffic/sim.ts`, 5 simulated minutes after a 90 s warm-up)

See the tables in `docs/playbook/shots/traffic/README.md`.

## Budgets

| Tier | District vehicles (midday) | Level-0 pool | Level 0 to | Drawn to | Riders | Brief's CPU budget |
|---|---|---|---|---|---|---|
| low | 240 | 6 | 18 m | 160 m | 3 | |
| medium | 400 | 14 | 30 m | 250 m | 6 | 1.5 ms for 60 vehicles |
| high | 400 | 24 | 42 m | 340 m | 10 | |

Memory share from the brief: low 40 MB, medium 90 MB, high 150 MB. What this adds: level-0 pool models
(shared geometry and body materials with the parked fleet; one plate texture each), up to 6 extra
instanced far meshes on shared geometry, one lamp mesh, and up to 12 extra pooled driver avatars
(Rocketbox, the largest item). Measured on medium: +9 MB JS heap, no measurable GPU change
(`docs/playbook/shots/traffic/README.md`).
