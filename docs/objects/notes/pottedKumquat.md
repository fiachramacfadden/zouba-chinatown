# 9. Potted kumquat and its pot (`pottedKumquat`)

- Geometry: `src/game/objects/kumquat.ts` (`buildPottedKumquat()`, `kumquatGeometry(part, q)`, `kumquatBakeGeometry()`), helpers in `src/game/objects/kitExtra.ts` (`blade`, `strip`, `tube`, `rng`).
- Surfaces: `tools/workshop/bake/recipes/kumquat.ts` (and `tools/workshop/bake/cells.ts`, cells painted in their own coordinates) -> `public/textures/objects/kumquat_a.webp`, `_n.webp`, `_o.webp` (1024).
- Workshop: `tools/workshop/objects/pottedKumquat.json`, `tools/workshop/entries/pottedKumquat.ts`. Sheet: `docs/objects/shots/pottedKumquat.jpg`; with the photo crop beside it (not committed): `out/workshop/pottedKumquat/sheet-with-refs.jpg`.
- Existing code: none. `greenery.ts` has street trees, hedges and railed beds, no potted plant.

## Reference photograph

One: https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(02).jpg (2025-02-24, CC BY-SA 4.0, Bahnfrend), bottom right, crop [1690, 880, 1830, 1180]. No other photo in the look-only set shows a potted plant close enough to use (the flower stands by the MRT escalator in the two "Pagoda Street entrance" photos are bouquets, not this object).

What it shows: a red pot, wider at the rim, with a rolled rim and a yellow band about half its height carrying two small dark characters at the edge of the visible part; a dense column of dark glossy leaves from the rim up to the underside of the menu board; orange fruit 3-4 cm across all over it (about fifteen on the visible third); two red ribbon bows and red-and-white curly streamers.

Measured (scaled from the white menu stand's width, 88 px, taken as 0.38 m): pot about 75 px = 0.32 m tall, more than 71 px = 0.31 m across where visible; band 37 px = 0.16 m; red below it 22 px, above it 16 px; bush 180 px = 0.78 m above the rim and at least 90 px = 0.39 m wide; fruit about 10 px = 4 cm.

## Second pass: what changed

- **Canopy.** The envelope is now an even rounded column (0.464 m across from 0.46 m to 0.77 m, top at 1.085 m) instead of a pointed egg. Leaves on the twigs fill it; 330 sprays of four leaves are set evenly over its surface (area-uniform heights, golden-angle turns) and make the outline; a dark leafy core and an under-layer of broad leaves behind them close every gap. Fruit (60) now sit at the surface, none within 5 cm of the next.
- **Colour.** Leaves darker and less yellow, fruit a deeper orange, pot and band a little duller, all from the photograph's pixels scaled by the white stand beside the plant (list below).
- **Leaf translucency** (`leafMaterial` in `kumquat.ts`, added to the standard material through `onBeforeCompile`, no texture; leaf pixels are told from fruit, wood and ribbon by their atlas cells): a leaf lit from behind adds `max(0, -N.L)` times its colour times (6.0, 4.4, 0.7), yellower and about twice as bright as the lit face, times `exp(-5.5 d)` where d is the length of canopy between the leaf and the sun (the sun ray is intersected with the column in the plant's own space). The under face of a leaf is paler.
- **Levels of detail.** LOD 1 is rebuilt: core, 495 broad folded leaves of two triangles each lying on the canopy like shingles (their normals lean to the canopy's own, so the bush shades as one mass), 40 eight-sided fruit, simple bows: 2,432 triangles for the whole object, was 7,680. LOD 2: 196, was 252, and its canopy shape now matches the column.
- Bows: five different sizes and droops, smaller than before.

### Checked against the photograph

- CHECKED against lamp_post/lamp_post_2.jpg (Pagoda Street 2025 (02)), plant at x 1716-1812, y 900-1100; scale 4.3 mm per pixel from the white menu stand's width (88 px taken as 0.38 m); the plant stands in the stand's shade, the stand's white beside it reads #777677, and surface colours below are the photo's values scaled by that white.
- CHECKED canopy outline: a column with no gap from the pot rim (y 1100) up to the underside of the stand (y 925), at least 90 px = 0.39 m wide, evenly dense, darkest gaps between leaves #0c0b09 to #110f09. Model: rounded column 0.464 m across from 0.46 m up to 0.77 m, top at 1.085 m (0.785 m above the rim), with a dark core behind the leaves.
- CHECKED leaf colour: shaded leaves #1b251d to #253125 (surface colour about #314735), deepest #0c120c, sky gloss on upturned leaves #364035 to #536356. Model leaf albedo #1e4424 (mature), #183a1c and #0e2612 (inner), #3c6a2a for one young leaf in six; roughness 0.27. The first pass was #1d4a1b with a #4a7a26 young leaf and brighter veins.
- CHECKED fruit: 11 orange blobs on the visible 74 x 165 px (0.32 x 0.71 m = 0.23 square metres): about 50 per square metre of view; single fruit 6-8 px = 2.6-3.5 cm, the largest blob 13 x 9 px is a pair. Colour #7f3e00 to #893a0d (surface about #e8780a). Model: 60 fruit of 3.1-4.0 cm at the canopy surface, none within 5 cm of the next (about 55 per square metre seen from one side), albedo #dc6c0a to #ee8c14. Was 72 fruit, #e07a12 to #f0a020.
- CHECKED pot: red above the band #391d19 / #32150d, below it #2b0f0b (surface about #70352c); band #5a4820 to #53401f (about #a88a33). Model #722f25 and #a88a33 (were #7c2a20 and #b3923c).
- CHECKED bows: red cores of 13 x 8, 11 x 9, 13 x 8 and 10 x 13 px (4-6 cm) with tails to about 15 cm, all different, colour #751c0f in shade; white-and-red curled streamers beside them. Model: five bows of different size (loops 5.8-8 cm, tails to 10 cm) and droop, two streamers each.
- NOT in the photo: a back-lit leaf. The translucency (a leaf lit from behind passes about twice what it reflects, yellower) is the known behaviour of citrus leaves, not a measurement.

## What was built

- Pot: lathe profile with a recessed base, foot ring, four moulded feet, tapered wall (128 to 170 mm radius over 258 mm), rolled rim (186 mm), inside wall down to the soil; soil mounded round the trunk.
- Plant, grown once from a fixed seed: trunk, 11 boughs (three low ones over the rim, a leader), 231 twigs marched out to a column-shaped envelope, 2,226 leaves set spirally on the twigs (folded, curled blades; the outermost get 12 triangles, the rest 8), 72 fruit hanging from the outer twigs on stalks, 5 bows (two loops, two tails, knot) each with two helical streamers.
- Surfaces: red plastic with scuffs, knocks, lime runs from watering, mud splash at the foot, parting lines; printed band with a lap, fading and scuffs; potting mix with perlite, fertiliser prills and dropped leaves; bark greener on young wood; four leaf cells (mature, young, half shaded, deep shade) with midrib, veins, oil dots, dust film and scorched tips; fruit rind with oil pits, calyx and blemishes; satin ribbon, striped foil streamer.

## Numbers (measured, whole object)

| Level | Triangles | Was | Samplers per material | Textures decoded |
| --- | --- | --- | --- | --- |
| LOD 0 | 47,108 (pot 2,960, plant 44,148) | 38,256 | 4 | 16.3 MB (3 x 1024 with mips, 256 detail tile) |
| LOD 1 | 2,432 (pot 408, plant 2,024) | 7,680 | 3 | 16.0 MB |
| LOD 2 | 196 (pot 126, canopy 70) | 252 | 1 | 5.3 MB |

Two draw calls per level. `lodDistances` 6 m and 22 m. Textures: `kumquat` 1024 x 3 maps plus the shared `detail_plastic` 256 tile.

## Names

New: `buildPottedKumquat`, `kumquatGeometry`, `kumquatBakeGeometry`, `kumquatEnvelope`, `kumquatCounts`, `kumquatWallR`, `KUMQUAT`, `KUMQUAT_RECTS`; mesh names `kumquatPot`, `kumquatPlant`. Nothing existing was changed.

## Integration

**What it replaces.** The flat "plants" card on the five-foot way:

- `src/game/shophouses.ts` line 1252, `goodsCard(x2, z2, e.rx, e.rz, gw, gh, kind)` with `kind === 6` inside the "goods racks in front of the shop" loop (lines 1231-1256); the card itself is `goodsCard()` at line 1788 (one textured wall quad in the `goodsB` bucket).
- The picture on that card is painted in `src/game/shopfrontArt.ts` (`case G_PLANTS` at line 1308); the shop templates that ask for it are `cafe` (line 76) and `hotel` (line 81), through `goods: [G_PLANTS]`.
- Same code on `origin/am-integrate2`, `origin/am-facades`, `origin/am-realism` and `origin/am-props` (their line numbers differ by a few). None of the branches has a potted plant as geometry on the five-foot way (`greenery.ts` has street trees, hedges and beds; `civicLandmarks.ts` line 3136 has potted bamboo at one gate, built there).

To swap: in that loop, for `kind === 6`, push a matrix instead of calling `goodsCard`, and add the set once after the loop. The photograph's plant stands at a restaurant door at Chinese New Year, so restaurants may get one too while the season in `streetLanterns.ts` (`seasonFor()`) is `cny`.

**Call.**

```ts
import { addInstancedLods } from './objects/lod';
import { buildPottedKumquat } from './objects/kumquat';

kumquatMats.push(new THREE.Matrix4().makeRotationY(hash(useed) * 6.28).setPosition(x2, FLOOR_Y, z2));
// after the loop
addInstancedLods({ scene: group, obj: buildPottedKumquat(), matrices: kumquatMats, name: (part, lod) => (lod === 1 ? part : part + 'L' + lod) });
```

Signature: `buildPottedKumquat(): DetailObject` (unchanged). Origin: centre of the pot's base on the floor. Footprint: pot 0.37 m across at the rim, canopy 0.47 m across, 1.09 m tall; keep 0.3 m clear of the door.

**How many.** `public/data/shopfronts.json` by `road` and `kind` (counted with a script): cafe and hotel units, which carry the plants card today: Pagoda Street 3, Temple Street 2, Smith Street 4, Mosque Street 6, 82 in the whole district (53 cafe, 29 hotel).

| Street | Plants | All at LOD 0 | All at LOD 1 | All at LOD 2 |
| --- | --- | --- | --- | --- |
| Pagoda St | 3 | 141,324 | 7,296 | 588 |
| Temple St | 2 | 94,216 | 4,864 | 392 |
| Smith St | 4 | 188,432 | 9,728 | 784 |
| Mosque St | 6 | 282,648 | 14,592 | 1,176 |
| District | 82 | (never) | 199,424 | 16,072 |

In play at most one or two are within 6 m (94,000 triangles), the rest of the street at LOD 1 or 2. Texture memory 16.3 MB whatever the count. If restaurants also get one at New Year, add 5 / 11 / 16 / 14 on those four streets.

**Collision and knock-over.** On the five-foot way, behind the columns, a car does not reach it; on foot it should be solid: add a 0.2 m radius ring per plant to the collider rings the shop loop already builds. If plants are ever put on the open pavement, register the kind in `src/game/props/propCatalog.ts`: a `tumble` kind like `bin` (`r: 0.2, hx: 0.19, hy: 0.54, hz: 0.19`), and in `INSTANCED_KINDS` `{ kind: 'kumquat', bodies: ['kumquatPot'], companions: ['kumquatPlant', 'kumquatPotL0', 'kumquatPlantL0', 'kumquatPotL2', 'kumquatPlantL2'], colliderSrc: [...] }` with the names produced by the `name` function above (the LOD 1 meshes keep the bare part names, as the litter bins do).

**Night hook.** None: nothing on it lights up (`setNight()` does nothing).

**Blockers.** None in the object. The leaf translucency reads `directionalLights[0]`: the sun must stay the first directional light. `shophouses.ts` builds into buckets of merged geometry; the instanced set has to be added to the same parent group so that it is removed with it on a rebuild (`resetObjectLods()` already runs at the start of the world build).

## Compared with the photograph: what still differs

- Still one photograph, small (the pot is about 75 px tall) and half hidden behind a menu stand. Pot height (0.30 m), rim (0.37 m) and bush height (0.78 m above the rim) are scaled from the stand's width, taken as 0.38 m: they could be 15% out. The top of the bush and its left edge are hidden.
- LOD 0 is heavier than before (47,108 triangles): acceptable only because it shows within 6 m. LOD 1 reads as the same dense column at street distance but its leaves are about twice life size and a little lighter than LOD 0 (they do not shade one another); LOD 2 is a painted canopy shape with 7 sides.
- The light through the leaves falls off with the depth of canopy between the leaf and the sun, worked out for an upright column: it ignores the shadows of other objects (a plant under an awning still shows lit rims) and the pot's own shadow.
- Leaves are folded blades of 8 or 12 triangles; close up their folds show as facets and fruit are 10-sided. The under-layer of broad leaves can be seen through the gaps from very close.
- Pot material cannot be told from the photo (modelled as moulded red plastic with a printed band; it may be glazed ceramic). Foot, base, inside and soil are not visible and are generic.
- The band's characters cannot be read (two dark brush-written figures at the edge of the visible band): the render prints two four-character good-luck phrases in a plain face; wording, style and position are unverified.
- Bows: now five different sizes, but each is still a tidy two-loop bow; the photographed ones are crumpled. Streamers are even helices.
- Not wired into the game (the five-foot way shows a flat card of plants at cafes and hotels, see the note). Not yet seen on a GPU.

## Third pass: leaves, fruit, bows, pot

From the owner's review (faceted blades, tidy bows):

- Leaves (`citrusLeaf()`): a curved surface with smooth normals instead of a folded blade:
  elliptic with a short point, the midrib sunk in a 0.6 mm groove, each half arched and its
  margin turned down, bowed along its length and twisted by up to 0.3 rad; outer leaves 4 x 4
  quads, inner ones 2 x 3. Sizes vary 0.6-1.4 of the mean, width a further +-12 per cent.
  Upper face waxy (roughness 0.27-0.37 from the texture), underside matt and paler (shader: +0.38
  roughness on back faces). New cells: `leaf4` (old leaf yellowing from the margin, green held
  on the veins, brown edge) on about one leaf in 45, `leaf5` (brown spots with yellow halos and a
  leaf-miner's trail) on one in 17, half of which also have a bite out of one margin in the
  geometry. A paler, duller rim line stands for the blade's cut edge. No leaf passes through a fruit.
- Fruit: 16 sides and 10 rows (was 10 x 6), a shallow dimple at the stalk; the peel's oil glands
  as a jittered grid of pits about 0.8 mm apart over a coarser pebbling; a five-lobed green calyx
  button (`calyx` cell) with a dry brown point; 84 fruit (was 60).
- Bows: every point of the loops, tails and streamers pushed by a small smooth field, the
  ribbon's width buckled and twisted along it, the knot squeezed out of shape, crushed creases in
  the satin.
- Pot: glazed stoneware: deep red glaze (roughness 0.1-0.16) breaking paler over the rim and
  edges, pooled darker at the foot, a fine craze, the foot ring unglazed buff; the band an
  overglaze print.

Numbers: LOD 0 92,584, LOD 1 2,752, LOD 2 196 triangles. Textures unchanged in number (one set of
three plus the shared tile). New names: `KUMQUAT_RECTS.leaf4`, `.leaf5`, `.calyx`; private
`citrusLeaf()`. Still differs: the sheet.
