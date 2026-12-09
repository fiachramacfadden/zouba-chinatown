# Hero person: glasses, market bag, coin purse (notes)

Built by `tools/people/hero/build_props.py` (geometry, three small textures) and drawn by
`src/game/people/hero/heroProps.ts` (materials, states, grip, the bag's swing). Sheet: `docs/people/shots/hero/hero_things.jpg`.

## Rebuild

```sh
export HERO_MH=~/mpfb2/src/mpfb/data
python3 tools/people/hero/build_props.py auntie      # -> public/models/hero/auntie_props_lod{0,1}.glb, public/textures/hero/prop_{wear,leaf,news}.webp
node tools/people/capture.mjs props_sheet && node tools/people/capture.mjs props_walk
python3 tools/people/sheet.py hero_things
```

Re-run the build whenever the head or body shape changes: the glasses are fitted to the nose bridge and the tops
of the ears, the hanging pair and both cords to the chest and neck, the purse to the right hand bone.

## What is in the file

| Part | How it follows her | Hero triangles | Near |
| --- | --- | --- | --- |
| `worn_*` glasses + cord | skinned: frame to Head; cord blended Head, Neck, Spine2 | 15,900 | 3,900 |
| `hang_*` glasses + cord | skinned: frame to Spine2; cord Neck, Spine2 | 15,900 (only one state is drawn) | 3,900 |
| `purse_*` | skinned to RightHand | 5,400 | 950 |
| `bag` node (body, strap, stitch, binding, shopping) | free node, origin at the grip; hung from the left hand by the runtime | 61,100 | 10,800 |

uv on woven parts is in METRES (along, across); the weave shader needs that.

## Runtime

`(hero as any).props` is a `HeroProps`: `setGlasses('hanging' | 'worn' | 'none')`, `setBag(bool)`, `setPurse(bool)`,
`setLens('fast' | 'refract')`, `settle()`, `step(dt)`. Workshop shot flags: `glasses`, `bag`, `purse`, `lens`,
`swing: false` (bag at rest in a clip frame).

- Fingers have no animation tracks, so the grips (hook round the handles, hold on the purse) are set every frame.
- The bag is a point-mass pendulum (0.36 m) from the hooked fingers, in hip-relative coordinates, 120 Hz substeps,
  damped, limited to 28 degrees, pushed sideways off the thigh and shin. The carrying arm is eased 60 % toward its
  own running-average pose so a loaded arm does not swing like a free one.
- Lens, default: one pass, clear surface whose alpha follows its own reflection, so highlights stay at full strength.
  `refract` uses three.js transmission (one more pass over the opaque scene): for photo mode only.
- Cost on the GPU: three textures, 7.3 MB; at most 2 on any material. Geometry 3.7 MB hero, 0.9 MB near.

## Still short of a photograph

See the list on the sheet. In order: the hand round the handles, the bag being rigid, the pink bag knot, leaf
thickness, lens dirt, cords that do not swing.
