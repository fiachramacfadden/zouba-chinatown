# Character workshop (the hero person)

Builds ONE person to close-up quality and photographs her with the game's own renderer.
Method and plan for the rest of the cast: `docs/people/HERO_PERSON_METHOD.md`.

```sh
# 1. source data (CC0 assets; not committed)
git clone --depth 1 https://github.com/makehumancommunity/mpfb2 ~/mpfb2
export HERO_MH=~/mpfb2/src/mpfb/data
pip install numpy scipy pillow        # and a C compiler (cc) for the bake's native helpers

# 2. build the assets -> public/models/hero/, public/textures/hero/, work files -> out/hero/
#    (order and timings: docs/people/HERO_PERSON_METHOD.md)
python3 tools/people/hero/build_body.py auntie
python3 tools/people/hero/build_clothes.py auntie && python3 tools/people/hero/build_body.py auntie
python3 tools/people/hero/build_eyes.py auntie
python3 tools/people/hero/build_skin.py auntie --res 4096 && python3 tools/people/hero/build_lods.py auntie
python3 tools/people/hero/build_hair.py auntie
python3 tools/people/hero/build_props.py auntie
python3 tools/people/impostor.py shots && node tools/people/capture.mjs impostor && python3 tools/people/impostor.py pack

# 3. photograph (no GPU needed: Chromium + SwiftShader, 5 to 20 s a frame)
node tools/people/capture.mjs sheet_skin          # tools/people/shots/<set>.json -> out/hero/<set>/*.png
python3 tools/people/sheet.py hero_skin           # tools/people/sheets/<sheet>.json -> docs/people/shots/hero/

# by hand
npx vite --config tools/workshop/vite.config.ts
#   http://127.0.0.1:5199/tools/people/viewer.html?orbit=1&light=midday&clip=walk
```

Shot specs (`viewer.ts`, `ShotSpec`): `cam`, `light` (studio, studioSide, studioTop, midday, dusk, ffw), `lod` 0 to 3,
`yaw`, `clip` and `t`, `expr`, `look`, `life` (seconds to run), `scene: "street"` with `at`, `hide`, and `flags`:
`clothes`, `props`, `hair` (false leaves them out), `glasses` (worn, none; there is no neck cord any more), `skinScatter`, `skinThrough` (skin shader knobs), `bag`, `purse`, `xray` (draw
parts whose name contains the string in red over everything), `bg` (flat backdrop, no floor), `quality` (the game's
tier), and the life code's own (`sim`, `say`, `gaze`, `mood`: see docs/people/notes_motion.md).

| File | What it does |
| --- | --- |
| `hero/mhlib.py` | Reads the MakeHuman base mesh, targets and groups; macro sliders (age, weight ...); Catmull-Clark subdivision as a matrix |
| `hero/glbio.py` | GLB writer (skinned meshes, sparse morph targets) and node reader |
| `hero/characters/<name>.py` | One character's recipe: stature, macro sliders, detail targets |
| `hero/build_body.py` | Shape, the crowd's skeleton fitted to it, weights, expression shapes, export at two levels |
| `viewer.html`, `viewer.ts` | The page: `window.__shot(spec)`; lights `studio`, `studioSide`, `studioTop`, `midday`, `dusk`, `ffw` |
| `capture.mjs <set>` | Renders every shot of `shots/<set>.json` |
| `sheet.py <sheet>` | Lays out `sheets/<sheet>.json` as a JPEG under 600 kB with numbers and the "still differs" list |
| `hero/landmarks.py`, `hero/sculpt.py` | Facial landmarks read off the mesh; the age sculpt placed from them |
| `hero/bake.py`, `hero/skin.py`, `hero/build_skin.py` | Per-texel bake in millimetres; the skin recipe (head and body); the maps |
| `hero/native.py`, `hero/native/hero_native.c` | UV rasteriser and BVH ray caster (occlusion, thickness, visible lid edges) |
| `hero/build_eyes.py` | The painted iris and white |
| `hero/build_hair.py` | Locks, cap and strand atlas |
| `hero/build_clothes.py`, `hero/cloth*.py`, `hero/native/cloth.c` | Garments: cut, drape, sewn details, fabric maps |
| `hero/build_props.py`, `hero/props_geo.py` | Glasses and cord, market bag and shopping, coin purse |
| `hero/build_lods.py`, `impostor.py` | Texture tiers; the far card's eight views |
| `ingame.mjs` | Photographs her in the live game (`window.__zbHero`, `src/game/people/hero/heroDev.ts`): needs `npm run build` and the test server; `shots/ingame.json` |
| `motion_*.mjs`, `motion_*.py` | Gait measurement and the motion sheet's strips |
