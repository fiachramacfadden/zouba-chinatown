# tools/

Scripts that build, check and measure the game. The older folders (`landmarks/`, `opendata/`,
`radio/` and the single files here) build assets and data. The folders below test and measure a
running game; start with `docs/testing/GATES.md`.

| Folder | What it is for | Start here |
| --- | --- | --- |
| `gates/` | Browser gates: scripted play-throughs that pass or fail | `npm run gate:all` |
| `shots/` | Fixed-camera screenshots and contact sheets | `npm run shots` |
| `ui/` | The interface audit: every screen and overlay at 1280×720 and 1920×1080 into `docs/ui/shots/` (`docs/ui/AUDIT.md`) | `tools/gates/withbrowser.sh node tools/ui/audit.mjs after` |
| `perf/` | Memory, frame-time and load-time measurements | `npm run perf:mem` |
| `workshop/` | One object at a time: viewer, fixed-camera captures, texture baker, review sheets | `tools/workshop/README.md` |
| `sim/` | Car physics checks in Node, no browser | `npm run sim` |
| `framematch/` | Whole-frame comparison with dated photos at solved cameras; scoreboard | `tools/framematch/run.sh` |
| `cloud/` | Google API usage, quotas and the spending rules | `tools/cloud/README.md` |
| `lib/` | Shared settings (`env.mjs`) and play-through helpers (`play.mjs`) | |

## Settings shared by every tool

| Variable | Meaning | Default |
| --- | --- | --- |
| `ZB_URL` | Base URL of the server under test | the server started by `tools/gates/serve.sh`, else `http://localhost:8080` |
| `ZB_PORT` | Port, when `ZB_URL` is not set; first port `serve.sh` tries | `8080` |
| `ZB_OUT` | Where screenshots, logs and results go | `<repo>/out` (git-ignored) |
| `ZB_LOCK_DIR` | Browser-slot lock directory, shared by everyone on one machine | `$TMPDIR/zouba-browser.lock` |
| `ZB_EXCLUSIVE` | `1` = take all three browser slots (measurements) | unset |
| `ZB_CHROME` | Chrome or Chromium binary | the usual install path for the OS |
| `ZB_SOFTWARE_GL` | `1` = SwiftShader, for machines with no GPU. Functional gates only; never for measurements | unset |

No script contains a machine path, a port that must be free, a key or a project id.

## Rules every browser tool follows

- Headless and muted (`--mute-audio`). Nothing opens a visible browser window.
- Through `tools/gates/withbrowser.sh`: three browser runs at once per machine, measurements alone.
- Against a test server started with no Google tiles, no Gemini and no speech
  (`tools/gates/serve.sh`), so a run costs nothing. See `tools/cloud/README.md` for the exceptions.
