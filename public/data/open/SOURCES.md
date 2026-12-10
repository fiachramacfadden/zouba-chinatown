# Open data layers for Chinatown

Generated 2026-12-06. Every file here is a compact JSON layer already converted to the game's local frame:

- `x` = metres **west** of the origin (east is negative x), `z` = metres north, y up.
- Origin: lat 1.28098, lng 103.84452 (South Bridge Rd / Maxwell Rd / Neil Rd junction), the same as `gpsToLocalXZ` in `src/game/chinatownGps.ts` and `chinatown_real.json`. Checked: OSM Chinatown Complex converts to (170.4, 210.6); `chinatown_real.json` has (170.38, 210.56).
- Conversion: `x = -(lng - 103.84452) * 111320 * cos(1.28098 deg)`, `z = (lat - 1.28098) * 110574`. LTA DataMall shapefiles are SVY21 (EPSG:3414), converted to WGS84 with pyproj first.
- Coordinates are rounded to 0.1 m. Lines and polygons are clipped to the window x -560..420, z -540..670 (the `chinatown_real.json` extent plus the full 450 m disc around Maxwell MRT, centre (2.2, -53.1)).
- Point layers: `items` is an array of arrays and `fields` names the columns. Line layers: `items[i].p = [[x,z],...]`. Polygon layers: `items[i].p = [outerRing, ...holes]`, rings open (last point is not repeated).
- Each file also carries `source`, `licence`, `attribution` and `fetched`.

Counts: "window" = features in the file; "disc" = features with their first vertex within 450 m of Maxwell MRT (1.2805, 103.8445).

## Trees

| File | Window | Disc | Source | Licence | Attribution |
|---|---:|---:|---|---|---|
| `trees.json` | 2878 | 1737 | NParks Trees.SG tree inventory, public ArcGIS feature service https://services6.arcgis.com/s5gdswleLl0QthYa/arcgis/rest/services/TreesSG_TreeInformation_All/FeatureServer/0 (site https://treessg.nparks.gov.sg) | NParks Trees.SG public map service; no explicit licence published on the service (attribute NParks). Heritage-tree subset also on data.gov.sg under Singapore Open Data Licence v1.0 | Tree data (c) National Parks Board (NParks), Trees.SG |
| `heritage_trees.json` | 2 | 1 | data.gov.sg NParks Heritage Trees (https://data.gov.sg/datasets/d_644ff187b6d14d6316f47284a4a6c81f/view) | Singapore Open Data Licence v1.0 | Contains information from NParks Heritage Trees accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |

Use and licence status of `trees.json` (2026-12-09, hero trees on `am-herotrees`): every street tree is
placed at its Trees.SG position with its Trees.SG species; height from the inventory's height band,
girth from its girth at 1.3 m. Crown size is not in the source (no canopy field) and comes from the
species file (`src/game/trees/hero/species/`, sources in `docs/trees/REFS.md`). **The licence question is
still open:** the Trees.SG feature service publishes no licence, and the full inventory is not on
data.gov.sg (only the heritage-tree subset, SODL v1.0). The only commercial-safe alternative found is
OpenStreetMap (ODbL), which has 11 `natural=tree` nodes in this window against 2,878 Trees.SG records,
so it cannot replace it. Written permission from NParks (or a SODL release of the inventory) is needed
before a commercial release; until then the layer stays flagged here and in the playbook (section 4).
data.gov.sg could not be reached from the build environment on 2026-12-09 to re-check. No other data
was added for the fallen leaves (they are generated from the crown size; densities in
`src/game/trees/hero/litter.ts`).

## Street furniture and traffic control (LTA)

| File | Window | Disc | Source | Licence | Attribution |
|---|---:|---:|---|---|---|
| `lamp_posts.json` | 978 | 679 | LTA DataMall static geospatial LampPost (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/LampPost_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Lamp Post) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `traffic_signals.json` | 338 | 137 | data.gov.sg LTA Traffic Signal Aspect (https://data.gov.sg/datasets/d_44cc2bba6131f9057fb92f367eba69ed/view) | Singapore Open Data Licence v1.0 | Contains information from LTA Traffic Signal Aspect accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `traffic_signs.json` | 1347 | 673 | LTA DataMall static geospatial TrafficSign (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/TrafficSign_Nov.zip) | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Traffic Sign) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `bollards.json` | 872 | 409 | LTA DataMall static geospatial Bollard (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/Bollard_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Bollard) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `control_boxes.json` | 129 | 69 | LTA DataMall static geospatial ControlBox (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/ControlBox_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Controller Box) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `convex_mirrors.json` | 3 | 3 | LTA DataMall static geospatial ConvexMirror (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/ConvexMirror_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Convex Mirror) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `bus_stops.json` | 25 | 14 | data.gov.sg LTA Bus Stop (https://data.gov.sg/datasets/d_3f172c6feb3f4f92a2f47d93eed2908a/view) | Singapore Open Data Licence v1.0 | Contains information from LTA Bus Stop accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `bus_routes.json` | 96 route runs (72 services, 219 stop calls) | 25 stops | LTA bus service stop sequences (LTA DataMall BusRoutes and LTA bus service map files) as published in the sgbusdata repository, https://raw.githubusercontent.com/cheeaun/sgbusdata/main/data/v1/services.min.json and stops.min.json, fetched 2026-12-09; built by `tools/traffic/build_bus_routes.py`. Facts only (which services call at which stops, in what order, terminal names); no route geometry is used | LTA DataMall Terms of Use (data (c) Land Transport Authority); the repository's own MIT licence covers its code, not the data | Bus data (c) LTA, via LTA DataMall |
| `taxi_stands.json` | 35 | 18 | LTA DataMall static geospatial TaxiStand (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/TaxiStand_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Taxi Stand) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `mrt_exits.json` | 21 | 8 | data.gov.sg LTA MRT Station Exit (https://data.gov.sg/datasets/d_b39d3a0871985372d7e1637193335da5/view) | Singapore Open Data Licence v1.0 | Contains information from LTA MRT Station Exit accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |

## Road surface: kerbs, markings, crossings (LTA)

| File | Window | Disc | Source | Licence | Attribution |
|---|---:|---:|---|---|---|
| `kerb_lines.json` | 836 | 481 | LTA DataMall static geospatial KerbLine (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/KerbLine_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Kerb Line) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `road_section_lines.json` | 185 | 96 | LTA DataMall static geospatial RoadSectionLine (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/RoadSectionLine_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Road Section Line) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `lane_markings.json` | 3235 | 1591 | data.gov.sg LTA Lane Marking (https://data.gov.sg/datasets/d_fa71cc0c433275f4d2b0133358cc4fbf/view) | Singapore Open Data Licence v1.0 | Contains information from LTA Lane Marking accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `arrow_markings.json` | 1052 | 485 | data.gov.sg LTA Arrow Marking (https://data.gov.sg/datasets/d_2771fb949ceea676dd3eecade3830c5b/view) | Singapore Open Data Licence v1.0 | Contains information from LTA Arrow Marking accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `word_markings.json` | 161 | 66 | data.gov.sg LTA Word Marking (https://data.gov.sg/datasets/d_dfd0b6e8d5e82643d8278690e576a523/view) | Singapore Open Data Licence v1.0 | Contains information from LTA Word Marking accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `road_crossings.json` | 121 | 56 | LTA DataMall static geospatial RoadCrossing (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/RoadCrossing_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Road Crossing) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `road_humps.json` | 15 | 8 | LTA DataMall static geospatial RoadHump (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/RoadHump_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Road Hump) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `speed_strips.json` | 1 | 1 | LTA DataMall static geospatial SpeedRegulatingStrip (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/SpeedRegulatingStrip_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Speed Regulating Strip) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `pickup_bays.json` | 3 | 2 | LTA DataMall static geospatial PassengerPickupBay (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/PassengerPickupBay_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Passenger Pickup Bay) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |

## Pedestrian network and barriers (LTA)

| File | Window | Disc | Source | Licence | Attribution |
|---|---:|---:|---|---|---|
| `footpaths.json` | 662 | 397 | LTA DataMall static geospatial Footpath (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/Footpath_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Footpath) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `covered_linkways.json` | 30 | 13 | LTA DataMall static geospatial CoveredLinkWay (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/CoveredLinkWay_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Covered Linkway) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `pedestrian_bridges.json` | 17 | 5 | LTA DataMall static geospatial PedestrainOverheadbridge_UnderPass (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/PedestrainOverheadbridge_UnderPass_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Pedestrian Overhead Bridge / Underpass) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `railings.json` | 128 | 74 | LTA DataMall static geospatial Railing (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/Railing_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Railing) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `guardrails.json` | 18 | 6 | LTA DataMall static geospatial GuardRail (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/GuardRail_Sep2026.zip), SVY21 -> WGS84 via pyproj EPSG:3414 | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Guard Rail) accessed on 2026-12-06, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `retaining_walls.json` | 1 | 0 | data.gov.sg LTA Retaining Wall (https://data.gov.sg/datasets/d_d0682093ceacbbddca72e787dfcc3fc4/view) | Singapore Open Data Licence v1.0 | Contains information from LTA Retaining Wall accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |

## Buildings and planning (URA, HDB, NParks, NLB)

| File | Window | Disc | Source | Licence | Attribution |
|---|---:|---:|---|---|---|
| `conserved_buildings.json` | 1576 | 1242 | data.gov.sg Master Plan 2025 SDCP Conserved Building layer (https://data.gov.sg/datasets/d_a328030a7344573a34fd92808cb5713c/view) (URA) | Singapore Open Data Licence v1.0 | Contains information from URA Master Plan 2025 SDCP Conserved Building layer accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `conservation_areas.json` | 15 | 7 | data.gov.sg Master Plan 2025 Conservation Area Boundary (https://data.gov.sg/datasets/d_a3da5c26227f9ebc7e150813255f7a56/view) (URA) | Singapore Open Data Licence v1.0 | Contains information from URA Master Plan 2025 Conservation Area Boundary accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `monuments.json` | 31 | 21 | data.gov.sg Master Plan 2025 Monument Building and Site Layer (https://data.gov.sg/datasets/d_4b1c160040f9c9309be12b2fed5e6395/view) (URA) | Singapore Open Data Licence v1.0 | Contains information from URA Master Plan 2025 Monument Building and Site Layer accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `hdb_blocks.json` | 32 | 11 | data.gov.sg HDB Existing Building (https://data.gov.sg/datasets/d_16b157c52ed637edd6ba1232e026258d/view) joined (block + street) to HDB Property Information (https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) | Singapore Open Data Licence v1.0 | Contains information from HDB Existing Building and HDB Property Information accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `mp25_buildings.json` | 44 | 16 | data.gov.sg Master Plan 2025 Building Layer (https://data.gov.sg/datasets/d_255551acbbce32df735e14d62e067e4f/view) (URA) | Singapore Open Data Licence v1.0 | Contains information from URA Master Plan 2025 Building Layer accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `height_control.json` | 103 | 54 | data.gov.sg Master Plan 2025 SDCP Building Height Control layer (https://data.gov.sg/datasets/d_0720d955bce304046d173d9e2a309652/view) (URA) | Singapore Open Data Licence v1.0 | Contains information from URA Master Plan 2025 SDCP Building Height Control layer accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `land_use.json` | 1680 | 1316 | data.gov.sg Master Plan 2025 Land Use Layer (https://data.gov.sg/datasets/d_a8c3546b26712e35021f3a681d0353ae/view) (URA) | Singapore Open Data Licence v1.0 | Contains information from URA Master Plan 2025 Land Use Layer accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `parking_lots.json` | 1919 | 1567 | data.gov.sg URA Parking Lot (https://data.gov.sg/datasets/d_d959102fa76d58f2de276bfbb7e8f68e/view) (URA) | Singapore Open Data Licence v1.0 | Contains information from URA Parking Lot accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `park_facilities.json` | 80 | 10 | data.gov.sg NParks Park Facilities (https://data.gov.sg/datasets/d_14d807e20158338fd578c2913953516e/view) | Singapore Open Data Licence v1.0 | Contains information from NParks Park Facilities accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `street_histories.json` | 44 | 25 | data.gov.sg NLB Street and Places (https://data.gov.sg/datasets/d_9606da8c76387bf74627b3e7797f781d/view) | Singapore Open Data Licence v1.0 | Contains information from National Library Board Street and Places accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |

## OpenStreetMap extras

| File | Window | Disc | Source | Licence | Attribution |
|---|---:|---:|---|---|---|
| `osm_points.json` | 479 | 255 | OpenStreetMap via Overpass API (https://overpass-api.de/api/interpreter), bbox S1.2755 W103.8395 N1.2875 E103.8500: trees, street furniture, crossings, signals, barriers, amenities, footways, landuse/leisure | ODbL 1.0 | (c) OpenStreetMap contributors, ODbL 1.0 |
| `osm_lines.json` | 828 | 433 | OpenStreetMap via Overpass API (https://overpass-api.de/api/interpreter), bbox S1.2755 W103.8395 N1.2875 E103.8500: trees, street furniture, crossings, signals, barriers, amenities, footways, landuse/leisure | ODbL 1.0 | (c) OpenStreetMap contributors, ODbL 1.0 |
| `osm_areas.json` | 106 | 57 | OpenStreetMap via Overpass API (https://overpass-api.de/api/interpreter), bbox S1.2755 W103.8395 N1.2875 E103.8500: trees, street furniture, crossings, signals, barriers, amenities, footways, landuse/leisure | ODbL 1.0 | (c) OpenStreetMap contributors, ODbL 1.0 |

## Walk-in interiors (src/interiors)

| What | Files | Source | Licence |
|---|---|---|---|
| Marble, light wood, dark wood, wood floor and white tile PBR textures (diffuse 1024 px; normal and roughness 512 px) | `public/textures/interior/{marble,wood,wood_dark,woodfloor,tiles}_{diff,nor,rough}.jpg` | ambientCG https://ambientcg.com: Marble012, Wood066, Wood051, WoodFloor051, Tiles107 (downloaded 2026-12-07, resized) | CC0 1.0 |
| Which businesses have walk-in rooms, their addresses and status | `src/interiors/places/*.ts` (the `placeId` fields were removed on 2026-12-09) | Google Places API (New), checked 2026-12-07: Ya Kun Kaya Toast (Maxwell) 297 South Bridge Rd, Tong Ah Eating House 35 Keong Saik Rd, Lim Chee Guan 203 New Bridge Rd, Thye Shan Medical Hall 201 New Bridge Rd, Giftmaster 70 Pagoda St, 7-Eleven 50 Club St | Place ids are no longer kept in the game code. No Google photos are stored or shipped. In the game these outlets carry invented names (`docs/licensing/NAMES.md`); the real names in this table record what was studied. |
| Room layouts, colours, fittings and sign wording | `src/interiors/places/*.ts` | Studied from public photos of each outlet (Google Places photos, press and blog photos); everything is modelled and painted in code. Menu and price-card text is retyped from those photos (Ya Kun's set and drinks menu, Tong Ah's wall menu, Lim Chee Guan's 2018 price cards). Wall posters and prints are original drawings. | Facts and prices only; no images copied |
| Shop merchandise (packaging atlas and product shapes) | `src/interiors/goods.ts` | Painted in code at run time: invented brand names, labels, barcodes and price stickers; no real trademarks, logos or photos | Original work |
| Menu prices | `src/interiors/menus.ts` | The same menus; Lim Chee Guan current price per 500 g from Business Times / Eatbook reporting (2025-2026); medical hall and 7-Eleven prices are typical, not surveyed | Facts |

## Second batch (2026-12-08): people, food, heritage, terrain, names

Built by `tools/opendata/build_extra_layers.py` (raw-file layout in `tools/opendata/README.md`), same frame, window and file format as above. Counts are features in the window.

| File | Count | Source | Licence | Attribution |
|---|---:|---|---|---|
| `census2020_chinatown.json` | 13 subzones | SingStat Census of Population 2020, Resident Population by Planning Area/Subzone of Residence, Ethnic Group and Sex (https://data.gov.sg/datasets/d_e7ae90176a68945837ad67892b898466/view) and ... Age Group and Sex (https://data.gov.sg/datasets/d_d95ae740c0f8961a0b10435836660ce0/view); polygons from URA Master Plan 2019 Subzone Boundary (No Sea) (https://data.gov.sg/datasets/d_8594ae9ff96d0c708bc2af633048edfb/view) | Singapore Open Data Licence v1.0 | Contains information from Singapore Department of Statistics Census of Population 2020 and URA Master Plan 2019 Subzone Boundary accessed on 2026-12-08 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `hawker_centres.json` | 6 | NEA Hawker Centres (https://data.gov.sg/datasets/d_4a086da0a5553be1d89383cd90d07ecd/view), NEA Market and Food Centre (https://data.gov.sg/datasets/d_a57a245b3cf3ec76ad36d55393a16e97/view), List of Government Markets Hawker Centres (https://data.gov.sg/datasets/d_68a42f09f350881996d83f9cd73ab02f/view) | Singapore Open Data Licence v1.0 | Contains information from NEA Hawker Centres, NEA Market and Food Centre and List of Government Markets Hawker Centres accessed on 2026-12-08 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `eating_establishments.json` | 604 | NEA List of Licensed Eating Establishments (https://data.gov.sg/datasets/d_227473e811b09731e64725f140b77697/view), placed on OpenStreetMap building addresses | Singapore Open Data Licence v1.0 (list); ODbL 1.0 (positions) | Contains information from NEA List of Licensed Eating Establishments accessed on 2026-12-08 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0; positions (c) OpenStreetMap contributors, ODbL 1.0 |
| `heritage_sites.json` | 35 | NHB Monuments (https://data.gov.sg/datasets/d_b29c230ec6b609e29ed42f71ca9a8767/view), NHB Historic Sites (https://data.gov.sg/datasets/d_31e16b12809e66673e90d8b04fdee1b2/view), STB Tourist Attractions (https://data.gov.sg/datasets/d_0f2f47515425404e6c9d2a040dd87354/view) | Singapore Open Data Licence v1.0 | Contains information from National Heritage Board Monuments and Historic Sites, and Singapore Tourism Board Tourist Attractions accessed on 2026-12-08 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `civic_points.json` | 80 | Hotels (https://data.gov.sg/datasets/d_654e22f14e5bb817423f0e0c9ac4f632/view), SPF Establishments (https://data.gov.sg/datasets/d_c69e6d27d72f765fabfbeea362299378/view), PA Community Clubs (https://data.gov.sg/datasets/d_f706de1427279e61fe41e89e24d440fa/view), IMDA Wireless Hotspots (https://data.gov.sg/datasets/d_d8644084f8b54f851a1acbb2f04d5089/view) | Singapore Open Data Licence v1.0 | Contains information from Hotels Licensing Board Hotels, Singapore Police Force Establishments, People's Association Community Clubs and IMDA Wireless Hotspots accessed on 2026-12-08 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `historic_district_core.json` | 1 | URA Master Plan 2025 SDCP Historic District Core Area layer (https://data.gov.sg/datasets/d_cdd6d4f2f84d2e082e5db14b415ad830/view) | Singapore Open Data Licence v1.0 | Contains information from URA Master Plan 2025 SDCP Historic District Core Area layer accessed on 2026-12-08 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `cycling_paths.json` | 56 | LTA DataMall static geospatial CyclingPath (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/CyclingPath_Oct2026.zip) | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Cycling Path) accessed on 2026-12-08, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `erp_gantries.json` | 1 | LTA DataMall static geospatial ERPGantry (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/ERPGantry_Sep2026.zip) | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (ERP Gantry) accessed on 2026-12-08, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `detector_loops.json` | 163 | LTA DataMall static geospatial DetectorLoop (https://datamall.lta.gov.sg/content/dam/datamall/datasets/Geospatial/DetectorLoop_Sep2026.zip) | Singapore Open Data Licence v1.0 | Contains information from LTA DataMall (Detector Loop) accessed on 2026-12-08, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `street_names_zh.json` | 107 | OpenStreetMap `name:zh` on named highways (Overpass, 2026-12-08); LTA Train Station Chinese Names (https://data.gov.sg/datasets/d_d312a5b127e1ae74299b8ae664cedd4e/view), LTA Bus Stop Chinese Names (https://data.gov.sg/datasets/d_54592963dbd23464b875379a21c2cfe9/view) | ODbL 1.0 (OSM rows); Singapore Open Data Licence v1.0 (LTA rows) | (c) OpenStreetMap contributors, ODbL 1.0; Contains information from LTA Train Station Chinese Names and Bus Stop Chinese Names accessed on 2026-12-08 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `climate_normals.json` | 12 months | SingStat Air Temperature And Sunshine, Relative Humidity And Rainfall, Monthly (https://data.gov.sg/datasets/d_1744ca68dc7ed37221b17c441042405e/view): MSS Changi climate station, 1991-2020 means computed here | Singapore Open Data Licence v1.0 | Contains information from Singapore Department of Statistics Air Temperature And Sunshine, Relative Humidity And Rainfall, Monthly accessed on 2026-12-08 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `terrain_gedtm30.json` | 41 x 40 grid | GEDTM30 v1.2 bare-earth DTM (OpenGeoHub; https://zenodo.org/records/18887460; window read by HTTP range requests from https://s3.opengeohub.org/global/dtm/v1.2/gedtm_rf_m_30m_s_20060101_20151231_go_epsg.4326.3855_v1.2.tif); SLA National Map Line 20 m contour (https://data.gov.sg/datasets/d_10480c0b59e65663dfae1028ff4aa8bb/view) | CC BY 4.0 (GEDTM30); Singapore Open Data Licence v1.0 (contour) | Elevation: GEDTM30 v1.2 (c) OpenGeoHub Foundation, CC BY 4.0 (Ho et al. 2025, https://doi.org/10.7717/peerj.19673); Contains information from SLA National Map Line accessed on 2026-12-08 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `/api/weather/live` (server, not a file) | live | NEA real-time Rainfall, Air Temperature, Relative Humidity, Wind Speed, Wind Direction, UV Index and 2-hour Weather Forecast, https://api-open.data.gov.sg/v2/real-time/api/* (`server/weather.ts`) | Singapore Open Data Licence v1.0 | Contains information from NEA real-time weather readings and 2-hour weather forecast accessed from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |

Notes on this batch:

- **Personal data removed.** The hotels file names each hotel's licensed keeper and gives a contact e-mail: neither is kept. The eating-establishment list names the licensee, often a private individual: only company licensees (PTE LTD, LLP and similar) are kept. Hygiene grades, demerit points and suspensions are not kept either; they are dated and say things about named businesses.
- **Dated list.** The NEA eating-establishment list predates the move of food licensing to SFA (2019) although data.gov.sg dates it 2024-06. Use it for density and mix (where restaurants, coffee shops and food courts cluster), not for today's tenants. SFA does not publish a current open list.
- **Agency text.** NHB and STB descriptions are shipped as published, under the Open Data Licence with the attribution above. Photos, photo credits and image links in those files are not covered and were dropped.
- **STB positions.** STB truncates latitude to 3 decimals (about 110 m steps); attractions are snapped to the NHB point or OSM POI of the same place where one is within 130 m (`pos` column), else flagged `coarse`.
- **Census** counts residents where they live (June 2020), not the daytime crowd of visitors and workers.
- **Terrain.** About 31 m cells, heights relative to the street at the origin (EGM2008 source datum). See `docs/terrain/RESEARCH_NOTES.md` on the am-terrain branch for the other elevation sources and why FABDEM (CC BY-NC-SA) and Google elevation cannot ship.
- **Searched, nothing in the window:** LTA DataMall School Zone and Silver Zone; NEA Designated Smoking Areas. Not worth a layer: NEA Recycling Bins (19 MB island-wide), URA rail line/station footprints (underground here), URA street-block plans (planning circulars, not geometry the game needs).

## Skyline heights and the Chinatown Complex front (2026-12-08, am-world)

| File / place | Source | Licence | Attribution |
|---|---|---|---|
| `skyline_blocks.json` (27 HDB blocks: Chinatown Complex 335/335A/335B, Kreta Ayer 333/334, Banda St 5, Sago Lane 4, Hong Lim 531-538, Tanjong Pagar Plaza 1/5/6/7/8, The Pinnacle@Duxton 1A-1G; whole footprints, not clipped to the window) | HDB Existing Building (https://data.gov.sg/datasets/d_16b157c52ed637edd6ba1232e026258d/view) joined on block and postal code to HDB Property Information (https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view), both fetched 2026-12-06; built by `tools/opendata/build_skyline_blocks.py` | Singapore Open Data Licence v1.0 | Contains information from HDB Existing Building and HDB Property Information accessed on 2026-12-06 from data.gov.sg, made available under the terms of the Singapore Open Data Licence version 1.0 |
| `skyline_blocks.json` `osm` and `ppcSlab`; heights used in `src/game/skylineFixes.ts` and the People's Park Complex slab in `src/game/civicLandmarks.ts` | OpenStreetMap: Cecil Court height 56 (way 172025312), 158 Cecil Street 14 levels (way 171995560), MND Building Annexe B 5 levels (way 117058629), Hong Lim Market and Food Centre height 16 (way 125836967), People's Park Complex podium height 25 (way 44414589) and slab building:part outline, height 102, levels 4-31 (way 326926558; https://api.openstreetmap.org/api/0.6/way/326926558/full.json, 2026-12-08). Overpass snapshot 2026-12-05 for the rest. | ODbL 1.0 | (c) OpenStreetMap contributors, ODbL 1.0 |
| The Pinnacle@Duxton height 156 m and sky gardens at storeys 26 and 50 | Facts from https://en.wikipedia.org/wiki/The_Pinnacle@Duxton (text not copied) | n/a (facts) | none needed |
| Chinatown Complex front (`src/game/chinatownComplex.ts`) | Modelled by hand, not traced, from dated Wikimedia Commons photos used as reference only: File:Chinatown Complex 09-11-2023(1).jpg and (2).jpg, File:Chinatown, Singapore 24 September 2024 01.jpg (licences on each file page). No pixels used. | n/a (reference) | none needed; nothing derived is shipped |
| Shop types by street (`src/game/shopfrontArt.ts` fillers) | Licensed food shops from `eating_establishments.json` (above) decide which unnamed units are eateries; the street mix follows the accuracy audit's dated Commons photos. No names are invented or copied. | as above | as above |
| Maxwell Food Centre stall count (104 units) | NEA stall count 103 in `hawker_centres.json` (above) | as above | as above |
| Chinese street names (`src/game/chinatownGps.ts`, `src/learn/lexicon.ts`) | `street_names_zh.json` (above). Kreta Ayer Rd 水车路 also per Savage and Yeoh, *Singapore Street Names* (cited on https://en.wikipedia.org/wiki/Kreta_Ayer_Road). `street_names_zh.json` now keeps simplified forms in `zh` (South Bridge Rd 桥南路, as on the LTA bus-stop names; Kreta Ayer Square 牛车水广场) with the traditional OSM tag in `zhHant`. | as above | as above |

No Google Maps, Places, Street View or 3D Tiles content was used for any of the above.

## Round 2 references: Chinatown Complex, People's Park Complex, skyline facades, Smith St, Blk 333 (2026-12-08, am-world)

All modelled by hand on procedural canvas textures; the photos below were looked at for colours, layout
and proportions only (no pixels copied, nothing traced). Textures reused: ambientCG `Granite005A` (steps)
and Poly Haven `painted_plaster_wall` (painted render), both CC0 and already credited.

| Place (file) | Reference, date | Licence of the reference |
|---|---|---|
| Chinatown Complex front (`chinatownComplex.ts`): panel colours and arrangement, canopy, frame, name board | Commons File:Chinatown_Complex_09-11-2023(1).jpg to (6).jpg (2023-11-09); File:Chinatown,_Singapore_24_September_2024_01.jpg (2024-09-24); File:Singapore_(2026)_-_192.jpg (2026-11-23) | CC BY-SA 4.0 (look-only) |
| People's Park Complex (`peoplesParkComplex.ts`): red-and-white repaint, pearl logo, crown, end panels with 珍 珠 坊, service cores, podium, billboard | Owner's reference photos (2026-12-08, look-only, not in the repo); Commons File:People's_Park_Complex photos of 2026-02-17 by S5A-0043 (from Smith St and from Pagoda St); repaint dates from mothership.sg (2025-05-27) | CC BY 4.0 (look-only) |
| The Pinnacle@Duxton facade (`skyline.ts`) | Commons photos of 2023-08-14 (Julle) and 2024-01-22 (Jakubhal) | CC BY-SA 4.0 / CC BY 4.0 (look-only) |
| Hong Lim blocks colours (`skyline.ts`) | Commons photo of Hong Lim Market exterior, 2025-09-12 (Kbseah) | CC BY-SA 4.0 (look-only) |
| Tanjong Pagar Plaza colours (`skyline.ts`) | Commons photo of 2019-02-09 (Wanderingchina); older than wanted, low confidence | CC BY-SA 4.0 (look-only) |
| Kreta Ayer blocks behind Chinatown Complex (`skyline.ts`) | the 2024-09-24 Chinatown Complex photo above | CC BY-SA 4.0 (look-only) |
| Blk 333 Kreta Ayer Rd stands (19 storeys, 1981) | HDB Property Information on data.gov.sg (above), data to 2025-12-31 | Singapore Open Data Licence v1.0 |
| Smith St canopy (centre columns, soffit panels), no deck, tables or kiosks since the food street closed | Commons Smith St photos of 2026-02-17 (S5A-0043); closure on 2021-10-22 per mothership.sg; master tenancy per SLA press release (2023-11-30) | CC BY 4.0 (look-only) |
| Smith St food-street signboards (`shopfrontArt.ts` SMITH_FNB) | Invented names; types per the photos and the 2025 tenant list (yahoo / Chinatown Business Association, 2025-02-14) | n/a |

## Searched but empty in this area

- data.gov.sg LTA Bicycle Rack (d_937424cca6d1617288a82a7aeb89f76d): no racks inside the window.
- data.gov.sg SLA Lamp Post (d_1ad7921e25264140dc361e193c095c52), state-land lamp posts: none inside the window.
- data.gov.sg LTA Vehicular Bridge/Underpass/Flyover (d_97268dd70d5634bbed12c7845852ec4b): none inside the window.
- data.gov.sg NParks Parks (d_0542d48f0991541706b58059381a6eca): no NParks-managed park polygons inside the window (small parks are in `osm_areas.json` and `land_use.json`).
- LTA DataMall StreetPaint: none inside the window.
- OSM `highway=street_lamp`: none mapped in the area (use `lamp_posts.json`).

## Notes on the sources

- **NParks Trees.SG** is the public tree map at https://treessg.nparks.gov.sg (an ArcGIS Hub site). Its tree layer is a public ArcGIS feature service with no key. Only NParks inventory layers were kept (street, park, heritage). User-plotted trees (`OPS.TREEPLOTTING`) were skipped, and no personal fields (name, email) were requested. The service publishes no explicit licence, so attribute NParks and check the terms before any commercial release. The heritage-tree subset is also on data.gov.sg under the Singapore Open Data Licence.
- **LTA DataMall static geospatial files** (https://datamall.lta.gov.sg/content/datamall/en/static-data.html) download without an account key. Only the dynamic APIs (bus arrivals, bus-stop names and so on) need a key. DataMall data is provided under the Singapore Open Data Licence.
- **data.gov.sg** downloads come from `https://api-open.data.gov.sg/v1/public/api/datasets/{id}/initiate-download` then `/poll-download`, with no key.
- **OpenStreetMap** data was fetched with the Overpass API on 2026-12-06 and is licensed under ODbL 1.0. Any derived database must stay under ODbL.
- **Shopfront names (`src/game/shopfrontData.ts`, `tools/shopfronts/shopfronts.json`)** were checked on 2026-12-07 against Google Places API (New) (nearby and text search, business status) and Google Street View imagery (dates 2021-10 to 2026-03; the date used is noted per changed record in the `r18` field of `shopfronts.json`). The `placeId` values and the `src` provenance markers were removed from `shopfrontData.ts` on 2026-12-09 (no code read them); they remain only in `tools/shopfronts/shopfronts.json`, which is no longer under `public/` and is not served. Names are the text shown on the real signboards, except global and national chains and the walk-in outlets, which carry invented names (`docs/licensing/NAMES.md`). Google Maps Platform content is under the Google Maps Platform Terms of Service: check them, and the attribution rules for Places and Street View, before any public release.

## Hawker menus and prices (src/game/maxwellStalls.ts, src/food)

Not a data layer: the dishes and prices on the stall boards in Maxwell Food Centre, which are also what you can order (`src/food/stalls.ts` reads the same roster the boards are painted from). Facts only (names, dishes, typical prices); no text or images copied.

The named stalls carry invented names in the game (`docs/licensing/NAMES.md`); the real names below record which published menus the dishes and prices were checked against.

| Stall | What was checked | Source | Licence / use |
|---|---|---|---|
| Tian Tian Hainanese Chicken Rice (#01-10) | chicken rice about $5-6 a plate | Time Out Singapore, https://www.timeout.com/singapore/restaurants/tian-tian-hainanese-chicken-rice ; Michelin Guide, https://guide.michelin.com/sg/en/singapore-region/singapore/restaurant/tian-tian-hainanese-chicken-rice | facts from editorial reviews (not copyrightable); no text reused |
| Zhen Zhen Porridge (#01-54) | fish / century egg / chicken porridge $3-5 by bowl size; youtiao on the side | Seth Lui, https://sethlui.com/zhen-zhen-porridge-singapore/ ; Miss Tam Chiak, https://www.misstamchiak.com/zhen-zhen-porridge/ ; Burpple, https://www.burpple.com/zhen-zhen-porridge-maxwell-food-centre | as above |
| Maxwell Fuzhou Oyster Cake (#01-05) | oyster cake $2-2.50 | Seth Lui, https://sethlui.com/maxwell-fuzhou-oyster-cake-singapore/ ; HungryGoWhere, https://www.hungrygowhere.com/critics-reviews/maxwell-fuzhou-oyster-cake ; Burpple, https://www.burpple.com/dishes/1055614/oyster-cake-01-05-maxwell-fuzhou-oyster-cake | as above |
| Fu Shun roast meat, China Street Fritters, the kopi / juice stalls, and every unnamed stall | category staples at typical 2026 hawker prices, as painted on the in-game signboard | signboard in game (no outside source) | original |
| Kopi / teh terms (kopi-o, kopi-c, teh peng, 咖啡乌, 茶冰...) | Hokkien 乌 o͘ "black"; "C" usually traced to Hainanese *si* (鲜, fresh evaporated milk), often linked to the Carnation brand; *peng* is Hokkien 冰 "ice"; *kosong* is Malay "empty" (no sugar) | general knowledge of Singapore coffee-shop usage | original notes |

## Streetscape realism references (docs/realism/SG_STREETSCAPE.md)

Reference only: no data, images or text were copied into the repo. The geometry changes made from these references are all procedural: the LTA lamp columns, the Chinatown special pole, the bamboo and PVC blinds, and the fleet cars on the drivable spots. The references are LTA's street-work submission guide (Mar 2025) and its street-lighting checklist, LTA SDRE drawings 14-3 and 14-8, URA conservation and signage guidelines, and news and travel articles on the Chinatown light-ups. The links are in that doc. No Google Maps or Street View content was used.

## The 红乐 storyline (src/story, docs/story/HONGLE.md)

No new data source. Every story placement (红乐's table at Amoy Street Food Centre, the three satay stalls on Boon Tat St, the four Amoy St lanterns, the Swee Tower lobby door on Cecil St, the DC1 loading bay on Stanley St, the M5 route through Cecil St, McCallum St, Telok Ayer St and Cross St) was picked from the OpenStreetMap footprints and roads already in `public/data/chinatown_real.json` (ODbL 1.0, see above), checked so that no point falls inside a building. Swee Tower, Swee DC1 and Megaswee are fictional: generic signs drawn in code, no real logos, names or tenants. No Google Maps, Street View or 3D Tiles content was used to place or draw anything.

One correction to the existing OSM extract, applied in code at load (`src/game/singaporeWorld.ts`): the Amoy Street Food Centre footprint carried a 207 m height (a neighbouring tower's), so it is drawn as the two-storey hawker centre it is (11 m).

### 红乐's body (public/models/rb/Female_Adult_11_Hongle.glb)

| What | Source | Licence | Changes |
|---|---|---|---|
| Body, head mesh, rig | Microsoft Rocketbox `Female_Adult_11` (`Assets/Avatars/Adults/Female_Adult_11`, https://github.com/microsoft/Microsoft-Rocketbox), fetched 2026-12-07 | MIT, (c) Microsoft Corporation | FBX converted to glTF in the same layout as the other crowd bodies (Biped bones renamed to the Mixamo names, textures at 1024 px); the body texture repainted by `tools/hongle-dress.py` (which places the waist, shoe line and neckline in metres using `tools/hongle-mesh.json`, the meshes' bind-pose positions and UVs): the brown knit dress becomes a plain red sleeveless dress (sleeves painted as bare arms, knit normals smoothed), the knee boots bare calves and black flats, all skin re-toned to one fair tone; at conversion the belt is sunk inside the dress, the skirt flared slightly into an A-line, and the back of the head (a sculpted bun) flattened for the game's long hair. |
| Face texture | Microsoft Rocketbox `Female_Adult_03` head textures (`Assets/Avatars/Adults/Female_Adult_03/Textures/f003_head_color.tga`, `f003_head_normal.tga`), fetched 2026-12-08 | MIT, (c) Microsoft Corporation | Used on Female_Adult_11's head mesh (the Rocketbox heads share one UV layout), skin re-toned to match the body and the chest below a scoop neckline painted as the dress. |

Chosen over the alternatives looked at: the other Rocketbox women (MIT) have jackets, cardigans or long sleeves over trousers; Female_Party_01/02 and Sports_Female_02 are sleeveless but in shorts or trousers. Mixamo characters are licensed for use in games but may not be redistributed as stand-alone files, which a web game's public GLB would amount to; Quaternius and the CC0 Sketchfab women are stylised rather than photographic. Female_Adult_11's fitted knee-length knit dress was the only realistic dress body with a licence that allows shipping the file, and its tight sleeves paint over as believable bare arms. Female_Adult_03's face was picked for her after a screen of every Rocketbox woman (the softest, youngest East Asian face of the set). 红乐 stays an original character: stock avatar parts, recoloured, with procedural hair, not modelled on anyone.

## Close-up crowd textures (public/models/rbhd/*.webp)

2048 px colour maps, with 1024 px head and 512 px body normal maps, for every Rocketbox body the crowd, the police and 红乐 use, streamed in for the people nearest the camera (`src/game/peopleHd.ts`). Built by `tools/rocketbox-hd.py` from the original Rocketbox TGA textures (https://github.com/microsoft/Microsoft-Rocketbox, `Assets/Avatars/*/Textures`, MIT, (c) Microsoft Corporation, the same avatars and head pairings as the crowd GLBs in public/models/rb, see CREDITS.md; fetched 2026-12-05). 红乐's maps are her existing repaint (`tools/hongle-dress.py`, see above) written at 2048 px instead of 1024. The tool checks every colour map against the GLB's own texture (correlation 1.000 for all 16 bodies), so nobody's face or clothes change, they only get sharper. No new source. Research into other character sources (MakeHuman, MetaHuman and others) is in `docs/people/CHARACTER_SOURCES.md`; none of it ships.

## Shop staff, hawkers and the people in shop windows

No new source. Everyone inside shops is a Microsoft Rocketbox avatar from `public/models/rb` (MIT, (c) Microsoft Corporation, see CREDITS.md). Walk-in shops and food centres place the avatars themselves; aprons, caps and uniform tee colours are generated in code (`src/game/rbAttire.ts`). The people seen through the interior-mapped shop windows are cut-outs of the same avatars, posed and rendered in the browser when the game loads (`src/game/peopleSprites.ts`) and painted into the window atlases, replacing the hand-drawn figures used before. The Ready Player Me avatars and animation clips (`public/models/casual_*.glb`, `public/models/anims/*.glb`) are removed; nothing in the game used them once the Rocketbox crowd was in.

## The wider crowd (public/models/rb/x/*, public/models/rbhd/x/*)

44 more Rocketbox people for the street crowd, diners and queues (`src/game/crowdCatalog.ts`), fetched 2026-12-08 from https://github.com/microsoft/Microsoft-Rocketbox (MIT, (c) Microsoft Corporation): `Assets/Avatars/Adults`, `Assets/Avatars/Professions` and `Assets/Avatars/Children`, each avatar's `Export/<name>.fbx` and `Textures/*_color.tga`, `*_normal.tga`, `*_opacity_color.tga`. Bodies: Female_Adult_01, 02, 09, 10, 12, 13, 14, 15; Male_Adult_01, 03, 06, 08, 12, 14, 20; Business_Female_02, 04; Business_Male_01, 05, 07; Construction_Male_07, 08; Medical_Female_01; Medical_Male_01; Sports_Female_02; Sports_Male_04; Wood_Male_01; Female_Child_01, 02; Male_Child_01, 02. Faces worn on other bodies: Business_Male_02, Business_Male_06, Male_Adult_09, Male_Adult_10, Male_Adult_15, Male_Adult_17, Police_Male_01, Female_Adult_03, Female_Adult_05, Female_Adult_12, Business_Female_01, Business_Female_03, Business_Female_04, Chef_Female_01, Medical_Female_01, Medical_Female_02, Sports_Female_02.

| What | Source | Licence | Changes |
|---|---|---|---|
| Bodies, head meshes, rigs (`rb/x/<name>.glb`) | the Rocketbox avatars above | MIT, (c) Microsoft Corporation | FBX to glTF as for the first sixteen (Biped bones renamed, a HeadTop_End bone, metres); body and head 512 px, hair 256 px, WebP (2048 px faces stream in within 15 m); no normal maps in the GLB; meshopt (gltfpack). |
| Faces on other bodies | the Rocketbox head textures above | MIT | The face's skin tone carried onto the body's skin (`tools/rocketbox-crowd.py`); three faces (Female_Adult_12, Medical_Female_02, Business_Female_04) re-toned darker. |
| Recolour masks (`rb/x/<name>.mask.webp`) | made from the textures above | MIT (derived) | 256 px, lossless: where the top, bottom and hair or headscarf are, for per-person colours at run time. |
| Close-up maps (`rbhd/x/*.webp`) | the Rocketbox textures above | MIT | Head colour 2048 px, body colour 1024 px, head normal 1024 px, body normal 512 px; shared between people with the same body or face. |

Crowd mix: calibrated on the Singapore Census of Population 2020 (Department of Statistics, Singapore Open Data Licence; residents by ethnic group and age for the Chinatown planning subzone, Outram; the extract is `public/data/open/census2020_chinatown.json`), blended with an estimate of tourists and office workers on the street (`src/game/crowdCatalog.ts`).

Selection: bodies in clothes worn in Chinatown at 31 degrees (shirts, blouses, polos, shorts, cardigans for the air-con, suits for the CBD, hi-vis vests for building workers, a nurse's and a hospital orderly's whites for Outram), faces that read as Chinese, Malay, Indian, Eurasian, European and African, and the four Rocketbox children. Left out: the Gulf dress (Male_Adult_19, 21) and the burqa (Female_Adult_16), rare in Singapore; fire, military, pilot and SWAT uniforms; Sports_Female_01 and Sports_Male_01 (swimwear). Female_Adult_10's black tudung and jubah, Female_Adult_06's white tudung and Female_Child_02's headscarf are recoloured per person and weighted to a minority of Malay women.

## In-car radio music (`public/radio/`)

Every audio file in `public/radio/` was made for ZǒuBa: rendered from code by `tools/radio/render.ts` (instrument synthesis in `tools/radio/synth.ts`, scores in `tools/radio/songs.ts`), encoded to Opus/WebM at 48 kbps. No third-party recordings, samples or sound libraries were used, and no NC, ND or SA material. The game owns the arrangements and recordings and may sell them commercially. Melodies are either public domain (checked below) or original compositions. DJ idents are original Mandarin lines spoken at runtime by the game's own TTS path.

Verification note (2026-12-07): the network policy of the build session blocked the reference pages (en.wikipedia.org), so the dates and facts in the "Source checked" column come from standard references and were not re-fetched online. Re-open each URL once before release. The facts the licence rests on are: 茉莉花 is traditional (18th century); "Dreaming of Home and Mother" was published in 1851 and its composer died in 1880; 送别 was written in 1915 and Li Shutong died in 1942; Frère Jacques is 18th century. Only the shipped recordings matter commercially, and those are the game's own.

Excluded after a licence check: 月亮代表我的心 and all Teresa Teng / Mandopop repertoire (in copyright); 小河淌水 (the 1947 version by 尹宜公 is an authored adaptation still in copyright); the 1957 何仿 茉莉花 text "好一朵美丽的茉莉花" (in copyright; the older folk text is used instead); 春江花月夜 (the 1925 柳尧章 / 郑觐文 arrangement is not clearly public domain).

| File | Station | Title | Melody (composer / origin) | Lyrics | Licence status | Source checked | Performer / arrangement |
|---|---|---|---|---|---|---|---|
| `jasmine-guzheng.webm` | 古韵 Classic FM | 茉莉花 Jasmine Flower (guzheng solo) | Traditional Jiangsu folk song 鲜花调 / 茉莉花, 18th century (printed in John Barrow, *Travels in China*, 1804) | (instrumental) | Public domain (traditional, centuries old) | https://en.wikipedia.org/wiki/Mo_Li_Hua | ZǒuBa, original arrangement, synthesised |
| `songbie-erhu.webm` | 古韵 Classic FM | 送别 Farewell (erhu, yangqin) | John Pond Ordway (1824–1880), "Dreaming of Home and Mother", 1851 | (instrumental) | Public domain (published 1851; composer died 1880) | https://en.wikipedia.org/wiki/Songbie | ZǒuBa, original arrangement, synthesised |
| `kreta-morning-dizi.webm` | 古韵 Classic FM | 牛车水晨曲 Kreta Ayer Morning (dizi, pipa) | Original (ZǒuBa) | (instrumental) | Original work, owned by the game | n/a | ZǒuBa |
| `pearls-moon-erhu.webm` | 古韵 Classic FM | 珍珠山月 Pearl's Hill Moon (erhu, guzheng) | Original (ZǒuBa) | (instrumental) | Original work, owned by the game | n/a | ZǒuBa |
| `zouba-karaoke.webm` | 卡拉OK Karaoke 88 | 走吧，牛车水！ Let's Go, Chinatown! | Original (ZǒuBa) | Original (ZǒuBa) | Original work, owned by the game | n/a | ZǒuBa |
| `tigers-karaoke.webm` | 卡拉OK Karaoke 88 | 两只老虎 Two Tigers | Traditional French round "Frère Jacques", 18th century | Traditional anonymous Chinese children's rhyme | Public domain | https://en.wikipedia.org/wiki/Fr%C3%A8re_Jacques | ZǒuBa, original arrangement, synthesised |
| `jasmine-karaoke.webm` | 卡拉OK Karaoke 88 | 茉莉花 Jasmine Flower (sing-along) | Traditional Jiangsu folk song (see above) | Traditional folk text (older 鲜花调 wording; 奴 modernised to 我) | Public domain | https://en.wikipedia.org/wiki/Mo_Li_Hua | ZǒuBa, original arrangement, synthesised |
| `songbie-karaoke.webm` | 卡拉OK Karaoke 88 | 送别 Farewell (sing-along) | John Pond Ordway, 1851 (see above) | Li Shutong 李叔同 (1880–1942), 1915 | Public domain: lyrics published 1915, author died 1942 (public domain in China since 1993 under life+50, and in the US as a pre-1931 publication) | https://en.wikipedia.org/wiki/Songbie | ZǒuBa, original arrangement, synthesised |
| `getai-night-getai.webm` | 歌台 Getai Radio | 歌台之夜 Getai Night | Original (ZǒuBa) | (instrumental) | Original work, owned by the game | n/a | ZǒuBa |
| `jasmine-chacha.webm` | 歌台 Getai Radio | 茉莉花 Jasmine Flower (cha-cha) | Traditional Jiangsu folk song (see above) | (instrumental) | Public domain | https://en.wikipedia.org/wiki/Mo_Li_Hua | ZǒuBa, original arrangement, synthesised |
| `seventh-moon-getai.webm` | 歌台 Getai Radio | 七月月光 Seventh Moon | Original (ZǒuBa) | (instrumental) | Original work, owned by the game | n/a | ZǒuBa |
| `five-foot-way-lofi.webm` | 夜猫 Night Cat Lo-fi | 五脚基 Five-Foot Way | Original (ZǒuBa) | (instrumental) | Original work, owned by the game | n/a | ZǒuBa |
| `after-rain-lofi.webm` | 夜猫 Night Cat Lo-fi | 雨后 After the Rain | Original (ZǒuBa) | (instrumental) | Original work, owned by the game | n/a | ZǒuBa |
| `jingle-*.webm` | all | Station jingles | Original (ZǒuBa) | none | Original work, owned by the game | n/a | ZǒuBa |

`stations.json` holds the playlists, the credits shown in game (Phone > Settings > Music credits), and the karaoke lyric timings, all generated from the same scores so the bouncing ball matches the audio exactly. To change a song, edit `tools/radio/songs.ts` and run `npx tsx tools/radio/render.ts <track-id>` (needs ffmpeg with libopus).

## Generated textures (`public/textures/gen/`)

Made with Google Gemini image generation from text prompts only (no photos, maps, Street View or 3D tiles were given as input), then post-processed here. Gemini API outputs may be used commercially under Google's Gemini API terms. Reference photos of the real streets (Wikimedia Commons) were only looked at while judging the look; none were traced or shipped.

| File | Model | Generated | Prompt (summary) | Processing |
|---|---|---|---|---|
| `rain_streaks.webp` | gemini-3-pro-image | 2026-12-08 | Seamless grayscale mask: dark vertical rain-run grime streaks below a sill/cornice on an old tropical shophouse facade, white background | Inverted to a grime mask (white = grime), made seamless across by a cross-fade with a half-shifted copy, faded out at the bottom, 512 px, WebP. Used by `plasterize` in `src/game/facadeKit.ts` under every sill and cornice line |

## Chinatown overhead decorations (reference only, nothing derived)

`src/game/streetLanterns.ts` follows a dated accuracy spec built from Wikimedia Commons photos (viewed as references,
never shipped or traced) and news listings (facts only): Place_that_never_sleeps.jpg (2023-07-08, CC BY-SA 4.0),
Souvenir_shops_in_Chinatown_20260703_-_03.jpg (CC BY 4.0), Pagoda_Street_Chinatown_Singapore.jpg (2026-01-10,
CC BY-SA 4.0), Trengganu_Street,_Singapore,_2025_(01).jpg (CC BY-SA 4.0), 2023_Singapur_23.jpg (CC BY-SA 4.0),
Chinese_New_Year_decorations_in_Southbridge_Road.jpg (2024-01-31, CC BY-SA 4.0), Chinese_New_Year_market_in_Singapore_Chinatown_horizontal.jpg
(2024-02-09, CC BY-SA 4.0), Temple_Street,_Singapore,_2018_(01).jpg (CC BY-SA 4.0); light-up dates from The Star,
Mothership, Little Day Out and Seth Lui listings (2024-2026). The medallion, coin and moon faces and the tent stripes
are drawn in code (canvas).

## Scanned paver textures (`public/textures/pbr/pave_*`)

| File | Source | Licence | Changes |
|---|---|---|---|
| `pave_atlas_diff.jpg` (left half), `pave_atlas_nr.jpg` (left half) | ambientCG PavingStones110, 1K JPG (https://ambientcg.com/view?id=PavingStones110), downloaded 2026-12-08 | CC0 1.0 | AO multiplied into the colour. Tiled twice vertically to make a square. Normal XY and roughness packed into one map. |
| `pave_atlas_diff.jpg` (right half), `pave_atlas_nr.jpg` (right half) | ambientCG PavingStones114, 1K JPG (https://ambientcg.com/view?id=PavingStones114), downloaded 2026-12-08 | CC0 1.0 | AO multiplied into the colour. Green moss in the joints replaced with grout grey. Normal XY and roughness packed. |

Chosen to match dated photos of the real streets (reference only, nothing traced): Pagoda Street grey 100 x 200 mm concrete herringbone (Wikimedia Commons, 2019-11-04 and 2025-02-24) and Trengganu Street terracotta herringbone (Commons, 2025-02-24).

## Hawker props and dish photos (public/textures/props/*, src/game/hawker/*)

| Asset | Source | Licence | Notes |
|---|---|---|---|
| `dishes_2048.jpg`, `dishes_1024.jpg` (64 dish photos in an 8 x 8 atlas) | Generated with Google Gemini image models (23 on gemini-3-pro-image, 18 on gemini-3.1-flash-image, at 1K), from text prompts only; plates auto-cropped and packed by a local script | Generated output, usable commercially under the Gemini API terms | No photos, maps or Street View imagery were used as input. Used for menu boards, stall signs, laminated menu cards and table food. |
| Drink labels (16 invented brands), posters, hygiene grade cards, calendar, clock face, cup print, unit and licence plates | Painted in code at run time (`propMats.ts`, `maxwellDressing.ts`, `tableDressing.ts`) | Original work, owned by the game | All brands, licence numbers and notices are invented. |
| Stainless, laminate, condensation, fibreglass, meat skin textures | Painted in code at run time | Original work, owned by the game | |
| All prop geometry (crockery, woks, pots, fridges, glass cases, hanging meats, tables, stools, cups) | Procedural (lathes and sweeps in `propGeo.ts`) | Original work, owned by the game | |

## Shop rooms behind the shophouse shopfronts (src/game/shopRooms/*)

Real rooms replace the painted shop interiors. Everything in them is modelled and painted in code (geometry,
floor mosaic / terrazzo / cement-tile textures, menu boards, clock, calendar, labels; all brands invented).
Surfaces reuse the CC0 scans already listed above (marble, wood, tiles, plaster, metal). The photos below were
studied as references only: nothing is shipped, traced or sampled from them.

| Reference (Wikimedia Commons) | Date | Licence | Author | Studied for |
|---|---|---|---|---|
| [Drinks stall in a coffee shop in Singapore - 20131030.jpg](https://commons.wikimedia.org/wiki/File:Drinks_stall_in_a_coffee_shop_in_Singapore_-_20131030.jpg) | 2013-10-30 | CC0 | ProjectManhattan | Kopitiam drinks counter: stainless counter, glass riser, cold-drink dispensers, hanging kopi pots, glass-door fridge, crates, lit menu, wall fan |
| [Coffeemakers; Storytellers.jpg](https://commons.wikimedia.org/wiki/File:Coffeemakers;_Storytellers.jpg) | 2023-07-01 | CC BY-SA 4.0 | Limgengabraham | Kopi station of a coffee shop open since 1974: steel cup cabinet with sliding glass, cloth socks on a wall hook, opened condensed-milk tins, white dado tiles with paint above, small floor tiles |
| [Economical rice stall in a coffee shop in Singapore - 20131031.jpg](https://commons.wikimedia.org/wiki/File:Economical_rice_stall_in_a_coffee_shop_in_Singapore_-_20131031.jpg) | 2013-10-31 | CC0 | ProjectManhattan | Cooked-food stall inside a coffee shop |
| [Chin Mee Chin Confectionery (2025) - img 04.jpg](https://commons.wikimedia.org/wiki/File:Chin_Mee_Chin_Confectionery_(2025)_-_img_04.jpg) | 2025-03-15 | CC BY 4.0 | Chainwit. | Coffee-shop entry: tiled dado, shelf on brackets, folding gate |
| [Kaya toast dip into soft boiled egg.jpg](https://commons.wikimedia.org/wiki/File:Kaya_toast_dip_into_soft_boiled_egg.jpg) | 2020-10-18 | CC BY-SA 4.0 | Pinklily08 | Table setting: kaya toast, soft-boiled eggs in a saucer |

The menu boards in a kopitiam list exactly what its order card sells (`src/food/boards.ts`). No Google Maps,
Street View or Places imagery was used for the rooms.

## Scanned paver textures (`public/textures/pbr/pave_*`)

| File | Source | Licence | Changes |
|---|---|---|---|
| `pave_atlas_diff.jpg` (left half), `pave_atlas_nr.jpg` (left half) | ambientCG PavingStones110, 1K JPG (https://ambientcg.com/view?id=PavingStones110), downloaded 2026-12-08 | CC0 1.0 | AO multiplied into the colour. Tiled twice vertically to make a square. Normal XY and roughness packed into one map. |
| `pave_atlas_diff.jpg` (right half), `pave_atlas_nr.jpg` (right half) | ambientCG PavingStones114, 1K JPG (https://ambientcg.com/view?id=PavingStones114), downloaded 2026-12-08 | CC0 1.0 | AO multiplied into the colour. Green moss in the joints replaced with grout grey. Normal XY and roughness packed. |

Chosen to match dated photos of the real streets (reference only, nothing traced): Pagoda Street grey 100 x 200 mm concrete herringbone (Wikimedia Commons, 2019-11-04 and 2025-02-24) and Trengganu Street terracotta herringbone (Commons, 2025-02-24).

`public/models/landmarks/` and `public/textures/landmarks/` (statuary meshes, colour and normal atlases, moulding
trim sheet for the South Bridge Rd landmarks) are original, generated by `tools/landmarks/`; no external data. The
reference photographs (Wikimedia Commons; CC BY / CC BY-SA / CC0, per file) are listed in
`docs/realism/LANDMARK_REFS.md` and were viewed only, never shipped or traced.


## Scanned material sets for render, paving and props (`public/textures/pbr/`, 2026-12-10, am-golden)

Licences checked 2026-12-10: ambientCG states that all its assets are CC0 1.0 (https://docs.ambientcg.com/license/);
Poly Haven states the same for all its assets (https://polyhaven.com/license). All downloaded as 2K JPG on 2026-12-10.
Built by a one-off script (sharp): luminance normalised, maps packed. Encoded to KTX2 at 2K on high and 1K on medium
and low (tools/textures/rules.mjs).

| File | Source | Licence | Changes |
|---|---|---|---|
| `pagoda_pave_c.jpg`, `pagoda_pave_nr.jpg` | Poly Haven herringbone_pavement by Charlotte Baglioni (https://polyhaven.com/a/herringbone_pavement), photoscan | CC0 1.0 | Colour turned into neutral grey luminance, joints lifted by the AO map, mean set to 0.2 linear. Normal XY and roughness packed into one map. |
| `plaster_scan_nr.jpg` | Poly Haven painted_plaster_wall by Amal Kumar (https://polyhaven.com/a/painted_plaster_wall), photoscan | CC0 1.0 | Normal XY in red and green; the colour's luminance, normalised to mean 0.5, in blue. |
| `grime_macro.jpg` (red) | Poly Haven plastered_wall_04 by Rob Tuytel (https://polyhaven.com/a/plastered_wall_04), photoscan | CC0 1.0 | Luminance only, normalised to mean 0.5, 1K. |
| `grime_macro.jpg` (green), `props_atlas_*.jpg` (bottom left) | ambientCG Concrete034 (https://ambientcg.com/view?id=Concrete034), photo-based | CC0 1.0 | Luminance normalised. In the atlas: normal XY and roughness. |
| `grime_macro.jpg` (blue) | ambientCG PaintedPlaster017 (https://ambientcg.com/view?id=PaintedPlaster017), photogrammetry | CC0 1.0 | Luminance only, normalised to mean 0.5. |
| `props_atlas_*.jpg` (top left) | ambientCG Plastic006 (https://ambientcg.com/view?id=Plastic006), procedural | CC0 1.0 | Scuffs and scratches as a luminance multiplier; normal XY and roughness. |
| `props_atlas_*.jpg` (top right) | ambientCG Metal032 (https://ambientcg.com/view?id=Metal032), procedural | CC0 1.0 | Luminance multiplier; normal XY and roughness. |
| `props_atlas_*.jpg` (bottom right) | Poly Haven blue_metal_plate by Rob Tuytel (https://polyhaven.com/a/blue_metal_plate), photoscan | CC0 1.0 | Luminance multiplier (the blue paint taken out); normal XY and roughness. |

## Kopitiams and the Keong Saik wedge

Added 2026-12-08. Shop records in `src/game/shopfrontData.ts` (mirrored in `tools/shopfronts/shopfronts.json`, note field `r19`). Nothing here comes from Google Maps, Places, Street View or 3D Tiles.

| What | Source | Date | Licence / use |
|---|---|---|---|
| The wedge at Keong Saik Rd / Teck Lim Rd is OSM building 771 (36 Keong Saik Rd), not building 477 (477 is the Keong Saik Rd / Neil Rd corner) | OSM POI n4882160421 and the building footprints in `singapore_osm.json` | OSM extract as logged above | ODbL 1.0 |
| Wedge history: triangular three-storey building with a red-and-white facade; Tong Ah Eating House there from 1939 to 14 July 2013, then at 35 Keong Saik Rd; a burger restaurant from May 2014 with a 3rd-floor bar and a rooftop bar; Potato Head left in October 2024; successor "1939" closed 31 May 2025; a new multi-level dining concept reported from mid-November 2025 | Wikipedia, "Tong Ah Building" (https://en.wikipedia.org/wiki/Tong_Ah_Building); Mothership 2024-10 and 2025-05, Time Out Singapore 2024-10 and 2025-05 | read 2026-12-08 | facts only, nothing copied |
| Wedge form and colours: white walls, rounded street corner with red horizontal bands at every floor, red-framed louvred windows with louvred vents over them, stepped parapet dated "1939" with a red mast, 東亞 in red over the ground floor, white arcade columns with red caps | Commons "Dong Ya building, Chinatown.jpg" by Tonyndr (taken 2020-12-17, CC BY-SA 4.0); Commons "36 Keong Saik Road Singapore (2025) - img 01/03/05.jpg" by Chainwit. (taken 2025-03-08, CC BY 4.0) | 2020-12-17, 2025-03-08 | used as reference only (colours and form), no pixels copied |
| Wedge record name "SAM KOK LAU 三角楼 Kitchen · Rooftop Bar" | invented (Cantonese for "triangle house"); the operators changed in 2024 and 2025, so no real brand is shown | n/a | original |
| Tong Ah Eating House at 35 Keong Saik Rd is a coffee shop (record kind "eating house") | Wikipedia (above); Straits Times 2013-07-13 report as reposted; listings giving 35 Keong Saik Rd | read 2026-12-08 | facts only |
| Tiong Shian Porridge Centre, 265 New Bridge Rd, is a coffee shop with about 40 tables, half on the pavement | Burpple and OpenRice reviews; NEA list (above) has 5 licences at 265 New Bridge Rd, 4 of them individual stall holders | read 2026-12-08 | facts only; NEA list under Singapore Open Data Licence v1.0 |
| Ocean Curry Fish Head, 181 Telok Ayer St, trades as a stall in a coffee shop | Makansutra feature; NEA list: 3 individual stall licences at 181 Telok Ayer St | read 2026-12-08 | facts only; Singapore Open Data Licence v1.0 |
| Yi Xin Vegetarian, 39 Temple St, is a cai fan eating house | Seth Lui and Johor Kaki reviews; NEA list: 3 individual stall licences at 39/41 Temple St | read 2026-12-08 | facts only; Singapore Open Data Licence v1.0 |
| Nanyang Old Coffee, 268 South Bridge Rd, is a kopi-and-toast coffee shop with a small coffee museum upstairs | chinatown.sg listing; reviews | read 2026-12-08 | facts only |
| Not added: Foong Kee Coffee Shop, 6 Keong Saik Rd (still on OSM) | closed 15 June 2021, unit sold (ladyironchef 2021-05; Commonwealth Crescent reopening reported 2023-02) | read 2026-12-08 | n/a |

The wedge's shell (`src/game/keongSaikWedge.ts`, 2026-12-09) is modelled from the two dated Commons photo sets above (look-only): rounded nose fitted to the OSM footprint's short end, ledges, windows, vents, columns, the stepped 1939 parapet with its mast and the 東亞 lettering. Textures are painted procedurally; the plaster detail is the existing CC0 set used by `facadeKit.plasterize`.

How "coffee shop" was judged: the NEA list does not say which licences are coffee shops, so an address with several licences held by individuals (stall holders) under one roof was taken as a multi-stall coffee shop, and then checked against a dated review or listing before the record changed. HDB void-deck coffee shops on the NEA list (Blk 5 Banda St #01-52, Blk 34 Upper Cross St) are not shop records: those blocks are drawn by the skyline layer, which has no ground-floor shop units yet.

## Yue Hwa Building, The Majestic and People's Park Centre (2026-12-09, am-world)

Both buildings are drawn in `src/game/plainBuildings.ts` (styles `emporium` and `theatre`) on procedural canvas textures. The photos were used for colour, form and proportion only (no pixels copied, nothing traced). The plaster detail is the CC0 set already used by `facadeKit.plasterize`.

| What | Reference, date | Licence |
|---|---|---|
| Yue Hwa Building, 70 Eu Tong Sen St (former Great Southern Hotel): five storeys of cream render, oxblood bands at every floor and over each window, dark three-light windows, arched five-foot way, deep eaves on red brackets, rooftop pavilion. The red 裕華國貨 / YUE HWA banners are the shop's branding and are not drawn | Commons File:(SGP-Singapore)_Yue_Hwa_Building_2026-02-17.jpg by S5A-0043 (taken 2026-02-17); File:Yue_Hwa_Building,_Singapore,_2025_(01).jpg by Bahnfrend (taken 2025-02-24) | CC BY 4.0 / CC BY-SA 4.0 (look-only) |
| The Majestic, 80 Eu Tong Sen St (1928 Majestic Theatre, conserved): white walls, green-framed windows, polychrome tile frame, stepped tiled gable, ceramic Cantonese-opera panels, its own name in green capitals | Commons File:The_Majestic,_Singapore,_2025_(01).jpg by Bahnfrend (taken 2025-02-24); File:Chinatown-SG_-_The_Majestic_(2025)_-_img_01.jpg and img_03.jpg by Chainwit. (taken 2025-03-08) | CC BY-SA 4.0 / CC BY 4.0 (look-only) |
| The Majestic was rebuilt as a three-storey mall and opened on 2003-01-17 | Wikipedia, "The Majestic, Singapore" (read 2026-12-09) | facts only |
| People's Park Centre, 101 Upper Cross St, is still standing. Its third collective-sale tender (S$1.48 billion guide price) ran from 2026-07-16 to 2026-09-16; no sale result or demolition was found. It is over 45 m tall, so the game keeps its photogrammetry tiles | EdgeProp, "People's Park Centre takes third stab at collective sale with $1.48 bil guide price" (2026-07); Stacked Homes and The Independent SG reports of the same tender | facts only |

## Driving model and driving sound (src/game/drive, src/game/ambientAudio.ts)

| What | Source | Licence | Notes |
|---|---|---|---|
| Vehicle dynamics (suspension, tyres, engine, gearbox, assists) | Own code | Owned by the game | Published methods only (ray-cast suspension, simplified magic-formula tyre curve, combined slip, weight transfer); no third-party code or data copied |
| Open-source engines reviewed and not used | Rapier (Apache-2.0), cannon-es (MIT), Jolt Physics (MIT), ammo.js / Bullet (zlib), three.js examples (MIT) | n/a | Surveyed 2026-12-08; none bundled |
| Engine, tyre, wind, kerb, air-brake and impact sound | Synthesised at run time (Web Audio) | Owned by the game | No recordings or samples |
| Vehicle bodies (all) | Own code (procedural) | Owned by the game | `public/models/car.glb` and `car_lod.glb` (no recorded source) removed 2026-12-09; nothing imported remains for vehicles |

## Day sky (2026-12-09)

| What | Source | Licence | Attribution |
| --- | --- | --- | --- |
| `public/textures/env_kloofendal_48d_1k.hdr`, `public/textures/sky_kloofendal_48d_top.jpg` (day sky: lighting and the visible sky) | Poly Haven, Kloofendal 48d Partly Cloudy (Pure Sky), https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky, fetched 2026-12-09 (1K HDR, md5 c69498687e876bf68d2a8b8a62234eb9; tonemapped JPG, md5 3f2b19fa9c14943b34e5d4f480ba13ba, upper half resized to 4096x1024). Replaces Kloppenheim 03 (Pure Sky). | CC0 | none needed (Greg Zaal, Jarod Guest) |
| Day light levels (sun to sky ratio, shadow tone and colour) in `src/game/renderPipeline.ts` and `GameEngine.ts` | Tones measured in Commons photographs "Pagoda Street, Singapore, 2025 (01)" to "(03)" by Bah, taken 2025-02-24 11:23 to 11:47 | CC BY-SA 4.0 (look-only: measured, not copied) | none needed |

## Street objects (src/game/objects)

Textures in `public/textures/objects/` are generated by `tools/workshop/bake`; no third-party assets. Reference photographs (links only) are listed in `docs/objects/REFS.md`. The lamp number on the heritage post's plate comes from `lamp_posts.json` (LTA DataMall, Singapore Open Data Licence v1.0).

## Street-name sign typeface (`public/fonts/`)

| File | Source | Licence | Attribution |
|---|---|---|---|
| `fonts/Rosario-Medium-latin.woff2` | Rosario variable font, `Rosario[wght].ttf` version 1.201 from https://github.com/google/fonts/tree/main/ofl/rosario (upstream https://github.com/Omnibus-Type/Rosario), fetched 2026-12-09. Instanced at wght 500 and subset to U+0020..U+007E plus U+00E9 and U+2019 with fontTools (kerning kept), saved as WOFF2, 7.5 kB | SIL Open Font Licence 1.1, text in `fonts/Rosario-OFL.txt` (no reserved font name declared) | Copyright 2019 The Rosario Project Authors (https://github.com/Omnibus-Type/Rosario) |

Used only for the English lettering of the street-name signs. The choice and the comparison with other open typefaces are in `docs/objects/REFS.md`, object 3. The Chinese lettering uses the device's own Hei face; no Chinese font is bundled.

## Maxwell Food Centre hall (src/game/hawker/hallFloor.ts, stallBay.ts, hallRoof.ts, hallFixtures.ts)

No third-party assets. Floor tiles, decals, stall-name and price-label atlases, printed cards, hall signs, lantern paper and wall tiles are painted in code when the hall is built. Drink labels, payment cards, QR patterns and notices are invented. Reference photographs (links only) are listed in `docs/objects/REFS.md`, section 12.

## Hero street floor (src/game/ground/hero, 2026-12-09)

| What | Source | Licence | Notes |
|---|---|---|---|
| `public/data/hero_ground/stretches.json` (sections of Pagoda St and South Bridge Rd) | Derived by `tools/hero_ground/derive_streets.py` from this folder's `kerb_lines`, `lane_markings`, `arrow_markings`, `word_markings`, `road_crossings`, `lamp_posts`, `bollards`, `control_boxes` (LTA DataMall / data.gov.sg), `trees` (NParks) and the game's building outlines | Singapore Open Data Licence v1.0 (as the layers it reads) | attribution as for those layers |
| `public/textures/hero/asphalt_a.webp`, `asphalt_n.webp`, `micro.webp` | Generated by `tools/hero_ground/gen_textures.py` (graded aggregate placed by numbers, procedural noise) | Owned by the game | no third-party input |
| Dimensions of kerbs, drains, gratings, tactile tiles, markings; tones of paving and asphalt | LTA Standard Details of Road Elements, BCA Code on Accessibility, Commons photographs (links and dates in `docs/ground/REFS.md`) | facts and measurements only (look-only) | no photograph or drawing is stored |

## Day sky (2026-12-09)

| What | Source | Licence | Attribution |
| --- | --- | --- | --- |
| `public/textures/env_kloofendal_48d_1k.hdr`, `public/textures/sky_kloofendal_48d_top.jpg` (day sky: lighting and the visible sky) | Poly Haven, Kloofendal 48d Partly Cloudy (Pure Sky), https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky, fetched 2026-12-09 (1K HDR, md5 c69498687e876bf68d2a8b8a62234eb9; tonemapped JPG, md5 3f2b19fa9c14943b34e5d4f480ba13ba, upper half resized to 4096x1024). Replaces Kloppenheim 03 (Pure Sky). | CC0 | none needed (Greg Zaal, Jarod Guest) |
| Day light levels (sun to sky ratio, shadow tone and colour) in `src/game/renderPipeline.ts` and `GameEngine.ts` | Tones measured in Commons photographs "Pagoda Street, Singapore, 2025 (01)" to "(03)" by Bah, taken 2025-02-24 11:23 to 11:47 | CC BY-SA 4.0 (look-only: measured, not copied) | none needed |

## Shop-sign typefaces (`public/fonts/signs/`)

Nineteen faces, 954,948 bytes in all as WOFF2, each subset by `tools/signs/subset.py` to the glyphs the game's sign texts use (850 strings, 348 Chinese characters, 16 Hangul syllables, Latin U+0020..U+007E and a few marks). Only the subsets are shipped; the licences travel with them. Reserved font names, where a licence declares one, are not used: the files are loaded under the family names `ZBSign <id>`. The choice of faces and the comparison strips are in `docs/signs/REFS.md`.

| File | Source | Licence | Copyright |
|---|---|---|---|
| `fonts/signs/kaiTrad.woff2` (138.4 kB) | `YujiSyuku-Regular.ttf` from https://github.com/google/fonts/tree/main/ofl/yujisyuku, fetched 2026-12-09; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/yujisyuku-OFL.txt` | Copyright 2021 The Yuji Project Authors (https://github.com/Kinutafontfactory/Yuji) |
| `fonts/signs/antique.woff2` (85.0 kB) | `ZenAntique-Regular.ttf` from https://github.com/google/fonts/tree/main/ofl/zenantique, fetched 2026-12-09; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/zenantique-OFL.txt` | Copyright 2021 The Zen Antique Project Authors (https://github.com/googlefonts/zen-antique) |
| `fonts/signs/kai.woff2` (105.5 kB) | `LXGWWenKaiTC-Bold.ttf` from https://github.com/google/fonts/tree/main/ofl/lxgwwenkaitc, fetched 2026-12-09; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/lxgwwenkaitc-OFL.txt` | Copyright 2024 The LXGW WenKai Project Authors (https://github.com/lxgw/LxgwWenkaiTC) |
| `fonts/signs/brush.woff2` (140.2 kB) | `MaShanZheng-Regular.ttf` from https://github.com/google/fonts/tree/main/ofl/mashanzheng, fetched 2026-12-09; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/mashanzheng-OFL.txt` | Copyright 2018 The Ma Shan Zheng Project Authors (https://github.com/googlefonts/mashanzheng) |
| `fonts/signs/xing.woff2` (106.1 kB) | `ZhiMangXing-Regular.ttf` from https://github.com/google/fonts/tree/main/ofl/zhimangxing, fetched 2026-12-09; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/zhimangxing-OFL.txt` | Copyright 2018 The Zhi Mang Xing Project Authors (https://github.com/googlefonts/zhimangxing) |
| `fonts/signs/hei.woff2` (59.6 kB) | `NotoSansSC[wght].ttf` from https://github.com/google/fonts/tree/main/ofl/notosanssc, fetched 2026-12-09, instanced at wght 900; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/notosanssc-OFL.txt` | Copyright 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source' |
| `fonts/signs/song.woff2` (77.4 kB) | `NotoSerifSC[wght].ttf` from https://github.com/google/fonts/tree/main/ofl/notoserifsc, fetched 2026-12-09, instanced at wght 900; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/notoserifsc-OFL.txt` | Copyright 2012 Google Inc. All Rights Reserved. |
| `fonts/signs/deco.woff2` (61.1 kB) | `ZCOOLQingKeHuangYou-Regular.ttf` from https://github.com/google/fonts/tree/main/ofl/zcoolqingkehuangyou, fetched 2026-12-09; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/zcoolqingkehuangyou-OFL.txt` | Copyright 2018 The ZCOOL QingKe HuangYou Project Authors (https://www.github.com/googlefonts/zcool-qingke-huangyou) |
| `fonts/signs/wei.woff2` (81.3 kB) | `ZCOOLXiaoWei-Regular.ttf` from https://github.com/google/fonts/tree/main/ofl/zcoolxiaowei, fetched 2026-12-09; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/zcoolxiaowei-OFL.txt` | Copyright 2018 The ZCOOL XiaoWei Project Authors (https://github.com/googlefonts/zcool-xiaowei/) |
| `fonts/signs/kr.woff2` (9.9 kB) | `NotoSansKR[wght].ttf` from https://github.com/google/fonts/tree/main/ofl/notosanskr, fetched 2026-12-09, instanced at wght 700; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/notosanskr-OFL.txt` | Copyright 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source' |
| `fonts/signs/gothic.woff2` (7.2 kB) | `Oswald[wght].ttf` from https://github.com/google/fonts/tree/main/ofl/oswald, fetched 2026-12-09, instanced at wght 600; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/oswald-OFL.txt` | Copyright 2016 The Oswald Project Authors (https://github.com/googlefonts/OswaldFont) |
| `fonts/signs/cond.woff2` (6.1 kB) | `ArchivoNarrow[wght].ttf` from https://github.com/google/fonts/tree/main/ofl/archivonarrow, fetched 2026-12-09, instanced at wght 700; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/archivonarrow-OFL.txt` | Copyright 2019 The Archivo Narrow Project Authors (https://github.com/Omnibus-Type/ArchivoNarrow) |
| `fonts/signs/grot.woff2` (9.1 kB) | `LibreFranklin[wght].ttf` from https://github.com/google/fonts/tree/main/ofl/librefranklin, fetched 2026-12-09, instanced at wght 700; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/librefranklin-OFL.txt` | Copyright 2020 The Libre Franklin Project Authors (https://github.com/googlefonts/Libre-Franklin) |
| `fonts/signs/didot.woff2` (12.6 kB) | `PlayfairDisplay[wght].ttf` from https://github.com/google/fonts/tree/main/ofl/playfairdisplay, fetched 2026-12-09, instanced at wght 700; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/playfairdisplay-OFL.txt` | Copyright 2017 The Playfair Display Project Authors (https://github.com/clauseggers/Playfair-Display), with Reserved Font Name "Playfair Display" |
| `fonts/signs/serif.woff2` (11.6 kB) | `LibreBaskerville[wght].ttf` from https://github.com/google/fonts/tree/main/ofl/librebaskerville, fetched 2026-12-09, instanced at wght 700; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/librebaskerville-OFL.txt` | Copyright 2012 The Libre Baskerville Project Authors (https://github.com/impallari/Libre-Baskerville) with Reserved Font Name Libre Baskerville. |
| `fonts/signs/roman.woff2` (10.0 kB) | `Cinzel[wght].ttf` from https://github.com/google/fonts/tree/main/ofl/cinzel, fetched 2026-12-09, instanced at wght 600; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/cinzel-OFL.txt` | Copyright 2020 The Cinzel Project Authors (https://github.com/NDISCOVER/Cinzel) |
| `fonts/signs/slab.woff2` (5.8 kB) | `AlfaSlabOne-Regular.ttf` from https://github.com/google/fonts/tree/main/ofl/alfaslabone, fetched 2026-12-09; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/alfaslabone-OFL.txt` | Copyright 2016 The Alfa Slab One Project Authors (http://www.jmsole.cl | info@jmsole.cl), with Reserved Font Name "Alfa Slab". |
| `fonts/signs/script.woff2` (15.8 kB) | `KaushanScript-Regular.ttf` from https://github.com/google/fonts/tree/main/ofl/kaushanscript, fetched 2026-12-09; subset to the game's sign glyphs | SIL Open Font Licence 1.1, text in `fonts/signs/kaushanscript-OFL.txt` | Copyright (c) 2011, Pablo Impallari (www.impallari.com|impallari@gmail.com), |
| `fonts/signs/script2.woff2` (11.7 kB) | `Yellowtail-Regular.ttf` from https://github.com/google/fonts/tree/main/apache/yellowtail, fetched 2026-12-09; subset to the game's sign glyphs | Apache Licence 2.0, text in `fonts/signs/yellowtail-LICENSE.txt` | Copyright (c) 2011 by Brian J. Bonislawsky DBA Astigmatic (AOETI) |

The sign faces themselves (lettering, lacquer, gilding, paint, acrylic) are painted at run time by `src/game/signs/paint.ts`; the hardware atlas `public/textures/objects/signkit_*.webp` is generated by `tools/workshop/bake/recipes/signkit.ts`. No third-party image is used. Reference photographs and pages (links only) are in `docs/signs/REFS.md`.

| What | Source | Licence | Attribution |
| --- | --- | --- | --- |
| `public/textures/env_kloofendal_48d_1k.hdr`, `public/textures/sky_kloofendal_48d_top.jpg` (day sky: lighting and the visible sky) | Poly Haven, Kloofendal 48d Partly Cloudy (Pure Sky), https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky, fetched 2026-12-09 (1K HDR, md5 c69498687e876bf68d2a8b8a62234eb9; tonemapped JPG, md5 3f2b19fa9c14943b34e5d4f480ba13ba, upper half resized to 4096x1024). Replaces Kloppenheim 03 (Pure Sky). | CC0 | none needed (Greg Zaal, Jarod Guest) |
| Day light levels (sun to sky ratio, shadow tone and colour) in `src/game/renderPipeline.ts` and `GameEngine.ts` | Tones measured in Commons photographs "Pagoda Street, Singapore, 2025 (01)" to "(03)" by Bah, taken 2025-02-24 11:23 to 11:47 | CC BY-SA 4.0 (look-only: measured, not copied) | none needed |

## Buddha Tooth Relic Temple hero landmark (src/game/landmarks/hero, opt-in)

| What | Source | Licence | Notes |
|---|---|---|---|
| Geometry, lion sculpture, materials | Own code | Owned by the game | Built in code; nothing imported |
| `textures/objects/hero_glaze*`, `hero_paint*`, `hero_gold*`, `hero_stone*`, `hero_weather.webp` | Own code (`tools/workshop/bake/recipes/heroTemple.ts`) | Owned by the game | Baked from procedural noise and drawn shapes; no photograph used |
| Heights, materials, roof tiles (Japanese, Nara), gilt-bronze ornaments, 37.966 m height, OM end discs, door studs | `docs/landmarks/REFS.md` (temple's own site, design institute page, press) | facts only | Photographs are look-only and are not in the repository |

## Hero street trees (src/game/trees/hero, opt-in ?herotrees=1)

## Hero street trees (src/game/trees/hero, opt-in ?herotrees=proc; was ?herotrees=1)

| What | Source | Licence | Notes |
|---|---|---|---|
| Species chosen, reference heights and girths, positions | `trees.json` above (NParks Trees.SG) | as above | Angsana: median of the 12 on the five Chinatown roads (girth 3.0 m, 18-21 m). Yellow Flame: median of the 142 trees of 9 m and over in the window (girth 1.9-2.0 m, 12-15 m) |
| Crown shape, bark, leaf and flower descriptions, leaflet sizes | NParks Flora & Fauna Web, PROSEA, Kew POWO, NTBG, JCU, GlobinMed, NParks Heritage Trees, NLB Infopedia, Wong Yew Kwan (Gardens' Bulletin) | facts only | every link in `docs/trees/REFS.md` |
| Textures `public/textures/trees/hero/*` | made in this project (`tools/workshop/bake`) | owned by the game | no photographs or third-party images used |
| Reference photographs | Wikimedia Commons files listed in `docs/trees/REFS.md` | CC BY / CC BY-SA (look-only) | not copied, cropped or traced into the repository |

## Hero shophouse (src/game/facades/hero)

| What | Source | Licence | Notes |
|---|---|---|---|
| Geometry, textures (plaster, timber, clay, metal, glass, floor tiles, stain decals), shaders | Own code | Owned by the game | Nothing imported; the floor tile pattern is our own drawing |
| Dimensions, paints and fixtures of 71 Pagoda Street | Measured from Commons "Singapore (SG), China Town, Pagoda Street -- 2019 -- 4505.jpg", Dietmar Rabich, taken 2019-11-04 | CC BY-SA 4.0 (look-only: measured, not copied) | Method and 138 points in `docs/facades/HERO_MEASUREMENTS.md` |
| Plot frontage and depth | `conserved_buildings.json` (URA Master Plan 2025 conserved building layer) | Singapore Open Data Licence v1.0 | already listed above |
| Other references (URA guidelines, Roots, archives) | links only, in `docs/facades/REFS.md` | facts only | pages could not be opened from the build machine on 2026-12-09; marked so |
| Shop name on the signboard, tenant name on the blade sign | invented | n/a | no real business name or logo |
| Paints of nos. 69, 73 and 75 Pagoda Street (`units/pagodaRow.ts`) | read from the same photograph (4505) | CC BY-SA 4.0 (look-only) | their dimensions are no. 71's; shop names invented |
| Cable bundles on the beam, grime on piers, floodlight shape | looked at on Commons "Singapore (SG), China Town, Smith Street -- 2019 -- 4521.jpg" (2019-11-04, CC BY-SA 4.0), "Five foot way in Chinatown, Singapore - 20121017.jpg" (CC BY 2.0) and photograph 4505 | look-only | per-file sources in `set7/street/SOURCES.txt` on the reference branch; listed in `docs/facades/REFS.md` |
| Where nos. 69, 73, 75 stand for the street switch | OpenStreetMap address points already in `pois.json`, and one plot pitch from no. 71 | ODbL (already listed above) | could be one plot out |

## Hero food (src/game/food/hero)

Every surface of the close-up kaya toast set (bread, kaya, butter, eggs, soy, cup and saucer print, coffee, glass, marble, receipt, tissue pack) is made in code at run time; no third-party image, model or texture is used. Reference photographs were looked at only (branch `refs-lookonly`, `set6/kaya/SOURCES.txt`); crops of them appear in the review sheets under `docs/food/shots/hero/` beside the renders, each captioned with its file name, date and licence (CC BY 2.0, CC BY 4.0, CC BY-SA 4.0, CC0, Wikimedia Commons). The receipt and tissue pack carry invented text and no real brand.

## Hero person (`public/models/hero/`, 2026-12-09)

| What | Source | Licence | Attribution |
|---|---|---|---|
| `models/hero/auntie_body_lod*.glb` (skin surface, teeth, tongue, lash strips, expression shapes, skin weights) | MakeHuman / MPFB2 base mesh hm08, targets, expression units (asian set), default rig joints and weights: https://github.com/makehumancommunity/mpfb2 at commit 3dd4b202ab5c2f1ac47e391d89302e0258ca3803, `src/mpfb/data/`, fetched 2026-12-09. Morphed, re-rigged and subdivided by `tools/people/hero/build_body.py` with the recipe in `tools/people/hero/characters/auntie.py` | CC0 1.0 (assets; MPFB2 LICENSE.md section C) | none needed (MakeHuman team, www.makehumancommunity.org) |
| `models/hero/auntie_{hair,clothes,props}_lod*.glb`, `textures/hero/*` (skin, eye, hair, cloth, prop maps, far card) | Generated by `tools/people/hero/*.py` and `tools/people/impostor.py` from the body above and from code alone: no photograph, scan or third-party texture. The bake reads MPFB2's CC0 region masks (`src/mpfb/data/textures/mpfb_{lips,eyelids,ears,face,fingernails,toenails}.jpg`, same commit) to find those regions; they are not shipped | own work; masks CC0 1.0 | none needed |
| Skeleton (bone names and rest orientations) | Microsoft Rocketbox, as the crowd | MIT | as above |
| Eyes, skin, hair, clothes, accessories, all textures | Own code | Owned by the game | none |

No scan and no photograph of a person is used. Reference photographs (links only): `docs/people/REFS.md`.


## Street trees built in Blender (src/game/trees/baked, opt-in ?herotrees=1; 2026-12-09)

| What | Source | Licence | Notes |
|---|---|---|---|
| `public/models/trees/<species>/*.glb`, `*.ktx2`, `manifest.json`, `index.json` | made in this project by `tools/blender/trees` (Blender 4.2 as the `bpy` module from PyPI, the Blender Foundation's official build; Cycles CPU bakes and renders; gltf-transform meshopt; Basis Universal KTX2 via the `ktx2-encoder` npm package) | owned by the game (Blender is GPL-3.0; its output is ours) | no photographs, scans or third-party meshes |
| Leaf, bark and litter textures (`leaf`, `bark_a`, `bark_n`, `litter`) | drawn by code (`tools/blender/trees/textures.py`) | owned by the game | The brief asked for scanned or photographed CC0 leaf textures from Poly Haven or ambientCG. On 2026-12-09 neither host (nor Wikimedia Commons, download.blender.org or GitHub releases) was reachable from the build machine (proxy refused the connection), so no scanned leaf was used; this is queued for a run with access, and the swap is one file per species (`leaf.png` before encoding). |
| Species blocks: heights, girths, genera | `trees.json` above (NParks Trees.SG) | as above | |
| Botany (crown form, leaves, bark, fruit, flowers) | NParks Flora & Fauna Web, PROSEA, Kew POWO, NParks Heritage Trees, NLB Infopedia (links in `docs/trees/REFS.md`) | facts, not copied text | |
| Reference photographs for the sheets | Wikimedia Commons, from the look-only set (`origin/refs-lookonly`, set5/temple): "BTRTM as seen from Maxwell MRT entrance (2025) - img_04" (2025-03-02, CC BY 4.0) and "img_08" | CC BY 4.0 | shown on the comparison sheet with credit; not used as a texture or traced |

## Traffic calibration facts (hero traffic, 2026-12-09)

| What | Source | Licence | Used for |
|---|---|---|---|
| Average arterial speed in the weekday peak hours (8-9 am, 6-7 pm), about 25-29 km/h over the published years | LTA "Road Traffic Conditions during Peak Hours" (data.gov.sg collection 379, dataset d_26f6afadf2f86b2004f9a1e28f5564cc), values read through a web search summary on 2026-12-09: data.gov.sg does not resolve from the build machine, so the table itself was not downloaded | Singapore Open Data Licence v1.0 | target for the simulated arterial speeds (`docs/traffic/TRAFFIC_NUMBERS.md`) |
| Default urban speed limit 50 km/h; amber 3 s | LTA (as cited in `docs/traffic/TRAFFIC_NUMBERS.md`) | facts | free speeds, signal plan |
| Coordinated signals (GLIDE) | LTA, as cited in `docs/traffic/TRAFFIC_NUMBERS.md` | fact | the green wave in `trafficSignals.ts` (offsets are the game's, not LTA's timing plans) |

## Chinatown Food Street, dated state 2014-2021 (src/game/foodStreetHero.ts, opt-in)

No third-party assets. `public/textures/objects/fstreet_*.webp` are painted in code by `tools/workshop/bake/recipes/fstreet.ts`; stall signboards and menu strips are painted at run time (dish pictures from `hawkerArt.ts`). Stall names are invented. Facts used: closure on 2021-10-22 and the 24 hawker stalls of the 2014 revamp (Mothership, October 2021; Time Out Singapore, 2021-10-27; NLB Infopedia; Street Directory), all read 2026-12-09. Layout and colours from the Commons photographs "Smith Street, Singapore, 2018 (01)" to "(05)" (taken 2018-10-05, CC BY-SA 4.0; author as on each Commons file page) and "Smith Street, Singapore, 2014" (2014-07-25, CC BY-SA 4.0), look-only: measured, not copied.

Third pass, 2026-12-09: MPFB2 re-fetched at the same commit (3dd4b202ab5c2f1ac47e391d89302e0258ca3803). Looked at, look-only, for light and tone on skin and hair (nothing copied, traced or turned into a texture): "Pagoda Street, Singapore, 2025 (02)", https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(02).jpg, taken 2025-02-24, CC BY-SA 4.0, author Bah; a crop appears on the review sheet `docs/people/shots/hero/hero_inscene.jpg` with this credit. A close portrait reference was asked for and could NOT be fetched (image hosts are blocked on the build machine); none is used.

## CBD towers on the skyline (`cbd_towers.json`, 2026-12-10, am-golden)

- What: every OpenStreetMap building and building:part at least 40 m tall (height, else building:levels x 3.9 m)
  in the box S1.268 W103.844 N1.296 E103.864 whose centre lies outside the town's own building extract, plus OSM's
  height points for buildings inside that extent (the game takes them for far skyline blocks whose extract height is
  a placeholder). Built by `tools/opendata/build_cbd_towers.py` from an Overpass API snapshot (overpass-api.de),
  fetched 2026-12-10.
- Licence: ODbL 1.0. Attribution: (c) OpenStreetMap contributors.
- Solitaire on Cecil: 20 storeys, 127 m, from the developer's brochure (homy.sg, read 2026-12-10); a fact, no content
  copied. OSM has no height for it.

## Hero facades built in Blender (`public/models/herofacades/`, tools/herofacades, 2026-12-10, am-herofacades)

Hand-built fronts for Pagoda St units S120 and S110, S105, S99, S94, S88, S83, which stand in for their procedural hero
units. Opt-in (?heroGlb=1); the models are made by tools/herofacades/build.sh and are not in git yet. The geometry is modelled in code from each unit's hero record (URA plot) plus the overrides in
`tools/herofacades/units.json`. The textures are baked in Blender from these scanned bases, box-projected and tinted to
the photographs' paints. Nothing is copied from the photographs.

- **ambientCG (CC0 1.0, https://ambientcg.com), 1K JPG sets:** PaintedPlaster017, Plaster007, PaintedWood007A,
  PaintedWood005, Wood049, Metal034, Paint004, RoofingTiles013A, GlazedTerracotta001.
- **Plant leaves and sign faces:** drawn in code. Sign text is generic (和兴茶室, 茶), with no real shop names. Fonts are
  the system Heiti/PingFang, used only to render a bitmap at build time; no font file is shipped.
- **Look-only references (Wikimedia Commons; viewed and measured, nothing traced or used as a texture):**
  - "Pagoda Street Chinatown Singapore.jpg", taken 2026-01-10, CC BY-SA 4.0. This is the v04 frame. Hard points were
    back-projected from it onto the S120 plane with the fitted v04 camera: window pitch 2.7 m, window heads 8.35 m,
    cornice 9.2 m, parapet piers 10.1 m.
  - "Pagoda Street, Singapore, 2025 (01)", "(02)" and "(03)", by Bahnfrend, taken 2025-02-24, CC BY-SA 4.0. Oblique views
    along both sides. These show S120's row pink with green shutters; the newer 2026 photo shows it cream and orange.
  - "Singapore (SG), China Town, Pagoda Street -- 2019 -- 4504", "4505", "4507" and "4515", taken 2019-11-04,
    CC BY-SA 4.0. Straight-on, oblique, and looking up at the upper floors: louvre pitch, fanlights, pilaster capitals,
    hoods.
  - "Pagoda Street and Sri Mariamman Temple, Singapore - 20101102", CC BY-SA 3.0; "Pagoda Street, Chinatown,
    Singapore - 20090907", CC BY 2.0; "Pagoda Street 2.JPG" (2006), CC BY 2.5. Older states of the east end.
