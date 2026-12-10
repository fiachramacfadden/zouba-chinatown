// Player settings for the learning UI (phone → Settings). Stored in localStorage.

export interface LearnSettings {
  /** voiced lines (Gemini TTS): off, or on ('click', the stored name: lines the game says by itself plus every "hear it") */
  audio: 'off' | 'click';
  /** pinyin in subtitles: only over the underlined target word (default), over the whole line, or never */
  pinyin: 'target' | 'always' | 'never';
  /** English under subtitles */
  english: boolean;
  /** tone colours: off, or on the single target word of a word card */
  tones: 'off' | 'target';
  /** the teacher's occasional "one-minute class?" pop-ins */
  popins: boolean;
  /** key legends: shown the first two times (auto), or always */
  keyHints: 'auto' | 'always';
}

const KEY = 'zb-learn-settings';
const DEFAULTS: LearnSettings = { audio: 'click', pinyin: 'target', english: true, tones: 'off', popins: true, keyHints: 'auto' };

let cur: LearnSettings = { ...DEFAULTS };
try {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
  if (raw) cur = { ...DEFAULTS, ...JSON.parse(raw) };
} catch {
  /* private mode */
}
const subs = new Set<() => void>();

export const learnSettings = {
  get: (): LearnSettings => cur,
  set(p: Partial<LearnSettings>) {
    cur = { ...cur, ...p };
    try {
      localStorage.setItem(KEY, JSON.stringify(cur));
    } catch {
      /* ignore */
    }
    subs.forEach((f) => f());
  },
  subscribe(f: () => void) {
    subs.add(f);
    return () => subs.delete(f);
  },
};

// ---------------------------------------------------------------- first-use key legends
const SEEN = 'zb-key-hints';
let seen: Record<string, number> = {};
try {
  seen = JSON.parse((typeof localStorage !== 'undefined' && localStorage.getItem(SEEN)) || '{}');
} catch {
  seen = {};
}

/** Should the legend for control `id` show? True the first two times (per session start), or always. */
export function wantKeyHint(id: string): boolean {
  if (cur.keyHints === 'always') return true;
  return (seen[id] ?? 0) < 2;
}

/** How many times `id` (a key legend, a phrase's meaning) has been shown. */
export const timesSeen = (id: string) => seen[id] ?? 0;

/** Count one showing of the legend for `id`. */
export function sawKeyHint(id: string) {
  seen[id] = (seen[id] ?? 0) + 1;
  try {
    localStorage.setItem(SEEN, JSON.stringify(seen));
  } catch {
    /* ignore */
  }
}
