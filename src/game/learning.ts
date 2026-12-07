// Contextual street challenges: reading shop signs, overhearing locals, tone duels, haggling,
// reading a hawker menu and taxi directions. Each one teaches first (no penalty) and tests later.
import type { QuizDef, QuizOption } from './progression';
import { SHOPS } from './shopfrontArt';

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

function quiz(id: string, title: string, prompt: string, correct: QuizOption, wrong: QuizOption[], extra: Partial<QuizDef> = {}): QuizDef {
  const options = shuffle([correct, ...wrong.slice(0, 3)]);
  return { id, title, prompt, options, correctIndex: options.indexOf(correct), ...extra };
}

// ---------------------------------------------------------------- shop signs

export interface SignWord {
  focus: string;
  pinyin: string;
  english: string;
  note: string;
}

/** The character worth reading on each shop sign (by shop kind in shopfrontArt). */
export const SIGN_WORDS: Record<string, SignWord> = {
  'medical hall': { focus: '药', pinyin: 'yào', english: 'medicine', note: 'Medical halls sell ginseng, herbs and dried roots.' },
  kopitiam: { focus: '咖啡', pinyin: 'kāfēi', english: 'coffee', note: 'Order "kopi" here: Singapore coffee with condensed milk.' },
  'money changer': { focus: '星', pinyin: 'xīng', english: 'star', note: '幸运星 = lucky star. Shops love lucky names.' },
  souvenir: { focus: '纪念品', pinyin: 'jìniànpǐn', english: 'souvenirs', note: 'Magnets, fans and T-shirts. Haggle here!' },
  'dim sum': { focus: '龙', pinyin: 'lóng', english: 'dragon', note: '金龙 = golden dragon, a lucky restaurant name.' },
  bakery: { focus: '饼', pinyin: 'bǐng', english: 'pastry / biscuit', note: '饼家 = pastry shop. Try the egg tarts.' },
  'bak kwa': { focus: '肉', pinyin: 'ròu', english: 'meat', note: '肉干 ròugān = bak kwa, sweet BBQ dried meat.' },
  'tea merchant': { focus: '茶', pinyin: 'chá', english: 'tea', note: '茶庄 = tea house. Smell before you buy.' },
  hardware: { focus: '福', pinyin: 'fú', english: 'good luck', note: '福 is often hung upside down: "luck has arrived".' },
  joss: { focus: '香', pinyin: 'xiāng', english: 'incense / fragrant', note: 'Joss sticks and paper offerings for the temple.' },
  'to let': { focus: '出租', pinyin: 'chūzū', english: 'for rent', note: 'You will see 出租 on empty shops and on taxis too.' },
  clinic: { focus: '牛车水', pinyin: 'Niúchēshuǐ', english: 'Chinatown', note: 'Literally "bullock-cart water": carts once carried water here.' },
  watches: { focus: '表', pinyin: 'biǎo', english: 'watch', note: '钟表 = clocks and watches.' },
  optical: { focus: '眼', pinyin: 'yǎn', english: 'eye', note: '眼镜 yǎnjìng = glasses.' },
  provision: { focus: '杂货', pinyin: 'záhuò', english: 'groceries', note: 'Provision shops sell rice, dried goods, everything.' },
  reflexology: { focus: '足', pinyin: 'zú', english: 'foot', note: '足底按摩 = foot massage.' },
  dumplings: { focus: '包', pinyin: 'bāo', english: 'bun / dumpling', note: '小笼包 = soup dumplings.' },
  'clan association': { focus: '林', pinyin: 'lín', english: 'forest (the Lim family)', note: '林 is two trees: 木 + 木. Clan halls help families of one surname.' },
  goldsmith: { focus: '金', pinyin: 'jīn', english: 'gold', note: 'Goldsmiths sell gold jewellery for weddings.' },
  'chicken rice': { focus: '鸡', pinyin: 'jī', english: 'chicken', note: '海南鸡饭 = Hainanese chicken rice.' },
};

/** Common characters on real Chinatown signboards, for signs whose kind has no word above. */
export const SIGN_CHARS: SignWord[] = [
  { focus: '药', pinyin: 'yào', english: 'medicine', note: 'Medical halls sell herbs, ginseng and dried roots.' },
  { focus: '茶', pinyin: 'chá', english: 'tea', note: 'Tea houses let you smell the leaves before you buy.' },
  { focus: '咖啡', pinyin: 'kāfēi', english: 'coffee', note: 'Kopi is Singapore coffee with condensed milk.' },
  { focus: '面', pinyin: 'miàn', english: 'noodles', note: 'Noodles: 面 also means "face".' },
  { focus: '饭', pinyin: 'fàn', english: 'rice / meal', note: '吃饭 = to eat (literally "eat rice").' },
  { focus: '鸡', pinyin: 'jī', english: 'chicken', note: '鸡饭 = chicken rice.' },
  { focus: '肉', pinyin: 'ròu', english: 'meat', note: '肉干 = bak kwa, sweet dried meat.' },
  { focus: '鱼', pinyin: 'yú', english: 'fish', note: '鱼 sounds like 余 "surplus", a lucky word.' },
  { focus: '酒', pinyin: 'jiǔ', english: 'alcohol / wine', note: '酒吧 = bar, 酒店 = hotel.' },
  { focus: '饼', pinyin: 'bǐng', english: 'pastry / biscuit', note: '饼家 = pastry shop.' },
  { focus: '包', pinyin: 'bāo', english: 'bun / dumpling', note: '小笼包 = soup dumplings.' },
  { focus: '汤', pinyin: 'tāng', english: 'soup', note: 'Soup is a big part of Cantonese meals.' },
  { focus: '粥', pinyin: 'zhōu', english: 'porridge', note: 'Congee, eaten for breakfast or when ill.' },
  { focus: '菜', pinyin: 'cài', english: 'dish / vegetable', note: '点菜 = to order food.' },
  { focus: '馆', pinyin: 'guǎn', english: 'hall / restaurant', note: '饭馆 = restaurant, 会馆 = clan hall.' },
  { focus: '店', pinyin: 'diàn', english: 'shop', note: '商店 = shop, 酒店 = hotel.' },
  { focus: '堂', pinyin: 'táng', english: 'hall', note: 'Medical halls are often called ...堂.' },
  { focus: '楼', pinyin: 'lóu', english: 'building / restaurant', note: 'Big Cantonese restaurants are ...楼.' },
  { focus: '金', pinyin: 'jīn', english: 'gold', note: 'Gold: a lucky word in shop names.' },
  { focus: '福', pinyin: 'fú', english: 'good fortune', note: '福 is hung upside down: "luck has arrived".' },
  { focus: '龙', pinyin: 'lóng', english: 'dragon', note: 'Dragons are lucky in Chinese culture.' },
  { focus: '香', pinyin: 'xiāng', english: 'fragrant', note: '香港 = Hong Kong, "fragrant harbour".' },
  { focus: '记', pinyin: 'jì', english: 'mark (shop name)', note: '...记 "kee" ends many old family shop names.' },
  { focus: '家', pinyin: 'jiā', english: 'home / family', note: '家 = home; also ends shop names.' },
  { focus: '新', pinyin: 'xīn', english: 'new', note: '新加坡 = Singapore.' },
  { focus: '老', pinyin: 'lǎo', english: 'old', note: '老字号 = an old, trusted brand.' },
  { focus: '中', pinyin: 'zhōng', english: 'middle / China', note: '中国 = China, "the middle kingdom".' },
  { focus: '华', pinyin: 'huá', english: 'Chinese / splendid', note: '华人 = ethnic Chinese.' },
  { focus: '大', pinyin: 'dà', english: 'big', note: 'One of the first characters to learn.' },
  { focus: '小', pinyin: 'xiǎo', english: 'small', note: '小吃 = snacks.' },
  { focus: '天', pinyin: 'tiān', english: 'sky / day', note: '今天 = today.' },
  { focus: '人', pinyin: 'rén', english: 'person', note: 'A person walking: two legs.' },
  { focus: '海', pinyin: 'hǎi', english: 'sea', note: '海南 = Hainan, home of chicken rice.' },
  { focus: '山', pinyin: 'shān', english: 'mountain', note: 'Three peaks: a picture character.' },
  { focus: '水', pinyin: 'shuǐ', english: 'water', note: '牛车水 = Chinatown ("bullock-cart water").' },
  { focus: '东', pinyin: 'dōng', english: 'east', note: '东西 (east-west) = "thing".' },
  { focus: '南', pinyin: 'nán', english: 'south', note: '南洋 = Nanyang, old name for Southeast Asia.' },
  { focus: '一', pinyin: 'yī', english: 'one', note: 'The simplest character there is.' },
  { focus: '牛', pinyin: 'niú', english: 'cow / beef', note: '牛肉面 = beef noodles.' },
  { focus: '猪', pinyin: 'zhū', english: 'pig / pork', note: '猪 is also a zodiac animal.' },
  { focus: '烧', pinyin: 'shāo', english: 'roast', note: '烧腊 = Cantonese roast meats.' },
  { focus: '鲜', pinyin: 'xiān', english: 'fresh', note: '海鲜 = seafood.' },
  { focus: '味', pinyin: 'wèi', english: 'flavour', note: '好味 = tasty.' },
  { focus: '食', pinyin: 'shí', english: 'food / eat', note: '美食 = good food.' },
  { focus: '出租', pinyin: 'chūzū', english: 'for rent', note: 'You will see 出租 on empty shops and on taxis too.' },
];

/** The word to read on a sign: its kind's word if the real sign shows it, else a common sign character it contains. */
export function signFor(shopIndex: number) {
  const s = SHOPS[shopIndex];
  if (!s || !s.cn) return null;
  const k = SIGN_WORDS[s.kind];
  if (k && s.cn.includes(k.focus)) return { shop: s, word: k };
  const w = SIGN_CHARS.find((c) => c.note && s.cn!.includes(c.focus));
  if (!w) return null;
  return { shop: s, word: w };
}

export function signQuiz(shopIndex: number): QuizDef | null {
  const f = signFor(shopIndex);
  if (!f) return null;
  const { shop, word } = f;
  const pool = [...Object.values(SIGN_WORDS), ...SIGN_CHARS.filter((c) => c.note)];
  const others = shuffle(pool.filter((w, i) => w.focus !== word.focus && pool.findIndex((p) => p.focus === w.focus) === i)).slice(0, 3);
  const opt = (w: SignWord): QuizOption => ({ hanzi: w.focus, pinyin: w.pinyin, english: w.english });
  return quiz('sign', '看 · Read the sign', `What does ${word.focus} on this sign mean?`, opt(word), others.map(opt), {
    optionLang: 'english',
    sign: { text: shop.cn!, focus: word.focus, bg: shop.bg, fg: shop.fg, en: shop.en },
    stakes: 'Wrong: the shopkeeper laughs · -$5 · -面子',
    timeLimit: 15,
  });
}

// ---------------------------------------------------------------- overheard conversations

export interface Overheard {
  cn: string;
  pinyin: string;
  english: string;
}

export const OVERHEARD: Overheard[] = [
  { cn: '你吃饭了吗？', pinyin: 'nǐ chīfàn le ma?', english: 'Have you eaten? (how Singaporeans say hi)' },
  { cn: '今天好热啊！', pinyin: 'jīntiān hǎo rè a!', english: 'It is so hot today!' },
  { cn: '下雨了，快走！', pinyin: 'xiàyǔ le, kuài zǒu!', english: 'It is raining, hurry!' },
  { cn: '这个很便宜！', pinyin: 'zhège hěn piányi!', english: 'This one is really cheap!' },
  { cn: '我的车坏了。', pinyin: 'wǒ de chē huài le.', english: 'My car broke down.' },
  { cn: '我们去喝咖啡吧！', pinyin: 'wǒmen qù hē kāfēi ba!', english: "Let's go and drink coffee!" },
  { cn: '你看，那个人在跑！', pinyin: 'nǐ kàn, nàge rén zài pǎo!', english: 'Look, that person is running!' },
];

export function listenQuiz(line: Overheard): QuizDef {
  const others = shuffle(OVERHEARD.filter((o) => o !== line)).slice(0, 3);
  const opt = (o: Overheard): QuizOption => ({ hanzi: o.cn, pinyin: o.pinyin, english: o.english });
  return quiz('listen', '听 · Eavesdrop', 'Listen… what are they talking about?', opt(line), others.map(opt), {
    audio: line.cn,
    optionLang: 'english',
    stakes: 'Wrong: they catch you snooping · -$5 · -面子',
    timeLimit: 20,
  });
}

// ---------------------------------------------------------------- tone duels

export interface TonePair {
  a: QuizOption;
  b: QuizOption;
}

export const TONE_PAIRS: TonePair[] = [
  { a: { hanzi: '妈', pinyin: 'mā', english: 'mum (flat, high)' }, b: { hanzi: '骂', pinyin: 'mà', english: 'scold (sharp fall)' } },
  { a: { hanzi: '买', pinyin: 'mǎi', english: 'buy (dip)' }, b: { hanzi: '卖', pinyin: 'mài', english: 'sell (fall)' } },
  { a: { hanzi: '汤', pinyin: 'tāng', english: 'soup (flat)' }, b: { hanzi: '糖', pinyin: 'táng', english: 'sugar (rising)' } },
  { a: { hanzi: '四', pinyin: 'sì', english: 'four (fall)' }, b: { hanzi: '十', pinyin: 'shí', english: 'ten (rising)' } },
];

export function toneQuiz(pair: TonePair, practice: boolean): QuizDef & { said: QuizOption } {
  const said = Math.random() < 0.5 ? pair.a : pair.b;
  const other = said === pair.a ? pair.b : pair.a;
  const options = shuffle([said, other]);
  return {
    id: 'tone',
    title: practice ? '声调 · Tone duel (practice round)' : '声调 · Tone duel!',
    prompt: practice ? `Same sound, different tone! ${pair.a.hanzi} ${pair.a.pinyin} = ${pair.a.english}, ${pair.b.hanzi} ${pair.b.pinyin} = ${pair.b.english}. Which did the kid say?` : 'The kid says a word. Which one was it?',
    options,
    correctIndex: options.indexOf(said),
    tests: [pair.a.hanzi, pair.b.hanzi],
    audio: said.hanzi,
    optionLang: 'both',
    stakes: practice ? 'Practice round: no penalty' : 'Lose: the kid calls the whole family to laugh · -$5',
    timeLimit: practice ? undefined : 12,
    said,
  };
}

// ---------------------------------------------------------------- haggling (souvenir shop)

const NUM: Record<number, [string, string]> = {
  5: ['五', 'wǔ'], 8: ['八', 'bā'], 10: ['十', 'shí'], 12: ['十二', 'shí\'èr'], 15: ['十五', 'shíwǔ'], 18: ['十八', 'shíbā'],
  20: ['二十', 'èrshí'], 25: ['二十五', 'èrshíwǔ'], 30: ['三十', 'sānshí'], 40: ['四十', 'sìshí'], 50: ['五十', 'wǔshí'],
};

export function haggleQuiz(): QuizDef & { ask: number; offer: number } {
  const DEALS = [
    { ask: 15, good: 10, bad: [20, 50, 15] },
    { ask: 20, good: 12, bad: [30, 25, 20] },
    { ask: 30, good: 20, bad: [40, 50, 30] },
    { ask: 12, good: 8, bad: [20, 15, 12] },
  ];
  const d = pick(DEALS);
  const o = (n: number, en: string): QuizOption => ({ hanzi: `${NUM[n][0]}块`, pinyin: `${NUM[n][1]} kuài`, english: en });
  const q = quiz('haggle', '讲价 · Haggle!', `"${NUM[d.ask][0]}块！" says the auntie ($${d.ask} for a fridge magnet). Offer her LESS:`, o(d.good, `$${d.good}: a bargain!`), d.bad.map((n) => o(n, n === d.ask ? `$${n}: same price, no haggle` : `$${n}: MORE than she asked!`)), {
    audio: `${NUM[d.ask][0]}块`,
    stakes: 'Wrong: you pay what you said',
    timeLimit: 15,
  });
  return Object.assign(q, { ask: d.ask, offer: d.good, bad: d.bad });
}

/** What the player ends up paying for a haggle answer index. */
export function haggleCost(q: QuizDef & { ask: number }, idx: number) {
  const m = /^(.+)块$/.exec(q.options[idx]?.hanzi ?? '');
  const n = Object.entries(NUM).find(([, v]) => v[0] === m?.[1]);
  return n ? Number(n[0]) : q.ask;
}

// ---------------------------------------------------------------- hawker menu

export const MENU_ITEMS: QuizOption[] = [
  { hanzi: '鸡饭', pinyin: 'jīfàn', english: 'chicken rice' },
  { hanzi: '面', pinyin: 'miàn', english: 'noodles' },
  { hanzi: '茶', pinyin: 'chá', english: 'tea' },
  { hanzi: '咖啡', pinyin: 'kāfēi', english: 'coffee' },
  { hanzi: '水', pinyin: 'shuǐ', english: 'water' },
];

export const WRONG_DISHES = [
  { hanzi: '鱼头', english: 'a whole fish head' },
  { hanzi: '猪脚', english: 'pig trotters' },
  { hanzi: '鸭舌', english: 'duck tongues' },
  { hanzi: '榴莲', english: 'a stinky durian' },
];

export function menuQuiz(): QuizDef {
  const want = pick(MENU_ITEMS);
  return quiz('menu', '菜单 · Read the menu', `You are hungry for ${want.english}. Point at it on the menu!`, want, shuffle(MENU_ITEMS.filter((m) => m !== want)), {
    stakes: 'Wrong: you get served something weird · -$4',
    timeLimit: 12,
  });
}

// ---------------------------------------------------------------- taxi directions

export const DIRECTIONS = [
  { id: 'left', hanzi: '左转', pinyin: 'zuǒ zhuǎn', english: 'turn left' },
  { id: 'right', hanzi: '右转', pinyin: 'yòu zhuǎn', english: 'turn right' },
  { id: 'straight', hanzi: '直走', pinyin: 'zhí zǒu', english: 'go straight' },
] as const;
export type Direction = (typeof DIRECTIONS)[number];

// ---------------------------------------------------------------- penalty lines (funny, never cruel)

export const SNUB_LINES = [
  { text: '哼！不跟你说了！', english: "Hmph! I'm not talking to you!" },
  { text: '你说什么？我走了！', english: "What did you say? I'm off!" },
  { text: 'Aiyo, come back when you can speak lah!', english: 'Come back when you can speak!' },
];
export const STALL_REFUSE = { text: '不卖给你！', english: "Not selling to you! (come back later)" };
export const CROWD_LAUGH = [
  { text: '哈哈哈！你听到吗？', english: 'Hahaha! Did you hear that?' },
  { text: '哇，他的中文……', english: 'Wow, his Chinese…' },
  { text: '妈妈，你看那个人！', english: 'Mum, look at that person!' },
];
export const RELATIVE_CALL = [
  { speaker: 'On the phone', text: '喂，表哥！快来看这个人！', english: 'Hey cousin! Come and look at this guy!' },
  { speaker: 'On the phone', text: '奶奶！有人把妈说成骂！', english: 'Grandma! Someone said "scold" instead of "mum"!' },
];
