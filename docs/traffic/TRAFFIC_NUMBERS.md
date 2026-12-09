# Hero traffic: numbers, sources and budgets

Branch `am-traffic` (cut from `am-hyperaudit`). Brief: `docs/playbook/hero_briefs/traffic_life.md`.
Switch: `?heroTraffic=1` or `localStorage['zb.heroTraffic'] = '1'`. Default off: the old ten-car South
Bridge Rd spine stays the default until the owner accepts the sheets.

Confidence as in the playbook: **H** read directly from a dated official dataset or photo, **M**
consistent but indirect, **L** inference (on the "to check" list, not presented as fact).

## What it is

| Part | File | What it does |
|---|---|---|
| Lane graph | `src/game/traffic/laneGraph.ts` | OSM junction topology + kerb-fitted geometry; lanes per way from the LTA lane paint (B/C lane lines, E/F/H centre lines) across the way, parking strips from the LTA lots, turn permissions from the LTA arrows; short OSM links inside big junctions folded into one junction; ways the kerb fit put on top of each other (dual carriageways, forks) moved apart point by point; Bezier connectors lane to lane with turn type, crossing/merging conflicts (also between neighbouring junction nodes) and a priority rank; no lane's connector cuts across a sibling's (pruned, never a lane's last way out or a target's last way in); straight joins take their kink over 15 m |
| Simulation | `src/game/traffic/trafficSim.ts` | IDM car-following (comfortable easing above the desired speed); a forward sensor along the vehicle's own path that sees any body on any lane or connector; signal stop lines from the LTA signal heads on the lens clock (`trafficSignals.ts`: coordinated green wave, main-axis split); junction gate (yellow-box rule asked from the comfortable stopping distance, committed vehicles go on, at signals only right turns give way to same-phase oncoming traffic); every vehicle drives to a destination exit by class-weighted shortest path (reverse Dijkstra per exit), with spread between near-equal routes; entry flows per road at the map edge by class and hour; lane changes with a MOBIL-style safety test and a 3-6 s cool-down; taxi stops at the LTA taxi stands and kerb drop-offs; deliveries double-parked with hazards; parked cars pulling out and in; motorcycles filtering and returning into gaps only; LTA bus services routed stop to stop (dwell, kneel, doors, pull-out); sound events; simulation LOD; far gridlock janitor |
| Drawing | `src/game/traffic/heroTraffic.ts` | Existing vehicle models only (owned by `am-vehicles` / `am-herocar`): level 0 pooled full models (wheels roll, front wheels steer, drivers and riders from the engine's pool); buses the full SG bus (`transit.ts` `buildSgBus`) with the service number and destination of their LTA service, kneeling and opening the doors at stops, a captain in the cab (own pool: low 4, medium 10, high 16, nearest within the draw distance); level 1 the coarse far bodies instanced per style; level 2 simulated only. Brake, high-level brake, indicators and hazards as one instanced emissive-quad mesh driven by behaviour. Sound hooks: `onSound(cb)` (horn, tyre, air brake, kneel / unkneel, doors, pull-out) and `engines` (nearest running engines with speed, throttle, idling) |
| Engine | `src/game/GameEngine.ts` | Skips the spine cars when on; player, player car, engine buses and drivable spot cars are obstacles; hero vehicles are solid for the player car, ragdolls, walking; engine buses queue behind hero vehicles; pooled drivers sit in level-0 vehicles |
| Tools | `tools/traffic/` | `lanegraph.ts` (gate: every lane ends somewhere legal, no connector overlap without a conflict; reports sibling crossings and lanes under 2 m apart; `npm run gate:lanegraph`), `overlaps.ts`, `lane_sheet.py` (top view), `sim.ts` (headless run: densities, mean and moving speeds, body overlaps in 2D, sounds, buses; `npm run sim:traffic -- <hour> <base> <minutes>`), `roads.ts` (per-road flow, density, speed, why stopped; `ROAD=` dumps a road's lanes), `build_bus_routes.py`, `probe.mjs`, `shots.mjs`, `sheet.py`, `views.traffic.json`, `views.traffic2.json` |

## Inputs and their confidence

| Number | Value used | Source | Conf. |
|---|---|---|---|
| Lanes per way, lane positions | from paint on 146 of 364 ways; by width elsewhere (3.3 m lanes; one lane under 8.4 m) | LTA DataMall lane markings (`lane_markings.json`, fetched 2026-12-06) | H where painted, M by width |
| Turn permissions per lane | arrows on 306 lanes; else kerb lane L+S, median lane R+S, single lane all | LTA arrow markings (`arrow_markings.json`) | H / M |
| Stop lines, signal phases | stop line from LTA paint J, else crossing, else head; 60 s cycle; main axis green 0-30 s, amber to 33 s, 2 s all-red; cross axis green 35-54 s, amber to 57 s, 3 s all-red; green man with the traffic alongside (main 20 s steady + 7 s flashing, cross 11 + 6 s); offsets form a green wave southward at 40 km/h (`junctionOffset`) | LTA signal heads (H). Amber 3 s and 2-6 s all-red match LTA's published standard. GLIDE coordinates neighbouring signals (LTA): the wave is the game's stand-in for that, not LTA's timing plans. The 60 s cycle is still probably short (MOT: median pedestrian wait 120 s at junctions); kept because a longer cycle lengthens every red man in the default build too. Lenses, walkers and traffic share the one plan | position H, amber H, cycle and split **L** |
| Taxi stands | 35 (22 stands, 10 stops, 3 pick-up) | LTA taxi stands (`taxi_stands.json`) | H |
| Parking | LTA car lots; the street dressing's parked cars at 80% occupancy | `parking_lots.json`, `parkedCars.ts` | H position / L occupancy |
| Vehicle mix (moving) | cars 55%, taxis 15%, motorcycles 13%, vans 11%, lorries 6%, plus buses on their corridors | LTA Annual Vehicle Statistics 2024 (end-2024, MVP01-1, read through search results): private cars 524,418; private-hire cars 90,383; taxis 13,117; motorcycles and scooters 147,395; goods and other vehicles 167,057 (light goods 92,661, heavy 31,492, very heavy 16,723). Population shares: cars incl. private hire ~65%, motorcycles ~16%, goods ~18%, taxis ~1.4%. Traffic share is not population share: taxis drive many times a private car's daily distance and cluster in the CBD fringe, so they are weighted up; no published per-road counts were found | population H, traffic share **L** |
| Taxi liveries | drawn: ComfortDelGro blue 80%, CityCab yellow 20% | LTA P2P statistics (June 2026): Comfort 5,729, CityCab 1,804, Trans-Cab 1,861, Strides Premier 1,760, Prime 538, GrabCab ~345. 54% of the real fleet is Comfort+CityCab; the other liveries (Trans-Cab red, as in the Temple St 2025 photo; Strides; Prime; GrabCab) do not exist as models (owned by `am-vehicles`) | fleet H, drawn mix: gap |
| Private colours | white 31, black 25, grey 15, silver 12, red 10, blue 4, other 3 % | existing `vehicles.ts` table (its Street View survey is under the Google review: replace with a non-Google count) | L |
| Flow by hour | weekday curve relative to midday: 08:00 1.15, 12:00 1.0, 18:00 1.2, 22:00 0.5, 03:00 0.08 (entry flows); buses by their own curve (none 01:00-05:00, peaks x1.4) | general urban weekday profile, **not measured here** | **L** |
| Entry flows | per lane per hour at midday, at each map edge by road class: primary 230, secondary 186, tertiary 36, service 5, counting only as many lanes as the road beyond the edge has; the count in the district follows from flow and journey time (midday ~430 in the headless run), capped at 1.5x the tier base | inside the district the routes converge to 300-380 veh/h per arterial lane at midday (`tools/traffic/roads.ts`), 40-50% of a signalised lane's capacity. Higher entry flows lock the Maxwell / Neil / Tanjong Pagar junction cluster (lane geometry, see the still-differs list), so this is the most the network carries today, not a measured count | **L** |
| Free speeds | primary 50, secondary 48, conservation streets 32, service 18 km/h (x 0.85-1.15 per driver; buses 0.78-0.9) | default limit 50 km/h (LTA) | M |
| Speeds to match | arterial peak-hour average ~25-29 km/h (LTA Road Traffic Conditions during Peak Hours, data.gov.sg; see SOURCES.md); island-wide 23.2 km/h, morning rush 26.1, evening 21.2 km/h (TomTom Traffic Index 2025) | headless, 5 min, space-mean including vehicles standing at lights: primary 15-18 km/h at the peaks and midday (was 8-10), secondary 11-14 (was 8-9); moving vehicles 27-31 km/h; late night 29-35. Still below the LTA figure, which averages long arterials with fewer junctions; the district has a signal every 80-120 m | target M, model closer, still low |
| Car following | IDM: cars a 1.7-2.4 m/s², taxis 2.0-2.5, vans 1.5-1.9, lorries 1.0-1.3, buses 1.1-1.3, motorcycles 2.8-3.4; b 2.4 (heavy 1.7, motorcycles 3.0); T 1.0-1.5 s (heavy 1.5-1.8, motorcycles 0.8); s0 1.6-2.2 m | IDM literature values (Treiber et al.), headways shortened for dense urban traffic | M |
| Buses | every LTA service with a stop in the district: 72 services, 96 runs (a service's consecutive stops inside the map, per direction), 55 of them routable on the lane graph today (78 stop calls); each bus enters at the edge nearest the stop before its run, serves its stops in order (kerb lane, front door at the pole, 12-45 s dwell, kneeling, doors, right indicator out) and leaves by the exit nearest its next stop; one bus per run every 10 min at midday (x1.4 at the peaks); half double-deckers | stop sequences: LTA DataMall BusRoutes via sgbusdata (`bus_routes.json`, H); stop positions: LTA bus stops (H); headway **L** (no frequency table could be fetched); double-deck share M (earlier run's research) |
| Dwell | taxi at a stand 12-52 s, drop-off 10-35 s, delivery 60-240 s, parked car 2-12 min, bus 12-45 s | by inference | **L** |

**Searched for online (2026-12-09) and not found:** per-road counts on South Bridge Rd, New Bridge Rd or
Eu Tong Sen St (the closest is a 1990 CBD cordon study, ~67,300 vehicles an hour at capacity); published
signal cycle lengths for these junctions. LTA DataMall publishes junction turn-movement counts in 15-minute
bins ("Traffic Count", static data), which is the source to use; from this build machine `datamall.lta.gov.sg`,
`www.lta.gov.sg`, `data.gov.sg`, Wikimedia Commons, Flickr and Mapillary do not resolve (network policy), so
it could not be downloaded here. Google Street View and Google Images were not used: the playbook's source
rules (section 4) allow no use of Google imagery, not even look-only.

## Measured (headless, `tools/traffic/sim.ts`, 5 simulated minutes after a 90 s warm-up, base 400)

Camera at the spawn (-9.5, 4.5). Density per lane-km and space-mean speed by road class (primary /
secondary / tertiary); "moving" is the mean over vehicles above 5 km/h. Body overlaps: distinct pairs of
vehicles whose bodies (shrunk 0.15 m) intersect in 2D at a 1 s sample, any lanes. Run 2026-12-09 on this
branch after the routing, signal, sensor and bus changes.

| Hour | In district | Within 250 m | Buses | Density P / S / T | Mean km/h P / S / T | Moving km/h P / S / T | Stood > 120 s | Bus stops | Taxi stops | Deliveries | Parked out / in | Lane changes | Body-overlap pairs | Step (node) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 08:30 | 511 | 90 | 36 | 29.3 / 20 / 14.1 | 15.2 / 11.9 / 6.6 | 27.8 / 26.9 / 18 | 14 | 15 | 49 | 34 | 6 / 3 | 893 | 172 | 1.68 ms |
| 12:30 | 428 | 82 | 21 | 24.4 / 16.5 / 11.6 | 17.7 / 11.6 / 7 | 29.3 / 26.7 / 19 | 25 | 15 | 42 | 24 | 8 / 3 | 734 | 106 | 1.52 ms |
| 18:30 | 516 | 94 | 30 | 26.5 / 21.3 / 16.1 | 15.9 / 10.9 / 6.3 | 28.5 / 26.6 / 17.9 | 18 | 17 | 42 | 38 | 7 / 1 | 861 | 186 | 1.72 ms |
| 23:30 | 99 | 23 | 10 | 4.9 / 3.6 / 3.3 | 28.9 / 22.1 / 11.7 | 34.6 / 30.2 / 23.6 | 10 | 11 | 13 | 17 | 8 / 3 | 324 | 10 | 0.35 ms |
| 03:00 | 28 | 8 | 0 | 0.9 / 0.8 / 1.4 | 31.8 / 27.2 / 14.4 | 36.8 / 30.9 / 24.4 | 3 | 0 | 4 | 6 | 7 / 1 | 83 | 2 | 0.22 ms |

Before this run (same tool, 12:30): primary / secondary mean 9.6 / 9.2 km/h, SBR count line 86 veh/h per
lane, 907 lane changes in 5 min for 404 vehicles, body overlaps not measured (same-lane overlaps only).
Measured after the last behaviour changes (gate asked from the stopping distance, MOBIL safety test,
comfortable easing), 12:30, 4 min: primary 19.9, secondary 13.7 km/h mean; 30.7 / 28.2 moving.

**Causes found and fixed this run** (each measured before and after with `tools/traffic/roads.ts`):
straight joins between OSM ways under a metre long were given a 3-4 m radius and slowed every vehicle to
11-15 km/h at every way split; routes were a random walk so traffic circled the blocks; a fixed count of
vehicles with per-lane source weights overloaded some approaches (a 5-lane painted stub fed 2-lane Tanjong
Pagar Rd); signals had random offsets and an equal split; minor-road traffic at signals waited for
"priority" traffic held by the other phase; the route search compared float32 and float64 distances and
stopped after one step; lane changes ping-ponged (3,005 in 3 min, now ~600).

**Body overlaps** (the "42 overlapping lane-connector pairs"): connector pairs that overlap without a
registered conflict: 7 before, 0 now (gate). Lanes cutting across a sibling inside a junction: 23 before,
4-8 now (registered conflicts; the left turn across Cross St at Club St and the China St U-turns). Lane
centre lines of different ways under 2 m apart: 80 under 2.3 m before, 31 under 2.0 m now. In the run,
vehicles whose bodies still intersect: 106-186 distinct pairs in 5 min at the peaks (of ~1,000 vehicles
passing), mostly where lane geometry still overlaps (SBR fork at Maxwell, Neil Rd / Kreta Ayer Rd,
Tanjong Pagar Rd south end): **not zero yet**.

**Sounds near the camera** (5 min, within 80 m, 12:30): tyre 119 (hard braking over 5.5 m/s²: too many,
see still differs), horn 8, pull-out 72, bus kneel 15, doors 29, air brake 1.

## Budgets

| Tier | Entry cap (midday) | Level-0 pool | Buses (full model) | Level 0 to | Drawn to | Riders | Brief's CPU budget |
|---|---|---|---|---|---|---|---|
| low | 240 x 1.5 | 6 | 4 | 18 m | 160 m | 3 | |
| medium | 400 x 1.5 | 14 | 10 | 30 m | 250 m | 6 | 1.5 ms for 60 vehicles |
| high | 400 x 1.5 | 24 | 16 | 42 m | 340 m | 10 | |

Simulation cost: 1.5-1.7 ms per step for 430-520 vehicles in node at the peaks (was 0.6-0.7 ms: the
forward sensor and the routing); the sensor runs only within 300 m of the camera. In the page (SwiftShader,
CPU-bound, upper bounds) see `docs/playbook/shots/traffic/README.md`.

Memory share from the brief: low 40 MB, medium 90 MB, high 150 MB. What this adds: level-0 pool models
(shared geometry and body materials with the parked fleet; one plate texture each), the bus pool (full SG
buses with their interiors: the largest new item; each bus model also builds its own destination-sign
texture), up to 6 extra instanced far meshes on shared geometry, one lamp mesh, up to 12 extra pooled
driver avatars, route tables (21 exits x 1,825 tracks x 4 bytes, ~150 kB, plus one table per bus stop lane
used). Measured numbers per tier are in `docs/playbook/shots/traffic/README.md`.
