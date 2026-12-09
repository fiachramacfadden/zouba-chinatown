# Traffic life sheets (branch `am-traffic`, 2026-12-09)

Ledger row: **Traffic life (density, flow, behaviour)**, score **1/10** in the default build (unchanged:
hero traffic is opt-in, `?heroTraffic=1`). Self-assessed with the switch on: **3/10, gap 7** (was 2/10),
awaiting a re-score by someone who did not build it. Method and sources: `docs/traffic/TRAFFIC_NUMBERS.md`.

| Sheet | What it shows |
|---|---|
| `sbr_by_hour.jpg` | South Bridge Rd at Maxwell (brief view) at 08:30, 12:30 and 18:30 on the latest build, beside the only dated SBR photos in the sets (north end, 2012-01-03 18:27), with counts per frame and the headless speeds |
| `buses_nbr.jpg` | A district bus on its LTA service, SBR looking north at 12:30, New Bridge Rd at 12:30, and a dated SBS Transit double-decker (2024) |
| `temple_day.jpg` | Temple St at 12:30 beside the dated Temple St photo (2025-02-24 11:49), with counts |
| `night_ets.jpg` | 23:30: SBR at Maxwell and Eu Tong Sen St from the People's Park linkway, beside the dated light-trails photo (2015-02-13 20:12) |
| `lane_graph.jpg` | Stage 1 (previous run): the lane graph; not re-drawn after this run's lane changes (pruned crossings, separated carriageways) |

Frames: `tools/traffic/shots.mjs` with `tools/traffic/views.traffic2.json` (day) and `views.traffic.json`
(night), headless Chromium on SwiftShader (no GPU here), tier high, 1280x800, no Google 3D tiles; the clock
pinned with `?clock=`. The SBR frames are from the final build of this run; the bus, New Bridge Rd, Temple
St and night frames are from the build one change earlier (the fork-separation pass before it was
narrowed; it does not touch those roads) and are labelled so on the sheets. Sheets: `tools/traffic/sheet.py`.
Photos are look-only and appear only inside the sheets. `sbr_nbr_day.jpg` of the previous run is removed
(superseded by `sbr_by_hour.jpg` and `buses_nbr.jpg`).

## Headless numbers

The table per hour (08:30, 12:30, 18:30, 23:30, 03:00) with densities, mean and moving speeds, buses, kerb
stops, lane changes and body overlaps is in `docs/traffic/TRAFFIC_NUMBERS.md` ("Measured"). The previous
run's table for comparison (12:30): primary / secondary mean speed 9.6 / 9.2 km/h, 907 lane changes in 5 min.

## In the game (`tools/traffic/shots.mjs`: counts at the moment of each frame, tier high)

Rows marked * come from the build one change earlier (see above).

| View | In frame within 150 m | Within 30 m | Moving / stopped | Brake / indicating / hazards | Full models + far bodies drawn | In district | Sim / draw ms (SwiftShader) |
|---|---|---|---|---|---|---|---|
| SBR at Maxwell 08:30 | 31 (car 19, moto 5, taxi 4, van 2, lorry 1) | 0 | 20 / 11 | 18 / 8 / 1 | 5 + 50 | 352 | 1.76 / 16.9 |
| SBR at Maxwell 12:30 | 28 (car 21, taxi 5, moto 1, lorry 1) | 1 | 18 / 10 | 12 / 12 / 1 | 3 + 58 | 303 | 2.77 / 13.62 |
| SBR at Maxwell 18:30 | 38 (car 23, taxi 8, moto 5, van 1, lorry 1) | 1 | 19 / 19 | 25 / 15 / 1 | 5 + 55 | 354 | 2.06 / 11.91 |
| SBR looking north 08:30 | 14 (car 9, moto 2, taxi 1, lorry 1, van 1) | 2 | 5 / 9 | 9 / 2 / 1 | 5 + 42 | 353 | 1.8 / 8.26 |
| SBR looking north 12:30 | 14 (car 9, taxi 3, moto 2) | 5 | 7 / 7 | 6 / 7 / 0 | 13 + 39 | 305 | 1.8 / 6.56 |
| SBR looking north 18:30 | 17 (car 9, taxi 6, lorry 1, moto 1) | 4 | 13 / 4 | 12 / 8 / 0 | 13 + 46 | 355 | 1.93 / 7.12 |
| New Bridge Rd 12:30 * | 21 (car 11, taxi 5, lorry 2, bus 2, van 1) | 2 | 10 / 11 | 8 / 1 / 1 | 10 + 72 | 342 | 2.31 / 5.36 |
| Temple St 12:30 * | 2 (car 1, taxi 1) | 0 | 2 / 0 | 0 / 0 / 0 | 2 + 28 | 344 | 3.2 / 2.06 |
| District bus 12:30 * | 55 (car 30, taxi 13, van 5, moto 4, lorry 3) | 1 | 30 / 25 | 38 / 8 / 0 | 5 + 78 | 348 | 2.98 / 1.25 |
| SBR at Maxwell 23:30 * | 3 (van 2, moto 1) | 0 | 3 / 0 | 1 / 1 / 0 | 1 + 5 | 87 | 1.14 / 0.66 |
| Eu Tong Sen St 23:30 * | 1 (taxi 1) | 0 | 1 / 0 | 0 / 0 / 0 | 1 + 21 | 87 | 0.86 / 0.47 |

Page timings are on SwiftShader with every core busy (upper bounds, not a laptop GPU frame). Draw calls
for the whole frame (memprof's sample): low 773, high 1,192 with hero traffic on; medium 884 with it off.
Hero traffic adds one draw call per far-body style in view (up to ~8), one for the lamps and the level-0
and bus models' own meshes. The simulation costs 1.5-1.7 ms per step in node for 430-520 vehicles
(was 0.6-0.7 ms: the forward sensor and routing); in the page 1.7-2.8 ms on SwiftShader.

## Memory (`tools/perf/memprof.mjs`, Chrome, SwiftShader, idle sample after load, 2026-12-09, final build)

GPU is the profiler's estimate (textures + geometry + instance buffers + render targets); page is the JS
heap in use; the OS footprint is not readable here.

| Tier | Hero traffic | GPU est. MB | JS heap MB | Sum MB | Tier budget | Previous run |
|---|---|---|---|---|---|---|
| low | on | 1,955 | 718 | 2,672 | 1,200 | 2,747 |
| medium | on | not measured: the profiler timed out twice (Runtime.evaluate over 280 s on SwiftShader) | | | 2,500 | 3,221 |
| medium | off | 2,388 | 798 | 3,186 | 2,500 | 3,220 |
| high | on | 2,496 | 759 | 3,255 | 4,000 | 3,379 |

The bus pool is the largest new item (full SG buses with interiors; up to 4 / 10 / 16 by tier). Without a
medium "on" sample this run, hero traffic's own share is not measured; the previous run's was +9 MB heap.
The whole game remains over the low and medium budgets with or without hero traffic (the `am-smooth` row).
