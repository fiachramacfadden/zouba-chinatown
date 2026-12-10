# Photo camera stage

`src/game/photoCamera.ts`, wired into `src/game/renderPipeline.ts`. Off by default. Turn it on with
`?photocam=1` (stills) or `?photocam=video` (adds motion blur and rolling shutter), or at run time:

```js
const pc = window.__zb.pipeline.photoCam;
pc.setEnabled(true);
pc.setLens(24);              // phone main camera, 35 mm equivalent; PHONE_LENSES has 13, 24, 26, 48, 77, 120
pc.settings.video = true;    // motion blur + rolling shutter
pc.settings.ev = -0.3;       // exposure compensation in stops
pc.state();                  // { ae, exposure, iso, wb, video, lens, ... }
```

Real footage is not perfect CG: the camera stage puts back what a phone does to light on its way to a
JPEG or a video frame. It replaces the game's own output chain (tone map, FXAA or SMAA, grade) with one
pass in sensor order:

| Stage | What it does | Tier |
|---|---|---|
| Lens | phone focal lengths as a field of view on the game camera; lateral chromatic aberration (red and blue magnified differently, growing with the cube of the radius); vignette falloff | lens: all; CA: medium, high |
| Motion (video) | rotational motion blur over the shutter time (180 degree shutter at 30 fps) by reprojecting each pixel's ray with last frame's camera rotation, so no velocity buffer or history target; rolling-shutter skew (22 ms top-to-bottom readout); the existing speed streaks when driving | medium (6 taps), high (10 taps) |
| Auto-exposure | meters with the pipeline's existing 64 x 36 light meter (log average, centre weighted); corrects 80 % of a metered change within limits (0.45x to 1.4x: a phone lifts a night street, but not to daylight); adapts fast to a brighter scene (0.18 s) and slower to a darker one (0.55 s), as phones protect highlights first; replaces the engine's eye adaptation while on | all |
| White balance | gains per light: noon sun, blue hour, night street light, eased over 0.8 s | all |
| Sensor | noise in the linear signal, sigma = sqrt(gain x (shot x signal + read)), gain = the light's base ISO raised by the exposure the AE had to add; luma grain lightly correlated (what phone noise reduction leaves), chroma noise mostly removed | all |
| Tone | linear up to a knee, then a smooth shoulder per channel (slope 1 at the knee, white at 2 - knee, clipped beyond), so bright colours roll off to white instead of clipping as saturated blocks, and sky and sunlit plaster still clip as a phone's do; sRGB; the phone's picture-profile contrast and saturation | all |
| Detail | FXAA, then a 1.25 px unsharp mask with a limited overshoot: the faint light and dark halo on edges that phone sharpening leaves | medium, high |

## Cost and budgets

- GPU memory: nothing new. The pass reads the composer's existing buffer and writes the next one; the motion
  blur needs only last frame's camera matrices (uniforms), not a history or velocity target. The light
  meter (64 x 36, 9 KB) already exists. All three tiers stay inside their budgets (low 1.2 GB, medium 2.5 GB,
  high 4 GB) with exactly the margin they had.
- Passes: on medium and low it replaces the single fused output pass one for one; on high it replaces three
  (output, SMAA, grade) with one, so high gets cheaper but trades SMAA for FXAA while it is on.
- Low tier: one texture read per pixel (no FXAA, no aberration, no sharpening, no video effects), the same
  arithmetic as the fused pass it replaces. Video mode is ignored on low.
- Texture reads per pixel on medium and high: 9 to 17 for the still look (FXAA and the sharpening taps go
  through the same develop function as the centre); video adds 5 (medium) or 9 (high) blur taps, only while
  the camera turns.

Not measured here: frame times. This machine has no GPU (SwiftShader), so the cost above is counted, not
timed; `npm run perf:frames` with `?photocam=1` on a real GPU is the check still to do.

## Calibration

Targets come from the reference photographs themselves (`tools/framematch/calibrate.py`, results in
`tools/framematch/calibration_refs.json`: 28 day, 17 night and 1 blue-hour photo from set7/street), and every
check is made **paired**: the same measure on the photo, on the game frame at the solved camera with the
stage off, and with it on (`tools/framematch/camera_report.py` over `out/framematch/numbers.json`). Game
frames are measured after a JPEG q88 re-encode, as the 1280 px Commons thumbnails were. How each measure
is taken is in `tools/framematch/measure.py`.

Three rounds were run (render all 12 viewpoints, measure, adjust). The table is the last round.

**day** (10 viewpoints, medians)

| measure | photo | game, camera off | game, camera on |
|---|---|---|---|
| mean luma (frame) | 115 | 101 | 114 |
| contrast spread p95-p5 | 231 | 184 | 170 |
| mean saturation | 0.279 | 0.33 | 0.27 |
| noise sigma, luma 0.25-0.55 (median of bins) | 1.03 | 0.67 | 0.703 |
| grain ratio (hi / mid frequency) | 1.35 | 1.25 | 0.845 |
| clipped share | 0.0769 | 0.0013 | 0.00155 |
| p99 luma | 253 | 221 | 224 |
| highlight saturation / mid saturation | 0.493 | 0.494 | 0.495 |
| edge / centre luma along rows | 0.733 | 0.892 | 0.865 |
| lateral CA estimate (px) | 0.05 | 0.03 | 0.06 |
| neutral cast b/g | 0.989 | 0.993 | 0.997 |
| neutral cast r/g | 0.995 | 1.02 | 1.01 |

**dusk/night** (2 viewpoints, medians)

| measure | photo | game, camera off | game, camera on |
|---|---|---|---|
| mean luma (frame) | 58 | 37.2 | 61.1 |
| contrast spread p95-p5 | 107 | 77.8 | 103 |
| mean saturation | 0.698 | 0.588 | 0.458 |
| noise sigma, luma 0.25-0.55 (median of bins) | 1.08 | 0.685 | 0.89 |
| grain ratio (hi / mid frequency) | 1.96 | 1.02 | 0.718 |
| clipped share | 0.0153 | 5e-05 | 0.00185 |
| p99 luma | 182 | 114 | 184 |
| highlight saturation / mid saturation | 0.7 | 1.28 | 0.375 |
| edge / centre luma along rows | 0.897 | 0.775 | 0.877 |
| lateral CA estimate (px) | 1.3 | 0.135 | 0.185 |
| neutral cast b/g | 1.01 | 0.97 | 1.04 |
| neutral cast r/g | 1.01 | 1.03 | 0.99 |

What each setting was calibrated against, and where it ended:

| Setting | Measured on the references | Result with the camera on | Status |
|---|---|---|---|
| Auto-exposure key (0.13) and limits (0.45x-1.4x) | day frame mean luma 115; night/dusk 58 | day 114 (was 101 off); night/dusk 61 (was 37 off) | matched |
| Highlight shoulder (knee 0.75, white at 1.25) and the profile's colour roll-off | highlights carry 0.49x the mid-tone saturation | 0.50x day | matched |
| White balance per light | day neutral r/g 0.995, b/g 0.989; night r/g 1.01; blue hour b/g 1.07 | day 1.01 / 1.00; night 0.99 / 1.04 | within 0.03 |
| Lateral CA (0.15 px at the corner) | 0.05 px in day photos (phones correct it; the 1.3 px at night is older DSLRs) | 0.06 px | matched; round 1 at 0.9 px measured 3x the photos |
| Sensor noise (ISO 64 day, 100 dusk/night, raised by the AE) | sigma 1.03 (day) and 1.08 (night) on a 0-255 scale, mid-tones | 0.70 day, 0.89 night (game off: 0.67 / 0.69) | under by about a third; round 1 had night at 21 (far too much) |
| Grain size (1.1 px correlation) | high/mid-frequency noise power 1.35 day, 1.96 night | 0.85 day, 0.72 night | still too coarse: the phone's grain is finer than ours |
| Vignette (0.32 at the corner, power 2.4) | edge/centre luma along rows 0.73 day | 0.87 (off 0.89) | content-limited: the photos' edges hold shade under awnings and crowds the game lacks, so this measure cannot isolate the lens; set by the paired change, left moderate |
| Contrast (0.42) | p95-p5 spread 231 day | 170 (off 184) | **not a camera gap**: see below |
| Highlight clipping | 7.7 % of pixels clip in day photos (sky, sunlit plaster) | 0.2 % | **not a camera gap**: see below |

The two rows the camera cannot close are lighting: at the exposure that matches the photos' mean, the
game's sky and sunlit facades never get bright enough to reach white, and its shade is not dark enough,
so the frame has 25 % less contrast range than a phone photo of the same street. More exposure would clip
them but brighten every other pixel past the photos. The fix is the scene's dynamic range (sky radiance,
sun-to-sky ratio, darker shade under awnings), owned by lighting; it is on the scoreboard.

Next values to try for the camera (not yet rendered and measured, so not applied): grain size 0.8 with
the per-pixel share raised, and shot noise about 2x.

### Video mode

Checked with a camera turning 0.6 degrees per rendered frame and `fixedFrameDt` 1/60 s (the driver's `pan`
option): the frame smears horizontally along the turn, about the width a 180 degree shutter at 30 fps gives
for a 36 degree/s pan. The rolling-shutter skew (22 ms readout) is in the shader but at this pan rate it
leans verticals by under 2 px over the frame height, too little to confirm in a still: not separately verified. On low the define is not set
and video mode is ignored (verified: low tier with `video: true` compiles with no PC_VIDEO, PC_FXAA, PC_CA or
PC_SHARPEN define and renders the cheap variant).

### Before and after

`docs/framematch/sheets/camera_v02_pagoda_2025b.jpg` (day), `camera_v04_pagoda_2026.jpg` (day) and
`camera_v11_night_road_2005.jpg` (night): the photo, the game with the stage off and on, 1:1 crops, and the
measures above per frame.

What the stage changed, honestly: night is the large change (the frame lifts from a murky 17-37 mean to the
photos' 30-60, with grain and a blue-grey night balance instead of a clean black); by day the change is
small at sheet size: a little brighter, softer colour in the highlights, visible grain in flat sky. It does
not change the score of any viewpoint: every frame still fails on people, clutter and buildings first.
