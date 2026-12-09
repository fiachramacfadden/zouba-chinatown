# Atmosphere sheets (branch `am-atmosphere`, 2026-12-09)

Game frame (before = `am-realism` + `am-heroground`; after = the same with `?atmo=1`) beside the dated reference
photograph from `origin/refs-lookonly` set7 (look-only, never committed; drawn into the JPEG only). SwiftShader,
tier high unless named, 1280 x 800, no Google tiles, `heroGround=1`. Scores on the ledger scale (10 = a viewer
cannot tell the game from the photo), set harshly, judged on the whole frame.

| Sheet | Rows |
| --- | --- |
| `atmosphere_rain.jpg` | rain by day on Pagoda St and South Bridge Rd; a drying road |
| `atmosphere_night.jpg` | Pagoda St dry and in rain, Smith St, a five-foot way, New Bridge Rd in rain from 7 m |
| `atmosphere_tiers_drawcalls.jpg` | the same night-rain view on low / medium / high; the hero ground's wet mode before and after the draw-call fix |

## Scores against the ledger rows

| Ledger row | Before (audit) | Now, with `?atmo=1` | Gap to 10 | Worst remaining |
| --- | --- | --- | --- | --- |
| 18 Rain, wet surfaces and standing water | 1 | 4 (day rain), 3 (night rain) | 6-7 | empty streets with no umbrellas; falling rain hardly reads in a still; no run-off, debris or downpipe outflow; no wet-night reference photo to check reflections against |
| 25 Night and street lighting (atmosphere share) | 2 | 3 | 7 | saturation 94 against the photo's 201; stall goods blown white; streets empty; no traffic lights on the roads |
| 21 Sky and clouds (rain only) | 3 | 4 in rain | 6 | the rain sky is the photographed cumulus under a grey veil, not a cloud deck |
| 33 Steam, smoke and small particles | 1 | 1 (unproven) | 9 | the steam code runs (128 wisps live at Maxwell) but no wisp is visible in the Maxwell captures by day or night: too faint against the lit stalls, or hidden inside the stall volumes; not fixed in this run. No incense, exhaust or drain steam |

Means: rain sheet 3.3 / 10, night sheet 2.6 / 10. Nothing here reaches the 10 the owner asks for; these are
progress markers.

## References still missing (ask the owner for phone photos and 10 s videos)

- Chinatown in rain at street level, by day and by night (Pagoda St, South Bridge Rd, Smith St): the only rain
  photos in the set are Bury Rd (not Chinatown) and an undated shophouse street.
- A street drying after a shower (patches, steam off the road), same spot at 0, 10 and 30 min.
- Puddles on the herringbone pavers; water in a kerb channel running into a grating; drips off a five-foot-way eave.
- Night photographs outside the CNY season (the set's night photos of Pagoda St, Smith St and New Bridge Rd are
  all from CNY, so their lanterns cannot be matched in December, correctly).
- Steam over a hawker stall and a kopitiam counter.
