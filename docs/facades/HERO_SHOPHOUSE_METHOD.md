# Hero shophouse method

State as of 2026-12-09, branch `am-heroshophouse`. Current-state document: change the text, don't append history.

How one real shophouse unit is built from a photograph to the level of the sheets in
`docs/facades/shots/hero/`, and how every other unit on Pagoda, Trengganu, Temple, Smith and Sago Streets
is built the same way from a record of its own. The first unit is 71 Pagoda Street; its neighbours 69, 73
and 75 are already records (`units/pagodaRow.ts`) and stand beside it on the sheets.

The method is off by default in the game. `?hero=1` (or `localStorage zb.hero = '1'`) swaps the units
listed in `street.ts` into the street. Everything else about the old facade system
(`docs/realism/FACADES.md`) is unchanged.

## What a unit is made of

`src/game/facades/hero/`:

| File | What it builds |
|---|---|
| `types.ts` | `HeroUnit`: the per-unit record (below). Nothing else is read by the builders |
| `units/pagoda71.ts`, `units/pagodaRow.ts` | The records |
| `geo.ts` | `Buf`: triangles with paint colour, weathering weights and occlusion per vertex. `wallFace` (a wall with real openings, reveals and arch heads on a grid fine enough to carry stains), `mould` / `vmould` / `arcMould` (a moulding profile swept straight, upright or round an arch, with returns), `lathe`, `tube`, `bar`, `box`, `prism` |
| `upper.ts` | Plaster of the upper storeys: wall, party and bay pilasters (fluted or panelled shafts, composite capitals leaf by leaf, pedestals), the entablature from its measured profile with separate dentils and scroll modillions, archivolts, architraves and hoods, top cornice |
| `joinery.ts` | Timber: louvred leaves blade by blade with fielded panels, tilt rods and hinges, each hung at its own angle; fanlights with ring and spokes; inner glazed doors; turned balusters and rail |
| `roof.ts` | Clay pan-and-roll tiles laid tile by tile (instanced), rafters, fascia, half-round gutter with brackets, swan-necked downpipe with collars and stand-off brackets, party wall heads, the airwell roofs behind |
| `ground.ts` | Five-foot way: piers with moulded bases and capitals, bressummer, joisted ceiling, cement-tile floor with a granite kerb, step and drain cover; the shopfront (folding timber doors, transom, threshold); the shop and the upper rooms seen through the openings |
| `services.ts` | Fixtures by kind (floodlight, junction box, antenna, condenser with bracket, conduit, distribution board, meter, CCTV, mail slot, tube light, altar, stool, bicycle, cable) and the stains that belong to the building, as decals |
| `weather.ts` | One ray-cast pass over the unit's own geometry: ambient occlusion and four weathering weights per vertex (water stain, dirt, algae, age) |
| `materials.ts` | The shared materials that turn paint colour and weights into lime plaster, painted timber, clay and painted metal; glass, floor tile, interior, lamps, decals |
| `dress.ts` | What other systems make: the shop's carved signboard and the tenant's light box from the sign system, red lanterns and a potted kumquat from the street objects |
| `build.ts` | `buildHeroUnit(unit, lod)`: one unit at one level of detail |
| `street.ts` | The in-game switch, placement and level-of-detail switching |

The geometry is real: openings are holes with reveals, every louvre blade, baluster, tile, dentil and
modillion is modelled, capitals are built leaf by leaf. Paint is a vertex colour, so a unit's whole colour
scheme is ten hex values and no texture is ever made per unit.

## The per-unit record (`HeroUnit`)

```ts
{
  id, address, source,            // what it was measured from
  style,                          // 'early' | 'trans1' | 'late' | 'trans2' | 'deco'
  width, depth, bays, bayPitch,   // party line to party line (URA plot frontage), plot depth, bays, bay spacing
  party: [left, right],           // which party-line pilasters, piers and wall heads this unit builds
  ffw: { floor, depth, pier, pierOut, beamH, step },
  storeys: [{                     // upper storeys, bottom to top
    y0, y1, openW, sill, openH, head: 'arch' | 'flat', reveal,
    leaf: { parts: [{ kind: 'p' | 'l', h }], stile, rail, thick, pitch },   // a leaf as panels and louvres, bottom to top
    open: [angle per leaf],       // how far each leaf stands open
    balustrade, inner,            // rail height (0 none), glazed inner doors
    bayPilaster: { w, out, kind: 'panelled' | 'fluted', capH, pedestalH },
  }],
  partyPilaster: { w, out, capW, capH, capGap },
  entablature: { y, architrave, dentil, band, modillion, corona, coronaOut, modPitch, modW, dentilPitch },
  roof: { eave, pitch, overhang, run, upstand, tileW, tileL },
  paint: { wall, wallUnder, trim, accent?, joinery, panel, sash, pier?, fascia, gutter, downpipe },
  shopfront: { kind: 'folding-timber' | 'roller-shutter' | 'glazed', openW, headH, trade, sign: { cn, en, bg, fg } },
  blade?: { cn, en, no, bg, fg },
  fixtures: [{ kind, at: [x, y, z], a?, b?, c?, text?, to? }],
  age,                            // 0..1, how long since the last repaint
  seed,
}
```

Frame: x along the front (0 at the middle), y up from the street, z out to the street (0 at the face of
the upper wall). Metres.

A neighbour in the same row is the measured record with what differs: paint, which leaves stand open,
the shop, the fixtures, age and seed. `PAGODA_73` is 25 lines.

## Making a unit, pass by pass

1. **Pick the photograph.** One photograph that shows the upper front close and sharp, in flat light if
   possible. Log it in `docs/facades/REFS.md` with date and licence.
2. **Measure.** Rectify the front to an elevation; scale it by the plot's frontage from the URA footprints.
   Read the points into `tools/facades/<unit>_points.py` (bay centres, opening edges, springings, sill and
   rail heights, pilaster and capital sizes, each band of the entablature, every fixture). Correct each
   reading for how far the feature stands off the wall. The script writes the table with residuals
   (`docs/facades/HERO_MEASUREMENTS.md`: 138 points, RMS 9 cm across, 4.5 cm up).
3. **Write the record.** Lengths from the table, paints sampled from the photograph, leaves as counted.
   What the photograph does not show is built to the row's type and marked "typical".
4. **Fit the camera** of the photograph from a dozen of the points (`REFS.md`, camera section) and add
   it as the `photo` shot in `tools/workshop/objects/heroShophouse.json`.
5. **Look.** `node tools/workshop/capture.mjs heroShophouse --shots photo --w 1500 --h 1000`, then
   `ZB_REFS=<refs> python3 tools/facades/hero_sheets.py hero_massing hero_beside_photo`. Fix what the
   overlay and the pairs show, worst first; repeat.
6. **Dress and age.** Fixtures where the photograph has them; `age` from how the paint looks.
7. **Sheets.** `tools/facades/hero_sheets.json` lists what is on each sheet, the numbers and the "still
   differs" list. Every sheet is rebuilt from captures, never edited by hand.

A second unit of a measured row skips steps 2 and 4.

## Weathering

Nothing is painted by hand. `weather.ts` casts rays from every vertex against the unit and writes:

| Weight | Where it comes out high | What the material does with it |
|---|---|---|
| water (`aw.x`) | upright faces under a ledge, sill or cornice: a wet band right under it and long runs below its drip | separate streaks from a streak mask stretched down the wall, each starting at the ledge; a grey soot veil where the face is sheltered |
| dirt (`aw.y`) | deep recesses, flat tops nobody cleans, faces just above a ledge (splash-back) | grey-brown dust, patchy, stronger with age |
| algae (`aw.z`) | flat tops open to the rain, the splash zone at the pavement, just above and just under ledges | black-green growth along the wet runs |
| age (`aw.w`) | everywhere, strongest where sun and rain reach | hairline cracks from a crack mask, paint flaking to the earlier coat (`wallUnder`) and then to bare render, sun-fade on timber, touched-up patches of a later batch of paint |

On top of that `services.ts` places decals from one atlas of eight stains: rust under every iron fixing
(downpipe brackets, floodlight plates, shutter pintles, the junction box), long and short dark runs
under the ends of the string course and the top cornice, the drip fan under a condenser, salts and
splash dirt at the foot of piers, a flaked patch, squared repairs in unpainted render.

All of it is driven by `age` and `seed`, so two units with the same record but other seeds weather
differently, and a freshly painted unit (`age` 0.2) is nearly clean.

## Light

The unit is lit by the game's sun, sky and post chain. Occlusion is baked per vertex by the same ray
pass and dims sky and bounce light only; part of what it removes is given back as light bounced off the
surrounding paint, so recesses in a pale wall stay pale. Rooms and the shop are a separate material lit
by their own lamps and a share of daylight through the door: the street's sun never reaches them. At
night the shop's tubes, the floodlights, the light box and the lanterns are emissive, and the strongest
four become real lights while the hero level shows.

## Levels of detail and cost

| Level | Shown | What is in it |
|---|---|---|
| 0 hero | within 15 m | everything; 14 occlusion rays per vertex; fine weathering shader |
| 1 near | 15 to 40 m | same parts, fewer segments, no undersides; 8 rays |
| 2 mid | 40 to 110 m | walls, mouldings, leaves as slabs with painted louvres; coarse shader without the mask texture; main fixtures only |
| 3 far | beyond 110 m | one wall per storey with sunk openings, vertex paint only |

Triangles, draw calls, buffer sizes and build times per level are on `hero_lods`. Stains stay in the
same places at every level because they ride on the vertices.

Textures, made in code once for the whole district and shared by every unit: a weathering mask
(1024, RGBA), four normal tiles (plaster, timber, clay 512; metal 256), glass waviness (256), the floor
tile set (3 x 1024), the decal atlas (1024 x 512): 28.6 MB with mips as measured, about a quarter of
that on the low tier (`setHeroLowTextures` halves every side). At most 3 of our own samplers on any
material (floor: pattern, normal, roughness), 2 on the painted ones (normal tile, mask). The signs bring
their own small faces.

## Scaling to the district

- **Geometry is per record, not per unit.** A row built by one builder shares one measured record;
  its units differ only in vertex colour and in which leaves stand open. Today every unit owns its
  buffers at every level it has been shown at: 121,000 triangles and 16.9 MB of vertex data at the hero
  level (positions, normals, colours, weights and occlusion, not indexed). The next step for memory is
  to build each record's geometry once in white and draw it instanced with a per-instance palette
  (the ten paints as an instanced attribute or a row of a small texture), with the leaves as separate
  instances per angle, and to index the buffers.
- **Budget.** Only units within 15 m are at the hero level: on a street of 4.5 m fronts that is at most
  seven or eight units, about 135 MB of buffers as built today. The near, mid and far levels for 600
  units are the real cost and are only affordable instanced by record; the per-level sizes on
  `hero_lods` are for one un-instanced unit. Until the instancing exists the switch should stay on a
  handful of units, and the low tier (1.2 GB) should not go below level 1 and should halve the textures.
- **Build time.** The ray pass is the cost: 7.6 s of a 9.2 s build at the hero level in the software
  renderer used for the sheets, on the main thread. For a district it has to move to a worker and be
  cached per record (the weights depend on geometry and seed only), or be baked at build time.
- **Variety** comes from the record (style, bays, heads, leaves, pilasters, cornice), the paint, `open`,
  the fixtures, `age` and `seed`. Four records in a row already do not repeat (`hero_massing`).

## Which units need what

Read from the existing street data (`src/game/facades/specs.ts`, `HERO_ROWS` and `styleFor()`) and the
photographs in `set7/street`. "Record" is a measured elevation; "variant" is that record with other paint.

| Street | Rows | Records needed | Builder work still missing |
|---|---|---|---|
| Pagoda Street, north side nos. 61 to 81 | three-storey Late, arched first storey, flat second | 1 (71, done); the rest are variants | none |
| Pagoda Street, south side | three-storey Late and Second Transitional, arched both storeys on several units, green and cream | 2 | segmental heads; plaques between storeys |
| Trengganu Street | two- and three-storey Second Transitional, simpler pilasters, casement windows with shutters and a plain parapet on a few | 2 | casements with a sill (not French windows); parapet instead of eave |
| Temple Street nos. 39 to 43 and beyond | three-storey Second Transitional, centre French window, octagonal plaques | 2 | plaques; mixed opening kinds per bay |
| Smith Street | two-storey Early and First Transitional (low, plain, timber first-floor fronts on some), and the three-storey balconied front at no. 12A | 3 | cantilevered timber balcony with fretwork; continuous timber-shuttered front |
| Sago Street | two- and three-storey Transitional, plainer, more decay | 2 | none beyond the above |
| All | shopfront kinds | folding timber doors (done), roller shutter with box and guides, glazed shopfront | the last two are named in `ShopfrontKind` and not built |
| All | Art Deco corner blocks | 1 or 2 | banded parapets, steel windows: use the old system until then |

About 13 records cover the five streets; everything else is a variant.

## The in-game switch

`street.ts`. `HERO_PLACEMENTS` lists a record with a point on its front and the way it faces. With
the switch on, `buildShophouseLayer` skips its own front for the unit that point falls in (shopfront,
signs, upper storeys) and queues the hero unit with the frame the layer cut for it; `buildHeroUnits`
builds all four levels behind the loading screen; `updateHeroUnits(camera)` picks a level each frame with
a 1.5 m dead band; `setHeroUnitsNight` follows the time of day. The plot's frontage in the game is kept by
scaling the unit along the front (71 is 4.48 m).

Not done by the switch: the layer still draws that plot's roof plane and rear behind the hero unit, the
neighbours on either side are the old system (so the party pilasters meet a plain front), and the
signs and lanterns take their night state when built.

## Checks

`npx tsc --noEmit -p .`, `npm run validate:lexicon`, `npm run test:quiz-gate`, `npm run build`. The
captures fail on a shader compile error.
