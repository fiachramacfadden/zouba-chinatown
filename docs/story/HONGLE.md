# 红乐 · HÓNG LÈ: "State Secrets & Air Fryers"

*A satirical spy storyline for ZǒuBa 走吧. Design outline only, no game code yet.*

Status: draft v0.1 · Owner: story · Branch: `am-story`
Depends on: `src/missions/*` (mission card format), `src/learn/gate.ts` (teach-first gate), `src/lessons/*` on `am-lessons` (units U0–U9, listening, review).

---

## 0. Opening notice (shown before Mission 1, and in Credits)

Shown full-screen and read aloud. The player must press a key to continue. It cannot be skipped the first time.

> **This is a work of fiction and parody.**
> 红乐, Megaswee Pte Ltd, LumenCore, and every person, company, deal, crate and air fryer in this story are invented. The story does not depict real events, real companies or real people, and it makes no claim about anyone's conduct. Any resemblance to real persons or businesses is coincidental, and any resemblance to the news is satire.
> The streets are real; the spies are not. Please do not try to buy ten thousand air fryers.
>
> **本故事纯属虚构，是一部讽刺喜剧。** 人物、公司和事件都是编的。
> běn gù shi chún shǔ xū gòu, shì yí bù fěng cì xǐ jù. rén wù, gōng sī hé shì jiàn dōu shì biān de.

(The Chinese line is shown, not tested. It sits above the player's level on purpose and is not part of the curriculum.)

### Research note (shape only)

In November 2026 the news covered new US licence requirements for shipping advanced AI chips to several Southeast Asian countries, Singapore among them. Reports said a Singapore-registered cloud company was under investigation for allegedly moving GPUs on to restricted buyers, and that Singapore was engaging local firms and talking to Washington. **We take only the comic shape of this:** a tiny company buys an implausible mountain of chips, everyone has paperwork questions, and nobody quite knows who is buying what. No real firm, executive, official or politician is named, depicted or alluded to by likeness. Megaswee's plot (an AI trained to crack a chilli recipe) is deliberately absurd, so nobody could read it as a claim about a real case.

---

## 1. Cast

All characters are original. No names, faces, outfits or catchphrases are taken from real people.

### 红乐 Hóng Lè: "Sister Hong" (红姐 Hóng jiě)
- **Role:** the player's client and handler. She runs 红乐贸易 *Hong Le Trading* from upstairs in an Amoy Street shophouse. Her business card says 进出口：什么都有 ("Import–export: everything"), and it lists eight phone numbers.
- **Look:** late forties. A silver-streaked chin-length bob, oversized tortoiseshell glasses, a sharply tailored persimmon-red trouser suit worn with spotless white sneakers, an abacus keychain, and a thermos of 菊花茶 chrysanthemum tea she never puts down. **Not** a qipao, not a fan, no dragon motifs, no slinky silhouette. She is glamorous the way a very good lawyer is.
- **Voice:** low, unhurried, crisp standard Mandarin. She shifts register like gears: formal 您 with clients, playful Singlish when she's teasing the player ("Wah, you very swee leh"). She pauses one beat before every punchline.
- **Personality:** razor-sharp, bone-dry, always three moves ahead, and secretly kind. She treats the player as a promising junior. She gets the best lines, every time.
- **Running gag:** each mission she asks for a "国家机密" (state secret) that is plainly not one: who makes the best kaya toast, the satay uncle's peanut-sauce ratio, the office Wi-Fi password, why Singaporeans reserve seats with a tissue packet. The player is coached to refuse politely, and she scores every refusal.
- **Catchphrase:** 合作愉快。 *hé zuò yú kuài*: "A pleasure doing business."

### The player: 小走 Xiǎo Zǒu ("Little Walk")
- **Role:** a freelance courier and fixer with a second-hand van and a cover story: *"I import air fryers."* 红乐 nicknames them 小走 after the game's first word. They can be named and customised as usual.
- **Arc:** starts out happy to move "air fryers" for cash, gets suspicious, and ends up on the right side. By the finale the player realises that every polite refusal they gave was a test they passed.

### 王大发 Wáng Dà Fā: "Boss Ong", CEO of Megaswee Pte Ltd
- 大发 means "big prosperity". In internet slang, 玩大发了 also means "went way too far". Both fit.
- **Look:** mid-thirties. A blazer over a hoodie that says *SWEE*, six lanyards, three phones, Crocs studded with tiny chip-shaped charms, and a gold Bluetooth earpiece he never turns off.
- **Voice:** loud and fast. His Mandarin is sprinkled with startup English ("synergy lah"). He is an optimist who has never read a terms-of-service page.
- **Personality:** not evil, just catastrophically ambitious. He runs a ten-person "cloud" company in one office unit and has somehow ordered billions in GPUs. He calls them 空气炸锅 (air fryers) on every form "for privacy".

### Megaswee Pte Ltd: the ten staff, plus one cat
- **黄阿姨 Huáng ā yí (Auntie Wong):** office manager. She keeps the accounts in a school exercise book and asks every visitor whether they are married. She is the comic small-talk boss.
- **Ravi:** the sysadmin and the only person who knows what a GPU is. Kind and tired, he speaks casual Mandarin and is the Tamil hook for later.
- **Nurul:** the intern. Bright and funny, she films everything for her socials and is the Malay hook for later.
- **The sales team:** a ginger office cat called 芯芯 Xīn xin ("Chip-chip"). It steals one dead-drop note.
- The other six are always "at lunch".

### Chet Vandermolen: CEO of LumenCore (a fictional US chip company)
- **Look:** a pastel golf polo, a bucket hat, enormous wraparound sunglasses, and a phone ring light he carries everywhere. (Deliberately **no** black leather jacket and no resemblance to any real executive.)
- **Voice:** keynote-speaker cadence. Everything is "incredible" and "a whole new paradigm". His Mandarin consists of 你好 and 谢谢, both said with enormous enthusiasm.
- **Role:** he flies in to "personally count the chips" with a clipboard, gets lost at Lau Pa Sat, and turns out to be a decent guy who simply wants his paperwork in order.

### Agent Barb Kowalczyk: a fictional US "Office of Shipping Forms"
- **Look:** a sensible windbreaker, a lanyard, a rented share-bike and a laminated phrasebook.
- **Role:** comic foil and **fellow learner**. Her Mandarin is always one lesson behind the player's, so the player helps her (peer teaching as retrieval practice). She loves chicken rice and keeps ordering five plates.

### 天天 auntie (the existing in-game chicken-rice auntie)
- The guardian of the "state secret": the chilli. She appears in Missions 1 and 8 and in the finale. She is affectionately portrayed and gets the last word. (See Risks §8: we may swap in a fictional stall name.)

---

## 2. Arc at a glance

| # | Mission (cn · title) | Location | Set piece | Activity type | Unit |
|---|---|---|---|---|---|
| 1 | 幸会 · The Business Card | Amoy St shophouse → Amoy Street Food Centre | the two-handed card bow-off | formal-register dialogue | U10 |
| 2 | 暗号 · The Password | Lau Pa Sat, Boon Tat St satay street | the password keeps getting answered by the satay uncle | call-and-response drill | U11 |
| 3 | 偷听 · Overheard | Raffles Place Park → MRT exits | Boss Ong's speakerphone deal; a tail on foot | listening (i+1), subtitle toggle | U11 |
| 4 | 死信箱 · Dead Drop | Ann Siang Hill, Amoy St, Telok Ayer St | the cat steals the note; Agent Barb uses the same lantern | reading signs and notes | U11 |
| 5 | 不方便 · The Office Party | Megaswee, Unit 08-08, Swee Tower (fictional), Cecil St | Auntie Wong's interrogation; the Wi-Fi "state secret" | cover-story small talk and polite refusals | U12 |
| 6 | 成交 · The Deal | Amoy Street Food Centre (upstairs tables) | haggling over a $20,000 "air fryer" | negotiation, big numbers | U13 |
| 7 | 劫车 · The Van | Boon Tat St → Robinson Rd → Cecil St → Cross St | carjack the 空气炸锅 van; crates burst open on the satay street | audio-only driving callouts | U13 (review U5/U9) |
| 8 | 机房 · The Server Room | "Swee DC1" (fictional warehouse interior) → Lau Pa Sat clock tower | heist; SweeGPT's only task; the twist | reading under pressure, then a cumulative review | Review U10–U13 |

**The twist, in three turns:**
1. The "air fryer" crates hold GPUs (Mission 7). 
2. Megaswee bought billions in chips for **one** thing: an AI, "SweeGPT", that runs day and night trying to reverse-engineer the chicken-rice chilli recipe (Mission 8).
3. 红乐 was never a buyer and never a foreign agent. **The auntie hired her** to protect the recipe. The mysterious "big client" never existed; it was 红乐's sting. Her "state secret" requests were the player's job interview, and every polite 这个不能说 earned a point. She hands the chips to Agent Barb and Chet's paperwork team, gives the player her card ("下次合作？"), and sets up Season 2.

**Stinger:** SweeGPT hits 100% and prints its answer: 辣椒、姜、蒜，还有……阿姨的心情。 ("Chilli, ginger, garlic, and… Auntie's mood."). The auntie reads it and says: 对啦。今天心情不好，不卖！ ("Correct. I'm in a bad mood today, sold out!")

---

## 3. Learning design rules (apply to every mission)

- **Teach first.** Each mission's intro card (`MissionDef.teach`) shows, voices and explains every chunk the mission will ask about, before any ask. Every ask lists `tests`, and every test goes through `host.gate()`, which applies `quizAllowed` from `src/learn/gate.ts`. Distractors use only taught words, as in `content.ts`.
- **Never test untaught words.** Words above level (幸会, 合作愉快, 亿) are taught as **whole chunks**. They are tested only by recognition, and only after the intro card has taught them.
- **Speaking is optional.** Right answers are `sayable` (hold T to say it), and picking always works too. Pronunciation is scored but never blocks progress.
- **No popups while driving.** In Mission 7 (and the M8 radio), callouts are audio plus the existing one-line HUD callout strip. Understanding is measured by what the player does (`ctx.heard`). Any quiz waits until the car stops (`host.stopCar()` / speed 0), and missed callouts are reviewed in the debrief.
- **Kind failure.** As in the existing missions, a wrong answer gets an in-character reply, a hint, and the answer after three tries. Cover-story slips raise a "Suspicion" meter but never cause a hard fail on language alone.
- **Subtitles** use the four levels from `listening.ts`: 汉字+pinyin+English → 汉字+pinyin → 汉字 → off. Eavesdropping defaults to the player's last setting.
- **Register is taught explicitly.** Each chunk card carries a tag: 🎩 formal / 👕 casual / 🇸🇬 Singlish.

### Proposed new curriculum units (extending `am-lessons` `curriculum.ts`)

Levels below refer to HSK 2.0 lists (H1/H2/H3+), plus **T** for theme chunks taught whole. *Verify against the new-HSK list before shipping; some words moved levels.*

| Unit | cn · title | Can-do (CEFR) | Grammar | Prereqs |
|---|---|---|---|---|
| U10 | 名片 · Business introductions | A1+: introduce yourself formally, swap cards, say what you do, and close politely | 您 vs 你; 是做…的 for your line of work; 姓 / 叫 | U1, U8 |
| U11 | 暗号 · Codes, times and notes | A2: understand times, days and places in short speech and short notes; give a set reply | time words before the verb; 点 for clock time; 第 + number; 别 + verb; A不A questions | U3, U5 |
| U12 | 不方便 · Small talk and polite refusal | A2: keep up small talk about work and home, and decline personal questions politely | 能 / 不能; 不太 + adjective; 住在 + place; 吧 to soften | U8, U10 |
| U13 | 成交 · Big numbers and the deal | A2: understand and say prices into the tens of thousands, counter-offer and close a deal | 千 / 万 grouping (10,000 = 一万); 最多; 一共; adjective + 一点 | U3, U6, U9 |

---

## 4. Missions

Format per mission: **Location · Gameplay · Language goals · Chunks · Sample dialogue · Activity**. Pinyin follows the lexicon's convention: one syllable per character, citation tones, and 一 / 不 written as said. ✓ = already in `src/learn/lexicon.ts`; everything else needs a lexicon entry.

---

### Mission 1 · 幸会 xìng huì · "The Business Card"

**Location:** 红乐贸易, upstairs in a (fictional) Amoy Street shophouse; then a table at Amoy Street Food Centre.
**Unlock:** badges `nihao`, `zaijian` and the Tian Tian mission (`chickenrice`).

**Gameplay.** A text from an unknown number: "听说你很会开车。" (*"I hear you're a good driver."*). The player climbs a narrow staircase past sacks labelled 什么都有. 红乐 hires them to move "some air fryers" for a client. **Set piece, the card bow-off:** she offers her card with both hands. The player must take it with both hands (keyboard: hold both shift keys). Taking it with one hand earns an arched eyebrow: 一只手？ (*"One hand?"*). Then the player offers their own card, which turns out to be a used kopi receipt. She takes it with both hands anyway, with perfect dignity. Her first "state secret" request: 谁家的咖椰吐司最好吃？ (*"Whose kaya toast is best?"*). The correct play is a polite deflection.

**Language goals.** Formal greeting; 您; giving your name with 姓 / 叫; saying your line of work (是做…的); the business-card ritual; closing with 合作愉快.

| Hanzi | Pinyin | English | Level / tag |
|---|---|---|---|
| 您好 | nín hǎo | hello (polite) | H2 🎩 |
| 名片 | míng piàn | business card | T 🎩 |
| 这是我的名片 | zhè shì wǒ de míng piàn | this is my card | T 🎩 |
| 幸会 | xìng huì | a pleasure to meet you (formal) | T 🎩 |
| 您贵姓？ | nín guì xìng? | may I ask your surname? | H2 🎩 |
| 我姓… / 我叫… | wǒ xìng… / wǒ jiào… | my surname is… / I'm called… | H1–H2 |
| 你是做什么的？ | nǐ shì zuò shén me de? | what do you do (for a living)? | H1 |
| 我是做空气炸锅的 | wǒ shì zuò kōng qì zhá guō de | I'm in the air-fryer business | T |
| 公司 | gōng sī | company | H2 |
| 合作 | hé zuò | to work together | T 🎩 |
| 合作愉快 | hé zuò yú kuài | a pleasure doing business | T 🎩 |
| 请多指教 | qǐng duō zhǐ jiào | I look forward to your guidance (formal) | T 🎩 |
| 这个不能说 | zhè ge bù néng shuō | I can't say (that), the spy's refusal | H1 (chunk) |

**Sample dialogue**
> **红乐:** 您好。我是红乐。叫我红姐就可以。
> *nín hǎo. wǒ shì hóng lè. jiào wǒ hóng jiě jiù kě yǐ.* Hello. I'm Hong Le. Just call me Sister Hong.
> **红乐:** 这是我的名片。
> *zhè shì wǒ de míng piàn.* This is my card.
> **Player (ask):** ✅ 幸会幸会！ / ✗ 你好吗？ / ✗ 再见！
> **红乐 (to 再见):** 再见？我们还没开始呢。
> *zài jiàn? wǒ men hái méi kāi shǐ ne.* Goodbye? We haven't even started.
> **红乐:** 你是做什么的？
> *nǐ shì zuò shén me de?* What line are you in?
> **Player (ask):** ✅ 我是做空气炸锅的。
> **红乐:** 空气炸锅？很好。我最喜欢……空气。
> *kōng qì zhá guō? hěn hǎo. wǒ zuì xǐ huan… kōng qì.* Air fryers? Excellent. I do love… air.
> **红乐:** 合作愉快。
> *hé zuò yú kuài.* A pleasure doing business.

**Activity type:** formal-register dialogue with a gesture ritual. Asks are recognition plus an optional spoken line. A **register check** follows: the same greeting is offered to 红乐 (🎩 您好) and to a kopi uncle (👕 你好 / Singlish "uncle, morning!"), and the player picks the fitting one for each.

---

### Mission 2 · 暗号 àn hào · "The Password"

**Location:** Lau Pa Sat 老巴刹 at dusk, when Boon Tat Street 文达街 closes to traffic and the satay grills come out.
**Unlock:** Mission 1.

**Gameplay.** Meet a contact in a loud floral shirt. 红乐 in the earpiece: "记住暗号。" (*"Remember the password."*). The password is a question and answer: **今天的沙爹辣不辣？ / 不辣，可是很贵。** The player has to find the right contact among three floral shirts. **Set piece:** every time the player says the line, the real satay uncle cuts in with 不辣！我的沙爹最便宜！ (*"Not spicy! My satay's the cheapest!"*), and one wrong contact simply orders ten sticks. Passwords rotate: three contacts, three variants (今天下雨吗？/ 下雨，可是不冷). That rotation makes it a natural drill: the same frame with swapped parts. Each correct exchange reveals a van key hidden in a satay-stick tin.

**Language goals.** A不A questions (辣不辣); 可是 "but"; 串 as the measure word for sticks; set replies said fluently.

| Hanzi | Pinyin | English | Level / tag |
|---|---|---|---|
| 暗号 | àn hào | password, code phrase | T |
| 沙爹 | shā diē | satay (Singapore form) | T 🇸🇬 |
| 串 | chuàn | measure word: sticks / skewers | H3+ |
| 辣 ✓ | là | spicy | H3+ |
| 辣不辣？ | là bu là? | is it spicy? | grammar: A不A |
| 可是 | kě shì | but | H2 |
| 很贵 | hěn guì | expensive | H2 (贵 ✓) |
| 今天 ✓ / 下雨 ✓ | jīn tiān / xià yǔ | today / to rain | H1 |
| 冷 | lěng | cold | H1 |
| 对 / 不对 | duì / bú duì | correct / wrong | H2 |
| 东西在车里 | dōng xi zài chē lǐ | the goods are in the car | H1 |

**Sample dialogue**
> **Contact:** 今天的沙爹辣不辣？
> *jīn tiān de shā diē là bu là?* Is today's satay spicy?
> **Player (ask):** ✅ 不辣，可是很贵。 / ✗ 很辣！ / ✗ 我要十串。
> **Contact (to 很辣):** 很辣？那……我要十串。
> *hěn là? nà… wǒ yào shí chuàn.* Spicy? Then… I'll have ten sticks.
> **Satay uncle:** 不辣！我的沙爹最便宜！
> *bú là! wǒ de shā diē zuì pián yi!* Not spicy! My satay's the cheapest!
> **Contact:** 对。东西在车里。
> *duì. dōng xi zài chē lǐ.* Correct. The goods are in the van.

**Activity type:** call-and-response password drill with three rotations and frame substitution (A不A, 可是). It is sayable, and a "say it smoothly" bonus pays for speed and tone, never as a gate. Listening variant: identify the right contact by hearing the password among three overheard lines.

---

### Mission 3 · 偷听 tōu tīng · "Overheard"

**Location:** Raffles Place Park 莱佛士坊, at lunchtime, then the Raffles Place MRT exits and Change Alley (tail on foot).
**Unlock:** Mission 2 + U11 lesson "times".

**Gameplay.** Sit on a bench behind a newspaper (stand still to listen, as in `OVERHEARD`). Boss Ong takes a call on speakerphone, because of course he does. **Set piece:** he says "这是秘密" (*"this is a secret"*) loudly enough that a pigeon leaves. After the call the player tails him on foot through lunch crowds (reusing `follow.ts`): stay within 30 m and never closer than 5 m. Hearing a callout like 他左转了 (*"he turned left"*) on foot is fine; no popups appear while moving.

**Language goals.** Listening at i+1: about 90% known words, with three new ones (秘密, 不够, 千). Parse a time phrase (星期五晚上十点), a place (老巴刹后面) and a quantity (一千个…不够).

| Hanzi | Pinyin | English | Level / tag |
|---|---|---|---|
| 喂？ | wéi? | hello? (on the phone) | H1 |
| 星期五 | xīng qī wǔ | Friday | H1 |
| 晚上 ✓ | wǎn shang | evening | H2 |
| 十点 | shí diǎn | ten o'clock | H1 |
| 后面 / 前面 | hòu miàn / qián miàn | behind / in front | H1 |
| 一千 | yì qiān | one thousand | H2 |
| 不够 | bú gòu | not enough | H3+ |
| 秘密 | mì mì | secret | T |
| 只有 | zhǐ yǒu | only (have) | H3+ |

**Sample dialogue (the overheard call; default subtitles on)**
> **王大发:** 喂？对，对，是我。
> *wéi? duì, duì, shì wǒ.* Hello? Yes, yes, it's me.
> **王大发:** 我们要很多空气炸锅。一千个？不够！
> *wǒ men yào hěn duō kōng qì zhá guō. yì qiān ge? bú gòu!* We need lots of air fryers. A thousand? Not enough!
> **王大发:** 星期五晚上十点，老巴刹后面。
> *xīng qī wǔ wǎn shang shí diǎn, lǎo bā shā hòu miàn.* Friday, ten at night, behind Lau Pa Sat.
> **王大发:** 这是秘密！我们公司只有十个人，可是我们很swee！
> *zhè shì mì mì! wǒ men gōng sī zhǐ yǒu shí ge rén, kě shì wǒ men hěn swee!* This is a secret! We're only ten people, but we're very swee!

**Comprehension asks (English hidden; only taught words in the options):**
- 什么时候？ ✅ 星期五晚上十点 / ✗ 星期五下午三点 / ✗ 今天晚上十点
- 在哪里？ ✅ 老巴刹后面 / ✗ 老巴刹前面 / ✗ 莱佛士坊
- 一千个够不够？ ✅ 不够 / ✗ 够

**Activity type:** listening comprehension (meaning-focused input) with a subtitle toggle and replay. A **"subtitles off" bonus** is offered (cash plus face). Then a follow/tail chase on foot.

---

### Mission 4 · 死信箱 sǐ xìn xiāng · "Dead Drop"

**Location:** Ann Siang Hill 安祥山 (the park steps), Amoy Street 厦门街 and Telok Ayer Street 直落亚逸街. Drops sit on the street, under shophouse lanterns, **never** inside a temple or mosque.
**Unlock:** Mission 3.

**Gameplay.** 红乐 leaves notes; the player reads them and follows them. **Note 1** (in a bak-kwa box): "老地方。左边第二个灯笼下面。别告诉别人。" The player has to read the street signs to find "the old place" (Amoy St) and count lanterns from the left. **Set piece:** 芯芯 the office cat steals the note and the player chases it across five-foot-ways. Agent Barb is also using the second lantern as *her* dead drop; the two exchange 不好意思 and pretend not to see each other. **Note 2:** "明天上午，莱佛士坊。穿红色的衣服。" The player picks the red outfit from the phone wardrobe.

**Language goals.** Reading: street-name signs in hanzi; ordinals with 第; positions (左边, 下面); negative commands with 别.

| Hanzi | Pinyin | English | Level / tag |
|---|---|---|---|
| 老地方 | lǎo dì fang | the usual place | T |
| 左边 / 右边 | zuǒ biān / yòu biān | left side / right side | H2 |
| 第二个 | dì èr ge | the second one | H2 |
| 灯笼 ✓ | dēng long | lantern | T |
| 下面 / 上面 | xià miàn / shàng miàn | under / on top | H1 |
| 别告诉别人 | bié gào su bié rén | don't tell anyone | H2 |
| 上午 | shàng wǔ | morning | H1 |
| 穿 | chuān | to wear | H2 |
| 红色 ✓ / 衣服 | hóng sè / yī fu | red / clothes | H1–H2 |
| 厦门街 | xià mén jiē | Amoy Street | sign |
| 直落亚逸街 | zhí luò yà yì jiē | Telok Ayer Street | sign |
| 安祥山 | ān xiáng shān | Ann Siang Hill | sign |

**Sample dialogue**
> **Note (read, no English until solved):** 老地方。左边第二个灯笼下面。别告诉别人。
> **红乐 (text, after):** 你看懂了？很好。猫没有看懂。
> *nǐ kàn dǒng le? hěn hǎo. māo méi yǒu kàn dǒng.* You understood it? Good. The cat didn't.
> **Agent Barb:** 不好意思……这个灯笼是我的。
> *bù hǎo yì si… zhè ge dēng long shì wǒ de.* Excuse me… this lantern is mine.
> **Player (ask):** ✅ 不好意思！/ ✗ 多少钱？

**Activity type:** reading environmental print (street signs through `scanner.ts`) and short handwritten notes. Ask types: pick the sign that matches the note; which lantern is "左边第二个" (a spatial pick in the world, with no modal). The hanzi-only line is the point, so English is revealed only after the solve.

---

### Mission 5 · 不方便 bù fāng biàn · "The Office Party"

**Location:** Megaswee Pte Ltd, Unit 08-08, *Swee Tower*: a fictional generic glass tower on Cecil Street 丝丝街. Inside: ten desks, a fridge full of durian, a whiteboard reading "GPU = 好", and a cat bed labelled *Head of Sales*.
**Unlock:** Mission 4.

**Gameplay.** The player crashes Megaswee's "Series A party" (a cake shaped like a server) in their air-fryer-importer cover. **Set piece, the Auntie Wong gauntlet:** a series of nosy questions comes at the player. Answering truthfully raises Suspicion; refusing too rudely costs face. The right answers are polite deflections in a rising ladder of politeness. A **Cover Meter** remembers what the player said earlier ("air fryers", "I live in Chinatown") and flags contradictions. In the earpiece 红乐 asks for the evening's "state secret": the Wi-Fi password. (It's `swee123lah`, written on the whiteboard behind Auntie Wong all along.)

**Language goals.** Small talk about work and home; four polite refusals and when to use each; 能 / 不能; 不太 + adjective; 您 for Auntie Wong (older) vs 你 for Nurul (peer).

| Hanzi | Pinyin | English | Level / tag |
|---|---|---|---|
| 你做什么工作？ | nǐ zuò shén me gōng zuò? | what's your job? | H1 |
| 你住在哪里？ | nǐ zhù zài nǎ lǐ? | where do you live? | H1 |
| 我住在牛车水 | wǒ zhù zài niú chē shuǐ | I live in Chinatown | H1 + place ✓ |
| 结婚了吗？ | jié hūn le ma? | are you married? | H3+ |
| 这个不能说 | zhè ge bù néng shuō | I can't say (that) | H1 |
| 不方便 | bù fāng biàn | it's not convenient (to say) | H3+ 🎩 |
| 不太清楚 | bú tài qīng chu | I'm not too sure | H3+ |
| 以后再说吧 | yǐ hòu zài shuō ba | let's talk about it later | H3+ |
| 还好 | hái hǎo | not bad, so-so | H2 |
| 最近忙吗？ | zuì jìn máng ma? | busy lately? | H2–H3 |
| 密码 | mì mǎ | password (PIN, Wi-Fi) | T |

**Refusal ladder (taught on the card):** 不太清楚 (vague, softest) → 以后再说吧 (deferring) → 不方便 (polite firm, 🎩) → 这个不能说 (firm, spy-classic). The joke is that 红乐 rates each one out of ten.

**Sample dialogue**
> **黄阿姨:** 你做什么工作？
> *nǐ zuò shén me gōng zuò?* What do you do?
> **Player (ask):** ✅ 我是做空气炸锅的。 (consistent with M1) / ✗ 我是司机 (raises Suspicion) / ✗ 这个不能说 (allowed, but the auntie gets more curious)
> **黄阿姨:** 结婚了吗？
> *jié hūn le ma?* Married yet?
> **Player (ask, any of these):** ✅ 不方便说。/ ✅ 以后再说吧。/ ✗ 结婚了吗？ (echoing the question back)
> **黄阿姨:** 哎呀，年轻人都不方便！
> *āi yā, nián qīng rén dōu bù fāng biàn!* Aiyah, young people are all "not convenient"!
> **红乐 (earpiece):** 问她Wi-Fi密码。这是国家机密。
> *wèn tā Wi-Fi mì mǎ. zhè shì guó jiā jī mì.* Ask her the Wi-Fi password. It's a state secret.
> **Player:** 请问，Wi-Fi密码是什么？
> **黄阿姨:** swee一二三lah。在后面，你看。
> *swee yī èr sān lah. zài hòu miàn, nǐ kàn.* swee-one-two-three-lah. It's behind me, look.
> **红乐:** ……国家机密，在白板上。很好。
> *… guó jiā jī mì, zài bái bǎn shàng. hěn hǎo.* … A state secret, on the whiteboard. Wonderful.

**Activity type:** cover-story small talk. Branching asks are tracked by the Cover Meter. **More than one right answer** is allowed (`accept`), because choosing the right register is the skill. Nurul's mini-scene repeats the same questions in casual register (你 / 👕) for contrast.

---

### Mission 6 · 成交 chéng jiāo · "The Deal"

**Location:** Amoy Street Food Centre 厦门街熟食中心, upstairs tables, over kopi.
**Unlock:** Mission 5 + U13 lesson "big numbers".

**Gameplay.** 红乐 sends the player to negotiate, posing as the "big client's" buyer. Boss Ong arrives. Chet Vandermolen joins by video call on a phone propped against a sugar-cane juice cup, his ring light blinding the next table. **Set piece:** a $20,000 "air fryer". The player haggles with banknote cards and a calculator, while Chet keeps saying "incredible" at every number. **Teaching beat:** the 万 shift. Chinese groups digits by ten thousand (一万 = 10,000; 十万 = 100,000; 一百万 = 1,000,000), and a slider UI shows the commas jumping. 亿 (100 million) appears only as a comedy recognition chunk when Boss Ong reveals the total ("几十亿！"). It is taught on the card and never produced.

**Language goals.** Prices in the thousands and tens of thousands; counter-offers (最多…); totals (一共); closing (成交); recycled bargaining from U3.

| Hanzi | Pinyin | English | Level / tag |
|---|---|---|---|
| 多少钱 ✓ | duō shao qián | how much? | H1 |
| 太贵了 ✓ | tài guì le | too expensive | H1–H2 |
| 便宜一点 ✓ | pián yi yì diǎn | a bit cheaper | H2 |
| 一万 / 两万 | yí wàn / liǎng wàn | 10,000 / 20,000 | H3+ |
| 九千九 | jiǔ qiān jiǔ | 9,900 | H2 |
| 最多 | zuì duō | at most | H2 |
| 一共 | yí gòng | altogether, total | H3+ |
| 可以吗？ | kě yǐ ma? | is that OK? | H2 |
| 成交 | chéng jiāo | deal! | T |
| 几十亿 | jǐ shí yì | several billion (recognition only) | T |

**Sample dialogue**
> **王大发:** 一个空气炸锅，三万块。
> *yí ge kōng qì zhá guō, sān wàn kuài.* One air fryer: thirty thousand dollars.
> **Player (ask):** ✅ 三万？太贵了！便宜一点，可以吗？
> **王大发:** 好啦好啦，两万九千九。
> *hǎo la hǎo la, liǎng wàn jiǔ qiān jiǔ.* OK lah OK lah, twenty-nine thousand nine hundred.
> **Player (ask):** ✅ 最多两万。 / ✗ 最多两块。
> **王大发 (to 两块):** 两块？两块是kopi啦！
> *liǎng kuài? liǎng kuài shì kopi la!* Two dollars? That's the price of a kopi!
> **王大发:** 两万……成交！一共一万个。
> *liǎng wàn… chéng jiāo! yí gòng yí wàn ge.* Twenty thousand… deal! Ten thousand units in total.
> **红乐 (text):** 一个空气炸锅两万块？这个空气，很贵。
> *yí ge kōng qì zhá guō liǎng wàn kuài? zhè ge kōng qì, hěn guì.* Twenty grand for one air fryer? That's some expensive air.
> **Chet:** Incredible. 谢谢！ *(He means it.)*

**Activity type:** negotiation with numbers. The player matches a spoken price to a figure (listening), counter-offers (choice or speech), and does one mental-math "一共" (total) ask with taught numbers only. The 万-slider mini-game is optional practice on the phone.

---

### Mission 7 · 劫车 jié chē · "The Van"

**Location:** Friday, 10 p.m., behind Lau Pa Sat (Boon Tat St 文达街) → Robinson Rd 罗敏申路 → Cecil St 丝丝街 → Cross St 克罗士街 → Telok Ayer St.
**Unlock:** Mission 6.

**Gameplay.** The handover from Mission 3 happens on schedule. A white van with **空气炸锅 · THIS SIDE UP** stencilled on it sits idling. The player carjacks it (F, GTA-style). Then comes the chase: Boss Ong in a company Vespa, Agent Barb on a share-bike, and a police car (wanted stars, as now). **No popups:** 红乐 directs over the radio with audio plus the one-line HUD callout strip, and understanding is checked by whether the player turns. **Set piece:** on a hard turn into Boon Tat Street the back doors fly open and crates bounce out between the satay grills. One splits: it is full of GPUs, wrapped in air-fryer manuals. Chet steps out of a taxi, picks one up, and says: "That… is not a fryer." A satay uncle uses a GPU to fan his charcoal.

**Language goals.** Understanding commands at speed (imperatives); adjective + 一点; recycled direction words (U5) and police words (U9).

| Hanzi | Pinyin | English | Level / tag |
|---|---|---|---|
| 左转 ✓ / 右转 ✓ | zuǒ zhuǎn / yòu zhuǎn | turn left / right | U5 |
| 直走 ✓ | zhí zǒu | go straight | U5 |
| 快一点！ | kuài yì diǎn! | faster! | H2 |
| 慢一点！ | màn yì diǎn! | slower! | H2 |
| 小心！ | xiǎo xīn! | careful! | H3+ (taught in-game already) |
| 前面有警察 | qián miàn yǒu jǐng chá | police ahead | H1 + ✓ |
| 停车 ✓ / 下车 ✓ | tíng chē / xià chē | stop / get out | U9 |
| 跟着我 | gēn zhe wǒ | follow me | H3+ |

**Sample dialogue (radio)**
> **红乐:** 上车！快一点！
> *shàng chē! kuài yì diǎn!* Get in! Faster!
> **红乐:** 前面有警察……右转！
> *qián miàn yǒu jǐng chá… yòu zhuǎn!* Police ahead… turn right!
> **红乐:** 慢一点，小心沙爹！
> *màn yì diǎn, xiǎo xīn shā diē!* Slow down, mind the satay!
> **Chet (holding a GPU):** 你好！ …That is not a fryer.
> **红乐:** 停车。下车。我们走路。
> *tíng chē. xià chē. wǒ men zǒu lù.* Stop. Get out. We walk.

**Activity type:** audio-only command comprehension while driving (each callout gated: taught on the intro card, then measured by `ctx.heard` when obeyed). A debrief afterwards replays the missed callouts with subtitles while the player is parked.

---

### Mission 8 · 机房 jī fáng · "The Server Room" (heist + finale)

**Location:** "Swee DC1": a fictional unmarked warehouse at the CBD's edge, built as an **interior** (no real data centre or operator is depicted). The finale is at the Lau Pa Sat clock tower.
**Unlock:** Mission 7.

**Gameplay, the heist.** Follow the van's GPS log to Swee DC1. Get in through the loading bay. 红乐 reads the keypad code over the radio; it is **八八八六六六** ("the luckiest door in Singapore"). Read the signs under time pressure (no modal; the player walks to the right door): 机房, 禁止进入 ✓, 危险, 出口 ✓. Ravi the sysadmin catches the player and, being tired and kind, just asks 你是新来的吗？ (*"Are you new?"*), and the player keeps the cover (M5 callback). **Set piece:** the server room holds ten thousand GPUs drying the staff's laundry and keeping a tray of kaya toast warm. One giant screen shows the AI's only task: **天天辣椒酱配方 · 进度 99.9%** ("Tian Tian chilli recipe · progress 99.9%").

**Finale, Lau Pa Sat clock tower.** Everyone converges: Boss Ong, Chet with the clipboard, Agent Barb (bike), Ravi and Nurul (filming), and the chicken-rice auntie carrying a plastic bag of chilli. 红乐 arrives last, sipping chrysanthemum tea, and reveals everything: the "big client" never existed; **the auntie hired her** to protect the recipe; she has already called Agent Barb, and the chips are going back with their paperwork. She turns to the player: every time you said 这个不能说, she gave you a point. "你及格了。" (*"You passed."*) SweeGPT hits 100% and prints the recipe. The auntie reads it, shrugs and closes the stall. Credits roll over satay smoke.

**Language goals.** Sign reading under pressure, numbers heard and used, keeping a cover, and a **cumulative review** of U10–U13 inside 红乐's "debrief interrogation".

| Hanzi | Pinyin | English | Level / tag |
|---|---|---|---|
| 机房 | jī fáng | server room | T |
| 危险 | wēi xiǎn | danger | H3+ |
| 禁止进入 ✓ | jìn zhǐ jìn rù | no entry | sign |
| 出口 ✓ / 入口 | chū kǒu / rù kǒu | exit / entrance | U5 |
| 开 / 关 | kāi / guān | open, on / close, off | H1 / H3 |
| 你是新来的吗？ | nǐ shì xīn lái de ma? | are you new here? | H2 |
| 辣椒酱 | là jiāo jiàng | chilli sauce | T |
| 配方 | pèi fāng | recipe, formula | T |
| 国家机密 | guó jiā jī mì | state secret (running-gag chunk) | T |
| 你及格了 | nǐ jí gé le | you passed | T |
| 下次合作？ | xià cì hé zuò? | work together next time? | H1 + T |

**Sample dialogue (finale)**
> **王大发:** 我们只是想……知道辣椒酱的秘密！
> *wǒ men zhǐ shì xiǎng… zhī dào là jiāo jiàng de mì mì!* We just wanted… to know the chilli's secret!
> **红乐:** 几十亿的芯片，就为了辣椒酱？
> *jǐ shí yì de xīn piàn, jiù wèi le là jiāo jiàng?* Billions in chips, all for chilli sauce?
> **王大发:** ……很好吃啊。
> *… hěn hǎo chī a.* … It's really good though.
> **红乐 (to the player):** 你说了十二次"这个不能说"。你及格了。
> *nǐ shuō le shí èr cì "zhè ge bù néng shuō". nǐ jí gé le.* You said "I can't say" twelve times. You passed.
> **红乐:** 我的客户？不是国家。是阿姨。
> *wǒ de kè hù? bú shì guó jiā. shì ā yí.* My client? Not a country. The auntie.
> **Screen:** 配方：辣椒、姜、蒜，还有……阿姨的心情。
> **Auntie:** 对啦。今天心情不好，不卖！
> *duì la. jīn tiān xīn qíng bù hǎo, bú mài!* Correct. Bad mood today, not selling!
> **红乐 (card, both hands):** 下次合作？
> *xià cì hé zuò?* Work together next time?
> **Player (ask, sayable):** ✅ 合作愉快！

**Activity type:** a timed reading-and-navigation heist (no modal while moving; the player reads, then walks), then the **debrief interrogation**. This is a seated review "boss": 红乐 asks 8–10 questions drawn **only** from chunks the player has been taught in Missions 1–8, weighted toward those that are due in spaced review. The player must give the *right refusal* to the "state secret" asks and real answers to the rest. It is gated through `quizAllowed`, like every ask.

---

## 5. Spaced practice: where words come back

Every core chunk reappears in at least three later places across the arc, and again in 红乐's **daily phone check-in** (Tab phone, never while driving). That message is a one-question review drawn from the `review.ts` due queue: "今天的暗号是……?".

| Chunk | Taught | Recurs in |
|---|---|---|
| 您好 / 幸会 / 名片 | M1 | M5 (Auntie Wong), M6 (Boss Ong), M8 (card), Agent Barb peer scenes |
| 我是做…的 (cover) | M1 | M5 (Cover Meter), M8 (Ravi), finale review |
| 合作愉快 | M1 | end of M2, M6, M8 finale (sayable) |
| A不A / 可是 | M2 | M3 (一千个够不够), M5 (忙不忙), M6 |
| 暗号 rotation | M2 | daily check-in (new password each day), M7 radio sign-on |
| 星期 / 点 / 晚上 | M3 | M4 notes (明天上午), M7 (Friday 10 p.m.), daily check-in |
| 左边 / 右边 / 第二个 | M4 | M7 (左转 / 右转 under pressure), M8 doors |
| 别 + verb | M4 | M5 (别告诉黄阿姨), M8 (别开灯) |
| 这个不能说 / 不方便 | M5 | **every** "state secret" ask from M1 onward (taught in M1 as a chunk; the full ladder in M5), and the finale |
| 千 / 万 / 最多 / 一共 | M6 | M7 (crate count), M8 (keypad, 几十亿), daily check-in prices |
| 快一点 / 慢一点 / 小心 | M7 | M8 heist (radio), free-roam driving with 红乐 as passenger |
| Existing words (多少钱, 太贵了, 停车, 下车, 对不起, 不好意思, 左转, 右转, 直走, 出口, 禁止进入) | U3, U5, U9 | M4–M8: deliberate recycling so spy missions double as review |

**Order of teaching for 这个不能说:** it is taught as a chunk on the M1 card, so 红乐's kaya-toast "state secret" can be refused from the first mission. The full refusal ladder is unpacked in M5.

---

## 6. CBD build list

New district: **CBD West**, adjoining the current Chinatown tile set east of South Bridge Road / Neil Road. Use OSM footprints and Photorealistic 3D Tiles like the existing world, plus the shophouse kit and the photogrammetry mask. (Extend the `chinatownGps` bounds; same origin.)

**Real streets (drivable unless noted)**
| Street | Chinese (verify the sign text on site) | Notes |
|---|---|---|
| Telok Ayer Street | 直落亚逸街 | conservation shophouses; Thian Hock Keng and Al-Abrar Mosque as respectful **landmarks only** (no missions inside, no drops on the grounds) |
| Amoy Street | 厦门街 | shophouses; 红乐贸易 (fictional upstairs unit); Amoy Street Food Centre |
| Ann Siang Hill / Ann Siang Road | 安祥山 | park steps; walk-only drop area |
| Club Street | 客纳街 | slope, bars; NPC crowds at night |
| Boon Tat Street | 文达街 | closes to cars at night for satay (scripted event toggle) |
| Robinson Road | 罗敏申路 | the main chase artery |
| Cecil Street | 丝丝街 | site of Swee Tower (fictional generic tower) |
| Cross Street | 克罗士街 | links back to Chinatown; chase exit |
| Shenton Way | 珊顿道 | towers backdrop; optional chase extension |
| Market Street, China Street | (Chinese TBC) | filler; confirm the Chinese names before signage |

**Real landmarks (exteriors)**
- **Lau Pa Sat 老巴刹** (Telok Ayer Market): the octagonal cast-iron hall and **clock tower** (finale), with the satay street on its flank.
- **Raffles Place 莱佛士坊**: the park and MRT exits (M3 listening bench and tail).
- **Amoy Street Food Centre 厦门街熟食中心** (M1, M6): interior table area needed, reusing the `maxwellHall` stall/table kit.
- **Telok Ayer MRT** and **Raffles Place MRT** station entrances: signage reading practice (出口 / 入口).
- **Far East Square 远东广场** and **Change Alley**: tail-route texture (M3).

**Fictional locations (built originals, generic façades, no real logos or tenants)**
- **红乐贸易 Hong Le Trading**: upstairs in an Amoy Street shophouse. Interior: sacks labelled 什么都有, a wall of clocks set to "Shenzhen / San Jose / Singapore / Auntie" time zones, and a fax machine.
- **Swee Tower, Unit 08-08**: a generic glass tower on Cecil St. Lobby and Megaswee office interior (ten desks, cat bed, durian fridge, whiteboard).
- **"老地方" lantern**: a specific shophouse lantern on Amoy St, the recurring dead-drop prop.
- **Swee DC1**: an unmarked warehouse interior at the CBD edge (reach it by van; the exterior is a nondescript loading bay). No real data-centre operator, branding or address.
- **The 空气炸锅 van**: a white van with a stencilled decal; crate props (GPU and air-fryer variants).

**Signage the scanner should index** (reading practice): street names above; 出口, 入口, 禁止进入, 危险, 机房, 停车场; hawker stall boards at Amoy St FC and Lau Pa Sat (沙爹, 一串 x 块).

---

## 7. Singlish and multilingual hooks (future layers)

Singlish is the **local cover** layer: 红乐 tells the player that a spy who speaks only textbook Mandarin "sounds like a spy". Every Singlish chip carries a short origin note on its card.

| Singlish | Meaning | Root (card note) | Where it's used |
|---|---|---|---|
| **swee** | great, perfect, nicely done | Hokkien 媠 *suí* "beautiful" | Megaswee's name; 红乐's highest praise: "Wah, very swee." |
| **lah / leh / lor** | mood particles: certainty / gentle push / resignation | debated; Hokkien and Cantonese particles, Malay *lah* | Boss Ong (lah), 红乐 (leh, when teasing), Ravi (lor) |
| **can or not?** | is that possible? | calque of Chinese 可不可以 / 行不行 | Boss Ong in M6: "两万, can or not?" |
| **shiok** | wonderfully satisfying | Malay (some say Punjabi) | Chet, eating satay |
| **paiseh** | embarrassed, sorry to trouble you | Hokkien 歹势 *pháiⁿ-sè* | Agent Barb learns it in M4; pairs with 不好意思 |
| **tabao / dabao** | takeaway | Hokkien/Cantonese 打包 | links to the existing 打包 lesson |
| **kiasu** | scared to lose out | Hokkien 惊输 *kiaⁿ-su* | Boss Ong explaining why he ordered "only" ten thousand |
| **jialat** | terrible, "it costs strength" | Hokkien 食力 *chia̍h-la̍t* | crate burst in M7 |
| **chope** | reserve a seat (with tissues) | English "chop" (a stamp) | a 红乐 "state secret" request |
| **alamak** | oh no! | Malay | Nurul, when the van chase is on her feed |
| **makan** | eat, food | Malay | Ravi: "Makan already?" ≈ 吃饭了吗 ✓ |

**Language branches to grow later**
- **Hokkien:** street names (Lau Pa Sat = "old market", from Malay *pasar*); 食饱未 *chia̍h-pá-bē* (have you eaten?) as Auntie Wong's greeting.
- **Cantonese:** 唔该 *m̀h gōi* (thanks / excuse me) from Chinatown elders; a Cantonese-speaking satay uncle variant for the password mission.
- **Malay:** *Telok Ayer* = "bay water" (the old shoreline was here; a history card at Lau Pa Sat); *selamat pagi*, *terima kasih* with Nurul.
- **Tamil:** Ravi's *vanakkam* (வணக்கம்) and *nandri* (நன்றி) mini-cards; a Tamil-language radio segment for the car.
- **English register:** CBD office-speak (synergy, circle back) as a parody counterpart to Mandarin business formulas (合作, 请多指教).

---

## 8. Viral moments (shareable clips and lines)

1. **The card bow-off:** both hands, a deep nod, and the player's card turns out to be a kopi receipt; 红乐 accepts it with total dignity.
2. **"我最喜欢……空气。"** ("I do love… air."), 红乐's deadpan beat in M1.
3. **The satay uncle answers the spy password** ("不辣！我的沙爹最便宜！") and the contact orders ten sticks.
4. **Boss Ong's speakerphone "这是秘密！"** and the pigeon leaving.
5. **The cat steals the dead drop.** 芯芯, Head of Sales, sprinting across five-foot-ways.
6. **Two spies, one lantern:** Agent Barb and the player exchanging 不好意思 / paiseh.
7. **The Wi-Fi state secret is on the whiteboard:** "swee一二三lah".
8. **The Auntie Wong gauntlet:** "结婚了吗？" → "不方便。" → "哎呀，年轻人都不方便！"
9. **"两块是kopi啦！"** after a $2 counter-offer for a $30,000 "air fryer".
10. **GPU used as a satay fan** on Boon Tat Street, with Chet: "That… is not a fryer."
11. **The kaya toast warmer:** ten thousand GPUs keeping one tray of toast warm.
12. **SweeGPT's 99.9% → "阿姨的心情"**, and the auntie closing the stall.
13. **"我的客户？不是国家。是阿姨。"**: the twist line, built for a quote card.
14. **"你说了十二次'这个不能说'。你及格了。"**: the counter is per-player, so every player gets a different shareable number.

Clip support: a one-key photo mode with bilingual subtitle burn-in (汉字 + pinyin + English), so shared clips teach on their own.

---

## 9. Risks and safeguards

### Risks
- **Proximity to a real, ongoing case.** The news story involves a real firm under real investigation. *Mitigation:* the parody name, Megaswee, is clearly a joke name, and its plot (chilli-recipe AI, a cat as head of sales) is impossible to mistake for a factual claim. No dates, figures, executives or officials from the real case are used, and the ending accuses no real party. If legal review prefers more distance, rename the firm (fallback: **Swee-Swee Cloud Pte Ltd**).
- **Real hawker stall.** The "state secret" is the chilli at the in-game Tian Tian stall. *Mitigation:* the portrayal is affectionate, the recipe is never revealed (the AI's "answer" is a joke), and no fictional family or staff are attached to the real business. Fallback: a fictional stall **甜甜鸡饭 Tián tián jī fàn** (a near-homophone with different tones; a nice tone-practice card).
- **Spy-woman stereotypes.** *Mitigation:* see the character spec for 红乐: competent, funny, older, tailored, never sexualised, no "dragon lady" or "exotic" coding, and no qipao-as-costume.
- **National caricature.** *Mitigation:* the twist removes nations from the villain slot entirely ("不是国家，是阿姨"). The Singaporean, Chinese-speaking and US characters are all likeable, and the jokes are about paperwork, ambition and food.
- **Glamorising smuggling.** *Mitigation:* the player ends up returning the chips, and the plot rewards discretion and honesty, not evasion.
- **Places of worship on the map** (Thian Hock Keng, Al-Abrar Mosque). *Mitigation:* landmarks only. No chases through the grounds, no drops, no gunfire or horn noise nearby. NPCs behave respectfully (reuse the U7 temple-etiquette rules).
- **Above-level language.** *Mitigation:* T chunks are taught whole, tested only by recognition, and never needed for progress. Every ask passes the gate.
- **Driving and attention.** *Mitigation:* no modals while driving; audio callouts only; review happens when parked.
- **Names that may belong to real people.** *Mitigation:* run a name search on every character's full name before voice casting, and change any that collide with a public figure.

### Safeguards checklist (sign-off before production)
- [ ] The opening notice shows before M1 (it cannot be skipped the first time) and appears in Credits.
- [ ] No real person's name, likeness or voice. No real tech CEO by name, look or catchphrase; Chet Vandermolen's design is checked against well-known executives (no black leather jacket).
- [ ] 红乐's look and voice are original and approved by the design lead; nothing is sexualised and nothing is coded as an "exotic Asian spy".
- [ ] The humour targets absurdity (company size vs order size, air-fryer labels, chilli "state secrets"), with no factual claims about real people or companies.
- [ ] No ethnic jokes. China, Singapore and the US are each treated good-naturedly. Singlish is presented with pride and origin notes, never as a punchline about the speaker.
- [ ] Real places are depicted respectfully; places of worship are landmarks only.
- [ ] All Mandarin is reviewed by a native speaker familiar with Singapore usage (沙爹, 打包, 安娣, 德士).
- [ ] Every ask has `tests`; `scripts/test-quiz-gate.ts` passes with the new missions; every tested word is on that mission's intro card or in a prerequisite unit.
- [ ] Speaking is optional on every ask. No popups while driving.
- [ ] Street-sign Chinese is verified on site or from official signage before modelling.
- [ ] Megaswee, LumenCore and Swee Tower have been run through name searches for real companies, and renamed on a collision.
