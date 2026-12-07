// Lesson progress, settings and spaced-encounter counts, in localStorage (zouba_lessons_v1).
// An "encounter" is any time a word is heard, read, taught or used in a lesson, tour stop, errand,
// overheard line, radio segment or review. Only encounters at least SPACING apart count towards the
// 8+ spaced encounters the course aims for per core word (see DESIGN.md, the audit).
const KEY = 'zouba_lessons_v1';
export const SPACING = 10 * 60_000;

export type SubMode = 'all' | 'hzpy' | 'hz' | 'off';
export type LabelMode = 'stop' | 'look' | 'always';

interface Store {
  v: 1;
  done: Record<string, number>;
  /** lessons started but not finished */
  started: Record<string, number>;
  tourStop: number;
  tourDone: number;
  errandsDone: Record<string, number>;
  /** the first-steps opening has been shown (or skipped) */
  opened: boolean;
  /** word id -> recent encounter times (spaced ones only, newest last, capped) */
  enc: Record<string, number[]>;
  /** all encounters including unspaced, for the course map */
  raw: Record<string, number>;
  settings: { subs: SubMode; radio: boolean; labels: LabelMode; nudges: boolean; smart: boolean };
  /** first-try correct / asked, across lessons */
  asked: number;
  firstTry: number;
  heardIds: string[];
}

const blank = (): Store => ({ v: 1, done: {}, started: {}, tourStop: 0, tourDone: 0, errandsDone: {}, opened: false, enc: {}, raw: {}, settings: { subs: 'all', radio: true, labels: 'stop', nudges: true, smart: true }, asked: 0, firstTry: 0, heardIds: [] });

function load(): Store {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (!raw) return blank();
    const s = JSON.parse(raw) as Partial<Store>;
    const b = blank();
    return { ...b, ...s, settings: { ...b.settings, ...(s.settings ?? {}) } } as Store;
  } catch {
    return blank();
  }
}

let s = load();
let version = 0;
const ls = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
function changed() {
  version++;
  ls.forEach((f) => f());
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* storage blocked */
    }
  }, 300);
}

export const lessonStore = {
  subscribe(f: () => void) {
    ls.add(f);
    return () => ls.delete(f);
  },
  version: () => version,
  get state(): Readonly<Store> {
    return s;
  },
  get settings() {
    return s.settings;
  },
  set<K extends keyof Store['settings']>(k: K, v: Store['settings'][K]) {
    s.settings = { ...s.settings, [k]: v };
    changed();
  },
  isDone: (id: string) => Boolean(s.done[id]),
  markStarted(id: string) {
    s.started[id] = Date.now();
    changed();
  },
  markDone(id: string) {
    s.done[id] = (s.done[id] ?? 0) + 1;
    delete s.started[id];
    changed();
  },
  setOpened() {
    s.opened = true;
    changed();
  },
  setTour(stop: number, finished = false) {
    s.tourStop = stop;
    if (finished) s.tourDone++;
    changed();
  },
  errandDone(id: string) {
    s.errandsDone[id] = (s.errandsDone[id] ?? 0) + 1;
    changed();
  },
  answered(firstTry: boolean) {
    s.asked++;
    if (firstTry) s.firstTry++;
    changed();
  },
  heard(id: string) {
    if (s.heardIds.includes(id)) return;
    s.heardIds.push(id);
    changed();
  },
  /** Count an encounter with these words (spaced ones are what the audit cares about). */
  encounter(ids: string[], now = Date.now()) {
    let any = false;
    for (const id of ids) {
      s.raw[id] = (s.raw[id] ?? 0) + 1;
      const list = (s.enc[id] ??= []);
      if (!list.length || now - list[list.length - 1] >= SPACING) {
        list.push(now);
        if (list.length > 24) list.shift();
      }
      any = true;
    }
    if (any) changed();
  },
  spaced: (id: string) => s.enc[id]?.length ?? 0,
  /** Testing: wipe everything. */
  reset() {
    s = blank();
    changed();
  },
};

if (typeof window !== 'undefined') (window as unknown as { __lessonStore: typeof lessonStore }).__lessonStore = lessonStore;
