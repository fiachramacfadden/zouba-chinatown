// Proves the word budget (src/ui/words.ts) against everything authored: a card can only show what
// the content gives it, so content that cannot fit in one short line fails here, before it is seen.
//
//   a spoken line's English          <= BUDGET.bubble
//   a briefing or teacher line       first sentence <= BUDGET.brief (the rest waits behind "More")
//   a prompt, hint or task           first sentence <= BUDGET.note
//
// Hanzi are not counted (see countWords). Run: npx tsx scripts/test-word-budget.ts
import { BUDGET, brief, countWords, type BudgetKind } from '../src/ui/words';
import { LESSONS, lessonAsks } from '../src/lessons/content';
import { TOUR, TOUR_END } from '../src/lessons/tour';
import { ERRANDS } from '../src/lessons/errands';
import { REVIEW_MOMENTS } from '../src/lessons/review';
import { OVERHEARD, RADIO } from '../src/lessons/listening';
import { TEACHER_SAYS } from '../src/lessons/teacher';
import type { Ask, Beat, Line, Task } from '../src/lessons/types';

const fails: string[] = [];
let checked = 0;
/** the whole string must fit */
const whole = (kind: BudgetKind, where: string, text: string | undefined | null) => {
  if (!text) return;
  checked++;
  const n = countWords(text);
  if (n > BUDGET[kind]) fails.push(`${kind} ${n}/${BUDGET[kind]}  ${where}: ${text}`);
};
/** what the card shows first (its opening sentences) must fit; the rest is behind a tap */
const head = (kind: BudgetKind, where: string, text: string | undefined | null) => {
  if (!text) return;
  checked++;
  const h = brief(text, BUDGET[kind]).head;
  const n = countWords(h);
  if (n > BUDGET[kind]) fails.push(`${kind} ${n}/${BUDGET[kind]}  ${where}: ${h}`);
};
const line = (where: string, l: Line | undefined) => l && whole('bubble', where, l.en);
const ask = (where: string, a: Ask) => {
  head('note', `${where} prompt`, a.prompt);
  head('note', `${where} hint`, a.hint);
  line(`${where} line`, a.line);
  Object.values(a.replies ?? {}).forEach((r, i) => line(`${where} reply ${i}`, r));
};
const task = (where: string, t: Task | undefined) => {
  if (!t) return;
  whole('note', `${where} task`, t.text);
  if (t.kind === 'talk') beats(where, t.beats);
};
const beats = (where: string, bs: Beat[]) =>
  bs.forEach((b, i) => {
    if ('line' in b) line(`${where} beat ${i}`, b.line);
    else ask(`${where} beat ${i}`, b.ask());
  });

for (const l of LESSONS) {
  const w = `lesson ${l.id}`;
  head('brief', `${w} intro`, l.intro);
  l.model.forEach((m, i) => line(`${w} model ${i}`, m));
  whole('note', `${w} focus title`, l.focus.title);
  lessonAsks(l).forEach((a, i) => ask(`${w} ask ${i}`, a));
  task(w, l.task);
  l.debrief.locals.forEach((m, i) => line(`${w} locals ${i}`, m));
}
for (const s of TOUR.stops) {
  const w = `tour ${s.id}`;
  s.story.forEach((m, i) => line(`${w} story ${i}`, m));
  ask(`${w} ask`, s.ask());
}
line('tour end', TOUR_END.line);
head('brief', 'tour blurb', TOUR.blurb);
for (const e of ERRANDS) {
  const w = `errand ${e.id}`;
  line(`${w} msg`, e.msg);
  line(`${w} done`, e.done);
  task(w, e.task);
  task(`${w} then`, e.then);
}
for (const m of REVIEW_MOMENTS as unknown as { id: string; ask?: () => Ask; line?: Line }[]) {
  if (typeof m.ask === 'function') ask(`review ${m.id}`, m.ask());
  line(`review ${m.id}`, m.line);
}
for (const o of [...OVERHEARD, ...RADIO]) o.lines.forEach((m, i) => line(`heard ${o.id} ${i}`, m));
for (const [k, v] of Object.entries(TEACHER_SAYS)) whole('brief', `teacher says ${k}`, v);

if (fails.length) {
  console.log(fails.join('\n'));
  console.log(`\nWORD BUDGET: ${fails.length} over budget (of ${checked} checked)`);
  process.exit(1);
}
console.log(`WORD BUDGET OK: ${checked} strings within budget`);
