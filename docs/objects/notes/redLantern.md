# 10. Red hanging lantern (`redLantern`)

- Geometry: `src/game/objects/redLantern.ts` (`buildRedLantern()`, `buildLanternTassel()`, `redLanternGeometry(part, q)`), helpers in `src/game/objects/kitExtra.ts` (`tube`, `strip`).
- Surfaces: `tools/workshop/bake/recipes/rlantern.ts` -> `public/textures/objects/rlantern_a.webp`, `_n.webp`, `_o.webp` (1024).
- Workshop: `tools/workshop/objects/redLantern.json`, `tools/workshop/entries/redLantern.ts` (a string of five with the tassel). Sheet: `docs/objects/shots/redLantern.jpg`; with the photo crops beside it (not committed): `out/workshop/redLantern/sheet-with-refs.jpg`.
- Existing code: `src/game/streetLanterns.ts` has a round silk lantern on 12 ribs (`lanternBody`, `lanternTrim`, `lanternTassel`) for the overhead wires. It is a different lantern and is left as it is.

## Reference photographs

- https://commons.wikimedia.org/wiki/File:Pagoda_Street_entrance,_Chinatown_MRT_Station,_2025_(01).jpg (2025-02-24, CC BY-SA 4.0, Bahnfrend), crop [130, 370, 270, 880]: a string of five on the left shophouse, from under the eave down to a black banner sign.
- https://commons.wikimedia.org/wiki/File:Pagoda_Street_entrance,_Chinatown_MRT_Station,_2025_(02).jpg (same day and author), crop [320, 170, 440, 560]: the same string, and another further left.
- No other photo in the look-only set shows a lantern of this kind.

Measured from (01): body 47 px wide, 82 px tall (ratio 1 : 1.74); pitch between lanterns 100 px (1.22 body heights), 120 px across the gap that holds the knot and tassel (between the third and fourth from the top); gold collar at the foot of each body about 45% of its width. Scale from the first-storey shutters beside it (205 px, taken as 1.9 m): 9.3 mm per pixel, so 0.44 m x 0.76 m. Sides nearly straight, shoulders rounded over about 15% of the width, upright ribs showing as facets with glossy upright highlights.

## What was built

- Skin: a barrel profile turned on 16 flat panels (the film runs straight from wire to wire), each wire standing 1.6 mm proud; 0.444 m across, 0.74 m tall.
- Collars top and bottom (lip over the skin, reeded band, bead at the mouth, return inside), the dark inside through each mouth, a wire bar across each mouth, an open hook on top and a closed eye below, sized so that lanterns hang at 0.90 m pitch.
- Knot and tassel as its own small object: cord, woven square knot with two ears, bead, bound head, a skirt of threads with 26 loose outer strands.
- Surfaces: red film with wire ridges, pleats gathering into each ring, soft creases, a joined lap, sun-chalked upper half and one side, dust on the shoulder, dark runs, a dirty hem, fly specks; gold foil worn to cream plastic on the beads; galvanised wire with rust; twisted cord, woven knot, dyed threads.
- Night: `setNight(true)` gives the skin an even red-orange glow (emissive on the skin material only).

## Numbers (measured)

One lantern, from the geometry: LOD 0 6,300 triangles (skin 3,072, trim 3,228); LOD 1 720 (256 + 464); LOD 2 128 (64 + 64). Tassel: 1,158 / 144 / not drawn at LOD 2.

The string in the sheet (five lanterns and one tassel), from the workshop statistics:

| Level | Triangles | Samplers per material |
| --- | --- | --- |
| LOD 0 | 32,658 | 4 |
| LOD 1 | 3,744 | 3 |
| LOD 2 | 640 | 1 |

Two draw calls per lantern type per level when instanced (skin, trim). Textures: `rlantern` 1024 x 3 maps plus the shared `detail_plastic` 256 tile.

## Names

New: `buildRedLantern`, `buildLanternTassel`, `redLanternGeometry`, `RLANTERN`, `RLANTERN_RECTS`; mesh names `redLanternSkin`, `redLanternTrim`, `redLanternTassel`. Nothing existing was changed.

## Game

Not wired in. The existing lantern meshes in `streetLanterns.ts` are a different (round) lantern with their own night material and are placed per season; putting strings of this barrel lantern on shophouse fronts is new placement work in `shophouses.ts`, a shared file.

## Compared with the photographs: what still differs

- Two photographs show the string, both from about 25 m: each lantern is about 47 x 82 px. Size (0.44 m across, 0.74 m tall) is scaled from the first-storey shutters beside it, taken as 1.9 m tall; it could be 20% out.
- At that size the photos show the barrel shape, upright ribs (the count of 16 is a guess from the facets seen), a gold collar at the foot of each lantern, the pitch, and one knot and tassel in a longer gap. They do not show the collar's mouldings, the wire bar, hook and eye, or how the string is fixed under the eave: those are generic and the top hook hangs from nothing in the workshop.
- Skin material is taken as glossy red film (the photo shows upright highlights); it could be flocked or satin cloth. The dark characters visible on one lantern cannot be read, so the skins carry no lettering.
- The lower end of the real string is hidden behind a signboard, so whether it ends in a tassel is unknown; none is put there.
- Knot is a plain woven square with ears, not a true pan chang knot; the tassel in the photo is only a few pixels.
- By day the skin is opaque: no light through the film, no shadow of the ribs or lamp inside. At night it glows evenly (one emissive value), with no hot spot at the lamp.
- The entry shows one string as five instances of the one lantern; they are identical except for their turn about the axis.
- Not wired into the game: streetLanterns.ts keeps its own round silk lantern (a different lantern type, shared material with night glow); this barrel lantern is a new type for shophouse fronts. Not yet seen on a GPU.
- Side by side at the photo's distance: proportions, pitch and the tassel gap match; the render's collars are a little larger and brighter than the small dull gold collars in the photo, the sides bulge slightly more, and the skin is a shade darker than the sunlit red in the photo.
