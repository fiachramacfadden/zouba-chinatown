# Renderer sheets (2026-12-09, branch am-renderer)

One sheet per view, medium tier, 1280 x 800, 26 mm lens: the WebGL frame before (`origin/am-integrate4`, three
0.172, FXAA), the WebGL frame after (three 0.187, temporal AA, phone-camera lens), the WebGPU frame after
(`?renderer=webgpu`: TSL post, GTAO, temporal AA) and the dated reference photo (look-only: named in the sheet, not
embedded; rebuild with `ZB_REFS=<refs-lookonly checkout> python3 tools/shots/renderer_sheet.py
docs/playbook/shots/renderer/sheet.json <out>` to see it beside the frames, and keep that copy local).
Under them, 200% nearest-neighbour crops of the marked region, the numbers, the score and the gap to 10, and the
"still differs" list worst first.

- `sheet_pagoda_midday_east.jpg`, `sheet_pagoda_dusk.jpg`, `sheet_maxwell_tables.jpg`, `sheet_south_bridge_rd.jpg`
- `frames/`: every frame of every run (before, WebGL low/medium/high, WebGPU low/medium/high) and its stats JSON
- `MEASURE.md`: fps, frame time, draw calls and memory for every tier on both paths (SwiftShader: relative only)
- `views.json`, `sheet.json`: the views and the sheet text; tools: `tools/shots/renderer.mjs`,
  `renderer_sheet.py`, `renderer_table.py`, `tone_stats.py`
- Notes on the renderer itself: `docs/tech/RENDERER.md`

No GPU was available: every frame was rendered by SwiftShader (CPU). WebGPU ran on SwiftShader's Vulkan in a headed
Chrome on a virtual display.

Scores (whole frame against the photo, 10 = indistinguishable): before 2 to 2.5, WebGL after 2.5 to 3, WebGPU after
2 to 2.5. The renderer work moves edges, lens and noise, not what is in the frame; the frames still fail the
whole-frame test mostly on content (people density, clutter, wear, light inside the shops) and on the tone stage
(no clipped highlights, saturation a third too high).

WebGPU high-tier frames (`frames/gpu_high_*`) are brighter than the others (SSGI intensity not yet tuned) and are
framed wider than the other runs at the same view (cause not found yet): compare them for edges and lighting
structure only.
