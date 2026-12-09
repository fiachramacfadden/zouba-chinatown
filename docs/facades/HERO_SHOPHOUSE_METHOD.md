# Hero shophouse method

State as of 2026-12-09, branch `am-heroshophouse`. Current-state document: change the text, don't append history.

**Pagoda Street is built this way from end to end** (63 plots, switch `?hero=street`): nos. 69 to 75
from measurement, every other plot from a row record read off the dated street photographs. This
document is how to build the next street in few passes. Sheets: `docs/facades/shots/hero/`
(`hero_street` for the street, the rest for no. 71 alone). Measurements: `HERO_MEASUREMENTS.md`.
References and the plot-by-plot table: `REFS.md`.

## What the method is

A unit is **a record of data** (`HeroUnit`, `src/game/facades/hero/types.ts`) and nothing else. The builders
turn the record into real geometry at four levels of detail; six shared materials turn vertex data into
surfaces. Nothing is textured per unit, so a street of units costs geometry only.

| File (`src/game/facades/hero/`) | What it does |
|---|---|
| `types.ts` | The record: measurements, paints, storeys, leaf layouts, shopfront, fixtures, age, seed |
| `units/pagoda71.ts` | The measured record |
| `units/pagodaRow.ts` | Its neighbours 69, 73 and 75 as the same photograph shows them: the 71 record with other paint, leaves, shop, fixtures, age and seed (about 25 lines each) |
| `units/pagodaStreet.ts` | The street: thirteen rows (side, extent, levels, opening heads, leaf type, paint schemes, age, source photograph, confidence) and `pagodaUnitAt()`, which turns a plot (position, width, depth, shop) into its record |
| `geo.ts` | `Buf`: triangles with position, normal, uv in metres, paint colour, four weathering weights and baked occlusion. Primitives: eased timber bars, mouldings swept from a profile with mitred returns, arch mouldings, lathe, tubes, prisms, `wallFace()` (a wall with openings and reveals, tessellated so stains ride on its vertices) |
| `upper.ts` | Plaster: walls, party and bay pilasters (plain, panelled, fluted), composite capitals leaf by leaf, entablature from its measured bands with separate dentils and modillions, archivolts, hoods, top cornice |
| `joinery.ts` | Timber: shutter leaves from a `LeafSpec` (panels, louvres blade by blade, tilt rod), frames, fanlights, glazed inner doors, turned balusters, hinges |
| `roof.ts` | Fascia, eave boards, gutter, downpipe with swan neck, party-wall tops and corbelled ends, one tile pair instanced over the slope, ridge, jack roof, rear block |
| `ground.ts` | Five-foot way (piers, beam, joisted ceiling, tiled floor, granite step, drain covers and grating), shopfront wall, folding doors, roller shutter, the shop as a lit room, the rooms behind the upper windows |
| `services.ts` | One small builder per fixture kind, and the stain decals that belong to fixtures and ledges |
| `far.ts` | The far level: a few hundred triangles from the same record |
| `weather.ts` | Rays from every vertex against the unit: ambient occlusion, and the weathering weights (stain under ledges, dust in recesses, algae on wet tops and at the pavement, age) |
| `materials.ts` | Textures made in code and the shaders: painted (plaster, timber, clay, metal), glass, floor tiles, decals, interior, glow |
| `build.ts` | Two stages: `buildHeroData(record, lod)` is arithmetic only and returns packed arrays; `assembleHeroUnit(data)` hangs materials on them. `buildHeroUnit` does both |
| `heroWorker.ts`, `pool.ts` | The data stage in up to three workers, nearest job first; falls back to the main thread, one job a frame |
| `dress.ts` | Signs from the sign system (`src/game/signs`), lanterns and plants from the street objects |
| `place.ts` | The switch and the street manager: claims plots from `shophouses.ts`, gives each party line to one unit, keeps far, mid and near levels in one batched mesh per material, builds and frees levels as the camera moves |

## The switch

Off by default. In the address, or as `localStorage['zb.hero']`:

| Value | What stands |
|---|---|
| `?hero=street` | Every plot on Pagoda Street (both sides, 63 units). `shophouses.ts` draws no front, pier or roof there: `heroClaims()` takes each unit whose front lies on the street's two building lines, and a building all of whose street fronts are claimed also loses its kit roof and has its side and rear walls ended at the hero eave |
| `?hero=row` | Nos. 69, 71, 73, 75 among kit neighbours (the earlier state: cornices step at each end) |
| `?hero=1` | No. 71 alone |

What happens at load: every claimed plot gets its record (`pagodaUnitAt`), party lines are shared out
(where two units of one height meet, the left one keeps the pilaster, pier and wall head; where heights
differ, the taller), and the far level of the whole street is built at once (a few milliseconds). The
game starts. Mid levels follow in the workers, nearest first; near and hero levels are built when the
camera comes within range and freed when it has left.

Distances by graphics tier (m): hero / near / mid, far beyond.

| Tier | hero to | near to | mid to |
|---|---|---|---|
| low | never | 12 | 60 |
| medium | 8 | 18 | 90 |
| high | 12 | 30 | 130 |

Each unit keeps the shop the game's data gives its plot (name, colours, trade, shutter or doors), so
signs, lessons and missions are unchanged. Shop rooms and goods are not this module's: the opening and
a plain lit room are left for the shopfront work.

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
  party?: [left, right]          // which party-line pilasters, piers and wall heads this unit builds:
                                 // in a row each line belongs to one unit (default both)
  ffw: { floor, depth, pier, pierOut, beamH, step }
  storeys: StoreySpec[]          // per upper storey: floor levels, opening (width, sill, height, arch or
                                 // flat, reveal), LeafSpec, how far each leaf stands open, balustrade,
                                 // glazed inner doors, bay pilaster (width, stand-off, kind, capital, pedestal)
  partyPilaster: { w, out, capW, capH, capGap }
  entablature: { y, architrave, dentil, band, modillion, corona, coronaOut, modPitch, modW, dentilPitch }
  roof: { eave, pitch, overhang, run, upstand, tileW, tileL }
  paint: { wall, wallUnder, trim, accent?, joinery, panel, sash, pier, fascia, gutter, downpipe }
                                 // accent: capitals, archivolts and modillions picked out in another colour
  shopfront: { kind: 'folding-timber' | 'roller-shutter' | 'glazed', openW, headH, trade, sign }
  blade?: { cn, en, no, bg, fg } // upper tenant's projecting sign
  fixtures: Fixture[]            // kind, position, sizes: floodlight, junction-box, antenna, ac-condenser,
                                 // conduit, cctv, mail-slot, lantern, plant, bicycle, altar, db-box, cable,
                                 // tube-light, stool, meter, cable (a drop or a run, own colour and
                                 // thickness), cable-bundle (cables clipped along a wall, sagging
                                 // between saddles)
  age, seed                      // how weathered; what varies by chance
}
```

Variety between units of one type comes from the record: paints, `open` angles, `age`, `seed` (blade
angles, tile tints, stain placement), the fixture list, the shop.

## A row from one record

A row put up by one builder shares its elevation, so its units are one measured record in other
owners' paint. `units/pagodaRow.ts` does this for nos. 69, 73 and 75: `{ ...PAGODA_71, paint, storeys
(which leaves stand open), shopfront, fixtures, age, seed, party }`. The workshop stands them beside
no. 71 at the near level on every sheet (`&solo=1` leaves them out), which is also the first test of
variety: four units, no repeats. `party` gives each party line to one unit so pilasters, piers and
wall heads are not built twice.

## Weathering

Nothing is painted by hand. `weather.ts` casts rays from every vertex and the painted shader turns the
weights into marks:

| What | Where it comes from | How it shows |
|---|---|---|
| Rain streaks | upright faces under a ledge: a wet band right under it (0.22 m fall-off) and long runs below its drip (1 m) | separate streaks from a mask stretched down the wall, dark cores in a paler band |
| Soot | the same sheltered faces, between the streaks | a grey veil that thickens with age |
| Splash-back | upright faces within 0.3 m above a ledge that is open to the rain | growth and grime along the foot of pedestals and sills |
| Algae | flat tops open to rain, the splash zone at the pavement, drip edges | black-green along the wet runs, scaled by age |
| Dust and hand grime | recesses (from occlusion); a bias the builder writes on piers and walkway walls | patchy grey-brown |
| Cracks, flaking | age, strongest where sun and rain reach | hairlines from a crack mask; top coat lost to `wallUnder`, then bare render |
| Touched-up patches | a hash per wall cell, more of them with age | squared roller patches of a later batch, cleaner than what is round them |
| Rust | decals under every iron fixing: downpipe brackets, floodlight plates, shutter pintles, the junction box | thin brown runs |
| Repairs, salts, flaked patches | decals placed by `placeStains` from the seed | squared render patches, white bloom at pier feet |

All of it follows `age` and `seed`. Age is read from the photograph of each row, not rolled: the 2019
and 2025 coats on this street are clean, so the measured row sits at 0.25 to 0.38 and the street's rows
between 0.15 and 0.4. Marks grow from almost nothing: a coat a year old shows only the start of its runs.
Mouldings shade with rounded arrises (`Buf.soft`: plaster 0.4, joinery 0.22), as under many coats of
paint; fielded panels carry gloss with the paint rolling round each edge; the wall face has the broad
shallow hollows of hand floating (in the shading only).

## Materials and budgets

| Material | Own textures | What drives it |
|---|---|---|
| painted: plaster, timber, clay, metal | 2 (relief tile, shared mask tile) | vertex paint, weights `aw`, occlusion `ao` |
| floor tiles | 3 (colour, relief, roughness) | uv in metres, occlusion |
| glass | 1 (waviness) | |
| decals | 1 (atlas of eight stains) | placed quads, strength in `aw.x` |
| interior, glow | 0 | lamp and door light per vertex |

Never more than 3 of our own per material (limit 5; the engine keeps about 10 of 16 units).

| Level | Triangles (no. 71) | Build in a worker (one core, no GPU) | Buffers |
|---|---|---|---|
| hero | 90,000 + roof tiles | 8.2 s, of which occlusion rays 8.0 s | 9.6 MB |
| near | 49,000 + roof tiles | 3.2 s, rays 3.1 s | 4.8 MB |
| mid | 14,200 | 0.8 s, rays 0.7 s | 1.4 MB |
| far | 156 | 3 ms, no rays | 0.02 MB |

Buffers are packed: positions 32-bit, normals and weathering weights 8-bit, colour 16-bit, about 34
bytes a vertex (64 before). Hero-level units drop the page's copy once the arrays are on the graphics
card; batches keep theirs (they are re-packed when units are freed).

The whole street, measured in the running game (`shots/hero/hero_street.jpg` carries the figures per
camera and tier): far and mid levels of all 63 units in nine batched meshes, nine draw calls, and nine
more for the near level; about 127 MB of batch buffers allocated at the medium tier from the station
end. On top of that come the hero-level units round the camera (three there) with their tiles and signs:
about 71 MB with the near level.

Textures: 45 MB with mips at full size, once for the whole district (colour sheet of the floor 2048 px,
masks 1024 px, relief tiles 512 px); `setHeroLowTextures(true)` before the first material halves every
side (11 MB). Sign faces are the sign system's own.

A district of 200 units: far and mid for all of them is about 290 MB of buffers (twice that with the
page's copy of the batches) in nine draw calls, plus the same few near and hero units as one street.
That is inside the low tier's 1.2 GB on paper; **memory on a real GPU has not been measured** (this work
was done without one).

## Scaling to hundreds of units

Done:
- No per-unit textures. All weathering is vertex data plus shared tiles.
- Geometry, occlusion and weathering are built in workers; nothing but the far level holds the load.
- Far, mid and near levels of every unit share one batched mesh per material: a level change is a
  visibility flag, and the street's draw calls do not grow with its length.
- Buffers at half their earlier size.
- Roof tiles are one geometry instanced per tile pair, shared by every unit with that tile size.
- Each party line is built by one unit.
- Every level reads the same record, so silhouettes and paints agree across the swap.

To do before this is the default anywhere (in this order):
1. **Thin the mid level** to about 5,000 triangles (coarser wall cells, shutters as one slab a bay, no
   shop shell, no downpipe tube): it is what most of the street is drawn with, and every pass of the
   renderer draws it.
2. **Instance the repeated parts** at the near and hero levels (leaves, balusters, capitals, modillions,
   dentils): two thirds of their triangles are copies.
3. **Bake the rays** per record at build time into a small binary, so a unit appears at its fine level
   at once instead of seconds later.
4. **Cross-fade** levels over a metre or two of camera travel.
5. Give the units' lamp list to the engine's lamp pool.

## A street in few passes

1. Walk the photographs of the street in date order, newest first, and split each side into rows: a row
   is a stretch put up as one design. For each row note the opening heads per storey, the leaf type,
   whether there is a balustrade, the paints by scheme, how clean it is, the photograph and how sure
   the reading is. That is one entry in `units/<street>.ts` (see `pagodaStreet.ts`: about three lines a row).
2. Measure one unit of each row that a close photograph shows (steps 1 to 5 above). Where none exists,
   the row's levels are an estimate and are marked so; do not use the kit's storey heights.
3. Give the street's two building lines to `pagodaSide()`'s equivalent (a point test on the street's
   axis), so `shophouses.ts` hands every plot over.
4. Capture the frames in `tools/facades/views.<street>.json` from the standpoints of the dated
   photographs, build the sheet, and write down what still differs.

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
| Pagoda St | **done: the whole street** (`?hero=street`), all as Late three-storey from row records | still to build: First Transitional and two-storey fronts at Trengganu St, the Art Deco fronts with parapets, corner returns |
| Trengganu St | the corner blocks at Pagoda, Temple and Smith | Late two- and three-storey, corner, stalls |
| Temple St | north side 39 to 43 (matched to a 2023 photograph already) | Late with tile dado, Second Transitional |
| Smith St | the Trengganu corner (2025 photograph) | Late, corner, glazed shopfront |
| Sago St | south side | Late two-storey, Early |

## Checks

`npx tsc --noEmit -p .`, `npm run validate:lexicon`, `npm run test:quiz-gate`, `npm run build`.
One unit: `node tools/workshop/capture.mjs heroShophouse --shots <list> [--lods 0,1,2,3] [--dusk|--night --tag x]`,
then `python3 tools/facades/herosheets.py` (with `ZB_REFS=<refs checkout>` for the look-only versions
beside the photograph, written to `out/facades/`).
The street: `ZB_QUERY=hero=street node tools/facades/street_shots.mjs out/shots/street tools/facades/views.street.json`
(waits for the builders before each frame; writes draw calls, triangles, units per level and buffer
sizes to `street_stats.json`), the same without `ZB_QUERY` as `out/shots/kit` for the old system's
figures, then `python3 tools/facades/street_sheet.py`. `window.__heroStats()` gives the same numbers live.

## Open

- **Not a photograph yet** (`hero_street`: 4 / 10 on the ledger scale, gap 6). Worst first: only one row
  is measured and every row is that one elevation re-proportioned; ground storeys are bare; the game has
  no overcast state and one fixed exposure; corner returns are still the old system; surfaces are
  procedural at arm's length.
- **Cost**: against the old system at the same camera (medium tier, world fully loaded): 2,255 draw calls
  and 7.4 M triangles a frame from the station end (old: 1,734 and 6.5 M); 1,850 and 7.4 M from mid street
  (old: 1,907 and 6.8 M); page heap about 250 MB larger. The mid level (14,000 triangles a unit) should be
  thinned to about 5,000 before the switch is on by default: it is what most of the street is drawn with.
- **Not measured on a GPU**: memory per tier, frame times, and the night over-exposure reported from a
  GPU check (it does not show under the software renderer).
- **Levels of the unmeasured rows** are estimates (about 0.4 m either way), and which plot is which house
  number is unknown outside nos. 69 to 75. A square-on photograph of each row closes both.
- Only the upper two storeys of no. 71 are measured. A photograph of its ground floor, walkway and
  roof would replace the typical values.
- The units' lamps are a list (`HeroBuilt.lights`); in the game they are not yet given to the engine's
  lamp pool, so at night a unit glows but does not light the paving.
- A unit shows a coarser level until its finer one is built: seconds on a fast machine.
