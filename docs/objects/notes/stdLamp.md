# Standard galvanised street-lighting column: second pass

Code `src/game/objects/stdLamp.ts`; surfaces `tools/workshop/bake/recipes/stdLamp.ts`; workshop
`tools/workshop/objects/stdLamp.json` and `entries/stdLamp.ts` (these replace the entry of the same
name in `objects.json` / `registry.ts`, which are left as they were); sheet
`docs/objects/shots/stdLamp.jpg`.

## Photographs

The first pass had none. Every exterior photograph of the look-only set was searched for a column
in the background (about 160 files); four show one, all small and far off:

| File | Shows | Used for |
| --- | --- | --- |
| `set2/bus_dd_enviro500/bus_dd_enviro500_03.jpg` (the same photograph as `bus_double/bus_double_3.jpg`: SBS Transit SG6347Z 974 2024-08-29 - 2, S5A-0, CC BY 4.0) | a column at the right edge from the ground to the start of the bend, 23 px wide | section, colour, black foot, both joints, number label, sticker, the arm let into the shaft |
| `set2/police/police_02.jpg` | two whole columns against the sky | bend radius, outreach, the lantern's outline and photocell, banner frame (not built) |
| `set2/bus_dd_enviro500/bus_dd_enviro500_07.jpg` | the lower 4 m of a column at the left edge | the joint ring, a taped notice, foot in turf with no flange |
| `set3/bus_stop_sg/bus_stop_sg_01.jpg` | the same kind of column at night, lantern lit | that it is one white source; nothing measurable |

Also looked at and of no use: `traffic_light/traffic_light_1.jpg` (a column far out of focus),
`set3/bus_stop_sg/bus_stop_sg_07.jpg`, `bus_single/bus_single_1.jpg`,
`set2/bus_dd_enviro500/bus_dd_enviro500_06.jpg`, `set2/bus_dd_volvo_b9tl/bus_dd_volvo_b9tl_07.jpg`
(poles too small or cut off).

Measured (pixel positions and the assumed scales are on the sheet):

| What | Photo | Built |
| --- | --- | --- |
| section | two flats with a sharp step in tone (6 px `#97a2a6`, 14 px `#6f787f`-`#7a8187`) | octagonal (was round) |
| zinc colour | `#899596` lit flat, `#717c81` next flat | albedo about `#959da0`, dull (metalness x 0.62, roughness 0.6) |
| black foot | 0.28 m, `#222c33` | 0.27 m |
| base length | shoulder at 0.39 m | 0.40 m, 185 mm across flats |
| joint of lower and upper lengths | 2.77 m, widths 0.86 | 2.80 m, 165 to 145 mm (0.88) |
| number label | 0.33 m tall, 0.4 of the width, centre 1.56 m, dark red, white figures stacked | 0.33 x 0.068 m at 1.57 m, one decal per figure |
| arm | round tube let into the shaft top with a ring, 0.58 of the shaft's width | 76 mm tube in a 120 mm top (0.63) |
| bend and outreach | one quarter bend of 0.9 m radius, lantern tip 2.05 m out | 0.90 m, 2.18 m |
| foot | no flange or bolts visible | flange and bolts removed; mortar haunch |

Not measured: the mounting height (kept at 9.84 m, see below), the lantern's size (kept), the door.

## What changed in this pass

- **Column** rebuilt to the table above: three octagonal lengths with shoulders, a cap, a round
  arm tube through one quarter bend into an outreach rising 5 degrees, socket ring and set screws.
- **Lantern**: slimmer entry, cooling fins, photocell, clamp collar; its underside sits where the
  game's lens mesh is. With `led: true` it has its own LED board (4 x 9 emitters under lenses,
  drawn in the shader) behind a flat glass in a black gasket.
- **Surfaces**: each length its own grey and spangle size; drainage runs in the zinc; the seam weld
  down one arris with heat tint; heat tint and dirt at the joints, white rust creeping from the
  laps and dark runs below; white-rust patches and pin-point bloom; rub rings where banner straps
  sat, one black tie left with its tail, the shadow of another; tape tabs, a paper corner and the
  cleaner rectangle of an old notice; the red and white sticker; the black foot with a brushed top
  edge, worn on the arrises; base dirt and bright scuffs; the maroon label; droppings on the lantern.
- **Glass**: as the heritage panes (environment reflection with Fresnel, not thinned by
  transparency, specular capped), with gasket and dust film drawn in the shader: no texture.
- **Night** (with `led: true`): the board is the hot source (emitters about 13 against a bloom
  threshold of 0.7), the glass takes a faint glow.
- **Number**: `buildStdLampDigit(d)` and `slamp_digits_a.webp` (256).

## Integration

**Replaces**: on this branch `buildLtaFurniture()` already places the column
(`src/game/ltaFurniture.ts:865-866`, `buildStdLamp({ twin })`, mesh names `ltaLampStd`,
`ltaLampTwin` with `L0` / `L2` forms) and still draws its own lens mesh from the private
`stdLampGeometry(double)` at line 182 (`ltaLampLens`, `ltaLampLensTwin`, lines 867-868, material
`lensMat` lit by `nightHook`). On `origin/am-integrate2`, `origin/am-realism` and
`origin/am-facades` the code replaced is `stdLampGeometry(double)` at `src/game/ltaFurniture.ts:175`
with its `addInst` calls just before line 952; on `origin/am-props` line 167 and the calls before
line 826.

**Signatures** (earlier names kept; `SLAMP_RECTS` keeps its keys and gains `cell`, `label`):

```ts
buildStdLamp(o: { twin: boolean; led?: boolean }): DetailObject   // part slamp (+ slampLed; + slampGlass at LOD 0) 
buildStdLampDigit(d: number): DetailObject                        // part slampNo<d>; top place, move down SLAMP_NUMBER.pitch (0.095 m) per further figure
stdLampGeometry(q: 0|1|2, twin: boolean)                          // unchanged signature
SLAMP_LIGHTS = { a: [0, 9.827, 1.868], b: [0, 9.827, -1.868], color: '#fff1dc', kelvin: 4000, poolRadius: 14 }
SLAMP_NUMBER, SLAMP_SHAFT, SLAMP_DOOR
```

Called as today (`{ twin }`) nothing else has to change: the shell's underside is where the old
one was, so `ltaLampLens` still sits flush under it. To use the object's own lamp instead: pass
`led: true`, delete the two `addInst('ltaLampLens...')` lines and `lensMat`, name the new parts
(`slampLed` -> `ltaLampLens` keeps the prop system's companion name; `slampGlass` -> a new name to
add to `propCatalog.ts:57`), and call `setNight` from `nightHook`. To show numbers: per column push
one matrix per figure of the LTA lamp number, translated down by `i * SLAMP_NUMBER.pitch * scale`,
as the heritage digits are (lines 843-845), and add `ltaLampStdNo0`-`9` to the companions.

**Cost** (measured, `out/workshop/stdLamp/stats.json`):

| | LOD 0 (< 16 m) | LOD 1 (< 55 m) | LOD 2 |
| --- | --- | --- | --- |
| single arm, as the game calls it | 3,916 | 850 | 96 |
| single arm with `led` | 3,920 | 852 | 98 |
| twin arm with `led` | 6,484 | 1,358 | 164 |
| number decal, per figure | 2 | 2 | 0 |
| textures on the level | 5 (16.6 MB decoded) | 4 (16.3 MB) | 1 (5.3 MB) |
| most samplers on one material | 4 | 3 | 1 |

Four textures of its own: `slamp` (albedo, normal, ORM at 1024) and `slamp_digits_a` 256; plus the
shared `detail_galv` 256. Files on disk: 0.20 MB. Draw calls: 1 part per level per ground cell (2
or 3 with `led`), instanced.

**How many**: from `public/data/open/lamp_posts.json` with the game's rule (road code not in
`HERITAGE_ROADS`, inside the 450 m build radius): 402 standard columns, 205 on the arterials
(`MAIN_ROADS`, scale 1.0) and 197 on side roads (scale 0.82); the game makes a column twin-arm
when carriageway lies on both sides, and drops those it cannot snap or that are blocked
(`stats.lamp_posts.placed` at run time). All at the far level: 402 x 98 = 39,400 triangles (a
little more for the twins). On South Bridge Rd or New Bridge Rd (columns about 25 to 30 m apart,
both sides) 1 or 2 are within 16 m (about 8,000 triangles) and 6 to 8 at the street level (7,000).

**Collision and knock-over**: unchanged: `solidSquare(x, z, 0.15, 'lta:lamp')` and the `lamp` kit
(`propCatalog.ts:41`, `mode: 'pole'`, `hy: 8`, debris colour `0x6b7178`, `glass: true`). The foot
is 0.2 m across corners. The column has no flange now, so a fallen one leaves no base plate behind;
if the stump should stay, the base length (0 to 0.40 m) would have to become a part of its own.

**Night-light hook**: today the game lights `lensMat` in `nightHook` (`ltaFurniture.ts:872-876`)
and takes the pool from `lampLights` (reach 1.85 and height 9.7 times the column's scale, line 849:
`SLAMP_LIGHTS.a` is reach 1.868, height 9.827). With `led: true`, `setNight(night)` on the object
replaces the `lensMat` line.

**Blockers and risks**

- Height is not from a photograph: the lantern stays at 9.84 m (8.07 m on side roads) to match the
  game's lens and light positions. If a measured height arrives, change `H` in `stdLamp.ts`, the
  two numbers at `ltaFurniture.ts:849` and the private lens geometry together.
- The flat glass and the LED board are 3.5 mm apart: fine at the close level (the glass is only
  there), not meant for other levels.
- Not yet run in the game on a GPU.

## Third pass: mounting height measured

`set3/bus_stop_sg/bus_stop_sg_01.jpg` (look-only, Singapore Flyer bus stop) shows a column of
this kind with the round green drum bin standing at its foot (the bin is 0.97 m tall, measured
in `bus_stop_sg_07.jpg` for item 4). In the crop x 1060-1300, y 380-960 the bin spans 103 px at
2x, about 106 px per metre at the column; the lantern is 1,015 px above the paving: about 9.5 m
(+-0.6 m, from the bin's height and the small difference in distance). The model's 9.6 m shaft
with the lantern at 9.84 m agrees, so the geometry is unchanged. On the same column: a banner
frame from about 4.2 to 6.25 m and a diamond warning sign at about 2.4-3.3 m (not built).
