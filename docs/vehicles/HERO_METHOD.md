# Hero vehicles: the method

How the hero taxi (Toyota Prius XW50) is built, written so the next vehicle (double-decker, police car,
lorry) can be built the same way. Code: `src/game/vehicles/hero/`. Tools: `tools/vehicles/hero/`.
Sheets: `docs/vehicles/shots/hero/`. Numbers and links: `docs/vehicles/REFS.md`.

## 1. Measure before modelling

The first build of this car was shaped by eye against outline overlays and was wrong where it mattered: the
foot of the A-pillar was 0.35 m too far back, the belt was level instead of a wedge, the tail was too tall.
An outline can match while everything inside it is in the wrong place. So every line of the car is now
measured on the photographs first.

Tools in `tools/vehicles/hero/measure/` (Python, numpy and Pillow only):

| Tool | What it does |
|---|---|
| `grid.py` | Gridded enlargement of a photograph. Pixel coordinates are read off the printed labels (never estimated from the position in the picture; keep the enlargement under 1,900 px wide so it is not shrunk when viewed). |
| `solve.py` | Solves the photograph's camera (focal length, rotation, position) from ten or more points on each of the two visible rim flanges, whose circles are known from the specification (wheelbase, track, rim size and offset), plus the plate's corners. |
| `ray.py` | Meets a pixel's ray with a plane of the car: the centre plane `x = 0` for anything on the centreline, the body-side plane for door lines, handles, belt and crease. |
| `tri.py` | Triangulates a point from its pixel and the pixel of its mirror image on the far side of the car (one photograph is a stereo pair for everything symmetric that it shows twice). |
| `cyl.py` | Meets a ray with the nose or tail plan curve, for points on a rounded corner. |
| `overlay.py` | Draws the model's curve network through the solved camera over the photograph (hidden lines culled), and as orthographic wire views. |

Order of trust: a mirror pair with a small residual, then a ray met with a plane the point certainly lies on,
then a ray met with an assumed plane or curve (graded C in the table, 30 to 45 mm). Checks that caught
mistakes here: the plates must come out 520 mm wide (they did, at 510 to 514 mm, on both photographs); a line
measured on both photographs must agree; a shut line cannot fall inside a wheel arch. A photograph of a
moving car taken with a phone is not a true perspective (the rear photograph here): use it only near the
wheels that fixed its camera.

Then the model is rendered through the same camera (`cam=photo:...` in the viewer) beside the photograph.

## 2. One skin from a curve network (`net.ts`, `skin.ts`)

The body is one surface per half, not a set of blobs joined at seams:

- **Nodes.** A grid of measured nodes `N[I][J]`. Key rows `I` run across the car and wrap it: from the lower
  edge of the front bumper, up the nose, over bonnet, screen, roof and backlight, down the tail to the lower
  edge of the rear bumper. On the body side the rows fan round the wheel arches, so the arch lips and the sill
  are the surface's own outer edge and the lines beside them run round the arches like the pressing's.
  Feature columns `J` run the length of the car on its own lines: centreline, bonnet crease, bonnet shut line
  continuing as A-pillar and cant rail, belt, shoulder crease, widest line, lower crease, edge, return.
  Put a row or a column on every line you can name; put its nodes on the measured points.
- **Refinement.** Through each key row a C2 cubic spline (chord-length parameter) is sampled at the fine
  columns; through each fine column another is sampled at the fine rows. The fine grid is the control net of
  one uniform bicubic B-spline patch: curvature-continuous everywhere, with exact normals from its derivatives.
- **Creases.** A row or column marked as a crease splits the spline there, by a sharpness from 0 to 1 that
  may vary along the line, so a crease can start, sharpen and fade (the shoulder crease is 0 on the wing, 1
  along the doors, 0 past the tail lamp's tip). Each crease line carries a bundle of control lines 3.5 % of a
  span either side, so the patch turns the corner in a radius of a few millimetres, as pressed steel does. The
  crease is geometry; the surface on each side stays smooth and the zebra stripes break cleanly along it.
- **Panels are trims.** Bonnet and wing, door and quarter are parts of the same surface, so their reflections
  run on across the gaps.

Rules learnt the hard way: keep neighbouring spans of similar length along any line (a cubic spline through
unevenly spaced nodes overshoots); aim rows at an arch roughly along its radius (rows that run nearly parallel
to the columns shear the net and wobble the stripes); where a boundary turns a corner (arch into sill) mark
the row a crease for the edge columns only.

Checks: `npx tsx tools/vehicles/hero/netdump.ts net.json` prints the extents against the specification and
writes the network for `overlay.py`; the workshop viewer (`tools/vehicles/hero/viewer.html`) renders
`stage=surfaces&mat=zebra` (light tubes along the car, or across it with `zax=x` for the nose and tail,
where tubes along the car only show their ends).

## 3. Cut the panels (`panels.ts`, `shell.ts`)

Outlines that follow the car's own lines (bonnet, lamps, glass, tailgate) are polygons on the skin's chart
`[I, J]` with corners on the nodes; outlines drawn in side view on the real car (door cuts, fuel flap,
handle recesses) are given in side view. A field is negative inside its outline and metric (distance in
metres on the skin), so every panel is trimmed 3.2 mm short of the line, gets a rolled hem of 1.4 mm radius
and a return, and the gap has a dark floor. Cut points are found on the true surface, not on the mesh.
Opening panels pivot on their hinge axes (`index.ts`, `HINGES`) and show jambs, seals and inner shells.

## 4. Place everything else on the skin (`place.ts`)

`skinFrame(I, J)` and `cast(view, a, b)` give a point of the skin with its normal and tangents, by chart
position or as read off a side, front, rear or plan view. Lamps, handles, mirrors, wipers, plates and decals
are placed with these, never with free coordinates, so they move with the surface when a node is corrected.

## 5. Judge

Each stage gets a sheet: the render beside the photograph crop through the solved camera, numbers, and a
"still differs" list, worst first. A stage is not done while that pair shows an obvious difference in
proportion, stance, panel layout or lamp shape.

## For the next vehicle

1. Published dimensions into a `spec.ts`; photographs showing both wheels of one side.
2. `grid.py` on the wheels and plate; `solve.py`; check the plate width.
3. Measure the centreline, the body-side lines and every mirror pair; write them into a `measured.ts`.
4. Lay out rows and columns on the vehicle's lines; fill the node table from the measurements; `netdump` and
   `overlay.py` until the network sits on the photograph; zebra until the stripes are calm.
5. Chart outlines for the panels; `place.ts` for the parts.
