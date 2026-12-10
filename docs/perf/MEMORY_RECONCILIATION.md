# Memory reconciliation

Where every megabyte of the game goes, per quality tier and per browser engine, how each figure was
measured, and what is still unexplained. Budgets: low 1.2 GB, medium 2.5 GB, high 4 GB
(`docs/perf/BUDGETS.md`).

Measured 2026-12-09 on the combined build (b02b33b), before any of the cuts listed at the end.
Apple M5 Max, 36 GB, macOS; headless Chrome (ANGLE on Metal) and Playwright WebKit; 1280 x 720 at
device scale 1; the Pagoda St hero view (`-60, 222`, heading 120, eye 2.5 m); no Google tiles;
quality frozen at the tier; 20 s settle after the view is pinned. Ordinary (non-exclusive) runs on a
shared machine: memory figures do not depend on load, but garbage-collection timing does.

## Which number the budget is judged on

**The budget is judged on the free-running `phys_footprint` of the page's process plus the browser's
GPU process, at rest in the hero view, in both Chrome and WebKit. Each engine has to fit.** That is
what the player's machine experiences: it is the figure macOS memory pressure acts on, it includes
GPU allocations, and it includes the browser's own floor, which the player pays too.

Two more figures are reported beside it, because the free-running one moves by +-0.5 GB with
collector timing between identical runs:

- **After a forced collection** (CDP `HeapProfiler.collectGarbage` in Chrome, `page.requestGC()` in
  WebKit). This is what the game actually holds. Cuts are proven on this figure and on the in-page
  counts, which are repeatable.
- **Collector slack** = free-running minus after-collection. Both JS engines size their heaps by the
  machine's RAM, so on this 36 GB machine the slack (0.2 to 1.4 GB) overstates what an 8 GB laptop
  would carry. It has not been measured on a small machine. Cutting live page memory cuts the slack
  with it (WebKit lets the heap reach about twice its live size before a full collection).

The earlier "7.3 / 9.1 / 8.9 GB" figures were WebKit, free-running (`tools/perf/memprof.mjs`
defaults to WebKit). Chrome on the same build and view is lower.

## Totals (page + GPU process, MB)

| Engine | Tier | Free-running (budget figure) | After forced collection | Budget | Over by |
|---|---|---|---|---|---|
| Chrome | low | 2500 + 3959 = **6459** | 1443 + 3770 = 5213 | 1229 | 5230 |
| Chrome | medium | 2080 + 4641 = **6721** | 1880 + 4503 = 6383 | 2560 | 4161 |
| Chrome | high | 2287 + 4926 = **7213** | 2001 + 4841 = 6842 | 4096 | 3117 |
| WebKit | low | 3372 + 3996 = **7368** | 2598 + 3956 = 6554 | 1229 | 6139 |
| WebKit | medium | 4363 + 4582 = **8945** | 3103 + 4482 = 7585 | 2560 | 6385 |
| WebKit | high | 5008 + 5329 = **10337** | 3622 + 5134 = 8756 | 4096 | 6241 |

### The browsers' own floor

Measured the same way (same script, same footprint tool), nothing of ours loaded.

| | Chrome page | Chrome GPU | Chrome total | WebKit page | WebKit GPU | WebKit total |
|---|---|---|---|---|---|---|
| Empty page (`about:blank`) | 29 | 44 | 73 | 13 | 17 | 30 |
| One 1280 x 720 WebGL2 canvas, cleared every frame | 29 | 231 | 260 | 14 | 179 | 193 |
| Trivial three.js scene (one lit cube) | 30 | 230 | 260 | 31 | 180 | 211 |

A WebGL canvas that is being presented costs about 150 MB in either engine's GPU process before
anything is drawn ("Owned physical footprint (unmapped) (graphics)": the swap chain and Metal's
own pools). It goes when the page stops rendering (Chrome 230 -> 74 MB, WebKit 185 -> 39 MB).
So about 0.2 to 0.26 GB of every figure on this page is the browser, not the game.

## No double counting

Checked with a synthetic page (a trivial three.js scene plus exactly 256 MB of one resource class
at a time): in both engines 256 MB of textures (with or without mip chains), of vertex buffers, or
of render targets adds 256 MB of "IOAccelerator (graphics)" to the GPU process and nothing anywhere
else. A texture is not also counted in the page once its page copy is released. The in-page
estimate of mip chains (x 4/3) is right: disposing every texture in the running game frees slightly
more than the estimate (driver bookkeeping), never less.

What does cost twice: anything the page keeps as well. A live 2D canvas or ImageBitmap costs its
full size in the GPU process (IOSurface) in both engines, plus its backing store in the page; a
vertex array the page keeps costs its size again in the page.

## GPU process, by category (MB, after forced collection)

| Category | Chrome low | Chrome medium | Chrome high | WebKit low | WebKit medium | WebKit high | How measured |
|---|---|---|---|---|---|---|---|
| Textures | 1509 | 1948 | 1874 | 1935 | 2086 | 2291 | ladder: dispose every texture in the running game (in-page estimate 1448 / 1782-1824 / 1908-1924) |
| Geometry | 528 | 617 | 917 | 528 | 618 | 917 | in-page: bytes of every attribute and index uploaded. Disposing geometries frees only 80-100; the rest leaves with the GL context in Chrome (ctx step: 901 medium, 888 high) and stays in WebKit's GPU process until it exits |
| Render targets and drawing buffers | ~80 | ~110 | 301 | 56 | 100 | 196 | ladder: dispose targets (in-page estimate 77 / 102 / 198; Chrome adds its own back buffers) |
| Shader programs (about 555) | ~205 | 207 | 204 | 230 | 228 | 235 | ladder: dispose every material. 0.4 MB a program in the GPU process (synthetic page agrees) |
| 2D canvases and ImageBitmaps the page still holds | 334 | 365 | 364 | 697 | 796 | 932 | footprint: IOSurface (Chrome); IOSurface + CoreAnimation (WebKit). In-page: 404-449 live canvases 305-336 MB, 32 / 64 / 124 bitmaps 68 / 103 / 174 MB |
| Working set while frames are drawn | 519 | 695 | 653 | 221 | 221 | 227 | ladder: stop the frame loop, change nothing else |
| Browser floor (presented WebGL canvas) | 231 | 231 | 231 | 179 | 179 | 179 | bare canvas page |
| Remainder | ~380 | ~330 | ~300 | ~110 | ~250 | ~160 | total minus the rows above |
| **GPU process total** | 3770 | 4503 | 4841 | 3956 | 4482 | 5134 | |

Chrome low's ladder was cut short after the texture step: its target and program rows are taken
from the in-page counts and the other tiers' unit costs (marked ~).

## Page process, by category (MB, after forced collection)

Chrome (memory-infra dump of the renderer; the categories sum to the footprint within 4%):

| Category | low | medium | high | Note |
|---|---|---|---|---|
| ArrayBuffers (`partition_alloc`) | 648 | 779 | 1133 | of which vertex and index arrays still held after upload 431 / 513 / 813 (only the shophouse layer is released today: 90-97 MB); the rest is data textures, builder arrays, three's caches |
| 2D canvas backing stores (`malloc` / `canvas`) | 305 | 335 | 335 | the same canvases that cost IOSurface in the GPU process |
| Other malloc | 42 | 75 | 144 | |
| V8 heap | 266 | 318 | 270 | |
| Blink heap | ~80 | 83 | ~80 | |
| GPU command and transfer buffers | 98 | 100 | 100 | |
| **Page total** | 1443 | 1880 | 2001 | |
| Collector slack on top (free-running) | +1057 | +200 | +286 | varies run to run |

`webgl` (405 / 487 / 569 MB) also appears in the renderer's dump: it is Blink's estimate of the
context's GPU memory, not memory in the page, and is not part of the footprint.

WebKit (footprint categories of the WebContent process):

| Category | low | medium | high | Note |
|---|---|---|---|---|
| "WebAssembly Memory" | 872 | 882 | 1152 | misnamed by the tool: it is JavaScriptCore's cage for typed-array storage, the same ArrayBuffers as Chrome's row (no WebAssembly memory of note is in use: meshopt only) |
| "WebKit Malloc" | 1103 | 1581 | 1830 | JS heap, DOM, and the car-bake workers |
| of which the four car-bake workers | 328 | 340 | 369 | ladder: terminate them. Never ended by the game. About 0 in Chrome |
| "CG Raster Data" | 253 | 253 | 251 | 2D canvas backing stores |
| "Untagged (graphics)" | 270 | 282 | 280 | not attributed; present from the first sample, does not move with any ladder step |
| JIT code | 50 | 52 | 53 | |
| **Page total** | 2598 | 3103 | 3622 | |
| Collector slack on top (free-running) | +774 | +1260 | +1386 | grows about 18 MB/s at rest until the next full collection |

## GPU textures by owner (MB, in-page estimate; the two engines agree)

| Owner | low | medium | high |
|---|---|---|---|
| People | 97 | 206-248 | 296 |
| Shophouses | 198 | 198 | 198 |
| Maxwell hall | 127 | 143 | 143 |
| Unnamed `Group` | 136 | 136 | 136 |
| Civic landmarks | 103 | 135 | 135 |
| Buddha Tooth Relic Temple | 103 | 87 | 87 |
| Other landmarks | 45 | 93 | 93 |
| Interiors | 88 | 88 | 88 |
| People's Park Complex | 72 | 72 | 72 |
| Keong Saik wedge | below 28 | 60 | 60 |
| Skyline massing | 54 | 54 | 54 |
| Plain buildings | 49 | 49 | 49 |
| Parked coaches | 43 | 43 | 43 |
| Shop rooms | below 28 | 37 | 84 |
| Everything else | about 310 | about 380 | about 390 |
| **Total** | 1448 | 1782-1824 | 1908-1924 |

Geometry by owner (page arrays held): shop rooms 29 / 78 / 374, shophouses 56 / 84 / 84, Pagoda St
stalls 67, Buddha Tooth Relic Temple 49-50, landmarks 27, Maxwell hall 24, shrub belt 22.

## What is still unexplained

| Item | Size | What is known |
|---|---|---|
| GPU working set while frames are drawn | Chrome 0.52-0.70 GB, WebKit 0.22 GB | It is "Owned physical footprint (unmapped)" and goes the moment the frame loop stops. About 0.15 GB of it is the presented canvas itself (the floor row already counts that once). It is NOT uploads (texSubImage2D traffic is 28 KB a render call) and NOT the number of draw calls (4,000 extra draws a frame on the synthetic page add nothing to the GPU process). Not yet tested: the post-processing chain, the shadow pass, and the per-frame world-AO and GI updates |
| Working set, narrowed (Chrome medium, after the cuts above; "Owned physical footprint (unmapped)" of the GPU process, 515-560 MB while drawing) | | Unchanged by: skipping the shadow pass (518), drawing the scene straight to the canvas without the post chain (544), stopping every 2D canvas draw (554), hiding every other mesh (552). Hiding the whole scene while the post chain still runs: 264. Stopping frames: 3. So about 0.29 GB goes with drawing scene meshes at all but not in proportion to how many are drawn (a pool sized by the peak, kept while frames continue), and about 0.26 GB is there even for an empty scene through the post chain (the presented canvas's ~0.15 GB is part of it). Neither is held by the page: it is the browser's own per-frame pools (ANGLE on Metal). Not cut |
| Shader programs | 572 programs, ~0.23 GB | 326 are three's own variants of plain materials (172, plus 154 with the sight-fade patch). Materials whose shader bakes constants into its source and so has its own program per value: facade kit 30, civic grime 22, bus fill 16, others under 10. Turning those constants into uniforms would save about 60 programs, ~25 MB: not done |
| Compressed texture copies still in the page | Chrome high 117 MB | People's body maps 36-60 MB (kept on purpose: the close-up swap falls back to them); 45 MB files with one texture drawn and a sibling with its own sampling not drawn yet; 11 MB files with no texture drawn yet (the hawker dishes atlas 5.4 MB). Releasing the last two needs a trigger when the undrawn texture is first bound; not done |
| GPU process remainder | 0.1-0.4 GB | Partly allocator retention: after the context is lost and the page has gone, Chrome's GPU process still holds about 0.22 GB over an empty page's |
| WebKit page, over Chrome's for the same content | about 1.2-1.6 GB after collection | Accounted: the workers (0.33-0.37). Measured but not attributed: "Untagged (graphics)" 0.27-0.28. The rest is "WebKit Malloc" being 0.7-1.0 GB larger than Chrome's V8 + Blink + malloc for the same objects. In one run, leaving the page (after a collection) still left 0.93 GB in the WebContent process against 0.013 GB for an empty page: memory WebKit had freed but not returned to the system. That retention, set by the peak during loading, is the likely bulk of it; it was seen once and not isolated further |
| Run-to-run spread | +-0.5 GB free-running, +-0.1 GB after collection | collector timing |

## How to repeat

The scripts are kept outside the repo with the session's working files (`memory/mp.mjs`, with
`inst.js`, `ladder.js`, `extra.js`, `synth.html`). `ENGINE=chrome|webkit MODE=game|blank|canvas|synth
TIER=...`. Game mode samples the footprint of this browser's page and GPU process by category,
free-running and after a forced collection, with `tools/perf/membreak.js` for the in-page counts.
`--ladder` stops the frame loop, then disposes workers, textures, geometry, targets, programs and the
context, sampling after each. `--dump` (Chrome) adds a memory-infra dump.

## Cuts made after this baseline

Each row: the same view, same script, before and after, MB after forced collection unless noted.

| Cut | Engine | low | medium | high | Proof |
|---|---|---|---|---|---|
| Car-bake workers end 4 s after their queue empties (restart on demand) | WebKit | not run (ladder: 328) | page 3103 -> 2617 (free-running 4363 -> 4000) | not run (ladder: 369) | workers alive 4 -> 0; same view unchanged |
| | Chrome | 0 | 0 | 0 | ladder: ending them frees nothing measurable |
| Vertex and index arrays dropped after upload everywhere nothing rewrites them; a reader gets them read back from the GPU (`gpuMemory.ts`). Page arrays held 521 -> 195 (medium), 820 -> 414 (high: the rest is shop rooms built but not yet drawn) | Chrome | not run | page 1880 -> 1240 (free-running 2080 -> 1429) | page 2001 -> 1668 (free-running 2287 -> 1792) | 0 read-backs at rest; gates boot, openA-D, jack_all, first10 pass |
| | WebKit | not run | page 2617 -> 2277 (free-running 4000 -> 2550), on top of the worker cut | not run | same |
| KTX2 compressed textures (merge of the texture branch; no canvas bake yet) | Chrome | total 4358 after (page 1039 + GPU 3319) | GPU 4427 -> 3916; page 1240 -> 1425 (compressed copies and transcoder heaps still held at 35 s); total 5667 -> 5341 | not run | gates pass; same view |
| | WebKit | not run | GPU 4428 -> 3756; page 2277 -> 2835 (transcoder workers); total 6705 -> 6591 | not run | same |
| Vehicle liveries, coach atlas, bus interior atlases released after upload; two static buildings no longer treated as dynamic; idle KTX2 transcoder workers end | Chrome | not run | measured together with the next row | measured together with the next row | gates boot, openA-D, jack_all, first10, bus_ride pass |
| Shop rooms: 16-bit normals and colours; rooms past the main range + 16 m keep only their flat layer (rebuilt within + 9 m) | Chrome | not run | not run | shop-room vertex arrays 268 -> 23 MB; page 1759 -> 1413, total 5741 -> 5408 (both rows). Close to a shop (`-53.9, 214.8`): page 2126 -> 1507 | close-up: mean pixel difference 0.99/255, none above 24 (`?roomsplain=1` before) |
| Room normals padded to four 16-bit values, colours back to floats (a 6-byte stride is copied to an aligned buffer by ANGLE on Metal) | Chrome | not run | not run | shop close-up total 5426 -> 5383 (noise) | mean pixel difference 1.0/255 |
| Canvas atlases baked to KTX2 (`npm run textures:bake`: shopfronts, shop signs, upper floors, details, blades) | both | see the totals below (measured together with every cut above) | | | same view; gates pass |
| Painted-once canvases: carriageway mask (36 MB) and room floors (36 MB) released after upload; one blob-shadow texture per opacity instead of 138 | Chrome | not run | not run | live canvases 397 -> 223 (170 -> 125 MB); GPU IOSurface 198 -> 150; total 5408 -> 5289 (page 1413 -> 1487 is collector noise: JS heap 618 -> 629) | same view, differences are people and traffic only; gates pass |
| Maxwell's inside (stalls, signs, menu boards, tables, stools, table food) built only within 170 m of the camera and freed outright beyond 230 m (`GameEngine.updateMaxwellInside`, `gpuMemory.freeSubtree`); the shell stays | Chrome | maxwellHall textures 113 -> 6 MB at the hero view | | | each free removes 860 geometries, ~286 materials, 195 textures; probe out and back twice (medium): GL geometries 1821 -> 2639 at the hall -> 1816 back, 2665 -> 1818 the second time; a rebuild takes 109-147 ms |
| Walk-in rooms freed beyond 170 m of the camera (built within 110), their atlas trimmed to the rows in use | Chrome | interiors textures 64 -> 0 MB at the hero view | | | gates openA-D, first10 pass |
| Low tier: canvas and image textures at most 1024 px on the GPU (`gpuMemory.capTextureSize`, through three's own resize at upload) | Chrome | GPU IOAccelerator 1489 -> 1086 with the two rows above; total 3854 -> 3537 | not affected | not affected | low still 1.5/255 off the old low |
| Painted-once canvases baked by content (`canvasBake.ts`): 985 canvases, captured on high and low; each released canvas texture becomes a compressed texture of its bake in place | Chrome | texture estimate 613 -> 229 MB; total 3537 -> 3377 | texture estimate ~1022 -> 402 MB | ~1044 -> 406 MB | same view: mean pixel difference 1.3-1.6/255 in every tier and engine (differences are people and traffic) |
| | WebKit | texture estimate 377 MB (265 MB of canvases still uncompressed: text laid out differently in WebKit gives another hash) | 540 MB | 551 MB | same |
| Minimap base: a 700 m window round the player (4.4 MB) instead of the whole town (18 MB), repainted after 140 m | both | ~-14 MB page, the same on the GPU | | | minimap identical in the stills |
| Medium tier: two close-up crowd bodies in 2048 px maps at once instead of three | both | | up to -51 MB with a crowd close by | | |

## Totals after the cuts (page + GPU process, MB)

Same view and script as the baseline at the top, on the build with every cut above and the canvas bake.

| Engine | Tier | Free-running (budget figure) | After forced collection | Baseline free-running / after collection | Budget | Still over by (free-running) |
|---|---|---|---|---|---|---|
| Chrome | low | 2257 + 3000 = **5257** | 1083 + 2891 = 3974 | 6459 / 5213 | 1229 | 4028 |
| Chrome | medium | 3129 + 3595 = **6724** | 1428 + 3519 = 4947 | 6721 / 6383 | 2560 | 4164 |
| Chrome | high | 1654 + 3800 = **5454** | 1503 + 3743 = 5246 | 7213 / 6842 | 4096 | 1358 |
| WebKit | low | 1801 + 2566 = **4367** | 1528 + 2552 = 4080 | 7368 / 6554 | 1229 | 3138 |
| WebKit | medium | 3376 + 3101 = **6477** | 2551 + 3107 = 5658 | 8945 / 7585 | 2560 | 3917 |
| WebKit | high | 3447 + 3460 = **6907** | 2149 + 3333 = 5482 | 10337 / 8756 | 4096 | 2811 |

After a collection every tier is 1.2 to 3.3 GB lower than the baseline. The free-running figure now
swings far more with collector timing than with any cut (Chrome medium's page is 1428 MB after a
collection and 3129 MB just before it), which is the case for judging cuts on the collected figure.

What is left, Chrome medium after a collection (in-page counts): textures 1022 MB on the GPU (people
about 0.25 GB of it, compressed everywhere it can be), geometry about 0.6 GB on the GPU with 160 MB of
arrays still in the page (people, knockable clutter, shop rooms near the camera), the browser's
per-frame pools about 0.55 GB, about 570 shader programs 0.23 GB, live canvases 105 MB (the minimap's
18 MB base among them), the browser floor 0.23 GB, and the JavaScript heap. Low is not within reach of
1.2 GB by releasing copies: the GPU side alone (2.9 GB) needs fewer and smaller things drawn on that tier.

## Totals after round 4 (page + GPU process, MB)

Same view, script and machine as above (Chrome on ANGLE Metal, Apple M5 Max: every Chrome figure on
this page is from the real GPU, not SwiftShader; WebKit draws through Metal itself). Build with every
row above, the content-keyed bake (985 canvases) and the named atlases.

| Engine | Tier | Free-running | After forced collection | Previous (after collection) | Budget | Still over (after collection) |
|---|---|---|---|---|---|---|
| Chrome | low | 2042 + 2307 = **4349** | 1178 + 2190 = 3368 | 3974 | 1229 | 2139 |
| Chrome | medium | 1819 + 2840 = **4659** | 1516 + 2769 = 4285 | 4947 | 2560 | 1725 |
| Chrome | high | 2365 + 3038 = **5403** | 1632 + 2716 = 4348 | 5246 | 4096 | 252 |
| WebKit | low | 4019 + 2054 = **6073** | 1742 + 2014 = 3756 | 4080 | 1229 | 2527 |
| WebKit | medium | 4022 + 2448 = **6470** | 2253 + 2417 = 4670 | 5658 | 2560 | 2110 |
| WebKit | high | 3896 + 2997 = **6893** | 2524 + 2953 = 5477 | 5482 | 4096 | 1381 |

The GPU side fell in every tier (Chrome 2891 / 3519 / 3743 -> 2190 / 2769 / 2716; WebKit 2552 / 3107 /
3333 -> 2014 / 2417 / 2953). Textures are no longer the largest item: at low the GPU process is now
about 0.78 GB of buffers and textures (IOAccelerator), 0.47 GB of per-frame pools, 0.40 GB of driver
malloc (shader programs), 0.36 GB of unmapped graphics memory and 0.1 GB of canvases. The page
(1.2-2.5 GB after a collection) is now the bigger half of what is left in WebKit.

What is still over, and why:
- **Low (both engines)**: the GPU floor alone (browser 0.23 GB, per-frame pools ~0.45 GB, ~560
  programs ~0.4 GB with their driver state) is about 1.1 GB before any content. Getting under 1.2 GB
  needs a different low tier: fewer shader variants (one lit material family instead of ~560
  programs), no post chain, and world streaming by cell so the far town is not built at all. The
  page side (1.2-1.7 GB) needs the same: the town's builders run for the whole map today.
- **Medium**: the same floor plus ~0.6 GB of geometry on the GPU and 1.5-2.3 GB of page.
- **High (Chrome)**: 252 MB over after a collection; the 4096 px shadow map (128 MB) and ~0.9 GB of
  geometry are the next levers that do not lower what high shows.
- **WebKit page**: about 0.6-0.9 GB above Chrome's for the same content (see the unexplained table),
  and 150 MB of canvases that miss the bake because WebKit measures text differently.

## Round 5: streaming, steps and a leaner low tier

What changed, and how each was checked (stills from the same camera, base build fd06585 against this
one, every tier: mean difference 0.9-1.0 / 255, with under 0.1% of pixels off, all people and traffic).

- **World cells** (`src/game/worldCells.ts`). The town is still built once, but anything that only
  draws within a range (shophouse chunks with a draw distance, every THREE.LOD level except the last)
  is *parked* once it has been out of range for 4 s and 50 m beyond it: its vertex data is copied off
  the GPU in a background read (fence, no stall), kept in Cache Storage (disk in Chrome), and the GPU
  buffers are freed. It comes back from Cache Storage 30 m before it is needed, and is uploaded
  ahead of its first frame, so nothing is ever drawn missing or as a stand-in (the walk test counts
  "late" restores: 0). About 290 meshes, 103-115 MB of vertex buffers parked during a drive.
- **Builds spread across frames.** Maxwell's inside (freed past 140 m) is rebuilt as a generator, a
  few ms per frame: build (yields per stall, table row, merge), program compile in slices, upload of
  textures and buffers, then shown in one frame. Was 109-147 ms of build plus ~126 ms of first draw in
  one frame (275-325 ms frames); now 40-45 frames with the longest step 7.3 ms. Freeing it is stepped
  too. Shop rooms (`src/interiors`) are built as generators (yields per section), their atlases
  painted a few regions per frame, then uploaded before they show: longest step ~9 ms, was 42-49 ms.
- **Low tier.** The other time of day's ~220 programs and the high tier's post chain (SMAA, grade,
  output) are not compiled or allocated ahead: their variants are still collected at load, and only
  compiled when night is first asked for (night then arrives a second or so later, without a stall).
  Chrome low: 553 -> 336 programs, render targets 51 -> 27 MB.
- **Bake in both engines.** `BAKE_ENGINES=chrome,webkit` (default): WebKit lays text out slightly
  differently, so some canvases hash differently there; the bake now captures those too (1051 atlases,
  was 990).

### Totals after round 5 (page + GPU process, MB, after forced collection)

Base (fd06585) and this build measured back to back on the same machine and view, interleaved, so the
other agents' load hits both alike. Between two runs of the same build the page side alone moves by up
to ±150 MB, so where there are several pairs the mean is shown. WebKit's Cache Storage lives in its
Networking process in an automated (in-memory) session, so that process ("net") is listed too; in a
normal Safari profile it is on disk.

| Engine | Tier | Base | This build | Change | Pairs | Budget |
|---|---|---|---|---|---|---|
| Chrome | low | 3335 | 3105 | -230 | 3 | 1229 |
| Chrome | medium | 4307 | 4136 | -171 | 2 | 2560 |
| Chrome | high | 5096 | 4702 | -394 | 1 | 4096 |
| WebKit | low | 3806 (+13 net) | 3729 (+100 net) | -77 (-10 with net) | 1 | 1229 |
| WebKit | medium | 5071 (+16 net) | 4434 (+112 net) | -637 (-541 with net) | 1 | 2560 |
| WebKit | high | 5538 (+17 net) | 5281 (+83 net) | -257 (-191 with net) | 1 | 4096 |

Base totals here are higher than the round 4 table (same build): the machine was more loaded and the
browsers' own pools were larger. Compare within this table only.

Frames (Chrome medium, `probe_walk.js`: idle, drive to Maxwell and back at 14 m/s, idle; two A/B
pairs): the worst frame on the drive to Maxwell went from 283-325 ms to 44-57 ms; medians are the
same (10-16 ms of work a frame). What is left over 16 ms while driving is render submission, as in the
base. Not yet done: people (shared skeletons, texture sheets, impostors), car body bakes (~100 MB at
low), the first-use KTX hook (56 MB), and the high tier's shadow map (RGBA8 packed depth plus a depth
buffer, 128 MB at 4096 px).

## Round 6: shadow depth, car paint bakes, builder arrays, people page copies

- **Sun shadow map** (`GameEngine.ensureSunShadowMap`): a two-channel RG8 target with a 16-bit depth
  texture instead of three's RGBA8 plus 24-bit depth buffer. Packed depth keeps its top 16 bits in R and
  G, and over 5-280 m 16 bits give 4 mm steps (a twentieth of the 9.6 cm bias). Saves 64 MB at 4096 px
  (high) and 16 MB at 2048 px.
- **Car body paint** (`carBakePool.ts`, `carBody.bakeKeys`): the colour, ORM and emissive arrays each
  car style and livery bakes are keyed by their content, captured in bake mode (`tools/textures/bake.mjs`,
  'd' keys: UASTC level 3, no RDO, box mips) and shipped as KTX2. At run time the baked file replaces the
  raw RGBA DataTexture; if it is missing or fails, the raw bake is used as before. Was ~126 MB of RGBA
  plus mips on every tier.
- **Builder arrays released** after their meshes are built (shophouse buckets and shutter leaves, LTA
  furniture box batches, streetscape flat buckets and kerbs). Closures kept them alive: about 50 MB of
  JS heap at high (sampling heap profile).
- **People colour maps**: the KTX2 page copy of each crowd body's colour map is no longer kept for good.
  It goes once the map is on the GPU, and if a close-up (2048 px) map has to give way again, it is
  fetched from the file first. The close-up map stays on until the file data is back, so nothing lower
  or blank shows in between. Checked by cycling the close-ups up and down twice (`probe_hd.js`): the
  maps return at 512 px with their GL textures, and there were no errors. About 60 MB of page memory at
  high.

### Totals after round 6 (page + GPU process, MB, after forced collection)

Base 532492a, given the same complete canvas bake so that only code differs, against this build.
Interleaved runs; the order alternates per pair.

| Engine | Tier | Base | This build | Change | Pairs | Budget |
|---|---|---|---|---|---|---|
| Chrome | low | 3179 | 2982 | -197 | 2 | 1229 |
| Chrome | medium | 4239 | 4000 | -239 | 2 | 2560 |
| Chrome | high | 4689 | 4393 | -296 | 1 | 4096 |
| WebKit | low | 3340 | 3338 | -2 | 1 (shadow and car bakes only) | 1229 |
| WebKit | medium | not measured | | | | 2560 |
| WebKit | high | not measured | | | | 4096 |

The GPU process accounts for most of the drop (Chrome: -114 to -170 at low, -170 to -176 at medium,
-162 at high). One earlier pair with only the shadow and car bake changes had Chrome high at 4040
against 4246. The high tier sits around the 4096 budget, but the full set has not been shown under it
consistently.

Gates: boot, first10, bus_ride and jack_all pass (jack_all failed once on a police exit and passed on
rerun). openC fails "跑 learned by running" (and so the 13 words and ACT 1). The base 532492a fails the
same three lines on this machine under the same load: the gate holds Shift for 1.5 s, and with the
step capped at 0.05 s, slow frames keep the player under run speed. This is a gate timing issue, not
from this round.

Not done in this round: WebKit medium and high A/B; still pairs of the car paint close-ups (the bake
is lossy UASTC: check clearcoat and bump before relying on it); WebKit's extra page memory (Malloc
1308 MB and a 354 MB JSC gigacage against Chrome's 802 + 370, not yet explained); people skeletons,
texture sheets and impostors (the people cost is mainly JS heap: `cloneSkinned` ~32 MB, Bones 24 MB;
blocking all crowd models saved 120-200 MB); KTX page copies of textures never drawn (~74 MB at high);
SMAA targets in 8 bit.
