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
import { LEXICON } from '../src/learn/lexicon';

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

console.log(`quiz generators ${gens.length} · variants checked ${generated} · lexicon words ${LEXICON.length} · taught-then-opened ${opened}`);
if (fails) {
  console.error(`${fails} failure(s)`);
  process.exit(1);
}
console.log('QUIZ GATE OK: no untaught word can be quizzed');
