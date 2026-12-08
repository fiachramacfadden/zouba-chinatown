// The lesson course: authored lessons with the teacher (pre-teach → model → task in the world →
// debrief), a guided walking tour, phone errands, and listening content. Every question goes
// through the quiz gate (src/learn/gate.ts via the host), and every question only tests words the
// same activity has just taught or an earlier unit taught (proved by scripts/test-quiz-gate.ts).
import type { QuizDef, QuizOption } from '../game/progression';

/** A line someone says. `en` is shown unless hiding it is the point (a listening check). */
export interface Line {
  who: string;
  hz: string;
  py: string;
  en: string;
  showEn?: boolean;
}

/** An ask inside an activity. Always opened through the host gate. */
export interface Ask extends QuizDef {
  /** the line being answered (shown above the options) */
  line?: Line;
  /** shown after a wrong answer */
  hint: string;
  /** other indexes that also count as right */
  accept?: number[];
  /** what the other person says back to each option index */
  replies?: Record<number, Line>;
}

/** One beat of an in-world exchange (at a stall, with a driver, at a temple door). */
export type Beat = { line: Line } | { ask: () => Ask };

export interface Pt {
  x: number;
  z: number;
}

/** Where a task happens: a named spot (followed live) or a fixed point. */
export type Place = { spot: string; caption: string; r?: number } | { at: Pt; caption: string; r?: number };

export type Task =
  /** walk (or drive) there */
  | {
      kind: 'reach';
      place: Place;
      text: string;
      hl?: string;
      /** an unasked-for task (the opening): the objective line shows for a few seconds and then
       *  fades, with no word sheet; the map marker stays until you get there */
      brief?: boolean;
    }
  /** go there, then a short exchange with someone */
  | { kind: 'talk'; place: Place; text: string; hl?: string; who: string; beats: Beat[] }
  /** play one of the side missions (src/missions) to the end */
  | { kind: 'mission'; mission: string; text: string; hl?: string; /** badges the mission needs; taught now if missing */ needs: string[] };

export type UnitId = 'U0' | 'U1' | 'U2' | 'U3' | 'U4' | 'U5' | 'U6' | 'U7' | 'U8' | 'U9';

/** What the player is doing; "a lesson about what I'm doing now" matches on these. */
export type Ctx = 'start' | 'maxwell' | 'kopi' | 'stall' | 'driving' | 'taxi' | 'bus' | 'busstop' | 'shop' | 'souvenir' | 'temple' | 'lost' | 'mrt' | 'street' | 'police';

export interface LessonDef {
  id: string;
  unit: UnitId;
  cn: string;
  py: string;
  title: string;
  /** "By the end you can…" */
  cando: string;
  /** contexts this lesson is about */
  ctx: Ctx[];
  /** lessons that should come first (soft: shown as "best after") */
  after?: string[];
  /** the teacher's opening, in English with a little Mandarin, 1-2 sentences */
  intro: string;
  /** a short scene to listen to first (comprehensible input before any teaching) */
  model: Line[];
  /** lexicon ids taught on chunk cards, in order (3-6 cards; an array is one card, e.g. 1-10) */
  teach: (string | string[])[];
  /** words reused from earlier units (counted as encounters; must already be in the lexicon) */
  reuse?: string[];
  /** one language-focus note: grammar, tones or Singapore usage */
  focus: { title: string; body: string; examples?: [string, string, string][]; /** extra words taught on the focus card */ words?: string[] };
  /** quick checks right after teaching (no stakes) */
  checks: () => Ask[];
  task: Task;
  debrief: {
    /** what a local would actually say, and why */
    locals: Line[];
    note: string;
  };
}

export interface TourStop {
  id: string;
  place: Place;
  cn: string;
  py: string;
  title: string;
  /** the teacher's story, in simple Mandarin with support (2-3 short lines) */
  story: Line[];
  /** one or two sentences of background in English (history, accurately) */
  background: string;
  teach: string[];
  /** the small task at this stop */
  ask: () => Ask;
}

export interface TourDef {
  id: string;
  cn: string;
  py: string;
  title: string;
  blurb: string;
  /** lessons that should be done first (the tour reuses their words) */
  after: string[];
  stops: TourStop[];
}

export interface ErrandDef {
  id: string;
  /** contact name, e.g. 妈妈 Mum */
  from: string;
  fromCn: string;
  /** the text message, in Mandarin (taught words, plus `teach`; always shown with pinyin and English) */
  msg: Line;
  /** lessons whose words the errand uses (offered only after these) */
  after: string[];
  /** one or two new words the message itself introduces (taught on the message card) */
  teach?: string[];
  /** words the errand uses (all must be taught by `after` or `teach`) */
  uses: string[];
  /** the job */
  task: Task;
  /** optional: come back / meet someone after */
  then?: Task;
  /** the reply text when it is done */
  done: Line;
  reward: number;
}

export interface Segment {
  id: string;
  /** who is talking (DJ, an ad, two aunties) */
  lines: Line[];
  /** words it recycles (for encounter counts) */
  uses: string[];
}

export const opt = (hanzi: string, pinyin: string, english: string): QuizOption => ({ hanzi, pinyin, english });
export const L = (who: string, hz: string, py: string, en: string, showEn = true): Line => ({ who, hz, py, en, showEn });
