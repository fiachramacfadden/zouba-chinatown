// The Mandarin of ordering, built from the lexicon: the order phrase with the right measure word,
// eat-in or takeaway, how many, and the price. Pure functions (no UI), so the quiz-gate test can run
// every stall and every dish through them. Every ask lists ALL its options' Chinese in `tests`, so
// the gate refuses it unless every option, right or wrong, has been taught.
import type { QuizOption } from '../game/progression';
import type { AskDef, Line } from '../missions/types';
import { LEX, type LexEntry } from '../learn/lexicon';
import { hanOf } from '../learn/pinyin';
import { dishMw, isDrink } from './dishes';
import type { FoodStall } from './stalls';

const E = (id: string) => LEX[id];
const opt = (hanzi: string, pinyin: string, english: string): QuizOption => ({ hanzi, pinyin, english });
const han = (s: string) => hanOf(s).join('');

function shuffle<T>(a: T[], seed: number): T[] {
  const out = [...a];
  let s = seed >>> 0 || 7;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Build an ask; `rights` are all acceptable answers (the first is "the" answer). */
function ask(id: string, title: string, prompt: string, rights: QuizOption[], wrongs: QuizOption[], extra: Partial<AskDef> & { hint: string }, seed: number): AskDef {
  const options = shuffle([...rights, ...wrongs], seed);
  return {
    id,
    title,
    prompt,
    options,
    correctIndex: options.indexOf(rights[0]),
    accept: rights.slice(1).map((o) => options.indexOf(o)),
    tests: [...new Set(options.map((o) => han(o.hanzi) || han(o.pinyin)).filter(Boolean))],
    ...extra,
  };
}

// ---------------------------------------------------------------- numbers and money

const DIGIT = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const DIGIT_PY = ['', 'yī', 'èr', 'sān', 'sì', 'wǔ', 'liù', 'qī', 'bā', 'jiǔ'];
const DIGIT_ID = ['', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9'];

/** 0..99 as said before a measure word: 2 -> 两, 12 -> 十二, 20 -> 二十. */
function count(n: number): { hz: string; py: string[]; ids: string[] } {
  if (n === 2) return { hz: '两', py: ['liǎng'], ids: ['liang2'] };
  if (n < 10) return { hz: DIGIT[n], py: [DIGIT_PY[n]], ids: [DIGIT_ID[n]] };
  const t = Math.floor(n / 10);
  const u = n % 10;
  const hz = (t > 1 ? DIGIT[t] : '') + '十' + DIGIT[u];
  const py = [...(t > 1 ? [DIGIT_PY[t]] : []), 'shí', ...(u ? [DIGIT_PY[u]] : [])];
  const ids = [...(t > 1 ? [DIGIT_ID[t]] : []), 'n10', ...(u ? [DIGIT_ID[u]] : [])];
  return { hz, py, ids };
}

/** 一 before a measure word: yí before a 4th tone, yì before the others. */
const yiBefore = (py: string) => (/[àèìòùǜ]/.test(py.normalize('NFC')) ? 'yí' : 'yì');

/** Number + measure word ("一碗", "两杯") with 一 said as it is said. */
export function numMw(n: number, mw: LexEntry): { hz: string; py: string; ids: string[] } {
  const c = count(n);
  const py = n === 1 ? [yiBefore(mw.py)] : c.py;
  return { hz: c.hz + mw.hz, py: [...py, mw.py].join(' '), ids: [...c.ids, mw.id] };
}

/** Spoken price: 450 -> 四块五, 1350 -> 十三块五, 80 -> 八毛, 200 -> 两块, 1000 -> 十块. */
export function priceSay(cents: number): { hz: string; py: string; en: string; ids: string[] } {
  const d = Math.floor(cents / 100);
  const m = Math.round((cents % 100) / 10);
  const en = `$${(cents / 100).toFixed(2)}`;
  if (!d) {
    const c = count(m);
    return { hz: `${c.hz}毛`, py: `${c.py.join(' ')} máo`, en, ids: [...c.ids, 'mao'] };
  }
  const c = count(d);
  const dPy = d === 1 ? ['yí'] : c.py;
  const tail = m ? { hz: DIGIT[m], py: [DIGIT_PY[m]], ids: [DIGIT_ID[m]] } : { hz: '', py: [], ids: [] };
  return { hz: `${c.hz}块${tail.hz}`, py: [...dPy, 'kuài', ...tail.py].join(' '), en, ids: [...c.ids, 'kuai', ...tail.ids, ...(m ? ['mao'] : [])] };
}

// ---------------------------------------------------------------- the order phrase

export function orderPhrase(dishId: string, qty = 1): { hz: string; py: string; en: string; ids: string[] } {
  const d = E(dishId);
  const mw = dishMw(d);
  const nm = numMw(qty, mw);
  const en = qty === 1 ? `I'd like one ${d.en}` : `I'd like ${qty} ${d.en}`;
  return { hz: `我要${nm.hz}${d.hz}`, py: `wǒ yào ${nm.py} ${d.py}`, en, ids: ['wo', 'yao-want', ...nm.ids, d.id] };
}

/** Measure words that are clearly wrong for this dish (never 份, which fits most food). */
export function wrongMws(d: LexEntry): string[] {
  const mw = dishMw(d).id;
  if (isDrink(d)) return ['wan', 'pan', 'zhang'].filter((m) => m !== mw);
  if (mw === 'bei') return ['pan'];
  return ['bei', mw === 'zhang' ? 'wan' : 'zhang'].filter((m) => m !== mw);
}

/** The words the first "how to order it" card teaches: the phrase, plus one contrasting measure word. */
export function orderTeachIds(dishId: string): string[] {
  const d = E(dishId);
  return [...new Set([...orderPhrase(dishId).ids, 'woyao', wrongMws(d)[0]])];
}

/**
 * "How do you order it?" Right: 我要一碗鱼片粥. Wrong: a wrong measure word (我要一杯鱼片粥), or another
 * dish on this menu with the same measure word. Only taught words; null when no wrong option can be
 * made from taught words (then the flow shows the phrase again instead of testing it).
 */
export function orderAsk(stall: FoodStall, dishId: string, isTaught: (t: string) => boolean, seed = 1): AskDef | null {
  const d = E(dishId);
  const right = orderPhrase(dishId);
  const r = opt(right.hz, right.py, right.en);
  const wrongs: QuizOption[] = [];
  for (const m of wrongMws(d)) {
    const mw = E(m);
    const nm = numMw(1, mw);
    const o = opt(`我要${nm.hz}${d.hz}`, `wǒ yào ${nm.py} ${d.py}`, `"one ${mw.en.split(' (')[0].split(';')[0]} of ${d.en}" (wrong measure word)`);
    if (isTaught(o.hanzi)) wrongs.push(o);
  }
  for (const it of stall.menu) {
    if (it.dish === dishId || wrongs.length >= 3) continue;
    const o2 = E(it.dish);
    if (dishMw(o2).id !== dishMw(d).id) continue;
    const p = orderPhrase(it.dish);
    if (isTaught(p.hz)) wrongs.push(opt(p.hz, p.py, `${p.en} (a different dish)`));
  }
  if (!wrongs.length) return null;
  const mw = dishMw(d);
  return ask(`order-${dishId}`, `点菜 · Order`, `You want ${d.en}. Order it:`, [r], wrongs.slice(0, 3), {
    optionLang: 'both',
    sayable: true,
    hint: `我要 "I'd like" + 一${mw.hz} (${mw.py}: ${mw.en.split(' (')[0]}) + ${d.hz}.`,
  }, seed);
}

// ---------------------------------------------------------------- eat here or takeaway

export const hereWord = (d: LexEntry) => (isDrink(d) ? E('he-here') : E('chi-here'));
export const hereTeachIds = (d: LexEntry) => [hereWord(d).id, 'dabao', 'zai', 'zheli', isDrink(d) ? 'he' : 'chi', 'haishi'];

export function hereLine(d: LexEntry, who: string): Line {
  const h = hereWord(d);
  return { who, hz: `${h.hz}还是打包？`, py: `${h.py} hái shi dǎ bāo?`, en: `${isDrink(d) ? 'Drinking' : 'Eating'} here or takeaway?` };
}

/** A choice, not a test: both answers are right. */
export function hereAsk(dishId: string, who: string, seed = 1): AskDef {
  const d = E(dishId);
  const h = hereWord(d);
  const here = opt(h.hz, h.py, h.en);
  const pack = opt('打包', 'dǎ bāo', 'takeaway');
  // A choice reads best in a fixed order: here first, then takeaway.
  return {
    id: `here-${dishId}-${seed}`,
    title: '在这里还是打包 · Here or takeaway?',
    prompt: 'Here, or takeaway? (either is fine)',
    options: [here, pack],
    correctIndex: 0,
    accept: [1],
    tests: [here.hanzi, pack.hanzi],
    optionLang: 'both',
    sayable: true,
    hint: `${h.hz} "${h.en}", 打包 dǎ bāo "takeaway".`,
    line: hereLine(d, who),
  };
}

// ---------------------------------------------------------------- how many

export const qtyTeachIds = (d: LexEntry) => ['n1', 'liang2', 'n3', dishMw(d).id, 'ji-howmany'];

export function qtyLine(d: LexEntry, who: string): Line {
  const mw = dishMw(d);
  return { who, hz: `几${mw.hz}？`, py: `jǐ ${mw.py}?`, en: `How many ${mw.en.split(' (')[0].split(';')[0]}s?` };
}

/** A choice: one, two or three. */
export function qtyAsk(dishId: string, who: string, seed = 1): AskDef {
  const d = E(dishId);
  const mw = dishMw(d);
  const os = [1, 2, 3].map((n) => {
    const nm = numMw(n, mw);
    return opt(nm.hz, nm.py, n === 1 ? 'one' : n === 2 ? 'two' : 'three');
  });
  // Keep 1, 2, 3 in order: a choice reads better that way.
  return {
    id: `qty-${dishId}`,
    title: '几' + mw.hz + ' · How many?',
    prompt: 'How many?',
    options: os,
    correctIndex: 0,
    accept: [1, 2],
    tests: os.map((o) => o.hanzi),
    optionLang: 'both',
    sayable: true,
    hint: `一 one, 两 liǎng two (for "two of"), 三 three, then ${mw.hz}.`,
    line: qtyLine(d, who),
  };
}

// ---------------------------------------------------------------- paying

export const payTeachIds = (cents: number) => [...new Set([...priceSay(cents).ids, 'yigong', 'kuai'])];

export function totalLine(cents: number, who: string): Line {
  const p = priceSay(cents);
  return { who, hz: `一共${p.hz}。`, py: `yí gòng ${p.py}.`, en: `${p.en} altogether.`, showEn: false };
}

/** Prices near the total that can be confused with it (swapped digits, a dollar off). */
function nearPrices(cents: number): number[] {
  const d = Math.floor(cents / 100);
  const m = Math.round((cents % 100) / 10);
  const out = new Set<number>();
  if (m && d < 10 && m !== d) out.add(m * 100 + d * 10);
  out.add(cents + 100);
  if (cents > 150) out.add(cents - 100);
  if (m) out.add(d * 100);
  else out.add(cents + 50);
  out.delete(cents);
  return [...out].filter((c) => c > 0);
}

/**
 * The hawker says the total; pick the right amount to hand over. The options show dollars; their
 * Chinese (the spoken price) is what is tested, so every option's price words must be taught.
 */
export function payAsk(cents: number, who: string, isTaught: (t: string) => boolean, seed = 1): AskDef | null {
  const p = priceSay(cents);
  const right = opt(p.hz, p.py, p.en);
  const wrongs = nearPrices(cents)
    .map((c) => priceSay(c))
    .filter((q) => isTaught(q.hz))
    .slice(0, 3)
    .map((q) => opt(q.hz, q.py, q.en));
  if (!wrongs.length) return null;
  return ask(`pay-${cents}`, '付钱 · Pay', 'How much do you hand over?', [right], wrongs, {
    optionLang: 'english',
    audio: `一共${p.hz}`,
    hint: `块 kuài is dollars and the number after it is ten-cent units (毛): ${p.hz} = ${p.en}.`,
    line: totalLine(cents, who),
  }, seed);
}

/** Every word one full order of this dish can show (for the gate test and the summary). */
export function orderWords(dishId: string, cents: number): string[] {
  const d = E(dishId);
  return [...new Set([...orderTeachIds(dishId), ...hereTeachIds(d), ...qtyTeachIds(d), ...payTeachIds(cents), ...payTeachIds(cents * 2), ...payTeachIds(cents * 3)])];
}
