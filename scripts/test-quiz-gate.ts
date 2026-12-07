// Proves the hard rule: a word the player has not been taught can never be quizzed.
// Runs every quiz generator in the game against an empty "taught" set (all must be refused),
// then teaches exactly the tested words and checks the same quizzes are allowed.
// Run: npx tsx scripts/test-quiz-gate.ts
import { QUIZZES, type QuizDef } from '../src/game/progression';
import { haggleQuiz, listenQuiz, menuQuiz, OVERHEARD, signQuiz, TONE_PAIRS, toneQuiz } from '../src/game/learning';
import { SHOPS } from '../src/game/shopfrontArt';
import { DIRECTIONS } from '../src/game/learning';
import { phrasebook, reviewQuestion } from '../src/learn/phrasebook';
import { canSpeakTest, quizTargets } from '../src/learn/gate';
import { isTaught, quizAllowed, quizMissing } from '../src/learn/taught';
import { LEX, LEXICON } from '../src/learn/lexicon';
import { MISSIONS } from '../src/missions/content';
import { LESSONS, LESSON_BY_ID, lessonAsks, lessonTeachIds } from '../src/lessons/content';
import { TOUR } from '../src/lessons/tour';
import { ERRANDS } from '../src/lessons/errands';
import { REVIEW_MOMENTS } from '../src/lessons/review';
import { OVERHEARD as HEARD, RADIO } from '../src/lessons/listening';
import { STORIES } from '../src/lessons/stories';
import type { Ask, Task } from '../src/lessons/types';

let fails = 0;
const check = (ok: boolean, msg: string) => {
  if (!ok) {
    fails++;
    console.error('FAIL', msg);
  }
};

const gens: [string, () => QuizDef | null][] = [
  ...Object.entries(QUIZZES).map(([k, f]) => [`QUIZZES.${k}`, () => (f as (...a: unknown[]) => QuizDef)('Uncle Tan', Math.floor(Math.random() * 4))] as [string, () => QuizDef]),
  ...SHOPS.map((_, i) => [`signQuiz(${i})`, () => signQuiz(i)] as [string, () => QuizDef | null]),
  ...OVERHEARD.map((o, i) => [`listenQuiz(${i})`, () => listenQuiz(o)] as [string, () => QuizDef]),
  ...TONE_PAIRS.flatMap((p, i) => [[`toneQuiz(${i},practice)`, () => toneQuiz(p, true)], [`toneQuiz(${i})`, () => toneQuiz(p, false)]] as [string, () => QuizDef][]),
  ['haggleQuiz', haggleQuiz],
  ['menuQuiz', menuQuiz],
  // taxi directions are built in App from DIRECTIONS: model that card here
  ...DIRECTIONS.map((d) => [`direction(${d.id})`, () => ({ id: 'dir', title: '', prompt: '', options: DIRECTIONS.map((x) => ({ hanzi: x.hanzi, pinyin: x.pinyin, english: x.english })), correctIndex: DIRECTIONS.indexOf(d) })] as [string, () => QuizDef]),
  // Side missions (src/missions): every ask each mission can open, every variant.
  ...MISSIONS.flatMap((m) => m.asks().map((_, k) => [`mission.${m.id}[${k}]`, () => m.asks()[k]] as [string, () => QuizDef])),
];

// 1. Nothing taught: every quiz, every random variant, is refused.
phrasebook.reset();
let generated = 0;
for (const [name, g] of gens)
  for (let r = 0; r < 12; r++) {
    const q = g();
    if (!q) continue;
    generated++;
    const t = quizTargets(q);
    check(t.length > 0, `${name}: no Chinese target found (the gate could not see what it tests)`);
    check(!quizAllowed(q), `${name}: allowed with nothing taught (tests ${t.join(',')})`);
  }

// 2. Review and speaking paths: unseen words are refused.
for (const e of LEXICON) {
  check(reviewQuestion(e.id, 'recognise') === null, `reviewQuestion(${e.id}) built for an unseen word`);
  check(!canSpeakTest(e.hz, isTaught), `speak test allowed for unseen ${e.hz}`);
}

// 3. Teaching part of a quiz is not enough; teaching all of it is.
phrasebook.reset();
const ask = QUIZZES.ask();
check(!quizAllowed(ask), 'ask: allowed before teaching');
phrasebook.markTaughtText('在');
check(!quizAllowed(ask), 'ask: allowed with only 在 taught (哪里 unseen)');
phrasebook.markTaughtText('哪里');
check(quizAllowed(ask), 'ask: refused after 在 + 哪里 taught');

// 4. Teach exactly what each quiz names, then it opens.
phrasebook.reset();
let opened = 0;
for (const [name, g] of gens) {
  const q = g();
  if (!q) continue;
  for (const m of quizMissing(q)) phrasebook.markTaughtText(m);
  check(quizAllowed(q), `${name}: still refused after teaching ${quizTargets(q).join(',')}`);
  opened++;
}

// 5. Seen words do review, with only seen words as options.
phrasebook.reset();
['che', 'bashi', 'chuzuche', 'bashizhan'].forEach((id) => phrasebook.markSeen(id));
const rq = reviewQuestion('bashi', 'recognise');
check(!!rq && rq.options.every((o) => phrasebook.word(o.id)), 'review options include an unseen word');
check(reviewQuestion('ditie', 'recall') === null, 'review built for unseen 地铁');

// 6. Side missions teach first: the intro card's words are exactly enough to open every ask the
//    mission makes, and the mission cannot ask anything before its intro has been shown.
let missionAsks = 0;
for (const m of MISSIONS) {
  for (const id of m.teach) check(Boolean(LEX[id]), `mission ${m.id}: teaches "${id}", which is not in the lexicon`);
  for (let r = 0; r < 12; r++) {
    phrasebook.reset();
    const asks = m.asks();
    for (const q of asks) {
      check(quizTargets(q).length > 0, `mission ${m.id} ${q.id}: no Chinese target`);
      check(!quizAllowed(q), `mission ${m.id} ${q.id}: allowed before the intro taught anything`);
    }
    m.teach.forEach((id) => phrasebook.markSeen(id));
    for (const q of asks) {
      missionAsks++;
      check(quizAllowed(q), `mission ${m.id} ${q.id}: the intro does not teach ${quizMissing(q).join(',')}`);
      // Every right answer (incl. the equally-right ones) is something that was taught.
      const rights = [q.correctIndex, ...((q as { accept?: number[] }).accept ?? [])];
      for (const i of rights) check(isTaught(q.options[i].hanzi) || isTaught(q.options[i].pinyin.replace(/[^\p{Script=Han}]/gu, '')) || /^\$/.test(q.options[i].hanzi) || (q.tests ?? []).length > 0, `mission ${m.id} ${q.id}: right answer ${q.options[i].hanzi} untaught`);
    }
  }
}
// Every option a mission shows, right or wrong, uses only words the player has been taught by then:
// the intro card's words plus the words the mission needs to unlock. No untaught distractors.
let missionOptions = 0;
for (const m of MISSIONS) {
  for (const id of m.needs) check(Boolean(LEX[id]), `mission ${m.id}: unlock word "${id}" is not in the lexicon`);
  phrasebook.reset();
  [...m.teach, ...m.needs].forEach((id) => LEX[id] && phrasebook.markSeen(id));
  for (let r = 0; r < 24; r++)
    for (const q of m.asks())
      for (const o of q.options) {
        missionOptions++;
        const han = o.hanzi.replace(/[^\p{Script=Han}]/gu, '');
        check(!han || isTaught(han), `mission ${m.id} ${q.id}: option "${o.hanzi}" uses a word the mission has not taught`);
      }
}
console.log(`mission options checked ${missionOptions} (all taught)`);

// Speaking in a mission is only offered for taught words.
phrasebook.reset();
for (const m of MISSIONS) for (const q of m.asks()) check(!canSpeakTest(q.options[q.correctIndex].hanzi, isTaught), `mission ${m.id} ${q.id}: speaking offered before teaching`);


// 7. The lesson course (src/lessons): lessons, the walking tour and errands. Strict: every ask may
//    use only the words taught by that activity so far plus the lessons it is offered after (and
//    their prerequisites). The runner's "teach it first" fallback is never relied on.
const closure = (ids: string[], seen = new Set<string>()): Set<string> => {
  for (const id of ids) {
    if (seen.has(id)) continue;
    if (id === 'tour') {
      seen.add(id);
      closure(TOUR.after, seen);
      continue;
    }
    const l = LESSON_BY_ID[id];
    check(Boolean(l), `prerequisite "${id}" is not a lesson`);
    if (!l) continue;
    seen.add(id);
    closure(l.after ?? [], seen);
  }
  return seen;
};
const taughtBy = (lessonIds: Iterable<string>) => [...lessonIds].flatMap((id) => (id === 'tour' ? TOUR.stops.flatMap((s) => s.teach) : lessonTeachIds(LESSON_BY_ID[id])));
const missionTeach = (t: Task) => (t.kind === 'mission' ? [...t.needs, ...(MISSIONS.find((m) => m.id === t.mission)?.teach ?? [])] : []);
let courseAsks = 0;
let courseOptions = 0;
function checkAsk(where: string, q: Ask, taught: string[]) {
  phrasebook.reset();
  taught.forEach((id) => {
    check(Boolean(LEX[id]), `${where}: teaches "${id}", which is not in the lexicon`);
    phrasebook.markSeen(id);
  });
  courseAsks++;
  check(quizTargets(q).length > 0, `${where} ${q.id}: no Chinese target`);
  check(quizAllowed(q), `${where} ${q.id}: tests untaught ${quizMissing(q).join(',')}`);
  check(q.correctIndex >= 0 && q.correctIndex < q.options.length, `${where} ${q.id}: bad correctIndex`);
  for (const o of q.options) {
    courseOptions++;
    const han = (o.hanzi + (/^\$|^[A-Za-z]/.test(o.hanzi) ? o.pinyin : '')).replace(/[^\p{Script=Han}]/gu, '');
    // "(not said this way)" options are deliberate wrong forms built from taught characters.
    check(!han || isTaught(han) || /not said/.test(o.english), `${where} ${q.id}: option "${o.hanzi}" uses untaught words`);
  }
}
const taskAsks = (t: Task): Ask[] => (t.kind === 'talk' ? t.beats.flatMap((b) => ('ask' in b ? [b.ask()] : [])) : []);
for (let r = 0; r < 6; r++) {
  for (const l of LESSONS) {
    const prior = closure(l.after ?? []);
    const taught = [...taughtBy(prior), ...lessonTeachIds(l), ...[...prior].filter((id) => id !== 'tour').flatMap((id) => missionTeach(LESSON_BY_ID[id].task))];
    for (const q of lessonAsks(l)) checkAsk(`lesson ${l.id}`, q, taught);
    for (const id of l.reuse ?? []) check(Boolean(LEX[id]), `lesson ${l.id}: reuses "${id}", not in the lexicon`);
  }
  {
    const prior = closure(TOUR.after);
    const sofar = taughtBy(prior);
    TOUR.stops.forEach((st, i) => {
      sofar.push(...st.teach);
      checkAsk(`tour stop ${i + 1} ${st.id}`, st.ask(), sofar);
    });
  }
  for (const e of ERRANDS) {
    const prior = closure(e.after);
    const taught = [...taughtBy(prior), ...(e.teach ?? [])];
    for (const id of e.uses) check(taught.includes(id), `errand ${e.id}: uses "${id}" but ${e.after.join(',')} never teaches it`);
    for (const q of [...taskAsks(e.task), ...(e.then ? taskAsks(e.then) : [])]) checkAsk(`errand ${e.id}`, q, taught);
  }
  // Context review moments: only words the course has taught, options too.
  for (const m of REVIEW_MOMENTS) {
    const taught = taughtBy(closure(m.after));
    for (const q of m.asks()) checkAsk(`review ${m.id}`, q, taught);
  }
}
// Listening and reading are comprehensible input: every word they claim to recycle has been taught
// by the lesson that unlocks them (or what it builds on). No questions, so nothing to gate.
for (const seg of [...HEARD, ...RADIO, ...STORIES] as { id: string; after?: string; uses: string[] }[]) {
  const taught = new Set(taughtBy(closure(seg.after ? [seg.after] : [])));
  for (const id of seg.uses) check(taught.has(id) || ['jintian', 're', 'shui', 'he', 'xianzai', 'xiayu', 'jintianhenre'].includes(id) && !seg.after, `${seg.id}: recycles "${id}", which ${seg.after ?? 'no lesson'} has not taught`);
}
// Before anything is taught, no course ask can open.
phrasebook.reset();
for (const l of LESSONS) for (const q of lessonAsks(l)) check(!quizAllowed(q), `lesson ${l.id} ${q.id}: opens with nothing taught`);
console.log(`course: lessons ${LESSONS.length} · tour stops ${TOUR.stops.length} · errands ${ERRANDS.length} · review moments ${REVIEW_MOMENTS.length} · asks ${courseAsks} · options ${courseOptions} (all taught)`);

console.log(`side missions ${MISSIONS.length} · mission asks checked ${missionAsks}`);
console.log(`quiz generators ${gens.length} · variants checked ${generated} · lexicon words ${LEXICON.length} · taught-then-opened ${opened}`);
if (fails) {
  console.error(`${fails} failure(s)`);
  process.exit(1);
}
console.log('QUIZ GATE OK: no untaught word can be quizzed');
