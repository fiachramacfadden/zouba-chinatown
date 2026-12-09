# Renderer and camera

State as of 2026-12-09, branch `am-renderer` (cut from `am-integrate4`, with `am-realism` merged).
Sheets: `docs/playbook/shots/renderer/`. Measurements: `docs/playbook/shots/renderer/MEASURE.md`.

## What changed

1. **three.js 0.172 -> 0.187** (latest release, 2026-10-30), `@types/three` to match.
   Breaking changes fixed on the WebGL path:
   - `THREE.Source` is now `TextureSource<T>` (generic); `Texture.image` is `unknown` in the types.
   - `SMAAPass` takes no size arguments (it sizes itself from the composer).
   - `RGBELoader` is deprecated (r180): `HDRLoader` everywhere (sky, GI bake, photo mode).
   - `PCFSoftShadowMap` was removed (r182): `PCFShadowMap`, which is now the filtered one.
   - `THREE.Clock` is deprecated (r183): the engine's frame clock runs on `THREE.Timer`.
   - The car crash-damage shader's helpers are renamed `zbCarHash` / `zbCarHashG` / `zbCarNoise`
     (`drive/crashDamage.ts`). The world-AO chunk (`worldAO.ts`, patched into every lit material) defines
     `zbHash` / `zbNoise` too; GLSL allows the overload by argument type, but two stacked hooks defining the same
     name with the same signature is a compile failure that draws nothing, so the car's are now unique.
   - Checked on SwiftShader after the upgrade at medium: no shader compile or link errors, no page errors, 470
     programs. Remaining console warnings are not from the upgrade (the "texture marked for update but no image
     data" warnings come from the page-copy release in `gpuMemory.ts`, as before).
   - `three-gpu-pathtracer` 0.0.23 and `three-mesh-bvh` 0.7.8 are kept: 0.0.30 needs `three-mesh-bvh` 0.10 and
     photo mode deep-imports both. Photo mode was not re-verified on 0.187 in this round (see "Not done").

2. **Temporal anti-aliasing on the WebGL path** (`traaPass.ts`), medium and high (where the AO pass gives a
   depth buffer). Halton (2,3) sub-pixel jitter of the projection over 8 frames; the resolve reprojects last
   frame with the depth buffer, clips the history to the YCoCg variance box of the 3x3 neighbourhood, fetches the
   history with a 5-tap Catmull-Rom filter and blends about a tenth of the new frame in (more when the history
   moved far or had to be clipped hard). FXAA (medium) and SMAA (high) are off while it runs; the output pass's
   sharpening is raised to make up for the softening (CAS 0.55 -> 0.75 on medium, unsharp 0.32 -> 0.45 on
   high). Low keeps no AA (no depth there). `?aa=spatial` restores FXAA/SMAA for A/B.
   Limitation: reprojection is camera-only (no per-object velocity on WebGL); moving people and cars rely on the
   variance clip, which costs them a little sharpness rather than ghosting.

3. **Physical camera** (`renderPipeline.ts LENS`, both paths):
   - 26 mm equivalent lens (a phone's main camera, what the dated photos were taken with): on foot the camera's
     vertical field of view is `lensFovY(26, aspect)` (46.8 deg at 16:10, 42.5 deg at 16:9; it was a fixed 48),
     widening with speed as before.
   - Exposure: the existing metered eye adaptation (`am-realism`: log-average luminance of the HDR frame, centre
     weighted, read back without stalling, adapting over about 0.7 s) is kept as the exposure source.
   - Barrel distortion k1 = 0.025 on the half-diagonal (about 1% at the corners, what is left after a phone's own
     correction), with the crop that keeps the frame full.
   - Lateral chromatic aberration only towards the frame edge (r^2 falloff, zero in the middle): high had it,
     medium now too.
   - Sensor-like noise: luminance only, one pixel in size whatever the resolution, shot noise growing with the
     square root of the signal over a read-noise floor (was a value hash at a fixed 1024 grid).
   - Bloom threshold is the sensor's clip point at the current exposure (`bloomClip / exposure`), so what blooms
     changes with the eye adaptation as in a real camera.
   - Depth of field stays in photo mode only (the path tracer's thin lens); none in play.

4. **WebGPU path** behind `?renderer=webgpu` (`webgpu/choose.ts`, `webgpu/webgpuPipeline.ts`). The renderer is
   chosen and the WebGPU device initialised before the engine is created. Fallback to the existing WebGL path
   when there is no `navigator.gpu`, no adapter, the device fails, or three's renderer drops to its own WebGL2
   backend; the reason is in `window.__zbRenderer` and the console. The WebGPU code and TSL nodes are a separate
   chunk (`three-webgpu`, 0.7 MB) loaded only on that path. Post chain (TSL nodes):
   scene pass with MRT (colour, velocity, normals; on high also diffuse colour and metalness/roughness)
   -> high: SSGI (2 slices x 8 steps, temporal); SSR built but off by default (see below); medium: GTAO (half
   resolution); low: none
   -> TRAA (per-pixel velocity, so moving people and cars reproject) -> lens distortion + edge CA -> bloom over
   the clip point -> tone curve and sRGB -> picture profile (same S-curve, warm highlights, saturation and
   vignette as the WebGL fused pass) -> sensor grain -> sharpen.

5. **Tone curve: Khronos PBR Neutral stays** (chosen against the dated photos, not by taste). Same session, same
   frames, WebGL medium, `TONES=agx,neutral` in `tools/shots/renderer.mjs`, statistics from
   `tools/shots/tone_stats.py` (street only: top 12% and the HUD margins left out; sRGB luminance of 255):

   | frame | p5 | p25 | p50 | p75 | p95 | saturation | sat. of brightest fifth |
   |---|---|---|---|---|---|---|---|
   | Pagoda St, Neutral | 6 | 32 | 81 | 160 | 198 | 0.43 | 0.11 |
   | Pagoda St, AgX | 8 | 64 | 122 | 174 | 194 | 0.29 | 0.06 |
   | photos Pagoda St 2025-02-24 (01-03) | 9-16 | 36-45 | 91-105 | 160-166 | 223-254 | 0.21-0.30 | 0.05-0.11 |
   | Maxwell tables, Neutral | 13 | 65 | 92 | 119 | 168 | 0.50 | 0.27 |
   | Maxwell tables, AgX | 35 | 105 | 131 | 149 | 177 | 0.30 | 0.16 |
   | photo hawker_maxwell_01 | 15 | 43 | 71 | 114 | 247 | 0.36 | 0.14 |
   | South Bridge Rd, Neutral | 3 | 35 | 77 | 112 | 215 | 0.30 | 0.24 |
   | South Bridge Rd, AgX | 21 | 73 | 120 | 142 | 213 | 0.18 | 0.10 |
   | photo BTRTM from Maxwell MRT (2025) | 2 | 23 | 99 | 144 | 234 | 0.38 | 0.10 |

   AgX (at its exposure match of 1.2) lifts the shadows and compresses the range: Maxwell's darkest 5% sit at 35
   against the photo's 15, and no frame reaches the photos' p95. Lowering its gain moves the mids but keeps the
   flat range. Neutral's distribution matches the photos in all three views. What Neutral gets wrong is
   saturation (0.41 mean against 0.30, and coloured highlights where the photos go to white): that is the
   picture-profile stage after the curve (`uSat` 1.12 and the warm split tone), which belongs to the frame-match
   job, so it is reported here and not changed. `?tone=agx` stays for look-dev.
   Both curves leave p95 30-50 levels under the photos: the frames have no clipped whites (sky, sunlit white
   walls, phone-camera highlight clipping of 4-7% of the frame). Also for the frame-match stage.

## Running WebGPU without a GPU (this machine)

- Headless Chrome loses the WebGPU device on SwiftShader ("A valid external Instance reference no longer exists",
  also with a bare WebGPU page, no three.js): run headed on a virtual display (`xvfb-run`) with
  `--enable-unsafe-webgpu --enable-features=Vulkan --use-vulkan=swiftshader --use-webgpu-adapter=swiftshader`.
- Without `--disable-gpu-watchdog` the device is lost while SwiftShader compiles the street's pipelines (minutes).
- `xvfb-run` overwrites an environment variable named `ARGS`: pass Chrome flags under another name.
- `tools/shots/renderer.mjs` does all of this when `RENDERER=webgpu ZB_SOFTWARE_GL=1` and `DISPLAY` is set.
- On a real GPU none of this applies; if the device is lost there, the page reloads on WebGL
  (`?renderer=webgl&gpuLost=1`, once per tab session).

## Not done, or not drawn yet on WebGPU (worst first)

- WebGPU high: the frames are brighter than WebGL high (SSGI `giIntensity` 3 is too strong next to the IBL) and come
  out framed wider than the other runs at the same view; cause not found yet.
- **SSR on WebGPU is off** (`?ssr=1` to test): with three 0.187's `SSRNode` in this graph the whole frame went black
  on SwiftShader with no error (probably NaN carried through the TRAA history). Not verified on a GPU. The WebGL
  path keeps its own SSR on high.
- WebGPU allows 32 bytes of colour attachments per sample: the high tier's scene pass packs metalness into the normal
  target's alpha and roughness into the diffuse target's alpha (24 bytes). With separate targets (40 bytes) every lit
  material's pipeline failed to build and only about a third of the draws ran.
- **WebGL TRAA ghosts on fast-moving vehicles**: reprojection follows the camera only. Visible on the bus lettering
  at SwiftShader's 0.2 fps (about a metre of travel a frame); at 60 fps it is about 2 cm a frame and the variance
  clip mostly hides it, but it is not verified on a GPU. Fix: a velocity target for moving and skinned meshes.

- **Every GLSL hook is ignored by the WebGPU renderer.** The world-AO / GI chunk (`worldAO.ts` patches
  `THREE.ShaderChunk`: sky visibility field, baked GI volume, far-sun shadows, room and hall light, people's
  contact shade, wetness, SSR alpha) and the 80-odd `onBeforeCompile` hooks (road surface, facades, signs,
  lamps, people's skin and hair, crash damage) do not apply: materials draw as their plain three.js parameters.
  The bakes themselves (world AO, lantern glow, GI volumes, the hall probe) are GLSL and are skipped. This is
  the main reason the WebGPU frame looks flatter than the WebGL one at the same tier, SSGI notwithstanding.
  Next increment: port the world-AO and GI-volume sampling to a TSL node assigned to every lit material
  (`material.aoNode` / an indirect-light node), fed by the WebGL bakes read back once.
- **Ported so far** (`webgpu/ports.ts` registry, TSL in `webgpuPipeline.ts portMaterial`): the paving (road mask
  and its discard, grey footpath, terracotta, Pagoda St grey; not the drains, inlays, plaza slabs or bump) and the
  asphalt (aggregate and macro tone; not the wheel tracks, oil, cracks, patches or gutter). Before the paving
  port the pavement material covered the roads white (its GLSL discards where the road mask is).
- **ShaderMaterial / RawShaderMaterial meshes are skipped on WebGPU** (lamp haze, hall light shafts, steam,
  crash and drive effects, signal glow): every draw, the scene's and the shadow maps', goes through a filter on
  `renderer.renderObject`; `WebGPUPipeline.hidden` names them. The photo sky is ported (TSL node material).
- On WebGPU: no photo mode (the path tracer is WebGL), no shader warm-up (pipelines build on first use: the
  first frame at a new place stalls for seconds), no page-copy release of uploaded textures and geometry
  (more memory than WebGL), shop-room far cards not baked, high-detail people maps not streamed. Eye adaptation
  is metered (same meter as WebGL, read back asynchronously).
- Photo mode on three 0.187 was not re-verified (three-gpu-pathtracer 0.0.23).
- Speed blur is a WebGL-only effect for now (the uniform exists on WebGPU and is not used).

## Gates (2026-12-09, this machine: no GPU, SwiftShader, about 0.2 frames a second)

Run on this branch's build and, for comparison, on `origin/am-integrate4` built and served from its own checkout,
both with `ZB_SOFTWARE_GL=1 ZB_GATE_LIMIT=2400`:

| gate | this branch | am-integrate4 (before) |
|---|---|---|
| `npx tsc --noEmit`, `validate:lexicon`, `test:quiz-gate`, `build` | pass | pass |
| texunits | **pass** (failed on 17 samplers before the DFG fix in `shaderCompat.ts`) | did not finish here |
| boot | pass | not run |
| openA / openB / openC / openD | fail 8 / 9 / 11 / 30 | fail 8 / 9 / 12 / 31 |
| jack_all | script error in setup (`reading 'group'`) | the same |
| learn | fail 13 | fail 14 |
| order | protocol timeout | the same |
| first10 | fail 23 | fail 23 |
| bus_ride | script error (`reading 'v'`) | the same |
| lessons, radio, story | no WebGL context (these test scripts launch Chrome without the software-GL flags) | lessons, radio: the same; story: not finished here |

Every gameplay gate fails the same way on the base build: the checks are timed for a real GPU ("walk 0.1 m in
1.2 s", "in the car within 2.5 s") and this machine draws a frame every 4 to 5 seconds. No gate reported a shader
compile error or a page error on this branch. **The gameplay gates have not been seen to pass on this branch: they
must be run on a machine with a GPU before merging.**
