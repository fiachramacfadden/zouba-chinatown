// Listening-first content: conversations you overhear when you stop near a stall, a bus stop or a
// temple, and short segments on the car radio. No questions: this is meaning-focused input built
// almost entirely from words the course teaches, so a player who has done the lessons understands
// nearly all of it (subtitles: hanzi + pinyin + English, hanzi + pinyin, hanzi, or off).
import type { Line, Segment } from './types';
import { L } from './types';

export interface Overheard extends Segment {
  /** where it plays: a spot id, and how close you must be (standing still) */
  spot: string;
  r: number;
  /** only after this lesson (so it is comprehensible input, not noise) */
  after?: string;
}

const A = (who: string, hz: string, py: string, en: string): Line => L(who, hz, py, en);

export const OVERHEARD: Overheard[] = [
  {
    id: 'oh-kopi',
    spot: 'stall-kopi',
    r: 7,
    after: 'kopi',
    uses: ['ayi', 'kafeiwu', 'shaotian', 'dabao', 'kuai', 'xiexie'],
    lines: [A('Customer', '阿姨，咖啡乌，少甜，打包。', 'ā yí, kā fēi wū, shǎo tián, dǎ bāo.', 'Auntie, kopi-o, less sweet, takeaway.'), A('Kopi auntie', '好，一块八。', 'hǎo, yí kuài bā.', 'OK, $1.80.'), A('Customer', '谢谢阿姨。', 'xiè xie ā yí.', 'Thanks, Auntie.')],
  },
  {
    id: 'oh-tiantian',
    spot: 'stall-tiantian',
    r: 7,
    after: 'chickenrice',
    uses: ['fen', 'jifan', 'dabao', 'kuai', 'n5', 'haode'],
    lines: [A('Customer', '一份鸡饭，打包。', 'yí fèn jī fàn, dǎ bāo.', 'One chicken rice, takeaway.'), A('Tian Tian auntie', '五块。', 'wǔ kuài.', 'Five dollars.'), A('Customer', '好的。', 'hǎo de.', 'OK.')],
  },
  {
    id: 'oh-busstop',
    spot: 'npc-bus-auntie',
    r: 8,
    after: 'bus',
    uses: ['bus80', 'jihao'],
    lines: [A('Auntie', '八十号来了吗？', 'bā shí hào lái le ma?', 'Has the 80 come?'), A('Uncle', '还没有。今天很慢！', 'hái méi yǒu. jīn tiān hěn màn!', 'Not yet. Slow today!'), A('Auntie', '天气很热，巴士很慢……', 'tiān qì hěn rè, bā shì hěn màn …', 'Hot weather, slow buses…')],
  },
  {
    id: 'oh-pagoda',
    spot: 'landmark-pagoda',
    r: 14,
    after: 'haggle',
    uses: ['zhege', 'duoshaoqian', 'kuai', 'taiguile', 'pianyiyidian'],
    lines: [A('Tourist', '这个多少钱？', 'zhè ge duō shao qián?', 'How much is this?'), A('Stallholder', '十块。', 'shí kuài.', 'Ten dollars.'), A('Tourist', '太贵了！便宜一点吧。', 'tài guì le! pián yi yì diǎn ba.', 'Too expensive! A bit cheaper?'), A('Stallholder', '好啦，八块。', 'hǎo la, bā kuài.', 'Fine, eight.')],
  },
  {
    id: 'oh-temple',
    spot: 'landmark-temple',
    r: 16,
    after: 'temple',
    uses: ['anjing', 'keyi', 'paizhao', 'bukeyi'],
    lines: [A('Child', '妈妈，可以拍照吗？', 'mā ma, kě yǐ pāi zhào ma?', 'Mum, can I take a photo?'), A('Mother', '外面可以，里面不可以。请安静。', 'wài miàn kě yǐ, lǐ miàn bù kě yǐ. qǐng ān jìng.', 'Outside yes, inside no. Quiet, please.')],
  },
  {
    id: 'oh-tables',
    spot: 'seat-maxwell',
    r: 7,
    after: 'smalltalk',
    uses: ['jintianhenre', 'dui', 'yibei', 'bingde', 'chifanlema', 'chileo'],
    lines: [A('Uncle', '吃饭了吗？', 'chī fàn le ma?', 'Eaten yet?'), A('Friend', '吃了。今天很热！', 'chī le. jīn tiān hěn rè!', "Yes. It's hot today!"), A('Uncle', '对啊！喝一杯冰的吧。', 'duì a! hē yì bēi bīng de ba.', 'Yeah! Have something iced.')],
  },
  {
    id: 'oh-kopi-ice',
    spot: 'stall-kopi',
    r: 7,
    after: 'kopi',
    uses: ['ayi', 'yibei', 'kafeiwu', 'bingde', 'he', 'dabao'],
    lines: [A('Office worker', '阿姨，一杯咖啡乌，冰的。', 'ā yí, yì bēi kā fēi wū, bīng de.', 'Auntie, one kopi-o, iced.'), A('Kopi auntie', '冰的？好。在这里喝还是打包？', 'bīng de? hǎo. zài zhè lǐ hē hái shi dǎ bāo?', 'Iced? OK. Drink here or takeaway?'), A('Office worker', '在这里喝。', 'zài zhè lǐ hē.', 'Drink here.')],
  },
  {
    id: 'oh-tiantian-two',
    spot: 'stall-tiantian',
    r: 7,
    after: 'chickenrice',
    uses: ['zheshishenme', 'hainanjifan', 'haochi', 'liang2', 'fen', 'zaizhelichi', 'kuai'],
    lines: [A('Tourist', '这是什么？', 'zhè shì shén me?', 'What is this?'), A('Tian Tian auntie', '海南鸡饭，很好吃！', 'hǎi nán jī fàn, hěn hǎo chī!', 'Hainanese chicken rice, delicious!'), A('Tourist', '我要两份，在这里吃。', 'wǒ yào liǎng fèn, zài zhè lǐ chī.', "I'll have two, to eat here."), A('Tian Tian auntie', '好，十块。', 'hǎo, shí kuài.', 'OK, ten dollars.')],
  },
  {
    id: 'oh-names',
    spot: 'seat-maxwell',
    r: 8,
    after: 'greetings',
    uses: ['nihao', 'nijiaoshenmemingzi', 'wojiao', 'huanying', 'xiexie'],
    lines: [A('Uncle', '你好！你叫什么名字？', 'nǐ hǎo! nǐ jiào shén me míng zi?', "Hello! What's your name?"), A('Student', '我叫小明。', 'wǒ jiào xiǎo míng.', "I'm Xiaoming."), A('Uncle', '小明，欢迎欢迎！', 'xiǎo míng, huān yíng huān yíng!', 'Xiaoming, welcome!'), A('Student', '谢谢叔叔！', 'xiè xie shū shu!', 'Thanks, Uncle!')],
  },
  {
    id: 'oh-lost',
    spot: 'npc-lost-tourist',
    r: 9,
    after: 'directions',
    uses: ['buhaoyisi', 'tingbudong', 'manyidian', 'zhizou', 'qianmian', 'foyasi', 'xiexie'],
    lines: [A('Uncle', '佛牙寺？直走，在前面。', 'fó yá sì? zhí zǒu, zài qián mian.', 'The temple? Straight on, it is ahead.'), A('Tourist', '不好意思，听不懂。请慢一点。', 'bù hǎo yì si, tīng bu dǒng. qǐng màn yì diǎn.', "Sorry, I don't understand. Slower, please."), A('Uncle', '直……走。在……前……面。', 'zhí … zǒu. zài … qián … mian.', 'Straight… on. It is… a… head.'), A('Tourist', '谢谢！', 'xiè xie!', 'Thank you!')],
  },
  {
    id: 'oh-mrt',
    spot: 'npc-uncle-tan',
    r: 10,
    after: 'mrt',
    uses: ['qingwen', 'chukou', 'zainali', 'nali-there', 'youzhuan', 'ditiezhan'],
    lines: [A('Student', '请问，出口在哪里？', 'qǐng wèn, chū kǒu zài nǎ lǐ?', 'Excuse me, where is the exit?'), A('Uncle Tan', '出口在那里。右转。', 'chū kǒu zài nà lǐ. yòu zhuǎn.', 'The exit is over there. Turn right.'), A('Student', '地铁站很大！谢谢。', 'dì tiě zhàn hěn dà! xiè xie.', 'The station is big! Thanks.')],
  },
  {
    id: 'oh-taxi',
    spot: 'car-blue-taxi',
    r: 8,
    after: 'taxi',
    uses: ['qu', 'maishiwei', 'daole', 'deshi', 'xiexie'],
    lines: [A('Auntie', '德士！去麦士威，谢谢。', 'dé shì! qù mài shì wēi, xiè xie.', 'Taxi! To Maxwell, please.'), A('Driver', '好。', 'hǎo.', 'OK.'), A('Driver', '麦士威，到了！', 'mài shì wēi, dào le!', "Maxwell, we're here!")],
  },
  {
    id: 'oh-souvenir',
    spot: 'npc-souvenir-auntie',
    r: 7,
    after: 'haggle',
    uses: ['zhege', 'duoshaoqian', 'n4', 'taiguile', 'ba-particle', 'pianyiyidian'],
    lines: [A('Tourist', '阿姨，这个多少钱？', 'ā yí, zhè ge duō shao qián?', 'Auntie, how much is this?'), A('Auntie Siew', '四十块。', 'sì shí kuài.', 'Forty dollars.'), A('Tourist', '太贵了！便宜一点吧。', 'tài guì le! pián yi yì diǎn ba.', 'Too expensive! A bit cheaper?'), A('Auntie Siew', '好啦，三十五块。', 'hǎo la, sān shí wǔ kuài.', 'Fine, thirty-five.')],
  },
];

export const RADIO_STATION = { cn: '狮城电台', en: 'Lion City FM 97.2' };

/** Car radio: a DJ, the weather, traffic, an ad. Short, slow, mostly taught words. */
export const RADIO: (Segment & { after?: string })[] = [
  { id: 'r-time', uses: ['xianzai', 'jintianhenre', 'xiayu'], lines: [A('DJ', '欢迎收听狮城电台！现在是下午三点。', 'huān yíng shōu tīng shī chéng diàn tái! xiàn zài shì xià wǔ sān diǎn.', "Welcome to Lion City FM! It's three in the afternoon."), A('DJ', '今天很热，晚上可能下雨。', 'jīn tiān hěn rè, wǎn shang kě néng xià yǔ.', "It's hot today; it might rain tonight.")] },
  { id: 'r-traffic', after: 'directions', uses: ['manyidian'], lines: [A('DJ', '交通消息：桥南路交通很慢。', 'jiāo tōng xiāo xi: qiáo nán lù jiāo tōng hěn màn.', 'Traffic news: South Bridge Road is slow.'), A('DJ', '开车请慢一点！', 'kāi chē qǐng màn yì diǎn!', 'Please drive a bit slower!')] },
  { id: 'r-ad', after: 'chickenrice', uses: ['haochi', 'kuai', 'n5'], lines: [A('Ad', '饿了吗？来麦士威熟食中心！', 'è le ma? lái mài shì wēi shú shí zhōng xīn!', 'Hungry? Come to Maxwell Food Centre!'), A('Ad', '鸡饭五块，很好吃！', 'jī fàn wǔ kuài, hěn hǎo chī!', 'Chicken rice, five dollars, delicious!')] },
  { id: 'r-weather', uses: ['jintian', 're', 'shui', 'he'], lines: [A('DJ', '明天也很热。', 'míng tiān yě hěn rè.', 'Tomorrow will be hot too.'), A('DJ', '多喝水！', 'duō hē shuǐ!', 'Drink lots of water!')] },
  { id: 'r-kopi', after: 'smalltalk', uses: ['kafeiwu', 'shaotian', 'xihuan'], lines: [A('DJ', '我喜欢咖啡乌，少甜。你呢？', 'wǒ xǐ huan kā fēi wū, shǎo tián. nǐ ne?', 'I like kopi-o, less sweet. And you?'), A('Caller', '我喜欢咖啡乌，不要糖！', 'wǒ xǐ huan kā fēi wū, bú yào táng!', 'I like kopi-o, no sugar!')] },
  { id: 'r-bus', after: 'bus', uses: ['bashi', 'hao-number', 'gangwan'], lines: [A('DJ', '去港湾？坐八十号巴士。', 'qù gǎng wān? zuò bā shí hào bā shì.', 'Going to HarbourFront? Take the number 80 bus.')] },
  { id: 'r-learn', after: 'survival', uses: ['tingbudong', 'manyidian', 'zaishuoyici'], lines: [A('DJ', '你在学华语吗？听不懂，没关系！', 'nǐ zài xué huá yǔ ma? tīng bu dǒng, méi guān xi!', "Learning Mandarin? Don't understand? No problem!"), A('DJ', '说：请慢一点，再说一次！', 'shuō: qǐng màn yì diǎn, zài shuō yí cì!', 'Say: slower please, say it again!')] },
  { id: 'r-food', after: 'chickenrice', uses: ['hainanjifan', 'fen', 'n5', 'zaizhelichi', 'dabao'], lines: [A('Ad', '海南鸡饭，一份五块！', 'hǎi nán jī fàn, yí fèn wǔ kuài!', 'Hainanese chicken rice, five dollars a plate!'), A('Ad', '在这里吃，打包，都可以！', 'zài zhè lǐ chī, dǎ bāo, dōu kě yǐ!', 'Eat in or takeaway, either way!')] },
  { id: 'r-mrt', after: 'mrt', uses: ['xiayizhan', 'niucheshui', 'chukou', 'ditiezhan'], lines: [A('Ad', '坐地铁？下一站，牛车水！', 'zuò dì tiě? xià yí zhàn, niú chē shuǐ!', 'On the MRT? Next stop, Chinatown!'), A('Ad', '出口A，去宝塔街。', 'chū kǒu A, qù bǎo tǎ jiē.', 'Exit A for Pagoda Street.')] },
  { id: 'r-police', after: 'police', uses: ['jingcha', 'manyidian', 'tingche'], lines: [A('DJ', '交通消息：桥南路有警察。', 'jiāo tōng xiāo xi: qiáo nán lù yǒu jǐng chá.', 'Traffic news: police on South Bridge Road.'), A('DJ', '开车请慢一点，这里不可以停车！', 'kāi chē qǐng màn yì diǎn, zhè lǐ bù kě yǐ tíng chē!', 'Drive slower, and no stopping here!')] },
  { id: 'r-plans', after: 'plans', uses: ['xianzai', 'jidian', 'xiawu', 'mingtian', 'shangwu', 'dian-oclock'], lines: [A('DJ', '现在几点？下午四点。', 'xiàn zài jǐ diǎn? xià wǔ sì diǎn.', "What time is it? Four in the afternoon."), A('DJ', '明天上午，我们见！', 'míng tiān shàng wǔ, wǒ men jiàn!', 'See you tomorrow morning!')] },
  { id: 'r-temple', after: 'temple', uses: ['foyasi', 'anjing', 'paizhao', 'keyi'], lines: [A('DJ', '这个周末去佛牙寺？', 'zhè ge zhōu mò qù fó yá sì?', 'Going to the Buddha Tooth temple this weekend?'), A('DJ', '外面可以拍照，里面请安静。', 'wài miàn kě yǐ pāi zhào, lǐ miàn qǐng ān jìng.', 'Photos are fine outside; inside, please be quiet.')] },
];
