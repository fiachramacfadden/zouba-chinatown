# 10. Red hanging lantern (`redLantern`)

- Geometry: `src/game/objects/redLantern.ts` (`buildRedLantern()`, `buildLanternTassel()`, `redLanternGeometry(part, q)`), helpers in `src/game/objects/kitExtra.ts` (`tube`, `strip`).
- Surfaces: `tools/workshop/bake/recipes/rlantern.ts` -> `public/textures/objects/rlantern_a.webp`, `_n.webp`, `_o.webp` (1024).
- Workshop: `tools/workshop/objects/redLantern.json`, `tools/workshop/entries/redLantern.ts` (a string of five with the tassel). Sheet: `docs/objects/shots/redLantern.jpg`; with the photo crops beside it (not committed): `out/workshop/redLantern/sheet-with-refs.jpg`.
- Existing code: `src/game/streetLanterns.ts` has a round silk lantern on 12 ribs (`lanternBody`, `lanternTrim`, `lanternTassel`) for the overhead wires. It is a different lantern and is left as it is.

## Reference photographs

- https://commons.wikimedia.org/wiki/File:Pagoda_Street_entrance,_Chinatown_MRT_Station,_2025_(01).jpg (2025-02-24, CC BY-SA 4.0, Bahnfrend), crop [130, 370, 270, 880]: a string of five on the left shophouse, from under the eave down to a black banner sign.
- https://commons.wikimedia.org/wiki/File:Pagoda_Street_entrance,_Chinatown_MRT_Station,_2025_(02).jpg (same day and author), crop [320, 170, 440, 560]: the same string, and another further left.
- No other photo in the look-only set shows a lantern of this kind.

Measured from (01): body 47 px wide, 82 px tall (ratio 1 : 1.74); pitch between lanterns 100 px (1.22 body heights), 120 px across the gap that holds the knot and tassel (between the third and fourth from the top); collar at the foot of each body (first read as about 45% of its width; measured again in the second pass, below). Scale from the first-storey shutters beside it (205 px, taken as 1.9 m): 9.3 mm per pixel, so 0.44 m x 0.76 m. Sides nearly straight, shoulders rounded over about 15% of the width, upright ribs showing as facets with glossy upright highlights.

## Second pass: what changed

- **Collars.** Measured again on `lamp_post/lamp_post_4.jpg` (second lantern from the top, original pixels): the skin is 43 px wide (x 179-222) and 71 px tall (y 493-564). Under its foot (x 182-224, y 565-582) sits a stepped stack that tapers downwards, three steps on its left edge: 30 px wide at the top (0.71 of the body), 17 px at the bottom (0.40), 11-13 px tall (0.15-0.18 of the body). Colours there: `#4a2f24`, `#503a2c`, `#5c4638`, `#3d2d1d`, lightest `#746457`: dull brown-bronze in the lantern's own shade, no bright highlight. The top of each lantern (for example x 170-235, y 480-510) shows no collar, only a pale rim and a thin wire. So: the bottom collar is now three pressed tiers 0.312 / 0.244 / 0.178 m across and 0.100 m tall, closed underneath, in tarnished bronze-lacquered tin (albedo `#7a6040` to `#54402a`, tarnish `#3f2e1c`, roughness 0.6-0.9, metalness at most 0.55); the top is a 16 mm cap. Before, both ends carried the same bright gold-foil ring (0.50 of the body, 50 mm, metalness 0.92).
- **Skin colour.** Rows 556-563 of the same lantern read `#7b0619` to `#910e1e` with a soft upright sheen `#b04a57` under an overcast sky: crimson satin. Albedo moved from orange-red `#b3120f` to `#b00d1c` / `#7a0714`, roughness up to 0.4-0.5, less chalking.
- **Character.** Lanterns 2, 3 and 4 carry a dark mark on their right side (about x 219-224, y 520-560), a character 0.1-0.15 m tall that cannot be read. One black brush character about 0.14 m tall is printed as a stand-in.
- **Light through the skin by day** (`SKIN_FRAG` in `redLantern.ts`, added to the standard material through `onBeforeCompile`, no texture): sunlight that came in through the far wall lights the back of the near wall. The term is `max(0, -N.L)` times the cloth's colour squared (twice through the cloth: deeper, more saturated), reduced by 60% on a rib of the near wall, by 30% where the ray came in through a rib of the far wall (found by intersecting the sun ray with the cylinder in the lantern's own space), by 38% where the ray passes within 34 mm of the axis (lamp holder and cable), and cut off where the ray would have had to come through an end. The sky does the same through the image-based light at 0.55.
- **Night** (`setNight(true)`, or `setRedLanternsNight(true)`): the lamp is a short upright tube at the centre. Each point of the skin gets `cos(i) * R^2 / d^2` from it plus a 7% floor from the red cavity: 1 on the belt beside the lamp, about 0.2 at the shoulders. Colour runs from deep red `(0.34, 0.006, 0.004)` to orange-red `(1.15, 0.15, 0.02)` with it; ribs block 72%; the albedo keeps stains, the lap and the character dark. Where the eye looks through the cloth at the lamp (`dot(from lamp, to eye)^90`, plus a wide weak lobe) a yellow hot spot of `(2.6, 1.35, 0.3)` is added, which is what crosses the bloom threshold (0.7).
- Compared with `set2/lantern_signs/lantern_signs_06.jpg` (lit barrel lanterns, 2012) and `lantern_signs_01.jpg` (lit red lanterns, 2016): near-white-yellow upright streak in front of the lamp, orange-red body, darker ends, frame as dark lines. Those are paper lanterns on a spiral frame, so only the distribution of light is taken from them.

## What was built

- Skin: a barrel profile turned on 16 flat panels (the film runs straight from wire to wire), each wire standing 1.6 mm proud; 0.444 m across, 0.74 m tall.
- A stepped three-tier collar under the foot and a low cap on top (see "Second pass"), an open hook on top and a closed eye below, turned a quarter to each other so they link, sized so that lanterns hang at 0.90 m pitch.
- Knot and tassel as its own small object: cord, woven square knot with two ears, bead, bound head, a skirt of threads with 26 loose outer strands.
- Surfaces: red film with wire ridges, pleats gathering into each ring, soft creases, a joined lap, sun-chalked upper half and one side, dust on the shoulder, dark runs, a dirty hem, fly specks; gold foil worn to cream plastic on the beads; galvanised wire with rust; twisted cord, woven knot, dyed threads.
- Night and the light through the skin: see "Second pass" above.

## Numbers (measured)

One lantern, from the geometry: LOD 0 6,612 triangles (skin 3,072, trim 3,540); LOD 1 496 (256 + 240); LOD 2 144 (64 + 80). Tassel: 1,158 / 144 / not drawn at LOD 2.

The string in the sheet (five lanterns and one tassel), from the workshop statistics:

| Level | Triangles | Samplers per material | Textures decoded |
| --- | --- | --- | --- |
| LOD 0 | 34,218 | 4 | 16.3 MB (3 x 1024 with mips, 256 detail tile) |
| LOD 1 | 2,624 | 3 | 16.0 MB |
| LOD 2 | 720 | 1 | 5.3 MB |

Two draw calls per level when instanced (skin, trim), one more for the tassels. Textures: `rlantern` 1024 x 3 maps plus the shared `detail_plastic` 256 tile; the light-through and night terms use none.

## Names

New: `buildRedLantern`, `buildLanternTassel`, `redLanternGeometry`, `RLANTERN`, `RLANTERN_RECTS`; mesh names `redLanternSkin`, `redLanternTrim`, `redLanternTassel`. Nothing existing was changed.

## Integration

**What it replaces.** Nothing one-for-one: the game has no barrel lantern. The nearest existing code:

- `src/game/shophouses.ts` line 1223 (`if (entry.lanterns && entry.kind === 'clan association' ...) lantern(lx, lz, '#c8141c', 0.4)`): a pair of round lanterns under the five-foot-way ceiling of some clan associations, drawn with `city.lanternMaterial`. Leave it.
- `src/game/streetLanterns.ts` `lanternBody()` / `lanternTrim()` / `lanternTassel()` (lines 173-203), instanced at lines 513-515 by `buildStreetLanterns()`, called from `src/game/singaporeWorld.ts` line 2012: round silk lanterns on the overhead wires, by season. A different lantern; leave it.
- The same lines exist on `origin/am-integrate2`, `origin/am-facades` and `origin/am-realism` (GameEngine night toggle at 4043 / 4018 / 3919); `origin/am-props` has only the `swayingLanterns` list.

The barrel strings are new content for restaurant fronts: add them where `shophouses.ts` already walks each unit (the "five-foot-way props" block at line 1218), collecting matrices and adding them once after the loop.

**Call.**

```ts
import { addInstancedLods } from './objects/lod';
import { buildRedLantern, buildLanternTassel, RLANTERN, setRedLanternsNight } from './objects/redLantern';

const lantern = buildRedLantern(), tassel = buildLanternTassel();
// per string: top lantern's hook under the eave at (x, yTop, z), 0.25 m out from the pilaster face
for (let i = 0; i < n; i++) lanternMats.push(new THREE.Matrix4().makeRotationY(i * 1.3).setPosition(x, yTop - RLANTERN.h - 0.07 - i * RLANTERN.pitch - (i > gapAfter ? RLANTERN.tasselGap : 0), z));
tasselMats.push(new THREE.Matrix4().setPosition(x, yOfLanternAboveTheGap - 0.128, z));
addInstancedLods({ scene, obj: lantern, matrices: lanternMats, name: (part, lod) => part + 'L' + lod });
addInstancedLods({ scene, obj: tassel, matrices: tasselMats, name: (part, lod) => part + 'L' + lod });
```

Signatures: `buildRedLantern(): DetailObject`, `buildLanternTassel(): DetailObject`, `redLanternGeometry(part: 'skin' | 'trim' | 'tassel', q: 0 | 1 | 2)`, `setRedLanternsNight(night: boolean)` (new, additive). A lantern's origin is the bottom ring of its skin; it occupies y -0.128 (eye) to +0.81 (hook). Five lanterns with one tassel gap need 4.0 m of height: under a second-storey eave (about 7 m) the lowest foot is at about 3 m, clear of heads and of signboards, as in the photograph.

**How many.** The photographs show two strings on one restaurant front on Pagoda Street and none on its neighbours. `public/data/shopfronts.json` (the surveyed units the shophouse builder reads) lists, by `road`, units of kind restaurant / eatery / eating house / japanese: Pagoda Street 5 of 34 units, Temple Street 11 of 66, Smith Street 16 of 62, Mosque Street 14 of 55 (counted with a script over the file's `road` and `kind` fields). With two strings on about every third such front:

| Street | Fronts with strings | Lanterns (5 per string) | All at LOD 0 | All at LOD 1 | All at LOD 2 |
| --- | --- | --- | --- | --- | --- |
| Pagoda St | 2 | 20 + 4 tassels | 136,872 | 10,496 | 2,880 |
| Temple St | 4 | 40 + 8 | 273,744 | 20,992 | 5,760 |
| Smith St | 5 | 50 + 10 | 342,180 | 26,240 | 7,200 |
| Mosque St | 5 | 50 + 10 | 342,180 | 26,240 | 7,200 |

In play only the cell within 10 m is at LOD 0 (one or two fronts: at most 20 lanterns, 137,000 triangles), the next 24 m at LOD 1. Draw calls: 2 per level per 24 m cell that holds strings, plus 2 for the far mesh. Texture memory is the same whatever the count: 16.3 MB.

**Collision and knock-over.** None: the lowest lantern's eye is about 3 m up, above cars and people. Do not register the meshes with `src/game/props/propCatalog.ts` (`INSTANCED_KINDS`); they are not in any collider list. They do not sway (the instance matrices are fixed); a wind sway would need per-instance phase in the vertex shader and is not built.

**Night hook.** `GameEngine.toggleTimeOfDay` (current tree `src/game/GameEngine.ts` lines 4044 and 4068, next to `setStreetLanternsNight(true / false)`) must call `setRedLanternsNight(true / false)`. It flips one shared uniform; no material is recompiled. The lanterns then glow and bloom by themselves but light nothing around them: for the red wash on the wall and pavement push one entry per string into `decorLights` and `glowPoints` (`src/game/streetLanterns.ts` lines 94-96: `{ x, z, h: middle of the string, color: new THREE.Color('#ff5a2a'), power }`) before `bakeNightLights` / `bakeLanternGlow` run (GameEngine lines 2171-2180). The workshop's night shots use one point light per lantern instead.

**Blockers.** None in the object. `resetObjectLods()` already runs once at the start of the world build, so `addInstancedLods` may be called from `shophouses.ts`. The day light-through term reads `directionalLights[0]`: the sun must stay the first directional light in the scene (it is the only one today). The term ignores shadows cast by other things, so a string in the shade of a deep eave still shows the sun through its far side.

## Compared with the photographs: what still differs

- Still only two photographs of this lantern, both from about 25 m (a lantern is about 43 x 71 px). Size (0.44 m across, 0.74 m tall) is scaled from the first-storey shutters beside it, taken as 1.9 m: it could be 20% out. The count of 16 ribs is read from the facets and is not certain.
- The collar's three steps, widths, height and colour are measured; its fluting, the closed underside, the low top cap, the hook and eye are not visible at that size and are generic. How the string is fixed under the eave is not visible: the top hook hangs from nothing.
- No photograph shows this barrel lantern lit, or back-lit by the sun: the light through the skin and the night glow follow the two lit-lantern photographs of other makes and the physics of a lamp in a cloth cylinder, not a measurement of this lantern.
- The light that passes through by day ignores other objects' shadows: a lantern hanging in the shade of an eave still shows the sun through its far side. The far wall's ribs and the lamp holder show only as faint soft bands.
- At night the collars and the top cap stay unlit silhouettes, and nothing of the lamp is seen through the top. The light a lantern throws on the wall and the ground is not part of the object (the workshop adds one point light per lantern; the game needs its own hook, see the note).
- The character is a stand-in in a plain typeface, the same on every lantern; the five lanterns of a string differ only in their turn about the axis.
- The knot is a plain woven square with ears, not a true pan chang knot. Whether the string ends in a tassel is hidden behind a signboard in both photographs.
- Not wired into the game and not yet seen on a GPU (SwiftShader only).

## Third pass: cloth, not plastic

The owner's review: shape right, but the skin read as plastic and the colour too even.

- Skin geometry: 96 segments round, 32 rows; the cloth sags between ribs by 0.8-1.7 per cent of
  the radius (2-4 mm), more at mid height, each panel a different slack (`panelSag`), with soft
  ripples across the slacker panels; the wires stand proud.
- Skin surface: the shared cloth tile (`detail_cloth`, a plain weave of twelve threads per 14 mm,
  in the normal and the roughness) at strength 0.85 replaces the plastic tile; in the atlas, weft
  slubs, the dye varying panel by panel, the sewn lap with its stitches, gathers into each ring,
  creases across the slack panels. Roughness 0.6-0.8 (was 0.4-0.5).
- Weather: dye faded towards orange-pink on the assumed sun side and the upper half, panel by
  panel and in streaks along the warp; deeper on the side away from the sun; rain tide marks;
  grey-brown dust on the shoulder and on every ledge the sagging cloth makes; dark runs; dirty hem.
  Albedo #860a17 / #52040e (was #b00d1c / #7a0714): beside `lamp_post_4.jpg` at the photograph's
  distance the render now matches the crimson.
- Knot: a real woven knot of round cord (`knot()`): two continuous cords, each four runs over
  and under at every crossing, turning in loops round the edge, three ears, crumpled by a small
  shared displacement and a bow. Replaces the flat textured square.
- Tassel: 64 threads (was 26), uneven lengths, some worked loose, kinked or curled at the end;
  every other thread's end frayed into three finer splayed fibres.

Numbers (the string of five with the knot and tassel): LOD 0 52,484, LOD 1 2,624, LOD 2 720
triangles. Textures: `rlantern` 1024 x 3, shared `detail_cloth` (skin) and `detail_plastic`
(trim): five, at most four samplers per material. Names unchanged; `knot()` and `panelSag()` are
private. Still differs: the list on the sheet.
