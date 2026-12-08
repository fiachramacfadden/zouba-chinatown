# Screenshots and contact sheets

For looking at the game, not for passing or failing it: fixed cameras, the same views every time,
laid out side by side so a change can be judged against the last round and against reference photos.

```sh
npm run test:serve
npm run shots                                  # all views in views.chinatown.json + one sheet
npm run shots -- tools/shots/views.chinatown.json round3 pagodaE,smith,maxwell
npm run shots:new                              # images made since the last time you asked
```

| File | What it does | Time |
| --- | --- | --- |
| `run.sh [views.json] [tag] [only]` | `views.mjs` in one browser slot, then `sheet.py` | about 30 s to start + 6 s per view |
| `views.mjs <out prefix> <views.json> [only]` | Fixed camera per view, HUD panels hidden (the minimap stays); prints draw calls and triangles per view. `GFX=low\|medium\|high` | as above |
| `views.chinatown.json` | 19 Chinatown views: streets, landmarks, skyline, night | |
| `shot.mjs <out.png> [wait ms] [actions]` | One screenshot after scripted keys, clicks, waits or page JS | 15 s + actions |
| `sheet.py out.jpg <cols> <width> img...` | Labelled grid (`file=label` to set a label) | seconds |
| `ab_sheet.py <before dir> <after dir> out.jpg` | Before / after rows, with draw-call numbers if `stats.json` is present | seconds |
| `html2png.mjs page.html...` | Renders a local HTML sheet to PNG | seconds |
| `newshots.sh` | Lists images in `$ZB_OUT` newer than the last call | instant |

A view is `{"n": name, "x": .., "z": .., "hdg": degrees, "pitch": degrees, "h": eye height (1.7),
"fov": 60, "night": true, "wait": ms (6000), "hud": true to keep the HUD}`. `x`, `z` are world metres.

The Python sheets need Pillow (`pip install pillow`). Labels use a Chinese-capable system font when
there is one; `ZB_SHEET_FONT=/path/to/font` picks another.

Sheets for the owner that need real Google 3D tiles are the exception to the no-tiles rule:
`ZB_TILES_KEY=<key> tools/gates/serve.sh start`, reuse one page for many views, and log the session
(`tools/cloud/README.md`). The key comes from your own environment and is never written to a file.

Reference photos are not kept here. Each sheet's references and their licences belong in
`SOURCES.md` or the district's reference table.
