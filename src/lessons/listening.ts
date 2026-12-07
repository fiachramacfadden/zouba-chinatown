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
    after: 'numbers',
    uses: ['fen', 'jifan', 'dabao', 'kuai', 'n5', 'haode'],
    lines: [A('Customer', '一份鸡饭，打包。', 'yí fèn jī fàn, dǎ bāo.', 'One chicken rice, takeaway.'), A('Tian Tian auntie', '五块。', 'wǔ kuài.', 'Five dollars.'), A('Customer', '好的。', 'hǎo de.', 'OK.')],
  },
  {
    id: 'oh-busstop',
    spot: 'npc-bus-auntie',
    r: 8,
    after: 'numbers',
    uses: ['bus80', 'meiyou', 'man', 'hen'],
    lines: [A('Auntie', '八十号来了吗？', 'bā shí hào lái le ma?', 'Has the 80 come?'), A('Uncle', '还没有。今天很慢！', 'hái méi yǒu. jīn tiān hěn màn!', 'Not yet. Slow today!'), A('Auntie', '天气很热，巴士很慢……', 'tiān qì hěn rè, bā shì hěn màn …', 'Hot weather, slow buses…')],
  },
  {
    id: 'oh-pagoda',
    spot: 'landmark-pagoda',
    r: 14,
    after: 'numbers',
    uses: ['zhege', 'duoshaoqian', 'kuai', 'taiguile', 'pianyiyidian'],
    lines: [A('Tourist', '这个多少钱？', 'zhè ge duō shao qián?', 'How much is this?'), A('Stallholder', '十块。', 'shí kuài.', 'Ten dollars.'), A('Tourist', '太贵了！便宜一点吧。', 'tài guì le! pián yi yì diǎn ba.', 'Too expensive! A bit cheaper?'), A('Stallholder', '好啦，八块。', 'hǎo la, bā kuài.', 'Fine, eight.')],
  },
  {
    id: 'oh-temple',
    spot: 'landmark-temple',
    r: 16,
    after: 'temple',
    uses: ['anjing', 'miao', 'keyi', 'paizhao', 'bukeyi'],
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
];

export const RADIO_STATION = { cn: '狮城电台', en: 'Lion City FM 97.2' };

/** Car radio: a DJ, the weather, traffic, an ad. Short, slow, mostly taught words. */
export const RADIO: (Segment & { after?: string })[] = [
  { id: 'r-time', uses: ['xianzai', 'jintianhenre', 'xiayu'], lines: [A('DJ', '欢迎收听狮城电台！现在是下午三点。', 'huān yíng shōu tīng shī chéng diàn tái! xiàn zài shì xià wǔ sān diǎn.', "Welcome to Lion City FM! It's three in the afternoon."), A('DJ', '今天很热，晚上可能下雨。', 'jīn tiān hěn rè, wǎn shang kě néng xià yǔ.', "It's hot today; it might rain tonight.")] },
  { id: 'r-traffic', after: 'directions', uses: ['jiaotong', 'man', 'kaiche', 'manyidian'], lines: [A('DJ', '交通消息：桥南路交通很慢。', 'jiāo tōng xiāo xi: qiáo nán lù jiāo tōng hěn màn.', 'Traffic news: South Bridge Road is slow.'), A('DJ', '开车请慢一点！', 'kāi chē qǐng màn yì diǎn!', 'Please drive a bit slower!')] },
  { id: 'r-ad', after: 'numbers', uses: ['shushizhongxin', 'haochi', 'kuai', 'n5'], lines: [A('Ad', '饿了吗？来麦士威熟食中心！', 'è le ma? lái mài shì wēi shú shí zhōng xīn!', 'Hungry? Come to Maxwell Food Centre!'), A('Ad', '鸡饭五块，很好吃！', 'jī fàn wǔ kuài, hěn hǎo chī!', 'Chicken rice, five dollars, delicious!')] },
  { id: 'r-weather', uses: ['jintian', 're', 'shui', 'he'], lines: [A('DJ', '明天也很热。', 'míng tiān yě hěn rè.', 'Tomorrow will be hot too.'), A('DJ', '多喝水！', 'duō hē shuǐ!', 'Drink lots of water!')] },
  { id: 'r-kopi', after: 'kopi', uses: ['kafeiwu', 'shaotian', 'xihuan'], lines: [A('DJ', '我喜欢咖啡乌，少甜。你呢？', 'wǒ xǐ huan kā fēi wū, shǎo tián. nǐ ne?', 'I like kopi-o, less sweet. And you?'), A('Caller', '我喜欢咖啡乌，不要糖！', 'wǒ xǐ huan kā fēi wū, bú yào táng!', 'I like kopi-o, no sugar!')] },
  { id: 'r-bus', after: 'bus', uses: ['bashi', 'hao-number', 'gangwan'], lines: [A('DJ', '去港湾？坐八十号巴士。', 'qù gǎng wān? zuò bā shí hào bā shì.', 'Going to HarbourFront? Take the number 80 bus.')] },
];
