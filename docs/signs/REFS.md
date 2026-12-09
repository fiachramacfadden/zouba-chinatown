# Shop signs: what real Chinatown signs are, and what the game builds

Code: `src/game/signs/` (`spec.ts` which sign a shop carries, `paint.ts` lettering and surfaces,
`build.ts` geometry, `materials.ts`, `fonts.ts`). Hardware atlas: `tools/workshop/bake/recipes/signkit.ts`.
Workshop entries: `tools/workshop/entries/sign*.ts` (scene in `tools/workshop/signScene.ts`).
Sheets: `docs/signs/shots/`. Fonts: `public/fonts/signs/`, subset by `tools/signs/subset.py`.

    python3 tools/signs/subset.py <dir of upstream .ttf>   # fonts -> public/fonts/signs, fontTable.json
    node tools/workshop/bake.mjs signkit                   # hardware atlas
    node tools/signs/proof.mjs "set=types&t=carved" out/signs/carved.png   # flat proofs of faces
    tools/signs/sheet.sh signCarved                        # captures + docs/signs/shots/signCarved.jpg
    node tools/signs/check.mjs                             # every sign string: script, typeface coverage, type counts

## 1. Sources

### Photographs studied (look-only; none is stored in this branch)

Wikimedia Commons, read from the `refs-lookonly` branch (`set4/shop_signs/`, with `lamp_post/`,
`set3/kiosk_goods/`, `set3/five_foot_way/`). The ones the sign types lean on:

| Page | Date | Licence | What it shows |
|---|---|---|---|
| https://commons.wikimedia.org/wiki/File:Lim_Chee_Guan_sign.jpg | 2013-03-29 | CC0 | bak kwa shop fascia from below: dark red board, brass channel letters about 80 mm deep carrying exposed neon tube, a smaller line of plain raised letters under them, spot lamp on the canopy edge, fluorescent tubes under the canopy, awning valance lettered in gold roman capitals with brush characters beside; a second board inside with gilt brush characters left to right |
| refs-lookonly set4/shop_signs/shop_signs_06.jpg (a Wikimedia Commons photograph of a bak kwa shop's vertical sign; its page is in that branch's set4/REFS.md) | 2005 | CC BY-SA 4.0 | vertical red light box, yellow brush characters with a dark outline, pale blue frame about 40 mm wide, round logo box above, fixed to the pilaster beside a downpipe |
| https://commons.wikimedia.org/wiki/File:Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4505.jpg | 2019-11-04 | CC BY-SA 4.0 | vertical blue light box on two arms, white stacked characters, English reading down the edge |
| https://commons.wikimedia.org/wiki/File:Temple_Street_shophouse.JPG | 2006-05 | CC BY 2.5 | tall painted board (about 0.6 x 3.6 m) on the corner pier at second-storey height: white brush characters on red, two columns of smaller trade characters, the English name one word per line in a serif, the house number at the foot; a white vertical board with stacked letters beside it |
| https://commons.wikimedia.org/wiki/File:Shops_along_South_Bridge_Road,_Singapore_-_20120103-02.jpg | 2012-01-03 | CC BY-SA 3.0 | raised black brush characters fixed straight to the plaster: two large on the parapet read right to left, a row of six on the frieze read right to left, a column of six down the wall between the windows; English painted in condensed sans capitals on the beam; four characters in a sunk panel on the pier of the five-foot way |
| https://commons.wikimedia.org/wiki/File:Shops_along_South_Bridge_Road,_Singapore_-_20120103-01.jpg, -03.jpg | 2012-01-03 | CC BY-SA 3.0 | the same row: vertical boards the height of a storey, red characters on white |
| https://commons.wikimedia.org/wiki/File:Mosque_Street,_Singapore,_2025_(04).jpg, (01) to (03) | 2025-02-24 | CC BY-SA 4.0 | today's restaurant row: vertical light boxes at every pier (white with red heavy sans characters and a red border, blue with white, yellow, orange), long printed fascia boards with heavy sans characters, a telephone number and italic English, small boxes stacked by floor |
| https://commons.wikimedia.org/wiki/File:Mosque_Street,_Dec_05.JPG ; File:Mosque_Street,_Singapore_-_20060531.jpg | 2005-12, 2006-05 | free use; CC BY 2.5 | the same street twenty years earlier: fewer, smaller boards, painted |
| https://commons.wikimedia.org/wiki/File:Shophouses_in_Temple_Street,_Chinatown,_Singapore_(15046353490).jpg, (15046470198) | 2014-04-22 | CC BY-SA 2.0 | whole fronts: fabric awnings with lettered valances, small boxes and boards on the beam, round projecting boxes |
| https://commons.wikimedia.org/wiki/File:Smith_Street,_Singapore,_2014.JPG, (02) | 2014-07-25 | CC BY-SA 4.0 | food street: boards and boxes under the glass canopy, vertical boards on the piers |
| https://commons.wikimedia.org/wiki/File:South_Bridge_Road,_Singapore,_2014_(01).JPG to (05) | 2014-07-25 | CC BY-SA 4.0 | cut letters and small boards on painted beams, vertical boards, boards on the upper facade |
| https://commons.wikimedia.org/wiki/File:Pagoda_Street_Chinatown_Singapore.jpg | 2026-01-10 | CC BY-SA 4.0 | kiosk and shop boards, banners |
| https://commons.wikimedia.org/wiki/File:S%27ban_Siew_Pow-_pastry_shop_in_Smith_Street_(16013977523).jpg | 2014-04-20 | CC BY-SA 2.0 | counter front with paper price notices |

### Web pages (read 2026-12-09)

Page fetching was blocked in the research session (the hosts did not resolve), so these were read
as search-result extracts only, not opened. Figures taken from them are marked (extract) below;
anything marked (estimate) has no source and was judged from the photographs.

| Page | What it gives |
|---|---|
| https://www.roots.gov.sg/ich-landing/ich/making-of-chinese-signboards | National Heritage Board: how carved boards are made, black panel with gold paint or leaf, the calligrapher's template, reading direction, the trade's decline |
| https://www.scmp.com/lifestyle/travel-leisure/article/3205098/inside-dying-art-chinese-signboard-making-meet-two-men-keeping-traditional-craft-alive-singapore | Yong Gallery: teak boards, incised ("concave") carving, lacquer last |
| http://navalants.blogspot.com/2018/11/signs-of-times-calligraphy-and.html | talk on signboards and their calligraphers: putty, tracing, leaf or paint, script and direction before and after the 1970s, CNC, PVC and acrylic substitutes |
| http://thecccentre.blogspot.com/2014/01/2014n.html | Zaobao 2014-01-27: Singapore sign calligraphers (谭恒甫, 吴纬若, 许允之) |
| https://mustsharenews.com/starbucks-chinese-signboard/ | a 2020s carved board on Smith St: Myanmar teak, gold foil, characters also on the columns |
| https://www.ura.gov.sg/guidelines/conservation/signs-in-conservation-areas/ | URA rules for signs on conserved shophouses |
| https://isomer-user-content.by.gov.sg/467/242dc2aa-2c5b-4eec-9a18-cc504de0f839/SignagesDoItRightFeb2015.pdf | URA "Signages: Do It Right" (2015), diagrams by shophouse style |
| https://www.figment.live/journal/sign-language-singapores-graphic-vernacular-in-jalan-besar/ | hand-painted Singapore shop signs: red brush Chinese with a shade over blue drawn-out sans English |
| https://atypi.org/presentation/singapore-gothic-discovering-singapores-typographic-vernacular-in-the-archives/ | "Singapore Gothic": hand-lettered English on signboards, 1940s to 1980s |
| https://silverkris.singaporeair.com/encounter/day-in-life/sign-writing-craft-worth-preserving-charmaine-chen/ | sign writing common until the 1980s, then vinyl |
| https://en.wikipedia.org/wiki/Singapore_Chinese_characters | Singapore's 1969 table of 502 simplified characters; the PRC set adopted in 1976 |
| https://medium.com/invisibledesigns/in-search-of-hong-kongs-traditional-calligraphic-signs-f2c00711739e | kaishu the usual sign script, heavy Beiwei kaishu for weight (Hong Kong) |
| https://uxdesign.cc/why-is-the-univers-font-all-over-china-aaf66cd25a49 ; https://fonts.google.com/knowledge/type_in_china_japan_and_korea/type_classification_in_cjk_chinese | heavy Hei as the stock sign face; Song, Hei, Kai |
| https://en.wikipedia.org/wiki/Channel_letter ; https://www.signmedia.ca/leds-the-challenges-of-illuminating-channel-letters/3/ | channel letter kinds and return depths |
| https://signsofthetimes.com/hot-spots-and-shadows/ ; https://www.signs101.com/threads/streaky-lighting.124257 | light-box depth, lamp spacing, hot spots and bands |
| https://www.banners.com/c/banner-grommet-placement-explained-spacing-strength-and-installation-best-practices | banner hems and eyelet spacing |
| https://www.chairish.com/product/7769108/vintage-chinese-shop-sign-with-gilt-calligraphy-on-lacquered-ground | an antique carved board with stated size (China-made) |
| https://www.roots.gov.sg/Collection-Landing/listing/1053748 | National Collection: a tea merchant's shop sign, early 20th century |

## 2. What real signs are

**Where they sit on a shophouse.** URA allows signs on the main beam over the five-foot way, on the
second-storey pilaster (projecting), above the front door no wider than the door, in the transom
panel, inside the five-foot way, and on gable and rear walls; a projecting sign is at most 600 mm
wide on a bracket of at most 200 mm, and a hanging sign clears the five-foot way by 2500 mm
(extract). The photographs agree: the carved board hangs over the door inside the five-foot way or
on the beam; fascia boards and boxes run along the beam; vertical boards and boxes stand off the
pier at second-storey height; old firms write their name down the pier itself.

| Type | Made of | Size seen | Lettering | Colours | Light |
|---|---|---|---|---|---|
| 1 Carved board (招牌, 牌匾) | teak plank 25 to 50 mm, characters incised, gilded, the whole lacquered; moulded frame (extract) | 1.7 x 0.62 m and 2.1 x 1.07 m are dealer examples (extract); sized to the frontage | brush kaishu, often heavy; right to left and traditional before the 1970s; small columns at the sides for date and donor with a red seal (extract) | black ground with gold characters the norm; dark red and red-brown grounds (extract) | none of its own; a tube or spot lamp over it |
| 2 Painted fascia | sheet steel, later aluminium, on a timber frame; signwriter's enamel, vinyl after the 1980s | full width of the beam, 0.5 to 0.8 m high (photos) | Chinese brush characters large with a drop shade, English beneath or beside in drawn-out sans capitals; border line (extract, photos) | red characters on white or cream, blue or black English; white on red, green, blue | tubes under the canopy |
| 3 Light box | aluminium frame 40 to 50 mm wide, 200 to 300 mm deep, acrylic face in sheets about 1.2 m wide, printed or vinyl lettering (extract, photos) | as the fascia | heavy Hei or Song, some brush; telephone numbers, italic English (photos) | white or yellow face with red; red with yellow or white; blue with white | fluorescent tubes the long way, visible as bands when spaced over twice their distance from the face (extract) |
| 4 Raised letters | brass or steel channel letters with returns of 75 to 130 mm, or flat-cut acrylic 3 to 20 mm on studs; old ones cast cement or cut timber on the plaster (extract, photos) | cap height 0.25 to 0.6 m | brush characters on old fronts, serif or sans capitals on new ones | brass, black, white | exposed neon on old channel letters, halo or face lit now |
| 5 Vertical projecting sign | a box or a painted board, double-sided, on two arms or on a pole bracket | 0.45 to 0.6 m wide, 1.5 to 3.6 m tall (photos; URA limit 600 mm) | characters stacked, trade in smaller columns, English one word per line, number at the foot | red on white, white on red or blue, yellow | as a light box |
| 6 Pillar signs | paint or cut characters in a sunk panel on the pier; glazed tiles; small plaques at the door | panel 0.3 x 1.2 to 1.6 m (photos, estimate) | the firm's name stacked, brush | black or red on the plaster, gold on black | none |
| 7 Valance and banners | awning canvas with a 200 to 300 mm valance; 440 gsm PVC banner, welded hem, eyelets at the corners and every 600 to 1000 mm (extract) | valance the width of the awning | roman or sans capitals with brush characters, repeated | white or gold on dark red, green, blue | none |
| 8 Small signs | paper, card, acrylic, stickers | A4 to A3 | marker, printed sans | yellow price cards with red, white notices | none |

**Traditional and simplified.** Boards made before the 1970s are in traditional characters and read
right to left; Singapore simplified in 1969 and took the PRC set in 1976, and later signs go either
way (extract). In the game's data 21 of the 102 Chinese shop names (88 surveyed, 14 invented for Smith St) are in traditional characters, one
uses the Japanese forms (蜀郷坊, 大阪焼肉), and none mixes the two sets: `node tools/signs/check.mjs`
checks every string. 日昇海鲜 keeps 昇, a name variant used with simplified text.

## 3. Typefaces

Nineteen faces are bundled as subsets (954,948 bytes in all; sources and licences in
`public/data/open/SOURCES.md`). A line is always set in ONE face that has every character of it
(`fonts.ts faceFor`), never a mix. The strips in each sheet show the game's own sign texts in the
candidates.

| Role | Face (id) | Why |
|---|---|---|
| Traditional carved and painted boards, kaishu | Yuji Syuku (`kaiTrad`) | a written brush kaishu with real pressure in the strokes, closest of the candidates to the Temple St and South Bridge Rd characters; it covers every traditional name but two (雞, 鄉) |
| Traditional, heavy | Zen Antique (`antique`) | heavy, slightly archaic strokes, the nearest open face to the thick Beiwei-style sign kaishu; used for some boards and for raised characters on plaster |
| Kaishu with full coverage | LXGW WenKai TC Bold (`kai`) | the only kai face covering all 348 characters, so it sets the names the two above cannot; a pen kai, lighter than a signwriter's, so it is cut with a heavier stroke |
| Brush for simplified names | Ma Shan Zheng (`brush`), Zhi Mang Xing (`xing`, running hand, a few) | brush sign faces, simplified only (33 traditional characters missing), so never used on traditional boards |
| Modern Hei | Noto Sans SC Black (`hei`) | the stock heavy sans of printed boxes and banners (Mosque St) |
| Modern Song | Noto Serif SC Black (`song`) | heavy Song for printed boards and cut letters |
| Display | ZCOOL QingKe HuangYou (`deco`), ZCOOL XiaoWei (`wei`) | a condensed display face for a few modern boxes; a light classical face kept for cafes |
| Hangul | Noto Sans KR Bold (`kr`) | two Korean names |
| Signwriter's gothic | Oswald SemiBold (`gothic`) | narrow drawn-out capitals like the painted English on the South Bridge Rd beam |
| Condensed sans | Archivo Narrow Bold (`cond`) | second lines, notices |
| Grotesque | Libre Franklin Bold (`grot`) | printed boxes |
| Classic serif | Libre Baskerville Bold (`serif`), Cinzel SemiBold (`roman`) | serif shop names; roman capitals for carved boards and valances (as on the bak kwa shop's valance) |
| Didone | Playfair Display Bold (`didot`) | bars, hotels, boutiques whose records ask for it |
| Slab, scripts | Alfa Slab One (`slab`), Kaushan Script (`script`), Yellowtail (`script2`) | price cards; the four records lettered in script |

Not used: Liu Jian Mao Cao (cursive, unreadable at sign size and not seen in the photographs),
Long Cang (close to Zhi Mang Xing), Noto Serif/Sans TC (44 simplified characters missing; the SC
files cover both sets), Dela Gothic One (56 characters missing), Barlow Condensed, League Gothic,
Anton, Bebas Neue (closer to posters than to sign painting), Pacifico. No open clerical (lishu)
face with traditional coverage was found, so there are no lishu boards.

A canvas draws a fallback face silently when a font has not loaded. `fonts.ts` therefore loads the
nineteen files itself and refuses to report ready until each one is in `document.fonts` and
measures to the advance widths recorded from the file (`fontTable.json`); the workshop entries
throw rather than draw, and the game keeps the old flat boards until the fonts are in.

## 4. The sign types as built

Numbers are measured by the workshop and repeated in each sheet. Every face is one texture set
painted at run time (albedo with the lamp pattern in alpha, normal, ORM) plus the shared detail
tile close up: 4 samplers; hardware is the one shared `signkit` set: 4 samplers.

| # | Type | Sheet | Geometry | Surface |
|---|---|---|---|---|
| 1 | Carved board | `shots/signCarved.jpg` | board 50 mm thick in a mitred ogee frame, tilted 6 degrees forward on two iron foot brackets, held by two hooked stays through eye bolts; optional tube batten on conduit arms | lacquer with grain and age crackle, 9 mm V-cut characters, gold leaf over red bole, thinning on the arrises and dulling with age, dirt in the cuts, dust on the top |
| 2 | Painted fascia | `shots/signFascia.jpg` | sheet on battens 34 mm deep with a folded edge trim, two strap brackets with bolts to the wall, optional tube batten (which lights the wall round it at night) | signwriter's enamel: one-coat lettering running thin, drop shade, border line; chalking from the top down, sheet joints; paint lost in patches where water gets behind it (edges, joints, round the screws), rust blooms and long runs below the screws; old cut vinyl peeled in pieces leaving the unfaded ghost of the letter and a rim of adhesive; dirt streaks, droppings on the top edge |
| 3 | Light box | `shots/signLightbox.jpg` | aluminium box 180 mm deep (tubes) or 120 mm (LED), 42 mm face frame with a retaining lip, flashing over the top, two angle brackets and bolts, conduit from the wall into one end, the lamp flex looping to a junction box and a feed clipped up the wall | acrylic sheets about every 1.22 m, each weathered on its own (one sometimes a newer replacement); sun fade (red to salmon, yellow to cream), yellowing, a dust film, streaks from under the flashing, droppings, cleaning scratches; vinyl lettering shrunk and chipped on old boxes, printed on new. Night: the light behind the face is computed from the lamps (`weather.ts lampField`): fluorescent tubes 75 mm behind the face at about 260 mm pitch, line sources D/(D^2+d^2), dark at the lampholders, blackened ends and a failing tube on old boxes; LED modules 45 mm behind at 150 mm, point sources, each a soft hot spot; the frame returns and the joint stiffeners shade the face; insects lie as silhouettes along the bottom; the box lights the wall round it (additive card) |
| 4 | Raised letters | `shots/signLetters.jpg` | every letter a solid (face and returns) built from the traced outline of the painted lettering: brass channel letters 60 mm deep, flat-cut letters 12 to 20 mm on 15 mm studs, cast characters 25 mm proud on the plaster; panel with an edge trim. Old shops' brass letters carry exposed neon: 12 mm tube bent along the stroke centres (the lettering thinned to its skeleton), 22 mm off the face on glass supports, ends turned down to electrode housings | brass tarnishing with age, painted panel or plaster with rain stain under each letter and a contact shadow behind it, dirt streaks; night: neon burning (old shops), spot-lamp wash and halo (modern metal), lit faces (acrylic) |
| 5 | Vertical projecting sign | `shots/signVertical.jpg` | double-sided. Box: 160 mm thick, framed both faces, cap, two square-tube arms on bolted wall plates, conduit, its feed looping to a junction box and clipped down the pier. Board: 30 mm board in a trim, hung by two eyes from an iron bar with a raking stay, tied back at the foot | as the light box, or as the painted fascia; characters stacked and spaced to the height, English a word per line beneath, or its letters stacked where there is no Chinese name |
| 6 | Pillar signs | `shots/signPillar.jpg` | paint: a face on the pier; tile: glazed tiles 9 mm proud with a rounded edge; plaque: 5 mm plate on four stand-off caps | thin paint on rough plaster worn away low down; tiles with grout, crazing, tone differences; acrylic plate |
| 7 | Valance and banner | `shots/signValance.jpg` | valance: a scalloped strip hanging from the awning's edge with a slight wave; banner: a sheet bellying between four cord ties, eyelets in the hem | woven canvas faded by the sun, dirt along the hem, black mildew speckle where water lingers, droppings; coated PVC with fold creases holding grime |
| 8 | Small signs | `shots/signSmall.jpg` | cards that curl at the corners, taped; a cardboard sign on a cord and hook | paper and corrugated card, the print and marker faded by the sun (red first); opening hours, a "we accept" card with invented payment marks, price cards, "closed" |

Weathering and lamps are shared by the types (`src/game/signs/weather.ts`): the lamp field behind a
light box, sun fade by pigment, droppings (a chalky splat with a dark core, ragged rim, flecks and a
run below), insects, cleaning scratches, rain streaks (sparse, clustered, each its own length),
a dust film and tropical mildew. Hardware (`signkit`): mill aluminium greyed with dust on its upper
faces and grime in its lower edges; a black PVC cable finish.

`shots/row.jpg` shows eight neighbouring shopfronts on Mosque Street in the game itself, before and
after, by day and by night, with the district numbers.

## 5. Which shop gets which sign

`spec.ts mainSign` reads the shop record (trade, Chinese and English name, colours, the surveyed
mount, whether it is lit, its lettering style) and picks the main sign:

- a name in traditional characters (or an old trade whose name has no simplified character) on a
  dark or red ground with gold lettering: carved board, right to left when traditional;
- such a name on a pale ground mounted on the facade: cast characters on the plaster, right to left;
- records marked lit, and convenience shops, clinics, pharmacies and the like: light box;
- provision shops, eating houses, tailors, hardware and other old trades: hand-painted fascia;
- hotels, bars, offices, cafes and shops lettered in English: mostly raised letters, some boards and boxes;
- restaurants with a simplified Chinese name: printed boxes and vinyl boards as on Mosque St, some cut letters, some painted.

`secondarySigns` adds the vertical sign where the survey recorded a projecting sign, the valance
where the name was on an awning, the name down the pier for carved-board shops and some old trades
(a door plaque for some others), and the notices at the door of open shops. Counts per type are in
the table printed by `node tools/signs/check.mjs` and, for the built district, in `shots/row.jpg`.

Shop names are exactly those of the records. Nothing else is invented on a name sign: no telephone
numbers, unit numbers or trade lines (the records hold none), and "Est." only where the record has it.

## 6. In the game: levels of detail and cost

`layer.ts`. Far (beyond 22 m): the far level of every sign merged into two meshes per 64 m ground
cell (faces, hardware); all faces share one atlas of 2048 x 2048 painted a few faces a frame after
the world is up. Paper notices and door plaques have no far level. Near: a sign within 22 m gets
its own textures at 140 px/m and its level-1 geometry, within 7 m at 300 px/m and level 0; a face
is painted in steps of about 3.5 ms a frame and its textures are freed when the player moves on.
The low tier has no close-up level and a 1024 x 2048 atlas. The measured totals, before and after,
are printed on `shots/row.jpg` and in the last section of this file.

At most 4 samplers per material (face: albedo, normal, ORM, detail; hardware: the same four of
`signkit`), within the limit of 5.

## 7. Numbers

Measured in the running game by `tools/signs/row.mjs` (whole district build, software renderer;
`shots/row.jpg` prints the same figures) and in the workshop (per sign).

**Signs in the district: 2,706** (before: 708 flat boards and 90 blade boxes). By type: carved 12; painted fascia 108, vinyl fascia 103; light box 170; raised
letters 227 (brass 94, black 73, acrylic 53, cast on plaster 7); vertical 90 (box 62, board 28);
pillar 231 (painted 14, door plaques 217; no tile sign is assigned at present); valance 44, banner 2;
small 1,719 (hours 767, payment card 427, closed 356, price 169).

| | Before | After, high and medium tier | After, low tier |
|---|---|---|---|
| Sign textures always resident | 143.0 MB: 2048 x 12288 board atlas (127.7 MB with mips) and 1024 x 2944 blade atlas (15.3 MB) | 21.3 MB far atlas (2048 x 2048, 43 px/m) + 5.3 MB hardware albedo | 10.6 MB far atlas (1024 x 2048, 30.5 px/m) + 5.3 MB hardware albedo |
| Near signs (around the player) | none | hardware normal and ORM 10.6 MB once any sign is near; face textures of the signs within 22 m: 6 to 14 MB at the Mosque St cameras (peak 14.2 MB) | 10.6 MB; face textures of the signs within 14 m: 3.5 MB at the same camera (no close-up level) |
| Total sign texture memory | 143.0 MB | about 43 to 52 MB | about 30 MB |
| Triangles, far level, whole district | 1,776 | 8,750 (faces 1,720, boxes and edges 7,030); beyond 91 m of a cell only the faces are drawn: 1,720 | the same (range scaled by the tier's detail scale) |
| Triangles if every sign were at its level 1 / level 0 | n/a | 501,745 / 2,232,727 (never the case: only signs within 22 m and 7 m are) | level 1 only |
| Triangles of the near signs at the Mosque St cameras | n/a | 7,906 for 27 signs | 3,662 for 23 signs (measured before the cable and wall-light geometry was added) |
| Draw calls | 3 | 2 per occupied 64 m cell (90 cells) + 2 to 3 per near sign | the same |
| Font files | 0 (system fonts) | 954,948 bytes, 19 WOFF2 files | the same |

Per sign (workshop, LOD 0 / LOD 1 / LOD 2 triangles): carved 2,732 / 668 / 12 (with its lamp
batten); painted fascia 1,282 / 562 / 12; light box 1,194 / 362 / 12; brass letters (金玉满堂 Jin Yu Man Tang) 1,955 / 1,073 / 12 and cast
characters (泰生藥行 Thye Shen Medical Hall) 2,823 / 1,529 / 2 (raised letters depend on the name); vertical box 2,556 / 684 / 14, board 1,144 / 424 / 14; pillar panel 2 / 2 / 2, door
plaque 350 / 110 / none; valance 984 / 248 / 2; banner 2,024 / 208 / 2; cards 504 / 2 / none.
A close-up face (300 px/m in the game, 420 in the workshop) is 0.2 to 4 MB for its three maps.

## 8. What still falls short

- Lettering is typefaces, not hands: every 東 from one face is the same 東. Real carved and painted
  signs were written by a calligrapher or a signwriter for that board. No clerical-script boards.
- Depth on carved boards, sheet joints, screws and paint is a normal map; only frames, boxes,
  brackets, hooks, raised letters, cloth and cards are geometry.
- Lit signs glow and throw an additive card of light on the wall behind them, but they are not
  lights: nothing they shine on is shaded or shadowed, and the five-foot way and street stay as
  they were. Lamp battens wash their boards through a painted emission.
- A face comes in over a few frames when the player approaches (it shows the far atlas until then),
  and every sign of a type shares its construction: no bent brackets, missing letters or
  replaced panels.
- Sizes and positions follow the old boards' slots (beam, over the doors, pier, awning edge).
  Vertical signs are at the pier whether or not the real shop's is; pillar signs and notices are
  on the columns because the shopfront geometry behind them varies.
- Nothing is invented on name signs, so they lack the telephone numbers, unit numbers and trade
  lines real boards carry. Notices and payment cards use stock texts and invented marks.
- Only the shophouse rows use the new signs; the hero buildings, Keong Saik wedge and interiors
  keep their own lettering (`keongSaikWedge.ts`, `plainBuildings.ts`, `src/interiors`).
- The web sources could only be read as search extracts, and no close photograph of a carved
  board, a hand-painted fascia or a pier panel in Chinatown was available.
