# Character workshop (the hero person)

Builds ONE person to close-up quality and photographs her with the game's own renderer.
Method and plan for the rest of the cast: `docs/people/HERO_PERSON_METHOD.md`.

```sh
# 1. source data (CC0 assets; not committed)
git clone --depth 1 https://github.com/makehumancommunity/mpfb2 ~/mpfb2
export HERO_MH=~/mpfb2/src/mpfb/data
pip install numpy scipy pillow

# 2. build the assets -> public/models/hero/, work files -> out/hero/
python3 tools/people/hero/build_body.py auntie

# 3. photograph (no GPU needed: Chromium + SwiftShader, about 5 s a frame)
node tools/people/capture.mjs anatomy             # tools/people/shots/anatomy.json -> out/hero/anatomy/*.png
python3 tools/people/sheet.py hero_anatomy        # tools/people/sheets/hero_anatomy.json -> docs/people/shots/hero/

# by hand
npx vite --config tools/workshop/vite.config.ts
#   http://127.0.0.1:5199/tools/people/viewer.html?orbit=1&light=midday&clip=walk
```

| File | What it does |
| --- | --- |
| `hero/mhlib.py` | Reads the MakeHuman base mesh, targets and groups; macro sliders (age, weight ...); Catmull-Clark subdivision as a matrix |
| `hero/glbio.py` | GLB writer (skinned meshes, sparse morph targets) and node reader |
| `hero/characters/<name>.py` | One character's recipe: stature, macro sliders, detail targets |
| `hero/build_body.py` | Shape, the crowd's skeleton fitted to it, weights, expression shapes, export at two levels |
| `viewer.html`, `viewer.ts` | The page: `window.__shot(spec)`; lights `studio`, `studioSide`, `studioTop`, `midday`, `dusk`, `ffw` |
| `capture.mjs <set>` | Renders every shot of `shots/<set>.json` |
| `sheet.py <sheet>` | Lays out `sheets/<sheet>.json` as a JPEG under 600 kB with numbers and the "still differs" list |
