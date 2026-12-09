# Facade references: hero shophouse

State as of 2026-12-09, branch `am-heroshophouse`. Current-state document.

Photographs are looked at and measured, never copied: no photo file, crop or trace is in this repository.
The look-only copies are on the branch `refs-lookonly` (never merged). Sheets that show a render beside
the photograph are written to `out/` and are not committed.

## The building

**71 Pagoda Street** (Kreta Ayer conservation area), three storeys, Late style. Upper-floor tenant at 71A:
an acupressure centre. Odd numbers are on the south-west side of the street (the Sri Mariamman Temple
side); the unit is taken to be the URA conserved-building plot with a 4.48 m frontage whose street corners
are (82.5, 294.7) and (78.6, 292.5) in the game frame. That match rests on counting plots from the New
Bridge Road end and could be one plot out (the neighbours are 4.5 to 4.9 m wide, so the scale would move
by under 9 %).

The task asked for a two-storey house with an attic. The photographs of Pagoda Street show three-storey
fronts on this side; the house built is the one in the photograph.

## Photographs used (look-only, on `refs-lookonly`)

| File on `refs-lookonly` | Commons title | Date | Licence | Author | What it gave |
|---|---|---|---|---|---|
| `set4/shop_signs/shop_signs_07.jpg` | [Singapore (SG), China Town, Pagoda Street -- 2019 -- 4505.jpg](https://commons.wikimedia.org/wiki/File:Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4505.jpg) | 2019-11-04 | CC BY-SA 4.0 | Dietmar Rabich | The whole first and second storey of no. 71 at about 6 m: every measurement of the upper front, the paints, the fixtures |
| `lamp_post/lamp_post_1.jpg` to `_3.jpg` | [Pagoda Street, Singapore, 2025 (01)](https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(01).jpg), [(02)](https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(02).jpg), [(03)](https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(03).jpg) | 2025-02-24 | CC BY-SA 4.0 | Bahnfrend | The street: three-storey Late fronts, eaves with fascia and gutter, the stalls that stand in front of the ground floors today |
| `set4/shop_signs/shop_signs_38.jpg` | [Pagoda Street Chinatown Singapore.jpg](https://commons.wikimedia.org/wiki/File:Pagoda_Street_Chinatown_Singapore.jpg) | 2026-01-10 | CC BY-SA 4.0 | kallerna | Street view towards South Bridge Road: roofs, party walls above the tiles |
| `set3/five_foot_way/five_foot_way_01.jpg` | [Five foot way in Chinatown, Singapore - 20121017.jpg](https://commons.wikimedia.org/wiki/File:Five_foot_way_in_Chinatown,_Singapore_-_20121017.jpg) | 2012-10-17 | CC BY 2.0 | see page | Walkway: piers, beam, ceiling, what stands in it |
| `set3/five_foot_way/five_foot_way_02.jpg` | [A five foot way in Singapore.jpg](https://commons.wikimedia.org/wiki/File:A_five_foot_way_in_Singapore.jpg) | 2006-12-31 | CC BY-SA 2.0 | Serge | Walkway floor and step |
| `set3/five_foot_way/five_foot_way_04.jpg` | [Singapore 2014-01-25 (12848733274).jpg](https://commons.wikimedia.org/wiki/File:Singapore_2014-01-25_(12848733274).jpg) | 2014-01-25 | CC BY-SA 2.0 | see page | Walkway with tiled floor |
| `set4/shop_signs/shop_signs_09.jpg`, `_10.jpg` | [Shophouses in Temple Street (15046353490)](https://commons.wikimedia.org/wiki/File:Shophouses_in_Temple_Street,_Chinatown,_Singapore_(15046353490).jpg), [(15046470198)](https://commons.wikimedia.org/wiki/File:Shophouses_in_Temple_Street,_Chinatown,_Singapore_(15046470198).jpg) | 2014-04-22 | CC BY-SA 2.0 | see page | Square-on rows: eave, top cornice and second-storey heads of the type, which the Pagoda Street photo cuts off |

No photograph in hand shows the ground floor, the five-foot way or the roof of no. 71. Those parts are built to
the type and are marked so in `HERO_MEASUREMENTS.md` and on the sheets.

## Street photographs (`set7/street` on `refs-lookonly`)

Fifty dated photographs of Chinatown streets (sources, dates and licences per file in
`set7/street/SOURCES.txt`). What each of those used gave:

| File | Date | Licence | What it gave |
|---|---|---|---|
| `Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4505.jpg` | 2019-11-04 | CC BY-SA 4.0 | The same photograph as `set4/shop_signs/shop_signs_07.jpg`. Read again for the neighbours: no. 73 ochre wall `#e5b43a`, teal shutter frames `#17907c` with crimson panels `#b3262b`, purple capitals and archivolts `#8d3f79`; no. 75 white with red archivolts; no. 69 the same pink and white as no. 71. The wall paint of no. 71 from the photograph's light pixels: the pinkish ones against the neutral ones run (1.00, 0.95, 0.95), a very pale pink, `#f4e7e6` beside trim `#f3f2ee`. Also the thin pale wire drops beside the right party pilaster and the blue cable down the left edge, and the red-brown of the joinery (`#75362c`) against cream panels (`#e6e5d2`) |
| `Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4504.jpg` | 2019-11-04 | CC BY-SA 4.0 | The street at eye level the same day: the ground storeys stand behind market kiosks (why no photograph shows this unit's shopfront); the flat overcast light used for the photo-angle render |
| `Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4507.jpg` | 2019-11-04 | CC BY-SA 4.0 | Upper fronts across the street: shutters standing at odd angles, the eave and gutter line, banners on pilasters, a condenser on a bracket at first-floor level, swan-necked downpipes |
| `Singapore_(SG),_China_Town,_Smith_Street_--_2019_--_4521.jpg` | 2019-11-04 | CC BY-SA 4.0 | Services on a real front from below: bundles of pale cables clipped along the first-floor beam with floodlights and junction boxes on it, a hopper head and grey downpipe (the `cable-bundle` fixture) |
| `Five_foot_way_in_Chinatown,_Singapore_-_20121017.jpg` | 2012-10-17 | CC BY 2.0 | A walkway: pier capitals and bases, black joists between white beams, surface conduit and spotlights, hand-height scuffs and grey grime on white piers (the grime bias on piers and walkway walls), granite edging |

## Pagoda Street, plot by plot

The whole street is built by the hero method (`src/game/facades/hero/units/pagodaStreet.ts`, switch
`?hero=street`). `along` is metres along the street from the South Bridge Road end (about 80) to the New
Bridge Road end (about 270). Confidence: **H** measured; **M** design and paints read by eye from the dated
photograph named (not pixel-sampled: the photographs are in sun and oblique); **L** inferred, no photograph
of those fronts in hand. Which plot inside a row carries which paint is L throughout: the photographs are
taken along the street and show no house numbers.

| Side | along (m) | Row | Read from | Conf. | Levels used: first floor, second floor, eave (m) |
|---|---|---|---|---|---|
| north (even) | 76 to 113 | wide plots at the South Bridge Road end | no photograph in the set | L | 3.3, 6.7, 9.9 (typical) |
| north | 113 to 136 | white fronts towards Trengganu Street | `Pagoda_Street,_Singapore,_2025_(03).jpg` (2025-02-24), far left | L | 3.3, 6.6, 9.7 (estimate) |
| north | 136 to 181 | painted row by the heritage centre: turquoise with white shutters; white with magenta shutters and blue brackets (2025); white with green, ochre with teal, blue with yellow, teal with white, cream with red (2019) | `Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4507.jpg` (2019-11-04); `..._2025_(03).jpg` (2025-02-24) | M | 3.3, 6.6, 9.7 (estimate) |
| north | 181 to 208 | pale fronts east of the cream row | `..._2025_(01).jpg` (2025-02-24), beyond the cream row | L | 3.2, 6.4, 9.4 (estimate) |
| north | 208 to 262 | cream row by the station: arched openings on both upper storeys, white louvred shutters, all shut | `..._2025_(01).jpg` (2025-02-24); `..._2019_--_4504.jpg` (2019-11-04) | M | 3.5, 7.1, 10.5 (estimate) |
| north | 262 to 274 | pale green corner with dark green shutters | `..._2025_(01).jpg`, left edge | M | 3.5, 7.1, 10.5 (estimate) |
| south (odd) | 76 to 116 | east end beside the temple | no photograph in the set | L | 3.3, 6.7, 9.9 (typical) |
| south | 116 to 146 | pink fronts at Trengganu Street, dark green louvred shutters | `..._2025_(03).jpg`, right | M | 3.6, 7.3, 9.6 (estimate; the photograph suggests two storeys, built as three) |
| south | 146 to 170 | cream fronts with orange pilasters and pale yellow shutters | `Pagoda_Street_Chinatown_Singapore.jpg` (2026-01-10), right | M | 3.3, 6.5, 9.3 (estimate; the real fronts have a parapet, built with an eave) |
| south | 170 to 196 | cream Late row | `..._2025_(02).jpg` (2025-02-24), right | M | 3.4, 6.9, 10.2 (estimate) |
| south | 196 to 208 | orange front with white trim; red front with white casements | `..._2025_(02).jpg`, right | M | 3.3, 6.8, 10.0 (estimate; the red building is plain and modern in the photograph) |
| south | 208 to 229 | nos. 69, 71, 73, 75 | `..._2019_--_4505.jpg` (2019-11-04): measured | H | 3.26, 6.80, 10.0 (measured; to re-check: the photograph is from 2019 and the 2025 views suggest repainting) |
| south | 229 to 274 | grey and pink fronts towards New Bridge Road | `..._2019_--_4504.jpg`, `..._2025_(01).jpg`, right | L | 3.3, 6.6, 9.8 (estimate) |

Storey levels: only the measured row's are real. The others are judged from proportions in oblique
photographs against the measured row and could be 0.4 m out; none is the old kit's 4.2 m and 3.6 m.
A square-on photograph of each row (or the owner's own) would replace them.

`Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4515.jpg` is South Bridge Road, not Pagoda Street:
not used.

## Web references

Searched 2026-12-09. The session could reach search results but not the pages themselves (the hosts were
not reachable from the build machine), so every entry below is **a link returned by a search, with the
search engine's summary; the page was not opened**. Numbers quoted from them are marked as such where used.

### This unit and its row

| Link | What it is | What the search summary said |
|---|---|---|
| https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/ktay-00195/ | URA conservation portal, 71 Pagoda Street | Chinatown, Kreta Ayer conservation area; Historic District guidelines apply |
| https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/ktay-00194/ | URA portal, 69 Pagoda Street | neighbour record |
| https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/ktay-00196/ | URA portal, 73 Pagoda Street | neighbour record |
| https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/ktay-00339/ | URA portal, 75 Pagoda Street | same row |
| https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/ktay-00272/ | URA portal, 67 Pagoda Street | same row |
| https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/ktay-00106/ | URA portal, 65 Pagoda Street | same row |
| https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/ktay-00226/ | URA portal, 61 Pagoda Street | same row |
| https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/ktay-00329/ | URA portal, 72 Pagoda Street | even side |
| https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/ktay-00238/ | URA portal, 70 Pagoda Street | even side |
| https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/ktay-00125/ | URA portal, 74 Pagoda Street | residential fronts: "timber casement windows flanking a double-leafed timber door" |
| https://www.ura.gov.sg/Corporate/Guidelines/Conservation/-/media/6DD009BB28BD45D6A1E12DDD814323F9.ashx | URA list of restored conserved buildings, Kreta Ayer | lists 71 Pagoda Street |
| https://commons.wikimedia.org/wiki/File:Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4504.jpg | Commons, the frame before 4505 | same photographer and day; may show the ground floor near no. 71 |
| https://commons.wikimedia.org/wiki/File:Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4515.jpg | Commons, same series | shows South Bridge Road, not this street |
| https://commons.wikimedia.org/wiki/Category:Pagoda_Street,_Singapore | Commons category, 37 files | the place to look for more views of no. 71 |
| https://commons.wikimedia.org/wiki/Category:Chinatown_Heritage_Centre,_Singapore | Commons category, 48 Pagoda Street | the even side |
| https://www.wikidata.org/wiki/Q7124398 | Wikidata, Pagoda Street | coordinates |
| https://www.fresha.com/lvp/chinese-accupressure-centre-zhong-hua-zhi-ya-tui-na-zhong-xin-pagoda-street-YKb9or | Booking listing of the tenant at 71A | acupressure and tuina, weekdays 11:00 to 20:00 (so the first-storey room is lit into the evening) |
| https://www.streetdirectory.com/sg/71b-pagoda-street-059230/1_2202.html | Street directory, 71B Pagoda Street | the house has 71, 71A and 71B: two upper floors |
| https://opengovsg.com/corporate?page=2&street=PAGODA+STREET | Company registry by street | a book store registered at no. 71 in 1974; today's ground-floor tenant not found |
| https://www.edgeprop.sg/property-news/conservation-shophouse-pagoda-street-sale-15-mil | News, 72 Pagoda Street for sale (2024) | "three-storey plus attic" |
| https://sg.finance.yahoo.com/news/shophouse-pagoda-street-sale-22-082444513.html | News, 52 Pagoda Street | three-storey |
| https://eatbook.sg/chagee-pagoda-house/ | Article, tea house at 45 to 51 Pagoda Street (2025) | places the odd numbers on the mural side of the street |
| https://www.roots.gov.sg/places/places-landing/Places/surveyed-sites/37-Pagoda-Street | Roots surveyed site, 37 Pagoda Street | history |
| https://www.roots.gov.sg/places/places-landing/places/surveyed-sites/34-pagoda-street | Roots surveyed site, 34 Pagoda Street | "bright red wooden shutters and clean cream-coloured walls" |
| https://www.roots.gov.sg/places/places-landing/places/museums/chinatown-heritage-centre | Roots, Chinatown Heritage Centre | 48 Pagoda Street, three shophouses |
| https://www.roots.gov.sg/Collection-Landing/listing/1191008 | Roots collection, "The Pagoda Street Bazaar" | dated street photograph |
| https://roots.gov.sg/Collection-Landing/listing/1191500 | Roots, night view of the bazaar | night reference |
| https://www.roots.gov.sg/Collection-Landing/listing/1193553 | Roots, night view | night reference |
| https://www.roots.gov.sg/Collection-Landing/listing/1190576 | Roots, night view | night reference |
| https://www.roots.gov.sg/Collection-Landing/listing/1555528 | Roots, "Pagoda Street, Chinatown" | historic view |
| https://www.roots.gov.sg/Collection-Landing/listing/1190373 | Roots, "Chinese shophouses in Chinatown" | historic fronts |
| https://www.nas.gov.sg/archivesonline/photographs/record-details/613c353d-1162-11e3-83d5-0050568939ad | National Archives, "Pagoda Street in Chinatown" | dated photograph |
| https://www.nlb.gov.sg/main/image-detail?cmsuuid=b9d19e89-75f2-4d82-bf45-75418429e1c8 | National Library, "Pagoda Street, 1975: general view [2]" | the row before restoration |
| https://eresources.nlb.gov.sg/infopedia/articles/SIP_321_2005-01-11.html | Infopedia, Pagoda Street | shophouses built along the street from 1843 |
| https://en.wikipedia.org/wiki/Pagoda_Street | Wikipedia | the street and its name |

### Conservation guidelines and shophouse elements

| Link | What it is | What the search summary said (used as marked) |
|---|---|---|
| https://www.ura.gov.sg/guidelines/conservation/historic-districts/ | URA conservation guidelines, Part 2, Historic Districts | roof of "small size, V-profile, unglazed, natural colour clay roof tile"; original profile, pitch, height, party wall and eaves projection kept; original windows kept and restored |
| https://www.ura.gov.sg/conservation/conservation-resources/understanding-the-shophouse/ | URA, Understanding the Shophouse | the six styles; party walls carry the load; Late style 1900 to 1940 |
| https://www.ura.gov.sg/Corporate/Guidelines/Conservation/Conservation-Guidelines/Part-1-Overview/Understanding-The-Shophouse | same, older address | tile ends at the eave "often covered with a timber fascia complete with galvanised iron gutters and downpipes" (the eave built here) |
| https://www.ura.gov.sg/Corporate/Guidelines/Conservation/Conservation-Guidelines/Part-1-Overview/Understanding-The-Shophouse/Front-Facade | URA, front facade elements | "casement windows with timber shutters, louvred shutters hinged on the timber window frames" (how the leaves are hung here) |
| https://www.ura.gov.sg/Corporate/Guidelines/Conservation/Conservation-Guidelines/Part-2-Planning-Parameters-and-Restoration-Guidelines/Historic-Districts_1/Restoration-Guidelines_1/Five-Foot-Way/Floors | URA, five-foot-way floors | traditional finishes: cement screed, terracotta and clay tiles, cement terrazzo, mosaic, marble-chip terrazzo, granite slab; no high gloss |
| https://www.ura.gov.sg/guidelines/conservation/residential-historic-districts/ | URA, Residential Historic Districts | walkway level to match the neighbours; a ramp where the step is under 175 mm, no steeper than 1:10 |
| https://www.ura.gov.sg/guidelines/conservation/secondary-settlement/ | URA, Secondary Settlements | condensers at the rear or screened; pastel base colours, no black |
| https://www.ura.gov.sg/guidelines/conservation/hd-envelope-control-guidelines/ | URA, envelope control | storey counts are set on the conservation plans |
| https://www.ura.gov.sg/guidelines/conservation/signs-in-conservation-areas/ | URA, signs in conservation areas | projecting sign at most 600 mm wide, brackets at most 200 mm, 2.5 m headroom, within the pilaster (the blade sign here is 620 mm, as measured) |
| https://www1.bca.gov.sg/docs/default-source/docs-corp-regulatory/outdoor-advertising/gl_ura_conservation_guidelines.pdf | URA signage guidelines (2011), hosted by BCA | sign locations and sizes |
| https://www.ura.gov.sg/conservation/conservation-resources/do-it-right-guides/ | URA Do-It-Right guides | index |
| https://isomer-user-content.by.gov.sg/467/d9d642db-7393-4c0c-9fef-61f7ff30ebe8/20260408_Your%20Shophouse%20Do%20It%20Right.pdf | "Your Shophouse: Do It Right" (April 2026) | element guide |
| https://isomer-user-content.by.gov.sg/467/1f476155-d74a-40e6-9d61-bbf888b388d6/YourShophouseDoItRightMay2022.pdf | same, May 2022 | element guide |
| https://www.readkong.com/page/your-shophouse-do-it-right-our-shared-heritage-a-quick-4864590 | mirror of the guide | readable copy |
| https://www.ura.gov.sg/guidelines/circulars/dc23-09/ | URA circular, revised guidelines (2023) | revision notice |
| https://isomer-user-content.by.gov.sg/467/ef9b0ee3-0f59-4cae-afb6-d0788f6af85d/URA_PB_2023_09-CUDG_Appendix%201.pdf | appendix to that circular | revised text |
| https://www.ura.gov.sg/guidelines/archived-circulars/dc01-03/ | URA circular (2001) | exhaust fans at the rear |
| https://www.ura.gov.sg/guidelines/conservation/additions-alterations/ | URA, additions and alterations | adding or moving air-conditioning needs permission |
| https://www.thehomelook.com/resources/tools/tool-ura-guidelines.pdf | copy of older URA guidelines | element tables |
| https://www.scribd.com/doc/251802327/Ura-Roof-Conservation | copy of URA roof guidelines | roof |
| https://www.singaporestandardseshop.sg/Product/GetPdf?fileName=190502164715CP+94-2002_Preview.pdf&pdtid=edfe8ad2-3476-4da4-ab87-2ac92e0f9486 | Singapore Standard CP 94:2002 preview | clay tile roofs of 15 degrees or more; a clause on conservation V tiles |
| https://www.tsh.com.sg/product/convervation-clay-roof-tile/ | supplier page, conservation clay roof tile | tile sizes (not read) |
| https://www.roots.gov.sg/learn/stories/singapore-shophouses/story | Roots, The Singapore Shophouses | frontage 16 to 18 ft, depth about 80 ft; party walls "normally protrude approximately 30 cm above the roof" (the 0.3 m upstand built here) |
| https://en.wikipedia.org/wiki/Five-foot_way | Wikipedia | nominal 5 ft, real widths vary |
| https://en.wikipedia.org/wiki/Shophouse | Wikipedia | general |
| https://remembersingapore.org/2016/05/07/from-villages-to-flats-part-3/ | article | 1955 Master Plan: frontage of 20 ft or less, depth 60 to 70 ft |
| https://ufdcimages.uflib.ufl.edu/uf/e0/04/38/63/00001/guan_t.pdf | thesis, University of Florida, on the Singapore shophouse | 4 m ceilings; likely plans and sections |
| https://orca.cardiff.ac.uk/109028/12/109028%20DEC%20PAGE%20REMOVED.pdf | thesis, Cardiff, shophouse ventilation and light | a three-storey Chinatown case study, probably measured sections |
| https://www.spafajournal.org/index.php/spafa1991journal/article/download/325/317 | SPAFA Journal (1991), shophouse evolution 1840 to 1940 | plans |
| https://www.tatlerasia.com/homes/architecture-design/malayan-shophouses-urban-identity-malaysia-singapore | magazine article | encaustic and tessellated tiles in five-foot ways |
| https://www.zeroabsd.com/guides/shophouse-space-diligence-singapore.html | property guide | ground storey 4 to 5 m, upper 3.2 to 4 m (low confidence) |

### Looked for and not found

Measured drawings of any Pagoda Street house; the storeys, style and date URA records for no. 71; the
tile, slat, baluster and column sizes in the guidelines; today's ground-floor shopfront of no. 71; a
photograph of its five-foot way, roof or rear. The pages above that would settle these should be read
first when a session can reach them: the URA portal pages for nos. 69 to 73, the Commons category, the
2026 Do-It-Right guide, the two theses.

Nothing from Google Maps, Street View or Places was used.
