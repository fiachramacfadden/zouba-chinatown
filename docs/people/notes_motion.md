# Hero person: motion and life (stage 6)

Code: `src/game/people/hero/heroLife.ts` (class `HeroLife`, made by `loadHero`, run by `hero.update(dt)`),
`heroGait.ts` (gait table, leg solve), `heroSpeech.ts` (pinyin to mouth shapes).
Sheet: `docs/people/shots/hero/hero_motion.jpg`.

```sh
node tools/people/motion_measure.mjs walk          # gait numbers -> out/hero/motion_walk.json
python3 tools/people/motion_shots.py               # shots/motion.json and sheets/hero_motion.json (with the numbers)
node tools/people/motion_capture.mjs motion        # like capture.mjs, but the page does not reload under it
python3 tools/people/sheet.py hero_motion
python3 tools/people/motion_strip.py motion walk   # any strip as one image, for looking
```

## What the game calls

| Call | What it does |
| --- | --- |
| `hero.life.walkSpeed('walk')` | m/s to move her at while the walk clip plays, so the planted foot stays put (1.00 for the auntie) |
| `hero.life.gait` | `GaitStyle`: stride, armSwingL/R, sway, lean, cadence, footLock, sole (sandal thickness in metres: raises her by it) |
| `hero.life.lookAt(vec3 or null, { face })` | gaze target in the world (kept by reference); null lets attention wander; `face` reads it as a face |
| `hero.life.setMood('smile' or weights, amount)` | names in `MOODS`: rest, smile, smileOpen, concern, browsUp, listening, thinking, doubt |
| `hero.life.say('ni3 hao3, chi1 bao3 le ma?', { rate, effort })` | speaks the line; returns seconds; `onSyllable(i, text)` fires per syllable; `speech.syllables` has the times |
| `hero.life.voiceLevel = 0..1` | loudness of recorded audio: scales the jaw of a spoken line, or drives the mouth alone when there is no text |
| `hero.life.setLight(0..1)` | pupils |
| `hero.life.blink()` | now |
| `hero.life.handBusy.L = true` | leave that hand's fingers alone (a hand closed on a handle) |
| `hero.life.breathLevel` | 0 out .. 1 in, for cloth or a chest shape |
| `hero.life.clipQuaternion(bone, out)` | the mixer's rotation of a bone this frame, before life's additions |
| `hero.life.reset(seed)`, `enabled` | repeatable runs; off |

## How it stays out of the way

After the mixer, life adds to bones and to expression shapes. three.js's mixer only rewrites a bone when its track
value changed, so anything additive would pile up on a paused clip or a constant track. Life therefore remembers the
value it last wrote for every bone and shape: if the value is still its own, it goes back to the value underneath
before adding; if someone else wrote, that is the new value underneath. Code that poses bones after life in the same
frame must write absolute rotations (or start from `clipQuaternion`), not multiply what it finds.

## Gait, measured

The crowd's walk clip on her legs: cycle 1.20 s, the planted foot stands still at 1.12 m/s, but it wanders 65 mm per
stance and the sole sits between 31 mm under and 32 mm over the floor while planted (the clip was made for other
proportions). `GaitTable` samples the clip once on her skeleton, finds each stance (from the heel stopping its travel
forward to the ball of the foot stopping its travel back), and stores per phase the correction that holds the contact
point (heel, then ball) on a floor moving at one speed and level with it; a two-bone solve applies it and the hips
follow by the mean correction. Left over: 2.0 mm of slide, 0.3 mm of height. Her style (stride 0.92, cadence 0.97,
arm swing 0.72, a little more sway and lean) gives 1.00 m/s, 97 steps a minute, 0.62 m a step. The jog is measured
(2.17 m/s as recorded) but not foot-locked.

## Workshop flags (`spec.flags`, read by `applyShot`)

`life` (false = off), `seed`, `sim` (seconds to run before the frame; use this, not the spec's own `life` field, which
the viewer runs before the flags are read), `gaze` ([x, y, z] or "camera"), `face`, `steady`, `mood`, `moodAmount`,
`say`, `sayT`, `rate`, `blink` (seconds into a blink), `light`, `floor` (ground marks moving at walkSpeed), `gait`
(style overrides), `measure`.

## Wanted from the asset build

- Split smile: `smileL`, `smileR` (the unit `mouth-corner-puller` masked to each half with a soft midline) so a smile
  can be lopsided; and a `cheekUp` shape (lower lid and cheek rising with the smile).
- `browOuterUpL/R` from `eyebrows-left-extern-up` / `eyebrows-right-extern-up`; `lipsOut` from `mouth-eversion`;
  `nostrils` from `nose-left-dilatation` + `nose-right-dilatation`; `mouthSide` from `mouth-part-later`.
- A `breathe` shape on the body and the blouse (chest and belly out by a few millimetres) to follow `breathLevel`.
- Brow shapes are weak at weight 1 (life drives browsUp at 1.25 and concern's inner brow at 1.4).
- The left wrist is twisted in the idle clip on this rig (palm turned forward).
