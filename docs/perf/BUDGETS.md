# Performance and memory budgets

ZǒuBa has to run smoothly on anyone's laptop, and later on phones. Every feature has to fit inside
the budgets of the tier it runs on. This page sets out the tiers, their budgets, how a tier is
chosen, and how to measure a change against them.

## Tiers

| Tier | For | Memory budget (page + GPU) | Frame target | Settings (`TIER_SETTINGS` in `src/game/renderPipeline.ts`) |
|---|---|---|---|---|
| low | old Intel laptops, integrated GPUs, phones and tablets | ≤ 1.2 GB | 30 fps (p95 ≤ 33 ms) | pixel ratio 1, no SSAO or SMAA (FXAA off), 1024 shadow map refreshed every 3rd frame, small casters off, people hidden beyond 45 m, coarser Google tiles (error 16) and a 110–160 MB tile cache, no 2048 px crowd maps, shophouse detail range ×0.6, the static city's big atlases and photos at half size |
| medium | most laptops; the default | ≤ 2.5 GB | 60 fps (p95 ≤ 20 ms) | pixel ratio ≤ 1.25, SSAO (performance), FXAA, 2048 shadow map, people to 65 m, tiles error 10 with a 300–400 MB cache, 2048 px maps on the 3 nearest people |
| high | desktop GPUs, Apple silicon Pro/Max | ≤ 4 GB | 60 fps | pixel ratio ≤ 1.5, SSAO (medium), SMAA, grade and bloom, 4096 shadow map, people to 110 m, tiles error 6 |

Medium and high define how the game looks: a memory or speed fix must not change what they show.
Savings that change the picture belong on low.

## How the tier is chosen (`src/game/adaptiveQuality.ts`)

- `?tier=low|medium|high|auto` (or the older `?gfx=`) forces a tier. F8 cycles auto → low → medium → high.
  Tests and comparisons always pin the tier: auto mode reacts to machine load.
- First run, auto: phones and tablets, Mali/Adreno/PowerVR GPUs, software renderers, older Intel graphics,
  and machines reporting 4 GB of memory or less (`navigator.deviceMemory`, Chromium only) start on low.
  Everything else starts on medium. The result of auto mode is remembered.
- During play, auto mode steps down only after sustained slowness: three seconds in a row slower
  than ~50 fps, or two below ~33 fps. Resolution goes first (0.85, then 0.72), then the tier.
- It climbs back up. With a GPU timer (Chrome), it climbs when the GPU is clearly idle, up to high. Without one (Safari),
  it tries one step after ten seconds at the display rate, up to medium. If that step has to be undone
  within 20 s, the wait before the next try doubles (30 s up to 10 min).

## What counts against the budget

The budget is the macOS `phys_footprint` of the page's processes: the tab's content process plus the
browser's GPU process. In Safari, these are WebKit's WebContent and GPU processes. This is the figure
memory pressure sees, and it includes GPU allocations, which RSS does not. Rules for staying inside
it:

- **No page copy of what is on the GPU.** Static textures drop their pixels after upload
  (`releaseAfterUpload`, `releaseStaticTextureCopies` in `src/game/gpuMemory.ts` and
  `GameEngine.ts`). Static geometry that nothing reads on the CPU drops its arrays the same way
  (`releaseGeometryAfterUpload`). Photo mode reads them back from the GPU. Do not release
  anything that is repainted, cloned with different sampling, raycast or edited later.
- **Build data is temporary.** Builders must not keep their JS arrays (8 bytes a number) alive after the
  meshes exist. A closure that outlives the build keeps everything it can see.
- **Parsed files are temporary.** glTF results keep their parser and the file's whole binary. Drop the
  parser (people, cars), and keep only the `asset` block of a Google tile.
- **Budget GPU memory per feature.** An RGBA texture with mipmaps costs w × h × 5.3 bytes: a 2048² map
  is 21 MB. Prefer reusing an atlas, and size canvas art to what is seen on screen.
- **Per-frame allocation is memory too.** Safari returns freed memory late, so garbage made every
  frame raises the footprint while moving, as well as causing GC hitches.

## How to measure

`tools/perf/systems.mjs` is the frame profiler in the repo. Against a running server
(`tools/gates/serve.sh start`), with nothing else rendering:

    ZB_URL=http://localhost:8080 RUNS=high:v04,high:maxwell,medium:v04 node tools/perf/systems.mjs [--out f.json] [--hide] [--cpu] [--startcpu]

For each tier and pose (`v04` is the Pagoda Street view, `maxwell` is Tian Tian's counter, `start` is the
spawn) it reports:

- fps and p95 frame time with no instruments attached, then the loop's CPU time, the render's CPU time and
  the GPU time (`EXT_disjoint_timer_query_webgl2`);
- per system (the scene's top-level groups): draw calls, triangles, shadow draws, materials and programs;
- programs, shadow casters and visible meshes;
- GPU-process and page memory (macOS `footprint`);
- startup: fps for each of the first 30 s of play (from Enter on the opening card) and the seconds under 20.

`--hide` hides the biggest systems one at a time and measures again. `--cpu` adds a CPU profile at the pose
(self and total time by function), and `--startcpu` adds one over the first 30 s of play. Results are in
docs/perf/PROFILE.md.

Older scripts live outside the repo, in the session scratchpad's `smoothprobe/` folder. Run them
headless only, one game browser at a time.

- `memprof.mjs` (ENGINE=webkit|chrome, TIER, DSF, VW/VH, THROTTLE, `--walk`, `--out f.json`) reports:
  - process footprints by category;
  - an in-page breakdown: textures by owner (GPU estimate and page copy), geometry, render targets, the tile cache, and released bytes;
  - a count of textures drawn blank;
  - draw calls and triangles per frame;
  - frame times over a walk (fps, p50/p95/p99).
- `heapsnap.mjs` plus `heap/heapagg.mjs`: a Chrome heap snapshot aggregated by constructor and by
  owner path. This is the fastest way to find who holds page memory.
- Low-tier test: `TIER=low VW=1280 VH=720 DSF=1`. In Chrome, add `THROTTLE=4` (CDP CPU throttling during the walk).

## Texture samplers per material

WebGL2 guarantees only **16 texture units per fragment shader**, and phones often have exactly 16
(Apple GPUs in Safari and Chrome report 16 too). A material over the limit fails to compile and
draws nothing: no exception, just a blank surface. Budget:

| | Samplers per material |
|---|---|
| Budget for content | **12 or fewer** |
| Kept free for the engine | 4: shadow maps, environment map, night and fade hooks |
| Hard limit (fails to compile) | 16 |

Three's own maps each take a unit: `map`, `normalMap`, `roughnessMap`, `metalnessMap`, `aoMap`,
`emissiveMap`, `bumpMap`, `alphaMap`, `lightMap`, `envMap`, the clearcoat, sheen, transmission and
anisotropy maps, plus one per shadow-casting light that reaches the material. Pack where you can (ORM:
occlusion, roughness and metalness in one texture). Custom `onBeforeCompile` samplers count too.

Current worst (431 programs after warm-up, at the start street, by day and by night, Chrome on Metal):

| Samplers | Programs | What |
|---|---|---|
| 8 | 15 | `MeshPhysicalMaterial` with map, emissive, env, directional shadow, bump, clearcoat, roughness and metalness maps |
| 7 | 3 | |
| 6 | 16 | |
| 5 or fewer | 397 | |

How to check:
- `window.__zbSamplers()` in the game lists every compiled program's sampler count, worst first,
  with the materials using it.
- Any shader compile or link failure is reported once, with the material's name, as a console error
  tagged `[shader]` and to `/api/clientlog` (`src/game/shaderGuard.ts`). The browser gates fail on it.

## Where it stands in Chrome (2026-12-09, am-smooth, Pagoda St hero view, no Google tiles)

Headless Chrome on Metal, 1280 × 800 at device scale 2, the hero view down Pagoda St (`-60, 222`,
heading 120, eye 2.5 m), quality frozen at the tier. Renderer process + GPU process `phys_footprint`.

| Tier | Renderer | GPU process | Total | Budget | Over by |
|---|---|---|---|---|---|
| high (pixel ratio 1.5) | 2.63 GB | 3.99 GB | 6.6 GB | 4 GB | 2.6 GB |
| medium (1.25) | 3.76 GB | 3.78 GB | 7.5 GB | 2.5 GB | 5.0 GB |
| low (1.0) | 3.00 GB | 3.44 GB | 6.4 GB | 1.2 GB | 5.2 GB |

The renderer figure moves by ±0.5 GB with garbage collection timing (JS heap 0.73 GB on high and
low, 1.08 GB on medium in these runs).

What is in it (medium; high and low are close, because content does not scale by tier yet):

| Part | Size | Where |
|---|---|---|
| GPU textures | 1.48 GB (low 1.29) | GPU process (IOAccelerator 2.0–2.4 GB = textures + geometry + targets) |
| GPU geometry | 0.39 GB | GPU process |
| Render targets | 0.16 GB (high 0.31, low 0.09) | GPU process |
| Shadow map | 2048² (high 4096², low 1024²) | included in render targets |
| Chrome GPU-process overhead | ~1.3 GB (unmapped graphics 0.4, unmapped 0.4, IOSurface 0.27, tagged 0.27) | GPU process |
| JS heap | 0.73–1.08 GB | renderer (App-Specific Tag 16, with V8 overhead) |
| Typed arrays and buffers | ~1.15 GB | renderer (App-Specific Tag 14): texture copies not yet released (0.30 GB), geometry arrays of meshes not yet drawn, data textures, audio |

GPU textures by owner (medium): unattributed `Group` 264 MB, shophouses 226, people 209,
civic landmarks 102, shop awnings 96, interiors 88, Buddha Tooth Relic Temple 71, other
landmarks 59, plain buildings 44, parked coaches 43, shrub belt 37, far parked cars 34.

### What stands between each tier and its budget

1. **Textures are uncompressed and the same size on every tier.** 1.3–1.5 GB on the GPU. KTX2
   (Basis UASTC for photos, ETC1S for flat art) cuts that 4–6×. A per-tier size cap (low 1024, and
   phones 512 for anything not seen up close) is the rest. This is the largest single lever and the
   only route to low's 1.2 GB.
2. **The renderer holds about 1.9 GB of JS heap and buffers.** WebGPU's renderer process was 2.1 GB
   against WebGL's 4.4 GB on the same view. Its notes don't explain the gap. Candidates: three's
   WebGL path keeps every attribute array until first draw (geometry is released only after it is
   drawn), and data textures keep their arrays. A heap snapshot per tier (heapsnap.mjs) is the next
   step.
3. **Chrome's GPU process carries ~1.3 GB of its own overhead** on top of the resources we create.
   Part of it is fixed (the floor of a blank WebGL page), the rest scales with resource count and
   upload traffic.
4. **Medium and high may not change the picture**, so medium gets under 2.5 GB only through 1 and 2,
   which don't change pixels: compressed textures at the same size, and buffers released.

## Per-system memory allowances (for content branches)

GPU memory each system may use, measured with `memprof.mjs` (textures by owner plus geometry), at
the start street and its own hero view. Page copies must be released after upload (see the rules
above), so the page side of each system stays near zero. Counted uncompressed until KTX2 lands;
with KTX2 the same allowance holds about 4× the texels.

| System | Medium: textures | Medium: geometry | Low | High | Now (medium) |
|---|---|---|---|---|---|
| Facades and shophouses (incl. awnings, signs) | 300 MB | 120 MB | half | 1.5× | 322 + 151 MB |
| Landmarks (temples, civic, sculpted) | 220 MB | 50 MB | half | 1.5× | 232 + 44 MB |
| People (all bodies, incl. 60 on screen) | 200 MB | 40 MB | 100 MB, 20 MB | 1.5× | 209 MB |
| Interiors (only while inside or at the door) | 120 MB | 30 MB | 60 MB, 15 MB | 1.5× | 88 + 16 MB |
| Props, vehicles and greenery | 150 MB | 40 MB | half | 1.5× | ~140 + 45 MB |
| Paving and ground | 60 MB | 10 MB | 30 MB | 1.5× | (in Group) |
| Engine: render targets and shadows | 160 MB | | 90 MB | 310 MB | 155 MB |
| Total GPU resources | ~1.05 GB | ~0.29 GB | ~0.55 GB | ~1.9 GB | 1.87 GB |

Rules for content branches:
- Stay inside your row. If a feature needs more, take it from another row of the same system, or
  raise it with the performance owner before merging.
- Report your system's row from an ordinary (non-exclusive) `memprof.mjs` run in the merge
  request. Texture and geometry counts don't depend on machine load.
- Interiors stream: an interior's textures and geometry load when the player is at its door and are
  disposed after they leave.
- People: 60 bodies share atlases and one material per outfit family. Nobody gets a private
  2048² map except the three nearest (`hdPeople`).

## Where it stands (Mac, WebKit, medium, 2× scale, page + GPU footprint)

| | Page | GPU | Total |
|---|---|---|---|
| Before (main at 09e7b5b) | 5.4 GB | 5.4 GB | 10.8 GB |
| Now, idle after load | 2.75 GB | 4.3 GB | 7.05 GB |

Not yet inside the budgets. The remaining large items are:

- **GPU textures, about 1.7 GB:** the canvas atlases (signs 128 MB, awnings 96 MB, shopfronts 43 MB),
  photos of the landmarks and civic buildings, the Google tile photos, and people.
- **Geometry, about 0.5 GB:** in the page until each piece is drawn once, and on the GPU after.
- **Allocation churn while moving:** Safari's page memory grows by about 1 GB during a walk.

Per-frame CPU: three re-derived shader programs about 106 times a frame on main (materials shared
between instanced, batched and plain meshes, and see-through double-sided materials flipping sides
for their two passes). Now 0: split variants per mesh kind, and those see-through materials draw in
one pass. Long-hair fringes are the exception: they keep the back-then-front order as two geometry
groups. A/B: `?twopass=single|split`.

No Google tiles: when Google refuses the tiles (the shared daily cap or a bad key), the game drops
them after the first refused root request and plays on with the procedural city. It is ready in
about 8 s in headless Chrome instead of waiting for "Start anyway".

Next steps, roughly in order:

1. Release more static geometry and data textures, and cut per-frame allocation.
2. Compress textures for low and phones (KTX2/Basis for shipped photos, and smaller runtime atlases).
3. Quantize positions and UVs on the GPU.
