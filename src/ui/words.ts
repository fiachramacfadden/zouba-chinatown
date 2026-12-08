// The word budget: how much English one surface may show at a time, and the tools that keep to it.
//
// Hanzi and pinyin are what the game teaches, so they are not counted here; the budget is for the
// English around them (translations, hints, briefings, results). Anything longer goes behind a tap.
//
//   brief(text, n)        the sentences of `text` that fit in n words, and the rest for "more"
//   window.__words.scan() every visible surface that is over its budget right now (tests read this)
//   window.__words.watch() keeps scanning and remembers the worst offender per surface

/** English words allowed per surface. */
export const BUDGET = {
  /** the translation under one spoken line */
  bubble: 12,
  /** a line of dialogue spoken in English (a subtitle with no hanzi above it) */
  sub: 16,
  /** a hint, a task, the prompt of a question */
  note: 10,
  /** a mission or lesson briefing: one short line */
  brief: 14,
  /** a notice that fades by itself */
  toast: 10,
  /** a result: the reward and the phrases used */
  summary: 25,
  /** everything in English on one card or dock, choices included */
  card: 32,
} as const;
export type BudgetKind = keyof typeof BUDGET;

/** Which elements count as which surface. A `data-words="kind"` attribute does the same by hand. */
const SELECTORS: Record<BudgetKind, string> = {
  bubble: '.zb-bubble-en, .ls-line-en, .zb-sub-en, [data-words="bubble"]',
  sub: '.zb-sub-plain, [data-words="sub"]',
  note: '.zb-note, [data-words="note"]',
  brief: '[data-words="brief"]',
  toast: '.zb-toast, [data-words="toast"]',
  summary: '[data-words="summary"]',
  card: '.zb-dock, .zb-anchor, .ls-side-card, [data-words="card"]',
};

const CJK = /[㐀-䶿一-鿿　-〿＀-￯]+/g;
/** Words of English in a string: hanzi runs are dropped, a token needs a letter or a digit. */
export function countWords(text: string): number {
  let n = 0;
  for (const tok of text.replace(CJK, ' ').split(/\s+/)) if (/[A-Za-z0-9]/.test(tok)) n++;
  return n;
}

const SENTENCE = /[^.!?。！？]+[.!?。！？]+["'”’)]*\s*|[^.!?。！？]+$/g;
/**
 * The opening sentences of `text` that fit in `max` words (always at least the first), and what is
 * left over. The remainder is for a "more" tap, never for the card itself.
 */
export function brief(text: string, max: number = BUDGET.brief): { head: string; rest: string } {
  const parts = text.match(SENTENCE)?.map((s) => s.trim()).filter(Boolean) ?? [text];
  let head = parts[0] ?? '';
  let i = 1;
  while (i < parts.length && countWords(`${head} ${parts[i]}`) <= max) head = `${head} ${parts[i++]}`;
  return { head, rest: parts.slice(i).join(' ') };
}

// ---------------------------------------------------------------- measuring what is on screen
export interface Over {
  kind: BudgetKind;
  words: number;
  max: number;
  text: string;
  where: string;
}

const seen = (el: Element): boolean => {
  const h = el as HTMLElement;
  if (h.checkVisibility && !h.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
  const r = h.getBoundingClientRect();
  if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false;
  for (let p: Element | null = h; p && p !== document.documentElement; p = p.parentElement) if (Number(getComputedStyle(p).opacity) < 0.05) return false;
  return true;
};

/** not English: hanzi, pinyin, key hints, figures set apart */
const SKIP = '[lang^="zh"], [class*="-py"], .zb-py, .zb-k, .zb-key, .zb-keypad, [data-words="skip"], svg, [aria-hidden="true"]';

function englishIn(el: Element): string {
  const out: string[] = [];
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const p = n.parentElement;
    if (!p || p.closest(SKIP) || !n.nodeValue?.trim()) continue;
    if (!seen(p)) continue;
    out.push(n.nodeValue.trim());
  }
  return out.join(' ');
}

const name = (el: Element) => {
  const host = el.closest('[id]');
  return `${host ? '#' + host.id + ' ' : ''}.${[...el.classList].join('.')}`;
};

export function scan(): Over[] {
  const over: Over[] = [];
  for (const kind of Object.keys(SELECTORS) as BudgetKind[]) {
    for (const el of document.querySelectorAll(SELECTORS[kind])) {
      if (!seen(el)) continue;
      const text = englishIn(el);
      const words = countWords(text);
      if (words > BUDGET[kind]) over.push({ kind, words, max: BUDGET[kind], text: text.slice(0, 240), where: name(el) });
    }
  }
  return over;
}

// A test sets sessionStorage.zbWordsWatch = '1' before the page loads: watching then starts by itself
// and what it finds survives a reload, so one run can cover many page loads.
const KEY = 'zbWordsOver';
const worst = new Map<string, Over>();
let timer = 0;
const store = (): Storage | null => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};
const tick = () => {
  let grew = false;
  for (const o of scan()) {
    const key = `${o.kind}|${o.text}`;
    if (!worst.has(key)) {
      worst.set(key, o);
      grew = true;
    }
  }
  if (grew && store()?.getItem('zbWordsWatch')) store()?.setItem(KEY, JSON.stringify([...worst.values()]));
};

if (typeof window !== 'undefined') {
  (window as unknown as { __words: unknown }).__words = {
    budget: BUDGET,
    scan,
    count: countWords,
    brief,
    /** start remembering everything that goes over budget */
    watch(ms = 200) {
      if (!timer) timer = window.setInterval(tick, ms);
      tick();
    },
    /** everything seen over budget since watch() */
    over: () => {
      tick();
      return [...worst.values()];
    },
    clear: () => {
      worst.clear();
      store()?.removeItem(KEY);
    },
  };
  if (store()?.getItem('zbWordsWatch')) {
    try {
      for (const o of JSON.parse(store()?.getItem(KEY) ?? '[]') as Over[]) worst.set(`${o.kind}|${o.text}`, o);
    } catch {
      /* a fresh start */
    }
    timer = window.setInterval(tick, 200);
  }
}
