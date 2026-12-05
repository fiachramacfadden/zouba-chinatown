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
};

const TAUNTS = [
  { speaker: 'Auntie', text: 'Aiyo, your Mandarin like that ah?', english: 'Aiyo, is that really your Mandarin?' },
  { speaker: 'Uncle', text: '你说什么？我听不懂！', english: "What did you say? I don't understand!" },
  { speaker: 'Hawker', text: '哎呀！马？你要骑马去哪里？', english: 'Aiya! A horse? Where are you riding to?' },
  { speaker: 'Kid', text: '哈哈，我妹妹都会！', english: 'Haha, even my little sister knows that!' },
  { speaker: 'Uncle', text: 'Wah lau, try again lah!', english: 'Oh dear, try again!' },
];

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

  clearStars() {
    this.stars = 0;
    gameEvents.emit({ type: 'wanted', stars: 0 });
    gameEvents.emit({ type: 'banner', text: 'CLEARED', sub: '警察: 好，小心开车！ (OK, drive carefully!)', tone: 'success' });
  }

  objective(text: string, highlight?: string) {
    gameEvents.emit({ type: 'objective', text, highlight });
  }
}

export const progression = new Progression();
