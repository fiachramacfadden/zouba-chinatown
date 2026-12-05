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
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function makeQuiz(id: string, title: string, prompt: string, correct: QuizOption, wrong: QuizOption[]): QuizDef {
  const options = shuffle([correct, ...wrong.slice(0, 3)]);
  return { id, title, prompt, options, correctIndex: options.indexOf(correct) };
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
};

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
  }

  wrong() {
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
    this.face = clamp01(this.face - 0.1);
    this.emitStats();
    gameEvents.emit({ type: 'banner', text: '加油', sub: 'Left hanging! · -面子 face', tone: 'fail' });
    gameEvents.emit({ type: 'taunt', speaker, ...t });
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
