# Trial integration: am-integrate2

Date: 2026-12-08. Branch `am-integrate2`, created from `origin/am-integrate` (9cece70).
Checks used: git, TypeScript and the build only. No browser or WebGL run was made.

## Merge order and result

Each branch was merged with `git merge --no-ff origin/<branch>`. No merge was aborted.

| # | Branch | Result | Conflicted files |
|---|---|---|---|
| 1 | am-tooling | merged cleanly | none |
| 2 | am-smooth | merged with resolutions | `src/game/GameEngine.ts` |
| 3 | am-realism | merged with resolutions | `src/game/GameEngine.ts` |
| 4 | am-world | merged with resolutions | `public/data/open/SOURCES.md`, `src/game/civicLandmarks.ts` |
| 5 | am-shops2 | merged with resolutions | `CREDITS.md`, `public/data/open/SOURCES.md` |
| 6 | am-landmarks | already up to date: its tip is an ancestor of am-realism, so step 3 brought it in. No merge commit. | none |
| 7 | am-facades | merged cleanly | none |
| 8 | am-ui | merged with resolutions, plus one follow-up fix | `package.json`, `src/game/GameEngine.ts`, `src/game/peopleLook.ts` |
| 9 | am-playbook | merged cleanly (docs only) | none |
| 10 | am-accuracy | merged cleanly (docs only) | none |

## Resolutions

am-smooth
- `src/game/GameEngine.ts` (top-level helpers): kept am-smooth's `MIRROR_SCALARS` / `MIRROR_COLORS`; dropped `sanitizeRootMotionClip`, which am-integrate had removed with the Ready Player Me rigs and nothing calls.
- `src/game/GameEngine.ts` (avatar load): kept am-integrate's Rocketbox-only path (no `loadRigs` / `useRigs` / `loadRpmExtra`, which no longer exist) and added am-smooth's `rbHd.max = TIER_SETTINGS[tier].hdPeople`.

am-realism
- `src/game/GameEngine.ts` (avatar load): both sides set `rbHd.max`; took am-realism's null-guarded line.

am-world
- `public/data/open/SOURCES.md`: kept both sides (am-realism's texture, lantern, paver and landmark sections, then am-world's kopitiam, wedge and named-building sections).
- `src/game/civicLandmarks.ts`: kept both imports (`masjidJamae` from am-realism/am-landmarks, `peoplesParkComplex` from am-world).

am-shops2
- `CREDITS.md`: kept both sections (landmark statuary, then hawker props and shop rooms).
- `public/data/open/SOURCES.md`: kept the landmark-assets paragraph that am-shops2's side lacked.
- `src/game/peopleSprites.ts`: deleted by the merge with no conflict and still deleted at the tip. One shader comment in `src/game/facadeKit.ts` still names the file; no code imports it.

am-ui
- `package.json`: kept am-tooling's gate/shots/perf/sim scripts and added am-ui's `test:word-budget`.
- `src/game/GameEngine.ts` (import): kept the crowd imports (`RB_POOL`, `RbMakeOpts`) and added `teacherLook`; did not re-add `dressHuman`, which no longer exists.
- `src/game/GameEngine.ts` (story NPC spawn): kept the crowd options (`keepArchetype`, `at`) and added am-ui's `teacher` look.
- `src/game/GameEngine.ts` (frame loop): kept both calls, `updateSightLine()` then `applyLearnShot()`.
- `src/game/peopleLook.ts` (`Look`): `special` is `'hongle' | 'teacher'`, and the crowd fields `child` and `body` stay.
- `src/game/peopleLook.ts` (height): added the teacher's 1.58 m to the line that also handles children.
- `src/game/peopleLook.ts` (dressing): kept the crowd block (glasses, work clothes, backpack, school) and added the teacher block (head, lanyard) after it.
- Follow-up fix, not a conflict: `src/game/crowdCatalog.ts`. am-ui reserves the body `Business_Female_03` for the teacher, but the crowd catalog listed it as a street body and did not always load it on lower tiers. It is now `roles: ['story'], street: false` and in `RB_REQUIRED`, the same treatment as the other story character. Effect: one fewer body in the street pool.

## Ownership check against the agreed rules

Compared with `git diff --stat` at the final tip:
- `src/components`, `src/ui`, `src/story`, `src/missions`, `src/lessons`, `src/App.tsx`, `src/index.css`: identical to am-ui.
- `src/game/shopRooms`: identical to am-shops2.
- `src/game/facadeKit.ts`, `src/game/shophouses.ts`, `src/game/shopfrontArt.ts`: identical to am-facades.
- `src/interiors/missions.ts`: am-ui's version (differs from am-shops2's).

am-facades already contained am-shops2, am-world and am-realism, which is why it merged with no conflicts.

## Check results

`npm ci` ran once before the first merge. After every merge: `npx tsc --noEmit -p .`, `npm run validate:lexicon`, `npm run test:quiz-gate`, `npm run build`.

| After | tsc | lexicon | quiz gate | build |
|---|---|---|---|---|
| base (am-integrate) | ok | OK, 638 entries | OK, 837 generators, 1188 mission asks | ok |
| am-tooling | ok | OK, 638 | OK, 837 / 1188 | ok |
| am-smooth | ok | OK, 638 | OK, 837 / 1188 | ok |
| am-realism | ok | OK, 638 | OK, 837 / 1188 | ok |
| am-world | ok | OK, 639 | OK, 855 / 1188 | ok |
| am-shops2 | ok | OK, 639 | OK, 855 / 1188 | ok |
| am-landmarks | no change, not re-run | | | |
| am-facades | ok | OK, 639 | OK, 855 / 1188 | ok |
| am-ui | ok | OK, 642 | OK, 791 / 420 | ok |
| am-playbook | ok | OK, 642 | OK, 791 / 420 | ok |
| am-accuracy | ok | OK, 642 | OK, 791 / 420 | ok |

Notes
- The quiz-gate drop at am-ui (855 to 791 generators, 1188 to 420 mission asks) comes from am-ui itself: am-ui alone reports 773 generators and 420 asks, and the merged tree adds am-world's 18.
- `npm run test:word-budget` (new with am-ui) passes: 788 strings within budget.
- The build prints only the existing chunk-size warning.
- The browser gates (`npm run gate*`, `tests/*.mjs`, shots, perf) were not run.

## Needs a browser to verify

- Shop rooms: do am-shops2's rooms and the people in them appear behind am-facades' glass, on every shop type, with no painted people left in the window layer.
- Keong Saik wedge: do its dining bays report openings to the shop-room system, and does the room line up with the shell.
- Missions gate (`npm run gate:missions`) and `tests/story_check.mjs` against am-ui's story runner. The gates come from am-tooling and were written before am-ui's mission changes (1188 asks down to 420).
- The teacher: does she load as `Business_Female_03` with long hair and lanyard on all three graphics tiers, and does the crowd never wear that body.
- Teacher's class camera: `applyLearnShot()` now runs after `updateSightLine()`; check the staged shot and that sight-line fading still follows the camera.
- Story NPCs: they now pass `keepArchetype` and a position to the crowd picker; check the named characters keep their intended look.
- Close-up people: `hdPeople` cap from am-smooth with the crowd pool (2048 px bodies limited per tier).
- am-smooth's material mirrors and shader guard with am-realism's lighting, paving, signs and lamp posts: no missing or black materials, no shader compile errors in the console.
- Temples and the mosque (am-landmarks through am-realism) beside am-world's named buildings and skyline: no overlap or z-fighting along South Bridge Rd and Eu Tong Sen St.
- Awnings and upper windows from am-facades against am-realism's street signs and lamp posts: no clipping.
- am-ui's 2D interface over the merged world: phone, map, lesson and mission panels open and close, and the word-budget strings fit on screen.
- Frame rate and memory against `docs/perf/BUDGETS.md` (`npm run perf:*`).
- All other gates: boot, open A to D, jack, learn, order, first10, bus ride, lessons, radio.
