// Progression state machine: the better your Mandarin, the more you can do.
// Emits all UI state through gameEvents; the HUD renders it.
import { gameEvents } from './gameEvents';

export const LEVELS = [
  { level: 1, title: 'Ang Moh Tourist', xp: 0, runMul: 1, carMul: 1, reward: 0 },
  { level: 2, title: 'Kopi Uncle Trainee', xp: 40, runMul: 1.12, carMul: 1.1, reward: 50 },
  { level: 3, title: 'Hawker Regular', xp: 100, runMul: 1.25, carMul: 1.2, reward: 120 },
  { level: 4, title: 'Chinatown Local', xp: 180, runMul: 1.38, carMul: 1.32, reward: 250 },
  { level: 5, title: 'Mandarin Boss', xp: 300, runMul: 1.5, carMul: 1.45, reward: 500 },
];

export interface QuizOption {
  hanzi: string;
  pinyin: string;
  english: string;
}

export interface QuizDef {
  id: string;
  title: string;
  prompt: string;
  options: QuizOption[];
  correctIndex: number;
  /** Mandarin to play (TTS) when the card opens, with a replay button: listening questions. */
  audio?: string;
  /** Show the English meaning on each option instead of the hanzi (e.g. "what did they mean?"). */
  optionLang?: 'hanzi' | 'english' | 'both';
  /** A shop sign to show on the card, with the character being asked about highlighted. */
  sign?: { text: string; focus: string; bg: string; fg: string; en?: string };
  /** What a wrong answer costs, shown on the card ("Wrong: -$10 · they walk off"). */
  stakes?: string;
  /** Seconds before the card counts as a wrong answer (GTA pressure). */
  timeLimit?: number;
  /**
   * The words this quiz tests (learn/gate.ts). Default: the Chinese in the correct option. Every
   * quiz goes through the gate, which refuses to test a word the player has not been taught.
   */
  tests?: string[];
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function makeQuiz(id: string, title: string, prompt: string, correct: QuizOption, wrong: QuizOption[], tests?: string[]): QuizDef {
  const options = shuffle([correct, ...wrong.slice(0, 3)]);
  return { id, title, prompt, options, correctIndex: options.indexOf(correct), ...(tests ? { tests } : {}) };
}

// Mirrors the HUD clock (ViceHud): starts 10:45am, 1 real second = 1 game minute.
const CLOCK_START = typeof performance !== 'undefined' ? performance.now() : 0;
export function gameHour() {
  const mins = (10 * 60 + 45 + Math.floor((performance.now() - CLOCK_START) / 1000)) % (24 * 60);
  return Math.floor(mins / 60);
}

export const QUIZZES = {
  car: () =>
    makeQuiz('car', '车 · Get in the car', 'Which character means car?', { hanzi: '车', pinyin: 'chē', english: 'car' }, [
      { hanzi: '马', pinyin: 'mǎ', english: 'horse' },
      { hanzi: '东', pinyin: 'dōng', english: 'east' },
      { hanzi: '本', pinyin: 'běn', english: 'book / root' },
    ]),
  greeting: () =>
    makeQuiz('greeting', '你好 · Greet the uncle', 'How do you say hello?', { hanzi: '你好', pinyin: 'nǐ hǎo', english: 'hello' }, [
      { hanzi: '谢谢', pinyin: 'xièxie', english: 'thank you' },
      { hanzi: '再见', pinyin: 'zàijiàn', english: 'goodbye' },
      { hanzi: '走', pinyin: 'zǒu', english: 'walk' },
    ]),
  police: () =>
    Math.random() < 0.5
      ? makeQuiz('police', '警察 · Police stop!', 'The officer is waiting. How do you say sorry?', { hanzi: '对不起', pinyin: 'duìbuqǐ', english: 'sorry' }, [
          { hanzi: '你好', pinyin: 'nǐ hǎo', english: 'hello' },
          { hanzi: '车', pinyin: 'chē', english: 'car' },
          { hanzi: '谢谢', pinyin: 'xièxie', english: 'thank you' },
        ])
      : makeQuiz('police', '警察 · Police stop!', 'Who just pulled you over? Which word means police?', { hanzi: '警察', pinyin: 'jǐngchá', english: 'police' }, [
          { hanzi: '老师', pinyin: 'lǎoshī', english: 'teacher' },
          { hanzi: '朋友', pinyin: 'péngyou', english: 'friend' },
          { hanzi: '医生', pinyin: 'yīshēng', english: 'doctor' },
        ]),
  /** Handshake test: the phrase taught on the first handshake, or a time-of-day greeting. */
  handshake: (who: string, variant: number) => {
    const meet = { hanzi: '很高兴认识你', pinyin: 'hěn gāoxìng rènshi nǐ', english: 'nice to meet you' };
    if (variant % 2 === 0) {
      return makeQuiz('handshake', '握手 · Shake hands', `Shake hands with ${who} and say… "Nice to meet you"`, meet, [
        { hanzi: '对不起', pinyin: 'duìbuqǐ', english: 'sorry' },
        { hanzi: '再见', pinyin: 'zàijiàn', english: 'goodbye' },
        { hanzi: '谢谢', pinyin: 'xièxie', english: 'thank you' },
      ]);
    }
    const h = gameHour();
    const greet =
      h < 12
        ? { hanzi: '早上好', pinyin: 'zǎoshang hǎo', english: 'good morning' }
        : h < 18
          ? { hanzi: '下午好', pinyin: 'xiàwǔ hǎo', english: 'good afternoon' }
          : { hanzi: '晚上好', pinyin: 'wǎnshang hǎo', english: 'good evening' };
    const all = [
      { hanzi: '早上好', pinyin: 'zǎoshang hǎo', english: 'good morning' },
      { hanzi: '下午好', pinyin: 'xiàwǔ hǎo', english: 'good afternoon' },
      { hanzi: '晚上好', pinyin: 'wǎnshang hǎo', english: 'good evening' },
    ].filter((g) => g.hanzi !== greet.hanzi);
    const part = h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
    return makeQuiz('handshake', '握手 · Greet with a handshake', `It's ${part}. Shake hands with ${who} and greet them`, greet, [
      ...all,
      { hanzi: '再见', pinyin: 'zàijiàn', english: 'goodbye' },
    ]);
  },

  // ---------------------------------------------------------------- Chinatown errands (after the first drive)
  thanks: () =>
    makeQuiz('thanks', '谢谢 · Buddha Tooth Relic Temple', 'Master Wu gives you a free temple map. What do you say?', { hanzi: '谢谢', pinyin: 'xièxie', english: 'thank you' }, [
      { hanzi: '射射', pinyin: 'shèshè', english: 'shoot shoot! (谢 without 讠)' },
      { hanzi: '对不起', pinyin: 'duìbuqǐ', english: 'sorry' },
      { hanzi: '你好', pinyin: 'nǐ hǎo', english: 'hello' },
    ]),
  ask: () =>
    makeQuiz('ask', '在哪里 · Ask for directions', 'You want the bak kwa (肉干) shop. Ask the passer-by:', { hanzi: '肉干在哪里', pinyin: 'ròugān zài nǎlǐ', english: 'Where is the bak kwa?' }, [
      { hanzi: '肉干在这里', pinyin: 'ròugān zài zhèlǐ', english: 'The bak kwa is here' },
      { hanzi: '肉干去哪里', pinyin: 'ròugān qù nǎlǐ', english: 'Where is the bak kwa going?!' },
      { hanzi: '肉干那里', pinyin: 'ròugān nàlǐ', english: 'Bak kwa… over there' },
    ], ['在哪里']),
  /** The shopkeeper says a price in hanzi; pick the right money. Distractors are look-alike numbers. */
  price: () => {
    const PRICES = [
      { n: 10, hz: '十', py: 'shí', wrong: [[1000, '千', 'qiān', '千 looks like 十!'], [7, '七', 'qī', '七 looks like 十!'], [9, '九', 'jiǔ', 'nine']] },
      { n: 8, hz: '八', py: 'bā', wrong: [[6, '六', 'liù', '六 is 八 with a hat!'], [2, '二', 'èr', 'two'], [4, '四', 'sì', 'four']] },
      { n: 3, hz: '三', py: 'sān', wrong: [[2, '二', 'èr', 'one line short!'], [1, '一', 'yī', 'just one line!'], [5, '五', 'wǔ', 'five']] },
      { n: 5, hz: '五', py: 'wǔ', wrong: [[3, '三', 'sān', '三 is not 五!'], [10, '十', 'shí', 'ten'], [7, '七', 'qī', 'seven']] },
    ] as const;
    const p = PRICES[Math.floor(Math.random() * PRICES.length)];
    const q = makeQuiz(
      'price',
      '多少钱 · Bak kwa shop',
      `"${p.hz}块!" says the uncle (one slice, ${p.hz}块 kuài). How much do you pay?`,
      { hanzi: `$${p.n}`, pinyin: `${p.hz}块 ${p.py} kuài`, english: `${p.n} dollars` },
      p.wrong.map(([n, hz, py, en]) => ({ hanzi: `$${n}`, pinyin: `${hz}块 ${py} kuài`, english: en }))
    );
    return Object.assign(q, { price: p.n as number, priceHanzi: p.hz as string });
  },
  qu: () =>
    makeQuiz('qu', '去 · Taxi to Maxwell', 'The taxi uncle asks "去哪里?" (Go where?). Tell him: Maxwell Food Centre!', { hanzi: '去麦士威', pinyin: 'qù Màishìwēi', english: 'Go to Maxwell' }, [
      { hanzi: '去牛车水', pinyin: 'qù Niúchēshuǐ', english: 'Go to Chinatown (you are already here!)' },
      { hanzi: '去克拉码头', pinyin: 'qù Kèlā Mǎtóu', english: 'Go to Clarke Quay' },
      { hanzi: '在麦士威', pinyin: 'zài Màishìwēi', english: 'At Maxwell (no 去!)' },
    ]),
  haochi: () =>
    makeQuiz('haochi', '好吃 · Thank the hawker', 'The auntie asks "好吃吗?" (Tasty?). Tell her it is delicious!', { hanzi: '好吃', pinyin: 'hǎochī', english: 'delicious!' }, [
      { hanzi: '好吗', pinyin: 'hǎo ma', english: 'OK?' },
      { hanzi: '女子', pinyin: 'nǚzǐ', english: 'woman (好 split in two!)' },
      { hanzi: '不好吃', pinyin: 'bù hǎochī', english: 'not tasty (run!)' },
    ]),
  /** Occupied traffic car: tell the driver to get out (kid-friendly carjack). */
  carjack: (driver: string) =>
    makeQuiz('carjack', '下车 · Borrow this car', `${driver} is at the wheel. Tell them to get out!`, { hanzi: '下车', pinyin: 'xià chē', english: 'get out (of the car)' }, [
      { hanzi: '上车', pinyin: 'shàng chē', english: 'get in (upside-down 下!)' },
      { hanzi: '开车', pinyin: 'kāi chē', english: 'drive' },
      { hanzi: '停车', pinyin: 'tíng chē', english: 'park' },
    ]),
  bye: () =>
    makeQuiz('bye', '再见 · Goodbye, Uncle Tan', 'Uncle Tan waves from the bus stop. Say goodbye!', { hanzi: '再见', pinyin: 'zàijiàn', english: 'goodbye' }, [
      { hanzi: '在见', pinyin: 'zài jiàn', english: 'wrong 在! (sounds the same)' },
      { hanzi: '再来', pinyin: 'zàilái', english: 'come again' },
      { hanzi: '你好', pinyin: 'nǐ hǎo', english: 'hello (you just met!)' },
    ]),
};

/** Funny, kind teasing for wrong answers in the Chinatown errands. */
const MISSION_TEASES: Record<string, { text: string; english: string }[]> = {
  thanks: [
    { text: '射射？我不是射箭的！', english: "Shoot shoot? I'm not an archer!" },
    { text: '哈哈，佛祖都笑了！', english: 'Haha, even the Buddha is smiling!' },
  ],
  ask: [
    { text: '肉干会走路吗？哈哈！', english: 'Can bak kwa walk? Haha!' },
    { text: '你问什么？我听不懂 leh!', english: "What are you asking? I don't get it!" },
  ],
  price: [
    { text: 'Wah, so rich ah? 不是这个价！', english: "Wow, so rich? That's not the price!" },
    { text: '眼睛看清楚，再数一数！', english: 'Look carefully and count again!' },
  ],
  qu: [
    { text: '去哪里？我们在牛车水了啦！', english: "Go where? We're already in Chinatown!" },
    { text: 'Aiyo, meter running leh!', english: 'Oh dear, the meter is running!' },
  ],
  haochi: [
    { text: '什么？我的鸡饭不好吃？！', english: 'What? My chicken rice is not tasty?!' },
    { text: '好吗？好啊！可是好吃吗？', english: 'OK? Sure! But is it tasty?' },
  ],
  carjack: [
    { text: '上车？你想跟我一起兜风吗？', english: 'Get in? You want to come for a ride with me?' },
    { text: '我已经在开车了啦！', english: "I'm already driving, lah!" },
    { text: '停车？好，我停……然后呢？', english: 'Park? OK, I park… then what?' },
  ],
  bye: [
    { text: '你好？我们刚才见过了！', english: 'Hello? We met already!' },
    { text: '在见？写错字了啦！', english: 'Wrong 在, lah!' },
  ],
};

const BUMP_LINES = [
  { text: '不好意思！', english: 'Excuse me!' },
  { text: '喂，小心一点！', english: 'Hey, careful!' },
  { text: '你干嘛？', english: 'What are you doing?' },
  { text: 'Aiyo, walk properly lah!', english: 'Oh dear, watch where you walk!' },
  { text: '走路看路啦！', english: 'Look where you are going!' },
];

const HANDSHAKE_REPLIES = [
  { text: '我也很高兴认识你！', english: 'Nice to meet you too!' },
  { text: '你好你好！你的中文不错嘛！', english: 'Hello hello! Your Chinese is not bad!' },
  { text: '好朋友！', english: 'Good friend!' },
];

const HANDSHAKE_TEASES = [
  { text: '哈哈，你在说什么？', english: 'Haha, what are you saying?' },
  { text: 'Aiyo, handshake also cannot ah?', english: "Oh dear, can't even do a handshake?" },
  { text: '对不起？你又没撞我！', english: "Sorry? You didn't bump into me!" },
  { text: '再见？我们才刚见面！', english: 'Goodbye? We only just met!' },
];

const TAUNTS = [
  { speaker: 'Auntie', text: 'Aiyo, your Mandarin like that ah?', english: 'Aiyo, is that really your Mandarin?' },
  { speaker: 'Uncle', text: '你说什么？我听不懂！', english: "What did you say? I don't understand!" },
  { speaker: 'Hawker', text: '哎呀！马？你要骑马去哪里？', english: 'Aiya! A horse? Where are you riding to?' },
  { speaker: 'Kid', text: '哈哈，我妹妹都会！', english: 'Haha, even my little sister knows that!' },
  { speaker: 'Uncle', text: 'Wah lau, try again lah!', english: 'Oh dear, try again!' },
];

export interface Badge {
  id: string;
  hanzi: string;
  pinyin: string;
  english: string;
  ability: string;
}

/** Words that unlock an ability, keyed by vocab id. */
export const BADGES: Record<string, Badge> = {
  zou: { id: 'zou', hanzi: '走', pinyin: 'zǒu', english: 'walk', ability: 'Walking' },
  nihao: { id: 'nihao', hanzi: '你好', pinyin: 'nǐ hǎo', english: 'hello', ability: 'Greeting' },
  pao: { id: 'pao', hanzi: '跑', pinyin: 'pǎo', english: 'run', ability: 'Running' },
  jifan: { id: 'jifan', hanzi: '鸡饭', pinyin: 'jīfàn', english: 'chicken rice', ability: 'Ordering food' },
  woshou: { id: 'woshou', hanzi: '握手', pinyin: 'wòshǒu', english: 'shake hands', ability: 'Handshake' },
  che: { id: 'che', hanzi: '车', pinyin: 'chē', english: 'car', ability: 'Driving' },
  duibuqi: { id: 'duibuqi', hanzi: '对不起', pinyin: 'duìbuqǐ', english: 'sorry', ability: 'Apologising to police' },
  xiexie: { id: 'xiexie', hanzi: '谢谢', pinyin: 'xièxie', english: 'thank you', ability: 'Thanking people' },
  zainali: { id: 'zainali', hanzi: '在哪里', pinyin: 'zài nǎlǐ', english: 'where is…?', ability: 'Asking directions' },
  duoshaoqian: { id: 'duoshaoqian', hanzi: '多少钱', pinyin: 'duōshao qián', english: 'how much?', ability: 'Shopping' },
  qu: { id: 'qu', hanzi: '去', pinyin: 'qù', english: 'go to', ability: 'Taxi destinations' },
  haochi: { id: 'haochi', hanzi: '好吃', pinyin: 'hǎochī', english: 'delicious', ability: 'Complimenting hawkers' },
  xiache: { id: 'xiache', hanzi: '下车', pinyin: 'xià chē', english: 'get out of the car', ability: 'Taking cars' },
  zaijian: { id: 'zaijian', hanzi: '再见', pinyin: 'zàijiàn', english: 'goodbye', ability: 'Saying goodbye' },
  // Street skills: earned through the contextual challenges (not needed for Act 1).
  kan: { id: 'kan', hanzi: '看', pinyin: 'kàn', english: 'read / look', ability: 'Reading shop signs' },
  ting: { id: 'ting', hanzi: '听', pinyin: 'tīng', english: 'listen', ability: 'Eavesdropping' },
  han: { id: 'han', hanzi: '喊', pinyin: 'hǎn', english: 'shout', ability: 'Drive-by greetings' },
  jiangjia: { id: 'jiangjia', hanzi: '讲价', pinyin: 'jiǎngjià', english: 'haggle', ability: 'Haggling' },
  caidan: { id: 'caidan', hanzi: '菜单', pinyin: 'càidān', english: 'menu', ability: 'Reading menus' },
  shengdiao: { id: 'shengdiao', hanzi: '声调', pinyin: 'shēngdiào', english: 'tones', ability: 'Tone duels' },
  zuoyou: { id: 'zuoyou', hanzi: '左右', pinyin: 'zuǒ yòu', english: 'left & right', ability: 'Taxi directions' },
  // Side missions (src/missions): one badge each, bonus, outside Act 1.
  diancai: { id: 'diancai', hanzi: '点菜', pinyin: 'diǎn cài', english: 'order food', ability: 'Ordering at a hawker stall' },
  zaike: { id: 'zaike', hanzi: '载客', pinyin: 'zài kè', english: 'carry passengers', ability: 'Taxi driver' },
  zuobashi: { id: 'zuobashi', hanzi: '坐巴士', pinyin: 'zuò bāshì', english: 'take the bus', ability: 'Reading bus numbers' },
  huanjia: { id: 'huanjia', hanzi: '还价', pinyin: 'huánjià', english: 'bargain down', ability: 'Haggling the price down' },
  dailu: { id: 'dailu', hanzi: '带路', pinyin: 'dài lù', english: 'show the way', ability: 'Giving directions' },
  tingdong: { id: 'tingdong', hanzi: '听懂', pinyin: 'tīng dǒng', english: 'understand (by ear)', ability: 'Understanding the police' },
  // The 红乐 storyline (src/story): one badge per chapter, each unlocking the next.
  xinghui: { id: 'xinghui', hanzi: '幸会', pinyin: 'xìng huì', english: 'a pleasure to meet you', ability: 'Formal introductions' },
  anhao: { id: 'anhao', hanzi: '暗号', pinyin: 'àn hào', english: 'password', ability: 'Codes and notes' },
  bufangbian: { id: 'bufangbian', hanzi: '不方便', pinyin: 'bù fāng biàn', english: 'not convenient (to say)', ability: 'Polite refusals' },
  chengjiao: { id: 'chengjiao', hanzi: '成交', pinyin: 'chéng jiāo', english: 'deal!', ability: 'Big numbers and deals' },
  jieche: { id: 'jieche', hanzi: '劫车', pinyin: 'jié chē', english: 'hijack a vehicle', ability: 'Radio directions at speed' },
  jifang: { id: 'jifang', hanzi: '机房', pinyin: 'jī fáng', english: 'server room', ability: 'Passed 红乐’s test' },
};

/** Side-mission badges: bonus, outside Act 1. */
export const MISSION_BADGES = ['diancai', 'zaike', 'zuobashi', 'huanjia', 'dailu', 'tingdong'];

/** Story badges (the 红乐 storyline): bonus, outside Act 1. */
export const STORY_BADGE_IDS = ['xinghui', 'anhao', 'bufangbian', 'chengjiao', 'jieche', 'jifang'];

/** Street-skill badges: bonus, outside Act 1. */
export const SKILL_BADGES = ['kan', 'ting', 'han', 'jiangjia', 'caidan', 'shengdiao', 'zuoyou'];

/** Words that make up Act 1. 对不起 (police) and the street skills are bonuses, so they are not required. */
export const CORE_WORDS = Object.keys(BADGES).filter((id) => id !== 'duibuqi' && !SKILL_BADGES.includes(id) && !MISSION_BADGES.includes(id) && !STORY_BADGE_IDS.includes(id));

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

class Progression {
  xp = 0;
  level = 1;
  money = 0;
  face = 0.6;
  qi = 0.8;
  ear = 0.3;
  stars = 0;
  greetingTaught = false;
  handshakeTaught = false;
  handshakeCount = 0;
  badges: Badge[] = [];
  private bumpIdx = 0;
  private replyIdx = 0;
  private teaseIdx = 0;
  metNpcs = new Set<string>();
  private tauntIdx = 0;
  /** Consecutive passes without a wrong answer (combo). */
  streak = 0;
  /** Consecutive failed tests: penalties stack (1 = cost, 2 = a bigger cost, 3 = a supportive hint). */
  failStreak = 0;
  bestStreak = 0;
  /** Called on level-up so the engine can apply perks. */
  onLevel: (lvl: (typeof LEVELS)[number]) => void = () => {};

  get levelDef() {
    return LEVELS[this.level - 1];
  }

  emitAll() {
    this.emitStats();
    this.emitProficiency();
    gameEvents.emit({ type: 'wanted', stars: this.stars });
  }

  emitStats() {
    gameEvents.emit({ type: 'stats', face: this.face, qi: this.qi, ear: this.ear });
  }

  emitProficiency() {
    const next = LEVELS[this.level];
    gameEvents.emit({
      type: 'proficiency',
      level: this.level,
      title: this.levelDef.title,
      xp: this.xp,
      xpToNext: next ? next.xp : this.xp,
    });
  }

  addXp(amount: number) {
    this.xp += amount;
    let leveled = false;
    while (this.level < LEVELS.length && this.xp >= LEVELS[this.level].xp) {
      this.level++;
      leveled = true;
    }
    if (leveled) {
      const def = this.levelDef;
      this.money += def.reward;
      gameEvents.emit({ type: 'banner', text: 'SUCCESS', sub: `Level ${def.level} · ${def.title}  +$${def.reward}`, tone: 'success' });
      gameEvents.emit({
        type: 'notify',
        title: `Level up: ${def.title}`,
        body: `Faster running and a higher car top speed. +$${def.reward}`,
        hanzi: '升级',
      });
      this.onLevel(def);
    }
    this.emitProficiency();
  }

  /** A correct answer or a good utterance. score is 0..100 pronunciation if known. */
  correct(xp = 20, score?: number) {
    this.face = clamp01(this.face + 0.08);
    this.qi = clamp01(this.qi + 0.05);
    if (score !== undefined) this.ear = clamp01(this.ear + score / 1000);
    else this.ear = clamp01(this.ear + 0.05);
    this.emitStats();
    this.addXp(xp);
    this.streak++;
    this.failStreak = 0;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    this.reward(10 * Math.min(this.streak, 5));
  }

  /** Cash reward with a "+$20" pop (and the current combo). */
  reward(amount: number, label?: string) {
    if (amount <= 0) return;
    this.money += amount;
    gameEvents.emit({ type: 'cash', amount, streak: this.streak, label });
  }

  /** Cash penalty with a red "-$10" pop. Never takes you below $0 of earned cash. */
  fine(amount: number, label?: string) {
    const a = Math.max(0, Math.min(amount, Math.max(0, this.money + 50)));
    if (a <= 0) return 0;
    this.money -= a;
    gameEvents.emit({ type: 'cash', amount: -a, streak: 0, label });
    return a;
  }

  /**
   * A failed test, with stacking consequences. Returns the fail streak so the caller can add
   * the caller (App punishRef) offers help at 3; never shame or a wanted star.
   */
  punish(o: { speaker: string; line: { text: string; english: string }; cost?: number; face?: number; banner: string; sub: string }) {
    this.breakStreak();
    this.failStreak++;
    const lvl = this.failStreak;
    const cost = Math.round((o.cost ?? 5) * (lvl >= 3 ? 2 : lvl === 2 ? 1.5 : 1));
    this.face = clamp01(this.face - (o.face ?? 0.1) * (lvl >= 2 ? 1.4 : 1));
    this.qi = clamp01(this.qi - 0.04);
    this.emitStats();
    const paid = this.fine(cost, o.banner);
    gameEvents.emit({ type: 'banner', text: o.banner, sub: `${o.sub}${paid ? `  ·  -$${paid}` : ''}  ·  -面子`, tone: 'fail' });
    gameEvents.emit({ type: 'taunt', speaker: o.speaker, ...o.line });
    // No wanted stars for wrong Mandarin: the police chase is for crimes, not for mistakes.
    return lvl;
  }

  /** Any miss breaks the combo. */
  breakStreak() {
    this.streak = 0;
  }

  wrong() {
    this.breakStreak();
    this.face = clamp01(this.face - 0.15);
    this.qi = clamp01(this.qi - 0.05);
    this.emitStats();
    this.taunt();
    gameEvents.emit({ type: 'banner', text: '加油', sub: 'Wrong answer · -面子 face', tone: 'fail' });
  }

  taunt() {
    const t = TAUNTS[this.tauntIdx++ % TAUNTS.length];
    gameEvents.emit({ type: 'taunt', ...t });
  }

  pedestrianHit() {
    this.stars = Math.min(5, this.stars + 1);
    this.face = clamp01(this.face - 0.1);
    gameEvents.emit({ type: 'taunt', speaker: 'Pedestrian', text: '小心！', english: 'Careful!' });
    gameEvents.emit({ type: 'wanted', stars: this.stars });
    this.emitStats();
  }

  /** Small 面子 loss without the full wrong-answer fanfare. */
  loseFace(amount = 0.03) {
    this.face = clamp01(this.face - amount);
    this.emitStats();
  }

  /** The player walked into someone: they complain and you lose a little face. */
  bumpedPerson(speaker: string) {
    const l = BUMP_LINES[this.bumpIdx++ % BUMP_LINES.length];
    gameEvents.emit({ type: 'taunt', speaker, ...l });
    this.loseFace(0.03);
  }

  /** First handshake: teach the phrase. */
  teachHandshake(speaker: string) {
    this.handshakeTaught = true;
    this.awardBadge('woshou');
    gameEvents.emit({
      type: 'notify',
      title: 'New phrase · 握手 wòshǒu',
      body: '很高兴认识你 hěn gāoxìng rènshi nǐ = Nice to meet you. Next handshake is a test!',
      hanzi: '握手',
    });
    gameEvents.emit({ type: 'banner', text: '握手', sub: '很高兴认识你 hěn gāoxìng rènshi nǐ · Nice to meet you', tone: 'info' });
    gameEvents.emit({ type: 'taunt', speaker, text: '很高兴认识你！', english: 'Nice to meet you!' });
    this.correct(10);
  }

  handshakeSuccess(speaker: string) {
    this.handshakeCount++;
    const r = HANDSHAKE_REPLIES[this.replyIdx++ % HANDSHAKE_REPLIES.length];
    gameEvents.emit({ type: 'banner', text: 'SUCCESS', sub: '握手 wòshǒu · Handshake!  +20 XP', tone: 'success' });
    gameEvents.emit({ type: 'taunt', speaker, ...r });
    this.correct(20);
  }

  handshakeFail(speaker: string) {
    const t = HANDSHAKE_TEASES[this.teaseIdx++ % HANDSHAKE_TEASES.length];
    this.breakStreak();
    this.face = clamp01(this.face - 0.1);
    this.emitStats();
    gameEvents.emit({ type: 'banner', text: '加油', sub: 'Left hanging! · -面子 face', tone: 'fail' });
    gameEvents.emit({ type: 'taunt', speaker, ...t });
  }

  private missionTeaseIdx = 0;

  /** Next funny tease line for a mission (falls back to the handshake teases). */
  teaseFor(mission: string) {
    const lines = MISSION_TEASES[mission] ?? HANDSHAKE_TEASES;
    return lines[this.missionTeaseIdx++ % lines.length];
  }

  /** Wrong answer in a Chinatown errand: a mission-specific tease and -面子 face. */
  missionWrong(mission: string, speaker: string) {
    const lines = MISSION_TEASES[mission] ?? HANDSHAKE_TEASES;
    const t = lines[this.missionTeaseIdx++ % lines.length];
    this.breakStreak();
    this.face = clamp01(this.face - 0.12);
    this.qi = clamp01(this.qi - 0.03);
    this.emitStats();
    gameEvents.emit({ type: 'banner', text: '加油', sub: 'Not quite! · -面子 face · try again', tone: 'fail' });
    gameEvents.emit({ type: 'taunt', speaker, ...t });
  }

  /** Spend cash (e.g. paying the bak kwa uncle). */
  spend(amount: number) {
    this.money -= amount;
    gameEvents.emit({ type: 'notify', title: `Paid $${amount} · 付钱 fùqián`, body: `Cash -$${amount}. The uncle wraps your bak kwa.`, hanzi: '钱' });
  }

  /** Finale: big banner plus a recap of every badge word. */
  actComplete(act: string) {
    const words = this.badges.map((b) => `${b.hanzi} ${b.english}`).join(' · ');
    this.addXp(60);
    gameEvents.emit({ type: 'banner', text: `${act} COMPLETE`, sub: `${this.badges.length} words learned  +60 XP`, tone: 'success' });
    gameEvents.emit({ type: 'notify', title: `${act} COMPLETE · 走吧!`, body: `Words you learned: ${words}`, hanzi: '棒' });
  }

  clearStars() {
    this.stars = 0;
    gameEvents.emit({ type: 'wanted', stars: 0 });
    gameEvents.emit({ type: 'banner', text: 'CLEARED', sub: '警察: 好，小心开车！ (OK, drive carefully!)', tone: 'success' });
  }

  /** target: minimap blip in world x/z; null hides the blip. */
  objective(text: string, highlight?: string, target?: { x: number; z: number } | null) {
    gameEvents.emit({ type: 'objective', text, highlight, target });
  }

  /** Award an ability badge once (emits a 'badge' event for the badges panel). */
  awardBadge(id: keyof typeof BADGES | string) {
    const b = BADGES[id];
    if (!b || this.badges.some((x) => x.id === id)) return false;
    this.badges.push(b);
    gameEvents.emit({ type: 'badge', ...b });
    return true;
  }

  hasBadge(id: string) {
    return this.badges.some((b) => b.id === id);
  }

  getBadges() {
    return [...this.badges];
  }

  /** GTA-style step completion: XP plus a big MISSION PASSED banner. */
  missionPassed(title: string, xp = 30) {
    const before = this.level;
    this.addXp(xp);
    const lvl = this.level > before ? `  ·  Level ${this.level}!` : '';
    gameEvents.emit({ type: 'banner', text: 'MISSION PASSED', sub: `${title}  +${xp} XP${lvl}`, tone: 'success' });
  }
}

export const progression = new Progression();
