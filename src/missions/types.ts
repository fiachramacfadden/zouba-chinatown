// Side missions: small optional story beats that use the words you have been taught, teach the next
// ones in context first, and pay out cash, respect (面子) and a badge. See content.ts for the six
// missions and runner.ts for how a mission script talks to the UI and the game.
import type { QuizDef, QuizOption } from '../game/progression';

/** Something a person says. English is hidden when understanding it is the point of the next ask. */
export interface Line {
  who: string;
  hz: string;
  py: string;
  en: string;
  /** show the English under the line (default true) */
  showEn?: boolean;
}

/** A sign the ask is about: an LTA bus-stop route board, or a bus's LED destination sign. */
export type Board =
  | { kind: 'route'; stop: string; rows: { no: string; dest: string }[] }
  | { kind: 'led'; no: string; dest: string }
  | { kind: 'notes' };

/** One question in a mission. Always opened through the quiz gate (App.openQuiz). */
export interface AskDef extends QuizDef {
  /** the line the ask answers */
  line?: Line;
  /** shown after a first wrong answer */
  hint: string;
  /** other indexes that also count as right (a free choice between two taught answers) */
  accept?: number[];
  /** the right option can be said aloud (hold T) instead of picked */
  sayable?: boolean;
  board?: Board;
  /** what the other person says back for each option (index -> line), for wrong ones mostly */
  replies?: Record<number, Line>;
}

export interface MissionReward {
  cash: number;
  /** 面子 respect, 0..1 scale like progression.face */
  face: number;
  xp: number;
  badge: string;
}

export interface Pt {
  x: number;
  z: number;
}

/** The game side a mission script can use (implemented in App). */
export interface MissionHost {
  tel(): { x: number; z: number; yaw: number; speedKmh: number; isDriving: boolean; drivingVehicleId: string | null };
  spotXZ(id: string): Pt | null;
  /** Gate + present: the ONE way a quiz opens. Calls present() once every tested word is taught. */
  gate(q: QuizDef, present: () => void): void;
  play(hz: string, py?: string): void;
  chime(): void;
  /** start a taxi fare to a destination id (App FARE_DESTS); done(true) when paid, done(false) if lost */
  fare(destId: string, done: (ok: boolean) => void): boolean;
  follow(spotId: string | null): void;
  policeNear(r: number): boolean;
  wanted(stars: number, why: string): void;
  stars(): number;
  stopCar(): void;
  /** hand the police stop (BUSTED) back to the game: ok = let off with a warning */
  resolveBusted(ok: boolean): void;
  react(target: string, mood: 'wave' | 'snub' | 'laugh', ms?: number): void;
}

export interface MissionCtx {
  host: MissionHost;
  /** true on a retry or a replay: the intro was already shown */
  replay: boolean;
  line(l: Line): Promise<void>;
  ask(a: AskDef): Promise<{ index: number; firstTry: boolean }>;
  objective(text: string, target?: (Pt & { caption: string }) | null, hl?: string): void;
  callout(c: Callout | null): void;
  until(pred: () => boolean, timeoutMs?: number): Promise<boolean>;
  sleep(ms: number): Promise<void>;
  fail(reason: string): never;
  /** a word tested by doing (a callout obeyed): understood first time or not */
  heard(hz: string, understood: boolean): void;
  /** a bonus earned along the way (shown on the summary, paid at the end) */
  bonus(label: string, cash: number): void;
  /** the police stop happened while this mission wanted to handle it */
  busted(): boolean;
}

/** A loudspeaker or radio line during a drive. `audioOnly`: heard, not shown (no words on screen while driving). */
export interface Callout {
  hz: string;
  py: string;
  en: string;
  showEn: boolean;
  note?: string;
  /** who is speaking (default the police loudspeaker) */
  who?: string;
  audioOnly?: boolean;
}

/** A full-screen notice shown (and read aloud) before a mission's intro card until it has been read once. */
export interface MissionNotice {
  title: string;
  body: string[];
  cn: string;
  py: string;
}

export interface MissionDef {
  id: string;
  /** short Chinese name, e.g. 点鸡饭 */
  cn: string;
  py: string;
  title: string;
  /** one-line pitch on the intro card */
  blurb: string;
  /** minimap / marker glyph */
  glyph: string;
  /** who gives it (for the card) */
  giver: string;
  /** where it starts: a spot (npc, stall or a parked car, followed live) */
  startSpot: string;
  /** start radius (m) */
  radius: number;
  /** story unlock: badges you need (words learned in Act 1) */
  needs: string[];
  /** where the needs come from, in plain words, for the phrasebook list */
  unlockHint: string;
  /** lexicon ids taught on the intro card, before any ask. Every word an ask tests is in here. */
  teach: string[];
  reward: MissionReward;
  /** every ask the mission can open (all variants), for the quiz-gate proof */
  asks(): (AskDef | QuizDef)[];
  run(ctx: MissionCtx): Promise<void>;
  /** story missions (src/story): chapter number, shown on the card */
  story?: number;
  /** shown before the intro the first time (the storyline's fiction notice) */
  notice?: MissionNotice;
  /** the mission handles a police stop itself (the chase, the van) */
  handlesBust?: boolean;
}

export const opt = (hanzi: string, pinyin: string, english: string): QuizOption => ({ hanzi, pinyin, english });
