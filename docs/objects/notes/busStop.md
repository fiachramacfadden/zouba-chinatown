# 8. Bus stop: shelter, bench, pole sign, route panel

Code: `src/game/objects/busStopKit.ts` (uses the helpers in `src/game/objects/kitGround.ts`).
Surfaces: `tools/workshop/bake/recipes/busstop.ts` -> `public/textures/objects/busstop_{a,n,o}.webp`.
Workshop: `tools/workshop/objects/busStop.json`, `tools/workshop/entries/busStop.ts`.
Sheet: `docs/objects/shots/busStop.jpg` (with the photographs: `ZB_REFS=<refs checkout> python3
tools/workshop/sheet.py busStop` -> `out/workshop/busStop/sheet-with-refs.jpg`, not committed).

## Photographs (look-only, Wikimedia Commons; nothing from them is in the repo)

Every file in `bus_single/` and `bus_double/` of the look-only set was opened and searched for
bus-stop furniture. Two show part of a shelter; none shows a pole sign or a route panel.

| Page | Date | Licence, author | What it shows |
| --- | --- | --- | --- |
| https://commons.wikimedia.org/wiki/File:(SGP-Singapore)_SBS_Transit_SG6351K_974_2024-08-03.jpg | 2024-08-02 | "Attribution" (as stated on the file page) | right edge, seen from above: a flat shelter roof of grey sheets with raised seams running along its length (about half a metre apart) and a plain fascia with a lip; round columns; a grey plank bench on round posts; a second, higher roof behind |
| https://commons.wikimedia.org/wiki/File:(SGP-Singapore)_SBS_Transit_SG6352H_23_2024-01-25.jpg | 2024-01-25 | "Attribution" (as stated on the file page), S5A-0 | right edge: the end of a shelter: round grey posts on a flared foot shroud, a framed end screen with a solid grey lower panel and glass above, a white boxed roof edge |

Looked at and found to show no bus stop: `bus_single_1` to `_6`, `bus_double_1`, `_2`, `_3`, `_6`
(`_3` has a curved perforated galvanised arm at its edge that may be a walkway bracket; not used).

Both shelters are elsewhere on the island (Joo Koon and Tampines routes), not in Chinatown.

## Built

Envelope and layout are the game's existing shelter in `src/game/busStop.ts` (9 m, columns at
x = +-1.3 and +-3.9, z = -1.25, roof 2.8 m at the back to 2.95 m at the front, poster case at
x = 3.35, route panel at x = -3.2, bench centred on x = -1.2, pole at (4.95, 1.1)); the
photographs decided the roof, columns, screens and bench.

- `buildBusShelter()`: roof of sheets running the length of the shelter with four capped seams 540 mm apart, soffit, fascia with a drip
  lip and capping; four tapered cantilever arms on bolted end plates; 114 mm round columns with a
  two-piece foot shroud and a cap plate; three framed screen bays (rails, stiles, feet, cleats and
  bolts to the columns, solid lower panel, 10 mm glass above as a second, untextured part);
  route-panel case on two flats; double-sided poster case on bolted legs with door frames, hinges
  and cam locks; plank seat with rolled edges on three round posts with bolted flanges and
  under-seat plates, a 25 mm hoop divider over each; a downpipe with clips and a shoe.
- `buildBusPoleSign(services)`: 76 mm galvanised pole, domed cap, flange with weld bead and four
  holding-down bolts, a sign box clamped round the pole with a raised rim on each face and
  riveted edge strips; the box's height follows the number of service plates.
- `buildBusStopFaces(info)`: the printed faces as five plain quads with one canvas texture each
  (pole sign both sides, route panel, poster both sides; the poster glows at night through
  `setNight`). `drawBusSignFace`, `drawBusInfoPanel`, `drawBusPoster` hold the artwork: the same
  layout and wording the game already drew, at two to four times the resolution, with the stop
  code, name and services of `STOP_INFO`. No operator or brand name appears on any face.
- Surfaces: grey powder coat (chalked above, dusty on ledges, splashed and chipped low down,
  lighter infill panels), roof sheets with dirt carried to the back edge, dried puddle rings and
  lichen, a seat polished where people sit and along its nose, zinc on the pole, plates and
  bolts, stainless hoops.

## Numbers (measured with `triCount`)

| Piece | LOD 0 | LOD 1 | LOD 2 | LOD switch (m) |
| --- | --- | --- | --- | --- |
| shelter | 18,086 | 2,392 | 304 | 22, 70 |
| shelter glass | 12 | 12 | 12 | |
| pole sign, six service plates | 2,822 | 182 | 24 | 16, 55 |
| printed faces | 10 | 10 | 10 | not switched |

Textures: `busstop_a`, `busstop_n`, `busstop_o` at 1024 and the shared `detail_powder` tile:
4 samplers at LOD 0, 3 at LOD 1, 1 at LOD 2. The glass has no texture. Each printed face
material has 1 sampler (the poster 2: map and emissive map are the same texture object).

## Names

New only: `BUSSTOP`, `BUSSTOP_RECTS`, `busStopGeometry()`, `busSignFaceSize()`, `buildBusShelter()`,
`buildBusPoleSign()`, `buildBusStopFaces()`, `drawBusSignFace()`, `drawBusInfoPanel()`,
`drawBusPoster()`, `BusStopInfo`. Part (mesh) names: `busShelter`, `busShelterGlass`,
`busPoleSign`, `busSignFace`, `busInfoFace`, `busPosterFace`. `buildLtaBusStop()` and everything
else in `src/game/busStop.ts` is unchanged.

## Game

Not wired in. `buildLtaBusStop()` builds each stop inline as unnamed meshes in one group and also
owns the colliders, the Maxwell link canopy and the road markings; swapping the shelter means
replacing its canopy, columns, panels, bench, poster box, route panel and pole (about twenty-five
`add(...)` calls) by `buildBusShelter()`, `buildBusPoleSign(n)` and `buildBusStopFaces(info)` in
the same group. The frames agree (local +z to the road, +x along it) except that the game's group
stands 0.05 m up with a 0.07 m pad, so the new pieces go in at y = 0.07; the collider lines stay
valid as they are (columns, screen, bench and pole are in the same places). The seven stops are
single placements, so `lods[n].toGroup()` per stop with a distance switch is enough; putting them
through `addInstancedLods` needs care because `ltaFurniture.ts` calls `resetObjectLods()`.

## Still differs or is unverified

See `fallsShort` in `tools/workshop/objects/busStop.json` (printed on the sheet).
