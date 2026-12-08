// Goals (docs/learn/LEARN_UX.md §6): three small, concrete things to do at a time, each with a real
// reward. Progress comes from counters the game bumps (goals.bump('card')) and from the phrasebook.
// Shown in the journal (J); a quiet notice when one is done.
import { gameEvents } from '../game/gameEvents';
import { progression } from '../game/progression';
import { phrasebook } from './phrasebook';

export type GoalKind = 'card' | 'review' | 'say' | 'class' | 'street' | 'use';

export interface Goal {
  id: string;
  kind: GoalKind;
  title: string;
  need: number;
  /** counter value when the goal was set */
  from: number;
  reward: number;
  street?: string;
}

const TEMPLATES: { kind: GoalKind; title: (n: number) => string; need: number; reward: number }[] = [
  { kind: 'card', title: (n) => `Look closer at ${n} things (Q)`, need: 3, reward: 10 },
  { kind: 'review', title: (n) => `Review ${n} words (J)`, need: 5, reward: 15 },
  { kind: 'class', title: () => 'Take a one-minute class (Z)', need: 1, reward: 20 },
  { kind: 'use', title: (n) => `Use ${n} words in conversation`, need: 4, reward: 15 },
  { kind: 'say', title: () => 'Say a word out loud (T, optional)', need: 1, reward: 10 },
];

const KEY = 'zb-goals';
interface Store {
  counts: Record<string, number>;
  active: Goal[];
  done: number;
  next: number;
}
let st: Store = { counts: {}, active: [], done: 0, next: 0 };
try {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
  if (raw) st = { ...st, ...JSON.parse(raw) };
} catch {
  /* ignore */
}
const subs = new Set<() => void>();
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(st));
  } catch {
    /* ignore */
  }
  subs.forEach((f) => f());
};

function refill() {
  let guard = 0;
  while (st.active.length < 3 && guard++ < 20) {
    const t = TEMPLATES[st.next++ % TEMPLATES.length];
    if (st.active.some((g) => g.kind === t.kind)) continue;
    st.active.push({ id: `g${st.next}`, kind: t.kind, title: t.title(t.need), need: t.need, from: st.counts[t.kind] ?? 0, reward: t.reward });
  }
}
refill();

export const goals = {
  subscribe(f: () => void) {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
  list: () => st.active.map((g) => ({ ...g, have: Math.min(g.need, (st.counts[g.kind] ?? 0) - g.from) })),
  doneCount: () => st.done,
  /** Something happened that goals count. */
  bump(kind: GoalKind, n = 1) {
    st.counts[kind] = (st.counts[kind] ?? 0) + n;
    const finished = st.active.filter((g) => (st.counts[g.kind] ?? 0) - g.from >= g.need);
    if (finished.length) {
      st.active = st.active.filter((g) => !finished.includes(g));
      for (const g of finished) {
        st.done++;
        progression.reward(g.reward, 'GOAL');
        gameEvents.emit({ type: 'notify', title: `Goal done · +$${g.reward}`, body: g.title, hanzi: '好' });
      }
      refill();
    }
    save();
  },
  reset() {
    st = { counts: {}, active: [], done: 0, next: 0 };
    refill();
    save();
  },
};

phrasebook.onUse = () => goals.bump('use');

if (typeof window !== 'undefined') (window as unknown as { __goals: typeof goals }).__goals = goals;
