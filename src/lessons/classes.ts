// 黄老师's one-minute classes (docs/learn/LEARN_UX.md §7). Her fifteen lessons, cut into classes of two
// or three items each, in course order. A class teaches its items at the desk (whiteboard + word card)
// and checks each once, in a format that rotates from class to class. Language-agnostic: a class is
// only lexicon ids; the formats read hz/py/en from the lexicon.
import { LEX } from '../learn/lexicon';
import { phrasebook } from '../learn/phrasebook';
import { LESSONS, lessonTeachIds } from './content';

export type ClassFormat = 'meaning' | 'which' | 'listen';

export interface ClassDef {
  id: string;
  lessonId: string;
  /** the lesson's title, e.g. "Greetings" */
  title: string;
  /** its Chinese name, written on the board */
  cn: string;
  items: string[];
}

/** At most this many items per class (the per-moment budget). */
export const CLASS_MAX = 3;

function chunk(ids: string[]): string[][] {
  // as even as possible, 2-3 per class (7 -> 3 + 2 + 2, 4 -> 2 + 2); one item only if the lesson has one
  const k = Math.max(1, Math.ceil(ids.length / CLASS_MAX));
  const out: string[][] = [];
  let i = 0;
  for (let c = 0; c < k; c++) {
    const n = Math.floor(ids.length / k) + (c < ids.length % k ? 1 : 0);
    out.push(ids.slice(i, i + n));
    i += n;
  }
  return out.filter((x) => x.length);
}

/** Every class, in course order. */
export const CLASSES: ClassDef[] = LESSONS.flatMap((l) => {
  const ids = [...new Set(lessonTeachIds(l).filter((id) => LEX[id]))];
  return chunk(ids).map((items, k) => ({ id: `${l.id}-${k + 1}`, lessonId: l.id, title: l.title, cn: l.cn, items }));
});

/** The next class to take: the first with something you have not been taught yet; else a review class. */
export function nextClass(): ClassDef | null {
  const fresh = CLASSES.find((c) => c.items.some((id) => !phrasebook.word(id)));
  if (fresh) return fresh;
  const due = phrasebook.due().slice(0, CLASS_MAX).map((e) => e.id);
  return due.length ? { id: 'review', lessonId: 'review', title: 'Review', cn: '复习', items: due } : null;
}

/** The check format for the n-th class taken (rotates; no listening check when audio is off). */
export function formatFor(n: number, audioOn: boolean): ClassFormat {
  const all: ClassFormat[] = audioOn ? ['meaning', 'which', 'listen'] : ['meaning', 'which'];
  return all[n % all.length];
}

/** Two wrong options for an item: other taught words, else neighbours in the lexicon. */
export function distractors(id: string, pool: string[]): string[] {
  const known = Object.keys(phrasebook.all()).filter((k) => k !== id && LEX[k] && LEX[k].en !== LEX[id].en);
  const near = pool.filter((k) => k !== id && LEX[k]);
  const cand = [...new Set([...near, ...known])];
  const pick: string[] = [];
  for (const k of cand) {
    if (pick.length >= 2) break;
    if (LEX[k].hz !== LEX[id].hz) pick.push(k);
  }
  return pick;
}
