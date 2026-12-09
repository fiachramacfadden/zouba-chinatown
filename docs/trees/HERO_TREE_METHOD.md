# Hero trees: the method

How a street tree is grown, dressed, lit, moved and drawn at every distance, and how to add any
species that grows in Singapore the same way, from data. Code: `src/game/trees/hero/`. Tools:
`tools/workshop/trees/` (studio, captures, sheets) and `tools/workshop/bake/` (textures).
References: `docs/trees/REFS.md`. Sheets: `docs/trees/shots/hero/`.

The switch is off by default. `?herotrees=1` on the game URL (or `localStorage['zb.heroTrees'] =
'1'`) hands every surveyed tree of a hero species to this system; everything else stays as it was.

## 1. Pick the species from the inventory

Count what actually stands on the streets in question from the NParks Trees.SG inventory in
`public/data/open/trees.json` (girth at 1.3 m, height band, species, age). Rank by count and by
trunk basal area (girth squared): basal area says which trees frame the views. Write the counts
and the choice into `REFS.md`.

## 2. Gather the botany (links in REFS.md, photographs look-only)

For the species file you need: height and girth of a typical street tree (from the inventory),
crown spread (or spread / height ratio), crown shape, clear bole and fork height, scaffold count
and angles, weeping or not, bark colour and pattern (fissured, flaky, smooth), buttresses, leaf
type (simple, pinnate, bipinnate), leaflet count, leaflet length and width, outline (widest point,
tip), vein count and angle, upper and lower colours, gloss, flowering colour and months, fruit,
sleep movements of the leaflets. NParks Flora & Fauna Web, PROSEA, Kew POWO, NParks Heritage
Trees and NLB Infopedia cover most species. Where nothing is published, say so in REFS.md.

## 3. Write the species file (`species/<id>.ts`, type in `types.ts`)

| Block | What it sets |
|---|---|
| `height`, `girth` | the reference tree (median of the inventory on the streets) |
| `crown` | crown base fraction, spread / height, `profile(v)` (radius fraction against height fraction), shell share, clump radius and clumping |
| `arch` | fork height, scaffold count, angle and reach, second tier, space-colonisation segment / influence / kill distances, attractor density, phototropism, sag stiffness, pipe-model exponent, twig radius, shoots per tip, shoot length and droop, how far back from the tips shoots grow |
| `bark` | ridge / fissure / flake colours, pattern, tile size, relief depth, lichen, moss and algae cover |
| `buttress` | lobe count, height, reach, surface-root length (leave out for species without) |
| `leaf` | compound type, leaflets, size, outline, alternate or opposite, rachis, colours, gloss, leaves per metre of shoot, hang |
| `season` | night fold of the leaflets, flowering, fruit |
| `epiphytes` | bird's-nest ferns and small ferns per tree |
| `matches` | the Trees.SG genus names this species draws |

Add it to `species/index.ts`.

## 4. Bake its textures (`tools/workshop/bake/recipes/heroBark<Id>.ts`, `heroLeaf<Id>.ts`)

- **Bark** (`bake/heroBark.ts`, `barkSet`): tileable on the tile, so it wraps round a trunk with no
  seam. Fissures are ridged noise stretched along the grain and warped, transverse breaks gated to
  short lengths, flakes a finer noise layer with a lifted rim and paler colour beneath, fibrous grain.
  Outputs `<id>_bark_a` (albedo), `_n` (normal, +v up the trunk), `_o` (cavity, roughness, height),
  2048 px for 0.8 m. The cover masks `bark_cover` (lichen thalli, moss cushions, script-lichen lines)
  are shared by every species.
- **Leaflets** (`bake/heroLeaf.ts`, `leafletAtlas`): eight cells, each one leaflet drawn from the
  outline numbers (widest point, rounded or tapered base, acuminate or notched tip), midrib, looping
  secondary veins at the species' count and angle, reticulate tertiary veins; five healthy cells, one
  insect-chewed, one ageing, one dusty. Outputs `<id>_leaf_a` (upper-side albedo, dilated past the
  outline), `_n`, `_x` (thickness, alpha, gloss).

```sh
node tools/workshop/bake.mjs heroBarkAngsana heroLeafAngsana   # -> public/textures/trees/hero/
```

## 5. What the code does with it

1. **Growth** (`grow.ts`): bole to the fork; scaffolds; attractor points fill the crown envelope,
   half of them in foliage clumps; space colonisation grows branches toward them (no turn sharper
   than ~75 degrees; kinks over 45 degrees straightened); leafy shoots from every tip and along the
   last ~2 m of each branch, and for weeping species (`pendulous`) a share of the rim shoots grown
   2-3x long into hanging branchlets; pipe-model radii with the exponent fixed and the tip radius solved from
   the surveyed girth; sag under the weight of wood and leaves (Euler-Bernoulli, limbs over ~8 cm
   hold their line); crown lift: twigs that hang below 2.6 m are cut.
2. **Bark mesh** (`barkMesh.ts`): chains that follow the thickest child, swept as tubes along
   Catmull-Rom curves with parallel-transport frames; branch collars; the bole's cross-section is
   the girth plus root flare, buttress plates and fluting; surface roots run out from the lobes,
   half buried. Per vertex: uv in bark tiles, the wind hierarchy, radius and crown occlusion.
3. **Leaves** (`leaves.ts`): four prototype compound leaves per species (rachis, leaflets on short
   stalks, each a folded, arched blade with curved shading normals) instanced along every shoot with
   2/5 phyllotaxis, angled out and hanging, faced to the light; flush colour at shoot tips, older
   leaves darker, a few yellowing. Crown occlusion per leaf and per bark vertex from a leaf-area grid
   (Beer-Lambert along 10 sky directions).
4. **Materials** (`materials.ts`): bark with lichen crusts (and their script lines), moss on limb
   tops, on the wet side and in the fissures at the foot, algal film, soil splash, smooth young
   twigs; leaves two-sided with a paler matte lower side, waxy upper side, light through the blade
   when back-lit (thin parts glow, veins stay dark), crown occlusion on the sky light.
5. **Wind** (`wind.ts`): trunk bend with gusts, level-1 and level-2 cantilever swings on their own
   phases, leaf flutter, all in the vertex shader of the colour and the shadow-depth materials.
6. **Fruit, flowers, epiphytes** (`fruits.ts`, `epiphytes.ts`): pods and (with `season: 'flower'`)
   flower panicles from the season data, instanced at shoot tips or, for erect panicles, at the
   outer branch ends; bird's-nest ferns in the thickest crotches (a basket of strap fronds round a
   humus nest). All swing with their limb.
7. **Verge** (`verge.ts`): soil raised over the roots, bare earth at the foot, grass blades, kerb
   units and footpath slabs heaved and tilted where roots run under them, leaf litter.

## 6. Levels of detail (`system.ts`, `cards.ts`, `impostor.ts`, `fade.ts`)

Rebuilt on 2026-12-09 after a GPU check on real hardware measured **24.8 M triangles** standing
under one tree and visible popping between levels. Causes: the hero was 5.3 M triangles (1.2 M
bark, 4.1 M modelled leaves), up to two were live, every hero leaf was drawn a second time into the
shadow map, and the hero was grown from its own seed, so the switch from level 1 changed the whole
branching (a pop no fade can hide). Levels also switched in one frame.

| Level | Distance (low / medium / high) | What | Angsana / Yellow Flame triangles |
|---|---|---|---|
| 0 hero | < - / 24 / 30 m, nearest 0 / 1 / 2 trees | the tree's own variant at full detail: every limb; twigs under 6 mm only below 5.5 m; leaves below 5.5 m modelled leaflet by leaflet, every leaf above as one card from a baked leaf atlas | ~0.71 M / ~0.29-0.39 M |
| 1 near | < 25 / 45 / 60 m | variant bark (limbs over 4 cm), one spray card per shoot, the bird's-nest ferns | ~63 k / ~30 k |
| 2 mid | < 80 / 120 / 160 m | bark over 7 cm, 0.7 cards per shoot, 1.4x | ~27 k / ~15 k |
| 3 far | beyond | hemi-octahedral impostor of that variant, 8 x 8 views, one quad | 2 |

Rules that keep it smooth and inside the budgets:

1. **One skeleton per variant for every level.** Each species has 3 / 4 / 6 variants (own seeds); a
   tree's hero is grown from its variant's seed (in the worker, `heroWorker.ts`), so going from level
   1 to the hero only adds twigs and leaves; no limb moves. Hero geometry is shared by every tree of
   that variant and cached (2 / 3 variants on medium / high), and is built ahead of need for the trees
   within 1.7 x the hero radius, so it is ready when the camera arrives.
2. **Dissolve, never switch.** A change of level draws both levels for 0.6 s; each pixel is kept by
   exactly one of them (interleaved-gradient-noise threshold, opposite tests), so the tree dissolves
   with no doubled density, no blending and no sorting (`fade.ts`, per instance `aFade` on the
   instanced levels, a uniform on the hero). The depth materials run the same test, so the shade on
   the ground dissolves with the tree. Hysteresis 10 %; a change that reverses half-way runs back.
3. **The hero never draws into the shadow map.** It casts through its own level 1 (same limbs, same
   shoots, so the shade matches its branches); trees past 40 m (high) / 30 m (medium) / all (low)
   cast with level 2; trees outside the sun's shadow box do not cast at all.
4. **Per-instance culling.** Every tree is tested against the camera frustum each frame; the
   instanced levels draw only what is in view; the shadow casters are a separate instanced list
   (drawn into the shadow map only).
5. **Impostor per variant**, so the far level keeps the tree's own silhouette: 128 / 112 / 80 px
   cells on high / medium / low.
6. **Textures by tier:** bark sets 2048 px on high, drawn down to 1024 on medium and 512 on low.

Spray cards are baked on the GPU at load from the hero leaves (8 shoots into a 1024 px atlas, albedo
and tangent-space normals); the leaf cards of the hero crown from the four leaf prototypes (2 x 2
atlas, seen square-on from the upper side); the impostor from level 1 (albedo + alpha; normal in the
tree frame + crown occlusion in alpha). Textures per material: bark 4, leaves 3, cards 2, impostor 2
(budget 5).

Measured numbers per tier (whole frame including the shadow map, draw calls, the system's GPU memory
estimate) are on `docs/trees/shots/hero/tree_lods.jpg`, from `tools/workshop/trees/walk.mjs` (the
level system on a street of 25 angsanas and 41 Yellow Flames at surveyed spacing) and from the game
(`tools/workshop/trees/game.mjs tools/workshop/trees/views.game.json`).

### Fallen leaves (`litter.ts`)

Under each hero-species tree within ~40 m: fallen leaflets from the species' own leaflet drawings,
tinted fresh green / yellow / dry tan, a slight curl, lying on the footpath (0.135 m) or the road.
Density per m^2 under the crown centre: footpath 2.5, road gutter (within 0.5 m of the kerb) 9, open
road 0.25, falling to nothing past the crown edge. Kept low on purpose (the streets are swept every
morning: no exaggeration). Dissolves in by distance.

## 7. Check it

```sh
node tools/workshop/trees/capture.mjs <id> whole,side,bole,bark40,foot,leafFront,leafBack,spray,crown,under,street,pavement,streetDusk
node tools/workshop/trees/capture.mjs <id> side --q leaves=0 --tag bare     # bare branching
node tools/workshop/trees/capture.mjs <id> side --q sil=1 --tag sil         # silhouette
node tools/workshop/trees/capture.mjs <id> lodClose --q level=1 --tag L1    # levels 0-3
node tools/workshop/trees/walk.mjs high under,street,tree16 --fadeset tree16:1:0.5  # level system, numbers
python3 tools/workshop/trees/sheet.py tools/workshop/trees/sheets/<sheet>.json
tools/gates/serve.sh start && node tools/workshop/trees/game.mjs <views.json> out/trees/game/on
```

The studio (`tools/workshop/trees/studio.html?sp=<id>&shot=<name>&orbit=1`) lights the tree with
the game's own midday and blue-hour constants. Every sheet carries numbers and a 'still differs'
list, worst first; set each beside dated photographs of the same species (REFS.md) and iterate.
