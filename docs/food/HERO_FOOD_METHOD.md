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
* **`--mode rt`**: ONE frame through the game's own post chain (`RenderPipeline`, high tier), each
  emitter as a single shadowed light, the rest as an environment map. This is what the player's
  real-time frame has to work with. Every setting sheet shows both and says which is which.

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
| hero (0) | the one order in the ordering close-up, photo mode | 1,023,854 | 52 | crumb volume 64x64x64, floral print 1024x512, receipt 512x1024, tissue print 512x256: 7.3 MB with mips | 32.6 MB + 7.3 MB = about 40 MB |
| near (1) | a table at 2 m | 226,432 | 41 | the same four (shared) | 7.3 MB + the shared 7.3 MB |
| far (2) | across the room | 658 | 2 | none | 0.1 MB |

Measured in the workshop (`stats.json`, buffer sizes summed; counts include a 450 mm marble top
of about 1,500 triangles, which a host's own table replaces). Build time on the software-WebGL
machine: hero about 3.4 s, near 1.5 s, far 0.06 s; on the main thread, so the hero build is a
visible pause and should be started when the order is placed, not when the camera arrives.

Per material at most 2 samplers of its own (the crumb volume, plus a print or a canvas), against
the limit of 5. The hero level is built only for the setting that has focus (`heroFood.focus`)
and is disposed when focus moves, so against the game's budgets (low 1.2 GB, medium 2.5 GB, high
4 GB) it is a one-off of about 40 MB; the near level (7.3 MB a table, textures shared) is what a room of tables pays.

## 6. In the game

Off by default. `src/game/food/hero/index.ts` documents the switch (`?herofood=1`) and the hook:

```ts
import { heroFood } from '../game/food/hero';
const off = heroFood.place('yakun:table3:seat1', tableTopMatrix, { drink: 'cup', kind: 'kopi', order: 'A27' });
heroFood.focus('yakun:table3:seat1');   // while the ordering close-up or photo mode looks at it
off();                                   // when the room unloads
```

The setting's frame: y = 0 is the table top, the diner sits at +z looking towards -z; the layout
and footprints are `KAYA_SET_LAYOUT` and `KAYA_SET_FOOTPRINT` in `setting.ts`. It brings no table
unless asked. `GameEngine` attaches the manager and updates it each frame; nothing is downloaded
or built until a host places a setting with the switch on.

## 7. Checks before each push

```sh
npx tsc --noEmit -p . && npm run validate:lexicon && npm run test:quiz-gate && npm run build
```

Third-party assets must be CC0 or CC BY and logged in `CREDITS.md` and
`public/data/open/SOURCES.md`. The hero food uses none: every texture is made in code. No real
brand marks (the shop is Ya Kuan Kaya Toast).
