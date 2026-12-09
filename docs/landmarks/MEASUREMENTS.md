# Buddha Tooth Relic Temple: measurements

224 dimensions of the hero model as built, beside the reference value where one exists, with the method
and its likely error. Written by `npx tsx tools/landmarks/heroDims.ts` from the model's own numbers
(`src/game/landmarks/hero/buddhaToothHero.ts`), so the "Model" column cannot drift from the code.
Heights are above the pavement in front of the forecourt; plan sizes in metres.

42 rows have a reference; 32 of them are inside the stated error. The heights with a P1
reference are the values the massing was fitted to, so their agreement shows the fit, not an independent
check; the independent checks are the P2 ratios quoted beside them and the published spire height.

**Methods.** P1: photograph Commons "Buddha Tooth Relic Temple, Singapore, 20240122 0832 2927" (2024-01-22,
across South Bridge Rd), pixels scaled by a man at the porch steps (1.72 m = 55 px), measured in the earlier
pass (`docs/realism/LANDMARK_REFS.md`); error +-2 px at the porch, growing with height and depth, taken as
+-4 % of the height plus 0.2 m. P2: Commons "Buddha Tooth Relic Temple 14-05-2024(1)" (dusk, from the
Maxwell side), heights as fractions of the roof pavilions' top. P3: set5 "BTRTM as seen from Maxwell MRT
entrance (2025) - img_01" (2025-03-02), matched camera, each feature's height from its angle at its own
depth (fov assumed: no EXIF); +-1.5 m high up. P1 and P3 agree at the porch; above it P1 (scaled at the
porch) reads every set-back face low, and P2 and P3 both put the upper levels 1.5-3 m higher. PUB: published
figure (`docs/landmarks/REFS.md` section 2). YZ: Yingzao Fashi (1103) rule from the chosen module (cai);
one module grade = 10 %. TANG: proportions of surviving Tang halls (Foguang Temple East Hall), +-15 %.
ASK: Japanese Asuka-type temple tiles (the temple's tiles are from Nara), +-10 %. EST: estimate from the
massing and the other measurements. Where a roof's eave edge has no row of its own it was not measured:
it follows from the column top, the bracket set (YZ) and the roof's section (fitted, `fitRoof` in roof.ts).

**2026-12-09 pass.** The set5 photographs (origin/refs-lookonly) were opened; P3 was measured from them and
the massing raised: hall storey 6.6 m (was 5.6), upper storeys 4.2 + 4.4 m (were 3.7 + 3.9), pagoda storeys
lowered so the spire still ends at the published 37.97 m. The P3 camera is a single-photo solve with an
assumed lens: a second matched photograph (img_05, the 2024-05-14 dusk set) should pin the upper heights.
Rows marked EST are the first to re-measure.

| # | Item | Reference | Model | Diff | Method | Error |
|---|---|---|---|---|---|---|
| 1 | Ground hall skirt roof: column-top height |  | 6.45  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 2 | Ground hall skirt roof: bracket set height (cap block to bearer) |  | 0.919  |  | YZ (from the cai) | +-15 % |
| 3 | Ground hall skirt roof: bracket projection beyond the column line |  | 0.52  |  | YZ (from the cai) | +-15 % |
| 4 | Ground hall skirt roof: eave edge (tile top, mid-eave) |  | 7.748  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 5 | Ground hall skirt roof: ridge line (tile top) |  | 9.948  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 6 | Ground hall skirt roof: eave overhang beyond the column line |  | 1.8  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 7 | Ground hall skirt roof: eave width (tile edge to tile edge) |  | 33.6  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 8 | Ground hall skirt roof: eave depth |  | 39.6  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 9 | Ground hall skirt roof: corner lift (shengqi) |  | 0.2  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 10 | Ground hall skirt roof: corner sweep in plan |  | 0.2  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 11 | Ground hall skirt roof: pitch at the eave / at the ridge |  | 0.538 ratio |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 12 | Drum tower (north): column-top height |  | 10.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 13 | Drum tower (north): bracket set height (cap block to bearer) |  | 0.919  |  | YZ (from the cai) | +-15 % |
| 14 | Drum tower (north): bracket projection beyond the column line |  | 0.52  |  | YZ (from the cai) | +-15 % |
| 15 | Drum tower (north): eave edge (tile top, mid-eave) | 10.2 | 11.292  | +1.092 | P1 (P2 ratio 0.36 of 30.5 = 11.0) | +-0.6 m |
| 16 | Drum tower (north): ridge line (tile top) | 11.7 | 12.892  | +1.192 | P1 | +-0.6 m |
| 17 | Drum tower (north): eave overhang beyond the column line |  | 1.9  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 18 | Drum tower (north): eave width (tile edge to tile edge) |  | 12.4  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 19 | Drum tower (north): eave depth |  | 8.6  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 20 | Drum tower (north): corner lift (shengqi) |  | 0.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 21 | Drum tower (north): corner sweep in plan |  | 0.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 22 | Drum tower (north): pitch at the eave / at the ridge |  | 0.538 ratio |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 23 | Bell tower (south): column-top height |  | 10.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 24 | Bell tower (south): bracket set height (cap block to bearer) |  | 0.919  |  | YZ (from the cai) | +-15 % |
| 25 | Bell tower (south): bracket projection beyond the column line |  | 0.52  |  | YZ (from the cai) | +-15 % |
| 26 | Bell tower (south): eave edge (tile top, mid-eave) | 10.2 | 11.292  | +1.092 | P1, mirrored | +-0.6 m |
| 27 | Bell tower (south): ridge line (tile top) | 11.7 | 12.892  | +1.192 | P1, mirrored | +-0.6 m |
| 28 | Bell tower (south): eave overhang beyond the column line |  | 1.9  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 29 | Bell tower (south): eave width (tile edge to tile edge) |  | 12.4  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 30 | Bell tower (south): eave depth |  | 8.6  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 31 | Bell tower (south): corner lift (shengqi) |  | 0.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 32 | Bell tower (south): corner sweep in plan |  | 0.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 33 | Bell tower (south): pitch at the eave / at the ridge |  | 0.538 ratio |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 34 | North wing skirt eave: column-top height |  | 15.95  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 35 | North wing skirt eave: bracket set height (cap block to bearer) |  | 0.919  |  | YZ (from the cai) | +-15 % |
| 36 | North wing skirt eave: bracket projection beyond the column line |  | 0.52  |  | YZ (from the cai) | +-15 % |
| 37 | North wing skirt eave: eave edge (tile top, mid-eave) | 16.8 | 17.222  | +0.422 | P2 (0.55 x 30.5); P1 15.2 reads low (porch scale on a set-back face) | +-1.0 m |
| 38 | North wing skirt eave: ridge line (tile top) |  | 19.222  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 39 | North wing skirt eave: eave overhang beyond the column line |  | 2  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 40 | North wing skirt eave: eave width (tile edge to tile edge) |  | 13  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 41 | North wing skirt eave: eave depth |  | 33.5  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 42 | North wing skirt eave: corner lift (shengqi) |  | 0.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 43 | North wing skirt eave: corner sweep in plan |  | 0.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 44 | North wing skirt eave: pitch at the eave / at the ridge |  | 0.538 ratio |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 45 | North wing top roof: column-top height |  | 23.7  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 46 | North wing top roof: bracket set height (cap block to bearer) |  | 1.166  |  | YZ (from the cai) | +-15 % |
| 47 | North wing top roof: bracket projection beyond the column line |  | 0.66  |  | YZ (from the cai) | +-15 % |
| 48 | North wing top roof: eave edge (tile top, mid-eave) | 25.5 | 25.088  | -0.412 | P3 (P2: 24.7; P1 23.0 reads low) | +-1.5 m |
| 49 | North wing top roof: ridge line (tile top) | 26.7 | 28.688  | +1.988 | P1 (P2: 0.84 x 30.5 = 25.6) | +-1.3 m |
| 50 | North wing top roof: eave overhang beyond the column line |  | 2.7  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 51 | North wing top roof: eave width (tile edge to tile edge) |  | 14.4  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 52 | North wing top roof: eave depth |  | 34.9  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 53 | North wing top roof: corner lift (shengqi) |  | 0.4  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 54 | North wing top roof: corner sweep in plan |  | 0.4  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 55 | North wing top roof: pitch at the eave / at the ridge |  | 0.538 ratio |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 56 | South wing skirt eave: column-top height |  | 15.95  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 57 | South wing skirt eave: bracket set height (cap block to bearer) |  | 0.919  |  | YZ (from the cai) | +-15 % |
| 58 | South wing skirt eave: bracket projection beyond the column line |  | 0.52  |  | YZ (from the cai) | +-15 % |
| 59 | South wing skirt eave: eave edge (tile top, mid-eave) | 15.2 | 17.222  | +2.022 | P1 | +-0.8 m |
| 60 | South wing skirt eave: ridge line (tile top) |  | 19.222  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 61 | South wing skirt eave: eave overhang beyond the column line |  | 2  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 62 | South wing skirt eave: eave width (tile edge to tile edge) |  | 13  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 63 | South wing skirt eave: eave depth |  | 33.5  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 64 | South wing skirt eave: corner lift (shengqi) |  | 0.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 65 | South wing skirt eave: corner sweep in plan |  | 0.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 66 | South wing skirt eave: pitch at the eave / at the ridge |  | 0.538 ratio |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 67 | South wing top roof: column-top height |  | 23.7  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 68 | South wing top roof: bracket set height (cap block to bearer) |  | 1.166  |  | YZ (from the cai) | +-15 % |
| 69 | South wing top roof: bracket projection beyond the column line |  | 0.66  |  | YZ (from the cai) | +-15 % |
| 70 | South wing top roof: eave edge (tile top, mid-eave) | 23 | 25.088  | +2.088 | P1 | +-1.1 m |
| 71 | South wing top roof: ridge line (tile top) | 26.7 | 28.688  | +1.988 | P1 | +-1.3 m |
| 72 | South wing top roof: eave overhang beyond the column line |  | 2.7  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 73 | South wing top roof: eave width (tile edge to tile edge) |  | 14.4  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 74 | South wing top roof: eave depth |  | 34.9  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 75 | South wing top roof: corner lift (shengqi) |  | 0.4  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 76 | South wing top roof: corner sweep in plan |  | 0.4  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 77 | South wing top roof: pitch at the eave / at the ridge |  | 0.538 ratio |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 78 | Centre bay skirt eave: column-top height |  | 15.95  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 79 | Centre bay skirt eave: bracket set height (cap block to bearer) |  | 0.919  |  | YZ (from the cai) | +-15 % |
| 80 | Centre bay skirt eave: bracket projection beyond the column line |  | 0.52  |  | YZ (from the cai) | +-15 % |
| 81 | Centre bay skirt eave: eave edge (tile top, mid-eave) | 15.2 | 17.294  | +2.094 | P1 (same course as the wings) | +-0.8 m |
| 82 | Centre bay skirt eave: ridge line (tile top) |  | 19.294  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 83 | Centre bay skirt eave: eave overhang beyond the column line |  | 1.1  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 84 | Centre bay skirt eave: eave width (tile edge to tile edge) |  | 8.8  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 85 | Centre bay skirt eave: eave depth |  | 29.1  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 86 | Centre bay skirt eave: corner lift (shengqi) |  | 0.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 87 | Centre bay skirt eave: corner sweep in plan |  | 0.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 88 | Centre bay skirt eave: pitch at the eave / at the ridge |  | 0.538 ratio |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 89 | Centre bay top roof: column-top height |  | 23.7  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 90 | Centre bay top roof: bracket set height (cap block to bearer) |  | 1.166  |  | YZ (from the cai) | +-15 % |
| 91 | Centre bay top roof: bracket projection beyond the column line |  | 0.66  |  | YZ (from the cai) | +-15 % |
| 92 | Centre bay top roof: eave edge (tile top, mid-eave) |  | 25.347  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 93 | Centre bay top roof: ridge line (tile top) |  | 27.247  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 94 | Centre bay top roof: eave overhang beyond the column line |  | 1.2  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 95 | Centre bay top roof: eave width (tile edge to tile edge) |  | 9  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 96 | Centre bay top roof: eave depth |  | 29.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 97 | Centre bay top roof: corner lift (shengqi) |  | 0.2  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 98 | Centre bay top roof: corner sweep in plan |  | 0.2  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 99 | Centre bay top roof: pitch at the eave / at the ridge |  | 0.538 ratio |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 100 | Roof pavilion (north front): column-top height |  | 30.4  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 101 | Roof pavilion (north front): bracket set height (cap block to bearer) |  | 0.735  |  | YZ (from the cai) | +-15 % |
| 102 | Roof pavilion (north front): bracket projection beyond the column line |  | 0.416  |  | YZ (from the cai) | +-15 % |
| 103 | Roof pavilion (north front): eave edge (tile top, mid-eave) | 32 | 30.402  | -1.598 | P3 (P1 29.0 reads low) | +-1.8 m |
| 104 | Roof pavilion (north front): ridge line (tile top) | 35 | 33.402  | -1.598 | P3 (pavilion apex; P1 30.5 reads low) | +-2.0 m |
| 105 | Roof pavilion (north front): eave overhang beyond the column line |  | 2.8  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 106 | Roof pavilion (north front): eave width (tile edge to tile edge) |  | 10.2  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 107 | Roof pavilion (north front): eave depth |  | 10.2  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 108 | Roof pavilion (north front): corner lift (shengqi) |  | 0.5  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 109 | Roof pavilion (north front): corner sweep in plan |  | 0.45  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 110 | Roof pavilion (north front): pitch at the eave / at the ridge |  | 0.538 ratio |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 111 | Pagoda lower eave: column-top height |  | 27.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 112 | Pagoda lower eave: bracket set height (cap block to bearer) |  | 0.919  |  | YZ (from the cai) | +-15 % |
| 113 | Pagoda lower eave: bracket projection beyond the column line |  | 0.52  |  | YZ (from the cai) | +-15 % |
| 114 | Pagoda lower eave: eave edge (tile top, mid-eave) |  | 28.301  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 115 | Pagoda lower eave: ridge line (tile top) |  | 30.501  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 116 | Pagoda lower eave: eave overhang beyond the column line |  | 2.1  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 117 | Pagoda lower eave: eave width (tile edge to tile edge) |  | 13.4  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 118 | Pagoda lower eave: eave depth |  | 13.4  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 119 | Pagoda lower eave: corner lift (shengqi) |  | 0.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 120 | Pagoda lower eave: corner sweep in plan |  | 0.3  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 121 | Pagoda lower eave: pitch at the eave / at the ridge |  | 0.538 ratio |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 122 | Pagoda top roof: column-top height |  | 31.7  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 123 | Pagoda top roof: bracket set height (cap block to bearer) |  | 0.919  |  | YZ (from the cai) | +-15 % |
| 124 | Pagoda top roof: bracket projection beyond the column line |  | 0.52  |  | YZ (from the cai) | +-15 % |
| 125 | Pagoda top roof: eave edge (tile top, mid-eave) |  | 32.494  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 126 | Pagoda top roof: ridge line (tile top) |  | 35.094  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 127 | Pagoda top roof: eave overhang beyond the column line |  | 2  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 128 | Pagoda top roof: eave width (tile edge to tile edge) |  | 10  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 129 | Pagoda top roof: eave depth |  | 10  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 130 | Pagoda top roof: corner lift (shengqi) |  | 0.35  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 131 | Pagoda top roof: corner sweep in plan |  | 0.35  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 132 | Pagoda top roof: pitch at the eave / at the ridge |  | 0.538 ratio |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 133 | Pagoda: storey 1 / storey 2 column heights |  | 3.2  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 134 | Pagoda: plan (column line) |  | 9.2  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 135 | Spire: base height |  | 35.094  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 136 | Spire: top (published 37.966 m) | 37.966 | 37.97  | +0.004 | PUB (design institute project page) | +-0.01 m |
| 137 | Spire: height |  | 2.876  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 138 | Mountain Gate porch: column-top height |  | 4.85  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 139 | Mountain Gate porch: bracket set height (cap block to bearer) |  | 0.919  |  | YZ (from the cai) | +-15 % |
| 140 | Mountain Gate porch: bracket projection beyond the column line |  | 0.52  |  | YZ (from the cai) | +-15 % |
| 141 | Mountain Gate porch: eave edge (tile top, mid-eave) | 5.6 | 5.605  | +0.005 | P1 | +-0.3 m |
| 142 | Mountain Gate porch: ridge line (tile top) | 8 | 8.005  | +0.005 | EST (P1: ridge behind the board, partly hidden) | +-0.6 m |
| 143 | Mountain Gate porch: eave overhang beyond the column line | 2.1 | 2.1  | +0 | TANG (overhang about 0.55 x column height) | +-0.3 m |
| 144 | Mountain Gate porch: eave width (tile edge to tile edge) |  | 15.4  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 145 | Mountain Gate porch: eave depth |  | 9.4  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 146 | Mountain Gate porch: corner lift (shengqi) |  | 0.35  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 147 | Mountain Gate porch: corner sweep in plan |  | 0.35  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 148 | Mountain Gate porch: pitch at the eave / at the ridge |  | 0.538 ratio |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 149 | Podium (granite) height | 0.75 | 0.75  | +0 | P1 (three steps of 0.25 m) | +-0.08 m |
| 150 | Facade width (ground hall column line) |  | 30  |  | EST | +-15 % |
| 151 | Ground hall depth (column line) |  | 36  |  | EST | +-15 % |
| 152 | Ground hall column height | 4.7 | 5.7  | +1 | EST: porch column 4.1 m plus the porch step (P1) | +-0.5 m |
| 153 | Ground hall column diameter |  | 0.6  |  | EST | +-15 % |
| 154 | Ground hall bay |  | 3.4 m (nominal) |  | EST | +-15 % |
| 155 | Upper block foot / tower balcony floor | 7.4 | 7.35  | -0.05 | P3 (P1 "about 6 m" reads low; hall 8.2 m high inside, PUB) | +-0.6 m |
| 156 | Tower plan width x depth (column line) |  | 8.6  |  | EST | +-15 % |
| 157 | Tower plan depth |  | 4.8  |  | EST | +-15 % |
| 158 | Tower column height |  | 2.95  |  | EST | +-15 % |
| 159 | Tower bay |  | 2.867  |  | EST | +-15 % |
| 160 | Tower column diameter |  | 0.4  |  | EST | +-15 % |
| 161 | Upper block set back from the hall front |  | 5  |  | EST | +-15 % |
| 162 | Wing width (column line) |  | 9  |  | EST | +-15 % |
| 163 | Width across the wings (column lines) | 24 | 24.5  | +0.5 | P1 ("about 23-25 m") | +-1.5 m |
| 164 | Centre bay width |  | 6.6  |  | EST | +-15 % |
| 165 | Centre bay recess behind the wings |  | 2.6  |  | EST | +-15 % |
| 166 | Upper block depth |  | 29.5  |  | EST | +-15 % |
| 167 | Wing bay |  | 3  |  | EST | +-15 % |
| 168 | Upper storey 1 height |  | 4.2  |  | EST | +-15 % |
| 169 | Upper storey 2 height |  | 4.4  |  | EST | +-15 % |
| 170 | Skirt eave storey (bracket storey) height |  | 3.95  |  | YZ (from the cai) | +-15 % |
| 171 | Balcony floor (white fascia top) | 20.5 | 20.3  | -0.2 | P3 21.6 and P2 19.4, mean (P1 18.3 reads low) | +-1.2 m |
| 172 | White fascia depth | 1.4 | 1.4  | +0 | P1 | +-0.15 m |
| 173 | Top storey height |  | 3.4  |  | EST | +-15 % |
| 174 | Upper column diameter |  | 0.5  |  | EST | +-15 % |
| 175 | Wing balcony projection beyond the column line |  | 1.3  |  | EST | +-15 % |
| 176 | Balustrade height (timber) |  | 1.05  |  | EST | +-15 % |
| 177 | Balustrade post spacing |  | 1.5  |  | EST | +-15 % |
| 178 | Porch width (column centres, outer) | 11.2 | 11.2  | +0 | EST from P1 (porch about 12.4 m over the bases) | +-0.6 m |
| 179 | Porch centre bay |  | 4.6  |  | EST | +-15 % |
| 180 | Porch side bays |  | 3.3  |  | EST | +-15 % |
| 181 | Porch depth (column centres) |  | 5.2  |  | EST | +-15 % |
| 182 | Porch column height |  | 4.1  |  | EST | +-15 % |
| 183 | Porch column diameter |  | 0.62  |  | EST | +-15 % |
| 184 | Porch platform height |  | 0.75  |  | EST | +-15 % |
| 185 | Main door: centre leaf pair width |  | 2.6  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 186 | Side doors width |  | 2  |  | EST | +-15 % |
| 187 | Door height |  | 3.2  |  | EST | +-15 % |
| 188 | Door studs per leaf | 45 | 45 count | +0 | EST: Tang plank doors carry 5 x 9 studs ("gilt bronze studs", PUB, count not published) | count unverified |
| 189 | Name board (porch) width |  | 3.6  |  | EST | +-15 % |
| 190 | Name board (porch) height |  | 1.05  |  | EST | +-15 % |
| 191 | Name board (centre bay) width |  | 2.6  |  | EST | +-15 % |
| 192 | Steps: number | 3 | 3 count | +0 | P1 (three steps to the porch platform) | count |
| 193 | Steps: rise each |  | 0.25  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 194 | Steps: tread |  | 0.34  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 195 | Steps: width |  | 7.6  |  | EST (fitted: column top + bracket set + rafters, see the method) | +-15 % |
| 196 | Lantern diameter (porch pair) |  | 0.95  |  | EST | +-15 % |
| 197 | Lantern drop below the eave beam |  | 0.55  |  | EST | +-15 % |
| 198 | Forecourt depth |  | 11  |  | EST | +-15 % |
| 199 | Forecourt slab |  | 0.6  |  | EST | +-15 % |
| 200 | Forecourt fall to the street |  | 0.006 ratio |  | EST | +-15 % |
| 201 | Cover tile diameter | 0.16 | 0.16  | +0 | ASK (Asuka-type maru-gawara) | +-0.02 m |
| 202 | Tile row pitch | 0.3 | 0.3  | +0 | ASK | +-0.03 m |
| 203 | Tile course | 0.25 | 0.25  | +0 | ASK | +-0.03 m |
| 204 | End disc diameter | 0.17 | 0.173  | +0.003 | ASK; Tang discs 11.7-14 cm (REFS 4.4) are smaller | +-0.02 m |
| 205 | Drip tile apron depth |  | 0.13  |  | EST | +-15 % |
| 206 | Ridge body height (main roofs) |  | 0.8  |  | EST | +-15 % |
| 207 | Chiwei height (wing ridges) | 1.9 | 1.9  | +0 | EST: about 2.4 x the ridge body, as Toshodai-ji (REFS 4.5) | +-0.4 m |
| 208 | Bracket cai, main eaves | 0.165 | 0.165  | +0 | YZ grade 5 (6.6 cun x 0.0312 m x 0.8 = 0.165 m) for a 5-bay hall | +-10 % |
| 209 | Bracket cai, lesser eaves | 0.13 | 0.13  | +0 | YZ grade 7 for lesser eaves | +-10 % |
| 210 | Bracket fen (main) |  | 0.011  |  | EST | +-15 % |
| 211 | Cap block (ludou) top | 0.352 | 0.352  | +0 | YZ: 32 fen | rule |
| 212 | Cap block height | 0.22 | 0.22  | +0 | YZ: 20 fen (ear 8, flat 4, bowl 8) | rule |
| 213 | Wall arm (nidao gong) length | 0.682 | 0.682  | +0 | YZ: 62 fen | rule |
| 214 | Long arm (man gong) length | 1.012 | 1.012  | +0 | YZ: 92 fen | rule |
| 215 | End arm (ling gong) length | 0.792 | 0.792  | +0 | YZ: 72 fen | rule |
| 216 | Small block (sandou) width | 0.176 | 0.176  | +0 | YZ: 16 fen | rule |
| 217 | Flying rafter section |  | 0.1  |  | EST | +-15 % |
| 218 | Eave rafter diameter |  | 0.13  |  | EST | +-15 % |
| 219 | Rafter spacing |  | 0.32  |  | EST | +-15 % |
| 220 | Column base plinth width |  | 1.14  |  | EST | +-15 % |
| 221 | Column base lotus petals | 16 | 16 count | +0 | TANG (inverted-lotus bases) | count unverified |
| 222 | Column entasis: top diameter / foot | 0.86 | 0.86 ratio | +0 | TANG (suozhu: upper third tapered) | +-0.04 |
| 223 | Window bar pitch | 0.09 | 0.09  | +0 | TANG (zhiling windows) | +-0.02 m |
| 224 | Window bar section (triangular) |  | 0.044  |  | EST | +-15 % |
