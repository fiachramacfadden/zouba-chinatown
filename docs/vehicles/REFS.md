# Vehicle references

## Status: no reference photograph was opened for this pass

The brief was to judge every vehicle beside dated photographs from Wikimedia Commons and to record each
file page, date and licence here. That could not be done: the machine this pass ran on has no route to
`commons.wikimedia.org` or `upload.wikimedia.org` (the network policy refuses both, HTTP 403), so no file
page could be read and no image could be looked at. Nothing below is a photograph that was viewed, and no
file page, date or licence is listed, because listing one that was not opened would be invented.

Nothing was taken from Google Street View or Maps, and no photograph was copied into the repository.

What the models were built from instead:

- the dimensions and cabin plan the game already had (`src/game/bus/busSpec.ts`, `src/game/carModels.ts`);
- general knowledge of the types in service (three-axle 12 m double-deckers, 12 m single-deck electrics,
  hybrid hatchback taxis, cab-over light lorries, one-box vans), not measurement from pictures.

So proportions, window shapes, lamp layouts and panel lines have **not** been checked against the real
vehicles. Treat every sheet in `shots/` as unverified against reference.

## What to look up once the two hosts are allowed

Open each, record file page, date and licence in the table, and compare with the sheet named.

| Vehicle in game | Sheet | What to check first | File page | Date | Licence |
| --- | --- | --- | --- | --- | --- |
| Double-decker (three-axle, lush green) | `shots/bus-double_before-after.jpg` | windscreen and upper-deck glass outline, headlamp cluster shape, tail-lamp stack, mirror arms, roof pod | to do | | |
| Single-decker (12 m electric, lush green) | `shots/bus-single_before-after.jpg` | front mask, roof battery cover, door positions, rear panel | to do | | |
| Taxi (blue hybrid hatchback) | `shots/taxi_before-after.jpg` | lamp graphics, roof sign size, wheel design | to do | | |
| Saloon, executive saloon, SUV, crossover hatch, MPV | `shots/car-*_before-after.jpg` | glasshouse, lamp outlines, grille | to do | | |
| Van (one-box) | `shots/van_before-after.jpg` | nose length, screen rake, sliding-door track | to do | | |
| Lorry (cab-over, drop-side) | `shots/lorry_before-after.jpg` | cab face, mirrors, tray height | to do | | |
| Police car | `shots/police-car_before-after.jpg` | light bar, chevrons | to do | | |

## Third-party assets

None added. Everything in this pass is modelled in code. `CREDITS.md` and `public/data/open/SOURCES.md`
are unchanged.
