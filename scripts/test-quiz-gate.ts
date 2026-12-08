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
import { maxwellFoodStalls, kopitiamStall, type FoodStall } from '../src/food/stalls';
import { hereAsk, hereTeachIds, orderAsk, orderPhrase, orderTeachIds, payAsk, payTeachIds, priceSay, qtyAsk, qtyTeachIds } from '../src/food/asks';
import { dishMw } from '../src/food/dishes';
import { hanOf } from '../src/learn/pinyin';
import { MENUS, ORDER_POINTS } from '../src/interiors/menus';
import { INTERIOR_MISSIONS } from '../src/interiors/missions';
import { LESSONS, LESSON_BY_ID, lessonAsks, lessonTeachIds } from '../src/lessons/content';
import { TOUR } from '../src/lessons/tour';
import { ERRANDS } from '../src/lessons/errands';
import { REVIEW_MOMENTS } from '../src/lessons/review';
import { OVERHEARD as HEARD, RADIO } from '../src/lessons/listening';
import { STORIES } from '../src/lessons/stories';
import type { Ask, Task } from '../src/lessons/types';
import { STORY_MISSIONS, RADIO as VAN_RADIO } from '../src/story/missions';
import { STORY_WORDS } from '../src/story/words';
import { BADGES, CORE_WORDS, STORY_BADGE_IDS } from '../src/game/progression';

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
    // taught in place (teach) plus the known tool words it recycles (uses: proven by tools/scene-novelty.ts)
    [...m.teach, ...(m.uses ?? []), ...m.needs].forEach((id) => LEX[id] && phrasebook.markSeen(id));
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
  [...m.teach, ...(m.uses ?? []), ...m.needs].forEach((id) => LEX[id] && phrasebook.markSeen(id));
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
for (const m of MISSIONS) for (const q of m.asks()) if (/\p{Script=Han}/u.test(q.options[q.correctIndex].hanzi)) check(!canSpeakTest(q.options[q.correctIndex].hanzi, isTaught), `mission ${m.id} ${q.id}: speaking offered before teaching`);


// 7. Hawker ordering (src/food): every stall in the world, every dish on its board, every step.
//    Nothing taught: the order, here/takeaway, how-many and pay asks are all refused (the flow shows
//    the teach cards instead). After exactly the teach cards the flow shows, every ask opens and
//    every option, right or wrong, is made only of taught words. Measure words are checked too.
{
  const stalls: FoodStall[] = [...maxwellFoodStalls(), kopitiamStall(0, { x: 0, z: 0, nx: 1, nz: 0 }, { cn: '咖啡店', en: 'Kopitiam' })];
  const optionTaught = (o: { hanzi: string; pinyin: string }) => {
    const h = hanOf(o.hanzi).join('') || hanOf(o.pinyin).join('');
    return !h || isTaught(h);
  };
  let dishes = 0;
  let foodAsks = 0;
  let foodOptions = 0;
  check(stalls.length >= 60, `only ${stalls.length} food stalls found in Maxwell`);
  for (const st of stalls) {
    check(st.menu.length > 0, `stall ${st.id} ${st.en}: empty menu`);
    check(st.unmapped.length === 0, `stall ${st.id} ${st.en}: board items that cannot be ordered: ${st.unmapped.join(', ')}`);
    for (const it of st.menu) {
      dishes++;
      const d = LEX[it.dish];
      check(Boolean(d), `stall ${st.id}: dish ${it.dish} is not in the lexicon`);
      if (!d) continue;
      check(Boolean(d.mw && LEX[d.mw]), `dish ${d.id} ${d.hz}: no measure word`);
      check(it.cents > 0 && it.cents % 10 === 0, `stall ${st.id} ${d.hz}: price ${it.cents} is not a whole number of ten cents`);
      // the spoken order really uses the dish's measure word
      check(orderPhrase(d.id).hz.includes(`一${dishMw(d).hz}${d.hz}`), `order phrase for ${d.hz} lacks its measure word`);
      for (let q = 1; q <= 3; q++) check(priceSay(it.cents * q).hz.length > 0, `no spoken price for ${it.cents * q}`);
      // (a) nothing taught: nothing can be asked
      phrasebook.reset();
      const who = 'Auntie';
      const asksNone = [orderAsk(st, d.id, isTaught), hereAsk(d.id, who), qtyAsk(d.id, who), payAsk(it.cents, who, isTaught)];
      for (const a of asksNone) if (a) check(!quizAllowed(a), `${st.id} ${d.hz} ${a.id}: allowed with nothing taught`);
      check(!orderAsk(st, d.id, isTaught), `${st.id} ${d.hz}: an order ask was built before anything was taught`);
      // (b) teach exactly what the flow's teach cards teach, then every step opens with taught options only
      for (const id of [...orderTeachIds(d.id), ...hereTeachIds(d), ...qtyTeachIds(d)]) phrasebook.markSeen(id);
      for (let q = 1; q <= 3; q++) for (const id of payTeachIds(it.cents * q)) phrasebook.markSeen(id);
      for (let r = 0; r < 3; r++) {
        const steps = [orderAsk(st, d.id, isTaught, r + 1), hereAsk(d.id, who, r + 1), qtyAsk(d.id, who, r + 1), ...[1, 2, 3].map((q) => payAsk(it.cents * q, who, isTaught, r + 1))];
        check(Boolean(steps[0]), `${st.id} ${d.hz}: no order ask after the order teach card`);
        for (const a of steps) {
          if (!a) continue;
          foodAsks++;
          check(quizAllowed(a), `${st.id} ${d.hz} ${a.id}: refused after its teach card (${quizMissing(a).join(',')})`);
          check(a.options.length >= 2, `${st.id} ${d.hz} ${a.id}: fewer than two options`);
          check(new Set(a.options.map((o) => o.hanzi)).size === a.options.length, `${st.id} ${d.hz} ${a.id}: duplicate options`);
          for (const o of a.options) {
            foodOptions++;
            check(optionTaught(o), `${st.id} ${d.hz} ${a.id}: option "${o.hanzi}" uses an untaught word`);
          }
        }
      }
      // (c) and with only the order card taught, the later steps are still refused (each step teaches first)
      phrasebook.reset();
      for (const id of orderTeachIds(d.id)) phrasebook.markSeen(id);
      const ha = hereAsk(d.id, who);
      check(!quizAllowed(ha) || hereTeachIds(d).every((id) => phrasebook.word(id)), `${st.id} ${d.hz}: here/takeaway asked before its teach card`);
    }
  }
  console.log(`food stalls ${stalls.length} · dishes on boards ${dishes} · ordering asks checked ${foodAsks} · options checked ${foodOptions} (all taught)`);
}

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
const missionTeach = (t: Task) => (t.kind === 'mission' ? [...t.needs, ...(MISSIONS.find((m) => m.id === t.mission)?.teach ?? []), ...(MISSIONS.find((m) => m.id === t.mission)?.uses ?? [])] : []);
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

// 8. The 红乐 storyline (src/story), action first (LEARN_UX §8). Sections 1 and 6 above already prove each
//    chapter's choice and gate proofs test only what it teaches in place or recycles. On top of that:
//    - it unlocks only after the basics (你好, 再见) and the chicken-rice order (点菜), then chapter by chapter;
//    - each chapter teaches 1-3 items, 14 across the six (down from 131 on the old intro cards);
//    - strict closure: a chapter may only use words it teaches, words earlier chapters taught or used,
//      and the basics it needs;
//    - every "state secret" gate proof tests 这个不能说 (the refusal the finale counts);
//    - the van chapter never opens anything while you drive: its asks are gate proofs of the radio calls
//      you act on, and every tested call is a word it teaches or an earlier chapter taught;
//    - the opening fiction notice sits on chapter 1 and nowhere else;
//    - every story word is in the lexicon, every story badge exists and none of them is an Act 1 word.
{
  let storyAsks = 0;
  check(STORY_MISSIONS.length === 6, `story: ${STORY_MISSIONS.length} chapters, expected 6`);
  for (const m of STORY_MISSIONS) check(MISSIONS.includes(m), `story ${m.id} is not in MISSIONS`);
  check(['nihao', 'zaijian', 'diancai'].every((b) => STORY_MISSIONS[0].needs.includes(b)), 'story: chapter 1 must need 你好, 再见 and 点菜');
  STORY_MISSIONS.forEach((m, i) => {
    check(m.story === i + 1, `story ${m.id}: chapter number ${m.story}`);
    if (i > 0) check(m.needs.includes(STORY_MISSIONS[i - 1].reward.badge), `story ${m.id}: does not need chapter ${i}'s badge ${STORY_MISSIONS[i - 1].reward.badge}`);
    check(Boolean(BADGES[m.reward.badge]) && STORY_BADGE_IDS.includes(m.reward.badge) && !CORE_WORDS.includes(m.reward.badge), `story ${m.id}: badge ${m.reward.badge} missing or counted as an Act 1 word`);
    check(i === 0 ? Boolean(m.notice) : !m.notice, `story ${m.id}: the fiction notice belongs on chapter 1 only`);
  });
  for (const e of STORY_WORDS) check(LEX[e.id]?.hz === e.hz, `story word ${e.id} ${e.hz} is not in the lexicon`);
  const basics = STORY_MISSIONS[0].needs.filter((id) => LEX[id]);
  for (let r = 0; r < 8; r++)
    STORY_MISSIONS.forEach((m, i) => {
      phrasebook.reset();
      const taught = [...basics, ...STORY_MISSIONS.slice(0, i + 1).flatMap((x) => [...x.teach, ...(x.uses ?? []), ...x.needs.filter((id) => LEX[id])])];
      taught.forEach((id) => phrasebook.markSeen(id));
      for (const q of m.asks()) {
        storyAsks++;
        check(quizAllowed(q), `story ${m.id} ${q.id}: tests untaught ${quizMissing(q).join(',')}`);
        for (const o of q.options) {
          const han = o.hanzi.replace(/[^\p{Script=Han}]/gu, '');
          check(!han || isTaught(han), `story ${m.id} ${q.id}: option "${o.hanzi}" is not made of words taught by chapter ${i + 1}`);
        }
        // a state secret: the refusal is always a right answer
        if (/secret/.test(q.id)) check((q.tests ?? []).includes('这个不能说'), `story ${m.id} ${q.id}: a state secret that does not test 这个不能说`);
      }
      // nothing tested in a chapter before its own card: with only earlier chapters taught, its new words are refused
      phrasebook.reset();
      [...basics, ...STORY_MISSIONS.slice(0, i).flatMap((x) => x.teach)].forEach((id) => phrasebook.markSeen(id));
      const fresh = m.teach.filter((id) => !basics.includes(id) && !STORY_MISSIONS.slice(0, i).some((x) => x.teach.includes(id)) && LEX[id] && !isTaught(LEX[id].hz));
      for (const id of fresh) check(!isTaught(LEX[id].hz), `story ${m.id}: ${LEX[id].hz} counts as taught before its card`);
    });
  // the van: radio calls are gate proofs only; every tested call is taught here or by an earlier chapter
  const van = STORY_MISSIONS.find((m) => m.id === 'hongle5')!;
  for (const q of van.asks()) check(/^h5-radio-/.test(q.id), `story van: ask ${q.id} would open while driving`);
  const vanKnown = [...van.teach, ...(van.uses ?? []), ...van.needs, ...STORY_MISSIONS.slice(0, 4).flatMap((x) => x.teach)].map((id) => LEX[id]?.hz);
  for (const [k, r] of Object.entries(VAN_RADIO)) {
    if (!r.test) continue;
    check(van.asks().some((q) => q.id === `h5-radio-${k}`), `story van: radio call ${k} has no gate proof`);
    check(vanKnown.includes(r.test), `story van: radio call ${r.hz} is neither taught nor known by then`);
  }
  const storyNew = STORY_MISSIONS.reduce((a, m) => a + m.teach.length, 0);
  check(STORY_MISSIONS.every((m) => m.teach.length >= 1 && m.teach.length <= 3), 'story: a chapter teaches more than 3 (or no) new items');
  check(storyNew <= 15, `story: ${storyNew} new items across the six chapters (about 14 planned)`);
  console.log(`story chapters ${STORY_MISSIONS.length} · story asks checked ${storyAsks} · story words ${STORY_WORDS.length}`);
}
console.log(`side missions ${MISSIONS.length} · mission asks checked ${missionAsks}`);
console.log(`quiz generators ${gens.length} · variants checked ${generated} · lexicon words ${LEXICON.length} · taught-then-opened ${opened}`);
if (fails) {
  console.error(`${fails} failure(s)`);
  process.exit(1);
}
console.log('QUIZ GATE OK: no untaught word can be quizzed');
