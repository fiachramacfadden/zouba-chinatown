# Scanned-material library: sources

Every texture in `public/textures/scan/` comes from a measured (photogrammetry / photo-scanned) PBR set
published under **CC0 1.0** (public domain) by Poly Haven (https://polyhaven.com/license) or ambientCG
(https://docs.ambientcg.com/license/). No other licence is used. Originals are not committed: their URLs are
below and `tools/scanmat/prep.py` fetches them again.

**Fetched 2026-12-09.** polyhaven.com, api.polyhaven.com, dl.polyhaven.org and ambientcg.com were refused by
this environment's network policy (proxy 403), so every set below was built from the CC0 1K files of the *same
assets* already in `public/textures/pbr` (logged in `CREDITS.md`). The 2K hero tier is therefore not built yet:
the high tier loads the 1K files until `python3 -I tools/scanmat/prep.py && node tools/scanmat/encode.mjs` is
run where those hosts are reachable (it fetches the 2K originals and writes the 2048 tier).

| Set | Used for | Asset | URL | Licence | Built from | Repeat, texel density | Files |
|---|---|---|---|---|---|---|---|
| `plaster` | shophouse lime plaster (painted over) | Poly Haven `painted_plaster_wall` | https://polyhaven.com/a/painted_plaster_wall | CC0 1.0 | repo-1k (1024x1024) | 2.4 m, 426.7 px/m | `1024/plaster_c.ktx2` `1024/plaster_n.ktx2` `1024/plaster_m.ktx2` `512/plaster_c.ktx2` `512/plaster_n.ktx2` `512/plaster_m.ktx2` |
| `pave_atlas` | the two paver sets packed side by side as the ground shader samples them (left PavingStones110, right PavingStones114; colour with AO baked, and normal XY + roughness) | ambientCG `PavingStones110 + PavingStones114` | https://ambientcg.com/view?id=PavingStones110 , https://ambientcg.com/view?id=PavingStones114 | CC0 1.0 | repo-1k (2048x1024) | 3.5 m, 292.6 px/m | `1024/pave_atlas_c.ktx2` `1024/pave_atlas_n.ktx2` `512/pave_atlas_c.ktx2` `512/pave_atlas_n.ktx2` |
| `asphalt` | carriageway asphalt aggregate | Poly Haven `asphalt_pit_lane` | https://polyhaven.com/a/asphalt_pit_lane | CC0 1.0 | repo-1k (1024x1024) | 2.0 m, 512 px/m | `1024/asphalt_c.ktx2` `1024/asphalt_n.ktx2` `1024/asphalt_m.ktx2` `512/asphalt_c.ktx2` `512/asphalt_n.ktx2` `512/asphalt_m.ktx2` |
| `kerb` | precast concrete kerbs and drain covers | ambientCG `Concrete034` | https://ambientcg.com/view?id=Concrete034 | CC0 1.0 | repo-1k (1024x512) | 2.0 m, 512 px/m | `1024/kerb_c.ktx2` `1024/kerb_n.ktx2` `1024/kerb_m.ktx2` `512/kerb_c.ktx2` `512/kerb_n.ktx2` `512/kerb_m.ktx2` |
| `clay_tile` | quarry and glazed floor tiles (five-foot ways, Maxwell floor): surface of one tile, laid on a grid in the shader | ambientCG `GlazedTerracotta001` | https://ambientcg.com/view?id=GlazedTerracotta001 | CC0 1.0 | repo-1k (1024x1024) | 1.2 m, 853.3 px/m | `1024/clay_tile_c.ktx2` `1024/clay_tile_n.ktx2` `1024/clay_tile_m.ktx2` `512/clay_tile_c.ktx2` `512/clay_tile_n.ktx2` `512/clay_tile_m.ktx2` |
| `steel` | brushed stainless steel (stall counters, hawker fittings) | ambientCG `Metal009` | https://ambientcg.com/view?id=Metal009 | CC0 1.0 | repo-1k (1024x1024) | 1.0 m, 1024 px/m | `1024/steel_c.ktx2` `1024/steel_n.ktx2` `1024/steel_m.ktx2` `512/steel_c.ktx2` `512/steel_n.ktx2` `512/steel_m.ktx2` |
| `timber` | painted timber (window shutters, doors) | ambientCG `PaintedWood005` | https://ambientcg.com/view?id=PaintedWood005 | CC0 1.0 | repo-1k (1024x1024) | 1.2 m, 853.3 px/m | `1024/timber_c.ktx2` `1024/timber_n.ktx2` `1024/timber_m.ktx2` `512/timber_c.ktx2` `512/timber_n.ktx2` `512/timber_m.ktx2` |
| `roof` | terracotta clay roof tiles | Poly Haven `clay_roof_tiles_02` | https://polyhaven.com/a/clay_roof_tiles_02 | CC0 1.0 | repo-1k (1024x1024) | 1.0 m, 1024 px/m | `1024/roof_c.ktx2` `1024/roof_n.ktx2` `1024/roof_m.ktx2` `512/roof_c.ktx2` `512/roof_n.ktx2` `512/roof_m.ktx2` |

## HDRI skies (not changed in this run)

The game's image-based light is still Poly Haven `kloofendal_48d_partly_cloudy_puresky` (CC0,
https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky, see `CREDITS.md`). A tropical-haze or overcast
Poly Haven sky (candidates in `tools/scanmat/materials.json`, `hdri_candidates`) could not be fetched or checked
here for the same reason (host refused); none is shipped until one has been downloaded, checked and logged
here with its URL.

## Tools

- `public/basis/basis_transcoder.js`, `.wasm`: the Basis Universal transcoder shipped with three.js r172
  (`three/examples/jsm/libs/basis`), Apache-2.0, Binomial LLC.
- Encoder (build time only, not shipped): `ktx2-encoder` 0.6.0 (MIT), Basis Universal (Apache-2.0).
