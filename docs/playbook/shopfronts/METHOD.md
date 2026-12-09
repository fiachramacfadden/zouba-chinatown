# Shop fronts: the method

How a ground-floor shop front is built, so the rest of the district follows in few passes. Written after the
hero unit (a souvenir shop front on Pagoda St) and its roll-out along that street. Status: **opt-in, default
off** (`?heroShopfront=1` or `localStorage['zb.heroShopfront'] = '1'`); not accepted by the owner; current
score and gaps are on the sheets in `docs/playbook/shots/shopfronts/`.

## What one unit is

The opening between two piers and everything seen through and in front of it, as one parametric object:

| Part | File | How |
|---|---|---|
| Roller shutter | `src/game/objects/shopfront.ts` `shutter()` | Real laths (a curved 75 mm section, dented where they are kicked), bottom rail with rubber, lifting handles, lock, two slide bolts, padlocks when shut, channel guides with fixing lugs, sill plate. Either a boxed housing or an open coil on end plates. Three states: open, half (1 m), closed |
| Room shell | `shell()` | Step, tiled floor, walls, ceiling, the inside of the front wall, a back partition 3.2 m in with a door |
| Services | `services()` | Twin battens with tubes, conduit and switch, a ceiling fan |
| Big fittings | `shelving()`, `glassCounter()`, `fridge()` | Steel shelving bays that return their shelves as slots, a glass counter, a lit drinks chiller |
| Stock and loose things | `shopfrontStock.ts` | Boxes, tins, jars, cans, bottles, bags, sacks, cartons, crates, stools, tables with their caddies, bin, A-frame, wall cards, air conditioner, extinguisher; a souvenir shop reuses the kiosk's stock and fittings (`kioskGoods.ts`, `kiosk.ts`) |
| Three shops | `stockShop()` | Souvenir, provision (with a medicine counter), eating house: each a layout over the same parts |
| Assembly, light, materials | `shopfrontBuild.ts` | One geometry per material; per-vertex tube light and sky; the shutter's paint as a vertex tint |
| In the street | `src/game/shopfrontHero.ts` | Claims the opening from `shophouses.ts`, places the unit, runs the levels |

## The rules that made it work

1. **Start from the opening the game already has.** `shophouses.ts` knows each unit's piers, height, five-foot
   way and plot. The hero unit takes exactly that opening (`claimHeroShopfront`) and nothing else: the facade,
   the signboard band and the five-foot-way ceiling stay with their owners. A claimed unit's old goods racks,
   tables and letterbox are not placed.
2. **Stock by construction, never by coordinate.** Shelf stock is packed left to right inside the slot a shelf
   returns and stands on it. Anything on the floor asks `Plan` for a rectangle; a rectangle that overlaps
   another or leaves the unit is refused and the thing is not built. The way in is the first rectangle taken.
   The workshop prints how many were refused; none intersect.
3. **Density comes from the photographs.** The frontage is packed from each pier towards the way in (racks,
   then a spinner in what is left); walls carry boards to full height with a shelf of boxed stock over them.
   An empty wall or an empty metre of frontage is a bug.
4. **The spill obeys the five-foot way.** It never leaves less than 0.85 m to walk. Where the way is too
   shallow for racks they stand just inside the opening and the wall fittings start behind them.
5. **Light is measured.** A room lit by its tubes reads at 0.4 to 0.5 of the sunlit paving in the 2025
   photographs; the lit term is set to that by day (`LIT_DAY`), and the room's share of sky light dies away
   with depth so that it is not lit like the street. At night the same tubes carry the room. The room does
   **not** yet light the paving in front of it: adding it to the five-foot way's baked night pools washed the
   whole frame out and was taken back out (see the night sheet).
6. **One texture set for every unit; variety from the seed.** `sfront` (structure, 2048) is baked from a
   reference unit with the fittings set apart, so no wall carries the shadow of one shop's layout; the shutter
   is baked light grey and each unit multiplies its own paint in. `sgoods` (2048) holds 72 package labels, 20
   wraps and the rest of the printed matter. Layout, shop type, shutter state, housing type and paint all come
   from the unit's seed.
7. **Invented names only.** Every brand, label, sticker and price is drawn in
   `tools/workshop/bake/recipes/sgoods.ts`; no real logo or payment mark appears.
8. **Three levels, the far one merged.** Far: every unit in one mesh per material for the whole street, a
   unit's triangles taken out of the index while it is drawn nearer. Near (to 26 m on medium): the unit's own
   meshes, real laths, stock as pictures of the same artwork on its shelves and boards. Hero (to 7 m on medium,
   never on low): every item as geometry. One level is built per frame, nearest first; levels are released
   when the camera leaves.

## Doing the next street

1. Add the street to `HERO_STREETS` in `shopfrontHero.ts`.
2. Count the open, half-open and shut units in a dated photograph of that street and set its share.
3. Decide the mix of shop types from the dated photographs (the signboard's trade decides a named unit;
   unnamed units follow the mix in `typeOf`).
4. If the street has a kind of shop that is not one of the three (goldsmith, medical hall proper, bak kwa),
   write its layout in `stockShop()` from the existing parts first; add parts only for what a photograph shows
   and the kit lacks. New printed matter goes in free cells of `sgoods`.
5. Capture the audit views with the switch on and off, build the sheet, list what differs.

Kopitiam and restaurant fronts are **not** claimed: their rooms take orders and hold the diners
(`shopRooms/`). They keep the old front until those rooms and this unit are joined.

## Commands

```sh
node tools/workshop/bake.mjs sgoods sfront                 # textures -> public/textures/objects/ (and .lo copies)
node tools/workshop/capture.mjs shopfront --lods 0,1,2      # the unit alone: out/workshop/shopfront/
npm run build && tools/gates/serve.sh start                 # then the game with ?heroShopfront=1
ZB_QUERY=heroShopfront=1 node tools/audit/capture.mjs out/audit/sf/sf tools/shopfronts/views.json
ZB_REFS=<refs checkout> python3 tools/shopfronts/sheet.py tools/shopfronts/sheets.json
```

Do not edit source files while a bake or a workshop capture is running: the dev server reloads the page.

## What this run did not do (see the sheets for the full list)

No people in the hero rooms; no collision for the racks; the eating house and provision shop have no reference
photograph; the shutter is unverified; kopitiam and restaurant units and every other street are untouched; the
street view of Pagoda St is still dominated by the old market stalls in front of these shop fronts.
