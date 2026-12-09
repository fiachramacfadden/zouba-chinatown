# Measurements

Memory, frame time and load time. Numbers only mean something when nothing else is rendering on the
machine, so `run.sh` takes **all three browser slots** (`ZB_EXCLUSIVE=1`) for each measurement.
Don't quote a number taken any other way, and compare before and after on the same machine in the
same session.

```sh
npm run test:serve
npm run perf:mem            # memory per tier (TIER=low to do one)
npm run perf:frames         # frame times while walking; add scenarios: -- walk bus drive crowd
npm run perf:walk           # draw calls, triangles, GPU memory over a scripted walk
npm run perf:load           # time to ready, long tasks, first-seconds hitches
```

Results (JSON and logs) go to `$ZB_OUT/perf/`.

| Script | Measures | Useful settings | Time |
| --- | --- | --- | --- |
| `memprof.mjs [--walk] [--out f.json]` | Textures (GPU estimate and CPU copies), geometry, render targets, shadow maps, `renderer.info`, and the browser processes' RSS | `TIER`, `ENGINE=chrome\|webkit`, `DSF`, `THROTTLE`, `VW` `VH` | 2 to 3 min per tier |
| `frameprobe.mjs <scenario...> [--out f.json]` | Per-frame dt inside the engine's own loop, player / camera jitter, section timings, program and texture counts, heap. Scenarios: `walk`, `bus`, `drive`, `crowd` | `ENGINE`, `SHOTS=dir`, `DSF` | 1 to 2 min per scenario |
| `walkperf.mjs` | Draw calls, triangles, GPU memory and frame times at a fixed start, then over a real-key walk | `TIER`, `THROTTLE=4`, `START=order:<stall>\|spot:<id>\|xz:x,z`, `HEAD`, `OUT=f.json` | 2 min |
| `loadtime.mjs [tag]` | Time to the title's "ready", engine load marks, long tasks, bytes, hitches in the first 3 s of play | | 1 min |
| `memload.mjs` | Heap, `renderer.info` and GPU / renderer RSS every 3 s through loading and the first steps | `DUR=60` | `DUR` s |
| `memwatch.mjs` | Heap, geometries, textures, draw calls every 5 s for 70 s: a quick leak check | | 90 s |
| `analyse.mjs`, `membreak.js` | Used by the scripts above (frame statistics; the in-page memory walk) | | |

Tiers are pinned (`?tier=…&gfx=…`) because automatic quality would move mid-run.

**WebKit** (the Safari engine) runs need its browser build once: `npx playwright-core install webkit`.
WebKit has no mute flag; the scripts silence audio in the page and stop if they cannot confirm it.
`ENGINE=webkit npm run perf:mem` and `perf:frames` then work as for Chrome.

`THROTTLE=4` slows the CPU four times: the nearest thing here to a slow laptop. It is not a phone.

Budgets and the numbers to beat are in `docs/realism/` and the district playbook; this folder only
measures.
