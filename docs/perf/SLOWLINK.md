# Slow links: byte budget and staged loading

Problem, measured on café Wi-Fi at about 200 KB/s (1.6 Mbps): about 17 s before the city starts building, people at about 106 s, cars at about 127 s (about 10 s on a fast local server).

Goal: on 1–2 Mbps the street is up and playable as early as the bytes allow, people and traffic come soon after, everything else streams in behind play, and nothing looks worse up close once it has streamed.

## 1. Audit: what was fetched before the title (main @ f277594)

Captured in headless Chromium (software GL, no Maps key, so no Google tiles) with CDP network events. This is every request made before the title gate opened (`getLoadState().ready`: world + people + cars + batching + tiles + GPU warm-up). "Sent" is what the server sent: the `.br` sibling when the build wrote one, else the file itself.

| Fetched | Raw KB | Sent KB | When | Needed before play? |
|---|---:|---:|---|---|
| `index.html`, entry JS (`index`, `three`, `react`, `tiles` modulepreload) + CSS | 3 209 | 955 | 0 s | yes |
| Web fonts (Google Fonts CSS + 44 woff2 slices: Noto Sans SC 500/700/900, Oswald, Plus Jakarta Sans) | n/a | ~2 390 | 0 s, **in parallel with the entry JS** | no (fallback fonts are fine for the first minute) |
| `/api/maps-config`, `/api/build` | <1 | <1 | 0 s | yes |
| Daytime HDRI `env_kloppenheim_03_1k.hdr` | 1 395 | 810 | 0.3 s | IBL: yes, but not at 1k |
| Sky photo `sky_kloppenheim_03_top.jpg` | 150 | 150 | 1.3 s | yes |
| Map data JSON (22 `data/open/*` layers + `chinatown_real.json`) | 1 252 | 253 | 1–12 s | yes |
| Draco decoder (`draco/*`) | 245 | 57 | 1.3 s | yes (car + Google tiles) |
| City textures, 66 files (PBR sets, foliage atlases, road damage) | 10 161 | 10 161 | 1–14 s | yes, but not at full size |
| Rocketbox avatars, 15 GLBs | 5 145 | 5 112 | 1.3 s | yes (the player's body is one of them) |
| Rocketbox clips `rb_m/rb_f_anims.glb` | 221 | 122 | 1.3 s | yes |
| `car.glb` (Draco, parked GLB cars only) | 1 642 | 1 642 | 1.3 s | no (all moving traffic is procedural, `sedan.ts`) |
| `car_lod.glb` | 329 | 275 | 1.3 s | no (far LOD of the parked cars) |
| Car paint bake worker chunk | 27 | 9 | ~16 s | yes |
| **Title total (own origin + fonts)** | | **~21 880** | | **at 200 KB/s: ~109 s, plus the Google tiles** |

After the title, in the first minute: Ready Player Me police rigs + 9 clips (2 641 KB sent), and nothing else of size. Photo mode (247 KB) and the BVH worker load on demand. No URL was fetched twice.

Google Photorealistic 3D Tiles come from `tile.googleapis.com`; they are not counted above. The title waited for at least 150 loaded tiles.

Server: `/assets/*` (content-hashed) were already `immutable`; models, textures and data had `max-age=3600, stale-while-revalidate`. `.br` / `.gz` siblings were served for compressible files. A GLB got a `.br` copy only when brotli saved over 10%, so Draco and most avatar GLBs went raw (they are already compressed). On Cloud Run the Google front end serves HTTP/2 to browsers whatever the container speaks.

Why "17 s to start building": the font slices (~2.4 MB) and the entry JS (~0.95 MB) share the link from the first byte, so the 0.95 MB script needs about 3.4 MB of transfer time.

## 2. What changed

### Network-aware mode (`src/game/netProfile.ts`)

Decided once, before any model or texture request:

1. `?slow` / `?fast` in the URL, or `localStorage.zbNet = 'slow' | 'fast'`;
2. `navigator.connection` (Chromium): Save-Data, effectiveType 2g/3g, or `downlink < 3` Mbps;
3. otherwise the measured throughput of the largest entry script (Resource Timing, any browser): slow under 400 KB/s. The verdict is remembered (`zbNetLast`) for visits where the scripts come from the cache.

`window.__zbNet` shows `{ slow, why, idle(), loPending() }`. On a fast link nothing below changes, except the smaller `car.glb`, the lazy panels chunk, the tiles preconnect and immutable caching.

In slow mode:

| Item | Fast link (unchanged) | Slow link |
|---|---|---|
| City textures (57 of the 66, 1024 px and up) | originals | half-size copies (`public/textures/lo`, 2.4 MB instead of 9.7 MB), drawn up to full size on a canvas as they arrive so the GPU texture keeps its size and mips; the originals replace them in the same `Source` at net idle (`upgradeLoTextures`) |
| Daytime HDRI | 1k (810 KB) | 512 × 256 (213 KB), clamped like the runtime clamps it (mean radiance within 0.1%); the 1k one rebuilds the environment map at net idle |
| Rocketbox avatars | full | same geometry, textures at half size (`models/rb/lo`, 1.97 MB sent instead of 5.1 MB); at net idle the full-size textures alone (`models/rb/tex`, no geometry) are swapped into the same `Texture` objects, which every clone and recoloured material shares |
| Moving traffic | spawned after `car.glb` downloads | spawned as soon as the city is built (it is procedural): the "cars" mark no longer waits for any download |
| `car.glb`, `car_lod.glb` | with the people | after the people (parked cars only) |
| Police rigs + clips (2.6 MB) | when the title is up | at net idle |
| Web fonts (~2.4 MB) | at once | when the title's street is ready (`index.html` holds the stylesheet's media switch) |
| Play panels chunk | at once | when the title's street is ready |
| Google tiles | 6 concurrent downloads until the people and cars are in, then 25 | 4, then 25 once the people are in; screen-space error x1.6 and the tile gate at 90 tiles until net idle, then the tier's own error target |

**Net idle** = world, people, cars, tiles and warm-up all in (`GameEngine.maybeNetIdle`), or 90 s at the latest. From then on the upgrades stream in order: 1k HDRI, the city textures two files at a time in the order the city asked for them (start street first), then the avatars' textures one avatar at a time.

The title still waits for the people on a slow link: the player's body is one of the Rocketbox avatars and they come as one set. A player-first split is the next step (below).

### Smaller files

| File | Before | After | How |
|---|---:|---:|---|
| `car.glb` | 1 642 KB | 1 129 KB (1 064 sent) | Draco re-encoded at the slowest / smallest encoder setting, quantization 14 / 10 / 12 bits (position / normal / UV). Checked against the original: 51 meshes, bounding boxes identical to 0.01 mm, mean normal deviation 0.009°, UVs within 0.005 on tiled maps |
| `car_lod.glb` | 329 KB | 313 KB | same |
| Entry JS | 947 KB sent | 912 KB sent | learn layer, missions, food orders, phone, badges and the content only they use moved to `panels-*.js` (148 KB raw, 42 KB sent), not modulepreloaded |
| `.gz` copies of binary files | written | not written | every browser with WebGL 2 over HTTPS sends `br`; keeps the image smaller |

Tried and rejected (the checks caught them):

- Meshopt `high` re-encoding of the Rocketbox avatars (about 20% smaller after brotli): glTF-Transform re-quantizes the skinned positions against this rig's `rb_scale` node and `tools/perf/check-glb.mjs` measured the walk-posed surface 0.2–1 m off. The avatars keep their gltfpack encoding.
- KTX2 / Basis for the PBR textures: these are high-frequency photo textures; UASTC is larger than the JPEG/WebP files and ETC1S loses visible detail up close. Not used.
- AVIF 4:4:4 for normal maps: about 40% smaller than JPEG at the same PSNR, but needs a support probe before the first texture request. Candidate for later.
- Converting `car.glb` to meshopt: 1 302 KB after brotli vs 1 064 KB for the re-encoded Draco.

### HTTP

- **Immutable caching with content hashes.** The build hashes every file under `models/`, `textures/` and `draco/` (`vite.config.ts` `assetVersions`), bakes the map into the bundle and writes `dist/asset-versions.json`. The three.js loading manager (`textureUrls.ts`) appends `?v=<hash>`, and the server sends `Cache-Control: public, max-age=31536000, immutable` when `v` matches the file on disk (anything else keeps the old revalidating policy). A changed file gets a new URL, so nothing stale is served. Map data JSON (fetched with `fetch()`, 253 KB) keeps `max-age=3600, stale-while-revalidate`.
- **Brotli for GLB / HDR / WASM**: `.br` is written when it saves at least 5% (was 10%), served with the right `Content-Type` and `Content-Encoding: br`.
- **Preconnect** to `https://tile.googleapis.com` (with `crossorigin`, as the tiles are CORS fetches) in `index.html`.
- **HTTP/2 / HTTP/3**: Cloud Run's Google front end terminates TLS and speaks HTTP/2 to browsers already; the container can stay HTTP/1.1 (end-to-end h2c only matters for streaming). For HTTP/3 (QUIC), put a global external Application Load Balancer in front with QUIC negotiation enabled; check the `alt-svc` response header on the live domain.
- **No duplicate downloads**: the slow-link texture loader requests each half-size file once however many materials ask for it, and the upgrade loads each original once for every texture that shows it. The capture shows no URL fetched twice.

## 3. Budget: before and after

From `node tools/perf/byte-budget.mjs` (bytes sent, brotli where served; Google tiles not counted). "Before" is main @ f277594 (`docs/perf/byte-budget.baseline.json`); there was no slow mode, so every connection got the fast plan.

| Phase | Before | After, slow link | After, fast link |
|---|---:|---:|---|
| Title (what the title waits for, incl. fonts on a fast link) | 21 880 KB | **6 537 KB** (−70%) | 20 845 KB |
| After the title (first minute; slow: upgrades, parked cars, fonts, police rigs) | 2 641 KB | 20 677 KB | 2 683 KB |
| Whole session | 24 612 KB | 27 306 KB | |
| Entry JS | 947 KB | 912 KB | 912 KB |

Title on a slow link, by item (KB sent): entry JS + CSS 921, HDRI 213, sky 150, map data 253, Draco 57, city textures 2 838, Rocketbox clips 122, avatars 1 974, bake worker 9.

### Expected times at 1.6 Mbps (200 KB/s), 150 ms RTT

Bandwidth-bound estimate (own-origin bytes ÷ 200 KB/s; CPU time for the city build is about 10 s on a laptop and overlaps the downloads):

| Moment | Before | After (slow mode) |
|---|---:|---:|
| City starts building (entry JS in) | ~17 s (measured) | ~5 s (fonts no longer share the link) |
| Title ready, street walkable | ~110 s + tiles | ~33 s + the tiles' share of the link |
| People | ~106 s (measured) | with the title (~33 s) |
| Moving traffic | ~127 s (measured) | with the title (procedural, no download) |
| Parked GLB cars | with the cars | ~6 s after the people |
| Full-size textures, HDRI, avatar textures | n/a | net idle + ~70 s (13.7 MB streaming behind play) |

The tiles are fetched from Google and share the link; with the coarser start (error x1.6, gate at 90 tiles) they are expected to add 10–20 s. **Measure on a GPU machine** with `tests/slowlink_check.mjs` (below).

### To reach 10–15 s to a walkable street

What is still on the slow-link title path, and what would take it off:

1. **Rocketbox crowd, 2.1 MB (~10 s).** The player's body is one of the 15 avatars, and the engine builds the player only after the whole set (and the city) is in. Loading the player's avatar and clips first (~240 KB) and spawning the crowd after the title needs `loadRocketbox` to return a player-first handle and `loadHumanAndVehicleAssets` to build the player before the strollers. That restructures the people section of `GameEngine.ts`, which other branches are editing; left for a coordinated change.
2. **City textures, 2.8 MB (~14 s).** They do not gate the title but share the link. Quarter-size copies for the first minute would make this ~0.8 MB, at the cost of a visibly soft street until the upgrade.
3. **Entry JS, 0.9 MB (~4.5 s).** `shopfrontData.ts` (300 KB raw) and `civicLandmarks.ts` are world data compiled into the bundle; moving them to JSON fetched alongside the map data would let them compress better and parse off the critical path.

## 4. Tools

- `tools/slowlink-assets.mjs`: regenerates every derived file above (car re-encode, `rb/lo`, `rb/tex`, `textures/lo`, the 512 HDRI and `src/game/textureLo.ts`). Build-time only; install its tools with `npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer draco3dgltf sharp`. The texture list is `tools/perf/title-textures.json` (from the request capture).
- `tools/perf/byte-budget.mjs`: builds (or `--no-build`, or `--dist <dir>`) and prints title / after-title / total bytes for both modes against the baseline. `--list` shows the largest files per phase, `--max-title-kb N` fails CI over budget, `--json out.json` writes the numbers, `--write-baseline` records a new "before", `--check-glb` runs the GLB check too. No browser needed.
- `tools/perf/check-glb.mjs [dir]`: loads every GLB with three's GLTFLoader in node (meshopt via three's decoder, Draco via the decoder shipped in `draco/`), and checks skins, the five Rocketbox clips, that every animated bone exists in the avatars, that each `lo` avatar's walk-posed skinned surface sits on the full one (within 1 cm; currently 0.0 mm), that `rb/tex` has the same materials, and that `car.glb` keeps its wheels and UVs.
- `tests/slowlink_check.mjs`: for a GPU machine. Chrome through puppeteer-core with CDP throttling (1.6 Mbps, 150 ms RTT, `--mute-audio`, cold cache), `SLOWLINK_URL` from the environment. Records time to the title's first frame, to "ready", to the first walkable frame after Start, to people and to traffic, net idle and the end of the texture upgrades, with bytes received at each.

## 5. Shared files touched

Every edit is marked `SLOWLINK` in the code.

| File | Edit |
|---|---|
| `src/game/GameEngine.ts` | imports (`netProfile`, `upgradeLoTextures`, `DAY_HDRI_URL/LO_URL`); `applyQuality` and `initGoogleTiles` multiply the tile error target by `tileErrorScale`; tile download cap 4 instead of 6 on slow links; the tile gate's 150 became `tileGateMin` (90 on slow links); `loadDaytimeHdriSky` passes the 512 HDRI on slow links; in `loadHumanAndVehicleAssets` the Rocketbox load passes `slowLink`, the car downloads wait for the people on slow links, the tile cap lifts when the people are in on slow links, the police rigs wait for net idle (`whenNetIdle`), `rbUpgrade` is kept; the vehicle section spawns traffic before awaiting `car.glb` on slow links; the traffic `forEach` + `spawnBuses()` moved unchanged into a new `spawnTraffic(buildGlb)` method; new `tileErrorScale`, `tileGateMin`, `rbUpgrade`, `maybeNetIdle()`, `netIdleStarted`; `markLoaded` calls `maybeNetIdle()` |
| `src/game/peopleLook.ts` | `loadRocketbox(loadGltf, lo = false)` loads `rb/lo/` when `lo`, and returns `upgrade()` |
| `src/game/renderPipeline.ts` | `DAY_HDRI_LO_URL`; `loadDaySky(onReady, onError, hdrUrl = DAY_HDRI_URL, withSky = true)` |
| `src/game/textureUrls.ts` | `?v=<hash>` in the URL modifier; slow-link half-size texture loading and `upgradeLoTextures()` |
| `src/App.tsx` | five import lines now come from `./components/lazyPanels` (same names and props) |
| `index.html` | tiles preconnect; slow-link font hold |
| `vite.config.ts` | asset hashes (`define __ZB_ASSET_VER__`, `asset-versions.json`); `.br` kept at ≥5% saving; no `.gz` for binary files |
| `server/index.ts` | immutable `Cache-Control` for a matching `?v=`; `.bin` type |

New files: `src/game/netProfile.ts`, `src/game/textureLo.ts` (generated), `src/components/lazyPanels.tsx`, `src/components/panels.ts`, `tools/slowlink-assets.mjs`, `tools/perf/*`, `tests/slowlink_check.mjs`, `public/models/rb/lo`, `public/models/rb/tex`, `public/textures/lo`.
