# Textures

How textures get to the GPU, and what to do when you add one. Budgets are in
[BUDGETS.md](BUDGETS.md); the numbers for the current files are in
[TEXTURES_REPORT.md](TEXTURES_REPORT.md) (generated).

## The short version

- Put the source image (JPG, PNG or WebP) in `public/textures` or inside a GLB in `public/models`,
  as before, and load it with `loadTexture(url)` from `src/game/ktx.ts`
  (not `new THREE.TextureLoader()`).
- Run `npm run build`. It converts new or changed textures to KTX2 first (`npm run textures` does
  only that step). Commit the source image and the updated `src/game/ktxManifest.ts`,
  `tools/textures/index.json` and `docs/perf/TEXTURES_REPORT.md`. The `.ktx2` files in `public/ktx`
  are not in git: every build regenerates what is missing.
- If the texture needs a mode other than the default, add a rule to `tools/textures/rules.mjs`.
- Check your system's row in the report against its allowance below.

A texture with no KTX2 copy still works: the game loads the original and logs
`[ktx] no KTX2 copy of ...`. `npm run textures:check` exits 1 if anything is missing or stale.

## The prebuilt pack

Encoding everything from nothing takes about 33 CPU-minutes (6 to 7 minutes on six cores), too long
for a deploy build. So the generated files (`public/ktx` and `public/baked`) also live as one tar in
a private Cloud Storage bucket:

- `ZB_TEXPACK_BUCKET=<bucket name>` turns it on. Without it nothing is fetched or sent and the build
  encodes whatever is missing.
- A build that is missing files downloads `texpack-<key>.tar` (the key is a hash of the file names
  the build wants), or failing that `texpack-latest.tar`, unpacks it and encodes only what is still
  missing. With the pack a cold build's texture step takes about 15 seconds.
- `npm run textures:pack` uploads the pack for the current tree (after `npm run build`, and after
  the bake if canvases changed). Do this before deploying a change to textures or baked atlases.
- Access: locally your logged-in `gcloud` account; in Cloud Build the build's service account
  (it needs `roles/storage.objectViewer` on the bucket), passed to the Dockerfile as the build
  argument `ZB_TEXPACK_BUCKET`. Baked atlases cannot be made in the deploy build at all: if the pack
  is not there, the game paints those canvases itself, as it did before.

## Deploying

1. Before the deploy, on the machine that built the tree: `npm run build`, the bake if anything
   painted on canvases changed, `npm run build` again, then
   `ZB_TEXPACK_BUCKET=<bucket> npm run textures:pack`.
2. Once per project: grant the service account the Cloud Build runs as
   `roles/storage.objectViewer` on the bucket (the bucket only). Which account that is:
   `gcloud builds describe <a recent build id> --format='value(serviceAccount)'`.
3. Deploy with the bucket name as a Docker build argument, for example
   `gcloud builds submit` with `--build-arg ZB_TEXPACK_BUCKET=<bucket>` in the docker step of a
   `cloudbuild.yaml` (`gcloud run deploy --source` has no way to pass one). The build reads its
   token from the metadata server, which needs Cloud Build's default `cloudbuild` network.
4. Check the build log for `textures: unpacked texpack-<key>.tar`. If the pack could not be
   fetched the build still succeeds: it encodes the file textures itself (about half an hour on a
   small builder) and logs `baked atlas ... is missing its files`, in which case the game paints
   those canvases at run time and uses more memory.

Keep the project id and bucket name out of the repo: they come from the environment.

## What happens

`tools/textures/build.mjs` reads every image under `public/textures` and `public/models/rbhd`, and
every image inside the GLBs under `public/models`, and writes Basis Universal KTX2 files to
`public/ktx/<path>.<width>.<hash>.ktx2`. The hash covers the source bytes, the size and the encoder
settings, so the folder is its own cache: an unchanged texture is never encoded twice. Files no rule
asks for any more are deleted.

The encoder is Basis Universal 1.60 compiled to WebAssembly, vendored in `tools/textures/vendor`
(Apache-2.0). `sharp` decodes and resizes; it is a dependency of `tools/textures` only and is
installed on first use.

At run time `src/game/ktx.ts` loads the file for the current quality tier with three's KTX2Loader
(transcoder served from `public/basis`, copied from three r172: copy it again when three is
upgraded). The texture stays compressed on the GPU:

| File mode | Apple GPUs, phones (ASTC and ETC2) | Desktop GPUs (BC7 only) | Neither |
|---|---|---|---|
| UASTC | ASTC 4x4, 8 bits a pixel | BC7, 8 | the original image, RGBA8, 32 |
| ETC1S, no alpha | ETC2 RGB, 4 | BC7, 8 | as above |
| ETC1S with alpha | ETC2 RGBA, 8 | BC7, 8 | as above |

A full mip chain comes from the file and adds a third. `window.__zbKtx` shows what the GPU supports
and what has been loaded. `?ktx=0` turns the whole thing off for comparisons.

On medium and high each texture first loads its smallest copy (the low tier's file), so the game is
playable after a fraction of the download; the tier's own size follows in the background, two files
at a time, once the game is up (`?ktxpreview=0` loads the full size straight away). Once every
texture using a file is on the GPU, the page's compressed copy is dropped; if it is needed again
(a clone with different wrapping, a disposed texture reused) it is fetched again from the browser
cache.

## Modes (`tools/textures/rules.mjs`)

The first rule whose `test` matches the texture's URL wins. For an image inside a GLB the URL is
`/models/x.glb#<image index>` and `slot` says how the model uses it.

| Kind of map | Mode | Why |
|---|---|---|
| Normal maps | UASTC, RDO 2, linear, mips renormalised | ETC1S turns fine normals into blocks |
| Faces (close-up head colour), hair cards, leaf atlases, sky | UASTC, sRGB | skin gradients, alpha edges and smooth sky band in ETC1S |
| Tiling colour maps (stone, plaster, timber, grass), clothes | ETC1S quality 255, sRGB | about the size of the JPG it replaces |
| Roughness and other masks | ETC1S quality 200, linear | low frequency |
| Anything no rule names | UASTC, RDO 1, sRGB | safe default: keeps text and edges |

Options: `kind` (`color` = sRGB, `normal`, `data` = linear), `mode`, `rdo` (UASTC: higher is
smaller and lossier), `quality` (ETC1S, 1 to 255), `wrap` (the texture tiles), `flipY: false` for
images used in glTF orientation, `mips: false`, `scale` per tier and `floor`.

UASTC files are three to five times the size of the JPG they replace; ETC1S files are about the
same. Use UASTC only where a 100% crop shows ETC1S is not clean.

## Sizes per tier

| Tier | File textures | Canvas textures |
|---|---|---|
| high | full size | full size |
| medium | full size (medium must look like high) | full size |
| low | half width and height, not below the rule's `floor` (256 px for most, 512 for leaf atlases and people's close-up maps, 1024 for the sky) | big static atlases at half size (`halveStaticTexturesForLowTier`) |

The tier is fixed when the page loads: a texture loaded at one tier's size keeps it if auto mode
changes tier later.

## Canvas textures

Textures painted on a canvas at run time cannot be KTX2 files as they stand. Rules:

- Size the canvas to what is seen on screen, and share one atlas rather than one canvas per object.
- Release the canvas after upload (`releaseAfterUpload`, or leave it to the engine's sweep of static
  city textures).
- A large static atlas can be **baked**: create it with `atlasCanvas(name, w, h)` and turn it into a
  texture with `atlasTexture(canvas)` (both in `ktx.ts`). `npm run textures:bake` then runs the
  built game once in headless Chrome, saves each named canvas and encodes it to
  `public/baked/<name>.<width>.<hash>.ktx2`, listed in `tools/textures/baked.json`. When a bake
  exists for the running build, `atlasCanvas` hands out a 1 x 1 canvas (the drawing code runs, so
  UV layout stays where it is, but nothing is rasterised) and `atlasTexture` returns the KTX2
  texture.
- A bake belongs to one exact state of `src/` (a hash of the tree, `tools/textures/bakekey.mjs`).
  After any change to code or data the game paints its own canvases again until the bake is re-run:
  a stale bake costs memory but can never show an old picture. Order on merge:
  `npm run build && npm run textures:bake && npm run build && npm run textures:pack`.
- Do not bake a canvas whose layout depends on `measureText` (the bake is painted with the baking
  machine's fonts, the layout would be computed with the player's), one that is read back with
  `getImageData`, repainted, or drawn into another canvas.
- Every other painted-once canvas is baked **by content**, with nothing to name (`canvasBake.ts`).
  From the first module on, each 2D canvas keeps a hash of what is drawn on it (every call, argument
  and style, the size, the hash of any canvas drawn into it, the URL of any image). When the engine
  releases a static canvas after upload, the hash goes with the released source; if the bake has
  `/baked/h<hash>-<w>x<h>-<f|n><c|d>.png`, the engine's sweep turns that texture into a compressed
  texture of the file in place (same object, same sampling; `ktx.swapToBaked`). The same bake run
  captures them on the high and low tiers (`BAKE_TIERS`) and walks the camera past the walk-in rooms
  so those built on demand are seen. These entries are valid for any source tree (`b: "content"`): a
  canvas whose drawing changes gets a new hash and is painted live until the next bake, never shown
  stale. A canvas drawn from an ImageBitmap, a video or an untracked canvas gets no hash and stays a
  canvas. Another engine that lays text out differently also gets a different hash for that canvas,
  so it keeps its own; `?canvasbake=0` turns the recorder off.
- Bake on a Mac: the atlases are painted with the fonts the game's look was designed with (PingFang,
  Songti, Kaiti). The bake cannot run in the deploy build: its files travel in the prebuilt pack (above),
  and `tools/textures/baked.json` is committed.

## Checking your numbers

- `docs/perf/TEXTURES_REPORT.md`: per group, download size and GPU size before and after, per tier.
- In the game: `window.__zbKtx.stats`, and `memprof.mjs` (see BUDGETS.md) for textures by owner. A
  compressed texture's GPU size is on `texture.source.data.zbGpuBytes`.

Per-system texture allowances (GPU memory, from BUDGETS.md; with KTX2 the same allowance holds about
four times the texels):

| System | Medium | Low | High |
|---|---|---|---|
| Facades and shophouses (incl. awnings, signs) | 300 MB | half | 1.5x |
| Landmarks (temples, civic, sculpted) | 220 MB | half | 1.5x |
| People (all bodies) | 200 MB | 100 MB | 1.5x |
| Interiors (only while inside or at the door) | 120 MB | 60 MB | 1.5x |
| Props, vehicles and greenery | 150 MB | half | 1.5x |
| Paving and ground | 60 MB | 30 MB | 1.5x |
