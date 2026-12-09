// Words and chunks the lesson course needs that the world lexicon did not have yet: the "glue" of
// survival Mandarin (you, not, question words, classroom phrases, kopi orders, directions). They
// are merged into the lexicon (src/learn/lexicon.ts) and character notes (src/learn/chars.ts), so
// the phrasebook, reviews and the quiz gate treat them exactly like every other word.
// Same rules as the lexicon: simplified characters as written in Singapore, one syllable per
// character, citation tones except the conventional 一 / 不 changes. Checked by validate-lexicon.
import type { LexEntry } from '../learn/lexicon';

type W = Omit<LexEntry, 'cat'> & { cat: LexEntry['cat'] };
const w = (cat: LexEntry['cat'], list: Omit<LexEntry, 'cat'>[]): W[] => list.map((e) => ({ ...e, cat }));

export const LESSON_WORDS: W[] = [
  // ---------------------------------------------------------------- people, greetings, names
  ...w('people', [
    { id: 'ni', hz: '你', py: 'nǐ', en: 'you', how: '你 is everyday "you". To an older stranger, 您 nín is more polite.', ex: ['你好吗？', 'nǐ hǎo ma?', 'How are you?'] },
    { id: 'women', hz: '我们', py: 'wǒ men', en: 'we; us', how: 'Add 们 to a person word for the plural: 我们 we, 你们 you (all), 他们 they.', ex: ['我们走吧！', 'wǒ men zǒu ba!', "Let's go!"] },
    { id: 'ta-he', hz: '他', py: 'tā', en: 'he; him', how: '他 he and 她 she sound the same: tā. Only the written form differs (亻 person, 女 woman).' },
    { id: 'ta-she', hz: '她', py: 'tā', en: 'she; her', how: 'Said exactly like 他. The 女 on the left means "woman".' },
    { id: 'hao', hz: '好', py: 'hǎo', en: 'good; well; OK', how: 'On its own, 好 means "OK, sure". 很好 "very good". 你好 is literally "you good".', ex: ['好，我们走吧。', 'hǎo, wǒ men zǒu ba.', "OK, let's go."] },
    { id: 'haode', hz: '好的', py: 'hǎo de', en: 'OK; sure', how: 'The friendly "OK" you say to a stallholder or a friend: 好的，谢谢！' },
    { id: 'laoshi', hz: '老师', py: 'lǎo shī', en: 'teacher', lit: 'old + master', how: 'Say the surname first: 黄老师 "Teacher Huang". Students call teachers 老师 for life.', ex: ['黄老师，早上好！', 'huáng lǎo shī, zǎo shang hǎo!', 'Good morning, Teacher Huang!'] },
    { id: 'jiao', hz: '叫', py: 'jiào', en: 'to be called; to call', how: '我叫 + name: "my name is". It also means to call someone over: 叫德士 "call a taxi".' },
    { id: 'wojiao', hz: '我叫', py: 'wǒ jiào', en: 'my name is', lit: 'I + am called', how: 'The easy way to say your name: 我叫 Sam. Just your name after it, no 是 needed.' },
    { id: 'mingzi', hz: '名字', py: 'míng zi', en: 'name', lit: 'name + character' },
    { id: 'shenme', hz: '什么', py: 'shén me', en: 'what', how: 'Question words stay where the answer goes: 你叫什么？ "you are called what?" → 我叫 Sam.', ex: ['你要什么？', 'nǐ yào shén me?', 'What would you like?'] },
    { id: 'nijiaoshenmemingzi', hz: '你叫什么名字', py: 'nǐ jiào shén me míng zi', en: "what's your name?", lit: 'you + called + what + name', how: 'Answer with 我叫 + your name. To an elder, 您贵姓？ "your honourable surname?" is more polite.' },
    { id: 'bukeqi', hz: '不客气', py: 'bú kè qi', en: "you're welcome", lit: "don't + be a guest (formal)", how: 'The reply to 谢谢. 不 is said bú before a 4th tone (客 kè).' },
    { id: 'mama', hz: '妈妈', py: 'mā ma', en: 'mum; mother', how: 'The second 妈 is light. Singaporean children also say "Mummy" in the middle of Mandarin.' },
    { id: 'huanying', hz: '欢迎', py: 'huān yíng', en: 'welcome', ex: ['欢迎来到牛车水！', 'huān yíng lái dào niú chē shuǐ!', 'Welcome to Chinatown!'] },
    { id: 'zouba', hz: '走吧', py: 'zǒu ba', en: "let's go", lit: 'go + (suggestion)', how: '吧 turns a verb into a friendly suggestion: 走吧 "let\'s go", 吃吧 "let\'s eat". It is also the name of this game.' },
    { id: 'ba-particle', hz: '吧', py: 'ba', en: '(soft suggestion: "let\'s…", "…OK?")', how: 'Light and short at the end of a sentence: 便宜一点吧 "a bit cheaper, OK?".' },
    { id: 'chileo', hz: '吃了', py: 'chī le', en: "I've eaten (the usual reply)", how: 'The answer to 吃饭了吗. It is a greeting, so "yes, I have" is the polite reply, even if you have not.' },
  ]),
  // ---------------------------------------------------------------- the glue: not, questions, can
  ...w('grammar', [
    { id: 'bu', hz: '不', py: 'bù', en: 'not; no', how: 'Put 不 before the verb or describer: 不要 "don\'t want", 不贵 "not expensive". Before a 4th tone it is said bú: 不要 bú yào.', ex: ['我不要辣。', 'wǒ bú yào là.', "I don't want it spicy."] },
    { id: 'ma', hz: '吗', py: 'ma', en: '(turns a sentence into a yes/no question)', how: 'Add 吗 to the end of any statement: 你是老师 "you are a teacher" → 你是老师吗？ "are you a teacher?"', ex: ['你是游客吗？', 'nǐ shì yóu kè ma?', 'Are you a tourist?'] },
    { id: 'hen', hz: '很', py: 'hěn', en: 'very; (links a describing word)', how: 'Chinese says 我很好 "I very good", not "I am good": 很 sits where English puts "is". It is often only lightly "very".', ex: ['今天很热。', 'jīn tiān hěn rè.', "It's hot today."] },
    { id: 'buyao', hz: '不要', py: 'bú yào', en: "don't want; no thanks", how: '不要 + thing: 不要糖 "no sugar", 不要辣 "not spicy". On its own, a firm "no thanks".' },
    { id: 'meiyou', hz: '没有', py: 'méi yǒu', en: "don't have; there isn't", how: '有 is negated with 没, never 不: 没有 "there isn\'t / I haven\'t got".', ex: ['今天没有鸡饭。', 'jīn tiān méi yǒu jī fàn.', 'No chicken rice today.'] },
    { id: 'keyi', hz: '可以', py: 'kě yǐ', en: 'can; may; OK', how: 'Ask permission with 可以…吗？ The answer is 可以 "yes, you may" or 不可以 "no". Two 3rd tones: say the first one rising, ké yǐ.', ex: ['这里可以坐吗？', 'zhè lǐ kě yǐ zuò ma?', 'Can I sit here?'] },
    { id: 'bukeyi', hz: '不可以', py: 'bù kě yǐ', en: 'may not; not allowed', how: 'A polite but firm "no, you can\'t". On signs you will see 禁止 "forbidden" instead.' },
    { id: 'dui', hz: '对', py: 'duì', en: 'right; correct; yes', how: '对 is the easy "yes, that\'s right". 对不起 (sorry) uses it too: "cannot face you".' },
    { id: 'buzhidao', hz: '不知道', py: 'bù zhī dào', en: "I don't know", lit: 'not + know' },
    { id: 'zheshishenme', hz: '这是什么', py: 'zhè shì shén me', en: 'what is this?', how: 'Point and ask. The answer slots into the same place: 这是咖啡乌 "this is kopi-o".' },
    { id: 'duoshao', hz: '多少', py: 'duō shao', en: 'how much; how many', lit: 'many + few', how: 'For bigger numbers and prices; for small counts (under ten) use 几: 几个？' },
    { id: 'yigong', hz: '一共', py: 'yí gòng', en: 'altogether; in total', how: '一共多少钱？ "How much altogether?": what you ask when paying for several things.' },
  ]),
  // ---------------------------------------------------------------- the classroom survival kit
  ...w('grammar', [
    { id: 'dong', hz: '懂', py: 'dǒng', en: 'understand' },
    { id: 'shangke', hz: '上课', py: 'shàng kè', en: 'class begins; to have class', lit: 'go up + lesson', how: 'What a teacher says to start the class. In Singapore schools the class stands and answers 老师好!', sg: 'Every Singapore student has heard 上课！ a thousand times; it means "settle down, we are starting".', ex: ['上课了！', 'shàng kè le!', "Class is starting!"] },
    { id: 'xiake', hz: '下课', py: 'xià kè', en: 'class is over; to finish class', lit: 'go down + lesson', how: '上 up and 下 down pair a lot: 上课 class starts, 下课 class ends; 上车 get on, 下车 get off.', ex: ['下课了，我们走吧！', 'xià kè le, wǒ men zǒu ba!', "Class is over, let's go!"] },
    { id: 'shuo', hz: '说', py: 'shuō', en: 'to say; to speak', ex: ['你会说华语吗？', 'nǐ huì shuō huá yǔ ma?', 'Can you speak Mandarin?'] },
    { id: 'tingbudong', hz: '听不懂', py: 'tīng bu dǒng', en: "I don't understand (what I hear)", lit: 'listen + not + understand', how: 'The most useful sentence a beginner has. 不 in the middle is light and quick. Follow it with 慢一点 "a bit slower".' },
    { id: 'man', hz: '慢', py: 'màn', en: 'slow' },
    { id: 'manyidian', hz: '慢一点', py: 'màn yì diǎn', en: 'a bit slower (please)', how: 'Describer + 一点 = "a bit more so": 慢一点 slower, 便宜一点 cheaper. Add 请 in front to be polite.' },
    { id: 'zaishuoyici', hz: '再说一次', py: 'zài shuō yí cì', en: 'say it again (please)', lit: 'again + say + one + time', how: '一 is said yí before the 4th tone of 次. 请再说一次 is the polite version.' },
    { id: 'zhongwen', hz: '中文', py: 'zhōng wén', en: 'Chinese (language)', how: 'The general word for the Chinese language, spoken or written.' },
    { id: 'huayu', hz: '华语', py: 'huá yǔ', en: 'Mandarin (Singapore usage)', sg: 'Singapore and Malaysia say 华语 for Mandarin. Mainland China says 普通话 pǔtōnghuà; Taiwan says 国语.', how: '华 is the Chinese people, 语 is language.' },
    { id: 'zhongwenzenmeshuo', hz: '中文怎么说', py: 'zhōng wén zěn me shuō', en: 'how do you say it in Chinese?', how: 'Point at the thing, or say the English word first: "Umbrella" 中文怎么说？' },
  ]),
  // ---------------------------------------------------------------- kopi and hawker orders
  ...w('food', [
    { id: 'kopi-o', hz: '咖啡乌', py: 'kā fēi wū', en: 'kopi-o (black coffee with sugar)', lit: 'coffee + black', sg: 'A Singapore word (in the official Singapore Mandarin database). At the stall most people say "kopi-o" even mid-Mandarin: kopi is Malay, "o" is Hokkien for 乌 "black". In other Mandarin-speaking places say 黑咖啡 hēi kāfēi, and ask for sugar separately.', how: 'Kopi orders stack in a fixed order: drink, milk, sweetness, ice: kopi-o siew dai peng = 咖啡乌，少甜，冰的.', ex: ['阿姨，一杯咖啡乌。', 'ā yí, yì bēi kā fēi wū.', 'Auntie, one kopi-o please.'] },
    { id: 'shaotian', hz: '少甜', py: 'shǎo tián', en: 'less sweet (kopi "siew dai")', lit: 'less + sweet', sg: 'At the kopi stall you will hear "siew dai" (its origin is debated, and it has no settled characters). In Mandarin, 少甜 or 少糖 is understood everywhere.' },
    { id: 'tang-sugar', hz: '糖', py: 'táng', en: 'sugar', how: 'Same sound as 汤 tāng "soup" but a different tone: táng rises, tāng stays high.' },
    { id: 'buyaotang', hz: '不要糖', py: 'bú yào táng', en: 'no sugar (kopi "kosong")', sg: '"Kosong" is Malay for "zero". At the stall, kopi-o kosong = 咖啡乌，不要糖: black, no sugar.' },
    { id: 'bingde', hz: '冰的', py: 'bīng de', en: 'iced (kopi "peng")', lit: 'ice + (the kind)', sg: '"Peng" is the Hokkien for 冰. Iced drinks usually cost a little more.' },
    { id: 'woyao', hz: '我要', py: 'wǒ yào', en: "I'd like; I want", how: 'The ordering chunk: 我要 + number + measure word + thing. 我要一杯咖啡 "I\'d like a coffee". It is polite enough at any stall.' },
    { id: 'yibei', hz: '一杯', py: 'yì bēi', en: 'a cup of; one cup', how: '一 is said yì before a 1st tone (杯 bēi). Drinks are counted in 杯.' },
    { id: 'chi-here', hz: '在这里吃', py: 'zài zhè lǐ chī', en: 'eat here (dine in)', how: 'The stall will ask 在这里吃还是打包？ "here, or takeaway?" Answer with one of the two.' },
    { id: 'basha', hz: '巴刹', py: 'bā shā', en: 'wet market (Singapore)', sg: 'From Malay "pasar". In the official Singapore Mandarin database; elsewhere it is 菜市场 càishìchǎng.' },
  ]),
  // ---------------------------------------------------------------- places, directions, signs
  ...w('street', [
    { id: 'qianmian', hz: '前面', py: 'qián mian', en: 'ahead; in front', how: 'Thing + 在 + 前面: 地铁站在前面 "the MRT station is ahead". 后面 hòu mian is "behind".', ex: ['佛牙寺在前面。', 'fó yá sì zài qián mian.', 'The Buddha Tooth temple is just ahead.'] },
    { id: 'houmian', hz: '后面', py: 'hòu mian', en: 'behind' },
    { id: 'nali-there', hz: '那里', py: 'nà lǐ', en: 'there; over there', how: '这里 here / 那里 there. Only the first syllable changes: zhè → nà.' },
    { id: 'jin', hz: '近', py: 'jìn', en: 'near; close', how: '很近 "very close". 远 yuǎn is "far": 远不远？ "is it far?"' },
    { id: 'yuan', hz: '远', py: 'yuǎn', en: 'far' },
    { id: 'chukou', hz: '出口', py: 'chū kǒu', en: 'exit', lit: 'go out + mouth (opening)', how: 'On MRT signs: 出口A "Exit A". The 口 "mouth" is any opening.' },
    { id: 'rukou', hz: '入口', py: 'rù kǒu', en: 'entrance', lit: 'go in + mouth (opening)', how: '入 is the arrowhead going in. Do not mix it up with 人 "person": the stroke on top is longer on the other side.' },
    { id: 'xiayizhan', hz: '下一站', py: 'xià yí zhàn', en: 'next stop; next station', lit: 'next + one + stop' },
    { id: 'zainali-there', hz: '在那里', py: 'zài nà lǐ', en: "it's over there", how: 'The answer to 在哪里？ Note the tones: 哪 nǎ asks "which / where?", 那 nà points "that / there".' },
  ]),
  // ---------------------------------------------------------------- temples
  ...w('place', [
    { id: 'paizhao', hz: '拍照', py: 'pāi zhào', en: 'take a photo', lit: 'pat + shine', how: 'Ask before you shoot: 可以拍照吗？ Inside many prayer halls the answer is 不可以.', ex: ['这里可以拍照吗？', 'zhè lǐ kě yǐ pāi zhào ma?', 'Can I take photos here?'] },
    { id: 'anjing', hz: '安静', py: 'ān jìng', en: 'quiet', how: '请安静 "please be quiet": you will see it in temples and libraries.' },
    { id: 'fo', hz: '佛', py: 'fó', en: 'Buddha', how: '佛牙寺 is literally "Buddha tooth temple". 寺 is a Buddhist temple; 庙 is any temple.' },
  ]),
  // ---------------------------------------------------------------- time and small talk
  ...w('time', [
    { id: 'jintianhenre', hz: '今天很热', py: 'jīn tiān hěn rè', en: "it's hot today", how: 'Singapore small talk, all year round. The reply is usually 对啊！ "yeah!"' },
    { id: 'xihuan', hz: '喜欢', py: 'xǐ huan', en: 'to like', ex: ['我很喜欢鸡饭。', 'wǒ hěn xǐ huan jī fàn.', 'I really like chicken rice.'] },
    { id: 'jidian', hz: '几点', py: 'jǐ diǎn', en: 'what time?', lit: 'how many + dots (hours)', how: '现在几点？ "What time is it now?" The answer: 三点 "three o\'clock".' },
    { id: 'mingtian', hz: '明天', py: 'míng tiān', en: 'tomorrow', how: 'Time words go before the verb: 我们明天去 "we tomorrow go".', ex: ['明天很热。', 'míng tiān hěn rè.', 'It will be hot tomorrow.'] },
    { id: 'mingtianjian', hz: '明天见', py: 'míng tiān jiàn', en: 'see you tomorrow', lit: 'tomorrow + see', how: 'Any time word + 见 = "see you then": 下午见, 三点见. In Singapore 等一下见 "see you later" is common too.' },
    { id: 'shangwu', hz: '上午', py: 'shàng wǔ', en: 'morning (until noon)', lit: 'above + noon', how: 'Put it before the hour: 上午十点 "10 a.m.".' },
    { id: 'xiawu', hz: '下午', py: 'xià wǔ', en: 'afternoon', lit: 'below + noon', how: '下午三点 "3 p.m.". Evening is 晚上.' },
    { id: 'dian-oclock', hz: '点', py: 'diǎn', en: "o'clock", how: 'Number + 点: 三点 "three o\'clock". Two o\'clock is 两点, never 二点. A half hour is 半 bàn: 三点半.', ex: ['现在两点。', 'xiàn zài liǎng diǎn.', "It's two o'clock."] },
    { id: 'jiaotong', hz: '交通', py: 'jiāo tōng', en: 'traffic', ex: ['桥南路交通很慢。', 'qiáo nán lù jiāo tōng hěn màn.', 'Traffic on South Bridge Road is slow.'] },
  ]),
];

/** Character notes for the new characters (merged into CHARS). [reading, meaning, parts] */
export const LESSON_CHARS: Record<string, [string, string, string]> = {
  你: ['nǐ', 'you', '亻 person + 尔 (an old word for "you", and the sound).'],
  们: ['men', 'plural for people', '亻 person + 门 mén door, for the sound.'],
  他: ['tā', 'he', '亻 person + 也.'],
  她: ['tā', 'she', '女 woman + 也: the same word as 他, written for a woman.'],
  叫: ['jiào', 'call; be called', '口 mouth + 丩 for the sound: calling out.'],
  名: ['míng', 'name', '夕 evening + 口 mouth: in the dark you call out your name.'],
  什: ['shén/shí', 'what (in 什么)', '亻 person + 十 ten.'],
  师: ['shī', 'teacher; master', 'Simplified from 師, once a unit of soldiers; later "master, teacher".'],
  客: ['kè', 'guest', '宀 roof + 各 (sound): someone under your roof.'],
  欢: ['huān', 'joyful', '又 hand + 欠 a person with mouth open: a happy shout.'],
  迎: ['yíng', 'welcome; go to meet', '辶 walking + 卬 for the sound: going out to meet someone.'],
  吧: ['ba', 'suggestion particle', '口 mouth + 巴 bā for the sound.'],
  吗: ['ma', 'question particle', '口 mouth + 马 mǎ horse, for the sound.'],
  很: ['hěn', 'very', '彳 step + 艮 for the sound.'],
  没: ['méi', 'not have; not', '氵 water + 殳: once "sink, drown", now the "not" for 有.'],
  可: ['kě', 'can; may', '口 mouth + 丁: a mouth saying "yes, you may".'],
  以: ['yǐ', 'by means of (in 可以)', 'Once a picture of a plough or a tool: "using".'],
  知: ['zhī', 'know', '矢 arrow + 口 mouth: speaking as straight as an arrow.'],
  懂: ['dǒng', 'understand', '忄 heart + 董 dǒng for the sound.'],
  课: ['kè', 'lesson; class', '讠 speech + 果 guǒ (fruit) for the sound: lessons are words.'],
  说: ['shuō', 'say; speak', '讠 speech + 兑 for the sound.'],
  慢: ['màn', 'slow', '忄 heart + 曼 màn for the sound: an unhurried heart.'],
  次: ['cì', 'time (one occurrence)', '冫 + 欠 a person with an open mouth.'],
  文: ['wén', 'writing; language', 'A person with patterns on the chest: patterns, then writing.'],
  华: ['huá', 'Chinese; splendid', '化 change (sound) + 十: once a flower in bloom.'],
  语: ['yǔ', 'language; words', '讠 speech + 吾 wú for the sound.'],
  乌: ['wū', 'black; crow', 'The bird 鸟 with the eye stroke taken out: the crow is so black its eye does not show.'],
  甜: ['tián', 'sweet', '舌 tongue + 甘 sweet: sweetness on the tongue.'],
  糖: ['táng', 'sugar', '米 rice (grain) + 唐 táng for the sound.'],
  前: ['qián', 'front; before', 'Once a foot on a boat: moving forward.'],
  后: ['hòu', 'behind; after', 'Simplified: also stands in for 後 "behind".'],
  近: ['jìn', 'near', '辶 walking + 斤 jīn for the sound: a short walk.'],
  远: ['yuǎn', 'far', '辶 walking + 元 yuán for the sound: a long walk.'],
  入: ['rù', 'enter', 'An arrowhead going in.'],
  刹: ['shā/chà', 'used for its sound in 巴刹', '巴刹 bāshā is a sound loan from Malay "pasar" (market).'],
  拍: ['pāi', 'pat; clap; take (a photo)', '扌 hand + 白 bái for the sound.'],
  照: ['zhào', 'shine; photograph', '昭 bright (sound) + 灬 fire: light shining.'],
  静: ['jìng', 'quiet; still', '青 qīng for the sound + 争.'],
  佛: ['fó', 'Buddha', '亻 person + 弗 fú for the sound: a sound loan from "Buddha".'],
  妈: ['mā/ma', 'mother', '女 woman + 马 mǎ horse, for the sound.'],
  明: ['míng', 'bright; next (day)', '日 sun + 月 moon: bright.'],
  喜: ['xǐ', 'happy; like', 'A drum on a stand over a mouth: music and joy.'],
  点: ['diǎn', "dot; o'clock; a little", '占 zhān for the sound + 灬 dots of fire.'],
  共: ['gòng', 'together; in all', 'Two hands holding something up together.'],
  交: ['jiāo', 'exchange; cross', 'A picture of a person with crossed legs.'],
  通: ['tōng', 'go through; connect', '辶 walking + 甬 yǒng for the sound: a way through.'],
};
