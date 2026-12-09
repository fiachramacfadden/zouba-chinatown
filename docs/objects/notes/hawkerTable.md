# 11. Hawker-centre table with a full setting (`hawkerTable`)

One table at Maxwell Food Centre, its four stools and what is on it, taken as far as it would go.
Sheet: `docs/objects/shots/hawkerTable.jpg` (BEFORE and AFTER from the same cameras, plan view,
close-ups, the three levels of detail). References: `docs/objects/REFS.md`, section 11.

| File | What it holds |
| --- | --- |
| `src/game/hawker/tableLayout.ts` | Where things go. Pure geometry, no rendering: `layoutTable()`, `checkLayout()`, the table and stool sizes, the dishes and drinks served, `mxTableSpec()` (who sits where in the hall) |
| `scripts/test-table-layout.ts` | The placement check (`npm run test:table-layout`) |
| `src/game/hawker/tableGeo.ts` | Table, stool, tray, bowl, plate, sauce dish, kopi cup and saucer, glass, straw, can, chopsticks, soup spoon, fork and spoon, tissue packet, buzzer, used tissue, cloth; lod 0 and lod 1 |
| `src/game/hawker/tableFood.ts` | 21 dishes as geometry (noodle strands, broth, rice, toppings), leftovers |
| `src/game/hawker/tableTex.ts` | The surfaces, painted in code and baked to atlases when the dressing is built |
| `src/game/hawker/tableSet.ts` | Materials (`makeTableKit`) and `emitFurniture()` / `emitSetting()`, which draw a layout through the dressing's instancer |
| `src/game/hawker/tableFar.ts` | The far level (lod 2), drawn by `maxwellHall.ts` |
| `src/game/hawker/tableDressing.ts` | `dressTables()`: every table of the hall at lod 0 and lod 1 |
| `src/game/hawker/tableWorkshop.ts`, `tools/workshop/entries/hawkerTable.ts`, `tools/workshop/before/hawkerTable.ts` | The workshop table; the am-props table restated for BEFORE |
| `scripts/table-budget.ts` | Triangles and draw calls per level for the whole hall (`npm run table:budget`) |

## What was wrong (the owner's screenshot)

The screenshot shows the hall's far stand-in (`maxwellHall.ts`, "Tables & stools" on am-props),
which is what a player sees wherever the close-up dressing is not active. Its faults, each now a
test case in the placement check:

- trays were turned a quarter turn from the diner (`face = atan2(-sx, -sz) + PI / 2`): portrait;
- a 40 cm tray centred 39 cm from the middle of a 47 cm-radius table reached 59 cm: over the edge;
- the drink stood at radius 48 cm on a 47 cm table: half off;
- the stools stood 86 cm from the centre, 39 cm beyond the rim, so a seated diner's hands could not
  reach the food;
- the close-up dressing placed things by different rules from the stand-in, so the setting changed
  as the player walked up.

## Measured from the photographs

Eight photographs inside Maxwell Food Centre (Commons, 2024-05-14) and one tray from above
(a kopitiam set, 2025-02-23). Sizes are ratios taken off the photographs, with a stool seat of
30 to 32 cm as the unit.

| What | Measured | Built |
| --- | --- | --- |
| Table diameter | 3.0 to 3.4 seat widths in three photographs: 0.93 to 1.07 m | 1.00 m (was 0.94) |
| Table top | one moulded piece, edge the colour of the top, rounded, about 4 to 5 cm thick, glossy | 4.2 cm with a rounded edge, gelcoat shine worn dull toward the rim |
| Top height | level with a seated diner's lowest ribs | 0.7625 m (unchanged) |
| Pedestal | one black round post, four braces up to the underside, a low square grey haunch at the floor | 86 mm post, four flat braces, 41 cm square haunch 7.5 cm high |
| Stools | each on its own black post in a concrete cone; seat a thick disc with a rounded edge; yellow, blue, or red | seat 31 cm x 4 cm at 0.49 m, 72 mm post, 21 cm cone |
| Stool centre from table centre | 1.28 to 1.36 table radii (0.64 to 0.68 m; a low reading, the stools measured were not at the widest point) | 0.72 m (was 0.86) |
| Stools per table | five or six | four (the game's seats) |
| Colours | orange tables in seven photographs of eight, with yellow or blue stools; green tables with red stools in one | tables mostly orange, green in the end bays; stools yellow, blue in the end bays, red with green |
| Tray | landscape before the diner, 0.40 of the table's width in the 2024 (04) photograph: 38 to 40 cm; dark brown; charcoal on the trolley and the return rack | 40 x 30, 38 x 28 and 35 x 27 cm; brown and charcoal, green for halal dishes |
| Crockery | solid red, orange and green melamine bowls and plates on the cleaner's trolley, cream elsewhere | those colours; green for the halal dishes |
| Floor | ochre tiles about 30 cm with dark joints in the main aisles | a patch in the workshop only; the hall's floor is unchanged |

Not visible in any photograph, so built as the ordinary form of the object and said so on the
sheet: the tray's surface, the bowl's foot and lip, the soup spoon, chopsticks, the can, the
tissue packet's print, the underside of the table.

Two things the brief asked for that the photographs contradict, and which were therefore not built:
arms from the pedestal to the stools (each stool has its own post and footing) and a bolted base
plate (the post stands in a concrete haunch; no bolts are in view).

## Layout rules

`layoutTable(spec)` takes a table shape (round, or rectangular including square), the seats and
their state (`diner`, `left` for a finished meal, `chope` for a seat kept with tissues, `empty`)
and a seed, and returns a list of placed items with their footprints. It is deterministic.

- A tray lies landscape in front of its diner, as near the diner as it can lie wholly on the table
  with a 2 cm margin from the rim, turned to face the seat (and a degree or two off square when
  there is room).
- Trays and dishes are settled together: the largest tray size at which every tray wanted fits
  clear of the others and every served seat still has room for its dish; failing all three sizes,
  the last seat goes without a tray. Four 35 x 27 cm trays fit a 1.0 m round table with about
  1 cm between them; four 40 x 30 do not.
- The dish stands on the tray's left of centre; the drink on the tray's far right corner, or on the
  table just beyond the tray; the chilli saucer on the tray's near right.
- Chopsticks lie across the right of their bowl's rim, handles toward the diner. The soup spoon
  lies in the bowl with its handle over the near-left rim. Fork and spoon lie on the right of a
  rice plate. Resting on a dish they are held at rim height and may reach over their own tray's low
  rim, but nothing else.
- Extras: a tissue packet on the table or on the stool of a kept seat, a queue buzzer, used tissues,
  an empty tray on a bare table, and on a table being cleared a tray of nested bowls, a glass and
  the cleaner's cloth.
- Whatever cannot be placed legally at its first spot tries the next and is finally left out; the
  list returned always passes the check.

`checkLayout()` reports every fault: a footprint over the edge or inside the margin, two things on
the table intersecting, something on a tray crossing the rim or another thing on the tray, cutlery
off its dish or across something else, a tray not landscape to its diner. The test runs it over
600 seeds for each of 13 tables (Maxwell's, the round table with six stools, the old 0.92 m size,
kopitiam marble rounds with two and three seats, the cafe round, squares of 0.75 and 0.6 m with two
and four chairs, the food street's long tables with six and eight, a long table with end seats, a
bar table) and over the hall's own 144 tables; it also samples every footprint's outline
independently, checks that the old layout is rejected, that every served seat got its dish and that
no two tables of the hall are set alike.

## Levels of detail and cost

| Level | Where | One table, full setting | Whole hall (144 tables, 81 served seats) |
| --- | --- | --- | --- |
| lod 0 | within `TABLE_LOD.relief` of the camera (7 m high tier, 4 m medium, off on low) | 43,622 triangles, 39 draw calls | not drawn hall-wide; 8 tables mid-aisle = 119,382 |
| lod 1 | the rest of the zones near the camera | 5,582 triangles, 37 draw calls | 297,732 triangles in 68 draw calls if every table were at lod 1; 40 tables mid-aisle = 91,080 |
| lod 2 | zones the camera is not near (the hall's merged stand-in) | 564 triangles | 50,632 triangles in 23 draw calls (two materials, merged per zone) |

Every part of lod 0 and lod 1 is instanced through the dressing's `Scatter`: the draw-call count
is the number of distinct geometry and material pairs, whatever the number of tables. Run
`npm run table:budget` for these numbers.

Textures, all made in code: three 1024 atlases (furniture; setting; printed things), each as
albedo, normal and occlusion-roughness-metalness; a 256 condensation alpha and normal; a 256 decal
sheet. A material samples at most four of them. The workshop adds three 512 tile textures for its
floor patch.

## Signatures and behaviour changed

- `dressTables(S, M, food, keep, tissueMat, tissueCols)` keeps its signature; `M`, `food`,
  `tissueMat` and `tissueCols` are no longer used (the tables bring their own materials).
- `maxwellHall.ts`: `MX_TABLE_COLOURS` is re-exported from `tableLayout.ts` (values a little
  deeper); `MX_STOOL_COLOUR` kept; new `MX_MAX_DINERS`; `mxTableColour()` now gives mostly orange.
- The stools moved in from 0.86 m to 0.72 m and the top grew from 0.47 to 0.50 m radius, so
  `hawkerDiners` positions move 14 cm toward their tables. `isBlockedInMaxwellHall()` is unchanged.
- The far tables draw with one vertex-coloured material plus the dish atlas instead of about
  twenty plain materials.
- `tools/workshop`: an object may name its own `baseRef` (`base.mjs`) and its own `sheetRows`
  (`sheet.py`).

## The seated diner

How the game does it: `GameEngine.ts` seats `hawkerDiners` with `fitSeated()` (hips on a 0.49 m
stool, thighs level, shins down) and `peopleLook.ts` gives every diner the `eat` layer: the right
upper arm and forearm are aimed each frame, resting forward over the table and rising to the mouth
every 4.2 s; the head follows.

What was changed:
- the reach, on the furniture's side: with the stool 22 cm outside the rim instead of 39 cm, the
  resting right hand (about 45 cm ahead of the shoulder) comes down over the diner's own tray, at
  the right of the bowl, instead of short of the table edge;
- the setting is laid inside that reach (tray against the near rim, dish left of centre, drink on
  the far right corner);
- the left arm, which hung at the side, is now aimed the same way: forearm on the table at the
  near-left of the setting.

Not changed, because it belongs to the animation system or could not be checked here:
- the hand holds nothing: there are no chopsticks, spoon or cup in the fingers, and the cutlery
  stays on the bowl while the hand goes to the mouth. A held prop needs the Rocketbox hand frame
  and a render of a diner to fit it; the workshop draws objects, not people;
- fingers are not posed;
- there is no drinking motion, and no leaning in over the bowl;
- `fitSeated()` moves a tall diner back when the knees would meet the table's underside, measuring
  from a table edge 39 cm from the stool (now 22 cm); it rarely triggers and is shared with the
  shop rooms, so it was left;
- none of this was seen in the running game: the arm directions are the mirror of the right arm's,
  which was already in use, and the distances are computed, not judged by eye.
