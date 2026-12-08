// 我的词典: everything the player has been shown, with spaced repetition (Leitner boxes) in
// localStorage. Also the single source of truth for "has this word been taught?" (see gate.ts).
import { LEX, LEX_BY_HZ, LEXICON, type LexEntry } from './lexicon';
import { hanOf } from './pinyin';

const KEY = 'zouba_phrasebook_v1';
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
/** Wait before the next review, by box (box 0 = just seen). */
export const BOX_WAIT = [5 * MIN, 10 * MIN, DAY, 3 * DAY, 7 * DAY, 21 * DAY];
export const MAX_BOX = 5;

export interface WordState {
  /** times shown (label, card, lesson) */
  seen: number;
  first: number;
  last: number;
  /** Leitner box 0..5 */
  box: number;
  due: number;
  right: number;
  wrong: number;
  /** times said aloud and passed */
  said: number;
}

export type Mastery = 'new' | 'learning' | 'familiar' | 'mastered';
export const masteryOf = (w?: WordState): Mastery => (!w ? 'new' : w.box >= MAX_BOX ? 'mastered' : w.box >= 3 ? 'familiar' : w.box >= 1 ? 'learning' : 'new');
/** One hue (the UI amber), brighter with mastery: progress reads at a glance without a rainbow. */
export const MASTERY_COLOR: Record<Mastery, string> = { new: 'rgba(255,255,255,0.28)', learning: 'rgba(242,179,61,0.45)', familiar: 'rgba(242,179,61,0.72)', mastered: '#F2B33D' };

interface Store {
  v: 1;
  words: Record<string, WordState>;
  /** taught strings that are not lexicon headwords (legacy quiz phrases, overheard lines) */
  extra: string[];
  said: number;
  settings: { autoplay: boolean; hints: boolean };
  missions: Record<string, number>;
  ranks: number[];
}

function load(): Store {
  const blank: Store = { v: 1, words: {}, extra: [], said: 0, settings: { autoplay: true, hints: true }, missions: {}, ranks: [] };
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (!raw) return blank;
    const s = JSON.parse(raw) as Store;
    return { ...blank, ...s, settings: { ...blank.settings, ...(s.settings ?? {}) } };
  } catch {
    return blank;
  }
}

let store = load();
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
function changed() {
  version++;
  listeners.forEach((l) => l());
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      localStorage.setItem(KEY, JSON.stringify(store));
    } catch {
      /* storage full or blocked */
    }
  }, 400);
}
let version = 0;
let extraSet = new Set(store.extra);

export interface SeenResult {
  id: string;
  isNew: boolean;
}

export const phrasebook = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  version: () => version,
  get settings() {
    return store.settings;
  },
  setSetting<K extends keyof Store['settings']>(k: K, v: Store['settings'][K]) {
    store.settings = { ...store.settings, [k]: v };
    changed();
  },
  word: (id: string): WordState | undefined => store.words[id],
  all: () => store.words,
  count: () => Object.keys(store.words).length,
  saidTotal: () => store.said,

  /** The player was shown this word (label, inspect card, lesson). Returns whether it is new. */
  markSeen(id: string, now = Date.now()): SeenResult | null {
    if (!LEX[id]) return null;
    const w = store.words[id];
    if (w) {
      w.seen++;
      w.last = now;
      changed();
      return { id, isNew: false };
    }
    store.words[id] = { seen: 1, first: now, last: now, box: 0, due: now + BOX_WAIT[0], right: 0, wrong: 0, said: 0 };
    changed();
    return { id, isNew: true };
  },

  /** Record that a string was taught outside the lexicon (an errand phrase, an overheard line). */
  markTaughtText(text: string) {
    const t = hanOf(text).join('');
    if (!t) return;
    const e = LEX_BY_HZ[t];
    if (e) {
      if (!store.words[e.id]) this.markSeen(e.id);
      return;
    }
    if (extraSet.has(t)) return;
    store.extra.push(t);
    extraSet = new Set(store.extra);
    changed();
  },

  /**
   * A word was USED (answered in a mission, an order, a lesson or a quiz): recycling for spacing.
   * Due words count as a review; a miss always counts; a correct use before it is due is only an
   * encounter (so boxes do not jump early). Only words already taught are touched.
   */
  used(text: string, ok: boolean, now = Date.now()) {
    const t = hanOf(text).join('');
    let any = false;
    let i = 0;
    while (i < t.length) {
      let j = Math.min(t.length, i + 8);
      while (j > i && !LEX_BY_HZ[t.slice(i, j)]) j--;
      if (j === i) {
        i++;
        continue;
      }
      const id = LEX_BY_HZ[t.slice(i, j)].id;
      const w = store.words[id];
      if (w) {
        any = true;
        if (!ok || w.due <= now) this.review(id, ok, now);
        else {
          w.seen++;
          w.last = now;
          changed();
        }
      }
      i = j;
    }
    if (any && ok) this.onUse?.();
  },
  /** Set by the goals module: a taught word was used correctly. */
  onUse: undefined as undefined | (() => void),

  /** A review answer. Right moves up a box, wrong goes back to box 1 (never below). */
  review(id: string, ok: boolean, now = Date.now()) {
    const w = store.words[id] ?? (this.markSeen(id, now), store.words[id]);
    if (!w) return null;
    const before = masteryOf(w);
    if (ok) {
      w.right++;
      w.box = Math.min(MAX_BOX, w.box + 1);
    } else {
      w.wrong++;
      w.box = 1;
    }
    w.due = now + BOX_WAIT[w.box];
    w.last = now;
    changed();
    return { before, after: masteryOf(w) };
  },

  /** Queue a word for an early review ("Quiz me later"). */
  queue(id: string, inMs = 2 * MIN) {
    const w = store.words[id] ?? (this.markSeen(id), store.words[id]);
    if (!w) return;
    w.due = Math.min(w.due, Date.now() + inMs);
    changed();
  },

  markSaid(id: string) {
    const w = store.words[id] ?? (this.markSeen(id), store.words[id]);
    if (!w) return 0;
    const first = w.said === 0;
    w.said++;
    store.said++;
    changed();
    return first ? store.said : 0;
  },

  due(now = Date.now()): LexEntry[] {
    return Object.entries(store.words)
      .filter(([, w]) => w.due <= now)
      .sort((a, b) => a[1].due - b[1].due)
      .map(([id]) => LEX[id])
      .filter(Boolean);
  },
  dueCount(now = Date.now()) {
    let n = 0;
    for (const w of Object.values(store.words)) if (w.due <= now) n++;
    return n;
  },

  /** Has this text been taught? A headword, a legacy phrase, or a run of taught words. */
  isTaughtText(text: string, also?: (w: string) => boolean) {
    const t = hanOf(text).join('');
    if (!t) return true;
    const one = (w: string) => extraSet.has(w) || Boolean(LEX_BY_HZ[w] && store.words[LEX_BY_HZ[w].id]) || Boolean(also?.(w));
    return one(t) || coversWithTaught(t, one);
  },

  missionCount: (id: string) => store.missions[id] ?? 0,
  bumpMission(id: string, n = 1) {
    store.missions[id] = (store.missions[id] ?? 0) + n;
    changed();
    return store.missions[id];
  },
  rankReached(r: number) {
    if (store.ranks.includes(r)) return false;
    store.ranks.push(r);
    changed();
    return true;
  },

  /** Testing: wipe everything. */
  reset() {
    store = { v: 1, words: {}, extra: [], said: 0, settings: store.settings, missions: {}, ranks: [] };
    extraSet = new Set();
    changed();
  },
};

/** Greedy longest-match: can `s` be split entirely into taught words? */
function coversWithTaught(s: string, taught: (w: string) => boolean): boolean {
  if (!s) return false;
  const memo = new Map<number, boolean>();
  const go = (i: number): boolean => {
    if (i === s.length) return true;
    if (memo.has(i)) return memo.get(i)!;
    let ok = false;
    for (let j = Math.min(s.length, i + 8); j > i && !ok; j--) if (taught(s.slice(i, j)) && go(j)) ok = true;
    memo.set(i, ok);
    return ok;
  };
  return go(0);
}

export const lexiconSize = () => LEXICON.length;

// ---------------------------------------------------------------- review questions

export type QKind = 'recognise' | 'recall' | 'listen';
export interface ReviewQ {
  id: string;
  kind: QKind;
  entry: LexEntry;
  options: LexEntry[];
  correct: number;
}

/** Build a review question for a SEEN word; distractors are other seen words (same category first). */
export function reviewQuestion(id: string, kind: QKind, seed = Math.random()): ReviewQ | null {
  const entry = LEX[id];
  if (!entry || !store.words[id]) return null;
  const seen = Object.keys(store.words).map((k) => LEX[k]).filter((e) => e && e.id !== id && e.en !== entry.en && e.hz !== entry.hz);
  const pool = [...seen.filter((e) => e.cat === entry.cat), ...seen.filter((e) => e.cat !== entry.cat)];
  // Only words the player has been shown may appear, as target or as distractor.
  if (!pool.length) return null;
  const rnd = mulberry(seed * 1e9);
  const picks: LexEntry[] = [];
  for (const e of pool.slice(0, 10).sort(() => rnd() - 0.5)) if (picks.length < 3 && !picks.some((p) => p.en === e.en)) picks.push(e);
  const options = [entry, ...picks].sort(() => rnd() - 0.5);
  return { id, kind, entry, options, correct: options.indexOf(entry) };
}

function mulberry(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Dev hook for headless checks.
if (typeof window !== 'undefined') (window as unknown as { __phrasebook: typeof phrasebook }).__phrasebook = phrasebook;
