# Shop fronts: measurements

Every number the model uses, where it came from and how sure it is. H = measured in a dated photograph,
M = estimated from one, L = not in any photograph of the set (generic; to verify). Scale references: an adult
1.6 to 1.75 m, a 0.2 x 0.1 m paver.

| What | Value in the model | Source and method | Confidence |
|---|---|---|---|
| Share of units open around midday | 0.87 open, 0.04 half, 0.09 shut (`OPEN_SHARE`) | Counted by eye in four photographs: 2025 (01) 8 of 8 open, 2025 (02) 5 of 7 (two behind grey sheets), 2025 (03) 3 of 3, 2019 4504 6 of 7 (one wrapped): 20 of 23, +/- 2 units | M |
| Share open at 20:00 | same as midday | No dated evening photograph of these fronts in the set | L |
| Tiered rack | 1.02 m wide, 1.52 m high, 0.5 m deep (the kiosk's rack, reused) | 2025 (01): the rack beside a standing adult (243 px tall): about 0.9 to 1.0 m by 1.45 m | M |
| Racks per frontage | packed from each pier to a 1.3 m way in: two racks and a spinner on a 4.4 m opening | 2025 (01): two racks left of the way in on a front of about 4 m; 2019 4504: four spinners across a front | M |
| Spill beyond the shop line | up to 1.0 m, never leaving less than 0.85 m to walk | 2025 (01), (02): racks stand 0.5 to 0.9 m beyond the posts | M |
| Stock on one rack | about 80 snack bags and 30 boxes | 2025 (01): eight tiers of about twelve boxes | M |
| Pegboard hooks | 94 mm across, 172 mm down, 1 to 5 cards on a hook | `kiosk_goods_03` (measured for the kiosk, `docs/objects/notes/kiosk.md`) | H |
| Room tone against sunlit paving (day) | lit term 0.5: a white wall in the room reads at about half the paving | Mean luma, 2025 (01): room 55, sunlit paving 129; 2025 (02): 80 against 162 (ratio 0.43 to 0.49) | M |
| Opening width | 2.9 to 6.3 m (23 Pagoda St units; mean 4.8 m) | The game's unit records (URA conserved-building outlines less the piers) | H for the plot, M for the piers |
| Opening height | 2.99 m to the head; 2.63 m clear under the housing | The game's ground storey (`shophouses.ts`); no straight-on photograph | L |
| Shutter laths | 75 mm pitch, curved, 19 mm deep overall (4.5 mm joint recess + 14.5 mm crown) | Manufacturers' published data for 75 mm steel shutters (curved lath 19 x 75 mm; 76 mm face), read 2026-12-09, see REFS.md. Not a photograph of these streets | M for the type's size, L for whether this type is what stands on Pagoda St |
| Guides | 75 x 37 mm channels | Same published data (standard side guides 75 x 37 mm) | M / L as above |
| Housing | 0.36 x 0.38 m box, or an open coil 0.17 to 0.31 m across | Published box sizes 305 to 360 mm for shutters 2.7 to 4 m high | M / L as above |
| Bottom rail | 60 mm rail with two slide bolts and padlocks | generic; no source | L |
| Step into the shop | 40 mm, a terrazzo nosing 0.12 m deep | no photograph | L |
| Room built | the first 3.2 m behind the opening | the brief (3 m) | n/a |
| Floor tiles | 300 mm, grouted | no photograph | L |
| Chiller | 0.64 x 0.62 x 1.98 m, five shelves | common single-door display chiller | L |
| Crate, carton, sack | 0.40 x 0.30 x 0.26 m; 0.40 to 0.46 x 0.30 x 0.24 to 0.30 m; 0.44 x 0.68 x 0.13 m | common sizes | L |
| Trade of each unit | from the game's shop records (front kind and trade); "retail" spread over souvenir 0.40, tailor 0.22, medicine 0.20, provision 0.18 by the unit's seed | `shopfrontData.ts` records; the split of "retail" is not counted anywhere | H where the record names the trade, L for "retail" and for unnamed units |
| Money changers on Pagoda St | six units in the records | 2019 4507: a "Money Changer" banner and a money sign on one shophouse (one photograph, one shop) | M that the trade is on the street, L for the count |
| Opening hours by trade (`HOURS`) | coffee shop 6:30 to 22:00, provision 8 to 21:30, medicine hall 9 to 20:30, money changer 9:30 to 21, souvenir 10 to 22, tailor 10:30 to 20:30, restaurant 11 to 22:30; each unit +/- 30 min | **no dated morning or evening photograph of these fronts**; general knowledge of such shops | L |
| Mix of unnamed units on Smith, Temple, Trengganu, Sago St (`MIX`) | see `shopfrontHero.ts` | not counted in any photograph of the set | L |
| Share open on Smith and Temple St | the Pagoda St share (0.87 / 0.04 / 0.09) | not counted; Smith St 2025 (01) shows a corner unit to let, which suggests fewer | L |
| Light on the paving at night (`GAIN`) | the paving at the column line x 1.5 falling to x 1 at 2.8 m; the five-foot-way floor x 1.05 and the columns x 1.1. All three are already lit by the way's own lamps (paving tone 165 of 255 before this pass): gains of 1.6 and more took the paving to 226 and hazed the frame | by eye on the game's night frames so that nothing clips; "Chinatown at night" 2016 and 2014 show lit ground in front of open fronts but at other framings and with festival lighting | L |
| Lamp colour by trade (`LAMP`) | warm for souvenir, tailor, medicine hall, restaurant; cool white for provision, coffee shop, money changer | not measured | L |
| Five-foot-way floor above the paving | 20 mm | the game's own levels (`shophouses.ts`: 0.14 against 0.12) | n/a |
| Column | 0.5 m square on the unit boundary | the game's own columns (`shophouses.ts` `COL`) | n/a |
| Herb drawers | 0.2 m wide, 0.15 m high, ten rows over a 0.62 m base, two labels and a ring pull each | no photograph of a medical hall interior in the set (asked for in `walkin_shops.md`) | L |
| Open sack | 0.44 m across, 0.5 m high with the top rolled | common 25 to 50 kg sack; no photograph | L |
| Bolt of cloth | 0.2 to 0.27 m wide, 50 to 80 mm thick, lying end out | no photograph | L |
| Dress form | 1.58 m to the neck cap, 0.37 m across the shoulders | common form; no photograph | L |
| Changer's booth | ledge at 1.06 m, glass to 2.34 m, mullions about every metre, rate board 0.86 x 0.6 m | no photograph of a booth in the set | L |
| Restaurant table and chair | 0.7 x 1.1 m at 0.755 m; seat at 0.445 m, back to 0.9 m | Pagoda St 2025 (03) shows tables and plastic chairs outside at the east end (not these timber chairs) | L |


Measured in the model (workshop, `out/workshop/shopfront/stats.json`; see the sheets for the figures of the
build they were made from): triangles and items per shop at each level, build time, floor rectangles refused.
