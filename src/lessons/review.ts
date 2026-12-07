// Context review moments: spaced retrieval that happens where the words live. When a word you were
// taught is due for review (src/learn/phrasebook.ts boxes) and you are standing still where it
// belongs, someone there says something that needs it: the kopi auntie asks "here or takeaway?",
// a stranger asks you the way to the temple you have learned to find. One quick answer, no stakes.
// Rare by design (at most one every few minutes, only for due words, never while driving), and
// every ask is gated like every other question (scripts/test-quiz-gate.ts).
import type { Ask, Line } from './types';
import { L, opt } from './types';
import { mk } from './content';

export interface ReviewMoment {
  id: string;
  /** where it happens: a spot id and how close you must stand */
  spot: string;
  r: number;
  /** offered only once these lessons are done */
  after: string[];
  /** lexicon ids it reviews: it fires only when one of these is due */
  reviews: string[];
  /** who speaks first (shown with the ask) */
  lines: Line[];
  asks: () => Ask[];
}

const kopiO = opt('咖啡乌，少甜', 'kā fēi wū, shǎo tián', 'kopi-o, less sweet');

export const REVIEW_MOMENTS: ReviewMoment[] = [
  {
    id: 'rv-kopi-order',
    spot: 'stall-kopi',
    r: 7,
    after: ['kopi'],
    reviews: ['kafeiwu', 'shaotian', 'yibei'],
    lines: [L('Kopi auntie', '要什么？', 'yào shén me?', 'What would you like?', false)],
    asks: () => [
      mk('rv-kopi-1', '复习 · Kopi stall', 'The auntie remembers you. Order a kopi-o, less sweet:', kopiO, [opt('咖啡乌，不要糖', 'kā fēi wū, bú yào táng', 'kopi-o, no sugar'), opt('打包', 'dǎ bāo', 'takeaway')], { tests: ['咖啡乌', '少甜'], hint: '咖啡乌 kopi-o + 少甜 less sweet.', line: L('Kopi auntie', '要什么？', 'yào shén me?', 'What would you like?', false), replies: [[kopiO, L('Kopi auntie', '好，咖啡乌少甜！', 'hǎo, kā fēi wū shǎo tián!', 'OK, kopi-o less sweet!')]] }),
    ],
  },
  {
    id: 'rv-kopi-dabao',
    spot: 'stall-kopi',
    r: 7,
    after: ['kopi'],
    reviews: ['dabao', 'he'],
    lines: [L('Kopi auntie', '在这里喝还是打包？', 'zài zhè lǐ hē hái shi dǎ bāo?', 'Drink here or takeaway?', false)],
    asks: () => [
      mk('rv-kopi-2', '复习 · Kopi stall', 'She asks: here or takeaway? (either is fine)', opt('打包', 'dǎ bāo', 'takeaway'), [opt('一杯', 'yì bēi', 'one cup')], { tests: ['打包'], hint: '打包 takeaway, 在这里喝 drink here.', alsoRight: [opt('在这里喝', 'zài zhè lǐ hē', 'drink here')], line: L('Kopi auntie', '在这里喝还是打包？', 'zài zhè lǐ hē hái shi dǎ bāo?', 'Drink here or takeaway?', false) }),
    ],
  },
  {
    id: 'rv-chickenrice',
    spot: 'stall-tiantian',
    r: 7,
    after: ['chickenrice'],
    reviews: ['fen', 'jifan', 'zaizhelichi'],
    lines: [L('Tian Tian auntie', '下一位！', 'xià yí wèi!', 'Next!', false)],
    asks: () => [
      mk('rv-cr-1', '复习 · Tian Tian', "It's your turn in the queue. Order a plate to eat here:", opt('一份鸡饭，在这里吃', 'yí fèn jī fàn, zài zhè lǐ chī', 'one chicken rice, eat here'), [opt('一杯鸡饭，在这里吃', 'yì bēi jī fàn, zài zhè lǐ chī', 'one CUP of chicken rice, eat here'), opt('一份鸡饭，打包', 'yí fèn jī fàn, dǎ bāo', 'one chicken rice, takeaway')], { tests: ['一份鸡饭', '在这里吃'], hint: 'Plates take 份; eat here is 在这里吃.' }),
    ],
  },
  {
    id: 'rv-bakkwa-price',
    spot: 'npc-bakkwa',
    r: 6,
    after: ['numbers'],
    reviews: ['n3', 'n5', 'kuai', 'duoshaoqian'],
    lines: [L('Uncle Lim', '这个三十五块。', 'zhè ge sān shí wǔ kuài.', 'This one is thirty-five dollars.', false)],
    asks: () => [
      mk('rv-bk-1', '复习 · Bak kwa', 'Uncle Lim calls out a price. How much?', opt('三十五块', 'sān shí wǔ kuài', '$35'), [opt('五十三块', 'wǔ shí sān kuài', '$53'), opt('十五块', 'shí wǔ kuài', '$15')], { tests: ['三十五块'], hint: '三十五 = 3 × 10 + 5.', audio: '这个三十五块', optionLang: 'english' }),
    ],
  },
  {
    id: 'rv-haggle',
    spot: 'npc-souvenir-auntie',
    r: 6,
    after: ['haggle'],
    reviews: ['taiguile', 'pianyiyidian'],
    lines: [L('Auntie Siew', '这个二十块。', 'zhè ge èr shí kuài.', 'This one is twenty dollars.', false)],
    asks: () => [
      mk('rv-hg-1', '复习 · Pagoda St', 'Twenty dollars for a magnet? Bargain, politely:', opt('太贵了！便宜一点吧。', 'tài guì le! pián yi yì diǎn ba.', 'Too expensive! A bit cheaper?'), [opt('多少钱？', 'duō shao qián?', 'how much?'), opt('谢谢！', 'xiè xie!', 'thank you!')], { tests: ['太贵了', '便宜一点'], hint: '太贵了 + 便宜一点吧.', replies: [[opt('多少钱？', 'duō shao qián?', 'how much?'), L('Auntie Siew', '我说了，二十块！', 'wǒ shuō le, èr shí kuài!', 'I just said: twenty!')]] }),
    ],
  },
  {
    id: 'rv-directions',
    spot: 'npc-lost-tourist',
    r: 8,
    after: ['directions'],
    reviews: ['zainali', 'qianmian', 'zhizou'],
    lines: [L('Tourist', '请问，佛牙寺在哪里？', 'qǐng wèn, fó yá sì zài nǎ lǐ?', 'Excuse me, where is the Buddha Tooth temple?', false)],
    asks: () => [
      mk('rv-dir-1', '复习 · Smith St', 'Someone asks you the way. The temple is straight ahead:', opt('直走，在前面。', 'zhí zǒu, zài qián mian.', 'Straight on, it is ahead.'), [opt('左转，在前面。', 'zuǒ zhuǎn, zài qián mian.', 'Turn left, it is ahead.'), opt('不客气。', 'bú kè qi.', "You're welcome.")], { tests: ['直走', '在前面'], hint: '直走 straight on + 在前面 it is ahead.', line: L('Tourist', '请问，佛牙寺在哪里？', 'qǐng wèn, fó yá sì zài nǎ lǐ?', 'Excuse me, where is the Buddha Tooth temple?', false) }),
    ],
  },
  {
    id: 'rv-bus',
    spot: 'npc-bus-auntie',
    r: 7,
    after: ['bus'],
    reviews: ['jihao', 'bus80', 'gangwan'],
    lines: [L('Auntie Koh', '去港湾，坐几号？', 'qù gǎng wān, zuò jǐ hào?', 'To HarbourFront: which number?', false)],
    asks: () => [
      mk('rv-bus-1', '复习 · Bus stop', 'Auntie Koh has forgotten. Which bus goes to 港湾?', opt('八十号', 'bā shí hào', 'number 80'), [opt('十八号', 'shí bā hào', 'number 18'), opt('八号', 'bā hào', 'number 8')], { tests: ['八十号'], hint: '八十号: the 80.', line: L('Auntie Koh', '去港湾，坐几号？', 'qù gǎng wān, zuò jǐ hào?', 'To HarbourFront: which number?', false) }),
    ],
  },
  {
    id: 'rv-temple',
    spot: 'landmark-temple',
    r: 14,
    after: ['temple'],
    reviews: ['bukeyi', 'paizhao', 'keyi'],
    lines: [L('Volunteer', '里面不可以拍照。', 'lǐ miàn bù kě yǐ pāi zhào.', 'No photos inside.', false)],
    asks: () => [
      mk('rv-tp-1', '复习 · Temple', 'A volunteer says this as you go in. It means:', opt('不可以拍照', 'bù kě yǐ pāi zhào', 'no photos (inside)'), [opt('可以拍照', 'kě yǐ pāi zhào', 'photos are fine'), opt('请安静', 'qǐng ān jìng', 'please be quiet')], { tests: ['不可以', '拍照'], hint: '不可以 = may not. 拍照 = take photos.', audio: '里面不可以拍照', optionLang: 'english' }),
    ],
  },
  {
    id: 'rv-smalltalk',
    spot: 'seat-maxwell',
    r: 8,
    after: ['smalltalk'],
    reviews: ['chifanlema', 'chileo', 'jintianhenre'],
    lines: [L('Uncle at the next table', '吃饭了吗？', 'chī fàn le ma?', 'Eaten yet?', false)],
    asks: () => [
      mk('rv-st-1', '复习 · Maxwell tables', 'The uncle at the next table greets you:', opt('吃了！', 'chī le!', "I've eaten!"), [opt('不客气！', 'bú kè qi!', "You're welcome!"), opt('再见！', 'zài jiàn!', 'Goodbye!')], { tests: ['吃了'], hint: 'It is a greeting: 吃了！', line: L('Uncle at the next table', '吃饭了吗？', 'chī fàn le ma?', 'Eaten yet?', false), replies: [[opt('吃了！', 'chī le!', "I've eaten!"), L('Uncle at the next table', '好！今天很热啊。', 'hǎo! jīn tiān hěn rè a.', 'Good! Hot today, eh.')]] }),
    ],
  },
  {
    id: 'rv-tour-maxwell',
    spot: 'npc-teacher-ng',
    r: 9,
    after: ['tour'],
    reviews: ['basha', 'shushizhongxin', 'tanwei'],
    lines: [L('黄老师', '还记得吗？这里以前是……', 'hái jì de ma? zhè lǐ yǐ qián shì …', 'Remember? This place used to be a…', false)],
    asks: () => [
      mk('rv-tm-1', '复习 · Maxwell', '黄老师 waves you over. Maxwell used to be a:', opt('巴刹', 'bā shā', 'market'), [opt('摊位', 'tān wèi', 'stall'), opt('回教堂', 'huí jiào táng', 'mosque')], { tests: ['巴刹'], hint: '巴刹 bāshā, from Malay pasar: a market.', optionLang: 'english' }),
    ],
  },
  {
    id: 'rv-tour-pagoda',
    spot: 'landmark-pagoda',
    r: 14,
    after: ['tour'],
    reviews: ['dianwu', 'wujiaoji', 'jie'],
    lines: [L('Shopkeeper', '下雨了！', 'xià yǔ le!', "It's raining!", false)],
    asks: () => [
      mk('rv-tp-2', '复习 · Pagoda St', 'It starts to pour. Where do you walk?', opt('五脚基', 'wǔ jiǎo jī', 'the five-foot way'), [opt('店屋', 'diàn wū', 'a shophouse'), opt('街', 'jiē', 'the street')], { tests: ['五脚基'], hint: 'The covered walkway in front of the shophouses: 五脚基.', optionLang: 'both' }),
    ],
  },
  {
    id: 'rv-mrt',
    spot: 'npc-uncle-tan',
    r: 10,
    after: ['mrt'],
    reviews: ['chukou', 'rukou'],
    lines: [L('Uncle Tan', '出口在那里。', 'chū kǒu zài nà lǐ.', 'The exit is over there.', false)],
    asks: () => [
      mk('rv-mrt-1', '复习 · MRT', 'Which sign is the way OUT?', opt('出口', 'chū kǒu', 'Exit'), [opt('入口', 'rù kǒu', 'Entrance'), opt('下一站', 'xià yí zhàn', 'Next stop')], { tests: ['出口'], hint: '出 out, 入 in.', optionLang: 'hanzi' }),
    ],
  },
];
