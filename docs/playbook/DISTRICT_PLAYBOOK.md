# District playbook: how Chinatown is built, so the next district can be built the same way

State as of 2026-12-09. Chinatown is the prototype district and is **not yet signed off**
(`docs/prototype/CHINATOWN_CHECKLIST.md`). This playbook records the method as it stands, including the parts
that are unfinished. Status words used throughout:

- **main**: in the code on `main`.
- **branch `am-x`**: built on that branch, not yet merged to `main`. Most of the accuracy work is in this state.
- **in progress**: being worked on; do not treat as settled.
- **unproven**: nobody has shown it works yet.

When a branch named here merges, update the status in place. Keep this file current-state: change the text,
don't append history.

Frame used for every coordinate in the project: `x` = metres **west** of the origin, `z` = metres north, `y` up.
The Chinatown origin is lat 1.28098, lng 103.84452 (South Bridge Rd / Maxwell Rd / Neil Rd junction). A new
district gets its own origin and window (section 3, step 0).

---

## 1. The quality bar

The owner's bar, in his words: "hyper-realistic", "super super accurate", "100 times more real looking",
nothing "toy", "gimmicky" or "orientalist". Working definition: **a Singaporean who knows the street would not
spot anything wrong from the pavement or from a car.**

Rules that follow from it:

1. **Accuracy comes from dated references.** Every visible claim (a colour, a sign, a paver, a height, a shop
   type) traces to a dated photograph, an official dataset with a fetch date, or a dated official or press
   page. Record the date, licence and author beside the thing it supports.
2. **The newest reference wins.** Buildings get repainted and shops change hands. A 2013 photo is evidence of
   2013 only. If the newest reference is more than about two years old, mark the item "to re-check".
3. **Nothing exaggerated.** Do not add what "feels" like the place. If it is only there during a festival, it
   is only in the game during that festival's dates.
4. **No stand-ins where the player gets close.** No painted or cut-out people, no painted rooms at arm's
   length, no coloured blocks for food or goods. A cheaper representation is allowed only at a distance where
   it cannot be told apart, and the distance is written down.
5. **Confidence is labelled.** H = seen directly in a dated photo or stated by a dated official source;
   M = consistent across sources but indirect; L = inference. L items are not built as fact; they go on the
   "to check" list.
6. **Performance is part of the bar.** Every feature fits the tier budgets (section 2) or it does not ship on
   that tier. Medium and high define the look; savings that change the picture belong on low only.
7. **Sources are commercial-safe and logged** (section 4).
8. **Humour and learning stay opt-in and local** (`docs/learning/DESIGN.md`): the world is the real place
   first; lessons hang off real things in it.

## 2. Budgets every step must fit

From `docs/perf/BUDGETS.md` (branch `am-smooth`; read that file for the measuring method).

| Tier | For | Memory (page + GPU) | Frame target | People drawn to |
|---|---|---|---|---|
| low | old laptops, integrated GPUs, phones | 1.2 GB or less | 30 fps (p95 33 ms or less) | 45 m |
| medium (default) | most laptops | 2.5 GB or less | 60 fps (p95 20 ms or less) | 65 m |
| high | desktop GPUs, Apple silicon Pro/Max | 4 GB or less | 60 fps | 110 m |

- **Samplers:** 12 or fewer texture samplers per material for content; 4 are kept for the engine; 16 is the
  hard WebGL2 limit. Over the limit the shader fails to compile and the mesh draws **nothing**, with no
  exception.
- **Texture cost:** an RGBA texture with mipmaps costs width x height x 5.3 bytes (2048 x 2048 = 21 MB).
  Prefer an existing atlas.
- **No page copy of what is on the GPU**; build data and parsed files are temporary (`gpuMemory.ts`, branch
  `am-smooth`, where the tier settings, the tier flags and the shader guard also live).
- **Draw calls:** world-spanning instanced meshes are split per ground cell (`instanceChunks.ts`) so they cull.
- **Honest status:** the game is **not yet inside these budgets**. Last measured on WebKit, medium: 7.05 GB
  (down from 10.8 GB). A new district must not be started on the assumption that the budgets are met.

## 3. The pipeline, in order

Each step lists: **Sources** (with licence), **Built by**, **Verify**, **Budget**, **Mistakes already made**.
Do the steps in this order: each one depends on the geometry and data of those before it.

### Step 0. Frame, window and reference set

- **Do:** pick the origin (a junction a player would recognise), the data window (Chinatown: x -560..420,
  z -540..670) and the play area (Chinatown: a 450 m disc). Collect the dated reference set before building:
  per street and per landmark, at least one dated photo from the last two years, logged with URL, date,
  licence, author and "used for" (format: `docs/realism/LANDMARK_REFS.md` on branch `am-landmarks`).
- **Built by:** `tools/opendata/lib/frame.py` (branch `am-data`), `gpsToLocalXZ` in `src/game/chinatownGps.ts`.
- **Verify:** convert one known building with both the Python and the TypeScript conversion and compare
  (Chinatown Complex: 170.4, 210.6 against 170.38, 210.56).
- **Mistakes:** none recorded. **Unproven:** the frame constants are Chinatown-specific and hard-coded in
  several modules; a second district needs them to become parameters (section 7).

### Step 1. Data layers

- **Sources:** data.gov.sg and LTA DataMall static files (Singapore Open Data Licence v1.0), OpenStreetMap
  (ODbL 1.0), GEDTM30 terrain (CC BY 4.0). The full list with dataset ids, fetch dates and attribution lines
  is `public/data/open/SOURCES.md`. What exists for Chinatown: trees with species; lamp posts, signals, signs,
  bollards, railings, guardrails, bus stops, taxi stands, MRT exits; kerb lines, lane, arrow and word
  markings, crossings, humps; footpaths, covered linkways, bridges; URA conserved buildings, conservation
  areas, monuments, Master Plan buildings, land use, height control, parking lots; HDB blocks with storeys;
  and (branch `am-data`) census mix, hawker centres with stall counts, eating-establishment licences,
  heritage sites, civic points, cycling paths, detector loops, climate normals, a terrain grid and Chinese
  street names.
- **Built by:** `tools/opendata/` (branch `am-data`): `dgs_download.sh`, `build_extra_layers.py`;
  `build_skyline_blocks.py` (branch `am-world`). Output: compact JSON in `public/data/open/`, already in the
  game frame, each file carrying `source`, `licence`, `attribution`, `fetched`.
- **Verify:** feature counts in SOURCES.md; spot-check five features per layer against a second source.
  Then run the **disagreement audit**: compare what the game draws with what the data says and rank the
  differences by how visible they are (model: `docs/realism/DATA_AUDIT.md` section 4 on `am-data`).
- **Budget:** layers are fetched at load; keep them clipped to the window and rounded to 0.1 m. No size
  budget has been set for the data payload (gap).
- **Mistakes:**
  - The first batch of layers was built by a script that was never committed, so it cannot be re-run for a
    new district as is.
  - The NParks tree layer comes from a public map service with no explicit licence; it is attributed and
    flagged for a terms check before a commercial release.
  - Searching the whole catalogue found useful layers that nobody had thought to ask for (detector loops,
    eating-establishment licences). Do the full catalogue search once per district, not a keyword pick.

### Step 2. Street network, kerbs, plots and ground

- **Sources:** OSM centrelines and footprints (`public/data/singapore_osm.json`, `chinatown_real.json`);
  LTA kerb lines, footpaths, lane, arrow and word markings, crossings; URA conserved-building unit outlines;
  GEDTM30 for relief.
- **Built by:** `kerbFit.ts` (re-centres and re-widens every OSM road to the surveyed kerbs),
  `ltaRoadPaint.ts`, `kerbIslands.ts`, `buildingLines.ts` + `buildingLinesData.ts` (moves shophouse fronts
  onto the real street line), `shopfrontUnitsData.ts` (URA unit rings), `src/game/terrain/` (branch
  `am-terrain`, in progress: heightfield and draping).
- **Verify:** overlay plots of fitted roads on kerb lines (`kerbFit.ts` runs in node for this); carriageway
  width of each street against the kerb data; a walk of every street for invisible walls and a drive of every
  street in both directions (the "first ten minutes", "enter any vehicle" and "never stuck" gates).
- **Budget:** ground and road are single shaders over shared ribbons; see step 7 for samplers.
- **Mistakes:**
  - OSM widths ran 2 to 3 m narrow on the main roads and OSM shophouse footprints sat up to 5.5 m off the
    real street front. Caught by comparing with surveyed kerbs. Lesson: never take widths or building lines
    from OSM alone.
  - `buildingLines.ts` took its street-front lines from Google's 3D tiles. That is a derivation the Google
    terms forbid for shipped data. **Open:** re-derive from LTA kerb and footpath lines and the URA outlines.
    A new district must do it that way from the start.
  - Invisible-wall clusters: 139 before a systematic sweep, 16 after. Colliders must come from the same
    corrected footprints as the drawn buildings, applied once before anything is built.
  - The world is flat on `main`. Real relief (Ann Siang Hill 5 to 11 m, Pearl's Hill about 38 m above the
    origin) is on `am-terrain` and unproven in play.
  - A wide multi-lane junction appeared where Keong Saik Rd is a narrow one-way street. Check carriageway
    widths against kerb data street by street.

### Step 3. Building shells by type

- **Sources:** footprints from OSM and URA; heights from OSM `height` / `building:levels` and HDB
  `max_floor_lvl` (about 2.8 m a storey + 3 m); conservation status from URA; appearance from dated photos.
- **Built by:**
  - conserved shophouses: `shophouses.ts`, `facadeKit.ts`, `shopfrontArt.ts` (main);
  - plain modern buildings: `plainBuildings.ts` (main);
  - HDB slabs, podiums and the far skyline: `skylineFixes.ts`, `skyline.ts`,
    `public/data/open/skyline_blocks.json` (branch `am-world`);
  - one-off complexes: `chinatownComplex.ts`, `peoplesParkComplex.ts` (branch `am-world`);
    `cornerFeatures.ts` (main).
  - Above about 16 m the live game currently shows Google Photorealistic 3D Tiles streamed at run time. That
    use is under licence review (DATA_AUDIT section 6). **The no-tiles skyline must stand on its own**, and a
    new district should be built and judged with tiles off.
- **Verify:** the height audit (every footprint with an OSM or HDB height; Chinatown: 1,190 footprints, mean
  absolute difference 1.3 m, with the errors concentrated in a few big complexes); a skyline shot from three
  named viewpoints against dated photos; each one-off building against its reference table.
- **Budget:** distant massing is plain geometry with a facade rhythm per type; no per-building textures.
- **Mistakes:**
  - Merged outlines: a podium and its towers drawn as one box (Chinatown Complex as a 9,450 m2 box at 56 m;
    People's Park Complex at 82 m throughout). Split podium and slab on their own outlines.
  - A 25-storey block drawn at 12.5 m, and whole estates missing (Pinnacle@Duxton, Tanjong Pagar Plaza),
    because they were outside the first extract. Caught by joining to HDB data.
  - A complex in its old colours: People's Park Complex was built in its earlier scheme and had to be redone
    to the red and white 2025 repaint once a dated photo was checked.
  - Chinatown Complex was a plain near-white block classed as a car park.

### Step 4. Shop types and names

- **Sources:** NEA eating-establishment licences by address (open, dated; a unit on a building with a food
  licence is an eatery); OSM POIs (ODbL); dated photos for the street's mix and sign text; reviews, listings
  and press for facts only (opening, closing, moving dates). Sign text is a fact, not an asset.
- **Built by:** `public/data/shopfronts.json` (1,354 units, 679 of them unnamed fillers),
  `shopfrontData.ts`, `shopfrontArt.ts`; street-aware filler mixes (branch `am-world`). Each changed record
  logs its evidence and date in an `r<n>` field.
- **Verify:** per street, the mix of front kinds against a dated photo of that street by day and after dark;
  every named business has a dated source no older than two years, or is marked "to re-check"; a history
  check (has it moved or closed?) for every named business the player can enter or order from.
- **Rules:** real sign names are kept as facts where the business is stable; where operators change often,
  use an invented name of the same type and say so in the record. Trading streets have no "shuttered"
  fillers in trading hours.
- **Mistakes:**
  - A kopitiam at the Keong Saik wedge building: Tong Ah Eating House left that building in July 2013 and
    trades at 35 Keong Saik Rd. Caught by checking the building's dated history. A second coffee shop still
    on OSM had closed in 2021 and was not added.
  - Existing shopfront names were bulk-checked against Google Places and Street View in an earlier pass. That
    is under review; a new district must not do it (section 4).
  - Two streets had almost no shop records and were filled with "souvenir or shuttered"; Smith St (a food
    street) was drawn all shuttered.
  - Shops were shuttered and streets empty at 19:00, when the real streets are at their busiest.

### Step 5. Interiors

- **Sources:** dated photos of the same kind of room in Singapore (logged like landmarks); the business's own
  public menu for dishes and prices; NEA stall counts for hawker centres.
- **Built by:** walk-in places in `src/interiors/` (main; six places); generated rooms by trade behind every
  shopfront in `src/game/shopRooms/` (branch `am-shops2`: kopitiam, dining room, counter shop, shelf shop;
  952 of 969 fronts had a real room at the last count); hawker dressing in `src/game/hawker/` (branches
  `am-props`, `am-shops2`); `maxwellHall.ts`, `maxwellStalls.ts` (main).
- **Verify:** stand at the spot a player stands (the ordering position) and compare with the reference;
  keep an inventory of every remaining fake (people or rooms that are painted or shader-only), ordered by how
  close a player gets; counts of stalls and seats against the official figure.
- **Budget:** rooms are built nearest first and released farthest first; four levels (full, main, flat, far
  card); people in rooms come from the same pool as the street, with a per-tier cap. Upper-floor windows stay
  shader rooms: nobody gets nearer than about 5 m.
- **Mistakes:**
  - Diners and shopkeepers were 2D cut-outs seen from 4 to 5 m at every ordering spot. Rule 4 came from this.
  - The first six interiors were studied from Google Places photos. Under review; re-check each against a
    non-Google reference.
  - Photos from another country's coffee shops turned up in the reference search and were marked "not
    Singapore, not used". Check where a reference was taken, not just what it shows.
  - Hawker stools and table tops were the wrong colours; the stall count was 80 against NEA's 103.

### Step 6. Street furniture and signage

- **Sources:** LTA layers for position and type (lamp posts with pole class, signs by sign code, signals,
  bollards, railings, bus stops); LTA published standards for dimensions; dated photos for the local variant
  (Chinatown has its own lamp-post class and bilingual plates).
- **Built by:** `ltaFurniture.ts`, `ltaSignFaces.ts`, `trafficSignals.ts`, `busStop.ts`,
  `streetFurniture.ts`, `src/game/props/` (main); `streetSigns.ts` (blade signs, round signs, A-frames, wall
  name plates, heritage plaques; branch `am-realism`).
- **Verify:** one close and one street-length shot per furniture type against a dated photo; text on every
  sign type read back from a screenshot; from the car, landmarks and signs readable about 3 s before the
  turn they mark.
- **Budget:** instanced per type and chunked per ground cell; sign faces share atlases (the sign atlases cost
  128 MB before they were cut down, so size them to what is seen).
- **Mistakes:**
  - The street read as "European or American": Victorian-style lamps, canvas awnings and exotic cars. The
    fix was an element-by-element audit ranked by how strongly each read as not Singapore
    (`docs/realism/SG_STREETSCAPE.md`).
  - Heritage streets had plain round columns; the correct carriage-lantern model existed in the code but was
    never called. Grep for unused builders before writing new ones.
  - No commercially licensed match for the road-sign typeface was found; a neutral sans is used and the
    substitution is noted in the code. Do not guess a font and present it as correct.
  - Test cameras ended up under canopies or facing blank walls, so sheets "proved" nothing. Every proof frame
    must show its subject.

### Step 7. Paving and materials

- **Sources:** CC0 scanned materials (ambientCG, Poly Haven) logged in `CREDITS.md` and SOURCES.md; dated
  photos decide which material goes on which street.
- **Built by:** `streetscape.ts` ground shader with two paver atlases (branch `am-realism`);
  `roadSurface.ts` with `tools/gen_road_maps.py` (main); `pbrTextures.ts`, `procTex.ts`.
- **Verify:** a per-street paving table checked against dated photos (Pagoda St grey concrete herringbone;
  Trengganu St terracotta herringbone with granite medallions; Smith St dark grey; Sago St unchecked); dry and
  wet shots; `window.__zbSamplers()` for the sampler count; shader errors empty.
- **Budget:** 12 samplers or fewer per material. Pack maps into atlases (normal xy + roughness in one).
- **Mistakes:**
  - Every pedestrian street was paved in red clay brick from 2012 photos; Pagoda St has been grey concrete
    pavers since at least 2019.
  - A paving shader went over the sampler limit, failed to compile silently, and the street drew blank white
    while every screenshot check "passed". Now: `shaderGuard.ts` reports each failure with the material's name,
    the browser gates fail on it, and screenshot tooling records shader errors (branch `am-smooth`).
  - Mip seams at tile edges: sample with `fract` + explicit gradients.

### Step 8. Landmarks

- **Sources:** a reference table per landmark: 8 to 20 dated photos with licence, author and "used for",
  primaries marked; official facts (dates of rebuilding and repainting).
- **Built by:** `sriMariamman.ts`, `masjidJamae.ts`, `landmarkSculpt.ts`, `tools/landmarks/` (statuary
  sculpted in code, with baked paint, relief and occlusion maps; branch `am-landmarks`); `buddhaTooth.ts`,
  `templeKit.ts`, `civicLandmarks.ts`, `landmarks.ts` (main).
- **Verify:** matched-camera comparison with the primary photo; proportions measured from the photo (gateway
  width and height, tower height) against the model; colours sampled in full sun; a night shot.
- **Budget:** statuary shares atlases; detail is zoned by distance.
- **Mistakes:**
  - The gopuram was a "pastel layer cake" with evenly spaced bulls along the wall; the real figures are
    saturated and vary in size, and the bulls sit in pairs at particular points.
  - The accuracy audit asked for a cream gateway storey from a 2013 photo; every photo from 2023 onward shows
    it slate grey. The newest reference wins, including against our own audit.
  - Masjid Jamae was mint green; it has been olive with white bands since the 2024 repaint.
  - The Buddha Tooth Relic Temple had solid dark red walls; photos show cream panels in a red frame.
  - No usable third-party 3D model existed for any of the three (searched 2026-12-08). Expect to model
    landmarks from scratch.

### Step 9. Vegetation

- **Sources:** NParks tree inventory (species and position per tree), heritage trees, park facilities; dated
  photos for size and for planters.
- **Built by:** `surveyTrees.ts` (every surveyed tree at its position), `foliage.ts`, `greenery.ts`
  (procedural planting only outside the survey window).
- **Verify:** species list per street against the data; tree size against dated photos.
- **Budget:** instanced, chunked per cell, leaf cards.
- **Mistakes:** trees looked larger and fuller than in 2019 and 2025 photos (scale check still open).

### Step 10. People, and crowds by time

- **Sources:** Microsoft Rocketbox bodies (MIT); Census 2020 by subzone for the resident mix, plus a visible
  layer the census does not count (tourists, office workers at weekday lunch, foreign workers on Sundays);
  dated photos for how busy each street is at each hour.
- **Built by:** `peopleHd.ts`, `peopleLook.ts` (main); `crowdCatalog.ts`, `tools/rocketbox-crowd.py`
  (branch `am-variety`: more bodies, per-person colours, an anti-repeat picker); `gameClock.ts`,
  `crowdTime.ts`, `farCrowd.ts` (branch `am-crowdtime`, **work in progress**: per-street density by hour,
  weekday and festival, with a cheap far crowd).
- **Verify:** a contact sheet of 40 people for repeats and mix; counts per street at 08:00, 12:30, 19:00 and
  23:00 on a weekday and a Saturday against the curve; no visible repeat within the repeat radius.
- **Budget:** full bodies to 45 / 65 / 110 m by tier; 2048 px maps only on the nearest few; far-crowd atlas
  about 12 / 33 / 45 MB by tier, one draw call.
- **Mistakes:**
  - The crowd was the same size at every hour, and only 16 bodies.
  - A bake-off of an alternative character pipeline lost to the existing faces on the owner's eye; the
    licence notes are kept in `docs/people/CHARACTER_SOURCES.md` so the search is not repeated.
  - A costume was rejected as a cliché (a qipao; replaced with a plain red dress). Dress people as people
    dress there now.
- **In progress:** the owner wants a further people upgrade (more realistic, more varied). Not settled.

### Step 11. Vehicles and traffic

- **Sources:** the local vehicle mix and taxi liveries from published statistics and dated photos; LTA bus
  stops, signals and parking lots for where things stand and stop.
- **Built by:** `vehicles.ts`, `parkedCars.ts`, `sedan.ts`, `lorry.ts`, `motorcycle.ts`, `policeCar.ts`,
  `src/game/bus/`, `transit.ts`, `trafficSignals.ts`, `src/game/drive/` (main); per-wheel dynamics,
  street damage and touch controls (branch `am-drive2`, with `scripts/drive-sim.ts`).
- **Verify:** the handling table per class from the headless sim (0-100, braking, cornering); the
  "never stuck" and "still driving after the crashes" gates; a lap in each direction.
- **Budget:** parked fleet instanced with one far mesh and detailed meshes only near the camera.
- **Mistakes:**
  - Sports cars parked in a street of Corollas and vans.
  - Every class handled like a supercar (a taxi doing 0-100 in 5.1 s); found by measuring, not by feel.
  - Cars got permanently stuck; the invariants that prevent it are listed with their tests in the drive
    notes and must be kept by any later physics change.
  - The current traffic mix cites a Street View survey: under review; replace with LTA vehicle statistics.

### Step 12. Lighting, weather and seasons

- **Sources:** computed sun position; live NEA weather through the server proxy and climate normals
  (branch `am-data`); festival dates and designs from dated official and press pages
  (`docs/accuracy/LANTERNS.md` on `am-accuracy`).
- **Built by:** `renderPipeline.ts`, `models.ts` sky (main); `worldAO.ts`, `giVolume.ts`,
  `contactShadows.ts`, `streetLanterns.ts` (branch `am-realism`); `env/sunPosition.ts`,
  `env/liveWeather.ts`, `server/weather.ts` (branches `am-data`, `am-world`).
- **Verify:** day, dusk, night and wet-night shots at fixed cameras; the night cast of each street against a
  dated night photo; sun times against an almanac; festival mode on and off by date.
- **Budget:** effects scale by tier; low has no SSAO or SMAA.
- **Mistakes:**
  - A canopy of about 1,000 red lanterns hung over Pagoda St all year and turned the street red at night.
    Dated photos from 2023 to 2026 show no lantern rows there even at Chinese New Year; the official
    light-up is on the main roads. Seasonal decor is now date-driven, with the ordinary-day look as default.
  - The sun was fixed at one afternoon; stars were drawn over a city sky.
- **In progress:** night look, light pooling from shopfronts, wet roads (checklist V1, V3).

### Step 13. Sound

- **Built by:** `ambientAudio.ts` (synthesised: traffic bed, hawker-centre chatter, temple bell; layers fade
  by distance and duck under speech); in-car radio from `tools/radio/` (public-domain or original
  arrangements only).
- **Verify:** tests run headless and muted; nothing is ever played through the machine's speakers.
- **Unproven:** there is no reference-matched soundscape yet (no recorded ambience, no variation by hour).
  This step has no accuracy method; one is needed before the next district.

### Step 14. Learning-content hooks

- **Sources:** Chinese street names (OSM `name:zh` as strong evidence, LTA station and bus-stop names as
  official, and the physical sign as the decider); heritage-site descriptions (open); menus and prices.
- **Built by:** `chinatownGps.ts` (`CN_STREET`), `public/data/open/street_names_zh.json`, `src/food`,
  `maxwellStalls.ts`, the lexicon and lesson system (`docs/learning/DESIGN.md`).
- **Do per district:** list what the place itself can teach (street and station names, bilingual plates and
  plaques, stall menus, shop types) and attach lessons to those real objects. Learning is opt-in and
  teach-first, and the system stays language-agnostic.
- **Verify:** `npm run validate:lexicon`, `npm run test:quiz-gate`, `scripts/course-audit.ts`; every taught
  place name checked against a photo of the physical sign.
- **Mistakes:** 16 Chinese street names in the game differed from OSM; these are taught words, so they matter
  more than a wrong height.

### Step 15. Gates

Run before anything is reported as done:

1. `npx tsc --noEmit -p .`, `npm run validate:lexicon`, `npm run test:quiz-gate`, `npm run build`.
2. Browser gates on the built server, headless and muted: open-world session, missions, enter every vehicle,
   first ten minutes, bus ride. Any page error or shader compile error fails the gate.
3. Performance: frame times and memory per tier with nothing else rendering on the machine, tier pinned
   (`?tier=`), low tier with CPU throttling, and one WebKit run.
4. Proof sheet: before and after from the same cameras (section 5).
5. Sources: every new dataset, texture, model and reference is in SOURCES.md and `CREDITS.md`.
6. Cost: test servers run with no maps key (the game has a no-tiles path); paid calls are capped per day and
   logged; anything expensive is flagged to the owner first.

**Gap:** the browser gates, the memory profiler and the screenshot tooling are not in the repo yet. They
must be committed (for example under `tools/gates/` and `tools/shots/`) before another team can run this
playbook.

## 4. Source rules

1. Shipped data and assets must be commercial-safe: public domain, CC0, CC BY, MIT-style, ODbL, or the
   Singapore Open Data Licence. **No non-commercial licences.** Share-alike sources (CC BY-SA) are reference
   only unless the owner accepts the share-alike terms for that asset.
2. **Nothing shipped is derived from Google Maps, Places, Street View or 3D Tiles content.** A review of
   what earlier passes derived from them is open (DATA_AUDIT section 6 on `am-data`): shopfront name checks,
   building lines, six interiors, the traffic mix, and how the live 3D tiles and minimap are used. Until it
   closes, treat those items as provisional.
3. Photos (Wikimedia Commons, the owner's own, press) are **reference only**: nothing is copied, traced or
   turned into a texture. If that ever changes for a file, its licence terms apply to the asset.
4. Facts (a shop's name, a colour, a closing date, a count) may be taken from any source that was lawfully
   read; log where and when.
5. Every source is logged with licence, attribution line and fetch date in `public/data/open/SOURCES.md` and
   credited in `CREDITS.md` in the same change that adds it.

### What each kind of source may be used for (surveyed 2026-12-09)

Levels: **A** look-only reference; **B** take facts and measurements; **C** ship assets derived from it.

| Source | Licence | Level | Notes |
|---|---|---|---|
| The owner's own dated photos and video | ours | A, B, C | The only street-level source with no restrictions. Shop-sign artwork, logos and murals in a frame still cannot ship as textures |
| Wikimedia Commons | per file: CC BY, CC BY-SA, CC0, PD | A, B; C per file | The main dated reference. Singapore's freedom of panorama covers buildings, not murals, signs or logos |
| Mapillary | CC BY-SA images plus the platform's terms | A, B | API needs a registered token; no scraping. **Recommended, not yet tried**; coverage unconfirmed |
| KartaView | CC BY-SA 4.0 | A, B | Thin near Chinatown, roads only |
| Flickr (CC filter) | per photo; nothing NC | A, B; C per photo | By hand |
| Videos on video platforms (dashcam, walking tours) | all rights reserved plus platform terms | A; facts noted by a person | No downloading, frame extraction, reconstruction or model input without the creator's written permission |
| data.gov.sg, LTA DataMall | Singapore Open Data Licence v1.0 | C | Not yet used: SLA cadastral parcels (plot widths), ACRA business records by unit (shop types, categories only), LTA vehicle statistics |
| URA guidelines, LTA standard details | agency site terms: no reproduction | A; facts and dimensions | Model from the description; never trace the drawings |
| NHB Roots, National Archives, NLB picture collections | all rights reserved | A | Facts with a citation |
| OpenStreetMap | ODbL | C | Cross-check widths, building lines and stale POIs |
| Overture Maps | ODbL / CDLA Permissive per theme | C | Filter out rows sourced from Google Open Buildings |
| GEDTM30 | CC BY 4.0 | C | Best open terrain; 30 m |
| ambientCG, Poly Haven | CC0 | C | |
| Apple Look Around, Bing Streetside, Google anything | proprietary; extraction forbidden | none | |
| SLA LiDAR and 3D, OneMap stored data | licensed | none | |
| Anything NC (FABDEM, some scans and models) | non-commercial | none | |

Known gap: the per-tree layer comes from a public map service that publishes no licence. Resolve with NParks
before a commercial release.

## 5. Proof discipline

- **Before and after come from frozen builds**, each served on its own port, and the capture script checks a
  build marker before it shoots. A "before" shot was once taken from the wrong build because another server
  had taken over the port; the comparison was meaningless.
- Pin the tier and the clock (`?tier=`, `?clock=`, `?day=`, `?date=`, `?season=`, `?weather=`).
- Same camera, same field of view, HUD hidden. Keep a named camera table per district.
- Measure speed and memory only when nothing else is rendering.
- A screenshot that looks right is not proof that the shader compiled: check the recorded shader errors.
- State what was not checked.

## 6. Per-district checklist

Copy this list into `docs/prototype/<DISTRICT>_CHECKLIST.md`.

Setup
- [ ] Origin, window and play area chosen; frame conversion checked both ways
- [ ] Full catalogue search of open data done; layers built by a committed script; SOURCES.md written
- [ ] Reference set: per street and per landmark, a dated photo from the last two years; table committed
- [ ] Disagreement audit written and ranked (data against a first rough build)

Ground and shells
- [ ] Roads fitted to surveyed kerbs; widths checked per street
- [ ] Building lines from open survey data (not from OSM alone, never from Google)
- [ ] Heights audited; podiums and towers split; missing blocks added; skyline judged with tiles off
- [ ] Every street walked (no invisible walls) and driven both ways (never stuck)
- [ ] Relief applied where the district has it

Streets
- [ ] Shop mix per street from dated evidence; no named business without a dated source; history check done
- [ ] Rooms behind every front a player can approach; inventory of remaining fakes
- [ ] Furniture at surveyed positions; local variants (lamp class, plates, kerb paint) from dated photos
- [ ] Per-street paving table checked; dry and wet
- [ ] Landmarks: reference table, matched-camera comparison, newest photo wins
- [ ] Trees by species at surveyed positions; size checked

Life
- [ ] Crowd mix calibrated; density curve per street by hour and weekday; no repeats nearby
- [ ] Vehicle mix from statistics; parked vehicles where parking exists; bus routes checked
- [ ] Day, dusk, night, wet; seasonal decor date-driven, ordinary day as default
- [ ] Sound (method still to be defined)
- [ ] Learning hooks listed and attached; taught names checked against physical signs

Gates
- [ ] All section 3 step 15 gates pass on low, medium and high
- [ ] Memory and frame budgets met per tier, including one WebKit run
- [ ] Before and after sheet from frozen builds
- [ ] Owner has seen it live and signed the row off

## 7. Spec templates

### Building type

```
Type name:
Where it occurs (streets, count):
References (URL, date, licence, author, used for); primary marked:
Footprint source:                Height source:              Storey height:
Ground floor: (five-foot way? column type and spacing, floor finish, shopfront kinds allowed)
Upper floors: (window type and rhythm, shutters, ornament level, balcony)
Roof: (form, tile, parapet, gable)
Colours: (body, trim, shutters; sampled from which photo, in what light)
Weathering: (staining, patching, services on the facade or only at the rear)
Night: (which windows light, signage, spill)
Variation rules: (what may vary per unit, what must not)
Detail levels and the distance of each:
Generator / module:
Budget: (triangles per unit near and far, textures used, samplers)
Verify: (matched-camera photo, measurements taken)
Confidence (H/M/L) per line above; open questions:
```

### Shop type

```
Front kind (e.g. kopitiam, medical hall, souvenir, bak kwa, goldsmith):
Where it occurs (streets, count); evidence and date:
Open or glazed front; shutter type; trading hours (weekday, weekend, festival days):
Signage: (fascia, vertical blade, lightbox, A-frame; languages; typical wording)
Spill onto the five-foot way or street: (racks, tables, crates)
Room: depth and width range; floor, wall and ceiling finishes; lighting
Fittings: (counter, shelving, fridges, altar shelf, fans)
Goods or dishes: (what is on show; packaging; price boards)
People: (staff count, dress, where they stand; customers by hour)
Sound and smell cues (steam, wok, radio):
Learning hooks: (words and phrases this shop can teach; what the player can do here)
References (URL, date, licence, author, used for):
Generator / module; detail levels and distances; people cap per tier:
Verify: (shot from the ordering position against the reference)
Names: real (stable business, dated source) or invented (say why)
```

## 8. Mistakes register

| Mistake | How it was caught | Rule now |
|---|---|---|
| Festival lantern canopy shown all year | Dated photos by year and season | Seasonal decor is date-driven; ordinary day is the default |
| Buildings in old colours (People's Park Complex, Masjid Jamae, temple gateway) | A newer dated photo | Newest reference wins; date every reference |
| Kopitiam placed in a building its operator left in 2013 | Dated history of the building | History check for every named business |
| Shader over the sampler limit drew nothing, and checks passed | A blank street in a later shot | 12-sampler budget; shader guard; gates fail on shader errors |
| "Before" shot taken from the wrong build | Port owner check | Frozen builds, own ports, build marker checked before shooting |
| Podium and towers as one box; missing estates | Join to HDB and OSM heights | Height audit per district |
| OSM road widths and building lines off by metres | Surveyed kerb lines | Fit to survey data |
| Red clay paving everywhere | Dated photos per street | Per-street paving table |
| Shops shuttered and streets empty in the evening | Dated night photos | Trading hours and crowd curve per street |
| Cut-out people and painted rooms at arm's length | Owner's screenshot | No stand-ins where the player gets close |
| European lamps, awnings, exotic cars | Owner's screenshot; element audit | Local variants from dated photos |
| Correct model existed but was never called | Code read during the audit | Grep for unused builders first |
| Every vehicle class handled like a supercar | Headless measurement | Measure handling against real figures |
| Proof frames under canopies or at blank walls | Review of the sheets | Every frame shows its subject |
| Data and checks derived from Google content | Licence audit | Section 4, rule 2 |
| Taught street names differing from the signs | Comparison with OSM `name:zh` | Physical sign decides; check before teaching |
| Reference photos from another country | Reading the file's location | Check where a reference was taken |
| Ingestion script not committed | Trying to re-run it | Tooling is committed with the data it builds |
| Detail added to the wrong shape (bus as a box with better wheels) | Real photos beside the render | Photos first: pick the real model, measure proportions from several angles, build the body, then add detail |
| Agents modelling from memory because they could not reach photos | Their own sheets said so | A vetted, dated, licensed reference set per object exists before modelling starts (section 10) |
| A photo of an older vehicle overwrote something already correct (bus seats) | Owner | A reference is evidence, not an order: if it disagrees with something the owner accepted, ask; record his decisions in the standards table |
| Street-name sign with a half-round end and a generic font | Owner's photos | Measure radii, proportions and lettering from a straight-on photo; compare candidate typefaces in a strip before choosing |
| Proof sheets photographed with no sun shadows (shot tool skipped the engine's shadow follow) | Lighting agent, comparing with the game | Capture tools must go through the engine's own per-frame update; check one sheet frame against live play each round |
| Sun at mid-afternoon left a north-south street in shade all day | Tones measured in dated midday photos | Light levels, sun time and sun-to-sky ratio come from measured tones in dated photos of that street |
| Light bake treated shader-coloured ground as white | Shadows over-filled | Every material tells the bake its real albedo |
| Rooms of plain-building shop bays built on the pavement | A stray room in a street shot | One convention for an opening's end order (left to right from the street) shared by every building type, with a bounds check that rooms lie inside their footprint |
| Two branches each correct alone froze the game together (knockable clutter rewrote arrays the memory pass had freed) | Trap that names the object | Merge early and often; test builds trap attribute changes after upload; gates keep every browser error with gate and build |
| Trays long-way-on and drinks overhanging a table | Owner's screenshot | Placement is a function with a check: every footprint inside its surface, no overlaps, for every table shape |
| Drivers posed under their vehicles; one suited driver in every cab | Before/after sheets | One shared driving position per vehicle class; attire by job |
| Crowd patch written against an old base crashed and added nobody | Gates and a head count | Rebase before building; state a numeric target (people per street per hour) and measure it |
| Coverage first, depth later (every shop type lit flat) | Owner | Depth first: one object or scene to the bar beside photos, then the next |
| Too many agents at once froze the owner's laptop | Owner | Two local agents, one browser job each; no-GPU work goes to the cloud |

## 9. Still unproven

- **Budgets:** no tier is inside its memory budget yet; phones are untested.
- **A second district:** the frame, window, street lists and many camera and zone tables are
  Chinatown-specific constants. Nothing has been built anywhere else. Loading and unloading districts
  (streaming) does not exist.
- **Integration:** most of the work described here is on separate branches (`am-realism`, `am-world`,
  `am-landmarks`, `am-shops2`, `am-props`, `am-variety`, `am-crowdtime`, `am-drive2`, `am-smooth`,
  `am-data`, `am-terrain`, `am-accuracy`) and has not been merged together and measured as one build.
- **Google review:** the items in section 4, rule 2 are open, including whether the live 3D tiles can stay.
- **Terrain:** real relief is unmerged and unplayed; the open 30 m grid smooths out steps and retaining walls.
- **Crowd by time:** work in progress; the curves are from photos and general knowledge, not counts.
- **Sound:** no accuracy method.
- **Unchecked places in Chinatown itself:** Sago St (paving, shops, overhead), Ann Siang, Club St, Amoy St,
  Telok Ayer, Neil Rd, Duxton; the Chinatown Complex hawker floor; bus routes; several M-confidence colours.
- **Field verification:** no item has been checked on site. The owner's own dated photos are the cheapest
  way to close M and L items and are the only source with no licence questions.
- **WebGPU high tier:** evaluated, not adopted (`docs/tech/WEBGPU.md` on `am-webgpu`).
- **Tooling in the repo:** gates, profilers, screenshot and first-batch ingestion scripts are not committed.
- **People upgrade:** requested, not settled.
- **Open street-level imagery as a systematic reference** (section 4 table): recommended, not yet tried.

## 10. Building the next district in few passes

Chinatown took many passes because the bar, the references and the checks were discovered along the way.
A new district starts with all three in hand. The aim is one build pass and one correction pass per element,
not open-ended iteration. Status: **in progress** (the standards table is being filled as each Chinatown
element reaches the bar; nothing here is proven on a second district).

### The order that avoids rework

1. **References before modelling.** For every element type in the district, collect a dated, licensed,
   look-only photo set first (straight-on, three-quarter, close-up, night where it matters), prune it by eye,
   and record title, date, licence and author. Note the gaps and ask the owner for phone photos or a
   walk-through to close them. No element is modelled from memory.
2. **Reuse the standard, change only what the place changes.** Each element that has reached the bar in
   Chinatown is a parametric builder plus a spec (table below). A new district instantiates it with local
   data (names, counts, colours, positions). A new builder is written only for an element Chinatown does
   not have, and it goes through the single-object workshop before it enters a street.
3. **Single object, then street, then district.** Build and judge one object alone beside its photo
   (workshop sheet: before, after, reference crop, close-up under raking light, three levels of detail,
   numbers, and an honest "still differs" list). Only then place it. Judge one street beside its dated
   photo at the photo's time of day. Only then the district.
4. **Light from measurement.** Sun time, sun-to-sky ratio, exposure and ground tone come from tones measured
   in dated photos of that street; the bake knows each material's real albedo.
5. **Checks that make mistakes impossible to ship, not reviews that find them later.** Placement checks
   (footprints inside surfaces, rooms inside buildings, signs on posts), shader and sampler guards, the
   attribute trap, a people-per-street count against its target, memory against the tier budget, names
   check. Each is a gate.
6. **One owner per element.** Every element type has a named owner in the backlog. "Nobody owned it" is how
   vehicles and the hawker table stayed below the bar.
7. **Merge continuously onto one combined build** and run the gates there; branches that live apart for
   days collide.

### What "at the bar" means for one element

A frame of it at arm's length could pass for a photograph: correct proportions measured from photos; real
geometry for everything a person would notice (fixings, seams, rims, labels); authored surface wear that is
subtle and plausible; legible, correct text in the right typeface; lit by the scene; three levels of detail
inside the budgets; and a sheet that shows it beside the reference with nothing important left in "still
differs".

### Standards table (fill in as each element is accepted)

| Element | Standard (measured facts and decisions) | Builder / spec | Reference set | Status |
|---|---|---|---|---|
| Street-name sign | Two same-size green plates, English over Chinese, gap 0.15 h; plate about 4.5:1; post end square; free-end corner radius 0.30 h with a straight edge between; thin white border following the corners; condensed humanist sans, medium, tracking 0.10 to 0.15 em, cap height about 0.5 h; box bracket to the post | branch `am-signs` | owner's photos (look-only) | built as a single object; owner review pending; not in the game |
| Heritage lamp post | Swan-neck twin arms, glazed lanterns with a visible lamp, dark olive-grey paint, stencilled number | branch `am-objects` | Pagoda St 2025 | single object; base unverified |
| Double-decker bus | Alexander Dennis Enviro500 MMC proportions, lush-green livery with dark diagonal sweep; captain in uniform shirt, both hands on a low near-flat wheel; **seats: pale blue patterned with red priority seats (owner's decision)** | branch `am-vehicles` | set2/bus_dd_enviro500 | first body pass; seats to be restored |
| Single-decker bus | Mercedes-Benz Citaro proportions; **seats pale blue patterned with red priority seats, same as the double-decker (owner's decision)** | branch `am-vehicles` | set2/bus_sd_citaro | first body pass |
| Taxi | Toyota Prius shape; operator livery kept as is; driver in everyday clothes | branch `am-vehicles` | set2/taxi_* | headlamps only; body pending |
| Street kiosk | Dense stock as real items (hundreds of hanging cards and boxes), invented shop names, lit inside | branch `am-objects` | Pagoda St 2025; souvenir shops 2026 | single object; soft goods and lighting missing |
| Hawker table setting | Trays landscape, wholly on the table; drinks never over the rim; food as geometry; no two tables alike | branch `am-table` | Maxwell hall photos | in progress |
| Midday street light | True local midday sun; sun-to-sky about 5:1; sunlit paving 0.4 to 0.5 linear; shade properly dark; shadows the full length of the street | branch `am-realism` | Pagoda St 2025-02-24 | committed on the branch; not in the combined build |
| Carved timber signboard | **Accepted by the owner 2026-12-09 ("beautiful. Very, very well done").** Real carved board with gilded brush characters read right to left, iron hooks, lamp above; judged under raking light at close range. This is the bar for every shop sign | branch `am-shopsigns` (sign system, bundled typefaces) | refs set4 (32 Chinatown sign photos) | single object accepted; not in the game |
| Shop names | Small local and heritage signs keep real names; global giants get invented names; featured walk-in places get a close-sounding invented name | `tools/names`, `docs/licensing/NAMES.md` | n/a | merged into the combined build |

Add a row when the owner accepts an element, with the numbers that made it right. A row is the contract for
the next district: build to it in one pass, then check the sheet against it.

### Owner decisions that override references

- Bus seats: pale blue patterned, red priority seats, on BOTH double-deckers and single-deckers (owner 2026-12-09: "those are the newer seats that are in the newer, more sleek buses"). The blue/mauve/red scheme is the older fleet and is not used.
- People's Park Complex is red and white.
- Taxi and bus liveries stay real; the story company keeps its name.
- Seasonal decor only in season.
- Hyper-realism is the minimum (owner, 2026-12-09): "Don't downplay the hyper, and don't downplay the realistic." An element is done only when its render and a dated photo at the same framing cannot be told apart. Close-range items (food, drinks, cutlery, hands, faces) each get a hero run.
- Mistaken for real (owner, 2026-12-09): someone shown the game should "almost mix it up with an actual photo... an actual video of the place or an actual Google Street View of the place, but actually it's all code." That is the minimum. The test is the whole frame, not one object: a stranger shown a game frame beside real Street View, video or photo of the same spot cannot tell which is real. Camera character counts (lens, exposure, white balance, grain, motion blur in video).
- Target is 10/10 (owner, 2026-12-09, on the audit's 2.5 mean): "it's not even 5 that we should be aiming for. We should be aiming for 10." On the ledger scale, 10 = a viewer cannot tell game from photo. No row is done below 10. Intermediate scores are progress markers only, never a finish line; briefs and sheets state the gap to 10.
- Ambition (2026-12-09): the latest GTA is the floor, not the target; aim 100x past it everywhere. The default build method for anything often seen is one hero asset per run, built to photograph level beside dated photos, with a written method so the rest follow in few passes.
- Litter bin: the real Singapore public bin is a round drum; the square hooded bin was a guess and is replaced.
- No regressions, no stand-ins on screen (owner, 2026-12-09, on the Maxwell interface shots: "look at the chickens... round balls. Look at the fridge. I thought we had fixed all of that before." and "Even the trays look off. I thought we fixed all the trays."). Once a better version of an object exists, every code path that draws that object uses it: placed, carried, stacked, every level of detail, before and after warm-up. A crude stand-in is never visible, even for a moment while the detailed version builds: better nothing than balls. Each fix carries a gate that fails if the old version shows anywhere. Every sheet and screenshot is taken from a build that includes the latest accepted work. A shot from an older base is labelled as such, so a fix never looks lost.
- No capture; code-built, but far more ambitious (owner, 2026-12-09): "the issue is not about capturing. It's about the way that you're doing the code... You have enough images... roughly the right measurements... You just need to make it look realistic... figure out how to make it absolutely visually stunning." No photogrammetry or splats of the real place. Use world knowledge, the reference photos and online images (look-only), and production-grade rendering technique: path-traced baked lighting, modern renderer (WebGPU/TSL with WebGL fallback), scanned CC0 materials, temporal anti-aliasing and a physically based camera, with assets built by code in a proper modelling toolchain.
- Blender is fine (owner, 2026-12-09): "Yeah, let's keep at Blender. Blender is fine." Build assets with Blender driven by scripts committed to the repo (bpy, geometry nodes, Cycles bakes); no hand-sculpted or bought assets, so "all code, no hand-made assets" stays true. No need to port to a pure-JavaScript pipeline.
- A dramatic improvement, judged on the whole frame (owner, 2026-12-09 evening): "we need a dramatic, and I don't use that word lightly, we need a dramatic increase and improvement in output." Hours of isolated object rounds at 2-4/10 are not acceptable. Work is judged by the whole game frame beside a dated photo, in the combined build, with every accepted feature on by default. One view at a time is driven to 7/10 or more (Pagoda St midday first), fixing whatever is worst in the frame regardless of area, before the next view.
- Verify with a fresh judge, build a helper library (owner pointer, 2026-12-09: "Building New York City with Agents", arXiv 2612.07444, CC BY 4.0 paper; no code released). Each round renders the wide view and close-ups at the reference photo's exact pose, lists local defects as game-crop beside photo-crop, and has a fresh, stateless judge (no history) re-check each defect and score the whole frame; builders never score their own work. Recurring construction becomes tested, parameterised helpers (aircon units, downpipes, pintu pagar, jalousie shutters, hanging signboards, five-foot-way clutter, lantern strings, scaffold netting, weather stains) reused across every street.

### Owner correction, 2026-12-10
The owner will not download, log in or install anything, or take photos. Find routes that need nothing from him, such as no-login mirrors with per-asset licence metadata. Engines that need his account are out unless he offers.

### Owner correction, 2026-12-10 (2)
"Our limiting factor is the level of detail that you are producing." Reference photos are plentiful online. Measure detail density instead: count the distinct elements per region in the photo and in the game, and close the gap to at least 80% as real geometry. Make one large pass per frame rather than one item per judge round.

### Owner correction, 2026-12-10 (3)
Never mangle Chinese characters. Every CJK character renders as real font text, crisp at its viewing distance, with no jitter or roughening of the glyph. Anything that is not a real word is drawn as a clean icon, never a fake character. gate:cjk checks this with OCR or SSIM against a clean render.
