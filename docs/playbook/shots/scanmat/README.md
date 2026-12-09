# Scanned materials (`?scanMat=1`): before / after, 2026-12-09

Branch `am-scanmat` was cut from `am-integrate4`. The build is the same for both columns; "after" adds
`?scanMat=1`. Captures are from SwiftShader (no GPU), tier high, 1280x800, with no Google 3D tiles. Views are
in `tools/scanmat/views.json`. The comparison photos come from `refs-lookonly`; they are look-only and appear
only as crops inside these sheets. Sources and licences: [SOURCES.md](SOURCES.md). Method:
`tools/scanmat/README.md`.

| Sheet | View | Photo (date) | Score before -> after | Gap to 10 |
|---|---|---|---|---|
| [pagodaE](pagodaE.jpg) | Pagoda St, midday, looking east, eye 1.7 m | Pagoda Street 2025 (01), 2025-02-24 | 3 -> 3 | 7 |
| [trengganu](trengganu.jpg) | Pagoda / Trengganu St corner | Pagoda Street 2025 (03), 2025-02-24 | 3 -> 3 | 7 |
| [sbr](sbr.jpg) | South Bridge Rd from the footpath | Pagoda Street 2019 4515, 2019-11-04 | 4 -> 4 | 6 |
| [maxwellTable](maxwellTable.jpg) | Maxwell Food Centre, among the tables | Maxwell Food Centre 2024 (05), 2024-05-14 | 3 -> 3 | 7 |
| [ffw150](ffw150.jpg) | Five-foot way, eye 1.5 m | Singapore 2014-01-25 | 3 -> 3 | 7 |
| [ffw30](ffw30.jpg) | Five-foot way, eye 30 cm | Five foot way in Chinatown, 2012-10-17 | 2 -> 2 | 8 |

All six on one page: [overview.jpg](overview.jpg).

## Verdict

**No whole-frame score moved.** The scans are visible up close:

- the column plaster gets cavity and tonal relief;
- the tiles get glaze mottle and a normal response instead of reading as a flat print;
- the Maxwell floor gets per-tile variation;
- the asphalt's 2 m repeat no longer lines up.

At street distance, though, the frames are hard to tell apart. Mean absolute pixel change per view was 3 to
9 levels out of 255, with 10 to 23% of pixels moving by more than 8.

What makes these frames read as CG is mostly not the surface textures. In order:

1. Empty streets and empty stalls.
2. Clean geometry with no clutter, services or wear.
3. A saturated sky and hard, flat light.
4. No camera look.

Most surfaces were already Poly Haven / ambientCG scans at 1K (plaster, roof, pavers, asphalt). Before this
work they were applied as faint modulators over flat colour.

## Memory and draw calls

Measured with `tools/scanmat/measure.mjs`: one fixed view on Pagoda St, SwiftShader, with WebGL texture
allocations hooked.

| Tier | | Draw calls | Triangles | GL texture MB | of which compressed | Scan library MB (GPU) |
|---|---|---|---|---|---|---|
| medium | before | 896 | 4.80 M | 1418 | 0 | - |
| medium | after | 896 | 4.80 M | 1351 | 27 | 31.3 (23 textures, 1024 px) |
| low | before | 839 | 4.16 M | 1088 | 0 | - |
| low | after | 839 | 4.16 M | 1020 | 7 | 7.8 (23 textures, 512 px) |

Draw calls do not change: the swap adds no meshes, only samplers. GPU textures go down: -67 MB on medium, -68 MB on low.
The JPG and canvas textures that the switch no longer loads cost more as uncompressed RGBA8 than the
compressed scans do.

- **Page copy.** The KTX2 mip data is still held in the page after upload, about the same size as the GPU
  copy, roughly 31 MB on medium.
- **Sampler budget.** The texunits gate passes with the switch on: 1541 materials, at most 16 samplers in one
  program, and the only programs at 16 are pre-existing lorry materials.

### Library size per tier

From `node tools/scanmat/budget.mjs`. Worst case assumes 1 byte per texel; best case assumes ETC1S as BC1/ETC1.

| Tier | Resolution | GPU MB, worst | GPU MB, best | Download MB |
|---|---|---|---|---|
| high | 1024 (2K originals not fetched yet) | 31.3 | 21.3 | 9.2 |
| medium | 1024 | 31.3 | 21.3 | 9.2 |
| low | 512 | 7.8 | 5.3 | 2.4 |

At 2K the high tier would be about 125 MB worst case. All tiers are a small share of the 1.2 / 2.5 / 4 GB
budgets. Those budgets are exceeded by the game as a whole, not by this library.
