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
   -> high: SSGI (2 slices x 8 steps, temporal) + SSR; medium: GTAO (half resolution); low: none
   -> TRAA (per-pixel velocity, so moving people and cars reproject) -> lens distortion + edge CA -> bloom over
   the clip point -> tone curve and sRGB -> picture profile (same S-curve, warm highlights, saturation and
   vignette as the WebGL fused pass) -> sensor grain -> sharpen.

## Not done, or not drawn yet on WebGPU (worst first)

- **Every GLSL hook is ignored by the WebGPU renderer.** The world-AO / GI chunk (`worldAO.ts` patches
  `THREE.ShaderChunk`: sky visibility field, baked GI volume, far-sun shadows, room and hall light, people's
  contact shade, wetness, SSR alpha) and the 80-odd `onBeforeCompile` hooks (road surface, facades, signs,
  lamps, people's skin and hair, crash damage) do not apply: materials draw as their plain three.js parameters.
  The bakes themselves (world AO, lantern glow, GI volumes, the hall probe) are GLSL and are skipped. This is
  the main reason the WebGPU frame looks flatter than the WebGL one at the same tier, SSGI notwithstanding.
  Next increment: port the world-AO and GI-volume sampling to a TSL node assigned to every lit material
  (`material.aoNode` / an indirect-light node), fed by the WebGL bakes read back once.
- **ShaderMaterial / RawShaderMaterial meshes are hidden on WebGPU** (lamp haze, hall light shafts, steam,
  crash and drive effects, signal lens digits, the fallback sky dome): `WebGPUPipeline.hidden` lists them. The
  photo sky is ported (TSL node material).
- On WebGPU: no metered exposure yet (the engine falls back to its roof estimate), no photo mode (the path
  tracer is WebGL), no shader warm-up (pipelines build on first use), no page-copy release of uploaded textures
  and geometry, shop-room far cards not baked, high-detail people maps not streamed.
- Photo mode on three 0.187 was not re-verified (three-gpu-pathtracer 0.0.23).
- Speed blur is a WebGL-only effect for now (the uniform exists on WebGPU and is not used).
