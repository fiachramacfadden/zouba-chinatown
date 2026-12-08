# ZǒuBa 走吧: learning × game review

*Two-person expert review, 7 Dec 2026. Reviewed: `main` at f277594, branch `am-lessons` at 3b0201b, and the scripts. The fixes described here are on `am-review`.*

- **Expert A** is a language-learning scientist: SLA, Mandarin pedagogy and Singapore's language landscape. A's question: will a learner actually keep and use this?
- **Expert B** is a game designer specialising in gamified language learning and open-world feel. B's question: is this fun, and does it ever get in the way?

Everything below was traced from the code, because the game cannot render without a GPU. File and line references are to `main` unless a branch is named.

> **Note on `am-story`.** The brief asks for a review of `docs/story/HONGLE.md` on branch `am-story`. That branch does not exist on the remote: `git ls-remote` shows only `main`, `am-lessons` and `am-terrain`. Section 7 gives guidance for the story in advance instead. Re-run this part of the review once the branch is pushed.

---

## 1. Joint verdict

| | Score | In one line |
|---|---|---|
| **Fun** | **6 / 10** (7.5 with the `am-review` fixes and a money sink) | A real open-world toybox with clever "learn by doing" beats. Too many unrequested jobs and shame mechanics in the driving loop, and money has no use. |
| **Effective** | **5 / 10** on main, **7 / 10** with am-lessons merged | Strict teach-first gating and a good ordering task. On main, though, "taught" means one 0.8-second glance, the lexicon is noun-heavy, and most words get far fewer than 8 spaced encounters. am-lessons closes much of the gap. |

### Why fun is 6

**What works:**
- The GTA verbs are never gated. You can walk, run and drive from second 2 (`App.tsx:951`), steal any car (`takeVehicle`), and get chased by the police.
- The best moments put the **word after the action**:
  - 走 is learned by walking 3 m (`App.tsx:993-1003`);
  - 下车 arrives as "what you yelled as you pulled the driver out" (`App.tsx:858`);
  - "老样子 the usual" collapses a nine-screen order into three once you're a regular (`food/order.ts`). That is the Yakuza regular-customer fantasy done right.

**What drags it down:**
1. **The game drafts you into jobs you didn't ask for.** With 去 learned, any joyride turned into a taxi fare within about 9–20 s, complete with direction calls, penalties for ignoring them, and "NO FARE" shaming (`App.tsx:1585`). SMS hunts arrived mid-drive and cost face if ignored (`App.tsx:1611`). Both are fixed on `am-review`.
2. **Failure was punished socially.** Three misses in a row brought crowd laughter, a mocking call to a relative ("奶奶！有人把妈说成骂！") and a **wanted star** (`progression.ts:404`, `App.tsx:611-621`). Shame makes players stop guessing, and guessing is exactly what a learner needs to do. Fixed on `am-review`.
3. **Money has no sink.** Cash is shown as `50 + learned×25 + mastered×40 + bonus` (`App.tsx:2422`), and the only things that spend it are food and fines. 气 (energy) and 面子 (face) bars exist, but nothing reads them except food, which refills 气 for no effect. Level-ups do raise run and car speed (`LEVELS`), but invisibly.

### Why effectiveness is 5, rising to 7

**What works:**
- **The single quiz gate is excellent engineering for pedagogy.**
  - `gate.ts` plus `taught.ts` is the one path every quiz takes.
  - `test-quiz-gate.ts` proves 2,304 mission options, 13,179 ordering options and 1,356 quiz variants use only taught words.
  - A refused quiz turns into a lesson (`lessonFor.ts`).
  - This is rarer than it should be in commercial apps.
- **Food ordering is real task-based learning.** You get a menu, the right measure word, here or takeaway, a quantity, and a price you have to understand. The first time each step is shown, not tested.
- **Reviews vary the question type.** `phrasebook.ts` uses Leitner boxes (5 min, 10 min, 1 d, 3 d, 7 d, 21 d), and the review card alternates recognise, recall and listen (`LearnLayer.startReview`).
- **Speaking help is honest.** The speech grader falls back to on-device pitch-contour tone feedback with a one-line, syllable-specific tip (`speak.ts tipFor`).

**Problems:**
1. **"Taught" is one glance.** Standing within range of a thing for 800 ms (`DWELL_MS`) calls `phrasebook.markSeen`, and the gate then treats the word as taught. Passive sightings increment `seen`, but they never touch `box` or `due`. A word you have walked past 30 times is still box 0, exactly like one you saw once.
2. **The lexicon is skewed.** It has 500 entries: 217 food, 53 street, but only 9 time words and no verb category. Of a 146-word HSK 1 core list, **92 are not lexicon headwords on main**, including 你, 他, 想, 来, 说, 不, 没有, 很, 什么, 吗 and 呢. The world can name things, but it cannot help you build a sentence. am-lessons' course teaches many of these as chunks and reaches about 64 of 150 old HSK 1 words.
3. **Encounters fall short.** By am-lessons' own audit, only 31% of core words reach 8+ authored spaced encounters (median 6). Main has no such accounting at all.
4. **Output is choosing, not producing.** Spoken output is optional, which is right. But nothing asks the player to *construct* anything: no tile ordering, no pinyin typing, no "say it before you hear it".

**What am-lessons adds:** a teacher NPC, 15 task-based lessons, a tour, errands, context review moments, overheard talk, radio and graded stories. That brings the course to Nation's four strands and a credible A1-type survival kit. Hence 7 once merged.

---

## 2. Interruption audit

**Ratings:** 🔴 intrusive · 🟡 OK · 🟢 delightful.

"Fixed" means the fix is on `am-review` and listed in the commit log at the end.

| # | Surface | Trigger and frequency | Blocks input? | While driving? | Rating | Fix |
|---|---|---|---|---|---|---|
| 1 | **Approach and near labels** (`LearnLayer`, `scanner.ts`) | Scanned 4×/s. After 0.8 s near a thing: marks it taught, shows a "+$2 NEW WORD" cash pop, auto-plays TTS | No (Q opens the card) | **Yes, up to 30 km/h** | 🔴 driving, 🟡 on foot | **Fixed.** `LearnScanner.scan` returns null whenever you're driving. Backlog: make dwell autoplay opt-in (`LearnLayer` scan effect, `phrasebook.settings.autoplay` defaults to true), and adopt am-lessons' hold-to-look labels |
| 2 | **Auto taxi fares** (`App.tsx` tick, `startFareRef`) | Once 去 is learned: in **any** car, 50% chance every 6 s after 9 s of driving; re-fires 20–25 s after each fare | No, but: TTS, a taunt, two notices, an objective line, and 56 px direction calls every ~10 s. An unanswered call counts as wrong: tip cut, fail banner, −face, "NO FARE" | Yes | 🔴 **worst in the game** | **Fixed.** Fares only come in a taxi (`/taxi/i.test(t.drivingVehicleName)`). Backlog: kerb hail with "G Pick up" |
| 3 | **Shame escalation** (`App.tsx punishRef`, `progression.punish`) | 2 misses: crowd laughs. 3 misses: relative phone call, "丢脸" notice and a **wanted star** | Police chase | — | 🔴 | **Fixed.** No star, laugh or call. A supportive hint at 3 misses ("没关系 … press J to review") |
| 4 | **SMS treasure hunt** (`App.tsx` tick) | Every 150 s once 去 is learned; previously arrived mid-drive; −0.04 face when it expired | No | Yes | 🔴 | **Fixed.** Held while driving; no penalty on expiry. Backlog: opt in from the phone (Y to accept) |
| 5 | **Esc mid-mission** (`MissionLayer.tsx` capture keydown) | Any Esc while a mission ran and no mission card was open | It swallowed Esc | Yes | 🔴 bug | **Fixed.** Esc now closes the Q card, review, quiz, controls or badges first (`otherPanelOpen`) |
| 6 | **Hidden-hanzi pickup** while driving (`App.tsx` hanzi loop) | Driving over a sprite | No | Yes: a 72–150 px centre banner plus a word notice | 🔴 driving, 🟢 on foot | **Fixed.** In a car you get the chime and cash; the word card waits until you're on foot |
| 7 | **Drive-by "New word · 你好" bubble** (`App.tsx` context bubble) | Driving under 32 km/h near anyone; also during the taxi mission | G stalls the car and opens a speaking card | Yes | 🔴 | **Fixed.** Only once you know 你好, and never mid-mission |
| 8 | **Mission lines while moving**: taxi "到了" (`missions/content.ts` taxi run), chase "他跑了" | Mission beats | **Freezes all input** at speed | Yes | 🔴 | Taxi **fixed** (`stopCar` first). Chase: backlog #14 (turn it into a `ctx.callout`) |
| 9 | **Title screen** mic request and tips (`TitleScreen.tsx`) | First keypress | Browser permission dialog | — | 🔴 | **Fixed.** No mic request until you choose to speak. Tips no longer claim "you can't move until you say it" or "say it to unlock SHIFT" |
| 10 | "Didn't hear you … speak up" (`LearnLayer endSay`, `GtaTopLeftMenu`) | Silent recording | — | — | 🔴 nagging | **Fixed.** "No sound came through. Saying it is optional." |
| 11 | **Boot 走 card** (`App.tsx bootTeach`) | Once, 1.5 s after the engine is created, so it opens *behind the title* | No (`unlock-` cards don't pause) | — | 🟡 | Fire it from `TitleScreen onStart` (am-lessons' `OpeningCard` does this) |
| 12 | **Esc on a staked ChoiceCard** counts as a fail (`App.tsx` ChoiceCard `onClose`) | Any staked quiz | Paused | Busted only | 🟡, feels punitive | Backlog #12: Esc closes with no penalty |
| 13 | **Food order card** (`OrderLayer`, `orders`) | E at a counter | Paused; swallows keys | No | 🟢 as a task. The ~9 screens of the first order are heavy | Backlog #9: a "point at the menu" skip, and at most 4 new words per teach card (`hereTeachIds` teaches 6 at once) |
| 14 | **Inspect card** (Q) | Player-opened; closes when you walk 14 m away | No | No | 🟢 | — |
| 15 | **Review nudge** "N words to review · J" | At most every 4 min, 3+ words due, on foot, for 9 s | No | No | 🟡 | Every 10 min, as am-lessons does |
| 16 | **Review card** (J) | Player-opened | No | No | 🟡 | Backlog #5: a typed or spoken recall kind |
| 17 | **"Learn this first" lesson card** (`learnBus`) | A quiz with untaught words | Enter continues | Can appear when busted | 🟢: teach-first as a mechanic | — |
| 18 | **ChoiceCard quizzes**: sign, eavesdrop, tone duel, haggle | Context bubbles; duels at most every 45 s on foot | Paused | No | 🟡. The stakes text ("the shopkeeper laughs · −$5 · −面子") is still shame-flavoured | Backlog #11: replace the "laugh" stakes with in-character replies (as am-lessons' `replies` do) |
| 19 | **Notices and banners** | Many sources; 4 s; queued; held while an order card is open | No | Yes | 🟡. Can overlap a ChoiceCard (both top-centre, z-40) | Backlog #13: also hold them while `.cc-card` or `learnBus.panelOpen` is showing (`ViceHud` `cardOpen`) |
| 20 | **Badge toast** | Each badge | No | Yes | 🟢 | — |
| 21 | **Phone** (Tab) | Player-opened | No | Yes | 🟢 | — |
| 22 | am-lessons: **context review moment** (`LessonsLayer`) | Standing still 2 s+ at a spot, a word due, at most every 6 min | Non-modal, but it asks unprompted | No | 🟡 | Offer it as a bubble ("E · 复习") rather than auto-asking |
| 23 | am-lessons: **quick-check digits** (`LessonsLayer.tsx:549`) | Same loop | **Digit1–4 are captured even while the card is hidden or another panel is open** | No | 🔴 bug | Add `!blockedRef.current` to the keydown guard |
| 24 | am-lessons: **teacher texts** | At most every 4 min; never while driving or busy; Y to act | No | No | 🟢 (diegetic) | — |
| 25 | am-lessons: **car radio** | Every 70–110 s while driving; full subtitles by default | No | Subtitles at the edge | 🟡 | Default to hanzi + pinyin, no English, while driving, or audio only |

**Friction budget after the fixes.**
- **On foot:** at most one unrequested learning surface every ~4 minutes (nudge, duel or SMS), plus labels.
- **Driving:** nothing you didn't choose, apart from fares in a taxi you took and police callouts in the chase mission you started.

That meets the owner's rules.

---

## 3. Entry-point map

### Where a curious player can learn something right now (main)

| Domain | Entry point | How |
|---|---|---|
| Objects and vehicles | Approach labels; Q inspect card with literal meaning, "how it works", Singapore note, measure word, example, tone colours, listen, say (T), "quiz me later" (K) | `registry.ts`, `worldIndex.ts`, `LearnLayer` |
| Shop signs | Labels; "read the sign" quiz on the real signboard text | `learning.ts signQuiz`, `shopfrontData` |
| People | E to talk (你好 card), H to shake hands, errands, eavesdropping (`OVERHEARD`), tone duels with kids | `App.tsx` |
| Food | Every Maxwell stall and kopitiam: menu, measure words, here or takeaway, quantity, price, "the usual" | `src/food/*`, `OrderLayer` |
| Streets and transit | Street-name signs, bus stops, taxi stands, MRT, signals and crossings as labels; the bus-number mission | `scanner.ts RANGE` |
| Landmarks | Temple, mosque, pagoda labels (range 40 m) | `worldIndex` |
| Missions | 6 side missions (点鸡饭, 载客, 坐巴士, 讲价, 带路 and the police chase) | `missions/content.ts` |
| Phone | Phrasebook / passport app; badges (B) | `GtaPhone`, `PhrasebookApp` |
| Collectibles | 9 hidden hanzi | `collectibles.ts` |
| Teacher | **Only on am-lessons**: 黄老师, 15 lessons, tour, errands, 读 stories | `src/lessons/*` |

### Dead zones

1. **Inside a vehicle.** By design, nothing is shown now. But the car carries no *audio* input either on main: no radio, no GPS voice, no passenger chat. am-lessons adds the radio.
2. **Photo mode.** `scanner.ts` returns null when `w.photo` is set. That is the one moment the player has chosen to stop and look.
3. **Sitting at Maxwell tables.** Labels are off when `isSitting`, and nothing replaces them. This is the natural place for overheard conversation.
4. **Buses and MRT.** These are tags only. You can hijack a bus (抢巴士) but not ride it, and there are no announcements.
5. **The police and wanted state.** No language at all, apart from the chase mission's 停车/下车.
6. **Night, weather and time.** Only 9 time words, and the world's time of day and rain never prompt any.
7. **The phone.** On main there are no messages, no camera and no maps in Chinese.
8. **Verbs and function words.** No world object can teach 想, 会, 可以, 没有 or 还是. Only conversation can.

### 18 proposed natural entry points

Each is opt-in or pure input, and none appears while driving unless it is audio only.

| # | Entry point | Form | Teaches | Hook |
|---|---|---|---|---|
| 1 | **Hawker calls you overhear**: "来来来，鸡饭！", "要吃什么？", "卖完了！" | Positional audio near stalls, with optional subtitles; Q on the hawker replays the line | Food, 要, 卖完了 | Reuse `ORDER_LINES` with `ambientAudio` |
| 2 | **Bus stop announcements**: "下一站：牛车水" on rideable buses | Audio plus LED subtitles | Places, 下一站, numbers | `transit.ts`, `busStop.ts` |
| 3 | **MRT PA**: "列车即将抵达，请小心月台空隙" | Audio at the platform and in station entrances; the en/zh/ms/ta order mirrors Singapore's real four-language PA | 列车, 小心, 出口 | `transit.ts` MRT spots |
| 4 | **Taxi radio and dispatcher**: the uncle's radio in any taxi you ride or drive | Audio only | Places, directions | am-lessons `listening.ts` radio |
| 5 | **Phone camera "拍照认字"**: point the phone at a signboard, tap, and it's saved to the phrasebook with the real sign as the card image | Opt-in, on foot | Sign characters, components | Photo mode plus `signFor()` |
| 6 | **Menu boards you can read without ordering** | Q at a stall shows the board with tap-to-hear | Dishes, prices | `food/boards.ts` |
| 7 | **NPC small talk you can join**: two aunties at a table; press E to join with one choice line | Comprehensible input, then output | 吃饭了吗, weather, 喜欢 | am-lessons `listening.ts` plus `ChoiceCard` |
| 8 | **Notices and graffiti**: 禁止吸烟, 小心地滑, 请勿停车, 招聘 on shutters | Labels on foot; a "notice hunt" achievement | Imperatives, 请 / 勿 / 禁止 | `ltaSignFaces`, `facadeKit` |
| 9 | **Red-light moment**: stopped 2 s+ at a signal, an *audio-only* passenger or GPS line ("红灯，等一下") | Audio | Traffic words | `trafficSignals.ts` state |
| 10 | **Mandarin GPS voice** for fares and waypoints ("前面右转") | Audio, with the minimap arrow as backup | 左转/右转/直走/前面 | Reuse `DIRECTIONS` |
| 11 | **Police radio chatter** while wanted | Audio; understanding it shows where the cops will block | Colours, directions, 车 | See §5 |
| 12 | **Temple and mosque etiquette boards**: 请脱鞋, 请安静 | Labels, plus a volunteer who reacts if you're loud | 请 + verb, 可以吗 | Landmarks; am-lessons temple lesson |
| 13 | **Kopitiam order shout-backs**: when another customer orders "咖啡乌，少甜！", you hear the uncle repeat it | Audio | Kopi vocabulary | `food/stalls.ts` |
| 14 | **Shop radio and getai song snippets** from Smith Street (short, public-domain or commissioned) | Audio | Prosody, fluency | `ambientAudio` |
| 15 | **Wet-market price tags** (2 for $5, 每斤) | Readable tags; haggle with the auntie | Measure words, 每, prices | `learning.ts haggleQuiz` |
| 16 | **Phone messages in Chinese** from your cousin, the teacher, 红乐 | Opt-in text; tap a word to look it up | Function words, verbs | am-lessons `errands.ts` |
| 17 | **Clan association and surname plaques** (林, 陈, 黄): "find your surname" | On foot, collectible | Characters, radicals (木+木) | `SIGN_CHARS` notes |
| 18 | **Weather and time small talk**: in rain, an NPC under a five-foot way says "下雨了！" and you can reply | Context bubble | 下雨, 热, 今天 | Weather state, `OVERHEARD` |
| 19 | **Seated at Maxwell**: sitting starts a 3-line overheard conversation at the next table | Input | Chunks from lessons | `isSitting` |

---

## 4. Retention plan

### Does every core word get 8+ spaced, varied encounters?

**No.**
- **On main** there is no measure. Passive sightings increment `seen` but don't count as spaced retrieval. A word needs 5 correct reviews to reach "mastered", and reviews happen only if the player opens them.
- **On am-lessons**, `lessonStore.enc` counts encounters at least 10 minutes apart. Its audit shows 39 of 126 core words (31%) reach 8+ authored encounter opportunities. The weakest are tour words (五脚基, 巴刹, 摊位), 六 七 九 百, 入口, 碗 and 明天见.

### Is there enough meaningful output?

**Not yet.** Output means choosing an option, plus optional speech.
- Choosing *is* pragmatic output when the options are things you might say (am-lessons' `replies` make wrong choices visibly consequential).
- But nothing forces *retrieval of form*:
  - the review card's "recall" kind is still multiple choice;
  - no pinyin typing;
  - no sentence building;
  - no "say it before you hear it" (Pimsleur anticipation).

### Is tone feedback good?

| | Rating | Detail |
|---|---|---|
| **Perception** | Good start | Tone duels use 4 minimal pairs. am-lessons adds tone-ID checks (好, 懂, 糖, 十/四, 哪/那) and explicit 2nd-vs-3rd work. Missing: a short, repeatable, *many-voice* HVPT drill that adapts to the player's confusions. |
| **Production** | Honest but optional | Syllable-level tips ("the rising tone goes up; yours fell"). Sandhi-aware surface tones (`surfaceTones`). The pitch-contour fallback is a strength. |
| **Visual** | Very good | Tone colours on every hanzi and pinyin (`ToneText.tsx`). |

### Is review woven into play?

**Partly.**
- Main has a review *menu* (J) and a nudge.
- am-lessons' context review moments are the right idea: the kopi auntie asks the due word where it lives.
- So is its recall-first label: the meaning shows first and the hanzi 1.5 s later.
- But neither feeds the spacing scheduler as a scored retrieval.

### Concrete changes

1. **Two-step "taught".**
   - Keep "shown" (a dwell) as an *encounter*.
   - Count a word as **taught** for the gate only after an active exposure: the Q card opened, a teach card read, a lesson, or 2+ separate dwells at least 10 minutes apart.
   - `phrasebook.markSeen` gets an `active` flag; `isTaughtText` checks `w.active || w.seen >= 2`.
   - The gate test must still pass.
2. **Move from Leitner to FSRS-lite.** Store stability and difficulty per word. Grade each retrieval as again, hard, good or easy from correctness plus response time. This drops the fixed 21-day ceiling (box 5 stays at 21 days forever today). It's about 80 lines in `phrasebook.ts` and keeps the public API.
3. **Make every retrieval count.** Context review moments, recall-first labels (score a Q tap within 1.5 s as "knew it"), mission asks, order asks and tone duels all call `phrasebook.review(id, ok)`. Today only the J review card does.
4. **Add an encounter ledger to main.** Port `lessonStore.enc` so every heard, read or used occurrence is logged with spacing. Show "seen 5 · used 2 · recalled 3" on the inspect card: learners love seeing that.
5. **Add production kinds to reviews:**
   - **build**: tap tiles into order (我 / 要 / 一杯 / 咖啡);
   - **pinyin**: type the syllables, with tone numbers accepted;
   - **anticipate**: English shown, "say it in your head", then reveal plus audio, self-graded.
   Each is one `QKind` in `phrasebook.reviewQuestion` and `LearnLayer ReviewCard`.
6. **Fix the lexicon.** Add the 92 missing HSK 1 core words as headwords, especially pronouns, 不/没, 很, 想, 会, 能, 可以, 吗/呢/吧, 什么/谁/哪, 来/去 and 说. Give each a world hook and an example drawn from Chinatown life. Raise time words to 20 or more.
7. **HVPT mini-drill.** In the teacher app, a 2-minute "听声调" drill with 4–6 TTS voices. Focus on the player's confusion matrix (track per-tone-pair errors in duels and checks). Offer it, never push it.
8. **Interleave the review queue.** Mix categories. Use same-category distractors only from box 2 up, so early items aren't confusable.
9. **Recycle via content.** Every new overheard line, radio segment and story must use at least 3 words from the bottom 20 of the encounter ledger. Add this as a check to `course-audit.ts`.
10. **Characters.** Each hanzi card gets a "parts" row from `chars.ts` (467 notes already exist). Make "find signs that contain 木" collections a recurring side activity.

---

## 5. Motivation and progression

### Current state

| System | Status | Verdict |
|---|---|---|
| Cash | Shown as `streetCred` (`App.tsx:2422`) | **No sink.** Food and fines only. Rewards feel empty. |
| XP and levels | 5 levels; run and car speed up to 1.5× | A good hook, but **invisible**, and the level-1 title "Ang Moh Tourist" assumes a white foreigner. Rename it ("新来的 · New in Town"). |
| 气 and 面子 | Bars | **Read by nothing.** Either make them matter or remove them. |
| Badges | Mission, skill and core-word medals with tiers | 🟢. Tie each to an ability (some already are: `ability: 'Tone duels'`). |
| Streak combo | Up to $50 per correct answer | Noise until money matters. |
| Day streak | None | Good: no guilt. If you add one, use a "weekly 3 of 7" with freezes, never a loss message. |
| Story stakes | Side missions only; 红乐 storyline pending | Needs a spine (§7). |

### Is learning load-bearing for fun?

**Partly, and the best bits show the way:**
- understanding taxi directions raises your tip;
- reading the SMS without the hint doubles the pay;
- the chase mission's 停车/下车 must be *acted on*;
- reading the bus number is the mission.

**Make language a superpower everywhere.** Each idea below is diegetic, optional, and gives a real gameplay edge:

1. **Police scanner.** While wanted, short Mandarin radio lines say where units will block: "红色的车往左转了，去南桥路堵他". Understanding it, or opening subtitles at the cost of a "stall", lets you dodge. Escape time drops measurably for players who know colours and directions.
2. **Mandarin-only tips.** Some NPCs (the kopi uncle, the temple volunteer) give secret tips, such as a hidden-hanzi location, a shortcut or a cheap car, only in Mandarin with no English subtitle. The subtitle unlocks once those words are taught, so the tip becomes readable as you learn.
3. **Haggling discounts that matter.** Pay less when you order in Mandarin with the right measure word. Hawkers give 老顾客 discounts after 3 visits. That needs a money sink to mean anything (next item).
4. **Things to buy:** car paint and plates, shirts, a phone camera upgrade, a bicycle, kopi to-go that restores 气. Make 气 the sprint stamina so food matters.
5. **Faster fares.** In a taxi, a passenger who hears you confirm "好，去麦士威" in Mandarin (choice or speech) tips more and gives a shorter route. Optional GPS voice in Mandarin only, with the arrow as backup.
6. **Catch 红乐's double-crosses.** In the story, 红乐 says one thing in English and another in Mandarin on the phone to an accomplice. Players who catch the mismatch get a branch: an ambush avoided and a better ending.
7. **Eavesdrop intel.** Overheard conversations occasionally carry actionable info ("明天晚上，货车在五脚基") that unlocks a side event.
8. **Read the signs, find the way.** Some story locations are given only as a Chinese address or shop name, with the minimap hint after a delay. The SMS hunt already does this; generalise it.
9. **Face (面子) gates social content.** High 面子 from polite Mandarin opens clan-association doors and an uncle's mahjong table. Low face just closes doors; it never fines you.

**Rewards for learning, not the reverse.** Spaced-review completions should feed the open world directly (a car, a shirt, a map reveal). Don't make them their own grind.

---

## 6. Prioritised backlog (25)

- **Impact / effort:** H, M or L.
- **Owner area:** learn, lessons, missions, food, HUD or story.
- ⭐ marks the five to **do next**.

| # | Item | Impact | Effort | Area | Acceptance criteria |
|---|---|---|---|---|---|
| 1 ⭐ | **Merge am-lessons onto current main**, reconciling its kopi and chicken-rice tasks with main's `OrderRunner` (one ordering system) | H | M | lessons, food | One ordering flow; lesson tasks open `orders.open(stall)`; `test-quiz-gate.ts` and `course-audit.ts` pass; no `src/food` deletions |
| 2 ⭐ | **Two-step "taught"** (dwell = encounter; active exposure = taught) | H | M | learn | `isTaughtText` requires an active flag or 2+ spaced dwells; the gate test passes; the ordering and lesson teach cards set active |
| 3 ⭐ | **Every retrieval feeds the scheduler** (missions, orders, duels, context reviews, recall-first labels) | H | M | learn, lessons, missions | `phrasebook.review` is called from all ask paths; a unit test shows `due` moves after a mission ask |
| 4 ⭐ | **A money sink, plus 气 that matters** (sprint stamina; shop items: paint, shirts, kopi to-go) | H | M | HUD, food | At least 6 purchasable items; sprinting drains 气; food refills it; cash display = earned − spent |
| 5 ⭐ | **Production review kinds** (build, pinyin, anticipate) | H | M | learn | 3 new `QKind`s; only taught tiles are used as distractors (gate-checked); the review card supports keyboard and tap |
| 6 | FSRS-lite scheduler replacing Leitner | M | M | learn | Stability and difficulty per word; intervals exceed 21 d for well-known words; migrates the existing store |
| 7 | Add the 92 missing HSK 1 core headwords, with world hooks | H | M | learn | `validate-lexicon.ts` OK; each has an example sentence; HSK 1 coverage ≥ 120/150 |
| 8 | Encounter ledger on main, shown on the inspect card | M | S | learn | The card shows seen, used and recalled; audit numbers are reproducible |
| 9 | First-order "point at the menu" skip; at most 4 new words per teach card | M | S | food | `hereTeachIds` is split across visits; the skip orders in English and teaches nothing |
| 10 | Police scanner chatter while wanted (superpower) | H | M | missions, HUD | Audio-only lines naming direction and colour; a chosen route avoids the block; never subtitled by default while driving |
| 11 | Replace "laugh" stakes on sign, eavesdrop and duel quizzes with in-character replies | M | S | learn | No stake text mentions laughing; wrong answers give a `replies` line |
| 12 | Esc on a staked ChoiceCard closes it without a fail | M | S | HUD | `App.tsx` ChoiceCard `onClose` no longer calls `done(false,-1)` |
| 13 | Hold notices and banners while a ChoiceCard or learn panel is up | M | S | HUD | `ViceHud cardOpen` checks `.cc-card` and `learnBus.panelOpen`; no overlap in screenshots |
| 14 | Chase "他跑了" line as a `ctx.callout`, not a freezing line | M | S | missions | No input freeze above 3 km/h in any mission |
| 15 | Opt-in kerb hail fares ("G Pick up") replacing auto-fares in taxis | M | M | missions | Fares start only after G; ignoring a waver costs nothing |
| 16 | Boot 走 card after the title closes | L | S | HUD | `bootTeach` fires from `TitleScreen onStart` |
| 17 | Rename level 1 from "Ang Moh Tourist"; review every NPC tease for othering | M | S | story | Titles are neutral (e.g. 新来的 · New in Town); a tease review is done |
| 18 | Mandarin GPS voice for fares and waypoints | M | M | missions | Audio only, toggleable, reuses `DIRECTIONS` |
| 19 | Rideable bus with stop announcements | M | H | missions, learn | E at a stop to board; PA line per stop; F to alight |
| 20 | Phone camera "拍照认字" sign capture | H | M | learn, HUD | On foot only; saves the sign image plus focus character; it counts as an active exposure |
| 21 | Overheard talk while seated at Maxwell; hawker calls as positional audio | M | S | lessons, food | Plays only taught chunks (gate-checked `uses`) |
| 22 | HVPT tone drill (multi-voice, confusion-adaptive) | M | M | lessons | Logs a tone-pair confusion matrix; offered when a pair's error rate is above 30% |
| 23 | Mandarin-only NPC tips that unlock subtitles as words are learned | M | M | story, learn | At least 5 tips; the subtitle shows exactly when all `uses` are taught |
| 24 | am-lessons: radio subtitles while driving default to hanzi+pinyin (or off) | L | S | lessons | Default setting changed; the settings UI explains it |
| 25 | Weekly-goal streak without guilt (3 of 7 days, freezes, no loss copy) | L | S | HUD | No message ever mentions a lost streak |

---

## 7. Notes for the work in progress

### am-lessons: keep almost all of it

**Keep:**
- **`DESIGN.md`.** It is the best document in the repo: honest audit, correct research, and the "what we must not claim" list. Adopt it as the canonical learning design doc.
- **The lesson shape** (scene → chunks → one focus note → checks → task in the world → debrief replaying *your* exchange). That's Willis and Ellis's TBLT cycle done properly.
- **The strict per-lesson gate proof**, and the course-audit script.
- **Teacher texts** as the nudge channel: diegetic, rate-limited, never while driving.
- **Recall-first labels and hold-to-look.** They're the right answer to the Influent/Lingotopia label critique.
- **Singapore usage tagging** (咖啡乌, 巴刹, 德士). It is accurate and respectful.
- **Mdm Ng**: warm, dry, local, and the 黄 = Ng surname note. Good, non-exotic characterisation.

**Change:**
- **Rebase onto main first.** The branch predates `bb3f99d` (food ordering at every stall) and currently shows `src/food/*` and `OrderLayer.tsx` as deleted. Lessons U4 (kopi, chicken rice) must drive main's `OrderRunner` rather than a parallel ordering path.
- **Fix the quick-check key capture.** `LessonsLayer.tsx:549` captures Digit1–4 with no `blockedRef` check while the card is hidden.
- **Offer context review moments as a bubble** ("E · 复习 with the auntie"), not an unprompted ask.
- **Record successful lesson checks and context reviews** as `phrasebook.review(id, true)` so the scheduler benefits (backlog #3).
- **Car radio:** less text while driving by default.
- **Label mode "always"** still shows labels under 30 km/h unless the scanner change lands. The `am-review` scanner change is the same one-line change am-lessons makes, so the merge is clean.

**Cut or defer:** nothing major. Consider trimming the tour to 4 stops for the first pass; 6 stops before you've even had a drink is long for an open-world player.

### am-story (`docs/story/HONGLE.md`): not on the remote, so guidance in advance

A satirical spy storyline can be the spine the game lacks. To keep it on the right side of the owner's "nothing gimmicky or orientalist" rule:

1. **Satirise power, not people.** The joke should land on spies, bureaucrats, influencers and the absurdity of tradecraft, never on accents, "broken English", food smells or Chinese-ness as such. 红乐 can be ridiculous; Chinatown's residents should be the competent ones.
2. **Keep it local and specific.** Use Singapore detail: HDB politics, kopitiam regulars, getai, the 1979 Speak Mandarin Campaign handled with nuance. Avoid generic "inscrutable East" spy tropes: dragon ladies, triad mystique, fortune-cookie wisdom, gongs.
3. **Make language load-bearing in the plot.** 红乐's double-crosses should be catchable by understanding Mandarin (§5 idea 6), and dialect (Hokkien, Cantonese) should appear as plot texture that the course later teaches.
4. **Gate story dialogue like lessons.** Every story ask goes through `gate.ts`, and every story line gets `uses` so the audit can count it as recycling.
5. **Avoid real-person resemblance and real-business defamation.** The am-lessons notes already flag that Tian Tian is a real stall. Fictionalise any business the plot puts in a bad light.

---

## 8. Screenshot request list (GPU machine)

Capture at 1920×1080 and at a phone-width 390×844 where noted. Use `__prog` / `__learn` hooks where they exist.

1. Title screen with the new tips (several rotations); confirm no mic permission dialog on Enter.
2. The first 5 s after the title: the 走 card, WASD hint and objective flash all at once. Is it cluttered?
3. Walking along Pagoda Street: the approach tag (far) and the near label for a shop sign, a tree and a person.
4. A near label for a word the player already knows (on am-lessons: the meaning-first, then reveal state, both frames).
5. Q inspect card open on a vehicle (measure word, literal meaning, Singapore note) and on a sign.
6. Driving at 20 km/h past signs and people: **confirm no word tags, no "New word" bubble, no hanzi banner** (the `am-review` fixes).
7. Driving a non-taxi car for 60 s with 去 learned: confirm no fare starts. Then in Uncle Tan's taxi: the fare objective and direction call.
8. A hidden-hanzi pickup on foot (banner) and from a car (chime only, then the notice after getting out).
9. Entering a Maxwell stall: the menu card, each teach card (here or takeaway has 6 words), the ask card, pay, served; then "the usual" on a third visit.
10. A ChoiceCard quiz (sign reading) with a notice arriving at the same time: check the overlap (backlog #13).
11. A run of 3 wrong answers: confirm the supportive "没关系" notice and no wanted star.
12. A side mission: the intro card, a mission ask with a board (bus route board, LED), the summary. Press Esc while the Q card is open mid-mission and confirm the mission continues.
13. The review nudge, and the review card in each kind (recognise, recall, listen).
14. The phone: phrasebook app list and word detail; badges panel (B).
15. The minimap at boot with all activity blips. Is it too busy?
16. am-lessons: teacher text on the phone, the lesson scene, the chunk card, the focus note, the tone check, the debrief replay, a context review moment, radio subtitles while driving, the course map.
17. Controls help open (every prompt, tag and banner hidden).
18. Phone-width layout: an order card and a ChoiceCard, to check for overflow.

---

## Appendix: fixes on `am-review`

Each fix is its own commit, and every check passes:

- `npx tsc --noEmit -p .`
- `npm run build`
- `npx tsx scripts/validate-lexicon.ts` (LEXICON OK)
- `npx tsx scripts/test-quiz-gate.ts` (QUIZ GATE OK)

| Commit subject | Files |
|---|---|
| Learning labels: never while driving | `src/learn/scanner.ts` (identical to am-lessons' change, so it merges cleanly) |
| Taxi fares: only offered while you drive a taxi | `src/App.tsx` |
| SMS treasure hunt: no texts while driving; no face cost on expiry | `src/App.tsx` |
| Hidden hanzi from a car: word card waits until on foot | `src/App.tsx` |
| Missions: Esc closes the open panel instead of quitting | `src/components/missions/MissionLayer.tsx`, `BadgesPanel.tsx` |
| Title screen: truthful tips; mic only when you choose to speak | `src/components/TitleScreen.tsx` |
| Speaking: no "speak up" telling-off | `LearnLayer.tsx`, `GtaTopLeftMenu.tsx` |
| Wrong answers: no wanted star, laughter or mocking call; a supportive hint | `src/App.tsx`, `src/game/progression.ts` |
| Drive-by hello: only once 你好 is known, never mid-mission | `src/App.tsx` |
| Taxi mission: stop the car before the arrival line | `src/missions/content.ts` |
