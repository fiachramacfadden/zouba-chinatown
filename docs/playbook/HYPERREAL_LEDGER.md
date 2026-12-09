# Hyper-real ledger

The owner's bar, verbatim: "the minimum is hyper-realism. Everything needs to look hyper-realistic. Don't
downplay the hyper, and don't downplay the realistic." "This should apply across the board for everything
we do." "The very minimum bar is the latest Grand Theft Auto... 100x more ambitious."

This ledger makes that bar measurable for every element class a player sees. One row per class: how far it
is from a photograph today, who is working on it, what is worst about it, and which reference photos to judge
it against. It is regenerated from `docs/playbook/shots/audit/audit.json` by `python3 tools/audit/ledger.py`;
edit the JSON, not the table.

**Audit date:** 2026-12-09, on `am-hyperaudit` = `am-integrate3` + `am-integrate4` (the hero branches
`am-herocar`, `am-heroperson`, `am-heroshophouse`, `am-herotemple`, `am-herotrees`, `am-maxwell`, `am-yakun`,
`am-shopsigns`, `am-objects`, `am-vehicles`, `am-realism` are **not** merged into this build; their work is
not scored here, only listed as ownership). **46 classes, mean score 2.5 / 10, 18 unowned.**
Nothing in the game reaches 5.

## How it was scored

- **Score 0-10** answers one question: put the game frame beside the photograph at the same framing; can a
  viewer tell which is which? 10 = cannot. 5 = must look for a few seconds. 3 = obvious at a glance but the
  thing is recognisable. 1 = a placeholder. 0 = absent. Scores were set harshly on purpose: a generous score
  hides work. A score is the worst of the frames that class appears in, not the best.
- **Captures:** `tools/audit/capture.mjs` with `tools/audit/views.audit*.json`, headless Chromium on
  SwiftShader (no GPU in this environment), tier `high`, 1280x800, no Google 3D tiles (fallback skyline).
  Eye height 1.7 m at street level, plus the closest the camera gets (five-foot ways, interiors, people at
  conversation distance, the chase camera on the player). SwiftShader matches GPU output for shading but
  is slow; nothing here depends on frame rate.
- **References:** the look-only photo sets on `refs-lookonly` (set2-set7, bus_*, taxi, police_car,
  lamp_post, traffic_light, owner). Photos are never committed; crops sit inside the sheets only.
- **Priority** = screen time (1-5) x closeness or screen share (1-5) x gap (10 - score). It ranks what a
  player notices most, longest, closest, and worst.
- **Owner** is the branch now in flight on that class. A class owned by a branch whose hero covers only one
  instance (for example `am-heroshophouse` building 71 Pagoda St) is still listed under it: the branch's
  method is meant to roll out to the rest. **UNOWNED** means nobody is on it.

## Sheets

One per class group under `docs/playbook/shots/audit/` (game left, photo middle, score and gaps right):
`sky_light`, `ground`, `facades`, `signs_decor`, `landmarks`, `green`, `furniture`, `vehicles`, `people`,
`food_interiors`, `distance_ui`, plus `seasonal` (CNY and wet test at night).

## Ranked ledger (highest priority first)

| # | Class | Score | Priority (time x close x gap) | Owner | Top three gaps (worst first) | Reference set | Sheet |
|---|---|---|---|---|---|---|---|
| 1 | Pagoda St market stalls and kiosks | **1**/10 | 225 (5x5x9) | am-objects | 1. White box shelves holding coloured cubes; the real stalls are dense with hundreds of magnets, bags, T-shirts, fans<br>2. Uniform repeated unit; no awnings, no tarps, no stall-holders, no hanging goods<br>3. No cardboard boxes, trolleys, stools behind the counter | lamp_post/lamp_post_2.jpg | [signs_decor](shots/audit/signs_decor.jpg) |
| 2 | Ground-floor shop fronts and see-in rooms | **2**/10 | 200 (5x5x8) | am-shopfronts (brief: [shopfronts](hero_briefs/shop_fronts.md)) | 1. Most units are closed flat grey shutters at midday; real Chinatown units are open, lit, and spill goods onto the five-foot way<br>2. Open units show box rooms with a few flat products; no depth, clutter or people working<br>3. Glazing has no reflection, dirt or posters; door frames and roller-shutter boxes missing | set7/street/Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4504.jpg<br>still missing: straight-on photos of 10 shop fronts (open and closed) on Pagoda, Temple, Trengganu St; a roller shutter close up. Hero unit built behind ?heroShopfront=1 (default off, so this score stands): sheets in shots/shopfronts/, method in shopfronts/METHOD.md | [signs_decor](shots/audit/signs_decor.jpg) |
| 3 | Five-foot ways | **3**/10 | 175 (5x5x7) | am-heroshophouse | 1. Too empty: real five-foot ways are packed with racks, shoe stands, crates, chairs, motorbikes, signs and shop spill<br>2. Floor tiles clean and flat; no wear path, no uneven steps between units, no ramps or level changes<br>3. Ceiling soffits plain white; no fans, conduit, lights, alarm boxes, CCTV | set7/street/Five_foot_way_in_Chinatown,_Singapore_-_20121017.jpg<br>still missing: five-foot ways on Pagoda and Temple St in 2025, by day and night | [ground](shots/audit/ground.jpg) |
| 4 | Player character | **3**/10 | 175 (5x5x7) | am-heroperson | 1. Plain tee and jeans with no fabric detail; reads as a game avatar<br>2. Skin, hair and shoes low-detail at 3.7 m chase distance<br>3. Animations stiff at idle | missing: owner choice of the player look; reference photos of the chosen outfit | [people](shots/audit/people.jpg) |
| 5 | Pedestrian street paving (Pagoda, Smith, Trengganu) | **3**/10 | 140 (5x4x7) | am-heroground | 1. Herringbone pavers spotless and too regular; no gum spots, stains, sunken pavers, sand in joints<br>2. Grey Pagoda paving reads blue-lilac; photo is warm grey with darker wheel tracks of delivery trolleys<br>3. Smith and Trengganu red brick far too saturated and uniform | lamp_post/lamp_post_2.jpg | [ground](shots/audit/ground.jpg) |
| 6 | Shop signs | **3**/10 | 140 (5x4x7) | am-shopsigns | 1. Signs are flat printed boards, all the same depth, crisp and clean; real signs are layered (lightbox, acrylic letters, carved timber)<br>2. No fixings, brackets, cables or stains below<br>3. Fonts too uniform; too few signs per unit compared with photos (3-6 per shop) | set4/shop_signs/shop_signs_05.jpg | [signs_decor](shots/audit/signs_decor.jpg) |
| 7 | Crowd people (bodies, clothes) | **3**/10 | 140 (5x4x7) | am-heroperson | 1. Bodies stiff and clean; clothes have no folds, sweat, creases<br>2. Faces low-detail with flat skin at 2 m<br>3. Too many office suits; few tourists with backpacks, shorts, caps, umbrellas | set7/street/Pagoda_Street,_Singapore,_2025_(02).jpg<br>still missing: close street portraits are not in the sets (licensing): use anonymous mid-distance crowd photos | [people](shots/audit/people.jpg) |
| 8 | Traffic life (density, flow, behaviour) | **1**/10 | 135 (5x3x9) | am-traffic (brief: [traffic](hero_briefs/traffic_life.md)) | 1. Default build unchanged (opt-in ?heroTraffic=1, self-assessed 3/10 awaiting an independent re-score): vehicles drive to real exits, signals run a green wave, arterial speeds doubled (15-18 km/h mean, 27-31 moving) and 72 LTA bus services run stop to stop, but side streets are too thin and the Maxwell / Neil / Tanjong Pagar lane geometry caps the flow (sheets in shots/traffic/)<br>2. Density, mix, signal timing and dwell times are still not measured (no counts or video reachable); hard braking too frequent; some bodies still touch where lane geometry overlaps<br>3. Headlamps do not light the road; lamps are flat quads; vehicle bodies (dirt, wear, makes) and camera look owned elsewhere; sound hooks exist but nothing plays them yet | set7/street/Light_trails_at_night_-_Chinatown_-_Singapore.jpg<br>still missing: vehicle counts per lane per minute and 2-min videos of SBR, New Bridge Rd, Eu Tong Sen St at 08/12/18/22h; signal cycle at SBR/Maxwell/Neil | [vehicles](shots/audit/vehicles.jpg) |
| 9 | Crowd density and behaviour | **1**/10 | 135 (5x3x9) | **UNOWNED** (brief: [density](hero_briefs/crowd_density.md)) | 1. Pagoda St at midday shows 3 people in frame; the 2025 photo at the same framing shows about 25<br>2. No groups stopping at stalls, no queues, no people sitting in five-foot ways<br>3. Nobody shops, eats, smokes, phones | set7/street/Pagoda_Street,_Singapore,_2025_(01).jpg | [people](shots/audit/people.jpg) |
| 10 | Shrubs, flowerbeds and potted plants | **2**/10 | 128 (4x4x8) | **UNOWNED** (brief: [plants](hero_briefs/plants.md)) | 1. Median ixora is a solid green slab with red dots painted on; no individual shrubs, no gaps showing soil<br>2. Potted plants are a few crossed leaf cards in a plain pot<br>3. No mixed planters, no plastic pots, no dead leaves, no climbing plants on facades | set7/street/Smith_Street,_Singapore,_2014_(02).JPG<br>still missing: median planting on South Bridge Rd, five-foot-way pot clusters, shop-front plants | [green](shots/audit/green.jpg) |
| 11 | UI in the world (spot rings, bubbles, plaques, beacons) | **2**/10 | 128 (4x4x8) | **UNOWNED** (brief: [ui](hero_briefs/world_ui.md)) | 1. Spot rings and floating prompt tags are flat game UI drawn in the street<br>2. Speech bubbles are comic overlays<br>3. Collectible plaques should be real objects with wear and fixings | missing: n/a: the bar is that cues read as diegetic objects (real signs, plaques, people looking) | [distance_ui](shots/audit/distance_ui.jpg) |
| 12 | Animals and birds | **0**/10 | 120 (4x3x10) | **UNOWNED** (brief: [animals](hero_briefs/birds_animals.md)) | 1. None exist: no pigeons, mynas, crows, sparrows, shop cats<br>2. No birdsong-linked animation<br>3. No bird droppings on ledges or lamp heads | missing: pigeons and mynas on Chinatown streets; shop cats; crows | [people](shots/audit/people.jpg) |
| 13 | Walk-in shops (medical hall, Lim Chee Guan, souvenir, Tong Ah, convenience) | **2**/10 | 120 (3x5x8) | **UNOWNED** (brief: [shops](hero_briefs/walkin_shops.md)) | 1. Rooms are clean boxes with shelves of repeated texture blocks<br>2. Lighting flat; no fridge glow, no clutter on floors<br>3. Staff stand still behind counters | set3/kiosk_goods/kiosk_goods_01.jpg<br>still missing: medical hall interior, bak kwa shop counter, souvenir shop interior, Tong Ah interior | [food_interiors](shots/audit/food_interiors.jpg) |
| 14 | Kerbs and drains | **3**/10 | 112 (4x4x7) | am-heroground | 1. Kerb is a clean black-white striped extrusion with no chips, no tyre scuffs, no stained joints<br>2. No open drains with gratings at the five-foot-way edge (the ground kit with grates is built but not wired in)<br>3. No kerb channel silt line or weed in joints | set3/bus_stop_sg/bus_stop_sg_01.jpg<br>still missing: close photos of Chinatown kerbs, drains and gratings | [ground](shots/audit/ground.jpg) |
| 15 | Bins, bollards, hydrants, railings | **3**/10 | 112 (4x4x7) | am-objects | 1. Bins uniform green drums, too clean, no lids open, no stickers<br>2. Bollards plain black cylinders with no reflective bands<br>3. Railings flat colour without scuffs | set3/litter_bin_sg/litter_bin_sg_01.jpg | [furniture](shots/audit/furniture.jpg) |
| 16 | Taxis | **3**/10 | 112 (4x4x7) | am-herocar | 1. Body too smooth; panel gaps, door handles, trim missing; livery a flat painted blue<br>2. Headlamps read as stickers; no glass depth<br>3. Wheels plain dark discs; tyres lack sidewall | taxi/taxi_1.jpg | [vehicles](shots/audit/vehicles.jpg) |
| 17 | Private cars (saloon, SUV, hatch, MPV) | **3**/10 | 112 (4x4x7) | am-vehicles | 1. Lofted bodies without crisp character lines; reflection too uniform<br>2. Windows opaque grey; no interiors seen through glass<br>3. No dirt, scuffs, plates mostly fine | set2/cars_sg/cars_sg_02.jpg | [vehicles](shots/audit/vehicles.jpg) |
| 18 | Rain, wet surfaces and standing water | **1**/10 | 108 (3x4x9) | **UNOWNED** (brief: [rain](hero_briefs/rain.md)) | 1. With ?wet=1 the road, kerb and paving look identical to dry in our captures: no darkening, no gloss, no puddles<br>2. No falling rain, no splashes, no drips from five-foot-way eaves, no run-off along the kerb channel<br>3. Sky and light do not change with rain (photo: overcast, soft shadowless light, grey-white sky) | set7/street/Bury_Road,_Singapore_(2025)_wet.jpg<br>still missing: rain at street level in Chinatown (day and night), puddles on herringbone paving, drain run-off | [sky_light](shots/audit/sky_light.jpg) |
| 19 | Motorcycles, scooters and bicycles | **1**/10 | 108 (3x4x9) | **UNOWNED** (brief: [twowheel](hero_briefs/two_wheelers.md)) | 1. None ride on the roads; motorcycles are a large share of SG traffic<br>2. Parked scooters exist only at a few spots; capture could not find one in view<br>3. Bicycles in five-foot ways are low-detail cards | missing: motorcycles and delivery riders on SG roads; bicycles parked in Chinatown | [vehicles](shots/audit/vehicles.jpg) |
| 20 | Chinatown Food Street (Smith St dining) | **1**/10 | 108 (3x4x9) | am-foodstreet (brief: [foodstreet](hero_briefs/food_street.md)) | 1. Dated state: the Food Street closed on 2021-10-22; the 2018 photos are not today's street. The default game (open paving under the canopy, 2026 photos) is unchanged; the trading street is built on am-foodstreet behind ?heroFoodStreet=1 for the owner to decide (docs/playbook/shots/foodstreet/NOTES.md)<br>2. With the switch on (builder's own estimate 3/10 day, 2/10 night, not yet judged independently): no diners or cooks (seat slots are ready for the crowd system), no steam, no drinks kiosk or service blocks, shopfronts behind still shuttered<br>3. Carts, tables and chairs are real geometry with baked surfaces but read clean and new; menus and signs are crisp; night light is a flat warm wash, not pools from fittings | set7/street/Smith_Street,_Singapore,_2018_(03).jpg<br>still missing: Smith St 2019-2021 at night under the canopy (last trading years), a stall cart close-up, the canopy fittings (fans, lights), and any 2025-26 photo if trade has returned | [food_interiors](shots/audit/food_interiors.jpg) |
| 21 | Sky and clouds | **3**/10 | 105 (5x3x7) | **UNOWNED** | 1. One static HDRI: clouds never move, form or shade; no cumulus towers, no haze layer, no weather change (rain or overcast keeps the clear sky)<br>2. Sky far too saturated and dark: measured #3654a7 near the top of frame vs #f9f9fa and #d0c5bf at the same place in the Pagoda 2025 and Smith 2018 photos (hazy white sky)<br>3. Horizon has no aerial perspective: towers 300 m away keep full contrast | set7/street/Pagoda_Street,_Singapore,_2025_(03).jpg<br>still missing: time-lapse or dated sky photos for overcast, pre-storm and dusk over Chinatown | [sky_light](shots/audit/sky_light.jpg) |
| 22 | Facades: Pagoda, Temple, Trengganu | **3**/10 | 105 (5x3x7) | am-heroshophouse | 1. Every upper floor uses the same cream plaster and identical white shutters; the street in photos is a riot of colours, mouldings and states of repair<br>2. No weathering: no algae under sills, no rust runs, no patched paint, no faded colour<br>3. Window recesses shallow; glass reflects nothing; no curtains, AC units, plants on sills | set7/street/Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4507.jpg | [facades](shots/audit/facades.jpg) |
| 23 | Trees | **3**/10 | 105 (5x3x7) | am-herotrees | 1. Crowns are dense dark blobs; angsana crowns are open, weeping and lit through<br>2. Trunks plain cylinders without bark relief, buttress or epiphytes<br>3. No leaf litter, root heave, tree grilles | set5/angsana/Angsana_tree_3.jpg<br>still missing: rain tree and yellow flame street trees in Chinatown | [green](shots/audit/green.jpg) |
| 24 | Hawker tables, stools and crockery | **3**/10 | 105 (3x5x7) | am-maxwell | 1. Stools flat blue discs; real stools are moulded plastic with seams and scuffs<br>2. Tables too clean; no tissue packets, trays, spills<br>3. Diners rigid | set3/hawker_maxwell/hawker_maxwell_01.jpg | [food_interiors](shots/audit/food_interiors.jpg) |
| 25 | Night and street lighting | **2**/10 | 96 (4x3x8) | am-realism | 1. Pagoda St at night is grey and dim; the photo is a saturated warm wall of lit shopfronts, lanterns and signs<br>2. Shop interiors and lightbox signs barely glow; no light spill onto the paving in front of each unit<br>3. Lantern garlands read as a thin dotted line with no bloom or colour cast on facades | set7/street/Chinatown_at_night,_Singapore.jpg<br>still missing: night photos of Smith St food street and Temple St at the same framing | [sky_light](shots/audit/sky_light.jpg) |
| 26 | Facade services and overhead clutter (AC units, pipes, cables, laundry, CCTV) | **2**/10 | 96 (4x3x8) | **UNOWNED** | 1. Front facades have almost no services; real ones carry AC units, cables, alarm boxes, CCTV, signs brackets<br>2. No overhead cables across back lanes<br>3. Downpipes clean and straight | set7/street/Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4505.jpg<br>still missing: back lanes of Pagoda / Temple St | [distance_ui](shots/audit/distance_ui.jpg) |
| 27 | Sun and shadows | **4**/10 | 90 (5x3x6) | am-realism | 1. Exposure is right (sunlit paving mean luma 166 vs 142-166 in the 2025 Pagoda photos) but the light is the problem: no awning, stall and tree shade breaking up the street, so it reads as an empty lit stage<br>2. Shade not dark enough and not blue enough under canopies and five-foot ways; no contact darkening where wall meets floor<br>3. Sun fixed at 12:30: no long morning or evening shadows, no time of day | set7/street/Pagoda_Street,_Singapore,_2025_(01).jpg | [sky_light](shots/audit/sky_light.jpg) |
| 28 | Roads and road markings | **4**/10 | 90 (5x3x6) | am-heroground | 1. Asphalt one even tone; no lane-wheel polishing, oil drip line, patch-work trenches or utility cuts of real SBR<br>2. Markings crisp and full-white with no wear, no bead sparkle, no overpainting ghosts<br>3. Crack decals repeat and are too dark and wide | set7/street/Smith_Street,_Singapore_-_20070516.jpg | [ground](shots/audit/ground.jpg) |
| 29 | Facades: Smith, Sago and the canopy streets | **3**/10 | 84 (4x3x7) | am-heroshophouse | 1. Canopy columns plain white boxes with flat brown roof panes; real canopy is a tensile steel and glass structure with lights and fans<br>2. Ground floors closed grey shutters; Smith St is a continuous lit dining frontage<br>3. Facade colours flat; mouldings missing | set7/street/Smith_Street,_Singapore,_2018_(01).jpg | [facades](shots/audit/facades.jpg) |
| 30 | Bus stops | **3**/10 | 84 (3x4x7) | am-objects | 1. Shelter generic dark box with a flat panel; real SG shelters have perforated roofs, info panels and seating<br>2. Panel back renders as untextured flat black at close range<br>3. No ads, no route board details, no people waiting | set3/bus_stop_sg/bus_stop_sg_01.jpg | [furniture](shots/audit/furniture.jpg) |
| 31 | Buses | **3**/10 | 84 (3x4x7) | am-vehicles | 1. Green livery flat; no rubber seals, no glazing reflections<br>2. Front too square; destination display legible but flat<br>3. Wheels and arches simplified | bus_single/bus_single_2.jpg | [vehicles](shots/audit/vehicles.jpg) |
| 32 | Maxwell hawker centre (hall and stalls) | **3**/10 | 84 (3x4x7) | am-maxwell | 1. Stall fronts clean and flat; no steam, menus too even, no clutter on counters<br>2. Stall back walls dark flat boxes; camera can enter stall volumes<br>3. Floor tiles too clean and saturated | set3/hawker_maxwell/hawker_maxwell_02.jpg | [food_interiors](shots/audit/food_interiors.jpg) |
| 33 | Steam, smoke and small particles | **1**/10 | 81 (3x3x9) | **UNOWNED** | 1. No steam from stalls in the captures; no incense smoke at temples<br>2. No exhaust at idle<br>3. No dust or leaves blowing | set7/street/Chinatown_Singapore_market_stall_at_night.jpg<br>still missing: stall steam, temple incense photos | [distance_ui](shots/audit/distance_ui.jpg) |
| 34 | Hands | **2**/10 | 80 (2x5x8) | **UNOWNED** | 1. Rocketbox hands: low-poly and low-res at 1 m (blurred skin, no nails, no knuckle creases); acceptable only at chase distance<br>2. No finger poses for holding cups, chopsticks, phone<br>3. Seen when ordering, eating and handshakes | missing: hand references holding kopi cup, chopsticks, phone (owner photos) | [people](shots/audit/people.jpg) |
| 35 | Distant city and skyline (no tiles key) | **2**/10 | 80 (5x2x8) | **UNOWNED** | 1. Towers are extruded boxes with tiled window textures; Pinnacle reads as two grey slabs<br>2. No haze; distant blocks as contrasty as near ones<br>3. Roofs flat and empty | set7/street/Pagoda_Street_Chinatown_Singapore.jpg<br>still missing: skyline from Pagoda St and from Neil Rd, day and night | [distance_ui](shots/audit/distance_ui.jpg) |
| 36 | Facades: Keong Saik, Club, Ann Siang, Amoy, Telok Ayer | **2**/10 | 72 (3x3x8) | am-heroshophouse | 1. Generic unit specs; no street has its own character (Club St Art Deco, Keong Saik wedge details)<br>2. Plaster clean; frontages shuttered and lifeless<br>3. Several street views spawn inside columns: street-side walkway geometry and collision disagree | missing: Keong Saik Rd, Club St, Ann Siang Rd, Amoy St, Telok Ayer St, Duxton Rd: dated street photos | [facades](shots/audit/facades.jpg) |
| 37 | Vans, lorries and coaches | **2**/10 | 72 (3x3x8) | am-vehicles | 1. White van is a rounded box with no door seams, no handles, no roof racks<br>2. Lorries lack load, tarpaulins and the typical goods-vehicle cages<br>3. Coaches park as blocks with no livery | set2/van_lorry_sg/van_lorry_sg_01.jpg<br>still missing: Singapore lorries with workers in the back, coaches at Banda St | [vehicles](shots/audit/vehicles.jpg) |
| 38 | Street lamps and signal poles | **4**/10 | 72 (4x3x6) | am-objects | 1. Standard lamp columns clean galvanised grey; no rust at base, no stickers, no number plates<br>2. Heritage lamps read right in shape but paint is too even<br>3. Signal heads look correct at distance; close up the visors and backplates lack wear | lamp_post/lamp_post_3.jpg | [furniture](shots/audit/furniture.jpg) |
| 39 | Ya Kun interior | **3**/10 | 70 (2x5x7) | am-yakun | 1. Wood floor and white walls too clean; no menu boards, posters<br>2. Tables plain white slabs; chairs simple<br>3. Lighting flat; no daylight from the street door | set6/kaya/Ya_Kun_Kaya_Toast.JPG<br>still missing: Ya Kun Far East Square / Chinatown outlet interiors | [food_interiors](shots/audit/food_interiors.jpg) |
| 40 | Food and drink | **3**/10 | 70 (2x5x7) | am-herofood | 1. Dishes generic, too glossy or too matte<br>2. No steam<br>3. Cups and plates lack thickness, rim and wear | set6/kaya/Kaya_Toast_with_Coffee.jpg | [food_interiors](shots/audit/food_interiors.jpg) |
| 41 | Festive light garlands and seasonal decor | **2**/10 | 64 (4x2x8) | **UNOWNED** | 1. Baseline garlands are a hair-thin wire with sparse dots; photos show dense strings of large lanterns and LED motifs filling the sky<br>2. Spans do not sag under weight and do not sway<br>3. At night they add almost no light to the street | set7/street/Lanterns_in_Chinatown,_Singapore_-_20140214.jpg<br>still missing: December baseline decor on Pagoda St (2025), Mid-Autumn street set | [signs_decor](shots/audit/signs_decor.jpg) |
| 42 | Civic and large buildings (Chinatown Complex, People's Park, Jinrikisha, plain blocks) | **2**/10 | 64 (4x2x8) | **UNOWNED** | 1. Chinatown Complex front is a flat colour-block texture with no depth<br>2. Plain buildings are canvas-textured boxes with painted windows<br>3. No balconies, AC ledges, laundry, signs on the HDB blocks | set7/street/People's_Park_building,_lanterns_in_Chinatown,_Singapore_-_panoramio.jpg<br>still missing: Chinatown Complex front 2025, Jinrikisha Station, Maxwell Chambers | [landmarks](shots/audit/landmarks.jpg) |
| 43 | Red lanterns (hero object) | **3**/10 | 63 (3x3x7) | am-objects | 1. Too few: the street photos show dozens of lanterns per span<br>2. Lantern silk lacks translucency and inner glow at night<br>3. Hero red lantern not wired into the game | set2/lantern_signs/lantern_signs_01.jpg | [signs_decor](shots/audit/signs_decor.jpg) |
| 44 | Sri Mariamman Temple | **4**/10 | 54 (3x3x6) | **UNOWNED** | 1. Gopuram figures are sculpted but read too clean and saturated; no shadow between tiers<br>2. Base storey is plain grey blocks; real base is white plaster with mouldings and gate details<br>3. Boundary wall cows and parapet lack detail | set7/street/Pagoda_Street_and_Sri_Mariamman_Temple,_Singapore_-_20101102.jpg<br>still missing: Sri Mariamman close-ups: base, doors, wall sculpture, night | [landmarks](shots/audit/landmarks.jpg) |
| 45 | Masjid Jamae | **2**/10 | 48 (2x3x8) | **UNOWNED** | 1. Minarets are green stepped boxes; real minarets have miniature-palace tiers, arches and finials<br>2. Gateway flat-faced with no relief<br>3. Prayer hall and compound are generic plain blocks | missing: Masjid Jamae (Chulia): front gateway, minarets, prayer hall, night | [landmarks](shots/audit/landmarks.jpg) |
| 46 | Buddha Tooth Relic Temple | **4**/10 | 48 (4x2x6) | am-herotemple | 1. Roof tiles and brackets read as flat bands at 40 m; red too pure, no dark lacquer depth<br>2. Walls clean; no water staining below eaves<br>3. Gate and lion statues low detail | set5/temple/003_Temple_Front_(34343158244).jpg | [landmarks](shots/audit/landmarks.jpg) |

## Cross-cutting findings (affect many rows)

1. **Emptiness is the biggest tell.** Streets, five-foot ways, stalls, roads and the food street are nearly
   empty of people, goods, vehicles and clutter compared with every dated photo. Density is a realism
   property in its own right; no branch owns it (rows: crowd density, traffic life, shop fronts, stalls,
   Food Street, five-foot-way dressing).
2. **Everything is clean.** No class has convincing wear: stains, chips, patched paint, algae, rust, gum,
   litter. Every hero brief must author wear from references, not noise.
3. **Light at night is far below the photos.** Night frames are grey; the photos are saturated with shopfront
   and lantern light. Owned by `am-realism`, but shop fronts and lanterns must emit for it to work.
4. **Wet mode shows nothing.** `?wet=1` and `__nightP.z = 1` gave frames we could not tell from dry ones (road,
   kerb, Pagoda St, day and night). Either the effect is too weak or it is not reaching these materials on this
   build; the rain brief starts by proving it on a GPU.
5. **Camera and collision disagree in arcades.** Several fixed views at street-centre coordinates landed inside
   five-foot-way columns or stall volumes (Amoy St, Club St, Maxwell stalls, souvenir shop display). A player's
   camera can do the same when it pulls in to 0.75 m.
6. **Flat black surfaces at close range**: the back of the bus-stop info panel renders as an untextured
   black rectangle filling a third of the frame from the footpath at (-5.3, 22.5) looking down.
7. **Built but not wired:** the hero kiosk, red lantern, potted kumquat, A-frame and hang sign, ground kit
   (drain grates, kerb bollards), bus-stop kit and signal lenses exist on `am-objects` but are not in the game,
   so the game still shows the old versions scored here.

## Ten hero briefs for the worst unowned classes

In `docs/playbook/hero_briefs/`, one element per run, each self-contained (references, measurements to
take, geometry, materials, levels of detail, opt-in switch, budgets, sheets, done criteria):

| # | Brief | Class |
|---|---|---|
| 1 | [shop_fronts.md](hero_briefs/shop_fronts.md) | Ground-floor shop fronts and see-in rooms |
| 2 | [traffic_life.md](hero_briefs/traffic_life.md) | Traffic life (density, flow, behaviour) |
| 3 | [crowd_density.md](hero_briefs/crowd_density.md) | Crowd density and behaviour |
| 4 | [plants.md](hero_briefs/plants.md) | Shrubs, flowerbeds and potted plants |
| 5 | [world_ui.md](hero_briefs/world_ui.md) | UI in the world |
| 6 | [birds_animals.md](hero_briefs/birds_animals.md) | Animals and birds |
| 7 | [walkin_shops.md](hero_briefs/walkin_shops.md) | Walk-in shops |
| 8 | [rain.md](hero_briefs/rain.md) | Rain, wet surfaces and standing water |
| 9 | [two_wheelers.md](hero_briefs/two_wheelers.md) | Motorcycles, scooters and bicycles |
| 10 | [food_street.md](hero_briefs/food_street.md) | Chinatown Food Street |

Next unowned after these: sky and clouds (105), facade services and overhead clutter (96), hands (80),
steam and smoke (81), distant skyline (80), festive garlands (64), civic buildings (64), Sri Mariamman (54),
Masjid Jamae (48).

## Re-running the audit

```sh
npm run build && ZB_OUT=out tools/gates/serve.sh start
export ZB_SOFTWARE_GL=1 ZB_CHROME=<chromium>
node tools/audit/capture.mjs out/audit/a/a tools/audit/views.audit.json
node tools/audit/capture.mjs out/audit/b/b tools/audit/views.audit2.json
ZB_QUERY="wet=1&season=cny&fair=1" node tools/audit/capture.mjs out/audit/c/c tools/audit/views.audit3.json
for g in sky_light ground facades signs_decor landmarks green furniture vehicles people food_interiors distance_ui seasonal; do
  AUDIT_RENDERS=out/audit AUDIT_REFS=/tmp/refs python3 tools/audit/sheet.py docs/playbook/shots/audit/audit.json $g docs/playbook/shots/audit/$g.jpg
done
python3 tools/audit/ledger.py
```

`capture.mjs` waits for the world, people, cars and batching to finish (about 4 minutes on SwiftShader), then
takes each view; a view can aim at a moving person or car (`track`), stand inside a walk-in room (`room`),
or compute its position in page JS (`pre`). Run one capture at a time on a 16 GB machine: two SwiftShader
pages at once ran out of memory. A class's score changes only with a new sheet beside the same reference.
