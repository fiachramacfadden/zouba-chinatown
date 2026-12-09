# Interface audit

Branch `am-uifix`, from `am-integrate3` (b02b33b). Every shot is from the running game: headless
Chromium with SwiftShader, the test server (`GOOGLE_MAPS_API_KEY= GEMINI_API_KEY=invalid ZB_NO_TTS=1`,
so no 3D tiles: the built-in no-tiles city). `before-*` is b02b33b, `after-*` is this branch.

Shots: [`shots/`](shots/). `<state>-<screen>-<width>.jpg`, at 1280×720 and 1920×1080. The audit set
is made by `tools/ui/audit.mjs` (one session walks every screen); the class and Maxwell close-ups by
the same hooks the gates use. `fix-*` are the before/after pairs for each fix, cropped where the
point is small.

The bar: sleek and minimal, little text, no all-caps hairline titles, no word-heavy cards, no generic
patterns; learning opt-in and taught first; nothing that forces pronunciation.

## The three known bugs

### 1. The class word card covered the whiteboard (fixed)

| before | after |
| --- | --- |
| ![](shots/fix-class-before.jpg) | ![](shots/fix-class-after.jpg) |
| ![](shots/fix-class-before-1920.jpg) blank board at 1080p | ![](shots/fix-class-after-1920.jpg) |
|  | ![](shots/fix-class-after-card1.jpg) first card: docked clear of the board and the class bar |

**What it was.** The class anchored its word card to a world point 1.45 m beside the board and the
card centred itself *above* that point. How much of the board that hid depended on the camera the
class picked: on the street by Maxwell the third card (我叫) sat on the board's title, at other spots
it covered the writing. Behind that there was a second fault: the board was **blank**. Only 上课！
showed; no word the teacher wrote ever reached the screen. The GPU memory pass
(`GameEngine.releaseStaticTextureCopies`, run 15 s and 60 s after warm-up) frees the page's copy of
every static canvas once it is on the GPU, and the board's canvas looked static. A class on screen
at either moment lost its canvas (set to 0×0), and every later `write()` drew into nothing. On a fast
GPU that takes a class opened in the first minute of play; where warm-up runs long (software GL, a
weak GPU) it is likely.

**Fix.**
- `wordCard.show(..., { keepClear })`: a card can name world points whose on-screen area it must
  never cover. It then docks beside that area (the side with room, clear of faces, the player and the
  top HUD), else above or below it (`placeClear` in `src/ui/anchor.ts`). The class passes the
  board's corners (`Whiteboard.corners()`), every frame, so it holds at any camera and screen size.
- The board's texture is marked `userData.live`; `gpuMemory.releasable()` never takes a live canvas.
- `tests/lessons_check.mjs` now fails if the card overlaps the board (`__class.boardRect()`).

### 2. White discs at the Maxwell counters (fixed)

| before | after |
| --- | --- |
| ![](shots/fix-steam-before.jpg) the hall's sphere puffs (dressing not built yet) | ![](shots/fix-steam-after.jpg) |
| ![](shots/fix-steam-dressing-before.jpg) the close-up dressing's sprites | ![](shots/fix-steam-dressing-after.jpg) |

**What they were.** Steam. Two systems drew it:
- the hall's own puffs (`maxwellHall.ts`): 121 untextured `MeshBasicMaterial` spheres at one opacity.
  A flat translucent sphere is a disc with a hard edge. The close-up dressing hides them, but only
  once the GPU warm-up has finished and the dressing is built; before that (and whenever the dressing
  is not up) they were all there, 121 draw calls of them;
- the close-up dressing's sprites (`hawker/steam.ts`): a texture of nine large overlapping radial
  blobs, near-opaque in the middle, spun at random. On the pale tiled walls each puff read as a bright
  round disc, and the blobs ran past the quad's edge.

Not a missing texture or a sampler limit: both materials are what they were written to be.

**Fix.** The hall's steam now uses the dressing's instanced sprites (one draw, `city.hallSteam`).
The sprite is a ragged column of small faint blobs that stays upright and sways, at a lower peak
alpha, and fades to nothing inside the quad.

### 3. Minimap: option A (done)

| before | after |
| --- | --- |
| ![](shots/fix-minimap-before.jpg) | ![](shots/fix-minimap-after.jpg) |
| ![](shots/fix-minimap-maxwell-before.jpg) | ![](shots/fix-minimap-maxwell-after.jpg) |

`ViceMiniMap.tsx` carried three palettes "while the look is being chosen": `dark` (default), `a`
("the same, roads a step lighter, and lanes with them, so streets read at a glance") and `b` (light).
Option A is now the only look; the chooser (`?map=`, `localStorage zb.map`, `window.__map`) is gone.
Two faults in the same file, fixed with it:
- side-mission diamonds pinned to the rim piled onto each other and onto the N; now a pinned blip
  claims its place (goals first) and one that would only land on another waits until it is in view;
- place captions ran off the ring ("黄老师 · Maxw"); a caption now sits under, over or beside its
  blip, whichever fits inside the ring, shortened with an ellipsis if none can.

## Screen by screen

Worst first within each screen. **Fixed** means in this branch, with the after shot; **left** is in
the list at the end.

| Screen | Shots | Found | Done |
| --- | --- | --- | --- |
| Title | `*-title-1280/1920` | At 1920 the wordmark grows to 124 px but the line under it (17 px) and the Start button (48 px tall, 16 px text) did not: a giant title over a chip. Credits link 13 px. | **Fixed**: line, button and its 走吧, and Credits scale with the screen (`clamp`). |
| Loading | `*-loading-*` | Clean: wordmark, one bar, one stage line, the rotating word. | — |
| HUD | `*-hud-*` | Clock 13 px in 74% grey: over a bright sky it all but vanished. The street name (bottom right) did not grow at 1080p while the clock, money and map did. Minimap: see bug 3. | **Fixed**: clock white, 14 px, 600; the street/phone corner takes the same quiet scale as the other corners. |
| Opening (黄老师's 走 card) | `*-opening-*` | One card, one note, Enter or WASD: good. The W A S D keycaps are faint grey on the road. The card sits on the player's legs (bottom-centre is where the third-person player stands). | Left (see below). |
| Subtitle | `*-subtitle-*` | Good: name, line, target pinyin only over the target, halo on the world. At 1080p it stays 720p-sized. | **Fixed** with the type scale (tokens step up from 1600×960). |
| Word card | `*-wordcard-*` | Good: hanzi, pinyin, English, Space to hear, one action. | Type scale. |
| Choice | `*-choice-*` | Three options and the question: good. But it always sat 168 px up (room for a subtitle), on the player's torso, while every other bottom card sits at the bottom. | **Fixed**: on the docks' baseline when no line is up, lifted over the subtitle when one is. |
| Phone | `*-phone*` | Words icon said **0/40** (the old vocab list) while the app opened on **2/643**. Words app had a **"Say new words aloud" switch, on, that nothing reads** (audio only plays when asked): it told the player audio would auto-play. Settings said **"Speak to unlock"**, but nothing ever needs speech (every card has Skip/Enter). Map list is two lines a row, fine. | **Fixed**: the icon shows words met; the dead switch is gone; the setting reads "Learn to unlock", and toggling it no longer announces "speak Mandarin to unlock actions". |
| Journal (J) | `*-journal-*` | Today's three goals with hairline progress, one accent button. Good. | Type scale. |
| Badges (B) | `*-badges-1280` | One earned badge and 32 grey silhouettes, 13 of them identical empty circles: a grid of nothing. The empty state said "Say a word out loud to earn your first", but badges come from learning. | **Fixed**: the copy. The grid is left. |
| Controls (/) | `*-controls-*` | A clean key list in four tabs. Good. | Type scale. |
| Mission card | `*-mission-*` | Kicker, two-line brief, the words to listen for, 好 and ×. Within budget. | Type scale. |
| Ordering | `*-order-*`, `*-maxwell-*`, `fix-hint-*` | White discs (bug 2). Menu sheet 360 px at 1080p: small. At the stall, a world hint (● Q) sat on the E/R/G prompt's text; the prompt itself is three lines over the stall's own price list. | **Fixed**: discs; sheets widen with the type scale; hints step aside for any action prompt. Prompt length left. |
| Stall signs (in the world) | `fix-sign-*` | The sugarcane stall's price board printed "Chrysanthemum" into its $1.50. | **Fixed**: a long name is set narrower (full height) to fit beside its price. |
| Lesson card, quiz | `*-lesson-*`, `*-quiz-*` | 车 card then four characters: clean, taught before tested. | Type scale. |
| Class | `fix-class-*` | Bug 1, and the blank board. | **Fixed**. |

Motion: entries use one ease (`--zb-ease`) at 200 ms in and 140 ms out; nothing bounces or wiggles. No
all-caps titles, no glass blur, no gradients other than the title's scrim and the loading sweep. Radii
come from three tokens (7, 14, 20).

## Gates

Run under SwiftShader (no GPU here), so frame-rate and timing checks cannot hold; every gate was run on
this branch and on the baseline under the same load, and a failure counts against this branch only
if the baseline passes it. `tests/ui_check.mjs` and `tests/lessons_check.mjs` launch Chrome without the
software-GL flags, so on a machine with no GPU they need `ZB_CHROME` pointed at a wrapper that adds
`--use-angle=swiftshader --enable-unsafe-swiftshader` (otherwise they wait forever for the page).

| Gate | this branch | baseline (b02b33b) | |
| --- | --- | --- | --- |
| `boot` | pass | — | |
| `story` | **pass, 54/54**: all six chapters | pass, 54/54 | |
| `ui` | 48 pass, 18 fail | 48 pass, 18 fail | the same 18: Enter timing on subtitles, and the class (it takes minutes to set up here) |
| `lessons` | 15 / 15, then a protocol time-out in the class | 14 / 17, the same time-out | |
| `order` | "card closed early", then a protocol time-out | the same | |
| `openA` | 12 / 9 | 12 / 9 | identical lists |
| `openB` | 8 / 9 (re-run) | 8 / 9 | identical; the first run on this branch reached one more step and missed a 1.8 s wait |
| `openD` | 25 / 30 (re-run) | 25 / 30 | identical; the first run missed one taxi turn at ~2 fps |
| `openC` | 11 / 13 | 11 / 13 | identical |
| `first10` | 18 / 25 | 18 / 25 | identical (frame-rate floor and timings) |
| `missions` | 22 / 18 | crashed after 5 / 1 | known out of date (`tools/gates/README.md`) |

So nothing fails here that passes on the baseline. The checks that need a GPU (frame rates, the class
set-up inside the `ui` and `lessons` time limits) should be run once on a GPU machine before merging;
`lessons` now also asserts that the class card leaves the whiteboard uncovered. Static checks, before
each push: `tsc --noEmit`, `validate:lexicon`, `test:quiz-gate` and `npm run build` all pass.

## Left

- **Opening card**: the W A S D keycaps are faint grey on the road, and the card sits on the
  player's legs. Bottom-centre is where the third-person player stands; the dock is as low as it can
  go. Lowering the camera's look-at point while a dock is up would clear it; that is camera code.
- **Badges (B)**: 32 grey silhouettes, 13 of them identical empty circles. Show only the badges
  within reach (the next three), or a count.
- **Minimap at Maxwell**: six side-mission diamonds within 40 px of each other near the N. They are
  in range, so the rim rule does not apply. Group them (one diamond with a count) or show only the
  nearest three.
- **Stall prompt**: three lines (Start, Read the menu, Order) over the stall's own price board. One
  line (the order) with the others on R would be quieter.
- **Inline sizes**: the large-screen step covers the type tokens, sheets, the objective line and
  taunts. Other pieces that set their own px inline (the centre banner at 34 px, the speedometer, the
  phone's app grid) keep their size at 1080p; they should move onto the tokens too.
- **Speed of the class set-up**: under SwiftShader the class took 2 to 5 minutes to find its spot
  (`__classFindMs` 118 to 312 s) and the teacher's walk is frame-rate bound (her step is capped at
  50 ms). Not a UI fault, but worth timing on a low-end GPU.
- **Judging colour**: these shots are software-rendered without the 3D tiles. Layout, clipping and
  text are fair to judge from them; colour, contrast over real buildings and motion need a GPU.
