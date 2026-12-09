// One ordering flow for every counter in the world (src/food/stalls.ts):
//   the hawker greets you -> you pick from the menu -> you order in Mandarin (right measure word) ->
//   eat here or takeaway -> how many -> pay what the hawker says -> you get the food (and 气 energy).
// Teach first, strictly: every word appears on a teach card (with audio) before any option uses it;
// the first time, a step is SHOWN, not tested. Every ask still goes through the quiz gate (host.gate).
// Quick on repeat: after you have had a dish twice at a stall, "老样子" (the usual) skips to paying.
// No React here: components/food/OrderLayer.tsx renders `view` and calls the methods below.
import { phrasebook } from '../learn/phrasebook';
import type { QuizDef } from '../game/progression';
import type { AskDef, Line } from '../missions/types';
import { LEX, type LexEntry } from '../learn/lexicon';
import { dishMw, isDrink, MW_USE } from './dishes';
import { hereAsk, hereLine, hereTeachIds, hereWord, orderAsk, orderPhrase, orderTeachIds, payAsk, payTeachIds, priceSay, qtyAsk, qtyLine, qtyTeachIds, totalLine } from './asks';
import type { FoodStall, MenuItem } from './stalls';

export interface OrderHost {
  /** the quiz gate: present() runs once every tested word is taught */
  gate(q: QuizDef, present: () => void): void;
  isTaught(text: string): boolean;
  /** show a word as taught (phrasebook) */
  teach(id: string): void;
  play(hz: string, py?: string): void;
  chime(): void;
  money(): number;
  /** take payment; returns what was actually paid (cents) */
  pay(cents: number): number;
  /** 气 energy, 0..1 scale */
  energy(delta: number): number;
  xp(n: number): void;
  cash(amount: number, label: string): void;
  /** counters kept in the phrasebook store */
  count(key: string): number;
  bump(key: string): number;
  /** after the food is handed over (story hooks, e.g. the 鸡饭 badge) */
  served(stall: FoodStall, dish: string, qty: number): void;
}

export interface TeachWord {
  e: LexEntry;
  note?: string;
}

export type OrderView =
  | { kind: 'menu'; stall: FoodStall; greet: Line; usual: { item: MenuItem; times: number; here: boolean } | null }
  | { kind: 'teach'; stall: FoodStall; step: string; title: string; why: string; phrase: { hz: string; py: string; en: string }; words: TeachWord[]; sayable: boolean; line?: Line }
  | { kind: 'ask'; stall: FoodStall; step: string; ask: AskDef; tries: number; picked: number | null; ok: boolean | null; reply: Line | null; reveal: boolean }
  | { kind: 'pay'; stall: FoodStall; line: Line; cents: number; usual: boolean }
  | { kind: 'served'; stall: FoodStall; dish: LexEntry; qty: number; takeaway: boolean; cents: number; paid: number; qi: number; times: number; first: boolean; line: Line; bonus: number };

class Abort extends Error {}

const GREET: [string, string, string][] = [
  ['你好！要什么？', 'nǐ hǎo! yào shén me?', 'Hello! What would you like?'],
  ['老板，要什么？', 'lǎo bǎn, yào shén me?', 'Boss, what will it be? (hawkers call customers 老板 too)'],
  ['来，吃什么？', 'lái, chī shén me?', 'Come, what are you eating?'],
  ['要吃什么？', 'yào chī shén me?', 'What do you want to eat?'],
];
const GREET_DRINK: [string, string, string][] = [
  ['喝什么？', 'hē shén me?', 'What are you drinking?'],
  ['你好！要喝什么？', 'nǐ hǎo! yào hē shén me?', 'Hello! What would you like to drink?'],
  ['老板，喝什么？', 'lǎo bǎn, hē shén me?', 'Boss, what are you drinking?'],
];
const SERVED: [string, string, string][] = [
  ['好，慢慢吃！', 'hǎo, màn man chī!', 'There you go, enjoy!'],
  ['来，你的！慢慢吃。', 'lái, nǐ de! màn man chī.', "Here, yours! Enjoy."],
  ['好了！小心，很热。', 'hǎo le! xiǎo xīn, hěn rè.', "Done! Careful, it's hot."],
];
const SERVED_DRINK: [string, string, string][] = [
  ['来，你的！', 'lái, nǐ de!', 'Here, yours!'],
  ['好了！慢慢喝。', 'hǎo le! màn man hē.', 'Done! Enjoy.'],
];
const SERVED_PACK: [string, string, string][] = [
  ['好，打包好了。拿好！', 'hǎo, dǎ bāo hǎo le. ná hǎo!', "OK, it's packed. Hold it steady!"],
  ['打包好了，谢谢！', 'dǎ bāo hǎo le, xiè xie!', 'All packed, thank you!'],
];
const USUAL: [string, string, string] = ['老样子？', 'lǎo yàng zi?', 'The usual?'];
const WRONG_ORDER: [string, string, string] = ['啊？你要什么？', 'á? nǐ yào shén me?', "Huh? What do you want?"];
const WRONG_PAY: [string, string, string] = ['不对，再看看。', 'bú duì, zài kàn kan.', "That's not right, look again."];
/** Every fixed hawker line, for the lexicon validator (one syllable per character). */
export const ORDER_LINES = [...GREET, ...GREET_DRINK, ...SERVED, ...SERVED_DRINK, ...SERVED_PACK, USUAL, WRONG_ORDER, WRONG_PAY];

const pick = <T,>(a: T[], seed: number) => a[Math.abs(seed) % a.length];
const E = (id: string) => LEX[id];

/** Energy from one portion: a meal fills you up more than a drink or a snack. */
export function qiFor(d: LexEntry, cents: number) {
  if (isDrink(d)) return 0.1;
  return cents >= 300 ? 0.3 : 0.15;
}

export class OrderRunner {
  view: OrderView | null = null;
  stall: FoodStall | null = null;
  version = 0;
  /** headless checks: no pause after a right answer */
  fast = false;
  private host: OrderHost | null = null;
  private listeners = new Set<() => void>();
  private waiter: { res: (v: number) => void; rej: (e: Error) => void } | null = null;
  private seed = 1;
  private bonus = 0;

  setHost(h: OrderHost) {
    this.host = h;
  }
  subscribe(f: () => void) {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }
  private set(v: OrderView | null) {
    this.view = v;
    this.version++;
    this.listeners.forEach((f) => f());
  }
  get modal() {
    return this.view !== null;
  }

  /** Times you have had this dish here (for "the usual"). */
  timesAt = (stallId: string, dish: string) => this.host?.count(`order:${stallId}:${dish}`) ?? 0;

  open(stall: FoodStall) {
    if (!this.host || this.view) return false;
    this.stall = stall;
    this.seed = (Date.now() / 1000) | 0;
    this.bonus = 0;
    this.run(stall).catch((e) => {
      if (!(e instanceof Abort)) console.error('order error', e);
    });
    return true;
  }

  // ---------------------------------------------------------------- UI calls
  private resolve(v: number) {
    const w = this.waiter;
    this.waiter = null;
    w?.res(v);
  }
  /** menu: pick dish i (-1 = the usual) */
  choose(i: number) {
    if (this.view?.kind !== 'menu') return;
    if (i === -1 && !this.view.usual) return;
    if (i >= 0 && !this.view.stall.menu[i]) return;
    this.resolve(i);
  }
  /** Continue (teach card, pay, served, a revealed answer). */
  cont() {
    const v = this.view;
    if (!v) return;
    if (v.kind === 'teach' || v.kind === 'pay') this.resolve(0);
    else if (v.kind === 'ask' && v.reveal) this.resolve(v.ask.correctIndex);
    else if (v.kind === 'served') {
      this.set(null);
      this.stall = null;
    }
  }
  /** Answer an ask. Wrong answers get a hint and another go; after three the answer is shown. */
  pick(i: number) {
    const v = this.view;
    if (!v || v.kind !== 'ask' || v.ok || v.reveal || !v.ask.options[i]) return;
    const a = v.ask;
    const ok = i === a.correctIndex || Boolean(a.accept?.includes(i));
    if (ok) {
      phrasebook.used(a.options[a.correctIndex].hanzi, v.tries === 0);
      this.set({ ...v, picked: i, ok: true, reply: null });
      this.host?.chime();
      if (v.tries === 0 && a.accept?.length === 0) this.host?.xp(3);
      setTimeout(() => {
        if (this.view?.kind === 'ask' && this.view.ask === a) this.resolve(i);
      }, this.fast ? 0 : 650);
      return;
    }
    const tries = v.tries + 1;
    const r = v.step === 'pay' ? WRONG_PAY : WRONG_ORDER;
    const reply: Line = { who: this.ownerName(), hz: r[0], py: r[1], en: r[2] };
    this.host?.play(r[0], r[1]);
    this.set({ ...v, tries, picked: i, ok: false, reply, reveal: tries >= 3 });
  }
  /** Said it aloud (hold T) and it passed: counts as the right answer, plus a small bonus. */
  saidRight() {
    const v = this.view;
    if (!v) return;
    this.bonus += 3;
    this.host?.cash(3, 'SAID IT');
    if (v.kind === 'ask' && !v.ok) this.pick(v.ask.correctIndex);
    else if (v.kind === 'teach') this.resolve(0);
  }
  /** Walk away (Esc): nothing is paid, nothing lost. */
  quit() {
    if (!this.view) return;
    if (this.view.kind === 'served') return this.cont();
    const w = this.waiter;
    this.waiter = null;
    this.set(null);
    this.stall = null;
    w?.rej(new Abort());
  }

  // ---------------------------------------------------------------- the flow
  private wait(v: OrderView) {
    return new Promise<number>((res, rej) => {
      this.waiter = { res, rej };
      this.set(v);
    });
  }
  private ownerName() {
    const s = this.stall;
    return s ? `${s.owner.en} · ${s.real ? s.en : s.cn || s.en}` : 'Hawker';
  }
  private line(hz: string, py: string, en: string, showEn = true): Line {
    return { who: this.ownerName(), hz, py, en, showEn };
  }
  private untaught(ids: string[]) {
    const h = this.host!;
    return ids.filter((id) => LEX[id] && !h.isTaught(LEX[id].hz));
  }
  /** Show a teach card for these words (those not yet taught); resolves when the player continues. */
  private async teach(stall: FoodStall, step: string, title: string, why: string, phrase: { hz: string; py: string; en: string }, ids: string[], notes: Record<string, string> = {}, sayable = true, line?: Line) {
    const h = this.host!;
    const words = [...new Set(ids)].map((id) => ({ e: E(id), note: notes[id] })).filter((w) => w.e);
    h.play(phrase.hz, phrase.py);
    await this.wait({ kind: 'teach', stall, step, title, why, phrase, words, sayable, line });
    words.forEach((w) => h.teach(w.e.id));
  }
  /** Open an ask through the gate and wait for the answer index. */
  private async ask(stall: FoodStall, step: string, a: AskDef) {
    const h = this.host!;
    await new Promise<void>((res) => h.gate(a, res));
    if (a.line) h.play(a.line.hz, a.line.py);
    return this.wait({ kind: 'ask', stall, step, ask: a, tries: 0, picked: null, ok: null, reply: null, reveal: false });
  }

  private async run(stall: FoodStall) {
    const h = this.host!;
    const seed = this.seed++;
    const drinks = stall.menu.every((m) => isDrink(E(m.dish)));
    const g = pick(drinks ? GREET_DRINK : GREET, seed);
    const greet = this.line(g[0], g[1], g[2]);
    // the usual: the dish you have had most here, at least twice
    let usual: { item: MenuItem; times: number; here: boolean } | null = null;
    for (const it of stall.menu) {
      const n = this.timesAt(stall.id, it.dish);
      // eaten here unless it was taken away more often than not (a tie is eaten here)
      if (n >= 2 && (!usual || n > usual.times)) usual = { item: it, times: n, here: h.count(`pack:${stall.id}:${it.dish}`) * 2 <= n };
    }
    h.play(greet.hz, greet.py);
    const choice = await this.wait({ kind: 'menu', stall, greet, usual });
    if (choice === -1 && usual) return this.usualOrder(stall, usual.item, usual.here);
    const item = stall.menu[choice];
    const d = E(item.dish);
    const mw = dishMw(d);
    const who = this.ownerName();

    // 1. Order it, with the right measure word.
    const phrase = orderPhrase(d.id);
    const oa = orderAsk(stall, d.id, h.isTaught, seed);
    if (this.untaught(orderTeachIds(d.id)).length || !oa) {
      const contrast = orderTeachIds(d.id).find((id) => id !== mw.id && LEX[id]?.cat === 'grammar' && MW_USE[id]);
      await this.teach(stall, 'order', '点菜 · How to order it', 'Say it like this. Tap any word to hear it, or hold T to say it.', phrase, orderTeachIds(d.id), {
        [mw.id]: `Measure word for ${d.en}: ${MW_USE[mw.id] ?? mw.en}.`,
        ...(contrast ? { [contrast]: `Not for ${d.en}: ${MW_USE[contrast]}.` } : {}),
        [d.id]: d.sg ?? d.how ?? d.lit ?? '',
      });
    } else {
      await this.ask(stall, 'order', { ...oa, line: greet });
    }
    h.play(`${phrase.hz.slice(2)}，好！`);

    // 2. Here or takeaway (a free choice).
    const hw = hereWord(d);
    if (this.untaught(hereTeachIds(d)).length)
      await this.teach(stall, 'here', '在这里还是打包 · Here or takeaway?', 'The hawker will ask you this. Learn both answers: either is fine.', { hz: `${hw.hz}还是打包？`, py: `${hw.py} hái shi dǎ bāo?`, en: `${isDrink(d) ? 'Drinking' : 'Eating'} here or takeaway?` }, hereTeachIds(d), {}, false, hereLine(d, who));
    const ha = hereAsk(d.id, who, seed);
    const hi = await this.ask(stall, 'here', ha);
    const takeaway = ha.options[hi]?.hanzi === '打包';

    // 3. How many (a free choice).
    if (this.untaught(qtyTeachIds(d)).length)
      await this.teach(stall, 'qty', `几${mw.hz} · How many?`, 'Numbers come before the measure word. Two of something is 两 liǎng, not 二.', { hz: `几${mw.hz}？`, py: `jǐ ${mw.py}?`, en: 'How many?' }, qtyTeachIds(d), {}, false, qtyLine(d, who));
    const qa = qtyAsk(d.id, who, seed);
    const qi = await this.ask(stall, 'qty', qa);
    const qty = qi + 1;

    // 4. Pay what the hawker says.
    const cents = item.cents * qty;
    await this.payStep(stall, cents, false, seed);
    return this.serve(stall, d, item, qty, takeaway, cents, seed);
  }

  private async payStep(stall: FoodStall, cents: number, usual: boolean, seed: number) {
    const h = this.host!;
    const who = this.ownerName();
    const p = priceSay(cents);
    const pa = usual ? null : payAsk(cents, who, h.isTaught, seed);
    if (this.untaught(payTeachIds(cents)).length) {
      await this.teach(stall, 'pay', '付钱 · Paying', `Prices are said in 块 (dollars) and 毛 (ten cents); the last 毛 is usually dropped.`, { hz: `一共${p.hz}`, py: `yí gòng ${p.py}`, en: `${p.en} altogether` }, payTeachIds(cents), {}, false);
      await this.wait({ kind: 'pay', stall, line: { ...totalLine(cents, who), showEn: true }, cents, usual });
    } else if (pa) {
      await this.ask(stall, 'pay', pa);
    } else {
      h.play(`一共${p.hz}`);
      await this.wait({ kind: 'pay', stall, line: totalLine(cents, who), cents, usual });
    }
  }

  private async usualOrder(stall: FoodStall, item: MenuItem, here: boolean) {
    const h = this.host!;
    const d = E(item.dish);
    const seed = this.seed++;
    h.play(USUAL[0], USUAL[1]);
    await this.payStep(stall, item.cents, true, seed);
    return this.serve(stall, d, item, 1, !here, item.cents, seed);
  }

  private serve(stall: FoodStall, d: LexEntry, item: MenuItem, qty: number, takeaway: boolean, cents: number, seed: number) {
    const h = this.host!;
    const paid = h.pay(cents);
    const before = h.count(`dish:${d.id}`);
    h.bump(`dish:${d.id}`);
    const times = h.bump(`order:${stall.id}:${d.id}`);
    if (takeaway) h.bump(`pack:${stall.id}:${d.id}`);
    h.teach(d.id);
    const qi = h.energy(qiFor(d, item.cents) * qty);
    if (!before) h.xp(5);
    h.chime();
    const L = pick(takeaway ? SERVED_PACK : isDrink(d) ? SERVED_DRINK : SERVED, seed);
    const line = this.line(L[0], L[1], L[2]);
    h.play(line.hz, line.py);
    h.served(stall, d.id, qty);
    this.set({ kind: 'served', stall, dish: d, qty, takeaway, cents, paid, qi, times, first: !before, line, bonus: this.bonus });
  }
}

export const orders = new OrderRunner();
if (typeof window !== 'undefined') (window as unknown as { __orders: OrderRunner }).__orders = orders;
