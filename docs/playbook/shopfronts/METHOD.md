# Shop fronts: the method

How a ground-floor shop front is built, so the rest of the district follows in few passes. Written after the
hero unit (a souvenir shop front on Pagoda St), its roll-out along that street, and the second pass (seven
trades, every unit of Pagoda, Smith and Temple St, hours, the light at night, collision, places for people).
Status: **opt-in, default off** (`?heroShopfront=1` or `localStorage['zb.heroShopfront'] = '1'`); not accepted
by the owner; the current score and gaps are on the sheets in `docs/playbook/shots/shopfronts/`. Judge the
street with the stalls switched on as well (`?heroShopfront=1&heroObjects=1`): without them the old market
shelves stand in front of these shop fronts.

## What one unit is

The opening between two piers and everything seen through and in front of it, as one parametric object:

| Part | File | How |
|---|---|---|
| Roller shutter | `src/game/objects/shopfront.ts` `shutter()` | Real laths (a curved 75 mm section, dented where they are kicked), bottom rail with rubber, lifting handles, lock, two slide bolts, padlocks when shut, channel guides with fixing lugs, sill plate. Either a boxed housing or an open coil on end plates. Three states: open, half (1 m), closed |
| Room shell | `shell()` | Step, tiled floor, walls, ceiling, the inside of the front wall, a back partition 3.2 m in with a door |
| Services | `services()` | Twin battens with tubes, conduit and switch, a ceiling fan |
| Big fittings | `shelving()`, `glassCounter()`, `fridge()` | Steel shelving bays that return their shelves as slots, a glass counter, a lit drinks chiller |
| Stock and loose things | `shopfrontStock.ts` | Boxes, tins, jars, cans, bottles, bags, sacks, cartons, crates, stools, tables with their caddies, bin, A-frame, wall cards, air conditioner, extinguisher; a souvenir shop reuses the kiosk's stock and fittings (`kioskGoods.ts`, `kiosk.ts`) |
| The first three shops | `shopfrontStock.ts` `stockShop()` | Souvenir, provision, coffee shop (`eating`): each a layout over the same parts |
| Four more trades | `shopfrontTrades.ts` | Medicine hall (drawer cabinet, open sacks, scales, jars), tailor and textiles (bolts on shelving, hanging lengths, dress forms, cutting table, sewing machine), money changer (glazed booth, rate boards, queue rail), restaurant (tables for four with chairs, cashier, lit menus) |
| Wear | `shopfrontTrades.ts` `dress()` | Taped notices, an extension lead to a four-way block, an opened carton with its flaps up, flattened cardboard against the wall |
| Places for people | every layout, through `Ctx.slot()` | Staff, browse, queue and seat positions with a heading; never inside a fitting (checked) |
| Light thrown out at night | `shopfrontBuild.ts` `spillGeometry()` | Surfaces a few millimetres over the five-foot-way floor, the paving beyond and the two columns of the bay, which multiply what is drawn behind them |
| Assembly, light, materials | `shopfrontBuild.ts` | One geometry per material; per-vertex tube light and sky; the shutter's paint as a vertex tint; cross-fade variants of the materials; packing for the worker |
| In the street | `src/game/shopfrontHero.ts`, `objects/shopfrontWorker.ts` | Claims the opening from `shophouses.ts`, decides trade, hours and state, builds in a worker, runs the levels |

## The rules that made it work

1. **Start from the opening the game already has.** `shophouses.ts` knows each unit's piers, height, five-foot
   way and plot. The hero unit takes exactly that opening (`claimHeroShopfront`) and nothing else: the facade,
   the signboard and the five-foot-way ceiling stay with their owners. A claimed unit's old goods racks,
   tables and letterbox are not placed, and no old room is built behind it.
2. **Stock by construction, never by coordinate.** Shelf stock is packed left to right inside the slot a shelf
   returns and stands on it. Anything on the floor asks `Plan` for a rectangle; a rectangle that overlaps
   another or leaves the unit is refused and the thing is not built. The way in is the first rectangle taken.
   `npm run test:shopfront-plan` builds every trade over the range of openings and fails on an overlap, on
   anything outside the unit, on less than 0.85 m of five-foot way left, and on a place for a person inside a
   fitting.
3. **Density comes from the photographs.** The frontage is packed from each pier towards the way in; walls
   carry stock to full height; goods hang at the head of the opening. An empty wall or an empty metre of
   frontage is a bug.
4. **The spill obeys the five-foot way.** It never leaves less than 0.85 m to walk. Where the way is too
   shallow the stock stands just inside the opening.
5. **The trade comes from the record, not from taste.** `typeOf()` reads the unit's front kind and trade in the
   game's shop records. Only a record that says no more than "retail" is spread over the retail trades by the
   unit's seed, and a unit with no record follows the street's mix (`MIX`). Hotels, offices, clinics and the
   like are not turned into shops: they keep the old front and are listed by `debug().refused`.
6. **Hours belong to the trade.** `HOURS` gives each trade its opening and closing hour, each unit moves both by
   up to half an hour, the shutter stands at one metre in the half hour either side, and inside trading hours
   the share of units shut or half shut is the one counted in the photographs. The hour is `?clock=HH[:MM]`,
   or noon by day and 19:30 by night. When the hour changes, the units that change state are rebuilt.
7. **Light is measured by day and proportional by night.** By day a room lit by its tubes reads at 0.4 to 0.5
   of the sunlit paving in the 2025 photographs (`LIT_DAY`). At night the room carries itself (`LIT_NIGHT`) and
   throws light out: the spill surfaces multiply the frame behind them by `1 + gain x light`, so paving keeps
   its joints and only gets brighter. The five-foot way's own lamps already light the floor, the columns and
   the first metres of paving at night, so the shop's share is a small warm or cool lift in front of open
   units only (`GAIN`: paving x 1.5 at most). Three stronger versions (an added term, then gains of 3.2 and
   1.6) each washed the frame out and were taken back; the additive pass is still in the code at zero.
   The gains are set from tones measured in the game's own night frames; there is no dated night photograph
   at these framings.
8. **One texture set for every unit; variety from the seed.** `sfront` (structure, 2048) is baked from a
   reference unit with the fittings set apart; `sgoods` (2048) holds the printed matter of every trade. New
   printed matter goes in free cells of `sgoods` (`SG` in `shopfrontStock.ts`, drawn in
   `tools/workshop/bake/recipes/sgoods.ts`), never in a new texture.
9. **Invented names only.** Every brand, label, sticker, rate and price is drawn in the recipe; no real logo,
   payment mark or currency symbol set appears.
10. **Three levels, built off the main thread, never a stand-in.** Far: every unit in one mesh per material
    for the whole district, merged in the worker, a unit's triangles taken out of the index while it is drawn
    nearer. Near (to 26 m on medium): the unit's own meshes, stock as pictures of the same artwork. Hero (to
    7 m on medium, never on low): every item as geometry. A level arrives from the worker as arrays, goes to
    the GPU at most 70,000 vertices a frame while still hidden, and only then cross-fades in (0.3 s, one unit
    at a time, a screen-door share of the pixels each way). Until it is complete the coarser level stays.
11. **What stands outside collides.** The rectangles the plan gave out on the five-foot way are registered as
    collision footprints (`heroShopfrontColliders`), switched off while the unit is shut.

## For the crowd system

`heroShopfrontSlots()` (also `window.__heroShopfronts.slots()`) returns, for every open unit, places in the
world frame: `{ kind: 'staff' | 'browse' | 'queue' | 'seat', x, y, z, heading, trade, unit }`. `heading` is the
way the person faces (radians about y, 0 = +z). Staff stand behind counters and at work tables, shoppers in
front of stock, queues at the changer's windows and the drinks counter, seats at stools and chairs. Shut and
half-open units offer none. Nothing here creates people.

## Doing the next street

1. Add the street to `HERO_STREETS` in `shopfrontHero.ts`; give it a row in `MIX` for its unnamed units.
2. Count the open, half-open and shut units in a dated photograph of that street and set its share.
3. If the street has a trade that is not one of the seven (goldsmith, bak kwa, joss), write its layout in
   `shopfrontTrades.ts` from the existing parts first; add parts only for what a photograph shows and the kit
   lacks. Add it to `HOURS`, to the lamp colours (`LAMP`), to `scripts/test-shopfront-plan.ts` and to the
   workshop entry.
4. Capture `tools/shopfronts/views.json` with the switches on and off, build the sheets, list what differs.

## Commands

```sh
npm run test:shopfront-plan                                 # placement gate, every trade (node, 15 s)
node tools/workshop/bake.mjs sgoods sfront                 # textures -> public/textures/objects/ (and .lo copies)
node tools/workshop/capture.mjs shopfront --lods 0,1,2      # the unit alone: out/workshop/shopfront/
#   shots: front, medFront, tailFront, chgFront, restFront, provFront, eatFront, ... ; --night for the lamps
npm run build && tools/gates/serve.sh start                 # then the game with ?heroShopfront=1&heroObjects=1
ZB_QUERY='heroShopfront=1&heroObjects=1' node tools/audit/capture.mjs out/audit/sf/on tools/shopfronts/views.json
ZB_QUERY='heroShopfront=1&heroObjects=1&clock=7.5' node tools/audit/capture.mjs out/audit/sf/am tools/shopfronts/views.json temple_street,pagoda_line
ZB_REFS=<refs checkout> python3 tools/shopfronts/sheet.py tools/shopfronts/sheets.json
```

Do not edit source files while a bake or a workshop capture is running: the dev server reloads the page.
On a machine with no GPU a frame takes about a second, so the capture waits 30 s a view for the levels to
arrive; on a real GPU they arrive within a second.

## Sheets (`docs/playbook/shots/shopfronts/`, all from the build of the second pass)

| Sheet | Shows |
|---|---|
| `pagoda_street.jpg` | The whole frame from the street on Pagoda, Temple and Smith St, before and after with both switches, the numbers (units, draw calls, memory per tier, frame cost) |
| `hero_souvenir.jpg` | The hero unit at the shop line and from the five-foot way beside the 2025 photographs |
| `trades.jpg` | The seven trades in the street and alone |
| `night_hours.jpg` | After dark (the light on the paving) and at 7:30 (hours by trade) |
| `types_levels.jpg` | Shutter states and the three levels |
| `hero_closeups.jpg` | The units alone at close range and their lamps at night |

Each carries the builder's own score, the gap to 10, a "still differs" list worst first and the old objects
left in frame. The ledger row is unchanged at 2/10: the switch is off by default and nobody but the builder has
judged the frames.

## Numbers of the second pass (2026-12-09, no GPU: SwiftShader; details on `pagoda_street.jpg`)

- 167 units (Pagoda St 37 of 38, Smith St 64, Temple St 64, Trengganu St 2, Sago St 0); 10 hotels and a
  beauty salon keep the old front.
- Draw calls over a whole frame, medium tier, at the Pagoda St hero unit: 440 with both switches on, 2,720
  with both off. Not separated between the two switches. The shop fronts' own share there is about 110.
- Memory, page plus GPU process, both switches on: low 2.5 + 3.0 GB, medium 2.8 + 4.0 GB, high 2.9 + 3.1 GB.
  **Every tier is over its budget (1.2 / 2.5 / 4 GB), as it is with the switches off** (medium 2.7 + 3.2 GB).
  The shop fronts' own textures are 67 MB (17 MB on low), their built geometry about 30 MB on medium.
- Main thread: at most 2.8 ms a frame in `update()`, 0.15 ms on average; a hero level takes up to 152 ms in
  the worker, the far level of all units 183 ms. The GPU upload of a new level is not in these figures.
- `npm run test:shopfront-plan` PASS; `npm run gate:boot` PASS (switches off); the texture-unit gate with the
  switches on finds no shop-front material over 4 own textures and fails only on two materials of another
  building, as it does with the switches off. Play-through gates not run.

## What is not done (see the sheets for the full list)

No people in the rooms (the places are offered, the crowd job fills them). The four new trades and the hours
have no dated photograph behind them. Packaging is still drawn artwork. Dust, scuffed floors and torn price cards
are not there. Pedestrians' routes along the five-foot way have not been watched against the new collision
footprints, and the cross-fade has not been watched on a real GPU. Trengganu St has two units and Sago St
none that reach this path (the rest of those frontages are the market complex and plain buildings). Ordering at
a claimed coffee shop or restaurant is not joined to the old order points. People are not lit by the spill.
