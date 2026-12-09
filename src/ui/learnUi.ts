// The public API of the learning UI (docs/learn/LEARN_UX.md §3 and "Public API").
//
//   subtitle.say(who, hz, py, en, { target })   a GTA-style line, bottom centre; resolves when read or skipped
//   wordCard.show(anchor, item, { actions })   one word card, centred above a person or thing
//   hint.mark(anchor, { id })                   a small glyph above something worth learning
//   choice.ask(options)                         the rare dialogue choice (at most one per mission)
//   learnUi.busy()                              a card or panel is up: notices and prompts wait
//
// State lives here; LearnUiRoot renders it. Nothing in this file touches React or the DOM, so game
// code (missions, story, lessons) can call it directly.
import type { Anchor } from './anchor';
import { learnSettings } from './settings';
import { listen } from '../services/geminiClient';

// ---------------------------------------------------------------- tiny store
type Listener = () => void;
const subs = new Set<Listener>();
let version = 0;
const emit = () => {
  version++;
  subs.forEach((f) => f());
};
export const learnUiStore = {
  subscribe(f: Listener) {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
  version: () => version,
};

let seq = 0;
const nextId = (p: string) => `${p}-${++seq}`;

// ---------------------------------------------------------------- audio (opt-in only)
/** Play a word's audio. Only ever call this from the player's own click or key press. */
export function hear(hz: string, py?: string) {
  if (learnSettings.get().audio === 'off') return false;
  listen(hz, py).catch(() => undefined);
  return true;
}

// ---------------------------------------------------------------- subtitles
export interface SubtitleOpts {
  /** substrings of `hz` being taught right now (accent underline, pinyin over them) */
  target?: string[];
  /** known substrings that are due for review (thin underline) */
  due?: string[];
  /** the speaker's anchor: Q during the line opens the target's word card above them */
  anchor?: Anchor;
  /** how long the line stays (ms); default from its length */
  ms?: number;
  /** hide the English line for this subtitle (a listening moment) */
  noEnglish?: boolean;
}

export interface SubtitleLine {
  id: string;
  who: string;
  hz: string;
  py: string;
  en: string;
  opts: SubtitleOpts;
  until: number;
  resolve: (how: 'done' | 'skipped') => void;
}

let subLine: SubtitleLine | null = null;
let subTimer: ReturnType<typeof setTimeout> | undefined;
/** Held skip key: lines fast-forward while it is down. */
let ffwd = false;

const readMs = (hz: string, en: string) => Math.max(2200, Math.min(7000, 900 + 190 * [...hz].length + 35 * en.length));

function endLine(how: 'done' | 'skipped') {
  const l = subLine;
  if (!l) return;
  clearTimeout(subTimer);
  subLine = null;
  emit();
  l.resolve(how);
}

export const subtitle = {
  /**
   * Show a line at the bottom centre: speaker in the accent colour, the line in white, English
   * under it. Resolves when it has been on screen long enough to read, or when the player skips it
   * (Enter; Space on foot). Holding the skip key fast-forwards a whole conversation.
   */
  say(who: string, hz: string, py: string, en: string, opts: SubtitleOpts = {}): Promise<'done' | 'skipped'> {
    if (subLine) endLine('skipped');
    return new Promise((resolve) => {
      const ms = ffwd ? 220 : opts.ms ?? readMs(hz, en);
      subLine = { id: nextId('sub'), who, hz, py, en, opts, until: performance.now() + ms, resolve };
      subTimer = setTimeout(() => endLine('done'), ms);
      emit();
    });
  },
  /** Skip the current line (the key handler calls this; tests too). */
  skip() {
    endLine('skipped');
  },
  /** Fast-forward while held (true on key down, false on key up). */
  fastForward(on: boolean) {
    ffwd = on;
    if (on && subLine) endLine('skipped');
  },
  clear() {
    endLine('skipped');
  },
  current: (): SubtitleLine | null => subLine,
};

// ---------------------------------------------------------------- word cards
export interface WordItem {
  hz: string;
  py: string;
  en: string;
  /** lexicon ids this card teaches (callers mark them taught) */
  ids?: string[];
  /** one quiet line above the word: "Uncle is calling out", "On the sign" */
  ctx?: string;
  /** shown when the card is expanded (hold Q): characters and one example */
  more?: { chars?: { c: string; py: string; en: string }[]; example?: { hz: string; py: string; en: string }; note?: string };
  /** a quiet line under the English (a result, a "said it" mark) */
  foot?: string;
}

export interface CardAction {
  /** KeyboardEvent.code, e.g. 'KeyE', 'KeyT' */
  code: string;
  /** keycap label, e.g. 'E' */
  key: string;
  label: string;
  run: () => void;
  /** keep the card open after running (default: close) */
  keep?: boolean;
}

export interface WordCardOpts {
  actions?: CardAction[];
  /** called once when the card closes, for any reason */
  onClose?: () => void;
  /** close when the player is further than this from the anchor (m). Default 14. */
  maxDist?: number;
  /** keys that close it (default Escape and Q) */
  closeCodes?: string[];
  /** a card that teaches (default): Space hears it. False for a plain prompt card. */
  word?: boolean;
  /**
   * World points (e.g. a whiteboard's corners) whose on-screen area the card must never cover: the card
   * docks beside that area instead of above its anchor. Read every frame.
   */
  keepClear?: () => { x: number; y: number; z: number }[];
}

export interface WordCardState {
  id: string;
  anchor: Anchor;
  item: WordItem;
  opts: WordCardOpts;
  expanded: boolean;
}

let card: WordCardState | null = null;

export const wordCard = {
  /** Show one word card above `anchor`; it replaces any card already open. Returns its id. */
  show(anchor: Anchor, item: WordItem, opts: WordCardOpts = {}): string {
    if (card) wordCard.hide();
    card = { id: nextId('card'), anchor, item, opts, expanded: false };
    emit();
    return card.id;
  },
  /** Close the card (or only if it is `id`). */
  hide(id?: string) {
    if (!card || (id && card.id !== id)) return;
    const c = card;
    card = null;
    emit();
    c.opts.onClose?.();
  },
  /** Change the open card's text in place (e.g. a "say it" result in the ctx line). */
  update(patch: Partial<WordItem>, id?: string) {
    if (!card || (id && card.id !== id)) return;
    card = { ...card, item: { ...card.item, ...patch } };
    emit();
  },
  expand(on = true) {
    if (!card) return;
    card = { ...card, expanded: on };
    emit();
  },
  current: (): WordCardState | null => card,
};

// ---------------------------------------------------------------- hints
export interface HintState {
  id: string;
  anchor: Anchor;
  /** keycap shown when the player is near (default 'Q') */
  key?: string;
  /** near distance for the keycap (m), default 4 */
  near?: number;
  /** what it leads to (tests and the journal read this) */
  label?: string;
}

const hints = new Map<string, HintState>();

export const hint = {
  /** Put a small glyph above `anchor`. Re-marking the same id updates it. At most three show at once (nearest). */
  mark(anchor: Anchor, o: { id?: string; key?: string; near?: number; label?: string } = {}): string {
    const id = o.id ?? nextId('hint');
    hints.set(id, { id, anchor, key: o.key, near: o.near, label: o.label });
    emit();
    return id;
  },
  clear(id: string) {
    if (hints.delete(id)) emit();
  },
  /** Remove every hint whose id starts with `prefix` (or all). */
  clearAll(prefix = '') {
    let n = 0;
    for (const k of [...hints.keys()]) if (k.startsWith(prefix)) n += +hints.delete(k);
    if (n) emit();
  },
  list: (): HintState[] => [...hints.values()],
};

// ---------------------------------------------------------------- choice (rare)
export interface ChoiceOpt {
  label: string;
  hz?: string;
  py?: string;
}
let choiceState: { id: string; prompt?: string; options: ChoiceOpt[]; resolve: (i: number) => void } | null = null;

export const choice = {
  /** The one meaningful choice in a mission: 2-3 short options above the subtitle. Esc = -1. */
  ask(options: ChoiceOpt[], prompt?: string): Promise<number> {
    if (choiceState) choiceState.resolve(-1);
    return new Promise((resolve) => {
      choiceState = { id: nextId('choice'), prompt, options, resolve };
      emit();
    });
  },
  pick(i: number) {
    const c = choiceState;
    if (!c) return;
    choiceState = null;
    emit();
    c.resolve(i);
  },
  current: () => choiceState,
};

// ---------------------------------------------------------------- arbiter
const panels = new Set<string>();

export const learnUi = {
  /** A full-screen panel (journal, class) is open: claim it so prompts and notices wait. */
  claim(id: string) {
    panels.add(id);
    emit();
  },
  release(id: string) {
    if (panels.delete(id)) emit();
  },
  /** Something the player is reading is up: a word card, a choice or a panel. Notices wait. */
  busy: () => Boolean(card || choiceState || panels.size),
  panelOpen: () => panels.size > 0,
  /** Is this panel up (e.g. 'class': the teacher's class owns the screen)? */
  claimed: (id: string) => panels.has(id),
};

// Debug and test hook.
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__ui = {
    subtitle,
    wordCard,
    hint,
    choice,
    learnUi,
    settings: learnSettings,
    state: () => ({
      sub: subLine ? { who: subLine.who, hz: subLine.hz, target: subLine.opts.target ?? [] } : null,
      card: card ? { hz: card.item.hz, expanded: card.expanded, actions: (card.opts.actions ?? []).map((a) => a.key) } : null,
      hints: [...hints.keys()],
      choice: choiceState ? choiceState.options.map((o) => o.label) : null,
      prompt: choiceState?.prompt ?? null,
      busy: learnUi.busy(),
    }),
  };
}
