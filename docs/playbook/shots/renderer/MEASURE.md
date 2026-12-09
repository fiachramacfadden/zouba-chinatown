# Renderer measurements, both paths, every tier

Taken 2026-12-09 on this branch (`am-renderer`) with `tools/shots/renderer.mjs`, the four views of `views.json`,
1280 x 800, device pixel ratio 1, 26 mm lens, light as the view says. `before` is `origin/am-integrate4`
(three 0.172, FXAA) built and served from its own checkout. WebGPU runs are headed Chrome under `xvfb-run`
with SwiftShader's Vulkan (docs/tech/RENDERER.md); WebGL runs are headless Chrome with SwiftShader's GL.
One browser at a time; nothing else rendering.

**Read these as relative numbers only.** There is no GPU on this machine: everything is CPU-rendered by
SwiftShader, so every frame takes 3 to 14 seconds. They are upper bounds on cost and say nothing about the
absolute frame rate on a GPU. The GPU check found GPU memory on Metal about 2.5 times lower than SwiftShader's GPU
process: divide the "GPU proc" column by about 2.5 for a first estimate (still to be measured on a GPU).

- fps, p50 and p95 are over the frames drawn in an 8 s window after the view settled (16 frames drawn there
  first; 6 or 7 frames measured, so p95 is close to the slowest frame).
- draw calls and triangles are per frame, all passes (scene, shadow maps, post).
- heap: the page's JS heap. GPU proc / renderer: RSS of Chrome's GPU and renderer processes.
- WebGPU high: SSGI on, SSR off (see RENDERER.md). The high run with SSR on drew black frames and is not
  reported; an earlier high run failed most pipelines on the 32-byte attachment limit and is not reported.

## Summary (medium tier, mean of the four views)

| path | fps | p50 ms | draw calls | GPU proc MB | heap MB |
|---|---|---|---|---|---|
| WebGL before (integrate4) | 0.22 | 4544 | 1506 | 4374 | 857 |
| WebGL after (TRAA) | 0.21 | 4913 | 1498 | 4351 | 865 |
| WebGPU after (GTAO, TRAA) | 0.14 | 8189 | 2181 | 4321 | 941 |
| WebGL after, low | 0.24 | 4306 | 1336 | 3623 | 727 |
| WebGPU after, low | 0.13 | 8091 | 2027 | 3968 | 842 |
| WebGL after, high | 0.20 | 5148 | 1540 | 4622 | 890 |
| WebGPU after, high (SSGI) | 0.11 | 9742 | 2237 | 4543 | 954 |

What the numbers say:
- WebGL after against before, medium: same draw calls, triangles and memory; median frame time 5 to 8% higher (4544
  against 4650 ms in the first run, 4913 ms in the re-shoot, during part of which another browser was running on the
  machine): the TRAA resolve and copy, the lens and the edge-colour taps.
- WebGPU against WebGL at the same tier: 1.75 to 1.9 times the frame time on SwiftShader, about 45% more draw
  calls (counted the same way; the cause is not analysed yet), 5 to 15% more JS heap, GPU-process memory within
  10% either way. SwiftShader's WebGPU is a far less optimised path than its GL, so this does not predict a real
  GPU, where it has to be measured.
- Not one tier is inside the budgets in docs/perf/BUDGETS.md on this machine; that was already true before.

## All runs

The WebGL medium after run was re-shot after the DFG fix (shaderCompat.ts); WebGL low and high after are from
before it (the parked cars drew nothing in those frames: one fewer draw per fleet chunk, otherwise the same).

| run | view | path | tier | aa | frames | fps | p50 ms | p95 ms | draw calls | tris (M) | heap MB | GPU proc MB | renderer MB | skipped on WebGPU |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| before | pagoda_midday_east | webgl | medium | default | 7 | 0.24 | 4219 | 4373 | 772 | 5.22 | 887 | 4134 | 3133 |  |
| before | pagoda_dusk | webgl | medium | default | 7 | 0.23 | 4346 | 4586 | 858 | 5.32 | 802 | 4284 | 2647 |  |
| before | maxwell_tables | webgl | medium | default | 7 | 0.18 | 5411 | 6852 | 2245 | 6.13 | 901 | 4541 | 2827 |  |
| before | south_bridge_rd | webgl | medium | default | 7 | 0.24 | 4198 | 4454 | 2151 | 6.24 | 839 | 4538 | 2734 |  |
| gl_low | pagoda_midday_east | webgl | low | default | 7 | 0.23 | 4368 | 5018 | 662 | 3.85 | 762 | 3416 | 2857 |  |
| gl_low | pagoda_dusk | webgl | low | default | 7 | 0.25 | 4071 | 4672 | 723 | 4.23 | 667 | 3546 | 2476 |  |
| gl_low | maxwell_tables | webgl | low | default | 7 | 0.2 | 5031 | 5652 | 1954 | 5.04 | 773 | 3753 | 2632 |  |
| gl_low | south_bridge_rd | webgl | low | default | 7 | 0.27 | 3752 | 3930 | 2005 | 5.01 | 705 | 3778 | 2548 |  |
| gl_medium | pagoda_midday_east | webgl | medium | default | 7 | 0.23 | 4277 | 4487 | 774 | 5.22 | 902 | 4088 | 3146 |  |
| gl_medium | pagoda_dusk | webgl | medium | default | 7 | 0.19 | 5401 | 5881 | 818 | 4.87 | 803 | 4263 | 2652 |  |
| gl_medium | maxwell_tables | webgl | medium | default | 7 | 0.18 | 5541 | 5636 | 2247 | 6.13 | 907 | 4522 | 2822 |  |
| gl_medium | south_bridge_rd | webgl | medium | default | 7 | 0.23 | 4433 | 4616 | 2155 | 6.25 | 849 | 4531 | 2734 |  |
| gl_high | pagoda_midday_east | webgl | high | default | 7 | 0.2 | 4916 | 5404 | 761 | 4.84 | 903 | 4331 | 3236 |  |
| gl_high | pagoda_dusk | webgl | high | default | 7 | 0.21 | 4679 | 5280 | 840 | 4.96 | 837 | 4509 | 2791 |  |
| gl_high | maxwell_tables | webgl | high | default | 7 | 0.16 | 6610 | 7017 | 2256 | 6.55 | 876 | 4817 | 2889 |  |
| gl_high | south_bridge_rd | webgl | high | default | 7 | 0.23 | 4386 | 4658 | 2301 | 6.63 | 943 | 4833 | 2969 |  |
| gpu_low | pagoda_midday_east | webgpu | low | default | 6 | 0.16 | 6257 | 6550 | 993 | 5.65 | 835 | 3209 | 2459 | crashSmoke, hallShafts, crashFire, tyreSmoke, obj:signalGlow, hawkerSteam |
| gpu_low | pagoda_dusk | webgpu | low | default | 6 | 0.1 | 10234 | 10815 | 1007 | 5.66 | 836 | 3846 | 2402 | crashSmoke, hallShafts, crashFire, tyreSmoke, obj:signalGlow, hawkerSteam, (unnamed), lampHaze |
| gpu_low | maxwell_tables | webgpu | low | default | 6 | 0.11 | 9090 | 9534 | 2762 | 5.97 | 846 | 4282 | 2433 | crashSmoke, hallShafts, crashFire, tyreSmoke, obj:signalGlow, hawkerSteam, (unnamed), lampHaze, hallShaftPatches |
| gpu_low | south_bridge_rd | webgpu | low | default | 7 | 0.15 | 6784 | 7391 | 3346 | 6.51 | 853 | 4535 | 2482 | crashSmoke, hallShafts, crashFire, tyreSmoke, obj:signalGlow, hawkerSteam, (unnamed), lampHaze, hallShaftPatches |
| gpu_medium | pagoda_midday_east | webgpu | medium | default | 6 | 0.2 | 5982 | 5994 | 1050 | 6.52 | 933 | 3498 | 2642 | crashSmoke, hallShafts, crashFire, tyreSmoke, obj:signalGlow, hawkerSteam |
| gpu_medium | pagoda_dusk | webgpu | medium | default | 6 | 0.1 | 10093 | 10325 | 1102 | 6.57 | 917 | 4190 | 2552 | crashSmoke, hallShafts, crashFire, tyreSmoke, obj:signalGlow, hawkerSteam, (unnamed), lampHaze |
| gpu_medium | maxwell_tables | webgpu | medium | default | 6 | 0.11 | 9483 | 9883 | 3096 | 7.03 | 957 | 4680 | 2678 | crashSmoke, hallShafts, crashFire, tyreSmoke, obj:signalGlow, hawkerSteam, (unnamed), lampHaze, hallShaftPatches |
| gpu_medium | south_bridge_rd | webgpu | medium | default | 7 | 0.14 | 7198 | 7824 | 3476 | 7.21 | 956 | 4917 | 2750 | crashSmoke, hallShafts, crashFire, tyreSmoke, obj:signalGlow, hawkerSteam, (unnamed), lampHaze, hallShaftPatches |
| gpu_high | pagoda_midday_east | webgpu | high | default | 6 | 0.16 | 7365 | 7641 | 1065 | 6.54 | 942 | 3656 | 2684 | crashSmoke, hallShafts, crashFire, tyreSmoke, obj:signalGlow, hawkerSteam |
| gpu_high | pagoda_dusk | webgpu | high | default | 6 | 0.09 | 11545 | 11596 | 1114 | 6.58 | 932 | 4346 | 2663 | crashSmoke, hallShafts, crashFire, tyreSmoke, obj:signalGlow, hawkerSteam, (unnamed), lampHaze |
| gpu_high | maxwell_tables | webgpu | high | default | 6 | 0.08 | 12051 | 12146 | 3184 | 7.84 | 956 | 4934 | 2712 | crashSmoke, hallShafts, crashFire, tyreSmoke, obj:signalGlow, hawkerSteam, (unnamed), lampHaze, hallShaftPatches |
| gpu_high | south_bridge_rd | webgpu | high | default | 7 | 0.12 | 8009 | 8338 | 3585 | 7.5 | 984 | 5235 | 2774 | crashSmoke, hallShafts, crashFire, tyreSmoke, obj:signalGlow, hawkerSteam, (unnamed), lampHaze, hallShaftPatches |
