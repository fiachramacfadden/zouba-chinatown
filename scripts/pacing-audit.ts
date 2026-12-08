// Pacing audit (docs/learn/LEARN_UX.md §5): how many NEW items each learning moment introduces.
// The budget is at most 3 new items per moment, introduced in context, and lines that are at least
// 90% known. Walks the content in the order a player meets it: the teacher's lessons, side missions,
// then the 红乐 chapters. An item is "new" the first time any moment teaches it.
//
//   npx tsx scripts/pacing-audit.ts            report
//   npx tsx scripts/pacing-audit.ts --strict   exit 1 if any moment is over budget
//   npx tsx scripts/pacing-audit.ts --json     machine-readable
import { LEX, LEX_BY_HZ } from '../src/learn/lexicon';
import { hanOf } from '../src/learn/pinyin';
import { LESSONS, lessonLines } from '../src/lessons/content';
import { MISSIONS } from '../src/missions/content';
import { STORY_MISSIONS } from '../src/story/missions';

export const BUDGET = 3;
export const KNOWN_TARGET = 0.9;
/** Taught before any moment: the opening word and the words every player meets in the first minute. */
const BASICS = ['zou', 'zouba'];

interface Moment {
  source: 'lesson' | 'lesson-step' | 'mission' | 'story';
  id: string;
  title: string;
  teach: string[];
  fresh: string[];
  /** share of lexicon words in the moment's lines that are known by then (lessons only) */
  known?: number;
  over: boolean;
}

/** Lexicon ids in a string (greedy longest match). */
function idsIn(hz: string): string[] {
  const s = hanOf(hz).join('');
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    let j = Math.min(s.length, i + 8);
    while (j > i && !LEX_BY_HZ[s.slice(i, j)]) j--;
    if (j === i) {
      i++;
      continue;
    }
    out.push(LEX_BY_HZ[s.slice(i, j)].id);
    i = j;
  }
  return out;
}

export function audit(): Moment[] {
  const known = new Set(BASICS.filter((id) => LEX[id]));
  const out: Moment[] = [];
  const take = (source: Moment['source'], id: string, title: string, teach: string[], lines: string[] = []) => {
    const t = [...new Set(teach.filter((x) => LEX[x]))];
    const fresh = t.filter((x) => !known.has(x));
    // known share is measured as the player meets the lines: after this moment's own teaching
    t.forEach((x) => known.add(x));
    let k: number | undefined;
    if (lines.length) {
      const words = lines.flatMap(idsIn);
      k = words.length ? words.filter((w) => known.has(w)).length / words.length : 1;
    }
    out.push({ source, id, title, teach: t, fresh, known: k, over: fresh.length > BUDGET });
  };

  for (const l of LESSONS) {
    // each teach step is a moment; the lesson's lines are checked once all its steps have taught
    const steps = l.teach.map((t) => (Array.isArray(t) ? t : [t]));
    steps.forEach((ids, i) => take('lesson-step', `${l.id}#${i + 1}`, `${l.id} step ${i + 1}`, ids));
    take('lesson', l.id, l.id, l.focus.words ?? [], lessonLines(l).map((x) => x.hz));
  }
  const storyIds = new Set(STORY_MISSIONS.map((m) => m.id));
  for (const m of MISSIONS.filter((x) => !storyIds.has(x.id))) take('mission', m.id, m.title, m.teach);
  for (const m of STORY_MISSIONS) take('story', m.id, m.title, m.teach);
  return out;
}

const isMain = process.argv[1]?.endsWith('pacing-audit.ts');
if (isMain) {
  const rows = audit();
  const strict = process.argv.includes('--strict');
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(rows, null, 2));
  } else {
    const pad = (s: string, n: number) => (s.length >= n ? s.slice(0, n - 1) + '…' : s + ' '.repeat(n - s.length));
    console.log(`Pacing audit: at most ${BUDGET} new items per moment; lines ≥ ${KNOWN_TARGET * 100}% known.\n`);
    console.log(`${pad('moment', 34)} ${pad('new', 5)} ${pad('known', 7)} new items`);
    for (const r of rows) {
      if (r.source === 'lesson' && !r.fresh.length && r.known === undefined) continue;
      const k = r.known === undefined ? '' : `${Math.round(r.known * 100)}%`;
      const flag = r.over || (r.known !== undefined && r.known < KNOWN_TARGET) ? ' ✗' : '';
      console.log(`${pad(`${r.source}: ${r.title}`, 34)} ${pad(String(r.fresh.length), 5)} ${pad(k, 7)} ${r.fresh.map((id) => LEX[id].hz).join(' ')}${flag}`);
    }
    const over = rows.filter((r) => r.over);
    const low = rows.filter((r) => r.known !== undefined && r.known < KNOWN_TARGET);
    const by = (s: Moment['source']) => over.filter((r) => r.source === s).length;
    console.log(`\n${over.length} of ${rows.length} moments over budget (lesson steps ${by('lesson-step')}, lessons ${by('lesson')}, missions ${by('mission')}, story ${by('story')}); ${low.length} with lines under ${KNOWN_TARGET * 100}% known.`);
  }
  if (strict && rows.some((r) => r.over)) process.exit(1);
}
