# Chinatown terrain data: which elevation sources can ship, and which are only for local checks

## Bottom line
- **No government bare-earth DTM at 1–5 m is open for Singapore.** SLA's national LiDAR (point clouds, DTM and DSM) is licensed data only. I searched all 5,602 datasets on data.gov.sg and none is a DEM, DTM, spot-height or LiDAR product.
- **The best source you can ship is GEDTM30 v1.2.** It is a bare-earth model at about 30 m, licensed **CC-BY 4.0**, with heights relative to EGM2008. Copernicus GLO-30 is also shippable, but it includes buildings. Both licences allow commercial use.
- **FABDEM (bare earth) is CC BY-NC-SA 4.0.** It is non-commercial, and any derived work has to use the same licence. Use it to check results, or ship it only if the game stays non-commercial and its terrain is released under the same licence.
- **You can ship OSM and three Singapore government datasets.** OSM is ODbL. The government ones are 20 m contours, the positions of LTA retaining walls and the positions of SLA benchmarks; their heights are not included.
- **Google cannot be used to make shipped heights.** The terms name this case explicitly. Even using it for local checks is a grey area (section 4).

The DEMs give anchors you can work from. Pearl's Hill peaks at about 52–54 m (EGM2008); the national map's 40 m SHD contour rings it. Ann Siang Hill is under 20 m SHD.

---

## 1. Singapore government sources

| Item | Finding |
|---|---|
| **SLA national 3D mapping / LiDAR** | Airborne and street LiDAR produced a DTM, DSM, point clouds and 3D buildings. None of it is open: SLA lists it under ["Licensed Data"](https://www.sla.gov.sg/geoworks/sla-products/licensed-data). [NUS Urban Analytics Lab](https://ual.sg/post/2019/08/25/release-of-3d-building-open-data-of-hdbs-in-singapore/) (2019): "no publicly available lidar dataset covering Singapore". |
| **OneMap / OneMap3D** | I found no public elevation API. The API docs page is rendered by JavaScript, so I could not list every endpoint. The [OneMap Terms of Use](https://www.onemap.gov.sg/legal/termsofuse.html) say: "Except as expressly permitted in Clause 3(a) above, you shall not: store, download, archive, print, distribute, publicly display, reproduce, publish … modify … adapt … or combine or integrate with … any SLA Data". **Not shippable.** I did not get OneMap3D's own terms (its SLA page returned 404). |
| **data.gov.sg** | Every hit for elevation, contour, LiDAR, DTM, DEM, terrain, spot height, vertical, invert, gradient, retaining and drain is listed below. Nothing else matched. |
| ↳ `d_10480c0b59e65663dfae1028ff4aa8bb` **National Map Line** (SLA, updated 2026-10-25) | Folder `Layers/Contour_250K`. The contour value is in `NAME`: -40, -20, 0, 20, 40 … 120 m, so a 20 m interval. Near Chinatown there are 20 m and 40 m contours around Pearl's Hill (40 m ring at lat 1.2838–1.2853, lng 103.8387–103.8407). No 20 m contour encloses Ann Siang Hill. 0 m is the coastline. Licence is **Singapore Open Data Licence v1.0, shippable.** My download stalled at about 139 MB and is incomplete (see the file list). |
| ↳ `d_c1f2b991f3932fb69b48edcceef54d13` **SLA Vertical Control** (updated 2024-06-06) | 314 benchmark points. Attributes are only STATUS, VCP id, INC_CRC and FMEL_UPD_D; **there are no heights** (z = 0). VCP 80109 at (1.27932, 103.84494) is inside the play area. Its height would have to come from SLA. |
| ↳ `d_d0682093ceacbbddca72e787dfcc3fc4` **LTA Retaining Wall** (updated 2026-07-07) | 2,511 lines, IDs and length only, **no heights**. One wall in the play area: UNIQUE_ID 1414, about 90 m running north–south at lng 103.84185, lat 1.28374–1.28455 (east flank of Pearl's Hill). |
| ↳ URA building height control (MP2025 `d_0720d955bce304046d173d9e2a309652`; MP14 / MP19 "metre AMSL" variants `d_4e61c918450c3e57a6e876944d2f1bed`, `d_9f1aafc294e99a903230eaaf96bbc920`, etc.) | These are building-height caps in m AMSL or storeys, **not ground levels**. Not useful for terrain. |
| ↳ PUB | Only water-level sensor locations, flood alerts and ABC Waters layers. **No drainage network or invert levels** are open. |
| **LTA DataMall** (static geospatial list checked) | Retaining Wall, Kerbline, Footpath, Road Section Line, bridges and similar. **No spot levels or gradient datasets.** |
| **Singapore Open Data Licence v1.0** ([data.gov.sg/open-data-licence](https://data.gov.sg/open-data-licence)) | "You can use, access, download, copy, distribute, transmit, modify and adapt the datasets … whether commercially or non-commercially." Required attribution: "Contains information from {dataset} accessed on {date} from {source} which is made available under the terms of the Singapore Open Data Licence version 1.0 {URL}". |

### Height datums (SHD, EGM96, EGM2008)
- **SHD** is "the official Singapore's vertical reference datum used for cadastral surveys", based on mean sea level measured at the Victoria Dock tide gauge in 1935–37 ([SLA SGEOID09](https://app.sla.gov.sg/sirent/About/SGEOID09); [FIG 2015, Khoo](https://fig.net/resources/proceedings/2015/2015_07_vrfp_comm5/5A_Khoo_Singapore_Height_Datum.pdf)). Singapore's own geoid model, SGEOID09, is only a SiReNT login calculator, non-commercial, rated to about 5 cm. It cannot be downloaded ([ISG](https://isgeoid.polimi.it/Geoid/Asia/Singapore/singapore09_g.html) lists it as "PRIVATE").
- **Geoid height N at lat 1.281, lng 103.845**, from GeographicLib's online GeoidEval v2.5.2:
  - **EGM2008 = 8.1631 m**
  - **EGM96 = 7.7969 m**
  - EGM84 = 7.6323 m
  - Across the play-area corners EGM2008 runs from 8.1425 to 8.1824 m.
- **SHD versus EGM2008 (my own one-point estimate, not a published figure):**
  - SLA's BASE7 benchmark ([SLA page](https://app.sla.gov.sg/sirent/About/PlaneCoordinateSystem)) has ellipsoidal height 26.824 m, reduced level 17.113 m and undulation **9.711 m**.
  - EGM2008 gives N = **8.0387 m** at the same point.
  - So **H_SHD ≈ H_EGM2008 − 1.67 m**.
  - The SLA page labels this height "Reduced level (PLD)", and I could not confirm that PLD is the same as SHD. Treat the 1.67 m as unverified.

## 2. Global DEMs

| Source | Resolution | Vertical (DSM or DTM) | Datum | Licence | Can a public web app ship it? |
|---|---|---|---|---|---|
| **Copernicus GLO-30 / GLO-90** | 1″ (~30 m) / 3″ (~90 m) | **DSM** (includes buildings and trees). Spec is under 4 m absolute (LE90), from memory, not checked this session | EGM2008 | [Licence PDF](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf), also in the bucket as `INFO/eula_F.pdf` | **Yes.** Art. 4 grants "(a) reproduction; (b) distribution; (c) communication to the General Public; (d) adaptation, modification and combination". Art. 6(b) notice for modified data: *"produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved"*. Art. 6(c) also requires adding: *"The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30"*. Do not imply endorsement. |
| **GEDTM30 v1.2** (OpenGeoHub, 2026-03) | 1″ (~30 m) | **Bare-earth DTM**, machine learning trained on ICESat-2 and GEDI. Paper reports about 25% lower RMSE than Copernicus in built-up areas | EGM2008 (EPSG:3855; also in the file's name) | **CC-BY 4.0** ([Zenodo 18887460](https://zenodo.org/records/18887460)) | **Yes, with attribution.** It is labelled "use for testing purposes only" / "as is". Citation: Ho et al., [PeerJ 10.7717/peerj.19673](https://doi.org/10.7717/peerj.19673). Full 30 m COG: `https://s3.opengeohub.org/global/dtm/v1.2/gedtm_rf_m_30m_s_20060101_20151231_go_epsg.4326.3855_v1.2.tif` (432 GB, verified). |
| **FABDEM V1-2** (Bristol / Fathom) | 1″ (~30 m) | **Bare earth** (Copernicus with buildings and forest removed). Built-up mean absolute error 1.61 → 1.12 m ([ERL 2022](https://iopscience.iop.org/article/10.1088/1748-9326/ac4d4f)) | EGM2008 (inherited) | **CC BY-NC-SA 4.0** ([Academic Torrents](https://academictorrents.com/details/a3ce54e3de8177011a3c6e1b9ed130e0467c3f4e): "licensed under a Creative Commons 'CC BY-NC-SA 4.0' license"; commercial use via fabdem@fathom.global). One metadata field there wrongly says "Non-Commercial Government Licence". | **Non-commercial only, and derived terrain must also be CC BY-NC-SA.** The Copernicus notice applies as well. The Bristol page (data.bris.ac.uk, DOI 10.5523/bris.s5hqmjcdj8yo2ibzi9b4ew3sn) would not respond, so I could not confirm the licence there. |
| FathomDEM v1-0 | ~30 m | Bare earth (newer) | — | CC BY-NC-SA 4.0. Zenodo access is **restricted** (on request) | Not freely downloadable. |
| **NASADEM / SRTM GL1** | 1″ | DSM (year-2000 radar). SRTM spec 16 m LE90 (from memory) | EGM96 | NASA open data ("openly shared, without restriction", per the [Earthdata](https://www.earthdata.nasa.gov/data/catalog/lpcloud-srtmgl1-003) catalogue); data.gov also lists CC BY 4.0. Credit "courtesy of the U.S. Geological Survey/NASA" | **Yes.** Download needs an Earthdata login, so I did not fetch it. |
| **ALOS AW3D30** (JAXA) | 1″ | DSM, about 5 m RMSE (from memory) | EGM96 | JAXA Research Data terms ([earth.jaxa.jp/en/data/policy](https://earth.jaxa.jp/en/data/policy/)): "The user can use the Research Data for commercial purposes without a fee". Credit JAXA when distributing derivatives, e.g. "Credit: AW3D (JAXA)". | **Probably yes, with credit.** The AW3D30-specific terms page was down for maintenance, so this is partly unverified. Download needs registration. |
| **TanDEM-X 12 m / 30 m / 90 m** (DLR) | 0.4″ / 1″ / 3″ | DSM | WGS84 ellipsoid | 12 m and 30 m need a scientific proposal (non-commercial, non-transferable); 90 m is scientific-use licence | **No.** |
| **Mapzen / AWS Terrain Tiles** | **Max z15** (z16 returns 404, verified). Singapore comes from SRTM 30 m at z7–15 ([joerd data-sources](https://github.com/tilezen/joerd/blob/master/docs/data-sources.md)) | DSM (SRTM) | EGM96 (SRTM) | [Attribution doc](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Relevant line: "…global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey." Also "Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration" | Shippable, but **poor quality here**: it gives 20.1 m at the origin and 64.6 m at Pearl's Hill, inflated by buildings and smoothing. |
| **Open 1–5 m DTM for Singapore** | — | — | — | Nothing on OpenTopography, at NUS or in academic releases | **None found.** |

**Sampled values (m, EGM2008; nearest pixel):**

| Point | Copernicus DSM | FABDEM | GEDTM30 |
|---|---|---|---|
| Origin (Club St / Ann Siang) | 8.62 | 8.09 | 6.80 |
| Ann Siang Hill peak node | 16.42 | 9.76 | 13.10 |
| Pearl's Hill peak | 53.95 | 52.17 | 53.40 |
| Duxton Plain Park | 14.20 | 9.03 | 15.30 |
| Keong Saik Rd | 15.06 | 9.83 | 15.90 |
| Telok Ayer St | 10.61 | 8.89 | 10.40 |
| Boat Quay | 10.72 | 7.72 | 8.80 |

Across the whole play area, Copernicus runs from −5.7 to 66.6 m and FABDEM from −4.9 to 61.8 m. GEDTM30 runs from −2.9 to 56.3 m.

These products are probably biased by several metres in the flat reclaimed area. River and shore pixels read 7–10 m EGM2008, roughly 6–8 m SHD, where real ground is nearer 3–4 m SHD. Anchor the final heights to the government contours and the OSM values.

## 3. OSM (Overpass, bbox 1.2755,103.8395,1.2865,103.8505, `out tags geom`)

Raw file: `(local scratch) raw/osm/all_terrain_features.json`. Licence is ODbL; attribute "© OpenStreetMap contributors".

- **Counts:**
  - 86 `highway=steps`
  - 3 `ele` (2 are not terrain)
  - 3 `incline` footways
  - 3 `natural`
  - 0 `barrier=retaining_wall`
  - 0 `man_made=embankment`
  - about 121 named matches, mostly street names and bus routes
- **Elevation:** node 9794258969, "Pearl's Hill", `natural=peak`, **ele=45**. Wikipedia's 45 m (147.638 ft) has no source in its infobox and probably comes from the same place.
- **Ann Siang Hill:** a `natural=hill` node at (1.28078, 103.84643) and a `natural=peak` node at (1.27936, 103.84632), plus the Ann Siang Hill Park polygon (way 218253806).
- **Steps near Ann Siang:**
  - 746726530: incline up, **39 steps**, at (1.28019, 103.84632)
  - 746726532 and 746734819: down, named Ang Siang Hill
  - 746726533 and 746734820
  - 1421326674: 5 steps, near Club St / Erskine at (1.28004, 103.84500)
  - 1319192177 at (1.28249, 103.84597)
  - Incline footways 218253804 and 1421326675
- **Pearl's Hill:** about 20 flights of steps around Pearl's Hill Terrace and City Park, for example ways 462560323 (10 nodes, down), 303339894, 462560358, 455093517 and 32340671.
- **Duxton:** ways 739513986 (named Duxton Hill), 641798949, 149965100, 1092494662, 1302009993 and 505550445/446/450.
- **Underground steps:** ways 13475198xx near Outram (1.2799–1.2811, 103.8396–103.8404) carry `level=-1…-4`. They are station or underground steps; ignore them for terrain.

## 4. Google: not usable for shipped heights
- **Maps Platform Terms §3.2.3** ([cloud.google.com/maps-platform/terms](https://cloud.google.com/maps-platform/terms), saved locally):
  - "(a) No Scraping. Customer will not export, extract, or otherwise scrape Google Maps Content for use outside the Services. For example, Customer will not: (i) pre-fetch, index, store, reshare, or rehost Google Maps Content outside the services; (ii) bulk download … elevation values…"
  - "(b) No Caching. Customer will not cache Google Maps Content except as expressly permitted under the Maps Service Specific Terms."
  - "(c) No Creating Content From Google Maps Content … For example, Customer will not: … **(iii) build terrain models based on elevation values from the Elevation API**; … (vii) use Google Maps Content to … train, test, validate or fine-tune [ML] models."
- **Service Specific Terms:** "Elevation" appears **0 times**, so no temporary caching is allowed for elevation. The only general allowance is caching Google IDs such as place_id.
- **[Elevation API policies](https://developers.google.com/maps/documentation/elevation/policies):** "Content from the Elevation API should not be pre-fetched, cached, or stored, except for place IDs". Also: "don't … build 3D or terrain models".
- **[Map Tiles API policies](https://developers.google.com/maps/documentation/tile/policies):**
  - "Content restrictions prohibit unauthorized caching, data extraction, and offline use".
  - Photorealistic 3D Tiles: "You may overlay your own 3D objects … as long as the 3D objects aren't extracted, traced, or otherwise derived by hand or machine from Photorealistic 3D Tiles."

**Conclusion:** neither may be used to produce shipped heights. Even local "validation" that stores values or tunes the model against them falls inside §3.2.3(a)/(c). At most, look at the numbers live by eye, without storing them, or skip Google entirely.

## 5. Historical maps and spot heights
- **NAS / Survey Department maps:** not open. NAS records say viewing is allowed but "use and reproduction need permission". SLA owns the copyright, and requests go through NAS e-Request. NUS-hosted SLA maps bar commercial reproduction ([NAS ordering](https://www.nas.gov.sg/archivesonline/maps_building_plans/ordering)). There are relevant 1891–92 plans of Mount Wallich and the Telok Ayer reclamation ([NAS record](https://www.nas.gov.sg/archivesonline/maps_building_plans/record-details/b6c300ef-57a3-11e6-b4c5-0050568939ad)).
- **Height anchors found:**
  - **Pearl's Hill:** 45 m (OSM; Wikipedia, unsourced). About **170 ft**, an estimate by Government Surveyor J.T. Thomson in the mid-1850s, quoted in a search snippet of NLB Infopedia SIP_116. I could not load that page to confirm, and the hill top was later cut down. The DEMs give 52–54 m EGM2008, about 50–52 m SHD by my offset. Inside the SLA 40 m SHD contour.
  - **Ann Siang Hill:** no published figure found. It is described as "the tallest geographical point in Chinatown". The SLA contours put it under 20 m SHD; the DEMs give about 10–16 m EGM2008.
  - **Mount Wallich** (1.2764, 103.8447): levelled in 1885 for the Telok Ayer reclamation ([Wikipedia](https://en.wikipedia.org/wiki/Mount_Wallich), [Roots](https://roots.gov.sg/Collection-Landing/listing/1000173)). Other sources say the 1890s. No height found.
  - **Mount Erskine:** levelled in the 1890s for the same reclamation. No height found.
  - **Duxton Hill / Duxton Plain:** the Wikipedia infobox height is blank. No figure found.

## Downloaded files (all under `(local scratch) raw/`)

**Copernicus**
- `copernicus30/Copernicus_DSM_COG_10_N01_00_E103_00_DEM.tif` (31,871,871 bytes). Bucket path verified: `https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N01_00_E103_00_DEM/…`
- `copernicus30/Copernicus_DSM_COG_10_N01_00_E103_00_WBM.tif` (200,245) — water mask
- `copernicus30/list.xml` (4,872) — bucket listing
- `copernicus30_meta/eula_F.pdf` (117,522)
- `copernicus30_meta/Copernicus_DSM_10_N01_00_E103_00.xml` (44,718)
- `copernicus30_meta/Copernicus_DSM_10_N01_00_E103_00_SRC.kml` (48,360)
- `copernicus90/Copernicus_DSM_COG_30_N01_00_E103_00_DEM.tif` (3,740,051)

**FABDEM and GEDTM30**
- `fabdem/N01E103_FABDEM_V1-2.tif` (14,763,304). This came from the **Hugging Face mirror** `pavelzaitsau/fabdem-v12` (no login), not from Bristol. Its SHA-256 matches the mirror's LFS hash: 248de604…3eb8.
- `gedtm30/gedtm30_v1.2_chinatown_window.json` (27,978). A 40×41 cell window at 1″ over the play area, read by HTTP range requests from the official COG. The JSON holds the grid edges and the source URL.

**Terrain Tiles**
- `terrarium/terrarium_15_{25835,25836}_{16266,16267}.png` — four z15 tiles covering the play area (88,842–96,865 bytes each)
- `terrarium/terrarium_14_12917_8133.png` (107,495) and `terrarium/terrarium_14_12918_8133.png` (106,976)
- `terrarium/geotiff_14_12917_8133.tif` (635,329) and `terrarium/geotiff_14_12918_8133.tif` (658,585)
- `terrarium/normal_15_25835_16266.png` (63,522)

**OSM**
- `osm/all_terrain_features.json` (123,788)

**data.gov.sg**
- `datagovsg/d_c1f2b991f3932fb69b48edcceef54d13.geojson` (168,293) — SLA Vertical Control
- `datagovsg/d_d0682093ceacbbddca72e787dfcc3fc4.geojson` (1,366,856) — LTA Retaining Wall
- `datagovsg/d_10480c0b59e65663dfae1028ff4aa8bb.PARTIAL.geojson` (138,665,984) — National Map Line. **Incomplete**: the download stalled and I stopped it, so the file is not valid JSON. I took the contours from it with a regex. Download it again for a full copy.
- `datagovsg/catalogue/page_1..562.json` — the full catalogue scan
- `datagovsg/` also holds the `poll_*.json` and `meta_*.json` API responses

**Google terms**
- `google_terms/{gmp_terms,service_terms,elevation_policies,tile_policies}.html` plus `.txt` extracts

My own scripts (not downloaded data) are in `(local scratch) scripts/`.

## Not verified
- **FABDEM:** I could not confirm the licence on the Bristol page itself (server unreachable).
- **AW3D30:** I could not read its own terms page (down for maintenance).
- **SHD vs EGM2008 offset:** the 1.67 m is my one-point estimate, and "PLD" may not equal SHD.
- **Pearl's Hill "170 ft":** comes from an Infopedia page I could not load.
- **OneMap:** I could not list every API endpoint (the docs page is JavaScript-rendered).
- **DEM accuracy specs:** the Copernicus, SRTM and AW3D30 figures are from memory.
- **National Map Line file:** incomplete, so I cannot confirm every Chinatown contour was captured.