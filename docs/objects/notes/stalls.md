# Pagoda St market stalls: a street of different kiosks (third pass on object 6)

Ledger row 1 ("Pagoda St market stalls and kiosks", 1/10, worst in the ledger). The second pass built
one hero kiosk (`notes/kiosk.md`). This pass makes a whole street of them, each different, puts them in
the game behind `?heroObjects=1` (`notes/wiring.md`), and measures the street against the budgets.

## Reference photographs (look-only, `refs-lookonly`)

| File | Date | Licence, author | Used for |
| --- | --- | --- | --- |
| `set7/street/Pagoda_Street,_Singapore,_2025_(01).jpg` | 2025-02-24 11:23 | CC BY-SA 4.0, Bahnfrend | the row from the aisle: kiosks on the left with decks, racks out front, fascias in one strong colour with a white heavy-sans name and a line of goods; unit plates; floodlights |
| `set7/street/Pagoda_Street,_Singapore,_2025_(02).jpg` (= `lamp_post/lamp_post_2.jpg`) | 2025-02-24 11:46 | CC BY-SA 4.0, Bahnfrend | fan kiosk; **two shut kiosks wrapped in dark tarps at 11:46 on a Monday**; tarp hanging at a corner post; cardboard by the posts |
| `set7/street/Pagoda_Street,_Singapore,_2025_(03).jpg` | 2025-02-24 11:47 | CC BY-SA 4.0, Bahnfrend | the Trengganu St end (no kiosks there) |
| `lamp_post/lamp_post_1.jpg` | 2025-02-24 | CC BY-SA 4.0, Bahnfrend | gift kiosk, unit plate, cartons, trolley-height clutter |
| `lamp_post/lamp_post_4.jpg` (Pagoda Street entrance, Chinatown MRT, 2025 (01)) | 2025-02-24 | CC BY-SA 4.0, Bahnfrend | the only barrel-lantern strings in the set (left shophouse), cartons stacked on the paving |
| `set3/kiosk_goods/kiosk_goods_03.jpg`, `_04.jpg` | 2026-07-03 | CC BY 4.0, Wiki Asmah | stock and the row in 2026 |

All three street photographs are 26 days after Chinese New Year 2025 (29 January), inside the game's
New Year window (`seasonFor()`: 20 days before to 28 after). The photo-matched game frames are therefore
taken with `?season=cny&fair=0`; nothing seasonal is added on ordinary days.

## What was built

- **Kiosk variants** (`KIOSK_VARIANTS`, `useVariant()` in `objects/kiosk.ts`): six open variants and
  one shut one. Each open variant moves, drops or keeps the five stands out front (tote grid, tiered
  snack rack, plush table, card spinner, charm rack: no two variants have the same set in the same
  places), re-deals every design of the stock by a different step per family (cards, magnets, snacks,
  boxes, plush, totes, T-shirts, fans, charms) and re-rolls which hooks are thin or empty; half carry
  paper lanterns along the front beam. The fittings and the far-level panels follow the stands. Variant
  0 is the second-pass kiosk unchanged. The shut variant has every stand taken in.
- **Dressing kits** (`objects/stallDressing.ts`, 8 kits): cartons of stock stacked behind the counter
  (some with flaps open), cartons on the apron, the night tarp rolled and roped along the front beam or
  left hanging in folds at a corner post, a folding hand trolley parked by a front post, a plastic stool,
  a crate, an umbrella or a broom against a post, the stall-holder's flask, kopi cup and phone on the
  counter, a backpack on a hook. Kit 7 is the shut kiosk: tarp drawn across the front and both sides,
  tied at the posts, a carton left outside. Painted at run time into one 1024 canvas atlas (kraft board
  with corrugation, tape, printed marks and labels; woven tarps in four colours with hems and dirt;
  plastics, steel, rope, flask, umbrella cloth).
- **Fascias** (`objects/kioskFascia.ts`): ten invented shop names in the forms of the photographs (one
  ground colour, heavy sans name with a printed drop shadow, a line of goods, a Chinese name in a box,
  corner scrolls, sun fade, runs from the roof edge, dust), one 2048 x 1024 canvas; the baked "Nanyang
  Gift House" is the eleventh. No real shop name, logo or mascot.
- **The street** (`greenery.ts` `addHeroKiosks()`): the old placement walk, bay 4.5 m, 66 kiosks.
  Along each side a kiosk never shares its variant, kit or name with its neighbour. About one in twelve
  is shut (5 of 66). Counts in the build: variants 8 / 12 / 13 / 10 / 9 / 9 + 5 shut; kits
  8 / 8 / 6 / 7 / 15 / 6 / 11 / 5; names 4-9 each.
- Every set goes through `addInstancedLods` with 6 m cells: only kiosks within 12 m (7 m on the low
  tier) are at LOD 0. The low tier uses three variants instead of six.

## Numbers

Per kiosk (workshop, `tools/workshop/objects/kioskRow.json`, `out/workshop/kioskRow/stats.json`):

| | LOD 0 | LOD 1 | LOD 2 |
| --- | --- | --- | --- |
| kiosk + dressing, triangles | 137,470 - 158,097 (shut 84,890) | 1,538 - 2,672 | 576 - 1,012 |
| switch distance | < 12 m (low: 7 m) | 12 - 45 m | > 45 m |
| samplers per material | 4 (kiosk sets), 1 (dressing, fascia) | 3 / 1 | 1 |

Street of 66 (from the counts above): far level always drawn about 66 x 800 = 53,000 triangles; at a
point in the middle of the row 4 to 8 kiosks inside 12 m = 0.6 to 1.2 million triangles at LOD 0.

Memory added by the street, computed: geometry LOD 0 for six variants 39 MB (each variant 6.0 - 6.9 MB
of vertex data; the same again on the GPU once drawn), shut variant 3.6 MB, LOD 1 / 2 and kits < 2 MB;
textures: kiosk sets 53 MB (unchanged), fascia canvas 2048 x 1024 = 11.2 MB, dressing canvas 5.6 MB.
Total for the stalls about 110 MB on medium and high, about 75 MB on low (three variants). Measured
whole-game memory and frame times per tier, switch on and off: see the sheet and the table below.

Measured 2026-12-09 with `tools/perf/memprof.mjs` (`WAIT_WORLD=1`, `VIEW=[36,277,-20,1.7]` = the ledger's stalls frame, `FRAMES=30`, `ZB_QUERY=heroObjects=0|1`), Chromium on SwiftShader, 1280 x 800, tier pinned, nothing else rendering. In-page estimate = textures on the GPU + textures' page copies + geometry twice (page arrays and GPU) + render targets, as the profiler reports them. "On" is the final build (object textures release their page copy after upload).

| Tier (budget) | Switch | Textures GPU MB | Texture page copies MB | Geometry MB | Estimate MB | Change | Draw calls | Triangles | Frame p50 / p95 ms (SwiftShader) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| low (1.2 GB) | off | 1,492 | 1,052 | 368 | 3,364 |  | 327 | 2,163,862 | 2617 / 3583 |
| low (1.2 GB) | on | 1,649 | 1,030 | 393 | 3,549 | +185 (15% of budget) | 429 | 2,318,817 | 2750 / 2966 |
| medium (2.5 GB) | off | 1,894 | 1,216 | 402 | 4,023 |  | 587 | 4,077,328 | 3283 / 3900 |
| medium (2.5 GB) | on | 2,074 | 1,181 | 440 | 4,246 | +223 (9% of budget) | 705 | 4,610,252 | 3650 / 3750 |
| high (4.0 GB) | off | 1,972 | 1,295 | 406 | 4,284 |  | 425 | 2,616,302 | 4116 / 5533 |
| high (4.0 GB) | on | 2,163 | 1,259 | 445 | 4,517 | +233 (6% of budget) | 548 | 3,103,720 | 4466 / 4733 |

What this says, plainly: the switch adds 0.19 GB (low) to 0.23 GB (high) to the in-page estimate, of which the kiosk street is about 0.11 GB (65 MB of textures shared by every kiosk, about 45 MB of LOD 0 geometry held twice) and the rest is the A-frames, bollards and bus-stop faces. Releasing the object textures' page copies after upload saved about 0.1 GB on every tier, including the lamps and bins wired earlier. **The game is over every budget with the switch off** (3.4 / 4.0 / 4.3 GB against 1.2 / 2.5 / 4.0 by this estimate, which counts page copies and geometry twice), so the street cannot be said to be inside the budgets; it costs 15%, 9% and 6% of them. Frame times are SwiftShader (CPU rasterising, 7-12 frames in 30 s) and only compare the two builds on this machine: +5% low, +11% medium, +9% high at this view. Draw calls and triangles move with the people and cars in view as well as with the switch. Not measured on a GPU, on WebKit or on a phone; the profiler's process RSS reading returned nothing on this machine.
Raw results: `out/perf/mem_<tier>_hero<0|1|1r>.json` (not committed). Sheet specs: `tools/workshop/sheets/*.json` (`SHEET_ROOT=. ZB_REFS=<refs checkout> python3 tools/workshop/gamesheet.py tools/workshop/sheets/stalls_street.json docs/objects/sheets/stalls_street.jpg`).

## Still differs (worst first)

1. **No people at the stalls.** No stall-holder behind any counter and no shoppers stopping; the
   photographs show one or two at most kiosks. Crowd density is unowned (ledger row 9).
2. **Same box six times.** Frame, walls, deck, back-wall boards, counter and lighting are the same on
   every kiosk; real kiosks differ in wall colour, shelving system, depth of the deck and how far stock
   spills onto the paving. Only the stands, stock, names and dressing vary.
3. **Stock artwork drawn by code** (unchanged from the second pass): flatter than real souvenir print;
   at 2 m it reads as illustration.
4. **Dressing is simple geometry** (cartons are boxes with a printed texture, tarps a folded sheet, the
   trolley tubes and two wheels): fine at 3 m and beyond, plain at arm's length; no tape edges, no
   crushed corners, no rope knots.
5. **No tinsel garlands on the kiosk fronts** although photos 01 and 02 show them (New Year): not built.
6. **Fascia canvases** are drawn at run time in the system fonts (DejaVu / WenQuanYi on the build
   machine), so the lettering is not the heavy sans of the real prints on every machine.
7. **Unit plate PSSF-64 on every kiosk**; real plates are numbered.
8. The far panels (LOD 1, 12 - 45 m) are painted from the v0 layout for every variant, so a variant's
   stock changes design when it crosses 12 m.
9. Not seen on a GPU; frame times here are SwiftShader (CPU rasterising) and only compare builds.
