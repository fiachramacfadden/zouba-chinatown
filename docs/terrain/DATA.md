# Chinatown terrain: data sources, licences and method

What the relief under ZǒuBa's Chinatown is built from, what we may ship in a commercial game, and how accurate the result is. Detailed research, with quotes from each licence, is in [RESEARCH_NOTES.md](RESEARCH_NOTES.md). This page gives the decisions.

## Verdict

**Shipped:** `public/data/terrain/chinatown_dtm.bin` (about 200 KB). It is built from:

- **Copernicus DEM GLO-30**: the base surface. Commercial use is allowed, with attribution.
- **Building footprints (OSM, URA) and the NParks tree inventory**: used to remove roofs and canopy from the surface.
- **GEDTM30 v1.2** (CC-BY 4.0) and **OSM** (ODbL): spot anchors.
- **OSM road centre lines and step flights**: road grading and stairs.

Every input allows commercial use. Two of them carry conditions:

- **ODbL share-alike:** the baked file is a Produced Work from an ODbL database. We may ship it under our own terms, but the attribution notice must stay. If we ever distribute the derived *database* itself (the anchors, or OSM-derived height tables), that part must be offered under ODbL. Our game assets are unaffected.
- **Copernicus attribution:** attribution and the no-liability notice are required (text below).

**Not shipped, and not used to build anything:**

- **FABDEM / FathomDEM:** CC BY-NC-SA, so non-commercial only.
- **Google Elevation API and Photorealistic 3D Tiles:** their terms forbid building terrain from them.
- **SLA LiDAR, OneMap data, NAS survey maps:** licensed, not open.

## Sources

Vertical accuracy is given as published, or as measured here where noted. Datums are covered in the next section.

| Source | Resolution | Vertical accuracy | Licence | Commercial | Ship derived? | Used |
|---|---|---|---|---|---|---|
| **SLA national LiDAR / 3D city model, OneMap3D** | sub-metre | ~0.1 m | SLA licensed data; OneMap ToU forbids storing or redistributing SLA data | No (paid licence) | No | No |
| **OneMap APIs** | — | — | No public elevation endpoint found; ToU forbids storing results | — | No | No |
| **data.gov.sg** | — | — | Singapore Open Data Licence v1.0: "commercially or non-commercially" | Yes | Yes | See below |
| ↳ SLA National Map Line, `Contour_250K` | 20 m contour interval | ±10 m | SODL v1.0 | Yes | Yes | Cross-check only: Pearl's Hill is inside the 40 m SHD ring; Ann Siang Hill is under 20 m SHD. Our relief agrees with both. |
| ↳ SLA Vertical Control (314 benchmarks) | points | — | SODL v1.0 | Yes | Yes | No: the heights are not published (z = 0) |
| ↳ LTA Retaining Wall | lines | — | SODL v1.0 | Yes | Yes | Positions only. The east flank of Pearl's Hill is already in `retaining_walls.json`. |
| ↳ URA height control (MP14/19/25) | polygons | — | SODL v1.0 | Yes | Yes | No: these are building-height caps, not ground levels |
| **LTA DataMall** (kerbs, footpaths, road sections) | lines | — | SODL v1.0 | Yes | Yes | No gradient or level data. Kerb and footpath geometry is already in the game. |
| **PUB** | — | — | SODL v1.0 | Yes | Yes | No drain inverts or levels are open |
| **Copernicus DEM GLO-30** (DSM, TanDEM-X 2011–15) | 1″ ≈ 30.9 × 30.7 m here | < 4 m LE90 absolute (spec); 2–3 m typical in flat terrain. It sees roofs and canopy. | Copernicus DEM licence (ESA/EU). Art. 4 allows reproduction, distribution and adaptation. | **Yes** | **Yes**, with the Art. 6 notices | **Base surface** |
| **GEDTM30 v1.2** (OpenGeoHub 2026, ML bare earth) | 1″ | Reported ~25 % lower RMSE than Copernicus in built-up areas | **CC-BY 4.0** | **Yes** | **Yes**, with attribution | **Anchors** (six nearest-pixel values sampled by the maintainer, see anchors.json). The COG host is not reachable from the cloud bake machine; see "Next steps". |
| FABDEM V1-2 (bare earth) | 1″ | MAE 1.12 m built-up | **CC BY-NC-SA 4.0** | **No** | **No** (NC, and share-alike) | No. Local comparison only. |
| FathomDEM | 1″ | — | CC BY-NC-SA 4.0, restricted access | No | No | No |
| NASADEM / SRTM GL1 (2000) | 1″ | 16 m LE90 spec; noisy and biased high here (+10 m at the origin) | NASA open data / public domain; credit USGS/NASA | Yes | Yes | No: too coarse and noisy for the streets. Kept as a cross-check (`bake_dtm.py` can fetch it). |
| ALOS AW3D30 (JAXA) | 1″ | ~5 m RMSE | JAXA terms: commercial use allowed without fee, credit JAXA (AW3D30-specific page unverified) | Probably | Probably | No |
| TanDEM-X 12/30/90 m | 0.4″–3″ | — | Scientific licence | No | No | No |
| **AWS Terrain Tiles** (Mapzen "terrarium") | z15 ≈ 4.8 m pixels, but SRTM 30 m data for Singapore | As SRTM | Blended attributions (USGS SRTM/GMTED public domain, NOAA ETOPO1, others) | Yes, with attribution | Yes | No: it is SRTM resampled, and reads 20 m at the origin |
| **OSM** `ele`, `natural=peak/hill`, `incline=*`, `highway=steps` + `step_count` | points and lines | `ele` unsourced (Pearl's Hill ele = 45) | ODbL 1.0 | Yes | Yes, with attribution; ODbL share-alike on the derived database | **Steps** (45 surface flights graded into the ground, 26 built as stairs) and one `step_count` anchor (Ann Siang Hill Park, 39 steps) |
| Historical survey maps (NAS / SLA) | — | — | SLA copyright; NAS: "use and reproduction need permission" | No | No | No |
| **Google Elevation API** | — | — | Maps Platform ToS §3.2.3(c)(iii): no "terrain models based on elevation values" | **No** | **No** | **Never** |
| **Google Photorealistic 3D Tiles** | — | — | Map Tiles policies: objects must not be "derived by hand or machine" from the tiles | **No** | **No** | Rendered only (distant city). Our terrain meets them at the clip-mask seam; nothing is extracted. |

## Datums

- **SHD (Singapore Height Datum)** is the official vertical datum: mean sea level at Victoria Dock, 1935–37.
- **Copernicus and GEDTM30** use **EGM2008** orthometric heights. EGM2008's geoid undulation here is N = 8.16 m (GeographicLib).
- **SHD ≈ EGM2008 − 1.67 m**, from one benchmark (BASE7). This is unverified (RESEARCH_NOTES §1). SGEOID09, Singapore's own geoid model, cannot be downloaded.
- **SRTM** heights are EGM96, which is 0.37 m below EGM2008 here.
- **The game's heights are relative.** y = 0 is the street at the game origin, where South Bridge Rd, Maxwell Rd and Neil Rd meet (lat 1.28098, lng 103.84452).
- **Converting to absolute heights:** the `.bin` header stores `originOffset`, currently 8.33 m EGM2008, so add it to get EGM2008. That puts the origin street at about 6.7 m SHD.
- **Plausibility:** the old shore at Telok Ayer St comes out at about 3–4 m above the origin, and the reclaimed CBD at about 0 to −2 m. Both are consistent with the 3–5 m SHD expected for Singapore's coastal plain.

## Method (`tools/terrain/bake_dtm.py`)

1. **DSM in.** The bake downloads the Copernicus GLO-30 tile N01 E103 from the public AWS bucket, caches it in `tools/terrain/.cache/` (git-ignored), and cuts it to the 1200 m street-mask window plus a 320 m margin.
2. **Object load per cell.** It rasterises at 1 m every footprint the game ships (OSM, URA MP25, HDB), with heights where known, plus NParks tree crowns. Each 30 m DEM cell gets:
   - its building cover;
   - its canopy cover;
   - its mean object height *Hm*.
3. **Bare earth.** The model is DSM ≈ ground + α·Hm.
   - α is fitted by least squares against a smoothed ground. It comes out at its 0.2 floor here: in a dense street grid, TanDEM-X X-band sees mostly the street gaps.
   - A weighted, iterative lower envelope then removes what is left: radar layover from towers, missing footprints. Cells standing above the current surface are down-weighted, by how built-up they are and how tall their objects are.
   - Open hilltops (Pearl's Hill) are not eroded. There, Copernicus matches GEDTM30's bare earth to within 0.6 m.
4. **Anchors** (`tools/terrain/anchors.json`, each with its source). Each one pulls the surface with its own Gaussian radius:
   - **GEDTM30** nearest-pixel values at Ann Siang Hill, Pearl's Hill, Duxton Plain, Keong Saik, Telok Ayer and Boat Quay;
   - the **OSM 39-step flight** in Ann Siang Hill Park (5.85 m of rise).
5. **Streets are graded.** For each road centre line:
   - Sample the surface, extended 20 m straight on past both ends, so every piece meeting at a junction sees the same ground.
   - Smooth along the length (σ = 10 m, a vertical curve).
   - Cap the grade at 12 % by cutting into the slope, never filling. The 30 m DEM smears hillsides onto the streets at their foot.
   - Add a **2.5 % parabolic camber** (2 % on one-ways), with the crown on the centre line and zero at the kerb, so kerb heights stay as built. Where carriageways overlap at a junction, the crowns flatten to 35 %.
   - The footpath takes the road-edge height and eases back into bare earth over 8 m.
6. **Step flights:** every surface OSM `highway=steps` gets a straight graded ramp underneath. The game builds the treads on it, one 15 cm riser each.
7. **Out:** heights relative to the origin street, quantised to centimetres, as row-delta int16 deflated, on a 2 m grid of 601 × 601 cells (`ZBTH` v1, format in `src/game/terrain/heightfield.ts`). The bake also writes a JSON sidecar with sources, probes and stats, and preview PNGs in the cache.

## Expected accuracy

- **Relative relief within the play area: ±1–2 m at the scale of a block.**
  - This rests on the anchors and the lower envelope.
  - Features narrower than ~60 m are not in any open DEM. The 30 m data has no detail below about two cells.
  - Individual street gradients come from the smoothed profile, so treat them as ±2 % until checked on site.
- **Absolute heights: about ±2 m** against SHD. Most of that is the uncertain SHD–EGM2008 offset.
- **What the result shows** (heights relative to the origin street):

| Place | Height | Climb |
|---|---|---|
| Cross St at Club St | −5.6 m | |
| Club St at the Ann Siang junction | +4.4 m | about 10 m over 250 m, 4 % average |
| Ann Siang Hill Park | +6 to +8 m | |
| South Bridge Rd at the foot of Ann Siang Hill | +1.2 m | about 6 m up to the park |
| Duxton Plain | +8.9 m | |
| Keong Saik | +9.2 m | |
| Telok Ayer St (Thian Hock Keng) | +3.5 m | |
| Pearl's Hill summit | +46.5 m (≈ 53 m EGM2008, ≈ 51 m SHD) | |

- **Known weak spots:**
  - Ann Siang Hill road, from South Bridge Rd to Club St, climbs only about 1.6 m in the data. The real street looks steeper. No open source resolves a 60 m street, so check it by eye (see the README).
  - The south end of Telok Ayer St, among the CBD towers, comes out at +9 m, which is suspect.
  - Park Crescent at the foot of Pearl's Hill reaches a 17.9 % grade at one corner.

## Next steps

1. **Read GEDTM30 directly in the bake.** It is CC-BY bare earth, and a range-request read of the official COG is about 30 KB for this window. That would replace the Copernicus lower envelope as the base. `s3.opengeohub.org` is blocked from the cloud build machine but works from the maintainer's.
2. **Add more open anchors as they are found:**
   - OSM `step_count` tags on the Club St, Duxton and Pearl's Hill flights (mapping those on site is the cheapest accuracy gain there is);
   - SLA benchmark levels, if SLA publishes them;
   - URA or LTA drawings released under SODL.
3. **Validate locally against Google, by eye only.** Do not store or tune on its numbers (Maps ToS §3.2.3); see RESEARCH_NOTES §4.

## Attribution (to show in the credits)

- Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.
- GEDTM30 v1.2, Ho et al. (2025), OpenGeoHub, CC-BY 4.0 (doi:10.7717/peerj.19673).
- © OpenStreetMap contributors, ODbL 1.0.
- Contains information from URA, LTA, HDB and NParks, made available under the terms of the Singapore Open Data Licence version 1.0 (see public/data/open/SOURCES.md).
