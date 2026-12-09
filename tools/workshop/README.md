# Asset workshop

Builds ONE street object with the game's own builder code and materials and photographs it from
fixed cameras, so an object can be judged beside reference photos without running the world.
The scene is a neutral concrete ground under the game's sky, sun, tone curve and post chain
(`RenderPipeline` at the high tier, the same light constants as `GameEngine.ts`).

No GPU is needed: Chromium draws with SwiftShader, about 5 s per frame at 1600x1000.

```sh
npm ci
node tools/workshop/bake.mjs detail heritageLamp      # textures -> public/textures/objects/
node tools/workshop/capture.mjs heritageLamp --variant both --lods 0,1,2
python3 tools/workshop/sheet.py heritageLamp          # -> docs/objects/shots/heritageLamp.jpg
npx vite --config tools/workshop/vite.config.ts       # look around by hand:
#   http://127.0.0.1:5199/tools/workshop/viewer.html?obj=heritageLamp&orbit=1
```

| File | What it does |
| --- | --- |
| `viewer.html`, `viewer.ts` | The page. `?obj=<id>&variant=after\|before&lod=0\|1\|2&shot=<name>`; `&orbit=1` mouse orbit, `&clay=1` plain grey (modelling only), `&night=1`, `&hud=0`. Sets `window.__ready` and `window.__stats` (triangles, textures, samplers per material) |
| `objects.json` | Per object: title, cameras (`context` 5 m, `threeq` 2 m, `close` 0.5 m, `rake` with a low sun, plus extras), reference links, what still falls short. Also the base git ref for "before" |
| `registry.ts` | How to build each object (`after` from `src/game/objects/`, `before` from the base ref) |
| `capture.mjs <obj>` | Starts its own Vite server and headless Chromium, writes `out/workshop/<obj>/<variant>-lod<N>-<shot>.png` and `stats.json`. `--variant after\|before\|both`, `--shots a,b`, `--lods 0,1,2`, `--clay`, `--night`, `--tag x`. Fails on a shader compile error. `WS_GPU=1` uses the real GPU, `ZB_CHROME` picks the browser |
| `base.mjs` | Extracts `src/` at the base ref into `out/workshop/base/` and re-exports the old private builders named in `objects.json` |
| `sheet.py <obj>` | The review sheet: before, after at three distances, raking light, details, LOD 1 and 2, numbers, references, shortfalls. JPEG under 600 kB (needs Pillow) |
| `signScene.ts`, `entries/sign*.ts` | The shop-sign types of `src/game/signs` on a piece of shophouse front, each against the flat board the game drew before; sheets go to `docs/signs/shots/` with `tools/signs/sheet.sh <id>` (see `docs/signs/REFS.md`) |
| `bake.mjs <set>...`, `bake.html`, `bake/` | The texture baker (below) |

Browser: `playwright` or `playwright-core` if installed, else `puppeteer-core` with `ZB_CHROME`.

## How an object is made

1. **Geometry** in `src/game/objects/<object>.ts`, with the kit in `objects/kit.ts`: `lathe` (turned
   parts from a profile, sharp or smooth, round or faceted, with fluting), `sweepYZ` (bars and tubes
   along a path), `rbox` (boxes with rounded edges), `hexBolt`, `grid`, `quad`. Every piece gets
   `uv` (a rectangle of the object's atlas, listed in the object file) and `duv` (metres, for the
   micro-detail tile). The builder takes a quality level and returns three `ObjectLod`s that share
   one texture set. State the triangle counts in the file header.
2. **Surfaces** in `tools/workshop/bake/recipes/<object>.ts`. `surfaceData()` rasterises the LOD 0
   geometry into its atlas: position, normal, metres per texel, ray-cast occlusion (ground
   included), distance to convex edges and concave creases, curvature. Finishes in
   `bake/finishes.ts` (`paintedMetal`, `bareMetal`, `stamp` for labels) paint colour, height,
   roughness and metalness from those in world space; `compose()` writes `<set>_a.webp` (albedo),
   `_n.webp` (normal) and `_o.webp` (occlusion, roughness, metalness). `recipes/detail.ts` makes the
   shared 256 px micro-detail tiles (`castpaint`, `galv`, `powder`, `plastic`, `concrete`).
   Register the recipe in `bake/run.ts`.
3. **Materials** from `objects/materials.ts`: `objectMaterial({ set, finish, level })`. Samplers per
   material: 4 close-up (albedo, normal, ORM, detail), 3 mid, 1 far.
4. **In the game**: `objects/lod.ts` `addInstancedLods()` places instances (LOD 2 in one
   InstancedMesh per part, LOD 0 and 1 per ground cell); `updateObjectLods()` runs each frame.
5. Add the object as two files, `objects/<id>.json` (title, shots, refs, refCrops, sheetExtra,
   numbers, fallsShort; `"noBefore": true` if there is no earlier model to show) and
   `entries/<id>.ts` (`export default async function build(o: BuildOpts)`); a recipe is any file in
   `bake/recipes/` (the first three objects are still in `objects.json` and `registry.ts`). Capture, build the sheet, compare with the
   references in `docs/objects/REFS.md`, list what differs, repeat.

Extra sheet rows: `sheetTop` in the object's JSON puts rows first (captures or any file in the
object's output folder, with captions that may quote `stats.json`, e.g. `{after-lod0.plate.corner}`);
an entry can add its own numbers to `stats.json` through `group.userData.stats`. A "before" from
another commit (as for `streetSign`): check that commit out as a worktree, copy the object's JSON
into it, capture there with `ZB_OUT=<dir> ... --variant after --lods 0`, and copy the PNGs into
`out/workshop/<object>/` as `before-lod0-<shot>.png`. `fontStrip.py` draws the typeface comparison
for the street-name sign and `fontProof.mjs` photographs its font-load guard (both write into
`out/workshop/streetSign/`).

An object's json may also name `baseRef` (the git ref its "before" is built from, extracted to
`out/workshop/base-<ref>/`) and `sheetRows` (its own sheet layout: `[[label, [[capture, caption], ...]], ...]`).

Further keys of an object's JSON: `checked` (a list printed on the sheet as "Checked against the
photographs": which file, what was measured, what was built) and `sheetMore` (rows after the
standard ones, same form as `sheetTop`), `sheetWidth`, `topOnly`, and `parts` with
`sheet.py <object> --part <name>` for a second sheet (`<object>_<name>.jpg`). Two more detail
tiles, `detail_cloth` and `detail_fur` (recipe `kioskDetail`). `capture.mjs --night --tag night` lights the scene as
the game's night; night rows are `sheetTop` or `sheetMore` items naming those tagged captures.
`signalPole`, `heritageLamp` and `stdLamp` now have their own `objects/<id>.json` and
`entries/<id>.ts`, which override the old blocks of the same name in `objects.json` and
`registry.ts`. Some entries read the shot name to choose a state (signal aspect, festive fixings
off). `street_set` places every object on 30 m of street, each built by its own entry; an
entry's private scenery is marked `userData.scenery` and left out there.

An object's json may also name `baseRef` (the git ref its "before" is built from, extracted to
`out/workshop/base-<ref>/`) and `sheetRows` (its own sheet layout: `[[label, [[capture, caption], ...]], ...]`).

Reference photos are looked at only. Nothing from them goes into the repo: `objects.json` holds
crop boxes (`refCrops`), and `ZB_REFS=<refs checkout> python3 tools/workshop/sheet.py <object>`
pastes the crops beside the render in `out/workshop/<object>/sheet-with-refs.jpg`, which is not
committed.

`kioskRow` places the six kiosk variants, the shut one, dressing kits and fascias at the street's
4.5 m pitch (`entries/kioskRow.ts`). `gamesheet.py <spec.json> <out.jpg>` builds a sheet from game
frames (`tools/audit/capture.mjs`, which takes `ZB_QUERY`, `ZB_W` / `ZB_H` and per-view `dump`) beside
look-only crops of the photographs (`ZB_REFS`), both sides under 2000 px.

The Maxwell hall has three sheets: `maxwellFloor` and `maxwellAisle` build the whole hall
(`entries/maxwellHall.ts`; lod 0 = close-up dressing round the shot's camera, 1 = the same as seen
from 12 m, 2 = far stand-in only), `maxwellStall` builds one bay alone
(`src/game/hawker/stallWorkshop.ts`; `&bay=<trade|closed|index>` or a shot named `<shot>_<trade>`).
