# Open data audit: what else Singapore publishes, and where the game disagrees with it

December 2026. A search of data.gov.sg (all 5,602 datasets), LTA DataMall static files, OneMap, URA, SLA, NEA, PUB, NParks, NHB, SingStat, MSS and OpenStreetMap for data that would make Chinatown more accurate or more alive. Everything that passed the licence check is now in `public/data/open/` (see SOURCES.md, "Second batch"), built by `tools/opendata/build_extra_layers.py`.

Frame for every coordinate below: x = metres west of the South Bridge Rd / Maxwell Rd / Neil Rd junction, z = metres north (as `gpsToLocalXZ`).

## 1. What was added

| Layer | What it gives the game | Licence |
|---|---|---|
| `census2020_chinatown.json` | Residents by ethnic group, sex and 5-year age band for the 13 subzones touching the play area, with polygons; summaries for the Chinatown core and for Singapore | SODL v1.0 |
| `hawker_centres.json` | The 6 NEA centres in the window with NEA's stall counts (Chinatown Complex 703, Hong Lim 143, Amoy St 135, Tanjong Pagar Plaza 104, Maxwell 103, People's Park 87) and year built | SODL v1.0 |
| `eating_establishments.json` | 604 food-shop licences placed on buildings: where the restaurants, coffee shops and food courts cluster | SODL v1.0 + ODbL (positions) |
| `heritage_sites.json` | 11 national monuments, 11 NHB historic-site markers and 13 STB attractions, each with the agency's own description: learnable place names and fun facts | SODL v1.0 |
| `civic_points.json` | 43 licensed hotels (with room counts), the Kreta Ayer police post, 3 community clubs, 33 Wireless@SG sites | SODL v1.0 |
| `historic_district_core.json` | URA's Kreta Ayer historic-district core polygon | SODL v1.0 |
| `cycling_paths.json`, `erp_gantries.json`, `detector_loops.json` | 56 cycling-path segments, the one ERP gantry, and 163 detector loops (the sealed saw-cut rectangles behind stop lines) | SODL v1.0 |
| `street_names_zh.json` | Simplified (and some traditional) Chinese names for 104 streets, plus LTA's official MRT station and South Bridge Rd bus-stop names | ODbL (OSM rows), SODL (LTA rows) |
| `climate_normals.json` | 1991-2020 monthly means at Changi: max/min temperature, rain, rain days, sunshine, humidity | SODL v1.0 |
| `terrain_gedtm30.json` | A 41 x 40 bare-earth elevation grid (about 31 m cells) over the window, referenced to the street at the origin, plus the SLA 20 m contour | CC BY 4.0 + SODL |
| `/api/weather/live` | Live NEA rain, temperature, humidity, wind, UV and the 2-hour nowcast for Chinatown (server proxy, below) | SODL v1.0 |
| `src/game/env/sunPosition.ts` | Real sun direction for any instant (a computation, no data) | own code |

## 2. Rejected or not available

| Candidate | Why not |
|---|---|
| SLA national LiDAR, DTM, DSM, 3D buildings | Licensed data only (SLA "Licensed Data"); not open. |
| OneMap (search, routing, 3D, Chinese names) | Needs a registered account for a token, and the OneMap terms forbid storing, redistributing or combining SLA data. Fine for a live look-up in a browser, not for shipped data. |
| FABDEM bare-earth DEM | CC BY-NC-SA 4.0: non-commercial and share-alike. Use only for local checks. |
| Google Elevation, Places, Street View, Static Maps, Photorealistic 3D Tiles as a data source | Google Maps Platform terms §3.2.3 forbid extracting, caching or creating content (including terrain models and traced 3D objects) from Google content. See section 6. |
| PUB drains and canals | PUB publishes no drainage-network geometry. data.gov.sg has only ABC Waters project sites, flood alerts and water-level sensors. The URA MP2025 waterbody layer has nothing inside the window. Covered drains would have to come from OSM (`waterway=drain`, sparse here) or field reference. |
| SFA licensed food establishments (current) | SFA publishes no open list; its licence search is a web form only. The older NEA list was used instead, flagged as dated. |
| NHB heritage-trail markers (Roots.gov.sg) | Not on data.gov.sg. roots.gov.sg content is NHB copyright without an open licence: ask NHB first. The NHB Historic Sites and Monuments layers (open) cover the main markers. |
| MSS station data from weather.gov.sg | The MSS site has its own terms. The same Changi climate series is on data.gov.sg (SingStat) under the Open Data Licence, so that copy was used. |
| URA street-block plans, rail-line and rail-station layers | Planning circulars and underground footprints: nothing the game draws. |
| NEA recycling bins (19 MB island-wide), designated smoking areas, LTA school and silver zones | None in the window, or not worth a layer. |
| Official Chinese street-name register | SLA's Chinese street names are served through OneMap (terms above). OSM `name:zh` (ODbL) is the open substitute; LTA's open CSVs cover only MRT stations and 163 bus stops. |
| Wikipedia / Wikidata Chinese names | Wikipedia text is CC BY-SA; Wikidata is CC0 and could be added later for landmarks. Used neither. |

## 3. Datasets that need an account key (for the owner)

None of these were registered for or used.

| Dataset | Key | What it would add |
|---|---|---|
| LTA DataMall dynamic APIs: Bus Arrival, Bus Services/Routes/Stops (names), Carpark Availability, Traffic Speed Bands, Traffic Images, Traffic Incidents, Road Openings, **Road Works**, ERP Rates, Taxi Availability, Estimated Travel Times, Train Service Alerts, Passenger Volume | DataMall AccountKey (free registration with an e-mail) | Real bus arrival boards at the Chinatown stops, live road works and incidents, real ERP rates, live traffic density for the car spawner. |
| data.gov.sg API key | Optional (free registration) | Higher rate limits on the real-time weather feeds. The proxy reads `DATA_GOV_SG_API_KEY` from the server env if set; without it the proxy already stays inside the unkeyed limit. |
| OneMap API | Account + token | Geocoding and Chinese place names for live look-ups only (storage not allowed). |
| STB Tourism Information & Services Hub | API key, own licence terms | Richer attraction and event data (festive light-ups, events calendar). Check its licence before use. |
| Mapillary / KartaView street imagery | Free client token | Open street-level photo reference (CC BY-SA 4.0) to replace Street View as a modelling reference. |

## 4. Accuracy check: where the game disagrees with the data

Sources: building heights in `public/data/chinatown_real.json` (`h`) against OSM `height` / `building:levels` (Overpass snapshot 2026-12-05, bogus `height` values under 2.5 m ignored) and HDB `max_floor_lvl` (`hdb_blocks.json`, about 2.8 m a storey + 3 m). 1,190 game footprints have an OSM height or level count; the mean absolute difference is 1.3 m, so most of the town is right. The problems are concentrated in the big complexes and a few towers.

Note: in tiles mode the skyline above about 16 m is Google's 3D Tiles mesh, so the `h` errors show most in the no-tiles fallback, collision volumes, shadows and anything the game builds procedurally (podiums, plain buildings).

### Top 10 (most visible first)

| # | Where (x, z) | Game | Data | Owner | Fix |
|---|---|---|---|---|---|
| 1 | **Chinatown Complex**, 335/335A/335B Smith St (112..190, 139..155) | One 9,450 m² footprint at 56 m | HDB: Blk 335 market/hawker podium **4 storeys**; 335A **21 storeys**; 335B **25 storeys** (about 73 m); OSM levels 3 / 25 | rendering | Split into a 4-storey podium (about 14-17 m) and two slabs: 335A about 62 m, 335B about 73 m. Today the whole market block is a 56 m box and 335B is about 17 m short. |
| 2 | **Hong Lim Market & Food Centre** 531A Upper Cross St (-145, 477), and 531 / 533A | 64 m | HDB: 531A and 531 **4 storeys**, 533A **6 storeys**; OSM 16 m | rendering | Draw the hawker centre and the low blocks at 14-20 m. The residential slabs 532-536 are 18-20 storeys (53-59 m) against 64 m in game: 5-11 m too tall. |
| 3 | **Blk 334 Kreta Ayer Rd** (238, 78) | 12.5 m | HDB: **25 storeys** (about 73 m) | rendering | A 25-storey slab drawn as a 4-storey block, right beside Kreta Ayer Heights: a 60 m hole in the skyline seen from Smith St and Sago Lane. |
| 4 | **People's Park Complex** (215, 345) | Whole 9,939 m² footprint at 82 m | OSM podium 25 m; the residential slab is 31 storeys (about 100 m) | rendering | Podium about 25 m, slab about 100 m on its own outline. |
| 5 | **The Pinnacle@Duxton**, Cantonment Rd 1D, 1E, 1F (337..374, -449..-535) | Missing (1B, 1C in play set; 1A only in the backdrop) | HDB: 7 towers of **50 storeys** (about 156 m) with sky bridges | rendering | Add the missing towers; the Pinnacle is the defining skyline view south from Duxton and Neil Rd. |
| 6 | **Tanjong Pagar Plaza** Blk 1, 5, 7, 8 (147..184, -410..-525) | Missing from both building sets | HDB: **24-27 storeys** | rendering | Add the four slabs (and Blk 6, the 2-storey hawker centre, which `hawker_centres.json` places at (151, -483)). |
| 7 | **Cecil Court** 138 Cecil St (-460, -21) and **158 Cecil St** (-392, -129) | 148 m each | OSM 56 m; 14 levels (about 50 m) | rendering | About 90 m too tall; they over-tower Telok Ayer's temples. |
| 8 | **Chinese street names** (see table below) | 15 labels differ from OSM `name:zh` | e.g. Club St 客纳街, Kreta Ayer Rd 水车路, Upper Cross St 克罗士街上段 | missions / learn | Check against the street sign, then fix `CN_STREET` in `src/game/chinatownGps.ts` and any lesson text. These are taught words, so they matter more than heights. |
| 9 | **MND Building Annexe B** 7 Maxwell Rd (-219, -230) | 92 m | OSM 5 levels (about 20 m) | rendering | The same bad-height pattern as the Amoy Street Food Centre footprint already corrected in `singaporeWorld.ts` (it is National Development Building Annex B). Clamp to about 20 m. |
| 10 | **Missing heritage landmarks** (see list below) | Not referenced anywhere in `src/` | NHB monuments and markers | rendering / missions | The Former Keng Teck Whay Building is a national monument on Telok Ayer St with no model or label; several NHB marker sites are free fun-fact spots. |

### More height mismatches (verify on site before fixing)

| Where (x, z) | Game | Data | Note |
|---|---|---|---|
| New Bridge Centre, 336 Smith St (201, 204) | 88 m | HDB says 8 storeys | HDB's `max_floor_lvl` may cover only the HDB part. Check before cutting. |
| Robinson Square, 144 Robinson Rd (-404, -300) | 155 m | OSM 23 m / 7 levels | Small footprint (385 m²) matched; may be a mis-joined part. |
| URA Centre East Wing (-127, -102) | 78 m | OSM 50 m / 9 levels | |
| Chinatown Point (-41..-56, 464..466) | 88 m over the whole site | OSM mall podium 28 m; office tower 118 m | Same merged-outline pattern as #1 and #4. |
| Downtown Gallery, 6A Shenton Way (-428, -451) | 73 m | OSM 39 m | The podium; the OUE Downtown tower beside it is the tall one. |
| Yue Hwa Building (111, 433) | 35 m | OSM 25 m / 5 levels | |
| Capital Tower (-347, -368) | 193.8 m | 52 levels (about 180 m) | Small. |

### Chinese street names: game (`CN_STREET`, `src/game/chinatownGps.ts`) against OSM `name:zh`

OSM names are community-mapped, mostly from street signs and SLA directories: strong evidence, not the official register. Check the physical sign for any that will be taught.

| Street | Game | OSM `name:zh` |
|---|---|---|
| Club Street | 总会街 | 客纳街 |
| Kreta Ayer Road | 牛车水路 | 水车路 |
| Upper Cross Street | 克罗士街 | 克罗士街上段 |
| Upper Hokien Street | 福建街 | 福建街上段 |
| Upper Pickering Street | 必麒麟街 | 必麒麟街上段 |
| Chin Chew Street | 真珠街 | 珍珠街 |
| McCallum Street | 麦加林街 | 麦卡南街 |
| Gemmill Lane | 吉米尔巷 | 仁美巷 |
| Cook Street | 库克街 | 库街 |
| Spring Street | 春街 | 春天街 |
| Teck Lim Road | 德林路 | 德霖路 |
| Jiak Chuan Road | 若泉路 | 若铨路 |
| Stanley Street | 史丹利街 | 史坦利街 |
| Mohamed Ali Lane | 穆罕默德阿里巷 | 莫罕默阿里巷 |
| George Street | 佐治街 | 乔治街 |
| Kadayanallur Street | 卡达亚纳鲁街 | 卡达耶那鲁街 |

All the others in the table match (桥南路, 新桥路, 史密斯街, 宝塔街, 登婆街, 丁加奴街, 硕莪街, 硕莪巷, 摩士街, 尼路, 麦士威路, 克罗士街, 安祥路, 安祥山, 直落亚逸街, 余东旋街, 恭锡路, 丹戎巴葛路, 厦门街, 中国街, 达士敦山, 达士敦路, 厄士金路, 文达街, 万达街, 福建街, 必麒麟街, 丝丝街, 柏城街, 克力路, 道拉实街, 北京街, 南京街). Park Crescent has no OSM name. Streets in OSM but not in the game table include Canton St 广东街, Cantonment Rd 广东民路, Neil Rd's neighbours Bukit Pasoh Rd 武吉巴梳路 and Teo Hong Rd 赵芳路, Pearl's Hill Terrace 珍珠山台, Outram Rd 欧南路, Shenton Way 珊顿大道 and Hongkong St 香港街.

LTA's official names to keep: Chinatown MRT 牛车水, Maxwell 麦士威, Telok Ayer 直落亚逸, Outram Park 欧南园, Tanjong Pagar 丹戎巴葛, Clarke Quay 克拉码头. LTA's South Bridge Rd bus stops say 马里安曼庙 for Sri Mariamman Temple (the game uses 马里安曼兴都庙; both are in use) and 芳林大厦 for Hong Lim Complex.

### Missing heritage landmarks (from `heritage_sites.json`)

| Site | Kind | (x, z) |
|---|---|---|
| Former Keng Teck Whay Building, 150 Telok Ayer St | National monument | (-354, 24) |
| Fuk Tak Chi Museum (Far East Square) | NHB historic site and STB attraction | (-487, 218) |
| Sook Ching Inspection Centre marker | NHB historic site | (-173, 316) |
| Pondok Peranakan Gelam Club | NHB historic site | (-171, 69) |
| Anglo-Chinese School founding site | NHB historic site | (-237, -93) |
| Upper and Lower Barracks, Pearl's Hill | NHB historic sites | (304, 405), (370, 116) |
| Former Singapore Conference Hall | National monument (window edge) | (-495, -528) |

### Trees, lamps and other furniture

Inside the survey window the game already plants every NParks tree and LTA lamp post at its surveyed position (`surveyTrees.ts`, `ltaFurniture.ts`), so there is nothing to move there. Procedural planting remains only outside that window (`greenery.ts`). The new `detector_loops.json` and `cycling_paths.json` are the next road-surface details to draw.

### Terrain

The game is flat. GEDTM30 puts the ground between 10.7 m below and 48.5 m above the street at the origin across the window: Pearl's Hill rises to about 38 m above the origin at the grid's west edge (x about 570; OSM gives its summit as 45 m above sea level), Ann Siang Hill sits 5-11 m up, Keong Saik Rd and Duxton Plain about 5-6 m. The 31 m cells smooth out steps and retaining walls. am-terrain already has a heightfield loader in progress; `terrain_gedtm30.json` is an open grid it or the rendering agent can bake from.

## 5. Census 2020: who lives in and around Chinatown (for crowd calibration)

From `census2020_chinatown.json` (residents where they live, June 2020; not the daytime crowd).

| Group | Chinatown core (Outram: Chinatown, Pearl's Hill, People's Park, China Square), 18,330 residents | Chinatown subzone only, 10,490 | Singapore, 4,044,210 |
|---|---:|---:|---:|
| Chinese | 81.4 % | 83.7 % | 74.3 % |
| Malay | 9.0 % | 5.4 % | 13.5 % |
| Indian | 7.0 % | 7.5 % | 9.0 % |
| Others | 2.6 % | 3.3 % | 3.2 % |
| Male / female | 50.3 / 49.7 | 48.0 / 52.0 | 48.9 / 51.1 |
| Age 0-14 | 11.9 % | 14.8 % | 14.5 % |
| 15-24 | 6.6 % | 6.5 % | 11.4 % |
| 25-44 | 25.8 % | 30.9 % | 29.3 % |
| 45-64 | 30.1 % | 27.9 % | 29.6 % |
| 65+ | 25.6 % | 19.9 % | 15.2 % |
| Median age (approx.) | 48.7 | 44.0 | 41.5 |

Pearl's Hill stands out: 17.5 % Malay. The CBD subzones next door (Tanjong Pagar, Cecil, Central) have few residents and 16-20 % "Others". For the street crowd, a reasonable reading is the resident mix plus a visible layer of tourists, office workers (lunchtime, Telok Ayer and Amoy St) and foreign workers (Sundays); the census does not count those.

## 6. Licensing risks found in the repo (not changed here)

| What | Where | Risk | Open replacement |
|---|---|---|---|
| Interior layouts, colours, fittings and sign wording "studied from public photos of each outlet (Google Places photos, press and blog photos)" | `src/interiors/places/*.ts` (SOURCES.md, "Walk-in interiors") | **Medium.** Google Maps Platform terms §3.2.3(c) forbid creating content from Google Maps Content, and Places photos are Google Maps Content (or third-party content licensed to Google). Facts such as menu prices are not copyrightable, but modelling a room "from" Places photos is the derivation the terms name. Press and blog photos are copyright but only used as a reference for facts and layout, which is lower risk. | Own field photos (the owner visiting each outlet), Mapillary/KartaView street imagery (CC BY-SA 4.0) for frontages, the business's own public menu, OSM for the outlet's existence and address. Re-check each room against a non-Google reference and drop the Places-photo citation. |
| Which businesses have rooms, their addresses and status from the Places API; `placeId` fields | `src/interiors/places/*.ts` | **Low.** Storing place IDs is allowed. Name, address and status checked through Places is Google content and cannot be cached long-term. | Licensed-eating-establishment addresses (`eating_establishments.json`), OSM POIs, URA conserved-building addresses, a field visit. Re-source the address fields and keep only the `placeId`. |
| Shopfront names checked against Places and Street View | `src/game/shopfrontData.ts`, `tools/shopfronts/shopfronts.json` (`r18` dates) | **Medium.** Sign text is a fact, but bulk-checking hundreds of signs against Street View is extraction. | Field survey, Mapillary, OSM `name` / `shop` tags (`public/data/pois.json` is already OSM), and `eating_establishments.json` for food shops. |
| Geometry decisions from Street View: 118 code comments cite it, e.g. building lines "moved onto" the line the Street View panoramas sit on (`buildingLines.ts`), the Maxwell facade "modelled 1:1 from Street View" (`singaporeWorld.ts:855`), slab lines "triangulated from Street View" (`civicLandmarks.ts:42`), the traffic mix "from the Street View survey" (`sedan.ts:334`) | `src/game/*` | **Medium to high.** "Derived by hand from" Google imagery is what §3.2.3(c) and the 3D Tiles policy forbid. | LTA kerb and footpath lines and URA MP2025 conserved-building and building footprints (all already in `public/data/open/`) for building lines; LTA traffic-sign and marking layers for road layout; field photos or Mapillary for facades; LTA vehicle-population statistics (DataMall "Facts and Figures", open) for the traffic mix. |
| Google Photorealistic 3D Tiles streamed at run time and cut with masks; tile meshes trimmed under 16 m round podiums | `GameEngine.ts` `initGoogleTiles`, `singaporeWorld.ts` | **Check terms.** Live streaming through the Map Tiles API with Google's attribution is the intended use; but the same terms bar using Google content "with a non-Google map" and the tiles policy bars objects "derived ... from" the tiles. Mixing them with OSM geometry and editing them may conflict. Needs a reading of the current Map Tiles terms before a public release. | An OSM/URA/HDB-height skyline (this audit's height fixes make the no-tiles mode closer to the truth). |
| Static Maps minimap, Street View and Places endpoints in the server | `server/index.ts` (`/api/minimap`, `/api/streetview*`, `/api/places`) | **Check terms.** Static Maps restyled as a game radar may need Google's logo and attribution on screen. | A minimap drawn from the open road and building layers. |

## 7. For the rendering agent: weather and sun

### `GET /api/weather/live` (server/weather.ts)

```ts
{
  source: 'nea' | 'fallback',      // fallback = no live data reached the server yet
  stale: boolean,                  // last rain or nowcast fetch failed; older data served
  fetchedAt: string | null,        // ISO, when the server last refreshed
  observedAt: string | null,       // NEA rain-gauge timestamp (+08:00)
  location: { name, lat, lng },    // Chinatown (Maxwell MRT)
  condition: 'clear' | 'partly-cloudy' | 'cloudy' | 'haze' | 'fog' | 'windy' | 'showers' | 'rain' | 'thunder',
  raining: boolean,
  rainAmount: number,              // 0..1, smooth: drive particle density and road wetness from this
  rain: { intensity: 'none'|'light'|'moderate'|'heavy'|'violent', mmLast5min, mmPerHour,
          stations: [{ id, name, km, mm }] },   // the nearest gauges, inverse-distance weighted
  temperatureC, humidityPct, windKnots, windFromDeg, uvIndex,  // numbers or null
  forecast2h: { area: 'City', text: 'Thundery Showers', condition, validFrom, validTo } | null,
  attribution: string,             // show in credits when live weather is on
}
```

How it behaves: each NEA feed is fetched at most once per TTL (rain 5 min, nowcast 15 min, temperature, humidity and wind 10 min, UV 30 min), one call at a time 2.5 s apart, rain and nowcast first; a 429 or network error backs off 2 minutes and the last good state is served. The first request waits up to 6 s; every later request answers from memory (2 ms). Raining = a gauge within 2.5 km reads rain, or the weighted 5-minute total is at least 0.1 mm/h. The nearest gauges are S234 (1.6 km), Somerset Rd, Henderson Rd and Nicoll Highway.

### Client (`src/game/env/liveWeather.ts`, `useLiveWeather.ts`)

- `getLiveWeather()`: synchronous, safe every frame. `subscribeLiveWeather(cb)` returns an unsubscribe function.
- Live mode is **off by default**: `setLiveWeatherEnabled(true)` turns it on (for a settings toggle). Polls every 5 minutes while on, pauses when the tab is hidden.
- `setWeatherOverride('rain' | 'thunder' | ... | null)` for photo mode and missions; `?weather=rain` (or `live`, `clear`, `thunder`, ...) in the URL for testing.
- React UI: `const w = useLiveWeather()`.

### Sun (`src/game/env/sunPosition.ts`)

- `sunPosition(date?)` returns `azimuthDeg`, `elevationDeg` (refraction-corrected), `direction` (a unit vector towards the sun in the game frame, usable directly: `sunLight.position.copy(target).addScaledVector(dir, d)`), `isDay`, `isTwilight`.
- `sunTimes(date?)`: sunrise, solar noon, sunset, civil dawn and dusk for that SGT day. Checked against the almanac: 8 Dec 2026 06:54 / 12:56 / 18:57; 20 Mar 07:08 / 13:12 / 19:15.
- `sgtDate(y, m, d, h, min)` and `sgtHourNow()` work in Singapore time whatever the player's time zone.
- Singapore facts worth knowing: the noon sun is never lower than 66 degrees, it passes north of overhead from early April to early September, and twilight lasts only about 22 minutes.

### Climate (`climate_normals.json`)

For a typical-weather mode: December is the wettest month (332 mm, 19 rain days, 4.3 h sunshine a day), February the driest (105 mm, 8.5 days); daily highs 30.5-32.4 C and lows 24.3-25.7 C all year.
