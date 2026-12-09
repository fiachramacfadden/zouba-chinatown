# Street objects: references and status

One object at a time, built in code (`src/game/objects/`), judged in the asset workshop
(`tools/workshop/README.md`). Sheets are in `docs/objects/shots/`. Reference photographs are on
Wikimedia Commons; they are looked at only and nothing from them is in the repo. No Google Street
View or Maps content is used.

**Access note, 2026-12-09.** The build machine could not reach `commons.wikimedia.org` or
`upload.wikimedia.org` (blocked by its network policy), so no photograph was opened in this round.
The pages below are the ones recorded earlier in `docs/accuracy/AUDIT.md` (#9), where the photos
were viewed. Licences marked "not read" must be taken from the file page. The visual comparison
step is still to do for every object.

## 1. Heritage lamp post with lantern heads (Pagoda St, Trengganu St)

Code: `src/game/objects/heritageLamp.ts`; surfaces: `tools/workshop/bake/recipes/heritageLamp.ts`;
sheet: `shots/heritageLamp.jpg`.

| Page | Date | Licence | Shows |
| --- | --- | --- | --- |
| https://commons.wikimedia.org/wiki/File:2016_Singapur,_Chinatown,_Ulica_Pagody_(01).jpg | 2016-02-09 | not read | Pagoda St, black post, twin hexagonal lantern heads on scroll arms |
| https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(01).jpg | 2025-02-24 | CC BY-SA 4.0 (Bahnfrend) | Pagoda St, twin heads |
| https://commons.wikimedia.org/wiki/File:Temple_Street,_Singapore,_2018_(01).jpg | 2018-10-05 | not read | Temple St |
| https://commons.wikimedia.org/wiki/File:Trengganu_Street,_Singapore,_2025_(01).jpg | 2025 | not read | Trengganu St |

Kept from the earlier, photo-measured model: height 6.6 m to the finial base, lantern centre at
6.05 m and 1.0 m out, base profile to 1.0 m, tapered fluted column, collar at 2.6 m, capital,
ball-and-spike finial, swept arm with a knee brace and two volutes, hexagonal lantern tapering to
the tray, bowl and drop finial.

Added without photo confirmation (construction that such posts normally have; check each):
service door on the base drum with two triangular-key locks; three grub screws at the neck; cast
boss and set bolts where each arm meets the column; flat-bar scrolls (26 x 7 mm) with forged
clips; hip rolls, vent cap and frieze on the lantern roof; glazing bar; number plate (white sheet,
black figures, two steel banding straps, at 2.2 m). The plate number 11 is a real lamp number on
Trengganu St in the LTA survey (`public/data/open/lamp_posts.json`), shown on every post.

Numbers (twin head): LOD 0 49,934 triangles, LOD 1 9,698, LOD 2 400; switch at 14 m and 45 m.
Seven textures of its own (two 1024 sets of albedo, normal, ORM; one 256 glow map) plus the shared
256 detail tile; at most 4 samplers per material.

Still differs or is unverified: see the list on the sheet.

Public names: `HERITAGE_LANTERN` in `ltaFurniture.ts` is unchanged. Mesh names: the mid level keeps
`ltaLampHeritage`, `ltaLampGlass` (and the `Twin` forms); new are `ltaLampHeritageBase` and the
`L0` / `L2` forms of all three, added to the lamp entry in `props/propCatalog.ts`. The private
`heritageLampGeometry()` in `ltaFurniture.ts` is gone.

## 2 to 10

Not started: standard lamp column and traffic-signal pole; street-name sign; litter bin; bollards,
tactile paving, kerbs and gratings; Pagoda St kiosk and goods; A-frame board and hanging sign; bus
stop; planter; red lantern.
