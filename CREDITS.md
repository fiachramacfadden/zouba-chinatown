# Credits

All third-party textures and HDRIs in this project are CC0 (public domain). Libraries are listed with their licences.

<!-- NOTE: this file was rebuilt at 21:20 after an accidental overwrite. Sections other than
     "HDRI / sky" and "Libraries" are reconstructed from code comments; owners please re-check
     the exact asset IDs. -->

## Radio music

- `public/radio/*`: all in-car radio music and jingles are original to ZǒuBa, synthesised in code by `tools/radio/render.ts`. There are no third-party recordings or samples. The public-domain melodies are 茉莉花 (traditional), 送别 (J. P. Ordway 1851, lyrics Li Shutong 1915) and 两只老虎 (Frère Jacques, traditional); everything else is original. Per-track record: `public/data/open/SOURCES.md`, "In-car radio music". In game: Phone > Settings > Music credits.

## Textures

- `public/textures/pbr/asphalt_*`, `brick_walk_*`, `granite_walk_*`, `plaster_*`, `roof_tile_*`: Poly Haven, CC0. https://polyhaven.com/textures
- `public/textures/pbr/facade_plaster_diff.jpg`, `facade_plaster_nor_gl.jpg`, `facade_plaster_rough.jpg`: Poly Haven `painted_plaster_wall` (1K JPG diff / nor_gl / rough, re-encoded), CC0. https://polyhaven.com/a/painted_plaster_wall
- `public/textures/pbr/clay_roof_diff.jpg`, `clay_roof_nor_gl.jpg`, `clay_roof_rough.jpg`: Poly Haven `clay_roof_tiles_02` (1K JPG diff / nor_gl / rough, re-encoded), CC0. https://polyhaven.com/a/clay_roof_tiles_02
- Peranakan tile, shop-interior shelving and louvre-shutter assets are generated procedurally in `src/game/facadeKit.ts` (no third-party files).
- `public/textures/pbr/tpl_*` (temples: Buddha Tooth Relic Temple, Thian Hock Keng, Sri Mariamman): ambientCG 1K-JPG sets, CC0. Each set is Color / NormalGL / Roughness resized to 1024 and re-encoded as `_diff` / `_nor` / `_rough`. Sets marked "greyscale" have the colour map desaturated so it can be tinted per vertex.
  - `tpl_granite_*`: ambientCG `Granite005A`, https://ambientcg.com/view?id=Granite005A (plinths, steps, columns, lions)
  - `tpl_goldleaf_*`: ambientCG `Foil002`, greyscale, https://ambientcg.com/view?id=Foil002 (gold leaf, metallic)
  - `tpl_timber_*`: ambientCG `Wood066`, https://ambientcg.com/view?id=Wood066 (carved timber)
  - `tpl_lacquer_dark_*`: ambientCG `PaintedWood005`, https://ambientcg.com/view?id=PaintedWood005 (dark lacquered timber)
  - `tpl_paint_*`: ambientCG `Paint004`, greyscale, https://ambientcg.com/view?id=Paint004 (red lacquer, painted gopuram figures)
  - `tpl_render_*`: ambientCG `PaintedPlaster017`, greyscale, https://ambientcg.com/view?id=PaintedPlaster017 (weathered plaster and render)
  - `tpl_terracotta_*`: ambientCG `GlazedTerracotta001`, https://ambientcg.com/view?id=GlazedTerracotta001 (terracotta)
  - `tpl_tile_glaze_*`: ambientCG `RoofingTiles013A` (normal map only), https://ambientcg.com/view?id=RoofingTiles013A (glazed roof tile surface)
- `public/textures/pbr/civ_*` (civic landmarks): ambientCG 1K-JPG sets, CC0; AO baked into the colour map, roughness downsampled.
  - `civ_brick_*`: ambientCG `Bricks059`, https://ambientcg.com/view?id=Bricks059 (Jinrikisha Station brick)
  - `civ_render_*`: ambientCG `PaintedPlaster017`, https://ambientcg.com/view?id=PaintedPlaster017 (white, cream, mint and pink render)
  - `civ_concrete_*`: ambientCG `Concrete034`, https://ambientcg.com/view?id=Concrete034 (precast concrete, plinths)
  - `civ_metal_*`: ambientCG `Metal009`, https://ambientcg.com/view?id=Metal009 (brushed aluminium cladding, MRT exits)
  - `civ_grass_*`: ambientCG `Grass004`, https://ambientcg.com/view?id=Grass004 (lawns and parks)
  - `civ_terrazzo_*`: ambientCG `Terrazzo009`, https://ambientcg.com/view?id=Terrazzo009 (station floors)
- `public/textures/pbr/asphalt_fine.jpg`, `asphalt_fine_nor.jpg`: Poly Haven `asphalt_pit_lane` by Dimitrios Savva (1K JPG diff / nor_gl / rough / disp), CC0. https://polyhaven.com/a/asphalt_pit_lane. Repacked by `tools/gen_road_maps.py`: R = aggregate tone with the low-frequency blotches removed, G = roughness, B = height.
- `public/textures/pbr/road_damage.webp`: crack, sealed-crack and patch-repair distance fields, generated procedurally by `tools/gen_road_maps.py` (no third-party content).
- `public/textures/foliage/*`: leaf-cluster atlases composited from ambientCG leaf scans, CC0. https://ambientcg.com

## HDRI / sky

- **Kloppenheim 03 (Pure Sky)** by Greg Zaal (original) and Jarod Guest (sky edits), Poly Haven, CC0.
  https://polyhaven.com/a/kloppenheim_03_puresky
  - `public/textures/env_kloppenheim_03_1k.hdr`: the 1K HDR, used for image-based lighting (PMREM). The sun is clamped when it loads and the map is rotated to match the game's sun direction.
  - `public/textures/sky_kloppenheim_03_top.jpg`: the upper hemisphere of Poly Haven's tonemapped JPG, downscaled to 4096x1024 and used as the visible sky (desaturated and hazed in the sky shader).

## Libraries

- **three.js**, MIT. https://threejs.org
- **3d-tiles-renderer**, Apache-2.0. https://github.com/NASA-AMMOS/3DTilesRendererJS
- **N8AO** (screen-space ambient occlusion) by N8python, ISC. https://github.com/N8python/n8ao
- **postprocessing** (peer dependency of N8AO) by Raoul van Rüschen, Zlib. https://github.com/pmndrs/postprocessing

## People (public/models/casual_*.glb, public/models/anims/*)

| Asset | Source | Licence |
|---|---|---|
| casual_male.glb, casual_male_2.glb, casual_female.glb | [Ready Player Me](https://readyplayer.me) avatars | Ready Player Me terms of use (avatars may be used in apps and games) |
| anims/m_*.glb, anims/f_*.glb | Ready Player Me animation library (Mixamo-compatible rig) | Ready Player Me terms of use |

No extra model files are used for crowd variety. Clothing prints (floral, batik, stripes, checks, jersey),
hairstyles (bob, bun, ponytail, perm, tudung), glasses and props (phones, totes, plastic bags, umbrellas,
backpacks, lanyards, market trolleys) are generated in code in `src/game/peopleLook.ts`.

## Street trees and shrubs (public/textures/foliage/*)

Leaf-cluster atlases composited from [ambientCG](https://ambientcg.com) leaf scans, licensed CC0 1.0 (public domain): [Leaf001](https://ambientcg.com/view?id=Leaf001) colour and opacity maps, tinted, scaled and scattered on drawn twigs into 2x2 atlases of 512 px sprays. The ixora flower heads are drawn procedurally.

| File | Source asset | Used for |
|---|---|---|
| raintree_atlas.png | [Leaf001](https://ambientcg.com/view?id=Leaf001) | rain tree and angsana canopies (greenery.ts / foliage.ts) |
| shrub_atlas.png | [Leaf001](https://ambientcg.com/view?id=Leaf001) | median shrubs, red ixora, Buddha Tooth forecourt planters |

The atlases were later re-composited (scratchpad generator, pinnate and shrub sprays) from these ambientCG leaf-scan sets, all CC0 1.0: [LeafSet013](https://ambientcg.com/view?id=LeafSet013) (rain tree / yellow flame leaflets), [LeafSet024](https://ambientcg.com/view?id=LeafSet024), [LeafSet014](https://ambientcg.com/view?id=LeafSet014), [LeafSet004](https://ambientcg.com/view?id=LeafSet004) (angsana, sea apple, young trees, shrubs), [LeafSet022](https://ambientcg.com/view?id=LeafSet022) (tembusu, glossy shrubs), [LeafSet015](https://ambientcg.com/view?id=LeafSet015) (red-leaf shrubs).

| File | Source asset | Used for |
|---|---|---|
| broadleaf_atlas.png | LeafSet024, LeafSet014 | angsana, sea apple and young roadside trees |
| tembusu_atlas.png | LeafSet022 | tembusu |
| shrubmix_atlas.png | LeafSet024, LeafSet022, LeafSet004, LeafSet015 | kerbside shrub belts (dark greens, occasional red-leaf patches) |
| bougainvillea_atlas.png | LeafSet004, LeafSet024 (bracts drawn procedurally) | bougainvillea on the People's Park pavilion roof |
| flowerbed_atlas.png | LeafSet024, LeafSet022, LeafSet013 (florets drawn procedurally) | low island and median beds: pink, white and orange-red ixora, fine clipped green |

## Singaporean crowd and player (public/models/rb/*)
- Avatars and animations from **Microsoft Rocketbox** (https://github.com/microsoft/Microsoft-Rocketbox), MIT License, Copyright (c) Microsoft Corporation.
- Avatars used: Male_Adult_01, 09, 11, 15, 16; Business_Male_02, 06; Female_Adult_03, 06, 08, 11, 17; Business_Female_03; Chef_Female_01. Some bodies are paired with head textures from Male_Adult_10, Male_Adult_17, Business_Male_02/06, Female_Adult_03 and Business_Female_01/03 (file names show body_head).
- Animations: idle, walk, jog, talk and phone clips from the Rocketbox animation set, trimmed.
- Converted from FBX to glTF (bones renamed to the Mixamo convention, textures resized) and compressed with gltfpack (meshoptimizer, MIT).
- Close-up 2048 px colour maps and smaller normal maps (`public/models/rbhd/`) converted from the original Rocketbox textures, same licence.

## Open map data (public/data/open/*)

Per-layer sources, dataset links, feature counts and fetch dates are listed in `public/data/open/SOURCES.md`. All layers were fetched on 2026-12-06.

- **OpenStreetMap**: (c) OpenStreetMap contributors, available under the Open Database Licence (ODbL) 1.0. https://www.openstreetmap.org/copyright (`osm_points.json`, `osm_lines.json`, `osm_areas.json`, and the roads and buildings in `public/data/chinatown_real.json`)
- **Land Transport Authority (LTA)**: contains information from LTA DataMall static geospatial data and from LTA datasets on data.gov.sg, accessed on 2026-12-06 and made available under the terms of the Singapore Open Data Licence version 1.0. https://datamall.lta.gov.sg, https://data.gov.sg/open-data-licence (lamp posts, traffic signals and signs, bollards, controller boxes, convex mirrors, bus stops, taxi stands, MRT exits, kerb lines, road section lines, lane, arrow and word markings, road crossings, road humps, speed strips, pick-up bays, footpaths, covered linkways, pedestrian bridges, railings, guardrails, retaining walls)
- **Urban Redevelopment Authority (URA)**: contains information from the URA Master Plan 2025 (Conserved Building, Conservation Area, Monument, Building, Building Height Control and Land Use layers) and from URA Parking Lot, accessed on 2026-12-06 from data.gov.sg and made available under the terms of the Singapore Open Data Licence version 1.0.
- **Housing & Development Board (HDB)**: contains information from HDB Existing Building and HDB Property Information, accessed on 2026-12-06 from data.gov.sg and made available under the terms of the Singapore Open Data Licence version 1.0.
- **National Parks Board (NParks)**: street, park and heritage tree inventory from NParks Trees.SG (https://treessg.nparks.gov.sg), (c) National Parks Board. Every street and park tree in the play area is planted at its surveyed position, as its species' crown type and at its surveyed height and girth (`trees.json`, `src/game/surveyTrees.ts`). Also contains information from NParks Heritage Trees and NParks Park Facilities, accessed on 2026-12-06 from data.gov.sg and made available under the terms of the Singapore Open Data Licence version 1.0.
- **National Library Board (NLB)**: contains information from Street and Places, accessed on 2026-12-06 from data.gov.sg and made available under the terms of the Singapore Open Data Licence version 1.0.
- **Second batch, accessed on 2026-12-08** from data.gov.sg and LTA DataMall and made available under the terms of the Singapore Open Data Licence version 1.0 (https://data.gov.sg/open-data-licence): contains information from the Singapore Department of Statistics (Census of Population 2020 resident population by subzone; monthly air temperature, sunshine, humidity and rainfall), URA (Master Plan 2019 Subzone Boundary; Master Plan 2025 Historic District Core Area), National Environment Agency (Hawker Centres; Market and Food Centre; List of Government Markets Hawker Centres; List of Licensed Eating Establishments; real-time weather readings and 2-hour forecast, used live by the server), National Heritage Board (Monuments; Historic Sites), Singapore Tourism Board (Tourist Attractions), Hotels Licensing Board (Hotels), Singapore Police Force (Establishments), People's Association (Community Clubs), IMDA (Wireless Hotspots), SLA (National Map Line, contours) and LTA (Cycling Path, ERP Gantry and Detector Loop static geospatial data; Train Station Chinese Names; Bus Stop Chinese Names). Files: `census2020_chinatown.json`, `climate_normals.json`, `historic_district_core.json`, `hawker_centres.json`, `eating_establishments.json`, `heritage_sites.json`, `civic_points.json`, `cycling_paths.json`, `erp_gantries.json`, `detector_loops.json`, `street_names_zh.json`, `terrain_gedtm30.json` (contours), and `/api/weather/live`.
- **GEDTM30 v1.2** (`terrain_gedtm30.json`): global bare-earth elevation, (c) OpenGeoHub Foundation, CC BY 4.0. Ho, Y.-F. et al. (2025), "Global Ensemble Digital Terrain Model 30 m (GEDTM30)", PeerJ, https://doi.org/10.7717/peerj.19673; data https://zenodo.org/records/18887460. Re-referenced to the street at the game origin and resampled into the game frame.
- **OpenStreetMap (second batch)**: street `name:zh` tags (`street_names_zh.json`) and building addresses used to place the eating establishments (`eating_establishments.json`), (c) OpenStreetMap contributors, ODbL 1.0.
- **Skyline blocks, accessed on 2026-12-06** (`skyline_blocks.json`): contains information from HDB Existing Building and HDB Property Information accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0. Building heights for Cecil Court, 158 Cecil Street, MND Building Annexe B, Hong Lim Market and Food Centre and People's Park Complex (podium and slab outline): (c) OpenStreetMap contributors, ODbL 1.0.

## The 红乐 storyline (fiction notice)

Shown full-screen and read aloud before the storyline's first chapter, and repeated here:

> **This is a work of fiction and parody.**
> 红乐, Megaswee Pte Ltd, and every person, company, deal, crate and air fryer in this story are invented. The story does not depict real events, real companies or real people, and it makes no claim about anyone's conduct. Any resemblance to real persons or businesses is coincidental, and any resemblance to the news is satire.
> The streets are real; the spies are not. Please do not try to buy ten thousand air fryers.
>
> 本故事纯属虚构，是一部讽刺喜剧。人物、公司和事件都是编的。

红乐 is an original character (body: the Rocketbox `Female_Adult_11` avatar wearing `Female_Adult_03`'s face texture, both MIT, its dress repainted plain red and its sleeves and boots as bare arms, calves and flats, by `tools/hongle-dress.py`; hair is the game's own procedural piece). Swee Tower, Swee DC1 and Megaswee Pte Ltd are fictional, with generic signs drawn in code.
