# Frame-match scoreboard

Each row is one dated reference photograph and the game rendered at the solved camera, light, weather and
season (tier medium, photo camera off unless stated). The score answers one question for the WHOLE frame:
**could a stranger shown the game frame mistake it for a real photo or Street View of the place?**
0 = obviously a game, 5 = reads as a good game, 8 = fools a casual glance, 10 = cannot be told apart.
Scores are a person's judgement from the sheets, not a metric; the numbers beside them are measured.

Rerun everything: `tools/framematch/run.sh` (see `tools/framematch/README.md`). Sheets: `docs/framematch/sheets/`.

| Viewpoint | Light | Score | dL frame | Camera solve | Worst gap |
|---|---|---|---|---|---|
| [v01_pagoda_2025a](sheets/v01_pagoda_2025a.jpg) | day | 2 | +3 | sky IoU 0.375 | [people] Street empty at 11:23 on a weekday: the photo has 25+ people, bags, shadows on the paving; the game has none in frame. |
| [v02_pagoda_2025b](sheets/v02_pagoda_2025b.jpg) | day | 2 | +8 | sky IoU 0.454 | [people] No people: the photo has a dozen pedestrians in the near and middle ground, the main thing the eye reads as 'real street'. |
| [v03_pagoda_2025c](sheets/v03_pagoda_2025c.jpg) | day | 2 | -15 | sky IoU 0.517 | [people] Two distant figures against about twenty people in the photo, including the couple walking away in the foreground. |
| [v04_pagoda_2026](sheets/v04_pagoda_2026.jpg) | day | 2 | -20 | sky IoU 0.387 | [people] Empty street against a dense midday crowd (40+ people) in the 2026 photo. |
| [v05_pagoda_temple_2010](sheets/v05_pagoda_temple_2010.jpg) | day | 1 | -35 | sky IoU 0.404 | [clutter] A glass kiosk stands in the middle of the view; the real street (2010) is lined with canvas-roofed market stalls, umbrellas and racks of clothes. |
| [v06_smith_canopy_2018](sheets/v06_smith_canopy_2018.jpg) | day | 1 | -32 | by hand | [clutter] A full tree stands in the middle of the food street and fills the frame; the real covered street has no tree, but rows of long timber tables, red plastic stools and the hawker kiosk. |
| [v07_smith_corner_2025](sheets/v07_smith_corner_2025.jpg) | day | 2 | -4 | sky IoU 0.357 | [buildings] The corner shophouse is a plain cream block with white louvres; the real one (2025) is pink with purple-blue arched shutters, pilasters and a deep cornice. Wrong building on the most prominent spot in frame. |
| [v08_smith_lanterns_2014](sheets/v08_smith_lanterns_2014.jpg) | day, midautumn | 1 | -16 | by hand | [clutter] No Mid-Autumn lantern strings across the street (the game hangs them on the main roads only) and no lantern stall, umbrellas or goods racks. |
| [v09_wet_analogue_2025](sheets/v09_wet_analogue_2025.jpg) | day wet | 1 | -32 | by hand | [lighting] weather=rain and ?wet draw a dry road under a blue partly-cloudy sky by day: no overcast, no wet sheen, no reflections, no puddles. The street's wetness term (worldAO nightParams.z) only adds lamp sheen at night; ?wet drives the car's grip. |
| [v10_dusk_lanterns_2016](sheets/v10_dusk_lanterns_2016.jpg) | dusk, cny | 1 | -29 | by hand | [camera] The photo's spot was not found: the hand-placed camera faces a car-park block instead of the corner restaurant. The sheet is a look-only comparison until the spot is identified. |
| [v11_night_road_2005](sheets/v11_night_road_2005.jpg) | night, cny | 1 | -13 | by hand | [lighting] No sodium-orange street lighting: the photo's road is lit amber; the game's night road is a cold, evenly dim blue-grey. |
| [v12_lanterns_facade](sheets/v12_lanterns_facade.jpg) | day | 1 | -20 | by hand | [clutter] No shopfront lanterns: the photo is filled by a dozen large red silk lanterns with gold tassels and a Chinese knot; the game shows none here. |

Mean score 1.4 / 10 over 12 viewpoints; best 2, worst 1.

Gaps by owning area (count of top-5 gaps across all viewpoints): clutter 12, buildings 10, lighting 10, people 9, camera 8, signs 5, ground 4, vehicles 2.

## What the scoreboard says (2026-12-09, branch am-framematch on am-realism)

No viewpoint passes a casual glance. Ranked by how many frames each failure ruins:

1. **people**: the streets are empty at hours when every photo is crowded. Nothing else in the frame can
   read as real while the street is deserted.
2. **clutter**: shopfront zones are one white rack and one glass kiosk repeated in a perfect line; real
   fronts spill goods, stools, standees, umbrellas and lanterns. Seasonal lantern strings on the side
   streets (Mid-Autumn 2014, CNY 2016) are missing.
3. **buildings**: facades are clean copies of one module in pastel paint, with no weathering, services or
   relief; prominent corners have the wrong building (Smith St / South Bridge Rd); a tree stands in the
   Smith St food street; glass towers and car parks appear where photos show shophouses.
4. **lighting**: the sky is always the blue partly-cloudy HDRI (overcast, rain and late-afternoon light are
   not drawn); the frame has a quarter less contrast range than a phone photo (sky and sunlit plaster never
   reach white at a matched exposure); night lacks the sodium-amber street light and lit signage.
5. **camera**: five of twelve cameras are hand-placed, and the render-refined ones reach a sky overlap
   of only 0.36 to 0.52: partly the solve, partly real geometry differences (street width, roof heights).

The photo camera stage (docs/framematch/CAMERA.md) closes the camera-look measures it can (exposure, white
balance, highlight colour, aberration, night brightness) but changes no score: the gaps above come first.

## Per viewpoint: the five worst gaps

### v01_pagoda_2025a: 2/10

Pagoda St at the MRT exit, looking ESE to South Bridge Rd. Reference: `Pagoda_Street,_Singapore,_2025_(01).jpg` (2025-02-24 11:23, CC BY-SA 4.0). Light day, weather partly-cloudy, season baseline.
Camera: camera x 76.3 z 299.9 h 1.60 m, heading 113.3, pitch 1.2, roll -0.0, 34.7 mm eq.  sky IoU 0.29 -> 0.38.

1. **people**: Street empty at 11:23 on a weekday: the photo has 25+ people, bags, shadows on the paving; the game has none in frame.
2. **clutter**: Identical white display racks repeat in a perfect line down both sides; the real stalls are crammed, hung with goods, banners, fans, A-boards at every angle.
3. **buildings**: Street reads about twice as wide and perfectly straight; facades are one clean cream module repeated, no weathering, no pipes, aircon units or mismatched repaints.
4. **signs**: Uniform rectangular shop signs with clean type and vertical blade signs at the same height; real signs (The Gift Shop, MIXUE, lightboxes) vary in size, depth, age and colour.
5. **lighting**: Sky is a postcard HDRI with crisp cumulus; the photo's sky is milky, partly blown, and the sunlit facades clip to white as a phone does.

### v02_pagoda_2025b: 2/10

Pagoda St west of Trengganu St, looking ESE. Reference: `Pagoda_Street,_Singapore,_2025_(02).jpg` (2025-02-24 11:46, CC BY-SA 4.0). Light day, weather partly-cloudy, season baseline.
Camera: camera x 42.4 z 281.6 h 1.60 m, heading 122.9, pitch -2.5, roll -0.0, 34.7 mm eq.  sky IoU 0.40 -> 0.45.

1. **people**: No people: the photo has a dozen pedestrians in the near and middle ground, the main thing the eye reads as 'real street'.
2. **clutter**: Shopfront zone is the same white rack and glass kiosk repeated; real fronts spill goods, stools, standees and a menu stand onto the paving.
3. **buildings**: Facade colours are pastel and evenly lit; the real row has a saturated orange-red front, green shutters and a mature tree breaking the roofline.
4. **ground**: Paving is clean and evenly textured to the horizon; real concrete pavers carry stains, patching, drain covers and sun/shade patches from awnings.
5. **lighting**: Shadows are hard but the frame is flat: no clipped highlights, no deep shade under awnings (photo p99 252, clipped 7 percent; game p99 about 218, under 1 percent).

With the photo camera on: Frame luma 116 -> 118 (photo 108), saturation 0.19 -> 0.16 (photo 0.25), highlights drained of colour, fine grain in flat sky. Score unchanged: the gaps are content.

### v03_pagoda_2025c: 2/10

Pagoda St at the Trengganu St crossing, looking ESE. Reference: `Pagoda_Street,_Singapore,_2025_(03).jpg` (2025-02-24 11:47, CC BY-SA 4.0). Light day, weather partly-cloudy, season baseline.
Camera: camera x 20.2 z 265.4 h 1.60 m, heading 117.3, pitch 1.4, roll -0.0, 28.4 mm eq.  sky IoU 0.49 -> 0.52.

1. **people**: Two distant figures against about twenty people in the photo, including the couple walking away in the foreground.
2. **buildings**: The near right corner is an invented saturated blue/yellow front; the real corner is the pink arched block with grey shutters. Left row lacks the turquoise and purple fronts.
3. **clutter**: No cafe seating (yellow chairs, barrier tape, umbrellas, the steel bollards and the map totem) at the Trengganu St crossing.
4. **ground**: Terracotta herringbone is right in kind but too clean and uniform; the photo's pavers are mottled, sun-bleached, with drain grates and a metal plate.
5. **lighting**: Trees are dark green blobs without the backlit translucency and hard dappled shadow of the real trees at noon.

### v04_pagoda_2026: 2/10

Pagoda St east of New Bridge Rd, looking ESE to the CBD. Reference: `Pagoda_Street_Chinatown_Singapore.jpg` (2026-01-10 13:34 (EXIF 05:34 UTC), CC BY-SA 4.0). Light day, weather partly-cloudy, season baseline.
Camera: camera x 53.0 z 290.6 h 1.60 m, heading 120.5, pitch 7.2, roll 0.0, 30.9 mm eq.  sky IoU 0.35 -> 0.39.

1. **people**: Empty street against a dense midday crowd (40+ people) in the 2026 photo.
2. **clutter**: Missing the giant coffee-cup prop, the scaffold-netted building, food-display lightboxes and the hanging menu boards that fill the right side.
3. **buildings**: Facades are evenly spaced copies; no mural wall, no scaffolding, no rooftop clutter; the skyline towers are flat grey slabs without glazing detail.
4. **signs**: Blade signs all the same size and font; the real overhead decoration (medallion signs, icicle LEDs) is thinner and denser than the game's single wire line.
5. **camera**: The game frame's foreground kiosk fills the left third; sky overlap of the solve is only 0.39, so the lens and spot are approximate.

With the photo camera on: Frame luma 97 -> 100 (photo 117), saturation 0.30 -> 0.21 (photo 0.28), grain visible in flat sky at 1:1. Score unchanged.

### v05_pagoda_temple_2010: 1/10

Pagoda St from South Bridge Rd beside the temple wall, looking WNW. Reference: `Pagoda_Street_and_Sri_Mariamman_Temple,_Singapore_-_20101102.jpg` (2010-11-02 08:xx, CC BY-SA 3.0). Light day, weather cloudy, season baseline.
Camera: camera x -108.2 z 190.7 h 1.60 m, heading 302.7, pitch 8.8, roll 0.0, 34.0 mm eq.  sky IoU 0.18 -> 0.40.
Note: 2010: before the 2019 grey concrete repaving; the street dressing has changed since.

1. **clutter**: A glass kiosk stands in the middle of the view; the real street (2010) is lined with canvas-roofed market stalls, umbrellas and racks of clothes.
2. **people**: No crowd; the photo has 40+ shoppers under umbrellas.
3. **lighting**: weather=cloudy still draws the blue partly-cloudy HDRI: the photo's overcast white sky and soft shadowless light are not reproduced at all.
4. **buildings**: Temple wall reads as rough render with a flat red coping; the real wall has the white cows on the parapet, red pilasters and smooth paint. Pearl Bank-era tower behind is absent (dated: demolished since).
5. **camera**: Solve sky overlap 0.40; the camera sits closer to the wall than the photographer did.

The reference is from 2010: market stalls and the tower behind have changed since. Kept as the only matched view of the temple end of Pagoda St in set7.

### v06_smith_canopy_2018: 1/10

Chinatown Food Street (Smith St) under the canopy, looking ESE. Reference: `Smith_Street,_Singapore,_2018_(01).jpg` (2018-10-05 10:22, CC BY-SA 4.0). Light day, weather partly-cloudy, season baseline.
Camera: camera x 56.2 z 153.8 h 1.60 m, heading 143.1, pitch 3.0, roll 0.0, 24.0 mm eq..
Note: under the glass canopy: the sky mask is the roof, so no render refine; placed in the walkway 2.5 m off the canopy columns by hand.

1. **clutter**: A full tree stands in the middle of the food street and fills the frame; the real covered street has no tree, but rows of long timber tables, red plastic stools and the hawker kiosk.
2. **people**: Two figures against the diners, staff and shoppers of the photo.
3. **buildings**: Canopy columns are plain white boxes and the roof a flat translucent sheet; the real canopy is a steel frame with deep trusses, fans and glazing bars throwing a striped shadow.
4. **ground**: Red herringbone brick where the photo shows grey concrete and the raised timber deck.
5. **camera**: No solve possible under the canopy (the sky mask is the roof); placed by hand in the walkway, so the framing is approximate.

### v07_smith_corner_2025: 2/10

Smith St / South Bridge Rd corner shophouse from across South Bridge Rd. Reference: `Shophouse,_Smith_Street,_Singapore,_2025_(01).jpg` (2025-02-24 11:50, CC BY-SA 4.0). Light day, weather partly-cloudy, season baseline.
Camera: camera x -64.7 z 88.0 h 1.60 m, heading 300.0, pitch 10.0, roll 0.0, 26.0 mm eq.  sky IoU 0.08 -> 0.36.

1. **buildings**: The corner shophouse is a plain cream block with white louvres; the real one (2025) is pink with purple-blue arched shutters, pilasters and a deep cornice. Wrong building on the most prominent spot in frame.
2. **people**: One figure against a dozen people crossing in the foreground.
3. **clutter**: Missing the 'space for lease' totem, crowd barrier, bollards and the tree in front of the corner; a hedge planter fills the kerb instead.
4. **camera**: Placed in the carriageway looking square into the canopy; the photo is an oblique three-quarter view of the corner from the pavement (sky overlap 0.36).
5. **lighting**: Postcard blue sky with crisp clouds; the photo has hazy tropical blue with soft cumulus and strongly sunlit facades.

### v08_smith_lanterns_2014: 1/10

Smith St from Trengganu St towards New Bridge Rd under the Mid-Autumn lantern strings, looking WNW into the evening sun. Reference: `Smith_Street,_Singapore,_2014_(02).JPG` (2014-07-25 18:23, CC BY-SA 4.0). Light day, weather partly-cloudy, season midautumn.
Camera: camera x 122.0 z 197.0 h 1.60 m, heading 308.6, pitch 12.9, roll 0.0, 26.0 mm eq..
Note: late afternoon (18:23), backlit from the west; the game has one sun time (12:30). The vanishing point cannot tell the two directions of the street apart; the backlight says west, so the camera was turned round by hand after the sky refine had kept the wrong way.

1. **clutter**: No Mid-Autumn lantern strings across the street (the game hangs them on the main roads only) and no lantern stall, umbrellas or goods racks.
2. **people**: Empty street against families and tourists walking down the middle of the road.
3. **buildings**: A dark glass office tower and a multi-storey car park stand where the photo shows shophouses with red shutters and the tall green-and-yellow block beyond.
4. **lighting**: Noon sun under a postcard sky against a hazy, backlit late-afternoon (18:23) frame: the game has one sun time.
5. **vehicles**: No parked car at the kerb; the yellow-box junction is drawn wider and emptier than the real narrow street.

Camera turned round by hand (the vanishing point cannot tell the two directions apart and the sky refine had kept the wrong one); the backlight in the photo fixes the direction as west.

### v09_wet_analogue_2025: 1/10

ANALOGUE: Bury Rd is not in the game. Matched to Pearl's Hill Terrace (two-lane road, trees, double yellow lines) for the wet-road look only. Reference: `Bury_Road,_Singapore_(2025)_wet.jpg` (2025-03-20 16:18, CC BY 4.0). Light day, weather rain, wet, season baseline.
Camera: camera x 313.0 z 360.0 h 1.60 m, heading 0.0, pitch -6.0, roll 0.0, 26.0 mm eq..

1. **lighting**: weather=rain and ?wet draw a dry road under a blue partly-cloudy sky by day: no overcast, no wet sheen, no reflections, no puddles. The street's wetness term (worldAO nightParams.z) only adds lamp sheen at night; ?wet drives the car's grip.
2. **ground**: Asphalt is clean and matte; the photo's road is dark, glossy and littered with fallen leaves, the double yellow lines shining.
3. **buildings**: Analogue only (Bury Rd is not in the game), but the matched game road has blank, window-gridded boxes for buildings where the real roads have trees and low houses.
4. **clutter**: No street-name plate, lamp post or kerbside greenery in the frame.
5. **camera**: Camera placed by hand on Pearl's Hill Terrace as an analogue; the comparison is of the wet look only.

### v10_dusk_lanterns_2016: 1/10

Smith St / Trengganu St corner at blue hour, CNY lanterns, looking SSW (approximate). Reference: `Chinatown_at_night,_Singapore.jpg` (2016 (CNY, Year of the Monkey), blue hour, CC BY-SA 4.0). Light dusk, weather partly-cloudy, season cny.
Camera: camera x 78.0 z 172.0 h 1.60 m, heading 200.0, pitch 14.0, roll 0.0, 20.0 mm eq..
Note: camera placed by hand (no sky refine at dusk); confidence M.

1. **camera**: The photo's spot was not found: the hand-placed camera faces a car-park block instead of the corner restaurant. The sheet is a look-only comparison until the spot is identified.
2. **people**: The photo is packed with diners at outdoor tables; the game frame has one figure.
3. **clutter**: No CNY monkey lanterns, no tables and plastic chairs, no lit restaurant fronts at dusk.
4. **lighting**: Blue hour is a clean gradient sky with dim street lamps; the photo is warm, glowing shopfronts and lanterns against a grey-blue cloudy dusk.
5. **signs**: No illuminated signage (lightboxes, LED strips, TV screens) that dominate the real dusk frame.

### v11_night_road_2005: 1/10

New Bridge Rd from the footbridge, CNY light-up, looking SW (approximate). Reference: `Chinatown,_Singapore,_at_night_-_20050204.jpg` (2005-02-04 19:37, CC BY 2.0). Light night, weather clear, season cny.
Camera: camera x -14.0 z 523.0 h 6.50 m, heading 214.0, pitch -8.0, roll 0.0, 50.0 mm eq..
Note: 2 s exposure (light trails); camera placed by hand; confidence L for the exact spot.

1. **lighting**: No sodium-orange street lighting: the photo's road is lit amber; the game's night road is a cold, evenly dim blue-grey.
2. **vehicles**: No traffic; the photo's 2 s exposure is full of tail-light trails (also the camera: a long exposure the game cannot make).
3. **signs**: The CNY light-up arches over the road and the lit shop signs are missing in the distance.
4. **clutter**: Tree canopy in front of the camera is a flat sprite; the footbridge rail and the roadside trees are absent.
5. **camera**: Spot placed by hand on the footbridge (confidence L); framing roughly right in kind, not in detail.

With the photo camera on: The largest change: mean luma 17 -> 36 (photo 30), contrast spread 45 -> 76 (photo 70), grain and a blue-grey night balance. Still no sodium light, light-up or traffic, so the score stays 1.

### v12_lanterns_facade: 1/10

76A Pagoda St: shopfront lanterns, looking up at the facade (approximate). Reference: `Lanterns,_Pagoda_Street_-_panoramio.jpg` (15 November (year not given), CC BY-SA 3.0). Light day, weather cloudy, season baseline.
Camera: camera x 0.0 z 252.0 h 1.60 m, heading 210.0, pitch 28.0, roll 0.0, 24.0 mm eq..
Note: close-up of one facade; camera placed by hand.

1. **clutter**: No shopfront lanterns: the photo is filled by a dozen large red silk lanterns with gold tassels and a Chinese knot; the game shows none here.
2. **signs**: A flat red sign with a generic font ('The Lucky Merliot') against the real awning, lightbox and painted signs.
3. **buildings**: Facade detail is flat at this range: no moulded pilasters, pipes, wiring, weathered ochre paint or louvred shutters in relief.
4. **camera**: Camera placed by hand (no solve possible on a close facade); it is closer and lower than the photographer.
5. **lighting**: Even shade with no warm interior spill or bounce; the photo has overcast soft light and lit shop interiors.
