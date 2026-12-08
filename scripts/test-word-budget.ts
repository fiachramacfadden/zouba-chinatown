// Proves the word budget (src/ui/words.ts) against everything authored: a card can only show what
// the content gives it, so content that cannot fit in one short line fails here, before it is seen.
//
//   a spoken line's English          <= BUDGET.bubble (a line said in English: BUDGET.sub)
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
import fs from 'node:fs';
import { MISSIONS } from '../src/missions/content';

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

// Missions and the story: the briefing is one line, every subtitle's English fits under it, and the
// strings a script passes straight to the screen (objectives, choice prompts, fail reasons) fit too.
for (const m of MISSIONS) {
  const w = `mission ${m.id}`;
  whole('brief', `${w} blurb`, m.blurb);
  whole('note', `${w} title`, m.title);
  for (const [k, sc] of Object.entries(m.scenes ?? {})) sc.lines.forEach((l, i) => (l.hz ? line(`${w} scene ${k} ${i}`, l) : whole('sub', `${w} scene ${k} ${i}`, l.en)));
  for (const a of m.asks()) {
    head('note', `${w} ask ${a.id} prompt`, a.prompt);
    if ('hint' in a) head('note', `${w} ask ${a.id} hint`, a.hint);
  }
  if (m.notice) whole('brief', `${w} notice title`, m.notice.title);
}
/** string literals at a call site, read from the source (a ${…} counts as one word) */
const literals = (file: string, re: RegExp) => [...fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').matchAll(re)].map((x) => x[2].replace(/\$\{[^}]*\}/g, 'X').replace(/\\(['"`])/g, '$1'));
for (const f of ['src/missions/content.ts', 'src/interiors/missions.ts', 'src/story/missions.ts']) {
  for (const t of literals(f, /\.fail\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) whole('brief', `${f} fail`, t);
  for (const t of literals(f, /\bobjective\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) whole('note', `${f} objective`, t);
  for (const t of literals(f, /\bprompt:\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) whole('note', `${f} prompt`, t);
  for (const t of literals(f, /\bhint:\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) head('note', `${f} hint`, t);
  for (const t of literals(f, /\bbonus\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) whole('note', `${f} bonus`, t);
}

if (fails.length) {
  console.log(fails.join('\n'));
  console.log(`\nWORD BUDGET: ${fails.length} over budget (of ${checked} checked)`);
  process.exit(1);
}
console.log(`WORD BUDGET OK: ${checked} strings within budget`);
