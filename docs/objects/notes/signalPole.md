# 2a. Traffic-signal pole (second pass)

Code: `src/game/objects/signalKit.ts` (housings, brackets, push button, post),
`src/game/objects/signalLens.ts` (LED lenses, cowl glow, pedestrian figures, countdown, lit
states); surfaces: `tools/workshop/bake/recipes/signal.ts`; workshop entry
`tools/workshop/entries/signalPole.ts` and `tools/workshop/objects/signalPole.json` (these take
over from the older `signalPole` blocks in `objects.json` and `registry.ts`, which are now unused
and can be deleted); sheet: `docs/objects/shots/signalPole.jpg`.

## Photographs used (look-only branch; nothing from them is in the repo)

| File | Page | Date, licence | Used for |
| --- | --- | --- | --- |
| `set3/push_button_signal/push_button_signal_01.jpg`, `_02` | Amber traffic signal, Stamford Road, Singapore - 20111210-01 / -02 | 2011-12-10, CC BY-SA 3.0 (Jacklee) | amber LED array, cowl glow, cup, arm, plate and bolts, post finish |
| `_03`, `_04` | Green traffic signal, Stamford Road - 20111210-01 / -02 | same | green LED array, head against the post |
| `_05`, `_06`, `_07` | Red traffic signal, Stamford Road - 20111210-01 / -02 / -03 | same | red LED array, door, brass screws, label, module and post widths |
| `_08` | Red traffic signal in Singapore - 20070927 | 2007-09-27, CC BY-SA 2.0 | post cap and lug |
| `traffic_light/traffic_light_1.jpg` | Singapore Traffic-signs Warning-sign-03 (Maxwell Rd) | 2015-02-20, CC BY-SA 3.0 (CEphoto, Uwe Aranas) | pedestrian head from the front, vehicle head from the side, posts |

`traffic_light/traffic_light_3.jpg` (Pagoda St shophouses) shows no signal. No file shows a push
button, a backing board, an arrow aspect, a lit countdown or the foot of a post.

## Measurements (module width W = 0.300 m assumed; pixel positions are in the full-size files)

| What | Photograph | Measured | Built |
| --- | --- | --- | --- |
| Vehicle module depth | `traffic_light_1`, side view, module 475 px high | body 240 px + door 35 px = 0.174 m | 0.152 + 0.022 m |
| Cowl length | same | 385 px = 0.243 m | 0.243 m |
| Cowl cut | same | root 285 px high (cut 0.54 r below the axis); lower edge rises to 0.1 r below the axis at 0.8 of the length; front edge raked 0.17 of the length | 0.54 r, 0.1 r at 0.8, rake 0.2; 2.3 degrees of droop |
| Rim and LED array | `_05`, bottom module 624 px wide | rim outside 0.77 W; LED array 0.59 W = 177 mm | cowl root 0.233 m, flange 0.248 m; array 177 mm in a 200 mm aperture |
| LEDs, red | `_05`, crop 800,800-1180,1160 | 169 centres found, 7 rings and a centre element | 7 rings, 177 |
| LEDs, amber | `_01`, crop 700,1100-1080,1460 | 242 found, 9 rings | 9 rings, 253 |
| LEDs, green | `_03`, crop 790,1690-1160,2080 | 127 found, 6 rings | 6 rings, 127 |
| Lit colours (core / LED body / between LEDs) | `_05`, `_01`, `_03` | red #fefa76 / #fdad44 / #fd1910; amber #fefa59 / #fdd62c / #d45508; green #9cfdfc / #09caad / #092d20 | red renders #ffd7a4 / #fd8761 / #ea381a in the close shot |
| Door screws | `_05`, `_01` | two brass slotted screws on the left, 0.105 W in, at 0.17 and 0.83 of the height | the same |
| Label | `_05` | white on black, bottom right, about 0.19 W long, a small boxed mark above it | 60 x 17 mm, invented maker "ORBIS traffic"; the mark is not drawn |
| Bracket | `_01`, `_05` | black cup under the stack about 0.16 W across, angled arm, plate with two bright hex bolts on the post | 60 mm flange and 54 to 26 mm cone, 32 x 13 mm arm, 46 x 115 mm plate, two M10 heads |
| Backing board | all nine | none | none |
| Post | `_05`: 340 px against the 624 px module = 163 mm; `traffic_light_1`: 205 px against a 475 px module = 129 mm | bare galvanised pipe, spangled, streaked | 130 mm (the Maxwell Rd size, next to Chinatown), bare galvanised |
| Post top | `_08` | flat cap with a lug, about 35 mm above the head | 6 mm cap, lug and bolt |
| Pedestrian module | `traffic_light_1`, crop 0,950-600,2250 | 540 x 565 px (0.956); rim 0.89 W; clear aperture 440 px | 0.29 x 0.30 m; rim 0.267 m; 0.241 m clear |
| Standing man | same | 0.80 of the aperture tall, 0.32 wide, outline in single LED rows at a pitch of 0.024 of the diameter | 0.80, 0.325, 0.024 |
| Walking man | same (unlit) | 0.76 tall, 0.44 wide, limbs three LEDs wide | 0.77, 0.44, three wide |
| Countdown | same (unlit) | two seven-segment digits behind the standing man: 0.19 wide, 0.625 tall, 0.50 apart, double rows | 0.19, 0.625, 0.48, double rows |
| Pedestrian fixings | same | a screw in the rim at 3 and 9 o'clock, label bottom left, black cup and plate under and over | the same |

What was wrong in the first pass: the lenses were plain discs; the vehicle door had hinges on the
left and a latch on the right (it has two brass screws on the left); the brackets were galvanised
channel with a band (they are black: cup, arm, bolted plate); the heads stood 0.21 m off the post
(they sit almost against it); the pedestrian module was wider than tall (it is slightly taller
than wide); the galvanised box over the pedestrian head belongs to the street-name sign; the post
was grey paint on a 114 mm tube (bare galvanised, 130 mm or more).

## Numbers (measured by the workshop)

| Part | LOD 0 | LOD 1 | LOD 2 | Switch |
| --- | --- | --- | --- | --- |
| Vehicle head | 11,666 | 1,868 | 180 | 12 m, 40 m |
| Pedestrian head | 5,584 | 1,156 | 108 | 12 m, 40 m |
| Push button | 2,366 | 578 | 108 | 8 m, 28 m |
| Post (3.7 m) | 1,208 | 240 | 12 | 12 m, 40 m |
| One lens (dome) | 336 | 60 | 8 | chosen by the caller (`level`) |
| One cowl glow | 432 | 72 | 12 | same |
| Sheet assembly (post, 2 heads, button, 5 lenses, 3 glows) | 23,800 | 4,358 | 484 | |

Textures: `signal_a/_n/_o.webp` at 1024 (shared by all four housing parts; about 16 MB decoded
with mips), the shared 256 tiles `detail_plastic` and `detail_galv`, and two canvases drawn at
start-up: vehicle LEDs 1024 x 1024 (5.3 MB) and pedestrian LEDs 1024 x 512 (2.7 MB). Own textures:
5. Samplers per material: housings 4 / 3 / 1 by level, lenses 1, glow 0. Draw calls: one per part
and level per ground cell (as `addInstancedLods`), plus three for all lenses of the district.

## Lit states

`buildSignalLenses(matrices, attrs, { level?, clock? })` returns
`{ meshes, setVehicleAspect, setPedState, setInstanceState, setNight, dispose }`.

- `matrices`, `attrs` are exactly the game's `lensM` and `lensA`: one matrix per lens (head matrix
  times the lens seat, scaled by the aperture diameter in x and y) and four numbers per lens:
  aspect (0 red, 1 amber, 2 green, 3 standing man, 4 walking man, 5 flashing amber, 6 dark), phase
  group, cycle offset, cell (3 = the green lens is an arrow).
- Three instanced meshes: `ltaSignalLenses` (vehicle lenses), `ltaSignalGlow` (the inside of each
  cowl, additive), `ltaPedLenses`. The aspect rides in an instanced attribute `aLens`; one LED
  atlas per material is addressed by cell in the fragment shader; nothing is rebuilt when a
  state changes.
- `auto` (default): the vertex shader takes the timing constants and the clock from
  `trafficSignals.ts`, as the present lens shader does, so cars and walkers obey what is shown.
  The countdown shows in the upper pedestrian aperture during the flashing phase:
  `ceil(PED_FLASH_END - t)`.
- Forced: `setVehicleAspect('off' | 'red' | 'amber' | 'green' | 'redAmber')` and
  `setPedState('off' | 'red' | 'green' | 'flash', countdown?)` for the whole set (uniform
  `uForce`); `setInstanceState(i, state)` for one lens (written into `aLens.y` as
  16 x (code + 1), so no extra attribute). Red with amber is not part of the Singapore sequence;
  it exists as a forced state only.
- Far away the dots merge in the mip chain; the shader lifts the mean (up to 2.2 times) so a
  distant lens still reads as lit.
- `setNight(true)` raises the lamp gain to 1.8 (bloom threshold at night is 0.7; the LED centres
  are about 1.9 by day).

## Integration

Already wired by the first pass, and therefore changed by this one without touching the placement:
`src/game/ltaFurniture.ts` lines 1064-1066 call `buildVehicleHead()`, `buildPedHead()` and
`buildPushButton()` through `addInstancedLods` (mesh names `ltaSignalHeads`, `ltaPedHeads`,
`ltaPushButtons`, with `L0` and `L2` forms). With no argument the builders fit the present
placement (post radius 0.057, heads 0.267 / 0.247 m in front of the axis), so the new housings
appear in the game as they are, with long bracket arms, round the old flat lenses.
On `origin/am-integrate2`, `origin/am-realism` and `origin/am-facades` the code replaced is the
private `vehicleHeadGeometry()` (`ltaFurniture.ts` line 364), `pedHeadGeometry()` (382) and
`signalLensMesh()` (1842, called at 1150); on `origin/am-props` the same at 250, 268, 1692 and
1020.

To finish the job in `buildLtaFurniture()` (current tree):

1. Lenses: line 1078, `const lens = signalLensMesh(lensM, lensA)` becomes
   `const lit = buildSignalLenses(lensM, lensA); lit.meshes.forEach((m) => { scene.add(m); meshes.push(m); });`
   and `signalLensMesh()` (line 1786) goes. `lensM` and `lensA` stay as they are. The phase code
   (lines 1027-1061: `lensA[... + 1] = grp`, `lensA[... + 2] = off`, `addSignalHead`) is
   unchanged; the new shader reads the same attribute layout and the same constants
   (`SIGNAL_CYCLE`, `SIGNAL_GROUP_SHIFT`, `SIGNAL_GREEN_END`, `SIGNAL_AMBER_END`, `PED_WALK_END`,
   `PED_FLASH_END`, `signalClock`).
2. The real fit: line 931 `const R_POLE = 0.057` becomes `SIGNAL_REAL.rPole` (0.065); line 965
   `const off = R_POLE + (kind === 'veh' ? 0.21 : 0.19)` becomes
   `kind === 'veh' ? SIGNAL_REAL.vehOff : SIGNAL_REAL.pedOff` (0.156, 0.152); the builders are
   called with `{ rPole: SIGNAL_REAL.rPole, off: SIGNAL_REAL.vehOff }` (and `pedOff`). With heads
   this close to the post a vehicle head and a pedestrian head at right angles overlap unless the
   vehicle head is at least 0.9 m above the pedestrian one: line 991 `3.05` becomes `3.2`.
   Heads side by side on one post (line 992, `sameDir * 0.36`) need 0.32 m of spacing and their
   own short arm; overhead heads (line 1022) hang from the mast arm and should be built with
   `off` set to the arm's distance.
3. The post: line 1025 pushes a scaled unit cylinder into `ltaPoles`. Replace it for signal posts
   with `buildSignalPost({ height, rPole })` through `addInstancedLods`, one set per height (the
   placement makes five: 2.65, 3.35, 3.55 / 3.7, and 6.45 m for mast posts), keeping the mesh name
   `ltaPoles` at the street level so the prop system still finds them, or adding the new name to
   it (below).
4. Push buttons: line 1002 already uses `R_POLE + 0.036`; pass `{ rPole }` to `buildPushButton`.

Signatures:

```ts
buildVehicleHead(fit?: { rPole?: number; off?: number }): DetailObject
buildPedHead(fit?: { rPole?: number; off?: number }): DetailObject
buildPushButton(fit?: { rPole?: number }): DetailObject
buildSignalPost(o?: { height?: number; rPole?: number }): DetailObject
signalGeometry(part, q, postH?, fit?): THREE.BufferGeometry
buildSignalLenses(matrices: THREE.Matrix4[], attrs: ArrayLike<number>, o?: { level?: 0 | 1 | 2; clock?: () => number }): SignalLensSet
```

How many: `public/data/open/traffic_signals.json` has 338 surveyed aspects; 139 lie in the
450 m disc the game builds (`PLAIN_RADIUS`). Grouped as `ltaFurniture.ts` groups them (aspects
within 0.8 m share a post) that is 72 signal posts and 22 beacons; 70 vehicle heads (56 on posts,
14 overhead), 47 pedestrian heads, at most 47 push buttons, 304 lenses (210 vehicle, 94
pedestrian). Counted with a script over the data; a few are dropped at run time when the snap to
the kerb fails. Totals: everything at LOD 2 23,616 triangles; everything at LOD 1 229,538 (never
the case: cells switch by distance); one junction of 8 vehicle and 6 pedestrian heads, 6 buttons
and 8 posts at LOD 0 150,692; all lenses and glows at the street level 33,360 in 3 draw calls.
Textures are paid once: about 24 MB decoded.

Collision and knock-over (`src/game/props`): `propSystem.ts` line 157 collects meshes by name
(`ltaPoles`, `ltaSignalHeads`, and `POLE_ATTACHMENTS` in `propCatalog.ts` line 67). A post with a
vehicle head or a mast arm stays solid (line 223); a pedestrian-only post is a `pedSignal` prop
whose attachments within 0.7 m fall with it. `ltaPedHeads`, `ltaPushButtons` and
`ltaSignalLenses` are already in the list; add `'ltaPedLenses'` and `'ltaSignalGlow'` (and the
post's `L0` / `L2` names if it gets them), or the pedestrian lenses of a knocked-over post stay
in the air. The collider stays `solidSquare(s.x, s.z, 0.12, 'lta:signal')` (line 949); with the
130 mm post 0.14 is nearer.

Night hook: the lenses read the clock in `onBeforeRender`; the day/night toggle needs one call,
`lit.setNight(isNight())`, for which the existing `isNight()` (line 804) in an `onBeforeRender`
of `lit.meshes[0]` is enough. The housings have no night state.

Blockers: none in the build order (`resetObjectLods()` now runs before the furniture). The lens
materials are a `MeshStandardMaterial` with one extra sampler and a `ShaderMaterial` with none;
they must be compiled under WebGL 2 (integer bit operations pick the countdown segments), which
three 0.172 always is. The glow is additive and unsorted: against other transparent surfaces
(glass canopies) it may draw over them at grazing views.

## Still differs / not verified

See the sheet. Chiefly: no photograph of the push button, of a lit countdown, of an arrow aspect
or of the post's foot; the cover's reflections are fainter than the photographs'; the figures are
drawings to the measured proportions, not copies of the LED boards; the top fixing of the vehicle
head is a plausible fit; the running game still uses the old fit and lens mesh until the steps
above are made.
