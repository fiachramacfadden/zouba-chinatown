# Heritage lamp post with swan-neck lanterns: second pass

Code `src/game/objects/heritageLamp.ts`; surfaces `tools/workshop/bake/recipes/heritageLamp.ts`;
workshop `tools/workshop/objects/heritageLamp.json` and `entries/heritageLamp.ts` (these replace the
entry of the same name in `objects.json` / `registry.ts`, which are left as they were); sheet
`docs/objects/shots/heritageLamp.jpg`.

## Photographs used (look-only set; nothing from them is in the repo)

| File | Shows | Used for |
| --- | --- | --- |
| `lamp_post/lamp_post_2.jpg` (Pagoda St 2025 (02), Bahnfrend, CC BY-SA 4.0) | the clearest head, both lanterns three-quarter from below | lantern proportions, open scrolled brackets, roof and paint colour |
| `lamp_post/lamp_post_3.jpg` (Pagoda St 2025 (03), same author) | a post from head to 1.9 m: lantern underside, outrigger rod, tape wrap, stencilled 8 | clear panes, the pale square under the roof, two shades of paint, rod length and height |
| `lamp_post/lamp_post_1.jpg` | a post over the kiosk roofs, mid distance | check of the silhouette only |
| `lamp_post/lamp_post_4.jpg`, `_5.jpg` | the MRT entrance canopy; no heritage post close enough | nothing |
| `set2/lantern_signs/lantern_signs_07.jpg` (panoramio upload, CC BY 3.0, about 2016) | two posts on Temple St in the earlier bronze livery with six-sided frosted lanterns | confirms the column, head casting, one-tube arms, ladder bar and outrigger rod; the livery itself is not built |
| `set3/five_foot_way/*`, the other `set2/lantern_signs/*`, `set3/kiosk_goods/kiosk_goods_04.jpg` | no heritage post, or too small to measure | nothing |

Measurements and colours (with pixel positions) are printed on the sheet under "Checked against the
photographs". In short:

- lantern (photo 02, 104 px/m): top rail 0.84 of the eave width, bottom rail 0.56 (were 0.77 and
  0.40); the part below the bottom rail is four open scrolled brackets meeting at a finial, not a
  second glazed tier;
- panes are clear; under the roof a pale lining with a pale square about 0.4 of the eave across:
  built as a flat LED module (lit face 116 mm) in place of the hanging opal lamp;
- roof `#506177` / `#515760` in the photos (dark gloss mirroring the sky): albedo `#1b1d21`, roughness 0.17;
- column `#3c3d2f` to `#3e4136` in shade, `#4c5343` lit above the joint, `#464533` to `#3a3b29` below
  it: albedo `#42463b`, tinted (0.97, 0.92, 0.86) below 2.62 m;
- outrigger rod 0.81 m long at about 2.8 m (built 0.80 m at 2.70 m), white tape wrap under it.

## What changed in this pass

- **Lantern**: body to the measured taper; open scrolled brackets and finial; flat bottom pane;
  white lining closed at the centre; LED gear tray on a stem with the lit face as the part `bulb`.
- **Paint**: measured colours; the lower length a browner coat than the upper; chalking towards the
  top on the sunny side; 21 brushed touch-up patches on the column and 11 on the base in four
  batches of colour and gloss (fat edges, bristle ridges, strokes that overrun and run dry, runs
  ending in a bead); a rubbed, greasy band at hand height; ground grime, mop tide lines and splash
  on the plinth; darker tape adhesive, a torn paper sticker; less of the orange primer on arrises.
- **Glass**: the panes mirror the scene's environment map with a Fresnel term that is not thinned
  by their transparency (the shader folds "dust film + reflection over the background" into one
  colour and alpha); specular capped at 24 so a mirrored lamp or sun cannot overflow the frame
  buffer; dirt banked in the lower corners and on the beads, a wiped arc, dust and insects on the
  bottom pane. No texture added: `hlamp_glass_a` (256) only.
- **Festive-light fixings** as an optional part (below).
- **Night state** (below).
- Far level: the lantern is its roof, the brackets' cone, the panes and a core that glows at night.

## Integration

**Replaces**: nothing new to wire for the post itself. On this branch `buildLtaFurniture()` in
`src/game/ltaFurniture.ts` already places it (lines 869-881: `buildHeritageLamp({ twin })` through
`addInstancedLods`, mesh names `ltaLampHeritage`, `ltaLampHeritageBase`, `ltaLampGlass`,
`ltaLampBulb` with `Twin`, `L0`, `L2` forms, and `ltaLampNo0`-`9`). On `origin/am-integrate2`,
`origin/am-realism` and `origin/am-facades` the code it replaces is the private
`heritageLampGeometry(twin)` at `src/game/ltaFurniture.ts:261` and its `addInst('ltaLampHeritage', ...)`
/ `'ltaLampHeritageTwin'` calls at lines 950-951 (with `HERITAGE_LANTERN = { reach: 1.0, y: 6.05 }`
at line 260); on `origin/am-props` it is `heritageLampGeometry()` at line 212 and the call at
line 825. Those branches need the am-objects version of the lamp block as a whole.

**Signatures** (all earlier names kept):

```ts
buildHeritageLamp(o: { twin: boolean; festive?: boolean }): HeritageLampObject   // parts hlampBase, hlampTop, hlampBulb, hlampGlass (+ hlampFestive, hlampFestiveLeds)
buildLampFestive(): DetailObject                                                // the fixings alone, same local frame as the post
buildLampDigit(d: number): DetailObject                                         // unchanged
heritageLampGeometry(part: 'base'|'top'|'glass'|'bulb'|'festive'|'festiveLeds', q: 0|1|2, twin: boolean)
HLAMP_TIPS, HLAMP_NUMBER, lampNumberRadius(), HERITAGE_LAMP                     // unchanged values
HLAMP_LIGHTS = { hi: [0, 4.1905, 0.612], lo: [0, 3.4905, -0.436], color: '#ffd9a6', kelvin: 3000, poolRadius: 5.5 }
HLAMP_FESTIVE = { y: 2.7, half: 0.4, eyes: [[0.0616, 2.7, 0.411], [0.0616, 2.7, -0.411]] }
```

The outrigger rod is no longer part of `hlampTop`: posts built with `{ twin }` alone have no rod.
To put the fixings on the posts that carry them (Pagoda St, road code `PAS10`; Trengganu St
`TRS03` if wanted), add after line 879 of `ltaFurniture.ts`:
`addInstancedLods({ scene, obj: buildLampFestive(), matrices: <the matrices of those posts>, name: (p, lod) => (p === 'hlampFestive' ? 'ltaLampFestive' : 'ltaLampFestiveLeds') + (lod === 1 ? '' : 'L' + lod), onBeforeRender: nightHook })`
and add the six names to the `lamp` entry's `companions` in `src/game/props/propCatalog.ts:57`.
Span cables between posts are not built; `HLAMP_FESTIVE.eyes` are their anchor points.

**Cost** (measured in the workshop, `out/workshop/heritageLamp/stats.json`):

| | LOD 0 (< 14 m) | LOD 1 (< 45 m) | LOD 2 |
| --- | --- | --- | --- |
| twin head | 40,700 | 7,190 | 380 |
| single head | 34,884 | 4,982 | 290 |
| festive fixings | 8,086 | 868 | 104 |
| number decal, per figure | 12 | 12 | 0 |
| textures on the level | 9 (33.9 MB decoded) | 8 (33.6 MB) | 3 (11 MB) |
| most samplers on one material | 4 | 3 | 1 |

Eight textures of its own in all: `hlamp_base` and `hlamp_top` (albedo, normal, ORM at 1024),
`hlamp_glass_a` 256, `hlamp_digits_a` 512; plus the shared `detail_castpaint` 256. Files on disk:
0.39 MB. Draw calls: 4 parts per level per ground cell (6 with the fixings), instanced.

**How many**: counted from `public/data/open/lamp_posts.json` (978 LTA lamp posts) with the game's
own rule (road-code prefix in `HERITAGE_ROADS`, inside the 450 m build radius): 292 heritage posts,
of which 33 are twin-head (20 on Pagoda St `PAS10`, 13 on Trengganu St `TRS03`) and 259 single.
The game then drops posts it cannot snap to a kerb or that are blocked, so the placed number is a
little lower (`stats.lamp_posts.placed` at run time). Totals: all at the far level 33 x 380 + 259 x
290 = 87,650 triangles. Standing on Pagoda St (20 posts, about 12 m apart): about 4 posts within
14 m (162,800 triangles; 195,100 with fixings), 8 at the street level (57,500; 64,500), the rest far.

**Collision and knock-over**: unchanged. Each post is a `solidSquare(x, z, 0.15, 'lta:lamp')` and
the `lamp` kit in `propCatalog.ts:41` (`mode: 'pole'`, `hy: 8`). The heritage post is 4.85 m, so a
kit of its own with `hy: 4.85` would tumble better; the plinth is 0.41 m across (`r: 0.2` fits).
The prop system finds instances by mesh name and position: new parts must be listed as companions
or they stay standing when the post falls (the fixings, and already noted: only one decal of a
repeated figure falls).

**Night-light hook**: `setNight(night)` on any of the objects switches all of them (shared
materials): the LED module's face (emissive 3.2, emitters about 9), the local light term on the
lantern's own surfaces (`hlamp_top` shader, levels 0 and 1), the panes' film glow, the fairy-light
emitters. The game already calls it from the lamp meshes' `onBeforeRender` (`nightHook`,
`ltaFurniture.ts:872`); nothing to add. The pool on the ground is the game's: `lampLights`
(`ltaFurniture.ts:849`) feeds `bakeNightLights` (`GameEngine.ts:2169`) and `buildLampHaze`
(`singaporeWorld.ts:2008`). It uses `HERITAGE_LANTERN.reach` 0.52 and `.y` 3.9 for both lanterns;
the exact module centres are `HLAMP_LIGHTS.hi` (reach 0.612, y 4.19) and `.lo` (reach 0.436 the
other way, y 3.49), and its colour `#ffd3a4` is close to `HLAMP_LIGHTS.color`.

**Blockers and risks**

- The level-of-detail sets must be reset before street furniture is built: done on this branch
  (`resetObjectLods()` at the top of `buildPhotorealisticSingapore`, `singaporeWorld.ts:308`);
  the other branches do not have `objects/lod.ts` at all.
- `hlamp_top` now carries a shader patch on top of `objectMaterial`'s (two varyings, one uniform
  vec4, one uniform vec3[2]; no sampler). It compiles and draws under SwiftShader in the workshop;
  it has not been run on a GPU in the game, where the light count is part of every lit program.
- The panes are alpha-blended with `depthWrite` off: order against other transparent things (shop
  glass, the lamp haze) is by object centre, as before.
- One texture set for every post: the same patches on each.

## Third pass: the bottom metre, from a photograph at last

`set4/shop_signs/shop_signs_26.jpg` (look-only; "South Bridge Road, Singapore, 2014 (01)",
2014-07-25, CC BY-SA 4.0, Bahnfrend,
https://commons.wikimedia.org/wiki/File:South_Bridge_Road,_Singapore,_2014_(01).JPG) has a post of
this family (olive column, stencilled number 32, steel bands, swan-neck lanterns on the posts
beyond) right beside the camera, from about 0.5 m up past 2 m. It shows no cast base or fluted
drum at door height: the plain column runs on down, and the service door is a tall narrow cover
with round ends let into the column, a fixing at its head, its outline a dark line in the paint.
The paint is olive broken by red-brown blotches.

Measured against the stencilled number (taken at 2.0 m) and the planter wall beside the post
(about 0.55 m), about 365 px per metre at the post: door head about 1.4 m, its foot below 0.75 m
(out of the frame's clear part), width 0.1-0.15 m on the curved surface.

Built: the column's taper carried down to the paving (0.143 m across at the foot), a plain cast
collar at the foot (0.188 m, 30 mm high: unverified, below every frame), the door 0.84-1.34 m,
0.104 m wide with round ends, 1.6 mm proud with an eased edge and a dark joint, two triangular-key
fixings (one in each end), the red-brown blotching. `HLAMP_DOOR` now carries `w`; `DRUM`,
`drumRadial`, `rows` and `BASE_GIRTH` are gone; the `hlamp_base` set keeps its rects. Post with
fixings: 28,014 / 6,350 / 404 triangles.

Corroboration: `set4/shop_signs/shop_signs_29.jpg` (New Bridge Rd side of Chinatown) shows two
posts of this family from the outrigger rods down: the near one plain to the bottom of the frame,
the far one plain to the paving beside a concrete planter, with no cast base widening at the foot.
