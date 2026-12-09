# Hero shophouse method

State as of 2026-12-09, branch `am-heroshophouse`. Current-state document: change the text, don't append history.

One real unit, **71 Pagoda Street**, is built this way. This document is how to build the next ones in few
passes. Sheets: `docs/facades/shots/hero/`. Measurements: `HERO_MEASUREMENTS.md`. References: `REFS.md`.

## What the method is

A unit is **a record of data** (`HeroUnit`, `src/game/facades/hero/types.ts`) and nothing else. The builders
turn the record into real geometry at four levels of detail; six shared materials turn vertex data into
surfaces. Nothing is textured per unit, so a street of units costs geometry only.

| File (`src/game/facades/hero/`) | What it does |
|---|---|
| `types.ts` | The record: measurements, paints, storeys, leaf layouts, shopfront, fixtures, age, seed |
| `units/pagoda71.ts` | The one record so far |
| `geo.ts` | `Buf`: triangles with position, normal, uv in metres, paint colour, four weathering weights and baked occlusion. Primitives: eased timber bars, mouldings swept from a profile with mitred returns, arch mouldings, lathe, tubes, prisms, `wallFace()` (a wall with openings and reveals, tessellated so stains ride on its vertices) |
| `upper.ts` | Plaster: walls, party and bay pilasters (plain, panelled, fluted), composite capitals leaf by leaf, entablature from its measured bands with separate dentils and modillions, archivolts, hoods, top cornice |
| `joinery.ts` | Timber: shutter leaves from a `LeafSpec` (panels, louvres blade by blade, tilt rod), frames, fanlights, glazed inner doors, turned balusters, hinges |
| `roof.ts` | Fascia, eave boards, gutter, downpipe with swan neck, party-wall tops and corbelled ends, one tile pair instanced over the slope, ridge, jack roof, rear block |
| `ground.ts` | Five-foot way (piers, beam, joisted ceiling, tiled floor, granite step, drain covers and grating), shopfront wall, folding doors, roller shutter, the shop as a lit room, the rooms behind the upper windows |
| `services.ts` | One small builder per fixture kind, and the stain decals that belong to fixtures and ledges |
| `far.ts` | The far level: a few hundred triangles from the same record |
| `weather.ts` | Rays from every vertex against the unit: ambient occlusion, and the weathering weights (stain under ledges, dust in recesses, algae on wet tops and at the pavement, age) |
| `materials.ts` | Textures made in code and the shaders: painted (plaster, timber, clay, metal), glass, floor tiles, decals, interior, glow |
| `build.ts` | `buildHeroUnit(record, lod)` |
| `dress.ts` | Signs from the sign system (`src/game/signs`), lanterns and plants from the street objects |
| `place.ts` | The switch that swaps hero units into the street |

## The switch

Off by default. `?hero=1` in the address, or `localStorage['zb.hero'] = '1'`. With it on, `shophouses.ts`
leaves out its own front for each plot listed in `HERO_SITES` (`place.ts`) and the hero unit is built
there at all four levels (about 17 s more loading for one unit: see "Costs"). `updateHeroUnits()` picks
the level each frame: hero to 15 m, near to 40 m, mid to 110 m, far beyond.

Seen working in the running game; what is still wrong there is under "Open".

## Building a unit in few passes

1. **Pick the photographs** (licence allowing reference use; nothing from Google Maps or Street View).
   One square-on or oblique close view of the upper storeys is enough for the front; add one of the
   walkway and one of the roof line if they exist. Log them in `REFS.md`.
2. **Rectify and scale** (an hour). Vanishing points from the edges, focal length from their being at
   right angles, resample onto the wall plane with a 0.1 m grid, scale by the URA plot frontage
   (`public/data/open/conserved_buildings.json`). The steps and the two scripts' numbers are in
   `HERO_MEASUREMENTS.md`. **Correct every reading for how far the feature stands off the wall** before
   using it: that step halved the height of this unit's cornice.
3. **Read about 40 numbers** off the grid: bay pitch, opening width and height, sill and springing,
   pilaster widths and stand-off, capital height, entablature bands, leaf parts, baluster height. Sample
   six paints. Count modillions, dentils, blades. List the fixtures you can see with their positions.
4. **Write the record** (`units/<id>.ts`, about 70 lines). Copy the nearest existing record and change
   the numbers. Mark in a comment what is measured and what is typical.
5. **Check from the photograph's camera**: add a shot with the solved camera to
   `tools/workshop/objects/heroShophouse.json`, capture, run `tools/facades/herosheets.py hero_massing`.
   The sheet reports the gap between measured and built points in pixels. Fix the record until the
   median is under 10 px.
6. **Add what the type lacks** as a new variant (below), not as a special case in a builder.

A unit of a type already covered (same style, new numbers and paints) is steps 1 to 5: about half a day.

## The record

```ts
interface HeroUnit {
  id, address, source            // which photograph it was measured from
  style                          // 'early' | 'trans1' | 'late' | 'trans2' | 'deco'
  width, depth, bays, bayPitch   // party wall to party wall; plot depth
  ffw: { floor, depth, pier, pierOut, beamH, step }
  storeys: StoreySpec[]          // per upper storey: floor levels, opening (width, sill, height, arch or
                                 // flat, reveal), LeafSpec, how far each leaf stands open, balustrade,
                                 // glazed inner doors, bay pilaster (width, stand-off, kind, capital, pedestal)
  partyPilaster: { w, out, capW, capH, capGap }
  entablature: { y, architrave, dentil, band, modillion, corona, coronaOut, modPitch, modW, dentilPitch }
  roof: { eave, pitch, overhang, run, upstand, tileW, tileL }
  paint: { wall, wallUnder, trim, joinery, panel, sash, pier, fascia, gutter, downpipe }
  shopfront: { kind: 'folding-timber' | 'roller-shutter' | 'glazed', openW, headH, trade, sign }
  blade?: { cn, en, no, bg, fg } // upper tenant's projecting sign
  fixtures: Fixture[]            // kind, position, sizes: floodlight, junction-box, antenna, ac-condenser,
                                 // conduit, cctv, mail-slot, lantern, plant, bicycle, altar, db-box, cable,
                                 // tube-light, stool, meter
  age, seed                      // how weathered; what varies by chance
}
```

Variety between units of one type comes from the record: paints, `open` angles, `age`, `seed` (blade
angles, tile tints, stain placement), the fixture list, the shop.

## Materials and budgets

| Material | Own textures | What drives it |
|---|---|---|
| painted: plaster, timber, clay, metal | 2 (relief tile, shared mask tile) | vertex paint, weights `aw`, occlusion `ao` |
| floor tiles | 3 (colour, relief, roughness) | uv in metres, occlusion |
| glass | 1 (waviness) | |
| decals | 1 (atlas of eight stains) | placed quads, strength in `aw.x` |
| interior, glow | 0 | lamp and door light per vertex |

Never more than 3 of our own per material (limit 5; the engine keeps about 10 of 16 units).

| Level | Use | Triangles (this unit) | Build | Geometry memory |
|---|---|---|---|---|
| hero | within 15 m | 115,000 (182,000 with signs, lanterns, plant) | 9.4 s, of which occlusion rays 7.8 s | about 16 MB |
| near | to 40 m | 56,000 | 4.7 s | about 8 MB |
| mid | to 110 m | 14,000 | 1.3 s | about 2 MB |
| far | beyond | 156 | under 0.1 s | 22 kB |

Textures: 45 MB with mips at full size, once for the whole district (colour sheet of the floor 2048 px,
masks 1024 px, relief tiles 512 px); `setHeroLowTextures(true)` before the first material halves every
side (11 MB). Sign faces are the sign system's own.

A district of 200 hero-method units at once: 3 hero + 12 near + 60 mid + 125 far is about 270 MB of
geometry and 45 MB of textures, inside the 1.2 GB low budget without any sharing. Sharing brings it down
further (next section).

## Scaling to hundreds of units

Done:
- No per-unit textures. All weathering is vertex data plus shared tiles.
- Roof tiles are one geometry instanced per tile pair.
- The far level is 156 triangles with no textures.
- Every level reads the same record, so silhouettes and paints agree across the swap.

To do before more than a handful of units use it (in this order):
1. **Occlusion off the main thread or baked.** Rays are 80 % of the build time. Run `weatherBufs` in a
   worker, or bake `aw` and `ao` per variant at build time into a binary next to the record.
2. **Instance the repeated parts.** Leaves, balusters, capitals, modillions, dentils and fixtures are
   identical within a unit and across units of a variant. Build each once per (variant, lod), place by
   matrix with a paint colour per instance, as `facades/parts.ts` does today. That cuts hero and near
   geometry by about two thirds and makes a row of one type cost one set of parts.
3. **Merge mid and far across a row** into one mesh per building footprint, as the current layer does.
4. **Cross-fade** levels over a metre or two of camera travel.
5. **Thin the mid level** to about 5,000 triangles (coarser wall cells, no shop shell).

## Which units need which variants

Counted from the dated photographs listed in `docs/realism/FACADES.md` and `REFS.md`; the mix per street
is a judgement from those photographs, to be replaced by counts as units are converted.

| Variant | What it needs beyond this unit | Where |
|---|---|---|
| Late, three storeys, arched first storey (this unit) | built | Pagoda St odd side (nos. 61 to 79); Mosque St white row |
| Late, three storeys, arches on both upper storeys | `head: 'arch'` on the second storey: data only | Pagoda St cream row by the station (2025 photograph); Temple St |
| Late, two storeys | one `StoreySpec`: data only; roof at the lower eave | Trengganu St, Sago St, Smith St south side |
| Late with glazed ceramic dado and plaster swags | new parts: tile panel (use `peranakanTiles()` pattern drawing with the floor's method), festoon relief | Temple St 39 to 43, Smith St corner |
| First Transitional (two storeys, plain pilasters, round or segmental heads, little ornament) | `bayPilaster.kind: 'plain'`, capital kind `'tuscan'` (a moulded cap: the `SIMPLE_CAP` profile exists), no entablature modillions | Temple St 63 to 67, parts of Sago St |
| Second Transitional (flat heads, octagonal panels under windows, French window in the middle bay only) | per-bay openings instead of one `StoreySpec` for all bays; plaque parts | Temple St north side, Trengganu St |
| Art Deco (parapet, steel casements, flat bands, flagpole) | parapet roof edge instead of eave; steel window builder (no shutters); banded wall | Smith St and Temple St ends, South Bridge Rd |
| Early (low, two bays, plain) | data only once two-bay fronts are allowed (`bays: 2`) | Sago St, Trengganu St remnants |
| Corner unit | a second front on the side street, sharing the corner pier; side eave | every block end on all five streets |
| Shopfront: roller shutter down (closed shop) | `kind: 'roller-shutter'` builder: full curtain of slats | about a third of units after hours |
| Shopfront: glazed (framed glass, single door) | `kind: 'glazed'` builder | cafes and hotels: Mosque St, Smith St |
| Pagoda St and Trengganu St today: fixed stalls in front of the walkway | a stall object standing on the street in front of the unit (steel frame, glass canopy, fascia sign) | Pagoda St, Trengganu St, Sago St mall |
| Walkway floors | more floor sheets: terrazzo, red cement screed, terracotta, granite (the URA list in `REFS.md`); one more texture set each | all |

Per street, a first allocation for conversion (hero-method units replace the kit fronts row by row):

| Street | Rows to convert first | Variants needed |
|---|---|---|
| Pagoda St | odd side 61 to 79 (this unit's row); the cream row at the station end | Late three-storey (both), stalls |
| Trengganu St | the corner blocks at Pagoda, Temple and Smith | Late two- and three-storey, corner, stalls |
| Temple St | north side 39 to 43 (matched to a 2023 photograph already) | Late with tile dado, Second Transitional |
| Smith St | the Trengganu corner (2025 photograph) | Late, corner, glazed shopfront |
| Sago St | south side | Late two-storey, Early |

## Checks

`npx tsc --noEmit -p .`, `npm run validate:lexicon`, `npm run test:quiz-gate`, `npm run build`.
Captures: `node tools/workshop/capture.mjs heroShophouse --shots <list> [--lods 0,1,2,3] [--dusk|--night --tag x]`.
Sheets: `python3 tools/facades/herosheets.py` (and with `ZB_REFS=<refs checkout>` for the look-only
versions beside the photograph, written to `out/facades/`).

## Open

- **The switch works in the running game** (`shots/hero/hero_in_street.jpg`): the kit unit is left out and
  the hero unit stands in its plot at the right level of detail. It does not yet sit well in its row: the
  kit's storeys are 4.2 m and 3.6 m and this unit's measured levels are 3.26 m and 6.80 m, so cornices
  and eaves do not line up with kit neighbours until they are converted too; the kit's piers overlap
  the hero's; the two plaster shaders differ in tone; and building four levels on the main thread holds
  the loading screen.
- The hero level falls well short of a photograph at 40 cm (see `hero_materials` and `hero_beside_photo`):
  surfaces are procedural noise, carved ornament is schematic, light in the walkway has no bounce.
- Only the upper two storeys of this unit are measured. A photograph of its ground floor, walkway and
  roof would replace the typical values.
- The unit's lamps are a list (`HeroBuilt.lights`); in the game they are not yet given to the engine's
  lamp pool.
