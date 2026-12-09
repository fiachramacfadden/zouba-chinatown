# Hero brief: rain, wet surfaces and standing water

**Ledger row:** score **1/10**, priority 108 (screen time 3 x closeness 4 x gap 9), **unowned**.
Sheets: `docs/playbook/shots/audit/sky_light.jpg` and `seasonal.jpg`. Switch: `heroRain`.

## Why

The game follows live Singapore weather (`src/game/env/liveWeather.ts`): afternoon showers are frequent, so
players will see rain often. In the audit, `?wet=1` (and `window.__nightP.z = 1`) produced frames we could
not tell from dry ones on road, kerb and Pagoda St, by day and night. There is no falling rain at all.

Gaps, worst first:
1. With `?wet=1` road, kerb and paving look identical to dry in the captures: no darkening, gloss or
   puddles. **Prove the existing effect on a GPU first** (`src/game/worldAO.ts` `WET`, around 185-200):
   if it is present but too weak, recalibrate against the reference; if it is missing on these materials,
   find why.
2. No falling rain, splashes, drips from five-foot-way eaves, or run-off along kerb channels.
3. Sky and light do not change with rain (overcast, soft light, grey-white sky).
4. No wet facades, umbrellas, people changing behaviour, or night reflections of signs and lamps.

## Scope

In: one weather state, **"steady afternoon shower"**, done fully: the wet look of every ground material
(asphalt, herringbone pavers, kerb, five-foot-way tiles, drain covers), puddles in the real low spots (kerb
channel, sunken pavers, around drains), falling rain (streaks lit by the scene, thicker near light),
splash and ripple on puddles, drips off eaves and canopies, run-off in channels, wet darkening on walls
below eaves, overcast sky and soft shadows (coordinate with `am-realism`), people with umbrellas or walking
in the five-foot ways (coordinate with the crowd brief), and the screen-space reflections of signs and lamps
in wet ground at night.

Out: thunderstorms, flooding, wind damage.

## References

Have: `set7/street/Bury_Road,_Singapore_(2025)_wet.jpg`, `set7/street/Singapore_Street.jpg` (heavy rain on a
shophouse street), `set7/street/Light_trails_at_night_-_Chinatown_-_Singapore.jpg` (wet night reflections).

Still missing: Chinatown in rain at street level by day and by night (Pagoda St, SBR), puddles on
herringbone pavers, water running in a kerb channel and into a grating, drips from a five-foot-way eave.
Ask the owner for phone photos and 10 s videos during a shower.

## Measure first

| What | How |
|---|---|
| Wet albedo darkening per material (asphalt, pavers, tile) | dry vs wet photos of the same surface; luma ratio |
| Wet roughness (specular highlight width) | photo of a lamp reflection on wet asphalt |
| Puddle coverage share by surface | rectified photos |
| Drop streak length on a 1/60 s exposure, density | video frames |
| Sky luminance and colour during rain | photo; feed the `am-realism` sky |

## Build

- Wetness as a per-material response (porosity: pavers darken more than asphalt), with puddle masks from
  real low spots (heightfield from the ground meshes plus authored dips at kerb channels and drains).
- Rain as GPU particles in a camera-local volume, occluded by roofs and canopies using the existing
  height field (`zbWao` in `worldAO.ts`), lit by scene lights at night.
- Ripples and splashes as small normal-map animations in puddles, splash sprites on hard edges.
- Eave drips as instanced streak lines along roof edges; channel run-off as a flowing normal map.
- Materials: shared ripple atlas and splash atlas (at most 3 textures each).

Budget share: low 20 MB (wet look only, no particles), medium 50 MB, high 80 MB; GPU under 1.5 ms on
medium.

## Audit views

```json
{"n":"hero_rain_road","x":-9.5,"z":4.5,"hdg":223,"pitch":-5,"wet":1},
{"n":"hero_rain_pagoda","x":36,"z":277,"hdg":-61,"pitch":2,"wet":1},
{"n":"hero_rain_night","x":36,"z":277,"hdg":-61,"pitch":2,"wet":1,"night":true}
```

Run with `ZB_QUERY=wet=1` (and `weather=rain` once the brief adds rain to it) on a GPU and SwiftShader.

## The hero method for this run (do not skip any step)

1. **One element per run.** Only the class named above. Anything else you notice goes in the run's
   "still differs" list or a note for the ledger, not into code.
2. **References before modelling.** Work from the look-only sets on `refs-lookonly`
   (`git worktree add /tmp/refs origin/refs-lookonly`; read `REFS.md` and each folder's `SOURCES.txt`).
   Never commit a photo; crops inside review sheets are fine. Where the sets lack a view you need, list it
   under "References still missing" in your first sheet and ask the owner for phone photos; do not model from
   memory.
3. **Measure, then build.** Scale each photo by something of known size in the same plane (door 2.1 m,
   five-foot way 1.5 m minimum depth, kerb 0.15 m, adult 1.6-1.75 m, LTA lane 3.0-3.4 m, paver 0.2 x 0.1 m).
   Record every number the model uses in one table (value, photo, method, error) next to the code and in
   your docs folder. Two photos per number where possible.
4. **Real geometry** for everything a person would notice at the closest camera distance (0.75 m in
   five-foot ways, 1.6 m in conversation, 3.7 m chase): edges, rims, seams, fixings, thickness. No painted-on
   depth for anything that casts a shadow at that range.
5. **Authored PBR materials.** Albedo, normal, ORM (occlusion, roughness, metal), plus at most two more
   maps: **at most 5 own textures per material**. Bake them in code (`tools/workshop/bake.mjs` with a
   recipe under `tools/workshop/bake/recipes/`), write a half-size `.lo` copy for the low tier, and author
   wear from the references (where dirt collects, what fades, what chips), not from generic noise.
6. **Levels of detail.** At least three levels with switch distances measured on screen (the hero level
   only where the camera really gets close). The low tier never builds the hero level. Record triangles,
   draw calls and texture MB per level on the LOD sheet.
7. **Opt-in switch.** Behind `?heroRain=1` or `localStorage['zb.heroRain'] = '1'`, default off, the old path
   untouched, until the owner accepts the sheet. Then the switch flips to default on in a separate commit.
8. **Memory budgets.** Whole game, page plus GPU: **low 1.2 GB, medium 2.5 GB, high 4 GB**
   (`docs/perf/BUDGETS.md`). This element's share is given below; measure with `npm run perf:mem` before
   and after, per tier, and put both numbers on the sheet. If a tier goes over, cut on low first.
9. **Side-by-side sheets with numbers.** JPEG under 600 KB in your docs `shots/hero/` folder: game frame
   beside the reference at the same framing (use `tools/audit/capture.mjs` with the views below so the
   ledger can re-score it), a close-up under raking light, the LOD strip, the numbers (sizes, counts, MB,
   draw calls, frame cost), and a **"still differs" list, worst first**. Push each stage with its sheet.
10. **Done** means: the ledger framing scores **7 or more** when judged by someone who did not build it,
    every number is inside budget on all three tiers, `npx tsc --noEmit -p .`, `npm run build` and
    `npm run gate:boot` pass, and the row in `docs/playbook/HYPERREAL_LEDGER.md` (via
    `docs/playbook/shots/audit/audit.json`) is updated with the new score, sheet and remaining gaps.

## Stages and sheets

1. GPU proof of the current wet effect: dry/wet pairs sheet with luma numbers. 2. Calibrated wet
materials and puddles. 3. Falling rain, drips, splashes. 4. Sky and people coordination; night sheet.

## Where this sits

Ranked in `docs/playbook/HYPERREAL_LEDGER.md` (audit of 2026-12-09). Re-score the row there when a stage lands.
