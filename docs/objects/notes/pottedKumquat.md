# 9. Potted kumquat and its pot (`pottedKumquat`)

- Geometry: `src/game/objects/kumquat.ts` (`buildPottedKumquat()`, `kumquatGeometry(part, q)`, `kumquatBakeGeometry()`), helpers in `src/game/objects/kitExtra.ts` (`blade`, `strip`, `tube`, `rng`).
- Surfaces: `tools/workshop/bake/recipes/kumquat.ts` (and `tools/workshop/bake/cells.ts`, cells painted in their own coordinates) -> `public/textures/objects/kumquat_a.webp`, `_n.webp`, `_o.webp` (1024).
- Workshop: `tools/workshop/objects/pottedKumquat.json`, `tools/workshop/entries/pottedKumquat.ts`. Sheet: `docs/objects/shots/pottedKumquat.jpg`; with the photo crop beside it (not committed): `out/workshop/pottedKumquat/sheet-with-refs.jpg`.
- Existing code: none. `greenery.ts` has street trees, hedges and railed beds, no potted plant.

## Reference photograph

One: https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(02).jpg (2025-02-24, CC BY-SA 4.0, Bahnfrend), bottom right, crop [1690, 880, 1830, 1180]. No other photo in the look-only set shows a potted plant close enough to use (the flower stands by the MRT escalator in the two "Pagoda Street entrance" photos are bouquets, not this object).

What it shows: a red pot, wider at the rim, with a rolled rim and a yellow band about half its height carrying two small dark characters at the edge of the visible part; a dense column of dark glossy leaves from the rim up to the underside of the menu board; orange fruit 3-4 cm across all over it (about fifteen on the visible third); two red ribbon bows and red-and-white curly streamers.

Measured (scaled from the white menu stand's width, 88 px, taken as 0.38 m): pot about 75 px = 0.32 m tall, more than 71 px = 0.31 m across where visible; band 37 px = 0.16 m; red below it 22 px, above it 16 px; bush 180 px = 0.78 m above the rim and at least 90 px = 0.39 m wide; fruit about 10 px = 4 cm.

## What was built

- Pot: lathe profile with a recessed base, foot ring, four moulded feet, tapered wall (128 to 170 mm radius over 258 mm), rolled rim (186 mm), inside wall down to the soil; soil mounded round the trunk.
- Plant, grown once from a fixed seed: trunk, 11 boughs (three low ones over the rim, a leader), 231 twigs marched out to a column-shaped envelope, 2,226 leaves set spirally on the twigs (folded, curled blades; the outermost get 12 triangles, the rest 8), 72 fruit hanging from the outer twigs on stalks, 5 bows (two loops, two tails, knot) each with two helical streamers.
- Surfaces: red plastic with scuffs, knocks, lime runs from watering, mud splash at the foot, parting lines; printed band with a lap, fading and scuffs; potting mix with perlite, fertiliser prills and dropped leaves; bark greener on young wood; four leaf cells (mature, young, half shaded, deep shade) with midrib, veins, oil dots, dust film and scorched tips; fruit rind with oil pits, calyx and blemishes; satin ribbon, striped foil streamer.

## Numbers (measured, whole object)

| Level | Triangles | Samplers per material |
| --- | --- | --- |
| LOD 0 | 38,256 | 4 |
| LOD 1 | 7,680 | 3 |
| LOD 2 | 252 | 1 |

Parts (measured from the geometry): pot 2,960 / 408 / 144, plant 35,296 / 7,272 / 108 triangles. Two draw calls per level. Textures: `kumquat` 1024 x 3 maps plus the shared `detail_plastic` 256 tile.

## Names

New: `buildPottedKumquat`, `kumquatGeometry`, `kumquatBakeGeometry`, `kumquatEnvelope`, `kumquatCounts`, `kumquatWallR`, `KUMQUAT`, `KUMQUAT_RECTS`; mesh names `kumquatPot`, `kumquatPlant`. Nothing existing was changed.

## Game

Not wired in: there was no potted plant to swap, and choosing which doors get one is new placement work.

## Compared with the photograph: what still differs

- Only one photograph shows the plant, small (the pot is about 75 px tall) and half hidden behind a menu stand. Pot height (0.30 m), rim (0.37 m) and bush height (0.78 m above the rim) are scaled from the stand's width, taken as 0.38 m: they could be 15% out.
- Pot material cannot be told from the photo. It is modelled as a moulded red plastic pot with a printed yellow band; it may be glazed ceramic. Foot, base, the inside and the soil are not visible in the photo and are generic.
- The band's characters cannot be read (two dark brush-written figures at the edge of the visible band, bare yellow beyond). The render prints two four-character good-luck phrases in a plain sans face, not brush lettering; wording, style and position are unverified.
- The real bush is denser and more even than the render: in the photo no branch or gap shows, and its top is a smooth rounded column. The render still shows open gaps and a ragged outline, with twigs visible from close up.
- Leaves are flat folded blades (8 or 12 triangles), opaque, lit the same on both faces: no translucency against the sun, and the midrib and veins read a little drawn. Fruit are 10-sided.
- Ribbons: the photo shows two crumpled red bows and red-and-white curly streamers; the render's five bows are tidier and all alike, and its streamers are even helices.
- LOD 0 is heavy for a small prop (see numbers). LOD 1 keeps one leaf in four, drawn larger, so its texture is coarser than LOD 0; LOD 2 is a painted canopy shape and changes silhouette at the switch.
- The canopy does not shade its own leaves individually (inner leaves use darker texture cells instead).
- Not wired into the game (no potted plant existed there; placing them at restaurant doors is new content). Not yet seen on a GPU.
- Side by side: the photographed pot is a darker maroon with a duller mustard band, and its foliage is darker; the render's pot, band and leaves are brighter and more saturated.
