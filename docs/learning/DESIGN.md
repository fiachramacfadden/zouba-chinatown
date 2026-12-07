# ZǒuBa 走吧: how the game teaches Mandarin

*Design, research and an honest audit of the lesson course (`src/lessons`, `src/components/lessons`).*

The starting complaint was fair. The game showed 走 over the player's head all the time. Driving through the city threw up random words for whatever the car passed. Words came without a reason to know them, and the game nagged when the microphone heard nothing. This document starts again from first principles. It covers what the research says works, what the game now does, the full curriculum, and an audit of whether someone can actually learn Mandarin this way.

The checks that keep this honest:

| What | Command | Checks |
|---|---|---|
| Quiz gate | `npx tsx scripts/test-quiz-gate.ts` | Every question in every lesson, tour stop, errand and review moment uses only words taught by then, options included. Every listening segment and story only claims to recycle taught words. |
| Lexicon | `npx tsx scripts/validate-lexicon.ts` | Every course line: one valid pinyin syllable per character. |
| Audit | `npx tsx scripts/course-audit.ts --md` | Produces the numbers in the audit below. |
| Browser | `tests/lessons_check.mjs` | Run on a GPU machine. |

---

## 1. Research summary

Full notes with a link for every claim were compiled for this work. The sources are listed at the end. Most pages were read through search snippets, because several sites block automated fetches. Items marked *(unverified)* still need a primary check.

### 1.1 Other language-learning games and apps

**The closest model: Wagotabi** (Japanese RPG). Lessons happen inside exploration and conversations with NPCs. Every new word has a use, and spaced repetition targets weak items. Reviewers name the interactive play as its real advantage. [review](https://odaibachronicles.substack.com/p/wagotabi-review-a-unique-and-engaging), [Destructoid](https://www.destructoid.com/in-terms-of-games-that-try-to-teach-japanese-wagotabi-might-be-the-real-deal/)

**What to avoid: labels on objects.** In Influent and Lingotopia you click an object to hear its word. Reviewers criticise exactly that: players "will not speak or write the language", and the game "makes no attempt to test what you have learned, or to use it in the context of the world". This was the always-on 走 card and the drive-through words. [Common Sense on Influent](https://www.commonsense.org/education/reviews/influent), [Into Indie Games on Lingotopia](https://intoindiegames.com/reviews/lingotopia-review/)

**What we copied, and where:**

| From | What it does | Where it is in ZǒuBa |
|---|---|---|
| Duolingo Adventures | Answers a mistake in character ("Oh, did you mean…?") instead of a red X. [Duolingo](https://blog.duolingo.com/new-feature-adventures/) | Every ask can carry `replies`. Pick 我叫 when the auntie asked what you want, and she says 我没问你名字啦！ |
| Du Chinese | Graded readers where you choose how much pinyin and English support to see. [Ninchanese](https://ninchanese.com/?p=13876) | The 读 Read tab (`src/lessons/stories.ts`). One subtitle setting covers lessons, overheard talk and the radio. |
| Pimsleur | *Anticipation*: say the phrase before you hear it. *Graduated recall*: review at growing intervals. [Pimsleur 1967](https://typeset.io/pdf/a-memory-schedule-1yvfb57hw1.pdf) | Review boxes in `phrasebook.ts`, and context review moments. A later study found even spacing beat expanding spacing for long-term retention, so the exact schedule is not gospel. [UVic](https://www.uvic.ca/humanities/germanicslavic/assets/docs/RetentionCalico.pdf) |

**Speaking: Mondly VR and HelloChinese.** Speech recognition misfires, so it needs a forgiving threshold and a fallback. Speaking stays optional here and only ever earns bonus points. [Digital Trends](https://www.digitaltrends.com/?p=1128728), [FluentU](https://www.fluentu.com/blog/chinese/hellochinese-review/)

**Real output needs someone to talk to: Immerse.** Its live, teacher-led tasks give the most speaking practice, and a world full of objects does not replace that. Hence a teacher and in-world exchanges. [Illinois pilot](https://sites.google.com/illinois.edu/vrexploration/apps/immerse)

### 1.2 What second-language research says

**Comprehensible input (Krashen).** Lots of input you can understand is necessary but not enough. The theory's central terms are criticised as untestable. Input is one strand of the design, not all of it. [critique](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2025.1636777/pdf)

**Task-based teaching (Willis; Ellis).** The cycle is pre-task (topic and useful language), then the task, then a language focus. Don't correct form during the task. [Willis](https://www.academia.edu/11696134/A_Framework_for_Task_Based_Learning), [Ellis](https://fass.nus.edu.sg/cls/wp-content/uploads/sites/32/2020/10/ellis_rod.pdf)
- That is the shape of every lesson here: listen to a scene, learn 3–6 chunks, one focus note, then the task in the world, then a debrief.

**Lexical chunks (Lewis).** Fluency comes from fast access to stored chunks. The evidence is "sketchy", but chunks are the obvious survival unit. [British Council](https://www.teachingenglish.org.uk/professional-development/teachers/knowing-subject/lexical-approach-1-what-does-lexical-approach), [Cambridge](https://www.cambridge.org/gb/files/3815/6941/9472/CambridgePapersInELT_Chunks_2019_ONLINE.pdf)
- So the course teaches 我要…, 多少钱, 在这里吃还是打包, 听不懂 and 请再说一次 whole, and takes them apart later.

**Retrieval beats re-study.**
- Karpicke & Roediger (2008): once a word can be recalled, more studying added nothing, while more testing helped a lot. [PubMed](https://pubmed.ncbi.nlm.nih.gov/18276894/)
- Cepeda et al. (2008): the best gap between reviews is about 10–30% of how long you want to remember. [PubMed](https://pubmed.ncbi.nlm.nih.gov/19076480/)
- Nakata: spacing roughly doubled L2 vocabulary gains, with about five successful retrievals per item. [summary](https://pressto.amu.edu.pl/index.php/ssllt/article/download/49487/44378/139556)

**Nation's four strands.** Meaning-focused input, meaning-focused output, language-focused learning and fluency development, in roughly equal time. [Nation 2007](https://core.ac.uk/download/357330216.pdf)

**How many encounters a word needs.**
- Webb (2007): gains in word knowledge keep growing up to about 10 encounters. [summary](https://scholarspace.manoa.hawaii.edu/items/39e9d5f1-ad45-44cf-ab2e-4a6924dad6bd/full)
- Waring & Takaki (2003): meanings met fewer than 8 times were not retained three months later. [PDF](https://www.wgtn.ac.nz/__data/assets/pdf_file/0008/1626146/Waring-Takaki-2003.pdf)
- A meta-analysis puts the effect of repetition at r = .34. [Uchihara et al.](https://discovery.ucl.ac.uk/id/eprint/10154988/1/Uchihara%20et%20al.%20%282022%29%20Language%20Learning.pdf)
- **Target:** 8–10+ meaningful encounters, plus about 5 spaced, successful retrievals, before a word counts as learned.

**Tone training (HVPT).**
- Wang, Spence, Jongman & Sereno (1999): eight sessions of tone identification with feedback raised accuracy from 69% to 90%. The gain carried over to new words and voices and lasted six months. [CORE](https://core.ac.uk/download/213404727.pdf)
- Caveat: hearing many voices did not add a reliable extra benefit once publication bias was corrected for. [JSLHR 2021](https://pubs.asha.org/doi/abs/10.1044/2021_JSLHR-21-00181), [Dong et al. 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6690337/)
- 2nd vs 3rd tone is the hardest pair.
- So: short identification drills with feedback, extra 2nd/3rd-tone work, and no over-claiming.

**HSK and CEFR.**
- Old HSK 1 is 150 words. The 2021 standard's Band 1 is 500 words and 300 characters. [China Educenter](https://www.chinaeducenter.com/en/hsk/newhskband1.php)
- The 2026 revised HSK 1 is reported as 300 words, but that comes from third-party summaries *(unverified)*. [CLI](https://studycli.org/hsk/hsk-levels-guide/)
- The official HSK-to-CEFR links are disputed: the German Chinese teachers' association maps old HSK 4 to about A2. [FaCh](https://www.fachverband-chinesisch.de/fileadmin/user_upload/Der_Verband/Offizielle_Statements/FaCh_2010_HSK-Erklaerung_en.pdf)
- Don't claim CEFR levels.

**Labels in the world.** No controlled study shows learners acquire vocabulary from labels in their surroundings. The retrieval and incidental-learning evidence says labels are input and encounters, not a learning mechanism on their own. They help only when paired with use and recall.

### 1.3 Immersion walks and teacher-led city tasks

**What the schools do.** Mandarin schools take classes into the city:
- Keats (Kunming): the flower and night markets, as "outdoor lessons". [Keats](https://keatschinese.com/de/keats-school-news/visit-the-dounan-flower-market/)
- Culture Yard (Beijing): market buying and ordering. [review](https://www.gooverseas.com/provider/245104/reviews)
- Hutong School (Beijing, Shanghai): field trips. [Hutong School](https://hutong-school.com/cultural-activities-china)
- NTNU's Mandarin Training Center and ICLP (Taipei): excursions. [MTC](https://mtc.ntnu.edu.tw/eng/activity.htm)
- The Goethe-Institut runs app-based city rallies with a task at each station. [Goethe](https://www.goethe.de/prj/dlp/de/magazin-sprache/21519784.html)

**The research: "language learning in the wild".** Lilja & Piirainen-Marsh followed beginners of Finnish through plan in class → a real service encounter → reflection. [Applied Linguistics 2019](https://jyx.jyu.fi/jyx/Record/jyx_123456789_67339)
- Planning helps learners open an exchange, but not handle surprises.
- Re-enacting the encounter afterwards opens room for language work.
- So the debrief now replays the player's own exchange.

**What a good guided walk does:**
- tells a story at each stop that hooks the words;
- sets one small, concrete task per stop;
- debriefs at the end.

### 1.4 Singapore Mandarin

**The authority** is the official Singaporean Mandarin Database (新加坡华语资料库, 1,131 local terms). [Language Councils](https://languagecouncils.sg/mandarin/en/learning-resources/singaporean-mandarin-database)
- It confirms 巴刹 (from Malay *pasar*), 德士, 组屋, 熟食中心 / 小贩中心, 咖啡店 = kopitiam, and **咖啡乌** = black coffee with sugar.
- 打包 is also used on the Mainland. No entry was found for 巴士 *(unverified)*.

**Kopi words.**
- *Kopi* and *kosong* are Malay.
- *O* (乌), *peng* (冰), *gao* and *po* are Hokkien.
- The origins of *C* and *siew dai* are contested, so the game does not invent characters for them.
- The rule: Standard Mandarin core first, then the stall form, tagged as Singapore usage. [VisitSingapore](https://www.visitsingapore.com/editorials/order-kopi-like-a-local)

**Pronunciation.** Singapore Mandarin mostly drops the neutral tone, rarely uses erhua, and adults often say zh/ch/sh as z/c/s. [Interspeech 2016](https://www.isca-archive.org/interspeech_2016/chen16g_interspeech.pdf)
- The course models Standard tones.
- Lesson notes point out local speech (谢谢 with two full tones; 十 said close to "sí").

**Particles.** *lah, lor, leh, meh* are flavour in NPC speech, never target items. [Foo & Ng](https://arxiv.org/html/2409.20366v4)

**Script.** Singapore uses simplified characters and Hanyu Pinyin. The Speak Mandarin Campaign began in 1979, and its effect on Hokkien, Cantonese and Teochew is debated. Dialect words are treated with respect: they are why Chinatown sounds the way it does.

**Chinatown facts used in the tour:**
- Sri Mariamman Temple: 1827.
- Jamae Mosque: about 1826–27; the present building dates to 1830–35.
- Buddha Tooth Relic Temple: opened 2007.
- 牛车水 / Kreta Ayer: "water cart", for the bullock carts that brought well water.
- Smith Street: once "theatre street", after the Lai Chun Yuen opera house (1887). Chinatown Food Street since 2001.

Sources for these facts:
- [Roots: Sri Mariamman](https://www.roots.gov.sg/places/places-landing/Places/national-monuments/sri-mariamman-temple)
- [Roots: Jamae Mosque](https://www.roots.gov.sg/places/places-landing/Places/national-monuments/jamae-mosque)
- [Buddha Tooth Relic Temple](https://btrts.org.sg)
- [URA: Kreta Ayer](https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/ktay/)
- [Infopedia: Smith Street](https://eresources.nlb.gov.sg/infopedia/articles/SIP_681_2005-01-25.html)

---

## 2. Principles

1. **Show, then teach, then test, and only test what was taught.** Every ask goes through the quiz gate (`src/learn/gate.ts` via the host). `scripts/test-quiz-gate.ts` checks every question and every option. The check is strict: it uses only the words that activity and its prerequisite lessons teach, and never relies on the runner's "teach it first" fallback.
2. **Words come from what you are doing, not from what you pass.** No labels or popups while driving. On foot, a label appears only when it belongs to your current task, or when you hold Q to look. You can switch back to "when I stop" or "always" in the teacher app's settings.
3. **Opt-in.** The teacher suggests things at natural moments: at most one text every four minutes, never while you drive, never mid-activity. She never insists. "Skip lessons, just play" is always one key away.
4. **Speaking is a bonus.** If the microphone hears nothing, the game says "No sound came through. Saying it is optional (bonus points only)." It never says "Didn't hear you, speak up."
5. **Standard Mandarin core, Singapore usage marked.** Local words carry a Singapore note. Facts on the tour are kept to what is documented.

---

## 3. The lesson modes

| Mode | What happens | Strand | Code |
|---|---|---|---|
| **The opening** | Once the street is playable, 黄老师 calls. One card teaches 走 and 走吧 with audio and tone colour, and says "just walk". Walking 3 m closes it: you learn 走 by doing it. The task: walk to her table at Maxwell. No head card, no boot speech test. | input → use | `first-steps` in `content.ts`, `OpeningCard` |
| **Teacher lessons** (15) | In person at her Maxwell table, or by phone call anywhere. Each lesson runs: listen to a short scene first (input) → 3–6 chunk cards with audio → one language-focus note (grammar, tones or Singapore usage) → 2–4 quick checks, including tone identification → a **task in the world** (go to the stall, talk to the auntie, or play the matching side mission) → **debrief**. The debrief has your exchange replayed, your first-try score, what locals actually say, and the words now in your phrasebook. | all four | `runner.ts`, `LessonsLayer.tsx` |
| **"A lesson about what I'm doing now"** | Press E at her table, or open 老师 in the phone. She reads your context (near the kopi stall, a souvenir shop, the bus stop, a temple, the MRT; driving; wanted by the police) and picks the lesson about it. If it builds on a lesson you haven't done, she offers that one first. | — | `lessonForNow`, `contextNow` |
| **Before a side mission** | When a side mission (src/missions) becomes available and you haven't had its lesson, she texts once: "want three minutes on what to say first?" | pre-task | `tick` |
| **Guided walking tour** (6 stops) | Pagoda Street → Sri Mariamman → Jamae Mosque → Smith Street → Buddha Tooth Relic Temple → Maxwell. At each stop: a 3-line story in simple Mandarin, the words you can see there, a line of history, and one small task (read a sign, pick a tone, name the place). It ends at kopi with the teacher and the story of 牛车水. | input, language focus | `tour.ts` |
| **Errands by text** (6) | People in your life text you jobs that need the Mandarin you've learned: buy 黄老师's kopi exactly as she takes it, find the bak kwa price for Mum, takeaway chicken rice for your cousin, meet Jas in front of the temple, read the bus board for her, tea with Auntie Ling. An errand can introduce one new word (妈妈, 朋友, 茶). | output, fluency | `errands.ts` |
| **Context review moments** (12) | Rare: at most one every six minutes, only for words that are taught *and due*, only standing still on foot. Someone where the word lives needs it: the kopi auntie asks 在这里喝还是打包？, a tourist asks you the way, Auntie Koh has forgotten which bus. A miss just brings the word back sooner. | retrieval, fluency | `review.ts` |
| **Overheard conversations** (13) | Stand near a stall, the bus stop, a temple or the tables, and you hear two people talk, using only chunks you've been taught. Subtitles are your choice. No questions. | input | `listening.ts` |
| **Car radio** (12 segments) | 狮城电台: the DJ, traffic news, an ad. Audio while you drive, with subtitles at the screen edge (or off). It never asks anything. | input | `listening.ts` |
| **Graded stories** (9) | 读 Read in the teacher app: a short story per unit built from taught words, tap to hear. Re-reading the easy ones builds speed. | input, fluency | `stories.ts` |
| **Hold-to-look** | Hold Q on foot to see the name of what you're looking at. Tap Q to open its card. Labels also appear by themselves for things in your current task. For a word you were already taught, the tag first shows only the meaning ("You know this one. Say it in your head…") and reveals the Chinese 1.5 s later, so the label becomes a recall. | input, retrieval | `LearnLayer.tsx` |
| **Phrasebook reviews** | Spaced boxes: 5 min, 10 min, 1 d, 3 d, 7 d, 21 d. These were already in the game and now also count lesson words. | retrieval | `phrasebook.ts` |

**About the teacher.** 黄老师 is Mdm Ng. Her surname 黄 is written Ng on her IC, the Teochew/Hokkien reading, as with many Singaporean surnames. She taught 华文 at a neighbourhood primary school for thirty years, has her kopi-o kosong at Maxwell most mornings, and tutors on the side. She is warm, unhurried and dry. She explains in English and models in Mandarin. She is an in-world NPC (`npc-teacher-ng`), sitting at a Maxwell table by the kopi stall, and she is in your phone (老师 app: lessons, the tour, errands, messages, the course map, settings).

---

## 4. The curriculum

Ten units, fifteen lessons. Each lesson's "can do" goal is in `content.ts`. Units with their grammar and tone goals are in `curriculum.ts`.

| Unit | Can do | Lesson → task in the world | Chunks taught | Grammar | Tones | Characters | Place / mission |
|---|---|---|---|---|---|---|---|
| U0 走吧 | Follow a simple instruction to go somewhere | first-steps → walk to her table | 走 走吧 | 吧 suggestions | 3rd tone | 走 | South Bridge Rd → Maxwell |
| U1 你好 | Greet, give and ask names, thank, say goodbye | greetings → greet the kopi auntie | 你好 我叫 你叫什么名字 谢谢 不客气 再见 好的 好 欢迎 | 叫 + name; 什么 stays where the answer goes | 3rd-tone sandhi; tone ID 好 | 你 好 我 叫 | Kopi stall #18 |
| U2 听不懂 | Keep going when lost: slower, again, "what is this?" | survival → keep up with the Tian Tian auntie | 听不懂 慢一点 再说一次 这是什么 中文怎么说 请 不好意思 懂 | 不 negation; 这是什么 | 不 sandhi; tone ID 懂 | 不 是 这 | Chicken-rice stall, Maxwell |
| U3 多少钱 | Count to 99, ask and understand prices, bargain | numbers → price at the bak kwa shop; haggle → **mission haggle** | 一…十 多少钱 这个 块 两 个 · 贵 便宜 太贵了 便宜一点 吧 | number + measure word; 两 vs 二; 太…了 | 一 sandhi; 十 vs 四 | 一 二 三 十 块 钱 | Uncle Lim; Pagoda St |
| U4 我要 | Order a drink or dish your way, here or takeaway | kopi → order at the kopi stall; chickenrice → **mission chickenrice** | 阿姨 我要 一杯 咖啡乌 少甜 打包 不要糖 冰的 在这里喝 · 份 海南鸡饭 在这里吃 好吃 碗 | 我要 + number + measure + thing; A 还是 B | 2nd vs 3rd (糖 táng) | 吃 喝 饭 杯 甜 | Kopi stall; Tian Tian |
| U5 在哪里 | Ask the way, follow left/right/straight, read exit signs | directions → **mission tourist**; mrt → read the signs at Maxwell MRT | 请问 在哪里 直走 左转 右转 前面 哪里 那里 · 地铁站 出口 入口 下一站 牛车水 | thing + 在 + place; 哪 vs 那 | 哪 nǎ vs 那 nà (minimal pair) | 出 入 口 左 右 站 | Smith St; Maxwell MRT |
| U6 去 | Tell a driver where to go, ask which bus, say bus numbers | taxi → **mission taxi**; bus → **mission bus** | 去 德士 麦士威 到了 · 巴士 坐 几号 港湾 八十号 百 巴士站 | 去 + place; 坐 + vehicle; 号 | Long numbers | 去 车 巴 士 号 | South Bridge Rd; bus stop |
| U7 可以吗 | Ask permission, behave respectfully in a place of worship | temple → ask a volunteer at the temple | 吗 可以 不可以 拍照 安静 佛 这里 | 吗 questions; 可以 / 不可以 | 可以 (two 3rd tones) | 寺 庙 佛 | Buddha Tooth Relic Temple |
| U8 吃饭了吗 | Small talk, weather, likes; tell the time, make a plan | smalltalk → Auntie Ling on Pagoda St; plans → fix a time with Jas | 吃饭了吗 吃了 很 今天很热 对 喜欢 · 明天 几点 点 上午 下午 明天见 我们 现在 今天 | 很 + describing word; time before the verb | 很 before 3rd tones | 今 天 热 喜 | Pagoda St; Maxwell tables |
| U9 对不起 | Understand stop / get out, apologise, say you don't know | police → **mission chase** | 警察 停车 下车 对不起 不知道 不好意思 | 对不起 vs 不好意思 | Short falling commands | 停 下 警 | Wherever the police find you |

**Course order.** The `after` links make it linear at its core: U0 → U1 → U2 → U3 → U4, then branches (directions → taxi → bus; haggle; temple → small talk → plans; police). "What I'm doing now" respects this, so questions only ever use words taught before.

**The tour** (after U1) teaches the place words: 街 店屋 五脚基 下雨 · 庙 新加坡 · 回教堂 清真寺 · 路 晚上 · 佛牙寺 寺 佛 · 熟食中心 巴刹 摊位.

---

## 5. Honest curriculum audit

Numbers are from `npx tsx scripts/course-audit.ts --md`, run on this branch.

### 5.1 HSK 1 coverage (old HSK 1, 150 words)

| | Words |
|---|---|
| Taught as a word by the course | 38 |
| Inside a taught chunk (e.g. 吃 in 在这里吃, 叫 in 我叫) | 26 |
| Only in the world lexicon (labels and side missions) | 15 |
| Nowhere in the game | 71 |

So the course reaches about **64 of 150 HSK 1 words (43%)** directly or inside chunks.

**What's missing.** The gaps are predictable: family (爸爸, 儿子, 女儿), school and work (学生, 学校, 工作, 医生, 医院), dates (年, 月, 星期, 昨天), objects (书, 电脑, 衣服, 桌子) and core verbs (做, 住, 认识, 写, 读, 看见, 来, 会, 能, 想). The course is built around **getting through Chinatown** (ordering, prices, directions, transport, temples, small talk, police), and HSK 1 assumes a home-and-school life.

**What we can honestly say.** The course covers the survival core of HSK 1: numbers, money, greetings, questions, 不 / 吗 / 很 / 在 / 去 / 要 / 喜欢 / 可以, and time words. It also covers Singapore words HSK doesn't have: 打包, 咖啡乌, 德士, 巴刹, 熟食中心, 回教堂.

### 5.2 Spaced encounters per core word (target 8+)

"Encounter opportunity" means a distinct activity in which the word is heard, read, taught or used: a lesson, tour stop, errand, overheard conversation, radio segment, story, review moment or side mission. Activities are minutes to days apart, so for a player who does everything once this is about the number of spaced encounters. The runtime counter (`lessonStore.spaced`, shown in the course map) only counts encounters at least 10 minutes apart.

| | At the start of this pass | Now |
|---|---|---|
| Core words | 114 | 126 |
| Words with 8+ encounter opportunities | 24 (21%) | 39 (31%) |
| Median per word | 4 | 6 |
| Words under 4 | 49 | 27 |

Two things close the rest of the gap for a player who keeps playing:
- **phrasebook reviews**: a taught word is reviewed at 5 min, 10 min, 1 d, 3 d, 7 d and 21 d, which is six spaced retrievals if the player opens reviews;
- **context review moments**: 12 moments covering about 35 words.

So a word reaches 8+ spaced encounters in practice only if the player opens reviews or stays around the places where the words live. **The authored content alone does not reach 8 for most words.**

The weakest words (1–3 opportunities):
- tour vocabulary: 五脚基, 巴刹, 摊位, 店屋, 回教堂;
- some numbers: 九, 六, 七, 百;
- 入口, 中文怎么说, 碗, 晚上, 不知道, 明天见, 几点, 上午, 妈妈, 茶.

### 5.3 The four strands (estimated time for one full pass, about 138 minutes)

| Strand | Share | Where |
|---|---|---|
| Meaning-focused input | 36% | Lesson scenes, task lines, tour stories, overheard talk, radio, stories |
| Meaning-focused output | 18% | Choosing what to say in live exchanges, errands, side missions |
| Language-focused learning | 35% | Chunk cards, focus notes, checks, tone identification |
| Fluency development | 11% | Review moments, errands with known words, re-reading stories |

Nation's guideline is about 25% each.
- **Language focus is heavy**, which is typical for absolute beginners.
- **Fluency is light.**
- **"Output" is mostly *choosing* the right thing to say from 2–3 options, not producing it.** That is real comprehension of the situation and real pragmatic choice, but it is not free production. Speaking it aloud is optional.

### 5.4 Output and tone feedback

**Tone perception has real feedback:**
- five lessons have tone-identification checks with feedback (好, 懂, 糖, 十/四, 哪里/那里);
- one tour stop does too (庙);
- the side missions have tone duels;
- teach cards colour each syllable by tone.

**Tone production feedback exists only through the optional speaking grader** (hold T). It is a bonus and is not reliable enough to grade anyone on.

**Spoken output is never required.** That is the user's rule and the right one for an open-world game, but it means the game alone will not make anyone fluent in *speaking*.

### 5.5 Gaps we fixed in this pass

**Strict gate proof.** The previous checks tested the side missions, not the lessons. The new strict check found **dozens of distractors and targets that used words not yet taught** (太贵了 in the temple lesson, 港湾 in the MRT lesson, 一块八 before numbers, and others). The fixes:
- prerequisites are now explicit;
- distractors come only from taught words;
- missing words (这里, 在, 请, 好的, 鸡饭, 号) are taught on the focus card.

**Comprehensibility.** Six overheard and radio segments unlocked before their words were taught. Their unlocks were moved.

**Recycling.** Added:
- 7 overheard conversations, 6 radio segments and 9 graded stories;
- 12 context review moments;
- a debrief replay of your own exchange;
- 2 errand words (妈妈, 朋友).

**HSK and life words.** Added a lesson on time and plans (明天, 现在, 几点, 上午, 下午, 我们, 明天见).

**Tone work.** Added tone-identification checks, with extra 2nd-vs-3rd-tone work.

**Singapore accuracy.**
- The claim that *siew dai* comes from Cantonese 少底 was removed; its origin is contested.
- 咖啡乌 is now noted as Singapore usage, with 黑咖啡 for elsewhere.
- 巴刹 is noted with 菜市场 for elsewhere.

**The tour.** Reordered to run Pagoda Street → Maxwell, and its facts were checked against the research.

**Nagging.** The "Didn't hear you, speak up" lines were replaced, and the reviews-due nudge now comes at most every 10 minutes.

### 5.6 Gaps that remain

1. **Encounters.** About two thirds of core words are under 8 authored encounter opportunities. More stories and overheard lines are the cheapest fix. The audit script lists the weakest words.
2. **Recall from labels is unchecked.** Tags for words you've been taught now show the meaning first and reveal the Chinese 1.5 s later, as a recall prompt. But that recall is silent and unscored, so it doesn't count as a successful retrieval for spacing.
3. **Unscripted contingencies.** NPCs mostly follow the script. Real service encounters throw curveballs (卖完了 "sold out", 要冰吗？). Add random variant beats.
4. **Free production.** Nothing asks the player to build a sentence (tile ordering, typing pinyin, or speech with tolerant grading).
5. **Characters.** Reading is taught for signs (出口, 入口, 街, 路, 寺) and through hanzi on every card. There is no handwriting and no systematic character curriculum. Each unit lists only 3–6 target characters.
6. **HSK 1 life vocabulary** (family, school, work, dates) is absent.
7. **The audio is TTS.** Voices are synthetic and Standard-accented. Real Singapore voices would help listening, and research suggests several voices for tone training.
8. **Tian Tian is a real business** (the side missions on main use its name). The research notes suggest a fictional stall name. That is the maintainer's call.

### 5.7 What we must not claim

- Not "teaches HSK 1". It teaches **the survival core of HSK 1 plus Singapore usage**, about 64 of 150 HSK 1 words.
- No CEFR level. At most: "aims at A1-type can-do goals in a few everyday situations".
- Not "learn to speak Mandarin". Speaking is optional, and output is mostly choosing.
- Not "fluent", "conversational" or "immersion equivalent to living there".
- Not "words are learned by seeing them in the world". Labels are input. Learning comes from use and retrieval.
- Don't present the tone grader as accurate.

### 5.8 Can someone actually learn the language this way?

**Yes, a real beginning, if they play the course and not just the city.** A player who does the 15 lessons, the tour and the errands, and keeps up with reviews, will be able to:
- order kopi and chicken rice their way;
- ask and understand prices to 99;
- ask the way and follow left, right and straight;
- tell a driver where to go and read a bus number;
- ask permission, apologise, make a plan for tomorrow;
- hear the tone difference in common pairs.

**That is a genuine A1-type survival kit in about 2–3 hours of play**, with chunks reused across many situations and every question fair.

**No, not on its own past that.** There is no free production, the vocabulary is about 130 core words, and characters are limited. The game is best as a motivating first month alongside a course or a tutor. Inside the fiction, that is what 黄老师 would tell you herself.

---

## 6. For maintainers

**Adding content:**
- **A lesson:** add a `LessonDef` in `content.ts`, list it in `UNITS`, then run `test-quiz-gate.ts`. It tells you any word a question uses that the lesson and its `after` chain don't teach.
- **Listening, stories, review moments:** set `after` to the lesson that teaches their words. The gate test checks the `uses` lists.
- **New words:** add them to `src/lessons/words.ts`, with character notes for new characters. `validate-lexicon.ts` checks pinyin syllable by syllable.

**Debug hooks.** In the console, `__prog.lessons` gives:
- `state()`, `start(id)`, `answer(right)`, `cont()`, `tour()`;
- `errand(id)`, `sendErrand(id)`, `review(id)`;
- `complete(...lessonIds)`, `target()`, `onScreen()`.

Also `__prog.labels.target()`, `__prog.labels.look(on)` and `__prog.tpXZ(x, z)`.

**Browser check:** `tests/lessons_check.mjs` (needs a GPU machine; see the header for how to run it).

## Sources

**Apps and games:**
- Wagotabi: https://odaibachronicles.substack.com/p/wagotabi-review-a-unique-and-engaging · https://apps.apple.com/app/wagotabi/id6474207287 · https://www.destructoid.com/in-terms-of-games-that-try-to-teach-japanese-wagotabi-might-be-the-real-deal/
- Noun Town: https://store.steampowered.com/app/1643100
- Immerse: https://www.meta.com/experiences/immerse-build-real-language-fluency/3181432891940455/ · https://sites.google.com/illinois.edu/vrexploration/apps/immerse
- Influent: https://store.steampowered.com/app/274980 · https://www.commonsense.org/education/reviews/influent · https://tofugu.com/reviews/influent-game
- Lingotopia: https://store.steampowered.com/app/860640 · https://intoindiegames.com/reviews/lingotopia-review/
- Mondly VR: https://www.fluentu.com/blog/reviews/mondly/ · https://www.digitaltrends.com/?p=1128728
- Duolingo: https://blog.duolingo.com/duolingo-stories-the-journey-to-android/ · https://blog.duolingo.com/new-feature-adventures/
- Pimsleur: https://typeset.io/pdf/a-memory-schedule-1yvfb57hw1.pdf · https://www.pimsleur.com/the_pimsleur_method · https://www.uvic.ca/humanities/germanicslavic/assets/docs/RetentionCalico.pdf
- HelloChinese: https://www.fluentu.com/blog/chinese/hellochinese-review/
- Du Chinese: https://ninchanese.com/?p=13876
- Skritter: https://www.hackingchinese.com/skritter-chinese-review-boosting-your-character-learning/

**Second-language acquisition:**
- Krashen and critiques: https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2025.1636777/pdf
- Task-based teaching: https://www.academia.edu/11696134/A_Framework_for_Task_Based_Learning · https://fass.nus.edu.sg/cls/wp-content/uploads/sites/32/2020/10/ellis_rod.pdf
- Lexical chunks: https://www.teachingenglish.org.uk/professional-development/teachers/knowing-subject/lexical-approach-1-what-does-lexical-approach · https://www.cambridge.org/gb/files/3815/6941/9472/CambridgePapersInELT_Chunks_2019_ONLINE.pdf
- Retrieval and spacing: https://pubmed.ncbi.nlm.nih.gov/18276894/ · https://pubmed.ncbi.nlm.nih.gov/19076480/ · https://pressto.amu.edu.pl/index.php/ssllt/article/download/49487/44378/139556
- Four strands: https://core.ac.uk/download/357330216.pdf
- Encounters: https://scholarspace.manoa.hawaii.edu/items/39e9d5f1-ad45-44cf-ab2e-4a6924dad6bd/full · https://www.wgtn.ac.nz/__data/assets/pdf_file/0008/1626146/Waring-Takaki-2003.pdf · https://discovery.ucl.ac.uk/id/eprint/10154988/1/Uchihara%20et%20al.%20%282022%29%20Language%20Learning.pdf
- Tone training: https://core.ac.uk/download/213404727.pdf · https://pubs.asha.org/doi/abs/10.1044/2021_JSLHR-21-00181 · https://pmc.ncbi.nlm.nih.gov/articles/PMC6690337/
- HSK and CEFR: https://www.chinaeducenter.com/en/hsk/newhskband1.php · https://studycli.org/hsk/hsk-levels-guide/ · https://www.fachverband-chinesisch.de/fileadmin/user_upload/Der_Verband/Offizielle_Statements/FaCh_2010_HSK-Erklaerung_en.pdf

**Immersion and city tasks:**
- https://keatschinese.com/de/keats-school-news/visit-the-dounan-flower-market/
- https://www.gooverseas.com/provider/245104/reviews
- https://hutong-school.com/cultural-activities-china
- https://mtc.ntnu.edu.tw/eng/activity.htm
- https://www.goethe.de/prj/dlp/de/magazin-sprache/21519784.html
- https://jyx.jyu.fi/jyx/Record/jyx_123456789_67339

**Singapore:**
- Language and usage: https://languagecouncils.sg/mandarin/en/learning-resources/singaporean-mandarin-database · https://www.languagecouncils.sg/mandarin/en/learning-resources/singaporean-mandarin-database/terms/kopi-o · https://www.visitsingapore.com/editorials/order-kopi-like-a-local · https://www.isca-archive.org/interspeech_2016/chen16g_interspeech.pdf · https://arxiv.org/html/2409.20366v4
- Chinatown places: https://www.roots.gov.sg/places/places-landing/Places/national-monuments/sri-mariamman-temple · https://www.roots.gov.sg/places/places-landing/Places/national-monuments/jamae-mosque · https://btrts.org.sg · https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/ktay/ · https://eresources.nlb.gov.sg/infopedia/articles/SIP_681_2005-01-25.html · https://landtransportguru.net/chinatown-station/
