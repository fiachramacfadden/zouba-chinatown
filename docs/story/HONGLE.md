# 红乐 · HÓNG LÈ: "State Secrets & Air Fryers"

*A satirical spy storyline for ZǒuBa 走吧. Playable since v0.4: see §10 for what was built and what moved.*

Status: v0.5 · playable · Owner: story · Branch: `am-hongle` (design from `am-story`)
Depends on: `src/missions/*` (mission card format), `src/learn/gate.ts` (teach-first gate), `src/lessons/*` on `am-lessons` (units U0–U9, listening, review).

**Changelog**
- v0.5.1 · 红乐 is also Alice Hong: her English name is on the back of her 名片, her phone contact and the office plaque; chapter 1 teaches both names (§1, §10).
- v0.4 · Built and playable end to end (`src/story`). Beats moved where the world stops short of Lau Pa Sat and Robinson Road (§10). The chicken-rice auntie in the finale is a generic 鸡饭阿姨 at Maxwell and the screen reads 鸡饭辣椒酱配方, so no real stall is named in the joke. M5 starts the van outside Swee Tower on Cecil St.
- v0.3 · Simpler cast: 红乐 now founds and runs Megaswee; the cast is just 红乐 and 小走 (Boss Ong, Chet / LumenCore and Agent Barb are cut); 8 missions became 6, all driven by 红乐's requests; the CBD build list is trimmed; the doc is shortened.

---

## 0. Opening notice (shown before Mission 1, and in Credits)

Shown full-screen and read aloud. The player must press a key to continue. It cannot be skipped the first time.

> **This is a work of fiction and parody.**
> 红乐 (Alice Hong), Megaswee Pte Ltd, and every person, company, deal, crate and air fryer in this story are invented. The story does not depict real events, real companies or real people, and it makes no claim about anyone's conduct. Any resemblance to real persons or businesses is coincidental, and any resemblance to the news is satire.
> The streets are real; the spies are not. Please do not try to buy ten thousand air fryers.
>
> **本故事纯属虚构，是一部讽刺喜剧。** 人物、公司和事件都是编的。
> běn gù shi chún shǔ xū gòu, shì yí bù fěng cì xǐ jù. rén wù, gōng sī hé shì jiàn dōu shì biān de.

(The Chinese line is shown, not tested. It sits above the player's level on purpose and is not part of the curriculum.)

**Research note (shape only).** In November 2026 the news covered new US licence requirements for shipping advanced AI chips to several Southeast Asian countries, Singapore among them, and reports of a Singapore-registered cloud company under investigation. **We take only the comic shape of this:** a tiny company buys an implausible mountain of chips and calls them something else on the forms. No real firm, executive, official or politician is named, depicted or alluded to by likeness. Megaswee's actual purpose (an AI trained to crack a chilli recipe) is deliberately absurd, so nobody could read it as a claim about a real case.

---

## 1. Cast

The story has two characters. Both are original; no names, faces, outfits or catchphrases are taken from real people.

### 红乐 Hóng Lè · Alice Hong: "Sister Hong" (红姐 Hóng jiě), founder and CEO of Megaswee Pte Ltd
- **Two names, one person:** 红乐 is her Chinese name (surname first: 红 Hóng, 乐 Lè); Alice Hong is her English name (given name first), the way many Singaporeans carry an English given name with their Chinese surname. Speaker labels stay 红乐. Anything written in English uses Alice Hong: the back of her 名片, her phone contact (`红乐 · Alice Hong (phone)`), the plaque in the Megaswee office, the map label. Other people call her either ("Ms Hong", "Alice"). The surname stays 红 everywhere (owner's decision; no 洪 variant).
- **Role:** the player's client and handler. She founded Megaswee, a ten-person "cloud" company in one office unit on Cecil Street that has somehow ordered billions in GPUs, which she lists as 空气炸锅 (air fryers) on every form "for privacy". Every mission is one of her requests.
- **Look:** early thirties, fair-skinned, with long straight black hair and a side part, in a simple sleeveless knee-length red dress and black flats, and a thermos of 菊花茶 chrysanthemum tea she never puts down. Plain and modern: no qipao, no glasses, no fan, no dragon motifs, no slinky silhouette. She is glamorous the way a very good lawyer is. An original design, modelled on no real person or photo.
- **Voice:** low, unhurried, crisp standard Mandarin; formal 您 with strangers, playful Singlish when teasing ("Wah, you very swee leh"). One beat of silence before every punchline.
- **Running gag:** each mission she asks the player for a "国家机密" (state secret) that plainly isn't one: the best kaya toast, the satay uncle's peanut-sauce ratio, the office Wi-Fi password, why Singaporeans reserve seats with a tissue packet. The player learns to refuse politely, and she quietly scores every refusal.
- **Catchphrase:** 合作愉快。 *hé zuò yú kuài*: "A pleasure doing business."

### The player: 小走 Xiǎo Zǒu ("Little Walk")
- A freelance courier with a second-hand van and a cover story: *"I import air fryers."* 红乐 nicknames them 小走 after the game's first word; the player can rename and customise as usual.
- **Arc:** happy to move "air fryers" for cash → suspicious → discovers that every job was a test, and every polite refusal a point.

### Background only
- **Megaswee staff:** unnamed extras at desks, always "at lunch". One optional receptionist may greet visitors.
- **The office cat:** a one-line gag only. Its cat bed is labelled *Head of Sales*.
- **Existing world NPCs** (the chicken-rice auntie, the satay uncle, kopi uncles and stall aunties) appear as they already do in the game, with no new arcs.

---

## 2. Arc at a glance

| # | Mission (cn · title) | 红乐's request | Location | Set piece | Activity type | Unit |
|---|---|---|---|---|---|---|
| 1 | 幸会 · The Business Card | "Work for me. Move some air fryers." | Amoy Street Food Centre | the two-handed card bow-off | formal-register dialogue | U10 |
| 2 | 暗号 · Password & Drop | "Collect the van key. Read my note." | Lau Pa Sat satay street → Amoy St / Ann Siang Hill | the satay uncle keeps answering the password | call-and-response drill + reading notes and signs | U11 |
| 3 | 不方便 · The Office Party | "Come to my party. Tell nobody anything." | Megaswee, Unit 08-08, Swee Tower (fictional), Cecil St | nosy small talk; the Wi-Fi "state secret" is on the whiteboard | small talk and polite refusals | U12 |
| 4 | 成交 · The Fee | "Name your price." | Amoy Street Food Centre, upstairs, over kopi | haggling with her over the fee; the "air fryer" invoice | negotiation, big numbers | U13 |
| 5 | 劫车 · The Van | "Take the 'server' van. Don't stop." | Boon Tat St → Robinson Rd → Cecil St → Cross St | carjack and chase; crates burst open on the satay street | audio-only driving callouts | U13 (review U5/U9) |
| 6 | 机房 · The Server Room | "Get inside. Read the screen." | "Swee DC1" (fictional warehouse interior) → Lau Pa Sat clock tower | heist; the twist; the auntie gets the last word | reading under pressure, then cumulative review | Review U10–U13 |

**The twist (two turns, both in Mission 6):**
1. **It was all hers.** The van in M5 and the server room in M6 belong to Megaswee. There was never a rival or a buyer: 红乐 had the player rob her own company to test them. The real job interview was the "state secret" asks, and every polite 这个不能说 earned a point. "你及格了。" (*"You passed."*)
2. **What the chips are for.** Megaswee's billions in "air fryers" run one AI with one task: cracking the chicken-rice auntie's chilli recipe. It hits 100% and prints: 辣椒、姜、蒜，还有……阿姨的心情。 ("Chilli, ginger, garlic, and… Auntie's mood."). The auntie reads it: 对啦。今天心情不好，不卖！ ("Correct. Bad mood today, not selling!"). 红乐 offers her card with both hands: 下次合作？

---

## 3. Learning design rules (apply to every mission)

**v0.5, action first (docs/learn/LEARN_UX.md §8).** Owner feedback on v0.4: too much talking and picking, too many words, too many dialogue boxes. The rules now:

- **You do things.** Each chapter is 3-5 action steps (drive, carry, sneak, stand under the lantern, type the code, take the exit). Lines are GTA-style subtitles that play while you move; Enter skips one, holding Enter fast-forwards.
- **1-3 new items per chapter, 14 across the six,** each taught in place on a small card above the person or thing, at the moment you need it. The briefing card says only "You'll pick up X and Y on the way".
- **At least 90% known.** Every scene's Chinese is words you already have or are learning right there; the rest is English. `tools/scene-novelty.ts` checks every scene of every mission.
- **At most one choice per chapter,** ideally an action (show the right card at the barrier, press the right lift button). Saying a word is a one-key action (T) at the moment it matters. No quiz stops.
- **Never test untaught words.** Every choice and gate proof goes through `host.gate()` / `quizAllowed`; `scripts/test-quiz-gate.ts` §6 and §8 prove it.
- **Audio only when you ask** (Space on a word card). No voice reads lines by itself.
- **Kind failure.** A wrong pick gets an in-character reply and another go; after two, a hint.

### New curriculum units (extending `am-lessons` `curriculum.ts`)

Levels refer to HSK 2.0 (H1/H2/H3+); **T** = theme chunk taught whole. *Verify against the new-HSK list before shipping.*

| Unit | cn · title | Can-do (CEFR) | Grammar | Prereqs |
|---|---|---|---|---|
| U10 | 名片 · Business introductions | A1+: introduce yourself formally, swap cards, say what you do, close politely | 您 vs 你; 是做…的; 姓 / 叫 | U1, U8 |
| U11 | 暗号 · Codes, times and notes | A2: understand times and places in short speech and notes; give a set reply | time words before the verb; 点; 第 + number; 别 + verb; A不A | U3, U5 |
| U12 | 不方便 · Small talk and polite refusal | A2: keep up small talk; decline personal questions politely | 能 / 不能; 不太 + adj.; 住在; 吧 to soften | U8, U10 |
| U13 | 成交 · Big numbers and the deal | A2: say and understand prices into the tens of thousands; counter-offer; close | 千 / 万 grouping; 最多; 一共; adj. + 一点 | U3, U6, U9 |

---

## 4. Missions

✓ = already in `src/learn/lexicon.ts`; everything else needs a lexicon entry. Pinyin follows the lexicon's convention.

### Mission 1 · 幸会 xìng huì · "The Business Card"
**Location:** Amoy Street Food Centre. **Unlock:** badges `nihao`, `zaijian` and the chicken-rice mission.

**Gameplay.** A text: "听说你很会开车。" (*"I hear you're a good driver."*). At a hawker table 红乐 introduces herself as Megaswee's founder and hires the player to move "some air fryers". **Set piece, the card bow-off:** she offers her card with both hands; the player must take it with both hands (hold both shift keys), or get an arched eyebrow: 一只手？ The player's own card is a used kopi receipt; she accepts it with perfect dignity. First "state secret": 谁家的咖椰吐司最好吃？ (*"Whose kaya toast is best?"*). Correct play: a polite refusal.

| Hanzi | Pinyin | English | Level / tag |
|---|---|---|---|
| 您好 | nín hǎo | hello (polite) | H2 🎩 |
| 这是我的名片 | zhè shì wǒ de míng piàn | this is my card | T 🎩 |
| 幸会 | xìng huì | a pleasure to meet you | T 🎩 |
| 您贵姓？ / 我姓… | nín guì xìng? / wǒ xìng… | your surname? / my surname is… | H2 🎩 |
| 你是做什么的？ | nǐ shì zuò shén me de? | what do you do? | H1 |
| 我是做空气炸锅的 | wǒ shì zuò kōng qì zhá guō de | I'm in the air-fryer business | T |
| 公司 | gōng sī | company | H2 |
| 合作愉快 | hé zuò yú kuài | a pleasure doing business | T 🎩 |
| 这个不能说 | zhè ge bù néng shuō | I can't say (that) | H1 (chunk) |

> **红乐:** 您好。我是红乐，Megaswee的老板。这是我的名片。
> *nín hǎo. wǒ shì hóng lè, Megaswee de lǎo bǎn. zhè shì wǒ de míng piàn.* Hello. I'm Hong Le, Megaswee's boss. This is my card.
> **Player (ask):** ✅ 幸会幸会！ / ✗ 你好吗？ / ✗ 再见！
> **红乐:** 你是做什么的？
> **Player (ask):** ✅ 我是做空气炸锅的。
> **红乐:** 空气炸锅？很好。我最喜欢……空气。
> *kōng qì zhá guō? hěn hǎo. wǒ zuì xǐ huan… kōng qì.* Air fryers? Excellent. I do love… air.

**Activity:** formal-register dialogue with a gesture ritual, then a register check (🎩 您好 for 红乐 vs 👕 你好 / "uncle, morning!" for the kopi uncle).

### Mission 2 · 暗号 àn hào · "Password & Drop"
**Location:** Lau Pa Sat 老巴刹 at dusk (Boon Tat Street 文达街 closed for satay), then Amoy Street 厦门街 and Ann Siang Hill 安祥山. Drops are on the street, **never** inside a temple or mosque. **Unlock:** M1.

**Gameplay.** 红乐 texts a password: **今天的沙爹辣不辣？ / 不辣，可是很贵。** The van key is in a satay-stick tin at one of three stalls. **Set piece:** whenever the player says the line, the satay uncle cuts in: 不辣！我的沙爹最便宜！ Three rotations (今天下雨吗？/ 下雨，可是不冷) make it a frame-substitution drill. In the tin is 红乐's note: "老地方。左边第二个灯笼下面。别告诉别人。" The player reads street signs to find "the old place" (Amoy St) and counts lanterns. State secret: the satay uncle's peanut-sauce ratio (refuse: 这个不能说).

| Hanzi | Pinyin | English | Level / tag |
|---|---|---|---|
| 暗号 | àn hào | password | T |
| 沙爹 / 串 | shā diē / chuàn | satay / measure word for sticks | T 🇸🇬 / H3+ |
| 辣不辣？ | là bu là? | is it spicy? | A不A (辣 ✓) |
| 可是 / 很贵 | kě shì / hěn guì | but / expensive | H2 |
| 老地方 | lǎo dì fang | the usual place | T |
| 左边 / 第二个 | zuǒ biān / dì èr ge | left side / the second one | H2 |
| 灯笼 ✓ / 下面 | dēng long / xià miàn | lantern / under | T / H1 |
| 别告诉别人 | bié gào su bié rén | don't tell anyone | H2 |
| 厦门街 / 安祥山 | xià mén jiē / ān xiáng shān | Amoy St / Ann Siang Hill | sign |

> **Stall uncle:** 今天的沙爹辣不辣？
> **Player (ask):** ✅ 不辣，可是很贵。 / ✗ 很辣！ / ✗ 我要十串。
> **红乐 (text, after the note):** 你看懂了？很好。猫没有看懂。
> *nǐ kàn dǒng le? hěn hǎo. māo méi yǒu kàn dǒng.* You understood it? Good. The cat didn't.

**Activity:** call-and-response drill (sayable; a "say it smoothly" bonus, never a gate), then reading environmental print through `scanner.ts`. The lantern pick happens in the world, with no modal; English appears only after the solve.

### Mission 3 · 不方便 bù fāng biàn · "The Office Party"
**Location:** Megaswee Pte Ltd, Unit 08-08, *Swee Tower* (a fictional generic glass tower on Cecil Street 丝丝街). Ten desks, a whiteboard reading "GPU = 好", the cat bed labelled *Head of Sales*. **Unlock:** M2.

**Gameplay.** 红乐 invites the player to Megaswee's "Series A party" (a cake shaped like a server), in cover. Staff extras and the receptionist make nosy small talk; truthful answers raise Suspicion and rude ones cost face. A **Cover Meter** flags contradictions with M1 ("air fryers"). In the earpiece 红乐 asks for the evening's "state secret": the office Wi-Fi password. It's `swee123lah`, on the whiteboard behind her the whole time.

| Hanzi | Pinyin | English | Level / tag |
|---|---|---|---|
| 你做什么工作？ | nǐ zuò shén me gōng zuò? | what's your job? | H1 |
| 你住在哪里？ / 我住在牛车水 | nǐ zhù zài nǎ lǐ? / wǒ zhù zài niú chē shuǐ | where do you live? / I live in Chinatown | H1 |
| 结婚了吗？ | jié hūn le ma? | are you married? | H3+ |
| 不太清楚 | bú tài qīng chu | I'm not too sure | H3+ |
| 以后再说吧 | yǐ hòu zài shuō ba | let's talk about it later | H3+ |
| 不方便 | bù fāng biàn | it's not convenient (to say) | H3+ 🎩 |
| 这个不能说 | zhè ge bù néng shuō | I can't say (that) | H1 |
| 密码 | mì mǎ | password | T |

**Refusal ladder (the learning core):** 不太清楚 (softest) → 以后再说吧 (deferring) → 不方便 (polite firm 🎩) → 这个不能说 (spy-classic). 红乐 rates each one out of ten.

> **Receptionist:** 结婚了吗？
> **Player (ask, any of these):** ✅ 不方便说。/ ✅ 以后再说吧。/ ✗ 结婚了吗？
> **Receptionist:** 哎呀，年轻人都不方便！
> **红乐 (earpiece):** 问Wi-Fi密码。这是国家机密。
> **Player:** 请问，Wi-Fi密码是什么？ → *"swee一二三lah。在后面，你看。"*
> **红乐:** ……国家机密，在白板上。很好。
> *… guó jiā jī mì, zài bái bǎn shàng. hěn hǎo.* … A state secret, on the whiteboard. Wonderful.

**Activity:** cover-story small talk with branching asks; **more than one right answer** (`accept`), because choosing the register is the skill. A repeat in casual register (你 / 👕) with a younger extra gives contrast.

### Mission 4 · 成交 chéng jiāo · "The Fee"
**Location:** Amoy Street Food Centre 厦门街熟食中心, upstairs tables, over kopi. **Unlock:** M3 + U13 lesson "big numbers".

**Gameplay.** 红乐 offers the van job and asks the player to name a fee. **Set piece:** she haggles like a hawker while sliding over an invoice for "空气炸锅 × 一万个". **Teaching beat:** the 万 shift (一万 = 10,000; 十万 = 100,000), with a slider showing the commas jump. When the player glances at the invoice total, 几十亿 (several billion, recognition only), she pauses one beat: 这是国家机密。 State secret of the day: why Singaporeans chope seats with tissue packets.

| Hanzi | Pinyin | English | Level / tag |
|---|---|---|---|
| 多少钱 ✓ / 太贵了 ✓ | duō shao qián / tài guì le | how much? / too expensive | H1 |
| 便宜一点 ✓ | pián yi yì diǎn | a bit cheaper | H2 |
| 一万 / 两万 / 九千九 | yí wàn / liǎng wàn / jiǔ qiān jiǔ | 10,000 / 20,000 / 9,900 | H2–H3 |
| 最多 / 一共 | zuì duō / yí gòng | at most / altogether | H2 / H3+ |
| 可以吗？ / 成交 | kě yǐ ma? / chéng jiāo | is that OK? / deal! | H2 / T |
| 几十亿 | jǐ shí yì | several billion (recognition only) | T |

> **红乐:** 你要多少钱？
> **Player (ask):** ✅ 两万块。 / ✗ 两块。
> **红乐 (to 两块):** 两块？两块是kopi啦。
> **红乐:** 两万？太贵了。九千九，可以吗？
> **Player (ask):** ✅ 最多……一万五，可以吗？
> **红乐:** 成交。合作愉快。
> **红乐 (invoice):** 一个空气炸锅，几十万块。这个空气，很贵。
> *yí ge kōng qì zhá guō, jǐ shí wàn kuài. zhè ge kōng qì, hěn guì.* One air fryer, hundreds of thousands. That's some expensive air.

**Activity:** match spoken prices to figures (listening), counter-offer (choice or speech), one "一共" total with taught numbers only. The 万 slider is optional phone practice.

### Mission 5 · 劫车 jié chē · "The Van"
**Location:** Friday, 10 p.m., Boon Tat St 文达街 → Robinson Rd 罗敏申路 → Cecil St 丝丝街 → Cross St 克罗士街. **Unlock:** M4.

**Gameplay.** 红乐: "Take the server van." A white van stencilled **空气炸锅 · THIS SIDE UP** sits idling; the player carjacks it (F, GTA-style). Unnamed security and the police give chase (wanted stars, as now). 红乐 directs over the radio, audio plus HUD strip only. **Set piece:** on a hard turn into Boon Tat Street the back doors fly open and crates bounce between the satay grills. One splits: GPUs wrapped in air-fryer manuals. The satay uncle uses one to fan his charcoal.

| Hanzi | Pinyin | English | Level / tag |
|---|---|---|---|
| 左转 ✓ / 右转 ✓ / 直走 ✓ | zuǒ zhuǎn / yòu zhuǎn / zhí zǒu | left / right / straight | U5 |
| 快一点！ / 慢一点！ | kuài yì diǎn! / màn yì diǎn! | faster! / slower! | H2 |
| 小心！ | xiǎo xīn! | careful! | H3+ (already in game) |
| 前面有警察 | qián miàn yǒu jǐng chá | police ahead | H1 + ✓ |
| 停车 ✓ / 下车 ✓ | tíng chē / xià chē | stop / get out | U9 |

> **红乐:** 上车！快一点！ … 前面有警察……右转！ … 慢一点，小心沙爹！
> **红乐:** 停车。下车。我们走路。

**Activity:** audio-only command comprehension while driving, each callout taught on the intro card and measured by `ctx.heard`. A parked debrief replays missed callouts with subtitles.

### Mission 6 · 机房 jī fáng · "The Server Room" (heist + finale)
**Location:** "Swee DC1", a fictional unmarked warehouse **interior** (no real data centre or operator depicted); finale at the Lau Pa Sat clock tower. **Unlock:** M5.

**Gameplay.** 红乐 reads the keypad code over the radio: **八八八六六六** ("the luckiest door in Singapore"). The player reads signs under time pressure by walking to the right door, with no modal (机房, 禁止进入 ✓, 危险, 出口 ✓). A night guard extra asks 你是新来的吗？ and the player keeps cover. Inside, ten thousand GPUs keep one tray of kaya toast warm; the giant screen reads **天天辣椒酱配方 · 进度 99.9%**.

**Finale.** At the clock tower 红乐 sips chrysanthemum tea and reveals the twist (§2): the van and the server room were hers; the real test was the refusals. The AI hits 100%; the chicken-rice auntie (existing NPC) reads the printout, shrugs and closes the stall.

| Hanzi | Pinyin | English | Level / tag |
|---|---|---|---|
| 机房 / 危险 | jī fáng / wēi xiǎn | server room / danger | T / H3+ |
| 出口 ✓ / 入口 | chū kǒu / rù kǒu | exit / entrance | U5 |
| 你是新来的吗？ | nǐ shì xīn lái de ma? | are you new here? | H2 |
| 辣椒酱 / 配方 | là jiāo jiàng / pèi fāng | chilli sauce / recipe | T |
| 国家机密 | guó jiā jī mì | state secret | T |
| 你及格了 | nǐ jí gé le | you passed | T |
| 下次合作？ | xià cì hé zuò? | work together next time? | H1 + T |

> **红乐:** 那辆车？我的。这个机房？也是我的。
> *nà liàng chē? wǒ de. zhè ge jī fáng? yě shì wǒ de.* That van? Mine. This server room? Also mine.
> **红乐:** 你说了十二次"这个不能说"。你及格了。
> *nǐ shuō le shí èr cì "zhè ge bù néng shuō". nǐ jí gé le.* You said "I can't say" twelve times. You passed.
> **Screen:** 配方：辣椒、姜、蒜，还有……阿姨的心情。
> **Auntie:** 对啦。今天心情不好，不卖！
> **红乐 (card, both hands):** 下次合作？
> **Player (ask, sayable):** ✅ 合作愉快！

**Activity:** timed reading-and-navigation heist, then the **debrief interrogation**: 8–10 seated questions drawn only from chunks taught in M1–M6, weighted toward items due in `review.ts`. The player must give the *right refusal* to "state secret" asks and real answers to the rest. Gated through `quizAllowed`.

---

## 5. Spaced practice

Every core chunk returns in at least two later missions and in 红乐's **daily phone check-in** (Tab phone, never while driving: one question from the `review.ts` due queue, e.g. "今天的暗号是……?").

| Chunk | Taught | Recurs in |
|---|---|---|
| 您好 / 幸会 / 名片 / 合作愉快 | M1 | M4 (closing the deal), M6 (card, sayable) |
| 我是做…的 (cover) | M1 | M3 (Cover Meter), M6 (night guard) |
| 这个不能说 → refusal ladder | M1 chunk; full ladder M3 | **every** state-secret ask, the M6 review |
| A不A / 可是 / 别 + verb | M2 | M3 small talk, M4 haggling, daily check-in |
| 左边 / 第二个 / signs | M2 | M5 (左转 / 右转), M6 doors |
| 万 / 最多 / 一共 | M4 | M6 keypad, daily check-in prices |
| 快一点 / 慢一点 / 小心 | M5 | M6 radio, free-roam driving |
| Existing words (多少钱, 太贵了, 停车, 下车, 不好意思, 出口, 禁止进入) | U3, U5, U9 | M2–M6, so spy missions double as review |

---

## 6. CBD build list (only what the arc needs)

New district **CBD West**, adjoining the current Chinatown tiles east of South Bridge Road / Neil Road. OSM footprints + Photorealistic 3D Tiles, the shophouse kit and photogrammetry mask; extend the `chinatownGps` bounds, same origin.

**Real streets** (verify sign Chinese on site)
| Street | Chinese | Used in |
|---|---|---|
| Amoy Street | 厦门街 | M2 lantern drop; Amoy Street Food Centre (M1, M4) |
| Ann Siang Hill | 安祥山 | M2, walk-only |
| Telok Ayer Street | 直落亚逸街 | M2 signage; Thian Hock Keng and Al-Abrar Mosque as **landmarks only** |
| Boon Tat Street | 文达街 | M2, M5 (closes to cars at night: scripted toggle) |
| Robinson Road | 罗敏申路 | M5 chase |
| Cecil Street | 丝丝街 | M3 Swee Tower, M5 chase |
| Cross Street | 克罗士街 | M5 chase exit back to Chinatown |

**Real landmarks (exteriors):** Lau Pa Sat 老巴刹 (octagonal hall, clock tower, satay street); Amoy Street Food Centre 厦门街熟食中心 (interior tables, reusing the `maxwellHall` stall/table kit).

**Fictional builds (generic façades, no real logos or tenants)**
- **Swee Tower, Unit 08-08:** lobby + Megaswee office interior (desks, whiteboard, cat bed).
- **Swee DC1:** unmarked warehouse interior; nondescript loading-bay exterior.
- **The 空气炸锅 van:** stencilled decal; crate props (GPU and air-fryer variants).
- **The "老地方" lantern:** one Amoy St shophouse lantern.

**Scanner signage:** the street names above; 出口, 入口, 禁止进入, 危险, 机房; stall boards (沙爹, 一串 x 块).

---

## 7. Singlish hooks

Singlish is the local cover: 红乐 says a spy with only textbook Mandarin "sounds like a spy". Every chip carries an origin note.

| Singlish | Meaning | Root | Where |
|---|---|---|---|
| **swee** | great, perfect | Hokkien 媠 *suí* "beautiful" | Megaswee's name; 红乐's top praise |
| **leh / lah** | gentle push / certainty | debated; Hokkien, Cantonese, Malay | 红乐 teasing; the receptionist |
| **can or not?** | is it possible? | calque of 可不可以 | 红乐 in M4: "一万五, can or not?" |
| **chope** | reserve a seat (with tissues) | English "chop" (a stamp) | M4 state secret |
| **jialat** | terrible | Hokkien 食力 *chia̍h-la̍t* | M5 crate burst |

Later branches (Hokkien, Cantonese, Malay, Tamil) attach to existing world NPCs, not new characters.

---

## 8. Shareable moments

1. **The card bow-off:** both hands, and the player's card is a kopi receipt.
2. **"我最喜欢……空气。"**
3. **The satay uncle answers the spy password.**
4. **The Wi-Fi state secret is on the whiteboard.**
5. **"两块是kopi啦。"**
6. **A GPU used as a satay fan.**
7. **"那辆车？我的。"**: the twist line, built for a quote card.
8. **"你说了十二次'这个不能说'。你及格了。"**: a per-player count, so every share differs.
9. **"阿姨的心情"**, and the auntie closing the stall.

Photo mode burns in bilingual subtitles (汉字 + pinyin + English), so shared clips teach on their own.

---

## 9. Risks and safeguards

### Risks
- **Proximity to a real case.** *Mitigation:* Megaswee is a joke name with an impossible plot (chilli-recipe AI, a cat as head of sales); no dates, figures, executives or officials from the real case. Fallback name: **Swee-Swee Cloud Pte Ltd**.
- **Real hawker stall.** *Mitigation:* affectionate portrayal; the recipe is never revealed. Fallback: fictional stall **甜甜鸡饭 Tián tián jī fàn**.
- **Spy-woman stereotypes.** *Mitigation:* 红乐 is competent, funny and plainly dressed; never sexualised, no "dragon lady" or "exotic" coding, no qipao-as-costume.
- **National caricature.** *Mitigation:* there is no foreign villain; the only "client" is 红乐 herself, and the jokes are about paperwork, ambition and food.
- **Glamorising smuggling.** *Mitigation:* nothing leaves Megaswee; every "theft" was 红乐's own test, and the plot rewards discretion and honesty.
- **Places of worship** (Thian Hock Keng, Al-Abrar Mosque). *Mitigation:* landmarks only; no chases, drops or noise on the grounds.
- **Above-level language / driving attention.** *Mitigation:* T chunks taught whole and recognition-only; no modals while driving.
- **Names that may belong to real people.** *Mitigation:* run a name search on 红乐 before voice casting; rename on a collision.

### Safeguards checklist (sign-off before production)
- [ ] The opening notice shows before M1 (it cannot be skipped the first time) and appears in Credits.
- [ ] No real person's name, likeness or voice. Her English name "Alice Hong" is invented: check it against real executives in the news before release, as with Megaswee. No real tech CEO by name, look or catchphrase; 红乐's design as Megaswee's CEO is checked against well-known executives.
- [ ] 红乐's look and voice are original and approved by the design lead; nothing is sexualised and nothing is coded as an "exotic Asian spy".
- [ ] The humour targets absurdity (company size vs order size, air-fryer labels, chilli "state secrets"), with no factual claims about real people or companies.
- [ ] No ethnic jokes. China, Singapore and the US are each treated good-naturedly. Singlish is presented with pride and origin notes, never as a punchline about the speaker.
- [ ] Real places are depicted respectfully; places of worship are landmarks only.
- [ ] All Mandarin is reviewed by a native speaker familiar with Singapore usage (沙爹, 打包, 安娣, 德士).
- [ ] Every ask has `tests`; `scripts/test-quiz-gate.ts` passes with the new missions; every tested word is on that mission's intro card or in a prerequisite unit.
- [ ] Speaking is optional on every ask. No popups while driving.
- [ ] Street-sign Chinese is verified on site or from official signage before modelling.
- [ ] Megaswee and Swee Tower have been run through name searches for real companies, and renamed on a collision.

---

## 10. What was built (v0.5, action first)

The v0.4 chapters (below, kept for the record) taught 131 items on intro cards and played as dialogue. v0.5 rebuilds them as action on the shared learning UI (`src/ui/learnUi.ts`: subtitles, in-place word cards, one choice):

| Ch | What you do | New items | The one choice |
|---|---|---|---|
| 1 幸会 | take her card with both hands (红乐 on the front; it turns over to Alice Hong, Founder & CEO), get a car, pick her up, drive to Swee Tower; at the barrier show the right card; say 您好 to the guard (T) | 您好 名片 红乐 (her two names; hold Q for why) | 名片 or the kopi receipt |
| 2 暗号 | read the satay uncle's note, walk to Amoy St, stand under the second lantern on the left, then drive to Ann Siang Hill as she calls left and right on the phone | 左边 灯笼 右边 | none |
| 3 不方便 | carry a box from the van into Swee Tower, press the lift button for 八楼, refuse the receptionist (T 这个不能说), ride back down | 八 楼 这个不能说 | the lift button |
| 4 成交 | drive her to the kopi stall (ask 多少钱), knock the bak kwa price down (T 太贵了), refuse a nosy question, close the deal | 太贵了 成交 | 成交 or 太贵了 again |
| 5 劫车 | take the van and drive; her radio calls 快一点, 左边, 右边, 停车 and 下车, and you act on them; no card ever opens at the wheel | 快一点 停车 | none |
| 6 机房 | type the code (8888), sneak past the guard when he looks down, find the door marked 机房, get out by 出口, then the finale at Maxwell | 机房 出口 | keep or shred the printout (both fine) |

Tests: `tools/scene-novelty.ts` (every scene >= 90% known, <= 3 new, <= 1 choice), `npm run test:quiz-gate` §8, and `tests/story_check.mjs`, which plays all six as action through the debug hooks.

### Humour (v0.5 pass)

Short, skippable, never a stop of its own: most gags ride on lines that already play while you drive or walk.
The joke is always the situation (spy craft applied to air fryers, Singapore habits taken seriously by spies),
never a race, an accent or a real person, and no real company.

| Ch | Dialogue | In the world |
|---|---|---|
| 1 | the kopi receipt you hand over as your card; the cat is Head of Sales; her 名片 is also a USB stick and a ruler ("do not put it in the toaster"); "we are a normal company. Normal. Very normal."; the guard: she choped the visitor bay with a tissue packet, since March | |
| 2 | the key's tape says TOP SECRET KEY in marker; "keep going and you reach Malaysia"; she stands in a parking space choped with a tissue packet; the key opens nothing, it was a reading test | |
| 3 | nosy staff ask your salary; Ding: a dentist's waiting room; the cat is employee of the month twelve months running ("I have spoken to HR") | EMPLOYEE OF THE MONTH poster (the cat, JAN–DEC); LIFT RULES: no durians, no state secrets, no choping the lift; a tissue packet on every chair and nobody sitting |
| 4 | she skips a fifty-person kopi queue; "Forty, can or not?"; the cat negotiates better than you; ten thousand air fryers that each cost more than a car | |
| 5 | "Police ahead! Look normal!"; the stop: "Any durian inside?" "Only air fryers?" "OK, can go."; "those are very small air fryers" | the van: 空气炸锅 · NOTHING SUSPICIOUS INSIDE; the crate that bursts shows a GPU in an air-fryer manual |
| 6 | the code is the luckiest number, 八八八八; "be a coat stand"; "must be the cat"; GPUs kept warm by a tray of kaya toast; the alarm plays her ringtone; the recipe's secret is the auntie's mood | DC1 sign: NO PARKING · NO DURIANS; boxes CONTENTS: 100% AIR; PLEASE DO NOT CHOPE THE SERVERS (with a tissue packet on the rack) |

Side missions: every free table choped with tissue packets (chicken rice); a fare whose son stops for every
bubble tea, a five-stars-if-the-queue-is-short fare, a photo "of me, not of your thumb" (taxi); Auntie Koh
choped the queue with her umbrella (bus); "today's last price, tomorrow got another one" (haggle); Mr Wang's
map was for a different city (tourist); "in Singapore we believe in signals" (police chase).

## 10a. What was built (v0.4, superseded)


**Code:** `src/story/` (`missions.ts` the six chapters, `words.ts` the 62 story words merged into the lexicon, `places.ts` every story point, `rooms.ts` the two fictional rooms, `world.ts` the props, `state.ts` the refusal score). The chapters are ordinary side missions on `src/missions/runner.ts`, so the intro card teaches first, every ask goes through the quiz gate, wrong answers get an in-character reply, a hint and the answer after three tries, and speaking is optional. `scripts/test-quiz-gate.ts` §8 proves the story's rules; `tests/story_check.mjs` plays all six chapters headless.

**Unlock:** chapter 1 needs 你好, 再见 and the chicken-rice order (点菜, the side mission at Tian Xian); each chapter needs the one before. Debug: `window.__prog.story(n)` or `?story=n` jumps into chapter n with the earlier ones granted.

**How each chapter plays**
1. **幸会** at Amoy Street Food Centre (north entrance): the fiction notice (full screen, read aloud, Enter after a few seconds), then formal greetings, the two-handed card (hold both Shift keys; one hand just gets 一只手？), your surname, your cover story, a register check with the kopi uncle, state secret #1 (kaya toast), 合作愉快.
2. **暗号** on Boon Tat St: three satay stalls and the password drill (the satay uncle butts in; the auntie makes small talk in the same 可是 frame; the third stall answers), the note, then find 厦门街 by its street signs and walk under 左边第二个灯笼 (no card: wrong lanterns get a radio nudge). Bring the key to 红乐 on Ann Siang Hill; state secret #2 (peanut sauce).
3. **不方便** at Swee Tower, Cecil St: walk to the lobby door and the lift takes you to Unit 08-08 (8th floor, a room inside the tower footprint): cover story, small talk, the refusal ladder (any polite refusal counts), the intern's secret, the Wi-Fi password that is on the whiteboard, 红乐 scores the refusals out of ten, then the lift back down.
4. **成交** at Amoy Street Food Centre: name your fee (两块 is a kopi), counter-offer (or take 九千九 and be teased), hear the petrol price, add it up with 一共, read 几十亿 on the invoice, state secret #4 (tissue-packet chope), shake on it.
5. **劫车** from Cecil St: carjack the 空气炸锅 van (F), two wanted stars, and 红乐 on the radio: heard, never shown (a small radio light only). Direction calls are worked out from where the van faces; 快一点 when you dawdle, 前面有警察 when a patrol is close, 慢一点/小心 when the crates fly out by the satay grills. 停车, 下车, then the parked debrief replays the lines you missed with subtitles. A police stop is no failure: 红乐 rings the officer, "that van is mine".
6. **机房** at Swee DC1, Stanley St: the keypad code 八八八六六六, the night guard, then the four signed doors (危险 / 出口 / 机房 / 禁止进入) read in the world, the screen (鸡饭辣椒酱配方 · 99.9%), out through 出口, and the finale at Maxwell: five review questions, the twist, the refusal count (你说了 N 次"这个不能说"。你及格了。), the printout, the auntie, 合作愉快.

**Moved beats (the world stops at about x = −540 m, just short of Lau Pa Sat and Robinson Road; extending the OSM extract and the tile mask was left for later):**

| Design | Built | Why |
|---|---|---|
| Satay street by Lau Pa Sat (Boon Tat St east of Robinson Rd) | Boon Tat St between Telok Ayer St and the CBD edge, one block west | same street; the Lau Pa Sat block is outside the built world |
| M5 chase Boon Tat → Robinson → Cecil → Cross | Cecil St (Swee Tower) → McCallum St → Telok Ayer St, past the satay grills → Cross St | Robinson Rd is not in the road data; McCallum St links Cecil and Telok Ayer the same way |
| M5 van idling on Boon Tat St | outside Swee Tower on Cecil St | it is Megaswee's van, and the route then passes the satay street mid-chase |
| Finale at the Lau Pa Sat clock tower | Maxwell Food Centre, by the chicken-rice stall | Lau Pa Sat is outside the world; Maxwell is where the chicken-rice auntie already works |
| Swee DC1 "warehouse" (location open) | an unmarked loading bay on Stanley St, in a mid-rise footprint | a quiet back street between Cecil and Telok Ayer |
| Unit 08-08 lobby + office | one room, 30 m up inside a Cecil St tower footprint, reached by walking into the lobby door | no lobby interior; the "lift" is a short teleport |

**Not built yet (from this design):** the daily phone check-in from 红乐 (§5), the Suspicion / Cover meter (wrong answers get in-character replies instead), photo-mode subtitle burn-in, Boon Tat St closing to cars at night, the 万 slider, the satay uncle fanning charcoal with a GPU (the crates do burst open, one showing a GPU in an air-fryer manual), curriculum units U10–U13 in the lesson course (the words are taught on each chapter's intro card), native-speaker review of the Mandarin, and the name searches in the safeguards checklist.
