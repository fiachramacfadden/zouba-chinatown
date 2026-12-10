# Browser gates

Scripted play-throughs in headless Chrome. Each one drives the real game through its debug hooks
(`window.__zb`, `window.__prog`) and real key presses, prints `PASS` / `FAIL` lines and exits 0 only
if everything passed. Run them before merging anything that touches the game.

## Run

```sh
npm install
npm run build
npm run test:serve          # test server on a free port: no Google tiles, no Gemini, no speech
npm run gate:all            # the standard set; or: npm run gate -- openA first10
npm run test:stop
```

`npm run gate -- <names>` is `tools/gates/run.sh`. It checks that the server is serving the build in
`./dist` (so you never test somebody else's server), then runs each gate in one browser slot with a
time limit, retrying up to three times only when the browser itself dropped out. Logs go to
`$ZB_OUT/gates/logs/<gate>.log`, one line per gate to `summary.log`, screenshots to
`$ZB_OUT/gates/<gate>/`. The exit code is the number of failed gates.

## The gates

Times are for one run on an Apple-silicon laptop with a free machine; waiting for a browser slot is extra.

| Gate | Script | What it checks | Time |
| --- | --- | --- | --- |
| `boot` | `boot.mjs` | The page loads, the engine starts, nothing throws | 15 s |
| `texunits` | `texunits.mjs` | Every material in the built scene (all compiled, hidden levels included): at most 5 textures of its own (`OWN_MAX`), no program over 16 samplers (`UNITS`), no program that fails to link. The engine binds about ten per lit material; over the GPU's 16 a shader fails and draws nothing | 2 to 5 min |
| `openA` `openB` `openC` `openD` | `open.mjs <letter>` | Four open-world sessions from a fresh page: opening, teach-then-quiz, taxi and car, ordering, the learning cards, prompts | 60 to 90 s each |
| `jack_all` | `jack_all.mjs` | Every vehicle kind: the F prompt shows, F puts the player in the driving seat | 75 s |
| `learn` | `learn_check.mjs` | Approach labels, the inspect card, review, the quiz gate | 80 s |
| `order` | `order_check.mjs` | Ordering at every food stall: flow, no untaught quiz option, payment, energy, "the usual" | 135 s |
| `first10` | `first10.mjs` | The first ten minutes: title, first steps, Maxwell, carjack, drive, crash, chase, busted, taxi, bus. No page errors, no overlapping prompts, never stuck, fps above `FPS_FLOOR` (24) | 165 s |
| `bus_ride` | `bus_ride.mjs` | Board, tap, walk the aisle, sit, bell, get off; then drive the bus | 80 s |
| `lessons` | `tests/lessons_check.mjs` | The lesson flow | 60 s |
| `radio` | `tests/radio_check.mjs` | The car radio | 60 s |
| `story` | `tests/story_check.mjs` | The six story chapters through to their badges (`ONLY=3` for one) | up to 9 min |
| `tpose` | `tpose.mjs` (probe `tpose_probe.js`) | Nobody within 30 m of the camera, the player included, drawn without their animation for over a second: upper arms within 40° of horizontal and out to the side (a T- or A-pose), or all four arm bones still at the bind pose. At the spawn, on Pagoda St, after looking away and back, in and out of a car, the player hidden and shown again, and in Maxwell. A control person is put into the bind pose on purpose and must be seen | 4 min |
| `missions` | `missions.mjs` | The older side-mission flow. Out of step with the current missions: not in `all`. See below | 15 min |

`all` = everything except `boot` and `missions`.

Options: `open.mjs` `DBG=1`, `AWAIT=<ms>`; `order_check.mjs` `V=1` (print passes too); `first10.mjs`
`SHOTS=1`, `FPS_FLOOR`, `DRIVE_MS`, `CHASE_MS`; `bus_ride.mjs` `FRAMES=1`; `jack_all.mjs <vehicle name>`;
`missions.mjs <mission id...>`. `ZB_GATE_LIMIT=<seconds>` changes the time limit.

## The browser lock: `withbrowser.sh`

The game is GPU-heavy. More than three at once on one laptop and frame-rate checks start failing
for no real reason. So every browser run goes through:

```sh
tools/gates/withbrowser.sh <command...>              # waits for one of 3 slots
ZB_EXCLUSIVE=1 tools/gates/withbrowser.sh <command>  # waits for all 3: for fps, frame time, memory
```

A slot is a directory (`$ZB_LOCK_DIR`, `.2`, `.3`) holding the owner's PID. It is released when the
command ends, reclaimed if the owner died, and force-freed after 45 minutes. An exclusive run
announces itself first so ordinary runs hold back and cannot starve it. Everyone sharing a machine
must use the same `ZB_LOCK_DIR`.

## The test server: `serve.sh`

`serve.sh start` picks a free port from `ZB_PORT` up, starts `dist-server/index.js` with

```
GOOGLE_MAPS_API_KEY=  GEMINI_API_KEY=invalid  GOOGLE_PLACES_API_KEY=  ZB_NO_TTS=1
```

and writes `server.pid`, `server.port` and `server.log` to `$ZB_OUT`. With no maps key the game uses
its built-in no-tiles path; with an invalid Gemini key every AI call fails fast and the offline
paths run. `serve.sh stop` stops that one process by PID.

## Known state

- `missions.mjs` follows the mission flow as it was before the story rewrite and fails on the
  current game (about 1,700 FAIL lines, the same from the original script on the same build). The gate for today's missions is being rewritten on the story branch; replace this
  file with that one when it lands.
- A gate that fails should be run once more on a quiet machine before it is believed: frame-rate
  and timing checks are sensitive to whatever else is running. Never loosen a check to get a pass.

## Adding a gate

Import `CHROME`, `ANGLE`, `url` and `outDir` from `../lib/env.mjs` (or `launch` from
`../lib/play.mjs`), launch headless with `--mute-audio`, print `PASS` / `FAIL` lines, exit non-zero
on any failure, and add one line to the `case` in `run.sh`.
