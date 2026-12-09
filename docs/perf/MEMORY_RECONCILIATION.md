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
