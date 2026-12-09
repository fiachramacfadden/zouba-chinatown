# Hero ground tools

The street floor of `src/game/ground/hero/` (method: `docs/ground/HERO_GROUND_METHOD.md`).

```sh
python3 tools/hero_ground/derive_streets.py        # pass 1: sections from the open data -> public/data/hero_ground/stretches.json
python3 tools/hero_ground/gen_textures.py          # the three shared detail textures -> public/textures/hero/
npx tsx tools/hero_ground/dump_layout.ts && python3 tools/hero_ground/raw2png.py   # look at pass 2 (layout fields)
node tools/hero_ground/capture.mjs all --tod day --wet 0        # bench stills -> out/hero/<shot>-<tod>-w<wet>.png
node tools/hero_ground/capture.mjs sbr_road,pag_walk --tod day,dusk,night --wet 0,1
python3 tools/hero_ground/sheet.py all              # docs/ground/shots/hero/*.jpg (< 600 KB)
npx vite --config tools/hero_ground/vite.config.ts  # by hand: /tools/hero_ground/bench.html?shot=sbr_road&orbit=1
# in the game (needs npm run build and tools/gates/serve.sh start):
node tools/hero_ground/gameshot.mjs out/hero/game tools/hero_ground/game_views.json "heroGround=1"
```

| File | What it does |
| --- | --- |
| `derive_streets.py` | Pass 1. The `STRETCHES` table is the only hand-written input |
| `gen_textures.py` | Graded-aggregate asphalt (albedo, height, stone mask, normal) and the paver / kerb micro tile, all from numbers |
| `bench.html`, `bench.ts`, `vite.config.ts` | The bench: the hero stretches under the game's renderer, sky, sun, AO and night light field, with plain stand-in facades, stalls, lamps and trees. `?shot=`, `&tod=day\|dusk\|night`, `&wet=0..1`, `&tier=`, `&orbit=1`, `&ctx=0` (no stand-ins), `&dbg=1..5` (debug outputs) |
| `shots.json` | Bench cameras in a stretch's own frame (`s` along, `c` to the left, `h` up, `yaw` from +s towards +c); `at` places a shot relative to a layout item (`sewer`, `gully`, `grating`, `tree`) |
| `capture.mjs` | Renders bench shots with SwiftShader (15 to 35 s each), writes `stats.json` |
| `gameshot.mjs`, `game_views.json` | The same in the running game (about 3.5 min to load the city in software GL), per view time of day and wetness |
| `sheet.py`, `sheets.json` | The review sheets: images with captions, numbers quoted from `stats.json`, swatches measured in photographs, the still-differs list. `ZB_REFS=<refs checkout>` also writes a not-committed copy with the photographs beside |
| `dump_layout.ts`, `raw2png.py` | Pass 2 run in Node, each layout channel as an image |

The bench has no baked GI, so by day a soft fill light stands in for the bounce the game bakes.
