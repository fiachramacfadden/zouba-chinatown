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
import { MENUS, ORDER_POINTS } from '../src/interiors/menus';
import { INTERIOR_MISSIONS } from '../src/interiors/missions';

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

// 7. Walk-in interiors (src/interiors): every counter serves a known menu, every interior ordering scene
//    starts at a counter, and a menu item's words are exactly what an order card for it may test: once
//    those are taught its words open, and nothing on the menu is tested before.
let menuItems = 0;
for (const p of ORDER_POINTS) check(Boolean(MENUS[p.menu]), `order point ${p.spot}: menu "${p.menu}" missing`);
for (const m of INTERIOR_MISSIONS) {
  check(MISSIONS.includes(m), `interior mission ${m.id} is not in MISSIONS`);
  check(ORDER_POINTS.some((p) => p.spot === m.startSpot), `interior mission ${m.id}: start ${m.startSpot} is not an order point`);
}
for (const menu of Object.values(MENUS))
  for (const sec of menu.sections)
    for (const it of sec.items) {
      menuItems++;
      for (const id of it.words) {
        check(Boolean(LEX[id]), `menu ${menu.id} ${it.id}: word "${id}" missing from the lexicon`);
        if (!LEX[id]) continue;
        phrasebook.reset();
        check(!isTaught(LEX[id].hz), `menu ${menu.id} ${it.id}: ${LEX[id].hz} counts as taught before teaching`);
        phrasebook.markSeen(id);
        check(isTaught(LEX[id].hz), `menu ${menu.id} ${it.id}: ${LEX[id].hz} not taught after teaching`);
      }
      check(it.hz.length === it.py.split(' ').length, `menu ${menu.id} ${it.id}: ${it.hz} has ${it.hz.length} characters but ${it.py.split(' ').length} syllables`);
    }
console.log(`interior order points ${ORDER_POINTS.length} · menu items checked ${menuItems} · interior missions ${INTERIOR_MISSIONS.length}`);
console.log(`side missions ${MISSIONS.length} · mission asks checked ${missionAsks}`);
console.log(`quiz generators ${gens.length} · variants checked ${generated} · lexicon words ${LEXICON.length} · taught-then-opened ${opened}`);
if (fails) {
  console.error(`${fails} failure(s)`);
  process.exit(1);
}
console.log('QUIZ GATE OK: no untaught word can be quizzed');
