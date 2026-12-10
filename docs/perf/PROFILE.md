# Frame profile of the integrated build

Measured with `tools/perf/systems.mjs` (see BUDGETS.md, How to measure) on the development Mac (Apple
silicon, Chrome, ANGLE on Metal, headless, 1280 x 800, pixel ratio 1), nothing else rendering. Frame rates
are with no instruments attached. Startup is the number of seconds under 20 fps in the first 30 s of play.
Memory is the GPU process plus the page (macOS footprint).

Targets: high 45 fps or better at the Pagoda Street view (v04) and in Maxwell, medium 60, startup under
20 fps for at most 2 s, memory within the tier budget (low 1229 MB, medium 2560 MB, high 4096 MB).

## Where the frame went (high, v04, before)

The frame was CPU-bound: 25 ms of loop time against 15 ms on the GPU. Of the 22 ms render:

| Part | ms per frame |
|---|---|
| Draw calls (1409 main, 261 shadow) | 8.9 |
| Walking the scene for the render list (projectObject), including Skeleton.update | 6.2 |
| scene.updateMatrixWorld (15 000 nodes a frame) | 3.5 to 4.0 |
| Shadow map pass | 1.9 |

Skeleton.update alone was 2.4 to 2.9 ms: 71 people, each two to four skinned meshes with a skeleton of
their own, at about 300 ns a bone in three's code.

## Step 1: CPU cuts with the same picture

- three's Skeleton.update replaced by a direct product into the bone array (same arithmetic, same
  results): 20 ns a bone instead of 300 (`src/game/perf/threeFast.ts`).
- One skeleton per person instead of one per skinned mesh (same bones, same inverse bind matrices).
- Bones with nothing hung from them are hidden from the render walk (skinning does not read visibility).
- Matrices are recomposed only when position, rotation or scale changed. Prop and furniture instanced
  meshes, cell chunks and merged shrub beds under the scene are frozen (5 000 top-level leaves).
- three's uniform caches stay double arrays (a boolean uniform had turned every cache into boxed numbers).
- The story props merge parts that share a material (76 draws to 28).

Before is the parent commit (7c49d1a), built and measured the same way.

| | fps before | fps after | startup s before | after | memory MB before | after |
|---|---|---|---|---|---|---|
| high, v04 | 38.9 | 49.5 | 9 | 2 | 8629 | 8966 |
| high, Maxwell | 37.5 | 47.3 | 4 | 5 | 7482 | 7597 |
| medium, v04 | 49.0 | 60.0 | 3 | 0 | 9233 | 7517 |
| medium, Maxwell | 45.7 | 58.5 | 1 | 0 | 7791 | 7160 |
| low, v04 | 60.0 | 59.8 | 30 | 22 | 6006 | 6066 |

Startup and memory move between identical runs (shader compiles racing the first frames; garbage not yet
collected): read a few seconds and a few hundred MB as noise. Fresh-judge A/B on the v04 and Maxwell
frames: no difference seen (both judges answered SAME).

## Step 2: memory round 6, canvas bakes for this tree, startup as a player sees it

- Merged the memory branch's round 6 (16-bit sun shadow depth, car paint baked to KTX2, builder arrays and
  people page copies released).
- `npm run textures:bake` re-run for this source tree: 375 atlases (the five named ones and every
  painted-once canvas the bake can hash). The baked files are git-ignored and travel in the texture pack:
  re-run the bake and refresh the pack before a deploy.
- Maxwell's reflection probe compiles what it draws and waits for the driver between frames, by time
  rather than a fixed 240 frames, instead of stalling the main thread for seconds while loading.
- `systems.mjs --title`: startup measured as a player starts, through the title screen, from its Start
  press. The old method pressed Enter on the opening card while the game was still loading behind it.

In-page texture estimate at high, v04: 1444 MB at the parent build, 1129 after the merge, 779 after the
bake. Bake on and off, interleaved in one slot (high, Maxwell): 44.3 and 44.1 fps off, 46.9 and 44.8 on,
GPU process 4973-4989 MB off, 4262-4350 MB on.

| | memory MB after step 1 | after step 2 | startup s, as a player (step 2) |
|---|---|---|---|
| high, v04 | 8966 | 7695 | 3 |
| high, Maxwell | 7597 | 7067 | 2 |
| medium, v04 | 7517 | 6996 | 0 |
| medium, Maxwell | 7160 | 6728 | 0 |
| low, v04 | 6066 | 5680 | 0 |

Frame rates in this step's runs were taken with other agents' builds running on the machine (load 6 to
10); the interleaved run above is the like-for-like check. Fresh-judge A/B on the v04 and Maxwell frames
against the parent build: both judges answered SAME.

## Step 3: walkers, shared programs, more bakes, hero taxi off the loading's critical path

- T-posed people: a walker's speed was measured on its own mixer, which left the body unbound. It is now
  measured on a temporary mixer, and a crowd member's pose restarts when it is set again. The `tpose` gate
  checks seven sites, with one entry per body and a control body that must be caught.
- Shader programs: literals that `onBeforeCompile` hooks wrote into shader source are now per-material
  uniforms (ShaderConsts), so materials share programs. That covers the civic landmarks, landmark
  plaster, kerbs and grass.
- Bakes: 416 atlases, now including the Maxwell stall sign sheets and the far sign atlas (raw data).
- Hero taxi: levels 3, 2 and 1 are built in small steps during loading and compiled before they are
  first shown. Level 0 is built only when a taxi comes within 25 m, and only while frames are quick.
- The radio gate dismisses the lesson card first.
- New level programs compile after the frame, not inside a render callback: `renderer.compile()` clears the
  renderer's current render state, and the rest of that frame then threw on it.
- Parked cars past the near range now have wheels. The far level was the bare body loft, with open arches
  and the sill a hand above the road, so a parked car 18-35 m away hovered on nothing (the standins gate
  caught one at Temple St).

Gates on the final build: openA-D, jack_all, learn, order, first10, bus_ride, lessons, story, standins and
tpose pass. Radio fails two karaoke checks (lyrics on I while stopped, the first time only); the parent
build fails the same two, and the radio code has not changed.

Memory is GPU process plus page, in MB, with the GPU process alone in brackets. Before is 750c12d; after
is f2ed816 with fresh bakes, on a quiet machine. The run on the final build was taken while other work
was loading the machine, so its figures are left out.

| | before | after | fps before / after | programs before / after |
|---|---|---|---|---|
| high, v04 | 7695 (4404) | 7622 (4108) | 47.6 / 48.3 | 1212 / 989 |
| high, Maxwell | 7067 | 6592 (3812) | 44.9 / 45.3 | 1405 / 1159 |
| medium, v04 | 6996 (4227) | 6642 (3839) | - / 57.1 | - / 982 |
| medium, Maxwell | 6728 | 6750 (3650) | | - / 1161 |
| low, v04 | 5680 | 3832 (2378) | - / 60 | - / 512 |

After the sign bakes (8be883c): high v04 7237 (GPU 3799), high Maxwell 6235, medium v04 6448.

Startup, from the Start press, in seconds under 20 fps: low about 1 (from 6 before the hero taxi steps).
High is about 10 against 5 at the parent build: the near hero levels still compile in the first seconds of play on
high. Start is offered at 17-22 s, inside the 25 s limit.

Still over budget (high 4096, medium 2560, low 1229 MB, GPU process plus page): every tier. The page is
mostly collector slack and held arrays; the GPU process is ANGLE program memory and geometry.

Fresh-judge A/B against the parent build, on still frames held until the temporal blend had settled
and checked by eye for ghosting: v04 and Maxwell both SAME from two judges each.

## What is left, by size (high, v04)

- GPU process 4.4-4.6 GB: IOAccelerator 2.4 GB (textures about 0.78 GB, geometry about 0.9 GB, targets
  0.17 GB), ANGLE's own allocations 0.94 GB (1200-1400 programs; 1022 of them MeshPhysical variants,
  222 distinct shader hooks), the per-frame working set 1.3 GB.
- Page 2.5-3.9 GB: 1.1 GB live JS heap, 683 MB of it ArrayBuffers (geometry arrays still held 250 MB,
  KTX page copies 110 MB), the rest collector slack.
- Uncompressed textures the bake cannot hash: Sri Mariamman's 4096 px sheet (43 MB; the WebAssembly
  encoder fails on it), the hero shopfront far sheets (43 MB), Maxwell hall and Buddha Tooth hero
  1024 px maps (104 MB), the street furniture L0 kits (107 MB).
