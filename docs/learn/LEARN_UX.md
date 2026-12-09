# ZǒuBa 走吧: how learning works and looks (v1 design and build plan)

*Phase 1 output: audit, research, design, style guide, mockups and a build plan. Nothing here is built yet.*

The owner's verdict on the current game, in their words: it doesn't feel like a game; there's stuff on the left; the 红乐 briefing is "massive cognitive overload"; the dialogue is "talking and selecting things constantly… we're not doing things"; the dialogue boxes are "terrible UI… very not sleek"; and the robot voice has to go.

This document replaces how every learning surface works and looks. It keeps the parts that are right: 黄老师, the 红乐 story, teach-first gating, the ordering system, and the spaced phrasebook.

**The six rules everything below follows**
1. **Do first, words second.** You are always doing something: driving, following, chasing, carrying, ordering, sneaking. Language arrives during the action, as short subtitles, and a few words are tools you need for it.
2. **One to three new things at a time.** A word is introduced at the moment it's needed: 名片 when she hands you the card. It's never introduced in a list.
3. **Opt-in at every step.** A small glyph means "something to learn here". A key opens it. Ignore it and nothing nags you.
4. **One card system, anchored in the world.** Cards sit centred above the person or thing they belong to. Fixed corners hold only global state, and they stay minimal. Nothing important sits on the left.
5. **Everything is skippable.** One key skips a line. Holding it fast-forwards a conversation. Esc leaves anything except the one-time fiction notice.
6. **Silent by default.** No auto-play and no synthetic voice. Audio plays only when you ask for it ("Hear it"), and a setting turns it off completely.

---

## 1. Audit: every learning surface today (1440×900)

Screenshots are in `scratchpad/night/learnux_audit/` and were taken on `main` at 9935447 with a fresh learner. File names are in brackets.

| Surface | Where it sits | What's wrong |
|---|---|---|
| **Opening card** [01] | Large panel, top **left** (x 18–348) | Left-anchored. It's a wall of text: quote, 走, pinyin, meaning, a mnemonic, 走吧, a key legend, Enter/Esc. It covers the temple you're meant to see. |
| **After the opening** [02] | Objective in 30 px outlined text, mid-screen; "Eavesdrop 听" bubble at right | Two learning prompts compete in the first 10 seconds. The objective's typeface (Oswald, outlined) matches nothing else. |
| **Top-left HUD** (every shot) | 面子 / 气 / 耳 bars, a badge strip, "Badges 0/33" | Permanent clutter on the left. Nothing in play reads 气 or 耳. "Lv1 华语 Ang Moh Tourist" (top right) is still there, though the 7 Dec review asked for it to be renamed. |
| **Hold-Q label on a shop** [03, 03b] | — | **Doesn't show.** The tag hides whenever an action prompt is up, and here "R Read the sign 酒 · new word" is. One storefront offers two different words: 餐馆 on Q and 酒 on R. |
| **Inspect card (Q)** [04] | Fixed panel, right, 340 × up to 600 px | Seven sections: tones, how it works, characters, example, on the sign, related words. Far too much at once. It isn't attached to the shop, and the "+$12" pop fires while you read. |
| **Hold-Q label on a person** [06] | Small tag next to a 44 px "E Learn 你好 from Auntie Ling" bubble | Two prompts for one person in two styles: a tone-coloured tag and a black bar with yellow hanzi. Neither is above her head; both float at window height. |
| **Talking to an NPC** [08] | Banner top-centre ("AUNTIE LING SAYS HI!") plus a card above the player | The card is anchored to the **player**, not to her. Banner and card repeat each other. The player is told to "Hold SPACE" to say it: speaking framed as the main action. |
| **Quiz** [09] | ChoiceCard, top-centre | It overlaps a fading sign banner (酒 · alcohol / wine) **and** a giant centre "酒" watermark. Stakes text in red: "Wrong: the engine stalls · −$5". |
| **Getting in a car** [10] | — | A 120 px centre "车 chē · car · You got in!" banner, a "NEW SIDE MISSION" notice top-centre, the radio station name **on top of** the notice, and "G Shout 你好! at Uncle" clipped off the left edge. That's five things at once. |
| **SMS** [11] | Notice top-centre | The SMS was queued behind "Nothing to review yet". An "Eavesdrop" bubble is clipped off the left edge. |
| **Badges (B)** [12] | Centred modal | A notice shows **through** the modal, and so does the eavesdrop bubble. 33 grey "?" medals say nothing about what to do. |
| **Word counters** [all] | "Words 4/13 · Hanzi 0/8" above the minimap, bottom left | 13 is the badge-word count, not anything the player recognises as "words". It's a third progress number beside Badges 4/33 and XP. |
| **Ordering food** [20–22] | Top-centre panel, 620 × 670 px | A 12-item menu with tone-coloured hanzi, pinyin, English, prices and 招牌 tags. The teach card shows the same question **twice**, then six word rows. "Explore Chinatown" bleeds through. The task itself is good; the presentation is a wall. |
| **黄老师 lesson** [26, 27] | Card at right (x 1062–1422); "E Talk to 黄老师" bubble still up mid-lesson | The camera faces a wall and the teacher is off-screen. "New words · 1 of 5" plus a character breakdown. The 吐 Ya Kuan notice overlaps throughout. |
| **Lesson debrief** [25] | — | Couldn't be reached: `lessons.start` returned "busy". "E Lesson 你好 · Hello, what's your n…" is **clipped off the right edge**. |
| **红乐 briefing** [30-01] | Top-centre panel | **16 words and phrases** under "LEARN THESE FIRST", every one in rainbow tone colours, plus reward text, a key legend and Esc/Enter. A stray "New: 谢谢 · Buddha Tooth Relic Temple" banner sits under it. |
| **红乐 dialogue** [30-03, 30-11] | Top-centre panel | A kicker, a speaker, rainbow hanzi, coloured pinyin, English, "She holds out her card…", four options, a key legend. Then "L listen again / Enter Continue" on every line. Standing still for 13 cards in a row. |
| **Clipping bug** [30-03, 30-11] | — | **红乐 stands inside the player** at her meeting spot: her red dress shows through his body. The story places the player on her spot (`tp` to the story start), and spot NPCs have no clearance. |
| **Karaoke** | Bottom-centre lyrics (radio_check) | Only shows when parked and asked for (I). The right rule. Restyle it to the subtitle style (§4). |
| **Mission/fare callouts** | `dirCall` right 36%; MissionLayer callouts right 30% | Right-anchored with 56 px hanzi plus a red/green box. They should be centre-low, like GTA's drive callouts. |
| **Review nudge, lesson toasts** | `left:18, bottom:250`; `LessonsLayer` `left:18` | Left-anchored again. |
| **Audio** | `LearnLayer` auto-plays on a lesson card and on every review question | Breaks rule 6. main@db20158 removed the speech-synthesis fallback, but these auto-play calls remain. |

### Cross-cutting findings
1. **Eleven competing styles.** Box radii are 2, 6, 8, 10 and 12. There are four kinds of yellow (#ffd23f, KEY_YELLOW, gold borders, amber), plus pink, green, red and rainbow tones, and three display fonts (Oswald, Plus Jakarta and an outlined heading face).
2. **Anchoring is ad hoc.** Some prompts use world anchors (ContextBubble, VehiclePrompt, HeadCard). Most cards are fixed panels: top-centre, right, left. Nothing clamps to the screen: the bubbles in [10], [11] and [25] are clipped off the edges.
3. **No arbitration.** Notices, banners, bubbles, labels, quizzes and modals all draw at once. Nothing decides "one thing at a time".
4. **"What can I learn here?" has no answer.** Progress is spread across badges (33), words (13), hanzi (8), XP, cash and three bars, and none of them is about *this street*.
5. **Story and lessons front-load vocabulary.** Here is the load per activity today (`teach` lists):

| Activity | New items at once | | Activity | New items at once |
|---|---|---|---|---|
| 红乐 ch1 幸会 | **16** | | Lesson: numbers | **15** |
| 红乐 ch2 暗号 | **25** | | Lesson: kopi | **12** |
| 红乐 ch3 不方便 | **15** | | Lesson: greetings | 9 |
| 红乐 ch4 成交 | **21** | | Lesson: directions | 10 |
| 红乐 ch5 劫车 | 13 | | Mission: bus | 14 |
| 红乐 ch6 机房 | **41** | | Mission: Ya Kuan | 15 |

In total, the six story chapters ask 28 standing multiple-choice questions.

---

## 2. Research: what good games and courses do

| Source | What it shows | What we copy |
|---|---|---|
| **GTA V / RDR2 story delivery** | The story is told *while you act*: the drive to the job is the conversation. Lines are bottom-centre subtitles, the speaker's name tinted, no box. The world prompt is one small key glyph by the object. RDR2 keeps the screen almost empty, and its companions do the guiding ([Red Bull preview](https://www.redbull.com/au-en/red-dead-redemption-2-exclusive-preview); [Cultural Daily, "the unseen UI"](https://www.culturaldaily.com/the-unseen-ui-ux-in-narrative-games/)). Players complain when prompts sit in corners during key moments, because they look at the middle ([Giant Bomb thread](https://www.giantbomb.com/forums/red-dead-redemption-2-733297/how-can-rdr-2-be-this-bad-with-the-tutorials-1849785/)). | Walk-and-talk and drive-and-talk; subtitles bottom-centre; prompts by the target, not in corners; one prompt at a time. |
| **Task-based teaching** (Willis; Ellis) | The task carries the language: a short pre-task, the task, then a focus on form *afterwards*. Don't correct form during the task ([Willis](https://www.academia.edu/11696134/A_Framework_for_Task_Based_Learning), [Ellis](https://fass.nus.edu.sg/cls/wp-content/uploads/sites/32/2020/10/ellis_rod.pdf)). | Each chapter and goal is a task. A word arrives as the tool for it, and the focus note comes after, in the journal or at the teacher's desk. |
| **Comprehensible input** (Krashen; critique) | Lots of understandable input helps, but it isn't enough on its own ([critique](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2025.1636777/pdf)). | Story lines are input: subtitles at the player's level. Only 1–3 items per moment are *taught*; the rest is just subtitles. |
| **Duolingo** | 5–7 new words per lesson; Stories run 90% known / 10% new; lessons are bite-sized to keep cognitive load low ([right level of difficulty](https://blog.duolingo.com/right-level-of-difficulty), [why learning feels overwhelming](https://blog.duolingo.com/why-can-learning-feel-overwhelming/)). Mini-units introduce "a handful" of words and use them at once ([mini-units](https://blog.duolingo.com/intermediate-mini-units)). Some app builders go further: "1–2 new words per session, then practise them many times" ([LessWrong](https://www.lesswrong.com/posts/iBiy7BLhzwzCp2pcS/what-i-learned-building-a-language-learning-app)). | 1–3 new items per moment. Every scene is at least 90% known material. Reuse them immediately. |
| **Noun Town** | The world starts grey and regains colour as you learn: progress you can *see* in the place. Mini-games run on a "customers ask for items" loop ([Steam](https://store.steampowered.com/app/1643100/Noun_Town_VR_Language_Learning/), [Road to VR](https://roadtovr.com/?p=171351)). | Street progress ("7 of 20 words here"). People treat you differently as you learn (a regulars' discount, a nickname). |
| **Influent / Lingotopia** | Click-an-object-to-hear-it. Reviewers: "very little language learning", "no attempt to test what you have learned" ([Into Indie Games](https://intoindiegames.com/reviews/lingotopia-review/), and DESIGN.md §1.1). | Don't stop at labels: each hint leads to a *use* (order, ask, read the sign) and a later light review. |
| **Retrieval and spacing** (Karpicke & Roediger 2008; Cepeda 2008; Nakata) | Testing beats re-reading. Spacing roughly doubles gains, with about 5 spaced successful retrievals per word (sources in `docs/learning/DESIGN.md` §1.2). | Every use in play counts as a retrieval. Review stays light and optional. |
| **Wagotabi** | An RPG where every new word has a use in an NPC exchange, and spacing targets weak items (DESIGN.md §1.1). | The closest model for our loop. |

**Patterns to copy:**
1. A small world glyph that grows into a prompt as you get close (GTA).
2. Story during movement (GTA/RDR2).
3. A word is introduced as a tool, then used straight away (task-based teaching).
4. Places change visibly with progress (Noun Town).
5. At most a handful of new items, and mostly known material (Duolingo).
6. Mistakes get in-character replies, not red Xs (Duolingo Adventures; we already do this).

---

## 3. The card system (one system for every surface)

### 3.1 Layers and where they live

| Layer | Where | What | Today's equivalents it replaces |
|---|---|---|---|
| **World hint** | Above a head or object | A small amber ring glyph (18 px). Near it (≤ 4 m, on foot), a "Q" keycap joins it. | Approach tags, hold-Q labels, "E Learn 你好" and "R Read the sign" bubbles, HeadCard |
| **Action prompt** | Above the target | "E Order", "F Get in", "E Sit down". One at a time; the nearest or looked-at target wins. | ContextBubble, VehiclePrompt |
| **Word card** | Centred above the speaker or object, with a pointer | One word or chunk: hanzi, pinyin, meaning, and up to 3 actions. | Inspect card, opening card, lesson word cards, order teach card |
| **Subtitle** | Bottom-centre | Speaker in accent colour, the line in white, English below, quieter. Learnable words underlined. | Story/mission line cards, lesson lines, radio/overheard subs, karaoke |
| **Choice** | Bottom-centre, above the subtitle | 2–3 short options. At most one per mission. | ChoiceCard, mission asks, order asks (orders keep their own flow, restyled) |
| **Objective** | Bottom-centre under the subtitle, one line | "Drive 红乐 to **Cecil Street**". Fades after 6 s; comes back on a map open or a key. | `#hud-objective`, flash banners |
| **Global corners** | Top right: clock, cash, wanted stars, goal tracker (collapsible). Bottom left: minimap. Bottom right: street name, phone. | | Top-left bars and badges strip (removed), word counters (moved into the journal and tracker) |
| **Full-screen panels** | Centred, world dimmed | Journal, phone, the class whiteboard view. | Badges panel, PhrasebookApp, TeacherApp |

**The left side holds only the minimap.**

### 3.2 Anchoring rules (`useWorldAnchor`)
- **Projection.** Each frame: anchor = target head (bone or `obj.position.y + height`) + 0.25 m, projected with the engine camera. Off-screen or behind the camera, the card docks to the nearest screen edge as a small arrow chip; word cards close if you walk more than 14 m away (as today).
- **Smooth follow.** A critically damped spring on the screen position (ω ≈ 18/s). It never lags more than about 2 frames on a fast camera turn, and it snaps when the target changes.
- **Clamp.** Keep 24 px from every edge, plus the corner HUD rects (`hudAvoid.ts`, extended).
- **Never over the player.** Read the player's screen box from the projected head and feet. If the card would overlap it, push the card up; if there's no room above, flip it to the side with more space, and the pointer follows.
- **Priority and stacking.** At most one word card, one action prompt and up to three hints on screen. The arbiter (`learnUi.ts`) ranks: story or mission card > word card > action prompt > hints > notices. Lower ranks wait or fade to 30%. Notices queue until no card is open (fixes [09], [10] and [12]).
- **No modal freeze while moving.** Cards don't pause the game. Only full-screen panels and the class pause.
- Exposed for tests on the DOM: `data-anchor-id` and `data-anchor-xy`.

---

## 4. Visual style guide

The goal is calm, GTA-quiet and sleek, with one accent colour.

| Token | Value | Use |
|---|---|---|
| `--acc` | `#F2B33D` (warm amber, "kopi gold") | The **only** accent: speaker names, the target word's underline, progress fill, the hint glyph, a done check. |
| `--ink` | `rgba(14,14,16,0.80)` | The card surface. Same on every card, with no borders. |
| `--w`, `--g1`, `--g2`, `--g3` | `#fff`, `rgba(255,255,255,.78)`, `.55`, `.14` | Primary text; secondary (English); tertiary (meta, keys); hairlines and bar tracks |
| Shadow on free text | `0 1px 2px rgba(0,0,0,.85), 0 0 14px rgba(0,0,0,.45)` | Subtitles and corner HUD. No box behind them. |
| Card shadow | `0 8px 30px rgba(0,0,0,.35)` | Cards only |
| Radius | 12 cards, 16 panels, 5 keycaps, 50% glyphs | Nothing else |
| Wrong / danger | No red. Use an in-character reply instead; a warning uses the accent plus an icon. | |

**Fonts:** two, both already loaded.
- **Hanzi:** Noto Sans SC 500/700.
- **UI:** Plus Jakarta Sans 500/600/700.
- Oswald and the outlined banner face are retired.

**Size scale (px):** 11 · 12 · 13 · 15 · 17 · 20 · 26 · 30 · 46.

| Size | Use |
|---|---|
| 46 | Card hanzi |
| 30 | Subtitle hanzi |
| 26 | Briefing line |
| 15 | English under a card or subtitle |
| 12–13 | Meta |
| 11 | Keycaps |

**Spacing:** a 4 px grid. Cards pad 16/20 px; rows sit 14 px apart; a card sits 14 px above its anchor.

**Tone colours** are *off by default*. When the setting is on, they colour only the target word on a word card, never a whole sentence. Pinyin on a word card shows in `--acc`; in subtitles pinyin is hidden, and holding **Tab** shows pinyin for the current line.

**Text rules:**
- No kickers ("STORY · 红乐 · CHAPTER 1 OF 6"), no "NEW", no stakes text, no reward text on cards.
- Key legends appear the **first two times** a control is relevant, then disappear (`seenHint(id)` in localStorage). Holding **?** shows them all.
- One sentence per line; English is under 60 characters.

**Motion:**
- Appear: fade plus a 6 px rise, 180 ms, `cubic-bezier(.2,.8,.2,1)`.
- Disappear: 140 ms fade.
- Anchor follow is spring-only (no CSS transitions on position).
- No wiggles, pulses or bounces (retire `vh-wiggle`, `vh-pulse` and the giant pickup banners).
- `prefers-reduced-motion` keeps fades only.

---

## 5. The learning loop: notice → engage → use → recall

1. **Notice (passive, free).** On foot, people and things with something *new and useful for you now* get the hint glyph: at most three on screen, nearest first.
   - Known-but-due words get no glyph. They come back through use (step 3) instead.
   - Nothing appears while driving. In a car, the only learning surfaces are the audio radio and story subtitles.
2. **Engage (opt-in).** **Q** at the glyph opens the word card above them, showing one item.
   - Its actions: **Space** to hear it (only if audio is on), **T** to try saying it (optional, mic only on first use), and one *use* action if one exists here ("E Order one", "E Ask her").
   - "More" (hold **Q**) expands the same card in place to show the characters and one example. That's the old inspect card, limited to two sections.
   - Opening a card counts as **taught** for the quiz gate (the review's two-step "taught": dwell alone no longer counts).
3. **Use (in play).** The word is a tool soon after: order the kopi, ask for 在哪里, read the sign to find the drop.
   - Each use calls `phrasebook.review(id, ok)`, so play feeds the scheduler. That's a retrieval, not a re-read.
   - Recall-first: if the word is due, its subtitle or underline shows the **English first**, and the hanzi follows 1.2 s later.
4. **Recall (light, optional, spaced).** No review popups.
   - Due words come back **in content**: a hawker uses one, a story line underlines one, the teacher's class picks from them.
   - The journal shows "3 worth a quick look" with an optional 60-second review (R). It never sends a notification.

**Budget per moment:** at most 3 new items in any single scene, mission step or class. Every authored scene must be ≥ 90% known material for the player at that point; anything else is plain subtitle, not taught and never tested. This is checked by a new audit script (§9, workstream d).

**Words in subtitles:**
- Underline only (a) items being taught right now (bold underline) and (b) known items that are due (thin underline).
- **Q** during a line opens the word card for the underlined item above the speaker, and the line pauses.

---

## 6. Progress, goals and rewards

**Street progress.** Each named area has a learnable set built from what's there: its signs, its stalls' dishes, its people's lines. Pagoda Street might have 20.
- When you enter an area, the tracker (top right) shows "Pagoda Street · 7 of 20" for 6 s, then shrinks to the bar.
- The journal lists every area.
- This replaces "Words 4/13 · Hanzi 0/8" and "Badges 4/33".

**Goals: short, optional, three at a time,** drawn from where you are and what you know.

| Goal | Teaches or uses | Reward that matters in play |
|---|---|---|
| Order kopi in Mandarin at Maxwell | 我要, 一杯, 咖啡 | Uncle Lim calls you 老顾客; 10% off kopi from then on |
| Ask 3 people 在哪里 | 请问, 在哪里 | Their answers reveal a hidden-hanzi location on the map |
| Read 2 shop signs on Pagoda St | sign characters | 面子 +; the souvenir auntie starts haggling (−20%) |
| Haggle once with 太贵了 | 多少钱, 太贵了 | The discount itself, plus a cheap-car tip from the auntie |
| Get a taxi fare with no wrong turns | 左转, 右转, 直走 | Double tip, and 德士 drivers wave you down |
| Say 您好 to 红乐 (story) | 您好 | Story progress; she remembers |

Rewards are things the world *does*:
- money and discounts;
- 面子 opening doors (the clan association, the uncle's mahjong table);
- people's lines changing (老顾客, a nickname);
- unlocked places and story progress.

Completing a goal shows one top-centre line for 3 s ("Uncle Lim now calls you 老顾客"), then hides.

**Money sinks.** These already exist or are cheap to add: kopi to go, car paint, a bicycle, phone upgrades. This is backlog #4 in `LEARNING_GAME_REVIEW.md`.

**Journal (J)** [mock m4]. It replaces the phrasebook app and the badges grid as the place to see what you know.
- Arranged **by place**, then by people and story.
- Each word shows where you met it (the "auntie at Pagoda St", "haggled −$2"), five dots of mastery, and a tap to hear.
- Badges become a "Moments" tab: a story beat, not a grid of question marks.
- J used to open the review; review is now R inside the journal.

---

## 7. 黄老师 comes to you: the summonable class

1. **Meeting her.** On the first minute of play she walks up to you on South Bridge Road. It's one subtitle exchange, replacing the opening card:
   > 黄老师: 你好！ I'm Mdm Ng, your teacher. I'll drop by now and then. Whenever you want a class, press **Z**. Don't worry, it's short.
   >
   > 走 is taught the GTA way: "**W** 走" shows under her line, and walking is the answer.
2. **Summoning (Z, anywhere on foot, not in a mission's action step).**
   - A classic Singapore secondary-school desk appears beside you on the pavement: the one-piece wood-laminate desk with its attached seat and grey steel frame [mock m5].
   - **E** sits you down. She arrives by one of a set of rotating entrances: walking up with her thermos, stepping off a passing bus, appearing from behind a pillar ("我一直在这里"), or riding up on a bicycle.
   - A whiteboard on wheels rolls in.
3. **The class: 2–3 items, about 2 minutes, skippable at every step.**
   - **What she picks:** first anything you saw but didn't open in the last session (from the hint log); then what the next goal or story chapter needs; then 1–2 due words.
   - **Formats, rotating:**
     - hear and point, with pictures on the whiteboard;
     - build the sentence from tiles;
     - role-play with her: she's the hawker, you order;
     - a tone duel;
     - "spot it": she draws a character, you find it on a real sign in view.
   - **Then:** the desk folds away with a sound, a one-line goal is offered ("Try it: order a 咖啡乌 at Maxwell"), and you're back in the world.
4. **Pop-ins.** At most once every 8 minutes, on foot and idle, never in a mission. She waves from across the street with a small hint glyph: "One-minute class? **Z**". If you ignore it she leaves after 15 s and says nothing. You can turn pop-ins off.
5. **Her personality.**
   - Dry and warm, with recurring catchphrases: 很好，很好。, 慢慢来。, 你又来了！, 这个考试会考。
   - She speaks to the player's level: mostly English at first, more Mandarin each week of play.
6. **What happens to the existing 15 lessons.** Each lesson becomes 3–5 classes of 2–3 items, in the same course order (U0–U9). Her table at Maxwell stays as a place she's sometimes found, but you never have to walk there.
   - "Task in the world" becomes the goal offered at the end of the class.
   - The debrief becomes a journal entry with your exchange replayed.
   - Tour stops become goals ("Pagoda St: read the 宝塔街 sign").
   - Errands by text stay, as optional goals.

| Lesson | Items today | Classes | Example class |
|---|---|---|---|
| greetings | 9 | 3 | 你好 · 再见 → 我叫 · 你叫什么名字 → 谢谢 · 不客气 |
| survival | 8 | 3 | 听不懂 · 慢一点 → 再说一次 · 请 → 这是什么 · 懂 |
| numbers | 15 | 5 | 一二三 → 四五六 → 七八九十 → 多少钱 · 块 → 两 · 个 |
| kopi | 12 | 4 | 我要 · 一杯 → 咖啡乌 → 少甜 · 不要糖 → 打包 · 在这里喝 |
| chickenrice … police | 5–10 | 2–4 each | |

---

## 8. 红乐: six chapters as action missions

**Rules:**
- The dialogue stays and plays as **subtitles during the action**.
- Each chapter teaches **1–3 items**, and each is **used as a tool**.
- At most one choice per chapter, and it should preferably be an action (what to hand over, where to drive).
- Every line is skippable (**Space**/**Enter**; hold to fast-forward).
- Only the fiction notice is unskippable, and only the first time.
- The premise and the safeguards in `docs/story/HONGLE.md` §9 stay.

**Briefings** become one line plus "you'll pick up…" [mock m6 vs audit 30-01]:
> 红乐 · CHAPTER 1
> A stranger in red wants a driver. Meet her at Amoy Street.
> You'll pick up 2 things on the way: 名片 and 您好

| Ch | Action outline | New items (tool use) | Recycled | The one choice |
|---|---|---|---|---|
| **1 幸会 The Business Card** | 1) A text: "Pick me up. Amoy Street." Drive there. 2) She walks to the car: **她: 您好。** The card pops above her; hold both Shift to take **名片** with both hands. 3) Drive her to Swee Tower while she talks (subtitles: air fryers, "I love… air", her first 这个不能说). 4) At the car-park barrier the guard asks for a card: hand over **名片**. | **名片** (what the guard asks for), **您好** (she uses it; the guard expects it back: a one-key greeting, optional) | 你好, 走, 去 | What to hand the guard: her 名片, or your kopi receipt (it gets a laugh and a retry) |
| **2 暗号 Password & Drop** | 1) Drive to the Boon Tat satay street. 2) Her note shows as a phone photo: **左边**第二个**灯笼**. Walk the row and stand under the right lantern to grab the tin. 3) A street cat steals the tin: chase it on foot down Amoy St while she shouts **左边！右边！** on the phone (audio plus subtitle). 4) Drive the key to Ann Siang Hill. | **左边**, **右边** (follow the cat), **灯笼** (find the drop) | 第二 (if known), 走 | Which lantern you stand under (an action) |
| **3 不方便 The Office Party** | 1) Load 10 "air fryer" boxes from the van. 2) The lift: press **八楼** (read 8 on the panel). 3) Carry boxes past nosy staff: walk-and-talk questions as subtitles ("你住在哪里？"). 4) The receptionist blocks the door: "你是做什么的？" | **这个不能说** (the polite refusal that gets you through), **楼** (the floor) | 八, 你住在哪里 (heard only) | The receptionist's question: 这个不能说 or tell the truth (she scores it) |
| **4 成交 The Fee** | 1) Drive 红乐 on her "collections" round: three hawker stops. 2) At each, pay or collect the exact amount the hawker *says* (the existing pay step). 3) At one, **太贵了** gets the price down (a real discount). 4) In the car she names your fee, and you drive to the bank or don't. | **太贵了** (the discount), **成交** (the deal) | 多少钱, 块, numbers | Her offer: drive to the bank (成交) or circle the block for more (one counter-offer) |
| **5 劫车 The Van** | Already action. Carjack the van; two wanted stars; she calls the turns on the radio (audio plus subtitle, nothing to click); crates fly at the satay grills; pull over when she says **停车**; the cops shout 下车. The parked debrief quiz is removed (missed calls replay in the journal). | **快一点** (her nag; speed up), **停车** (stop on the mark) | 左边/右边 (ch2), 左转/右转/直走 if known, 警察 | Where to lose the cops: the satay street or McCallum St (an action) |
| **6 机房 The Server Room** | 1) Keypad: she reads the code aloud (八八八六六六). 2) Sneak past the guard's torch. 3) Read the doors: 危险 has an icon, so the learning is **机房**. 4) Out through **出口** before the alarm. 5) Maxwell: the twist plays as a short scene with no quiz; the auntie gets the last word. | **机房** (find the room), **出口** (get out) | 八, 六, 这个不能说 | The finale: give the recipe printout to 红乐 or to the auntie (an action) |

That's **14 new items** across six chapters, down from 131. The rest of each chapter's Mandarin is subtitles only, never tested.

**Before and after, chapter 1:**
- before: audit 30-01, 30-03, 30-11;
- after: mocks m6 (briefing), m7 (subtitle, the same "这个不能说……很好。很好。" moment), m8 (walk-and-talk with 名片 above her).

**Clipping fix:** every NPC meeting spot gets `clearance: 1.2` m. Story jumps (`storyJumpRef`), `tp(id)` and the mission start place the player at the spot's approach point (in front of the NPC, facing them). Add a test assertion that the player is more than 0.9 m from every NPC after every story jump.

**Side missions and interiors** get the same treatment (workstream f):

| Mission | Today | After |
|---|---|---|
| chickenrice | 14 | 2 new (份, 海南鸡饭); the rest are recycled or plain subtitle |
| bus | 14 | 2 (几号, 巴士站); the number read off the LED is the tool |
| Ya Kuan | 15 | 2–3 (套餐, 咖椰吐司) |
| haggle | 14 | 2 (太贵了, 便宜一点) |

Every mission ask becomes an action, or a choice at most once.

---

## 9. Build plan: independent workstreams

Each workstream is a branch off this one (`am-learnux`). The shared contract below lands first, as a small commit by (a), so the others can build against it.

**The shared contract** (one small commit, landed first by (a)):
- `src/ui/tokens.ts`: the style tokens.
- `src/ui/learnUi.ts`: the on-screen arbiter (`claim(layer, id, priority)` / `release`).
- `src/learn/plan.ts`: types for "teach items" (`TeachItem { id, when, tool }`).

| | Workstream | Files it touches | Depends on | Tests |
|---|---|---|---|---|
| **a** | **Visual system and components**: tokens; `<Subtitle>`, `<WordCard>`, `<Choice>`, `<Objective>`, `<Keycap>` (first-use legends), `useWorldAnchor` (project, spring, clamp, avoid player); the arbiter; notice queue; retire Oswald, banners and wiggles; restyle karaoke, radio and overheard subtitles; remove the top-left bars and badges strip, and the word counters; the corner HUD per §3.1 | new `src/ui/*`; `ViceHud.tsx`, `App.tsx` (HUD blocks only), `RadioLayer.tsx`, `ContextBubble.tsx`, `VehiclePrompt.tsx`, `hudAvoid.ts`, `index.css` | — | New `tests/ui_check.mjs`: no learning element left of x = 260 except the minimap; anchored cards within 40 px above their target's head; no overlap with the player box; at most one card. Screenshot set at 1440×900 and 390×844. |
| **b** | **World hints and opt-in word cards**: glyph hints (max 3, new and useful only); Q opens a `WordCard` above the target; hold Q for "more"; "taught" means opened (two-step); recall-first underline; the use-action hookup; no auto-play anywhere; audio setting (default: on-click only, with an off switch) | `LearnLayer.tsx` (split into `HintLayer.tsx` and `WordCardLayer.tsx`), `scanner.ts`, `phrasebook.ts`, `taught.ts`, `registry.ts`, `speak.ts` | a | Update `test-quiz-gate.ts` for two-step "taught"; `ui_check`: hint → Q → card anchored; no audio element plays without a key event (mock `playMandarinPronunciation`) |
| **c** | **Summonable teacher and desk class**: the intro walk-up; Z to summon; desk and whiteboard props (proper models, matched to real SG school desks, not boxes); entrances; class runner (2–3 items, formats); pop-ins; lesson-to-class mapping; her Maxwell table optional | new `src/lessons/classes.ts`, `src/components/lessons/ClassLayer.tsx`, `src/game/props/schoolDesk.ts`; `lessons/runner.ts`, `content.ts` (split into classes), `LessonsLayer.tsx`, `TeacherApp.tsx`; **GameEngine: one minimal hook** to place a prop and seat the player (`spawnProp`, `sitAt`), without touching camera or movement | a; b for WordCard | Update `tests/lessons_check.mjs` (summon anywhere, sit, 3 items, desk removed, no walk-to-table needed); `course-audit.ts` reports items per class ≤ 3 |
| **d** | **Pacing, recycling, spacing and journal**: the per-moment budget (≤ 3 new, ≥ 90% known); `scripts/pacing-audit.ts` over lessons, missions, story and orders; every use calls `phrasebook.review`; FSRS-lite optional; area sets and street progress; goals engine (three at a time) and rewards (discounts, 老顾客, unlocks); journal (J) replacing the phrasebook app and badges grid | `phrasebook.ts`, `lessons/review.ts`, new `src/learn/areas.ts`, `src/learn/goals.ts`, `src/components/learn/Journal.tsx`; `BadgesPanel.tsx` → Moments; `GtaPhone.tsx` (app entry); `food/order.ts` (discount hook) | a; b for "taught" | New `pacing-audit.ts` must pass in CI; unit tests for goals and area counts; `ui_check` opens J |
| **e** | **红乐 chapters 1–6 as action missions**: rewrite `story/missions.ts` per §8; subtitles during driving and walking (no standing line cards); one choice each; 14 teach items; skip and fast-forward on every line; NPC clearance fix; HONGLE.md updated | `src/story/*`, `docs/story/HONGLE.md`, `missions/runner.ts` (line → subtitle, skip/hold-to-skip, `callout` during movement), `MissionLayer.tsx` (to the new components); **GameEngine: spot clearance only** (placement helper, not movement code) | a; d's pacing audit to verify | Rewrite `tests/story_check.mjs` (play all 6, no standing card longer than one line, ≤ 1 choice per chapter, player more than 0.9 m from 红乐 at every beat); `test-quiz-gate.ts` §8 to the new teach lists |
| **f** | **Re-pace other missions, lessons and orders**: side missions and interiors per §8; order flow restyled (a 4–6 item menu page, teach cards with ≤ 3 items, "point at the menu" skip); first-steps opening replaced by the teacher's walk-up | `missions/content.ts`, `food/order.ts`, `OrderLayer.tsx`, `lessons/content.ts` (opening only; classes belong to c) | a, d | `order_check`, missions checks, the pacing audit |

**Order and merge risk:**
- (a) lands first, as one or two days of work.
- (b), (c), (d) and (e) can run in parallel; they touch disjoint files apart from `App.tsx` wiring, which each keeps to one block.
- (f) follows (d)'s audit.
- The only GameEngine changes are the prop/seat hook (c) and the spawn clearance helper (e). Both are small and additive, and neither touches camera, movement or vehicle collision (owned by SMOOTH and STUCK).

**Settings** (phone → Settings, workstream a):
- Pronunciation audio: off / on-click (default);
- Pinyin in subtitles: over the target word only (default) / whole line / never;
- English in subtitles: on (default) / off;
- Tone colours: off (default) / target word;
- Teacher pop-ins: on / off;
- Key hints: auto / always.

### 9.1 Public API (landed in (a))

Everything lives in `src/ui/`. Game code (story, missions, lessons, orders) calls `learnUi.ts` directly; it has no React or DOM in it. `LearnUiRoot` (mounted once in `App.tsx`) renders the state and owns the keys. Tests reach it all through `window.__ui`.

| File | What it is |
|---|---|
| `tokens.ts` | `T` (colours, fonts, sizes, radii, motion) and the shared `zb-*` CSS classes: `zb-key`, `zb-card`, `zb-in`, `zb-u` (target underline), `zb-u-thin` (due for review), `zb-glyph`, `zb-shadow` |
| `settings.ts` | `learnSettings.get/set/subscribe` (audio, pinyin, english, tones, popins, keyHints); `wantKeyHint(id)` / `sawKeyHint(id)` for first-two-times legends |
| `anchor.ts` | `Anchor` = `{ person: i }` · `{ spot: 'npc-…' }` · `{ at: {x,y,z} }` · `{ get: () => Vec3 \| null }`; `resolveAnchor`, `playerBox`, `distFromPlayer` |
| `learnUi.ts` | The API below |
| `LearnUiRoot.tsx` | Renderer; also exports `<Key>` and `<KeyLegend>` |

```ts
import { subtitle, wordCard, hint, choice, learnUi, hear } from '../ui/learnUi';

// A line of dialogue, bottom centre. Resolves 'done' after the reading time or 'skipped'.
// target: underlined in amber with pinyin over it; due: thin underline (known, due for review).
await subtitle.say('红乐', '把灯笼挂上去。', 'bǎ dēnglong guà shàngqu.', 'Hang the lanterns up.', { target: ['灯笼'] });
subtitle.skip(); subtitle.clear(); subtitle.current();

// One word card, above a person or thing (a new card replaces the old one). Space = hear it
// (only on that key press; never auto-play); Esc or Q closes; action keys run and close.
const id = wordCard.show({ spot: 'npc-satay-uncle' }, { hz: '沙爹', py: 'shādiē', en: 'satay', ctx: 'Uncle is calling out' }, {
  actions: [{ code: 'KeyE', key: 'E', label: 'Order', run: () => order() }],
  onClose: () => markTaught(['satay']),   // fires once, however it closes
  maxDist: 14,                             // closes when you walk away
  word: true,                              // false: a plain prompt card (no "Hear it")
});
wordCard.hide(id); wordCard.expand(); wordCard.current();

// A glyph above something worth learning. Up to three show (nearest); none while a card is open or
// while driving. The keycap appears within `near` metres.
hint.mark({ at: signPos }, { id: 'sign-pagoda', key: 'Q', near: 4, label: '宝塔街' });
hint.clear('sign-pagoda'); hint.clearAll('sign-');

// The one choice in a mission: number keys or click; Esc = -1.
const i = await choice.ask([{ label: 'Pay', hz: '买单' }, { label: 'Walk away' }], 'Auntie is waiting.');

// Arbiter: notices (top-centre) wait while busy(); panels (journal, class) claim the screen.
learnUi.claim('journal'); learnUi.release('journal'); learnUi.busy();
hear('你好', 'nǐ hǎo');   // the only audio entry point; call it from a key press or click
```

**Keys** (`LearnUiRoot`, capture phase, so they reach a line or card before older layers):
- Enter skips a line; Space skips too, but only on foot and with no card open (Space is the handbrake in a car).
- Holding the skip key for 350 ms fast-forwards: each following line resolves in about 220 ms until it's released.
- With a card open, Space plays the word and the card's action keys run; Esc or Q closes it.
- With a choice open, 1–9 pick and Esc cancels.

**Placement:**
- The card is centred above its anchor and follows a critically damped spring (ω = 18).
- It's clamped 24 px from the edges and kept above the bottom 150 px, where the subtitle and objective live.
- If it would cover the player, it lifts above their head, or moves beside them with the pointer dropped.
- DOM hooks for tests: `#zb-subtitle[data-who][data-hz]`, `[data-target]`, `#word-card[data-hanzi][data-anchor-xy]`, `.zb-hint[data-hint][data-shown][data-near]` and `#zb-choice`.

**Engine hooks used** (read-only, additive): `learnProject`, `learnPersonPos`, `learnWorld`, and two new ones, `learnPersonIndex(spotOrName)` and `learnFloorY(x, z)`. Nothing in camera, movement or vehicle code changed.

**HUD clean-up in (a):**
- Removed the stat bars, the level and XP line, the badge strip and the Words/Hanzi counter.
- The objective is one 15 px line, bottom centre, with an amber highlight; it fades after 8 s and returns when it changes.
- Banners are calm centred hanzi plus an amber score; notices are one quiet card that waits while anything is being read.
- The head prompt, action bubble and vehicle prompt use the card and keycap tokens, with no wiggle or pulse.
- Karaoke and the radio banner use the subtitle style: no box, amber for sung syllables, no tone colours.
- The controls hint and boot hint moved to bottom centre.
- Kept ids: `hud-objective`, `hud-notify`, `hud-banner`, `hud-head-prompt`, `context-bubble`, `vehicle-prompt`, `karaoke-lyrics`.

### 9.2 What landed in (b), (c) and (d)

**(b) Hints and opt-in word cards** (`components/learn/LearnLayer.tsx`):
- **Notice.** Up to three amber glyphs mark new things within 12 m (`hint.mark`, ids `lh-*`). There are none while driving, while a card is open, or while a look label is up. A glyph shows no words.
- **Look** (hold Q). A quiet label names the kind of thing ("Shop", "Bus stop"); for a word you already know, it gives the English so you recall the Chinese yourself. The id is still `#learn-tag[data-hanzi]` for tests.
- **Engage** (tap Q). One `wordCard` above the thing. Opening it is what teaches (`phrasebook.markSeen`); walking past or dwelling teaches nothing.
  - Space: hear it. T: say it (optional). K: later. M: more (characters, example, notes). Esc or Q: close.
- **Removed:** the right-docked inspect card, dwell-teaching, the left-side review nudge, and every auto-play.
- **Review and the "learn this first" card** are centred token cards. They have no tone colours, and they claim the arbiter.
- **Audio** (`services/geminiClient.ts`):
  - `playMandarinPronunciation` now plays only inside an explicit `listen()` call, which also respects Settings → audio off. `hear()` in `ui/learnUi.ts` wraps it.
  - Card openings, advancing lines, answers, runner `host.play`, quick checks, overheard and radio subtitles, direction calls and shouts are all silent now.
  - The "Hear it" buttons and the L, R and Space keys still play.
- **Tone colours** appear only inside an explicitly opened tone lesson (a focus card about tones, wrapped in `ToneScope`), and then as muted tints. Everywhere else: white hanzi, amber pinyin, muted English. Mastery dots use one amber ramp. Mission briefings no longer list words up front.
- **Left side is the minimap only:**
  - The opening card, task sheet, radio and overheard subtitles, and the legacy hawker menu moved (top-centre, right under the clock, or bottom-centre).
  - `ContextBubble` and `VehiclePrompt` hide while a card, choice or panel is up.

**(d) Pacing, recycling, journal, clearance:**
- `scripts/pacing-audit.ts` (`npx tsx scripts/pacing-audit.ts [--strict|--json]`) counts NEW items per moment, walking lesson steps, lessons, side missions and 红乐 chapters in play order, plus the share of known words in lesson lines.
  - Budget: at most 3 new items per moment, and lines at least 90% known.
  - First run: 12 of 112 moments over budget. All six 红乐 chapters are over (workstream e), along with four side missions, one lesson step and one lesson.
- **Recycling.** `phrasebook.used(text, ok)` runs on every answer in missions, orders, lessons and quizzes.
  - A due word counts as a review, and a miss always counts.
  - A correct use before the word is due is only an encounter, so Leitner boxes don't jump early.
- **Streets** (`learn/areas.ts`). Every static learnable belongs to the real street it stands on (`nearestStreet` over the OSM roads). Progress is the share of that street's words taught.
- **Goals** (`learn/goals.ts`):
  - Three at a time, from: look closer at 3 things, review 5, take a class, use 4 words in conversation, say a word.
  - Each has a cash reward and a quiet notice when done.
  - Counters: `goals.bump(kind)`; the phrasebook fires `use`.
- **Journal on J** (`components/learn/Journal.tsx`). It shows goals, the street you're on, street progress, words learned and due, and recent words; Enter reviews. It claims the arbiter.
- **Meeting-spot clearance** (`game/approach.ts`):
  - Story jumps place the player 1.6 m in front of the NPC they meet, facing them, and step aside if someone else stands there.
  - `__prog.tpFront(id)` does the same for tests, and `__prog.gap()` returns the distance to the nearest person.
  - `ui_check` asserts more than 0.9 m at the start of chapters 1 and 4.

**(c) The teacher on Z** (`components/lessons/ClassLayer.tsx`, `lessons/classes.ts`, `game/props/schoolDesk.ts`):
- **Z on foot** stages a class:
  - **Where.** The set goes on open ground: the player's spot, or the nearest one (up to 22 m) where the player, desk, board, her place and the camera are all off the road and clear of walls.
    - If the player has to move, the screen dips to black for a quarter of a second, as in a cutscene.
    - If there is no space at all, she says so.
  - **Traffic** holds within 16 m until the class ends.
  - **The props.** A Singapore combo school desk with "小明 was here" carved in the laminate and a crumpled spelling test (4/10, 加油!) on it. A mobile whiteboard, facing the player, headed with a big red 上课！, the class's words below, and marker doodles (a stick-figure car, a durian, a frowning face).
  - **The camera.** A staged shot from behind the player's right shoulder, with the board in the middle, the desk lower left and the teacher on the right. It eases in and blends back to the normal camera when the class ends.
- **Her arrival.** 黄老师 walks over and taps the board (it rocks on its stand): "上课！"
  - The first class adds her one-time line: "Hi, I'm your teacher. I'll come to you from time to time. Press Z whenever you want a class."
- **A class** is 2 or 3 items from her 15 lessons in course order (`CLASSES`: 43 classes, split evenly per lesson). Each item gets her subtitle line, then the board writes it, then a word card beside the board.
  - The first two classes also teach her classroom words 上课 and 下课, inside the same 3-item budget; anything cut waits for the next class.
- **Checks:** one per item, rotating between meaning, which and listen (listen only when audio is on).
  - A miss gets a sigh first: "Aiyo…", and a longer one the second time.
- **Wrap-up:** "下课！", then a verdict: "Full marks. Don't get proud ah." / "Not bad. Can go." / "Go home and revise, OK? Can go." She walks off; the set folds away.
- **Her personality:** a Singapore secondary-school teacher, deadpan and stern but warm. The jokes are about situations, never people. All her lines are short and none of them block:
  - Z in a car: "Park first. Safety."
  - Z during a class: "Already here, you know. Eyes on the board."
  - Another class within 90 s: "Again? Wah, so hardworking."
  - Leaving early: "Leaving already? Never mind. Next time."
  - Course finished: "You finished my whole course. Wah."
- **Controls:** Enter skips her lines; Esc leaves. Pop-ins come at most every 9 minutes (Settings → teacher pop-ins).
- **Board text** is drawn on a canvas on the front-facing plane only, so it never reads mirrored. The props are procedural (CREDITS.md).
- **Engine hooks** (additive; people, scene, traffic and a camera post-step only):
  - **People and scene:** `learnWalkPerson` (one walk per person; a newer walk or placement cancels it), `learnPlacePerson`, `learnScene`, `learnPersonYaw`.
  - **Placement:** `learnSpotClear` and `learnPlacePlayer` (the same player fields the learn debug hooks use).
  - **Sight:** `learnSightClear` and `learnHeadroom`, read-only raycasts against static meshes near the class (no people, no glass). The set is placed only where nothing waist-high stands under it (shrub beds, benches, planters) and the staged camera sees the board, the word card, the desk and her.
  - **Traffic:** `learnHoldTraffic`, one condition in the traffic speed loop. Its `walk` circle makes passers-by turn back rather than cross the set (one guard in the stroller loop).
  - **Camera:** `learnShot`, which eases the camera toward a staged pose after the rig has run and hands back with the rig's own `beginBlend`. The rig's camera and movement code is unchanged.

---

## 10. Questions for the owner
1. Summon key: **Z** is free. O, or Tab → phone → 黄老师, would also work.
2. Accent colour: amber `#F2B33D` is in the mockups. A jade green or 红乐 red are alternatives; the decision is one token.
3. Should 红乐's chapters require the teacher's matching classes first, or teach their 1–3 items in place? I recommend in place, with the teacher reviewing them afterwards.
4. Do we keep the fiction notice as a one-time full screen? HONGLE.md says yes, and I recommend keeping it, silent.

---

## Mockups

These are real game frames (headless, 1440×900) with the new UI drawn as an HTML overlay, positioned by projecting the target's head with the game camera. Contact sheet: `scratchpad/night/send/learnux_mockups.jpg`.

Caveats:
- The desk and whiteboard are box geometry built in the page for the mockup only; workstream (c) must model them properly.
- The whiteboard writing renders rotated and mirrored. That's a UV bug in the mockup only; the reshoot was cut short.
- The m6 frame still shows the clipping bug: 红乐 is behind the player at her spot.

| | |
|---|---|
| m1 | Hint above a hawker (far, then near with Q) |
| m2 | Word card centred above the hawker |
| m3 | Goal tracker and street progress |
| m4 | Journal |
| m5 | 黄老师's desk class in the street |
| m6 | Ch 1 briefing, after (before: audit 30-01) |
| m7 | The same line, "这个不能说……很好。很好。", in the same framing: before (current card) and after (subtitle) |
| m8 | Ch 1 as action: walk-and-talk, 名片 above her |
