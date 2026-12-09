# 8. Bus stop: shelter, benches, totem sign, route panel, light fittings

Code: `src/game/objects/busStopKit.ts` (geometry, materials, builders), `busStopFaces.ts` (the
printed faces and the route text), `busStopDims.ts` (dimensions shared by both).
Surfaces: `tools/workshop/bake/recipes/busstop.ts` -> `public/textures/objects/busstop_{a,n,o}.webp`
and `busroof_{a,n,o}.webp`.
Workshop: `tools/workshop/objects/busStop.json`, `tools/workshop/entries/busStop.ts`.
Sheet: `docs/objects/shots/busStop.jpg`. The sheet prints, under "Checked against the
photographs", each thing measured, in which file and at which pixels, and what was built from it.

## Photographs (look-only; nothing from them is in the repo)

| File in the look-only set | Page | Date, licence, author | Used for |
| --- | --- | --- | --- |
| `set3/bus_stop_sg/bus_stop_sg_01.jpg` | https://commons.wikimedia.org/wiki/File:After_Singapore_Flyer_bus_stop_12-05-2024.jpg | 2024-05-12, CC BY-SA 4.0, LN9267 | the totem sign (proportions, bands, pictogram, grid, case, feet), benches, lit poster case, a lit fitting; night |
| `set3/bus_stop_sg/bus_stop_sg_05.jpg` | https://commons.wikimedia.org/wiki/File:Robinson_Road_bus_stop_(Singapore)_11Jul2026.jpg | 2026-07-11, CC BY 4.0, RFNirmala | route panel in its case (two columns of rows), lime of the grid, soffit strips, light fittings and conduit, the stop-name plate on the fascia |
| `set3/bus_stop_sg/bus_stop_sg_07.jpg` | https://commons.wikimedia.org/wiki/File:Singapore_Expo_bus_stop_03-12-2024.jpg | 2024-12-03, CC BY-SA 4.0, LN9267 | daylight colours of the sign livery, the blue line down the post. Also shows a green public litter bin (x 500-670, y 895-1160) |
| `set3/bus_stop_sg/bus_stop_sg_08.jpg` | https://commons.wikimedia.org/wiki/File:Singapore_Zoo_bus_stop_02-12-2024(2).jpg | 2024-12-02, CC BY-SA 4.0, LN9267 | looked at, not used (a different shelter type) |
| `set3/bus_stop_sg/bus_stop_sg_02.jpg`, `_03`, `_06` | see `set3/REFS.md` | 2004 to 2009 | retired operator plates and an advertising shelter: not used |
| `set3/bus_stop_sg/bus_stop_sg_04.jpg` | see `set3/REFS.md` | 2021 | retired orange seats: not used |
| `bus_double/bus_double_4.jpg`, `bus_double_5.jpg` | first pass (below) | 2024 | seamed sheet roof, round columns with foot shrouds, framed screens |

### Measurements

Totem (`bus_stop_sg_01.jpg`, sign at x 1420-1700, y 316-1362 of 1920 x 1440; perspective not
corrected, about 3 %): width 256 px, height 1046 px, ratio 4.08 -> 0.74 x 3.00 m. Posts 28 px
-> 80 mm. From the top, as fractions of the height:

| Band | Photo | Built (m) |
| --- | --- | --- |
| mark on dark teal | 0 - 0.063 | 0.190 |
| bus pictogram on blue | 0.063 - 0.134 | 0.215 |
| stop code, white on blue | 0.134 - 0.150 | 0.050 |
| stop name, dark on white | 0.150 - 0.176 | 0.075 |
| service grid, 5 x 4, lime | 0.190 - 0.268 | 0.235 |
| two dark plates | 0.268 - 0.45 | 0.190 + 0.360 |
| strip | 0.45 - 0.475 | 0.070 |
| glazed case, A1 portrait sheet | 0.475 - 0.75 | 0.900 (opening 0.54 x 0.83) |
| rail | 0.75 - 0.775 | 0.070 |
| open legs on round domed feet | 0.775 - 1 | 0.605 |

Pictogram (panel enlarged 4x, 780 px wide): a bus front 200 px wide -> 148 mm; code digits 50 px
-> 37 mm; grid rows 72 px -> 54 mm (built 58.75).

Colours (mean of masked pixels): pictogram plate `#2b8fb1`, code strip `#0e80b5`, dark ground
`#144451`, mark band `#235b66`, amber `#d09118` (`_07`, daylight); grid `#abd274` (`_05`).
Built: `#2389bb`, `#0e80b5`, `#15455a`, `#235b66`, `#d99a1c`, `#abd274`
(`BUS_SIGN_COLORS` in `busStopFaces.ts`).

Roof and fittings (`bus_stop_sg_05.jpg`): soffit strips along the length, 7 to 8 joints across
the depth -> nine 288 mm strips with 8 mm V gaps; a batten fitting per bay with an opal diffuser,
three toggle clips a side, a black flexible tail into a box on a surface conduit run -> three
fittings 1.27 m long; fascia plate "B03 ROBINSON RD", about 5.5 : 1 -> 1.12 x 0.14 m.

Benches (`bus_stop_sg_01.jpg`, x 1290-1470, y 780-1060): two flat benches end to end on two box
legs each, seat about 0.47 m high; the further one has tube arm rests. Slats cannot be resolved.

## Built

- `buildBusShelter()`: columns, screens, cases, two benches (four aluminium slats on two box
  legs; three arm hoops on the second) on the `busstop` set; the whole roof on the `busroof` set
  (one deck surface 9 x 2.66 m with four seams, nine soffit strips, front, back and end fascia
  each on their own texels, arms, three batten fittings with clips, flexible tails, boxes, a
  conduit run on saddles and its supply down the second column); the lamp diffusers as their own
  part (`busShelterLamp`, lit by `setNight`); the glass (`busShelterGlass`).
- `buildBusPoleSign()`: the totem (posts, feet, body, strip, case with door frames, hinges, cam
  locks, rail) and its glazing. It stands across the pavement: faces to +x and -x.
- `buildBusStopFaces(info)`: nine quads. Per stop: the sign face both sides and the fascia plate
  (one canvas, 512 x 1272) and the route panel in the totem's case and the shelter's case (one
  canvas, 666 x 1024). Shared by all stops: notices on the back of the totem, the poster.
  `busRoute(service, stopCode)` gives each service its own destination, next points, times and
  frequency; stops whose code ends in 9 show the opposite direction.
- `buildBusStopLights()`: three point lights under the fittings (optional; used by the workshop).
- Glass: one 512 canvas (frosted dots, dust towards the rails, green edge, faint wipe and finger
  marks) on a material that adds both faces' reflection at full strength and hides the
  background by opacity plus Fresnel.
- Wear: dirt collars at every foot, splash, shoe marks and drips on the screen panels, paper,
  tape and dirt outlines of old notices on the columns (two different sets, alternating), seat
  polished, scratched along its length, rubbed black, with trodden gum; roof deck with ponding
  beside the seams, puddle rings, leaves, bird lime, lichen at the low edge; streaks under the
  fascia capping and algae on the back lip; dust tide, fly spots and water marks on the soffit.

## Numbers (measured with `triCount`)

| Piece | LOD 0 | LOD 1 | LOD 2 | LOD switch (m) |
| --- | --- | --- | --- | --- |
| shelter steelwork (`busShelter`) | 16,484 | 2,166 | 396 | 22, 70 |
| roof (`busShelterRoof`) | 8,678 | 464 | 12 | |
| lamp diffusers (`busShelterLamp`) | 48 | 66 | 66 | |
| glass (`busShelterGlass`) | 12 | 12 | 12 | |
| totem (`busPoleSign`) | 4,336 | 456 | 40 | 16, 55 |
| totem glazing (`busPoleSignGlass`) | 4 | 4 | none | |
| printed faces | 18 | 18 | 18 | not switched |
| one stop | 29,580 | 3,186 | 544 | |

Textures (decoded, with mipmaps):

| Texture | Size | MB | Shared by |
| --- | --- | --- | --- |
| `busstop_a/_n/_o` | 1024 x 1024 x 3 | 16.8 | all stops |
| `busroof_a/_n/_o` | 1024 x 1024 x 3 | 16.8 | all stops |
| `detail_powder` | 256 | 0.35 | every powder-coated object |
| glass canvas | 512 | 1.4 | all stops |
| poster canvas | 768 x 1152 | 4.7 | all stops |
| notices canvas | 666 x 1024 | 3.6 | all stops |
| sign canvas | 512 x 1272 | 3.5 | one stop |
| route-panel canvas | 666 x 1024 | 3.6 | one stop |

Samplers per material: 4 at LOD 0 (albedo, normal, ORM, detail), 3 at LOD 1, 1 at LOD 2; glass 1;
each printed face 1 (map and emissive map are the same texture); lamp diffusers 0.
Draw calls per stop at LOD 0: 4 (shelter) + 2 (totem) + 9 (faces) = 15.

## Integration

**Replaces**: `buildLtaBusStop()` in `src/game/busStop.ts` (line 33), called once per stop from
`src/game/singaporeWorld.ts` line 1975 (`for (const [bx, bz, bName] of data.busStops) ...`).
The file and the call are the same on `origin/am-integrate2` (call at line 1972),
`origin/am-props` (1891), `origin/am-realism` (1900) and `origin/am-facades` (1966):
`git diff` of `busStop.ts` against each is empty. Inside the function the new pieces replace the
inline meshes from "canopy" down to the pole sign (lines 103 to 226: canopy, columns, perforated
panels, poster box, route panel, bench, pole and flag). Keep the pad, the dustbin (or the
litter-bin object), the BUS box, the Maxwell link and the colliders.

**Calls** (in the stop's group; the game's group stands 0.05 m up with a 0.07 m pad, so place
the pieces at y = 0.07; local +z to the road, +x along it, as now):

```ts
import { BUSSTOP, buildBusShelter, buildBusPoleSign, buildBusStopFaces, type BusStopInfo } from './objects/busStopKit';
const shelter = buildBusShelter();                      // DetailObject, lodDistances [22, 70]
const sign = buildBusPoleSign();                        // DetailObject, lodDistances [16, 55]
const faces = buildBusStopFaces({ code, name, services, road }); // { group, setNight(night), dispose() }
grp.add(shelter.lods[n].toGroup());                     // one group per level, shown by distance
const s = sign.lods[n].toGroup(); s.position.set(BUSSTOP.pole.x, 0, BUSSTOP.pole.z); grp.add(s);
grp.add(faces.group);
```

`BusStopInfo` gained an optional `road` (for the fascia plate); `STOP_INFO` has none yet, and
the plate falls back to the stop name. `buildBusPoleSign(services)` and `busSignFaceSize(n)`
still accept their old argument and ignore it. `buildBusStopFaces` is called before the sign
typeface is needed: await `loadSignFonts()` from `ltaSignFaces.ts` first (the game already does
for the street-name signs), or the names are drawn in the fallback sans.

**How many**: `public/data/chinatown_real.json` has 8 entries in `busStops` (counted with
`len(json['busStops'])`; two share the name "Opposite Hong Lim Comple" and so the same
`STOP_INFO` record), all built by the loop above. `public/data/open/bus_stops.json` lists 25
surveyed stop codes in the wider window, not used for building.

| 8 stops | Triangles | Textures |
| --- | --- | --- |
| all far (LOD 2) | 4,352 | |
| one close, one mid, six far | 36,030 | |
| all close (never happens) | 236,640 | |
| shared textures | | 43.6 MB |
| per-stop canvases, 8 x 7.1 MB | | 56.8 MB |

The per-stop canvases are the larger cost: draw them only for stops within about 80 m (call
`faces.dispose()` beyond), or at half size (`drawBusSignFace(g, info, 1)`,
`drawBusInfoPanel(g, info, 1)`) until the player is within 25 m. That brings the eight stops to
about 14 MB.

The stops are single placements, so a group per level switched by distance is enough. They can
also go through `addInstancedLods` (eight matrices per piece), which cuts the draw calls; the
printed faces stay per stop.

**Collision and knock-over**: nothing is knocked over. `src/game/props/propCatalog.ts` (line 8)
keeps shelters as solid walls, and no part name here is in the prop catalogue. The existing
collider lines stay valid with one change: rear line `block(-4.2, -1.25, 4.0, -1.25, 0.12)`
(columns, screens, poster case, which now ends at x = 3.76 with the end column clear at 3.9);
bench line `block(-3.0, -0.95, 0.6, -0.95, 0.2)` (the two benches span exactly that); the pole
`block(4.95, 1.1, 4.95, 1.1, 0.08)` should become `block(4.95, 0.76, 4.95, 1.44, 0.06)`, since
the totem is 0.74 m wide across the pavement. Colliders are tagged `busShelter` by `tagBoxes`
right after the loop.

**Night**: `shelter.setNight(night)` lights the diffusers (emissive 3.0, above the bloom
threshold of 0.7; one shared material, so one call serves every stop) and `faces.setNight(night)`
lights the poster and the cased sheets (per stop for the route panel). Call both where the
heritage lamps do it: from an `onBeforeRender` that reads `window.__zb.timeOfDay`
(`ltaFurniture.ts` line 872), or directly in `GameEngine.toggleTimeOfDay()` (line 4022). For
light on the ground add each fitting to the lamp pool: `lampLights.push({ x, z, h: 2.6, warm:
true })` at the world position of `BUSSTOP.lamps.x[i], BUSSTOP.lamps.z` (three a stop, 24 in
all), or use `buildBusStopLights()` for the nearest stop only (three unshadowed point lights).

**Blockers**
1. Order: `buildLtaFurniture()` (called at `singaporeWorld.ts` line 1984, after the bus stops)
   starts with `lampLights.length = 0`, so lights pushed while building the stops are wiped.
   Push them after that call, or move the bus-stop loop below it.
2. `resetObjectLods()` now runs at the top of `buildPhotorealisticSingapore()` (line 308),
   before anything is built, so it no longer clears sets made by the stops on this branch. On a
   branch where it is still called later, register the stops after it.
3. The glass material uses custom blending (one, one-minus-source-alpha) and writes its own
   alpha; it has not been seen through the game's full post chain on a GPU, only in the
   workshop's (the same `RenderPipeline` at the high tier, on SwiftShader).
4. The game's poster and route-panel quads were `MeshBasicMaterial`; the new faces are lit
   (`MeshStandardMaterial`), so they darken in shade as the rest does.

## Names

`BUSSTOP`, `TOTEM`, `BUSSTOP_RECTS`, `BUSROOF_RECTS`, `BUS_GLASS_PERIOD`, `BUS_LAMP`,
`BUS_SIGN_COLORS`, `BUS_SIGN_ROWS`, `busStopGeometry()`, `busSignFaceSize()`, `buildBusShelter()`,
`buildBusPoleSign()`, `buildBusStopFaces()`, `buildBusStopLights()`, `busRoute()`,
`drawBusSignFace()`, `drawBusInfoPanel()`, `drawBusNotices()`, `drawBusPoster()`, `BusStopInfo`,
`BusRoute`. Part (mesh) names: `busShelter`, `busShelterRoof`, `busShelterLamp`,
`busShelterGlass`, `busPoleSign`, `busPoleSignGlass`, `busSignFace`, `busNamePlate`,
`busInfoFace`, `busNoticeFace`, `busPosterFace`. Changed from the first pass: `BUSSTOP.bench`
(now two benches), `BUSSTOP.ad.x` (3.35 -> 3.13), `BUSSTOP.info` (portrait), `BUSSTOP.pole`
(the totem's position; `h` 3.0), the rect table, and the shape of the sign. Nothing in
`src/game/busStop.ts` is touched.

## Still differs or is unverified

See `fallsShort` in `tools/workshop/objects/busStop.json` (printed on the sheet).
