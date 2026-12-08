// Side missions and the 红乐 story: action first. The dialogue plays as GTA-style subtitles while you
// drive, walk and carry; 1-3 new items per mission are taught in place (a word card above the person or
// thing) at the moment they are needed, then used as a tool. At most one brief choice per mission.
// See content.ts / interiors/missions.ts / story/missions.ts for the scripts and runner.ts for the API.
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

/** Where a word card sits: above a spot's person or thing (followed live), or a fixed point. */
export type Anchor = { spot: string } | (Pt & { h?: number });

/** One scene of a mission: the lines it can say and what it teaches. Declared as data so the
 *  scene-novelty audit (tools/scene-novelty.ts) can check every scene is >= 90% known material. */
export interface Scene {
  lines: Line[];
  /** lexicon ids taught in this scene (<= 3) */
  teach?: string[];
  /** this scene holds the mission's one choice */
  choice?: boolean;
}

/** An option of a choice: the label shown (hanzi and/or English) and, for wrong ones, the reply. */
export interface ChoiceOpt {
  hz: string;
  py?: string;
  en: string;
  right?: boolean;
  reply?: Line;
}
/** A brief choice, bottom-centre above the subtitle. Goes through the quiz gate when it tests words. */
export interface ChoiceDef {
  id: string;
  prompt: string;
  options: ChoiceOpt[];
  /** the words it tests (gate). Empty: a pure action choice (who gets the printout), never gated. */
  tests: string[];
  hint?: string;
}

/** A one-key action: say a word as you do the thing (T), hand something over (E). */
export interface PromptDef {
  key: 'KeyT' | 'KeyE';
  /** verb on the keycap line, e.g. "Say" */
  verb: string;
  hz: string;
  py?: string;
  en: string;
  /** recall-first: show the English cue, reveal the hanzi only when pressed */
  recall?: boolean;
  ms?: number;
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
  /** the nearest car you could take (parked or in traffic), for a "get a car" objective */
  nearCar(): Pt | null;
  /** walking height at a point (for anchoring word cards) */
  groundY(x: number, z: number): number;
  /** a free point near p: nobody standing within r metres (the player is never placed inside a person) */
  clear(p: Pt, r?: number): Pt;
}

export interface MissionCtx {
  host: MissionHost;
  /** true on a retry or a replay: the intro was already shown */
  replay: boolean;
  /** a subtitle (non-blocking for the player: the game keeps running). Resolves after its reading time;
   *  Enter skips it, holding Enter fast-forwards. */
  line(l: Line): Promise<void>;
  /** play a scene's lines in order */
  play(lines: Line[]): Promise<void>;
  /** walk-and-talk: lines in the background while the script waits on the action; stop() cuts them */
  chatter(lines: Line[], gapMs?: number): { stop(): void; done: Promise<void> };
  /** a word card above the speaker or thing, at the moment it is needed (marks it taught) */
  teach(id: string, at?: Anchor | null): Promise<void>;
  /** the mission's one brief choice */
  choose(c: ChoiceDef): Promise<{ index: number; firstTry: boolean }>;
  /** a one-key action prompt; true when pressed in time */
  prompt(p: PromptDef): Promise<boolean>;
  /** type a code on the keypad (digit keys); true when the typed code matches */
  keypad(code: string, ms?: number): Promise<boolean>;
  /** @deprecated old modal ask (kept for types only; nothing calls it now) */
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
  /** one-line pitch on the briefing (one sentence) */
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
  /** the 1-3 lexicon ids this mission teaches, in place (never up front) */
  teach: string[];
  /** known lexicon ids the mission uses as tools (recycled): each must come from needs or an earlier mission */
  uses?: string[];
  /** the scenes' lines, as data, for the scene-novelty audit */
  scenes?: Record<string, Scene>;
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
