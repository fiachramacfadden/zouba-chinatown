# Hero brief: UI in the world (spot rings, prompt tags, speech bubbles, plaques, beacons)

**Ledger row:** score **2/10**, priority 128 (screen time 4 x closeness 4 x gap 8), **unowned**.
Sheet: `docs/playbook/shots/audit/distance_ui.jpg`. Switch: `heroWorldUi`. (The minimap is excluded.)

## Why

The learning game needs cues, but the cues are drawn into the street as game UI: flat translucent rings
on the ground (`src/game/GameEngine.ts` around 1411-1438, `RingGeometry` 0.65-0.82 m, MeshBasic, opacity
0.42), floating prompt tags over walls ("Learn 握手", "Tone duel"), comic speech bubbles drawn on top of
everything (`src/game/chaos.ts` `say` around 1374), a box taxi beacon (GameEngine around 1881) and canvas
collectible plaques (`src/game/collectibles.ts`). Any of these in frame makes the frame a game.

Gaps, worst first:
1. Spot rings and floating prompt tags are flat UI painted into the street.
2. Speech bubbles are comic overlays.
3. Collectible plaques are canvas squares without thickness, fixings or wear.
4. Prompt tags float through walls and stalls.

## Scope

In: replace each in-world cue with a **diegetic** equivalent that looks real in a photo, keeping the
gameplay readable:
- Spot rings: the person or stall itself signals (the hawker waves, a stall's menu board lights, a person
  looks at the player and nods); a subtle light-cone or chalk-mark is the last resort.
- Prompt tags: move into the HUD layer (screen-space, not in the world), anchored to the target but never
  rendered as an object in the scene.
- Speech bubbles: HUD subtitles near the speaker with a speaker marker; lips and gestures in the world.
- Collectible plaques: real objects: lacquered timber plaques, red-paper diamonds (斗方) with paper
  texture, paste marks, faded ink, nails and string, measured from references.
- Taxi beacon: the real roof sign of the operator (owned car model; this brief only removes the box).

Out: the HUD design itself (`src/ui/`, `src/components/`); the minimap.

## References

Have: `set4/shop_signs/*` (timber boards and red paper on doors), `set7/street/Lanterns_in_Chinatown,_Singapore.jpg`,
`taxi/taxi_*` (roof sign), `owner/*` (street sign plates).

Still missing: close-ups of red-paper 斗方 and couplets on Chinatown doors (CNY and after), lacquered wooden
plaques on temple and clan-house walls; a short owner note on which cues must stay obvious for children.

## Measure first

| What | How |
|---|---|
| 斗方 size (typical 30-60 cm square), paper thickness, paste marks | close-ups |
| Plaque sizes, frame profile, fixing | close-ups |
| How far away a cue must be readable (owner) | owner decision, recorded |

## Build

- Plaques and paper: real geometry (paper curl at corners, board bevel, nails), materials albedo, normal,
  ORM, plus an ink/wear mask: 4 textures; brush characters rendered from the bundled typefaces with
  ink spread and fade.
- Cue behaviours: hooks into the existing spot system so a target can be highlighted by behaviour, light
  or sound instead of a ring; a single accessibility setting brings back a minimal ring for those who need it.
- Opt-in `?heroWorldUi=1`; rings stay default until accepted.

Budget share: under 20 MB on every tier; zero extra draw calls when no cue is active.

## Audit views

```json
{"n":"hero_ui_ring","pre":"<spotRing pre from views.audit.json>"},
{"n":"hero_ui_plaque","x":40.8,"z":205.4,"hdg":0,"pitch":10},
{"n":"hero_ui_maxwell","x":-24,"z":-68.8,"hdg":90,"pitch":0}
```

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
7. **Opt-in switch.** Behind `?heroWorldUi=1` or `localStorage['zb.heroWorldUi'] = '1'`, default off, the old path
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

1. Inventory sheet of every in-world cue type, with screenshots. 2. Plaques and paper in the workshop
beside the references. 3. Diegetic cue prototype at Maxwell (stall-holder waves, menu lights) with a
before/after sheet. 4. All cues; the owner reviews readability with a child player.

## Where this sits

Ranked in `docs/playbook/HYPERREAL_LEDGER.md` (audit of 2026-12-09). Re-score the row there when a stage lands.
