# 7. A-frame menu board and hanging shop sign (`shopSigns`)

- Geometry: `src/game/objects/shopSigns.ts` (`buildAFrame()`, `buildHangSign()`, `aFrameGeometry(q)`, `aFrameCoverGeometry(q)`, `hangSignGeometry(q)`).
- Surfaces: `tools/workshop/bake/recipes/ssigns.ts` -> `public/textures/objects/ssigns_a.webp`, `_n.webp`, `_o.webp` (1024).
- Workshop: `tools/workshop/objects/shopSigns.json`, `tools/workshop/entries/shopSigns.ts`. Sheet: `docs/objects/shots/shopSigns.jpg`.

## Reference photographs

- `lamp_post/lamp_post_3.jpg`: https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(03).jpg (2025-02-24, CC BY-SA 4.0, Bahnfrend): two A-frame stands seen from the side, one silver, one black.
- `lamp_post/lamp_post_1.jpg`: https://commons.wikimedia.org/wiki/File:Pagoda_Street,_Singapore,_2025_(01).jpg (same day and author): a black-framed poster stand, its cover reflecting the sky.
- `traffic_light/traffic_light_3.jpg`: https://commons.wikimedia.org/wiki/File:Singapore_(SG),_China_Town,_Pagoda_Street_--_2019_--_4505.jpg (2019-11-04, CC BY-SA 4.0, Dietmar Rabich): the vertical blue light box (first pass; unchanged).
- Looked at for the hanging sign, nothing usable: `set2/lantern_signs/lantern_signs_01.jpg` to `_09.jpg` (lanterns; `_04` has a flat light box of another kind), `set3/five_foot_way/*`.

### Checked against the photographs

- CHECKED against lamp_post/lamp_post_3.jpg (Pagoda Street 2025 (03)), the two A-frames at x 1100-1320, y 860-1160, read off a four-times enlargement: both are bare frames on legs seen from the side, one silver aluminium, one black. Black stand: apex about (1215, 880), feet about (1142, 1142) and (1310, 1150), lower edge of its panel about y 1075: the panel takes 195 of 265 px of the height (74%), the legs 26%. Model: panel with its frame 0.948 m of 1.23 m up the slope (77%), legs 0.276 m (22%).
- CHECKED same photo, half-angle of the open stand: half the foot spread over the height is about 84 / 265 px = 0.32 (17.6 degrees) in an oblique view; model 0.30 rad (17.2 degrees).
- CHECKED same photo, the silver stand's near leg (rows 890-1010, about x 1134-1167): #727076 to #9a989b, a cool mid grey with no paint, beside sunlit paving at #c4bfb9; leg and frame edge together about 9-10 px = 41-46 mm at 4.6 mm per px (stand taken as 1.2 m tall). Model: satin-anodised aluminium (albedo 0.70-0.72, roughness about 0.4), 25 mm tube behind a 14 mm frame = 39 mm.
- CHECKED same photo: a flat stay bar runs level between the two halves at about 40% of the height on both stands; bright fittings at the top corners. Model: folding flat stay at 0.62 m up the slope (50%), hinge blocks at the top.
- CHECKED against lamp_post/lamp_post_1.jpg (Pagoda Street 2025 (01)), black-framed poster stand at x 1650-1830, y 1020-1435: the frame bar is about 10 px wide against a panel about 140 px across at the same depth (7%); the poster's surface shows pale veils of reflected sky across its lower half over the print. Model: bar 32 mm of 0.648 m (4.9%); cover sheet that adds a sky reflection growing towards grazing angles.
- NOT visible in either photo: the section of the snap profile, the mitre joints (the frames are 10 px wide), the cover's bow, the feet. These follow the common make of such stands (32 mm snap profile, mitred corners, PVC cover sheet) and are not measured.

## What was built (second pass: the A-frame is rebuilt, the hanging sign is as it was)

- **Snap frame.** Each face is four extruded aluminium profiles with the stepped snap section (`SNAP` in `shopSigns.ts`: outer wall, rounded shoulder, hinge groove, the sprung flap rising at its knuckle and sloping down to a lip that presses on the cover), 32 mm wide and 14 mm deep. `snapBar()` cuts both ends of a bar to 45 degrees by moving every point of the section in along the bar by its own distance from the outer edge, so the four bars meet in true mitres; each end is closed with its cut face. No two joints are alike: each bar end is held 0.10 to 0.22 mm short (a hairline you can see into, with a dark backing behind it), bars sit up to 0.35 mm proud of their neighbours, and four flap ends are not quite snapped down (0.6 to 1.4 mm).
- **Finish.** Satin-anodised aluminium: extrusion lines along the bars, dark rub marks (most on the bottom bar and legs), short bright scratches through the anodising, arrises rubbed bright, hand marks on the top bar, street dust low down.
- **Cover sheet.** A separate part, `aframeCover`: a 10 x 14 grid held flat under the four lips and bowed out 4.5 mm in the middle with a 0.9 mm slow ripple. Its material has a black base colour and is drawn additively after the poster, so it contributes exactly what it reflects: the sky and sun from the scene's environment with the standard material's Fresnel term (faint face on, strong at a grazing angle), bent by the bow. Roughness (wiped smears, scuffs low down, scratches, finger marks) and relief come from its own atlas cell. `envMapIntensity` 1.7 stands for the sheet's two faces and the gloss of the print.
- **Legs.** 25 mm square tube from each foot up behind the frame to the hinge (`squareTube()`); the four feet stand 8 to 20 mm off true (`LEG_WEAR`) and three legs are kinked 0.11 to 0.22 m above the ground, all feet still on the ground. Rubber feet turned with their legs. Hinge blocks, folding flat stay with rivets and the two back rails are kept.
- **Levels.** LOD 1: five-point section without cut faces, a 3 x 4 cover, straight-sided legs with the same kinks, stays as flat strips. LOD 2: the posters, a flat frame, the back and four leg strips; no cover.

## Numbers (measured)

| | LOD 0 | LOD 1 | LOD 2 |
| --- | --- | --- | --- |
| A-frame, triangles | 3,836 (frame and fittings 3,276, covers 560) | 236 | 32 |
| A-frame, before | 7,096 | 2,600 | 220 |
| Hanging sign (unchanged) | 3,140 | 868 | 112 |
| Samplers per material | 4 (frame), 4 (cover), 2 (light-box face) | 3, 3, 2 | 1, -, 2 |
| Draw calls, A-frame | 2 | 2 | 1 |

Textures: `ssigns` 1024 x 3 maps (16 MB decoded with mips), shared by both objects, plus the shared 256 tiles `detail_powder` and `detail_plastic` (0.3 MB each); the light-box face loads the albedo a second time as its glow map (5.3 MB). `lodDistances`: A-frame 8 m and 26 m, hanging sign 14 m and 45 m.

## Names

Kept: `buildAFrame`, `buildHangSign`, `aFrameGeometry`, `hangSignGeometry`, `SHOPSIGN_RECTS`, `AFRAME`, `HSIGN`; mesh names `aframe`, `hsign`, `hsignFace`. New: `aFrameCoverGeometry`, mesh name `aframeCover`, atlas cells `snap` and `cover` (the `back` cell is smaller; `frame` is no longer used by the A-frame). `AFRAME.leg` is 0.30 (was 0.28).

## Integration

**What the A-frame replaces.** The flat menu-board card on the five-foot way:

- `src/game/shophouses.ts` lines 1237-1242: `if (kind === 5) { // A-frame menu board out by the column line ... goodsCard(mx2, mz2, e.rx, e.rz, gw, gh, kind); continue; }`, drawn by `goodsCard()` at line 1788 as one textured quad in the `goodsB` bucket.
- Its picture: `src/game/shopfrontArt.ts`, `case G_MENU` (line 1291); the templates that ask for it through `goods: [G_MENU]`: `bar` (line 77), `restaurant` (line 78), `eatery` (line 103).
- The same lines exist on `origin/am-integrate2`, `origin/am-facades`, `origin/am-realism` and `origin/am-props`. `origin/am-realism` also puts a "retail space for rent" A-frame in an empty kiosk bay (`src/game/greenery.ts` line 1671 there); the current tree only keeps its collision square (`greenery.ts` line 1735).

**What the hanging sign replaces.** The projecting blade sign, `src/game/shophouses.ts` lines 1154-1166 (two `bladeB.wall(...)` quads and a `propB.box` bar per unit whose `signMount` includes `blade`), material at line 2062 (`'signs-blade'`, the blade atlas as its own glow map). It replaces the box and fixings only: every blade carries its own shop's name from the blade atlas, while `buildHangSign()` has one invented name baked into the shared set, so a swap needs the face part to take the blade atlas tile (same quad, different material and UVs). Until then it is fit for unnamed units only.

**Calls.**

```ts
import { addInstancedLods } from './objects/lod';
import { buildAFrame, buildHangSign } from './objects/shopSigns';

// A-frame: origin on the floor under the hinge, faces along +z and -z; turn it so a face looks along the walkway
aframeMats.push(new THREE.Matrix4().makeRotationY(Math.atan2(e.rx, e.rz) + (hash(useed) - 0.5) * 0.5).setPosition(mx2, FLOOR_Y, mz2));
addInstancedLods({ scene: group, obj: buildAFrame(), matrices: aframeMats, name: (part, lod) => (lod === 1 ? part : part + 'L' + lod) });

// hanging sign: origin on the wall at the sign's mid height, the box projects along +x
const sign = buildHangSign();
addInstancedLods({ scene: group, obj: sign, matrices: signMats, name: (part, lod) => (lod === 1 ? part : part + 'L' + lod) });
```

Signatures (unchanged): `buildAFrame(): DetailObject`, `buildHangSign(): DetailObject`. The A-frame is 0.65 m wide, 0.73 m deep at the feet and 1.18 m tall.

**How many.** `public/data/shopfronts.json` by `road` and `kind` (counted with a script over the file): units of kind restaurant, bar or eatery, which carry the menu card today: Pagoda Street 5 of 34 units, Temple Street 11 of 66, Smith Street 15 of 62, Mosque Street 14 of 55; 296 in the district. Units whose `signMount` includes `blade`: Pagoda 6, Temple 3, Smith 7, Mosque 5; 91 in the district.

| Street | A-frames | All at LOD 0 | All at LOD 1 | All at LOD 2 | Blade signs | Signs at LOD 0 / 1 / 2 |
| --- | --- | --- | --- | --- | --- | --- |
| Pagoda St | 5 | 19,180 | 1,180 | 160 | 6 | 18,840 / 5,208 / 672 |
| Temple St | 11 | 42,196 | 2,596 | 352 | 3 | 9,420 / 2,604 / 336 |
| Smith St | 15 | 57,540 | 3,540 | 480 | 7 | 21,980 / 6,076 / 784 |
| Mosque St | 14 | 53,704 | 3,304 | 448 | 5 | 15,700 / 4,340 / 560 |
| District | 296 | (never) | 69,856 | 9,472 | 91 | (never) / 78,988 / 10,192 |

In play only the 24 m cell round the camera is at LOD 0 (two to four stands: at most 15,000 triangles). Texture memory does not grow with the count.

**Collision and knock-over.** The A-frame stands at the column line and can be reached by a car that mounts the kerb: it should be a `tumble` prop. In `src/game/props/propCatalog.ts` add to `PROP_KINDS` something like `aframe: { mode: 'tumble', minSpeed: 2, keep: 0.97, r: 0.4, hx: 0.33, hy: 0.59, hz: 0.37, fling: 1.1, trauma: 0.04, heat: 0.5, debris: 4, debrisColor: 0xb8bcc0 }` and to `INSTANCED_KINDS` `{ kind: 'aframe', bodies: ['aframe'], companions: ['aframeCover', 'aframeL0', 'aframeCoverL0', 'aframeL2'], colliderSrc: [...] }` (LOD 1 keeps the bare part names, as the litter bins do in `streetFurniture.ts` line 343; there is no `aframeCoverL2`). On foot it is solid: a 0.65 x 0.73 m box. The hanging sign is 2.4 m up and more: no collision, not a prop.

**Night hook.** The A-frame has none. The hanging sign: keep the object returned by `buildHangSign()` and call its `setNight(true / false)` from `GameEngine.toggleTimeOfDay` (`src/game/GameEngine.ts` lines 4044-4045 and 4068-4069, beside `setStreetLanternsNight` and `setStreetSignsNight`). It sets one shared face material's emissive intensity (1.4 at night, 0.06 by day), so one call covers every instance.

**Blockers.** (1) The cover is a transparent, additive part: it must be drawn after the opaque pass and must not be given to anything that merges or bakes opaque geometry (check that the GI and night-light bakes in `GameEngine.ts` leave out meshes named `aframeCover*`; whether they already leave out transparent meshes was not tested). `InstancedMesh` from `addInstancedLods` keeps the material's `transparent` flag, so ordering is the renderer's own. (2) `addInstancedLods` sets `castShadow` from the part: the cover does not cast. (3) The hanging sign cannot carry per-shop names yet (see above). (4) `shophouses.ts` builds into merged buckets; add the instanced sets to the same parent group.

## Compared with the photographs: what still differs

- Both photographs show the stands at about 10 px to the frame bar: the snap section, the mitres, the bow of the cover and the feet are built as such stands are commonly made, not from a measurement. The panel's aspect (0.6 x 0.9 m poster) cannot be settled from two oblique views.
- The photographed black stand's bar reads wider (about 7% of the panel) than the model's 32 mm (4.9%), and its legs join in a rail along the ground; the model follows the silver stand: bare legs on rubber feet. The stay sits at half height, the photo's at about 40%.
- The cover is drawn as an added reflection (sky and sun from the scene's environment, Fresnel from the standard material): it does not reflect nearby objects (the shop front, passers-by), does not dim the print behind it, and its smears are only as fine as a 296 x 132 px cell allows. The joints are true gaps but under 0.5 mm: they show in the macro shot and vanish beyond about 1.5 m.
- The bars of one frame share four strips of texture with the other frame (mirrored), so the same scuffs appear on both faces of a stand and on every stand.
- Menus are invented (restaurant name, dishes and prices are plausible, bilingual and correctly written, but not a real shop); every stand shows the same two posters.
- Hanging sign: unchanged. The lantern and sign photographs in set2/lantern_signs show lanterns and a flat massage-shop light box (lantern_signs_04.jpg), not this vertical box or its fixings, so nothing more could be settled: the arms, plates, bolts and conduit remain a standard fixing, and the box glows evenly at night (no tube pattern).
- Not wired into the game (the five-foot way shows a flat card of a menu board, see the note). Not yet seen on a GPU.

## Third pass (A-frame)

- The folding stay moved from half height to 40 per cent of the stand's height, as on both
  stands in `lamp_post_3.jpg`.
- `buildAFrame({ rail: true })`: each frame's legs joined by a 25 mm tube rail along the ground,
  as on the black stand in `lamp_post_1.jpg`; the default stays railless like the silver stands.
  Workshop: the second stand in the context shot.
- No other photograph of an A-frame stand was found in the look-only set (`set4/shop_signs_38`
  shows a wooden easel-style stand and a roll-up banner, `_33` a board leaned on a wall).
- Still differs: the black stand's wider bar and its black finish (one texture set, silver).
