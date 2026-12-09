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
| https://commons.wikimedia.org/wiki/File:Sign_Fragrance.JPG | 2005 | CC BY-SA 4.0 | vertical red light box, yellow brush characters with a dark outline, pale blue frame about 40 mm wide, round logo box above, fixed to the pilaster beside a downpipe |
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
