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
