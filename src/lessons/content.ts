// The course: fourteen short lessons with 黄老师, each about something you can do in Chinatown.
// Shape of every lesson (task-based teaching, Willis 1996): listen to a short scene first
// (comprehensible input), learn the 3-6 chunks in it, one language-focus note, a quick check, then
// a TASK in the world that needs those chunks, then a debrief: what locals actually say.
// Every ask only tests words this lesson teaches or an earlier unit taught, and every ask goes
// through the quiz gate (scripts/test-quiz-gate.ts proves both). Lines are Singapore usage in
// simplified characters; pinyin one syllable per character (scripts/validate-lexicon.ts).
import type { QuizOption } from '../game/progression';
import type { Ask, Beat, LessonDef, Line } from './types';
import { L, opt } from './types';
import { TEACHER } from './teacher';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Build an ask with shuffled options; `alsoRight` are equally good answers. */
export function mk(
  id: string,
  title: string,
  prompt: string,
  right: QuizOption,
  wrong: QuizOption[],
  extra: { tests: string[]; hint: string; line?: Line; alsoRight?: QuizOption[]; replies?: [QuizOption, Line][]; audio?: string; optionLang?: Ask['optionLang']; sign?: Ask['sign'] }
): Ask {
  const { alsoRight = [], replies = [], ...rest } = extra;
  const options = shuffle([right, ...alsoRight, ...wrong]);
  const rep: Record<number, Line> = {};
  for (const [o, l] of replies) rep[options.indexOf(o)] = l;
  return { id, title, prompt, options, correctIndex: options.indexOf(right), accept: alsoRight.map((o) => options.indexOf(o)), replies: rep, optionLang: 'both', ...rest };
}

/**
 * Tone identification with feedback (high-variability phonetic training, in a small way): hear a
 * taught word, pick its tone from the four. Options are tone shapes, not other words, so nothing
 * untaught is shown. `marked` lists the syllable with tones 1-4.
 */
const CONTOUR = ['high and level', 'rises, like "huh?"', 'low, dipping', 'falls, like a firm "No!"'];
export function toneAsk(id: string, title: string, hz: string, marked: [string, string, string, string], tone: 1 | 2 | 3 | 4, hint: string): Ask {
  const o = marked.map((m, i) => opt(m, m, `${m} · ${CONTOUR[i]}`));
  return mk(id, title, `Listen to ${hz}. Which tone did you hear?`, o[tone - 1], o.filter((_, i) => i !== tone - 1), { tests: [hz], hint, audio: hz, optionLang: 'english' });
}
/** Hear one of two taught words, pick which (a minimal pair). */
function pairAsk(id: string, title: string, a: [string, string, string], b: [string, string, string], hint: string): Ask {
  const [x, y] = Math.random() < 0.5 ? [a, b] : [b, a];
  return mk(id, title, 'Listen. Which one did you hear?', opt(...x), [opt(...y)], { tests: [x[0]], hint, audio: x[0], optionLang: 'both' });
}

const T = TEACHER.cn;
const YOU = 'You';
const say = (who: string, hz: string, py: string, en: string) => ({ line: L(who, hz, py, en) }) as Beat;
const hear = (who: string, hz: string, py: string, en: string) => ({ line: L(who, hz, py, en, false) }) as Beat;
const ask = (f: () => Ask): Beat => ({ ask: f });

// Options reused across lessons.
const O = {
  nihao: opt('你好', 'nǐ hǎo', 'hello'),
  zaijian: opt('再见', 'zài jiàn', 'goodbye'),
  xiexie: opt('谢谢', 'xiè xie', 'thank you'),
  bukeqi: opt('不客气', 'bú kè qi', "you're welcome"),
  wojiao: opt('我叫……', 'wǒ jiào …', 'my name is …'),
  tingbudong: opt('听不懂', 'tīng bu dǒng', "I don't understand"),
};

// ---------------------------------------------------------------- U0 · 走吧 (the opening)
const firstSteps: LessonDef = {
  id: 'first-steps',
  unit: 'U0',
  cn: '走吧',
  py: 'zǒu ba',
  title: 'First steps',
  cando: 'Understand 走 "walk, go" and 走吧 "let\'s go", and follow your teacher to Maxwell.',
  ctx: ['start'],
  intro: "Hello! I'm Mdm Ng, your Mandarin teacher: 黄老师. I'm having kopi at Maxwell Food Centre, just down the road. Here is one word to get you there.",
  model: [L(T, '走吧！我们去麦士威。', 'zǒu ba! wǒ men qù mài shì wēi.', "Let's go! We're going to Maxwell.")],
  teach: ['zou', 'zouba'],
  focus: {
    title: 'The 3rd tone',
    body: '走 is a low, dipping 3rd tone: start low, go lower, and let it lift a little at the end only when it stands alone. Before 吧 it just stays low, and 吧 is light and quick: zǒu ba.',
  },
  checks: () => [],
  task: { kind: 'reach', place: { spot: TEACHER.spot, caption: '黄老师 · Maxwell', r: 4 }, text: '走 to Maxwell Food Centre: find 黄老师 at her table', hl: '走', brief: true },
  debrief: {
    locals: [L(T, '你来了！很好。', 'nǐ lái le! hěn hǎo.', 'You made it! Good.')],
    note: "That's how we'll work. I teach you a few words, you go and use them out there, then we talk about how it went. Press E when you're next to me for a lesson, or call me from your phone (Tab) wherever you are.",
  },
};

// ---------------------------------------------------------------- U1 · 你好 greetings and names
const greetings: LessonDef = {
  id: 'greetings',
  unit: 'U1',
  cn: '你好',
  py: 'nǐ hǎo',
  title: "Hello, what's your name?",
  cando: 'Greet someone, say your name, ask theirs, thank them and say goodbye.',
  ctx: ['maxwell', 'start', 'kopi'],
  after: ['first-steps'],
  intro: "Sit, sit. Let's start with what you'll say fifty times a day. Just listen first; you don't need to catch every word.",
  model: [
    L(T, '你好！我是黄老师。你叫什么名字？', 'nǐ hǎo! wǒ shì huáng lǎo shī. nǐ jiào shén me míng zi?', "Hello! I'm Teacher Huang. What's your name?"),
    L(YOU, '你好，黄老师！我叫……', 'nǐ hǎo, huáng lǎo shī! wǒ jiào …', 'Hello, Teacher Huang! My name is …'),
    L(T, '欢迎！', 'huān yíng!', 'Welcome!'),
    L(YOU, '谢谢！', 'xiè xie!', 'Thank you!'),
    L(T, '不客气。再见！', 'bú kè qi. zài jiàn!', "You're welcome. Goodbye!"),
  ],
  teach: ['nihao', 'wojiao', 'nijiaoshenmemingzi', 'xiexie', 'bukeqi', 'zaijian'],
  reuse: ['laoshi', 'huanying'],
  focus: {
    title: 'Two 3rd tones in a row',
    body: '你好 is written nǐ hǎo but said ní hǎo: when two 3rd tones meet, the first one rises. You will hear it in 可以 and 我很好 too. In Singapore the second 谢 of 谢谢 often keeps its full falling tone, where Beijing makes it light.',
    examples: [['你好', 'nǐ hǎo', 'said ní hǎo'], ['可以', 'kě yǐ', 'said ké yǐ']],
    words: ['haode', 'hao', 'huanying'],
  },
  checks: () => [
    mk('g-c1', '你好 · Check', '黄老师 says 谢谢. You answer:', O.bukeqi, [O.zaijian, O.nihao], { tests: ['不客气'], hint: '不客气 bú kè qi is the reply to 谢谢.', line: L(T, '谢谢！', 'xiè xie!', 'Thank you!', false) }),
    toneAsk('g-c3', '你好 · Tones', '好', ['hāo', 'háo', 'hǎo', 'hào'], 3, '好 hǎo dips low. (Before another 3rd tone, as in 你好, the 你 rises instead.)'),
    mk('g-c2', '你好 · Check', 'Someone asks your name. You answer:', O.wojiao, [O.bukeqi, O.xiexie], { tests: ['我叫'], hint: '我叫 + your name.', line: L('Auntie', '你叫什么名字？', 'nǐ jiào shén me míng zi?', "What's your name?", false) }),
  ],
  task: {
    kind: 'talk',
    who: 'Kopi auntie',
    place: { spot: 'stall-kopi', caption: 'Kopi stall #18', r: 6 },
    text: 'Say hello to the auntie at the kopi stall (#18)',
    hl: '你好',
    beats: [
      hear('Kopi auntie', '你好！', 'nǐ hǎo!', 'Hello!'),
      ask(() => mk('g-t1', '你好 · Kopi stall', 'Greet her back:', O.nihao, [O.zaijian, O.bukeqi], { tests: ['你好'], hint: 'Hello back: 你好.', replies: [[O.zaijian, L('Kopi auntie', '再见？你刚来啊！', 'zài jiàn? nǐ gāng lái a!', "Goodbye? You've only just arrived!")]] })),
      hear('Kopi auntie', '你叫什么名字？', 'nǐ jiào shén me míng zi?', "What's your name?"),
      ask(() => mk('g-t2', '你好 · Kopi stall', 'She asked something. Answer:', O.wojiao, [O.xiexie, O.zaijian], { tests: ['我叫'], hint: '你叫什么名字 = what is your name? Answer 我叫 + your name.' })),
      say('Kopi auntie', '好名字！欢迎欢迎！', 'hǎo míng zi! huān yíng huān yíng!', 'Nice name! Welcome, welcome!'),
      ask(() => mk('g-t3', '你好 · Kopi stall', 'She welcomed you. Say:', O.xiexie, [O.nihao, O.wojiao], { tests: ['谢谢'], hint: 'Thank her: 谢谢.' })),
      say('Kopi auntie', '不客气！', 'bú kè qi!', "You're welcome!"),
      ask(() => mk('g-t4', '你好 · Kopi stall', 'Time to go. Say:', O.zaijian, [O.nihao, O.bukeqi], { tests: ['再见'], hint: 'Goodbye: 再见 zài jiàn.' })),
    ],
  },
  debrief: {
    locals: [L('Kopi auntie', '早！', 'zǎo!', 'Morning!'), L('Regular', '吃饭了吗？', 'chī fàn le ma?', 'Eaten yet?')],
    note: 'Textbooks love 你好吗 "how are you?", but you will rarely hear it here. Before noon, stallholders say 早 "morning!". Friends ask 吃饭了吗 "eaten yet?". To older people, use 您好 or just "Auntie" / "Uncle" in English. That is normal and polite in Singapore.',
  },
};

// ---------------------------------------------------------------- U2 · 听不懂 classroom survival
const survival: LessonDef = {
  id: 'survival',
  unit: 'U2',
  cn: '听不懂',
  py: 'tīng bu dǒng',
  title: "When you don't understand",
  cando: 'Keep a conversation going when you are lost: ask someone to slow down or repeat, and ask what something is.',
  ctx: ['maxwell', 'stall', 'kopi', 'street'],
  after: ['greetings'],
  intro: "The most important words for a beginner aren't 'hello'. They're the ones that rescue you when you're lost. Listen to this hawker. She's fast.",
  model: [
    L('Hawker', '要什么？在这里吃还是打包？', 'yào shén me? zài zhè lǐ chī hái shi dǎ bāo?', 'What do you want? Eating here or takeaway?', false),
    L(YOU, '不好意思，听不懂。请慢一点。', 'bù hǎo yì si, tīng bu dǒng. qǐng màn yì diǎn.', "Sorry, I don't understand. A bit slower, please."),
    L('Hawker', '哦！你要什么？', 'ó! nǐ yào shén me?', 'Oh! What would you like?'),
    L(YOU, '这是什么？', 'zhè shì shén me?', 'What is this?'),
    L('Hawker', '鸡饭！', 'jī fàn!', 'Chicken rice!'),
    L(YOU, '请再说一次。', 'qǐng zài shuō yí cì.', 'Please say it again.'),
  ],
  teach: ['tingbudong', 'manyidian', 'zaishuoyici', 'zheshishenme', 'zhongwenzenmeshuo'],
  reuse: ['buhaoyisi', 'qing'],
  focus: {
    title: '不 changes its tone',
    body: '不 is 4th tone (bù) on its own and before tones 1-3: 不好 bù hǎo, 不知道 bù zhī dào. Before another 4th tone it rises: 不要 bú yào, 不客气 bú kè qi. In the middle of 听不懂 it goes light and quick: tīng bu dǒng.',
    examples: [['不要', 'bú yào', "don't want"], ['不好', 'bù hǎo', 'not good']],
    words: ['qing', 'buhaoyisi', 'dong'],
  },
  checks: () => [
    mk('s-c1', '听不懂 · Check', 'The hawker talks too fast. You say:', O.tingbudong, [O.bukeqi, O.zaijian], { tests: ['听不懂'], hint: '听不懂 = I hear it but do not understand.' }),
    mk('s-c2', '听不懂 · Check', 'Ask them to say it again:', opt('再说一次', 'zài shuō yí cì', 'say it again'), [O.xiexie, O.nihao], { tests: ['再说一次'], hint: '再 again + 说 say + 一次 one time.' }),
    toneAsk('s-c4', '听不懂 · Tones', '懂', ['dōng', 'dóng', 'dǒng', 'dòng'], 3, '懂 dǒng is a low dip. 东 dōng "east" is high and level.'),
    mk('s-c3', '听不懂 · Check', 'Point at a dish you do not know and ask:', opt('这是什么', 'zhè shì shén me', 'what is this?'), [O.wojiao, O.bukeqi], { tests: ['这是什么'], hint: '这 this + 是 is + 什么 what.' }),
  ],
  task: {
    kind: 'talk',
    who: 'Tian Tian auntie',
    place: { spot: 'stall-tiantian', caption: 'Tian Tian #10', r: 6.5 },
    text: 'Go to Tian Tian (#10) and keep up with the auntie',
    hl: '听不懂',
    beats: [
      hear('Tian Tian auntie', '要什么？在这里吃还是打包？快快快！', 'yào shén me? zài zhè lǐ chī hái shi dǎ bāo? kuài kuài kuài!', 'What do you want? Here or takeaway? Quick, quick!'),
      ask(() => mk('s-t1', '听不懂 · Tian Tian', 'Too fast! Say so, and ask her to slow down:', opt('听不懂，慢一点', 'tīng bu dǒng, màn yì diǎn', "I don't understand, a bit slower"), [O.zaijian, O.wojiao], { tests: ['听不懂', '慢一点'], hint: '听不懂 + 慢一点.', replies: [[O.wojiao, L('Tian Tian auntie', '我没问你名字啦！', 'wǒ méi wèn nǐ míng zi la!', "I didn't ask your name!")]] })),
      say('Tian Tian auntie', '哦，不好意思。你要什么？', 'ó, bù hǎo yì si. nǐ yào shén me?', 'Oh, sorry. What would you like?'),
      ask(() => mk('s-t2', '听不懂 · Tian Tian', 'You see a dish you do not recognise. Point and ask:', opt('这是什么', 'zhè shì shén me', 'what is this?'), [O.xiexie, O.bukeqi], { tests: ['这是什么'], hint: '这是什么？' })),
      hear('Tian Tian auntie', '这是海南鸡饭！很好吃！', 'zhè shì hǎi nán jī fàn! hěn hǎo chī!', "It's Hainanese chicken rice! Very tasty!"),
      ask(() => mk('s-t3', '听不懂 · Tian Tian', 'You did not catch the name. Ask her to say it again:', opt('再说一次', 'zài shuō yí cì', 'say it again'), [O.nihao, O.zaijian], { tests: ['再说一次'], hint: '再说一次.' })),
      say('Tian Tian auntie', '海南……鸡饭！', 'hǎi nán … jī fàn!', 'Hai-nan… chicken rice!'),
      ask(() => mk('s-t4', '听不懂 · Tian Tian', 'Now you understand. Thank her:', O.xiexie, [O.tingbudong, O.zaijian], { tests: ['谢谢'], hint: '谢谢.' })),
    ],
  },
  debrief: {
    locals: [L('Local', '不好意思，我华语不好。', 'bù hǎo yì si, wǒ huá yǔ bù hǎo.', "Sorry, my Mandarin isn't good.")],
    note: 'Many people will switch to English to help you. That is kindness, not failure. If you want the practice, smile and say 我想学华语 wǒ xiǎng xué huáyǔ, "I want to learn Mandarin". Most aunties will slow right down for you.',
  },
};

// ---------------------------------------------------------------- U3 · 多少钱 numbers and prices
const N10 = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'n10'];
const price = (hz: string, py: string, en: string) => opt(hz, py, en);
const numbers: LessonDef = {
  id: 'numbers',
  unit: 'U3',
  cn: '多少钱',
  py: 'duō shao qián',
  title: 'Numbers and prices',
  cando: 'Count to 99, ask how much something is, and understand a price in dollars.',
  ctx: ['shop', 'souvenir', 'stall', 'street'],
  after: ['survival'],
  intro: 'Chinese numbers are a gift: learn one to ten and you can build all the way to ninety-nine. Then one question gets you through every shop in Chinatown.',
  model: [
    L(YOU, '叔叔，这个多少钱？', 'shū shu, zhè ge duō shao qián?', 'Uncle, how much is this?'),
    L('Uncle', '十五块。', 'shí wǔ kuài.', 'Fifteen dollars.'),
    L(YOU, '两个，一共多少钱？', 'liǎng ge, yí gòng duō shao qián?', 'Two: how much altogether?'),
    L('Uncle', '两个，三十块。', 'liǎng ge, sān shí kuài.', 'Two: thirty dollars.'),
  ],
  teach: [N10, 'duoshaoqian', 'zhege', 'kuai', 'liang2', 'ge'],
  reuse: ['shushu', 'yigong'],
  focus: {
    title: 'Numbers are sums',
    body: 'Eleven is 十一 (10+1). Twenty is 二十 (2×10). Thirty-five is 三十五 (3×10+5). Before a measure word, two is 两 liǎng, not 二: 两个, 两块. And 一 changes tone: yì before tones 1-3, yí before a 4th tone (一块 yí kuài).',
    examples: [['十五', 'shí wǔ', '15'], ['二十', 'èr shí', '20'], ['九十九', 'jiǔ shí jiǔ', '99']],
  },
  checks: () => [
    mk('n-c1', '多少钱 · Listen', 'How much did he say?', price('十五块', 'shí wǔ kuài', '$15'), [price('五十块', 'wǔ shí kuài', '$50'), price('五块', 'wǔ kuài', '$5')], { tests: ['十五块'], hint: '十五 = 10 + 5.', audio: '十五块', optionLang: 'english' }),
    mk('n-c2', '多少钱 · Check', 'Point at something and ask the price:', opt('这个多少钱', 'zhè ge duō shao qián', 'how much is this?'), [O.wojiao, opt('再说一次', 'zài shuō yí cì', 'say it again')], { tests: ['这个多少钱'], hint: '这个 this one + 多少钱 how much.' }),
    pairAsk('n-c4', '多少钱 · Listen', ['十', 'shí', '10'], ['四', 'sì', '4'], '十 shí rises; 四 sì falls. Many Singaporeans say 十 close to "sí", so listen for the tone, not the consonant.'),
    mk('n-c3', '多少钱 · Check', 'Two dollars is:', price('两块', 'liǎng kuài', '$2'), [price('二块', 'èr kuài', '(not said this way)'), price('十二块', 'shí èr kuài', '$12')], { tests: ['两块'], hint: 'Before a measure word like 块, two is 两.' }),
  ],
  task: {
    kind: 'talk',
    who: 'Uncle Lim',
    place: { spot: 'npc-bakkwa', caption: 'Uncle Lim · bak kwa', r: 5 },
    text: "Ask the price at Uncle Lim's bak kwa shop (South Bridge Rd)",
    hl: '多少钱',
    beats: [
      say('Uncle Lim', '你好！要肉干吗？', 'nǐ hǎo! yào ròu gān ma?', 'Hello! Want some bak kwa?'),
      ask(() => mk('n-t1', '多少钱 · Bak kwa', 'Point at a pack and ask the price:', opt('这个多少钱', 'zhè ge duō shao qián', 'how much is this?'), [O.wojiao, O.zaijian], { tests: ['这个多少钱'], hint: '这个多少钱？' })),
      hear('Uncle Lim', '这个二十块。', 'zhè ge èr shí kuài.', 'This one is twenty dollars.'),
      ask(() => mk('n-t2', '多少钱 · Bak kwa', 'How much did he say?', price('二十块', 'èr shí kuài', '$20'), [price('十二块', 'shí èr kuài', '$12'), price('两块', 'liǎng kuài', '$2')], { tests: ['二十块'], hint: '二十 = 2 × 10.', optionLang: 'english' })),
      hear('Uncle Lim', '你要几个？', 'nǐ yào jǐ ge?', 'How many do you want?'),
      ask(() => mk('n-t3', '多少钱 · Bak kwa', 'You want two:', opt('两个', 'liǎng ge', 'two (of them)'), [opt('二个', 'èr ge', '(not said this way)'), opt('十二个', 'shí èr ge', 'twelve')], { tests: ['两个'], hint: 'Two of something is 两个, never 二个.', replies: [[opt('二个', 'èr ge', '(not said this way)'), L('Uncle Lim', '两个，是吧？', 'liǎng ge, shì ba?', 'Two, right?')]] })),
      hear('Uncle Lim', '两个，四十块。', 'liǎng ge, sì shí kuài.', 'Two: forty dollars.'),
      ask(() => mk('n-t4', '多少钱 · Bak kwa', 'How much do you pay?', price('四十块', 'sì shí kuài', '$40'), [price('十四块', 'shí sì kuài', '$14'), price('四块', 'sì kuài', '$4')], { tests: ['四十块'], hint: '四十 = 4 × 10.', optionLang: 'english' })),
      say('Uncle Lim', '谢谢！再来！', 'xiè xie! zài lái!', 'Thanks! Come again!'),
    ],
  },
  debrief: {
    locals: [L('Local', '这个几块？', 'zhè ge jǐ kuài?', 'How many dollars is this one?'), L('Uncle Lim', '四块五。', 'sì kuài wǔ.', '$4.50')],
    note: 'For cheap things Singaporeans often ask 几块 "how many dollars?". Prices drop the last unit: 四块五 is $4.50, 一块八 is $1.80. You will also hear prices in English in the middle of a Mandarin sentence. All normal.',
  },
};

// ---------------------------------------------------------------- U4 · 咖啡乌 the kopi order
const kopiOrder = opt('阿姨，一杯咖啡乌，少甜', 'ā yí, yì bēi kā fēi wū, shǎo tián', 'Auntie, one kopi-o, less sweet');
const kopi: LessonDef = {
  id: 'kopi',
  unit: 'U4',
  cn: '咖啡乌',
  py: 'kā fēi wū',
  title: 'Order kopi like a local',
  cando: 'Order a drink your way (black, less sweet, no sugar, iced), and say here or takeaway.',
  ctx: ['kopi', 'maxwell', 'stall'],
  after: ['numbers'],
  intro: "Now the most Singaporean sentence there is. The kopi stall has its own language: part Hokkien, part Malay, part Mandarin. I'll give you the Mandarin that works everywhere, and the stall words you'll hear.",
  model: [
    L(YOU, '阿姨，我要一杯咖啡乌，少甜。', 'ā yí, wǒ yào yì bēi kā fēi wū, shǎo tián.', 'Auntie, one kopi-o, less sweet please.'),
    L('Kopi auntie', '好。在这里喝还是打包？', 'hǎo. zài zhè lǐ hē hái shi dǎ bāo?', 'OK. Drink here or takeaway?'),
    L(YOU, '打包，谢谢。', 'dǎ bāo, xiè xie.', 'Takeaway, thanks.'),
    L('Kopi auntie', '一块八。', 'yí kuài bā.', '$1.80.'),
  ],
  teach: ['ayi', 'woyao', 'yibei', 'kopi-o', 'shaotian', 'dabao'],
  focus: {
    title: 'The kopi code',
    body: 'Orders stack in a fixed order: drink, milk, sweetness, ice. Kopi alone comes with condensed milk. Kopi-o is black with sugar (咖啡乌). Kopi-c has evaporated milk. Siew dai is less sweet (少甜), kosong is no sugar (不要糖, from Malay "zero"), peng is iced (冰的, from Hokkien). So "kopi-o kosong peng" = 咖啡乌，不要糖，冰的.',
    examples: [['咖啡乌，不要糖', 'kā fēi wū, bú yào táng', 'kopi-o kosong'], ['咖啡乌，冰的', 'kā fēi wū, bīng de', 'kopi-o peng']],
    words: ['buyaotang', 'tang-sugar', 'bingde', 'zai', 'zheli', 'he'],
  },
  checks: () => [
    mk('k-c1', '咖啡乌 · Check', 'Black coffee with sugar (kopi-o) in Mandarin:', opt('咖啡乌', 'kā fēi wū', 'kopi-o'), [opt('少甜', 'shǎo tián', 'less sweet'), opt('打包', 'dǎ bāo', 'takeaway')], { tests: ['咖啡乌'], hint: '乌 wū = black.' }),
    toneAsk('k-c4', '咖啡乌 · Tones', '糖', ['tāng', 'táng', 'tǎng', 'tàng'], 2, '糖 táng "sugar" rises. 2nd and 3rd tones are the pair learners mix up most: the 2nd climbs, the 3rd sinks first.'),
    mk('k-c2', '咖啡乌 · Check', 'Takeaway:', opt('打包', 'dǎ bāo', 'takeaway'), [opt('一杯', 'yì bēi', 'one cup'), opt('阿姨', 'ā yí', 'auntie')], { tests: ['打包'], hint: '打包 dǎ bāo: "pack it up".' }),
    mk('k-c3', '咖啡乌 · Check', 'Order: one kopi-o, less sweet:', opt('一杯咖啡乌，少甜', 'yì bēi kā fēi wū, shǎo tián', 'one kopi-o, less sweet'), [opt('一杯咖啡乌，打包', 'yì bēi kā fēi wū, dǎ bāo', 'one kopi-o, takeaway'), opt('阿姨，少甜', 'ā yí, shǎo tián', 'Auntie, less sweet')], { tests: ['一杯咖啡乌', '少甜'], hint: '一杯 + 咖啡乌 + 少甜.' }),
  ],
  task: {
    kind: 'talk',
    who: 'Kopi auntie',
    place: { spot: 'stall-kopi', caption: 'Kopi stall #18', r: 6 },
    text: 'Order a kopi-o, less sweet, at the kopi stall (#18)',
    hl: '咖啡乌',
    beats: [
      hear('Kopi auntie', '你好！要什么？', 'nǐ hǎo! yào shén me?', 'Hello! What would you like?'),
      ask(() => mk('k-t1', '咖啡乌 · Kopi stall', 'Order one kopi-o, less sweet (call her Auntie):', kopiOrder, [opt('阿姨，打包', 'ā yí, dǎ bāo', 'Auntie, takeaway'), opt('阿姨，你叫什么名字？', 'ā yí, nǐ jiào shén me míng zi?', "Auntie, what's your name?")], {
        tests: ['阿姨', '一杯咖啡乌', '少甜'],
        hint: '阿姨 + 一杯咖啡乌 + 少甜.',
        replies: [[opt('阿姨，打包', 'ā yí, dǎ bāo', 'Auntie, takeaway'), L('Kopi auntie', '打包什么？', 'dǎ bāo shén me?', 'Takeaway what?')]],
      })),
      hear('Kopi auntie', '好。在这里喝还是打包？', 'hǎo. zài zhè lǐ hē hái shi dǎ bāo?', 'OK. Drink here or takeaway?'),
      ask(() => mk('k-t2', '咖啡乌 · Kopi stall', 'Here or takeaway? (either is fine)', opt('打包', 'dǎ bāo', 'takeaway'), [opt('一杯', 'yì bēi', 'one cup')], { tests: ['打包'], hint: '打包 for takeaway.', alsoRight: [opt('在这里喝', 'zài zhè lǐ hē', 'drink here')] })),
      hear('Kopi auntie', '一块八。', 'yí kuài bā.', '$1.80.'),
      ask(() => mk('k-t3', '咖啡乌 · Kopi stall', 'How much?', price('一块八', 'yí kuài bā', '$1.80'), [price('八块一', 'bā kuài yī', '$8.10'), price('十八块', 'shí bā kuài', '$18')], { tests: ['一块八'], hint: '一块八 = one dollar eighty.', optionLang: 'english' })),
      say('Kopi auntie', '你的咖啡乌，少甜。慢慢喝！', 'nǐ de kā fēi wū, shǎo tián. màn màn hē!', 'Your kopi-o, less sweet. Enjoy!'),
      ask(() => mk('k-t4', '咖啡乌 · Kopi stall', 'Thank her:', O.xiexie, [O.tingbudong, opt('打包', 'dǎ bāo', 'takeaway')], { tests: ['谢谢'], hint: '谢谢.' })),
    ],
  },
  debrief: {
    locals: [L('Regular', '咖啡乌少甜，打包。', 'kā fēi wū shǎo tián, dǎ bāo.', 'Kopi-o less sweet, takeaway.')],
    note: 'Regulars drop the 我要 and the 一杯: just the drink, the tweak, and here or takeaway. Many say "kopi-o siew dai" in Hokkien even when the rest is Mandarin. Your full sentence is perfectly polite, and both get you the same cup.',
  },
};

// ---------------------------------------------------------------- U4 · 点鸡饭 hawker order (side mission)
const chickenRice: LessonDef = {
  id: 'chickenrice',
  unit: 'U4',
  cn: '点鸡饭',
  py: 'diǎn jī fàn',
  title: 'Order a plate at a hawker stall',
  cando: 'Order a dish with 我要 + number + measure word + dish, choose here or takeaway, and say it was good.',
  ctx: ['stall', 'maxwell'],
  after: ['numbers', 'kopi'],
  intro: "Tian Tian has the queue for a reason. Before you join it, let's get your sentence ready, so you can order without pointing.",
  model: [
    L('Tian Tian auntie', '你好！要什么？', 'nǐ hǎo! yào shén me?', 'Hello! What would you like?'),
    L(YOU, '我要一份海南鸡饭。', 'wǒ yào yí fèn hǎi nán jī fàn.', "I'd like one Hainanese chicken rice."),
    L('Tian Tian auntie', '在这里吃还是打包？', 'zài zhè lǐ chī hái shi dǎ bāo?', 'Eating here or takeaway?'),
    L(YOU, '在这里吃。', 'zài zhè lǐ chī.', 'Eating here.'),
    L('Tian Tian auntie', '五块。', 'wǔ kuài.', 'Five dollars.'),
  ],
  teach: ['woyao', 'fen', 'hainanjifan', 'chi-here', 'haochi'],
  reuse: ['dabao', 'kuai', 'n5'],
  focus: {
    title: 'Measure words',
    body: 'A plate of food is 一份 (a portion), a drink is 一杯 (a cup), a bowl of noodles is 一碗, most other things are 一个. Pattern: 我要 + number + measure word + thing: 我要一份鸡饭, 我要一杯咖啡乌.',
    examples: [['一份鸡饭', 'yí fèn jī fàn', 'a plate of chicken rice'], ['一碗面', 'yì wǎn miàn', 'a bowl of noodles']],
    words: ['wan', 'jifan'],
  },
  checks: () => [
    mk('c-c1', '点鸡饭 · Check', 'A plate of chicken rice:', opt('一份鸡饭', 'yí fèn jī fàn', 'a plate of chicken rice'), [opt('一杯鸡饭', 'yì bēi jī fàn', 'a CUP of chicken rice'), opt('一碗鸡饭', 'yì wǎn jī fàn', 'a BOWL of chicken rice')], { tests: ['一份鸡饭'], hint: 'Plates of food take 份.' }),
    mk('c-c2', '点鸡饭 · Check', 'Eat here:', opt('在这里吃', 'zài zhè lǐ chī', 'eat here'), [opt('打包', 'dǎ bāo', 'takeaway'), opt('好吃', 'hǎo chī', 'delicious')], { tests: ['在这里吃'], hint: '在 at + 这里 here + 吃 eat.' }),
  ],
  task: { kind: 'mission', mission: 'chickenrice', needs: ['jifan'], text: 'Order at Tian Tian: start the side mission at the yellow ◆', hl: '鸡饭' },
  debrief: {
    locals: [L('Regular', '鸡饭一个，打包。', 'jī fàn yí ge, dǎ bāo.', 'One chicken rice, takeaway.')],
    note: 'Regulars often say the dish first and the number after: 鸡饭一个. Textbooks will not teach you that, but every auntie understands it. Your 我要一份 is perfectly polite. And 好吃 after the meal makes a hawker\'s day.',
  },
};

// ---------------------------------------------------------------- U5 · 在哪里 directions (side mission)
const directions: LessonDef = {
  id: 'directions',
  unit: 'U5',
  cn: '在哪里',
  py: 'zài nǎ lǐ',
  title: 'Asking the way',
  cando: 'Ask where a place is, understand left, right and straight on, and say you have arrived.',
  ctx: ['lost', 'street', 'temple', 'mrt'],
  after: ['survival'],
  intro: 'Chinatown is small, but the streets all look alike at first. Asking the way is also the easiest way to start a conversation with a stranger.',
  model: [
    L(YOU, '请问，佛牙寺在哪里？', 'qǐng wèn, fó yá sì zài nǎ lǐ?', 'Excuse me, where is the Buddha Tooth temple?'),
    L('Uncle', '直走，然后左转。', 'zhí zǒu, rán hòu zuǒ zhuǎn.', 'Straight on, then turn left.'),
    L('Uncle', '在前面，很近。', 'zài qián mian, hěn jìn.', "It's just ahead, very close."),
    L(YOU, '谢谢！', 'xiè xie!', 'Thank you!'),
  ],
  teach: ['qingwen', 'zainali', 'zhizou', 'zuozhuan', 'youzhuan', 'qianmian', 'foyasi'],
  reuse: ['foyasi', 'jin'],
  focus: {
    title: 'Where-questions keep their order',
    body: 'Thing + 在哪里？ "thing is-at where?" The answer fills the same slot: 佛牙寺在前面 "the temple is ahead". Listen for the tone: 哪 nǎ (3rd) asks "where?", 那 nà (4th) points "there".',
    examples: [['佛牙寺在哪里？', 'fó yá sì zài nǎ lǐ?', 'Where is the temple?'], ['佛牙寺在前面。', 'fó yá sì zài qián mian.', 'The temple is ahead.']],
    words: ['nali', 'nali-there', 'zai'],
  },
  checks: () => [
    mk('d-c1', '在哪里 · Check', 'Ask politely where the Buddha Tooth temple is:', opt('请问，佛牙寺在哪里？', 'qǐng wèn, fó yá sì zài nǎ lǐ?', 'Excuse me, where is the Buddha Tooth temple?'), [opt('佛牙寺在前面', 'fó yá sì zài qián mian', 'The temple is ahead'), opt('请再说一次', 'qǐng zài shuō yí cì', 'Please say it again')], { tests: ['请问', '在哪里'], hint: '请问 + place + 在哪里？' }),
    pairAsk('d-c3', '在哪里 · Listen', ['哪里', 'nǎ lǐ', 'where?'], ['那里', 'nà lǐ', 'there'], '哪 nǎ dips (a question); 那 nà falls (pointing).'),
    mk('d-c2', '在哪里 · Listen', 'He points and says this. Which way?', opt('左转', 'zuǒ zhuǎn', 'turn left'), [opt('右转', 'yòu zhuǎn', 'turn right'), opt('直走', 'zhí zǒu', 'straight on')], { tests: ['左转'], hint: '左 left, 右 right, 直 straight.', audio: '左转', optionLang: 'english' }),
  ],
  task: { kind: 'mission', mission: 'tourist', needs: ['zainali'], text: 'Help the lost tourist near Smith Street: start the side mission at the yellow ◆', hl: '在哪里' },
  debrief: {
    locals: [L('Local', '在那边，走过去五分钟。', 'zài nà biān, zǒu guò qu wǔ fēn zhōng.', "Over that way, five minutes' walk.")],
    note: 'Locals say 那边 nà biān "that side" as often as 那里, and they will usually point. Watch the hand as much as you listen. "Five minutes\' walk" (走过去五分钟) is a very common answer in Chinatown.',
  },
};

// ---------------------------------------------------------------- U6 · 去 taxi (side mission)
const taxi: LessonDef = {
  id: 'taxi',
  unit: 'U6',
  cn: '去',
  py: 'qù',
  title: 'Taking a taxi',
  cando: 'Tell a driver where you are going, and understand "we\'re here".',
  ctx: ['taxi', 'driving', 'street'],
  after: ['directions'],
  intro: 'Taxi uncles are the best free Mandarin teachers in Singapore: stuck in traffic, they love to chat. Start with where you are going.',
  model: [
    L('Driver', '去哪里？', 'qù nǎ lǐ?', 'Where to?'),
    L(YOU, '去麦士威，谢谢。', 'qù mài shì wēi, xiè xie.', 'Maxwell, please.'),
    L('Driver', '好。', 'hǎo.', 'OK.'),
    L('Driver', '到了！', 'dào le!', "We're here!"),
  ],
  teach: ['qu', 'deshi', 'maishiwei', 'foyasi', 'daole'],
  reuse: ['zheli', 'xiexie'],
  focus: {
    title: '去 + place, and Singapore words',
    body: '去 + place, no "to" needed: 去麦士威 "go Maxwell". Singapore says 德士 déshì and 巴士 bāshì (loans from English "taxi" and "bus"); in China they are 出租车 and 公交车. Both are understood here.',
    examples: [['去佛牙寺', 'qù fó yá sì', 'to the Buddha Tooth temple'], ['坐德士', 'zuò dé shì', 'take a taxi']],
  },
  checks: () => [
    mk('x-c1', '去 · Check', 'Tell the driver: to the Buddha Tooth temple.', opt('去佛牙寺', 'qù fó yá sì', 'to the Buddha Tooth temple'), [opt('佛牙寺在哪里', 'fó yá sì zài nǎ lǐ', 'where is the temple?'), opt('到了', 'dào le', "we're here")], { tests: ['去佛牙寺'], hint: '去 + place.' }),
    mk('x-c2', '去 · Listen', 'The driver says this. It means:', opt('到了', 'dào le', "we're here"), [opt('去', 'qù', 'go'), opt('德士', 'dé shì', 'taxi')], { tests: ['到了'], hint: '到 arrive + 了 (done).', audio: '到了', optionLang: 'english' }),
  ],
  task: { kind: 'mission', mission: 'taxi', needs: ['qu'], text: 'Drive the taxi job: start the side mission at the yellow ◆ by the blue taxi', hl: '去' },
  debrief: {
    locals: [L('Passenger', '麦士威，谢谢。', 'mài shì wēi, xiè xie.', 'Maxwell, thanks.')],
    note: 'Most passengers just say the place; even the 去 gets dropped. To stop, people often say "Uncle, here can!" in Singlish, or 这里停 zhè lǐ tíng "stop here" in Mandarin.',
  },
};

// ---------------------------------------------------------------- U6 · 几号巴士 bus (side mission)
const bus: LessonDef = {
  id: 'bus',
  unit: 'U6',
  cn: '几号巴士',
  py: 'jǐ hào bā shì',
  title: 'Catching the right bus',
  cando: 'Ask which bus goes somewhere, and say and understand bus numbers.',
  ctx: ['bus', 'busstop'],
  after: ['numbers', 'taxi'],
  intro: 'Singapore buses go by number, and in Mandarin the number takes 号. Big numbers are easy once you know ten and hundred.',
  model: [
    L(YOU, '请问，去港湾坐几号巴士？', 'qǐng wèn, qù gǎng wān zuò jǐ hào bā shì?', 'Excuse me, which bus goes to HarbourFront?'),
    L('Auntie', '八十号。', 'bā shí hào.', 'Number 80.'),
    L(YOU, '八十号？谢谢！', 'bā shí hào? xiè xie!', '80? Thanks!'),
  ],
  teach: ['bashi', 'zuo-sit', 'jihao', 'gangwan', 'bus80'],
  reuse: ['qingwen', 'qu', 'n100'],
  focus: {
    title: 'Hundreds',
    body: '百 is a hundred: 九百六十一 = 9 hundred, 6 ten, 1 = 961. Singapore buses are 号 "number": 八十号. In China, bus routes are 路: 八十路. Many Singaporeans also just say bus numbers in English, even mid-Mandarin.',
    examples: [['九百六十一号', 'jiǔ bǎi liù shí yī hào', 'number 961']],
    words: ['n100', 'hao-number', 'bashizhan'],
  },
  checks: () => [
    mk('b-c1', '几号 · Listen', 'Which bus did she say?', opt('八十号', 'bā shí hào', '80'), [opt('十八号', 'shí bā hào', '18'), opt('八号', 'bā hào', '8')], { tests: ['八十号'], hint: '八十 = 8 × 10.', audio: '八十号', optionLang: 'english' }),
  ],
  task: { kind: 'mission', mission: 'bus', needs: ['nihao', 'zaijian'], text: 'Help Auntie Koh at the bus stop: start the side mission at the yellow ◆', hl: '几号' },
  debrief: {
    locals: [L('Auntie', '八十号来了，快上车！', 'bā shí hào lái le, kuài shàng chē!', 'The 80 is here, get on quick!')],
    note: '坐巴士 "take the bus" and 几号 "which number" are the bits everyone uses. Older aunties may read the number to you in Hokkien or Cantonese; the digits are close enough that you will start to recognise them.',
  },
};

// ---------------------------------------------------------------- U3 · 讲价 haggle (side mission)
const haggle: LessonDef = {
  id: 'haggle',
  unit: 'U3',
  cn: '讲价',
  py: 'jiǎng jià',
  title: 'Bargaining on Pagoda Street',
  cando: 'Say something is too expensive and ask, politely, for a better price.',
  ctx: ['souvenir', 'shop'],
  after: ['numbers'],
  intro: 'Pagoda Street souvenir stalls expect a little friendly bargaining. Never at a hawker stall or a shop with price tags. Smile; it is a game both sides enjoy.',
  model: [
    L(YOU, '这个多少钱？', 'zhè ge duō shao qián?', 'How much is this?'),
    L('Auntie', '十块。', 'shí kuài.', 'Ten dollars.'),
    L(YOU, '太贵了！便宜一点吧。', 'tài guì le! pián yi yì diǎn ba.', 'Too expensive! A bit cheaper?'),
    L('Auntie', '好啦，八块。', 'hǎo la, bā kuài.', 'Fine, eight dollars.'),
  ],
  teach: ['gui', 'pianyi', 'taiguile', 'pianyiyidian', 'ba-particle'],
  reuse: ['zhege', 'duoshaoqian'],
  focus: {
    title: '太 … 了 = "too …"',
    body: '太 + describer + 了: 太贵了 too expensive, 太热了 too hot. Soften any request with 吧 at the end: 便宜一点吧 "a bit cheaper, OK?".',
    examples: [['太贵了', 'tài guì le', 'too expensive'], ['便宜一点吧', 'pián yi yì diǎn ba', 'a bit cheaper, OK?']],
  },
  checks: () => [
    mk('h-c1', '讲价 · Check', 'Too expensive!', opt('太贵了', 'tài guì le', 'too expensive!'), [opt('便宜', 'pián yi', 'cheap'), opt('多少钱', 'duō shao qián', 'how much?')], { tests: ['太贵了'], hint: '太 + 贵 + 了.' }),
    mk('h-c2', '讲价 · Check', 'Ask for a bit cheaper:', opt('便宜一点', 'pián yi yì diǎn', 'a bit cheaper'), [opt('太贵了', 'tài guì le', 'too expensive'), opt('贵', 'guì', 'expensive')], { tests: ['便宜一点'], hint: '便宜 cheap + 一点 a bit.' }),
  ],
  task: { kind: 'mission', mission: 'haggle', needs: ['duoshaoqian'], text: 'Haggle with Auntie Siew on Pagoda Street: start the side mission at the yellow ◆', hl: '太贵了' },
  debrief: {
    locals: [L('Auntie Siew', '老朋友价，八块啦！', 'lǎo péng you jià, bā kuài la!', 'Old-friend price: eight dollars!')],
    note: '啦 la at the end is very Singaporean: friendly, a bit "come on". Bargain on souvenirs and at the market, not at a hawker stall or a shop with price tags.',
  },
};

// ---------------------------------------------------------------- U7 · 可以吗 temple
const temple: LessonDef = {
  id: 'temple',
  unit: 'U7',
  cn: '可以吗',
  py: 'kě yǐ ma',
  title: 'Visiting a temple respectfully',
  cando: 'Ask permission with 可以…吗, understand yes and no, and follow "please be quiet".',
  ctx: ['temple'],
  after: ['survival'],
  intro: 'The Buddha Tooth Relic Temple is a working temple: people come here to pray. Let us learn how to ask before you do something.',
  model: [
    L(YOU, '你好！这里可以拍照吗？', 'nǐ hǎo! zhè lǐ kě yǐ pāi zhào ma?', 'Hello! Can I take photos here?'),
    L('Volunteer', '外面可以。里面不可以。', 'wài miàn kě yǐ. lǐ miàn bù kě yǐ.', 'Outside, yes. Inside, no.'),
    L('Volunteer', '请安静，谢谢。', 'qǐng ān jìng, xiè xie.', 'Please keep quiet, thank you.'),
  ],
  teach: ['ma', 'keyi', 'bukeyi', 'paizhao', 'anjing', 'fo'],
  reuse: ['si', 'miao', 'foyasi'],
  focus: {
    title: 'Yes-no questions with 吗',
    body: 'Add 吗 to a statement to ask yes or no: 可以拍照 "can take photos" → 可以拍照吗？ "can I take photos?" Chinese has no single word for "yes": you answer with the verb, 可以 or 不可以.',
    examples: [['可以拍照吗？', 'kě yǐ pāi zhào ma?', 'May I take photos?'], ['不可以。', 'bù kě yǐ.', 'No, you may not.']],
    words: ['zheli', 'foyasi'],
  },
  checks: () => [
    mk('t-c1', '可以吗 · Check', 'Ask: may I take photos here?', opt('这里可以拍照吗？', 'zhè lǐ kě yǐ pāi zhào ma?', 'May I take photos here?'), [opt('这里不可以拍照', 'zhè lǐ bù kě yǐ pāi zhào', 'No photos here'), opt('拍照，谢谢', 'pāi zhào, xiè xie', 'Photo, thanks')], { tests: ['可以拍照吗'], hint: 'Statement + 吗 = question.' }),
    mk('t-c2', '可以吗 · Listen', 'He says this. It means:', opt('不可以', 'bù kě yǐ', 'no, you may not'), [opt('可以', 'kě yǐ', 'yes, you may'), opt('安静', 'ān jìng', 'quiet')], { tests: ['不可以'], hint: '不 = not.', audio: '不可以', optionLang: 'english' }),
  ],
  task: {
    kind: 'talk',
    who: 'Master Wu',
    place: { spot: 'npc-master-wu', caption: 'Master Wu · Buddha Tooth temple', r: 5 },
    text: 'Ask Master Wu at the Buddha Tooth temple if you may take photos',
    hl: '可以吗',
    beats: [
      say('Master Wu', '你好！欢迎来佛牙寺。', 'nǐ hǎo! huān yíng lái fó yá sì.', 'Hello! Welcome to the Buddha Tooth temple.'),
      ask(() => mk('t-t1', '可以吗 · Temple', 'Greet him and ask if you may take photos here:', opt('你好！这里可以拍照吗？', 'nǐ hǎo! zhè lǐ kě yǐ pāi zhào ma?', 'Hello! May I take photos here?'), [opt('你好！这里不可以拍照', 'nǐ hǎo! zhè lǐ bù kě yǐ pāi zhào', 'Hello! No photos here'), opt('你好！请再说一次', 'nǐ hǎo! qǐng zài shuō yí cì', 'Hello! Please say that again')], {
        tests: ['你好', '可以拍照吗'],
        hint: '你好 + 这里可以拍照吗？',
        replies: [[opt('你好！我要一杯咖啡乌', 'nǐ hǎo! wǒ yào yì bēi kā fēi wū', "Hello! I'd like a kopi-o"), L('Master Wu', '这里是庙，没有咖啡乌！', 'zhè lǐ shì miào, méi yǒu kā fēi wū!', 'This is a temple, there is no kopi-o here!')]],
      })),
      hear('Master Wu', '外面可以。里面不可以。', 'wài miàn kě yǐ. lǐ miàn bù kě yǐ.', 'Outside, yes. Inside, no.'),
      ask(() => mk('t-t2', '可以吗 · Temple', '里面 is "inside". Inside, photos are:', opt('不可以', 'bù kě yǐ', 'not allowed'), [opt('可以', 'kě yǐ', 'allowed'), opt('安静', 'ān jìng', 'quiet')], { tests: ['不可以'], hint: '里面不可以: inside, no.', optionLang: 'english' })),
      say('Master Wu', '请安静。谢谢！', 'qǐng ān jìng. xiè xie!', 'Please keep quiet. Thank you!'),
      ask(() => mk('t-t3', '可以吗 · Temple', 'Answer him:', opt('好的，谢谢', 'hǎo de, xiè xie', 'OK, thank you'), [opt('不客气', 'bú kè qi', "you're welcome"), opt('再见', 'zài jiàn', 'goodbye')], { tests: ['谢谢'], hint: '好的，谢谢 "OK, thanks".' })),
    ],
  },
  debrief: {
    locals: [L('Volunteer', '拍照可以，不要用闪光灯。', 'pāi zhào kě yǐ, bú yào yòng shǎn guāng dēng.', 'Photos are fine, but no flash.')],
    note: 'Dress modestly, speak softly, and ask before photographing people praying. 佛牙寺 is Buddhist (寺). Sri Mariamman down the road is Hindu (兴都庙), and Jamae is a mosque (回教堂): three faiths on one street.',
  },
};

// ---------------------------------------------------------------- U5 · 出口 signs and the MRT
const mrt: LessonDef = {
  id: 'mrt',
  unit: 'U5',
  cn: '出口',
  py: 'chū kǒu',
  title: 'Signs and the MRT',
  cando: 'Read 出口, 入口, 地铁站 and 下一站 on signs, and know Chinatown\'s own name, 牛车水.',
  ctx: ['mrt', 'street'],
  after: ['directions'],
  intro: "Some characters you'll read long before you can say a sentence with them. These are everywhere around a station.",
  model: [
    L(T, '出口在那里。入口在这里。', 'chū kǒu zài nà lǐ. rù kǒu zài zhè lǐ.', 'The exit is over there. The entrance is here.'),
    L(T, '下一站：牛车水。', 'xià yí zhàn: niú chē shuǐ.', 'Next station: Chinatown.'),
  ],
  // 麦士威 is the station's name (the lost-tourist mission no longer teaches it: it teaches only directions)
  teach: ['ditiezhan', 'chukou', 'rukou', 'xiayizhan', 'niucheshui', 'maishiwei'],
  reuse: ['zheli', 'nali-there'],
  focus: {
    title: 'Read the parts',
    body: '口 is a mouth: any opening. 出 out + 口 = exit; 入 in + 口 = entrance (入 is the arrowhead going in; do not confuse it with 人 person). 牛车水 "bullock-cart water" is Chinatown\'s own name: in the 1800s, water was carted in by bullocks. The Malay name, Kreta Ayer, means the same.',
    examples: [['出口', 'chū kǒu', 'exit'], ['入口', 'rù kǒu', 'entrance']],
  },
  checks: () => [
    mk('m-c1', '出口 · Read', 'This sign says:', opt('出口', 'chū kǒu', 'Exit'), [opt('入口', 'rù kǒu', 'Entrance'), opt('下一站', 'xià yí zhàn', 'Next stop')], { tests: ['出口'], hint: '出 = out.', optionLang: 'english', sign: { text: '出口', focus: '出口', bg: '#1f5f3a', fg: '#ffffff', en: 'EXIT' } }),
    mk('m-c2', '出口 · Read', 'This sign says:', opt('入口', 'rù kǒu', 'Entrance'), [opt('出口', 'chū kǒu', 'Exit'), opt('地铁站', 'dì tiě zhàn', 'MRT station')], { tests: ['入口'], hint: '入 = in.', optionLang: 'english', sign: { text: '入口', focus: '入口', bg: '#1f3f6f', fg: '#ffffff' } }),
  ],
  task: {
    kind: 'talk',
    who: T,
    place: { at: { x: -16.5, z: 5.5 }, caption: 'Maxwell MRT · 麦士威地铁站', r: 12 },
    text: 'Walk to Maxwell MRT station and read the signs there',
    hl: '出口',
    beats: [
      say(T, '你在地铁站！看看那个牌子。', 'nǐ zài dì tiě zhàn! kàn kan nà ge pái zi.', "You're at the MRT! Look at that sign."),
      ask(() => mk('m-t1', '出口 · Maxwell MRT', 'Which way out? This sign says:', opt('出口', 'chū kǒu', 'Exit'), [opt('入口', 'rù kǒu', 'Entrance'), opt('下一站', 'xià yí zhàn', 'Next stop')], { tests: ['出口'], hint: '出口: the way out.', optionLang: 'english', sign: { text: '出口 3', focus: '出口', bg: '#1f5f3a', fg: '#ffffff', en: 'EXIT 3' } })),
      say(T, '对！地铁站叫什么？', 'duì! dì tiě zhàn jiào shén me?', "Right! What's the station called?"),
      ask(() => mk('m-t2', '出口 · Maxwell MRT', 'The station is called:', opt('麦士威', 'mài shì wēi', 'Maxwell'), [opt('牛车水', 'niú chē shuǐ', 'Chinatown'), opt('佛牙寺', 'fó yá sì', 'Buddha Tooth temple')], { tests: ['麦士威'], hint: '麦士威 mài shì wēi is a sound loan of "Maxwell".', optionLang: 'english', sign: { text: '麦士威地铁站', focus: '麦士威', bg: '#5c4033', fg: '#ffffff', en: 'Maxwell' } })),
      say(T, '很好！下一站：牛车水。', 'hěn hǎo! xià yí zhàn: niú chē shuǐ.', 'Very good! Next stop: Chinatown.'),
    ],
  },
  debrief: {
    locals: [L('Commuter', '我在牛车水下车。', 'wǒ zài niú chē shuǐ xià chē.', "I'm getting off at Chinatown.")],
    note: 'Station signs in Singapore are mostly English with Chinese, Malay and Tamil. Some stations, Chinatown among them, even play safety messages in Hokkien and Cantonese for older riders.',
  },
};

// ---------------------------------------------------------------- U8 · 吃饭了吗 small talk
const smalltalk: LessonDef = {
  id: 'smalltalk',
  unit: 'U8',
  cn: '吃饭了吗',
  py: 'chī fàn le ma',
  title: 'Small talk with an auntie',
  cando: 'Greet like a local (早, 吃饭了吗), talk about the heat, and say what you like.',
  ctx: ['maxwell', 'street', 'kopi', 'start'],
  after: ['temple', 'kopi'],
  intro: "Here's a secret: Singaporeans don't ask 'how are you'. They ask if you've eaten. Let's chat like a neighbour.",
  model: [
    L('Auntie Ling', '早！吃饭了吗？', 'zǎo! chī fàn le ma?', 'Morning! Eaten yet?'),
    L(YOU, '吃了！今天很热。', 'chī le! jīn tiān hěn rè.', "I have! It's hot today."),
    L('Auntie Ling', '对啊！你喜欢新加坡吗？', 'duì a! nǐ xǐ huan xīn jiā pō ma?', 'Yeah! Do you like Singapore?'),
    L(YOU, '很喜欢！', 'hěn xǐ huan!', 'I love it!'),
  ],
  teach: ['chifanlema', 'chileo', 'hen', 'jintianhenre', 'dui', 'xihuan'],
  reuse: ['xinjiapo', 'ma'],
  focus: {
    title: '很 is the glue',
    body: 'Describing words do not take 是: 今天很热 is "today (very) hot". 很 sits where English puts "is", and is often only lightly "very". 喜欢 + thing: 我喜欢鸡饭. Questions with 吗 again: 你喜欢新加坡吗？',
    examples: [['我很好。', 'wǒ hěn hǎo.', "I'm well."], ['我喜欢鸡饭。', 'wǒ xǐ huan jī fàn.', 'I like chicken rice.']],
    words: ['re'],
  },
  checks: () => [
    mk('st-c1', '吃饭了吗 · Check', '吃饭了吗？ The polite reply:', opt('吃了', 'chī le', "I've eaten"), [O.bukeqi, O.zaijian], { tests: ['吃了'], hint: 'It is a greeting: 吃了 is the friendly answer.' }),
    mk('st-c2', '吃饭了吗 · Check', "It's hot today:", opt('今天很热', 'jīn tiān hěn rè', "it's hot today"), [opt('很喜欢', 'hěn xǐ huan', 'I like it a lot'), opt('吃了', 'chī le', "I've eaten")], { tests: ['今天很热'], hint: '今天 today + 很 + 热 hot.' }),
  ],
  task: {
    kind: 'talk',
    who: 'Auntie Ling',
    place: { spot: 'npc-auntie-ling', caption: 'Auntie Ling · Pagoda St', r: 5 },
    text: 'Chat with Auntie Ling at her tea shop on Pagoda Street',
    hl: '吃饭了吗',
    beats: [
      hear('Auntie Ling', '你好！吃饭了吗？', 'nǐ hǎo! chī fàn le ma?', 'Hello! Eaten yet?'),
      ask(() => mk('st-t1', '吃饭了吗 · Pagoda St', 'Answer her:', opt('吃了', 'chī le', "I've eaten"), [O.bukeqi, opt('今天很热', 'jīn tiān hěn rè', "it's hot today")], { tests: ['吃了'], hint: '吃了！' })),
      hear('Auntie Ling', '今天很热，是不是？', 'jīn tiān hěn rè, shì bu shì?', "It's hot today, isn't it?"),
      ask(() => mk('st-t2', '吃饭了吗 · Pagoda St', 'Agree with her:', opt('对，很热！', 'duì, hěn rè!', 'Yes, very hot!'), [O.bukeqi, opt('再见', 'zài jiàn', 'goodbye')], { tests: ['对', '很热'], hint: '对 right + 很热 very hot.' })),
      hear('Auntie Ling', '你喜欢新加坡吗？', 'nǐ xǐ huan xīn jiā pō ma?', 'Do you like Singapore?'),
      ask(() => mk('st-t3', '吃饭了吗 · Pagoda St', 'Tell her you like it a lot:', opt('很喜欢！', 'hěn xǐ huan!', 'I like it a lot!'), [opt('吃了', 'chī le', "I've eaten"), opt('再见', 'zài jiàn', 'goodbye')], { tests: ['很喜欢'], hint: '很 + 喜欢.' })),
      say('Auntie Ling', '好！下次来喝茶！', 'hǎo! xià cì lái hē chá!', 'Great! Come for tea next time!'),
    ],
  },
  debrief: {
    locals: [L('Auntie Ling', '吃了没有？', 'chī le méi yǒu?', 'Eaten or not?')],
    note: '吃饭了吗 is a greeting, not an invitation: answer 吃了 even if you have not eaten. You will also hear 吃了没有 "eaten or not?". Older Singaporeans may greet you in Hokkien or Cantonese; a smile and 你好 always works.',
  },
};

// ---------------------------------------------------------------- U9 · 对不起 the police (side mission)
const police: LessonDef = {
  id: 'police',
  unit: 'U9',
  cn: '对不起',
  py: 'duì bu qǐ',
  title: 'Talking to the police',
  cando: 'Understand 停车 and 下车, apologise properly, and stay calm.',
  ctx: ['police', 'driving'],
  after: ['taxi'],
  intro: 'The way you drive, the police will stop you eventually. Four words keep it calm, in the game and in real life.',
  model: [
    L('Police officer', '停车！下车！', 'tíng chē! xià chē!', 'Stop the car! Get out!'),
    L(YOU, '对不起！', 'duì bu qǐ!', "I'm sorry!"),
    L('Police officer', '你知道为什么吗？', 'nǐ zhī dào wèi shén me ma?', 'Do you know why?'),
    L(YOU, '不知道。对不起。', 'bù zhī dào. duì bu qǐ.', "I don't know. Sorry."),
  ],
  teach: ['jingcha', 'tingche', 'xiache', 'duibuqi', 'buzhidao'],
  reuse: ['jingche'],
  focus: {
    title: '对不起 or 不好意思?',
    body: '对不起 is a real apology, for a real mistake. 不好意思 is lighter: "excuse me, sorry", for bumping someone or squeezing past. 停 stop and 下 get off both appear on road signs and buses too.',
    words: ['buhaoyisi'],
  },
  checks: () => [
    mk('p-c1', '对不起 · Listen', 'The officer says this. You should:', opt('停车', 'tíng chē', 'stop the car'), [opt('下车', 'xià chē', 'get out of the car'), opt('不知道', 'bù zhī dào', "I don't know")], { tests: ['停车'], hint: '停 = stop.', audio: '停车', optionLang: 'english' }),
    mk('p-c2', '对不起 · Check', 'You hit their wing mirror. Apologise:', opt('对不起', 'duì bu qǐ', "I'm sorry"), [opt('不客气', 'bú kè qi', "you're welcome"), opt('不知道', 'bù zhī dào', "I don't know")], { tests: ['对不起'], hint: '对不起 for a real apology.' }),
  ],
  task: { kind: 'mission', mission: 'chase', needs: ['che', 'xiache'], text: 'Take the red sports car job: start the side mission at the yellow ◆', hl: '对不起' },
  debrief: {
    locals: [L('Traffic police', '请给我你的驾照。', 'qǐng gěi wǒ nǐ de jià zhào.', 'Your licence, please.')],
    note: 'Singapore Traffic Police will usually speak English first. If you are spoken to in Mandarin, 对不起，我华语不好 "sorry, my Mandarin is not good" is honest and polite.',
  },
};


// ---------------------------------------------------------------- U8 · 明天见 time and plans
const twoOclock = opt('现在两点', 'xiàn zài liǎng diǎn', "it's two o'clock");
const plans: LessonDef = {
  id: 'plans',
  unit: 'U8',
  cn: '明天见',
  py: 'míng tiān jiàn',
  title: 'Making plans',
  cando: 'Ask and tell the time, say today or tomorrow, morning or afternoon, and fix a time to meet.',
  ctx: ['maxwell', 'street', 'busstop'],
  after: ['smalltalk', 'numbers', 'taxi'],
  intro: 'Your friend Jas wants to meet up. Making a plan needs only three things: when, what time, and where. You already have "where".',
  model: [
    L('Jas', '我们明天去佛牙寺吧！', 'wǒ men míng tiān qù fó yá sì ba!', "Let's go to the Buddha Tooth temple tomorrow!"),
    L(YOU, '好的！几点？', 'hǎo de! jǐ diǎn?', 'Sure! What time?'),
    L('Jas', '上午十点。', 'shàng wǔ shí diǎn.', '10 a.m.'),
    L(YOU, '好，明天见！', 'hǎo, míng tiān jiàn!', 'OK, see you tomorrow!'),
  ],
  teach: ['mingtian', 'jidian', 'dian-oclock', ['shangwu', 'xiawu'], 'mingtianjian'],
  reuse: ['foyasi', 'ba-particle', 'haode'],
  focus: {
    title: 'When comes first',
    body: 'Time goes before the verb, never at the end: 我们明天去 "we tomorrow go", not 我们去明天. Bigger before smaller: 明天上午十点 "tomorrow, morning, ten o\'clock". And two o\'clock is 两点, like 两块.',
    examples: [['明天上午十点', 'míng tiān shàng wǔ shí diǎn', 'tomorrow at 10 a.m.'], ['下午两点', 'xià wǔ liǎng diǎn', '2 p.m.']],
    words: ['women', 'xianzai', 'jintian'],
  },
  checks: () => [
    mk('pl-c1', '明天见 · Listen', 'What time did she say?', opt('下午三点', 'xià wǔ sān diǎn', '3 p.m.'), [opt('下午四点', 'xià wǔ sì diǎn', '4 p.m.'), opt('上午十点', 'shàng wǔ shí diǎn', '10 a.m.')], { tests: ['下午三点'], hint: '下午 afternoon + 三点 three o\'clock.', audio: '下午三点', optionLang: 'english' }),
    mk('pl-c2', '明天见 · Check', 'Which is the right order?', opt('我们明天去', 'wǒ men míng tiān qù', "we'll go tomorrow"), [opt('我们去明天', 'wǒ men qù míng tiān', '(not said this way)')], { tests: ['我们明天去'], hint: 'Time before the verb: 我们 + 明天 + 去.' }),
  ],
  task: {
    kind: 'talk',
    who: 'Jas',
    place: { spot: 'seat-maxwell', caption: 'Jas · Maxwell tables', r: 6 },
    text: 'Meet your friend Jas at the Maxwell tables and fix a time for tomorrow',
    hl: '几点',
    beats: [
      hear('Jas', '我们明天去佛牙寺吧！', 'wǒ men míng tiān qù fó yá sì ba!', "Let's go to the Buddha Tooth temple tomorrow!"),
      ask(() => mk('pl-t1', '明天见 · Jas', 'Say yes, and ask what time:', opt('好的！几点？', 'hǎo de! jǐ diǎn?', 'Sure! What time?'), [O.bukeqi, opt('这是什么？', 'zhè shì shén me?', 'what is this?')], { tests: ['几点'], hint: '好的 + 几点？' })),
      hear('Jas', '明天上午十点，好吗？', 'míng tiān shàng wǔ shí diǎn, hǎo ma?', 'Tomorrow at 10 a.m., OK?'),
      ask(() => mk('pl-t2', '明天见 · Jas', 'When are you meeting?', opt('明天上午十点', 'míng tiān shàng wǔ shí diǎn', 'tomorrow, 10 a.m.'), [opt('今天上午十点', 'jīn tiān shàng wǔ shí diǎn', 'today, 10 a.m.'), opt('明天下午四点', 'míng tiān xià wǔ sì diǎn', 'tomorrow, 4 p.m.')], { tests: ['明天上午十点'], hint: '明天 tomorrow, 上午 morning, 十点 ten.', optionLang: 'english' })),
      hear('Jas', '好！现在几点？', 'hǎo! xiàn zài jǐ diǎn?', 'Great! What time is it now?'),
      ask(() => mk('pl-t3', '明天见 · Jas', 'Your phone says 2:00. Tell her:', twoOclock, [opt('现在二点', 'xiàn zài èr diǎn', '(not said this way)'), opt('现在十二点', 'xiàn zài shí èr diǎn', "it's twelve o'clock")], { tests: ['现在两点'], hint: 'Two o\'clock is 两点, like 两块.', replies: [[opt('现在二点', 'xiàn zài èr diǎn', '(not said this way)'), L('Jas', '两点？', 'liǎng diǎn?', 'Two?')]] })),
      say('Jas', '两点了！我要走了。', 'liǎng diǎn le! wǒ yào zǒu le.', "Two already! I've got to go."),
      ask(() => mk('pl-t4', '明天见 · Jas', 'You will see her tomorrow. Say:', opt('明天见！', 'míng tiān jiàn!', 'see you tomorrow!'), [O.bukeqi, opt('吃了！', 'chī le!', "I've eaten!")], { tests: ['明天见'], hint: '明天 + 见.' })),
    ],
  },
  debrief: {
    locals: [L('Local', '等一下见！', 'děng yí xià jiàn!', 'See you later!'), L('Local', '明天十点 can 吗？', 'míng tiān shí diǎn can ma?', 'Tomorrow at ten, can?')],
    note: 'In Singapore, 等一下 "wait a moment" also means "later": 等一下见 "see you later". Friends often mix in English: "明天十点 can 吗?" is everyday Singapore speech. Your Standard Mandarin sentence is understood everywhere, here and in Beijing or Taipei.',
  },
};

export const LESSONS: LessonDef[] = [firstSteps, greetings, survival, numbers, kopi, chickenRice, directions, taxi, bus, haggle, temple, mrt, smalltalk, plans, police];
export const LESSON_BY_ID: Record<string, LessonDef> = Object.fromEntries(LESSONS.map((l) => [l.id, l]));

/** All lexicon ids a lesson teaches (chunk cards and focus words). */
export const lessonTeachIds = (l: LessonDef) => [...l.teach.flatMap((t) => (Array.isArray(t) ? t : [t])), ...(l.focus.words ?? [])];

/** Every ask a lesson can open (checks + task beats), for the quiz-gate proof. */
export function lessonAsks(l: LessonDef): Ask[] {
  const out = [...l.checks()];
  if (l.task.kind === 'talk') for (const b of l.task.beats) if ('ask' in b) out.push(b.ask());
  return out;
}

/** Every Mandarin line in a lesson (for the validator and encounter counts). */
export function lessonLines(l: LessonDef): Line[] {
  const out = [...l.model, ...l.debrief.locals];
  if (l.task.kind === 'talk') for (const b of l.task.beats) if ('line' in b) out.push(b.line);
  for (const a of lessonAsks(l)) if (a.line) out.push(a.line);
  for (const a of lessonAsks(l)) for (const r of Object.values(a.replies ?? {})) out.push(r);
  return out;
}
