# Scanned-material library (`?scanMat=1`)

Measured CC0 PBR sets (Poly Haven, ambientCG) in place of the surfaces the game paints from noise or
canvases. Sources and licences: `docs/playbook/shots/scanmat/SOURCES.md`.

## Build

```
pip install numpy pillow scipy
npm i --prefix tools/scanmat                 # ktx2-encoder (Basis Universal, WASM)
python3 -I tools/scanmat/prep.py             # fetch 2K originals (or fall back to the 1K repo copies), normalise, tier
node tools/scanmat/encode.mjs                # KTX2 + mips -> public/textures/scan/<px>/, manifest.json, src/game/scanMatData.gen.ts
node tools/scanmat/budget.mjs                # GPU and download MB per tier
```

Originals and raw maps stay in `.cache/scanmat` (gitignored). Only KTX2 files are committed.
`prep.py --offline` skips the download; `--only a,b` (and `encode.mjs --only a,b`) rebuilds some sets.

## Format

Each set is three textures (`maps` in the manifest):

- `_c`: albedo, sRGB, ETC1S. Very low frequencies are half flattened so one repeat does not print.
- `_n`: OpenGL normal, UASTC + RDO + Zstandard.
- `_m`: AO, roughness and height in R, G and B, linear, ETC1S. This is three's ORM order for AO and roughness.

The exception is `pave_atlas`, which keeps the ground shader's two-texture atlas (colour, and normal XY plus
roughness) so the ground stays inside its sampler budget.

| Tier | px per repeat |
|---|---|
| high | 2048 |
| medium | 1024 |
| low | 512 |

A tier that was not built falls back to the next one down. Nothing is upscaled.

## Runtime (`src/game/scanMat.ts`)

- `scanSet(name)` gives uniform objects. They start as a 1x1 texture of the set's mean and are swapped for the
  KTX2 texture when it loads.
- `applyScan(mat, name, opts)` puts a set on any MeshStandardMaterial. It adds the albedo as a ratio to the
  scan's mean, so per-building colours, atlases and instance colours stay. It also adds AO, roughness and a
  derivative-frame normal. Hex-tiling and world macro variation are optional.
- `plasterize()` (facade kit), the asphalt and the ground shader use `SCAN_GLSL` directly.

Wired surfaces:

| Surface | Where |
|---|---|
| Shophouse and building plaster | every `plasterize` caller |
| Pagoda St and footpath pavers | `streetscape.ts` |
| Asphalt | `roadSurface.ts` |
| Kerbs and painted island kerbs | `streetscape.ts` |
| Five-foot-way tiles | `shophouses.ts` |
| Maxwell floor tiles and stainless | `maxwellHall.ts` |
| Timber louvred shutters | `shophouses.ts` |
| Clay roof tiles | `clayRoofMaterial` |

Grime, streaks, wet mode and the other weathering layers run after the scan, so they stay on top.

## Checks

- `node tools/scanmat/smoke.mjs` loads the game with the switch on. It reports shader failures, the loaded
  formats, GPU MB and draw calls.
- `tools/gates/texunits.mjs` with `ZB_QUERY=scanMat=1` checks the sampler budget.
- `node tools/scanmat/measure.mjs out.json medium,low` gives GPU texture MB and draw calls with and without
  the switch. It hooks WebGL allocations, so textures bound through `onBeforeCompile` uniforms are counted.
- Before and after sheets: `tools/scanmat/sheets.sh`, then `tools/scanmat/sheet.py`. Scores and lists are in
  `tools/scanmat/notes.json`.
