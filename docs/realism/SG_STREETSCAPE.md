# Singapore streetscape audit: Chinatown at street level

This audit was triggered by owner feedback on the South Bridge Rd crossing by the Buddha Tooth Relic Temple (BTRT): *"this looks very european, not singapore. or even american."*

Each element below covers three things:
- **SG today:** what is really on South Bridge Rd, Sago St, Temple St, Trengganu St and Smith St.
- **Game (before):** what the game drew before this pass, and where in the code.
- **Fix:** what was changed, or what is still to do.

Rows are ranked by how strongly each element read as "not Singapore". All research was web-only and for study: no images were copied, and no Google Maps or Street View content was used.

Confidence labels:
- **[S]** backed by a public source linked in the row.
- **[K]** general knowledge, not checked against a source in this pass.
- **[?]** unverified.

A visual check against a recent site photo is still worth doing for the [K] and [?] rows.

## Ranked findings

| # | Element | SG today | Game (before) | Fix | Status |
|---|---|---|---|---|---|
| 1 | **Street lamps** | **South Bridge Rd:** an arterial lit by LTA's hot-dip galvanised single- or double-arm columns (8.5 / 10.2 / 12 m) with flat white LED lanterns [S]. **Side streets:** LTA lists a separate Chinatown "special pole" class (4.7 m and 7.6 m) for Smith, Sago, Trengganu and Temple St, Telok Ayer, Amoy, Club and Ann Siang. It has a *banner arm* and a *lantern arm* [S]. Nothing Victorian. | `ltaFurniture.ts` `heritageLampGeometry()` drew a grey post with a semicircular swan-neck arch, a scroll brace and a hanging hexagonal glass carriage lantern. South Bridge Rd (`SOB02`) was in `HERITAGE_ROADS`, so the whole spine had them. | `SOB02` now uses the standard galvanised 10 m column (`MAIN_ROADS`). The heritage model is now a plain charcoal 7.6 m column with two empty banner arms, a straight outreach arm with a knee brace, and a compact pendant LED head. The model is still instanced the same way (same draw calls). | **Done** |
| 2 | **Canvas awnings** | The upper floor projects over the five-foot way and is the shade [S: URA]. Sloped canvas awnings on facades are not typical of the Kreta Ayer core. Shops hang roll-down bamboo chick blinds or PVC sun blinds at the column line [K]. Restaurant awnings do exist on Club St, Ann Siang, Boon Tat St and Keong Saik [K]. | `shophouses.ts` queued a 1.5 m sloped fabric awning with a printed valance (`queueAwning`) for every unit with a fabric canopy colour or an awning-mounted sign. That included the red and black awnings on the South Bridge Rd row opposite BTRT (`shopfrontData.ts` units at about x -42..-58, z 47..72). | Inside the Kreta Ayer core (`inChinatownCore`), these become roll-down blinds hung between the columns, part-lowered by 0.7 to 1.6 m: split bamboo (tan) or PVC (green, blue or grey). Shop names move to the board over the doors. Units without a five-foot way get nothing. Metal canopies are untouched, and so are Club St and Keong Saik. All awnings and blinds are still one merged mesh (`buildAwningMesh`). | **Done** |
| 3 | **Exotic cars** | Kerbsides are Toyota Corolla Altis, Honda Vezel/Civic, Hyundai Avante, Alphard/Vellfire MPVs, Hiace vans, Isuzu/Fuso/Hino lorries, BYDs and taxis [K]. Taxi liveries: Comfort blue, CityCab yellow, Trans-Cab red, GrabCab dark green, Premier silver [S]. | Three drivable spots in `chinatownGps.ts` (`car-red-gt`, `car-black-boatquay`, `car-white-civic`) used the `car.glb` sports car. The red one was parked on Sago St by South Bridge Rd: the "red Ferrari". The yellow CityCab spot was built in Comfort blue. | The spots are now a red saloon, a black MPV and a white SUV, using the procedural fleet bodies (`carStyle`, built by `buildFleetCar`), so they handle as a saloon or van. The yellow taxi spot gets the `cdg_yellow` livery. Police-chase mission text updated. | **Done** |
| 4 | **Five-foot way on the row opposite BTRT** | Conserved shophouse rows on South Bridge Rd have a continuous covered five-foot way on square piers [K]. URA requires the walkway height and column design to be kept [S]. | `shophouses.ts` builds a five-foot way on every street-facing OSM edge. The owner's screenshot showed none on that row. Likely cause: the edge is not classed as a frontage (D = 0), or the row is drawn by another layer (`plainBuildings.ts` or photogrammetry). | Not yet verified in a render; see "What's left". | **Open** |
| 5 | **Road markings and crossings** | UK-derived [S]. **Signalised crossings:** two broken white lines or studs plus a stop line, no stripes [K]. **Zebras:** white bars, white zig-zags and Belisha beacons (black-and-white pole, amber globe) [S]. **Kerb lines:** single or double yellow, plus yellow zig-zags at bus stops and junctions [S]. **Painted text:** "LOOK" at senior- and school-zone zebras [S]. "LOOK RIGHT / LOOK LEFT" at crossings [K]. | `streetscape.ts` `crossing()` and `ltaRoadPaint.ts` (from LTA DataMall road-marking layers) draw stud lines, zig-zags, LOOK RIGHT, SLOW and Belisha beacons at zebras. This matches SG. The "plain wide crossing" in the screenshot is a correct signalised crossing. | No change needed. | **OK** |
| 6 | **Black-and-white kerbs** | LTA SDRE 14-3: black-and-white gloss enamel on the kerb faces at junctions, bus bays, curves and slip-road noses [S]. | Painted kerbs at junctions. | Correct. No change. | **OK** |
| 7 | **Kerb-corner paving** | Footpaths are grey or reddish concrete interlocking pavers. Pedestrian malls use patterned pavers [K/?]. | Herringbone pavers with red flecks; red-brick-looking corners. | Probably fine. Worth a check against a current photo of the BTRT corners. | **Check** |
| 8 | **Festive lantern canopy** | South Bridge Rd, New Bridge Rd, Eu Tong Sen St and Upper Cross St have a lit canopy of lanterns and themed sculptures only at **Chinese New Year** (2026: 30 Jan to 18 Mar) and **Mid-Autumn** (2025: 18 Sep to 20 Oct), lit 7 pm to midnight [S]. Not up all year. | Not built (the `swayingLanterns` list is empty). | Correct for most of the year. Possible future work: a seasonal canopy keyed to the in-game date. | **OK / later** |
| 9 | **Signal poles and heads** | Black three-aspect heads without yellow backplates. Pedestrian green-man heads with countdown timers and push buttons. Green Man+ at more than 1,000 crossings [S]. | `ltaFurniture.ts`: galvanised poles, black hooded heads, pedestrian heads at surveyed positions. | Matches. | **OK** |
| 10 | **Road signs and street-name plates** | UK-style signs in an LTA Transport-like font [S]. Street-name plates on posts, white text on green, bilingual in Chinatown [S weak / ?]. | `ltaSignFaces.ts`: faces by LTA sign code; bilingual plates (`STREET_CN`). | Plate colour still to be checked against a photo. | **Check** |
| 11 | **Pedestrian railings and guardrails** | Plain galvanised steel tube railings at junctions and bus stops. Not ornate cast iron [K]. | LTA-surveyed railings (`ltaFurniture.ts`) and green island railings (`streetFurniture.ts`). | Plausible. | **OK** |
| 12 | **Drains** | Roadside drains along the kerb are mostly covered by concrete slabs or steel gratings. URA signage rules refer to "the roadside drain" at the five-foot-way edge [S]. | Precast drain covers in `streetscape.ts`. | OK. | **OK** |
| 13 | **Bus stops and litter bins** | LTA shelters: grey steel structure, newer ones with green roofs [S]. NEA litter bins at bus stops and busy pavements [S]. | `busStop.ts`: LTA shelter. `streetFurniture.ts`: NEA green bins. | OK. | **OK** |
| 14 | **Trees and planters** | Few or no big roadside trees on South Bridge Rd between Sago St and Pagoda St; the shophouses sit close to the kerb [K/?]. Rain trees are an arterial feature. | NParks-surveyed trees (`surveyTrees.ts`) plus `greenery.ts` beds. | Survey-driven, so OK. | **OK** |
| 15 | **Overhead clutter** | Aircon compressors, bamboo laundry poles and exposed services are mostly at the rear lanes. URA keeps fixtures off the front facade [S]. Street-front clutter is signage, goods spilling into the five-foot way and stall umbrellas in the malls. | Five-foot-way goods and signage in `shophouses.ts`. | OK. | **OK** |

## What's left (ranked)

1. **Five-foot way on the South Bridge Rd row opposite BTRT (finding 4).** This needs a render from the crossing to see which layer draws that row, and why it has no arcade. A headless SwiftShader render takes about 7 minutes to load.
2. **Street-name plate colour and kerb-corner paving (findings 10 and 7).** Check against a current, licence-safe photo, such as Wikimedia Commons with a CC licence.
3. **Seasonal CNY and Mid-Autumn lantern canopy (finding 8)** over South Bridge Rd and New Bridge Rd, keyed to the game date, built as instanced lanterns on catenaries.
4. **Chinatown special-pole lantern head.** The LTA guide lists the pole class but no photo was checked, so the luminaire is a neutral pendant LED. Adjust it once a photo is checked.

## Sources

**LTA: street lighting and banner poles**
- Street-work submission guide, Mar 2025 (pole classes and the Chinatown special pole): https://www.lta.gov.sg/content/dam/ltagov/industry_innovations/industry_matters/development_construction_resources/Street_Work_Proposals/Guidelines/Submission_Guide_and_Technical_Requirements_Mar2025.pdf
- Street lighting design checklist (hot-dip galvanised, single or double arm): https://lta.gov.sg/content/dam/ltagov/industry_innovations/industry_matters/development_construction_resources/Street_Work_Proposals/forms_and_checklists/checklist_for_street_lighting_design_submission.pdf
- Street lamps in Singapore (sg101): https://www.sg101.gov.sg/resources/archives/street-lamps-in-singapore/

**LTA: road markings, kerbs, signals, bus shelters**
- SDRE 14-8, road markings: https://lta.gov.sg/content/dam/ltagov/upcoming_projects/SDRE/Revised/SDRE14-8_RMS_1-14-MAY_2019.pdf
- SDRE 14-3, kerb painting: https://lta.gov.sg/content/dam/ltagov/upcoming_projects/SDRE/Revised/SDRE14-3_KER_1-13-MAY_2019.pdf
- OneMotoring driving rules (zig-zags, kerb lines): https://onemotoring.lta.gov.sg/content/onemotoring/home/driving/road_safety_and_vehicle_rules/driving-rules.html
- Green Man+: https://lta.gov.sg/content/ltagov/en/getting_around/driving_in_singapore/intelligent_transport_systems/green_man.html
- Bus-stop shelters: https://www.lta.gov.sg/content/ltagov/en/who_we_are/statistics_and_publications/Connect/bus-stop-shelters.html

**MOT and news: crossings and road safety**
- MOT, tactile tiles at crossings: https://www.mot.gov.sg/news-resources/newsroom/accelerating-replacement-of-tactile-tiles-at-pedestrian-crossings--and-extending-project-to-hdb-and-residential-estates/
- OneShift, "LOOK" road markings: https://www.oneshift.com/articles/news/sg-new-road-markings-remind-pedestrians-to-look-out-for-vehicles/

**URA: conservation and signage**
- Understanding the shophouse: https://www.ura.gov.sg/conservation/conservation-resources/understanding-the-shophouse/
- Signs in conservation areas: https://www.ura.gov.sg/guidelines/conservation/signs-in-conservation-areas/
- Kreta Ayer conservation portal: https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/ktay/
- NLB BiblioAsia, five-foot way history: https://biblioasia.nlb.gov.sg/vol-15/issue-3/oct-dec-2019/give-me-shelter-stry/

**Festive light-ups**
- Chinatown CNY light-up: https://www.littledayout.com/chinatown-chinese-new-year-light-up-celebrations/
- The Star, CNY 2026 light-up: https://www.thestar.com.my/aseanplus/aseanplus-news/2026/01/31/chinatown-galloping-into-year-of-the-horse-with-cny-street-light-up
- Chinatown Mid-Autumn light-up: https://www.littledayout.com/chinatown-mid-autumn-festival-light-up/

**Chinatown Food Street**
- Time Out, Smith St glass canopy: https://www.timeout.com/singapore/restaurants/chinatown-food-street

**Taxis and vehicles**
- CDG taxi models: https://www.cdgtaxi.com.sg/taxi-models-grab-comfortdelgro-taxi/
- The Star, GrabCab Prius launch: https://www.thestar.com.my/aseanplus/aseanplus-news/2025/06/05/grabcab-to-launch-in-july-with-40-new-toyota-prius-taxis-for-a-start

**Bins and trees**
- NEA, litter bins: https://www.nea.gov.sg/media/readers-letters/index/there-are-more-than-10-000-trash-cans-across-the-island
- NParks Chinatown heritage-tree trail: https://heritagetrees.nparks.gov.sg/files/Explore%20Page/NPARKS_DIY_Trail_Chinatown_FA.pdf
