# Chinatown Food Street (Smith St): hero run notes

Branch `am-foodstreet` (cut from `am-hyperaudit`, with `am-maxwell` and `am-objects` merged in so their
builders can be reused). Switch: `?heroFoodStreet=1` or `localStorage['zb.heroFoodStreet'] = '1'`,
default **off**; the default street is untouched. Builder: `src/game/foodStreetHero.ts`; textures:
`tools/workshop/bake/recipes/fstreet.ts` (`node tools/workshop/bake.mjs fstreet`); sheets:
`tools/audit/foodstreet_sheet.py`.

## Read this first: what this builder shows is a dated state, not today's street

The Chinatown Food Street **closed for good on 22 October 2021** (Mothership 2021-10, Time Out
Singapore 2021-10-27, Seth Lui 2021-10). It had reopened under the glass canopy on 22 February 2014
with 24 hawker stalls (NLB Infopedia: "more than 20"; Mothership and Street Directory: 24) after a
closure from 1 May 2013. The tenancy of the row was re-tendered (URA 2023-11-30) and awarded to the
Chinatown Business Association in 2024; its February 2025 plan is shophouse F&B and lifestyle
tenants, not a return of the stall-and-table street. No 2025 or 2026 report of the stalls coming
back was found (searched 2026-12-09).

So the 2009 to 2018 photographs this brief names are evidence of the street **before** October 2021
only. The default game street (streetscape.ts section 9, from the 2026-02-17 Commons photos) is open
paving under the canopy, which is what the newest references show; the ledger's "almost empty" is
partly the street being right for 2026. Under the playbook's rules (the newest reference wins; nothing
exaggerated) the trading Food Street can only be a **dated state**. It is built here as such, behind
the switch, and is not proposed as the default. **Owner decision needed:** show it only in a dated or
"memories" mode, or not at all; or, if the owner has newer evidence (own photos of 2025-26 trade under
the canopy), say so and the layout will be checked against it.

Open conflict in our own docs: `docs/accuracy/AUDIT.md` (am-accuracy) says the 2026-02-17 photos show
"red table and bench sets, fans" under the canopy; the later commit 72efa94 says the same photos show
the street clear. This cloud cannot open Commons to settle it. Worth a look by someone who can.

## Measurements (value, photo, method, confidence)

Photos: set7/street `Smith_Street,_Singapore,_2018_(01)` to `(05)` (2018-10-05 10:22 to 10:26, CC BY-SA
4.0), `Smith_Street,_Singapore,_2014.JPG` (2014-07-25 18:05, evening trade), `Smith_Street,_Chinatown_–
_Singapore_(3180946019).jpg` (2009-01-03 20:17, night trade under the older tent roof: used for
density and seating behaviour only, not for the structure). Look-only.

| What | Value used | Photo and method | Confidence |
|---|---|---|---|
| Chair seat height (scale) | 0.45 m | standard stacking chair; used to scale the rest | M |
| Dark grey armchair | 0.44 x 0.42 seat, raked back with 4 horizontal slots, arms | 01, 02, 03, 05 | H (type), M (sizes) |
| Red side chair | slat back (5 vertical slats), no arms | 00 (left), 01 (front) | H (type) |
| Long table | 1.5 x 0.8 x 0.75 m, 7 slats, dark steel frame, butted in threes | 01, 02, 05: two chairs a side per table | M (+-0.15 m) |
| Round table | 0.9 m diameter, 8 slats, four legs | 03 (right), 00 (left) | M |
| Cart body | 2.4 x 1.0 m, counter 1.02 m, hood 2.45 m | 02, 03: against the walking women (about 1.6 m) | M (+-0.2 m) |
| Cart wheel | 0.34 m radius, spoked, one at each end | 02, 04 | M |
| Cart pitch | 2.95 m (0.55 m gaps) | 03 (row of carts, small gaps) | M |
| Number of carts | 24 | press counts of hawker stalls (above); where the run starts along the street: not known (L) | H (count), L (extent) |
| Aisle, cart front to column line | about 2.9 m | 03 | M |
| Carts shut by day | 1 in 4, teal tarp | 03 at 10:24 shows several shut; noon unknown | M |
| Hoods | red canvas awning (02) or corrugated galvanised hood (03) | 02, 03 | H (types), L (mix) |
| Ceiling fan | 5 black blades, 1.5 m radius, one by each column head under the soffit | 00, 01 against the 1.0 m column | M |
| Down-lights | 4 under each soffit | inference: no photo shows the fittings | **L (to check)** |
| Street surface | dark grey, smooth, with yellow lines | 01, 03, 05 | H (colour), M (line position) |
| Stall names | invented, of the trades seen (BBQ seafood, satay, noodles, juice, desserts) | no real stall or brand named | n/a |

Not built (outside this brief or still to do): diners and cooks (crowd system: every chair is a seat in
`foodStreetSeats`), food on plates (`am-herofood`), the drinks kiosk with its tiled hood and stanchions
(05), the cream service blocks with their spot coolers (01, 04, 05; "internal spot cooling system"
in Street Directory), steam, menus on the shopfronts, the yellow box markings, the seasonal lanterns
(the October 2018 photos show Mid-Autumn spans at the far ends; seasonal decor belongs to
`streetLanterns.ts` and its dates).

## Numbers (2026-12-09, headless Chromium on SwiftShader, 1280x800, no 3D tiles)

| | low | medium | high |
|---|---|---|---|
| Draw calls added by the street (renderer.render on/off, same frame and camera) | +26 to +28 | +32 to +35 | +21 to +35 |
| Whole frame at the Smith St cameras, all of the city | 531 to 533 | 578 to 912 | 615 to 1300 |
| Triangles added (shadow passes included) | 0.26 M | 0.36 to 0.39 M | 0.36 to 0.39 M |
| Textures of this element | 24.1 MB | 41.8 MB | 41.8 MB |
| Geometry / instance buffers | 3.7 / 0.1 MB | same | same |
| Budget share in the brief | 40 MB | 100 MB, +25 draw calls | 160 MB |

- **Over budget:** draw calls on medium (+32 to +35 against +25). The meshes are split per 24 m cell
  for culling and levels of detail; merging the two chair kinds and the two cart kinds, or one far mesh
  for all furniture, are the next cuts.
- **The whole frame is over 400 draw calls** at every Smith St camera on medium and high, but that is
  the city around the street (shophouses, rooms, signs, people); this element adds under 40.
- **Whole-game memory was not measured:** `tools/perf/memprof.mjs` stops at its opening-card step
  (the page navigates) with the switch on and off alike in this cloud; it also needs `--no-sandbox` as
  root. The element's own share (above) is inside the brief's share on every tier. Page copies of the
  two canvas textures are released after upload (`gpuMemory.releaseAfterUpload`).
- Triangles per object, LOD 0/1/2: chair 1836/204/120, long table 1944/216/84, round table
  1704/264/96, cart 17200/4952/404 (awning) and 17672/5220/378 (hood), tarp 384/32/8, fan 1520/1220/680.
  Switch distances: chairs 5 / 28 m, tables 7 / 35 m, carts 9 / 45 m, fans 12 / 60 m; low never shows
  LOD 0.
- Counts: 137.8 m under the canopy, 24 carts (9 shut by day), 64 long and 49 round tables, 396 chairs
  = 396 seat slots, 8 fans, 32 down-lights.

Sheets: `foodstreet_day.jpg`, `foodstreet_night.jpg` (configs `sheet_day.json`, `sheet_night.json`;
raw numbers `numbers.json`). Scores on the sheets are the builder's own: day 3/10 (gap 7), night 2/10
(gap 8). The views used (for `tools/audit/capture.mjs`):

```json
{"n":"fs_ref03","x":-2.18,"z":120.92,"hdg":-60.2,"pitch":1,"h":1.6,"fov":50},
{"n":"fs_ref02","x":-3.73,"z":123.61,"hdg":-60.2,"pitch":-3,"h":1.5,"fov":55},
{"n":"fs_ref01","x":49.58,"z":151.27,"hdg":119.8,"pitch":1,"h":1.6,"fov":50},
{"n":"fs_ref03_night","x":-2.18,"z":120.92,"hdg":-60.2,"pitch":1,"h":1.6,"fov":50,"night":true}
```

The ledger's own audit views for this row (`hero_foodstreet_*`, x 7.5, z 124) stand where the carts
stood (the cart side, 4.3 m off the centre line), so with the switch on they look out from inside a
cart; use the views above instead.

## References still missing

- A night photo of 2014-2021 under the glass canopy at the same framing (the set has 2009, before the
  canopy, and 2014 at 18:05 in daylight).
- A stall cart close-up, the canopy fittings (fan, lights, spot coolers), the drinks kiosk.
- Any 2025-26 photo, if trade has returned under the canopy (owner).

## Gates run

`npx tsc --noEmit -p .`, `npm run build`, `npm run validate:lexicon`, `npm run test:quiz-gate` and
`npm run gate:boot` pass (boot runs the default game, switch off). No page or shader errors in any
capture log, switch on or off, on any tier. Not run: the other browser gates (first ten minutes,
missions, vehicles, bus ride), a WebKit run, frame times (no GPU here), CPU-throttled low tier.
