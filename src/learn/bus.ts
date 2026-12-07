// Small event bus between the game flow (App) and the learning layer UI.
import type { LexEntry } from './lexicon';

export interface LessonWord {
  hz: string;
  py: string;
  en: string;
  entry?: LexEntry;
}
export interface Lesson {
  title: string;
  /** "Learn these first" context, e.g. the quiz that is waiting */
  why: string;
  words: LessonWord[];
  /** Continue: runs after the player has read the words (opens the waiting quiz, if any) */
  then?: () => void;
}

type L = (l: Lesson | null) => void;
const ls = new Set<L>();
let current: Lesson | null = null;

export const learnBus = {
  lesson(l: Lesson) {
    current = l;
    ls.forEach((f) => f(l));
  },
  close() {
    current = null;
    ls.forEach((f) => f(null));
  },
  on(f: L) {
    ls.add(f);
    return () => ls.delete(f);
  },
  current: () => current,
  /** Inspect card / review / lesson open (App treats this like a card being open). */
  panelOpen: false,
  /** Start a review session (set by the learning layer). */
  startReview: () => {},
};
