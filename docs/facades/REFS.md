# Hero shophouse: references

State as of 2026-12-09, branch `am-heroshophouse`. Current-state document: change the text, don't append history.

Photographs are looked at and measured, never copied into the game. The review sheets under
`docs/facades/shots/hero/` carry small crops of one photograph (4505 below) beside the renders, with its
credit printed on the sheet; no photograph file is in the repository. The photographs are read from the
look-only branch `refs-lookonly` (`set7/street`, `set4/shop_signs`, `set3/five_foot_way`).

## The building

**71 Pagoda Street**, Kreta Ayer conservation area: three storeys, Late style, three bays, arched
first-storey French windows with fanlights behind a timber balustrade, flat-headed second-storey
windows, composite capitals, a dentil and modillion string course, tiled eave. In 2019 its upper floor
was let to an acupressure centre (blue light box "71A"). Its neighbours in the same photograph are
no. 69 (same pink and white), no. 73 (ochre, teal and crimson shutters, purple capitals) and no. 75
(white with red archivolts): the same builder's row, so the method's first test of "one elevation, other
owners' paint".

## Photographs used

| File in `refs-lookonly` | What | Date | Licence | Used for |
|---|---|---|---|---|
| `set7/street/Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4505.jpg` | [Commons: Singapore (SG), China Town, Pagoda Street -- 2019 -- 4505](https://commons.wikimedia.org/wiki/File:Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4505.jpg), Dietmar Rabich | 2019-11-04 | CC BY-SA 4.0 | The one close photograph of no. 71: every measured point, every paint colour, the fixtures (light box, floodlights, junction box, downpipes, wires), the neighbours' paint. Camera fitted from 14 points (below). Crops on the sheets |
| `set7/street/Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4504.jpg` | [Commons, same series, 4504](https://commons.wikimedia.org/wiki/File:Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4504.jpg) | 2019-11-04 | CC BY-SA 4.0 | The street at eye level the same day: the ground storeys of Pagoda Street stand behind market kiosks, which is why no photograph shows this unit's shopfront; overcast light used for the matching renders |
| `set7/street/Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4507.jpg` | [Commons, same series, 4507](https://commons.wikimedia.org/wiki/File:Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4507.jpg) | 2019-11-04 | CC BY-SA 4.0 | Upper fronts across the street: shutters standing at odd angles, eave and gutter line, banners on pilasters, a condenser on a bracket at first-floor level, swan-necked downpipes |
| `set7/street/Five_foot_way_in_Chinatown,_Singapore_-_20121017.jpg` | [Commons: Five foot way in Chinatown, Singapore - 20121017](https://commons.wikimedia.org/wiki/File:Five_foot_way_in_Chinatown,_Singapore_-_20121017.jpg) | 2012-10-17 | CC BY 2.0 | Five-foot way: pier capitals and bases, black joists between white beams, surface conduit and spotlights, hand-height scuffs and grey grime on white piers, granite edging to the floor |
| `set7/street/Singapore_2014-01-25_(12848733274).jpg` | [Commons: Singapore 2014-01-25](https://commons.wikimedia.org/wiki/File:Singapore_2014-01-25_(12848733274).jpg) | 2014-01-25 | CC BY-SA 2.0 | A walkway in use: bicycle against the wall, clutter, tile floor, stained plaster at the foot of the walls |
| `set7/street/Chinatown_singapore2.JPG` | [Commons: Chinatown singapore2](https://commons.wikimedia.org/wiki/File:Chinatown_singapore2.JPG) | 2007-02 | CC BY-SA 3.0 | Carved signboard over a shop door seen along a five-foot way |
| `set7/street/Pagoda_Street,_Singapore,_2025_(01..03).jpg` | [Commons: Pagoda Street, Singapore, 2025 (01)](https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(01).jpg), (02), (03), Bahnfrend | 2025-02-24 | CC BY-SA 4.0 | The street in sun: shadow depth under eaves and cornices, colour of the clay tiles, how the rows read at 30 to 80 m (levels of detail) |
| `set7/street/Shophouse,_Smith_Street,_Singapore,_2025_(01).jpg` | [Commons: Shophouse, Smith Street, Singapore, 2025 (01)](https://commons.wikimedia.org/wiki/File:Shophouse,_Smith_Street,_Singapore,_2025_(01).jpg) | 2025-02-24 | CC BY-SA 4.0 | A corner block seen whole in sun: proportion of walkway, storeys and eave |
| `set7/street/Singapore_(SG),_China_Town,_Smith_Street_--_2019_--_4521.jpg` | [Commons, same series, 4521](https://commons.wikimedia.org/wiki/File:Singapore_(SG),_China_Town,_Smith_Street_--_2019_--_4521.jpg) | 2019-11-04 | CC BY-SA 4.0 | Services on a real front from below: bundles of pale cables clipped along the first-floor beam, floodlights and junction boxes on it, a hopper head and grey downpipe, a light-box blade sign on a pilaster |
| `set7/street/Chinatown_at_night,_Singapore.jpg`, `Chinatown,_Singapore,_at_night_-_20140214.jpg` | Commons (see `set7/street/SOURCES.txt`) | per file | per file | The streets after dark: warm light from the shops and lanterns against a blue sky |
| `set3/five_foot_way/five_foot_way_01..04.jpg` | see `set3/REFS.md` | per file | per file | Walkway floors and ceilings |
| `set4/shop_signs/*` | see `set4/REFS.md` | per file | per file | Signboards and light boxes (the sign system's references) |

Every file's source page, date and licence are in the `SOURCES.txt` or `REFS.md` beside it on `refs-lookonly`.

## Camera of the photograph (4505)

Fitted by least squares to 14 points read off the photograph (fanlight springings and crowns, capital
tops, three modillions, the shut leaf's corners, the baluster rails, the junction box) against the model:
position (-4.82, 2.35, 4.85) m in the unit's frame, looking at (0.82, 5.62, 0.20), vertical field of view
36.5 degrees on a 3:2 frame, rolled 10 degrees. Residual 11.6 px RMS on the 1280 px photograph, worst
16.5 px: about 7 cm at the wall. The same camera makes `hero_massing` and `hero_beside_photo`
(`tools/workshop/objects/heroShophouse.json`, shot `photo`, captured at 1500 x 1000).

## Paint colours read from the photograph

Overcast light, so the readings are close to the paint: wall pink `#f4e1e4`, mouldings `#f3f2ee`,
joinery red-brown `#75362c`, shutter panels and louvres cream `#e6e5d2`, inner casements `#eef0e8`,
pipes `#ecebf0`; no. 73 wall `#e5b43a`, shutters `#17907c` with `#b3262b` panels, capitals `#8d3f79`.

## Web sources

Found by search on 2026-12-09. The session's network could not open `ura.gov.sg` (host outside the
allowed list), so these are logged for a later pass and nothing in the model rests on them yet:

- URA, Understanding the Shophouse (the six facade elements, the styles): https://www.ura.gov.sg/conservation/conservation-resources/understanding-the-shophouse/
- URA, Planning Parameters and Restoration Guidelines for Historic Districts (five-foot way, roofs, windows): https://www.ura.gov.sg/guidelines/conservation/historic-districts/
- URA, Conservation Technical Handbooks (vol. 4 structure, vol. 5 doors and windows): https://www.ura.gov.sg/conservation/conservation-resources/conservation-technical-handbooks/
- URA and ICOMOS Singapore, Conservation Technical Handbook vol. 4, Structure (PDF): https://isomer-user-content.by.gov.sg/467/b499e764-d7c8-47fd-9efd-a1b9467784af/Volume-4-Structure.pdf
- URA, Your Shophouse: Do It Right (PDF, 2022): https://isomer-user-content.by.gov.sg/467/1f476155-d74a-40e6-9d61-bbf888b388d6/YourShophouseDoItRightMay2022.pdf
- URA circular on the release of handbook volumes 4 and 5: https://www.ura.gov.sg/guidelines/archived-circulars/dc19-15/

What the search summaries say and the model already follows: upper-storey windows are French windows
with internal balustrades or casements with timber shutters; pitched roofs carry unglazed natural clay
tiles; the five-foot way keeps its original height and its columns' design and size.

Still wanted: a measured drawing of a Late-style front (storey heights and the cornice profile to check
the photograph readings), and a photograph of this unit's ground storey without the kiosks.

## Data

- Plot frontage 4.48 m: URA Master Plan conserved-building footprints (`public/data/open/conserved_buildings.json`, Singapore Open Data Licence).
- House numbers on the map: OpenStreetMap address points in `public/data/pois.json` (nos. 69, 73, 75 Pagoda Street), used to place the unit for the in-game switch.
