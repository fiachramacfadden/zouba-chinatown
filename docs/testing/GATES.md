# Testing: gates, shots and measurements

Everything needed to check a change is in the repo under `tools/` and `tests/`. From a fresh clone:

```sh
npm install
npm run build
npm run test:serve      # local test server on a free port; costs nothing (no tiles, no Gemini, no speech)
npm run gate:all        # browser gates; exit code = number that failed
npm run sim             # car physics checks, no browser
npm run shots           # fixed-camera views + a contact sheet
npm run perf:mem        # memory per tier (takes the whole machine while it runs)
npm run test:stop
```

You need Node 20+, Google Chrome (or set `ZB_CHROME`), and for contact sheets Python 3 with Pillow.
Output goes to `out/` (git-ignored).

## What to run when

| You changed | Run |
| --- | --- |
| Anything in `src/` | `gate:all` |
| Driving or collisions | `npm run sim`, then `gate:first10`, `gate:jack`, `gate:bus` |
| Learning, quizzes, ordering | `gate:learn`, `gate:order`, `gate:open`, `gate:tests` |
| The story | `npm run gate -- story` |
| Models, textures, lighting, streets | `gate:all`, `shots` before and after, `perf:mem` and `perf:walk` before and after |
| Loading | `perf:load`, `gate:boot` |

Also from the existing scripts: `npm run validate:lexicon` and `npm run test:quiz-gate` (no browser).

## The gate set

`boot`, `openA`–`openD`, `jack_all`, `learn`, `order`, `first10`, `bus_ride`, `lessons`, `radio`,
`story`, and the older `missions`. What each checks and how long it takes: `tools/gates/README.md`.
A full `gate:all` takes about 20 minutes on a free machine.

A change is ready to merge when `gate:all` exits 0 on its own build. If a gate fails:

1. Read `out/gates/logs/<gate>.log`; the `FAIL` lines say what.
2. Run it again alone. Timing and frame-rate checks can fail on a busy machine.
3. Run the same gate on the base branch. If it fails the same way there, the failure was there
   before you; say so in the merge note rather than hiding it.
4. Never loosen a check to get a pass.

## Shared machines

- Browsers are headless and muted. No tool opens a visible window.
- At most three browser runs at once per machine (`tools/gates/withbrowser.sh`); measurements run
  alone (`ZB_EXCLUSIVE=1`, which `npm run perf:*` sets). Everyone on the machine must share one
  `ZB_LOCK_DIR`.
- `serve.sh` finds a free port; `run.sh` refuses to test a server that is not serving your build.

## Settings

`ZB_URL`, `ZB_PORT`, `ZB_OUT`, `ZB_LOCK_DIR`, `ZB_EXCLUSIVE`, `ZB_CHROME`, `ZB_SOFTWARE_GL`: see
`tools/README.md`. Machines without a GPU can run the functional gates with `ZB_SOFTWARE_GL=1`
(slow; `first10`'s frame-rate floor will not hold); screenshots for judging the look and all
measurements need a real GPU.

## Money

Test runs must not call paid Google APIs. The rules, the caps and the usage scripts are in
`tools/cloud/README.md`.

## Not here yet

- `missions.mjs` predates the current mission flow and fails; its replacement is on the story branch.
- The UI check and the offline-AI check (`tests/ui_check.mjs`, `tests/ai_offline_check.mjs`) live on
  the learning-UX branch; add them to `tools/gates/run.sh` when that branch merges.
- No phone or tablet runs; `THROTTLE=4` is the only slow-device stand-in.
- Gates run locally, not in CI: they need a GPU.
