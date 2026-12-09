# Street trees built in Blender

How every street tree species in the window is built: grown and meshed by code in Blender
(headless, no hand modelling), lit by path tracing in Cycles, exported as glTF levels and
octahedral impostors, and drawn by the game. Owner decision (2026-12-09): "No capture; code-built,
but far more ambitious." Nothing here comes from photogrammetry or a scan of the real place.

Code: `tools/blender/trees/` (generator), `src/game/trees/baked/` (game). Output:
`public/models/trees/<species>/`. Switch: `?herotrees=1` (the earlier procedural hero trees are
still there as `?herotrees=proc`; default off: the survey-tree batches).

## 1. Toolchain

| Tool | Version | Where from | Licence |
|---|---|---|---|
| Blender, as the Python module `bpy` | 4.2.0 | PyPI `bpy==4.2.0`, the Blender Foundation's official build of Blender as a module (Linux x86-64, Python 3.11). The official tarball from download.blender.org was not reachable from the build machine; the module is the same Blender (Cycles, glTF exporter) without the UI | GPL-3.0; what it outputs is ours |
| numpy, scipy, Pillow | PyPI | in the same venv | BSD / HPND |
| ktx2-encoder (Basis Universal encoder, wasm) + sharp | npm 0.6.0 | KTX2 encoding | MIT / Apache-2.0 |
| @gltf-transform/cli | npm 4.5.1 | meshopt compression | MIT |

```sh
python3.11 -m venv /opt/bl/venv && /opt/bl/venv/bin/pip install bpy==4.2.0 scipy pillow
mkdir -p /opt/ktx && cd /opt/ktx && npm init -y && npm i ktx2-encoder@0.6.0 sharp @gltf-transform/cli@4.5.1
tools/blender/trees/run_all.sh                 # every species (BLENDER_PY, KTX_DIR, OUT, SAMPLES, IMP)
tools/blender/trees/run_all.sh angsana         # one species
python3 tools/blender/trees/coverage.py        # basal-area share drawn
```

No GPU is needed: Cycles runs on the CPU (4 cores: ~3-6 min per variant, bake and impostor).
Commit the scripts and the compressed exports; never a `.blend`.

## 2. Species (`species.py`)

One data block per species: height and girth of the typical street tree (from the Trees.SG
inventory), crown shape, base, spread and clumping, branching (fork, scaffolds, space-colonisation
distances, tropism, weeping), leaf type, size, colours and gloss, bark pattern and colours, litter
(dry leaf, fruit shape and size, flower colour), and the Trees.SG genera it draws.

| Species | Form | Variants | Draws (genera) |
|---|---|---|---|
| Angsana *Pterocarpus indicus* | clumped dome, weeping rim, buttressed fissured bole | 3 | Pterocarpus |
| Yellow Flame *Peltophorum pterocarpum* | flat umbrella, smooth grey bark, bipinnate | 3 | Peltophorum; Delonix, Terminalia, Cassia, Senna by its form |
| Rain Tree *Samanea saman* | very wide low umbrella on raking limbs | 3 | Samanea, Albizia, Enterolobium, Libidibia |
| Trumpet Tree *Tabebuia rosea* | upright oval, open, palmate | 3 | Tabebuia, Handroanthus, Tecoma, Spathodea; Lagerstroemia, Cratoxylum |
| Sea Gutta *Planchonella obovata* | dense narrow column, glossy obovate leaves | 2 | Planchonella, Pouteria, Manilkara, Mimusops; Plumeria, Mangifera, Cerbera ... |
| Tamalan *Dalbergia oliveri* | oval, drooping fine pinnate | 2 | Dalbergia, Millettia ...; Khaya, Swietenia, Chukrasia ... |
| Royal palm *Roystonea* | grey columnar trunk, green crownshaft, plumose fronds | 3 | Roystonea and stout palms |
| Manila palm *Adonidia merrillii* | slender ringed trunk, arched fronds | 3 | Adonidia and slender palms |
| Madras Thorn, Common Sterculia, Golden Penda, Chengal Pasir, Tembusu, Malayan Banyan | own blocks | 2 each | see `species.py` |

Coverage of trunk basal area (girth squared) in the survey window (2,878 trees), from
`coverage.py`: **82.7 %** by a species block of the tree's own genus, **98.0 %** drawn when related
genera drawn with a built species' form are counted (that 15.3 % is a stand-in form, not the tree's
own: listed per genus by the script).

## 3. What the generator does (`grow.py`, `textures.py`, `build.py`)

1. **Crown envelope and clumps.** The crown is a profile of radius against height (dome, umbrella,
   oval, column, cone). Foliage clumps (branch clusters, 14-30 per tree) are spaced over its shell
   with a minimum gap; attractor points fill each clump, most near its surface. Gaps between clumps
   are what become the sky holes and the layered silhouette.
2. **Branching by space colonisation** (Runions et al. 2007): bole to the fork, scaffold limbs aimed
   round the tree (or a leader for excurrent species), then growth toward the attractors with
   tropism and, for weeping species, droop at the rim. Continuations turn at most ~35 degrees a
   step, branches ~70; nodes pulled two ways at once are stopped (they only knot); limbs are
   smoothed. Pipe-model radii (r^e summed, e 2.35-2.5) with the twig radius solved from the
   surveyed girth; thin limbs sag under their load.
3. **Shoots** at every tip and back along the thin twigs; weeping species turn part of the rim into
   long hanging branchlets.
4. **Bark mesh**: chains follow the heaviest child, swept with parallel-transport frames; root flare
   and buttress lobes on the bole; uv in bark tiles (0.5-0.8 m) so the tileable bark wraps without
   a seam. Twigs as thin 3-sided tubes (hero only).
5. **Leaf cards**: each card is a spray (a shoot tip with 3-10 leaves drawn on it) from a 2 x 2 atlas
   (mature, older, young flush, ageing/insect-chewed), petiole at the attachment, set with 2/5
   phyllotaxis, angled out, hanging by the species' droop, folded along the midrib and arched (3 x 3
   vertices in the hero, flat 2 x 3 in the mid level). Normals are blended toward the crown's outward
   direction (soft foliage shading). Atlases and bark are drawn by code (outline, midrib, looping
   secondaries, colour per leaf; tileable bark from periodic noise and Voronoi: fissured, furrowed,
   flaky, smooth with lenticels, ringed palm), with crustose lichen and algae.
6. **Path-traced bake (Cycles, CPU)**: under a sky dome (bright above, ground bounce 0.12 below),
   every bark and leaf vertex is baked for diffuse irradiance, direct and indirect, with every leaf
   alpha-tested and 35 % translucent in the way. Stored per vertex (glTF COLOR_0): r = sky
   visibility softened (ambient occlusion), g = sky visibility (crown self-shadowing), b =
   translucency weight. Inner leaves come out dark, outer leaves lit, the gaps between clumps bright.
7. **Levels from one skeleton per variant**: hero (every twig and leaf), mid (limbs over ~3.5 cm, 38 %
   of the leaf cards kept and enlarged 1.45x, the hero's baked light carried over by nearest vertex),
   far (hemi-octahedral impostor, 8 x 8 views of 128 px, rendered in Cycles: albedo times baked
   light, normal in the tree frame in glTF axes, sky visibility in its alpha; empty texels filled with
   the crown's mean colour so mips never fringe dark).
8. **Wind data** per vertex: `_WINDA` = (level-1 limb phase, distance along it, level-2 branch phase,
   distance along it) and, on leaves, `_WINDB` = (flutter phase, distance along the leaf).
9. **Export**: glTF binary per level (`v<k>_hero.glb`, `v<k>_mid.glb`, names `bark`, `twigs`,
   `shaft`, `leaves`), then `encode.sh`: meshopt (gltf-transform, level high: quantised, with filters) and KTX2 (Basis
   Universal: ETC1S for colour atlases, UASTC for normals). `manifest.json` per species, `index.json`
   for the genus map.

## 4. In the game (`src/game/trees/baked/`)

- `system.ts`: loads the manifests, the mid level and impostor of every variant up front, the hero of
  a variant only when a tree of it comes near; instanced draws per species, variant and level with
  per-instance frustum culling; levels by distance with a 0.6 s screen-space dither dissolve
  (shared with the shadow pass); trees cast with their mid level inside the sun's shadow box, the
  hero never draws into the shadow map, impostors never cast.

  | Tier | Hero (nearest) | Mid | Far |
  |---|---|---|---|
  | low | none | < 45 m | beyond |
  | medium | < 22 m, 2 trees | < 80 m | beyond |
  | high | < 32 m, 4 trees | < 120 m | beyond |

- `materials.ts`: bark (tiled albedo and normal, baked occlusion) and leaves (two-sided, paler matte
  underside, light through the blade scaled by the baked translucency, inner leaves darkened and
  cooled by the baked crown shadow, direct light dimmed inside the crown where the shadow map cannot
  resolve leaf from leaf, anti-aliased alpha test).
- Wind: the shared layered wind (`hero/wind.ts`): trunk bend with gusts, level-1 and level-2
  cantilever swings on their own phases, per-leaf flutter growing toward the leaf tip.
- `ground.ts`: litter and root heave (below).

## 5. Ground under the trees (`ground.ts`)

- **Litter** from each species' litter atlas: dry leaves in two tones, the fruit (angsana discs,
  Yellow Flame and rain-tree pods, trumpet capsules, berries) and flowers. Density about 1.8-3 items
  per m^2 under the crown centre, falling to the crown edge; on the open road most is dropped and
  about a third is moved to the gutter, so it drifts into the kerb line; built for trees within 45 m.
- **Root heave** under every mature tree (girth 1.2 m and over, not palms, not on the carriageway):
  a mounded soil ring at the foot, 4-7 surface roots running out half-buried, and the footpath
  bulging 2-5 cm over each root for most of its length, made of the footpath's own pavers (the grey
  set of `streetscape.ts`, world-mapped at 3.5 m like the footpath around, same tone lift), with a
  crack wandering along the crest and a few across it. A first version with separate lifted slabs and
  kerb units in flat colours read as debris on the footpath and was dropped; kerbs are not lifted yet.

## 6. Checking

```sh
venv/bin/python tools/blender/trees/preview.py public/models/trees/<sp> <glb> out.png side|under|close
tools/gates/serve.sh start
node tools/workshop/trees/game.mjs tools/workshop/trees/views.blender.json out/trees/blender/on
OFF=1 node tools/workshop/trees/game.mjs tools/workshop/trees/views.blender.json out/trees/blender/off
python3 tools/workshop/trees/sheet.py tools/workshop/trees/sheets/blender_game.json
```

Numbers (triangles, draw calls, memory per tier) and the honest list of what still differs are on
the sheets in `docs/trees/shots/blender/` and in section 7.

## 7. Numbers and status (2026-12-09)

Sheets: `docs/trees/shots/blender/blender_game.jpg` (game against the dated South Bridge Rd photo,
switch off and on, Maxwell Rd, ground, wind), `blender_lods.jpg`, `blender_species.jpg`.

| | |
|---|---|
| Build | 14 species, 36 variants, ~95 min on 4 CPU cores (bake 12 samples, impostors 8 x 8 x 128) |
| Disk | 175 MB (`public/models/trees`) |
| Hero triangles | angsana ~0.48 M, rain tree ~0.55 M, Yellow Flame ~0.21 M, small species 0.1-0.15 M, palms 0.03-0.05 M |
| In the game | 1,416 surveyed trees, 234 with heaved paving, ~2,600 litter items near the camera |

Tree system under the Maxwell Rd angsana (SwiftShader, 1280 x 800):

| Tier | Triangles | Shadow map | Draw calls | GPU memory | Share of the game total (1.2 / 2.5 / 4 GB) |
|---|---|---|---|---|---|
| low | 0.61 M | 0.80 M | 36 | 228 MB | 19 % |
| medium | 1.76 M | 1.37 M | 39 | 300 MB | 12 % |
| high | 2.50 M | 1.77 M | 57 | 305 MB | 8 % |

Scores: game 4.5/10 (gap 5.5), species forms 5/10, levels 6/10. The still-differs lists are on
the sheets; the worst: leaves drawn by code (no scanned CC0 leaf could be fetched this run), no
same-framing Maxwell Rd photo, heave hard to see at 1.7 m and kerbs not lifted, 15 % of basal area
by a related species' form, low tier three times its memory allowance because geometry is
dequantised to float on load.

Next, in order: scanned CC0 leaf atlases (one PNG per species before encoding); keep geometry
quantised on the GPU (low tier); epiphytes, flowers and fruit on the trees; lifted kerbs and
visible heave; species-specific branching habits for rain tree and tembusu.
