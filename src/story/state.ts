// What the 红乐 storyline remembers between sessions: the polite-refusal score (every 这个不能说, 不方便,
// 以后再说吧 or 不太清楚 given to a "state secret" or a nosy question) and whether the fiction notice has
// been read. The score is what 红乐 quotes in the finale: 你说了 N 次"这个不能说"。你及格了。
const KEY = 'zouba-story-v1';

interface S {
  refusals: number;
  /** where each refusal was given (mission id + ask id), so a replay does not count the same one twice */
  log: string[];
  notice: boolean;
}

let s: S = { refusals: 0, log: [], notice: false };
try {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
  if (raw) s = { ...s, ...JSON.parse(raw) };
} catch {
  /* private mode: the story still plays, it just forgets */
}
const save = () => {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
};

export const storyState = {
  get refusals() {
    return s.refusals;
  },
  /** count a polite refusal (once per place it was given) */
  refuse(where: string) {
    if (s.log.includes(where)) return false;
    s.log.push(where);
    s.refusals++;
    save();
    return true;
  },
  noticeSeen: () => s.notice,
  markNotice() {
    s.notice = true;
    save();
  },
  /** tests and the debug hook */
  reset() {
    s = { refusals: 0, log: [], notice: false };
    save();
  },
  set(n: number) {
    s.refusals = n;
    save();
  },
};

const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const DIGITS_PY = ['líng', 'yī', 'èr', 'sān', 'sì', 'wǔ', 'liù', 'qī', 'bā', 'jiǔ'];
/** 1..99 in characters and pinyin, as said when counting times (两 for 2 on its own: 两次). */
export function countSay(n: number): { hz: string; py: string } {
  n = Math.max(1, Math.min(99, Math.round(n)));
  if (n === 2) return { hz: '两', py: 'liǎng' };
  if (n < 10) return { hz: DIGITS[n], py: DIGITS_PY[n] };
  const t = Math.floor(n / 10), u = n % 10;
  const hz = (t > 1 ? DIGITS[t] : '') + '十' + (u ? DIGITS[u] : '');
  const py = [t > 1 ? DIGITS_PY[t] : '', 'shí', u ? DIGITS_PY[u] : ''].filter(Boolean).join(' ');
  return { hz, py };
}
