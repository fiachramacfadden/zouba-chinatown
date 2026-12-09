# Hero food: how a dish is built to stand beside its photograph

This is the method used for the kaya toast set (`src/game/food/hero/`, sheets in
`docs/food/shots/hero/`). It is written so every dish at Maxwell (chicken rice, char kway teow,
laksa, bak kut teh, satay, the kopi and teh variants) can be built the same way.

The bar is a food photograph at 30 to 50 cm. "Better than before" does not count. A dish is not
done while a side-by-side at the same framing shows an obvious difference; every sheet says
honestly what still differs, worst first.

## 1. The loop

1. **Look.** Check out the look-only references (`git worktree add /tmp/refs origin/refs-lookonly`).
   Pick ONE photograph per item as the framing to match, and note what each of the others shows
   that it does not. Zoom in: crop the photograph at 2x and describe the surface in words before
   writing any shader (the toasted face of bread is pale crumb with browned ridges, not a brown
   sheet; a soft egg white is opaque where thick and shows the bowl where thin).
2. **Build one item alone** in the hero workshop (below), on a plain top.
3. **Match the camera**, not the object: give the shot the photograph's direction, lens and
   aperture (`tools/workshop/hero/shots.json`), and let the tool place the camera so the item
   fills the same share of the frame.
4. **Render beside the crop** (`sbs.py`), list every difference worst first, fix the worst,
   render again. Many times. Do not move on while the worst one is obvious.
5. **Sheet and push** after each item (`sheet.py`), with numbers and the 'still differs' list.
6. Only then assemble the setting, then restart at the top of the lists.

## 2. The workshop

```sh
npm ci
git worktree add /tmp/refs origin/refs-lookonly            # look-only; never commit a photograph
node tools/workshop/hero/capture.mjs kaya_toast            # all shots of one item -> out/hero/kaya_toast/*.png
node tools/workshop/hero/capture.mjs eggs --shots bowl --spp 16 --w 900 --h 675   # a quick look
node tools/workshop/hero/capture.mjs setting --shots order --mode rt --tag rt      # ONE real-time frame
python3 tools/workshop/hero/sbs.py eggs bowl               # render | photograph crop, for working
ZB_REFS=/tmp/refs python3 tools/workshop/hero/sheet.py eggs   # -> docs/food/shots/hero/eggs.jpg (under 600 kB)
npx vite --config tools/workshop/vite.config.ts            # by hand: /tools/workshop/hero/hero.html?item=eggs&shot=bowl&orbit=1
```

| File | What it is |
| --- | --- |
| `hero.ts`, `hero.html` | The page. `?item=&shot=&spp=&rig=&lod=&variant=&mode=rt&orbit=1` |
| `items.ts` | How each item is put on the table for the workshop, and the box its cameras frame |
| `shots.json` | Cameras: direction (`az`, `el`), `fill` (share of the frame's width), `fovH`, `lens` (aperture radius, mm), light `rig`, size, frames |
| `rigs.ts` | Light as what is really there: emitting rectangles plus a dome of surroundings. `photo` (softbox), `kopitiam` (fluorescent battens and the open shopfront), `window` |
| `refs.json`, `sheets/*.json` | Which photograph and crop goes beside which shot; the sheet's rows, numbers and 'still differs' list (numbers may quote `out/hero/<item>/stats.json` as `{item/shot/tris}`) |
| `capture.mjs`, `sbs.py`, `sheet.py` | Render, working side-by-side, review sheet |

No GPU is needed (Chromium draws with SwiftShader); a 64-frame review image at 1200 px takes one
to three minutes.

### The two renderers, and which one a sheet shows

* **Review renderer** (default). The image is the average of N frames. Each frame takes a new
  point on every emitter of the rig (a shadowed spot light), new directions on the dome
  (shadowed directional lights), a new point on the lens (depth of field) and a new sub-pixel
  offset; every third frame is lit from below instead (light bounced off the table, with the
  table and plates casting no shadow). Rough surfaces take their highlights from the sampled
  lights; mirror-like ones (`material.userData.mirror`) from the rig drawn into an environment
  map, so a tube reflects as a tube. Frames are summed in linear light and tone-mapped once with
  the game's curve. This is what photo mode can reach and it is the image to judge the object by.
* **`--mode rt`**: ONE frame through the game's own post chain (`RenderPipeline`, high tier): each
  emitter as a single softly shadowed light at its centre, the room without its lamps as the
  ambient environment (mirror-like surfaces still see the lamps), the table's bounce and the
  contact shade of `contact.ts`. This is what the player's real-time frame has to work with.
  Every setting sheet shows both, from the same camera, and says which is which. Inside a walk-in
  room the lamps are the room's own shader lights without shadow maps: the room frames on the
  setting sheet (`yakunHero`, and a frame from the running game) are the honest ones for that.

## 3. Building blocks (reuse these)

| Module | Gives |
| --- | --- |
| `crumbVolume.ts` | One 64x64x64 RGBA texture that tiles in 3D: three fields of bubbles (signed distance to the nearest bubble wall) and smooth noise. `poreDepth()` exists twice, in TypeScript and in GLSL, reading the same data, so pits pushed into a mesh are the pits the shader shades. `crumbN()` is general noise for any material; it turns the coordinate first so flat surfaces never show the repeat. **Every hero material uses this one texture for its noise.** |
| `heroMaterial.ts` | `patch(material, hooks)`: the only place a three.js shader is edited (colour, roughness, normal, a wrap term for soft translucent things, a final hook for wet transparent surfaces). Counts samplers; carries the switch the review renderer uses. |
| `shapes.ts` | `lathe` (turned ware with arc-length attributes), `softBox` (rounded, noise-pushed boxes), profile smoothing. Millimetres in, metres out. |
| `ceramics.ts` | `glazeMaterial`: body colour, under-glaze print, crazing, chips, drips, tide line, ring stain, bare foot ring, utensil scratches; melamine. Plate, cup, handle, saucer. |
| `cutlery.ts` | Stamped stainless teaspoon and its steel. |
| `kopi.ts`, `glass.ts` | Liquid surface with a meniscus and a depth attribute, bubbles, the coffee materials; pressed glass with transmission, condensation, ice. |
| `tableTop.ts` | Marble with rings, a wipe streak and scratches computed from position; receipt, tissue pack, sugar. |
| `steam.ts` | Sparse wisps. |
| `bread.ts` `raggedOutline`, `buildSlab` | A slice is a lattice over a slab that is then cut by hand: each side pulled in by its own wandering line (lean, torn corners, bites), squashed from above where the knife pressed, the toasted faces dented where they never touched the iron, the torn crumb of a side standing back between two stiff skins. `crustOn` leaves the crust on a side; `inner` and `soak` stain the crumb with kaya and butter. Use it for anything sliced or torn (bread, kueh, tofu, a flake of anything). |
| `contact.ts` | Contact shading for the real-time frame: the set drawn once from above into a small texture of heights; every hero material reads it for occlusion and a short soft shadow, and a decal lays the same shade on the host's table. Each set gets its own copies of the materials (`cloneHero`), same programs. |
| `roomHook.ts` | Hands the places of a walk-in room's tables (`interiors/room/tableHook.ts`) to the hero settings and lights them with the room's own lamps (`adoptWalkinLight`). |

### Principles that made the difference

* **Colour is computed from structure, not painted.** Toast: brown is a function of depth below
  the toasted face, so pits stay pale and ridges brown first. Egg: opacity is a function of the
  white's thickness. Soy: Beer-Lambert absorption, so thin is amber and thick is black. Kopi-o:
  absorption by depth, so the meniscus is caramel. If a colour has an outline, it is wrong.
* **Geometry at the pixel scale where the camera looks.** A cut face of bread is a 0.5 mm
  lattice displaced from the bubble field; hidden faces are coarse or absent.
* **One surface for layered liquids.** The egg is one mesh whose vertices carry the thickness of
  each layer; the shader composes them. Separate overlapping transparent meshes sort badly.
* **Wet means specular that survives transparency.** For blended liquids, add the highlight's
  luminance to alpha (`final` hook), or the gloss vanishes with the body.
* **Never sample noise along the texture's own axes on a flat surface.** It shows as a weave.
  Use `crumbN`.
* **Nothing sliced is a box.** A knife line wanders, a slice is squashed where it was held, a
  corner tears. Build the tidy lattice, then deform it with the functions the cut really applied,
  and let colour follow the deformation (the browned face is browned where it touched the iron).
* **A liquid in a wall is one traced surface.** The glass mug is a single opaque draw whose shader
  follows the view ray through glass, coffee, ice and out again (`glass.ts`). Screen-space
  transmission cannot show a thick base or pressed panels.
* **The real-time frame needs its own grounding.** Shadow maps from one point per lamp are not
  enough at 30 cm. Contact shade from the set's own height map, the table's bounce as a term in
  the material, and lamps that are not counted twice (once as lights, once in the environment
  map) bring one frame close to the averaged render.
* **Measure sizes from the photograph** against something of known size in it, and write the
  measurement in the file header.

## 4. A new dish, step by step

1. `src/game/food/hero/<dish>.ts`: `build<Dish>(opts): { group, tris, ... }`, standing on y = 0,
   with `lod` 0 and 1 from the same builder (coarser lattices, no scatter) and a far stand-in.
2. Register it in `tools/workshop/hero/items.ts`; add shots, the reference crop, a sheet file.
3. Notes for the Maxwell dishes:
   * **Chicken rice**: rice as instanced grains over a displaced mound (the top two layers only),
     each grain a capsule with a translucent wrap term; chicken slices as soft boxes with a skin
     layer (thickness attribute: skin, fat, meat), wet with a clear-coat; cucumber with a
     transmission-free translucent wrap; the soy-sesame pool is the egg bowl's liquid method.
   * **Char kway teow, noodles**: sweep ribbons along relaxed curves (a noodle is a tube that
     sags between supports), dark soy by absorption on a pale noodle, char spots from the toast's
     heat function, a clear-coat of oil; cockles and lap cheong as lathe and soft-box forms.
   * **Laksa, bak kut teh, soups**: the layered-liquid surface (broth depth attribute, oil islands
     as in the kopi, floating solids pushing the surface up), steam.
   * **Satay**: meat as soft boxes on a skewer with the toast's char function along grill bars;
     peanut sauce as the kaya material with coarse grains.
   * **Kopi and teh variants**: `kind` in `kopi.ts` (add teh, teh-c, kopi gao/po as base colour
     and absorption), cup or glass.
4. Budgets (below) and the checks, then push.

## 5. Costs of the kaya toast set

| Level | Used for | Triangles | Draw calls | Textures | GPU memory (vertex data + textures) |
| --- | --- | --- | --- | --- | --- |
| hero (0) | the one setting the camera has settled on, photo mode | 1,031,341 | 68 | crumb volume 64x64x64, floral print 1024x512, receipt 512x1024, tissue print 512x256: 7.3 MB with mips; plus the set's height map 512x512 half float, 2.7 MB | 42.3 MB + 10.0 MB = about 52 MB |
| near (1) | a table within 6 m | 134,140 | 38 | the same four (shared); height map 256x256, 0.7 MB | 5.1 MB + 0.7 MB a table, plus the shared 7.3 MB |
| far (2) | 6 to 30 m | 658 | 2 | none | 0.1 MB |

Measured in the workshop at pass 3 (`stats.json`, buffer sizes summed; counts include a 450 mm
marble top of about 1,500 triangles, which a host's own table replaces; on a host's table each set
adds one decal draw call). Of the hero level about 680,000 triangles are the toast, 190,000 the
eggs, shells and spoon, 100,000 a glass mug. Build time on the software-WebGL machine with other
jobs running: hero about 7 s, near about 2 s, far 0.09 s; on the main thread, so the hero build is
a visible pause. In the kaya-toast room with the switch on: 9 settings, 1,529,436 triangles and
218 draw calls with one at the hero level (about 500,000 triangles for the eight near ones, some of
them a drink or a packet of tissues alone). The near level was thinned at the end of pass 3
(coarser bread lattice, a 1,800-triangle teaspoon) but still keeps the hero shaders.

Per material at most 2 samplers of its own plus the height map, against the limit of 5. The hero
level is built only for one setting at a time and is disposed when the camera moves on, so against
the game's budgets (low 1.2 GB, medium 2.5 GB, high 4 GB) it is a one-off of about 52 MB; a room
of ten near sets is about 60 MB.

## 6. In the game

Off by default. With `?herofood=1` (or `localStorage 'zb.heroFood' = '1'`):

* `GameEngine` calls `registerHeroTables()` (`roomHook.ts`). From then on every place a walk-in
  room asks for through its table hook gets a hero setting instead of the room's stand-in: the
  whole set where one has arrived (`set`) or is being eaten (`eating`, mid-meal), a kopi or an iced
  kopi alone, a packet of tissues holding a seat. A place that has been eaten and left (`done`)
  has no hero version yet and keeps the room's own; so do the condiments.
* Levels follow the camera: far beyond 6 m, near inside it, and the full hero level for the one
  setting the camera has settled on (within 1.4 m, looked at, for half a second) or that a host
  names with `heroFood.focus(id)`. The hero build runs on the main thread (several seconds on a
  machine without a GPU): it is a visible pause.
* The settings are lit by the room's lamps and openings in the room's own shader
  (`adoptWalkinLight`), take the table's bounce (`HERO_SHARED.uTableBounce`) and shade the table
  through their decal. They cast no shadow-map shadows in a room (the room has no scene lights).

A host that is not a room places a setting itself:

```ts
import { heroFood } from '../game/food/hero';
const off = heroFood.place('stall:table3:seat1', tableTopMatrix, { drink: 'cup', kind: 'kopi', order: 'A27' });
heroFood.focus('stall:table3:seat1');   // while the ordering close-up or photo mode looks at it
off();                                   // when the host unloads
```

The setting's frame: y = 0 is the table top, the diner sits at +z looking towards -z; the layout
and footprints are `KAYA_SET_LAYOUT` and `KAYA_SET_FOOTPRINT` in `setting.ts` (the plate, bowl and
drink fit a place 0.4 m wide and 0.3 m deep). `parts`, `extras` and `midMeal` choose what is
built. To see the room with the settings without running the world:
`node tools/workshop/capture.mjs yakunHero --shots seat,tabletop`.

## 7. Checks before each push

```sh
npx tsc --noEmit -p . && npm run validate:lexicon && npm run test:quiz-gate && npm run build
```

Third-party assets must be CC0 or CC BY and logged in `CREDITS.md` and
`public/data/open/SOURCES.md`. The hero food uses none: every texture is made in code. No real
brand marks (the shop is Ya Kuan Kaya Toast).
