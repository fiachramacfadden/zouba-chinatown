# Frame-match harness

Judges the game the way the owner does: **the whole frame**, side by side with a dated photograph taken
from the same spot, with the same lens, light and weather. Every later integration can be scored by
rerunning one command and reading `docs/framematch/SCOREBOARD.md` and the sheets.

```sh
tools/framematch/run.sh            # build if needed, test server, render 12 viewpoints, sheets, scoreboard
tools/framematch/run.sh --solve    # re-solve the cameras first (after the map or the buildings move)
tools/framematch/run.sh v02_pagoda_2025b,v11_night_road_2005    # only some viewpoints
```

No GPU is needed: the browser renders with SwiftShader (`ZB_SOFTWARE_GL=1`, the default in `run.sh`).
On a 4-core machine without a GPU a full run takes about an hour (six page loads of ~4 min, two frames
per viewpoint at 1-2 min each). The server is the no-cost test server (`tools/gates/serve.sh`:
`GOOGLE_MAPS_API_KEY= GEMINI_API_KEY=invalid ZB_NO_TTS=1`), so nothing from Google is fetched.

## Files

| File | What it does |
|---|---|
| `viewpoints.json` | The 12 viewpoints: reference photo (path inside `origin/refs-lookonly`), its date, licence and author, the game's light / weather / season for it, the first camera guess, hand-marked vanishing points and priors |
| `cameras.json` | The solved cameras (written by `solve.py`, committed so a rerun does not need to re-solve) |
| `summary.md` | The person-written reading of the scoreboard, included in SCOREBOARD.md |
| `assessments.json` | Per viewpoint: the 0-10 score and the five worst gaps, each tagged with its owning area. Written by a person from the sheets; update it when a sheet changes |
| `solve.py` | Camera solve: Levenberg-Marquardt on the hand-marked constraints (street-axis vanishing points against the street centrelines of `public/data/chinatown_real.json`, priors on eye height and focal length), then a render refine: the game is drawn with its sky keyed magenta and a search over position along the street (5 m, then 2.5, 1.25, 0.6 m), lateral offset and focal length, re-solving heading and pitch from the vanishing point for each candidate, maximises the overlap (IoU) of the game's sky with the photo's (roofline and skyline). A vanishing point cannot tell a street's two directions apart: check the heading against the light in the photo |
| `driver.mjs` | One headless, muted browser page driven by JSON lines: camera, light, photo camera, sky key, screenshot |
| `run.py` / `run.sh` | Renders, numbers, sheets, scoreboard |
| `measure.py` | Numbers: per region mean luma, colour, contrast spread, saturation; noise against brightness, grain spectrum, edge falloff, highlight shoulder, lateral CA, neutral cast |
| `camera_report.py` | Paired table for the photo camera: the same measures on photo, game off and game on, per light (pasted into `docs/framematch/CAMERA.md`) |
| `calibrate.py` | The photo camera's calibration targets from the reference set (`calibration_refs.json`) and, with `renders`, the same numbers for the game frames |
| `sheets.py` | Sheet and scoreboard layout |
| `mapplot.py`, `gridref.py` | Helpers for marking constraints by eye: a labelled top-down plot of the map around a point, and a pixel grid over a photo (write it outside the repo) |

## Rules kept

- Reference photos are look-only: they are read from `$ZB_REFS` or extracted from `origin/refs-lookonly`
  into `out/` (git-ignored) and never committed. Only downscaled crops inside the sheet JPGs are written
  under `docs/framematch/sheets/` (all under 2000 px wide), with the photo's licence and author on the sheet.
- Nothing from Google Maps, Street View or 3D Tiles is fetched or used to solve the cameras.
- A score is a person's judgement; the numbers next to it are measured. A sheet that looks better is not
  done until the score moves.

## Adding a viewpoint

1. `python3 tools/framematch/gridref.py <photo> /tmp/grid.jpg` and `python3 tools/framematch/mapplot.py <x> <z> 120 /tmp/map.png`.
2. Add an entry to `viewpoints.json`: where the camera roughly is (`init`), the pixel of the street axis's
   vanishing point (`vps`, with the street segment it belongs to), priors, and `refine: "sky"` if the photo
   has open sky (not at night, not under a canopy).
3. `python3 tools/framematch/solve.py <id>` (needs `ZB_URL` of a running test server), then
   `python3 tools/framematch/run.py <id>`, then add its score and gaps to `assessments.json`.
