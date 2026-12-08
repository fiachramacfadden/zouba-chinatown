# Facades: how ordinary building fronts are built

State as of 2026-12-09, branch `am-facades`. Current-state document: change the text, don't append history.

## What this covers

Exteriors of ordinary buildings: shophouse upper storeys, five-foot-way piers, awnings and canopies, and the
plain modern blocks. Named buildings, temples, shop rooms, paving, signs and lighting belong to other modules.

## The system (`src/game/facades/`)

| File | What it does |
|---|---|
| `specs.ts` | `FacadeSpec`: one unit's front as data (style, paint, bays, head shape, full-height openings, plaques, pilasters, cornice, roof edge, shutters open, awning). `HERO_ROWS`: real rows matched to dated photographs, counted unit by unit from an anchor shop. `styleFor()` and `STYLE_PALETTES`: the fallback by street and storey count. `streetAwning()`, `rearSpec()`. |
| `geo.ts` | `Pen`: writes triangles in a front's own frame (along, up, out). Mouldings are swept profiles with mitred returns (`mould`, `mitre`, `vmould`, `arch`). Classical profiles (`CORNICE`, `STRING`, `SILL`, `CAPITAL`, `BASE`, `ARCHITRAVE`) are unit-size. Shading for undersides and reveals is baked into vertex colours. |
| `parts.ts` | Library of repeated parts, modelled once in white and drawn instanced with a matrix and a paint colour: jambs, heads, hoods, sills, archivolts, fanlight bars, casements, steel windows, balustrades, plaques, frames, dentils, brackets, capitals and bases. `PART_FAR` is each part's draw distance. |
| `unit.ts` | `buildUnitUpper()`: all upper storeys of one unit from its spec. Merged geometry for what is unique (wall with openings and reveals, pilaster shafts, string courses, cornice, downpipe), library parts for the rest, louvred leaves hung on their jambs. Exports `LIT_WINDOWS`. |
| `ffw.ts` | Five-foot-way pier with a moulded base and capital on four faces. |
| `awnings.ts` | Fixed-frame, folding-arm and corrugated awnings and roll-down blinds as structure, on three small shared textures plus one single-channel atlas for valance lettering. |
| `nightGlass.ts` | Lit rooms ray-cast behind the painted glazing of the plain modern blocks after dark. |

`shophouses.ts` decides the units (real URA plots), resolves each unit's spec and calls the builder; it still owns
the ground-floor shopfront, the roof and the props.

### Adding a district or a row

1. Find dated photographs (licence allowing reference use; nothing from Google Maps, Street View or Places).
2. For a row you can match unit by unit, add a `HERO_ROWS` entry: an anchor point on a unit whose position is
   known, the outward normal, the usual unit width, and a spec per unit counted from the anchor.
3. For the rest, extend `styleFor()` with the street's mix of styles and `STYLE_PALETTES` with paints seen in the
   photos. Record every source in `public/data/open/SOURCES.md`.
4. A new kind of repeated ornament goes in `parts.ts` (one model, any number of placements), not in `unit.ts`.

## Rules the photographs gave us

- Conserved rows end in a tiled eave with a gutter and downpipes at the party walls. Parapets belong to Art Deco
  and Modern fronts.
- Late and Second Transitional fronts have full-height louvred doors behind a baluster rail.
- Shutters hang on their jambs and stand at any angle; most are shut.
- A row shares one style; units differ in paint.
- After dark the upper floors are mostly dark: about one window in seven is lit in the evening, in clusters, and
  a fifth of those after midnight (seven dated night photographs, 2014 to 2024).

## Budgets

- Unique geometry per unit: about 450 triangles of wall and mouldings for two upper storeys. Ornament is
  instanced: a placement costs a matrix and a colour.
- Textures added: none for the fronts. Awnings: three textures of 256 px or less and one single-channel atlas
  (2048 wide), replacing a private picture per awning.
- Samplers: the plaster material is unchanged (4 of its own); the window and night-room shaders add none.
- Low tier: no fine relief, simpler library parts, no awning sag.

## Night windows, for the lighting layer

`LIT_WINDOWS` (also `window.__litWindows`): `{ x, y, z, nx, nz, w, h, kind, power, late }` for every upper-floor
window whose room is lit after dark. `kind`: 1 warm bulb, 2 cool-white tube, 3 television. `power`: 1 open,
0.5 ajar, 0.2 through shut louvres (television 0.4 of that). `late`: still on after midnight. The shaders read
`window.__zb.clockHour` (0 to 24) when the game provides it; `?late=1` forces the small hours.

## Reference rows

| Row | Style | Dated reference | State |
|---|---|---|---|
| Temple St, north side, nos. about 39 to 43 | Second Transitional | Commons, "Byggnader på Temple Street, Singapore.jpg", Johan Jönsson, 2023-08-13, CC BY-SA 4.0 | built |
| Pagoda St, north side, cream row | Late | Commons, "Pagoda Street, Singapore, 2025 (01).jpg", Bahnfrend, 2025-02-24, CC BY-SA 4.0 | built; where the row ends is unconfirmed |
| Temple St 63 to 67 | First Transitional | Commons, "(SGP-Singapore) Temple Street 2026-02-17.jpg", S5A-0043, CC BY 4.0 | to do |
| Mosque St, white row | Late | Commons, "Mosque Street, Singapore, 2025 (03).jpg", Bahnfrend, 2025-02-24, CC BY-SA 4.0 | to do |
| Smith St and Trengganu St corner | Late | Commons, "Shophouse, Smith Street, Singapore, 2025 (01).jpg", Bahnfrend, 2025-02-24, CC BY-SA 4.0 | to do |
| Keong Saik Rd, teal row | Late | Commons, "KeongSaikRoad 02.jpg", Adidti, 2023-01-15, CC BY-SA 4.0 | to do; older than two years, re-check |

Photographs are studied only: nothing is shipped, traced or sampled from them.

## Open

- Plaster relief (swags, festoons) and glazed tile dados on Late fronts are not modelled yet.
- Roof lines are level along a footprint; real rows step from unit to unit.
- Ground-floor shopfronts are still the earlier painted bands and boxes.
- The plain modern blocks are still painted bays; only their night rooms have depth.
- The older street survey in `shopfrontData.ts` (`UNIT_LOOKS`, `placeId`) is no longer read by the shophouse
  layer. Remaining readers: `shopfrontArt.ts` (`getShopForUnit` calls `getUnitLook`; `nearestWallLook`,
  `tilesAt`, `buildingWallLook` are now unused), `src/interiors/types.ts`, `src/interiors/places/*.ts` (`placeId`).
