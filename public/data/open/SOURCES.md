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
- **Shopfront names (`src/game/shopfrontData.ts`, `public/data/shopfronts.json`)** were checked on 2026-12-07 against Google Places API (New) (nearby and text search, business status) and Google Street View imagery (dates 2021-10 to 2026-03; the date used is noted per changed record in the `r18` field of `shopfronts.json`). Only Google `placeId` values are stored, as the Places terms allow; names are the text shown on the real signboards. Google Maps Platform content is under the Google Maps Platform Terms of Service: check them, and the attribution rules for Places and Street View, before any public release.

## Terrain (ground relief)

Baked by `tools/terrain/bake_dtm.py` into `public/data/terrain/chinatown_dtm.bin` (+ `chinatown_dtm.json`), a 2 m heightfield relative to the origin street. Raw DEMs are not committed. Method, accuracy and the full licence review: `docs/terrain/DATA.md`.

| Input | Source | Licence | Commercial | Attribution |
|---|---|---|---|---|
| Base surface (DSM, bare earth derived) | Copernicus DEM GLO-30, tile N01 E103, https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N01_00_E103_00_DEM/ (fetched 2026-12-07) | Copernicus DEM licence (ESA / EU), Art. 4 reproduction, distribution, adaptation | Yes | Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30. |
| Spot anchors (6 values, `tools/terrain/anchors.json`) | GEDTM30 v1.2, OpenGeoHub, https://zenodo.org/records/18887460 | CC-BY 4.0 | Yes | GEDTM30 v1.2, Ho et al. (2025), OpenGeoHub, CC-BY 4.0, doi:10.7717/peerj.19673 |
| Step flights, `step_count`, road centre lines | OpenStreetMap (`osm_lines.json`, `chinatown_real.json`) | ODbL 1.0 | Yes (Produced Work; keep attribution) | (c) OpenStreetMap contributors, ODbL 1.0 |
| Bare-earth mask: footprints, tree crowns | OSM, URA MP25, HDB, NParks Trees.SG (files above) | ODbL 1.0 / Singapore Open Data Licence v1.0 / NParks | Yes | As listed above |
| Not used | FABDEM, FathomDEM (CC BY-NC-SA: non-commercial); Google Elevation API and 3D Tiles (terms forbid derived terrain); SLA LiDAR / OneMap (licensed) | — | No | — |
