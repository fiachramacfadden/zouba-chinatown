# Traffic life sheets (branch `am-traffic`, 2026-12-09)

Ledger row: **Traffic life (density, flow, behaviour)**, score **1/10** in the default build (unchanged:
hero traffic is opt-in, `?heroTraffic=1`). Self-assessed with the switch on: **2/10, gap 8**, awaiting a
re-score by someone who did not build it. Method and sources: `docs/traffic/TRAFFIC_NUMBERS.md`.

| Sheet | What it shows |
|---|---|
| `lane_graph.jpg` | Stage 1: the lane graph, whole extract and the SBR / Maxwell / Neil core; every lane coloured by index, connectors by turn, sources and sinks |
| `temple_day.jpg` | Temple St at 12:30: before, after, and the dated Temple St photo (2025-02-24 11:49) at the same framing, with counts |
| `sbr_nbr_day.jpg` | South Bridge Rd at Maxwell (brief view) before / after, and New Bridge Rd (empty before). No dated photo at these framings exists in the sets |
| `night_ets.jpg` | 21:00: Eu Tong Sen St from the People's Park linkway before / after, SBR at Maxwell, and the dated light-trails photo (2015-02-13 20:12) |

Frames: `tools/traffic/shots.mjs` with `tools/traffic/views.traffic.json`, headless Chromium on SwiftShader
(no GPU here), tier high, 1280x800, no Google 3D tiles, frames taken ~1 frame per second so the simulation
moves slowly while shooting. Sheets: `tools/traffic/sheet.py`. Photos are look-only and appear only inside
the sheets.

## Headless numbers (`npm run sim:traffic -- <hour> 400 5`, node, after a 90 s warm-up)

Camera at the spawn (-9.5, 4.5). Density in vehicles per lane-km by road class (primary, secondary,
conservation / residential, service); speeds of vehicles in traffic, including those standing at lights.

| Hour | In district | Within 250 m | Density P / S / R / svc | Mean speed P / S / R km/h | Stood > 120 s | Taxi stops | Deliveries | Parked out / in | Lane changes | Step (node) |
|---|---|---|---|---|---|---|---|---|---|---|
| 03:00 | 33 | 11 | 0.9 / 2.3 / 0.8 / 0.2 | 21 / 19 / 18 | 0 | 11 | 3 | 6 / 1 | 129 | 0.09 ms |
| 08:00 | 469 | 118 | 22.6 / 25.4 / 7.9 / 4.2 | 9.7 / 8.6 / 8.5 | 13 | 43 | 34 | 7 / 6 | 1131 | 0.66 ms |
| 12:30 | 404 | 108 | 20.5 / 23.0 / 6.2 / 2.4 | 9.6 / 9.2 / 12.1 | 9 | 33 | 20 | 12 / 4 | 907 | 0.61 ms |
| 18:00 | 484 | 154 | 26.9 / 26.8 / 5.3 / 4.2 | 8.8 / 8.1 / 10.8 | 8 | 28 | 26 | 9 / 4 | 1229 | 0.73 ms |
| 22:00 | 202 | 75 | 8.9 / 14.4 / 1.7 / 1.3 | 16.3 / 12.3 / 17.1 | 0 | 29 | 22 | 12 / 2 | 901 | 0.38 ms |

Counts are over 5 simulated minutes (events) or at the end (vehicles). Mix at 12:30: cars 228, taxis 61,
motorcycles 40, vans 41, lorries 30, plus cars parked by the simulation. Overlapping vehicles in one lane
(bumpers more than 0.6 m inside each other, sampled every second): 6-17 samples per run. Vehicles cleared
by the far-jam janitor (stood still 90 s, more than 150 m from the camera): 0-15 per run.

**Against reality:** LTA publishes ~29 km/h as the peak-hour average on arterial roads; the simulation gives 10-11 km/h at midday (still about 3x too slow; see "Speeds to match" in `docs/traffic/TRAFFIC_NUMBERS.md`). No per-road counts were found online (see "still missing" in
`docs/traffic/TRAFFIC_NUMBERS.md`). Arterial densities of 20-27 vehicles per lane-km at midday and peak are
plausible for a signalised CBD fringe; mean speeds of 8-10 km/h on the arterials are probably too low
(signal plan, junction gates).

## In the game (`tools/traffic/shots.mjs` counts at the moment of each frame, second round with buses)

| View | In frame (150 m) | Moving / stopped | Brake / indicating / hazards | Full models + far bodies drawn | Sim / draw ms (SwiftShader) |
|---|---|---|---|---|---|
| SBR at Maxwell 12:30 | 23 (lorry 5, car 9, moto 4, van 3, taxi 2) | 16 / 7 | 10 / 9 / 0 | 2 + 57 | 1.35 / 11.43 |
| Temple St 12:30 | 5 (car 5) | 5 / 0 | 1 / 0 / 0 | 2 + 38 | 1.25 / 4.27 |
| New Bridge Rd 12:30 | 40 (taxi 12, car 19, lorry 4, van 3, moto 2) | 25 / 15 | 14 / 6 / 0 | 8 + 90 | 1.44 / 2.31 |
| SBR at Maxwell 21:00 | 17 (taxi 5, moto 4, van 3, car 5) | 10 / 7 | 8 / 6 / 1 | 2 + 60 | 1.19 / 0.57 |
| Eu Tong Sen St 21:00 | 14 (car 9, lorry 1, van 2, moto 2) | 14 / 0 | 3 / 1 / 0 | 10 + 81 | 1.35 / 1.62 |

The page timings are taken on SwiftShader with every core busy rendering, so they are upper bounds, not
the frame cost on a laptop GPU. The first frames after a level-0 model is built are the 9 ms outliers.
The simulation itself costs 0.6-0.7 ms per step for 400-480 vehicles in node (the brief's budget is
1.5 ms for 60). No GPU frame-time numbers could be taken in this environment.

## Memory

See `docs/traffic/TRAFFIC_NUMBERS.md` (Budgets) for what is added. Measured with `tools/perf/memprof.mjs`
(Chrome, SwiftShader, idle sample after load; GPU is the profiler's estimate of textures + geometry +
instance buffers + render targets, page is the JS heap; the OS footprint is not readable here):

| Tier | Switch | GPU est. MB | JS heap MB | Sum MB | Tier budget |
|---|---|---|---|---|---|
| low | on | 1927 | 820 | 2747 | 1200 |
| medium | on | 2428 | 793 | 3221 | 2500 |
| medium | off | 2436 | 784 | 3220 | 2500 |
| high | on | 2589 | 790 | 3379 | 4000 |

Hero traffic's own share on medium: **+9 MB JS heap, no measurable GPU change** (the textures differ by
-8 MB between the two loads: load-order noise). Inside its brief share (90 MB medium). The game as a whole
is over the low and medium budgets with or without it; that is the `am-smooth` row, not this one, and was
already so before this branch.
