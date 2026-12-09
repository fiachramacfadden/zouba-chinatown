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
| Stop lines, signal phases | stop line from LTA paint J, else crossing, else head; 60 s cycle, 24 s green, 3 s amber, 3 s all-red per group | LTA signal heads (H). Amber 3 s and 2-6 s all-red match LTA's published standard (LTA, signalised crossings page). The 60 s cycle and equal split are the game's assumption and are probably too short: MOT gives a median pedestrian wait of 120 s (max 140 s) at junctions, and GLIDE coordinates neighbouring signals into green waves (LTA). Left as is because the lenses of the default build share it (`trafficSignals.ts`); see "Speeds" below | position H, amber H, cycle **L** |
| Taxi stands | 35 (22 stands, 10 stops, 3 pick-up) | LTA taxi stands (`taxi_stands.json`) | H |
| Parking | LTA car lots; the street dressing's parked cars at 80% occupancy | `parking_lots.json`, `parkedCars.ts` | H position / L occupancy |
| Vehicle mix (moving) | cars 55%, taxis 15%, motorcycles 13%, vans 11%, lorries 6%, plus buses on their corridors | LTA Annual Vehicle Statistics 2024 (end-2024, MVP01-1, read through search results): private cars 524,418; private-hire cars 90,383; taxis 13,117; motorcycles and scooters 147,395; goods and other vehicles 167,057 (light goods 92,661, heavy 31,492, very heavy 16,723). Population shares: cars incl. private hire ~65%, motorcycles ~16%, goods ~18%, taxis ~1.4%. Traffic share is not population share: taxis drive many times a private car's daily distance and cluster in the CBD fringe, so they are weighted up; no published per-road counts were found | population H, traffic share **L** |
| Taxi liveries | drawn: ComfortDelGro blue 80%, CityCab yellow 20% | LTA P2P statistics (June 2026): Comfort 5,729, CityCab 1,804, Trans-Cab 1,861, Strides Premier 1,760, Prime 538, GrabCab ~345. 54% of the real fleet is Comfort+CityCab; the other liveries (Trans-Cab red, as in the Temple St 2025 photo; Strides; Prime; GrabCab) do not exist as models (owned by `am-vehicles`) | fleet H, drawn mix: gap |
| Private colours | white 31, black 25, grey 15, silver 12, red 10, blue 4, other 3 % | existing `vehicles.ts` table (its Street View survey is under the Google review: replace with a non-Google count) | L |
| Density by hour | weekday curve relative to midday: 08:00 1.15, 12:00 1.0, 18:00 1.2, 22:00 0.5, 03:00 0.08 | general urban weekday profile, **not measured here** | **L** |
| Vehicles in the district at midday | 400 (medium, high), 240 (low) | tuned so arterial density is ~19-26 veh/lane-km at midday | L |
| Free speeds | primary 45, secondary 41, conservation streets 27, service 16 km/h (x 0.85-1.15 per driver) | default limit 50 km/h (LTA, 2024) | M |
| Speeds to match | arterial peak-hour average ~29 km/h (LTA, last published years); island-wide 23.2 km/h, morning rush 26.1, evening 21.2 km/h (TomTom Traffic Index 2025) | the simulation gives 8-11 km/h on arterials at midday and peak: **too slow**. Without the junction gate it gives 16 km/h, without gate and signals 22 km/h; the rest is the uncoordinated 60 s signal plan | target H, model off |
| Car following | IDM: a 1.5-2.0 m/s², b 2.2, T 0.9-1.3 s, s0 1.5-2.0 m; motorcycles a 2.6, T 0.8, s0 1.0; lorries and buses a 0.9-1.0, b 1.5-1.6, buses T 1.5 | IDM literature values (Treiber et al.), headways shortened for dense urban traffic | M |
| Buses | New Bridge Rd (south-west) and Eu Tong Sen St (north-east): services 2, 12, 33, 54 at 40 buses an hour per corridor at midday, stopping at the LTA stops; half double-deckers | stops: Chinatown Stn Exit E 05049 on New Bridge Rd serves 2, 12, 12e, 33, 54, 143, 147, 190; Exit C 05013 on Eu Tong Sen St 2, 12, 12e, 33, 61, 63, 80, 143, 197, 961, 970; Exit D 05022 54, 124, 145, 147, 166, 190, 851 (SGWiki / Land Transport Guru via search). Terminals: 2 Changi Village-Kampong Bahru, 12 Pasir Ris-Kampong Bahru, 33 Bedok-Kent Ridge, 54 Bishan-Kampong Bahru (Wikipedia list of bus routes; LTA 2018 Kampong Bahru terminal release). Only these four are drawn because their destinations are confirmed. Frequency per corridor is inferred (about a dozen services at 8-15 min) | stops/services M, frequency **L** |
| Dwell | taxi at a stand 12-52 s, drop-off 10-35 s, delivery 60-240 s, parked car 2-12 min | by inference | **L** |

**Searched for online (2026-12-09) and not found:** per-road counts on South Bridge Rd, New Bridge Rd or
Eu Tong Sen St (the closest is a 1990 CBD cordon study, ~67,300 vehicles an hour at capacity); published
signal cycle lengths for these junctions. LTA DataMall publishes junction turn-movement counts in 15-minute
bins ("Traffic Count", static data), which is the source to use; from this build machine `datamall.lta.gov.sg`,
`www.lta.gov.sg`, `data.gov.sg`, Wikimedia Commons, Flickr and Mapillary do not resolve (network policy), so
it could not be downloaded here. Google Street View and Google Images were not used: the playbook's source
rules (section 4) allow no use of Google imagery, not even look-only.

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
