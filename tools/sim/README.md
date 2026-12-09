# Car physics checks (no browser)

Each script imports the real `CarPhysics` from `src/game/drive/` and steps it at 60 Hz against a
hand-made collision world, then prints what the car did. Seconds to run; use them while changing
the driving code, before the slow browser gates.

```sh
npm run sim                 # all three, about 5 s
npm run sim -- simrev       # one
```

| Script | Scenario | What to look for |
| --- | --- | --- |
| `simrev.ts` | Reverse for 1.1 s at full and at 28% engine power, straight and at full lock | `rev1_1s` at power 0.28, steer 1 stays at about 0.6 m or more: a damaged car can still back out |
| `simcol2.ts` | Driving off from three poses beside a column and a wall, one with the column inside the car's footprint | The first pose drives clear; no pose reports growing overlap |
| `simcorner.ts` | Into a corner at 45 degrees, then reverse out; then a glancing hit along a wall | "reverse out" moves away from 5.7, 5.7; the glancing car keeps its speed (about 17 m/s after 2 s) |

They print; they do not assert. The browser gate `first10` asserts the same behaviour in the game
("never stuck", "still driving after the crashes").
