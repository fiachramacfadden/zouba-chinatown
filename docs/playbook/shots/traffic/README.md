# Traffic life sheets (branch `am-traffic`, 2026-12-09, third run)

Ledger row: **Traffic life (density, flow, behaviour)**, score **1/10** in the default build (unchanged:
hero traffic is opt-in, `?heroTraffic=1`). Self-assessed per frame with the switch on, against the dated
photos: Temple St **2/10** (was 1), SBR at Maxwell **1/10**, night ETS **1/10**, buses and NBR **2/10**, riders
**2/10**: gap 8-9 everywhere. Awaiting a re-score by someone who did not build it. Method and sources:
`docs/traffic/TRAFFIC_NUMBERS.md` ("Third run").

| Sheet | What it shows |
|---|---|
| `temple_day.jpg` | Temple St at 12:30: before (start of this run), after (local trips, URA lots filled), the dated photo (2025-02-24 11:49), counts by eye and projected |
| `sbr_by_hour.jpg` | South Bridge Rd at Maxwell at 08:30, 12:30 and 18:30, beside the only dated SBR photo in the sets (2012-01-03 18:27) |
| `night_ets.jpg` | 20:15 (the photo's hour): SBR at Maxwell and Eu Tong Sen St from the People's Park linkway, beside the light-trails photo (2015-02-13 20:12) |
| `buses_nbr.jpg` | A district bus, SBR looking north and New Bridge Rd at 12:30, and a dated SBS Transit double-decker (2024) |
| `riders_taxis.jpg` | Scooter riders with helmets and a ComfortDelGro taxi at 12:30 beside a crop of the Temple St photo (Trans-Cab, scooter rider) |
| `lane_graph.jpg` | Stage 1 (first run): the lane graph; not re-drawn (the lane graph is unchanged this run) |

Frames: `tools/traffic/shots.mjs` with `views.traffic2.json` (day) and `views.traffic.json` (night), headless
Chromium on SwiftShader (no GPU here), tier high, 1280x800, no Google 3D tiles, the clock pinned with `?clock=`,
all from the final build of this run except the riders frame, which differs from it only by the helmet's
shape (its own build, one change later). Sheets: `tools/traffic/sheet.py`. Photos are look-only and appear
only inside the sheets.

## In the game (`tools/traffic/shots.mjs`, counts at the moment of each frame, tier high)

"Projected" counts every vehicle within 150 m whose centre falls inside the frame, hidden behind buildings or
not; "by eye" is counted on the frame. State: moving / queued / at the kerb (hazards) / parked in a lot.

| View | Projected: sim (+ parked dressing) | Moving / queued / kerb / parked | By eye | Within 30 m | Full models + far bodies drawn | In district | Sim / draw ms (SwiftShader) |
|---|---|---|---|---|---|---|---|
| Temple St 12:30 | 22 (+10) | 2 / 2 / 2 / 16 | ~11 (photo ~11) | 2 | 9 + 49 | 664 | 3.95 / 2.75 |
| Temple St 08:30 | 20 (+10) | (state not recorded) | ~10 | 2 | 13 + 62 | 694 | 2.85 / 10.48 |
| Temple St 18:30 | 20 (+10) | 4 / 0 / 0 / 16 | ~11 | 3 | 15 + 72 | 650 | 2.48 / 16.64 |
| SBR at Maxwell 08:30 | 19 (+14) | (state not recorded) | 1-2 | 0 | 3 + 106 | 692 | 1.96 / 21.94 |
| SBR at Maxwell 12:30 | 33 (+14) | 20 / 10 / 3 / 0 | 1-2 | 0 | 4 + 108 | 660 | 2.02 / 27.53 |
| SBR at Maxwell 18:30 | 31 (+14) | 19 / 9 / 3 / 0 | 1-2 | 0 | 1 + 101 | 651 | 1.93 / 35.7 |
| SBR looking north 12:30 | 32 (+6) | 15 / 2 / 0 / 15 | ~8 | 6 | 13 + 85 | 661 | 1.7 / 12.26 |
| New Bridge Rd 12:30 | 36 (+7) | 12 / 16 / 0 / 8 | 1-2 | 0 | 6 + 106 | 664 | 3.01 / 7.01 |
| District bus 12:30 | 22 (+16) | 8 / 10 / 0 / 4 | ~6 | 2 | 9 + 36 | 667 | 2.52 / 2.61 |
| SBR at Maxwell 20:15 | 13 | 11 / 2 / 0 / 0 | 2-3 | 0 | 2 + 77 | 519 | 1.69 / 11.28 |
| Eu Tong Sen St 20:15 | 9 | 6 / 0 / 0 / 3 | 2-3 (photo ~25) | 1 | 2 + 90 | 520 | 2.45 / 18.47 |

"In district" now includes the ~400 vehicles parked in the URA lots (the previous run's 300-350 did not).
Page timings are SwiftShader with every core busy (upper bounds, not a laptop GPU frame); the draw times vary
with what else the software rasteriser is doing and are not comparable between rows. Hero traffic's draw calls:
one per far-body style in view (up to ~8), one for the lamps, one for the night light pools (new), and the
level-0 and bus models' own meshes. The simulation costs 2.1-2.6 ms per step in node at the peaks for
~460-600 moving and ~400 parked vehicles (was 1.5-1.7 ms for 430-520 moving).

## Memory and draw calls (`tools/perf/memprof.mjs`, Chrome, SwiftShader, idle sample after load, 2026-12-09, this run's build)

GPU is the profiler's estimate (textures + geometry + instance buffers + render targets); page is the JS
heap in use; the OS footprint is not readable here. Draw calls are one whole frame (every pass).

| Tier | Hero traffic | GPU est. MB | JS heap MB | Sum MB | Draw calls | Tier budget | Previous run |
|---|---|---|---|---|---|---|---|
| low | on | 1,941 (textures 1,418, geometry 431, instances 8, targets 85) | 700 | 2,641 | 737 | 1,200 | 2,672 MB, 773 calls |
| medium | on | not measured: Runtime.evaluate timed out on SwiftShader (twice now, both runs) | | | | 2,500 | not measured |
| high | on | not measured: Runtime.evaluate timed out on SwiftShader (the street was not fully built at the sample) | | | | 4,000 | 3,255 MB |

The ~400 parked vehicles the sim now keeps in the URA lots are drawn through the existing far-body buckets
(instance matrices only; caps raised to 320 cars / 120 taxis / 60 lorries per style: about 40 kB); the light
pools are one 240-instance mesh and a 32 kB texture; helmets share two geometries and five materials. Hero
traffic's own share is within the run-to-run noise of the low-tier sample (2,641 against 2,672 MB). The whole
game remains over the low and medium budgets with or without hero traffic (the `am-smooth` row).
