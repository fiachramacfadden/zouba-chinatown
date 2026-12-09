# Credits

All third-party textures and HDRIs in this project are CC0 (public domain). Libraries are listed with their licences.

<!-- NOTE: this file was rebuilt at 21:20 after an accidental overwrite. Sections other than
     "HDRI / sky" and "Libraries" are reconstructed from code comments; owners please re-check
     the exact asset IDs. -->

## Radio music

- `public/radio/*`: all in-car radio music and jingles are original to ZǒuBa, synthesised in code by `tools/radio/render.ts`. There are no third-party recordings or samples. The public-domain melodies are 茉莉花 (traditional), 送别 (J. P. Ordway 1851, lyrics Li Shutong 1915) and 两只老虎 (Frère Jacques, traditional); everything else is original. Per-track record: `public/data/open/SOURCES.md`, "In-car radio music". In game: Phone > Settings > Music credits.

## Textures

- `public/textures/objects/*`: made in this project by `tools/workshop/bake` (no third-party files).
- `public/textures/trees/hero/*` (hero street trees, `src/game/trees/hero`): bark, lichen and moss masks, leaflet and pinna atlases made in this project by `tools/workshop/bake` (recipes `heroBark*`, `heroLeaf*`); no third-party files. Leaf cards and far impostors are baked from the trees' own geometry on the GPU at load.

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
  - `pave_atlas_diff.jpg`, `pave_atlas_nr.jpg`: ambientCG `PavingStones110` (https://ambientcg.com/view?id=PavingStones110) and `PavingStones114` (https://ambientcg.com/view?id=PavingStones114), both CC0, packed side by side. They give grey concrete herringbone (Pagoda St and the footpaths) and terracotta clay herringbone (Trengganu St). AO is baked into the colour, and moss is removed from the clay joints. Normal XY and roughness are packed into one map.
  - `civ_render_*`: ambientCG `PaintedPlaster017`, https://ambientcg.com/view?id=PaintedPlaster017 (white, cream, mint and pink render)
  - `civ_concrete_*`: ambientCG `Concrete034`, https://ambientcg.com/view?id=Concrete034 (precast concrete, plinths)
  - `civ_metal_*`: ambientCG `Metal009`, https://ambientcg.com/view?id=Metal009 (brushed aluminium cladding, MRT exits)
  - `civ_grass_*`: ambientCG `Grass004`, https://ambientcg.com/view?id=Grass004 (lawns and parks)
  - `civ_terrazzo_*`: ambientCG `Terrazzo009`, https://ambientcg.com/view?id=Terrazzo009 (station floors)
- `public/textures/pbr/asphalt_fine.jpg`, `asphalt_fine_nor.jpg`: Poly Haven `asphalt_pit_lane` by Dimitrios Savva (1K JPG diff / nor_gl / rough / disp), CC0. https://polyhaven.com/a/asphalt_pit_lane. Repacked by `tools/gen_road_maps.py`: R = aggregate tone with the low-frequency blotches removed, G = roughness, B = height.
- `public/textures/pbr/road_damage.webp`: crack, sealed-crack and patch-repair distance fields, generated procedurally by `tools/gen_road_maps.py` (no third-party content).
- `public/textures/foliage/*`: leaf-cluster atlases composited from ambientCG leaf scans, CC0. https://ambientcg.com
- `public/textures/gen/*`: generated with Google Gemini image models (text prompts only, no reference images), post-processed in-house (made tileable, converted to masks). Usable commercially under Google's Gemini API terms; prompts and processing are logged in `public/data/open/SOURCES.md` (Generated textures).

## Fonts

- `public/fonts/Rosario-Medium-latin.woff2`: **Rosario** by Omnibus-Type (Copyright 2019 The Rosario Project Authors, https://github.com/Omnibus-Type/Rosario), SIL Open Font Licence 1.1 (`public/fonts/Rosario-OFL.txt`). The Medium (wght 500) instance of the variable font from https://github.com/google/fonts/tree/main/ofl/rosario, subset to Basic Latin. Used for the lettering of the street-name signs (`src/game/ltaSignFaces.ts`).

## HDRI / sky

- **Kloofendal 48d Partly Cloudy (Pure Sky)** by Greg Zaal (original) and Jarod Guest (sky edits), Poly Haven, CC0.
  https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky (fetched 2026-12-09)
  - `public/textures/env_kloofendal_48d_1k.hdr`: the 1K HDR, used for image-based lighting (PMREM) and the GI bake. The sun is clamped when it loads, the map is rotated and remapped in elevation to match the game's sun direction, and the sky is scaled and tinted (`SKY_LIGHT` in `src/game/renderPipeline.ts`).
  - `public/textures/sky_kloofendal_48d_top.jpg`: the upper hemisphere of Poly Haven's tonemapped JPG, downscaled to 4096x1024 and used as the visible day sky.

## Libraries

- **three.js**, MIT. https://threejs.org
- **3d-tiles-renderer**, Apache-2.0. https://github.com/NASA-AMMOS/3DTilesRendererJS
- **N8AO** (screen-space ambient occlusion) by N8python, ISC. https://github.com/N8python/n8ao
- **postprocessing** (peer dependency of N8AO) by Raoul van Rüschen, Zlib. https://github.com/pmndrs/postprocessing
- **three-gpu-pathtracer** by Garrett Johnson, MIT. https://github.com/gkjohnson/three-gpu-pathtracer (photo mode, and the baked-GI probe bake in `src/game/gi/giProbeBake.ts`, which reuses its path tracing shader with probe rays)
- **three-mesh-bvh** by Garrett Johnson, MIT. https://github.com/gkjohnson/three-mesh-bvh (ray queries for the GI bakes)
- Baked GI techniques, implemented from the published descriptions (no third-party code): equal-area octahedral mapping (C. Clarberg, "Fast Equal-Area Mapping of the (Hemi)Sphere using SIMD", JGT 2008); probe visibility by Chebyshev's inequality on depth moments (Majercik et al., "Dynamic Diffuse Global Illumination with Ray-Traced Irradiance Fields", JCGT 2019); irradiance as L1 spherical harmonics (Ramamoorthi and Hanrahan 2001).

## People

Every person in the game is a Microsoft Rocketbox avatar (see "Singaporean crowd and player" below): street
crowds, shop staff, hawkers, diners, bus captains and passengers, police, and the people seen through shop
windows, which are cut-outs of the same avatars rendered in the browser at load (`src/game/peopleSprites.ts`).
The earlier Ready Player Me avatars and animations (casual_*.glb, anims/*.glb) are no longer shipped.
Aprons, caps and uniform colours (`src/game/rbAttire.ts`) and props (phones, totes, plastic bags,
umbrellas, backpacks, lanyards, market trolleys, `src/game/peopleLook.ts`) are generated in code.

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

## The wider crowd (public/models/rb/x/*, public/models/rbhd/x/*)
- 44 more people from **Microsoft Rocketbox** (https://github.com/microsoft/Microsoft-Rocketbox), MIT License, Copyright (c) Microsoft Corporation, fetched 2026-12-08: adults from `Assets/Avatars/Adults` and `Assets/Avatars/Professions`, and the four children in `Assets/Avatars/Children`.
- Bodies used: Female_Adult_01, 02, 09, 10, 12, 13, 14, 15; Male_Adult_01, 03, 06, 08, 12, 14, 20; Business_Female_02, 04; Business_Male_01, 05, 07; Construction_Male_07, 08; Medical_Female_01; Medical_Male_01; Sports_Female_02; Sports_Male_04; Wood_Male_01; Female_Child_01, 02; Male_Child_01, 02. Face textures worn on other bodies (the heads share one UV layout): Business_Male_02, Business_Male_06, Male_Adult_09, Male_Adult_10, Male_Adult_15, Male_Adult_17, Police_Male_01, Female_Adult_03, Female_Adult_05, Female_Adult_12, Business_Female_01, Business_Female_03, Business_Female_04, Chef_Female_01, Medical_Female_01, Medical_Female_02, Sports_Female_02.
- Built by `tools/rocketbox-crowd.py` and `tools/rocketbox-crowd.mjs`: a borrowed face's skin tone carried onto the body's arms and legs; three faces re-toned darker (Indian Singaporeans); recolour masks for clothes, hair and headscarves (`*.mask.webp`); FBX converted to glTF as for the first sixteen, compressed with gltfpack (meshoptimizer, MIT) and WebP. Close-up maps from the original textures, same licence. One mask (`Female_Adult_06.mask.webp`) is for one of the first sixteen bodies.
- Generic people only: no real person's likeness. Garment colours, the school uniform (white shirt, dark shorts or skirt) and the delivery riders' tees and boxes are generic, with no school crest or company mark.

## Open map data (public/data/open/*)

Per-layer sources, dataset links, feature counts and fetch dates are listed in `public/data/open/SOURCES.md`. All layers were fetched on 2026-12-06.

- **OpenStreetMap**: (c) OpenStreetMap contributors, available under the Open Database Licence (ODbL) 1.0. https://www.openstreetmap.org/copyright (`osm_points.json`, `osm_lines.json`, `osm_areas.json`, and the roads and buildings in `public/data/chinatown_real.json`)
- **Land Transport Authority (LTA)**: contains information from LTA DataMall static geospatial data and from LTA datasets on data.gov.sg, accessed on 2026-12-06 and made available under the terms of the Singapore Open Data Licence version 1.0. https://datamall.lta.gov.sg, https://data.gov.sg/open-data-licence (lamp posts, traffic signals and signs, bollards, controller boxes, convex mirrors, bus stops, taxi stands, MRT exits, kerb lines, road section lines, lane, arrow and word markings, road crossings, road humps, speed strips, pick-up bays, footpaths, covered linkways, pedestrian bridges, railings, guardrails, retaining walls)
- **Bus services through the district** (`public/data/open/bus_routes.json`): which LTA bus services call at which stops, in what order. Bus data (c) LTA, via LTA DataMall, under the LTA DataMall Terms of Use; read from the sgbusdata repository (https://github.com/cheeaun/sgbusdata, Lim Chee Aun) on 2026-12-09. Facts only; no route geometry.
- **Urban Redevelopment Authority (URA)**: contains information from the URA Master Plan 2025 (Conserved Building, Conservation Area, Monument, Building, Building Height Control and Land Use layers) and from URA Parking Lot, accessed on 2026-12-06 from data.gov.sg and made available under the terms of the Singapore Open Data Licence version 1.0.
- **Housing & Development Board (HDB)**: contains information from HDB Existing Building and HDB Property Information, accessed on 2026-12-06 from data.gov.sg and made available under the terms of the Singapore Open Data Licence version 1.0.
- **National Parks Board (NParks)**: street, park and heritage tree inventory from NParks Trees.SG (https://treessg.nparks.gov.sg), (c) National Parks Board. Every street and park tree in the play area is planted at its surveyed position, as its species' crown type and at its surveyed height and girth (`trees.json`, `src/game/surveyTrees.ts`). Also contains information from NParks Heritage Trees and NParks Park Facilities, accessed on 2026-12-06 from data.gov.sg and made available under the terms of the Singapore Open Data Licence version 1.0.
- **National Library Board (NLB)**: contains information from Street and Places, accessed on 2026-12-06 from data.gov.sg and made available under the terms of the Singapore Open Data Licence version 1.0.
- **Second batch, accessed on 2026-12-08** from data.gov.sg and LTA DataMall and made available under the terms of the Singapore Open Data Licence version 1.0 (https://data.gov.sg/open-data-licence): contains information from the Singapore Department of Statistics (Census of Population 2020 resident population by subzone; monthly air temperature, sunshine, humidity and rainfall), URA (Master Plan 2019 Subzone Boundary; Master Plan 2025 Historic District Core Area), National Environment Agency (Hawker Centres; Market and Food Centre; List of Government Markets Hawker Centres; List of Licensed Eating Establishments; real-time weather readings and 2-hour forecast, used live by the server), National Heritage Board (Monuments; Historic Sites), Singapore Tourism Board (Tourist Attractions), Hotels Licensing Board (Hotels), Singapore Police Force (Establishments), People's Association (Community Clubs), IMDA (Wireless Hotspots), SLA (National Map Line, contours) and LTA (Cycling Path, ERP Gantry and Detector Loop static geospatial data; Train Station Chinese Names; Bus Stop Chinese Names). Files: `census2020_chinatown.json`, `climate_normals.json`, `historic_district_core.json`, `hawker_centres.json`, `eating_establishments.json`, `heritage_sites.json`, `civic_points.json`, `cycling_paths.json`, `erp_gantries.json`, `detector_loops.json`, `street_names_zh.json`, `terrain_gedtm30.json` (contours), and `/api/weather/live`.
- **GEDTM30 v1.2** (`terrain_gedtm30.json`): global bare-earth elevation, (c) OpenGeoHub Foundation, CC BY 4.0. Ho, Y.-F. et al. (2025), "Global Ensemble Digital Terrain Model 30 m (GEDTM30)", PeerJ, https://doi.org/10.7717/peerj.19673; data https://zenodo.org/records/18887460. Re-referenced to the street at the game origin and resampled into the game frame.
- **OpenStreetMap (second batch)**: street `name:zh` tags (`street_names_zh.json`) and building addresses used to place the eating establishments (`eating_establishments.json`), (c) OpenStreetMap contributors, ODbL 1.0.
- **Skyline blocks, accessed on 2026-12-06** (`skyline_blocks.json`): contains information from HDB Existing Building and HDB Property Information accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0. Building heights for Cecil Court, 158 Cecil Street, MND Building Annexe B, Hong Lim Market and Food Centre and People's Park Complex (podium and slab outline): (c) OpenStreetMap contributors, ODbL 1.0.

## The teacher's class set (src/game/props/schoolDesk.ts)

- The school desk with its attached chair, the mobile whiteboard, the board's doodles, the desk carving and the crumpled test paper are modelled and drawn procedurally in three.js (tubes, extrusions and canvas textures drawn in code). No external models, textures or fonts are bundled. Their dimensions follow common Singapore secondary-school combo desks (about 600 × 450 mm laminate top, 730 mm high) and a standard 1200 × 900 mm mobile whiteboard.

## The 红乐 storyline (fiction notice)

Shown full-screen and read aloud before the storyline's first chapter, and repeated here:

> **This is a work of fiction and parody.**
> 红乐, Megaswee Pte Ltd, and every person, company, deal, crate and air fryer in this story are invented. The story does not depict real events, real companies or real people, and it makes no claim about anyone's conduct. Any resemblance to real persons or businesses is coincidental, and any resemblance to the news is satire.
> The streets are real; the spies are not. Please do not try to buy ten thousand air fryers.
>
> 本故事纯属虚构，是一部讽刺喜剧。人物、公司和事件都是编的。

红乐 is an original character (body: the Rocketbox `Female_Adult_11` avatar wearing `Female_Adult_03`'s face texture, both MIT, its dress repainted plain red and its sleeves and boots as bare arms, calves and flats, by `tools/hongle-dress.py`; hair is the game's own procedural piece). Swee Tower, Swee DC1 and Megaswee Pte Ltd are fictional, with generic signs drawn in code.

## Landmark statuary and mouldings (Sri Mariamman Temple, Masjid Jamae, Buddha Tooth Relic Temple)

Original work, made for this project: `public/models/landmarks/mariamman.bin` and the atlases in
`public/textures/landmarks/` are generated by the scripts in `tools/landmarks/` (figures sculpted in code as
signed-distance fields, meshed, reduced to three levels of detail, with paint, relief and occlusion baked from the
sculpt). No third-party model, scan or photograph is included. The buildings follow dated Wikimedia Commons
photographs, listed with their licences in `docs/realism/LANDMARK_REFS.md`; those are references only.

## Hawker props (public/textures/props/*)
- Dish photo atlas: generated with Google Gemini image models from text prompts (see public/data/open/SOURCES.md).
- Everything else at the stalls and tables (geometry, labels, posters, textures) is procedural and original to ZǒuBa; all brands shown are invented.

## Shop rooms (src/game/shopRooms/*)
- Room geometry, furniture, equipment, floor textures, menu boards and all printed matter are procedural and original to ZǒuBa; all brands shown are invented.
- Reference photos (Wikimedia Commons, studied only, nothing shipped): see "Shop rooms behind the shophouse shopfronts" in public/data/open/SOURCES.md.

## Driving model and driving sound (src/game/drive/*, src/game/ambientAudio.ts)

The vehicle model, camera and effects are the game's own code. No third-party physics library or source code is used. The methods are standard, published vehicle dynamics: ray-cast suspension (spring, damper, anti-roll), the simplified "magic formula" tyre curve with combined slip, weight transfer and drivetrain equations as described in the open literature (for example Marco Monster's "Car Physics for Games" and H. B. Pacejka's tyre model). Handling figures per vehicle class are the game's own tuning against typical published road-test figures.

All driving sound (engine, gear changes, tyres, wind, kerbs, air brakes, impacts) is synthesised in the browser with the Web Audio API. There are no recordings or samples.

Every car, van, lorry, bus and motorcycle body in the game is generated by the game's own code (src/game/carModels.ts, sedan.ts, lorry.ts, transit.ts, motorcycle.ts). The imported sports-car model that earlier builds shipped (public/models/car.glb, car_lod.glb, no recorded source) has been removed; the "odd exotic" in traffic is now the game's own unbranded executive saloon body.

## Texture compression tools

- **Basis Universal** encoder, v1.60 (commit 323239a), Binomial LLC, Apache-2.0. The WebAssembly build from the project's `webgl/encoder/build` is vendored in `tools/textures/vendor` and runs at build time only (`npm run textures`).
- **Basis Universal transcoder** in `public/basis`, copied from three.js r172 (`examples/jsm/libs/basis`), Apache-2.0. Loaded by three's KTX2Loader (MIT).
- **sharp** 0.33 (Apache-2.0; libvips, LGPL-3.0, as a prebuilt library) decodes and resizes images at build time. A dependency of `tools/textures` only; nothing of it ships.

## Hero street floor (src/game/ground/hero/*, public/textures/hero/*)
- Asphalt aggregate, paver micro-grain, kerbs, drains, gratings, covers, markings, tactile tiles, leaves and litter are all generated by the game's own code (tools/hero_ground/gen_textures.py and the shaders); no scans, photographs or third-party textures. Cover lettering uses generic words, no marks of any real body.
- Reference photographs and LTA documents were looked at only; links in docs/ground/REFS.md.

- The hero shop fronts (`src/game/objects/shopfront*.ts`, textures `public/textures/objects/sfront*.webp` and `sgoods*.webp`) are modelled and painted in code (`tools/workshop/bake/recipes/sfront.ts`, `sgoods.ts`). No external model, texture or photograph is used; every brand, label, sticker and price on them is invented. The lettering is rasterised at bake time with the build machine's DejaVu Sans and WenQuanYi Zen Hei; no font file is bundled for them.

## Shop signs (src/game/signs/*, public/fonts/signs/*)

The sign system (sign types, lettering layout, surfaces, hardware) is the game's own code; nothing is photographed or imported. Shop names are those of the shop records (docs/licensing/NAMES.md). The typefaces are openly licensed and shipped as subsets with their licences (details and sources in public/data/open/SOURCES.md):

- kaiTrad: YujiSyuku (SIL Open Font Licence 1.1). Copyright 2021 The Yuji Project Authors (https://github.com/Kinutafontfactory/Yuji)
- antique: ZenAntique (SIL Open Font Licence 1.1). Copyright 2021 The Zen Antique Project Authors (https://github.com/googlefonts/zen-antique)
- kai: LXGWWenKaiTC (SIL Open Font Licence 1.1). Copyright 2024 The LXGW WenKai Project Authors (https://github.com/lxgw/LxgwWenkaiTC)
- brush: MaShanZheng (SIL Open Font Licence 1.1). Copyright 2018 The Ma Shan Zheng Project Authors (https://github.com/googlefonts/mashanzheng)
- xing: ZhiMangXing (SIL Open Font Licence 1.1). Copyright 2018 The Zhi Mang Xing Project Authors (https://github.com/googlefonts/zhimangxing)
- hei: NotoSansSC (SIL Open Font Licence 1.1). Copyright 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'
- song: NotoSerifSC (SIL Open Font Licence 1.1). Copyright 2012 Google Inc. All Rights Reserved.
- deco: ZCOOLQingKeHuangYou (SIL Open Font Licence 1.1). Copyright 2018 The ZCOOL QingKe HuangYou Project Authors (https://www.github.com/googlefonts/zcool-qingke-huangyou)
- wei: ZCOOLXiaoWei (SIL Open Font Licence 1.1). Copyright 2018 The ZCOOL XiaoWei Project Authors (https://github.com/googlefonts/zcool-xiaowei/)
- kr: NotoSansKR (SIL Open Font Licence 1.1). Copyright 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'
- gothic: Oswald (SIL Open Font Licence 1.1). Copyright 2016 The Oswald Project Authors (https://github.com/googlefonts/OswaldFont)
- cond: ArchivoNarrow (SIL Open Font Licence 1.1). Copyright 2019 The Archivo Narrow Project Authors (https://github.com/Omnibus-Type/ArchivoNarrow)
- grot: LibreFranklin (SIL Open Font Licence 1.1). Copyright 2020 The Libre Franklin Project Authors (https://github.com/googlefonts/Libre-Franklin)
- didot: PlayfairDisplay (SIL Open Font Licence 1.1). Copyright 2017 The Playfair Display Project Authors (https://github.com/clauseggers/Playfair-Display), with Reserved Font Name "Playfair Display"
- serif: LibreBaskerville (SIL Open Font Licence 1.1). Copyright 2012 The Libre Baskerville Project Authors (https://github.com/impallari/Libre-Baskerville) with Reserved Font Name Libre Baskerville.
- roman: Cinzel (SIL Open Font Licence 1.1). Copyright 2020 The Cinzel Project Authors (https://github.com/NDISCOVER/Cinzel)
- slab: AlfaSlabOne (SIL Open Font Licence 1.1). Copyright 2016 The Alfa Slab One Project Authors (http://www.jmsole.cl | info@jmsole.cl), with Reserved Font Name "Alfa Slab".
- script: KaushanScript (SIL Open Font Licence 1.1). Copyright (c) 2011, Pablo Impallari (www.impallari.com|impallari@gmail.com),
- script2: Yellowtail (Apache Licence 2.0). Copyright (c) 2011 by Brian J. Bonislawsky DBA Astigmatic (AOETI)

## Buddha Tooth Relic Temple hero landmark (src/game/landmarks/hero/*)

Opt-in (`?heroTemple=1`). Geometry, sculpture (the lions), materials and the textures `public/textures/objects/hero_*.webp` are made in this project by code (`src/game/landmarks/hero/`, `tools/workshop/bake/recipes/heroTemple.ts`); no third-party model, texture, scan or photograph is included. The name boards are lettered at run time in the device's own Chinese face; no font is bundled. The building follows dated photographs and published facts listed in `docs/landmarks/REFS.md`; those are references only.

## Hero shophouse (src/game/facades/hero)

No third-party assets. Geometry, textures and shaders are written in code. The front of 71 Pagoda Street was measured from one photograph that is looked at only and is not in the repository: Commons "Singapore (SG), China Town, Pagoda Street -- 2019 -- 4505.jpg" by Dietmar Rabich (CC BY-SA 4.0). All references are listed in `docs/facades/REFS.md`.

## Hero food (src/game/food/hero/*)
- The close-up kaya toast set (toast, kaya, butter, soft-boiled eggs, soy, cup, saucer, glass mug, coffee, spoon, marble top, receipt, tissue pack) is procedural and original to ZǒuBa: geometry and every texture are made in code. The shop name and the prints are invented; no real brand appears.
- Reference photos (Wikimedia Commons, studied only; crops appear in the review sheets under docs/food/shots/hero/ with file name, date and licence): see "Hero food" in public/data/open/SOURCES.md and `set6/kaya/SOURCES.txt` on the look-only reference branch.

## Street crowd (public/models/mh/*, tools/people/crowd/*)

The people on the streets are built by `tools/people/crowd` (see its README) from MakeHuman assets, through the MPFB2 Blender extension (https://github.com/makehumancommunity/mpfb2, v2.0.18; its GPL program code runs only in the build and is not shipped).
- Base mesh, shape targets, skins, eyes, brows, lashes and the MakeHuman system hair and clothes: CC0 1.0, by the MakeHuman team (Data Collection AB, Joel Palmius, Jonas Hauquier).
- Community clothes and hair from the MakeHuman asset repository (http://www.makehumancommunity.org/), used under the licence stated in each asset's own file. CC-BY assets are credited here with thanks:
  - clothes by Elvaerwyn (CC BY);
  - punkduck (CC BY 3.0 / 4.0);
  - Mindfront, Sweden (CC BY 4.0);
  - culturalibre (CC BY).
- Hair by 04saken (CC BY 4.0).
- CC0 assets by Namuhekam, janexx, Joel Palmius and MRT (toigo).
- The complete per-asset list (asset, licence, author) is written by the build to `tools/people/crowd/CREDITS.tsv`. Only CC0 and CC-BY assets are accepted; the build refuses any other licence.
- Changes:
  - the assets are fitted to generated bodies;
  - the clothes are re-dyed and some patterned (stripes, checks) in the build;
  - everything is baked into one texture atlas per person;
  - the meshes are decimated, and the bodies are re-rigged to the crowd's Rocketbox skeleton (MIT, see above).
- People are generic and not modelled on anyone.

## Hero person (src/game/people/hero/*, public/models/hero/*, tools/people/*)

- Body, head, teeth, tongue and eyelash strips: built by tools/people/hero from the MakeHuman / MPFB2 base mesh "hm08", its shape targets, expression units, default rig joints and skin weights (https://github.com/makehumancommunity/mpfb2, commit 3dd4b20, fetched 2026-12-09). The assets are released under CC0 1.0 by the MakeHuman team (LICENSE.md of that repository, section C); no attribution is required, and it is given here with thanks. The program code of MPFB2 (GPL) is not used.
- Skeleton: the crowd's own (Microsoft Rocketbox biped, MIT, see above), so the crowd's clips drive her.
- Everything else (eyes, skin, hair, clothes, accessories, textures, shaders, animation layers) is generated by the game's own code. She is an original, generic character, not a likeness of any real person.
- Reference photographs (studied only, nothing shipped): docs/people/REFS.md.
- Skin, eye, hair, cloth and prop textures, the age sculpt, hair, lashes, clothes, glasses, bag, purse and the far card (public/textures/hero/*, public/models/hero/*_hair_*, *_clothes_*, *_props_*): generated by the code in tools/people; no third-party image, scan or model is used. The base mesh's own region masks (lips, eyelids, ears, face, nails; CC0, same repository, `src/mpfb/data/textures/mpfb_*.jpg`) are read during the skin bake to locate those regions and are not shipped.
- Not modelled on any real person.

- The hero shop fronts (`src/game/objects/shopfront*.ts`, textures `public/textures/objects/sfront*.webp` and `sgoods*.webp`) are modelled and painted in code (`tools/workshop/bake/recipes/sfront.ts`, `sgoods.ts`). No external model, texture or photograph is used; every brand, label, sticker and price on them is invented. The lettering is rasterised at bake time with the build machine's DejaVu Sans and WenQuanYi Zen Hei; no font file is bundled for them.
