# Licensing audit: what blocks a commercial public release

8 December 2026. Read-only audit of `origin/am-integrate` (commit 9cece70), with the differences on
`origin/am-world`, `am-shops2`, `am-facades`, `am-realism` and `am-landmarks` noted where they touch the same
items. No code or data was changed. Line numbers are for `am-integrate` unless a branch is named.

The rules audited against (playbook section 4): shipped data and assets are commercial-safe; nothing shipped is
derived from Google Maps, Places, Street View or 3D Tiles content; every source is logged with its licence in
`public/data/open/SOURCES.md` and `CREDITS.md`.

How to read this:

- "Used at runtime" was traced by following every importer and every `fetch` of the item. Anything under
  `public/` is copied into the build and served to the public whether or not the game reads it, so "not read"
  still means "distributed".
- The summaries of Google's, OpenStreetMap's and the Singapore agencies' terms are a working reading, not legal
  advice, and were not re-fetched during this audit. Read the current terms, and take counsel on the trademark
  and defamation items, before launch.
- The trademark findings were checked by reading the drawing code, not by running the game.
- Effort: S = under a day, M = one to three days, L = a week or more.

## 1. Top ten blockers

1. **Google-derived geometry and colour are compiled into the game.** `buildingLinesData.ts` (663 footprints
   moved onto lines measured from the 3D Tiles), `UNIT_LOOKS` (1,315 facade colour samples from Street View),
   the 36 plain-building looks, and about 140 code comments that record a Street View decision. All are read
   at runtime. This is the derivation the Google Maps Platform terms forbid and the project's own rule 2.
2. **Shop signs are a Google-checked database of real businesses.** 675 `REAL_SHOPFRONTS` records, about 580
   with a real business name drawn as a sign, 385 marked `src: "sv"`, 467 carrying a `placeId`. The source file
   `public/data/shopfronts.json` is publicly served with 167 notes quoting Places status and Street View dates.
   It is both a Google extraction and the largest trademark exposure (Starbucks, 7-Eleven x10, OCBC, Coach,
   Sanrio, Pizza Hut and others).
3. **Google Photorealistic 3D Tiles are streamed, clipped, re-graded and mixed with OSM geometry, with no Google
   logo or data attribution on screen**, on every branch. Either meet the Map Tiles terms in full or ship the
   no-tiles skyline (`skyline.ts`, on the am-world line).
4. **The sports car model has no recorded source and carries a Ferrari material name.** `public/models/car.glb`
   and `car_lod.glb` are in neither `CREDITS.md` nor `SOURCES.md`, and are used at runtime.
5. **Imitated brand marks on vehicles.** A drawn ComfortDelGro wordmark and swoosh, the "zig" app tile,
   "Google Play" and "App Store" badges, a Toyota badge, and "TOYOTA" / "ISUZU" lettering.
6. **Six real outlets rebuilt from Places photos with imitated signage and retyped menus**, and staff who speak
   in their name: Ya Kun Kaya Toast, 7-Eleven, Lim Chee Guan, Tong Ah Eating House, Thye Shan Medical Hall,
   Giftmaster.
7. **Real hawker stalls voiced by scripted and model-improvised dialogue.** Tian Tian Hainanese Chicken Rice
   and others are named, sold from, and given a persona that a language model speaks freely as.
8. **Grand Theft Auto trade dress.** Two server prompts ask an image model for "Grand Theft Auto V official key
   art illustration style (Rockstar Games ...)" for images shown to players; the HUD copies the look.
9. **The NParks per-tree layer has no licence** and is read at runtime (2,878 trees).
10. **No in-game attribution at all** for OpenStreetMap (ODbL), the Singapore Open Data Licence layers, NParks,
    GEDTM30, Rocketbox (MIT) or the libraries; only the music has a credits screen. `CREDITS.md` itself says it
    was rebuilt after an overwrite and needs its asset ids re-checked, and 20 texture files in `public/` are not
    in it.

Close behind: the Street View app in the phone and the Static Maps endpoint (section 3.6), the 红乐 company
name (section 6.6), and real phone numbers and a third-party advert on awnings (section 6.1).

## 2. Prioritised table

| # | Item | Where | Risk | Used at runtime? | Recommended fix | Effort |
|---|---|---|---|---|---|---|
| 1 | Building lines measured from Google 3D Tiles and Street View | `src/game/buildingLines.ts:5-7`, `buildingLinesData.ts:1-667` (663 rows) | High | Yes: `singaporeWorld.ts:1016`, `ViceMiniMap.tsx:60`, `shophouses.ts:421` | Delete the table; take street-front lines from `conserved_buildings.json` and `mp25_buildings.json` (URA) with `kerb_lines.json` and `footpaths.json` (LTA), all already in `public/data/open` | M |
| 2 | `UNIT_LOOKS`: facade wall, shutter, trim and canopy colours "sampled from Street View" | `src/game/shopfrontData.ts:31-48` (type), `50-1366` (1,315 rows) | High | Yes: `shopfrontArt.ts:230, 2203, 2493, 2504, 2515`; `shophouses.ts:813, 988, 1292` | Remove; palette per street from dated Wikimedia Commons photos as am-facades does (`docs/realism/FACADES.md`), URA conservation guidelines for canopy types | M |
| 3 | `REAL_SHOPFRONTS`: names, sign colours, sign mount and awnings checked against Places and Street View | `src/game/shopfrontData.ts:1368-2044` (675 rows; 385 `sv`, 290 `osm`, 467 `placeId`, 446 `signMount`) | High | Yes: `shopfrontArt.ts:132-158, 188-230`; `shophouses.ts:959, 1041-1113`; quiz `learning.ts:104-125` | Rebuild from OSM `name`/`shop` tags and the NEA food licences for kinds only; invented names for every unit (section 6.1); drop `placeId`, `signMount`, `src: "sv"` | L |
| 4 | `public/data/shopfronts.json`: generator source with Places status and Street View dates (`r18`), 466 place ids | `public/data/shopfronts.json` (1,354 records) | High | Not read; publicly served | Remove from `public/`; keep any rebuilt, Google-free source outside the served tree | S |
| 5 | Google Photorealistic 3D Tiles: streamed, clipped by a mask, materials re-graded, ground snapped, mixed with OSM and procedural geometry; no logo or attribution | `src/game/GameEngine.ts:797-890, 1117, 1162`; `singaporeWorld.ts:311, 1030-1500`; `index.html:8-10`; `server/index.ts:79-84` | High | Yes, default when a key is set | Preferred: ship without tiles (finish `skyline.ts`). Otherwise show the Google logo and the tiles' copyright strings, stop editing the mesh, and get the mixed-map question answered by Google | L (remove) / M (comply) |
| 6 | `car.glb`, `car_lod.glb`: no source or licence recorded; material `Ferrari_Yellow` | `public/models/car.glb`, `car_lod.glb`; loaded at `GameEngine.ts:1273, 1275` | High | Yes, for spots flagged `isSports` (`GameEngine.ts:1719-1723`) | Find and record the source and licence, or replace with the procedural fleet body the other cars use | S |
| 7 | Vehicle marks: ComfortDelGro wordmark, "zig", "Google Play", "App Store", Toyota badge, TOYOTA / ISUZU | `src/game/carModels.ts:460-512, 647, 651-668, 787-795, 981-990, 1081`; `sedan.ts:102-109, 281` | High | Yes | Invented taxi operator and livery; remove store badges and maker marks | S |
| 8 | Walk-in interiors studied from Google Places photos; imitated signage; menus retyped | `src/interiors/places/yakun.ts:1-7, 137-181, 355-412, 524, 767`; `places/shops.ts:1-7, 123, 351, 376, 556, 862-900`; `menus.ts:2-3, 51-183`; `cornerFeatures.ts:198` | High | Yes | Either licence each outlet in writing, or rename to invented businesses with their own dress; re-reference rooms from owner photos | L |
| 9 | Real hawker stalls named, transacted with and voiced; model persona for Tian Tian | `src/game/maxwellStalls.ts:257-370`; `chinatownGps.ts:97-108`; `missions/content.ts:48, 123-129`; `lessons/content.ts:183-195, 328-348`; `server/index.ts:528-529` | High | Yes | Invented stall names; never give a real business a model persona | M |
| 10 | "Grand Theft Auto V ... (Rockstar Games ...)" image prompts; GTA look-alike HUD | `server/index.ts:251, 580, 669`; `ViceHud.tsx:110-226`; `GtaTopLeftMenu.tsx:53-84`; `README.md:21, 48` | High (prompts), Medium (HUD) | Yes | Reword the prompts to a described style; restyle "MISSION PASSED", "BUSTED", wanted stars; rename components | S / M |
| 11 | NParks Trees.SG per-tree layer: no licence published | `public/data/open/trees.json`; `src/game/surveyTrees.ts:106`; `SOURCES.md` "Trees" and "Notes on the sources" | High | Yes | Written permission from NParks, or replace with OSM trees plus procedural planting (the heritage-tree subset is open) | S (ask) / M (replace) |
| 12 | No on-screen attribution for OSM, SODL agencies, NParks, GEDTM30, Rocketbox, libraries | whole client; only `RadioLayer.tsx:263-284` has credits | High | n/a | A Credits screen built from `CREDITS.md`; "(c) OpenStreetMap contributors" on the minimap | S |
| 13 | Street View image shown in the in-game phone, proxied and cached 30 min by the server | `src/components/GtaPhone.tsx:190, 306-315`; `server/index.ts:143-166` | Medium | Yes | Remove the app, or load it through Google's own embed with its attribution and no proxy cache | S |
| 14 | Static Maps minimap endpoint: restyled, cached 1 h | `server/index.ts:86-121`; `src/components/MiniMap.tsx:43` | Medium | Endpoint live; `MiniMap.tsx` is not mounted (`App.tsx:2732` uses `ViceMiniMap`) | Delete endpoint and component | S |
| 15 | Places and Street View metadata endpoints, used to build the data above | `server/index.ts:126-141, 172-225` | Medium | No client reader | Delete from the production server | S |
| 16 | Plain-building looks "matched against Google Street View" | `src/game/plainBuildings.ts:42-81` (36 rows), `82-84`, `903` | Medium | Yes | Re-derive from dated Commons photos; record them in a reference table | M |
| 17 | Traffic mix "from the Street View survey (121 frames, 209 vehicles)" | `src/game/vehicles.ts:1-6`; `sedan.ts:333-337`; `parkedCars.ts:9` | Medium | Yes (`fleetEntry`, parked fleet) | LTA vehicle population by type, make and colour (data.gov.sg, SODL) | S |
| 18 | Landmark and street dressing decisions recorded as "Street View" (about 140 lines): slab line "triangulated from Street View", Maxwell "modelled 1:1", palettes "measured off Street View", pano ids | `greenery.ts` (26 lines, pano ids at 312, 654, 958), `civicLandmarks.ts:42, 2010-3596` (15), `maxwellHall.ts:214-1655` (12), `streetscape.ts:309-1562` (11), `shophouses.ts` (9), `singaporeWorld.ts:557, 855, 1433-1837` (7), `buddhaTooth.ts:7, 20, 160, 328`, `streetFurniture.ts:7, 192, 198`, others | Medium to High | Yes (the values are in code) | Re-check each against a dated Commons photo or an open layer and rewrite the note; where no open reference exists, generalise the value | L |
| 19 | 13 unlisted image textures carrying a generated-media manifest; none is read | `public/textures/{asphalt,cbd_tower,fullerton_facade,jamae_mosque,maxwell_stalls,old_hill_st,peoples_park,shophouse_boatquay,shophouse_coral,shophouse_mint,sidewalk,sidewalk_v1,temple_facade}.jpg` | Medium | Not read (no reference in `src/`) | Delete; they add 12 MB to the build | S |
| 20 | Unlisted textures in use | `public/textures/tree_bark.jpg` (+`.webp`), `foliage_atlas.png` (+`.webp`) at `singaporeWorld.ts:508, 520`; `foliage/palm_frond.png`, `palm_trunk.jpg` at `foliage.ts:575-577` | Medium | Yes | Record source and licence or replace with a named CC0 set | S |
| 21 | Unlisted, unused files | `public/textures/sky_day.hdr`; `public/textures/pbr/asphalt_sg_diffuse.jpg`, `asphalt_sg_nor_gl.jpg`; `public/data/pois.json`; `public/data/singapore_osm.json` | Low | Not read | Delete, or record | S |
| 22 | Awnings with real phone numbers, a third-party advert and a personal name | `src/game/shopfrontData.ts:692, 747-748, 1117-1118, 1133, 1139, 1298`; `plainBuildings.ts:751-779` | Medium | Yes (`shophouses.ts:1113`) | Remove with item 2 | S |
| 23 | 红乐 storyline company name close to a real firm in the news the plot is shaped on | `src/story/missions.ts`, `src/story/world.ts` (21 uses of "Megaswee"); `docs/story/HONGLE.md:27` | Medium to High | Yes | Legal read; choose a name with no phonetic link | S |
| 24 | Google and other third-party marks in UI and props | `GtaPhone.tsx:121-123, 191, 262-290`; `TitleScreen.tsx:54`; `transit.ts:70-96`; `bus/busInterior.ts:524, 538`; `food/boards.ts:8, 40`; `public/radio/stations.json:7-12` | Medium | Yes | Generic wording; rename "Classic FM"; "malt drink" for Milo | S |
| 25 | Stale eating-establishment list with company names | `public/data/open/eating_establishments.json` (604 rows, 487 licensees) | Low | Not read | Keep out of the build until used; use for density only, never names | S |
| 26 | Fonts loaded from Google Fonts, not in `CREDITS.md` | `index.html:12-27` | Low | Yes | Self-host (all three are OFL) and credit | S |
| 27 | Draco decoder and several libraries not in `CREDITS.md`; no MIT text for Rocketbox | `public/draco/*`; `package.json:15-28` | Low | Yes | Add a third-party notices file | S |
| 28 | Maps key sent to every browser; same key serves Static Maps and Street View | `server/index.ts:22, 81` | Low | Yes | Separate, referrer-restricted key, or remove with item 5 | S |

## 3. Google-derived content in detail

### 3.1 Building lines (item 1)

`buildingLines.ts:5-7` states the method: "The street-front line was measured from the Google photorealistic
tiles (height profiles across every street, outwards from the OSM centreline, which the official Street View
panoramas sit on)". `buildingLinesData.ts:1` repeats it. The table moves one or more edges of 663 OSM
footprints by up to several metres.

Readers: `correctBuildingLines` runs once on the loaded footprints (`singaporeWorld.ts:1016`) before the tile
mask, shophouses, plain buildings and colliders are built, and again for the minimap (`ViceMiniMap.tsx:60`);
`shophouses.ts:421` reads the table directly. So every low-rise building in the game stands on a Google-measured
line. No newer branch changes these two files.

Replacement: the URA conserved-building plots (`conserved_buildings.json`, already baked into
`shopfrontUnitsData.ts`) and `mp25_buildings.json` give surveyed fronts; LTA `kerb_lines.json` and
`footpaths.json` give the street side. All are Singapore Open Data Licence.

### 3.2 Shopfront looks and records (items 2 to 4)

- `UnitLook` is documented as "Facade look of a unit sampled from Street View (median colour over a wall
  region)" (`shopfrontData.ts:31`). 1,315 rows, 99 with an `awningText` read off the imagery.
- `RealShopfront.placeId` is documented as "checked against Places API, Dec 2026" (`:27-28`); `signMount` as
  "where the name is mounted (Street View)" (`:20-21`). The header (`:2`) says the file is "OpenStreetMap POIs,
  checked and corrected against Street View".
- `placeId` itself is never read by any code (the only other mention is the type in `src/interiors/types.ts:56-57`
  and six interior definitions). Storing a place id is permitted; the names, statuses, colours and sign positions
  taken from Places and Street View are what the terms do not allow to be kept.
- `public/data/shopfronts.json` mixes OpenStreetMap POI ids and names (ODbL) with those Google checks. A database
  derived from OSM has to be offered under ODbL, which cannot be done for the Google-derived fields: the file
  conflicts with both licences while it stays public.

Branches: am-world, am-shops2 and am-facades keep all 466 place ids; `src: "sv"` drops from 385 to 383 and a
`src: "photo"` value appears (6 rows). Only am-facades stops `shophouses.ts` reading `UNIT_LOOKS` ("colours
come from dated Commons photos only", `shophouses.ts:1052` there); one reader is left (`shopfrontArt.ts:320`,
shutter colour) and `nearestWallLook`, `tilesAt`, `buildingWallLook` become dead code. am-shops2 and am-realism
still read it. The data stays in the file on every branch.

### 3.3 Interiors built from Places photos (item 8)

`SOURCES.md` ("Walk-in interiors") records that the six rooms were "studied from public photos of each outlet
(Google Places photos, press and blog photos)" and that menu and price-card text was "retyped from those
photos". The code cites reference images by file (`shops.ts:123` "the wall menu, exact text", `:351` "price card
layout and 2018 prices exactly as in refs/limcheeguan/09.jpg", `:376`, `:556`); the `REFERENCE.md` and `refs/`
they point to are not in the repository, so the origin of each image cannot be checked here. Unchanged on every
branch. See section 6.2 for the trademark side.

### 3.4 Plain buildings, traffic mix and Street View notes (items 16 to 18)

- `plainBuildings.ts:42`: "Per-building looks, matched against Google Street View (scratchpad/sv/ref)"; 36 rows
  keyed by OSM centroid, read by `lookFor` (`:82-84`, `:903`).
- `vehicles.ts:2-6` and `sedan.ts:333-337`: the vehicle type and colour proportions come from a count over 121
  Street View frames. The proportions drive `fleetEntry` and the parked fleet.
- 141 lines across `src/` (outside `shopfrontData.ts`) cite Street View, panorama ids or survey frame numbers
  ("V061", "V144"). The strongest wordings: `civicLandmarks.ts:42` "slab line triangulated from Street View",
  `singaporeWorld.ts:855` "Modeled 1:1 from real Maxwell Street View", `buddhaTooth.ts:20` "palette (sRGB):
  measured off Street View", `streetscape.ts:554, 731, 819` "surveyed street by street on official Street View".
  Per-file counts: greenery 26, civicLandmarks 15, maxwellHall 12, streetscape 11, shophouses 9, shopfrontArt 8,
  singaporeWorld 7, buddhaTooth 4, streetFurniture 3, plainBuildings 3, landmarks 2, parkedCars 2, and one each
  in vehicles, sedan, maxwellStalls, ltaRoadPaint, ltaFurniture, lorry, foodStreet, foliage, edgeSites,
  cornerFeatures, coach.
- Building heights: no height in `chinatown_real.json` is recorded as taken from the tiles; `DATA_AUDIT.md`
  section 4 compares them with OSM and HDB. The only tile-measured geometry found is the building lines.

Branches: am-landmarks and am-realism rebuild the Buddha Tooth temple from Commons photos (all four Street View
lines gone). The am-world line replaces the People's Park Complex slab line with an OSM way, the pavers with CC0
scans, and re-references the Pagoda St kiosks and Maxwell stools from Commons photos. Still cited on am-facades:
`plainBuildings.ts` (4 lines), `civicLandmarks.ts` (14), `greenery.ts` (25), `singaporeWorld.ts` (14),
`maxwellHall.ts` (11), `shophouses.ts` (10). No branch adds a new Google-derived citation.

### 3.5 Runtime 3D Tiles (item 5)

`initGoogleTiles` (`GameEngine.ts:797-890`) streams the tiles with the key from `/api/maps-config`. The game
then discards parts of them with a world-space mask built from OSM (`singaporeWorld.ts:311, 1030`), re-grades
their materials (`patchTileMaterial`, `GameEngine.ts:1117`), snaps their height by raycast (`:1162`) and draws
its own buildings inside the holes. The title screen says "Contacting Google 3D Tiles"
(`TitleScreen.tsx:54`); nothing draws Google's logo or the copyright strings the tiles carry.

What the Map Tiles terms require, as understood: the Google logo and the data-provider attribution visible
whenever the tiles are; no caching or storing beyond the HTTP cache headers; no extracting or deriving from the
tiles (tracing, measuring, building models); and restrictions on combining Google content with a non-Google
map. The first is simply missing; the third is item 1; the last is an open question for a scene that is half
OSM. The streaming itself does not cache (tile bodies are read into memory only).

Branches: tiles are still streamed on all five. am-shops2, am-facades, am-landmarks and am-realism add
`dropGoogleTiles` (fallback on a 403 or 429). The am-world line adds `skyline.ts`, a no-tiles skyline from HDB
and OSM heights (`skyline_blocks.json`, no Google input), which is the route to removing the dependency.

### 3.6 Static Maps, Street View and Places endpoints (items 13 to 15)

- `/api/minimap` (`server/index.ts:89-121`): fetches a restyled Static Map and re-serves it with
  `Cache-Control: public, max-age=3600`. Its only client, `MiniMap.tsx:43`, is not mounted; the live minimap
  (`ViceMiniMap.tsx`) draws from `chinatown_real.json`. Dead code that still ships and still spends the key.
- `/api/streetview` (`:143-166`): re-serves Street View Static images, cached 30 minutes. Live in the phone's
  "Street View" app (`GtaPhone.tsx:190, 306-315`). Proxying and re-caching Google imagery through the game's
  server is outside what the terms allow for caching; the attribution baked into the image is kept.
- `/api/streetview/meta` (`:126-141`) and `/api/places` (`:172-225`): no client reader. The comment at `:125`
  says the first is "for the map-build scripts", i.e. the tooling that produced items 1 to 4.

Unchanged on every branch.

## 4. Third-party assets in `public/`

| Asset | Recorded source and licence | Covered? | Finding |
|---|---|---|---|
| `models/rb/*` (107 files), `models/rbhd/*` (202) | Microsoft Rocketbox, MIT (`CREDITS.md` "Singaporean crowd", "The wider crowd"; `SOURCES.md`) | Yes | Commercial-safe. MIT asks for the copyright and permission notice to travel with copies: add the notice text (item 27) |
| `models/car.glb`, `car_lod.glb` | None | **No** | Item 6. Generator is FBX2glTF; Draco-compressed; node names (`body`, `trim`, `glass`, `rim_fl`, `wheel_fl` ...) and the material `Ferrari_Yellow` are consistent with a widely circulated Ferrari 458 demo model. That is an inference, not a finding of origin. A real supercar's shape is also a design-right question |
| `textures/pbr/tpl_*`, `civ_*`, `interior/*` | ambientCG, CC0, with asset ids | Yes | Fine |
| `textures/pbr/facade_plaster_*`, `clay_roof_*`, `asphalt_fine*` | Poly Haven, CC0, with asset ids | Yes | Fine |
| `textures/pbr/asphalt_{diffuse,nor_gl,rough}`, `brick_walk_*`, `granite_walk_*`, `plaster_*`, `roof_tile_*` | "Poly Haven, CC0", no asset ids | Partly | `CREDITS.md:5-7` says the section was reconstructed from code comments after an overwrite. Re-identify each set |
| `textures/pbr/asphalt_sg_diffuse.jpg`, `asphalt_sg_nor_gl.jpg` | Matched only by the `asphalt_*` wildcard | Partly | Not read by any code. Delete or identify |
| `textures/pbr/road_damage.webp` | Generated by `tools/gen_road_maps.py` | Yes | Fine |
| `textures/foliage/*_atlas.*` | ambientCG leaf sets, CC0, with ids; "scratchpad generator" not committed | Yes | Fine; the generator is not reproducible from the repo |
| `textures/foliage/palm_frond.png`, `palm_trunk.jpg` | Covered only by the `foliage/*` wildcard | **Unclear** | Item 20. In use |
| `textures/tree_bark.jpg`, `foliage_atlas.png` | None | **No** | Item 20. In use |
| `textures/env_kloppenheim_03_1k.hdr`, `sky_kloppenheim_03_top.jpg` | Poly Haven, CC0, authors named | Yes | Fine |
| `textures/sky_day.hdr` | None (header: "Made with Adobe Photoshop") | **No** | Not read. Delete |
| 13 top-level `.jpg` files (item 19) | None | **No** | Each carries a signed content-credentials manifest from Google's media service marking it as generated media with an embedded watermark. `shophouse_boatquay.jpg` and `shophouse_coral.jpg` are the same file. Only `tree_bark.jpg` and `foliage_atlas.png` of the top-level textures are read; these 13 are not. Some depict named real buildings. Delete |
| `radio/*.webm`, `stations.json` | Original, synthesised by `tools/radio/*`; public-domain melodies documented | Yes | Fine. `SOURCES.md` notes the public-domain facts were not re-checked online: do that once. Rename "Classic FM" (item 24) |
| `draco/*` | None | **No** | Google Draco decoder, Apache-2.0. Add to credits |
| Fonts | None | **No** | No font files are shipped. `index.html:12-27` loads Noto Sans SC, Oswald and Plus Jakarta Sans from Google Fonts (all SIL OFL). Canvas signs use system font stacks |
| Libraries | three.js, 3d-tiles-renderer, N8AO, postprocessing listed | Partly | Missing: react, react-dom, lucide-react, three-gpu-pathtracer, three-mesh-bvh, express, cors, dotenv, the generative-AI SDK, meshoptimizer decoder. All permissive; generate a notices file from the lockfile |

No non-commercial or no-derivatives asset was found in `public/`. No share-alike asset is shipped; share-alike
(CC BY-SA) material appears only as reference photos on the newer branches (section 7).

`LICENSE` at the repository root is MIT in the project's own name. That is the owner's choice, but it grants
everyone the code, which sits oddly with a closed commercial product; decide before the repository or its
source maps go public.

## 5. Open-data layers (`public/data/open`, `tools/opendata`)

Every one of the 51 JSON layers carries `source`, `licence`, `attribution` and `fetched` fields, and all match
`SOURCES.md`.

| Group | Licence as recorded | Read at runtime? | Finding |
|---|---|---|---|
| `trees.json` | "no explicit licence published on the service" | Yes (`surveyTrees.ts:106`) | **Missing licence** (item 11). Pulled from a public ArcGIS feature service, not data.gov.sg |
| `heritage_trees.json`, `park_facilities.json` | SODL v1.0 | No | Fine |
| LTA furniture: `lamp_posts`, `traffic_signals`, `traffic_signs`, `bollards`, `control_boxes`, `convex_mirrors`, `bus_stops`, `taxi_stands`, `mrt_exits`, `kerb_lines`, `railings`, `guardrails`, `covered_linkways` | SODL v1.0 | Yes (`ltaFurniture.ts:48`, `learn/worldIndex.ts:62, 98-103`) | Fine; attribution must be shown (item 12) |
| LTA road paint: `lane_markings`, `arrow_markings`, `word_markings`, `road_crossings`, `road_humps`, `speed_strips`, `pickup_bays`; URA `parking_lots` | SODL v1.0 | Yes (`ltaRoadPaint.ts:46, 64-66`) | Fine |
| `conserved_buildings.json`, `census2020_chinatown.json` | SODL v1.0 | Baked into `shopfrontUnitsData.ts` and `crowdCatalog.ts:99` | Fine |
| `footpaths`, `pedestrian_bridges`, `retaining_walls`, `road_section_lines`, `conservation_areas`, `monuments`, `hdb_blocks`, `mp25_buildings`, `height_control`, `land_use`, `street_histories`, `hawker_centres`, `heritage_sites`, `civic_points`, `historic_district_core`, `cycling_paths`, `erp_gantries`, `detector_loops`, `climate_normals` | SODL v1.0 | No | Fine. Agency descriptions in `heritage_sites.json` ship verbatim under the licence; photos were dropped |
| `eating_establishments.json` | SODL v1.0 (list) + ODbL (positions) | No | **Stale** (pre-2019 list dated 2024-06 by the portal). 487 company licensee names, no personal names (checked: every named row has a corporate suffix). Do not show names (item 25) |
| `osm_points`, `osm_lines`, `osm_areas`; `street_names_zh.json` (OSM rows) | ODbL 1.0 | No | Fine with attribution. As derived databases they must stay available under ODbL: say so next to the files |
| `terrain_gedtm30.json` | CC BY 4.0 + SODL (contour) | No | Fine with the citation in `CREDITS.md` |
| `public/data/chinatown_real.json` (outside `open/`) | OSM, ODbL (`CREDITS.md`) | Yes (`ViceMiniMap.tsx:56`, `GameEngine.ts:1505`, `chaos.ts:495`) | No `licence` field in the file; add one. Not in `SOURCES.md` as a layer |
| `public/data/pois.json`, `singapore_osm.json` (outside `open/`) | None | No | Unrecorded OSM extracts (item 21) |
| `/api/weather/live` | SODL v1.0 | Server | The response carries an `attribution` string that nothing displays |

Points on the licences:

- Singapore Open Data Licence v1.0 allows commercial use with attribution and without implying endorsement.
  The attribution lines exist in the files; they are not shown to players.
- ODbL share-alike binds the database, not the game built from it, so OSM is compatible with a closed product
  provided the credit is visible and the derived JSON stays offered under ODbL. The one conflict is
  `shopfronts.json` (section 3.2).
- `tools/opendata/README.md` records that the first batch of layers (trees, LTA furniture, URA, HDB, NLB, OSM
  extras) "was built by an earlier script ... that was not committed". Those layers cannot be regenerated or
  re-verified from the repository.

## 6. Real names, marks and people

### 6.1 Shop signs

About 580 of the 675 `REAL_SHOPFRONTS` rows draw a real business name as sign text in brand-like colours
(`shopfrontArt.ts:300-420`), and the same names feed the "Read the sign" quiz (`learning.ts:104-125`) and a
line in which "the shopkeeper" laughs at the player (`App.tsx:2101`). Signs are text, not logo artwork.
Well-known marks include (all `shopfrontData.ts`): 7-Eleven (`1478, 1535, 1613, 1622, 1638, 1639, 1718, 1719,
1723, 1953`), Starbucks (`1775`), luckin coffee (`1384`), Mixue (`1745`), Pizza Hut Delivery (`1633`),
Birkenstock (`1557`), Coach (`1628`), Sanrio (`1772`), The Tintin Shop (`1736, 1841`), Duravit (`2013`), WeWork
(`1789`), OCBC (`1809`), Cheers (`1805`), Bee Cheng Hiang (`1388, 1720`), Lim Chee Guan (`1722`), Eu Yan Sang
(`2035`), Tong Ren Tang (`1794`), Wuliangye (`1793`), Moutai (`1652`), Hawker Chan with "米其林一星" (`1786`),
Boon Tong Kee (`1763`), Gelato Messina (`1457`), and hotels (`1572, 1605, 1662, 1667, 1800`). Personal names
on signs: `1444, 1730, 1976, 1987-1988`, awning `1133`.

Awnings in `UNIT_LOOKS` carry real telephone numbers (`692, 1117-1118, 1139, 1298`) and a third-party advert
slogan (`747-748`). `plainBuildings.ts:751-779` draws the LouLou and Kok Sen awnings and a gas supplier's
name and phone number. `cornerFeatures.ts:210-220` letters "THE WORKING CAPITOL".

Showing a real name on a recreated street is not by itself infringement, but hundreds of them, with famous
marks, phone numbers and game mechanics attached, is a risk the project already avoids elsewhere. Use invented
names throughout.

### 6.2 Walk-in outlets

| Outlet | What is drawn | Where |
|---|---|---|
| Ya Kun Kaya Toast | Maroon scalloped sign with the name; 亞坤 seal lightbox; history posters with founding dates; menu header; exterior wall script; Set A-F menu with prices | `yakun.ts:137-181, 355-412, 524`; `cornerFeatures.ts:198`; `menus.ts:51-183` |
| 7-Eleven, 50 Club St | White sign with orange, green and red bands (the chain's stripe palette), "Ready To Eat", hours sticker | `shops.ts:862-900` |
| Lim Chee Guan | 林志源 gold-lattice name, "Since 1938", 2018 price cards "exactly as in" a reference photo | `shops.ts:351, 376-406, 434` |
| Tong Ah Eating House | "東亞餐室 / TONG AH EATING HOUSE - SINCE 1939", wall menu "exact text" | `shops.ts:123, 131, 187-188, 233` |
| Thye Shan Medical Hall | Name boards and a slogan | `shops.ts:556-587` |
| Giftmaster | Name through the room definition and mission | `shops.ts:705-740` |

`src/interiors/missions.ts:35-402` scripts staff of these outlets ("Ya Kun counter auntie", "7-Eleven cashier")
and states addresses and founding years. `src/interiors/goods.ts` uses invented product brands, as recorded.
"Milo" appears on drink boards (`food/boards.ts:8, 40`) and in the lexicon (`learn/lexicon.ts:599`).

### 6.3 Hawker stalls

The 72-stall roster is generic. Eight "hero" stalls use real names (`maxwellStalls.ts:257-370`): Tian Tian
Hainanese Chicken Rice (`267-270`), Zhen Zhen Porridge (`293-294`), Maxwell Fuzhou Oyster Cake (`307`), Fu Shun
(`321`), Marina South (`334`), China Street Fritters (`360`); two others (`281`, `347`) were not confirmed as
real. Players order from them (`src/food/order.ts`) and a "Tian Tian auntie" has scripted lines in missions and
lessons. `chinatownGps.ts:97-108` gives the spot the persona "World-famous Tian Tian Hainanese Chicken Rice
chef", which is sent to the server (`server/index.ts:528-529`) so a language model improvises speech in the
stall's name. `maxwellStalls.ts:102` has "Tai Hwa Style Bak Chor Mee", an allusion to a well-known stall.

### 6.4 Vehicles and transit

See item 7. Also: GPS spot labels "ComfortDelGro Blue Taxi" and "CityCab Yellow Taxi"
(`chinatownGps.ts:143, 171`); an "SG♥BUS" mark with LTA's tagline (`transit.ts:70-96`); "SimplyGo" and
"ez-link  NETS  VISA" on the bus card reader (`bus/busInterior.ts:524, 538`); a "POLICE" livery
(`carModels.ts:697-717`). Car makes and bus operators otherwise appear only in comments, though the body shapes
follow named models.

### 6.5 Interface

No visible string says "GTA", "Rockstar" or "Vice City". The imitation is in the combination: gold "MISSION
PASSED" banner (`progression.ts:559`, `ViceHud.tsx:221-226`), "BUSTED" (`chaos.ts:881, 1764`), wanted stars
(`ViceHud.tsx:110-145`), the black help box and display face (`GtaTopLeftMenu.tsx:53-84`), and component names
`GtaPhone`, `GtaTopLeftMenu`, `ViceHud`, `ViceMiniMap`. The two image prompts (`server/index.ts:580, 669`) name
the game and its publisher outright and their output is shown to players. `README.md:21, 48` and
`DEMO_SCRIPT.md:33` describe the game as GTA-styled.

### 6.6 Story and people

The 红乐 fiction notice exists and is shown (`src/story/missions.ts:96-104`; `CREDITS.md`). No real person or
firm is named in `src/story`. `docs/story/HONGLE.md:27` records that the plot's shape comes from November 2026
news about a Singapore-registered cloud company under investigation; the invented name "Megaswee" appears to be
phonetically close to a firm named in that coverage (not verified in this audit), and the story shows the
company making false customs declarations. A parody notice does not cure an identifiable allusion. Legal read
and a more distant name.

No celebrity, politician or other real individual is named in missions, lessons, prompts or radio credits; NPC
names are invented. Low-risk names not listed: streets, MRT stations, temples, mosques, hawker centres, HDB
blocks, monuments.

## 7. Newer branches: new items

| Item | Branches | Finding | Risk |
|---|---|---|---|
| `public/textures/props/dishes_2048.jpg`, `dishes_1024.jpg` (64 dish pictures; `src/game/hawker/dishPhotos.ts`) | am-shops2, am-facades | Recorded as machine-generated from text prompts and "usable commercially" under the generating service's terms (`CREDITS.md:123-125` there). No generating or packing script and no prompt log in the repo; the files carry no provenance metadata, so the claim rests on the document. Keep the prompts and dates; check store disclosure rules for generated art | Medium |
| `public/textures/gen/rain_streaks.webp` | all but am-world | Same kind of source, recorded with a prompt summary | Low |
| `public/textures/pbr/pave_atlas_*` | all but am-world | ambientCG PavingStones110 and 114, CC0, recorded | None |
| `public/data/bake/gi_*.png` | all but am-world | Baked from the game's own scene by `giBake.ts`; **not in `CREDITS.md` or `SOURCES.md`**. Confirm the bake excluded the Google tiles (the exclusion list was not traced), since a bake lit by them would be a stored derivative | Low |
| `public/models/landmarks/mariamman.bin`, `public/textures/landmarks/*` | am-landmarks, am-realism | Sculpted and baked in code by `tools/landmarks/*`; no downloads or photo inputs in the tools. Recorded | None |
| `public/data/open/skyline_blocks.json` | am-world line | HDB (SODL) and OSM (ODbL) heights; the build script states no Google input. Recorded | None |
| `docs/realism/LANDMARK_REFS.md`, `FACADES.md`; `chinatownComplex.ts:10, 30`; `buddhaTooth.ts:23` (am-realism) | am-landmarks, am-realism, am-facades | References are Wikimedia Commons, mostly CC BY-SA 4.0, declared reference-only. The notes also record pixel measurements and "photo medians" for palettes taken from those photos. Measurements and colour values are not copies of the photos, but keep the wording honest and never sample texture from them | Low |
| New sign names: "OLD STREET BAK KUT TEH 老街肉骨茶" (recorded as invented, matches a real chain), "AH KUN SATAY 亚坤沙爹" (亚坤 is Ya Kun's Chinese name), "THE MAJESTIC", the People's Park Complex name with a drawn likeness of its emblem, 東亞 lettering on the Keong Saik wedge, a newspaper masthead close to a real title, "MERLION Spring Water" | am-world line: `shopfrontArt.ts:173, 178`; `plainBuildings.ts:841`; `peoplesParkComplex.ts:156, 540-542`; `keongSaikWedge.ts:404, 477`; `shopRooms/roomTex.ts:754`; `hawker/propMats.ts:164-181` | Rename the first two; check the rest. A drawn "FOOD SHOP LICENCE" certificate and "SCAN TO PAY" prop should not imitate SFA or PayNow marks | Medium |
| "Potato Head" replaced by an invented name | am-world line | Improvement | n/a |
| `SOURCES.md` on am-facades | am-facades | The paving section is duplicated (`:272` and `:308`) | n/a |

Merge note: am-shops2 has one commit that am-facades lacks, and am-world is 19 commits behind am-integrate.
Nothing on any branch removes the server endpoints, the building-line table, the traffic mix, the interiors'
provenance or the place ids.

## 8. Secrets

None found. Patterns for Google, cloud, source-host and chat tokens and private keys were searched on all eight
remote branches and through the full history of every branch: no match. The only secret-like file ever
committed is `.env.example`, which holds a placeholder. `.gitignore` and `.dockerignore` both exclude `.env`
files.

One design point, not a leak: `server/index.ts:81` hands `GOOGLE_MAPS_API_KEY` to every browser (the tiles
renderer needs it) and the same key is used server-side for Static Maps and Street View. Restrict it by HTTP
referrer and API, or retire it with the tiles.

## 9. Checklist to a clean state

Google content

- [ ] Delete `buildingLinesData.ts`; rebuild building lines from URA and LTA layers (item 1)
- [ ] Delete `UNIT_LOOKS` and its five readers; palettes from dated Commons references (item 2)
- [ ] Rebuild the shop roster without Places or Street View; drop `placeId`, `signMount`, `src: "sv"` (item 3)
- [ ] Remove `public/data/shopfronts.json` from the served tree (item 4)
- [ ] Decide tiles: remove (finish and merge `skyline.ts`) or comply (logo, attribution, no mesh edits) (item 5)
- [ ] Remove `/api/minimap`, `/api/streetview`, `/api/streetview/meta`, `/api/places`, `MiniMap.tsx` and the
      phone's Street View app (items 13 to 15)
- [ ] Re-derive the 36 plain-building looks and the traffic mix from open sources (items 16, 17)
- [ ] Work through the 141 Street View notes file by file: re-check against an open reference, then rewrite or
      generalise (item 18)
- [ ] Re-reference the six interiors from owner photos; delete the Places-photo provenance (item 8)
- [ ] `git grep -n -i -E 'street ?view|placeId|pano|google' -- src server public` returns only what is
      deliberately kept

Assets and records

- [ ] Source or replace `car.glb` and `car_lod.glb` (item 6)
- [ ] Delete the 13 unlisted generated textures, `sky_day.hdr`, `asphalt_sg_*`, `pois.json`,
      `singapore_osm.json` (items 19, 21)
- [ ] Record or replace `tree_bark.jpg`, `foliage_atlas.png`, `palm_frond.png`, `palm_trunk.jpg` (item 20)
- [ ] Re-identify the Poly Haven sets listed without ids; remove the "rebuilt after an overwrite" caveat from
      `CREDITS.md` once done
- [ ] Add Draco, the fonts and the remaining libraries to `CREDITS.md`; ship a notices file with the MIT text
      for Rocketbox (items 26, 27)
- [ ] Record `public/data/bake/*` and keep prompts and dates for every generated texture (section 7)
- [ ] Commit the first-batch open-data build script so the layers can be regenerated

Open data

- [ ] NParks: written permission for `trees.json`, or replace it (item 11)
- [ ] In-game Credits screen and an OpenStreetMap credit on the minimap (item 12)
- [ ] `licence` and `attribution` fields in `chinatown_real.json`; note that the OSM-derived files are offered
      under ODbL
- [ ] Keep `eating_establishments.json` out of the build until it is used, and never for names (item 25)
- [ ] Show the weather attribution string when live weather is on

Names and marks

- [ ] Invented names for every shop sign; no phone numbers, adverts or personal names on awnings (items 3, 22)
- [ ] Rename or license the six walk-in outlets and the real hawker stalls; remove the model persona for real
      businesses (items 8, 9)
- [ ] Invented taxi operator; remove store badges and vehicle maker marks; generic transit and payment marks
      (items 7, 24)
- [ ] Reword the two image prompts; restyle the HUD; rename the GTA and Vice components; fix `README.md` and
      `DEMO_SCRIPT.md` (item 10)
- [ ] Legal read of the 红乐 company name (item 23)
- [ ] Rename "Classic FM", "Milo", "OLD STREET BAK KUT TEH" and "AH KUN SATAY" (item 24, section 7)

Before launch

- [ ] Re-read the current Google Maps Platform, Map Tiles, ODbL and Singapore Open Data Licence terms against
      this list
- [ ] Decide whether the repository stays MIT (section 4)
- [ ] Restrict or retire the Maps key (item 28)
