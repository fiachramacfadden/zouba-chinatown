# Baked global illumination (probe zones)

The live game lights everything that the sun does not reach directly with a flat sky term (the
processed HDRI and the hemisphere fill) darkened by a height-field sky-visibility estimate
(`worldAO.ts`) and screen-space AO. Interiors, five-foot ways, the hawker hall and the undersides of
things therefore look flat, while photo mode (`photoMode.ts`, path traced) looks like a photograph.
Baked GI brings the path tracer's light into the live game: every lit material reads path-traced
irradiance from grids of probes baked per zone and per light state.

**Status: opt-in, off by default.** Turn it on with `?gi=baked` (or
`localStorage.setItem('zb.gi', 'baked')`; `?gi=off` always wins). Only the test zones are baked so
far (below); everywhere else the game looks exactly as before.

## What it is

| Part | File | What it does |
| --- | --- | --- |
| Zones | `src/game/gi/giZones.ts` | 18 oriented probe boxes fitted to the OSM centre lines: Pagoda St (3), Smith St (2), Trengganu St (2), Temple St (2), Sago St (2), South Bridge Rd (4), Maxwell hall, Buddha Tooth forecourt, the kaya-toast room. Streets 1 m probes from 0.5 m to 14.5 m up (Pagoda St to 8.5 m); the room 0.5 m to the skylight well. |
| Format | `src/game/gi/giFormat.ts` | `public/gi/<zone>_<state>.bin`: 96-byte header + half floats, 48 bytes a probe: irradiance as L1 SH (cosine-convolved, `E(n) = A + B.n` per channel) and visibility (mean and mean-square free distance along six zone axes). |
| Bake | `src/game/gi/giProbeBake.ts`, `scripts/bake-gi.mjs` | Photo mode's tracer with a probe camera (below). |
| Runtime | `src/game/gi/giProbes.ts`, hooked into the shared lighting chunk in `worldAO.ts` | Streams zones near the camera into one 3D texture, samples it in every MeshStandard/Physical material. |
| Inspect | `scripts/gi-inspect.ts` | Header and per-layer irradiance of a baked file. |
| Sheets | `tools/shots/gi_views.mjs`, `tools/shots/gi_sheet.py`, `tools/shots/views.gi.json` | Same camera three ways (without, with, path traced) plus a reference photo. |

### The bake

The scene round a zone (zone box plus 45 m, 30 m indoors) is converted exactly as photo mode
converts a view (`gatherForBake` in `photoMode.ts`: the game's materials, textures and vertex
colours, the paving's albedo baked top-down from its own shader, signs and lanterns emissive), and
handed to three-gpu-pathtracer. Its camera ray is swapped for a probe ray: the render target is a
grid of 8 x 8 pixel tiles, one tile per probe, and each pixel is one cell of an equal-area
octahedral map round the probe, jittered inside the cell every sample. One sample pass therefore
traces 64 complete multi-bounce paths (materials, textures, MIS, emissives, lights) from every probe
of the zone at once.

- Rays leaving the probe straight to the sky see the tracer's *background*: the game's sky without
  the sun disc. Every later bounce sees its *environment*: the same sky with a physically sized sun
  whose irradiance equals the game's sun. So direct sun stays with the live, shadow-mapped sun, and
  the probes carry everything else: sky, every bounce of sunlight, emissive sources.
- Night: the hemisphere fill as sky, the scene's lights, the walk-in rooms' lamps and the Maxwell hall's
  tube rows, stall tubes and lightboxes (drawn by shaders, so added as spot lights of the same strength;
  the hall's are in the day bake too), and the street lamps and five-foot-way tubes
  that the game draws as light pools (as spot / point lights whose irradiance straight below matches
  the pools).
- Before tracing, probes are relocated (DDGI): two cheap distance rounds from every probe; one that
  sees 20 % or more back faces steps through the nearest back face, one that nearly touches a surface
  (closer than 0.12 of the step) steps off it, never more than 0.45 of the step from its grid point.
- After tracing, a distance pass shoots the same directions through the tracer's BVH for the first-hit
  distance: the six-lobe depth moments (shifted back to the grid point to first order, since the
  runtime measures from there), and the share of rays meeting back faces. A probe still above 20 %
  back faces is inside a wall: it is invalid (zero moments and zero SH: the runtime gives it no weight
  and renormalises the rest).
- Files are compact: invalid probes are zeros and the half floats are rounded to 5 mantissa bits
  (0.8 % at most, well under the bake noise), so a zone zips to about a third; the build writes .br/.gz
  siblings and the server sends them with their encoding.
- One browser session per light state: the bake and the game's own frames share the GL context, so the
  distance pass resets three's state, re-binds its target before every sample and restores the clear
  colour (without that, a night bake after the day bake came out black).
- Radiance is projected onto L1 SH on the CPU (equal-area cells, equal weights).

### Runtime

- One `RGBA16F` 3D texture (256 x 256 x slices) holds every bound zone: **one texture unit** (the
  old four-unit day-only irradiance volumes, `giVolume.ts`, are compiled out when baked GI is on, so
  the change frees three units). It is read with `texelFetch` only. A zone takes a run of whole
  slices, 9 texels a probe: day SH, night SH, visibility. Zones are written in place with
  `texSubImage3D` as they stream in, and the file data is dropped: no page copy.
- Per pixel, the eight probes round the point (pushed off the surface along the normal and toward
  the viewer) are weighted by trilinear position, a soft backface term and a Chebyshev visibility
  test on the probe's depth moments (DDGI-style, on six lobes instead of an octahedral map), so light
  does not leak through walls. The result replaces the indirect diffuse (sky + hemisphere + estimate).
  Direct sun, shadows, lamps, the night light pools, specular reflections and SSAO stay on top.
  People and cars use the same materials, so they are lit by the probes too.
- Up to four zones are bound at once. Each fades in and out over a second as the camera comes and
  goes, and fades spatially over the last two probes of its box, so zones blend into each other and
  into the old lighting outside every zone.
- Day / dusk / night: the day and night bakes are mixed by the light state (dusk: a quarter of the
  day bake under the full night bake), easing over 1.5 s when the state changes. A zone with no bake
  for the current state steps aside.
- Inside a zone, the walk-in room's fake daylight openings and the room / hall "ambient level" terms
  step aside: the probes carry that light.
- Console: `__pgP.y = 0` shows the scene without the probes (same shader), `__pgP.z = 1` shows the
  probe light alone, `__giProbes.stats` the pool and the bound zones.

## Tiers and memory

| Tier | Budget (all) | GI pool (GPU) | Probes | Zones bound | Streams within |
| --- | --- | --- | --- | --- | --- |
| low | 1.2 GB | 6 MB | every second probe (2 m streets, 1 m room): an eighth of the data | 3 | 30 m |
| medium | 2.5 GB | 24 MB | full | 4 | 45 m |
| high | 4 GB | 32 MB | full | 4 | 70 m |

The pool is allocated once when baked GI is on; nothing else grows. Per zone (both states bound):
street segments 2.5–4.5 MB (0.5–1 MB coarse), Maxwell 3.5 MB, Buddha Tooth 1.5 MB, the room 1 MB.
Files on disk: 48 bytes a probe and state before compression (invalid probes are zeros and the halves are rounded, so brotli takes a zone to about a third): about 68 MB raw for all 18 zones, day and night; the six baked zones are 13.8 MB raw, 5.1 MB brotli.

Lightmaps (second UV set, KTX2 atlases for facades, floors and five-foot-way ceilings) are **not
built**: see "Still short" below. All tiers are probes only.

## Running the full bake (owner's Mac)

```sh
npm run build && tools/gates/serve.sh start
node scripts/bake-gi.mjs                       # all 18 zones, day + night, 64 spp, 4 bounces
node scripts/bake-gi.mjs --zones=kaya,maxwell --states=night --spp=128   # a few zones again
npm run build                                   # copies public/gi into dist
```

Options: `--zones=a,b` (a zone can be clipped to a stretch of probes along it: `sbr3:55-95`),
`--states`, `--spp` (samples per direction cell; 64 x 64 cells = 4096 paths a probe), `--bounces`,
`--depth` (distance-pass samples), `--tile` (cells per probe edge), `--wait` (ms to let a zone's rooms
build before baking), `--batch` (zones per browser session). It writes `public/gi/*.bin`,
`index.json` (what the runtime may fetch) and `bake-log.json` (timings).

Measured time (2026-12-09, Apple Silicon Mac, Chrome on ANGLE Metal, 64 spp, 4 bounces, one zone at a
time, the machine shared with other work): Ya Kun 30–34 s a state (12,720 probes), Buddha Tooth 25–26 s
(17,000), Pagoda St zones 36–59 s each (23,085–23,940), the Maxwell hall 3.0 min by day and 4.2 min at
night (43,848 probes, 298–368 lights). Paths/s ranged 0.6–7.4 million. The twelve bakes in the repo
took 13.7 min of bake time (about 25 min wall clock with page loads). A full 18-zone bake is therefore
on the order of an hour on this machine.

## Test bake in this environment (SwiftShader, no GPU)

The SwiftShader test bake (earlier) is superseded by the GPU bakes in `public/gi` (bake-log.json has
every zone's numbers). Valid probes (outside walls and furniture after relocation): Ya Kun 7,707 of
12,720 (60.6%; was 47.8%; every probe at head height in the room is valid), Buddha Tooth 16,370 of
17,000, Maxwell 42,710 of 43,848, Pagoda 1–3 18,622 / 17,043 / 15,686. Data: 13.8 MB raw, 5.1 MB
brotli (served precompressed).

Problems found and fixed while baking on the GPU: the night bake came out black when it ran after the
day bake in the same page (clear alpha, three's state cache, game frames stealing the render target,
and the meter's async read leaving PIXEL_PACK_BUFFER bound, which made readPixels return zeros), so
each state now bakes in its own page session and the read-back is checked; the tracer occasionally did
not run (84 M paths/s reported), which is now detected and retried after a recompile; the hall's
daylight shafts and steam counted as walls (excluded).

## Comparison sheets

`docs/render/shots/gi/kaya_room.jpg` and `kaya_five_foot_way.jpg` (taken here on SwiftShader,
2026-12-09, high tier, the GPU-baked data in `public/gi`): per row, the same fixed camera as
**live without baked GI | live with baked GI | baked GI light alone | path-traced photo mode (17
samples, half resolution, denoised) | a reference photo** (look-only, cropped; never committed).
Views: in `tools/shots/views.gi.json`; retake with
`MODES=gi,off PHOTO_OPTS='{"scale":0.5}' node tools/shots/gi_views.mjs out/gishots` then
`python3 tools/shots/gi_sheet.py`. The with-GI frames were taken after a 10 min settle, so the
world (cars, the bus, diners) is as complete as in the other frames.

Mean luma (8-bit sRGB) of fixed regions, without GI / with GI / photo mode:

| View | wall | floor | ceiling | pier | whole frame |
| --- | --- | --- | --- | --- | --- |
| room, day | 96 / 81 / 47 | 107 / 87 / 63 | 137 / 84 / 34 | 108 / 83 / 68 | 99 / 80 / 47 |
| room, night | 70 / 83 / 58 | 84 / 87 / 85 | 22 / 30 / 15 | 83 / 99 / 72 | 65 / 76 / 55 |
| five-foot way, day | 116 / 104 / 59 | 50 / 32 / 35 | 104 / 100 / 35 | 124 / 138 / 60 | 96 / 93 / 47 |
| five-foot way, night | 113 / 119 / 61 | 29 / 39 / 44 | 55 / 58 / 25 | 73 / 80 / 37 | 68 / 71 / 35 |

How to read it, honestly:
- **The photo-mode column is not on the same exposure.** The live game meters its exposure (it opens
  up under roofs); photo mode does not, and comes out about half as bright everywhere, the sunlit
  street included. Compare shapes and ratios, not absolute numbers.
- **By day in the room, baked GI moves every region toward the path-traced balance.** The flat bright
  ceiling (137, brighter than the walls) drops to 84, below the walls, as in the traced frame where the
  ceiling is the darkest surface; the room gains warm bounce off the timber floor.
- **At night in the room it goes the wrong way:** everything gets brighter (frame 65 to 76) while the
  traced frame is darker. The night probes carry the room lamps' bounce, and the live shader still
  adds the same lamps directly and to people (round-13 room-lamp changes): some light is counted twice.
- **The five-foot way barely changes** in these frames (day 96 to 93, night 68 to 71). The arcade is
  2 m deep and open on two sides, so its probes see a lot of sunlit street; the traced frame says its
  ceiling should be much darker relative to its walls (35 vs 59) than the probes make it (100 vs 104).
  Not resolved here.
- The traced frames show the five-foot way floor red: photo mode's top-down ground bake picks up a
  different paving there than the game draws. That is a photo-mode difference, not a GI one.

## Still short

- **Lightmaps are not built.** The brief asked for optional lightmaps (second UV set, packed KTX2
  atlases) on facades, floors, five-foot-way ceilings and the hall roof. None exist: the runtime
  has no UV2 path, the tier table has no lightmap budget, and high differs from medium only in pool
  size and streaming reach. At 1 m (0.5 m indoors) the probes cannot draw a sharp contact line where
  a wall meets the floor or the bright band where sun enters a five-foot way; the existing contact
  shade and SSAO still do that part.
- **Six of the 18 zones are baked** (GPU, 64 spp x 64 cells = 4,096 paths a probe, 4 bounces): Ya Kun,
  Buddha Tooth, Maxwell, Pagoda St 1–3. Smith St, Trengganu St, Temple St, Sago St and South Bridge Rd
  (12 zones) have no data yet; there the game falls back to the old lighting. The SwiftShader test
  bake of a South Bridge Rd stretch (`sbr3:55-95`, 640 paths a probe) was only a pipeline check and
  is not in the repo.
- **Probes are L1.** One colour gradient per probe: a probe beside a bright doorway and a dark wall
  cannot hold both. L2 (27 numbers) would cost 2.25x the SH memory.
- **Visibility is six lobes, not an octahedral depth map.** It stops most leaks through walls
  thicker than about a third of the probe spacing; thin partitions and the edges of roofs can still
  let a little light through. A probe that lands inside a wall is only caught if more than 20 % of
  its rays meet back faces; the shophouses' hollow shells mean some probes inside buildings count as
  valid (the visibility test then keeps them away from outside surfaces).
- **The direct sun is still the game's**: one shadow map and the height-field far shadows. The probes
  hold the sun's bounce but not its direct contribution, so a sun penumbra is as soft or as hard as
  the shadow map makes it. Photo mode's sun has a physical disc; the live sun does not.
- **Specular** reflections are still the open sky's environment map, now dimmed by how much sky the
  probes see (a ratio of diffuse irradiances). They are not reflections of the street.
- **Night lamp strengths are inferred** from the game's light-pool settings (irradiance below a lamp
  = pi x power), not from photometry; the night bake is as right as those settings are.
- **Dusk is a blend** of the day and night bakes, not a third bake.
- **Moving things do not cast GI shadows**: a bus parked in front of a shop does not darken the five-
  foot way's bounce, and people do not occlude the probes (they are lit by them).
- **Doors and shutters** are baked in the state they were in during the bake.
- **Night room double count** and the **arcade ceiling too bright** (see the sheets above).
- **Performance is not measured on a GPU** here. Cost per lit pixel: one zone loop with at most two
  zones covering a point, 8 probes x 6–9 texel fetches.
