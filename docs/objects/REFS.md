# Street objects: references and status

One object at a time, built in code (`src/game/objects/`), judged in the asset workshop
(`tools/workshop/README.md`). Sheets are in `docs/objects/shots/`. Reference photographs are on
Wikimedia Commons; they are looked at only and nothing from them is in the repo. No Google Street
View or Maps content is used.

**Reference photographs.** A look-only set from Wikimedia Commons is kept on the branch
`refs-lookonly` (its own `REFS.md` lists title, date, licence and author per file). They are opened
beside the renders and measured; no pixel of them is in this branch. The sheets in `shots/` therefore
show a placeholder where the photograph goes; `ZB_REFS=<checkout of refs-lookonly> python3
tools/workshop/sheet.py <object>` builds the side-by-side sheet into `out/` (not committed).
The build machine cannot reach Commons or any other image site (checked 2026-12-09: Commons,
Flickr, Unsplash, Pexels, Mapillary and the search engines are all blocked), so no further
photographs could be gathered; objects without a photograph say so below.

## 1. Heritage lamp post with swan-neck lanterns (Pagoda St, Trengganu St)

Code: `src/game/objects/heritageLamp.ts`; surfaces: `tools/workshop/bake/recipes/heritageLamp.ts`;
sheet: `shots/heritageLamp.jpg`.

| Page | Date | Licence | Shows |
| --- | --- | --- | --- |
| https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(01).jpg | 2025-02-24 | CC BY-SA 4.0 (Bahnfrend) | a post above the kiosk roofs, left side |
| https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(02).jpg | 2025-02-24 | CC BY-SA 4.0 (Bahnfrend) | the clearest head: arms, lanterns, ladder bar |
| https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(03).jpg | 2025-02-24 | CC BY-SA 4.0 (Bahnfrend) | column with stencilled 8, tape, outrigger rod |

What the photographs show, and what the earlier model had wrong: the posts are not black with
hexagonal lanterns on scrolled arms. They are slim plain round columns in a dark olive-grey paint,
about 4.2 m to a small head casting; one bent tube passes through the casting and forms a high
swan-neck on one side and a low one on the other; from each crook hangs a four-sided lantern with a
dark hipped roof, clear glass in a thin bar frame, a small lower tier and a knob. Under the head is a
short cross bar (ladder rest). One post carries a thin horizontal rod at about 2.7 m for the festive
light strings, with a wrap of white tape below it. The post number is stencilled in white straight
onto the column at about 2 m (an 8 in photo 03); there is no number plate.

Rebuilt to that: column, swaged joint, head casting with cross sleeve and set screws, tapering
swan-neck tube, lantern (coupling, cap, bell-cast roof with lip and rolled hips, frame, two tiers of
clear panes, tray, knob, white reflector, holder, opal lamp), ladder bar with ball ends, outrigger
rod on a banded clamp, tape wrap, old tape adhesive, rain streaks under every band, stencilled
figures 0-9 as decals driven by each post's LTA lamp number. The pale line round the fluted drum
was the atlas, not the bake: every flute row was its own strip one or two texels high; the drum is
now one strip.

Measured from photo 02 (column about 95 mm at the head): lantern 0.52 m across the eaves and 0.70 m
tall with its coupling; high crook 0.67 m above the casting and 0.61 m out; low crook 0.09 m above
and 0.44 m out; ladder bar 0.7 m below the casting.

Numbers (twin head): LOD 0 42,940 triangles, LOD 1 8,786, LOD 2 512; switch at 14 m and 45 m.
Eight textures of its own in total, at most 4 samplers on any material: hlamp_base and hlamp_top
(albedo, normal, ORM at 1024), hlamp_glass_a 256, hlamp_digits_a 512; plus the shared 256 detail.

Still differs or is unverified: the list on the sheet (chiefly: the bottom metre is hidden in every
photograph and is unverified).

Names: `HERITAGE_LANTERN` in `ltaFurniture.ts` is unchanged in shape; its values follow the new
head (reach 0.52 m, height 3.9 m: the posts are 4.85 m tall, not 6.6 m). `heritageLampGeometry()`
gains the part `'bulb'`. New: `buildLampDigit()`, `HLAMP_TIPS`, `HLAMP_NUMBER`. New mesh names:
`ltaLampBulb` (and `Twin`, `L0`, `L2` forms) and `ltaLampNo0` to `ltaLampNo9` (and `L0`), added to
the lamp entry in `props/propCatalog.ts`. `hlamp_glass_e.webp` is gone (the panes no longer glow;
the lamp inside does).

## 2 to 10

Not started: standard lamp column and traffic-signal pole; street-name sign; litter bin; bollards,
tactile paving, kerbs and gratings; Pagoda St kiosk and goods; A-frame board and hanging sign; bus
stop; planter; red lantern.
