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

The scripts live outside the repo, in the session scratchpad's `smoothprobe/` folder. Run them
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
