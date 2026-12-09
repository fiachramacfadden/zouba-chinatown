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

## 6. Levels of detail (`system.ts`, `cards.ts`, `impostor.ts`)

| Level | Distance (low / medium / high) | What | Angsana triangles |
|---|---|---|---|
| 0 hero | < 35 m, nearest 0 / 1 / 2 trees | unique tree for that spot, grown in a worker (`heroWorker.ts`); real compound leaves instanced | ~4.7 M |
| 1 near | < 30 / 50 / 70 m | variant bark (limbs over 2.5 cm), one spray card per shoot | ~114 k |
| 2 mid | < 90 / 130 / 170 m | bark over 5 cm, 0.7 cards per shoot, 1.4x | ~37 k |
| 3 far | beyond | hemi-octahedral impostor, 8 x 8 views, one quad | 2 |

Spray cards are baked on the GPU at load from the hero leaves (8 shoots into a 1024 px atlas, albedo
and tangent-space normals), the impostor from level 1 (albedo + alpha; normal in the tree frame +
crown occlusion in alpha). Each species has 3 / 4 / 6 variants (own seeds) shared by instancing:
every tree takes a variant, its surveyed height, its own yaw, so neighbours differ; the hero is
grown from its own seed. Levels switch with 10 % hysteresis. Textures per material: bark 4, leaves
3, cards 2, impostor 2 (budget 5). Memory per species (high): textures ~120 MB with mips
(bark 3 x 22 MB, cover 5, leaflets 3 x 5.6, spray 2 x 5.6, impostor 2 x 22), variant geometry
~60 MB, each live hero ~90 MB; `window.__heroTrees.memory()` prints the estimate.

## 7. Check it

```sh
node tools/workshop/trees/capture.mjs <id> whole,side,bole,bark40,foot,leafFront,leafBack,spray,crown,under,street,pavement,streetDusk
node tools/workshop/trees/capture.mjs <id> side --q leaves=0 --tag bare     # bare branching
node tools/workshop/trees/capture.mjs <id> side --q sil=1 --tag sil         # silhouette
node tools/workshop/trees/capture.mjs <id> lodClose --q level=1 --tag L1    # levels 0-3
python3 tools/workshop/trees/sheet.py tools/workshop/trees/sheets/<sheet>.json
tools/gates/serve.sh start && node tools/workshop/trees/game.mjs <views.json> out/trees/game/on
```

The studio (`tools/workshop/trees/studio.html?sp=<id>&shot=<name>&orbit=1`) lights the tree with
the game's own midday and blue-hour constants. Every sheet carries numbers and a 'still differs'
list, worst first; set each beside dated photographs of the same species (REFS.md) and iterate.
