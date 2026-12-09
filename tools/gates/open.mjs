// Open-world playthrough: several orders, each from a fresh page. Exit code 1 on any failure.
import { CHROME, ANGLE, url, outDir } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
const URL = url('skipTitle');
const OUT = outDir('gates/open');
const ONLY = process.argv[2];
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800', '--autoplay-policy=no-user-gesture-required'] });
let fails = 0;

async function session(name, fn) {
  if (ONLY && ONLY !== name) return;
  // Each session is a new player: its own browser context, so lesson progress (localStorage) from
  // an earlier session does not skip the teacher's opening.
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width: 1280, height: 800 });
  const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message.slice(0, 200)));
  // A shader that fails to compile draws nothing (a blank white street once passed every shot): any
  // compile or link error fails the session. [shader] is the game's own report (shaderGuard.ts).
  const shaderErrs = [];
  p.on('console', (m) => { const t = m.text(); if (/\[shader\] compile failed|THREE\.WebGLProgram: Shader Error|THREE\.WebGLShader: gl\.getShaderInfoLog/.test(t)) shaderErrs.push(t.slice(0, 300)); });
  // Load until the app is actually up: under heavy load, or while another build is
  // rewriting dist/, a page can come up blank (no bundle) and never mount. Reload instead of failing.
  for (let attempt = 1; ; attempt++) {
    await p.goto(URL, { waitUntil: 'domcontentloaded' });
    const up = await p.waitForFunction(`!!window.__prog && !!window.__lessons`, { timeout: 40000, polling: 250 }).then(() => true, () => false);
    if (up) break;
    console.log(`  note ${name}: app not up after load ${attempt} (${errs.slice(-2).join(' | ') || 'no page error'}); reloading`);
    if (attempt >= 3) break;
    errs.length = 0;
  }
  await p.evaluate(() => window.__skipTitle && window.__skipTitle());
  const ev = (js) => p.evaluate(js);
  const ok = (cond, label) => {
    console.log(`  ${cond ? 'PASS' : 'FAIL'} ${name}: ${label}`);
    if (!cond) fails++;
  };
  const st = () => ev(`(() => { const P = window.__prog; const z = window.__zb; return { ...P.step(), obj: P.objective()?.text, quiz: !!P.quiz(), inCar: !!z.activeVehicle, badges: P.getBadges().map(b => b.id), card: P.say ? null : null } })()`);
  const badges = () => ev(`window.__prog.getBadges().map(b => b.id)`);
  const has = async (id) => (await badges()).includes(id);
  const say = async () => { const r = await ev(`window.__prog.say()`); await W(1300); return r; };
  const answer = async (c = true) => { const r = await ev(`window.__prog.answer(${c})`); await W(700); return r; };
  const key = async (k, ms = 0) => { if (ms) { await p.keyboard.down(k); await W(ms); await p.keyboard.up(k); } else await p.keyboard.press(k); await W(500); };
  const tp = async (id, d = 2.5) => { await ev(`window.__prog.tp('${id}', ${d})`); await W(900); };
  const pos = () => ev(`(() => { const q = window.__zb.playerPos; return [q.x, q.z]; })()`);
  const evs = (type) => ev(`window.__ev.filter(e => e.type === '${type}').map(e => e.text || e.title)`);
  const shot = (n) => p.screenshot({ path: `${OUT}/${name}-${n}.png` });
  // Learn a word through a teach card (+ quiz if one follows).
  const teachAndQuiz = async (label, { wrongFirst = false } = {}) => {
    const s1 = await say();
    // Quiz gate (LEARN): words a quiz needs that were never shown are taught first on a lesson card.
    await W(900);
    if (await ev(`!!(window.__learn && window.__learn.lesson())`)) { await ev(`window.__learn.cont()`); await W(800); }
    let q = await ev(`window.__prog.quiz()`);
    if (process.env.DBG) console.log('    dbg', label, s1, JSON.stringify(await ev(`({ q: window.__prog.quiz()?.id, l: window.__learn?.lesson(), inCar: !!window.__zb.activeVehicle, car: window.__zb.activeVehicle?.spot?.name, vp: window.__zb.vehiclePrompt(), b: window.__prog.bubble(), n: window.__zb.nearestVehicleId?.() })`)));
    if (wrongFirst && q) {
      await answer(false); await W(2000);
      q = await ev(`window.__prog.quiz()`);
      ok(!q, `${label}: a wrong answer is NOT re-asked straight away`);
      const cools = await ev(`window.__prog.cools()`);
      ok(Object.keys(cools).length > 0, `${label}: penalty cooldown set ${JSON.stringify(cools)}`);
      if (wrongFirst.retry) { await wrongFirst.retry(); q = await ev(`window.__prog.quiz()`); ok(!!q, `${label}: retry later goes straight to the test`); }
    }
    if (q) await answer(true);
    return s1;
  };

  // Every run starts with 黄老师's opening: she calls once the street is playable and teaches 走 on
  // one card; walking off it is how you learn it. There is no head card and no boot speech test.
  const opening = await p.waitForFunction(`!!document.getElementById('opening-card')`, { timeout: 60000, polling: 250 }).then(() => true, () => false);
  ok(opening, `teacher's opening card appears (on screen: ${JSON.stringify(await ev(`window.__lessons.onScreen()`))})`);
  ok(await ev(`!document.getElementById('head-card') && /走/.test(document.getElementById('opening-card')?.innerText ?? '') && /zǒu/.test(document.getElementById('opening-card')?.innerText ?? '')`), 'opening card teaches 走 zǒu (no head card over the player)');
  ok(!(await has('zou')), '走 not awarded before the teacher has taught it');
  await shot('0-opening');
  await W(800);
  const p0 = await pos();
  await key('KeyW', 1200);
  const p1 = await pos();
  ok(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 1.5, `can walk while her card is up (${Math.hypot(p1[0] - p0[0], p1[1] - p0[1]).toFixed(1)} m in 1.2 s)`);
  // her card closes 3 m from where it was shown: keep walking (a slow frame rate in a headless browser walks
  // fewer metres in 1.2 s, the game clamping each frame's step to 50 ms)
  for (let k = 0; k < 6 && (await ev(`!!document.getElementById('opening-card')`)); k++) await key('KeyW', 400);
  await W(600);
  ok(!(await ev(`!!document.getElementById('opening-card')`)) && (await has('zou')), '走 learned by walking off her card (card closed)');
  const s = await st();
  ok(s.obj?.includes('黄老师') && !!(await ev(`window.__lessons.target()`)), `her task shows with a map marker: "${s.obj}"`);
  ok(!(await ev(`window.__lessons.onScreen()`)).includes('lesson-sheet'), 'no persistent 走 word sheet for the opening walk');
  try {
    await fn({ p, ev, ok, st, badges, has, say, answer, key, tp, evs, shot, teachAndQuiz });
  } catch (e) {
    ok(false, 'threw ' + e.message);
  }
  ok(errs.length === 0, 'no page errors ' + errs.slice(0, 3).join(' | '));
  ok(shaderErrs.length === 0, 'no shader compile errors ' + shaderErrs.slice(0, 2).join(' | '));
  await p.close();
  await ctx.close();
}

// A: the user's story. 走 -> car (F) -> 车 -> drive -> get out -> talk -> 你好.
await session('A', async ({ ev, ok, st, has, say, answer, key, tp, shot, teachAndQuiz }) => {
  // Her line is brief (about 8 s): it fades and never comes back; her marker stays on the map.
  await W(+(process.env.AWAIT || 9000));
  ok(!(await st()).obj, `objective line fades after a few seconds: "${(await st()).obj}"`);
  ok(!!(await ev(`window.__lessons.target()`)), 'her map marker stays after the line fades');
  // A passing SG bus can be nearer than the parked taxi for a moment: wait for the taxi's own prompt.
  let bc = null;
  // (people chatting by the taxi keep their own bubble; the car's F prompt shows over the player's head beside it)
  const taxiPrompt = `(() => { const v = window.__zb.vehiclePrompt(); return v ? { kind: v.kind, what: v.what, line: 'F ' + v.verb + ' ' + v.cn } : null; })()`;
  for (let i = 0; i < 120 && !(await ev(`!!window.__zb.spots.find((s) => s.spot.id === 'car-blue-taxi')?.vehicleState`)); i++) await W(500);
  for (let k = 0; k < 8; k++) { await tp('car-blue-taxi', 2.4); bc = await ev(taxiPrompt); if (bc && !String(bc.kind).startsWith('bus')) break; await W(1500); }
  ok(bc && bc.line.startsWith('F'), `car prompt: ${JSON.stringify(bc)} (bubble: ${JSON.stringify(await ev(`window.__prog.bubble()`))})`);
  await shot('1-near-car');
  await key('KeyF');
  ok(!(await ev(`window.__prog.quiz()`)), 'F at a car opens no quiz or card (GTA-style)');
  await W(2300);
  ok((await st()).inCar, 'in the car within ~2.5 s of F');
  ok(await has('che'), '车 badge (passive toast)');
  await key('KeyW', 1500);
  await key('KeyF');
  await W(500);
  ok(!(await st()).inCar, 'got out with F');
  await tp('npc-auntie-ling', 2.5);
  const ba = await ev(`window.__prog.bubble()`);
  ok(ba && ba.lines[0].includes('你好'), `auntie bubble offers 你好: ${JSON.stringify(ba)}`);
  await shot('2-near-auntie');
  await key('KeyE');
  await teachAndQuiz('nihao');
  ok(await has('nihao'), '你好 learned from Auntie Ling via E');
  await W(1500);
  await key('KeyE');
  ok(!!(await ev(`window.__prog.quiz()`)), 'second E on Auntie Ling tests 你好 (quiz)');
  await answer(true);
  const s = await st();
  ok(s.words.length === 3 && s.streak >= 2, `words ${s.words.join(',')} streak ${s.streak}`);
  await shot('3-after');
});

// B: Maxwell first. 鸡饭 -> sit 好吃 (wrong then right) -> H 握手 -> H 在哪里 -> Master Wu (你好 then 谢谢).
await session('B', async ({ ev, ok, has, key, tp, shot, teachAndQuiz }) => {
  await tp('stall-tiantian', 2.5);
  await key('KeyE');
  ok((await ev(`window.__prog.say('jifan')`)).startsWith('ok'), 'Tian Xian card opens on E');
  await W(1200);
  ok(await has('jifan'), '鸡饭 learned at the stall');
  await tp('seat-maxwell', 1);
  await key('KeyC');
  await W(1800);
  await teachAndQuiz('haochi', { wrongFirst: { retry: async () => {
    const sb = await ev(`window.__prog.bubble()`);
    await ev(`window.__zb.standUp()`); await W(400);
    ok((await ev(`window.__prog.sit()`)) === 'ok' && !(await ev(`window.__prog.quiz()`)), 'stall refuses while on cooldown');
    await ev(`window.__prog.clearCools()`); await W(200);
    await ev(`window.__prog.sit()`); await W(1800);
  } } });
  ok(await has('haochi'), '好吃 learned at the hawker table');
  await ev(`window.__zb.standUp()`);
  console.log('    near:', JSON.stringify(await ev(`window.__prog.near(0, 1.2, 'stroller')`))); await W(150);
  console.log('    dbg:', JSON.stringify(await ev(`({ quiz: !!window.__prog.quiz(), paused: window.__zb.inputPaused, pending: !!window.__zb.pendingShake, sitting: window.__zb.isSitting, shake: window.__zb.findShakeable?.()?.name })`)));
  await key('KeyH'); await W(800);
  ok(await has('woshou'), 'first H teaches 握手');
  await W(1500);
  await ev(`window.__prog.near(1, 1.2, 'stroller')`); await W(150);
  await shot('1-ask-prompt');
  await key('KeyH'); await W(500);
  await teachAndQuiz('zainali');
  ok(await has('zainali'), 'second H asks 在哪里');
  await tp('npc-master-wu', 2.5);
  await key('KeyE');
  await teachAndQuiz('nihao');
  ok(await has('nihao'), 'first E on Master Wu teaches 你好');
  await W(1200);
  await shot('2-wu-invite');
  await key('KeyE');
  await teachAndQuiz('xiexie');
  ok(await has('xiexie'), 'second E on Master Wu: 谢谢');
});

// C: everything in a strange order, then ACT 1 COMPLETE, taxi fare, hidden hanzi, 下车.
await session('C', async ({ p, ev, ok, st, has, say, answer, key, tp, evs, shot, teachAndQuiz }) => {
  // 跑 by holding Shift.
  // LEARN: running is never locked; running for the first time teaches 跑 passively (no card).
  const runFrom = await ev(`[window.__zb.playerPos.x, window.__zb.playerPos.z]`);
  // (people on the five-foot way walk into your path: a run that is stopped by someone steps round them and
  // goes on, up to 4 s)
  await p.keyboard.down('ShiftLeft'); await p.keyboard.down('KeyW');
  let last = runFrom;
  for (let k = 0; k < 8; k++) {
    await W(500);
    if (k >= 2 && (await has('pao'))) break;
    const q = await ev(`[window.__zb.playerPos.x, window.__zb.playerPos.z]`);
    if (Math.hypot(q[0] - last[0], q[1] - last[1]) < 1.5) { await p.keyboard.down('KeyD'); await W(350); await p.keyboard.up('KeyD'); }
    last = q;
  }
  const runTo = await ev(`[window.__zb.playerPos.x, window.__zb.playerPos.z, window.__zb.currentMoveSpeed]`);
  await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft'); await W(800);
  console.log(`    ran ${Math.hypot(runTo[0] - runFrom[0], runTo[1] - runFrom[1]).toFixed(1)} m at ${runTo[2].toFixed(1)} m/s`);
  ok(!(await ev(`window.__hc`)) && !(await ev(`window.__prog.quiz()`)), 'holding Shift just runs (no card, no quiz)');
  await W(600);
  ok(await has('pao'), '跑 learned by running');
  // 下车 before ever learning 车.
  ok((await ev(`window.__prog.carjack()`)) === 'ok', 'carjack request');
  ok(!(await ev(`window.__prog.quiz()`)), 'carjack opens no quiz or card');
  await W(2600);
  ok(await has('xiache'), '下车 learned passively (car takeover)');
  ok((await st()).inCar, 'in the borrowed car');
  await ev(`window.__zb.exitVehicle()`); await W(400);
  // Uncle Tan: 你好, then 去, then 再见.
  await tp('npc-uncle-tan', 2.5);
  await key('KeyE'); await teachAndQuiz('nihao'); await W(1200);
  await key('KeyE'); await teachAndQuiz('qu'); await W(1200);
  ok(await has('qu'), '去 from Uncle Tan');
  await key('KeyE'); await teachAndQuiz('zaijian'); await W(1200);
  ok(await has('zaijian'), '再见 from Uncle Tan');
  // Uncle Lim: 多少钱.
  await tp('npc-bakkwa', 2.5);
  await key('KeyE'); await teachAndQuiz('duoshaoqian'); await W(1200);
  ok(await has('duoshaoqian'), '多少钱 from Uncle Lim');
  // Hidden hanzi.
  await ev(`window.__prog.hanzi(2)`); await W(1200);
  ok((await st()).hanzi === 1, 'walked through a hidden hanzi');
  // Taxi fare.
  await tp('car-yellow-taxi', 2.4);
  await key('KeyF'); await W(2300);
  ok((await st()).inCar, 'in a taxi');
  ok(await ev(`window.__prog.fare()`), 'fare started');
  await W(600);
  const f = await st();
  ok(f.fare && f.obj?.startsWith('Fare:'), `fare objective "${f.obj}"`);
  await shot('1-fare');
  await ev(`(() => { const P = window.__prog; const o = P.objective(); const d = ${JSON.stringify(null)}; })()`);
  // Drive (teleport the car) to the fare destination.
  await ev(`(() => { const id = window.__prog.step().fare; const z = window.__zb; const map = { maxwell: [-24.5, -69.4] }; let t = map[id]; if (!t) { const sid = { temple: 'landmark-temple', bakkwa: 'npc-bakkwa', pagoda: 'landmark-pagoda', smith: 'npc-river-guide' }[id]; const q = z.spotXZ(sid); t = [q.x, q.z]; } const g = z.activeVehicle.vehicleState.group.position; g.x = t[0] + 8; g.z = t[1] + 8; })()`);
  // (paid as the next telemetry sees the car there: give a slow frame rate up to 5 s)
  await p.waitForFunction(`window.__ev.some((e) => e.type === 'banner' && e.text === 'FARE PAID')`, { timeout: 5000, polling: 250 }).catch(() => {});
  ok((await evs('banner')).includes('FARE PAID'), 'FARE PAID on arrival');
  await ev(`window.__zb.exitVehicle()`); await W(400);
  // The fare ends at Maxwell, by 黄老师's table: on foot there, her opening task completes with a
  // short debrief (never while you are still driving). Esc closes it without starting the next lesson.
  const deb = await p.waitForFunction(`window.__lessons.state().step === 'debrief'`, { timeout: 8000, polling: 250 }).then(() => true, () => false);
  if (!deb) { await tp('npc-teacher-ng', 2.5); await p.waitForFunction(`window.__lessons.state().step === 'debrief'`, { timeout: 8000, polling: 250 }).catch(() => {}); }
  ok(await ev(`window.__lessons.state().step === 'debrief' && window.__lessons.state().act?.id === 'first-steps'`), `the opening completes at her table (debrief): ${JSON.stringify(await ev(`window.__lessons.state().step`))}`);
  await shot('1b-debrief');
  await key('Escape'); await W(600);
  ok(await ev(`window.__lessons.done('first-steps') && !window.__lessons.state().act && !window.__lessons.target()`), 'Esc closes her debrief: first steps done, marker gone, no lesson chained');
  // Maxwell: 鸡饭 + 好吃; H twice; Master Wu.
  await tp('stall-tiantian', 2.5); await key('KeyE'); await ev(`window.__prog.say('jifan')`); await W(1200);
  await tp('seat-maxwell', 1); await key('KeyC'); await W(1800); await teachAndQuiz('haochi'); await ev(`window.__zb.standUp()`);
  await ev(`window.__prog.near(0, 1.2, 'stroller')`); await W(150); await key('KeyH'); await W(1800);
  await ev(`window.__prog.near(1, 1.2, 'stroller')`); await W(150); await key('KeyH'); await W(500); await teachAndQuiz('zainali');
  await tp('npc-master-wu', 2.5); await key('KeyE'); await teachAndQuiz('xiexie'); await W(1000);
  const s = await st();
  ok(s.words.length === 13, `all 13 core words: ${s.words.join(',')}`);
  await W(3200);
  ok((await evs('banner')).includes('ACT 1 COMPLETE'), 'ACT 1 COMPLETE fired');
  await shot('2-act1');
  const endObj = (await st()).obj;
  ok(!endObj?.startsWith('Optional') && !endObj?.includes('走 to Maxwell'), `no permanent objective after everything: "${endObj}"`);
});

// D: the new street challenges and the stacking penalties.
await session('D', async ({ p, ev, ok, st, has, say, answer, key, tp, evs, shot }) => {
  await ev(`window.__prog.learn('nihao', 'jifan', 'duoshaoqian', 'woshou', 'qu', 'che')`);
  // Quizzes are gated (teach first): click through any lesson card until the quiz is up.
  // again: the lesson defers the quiz ('later' mode), so press R again after it.
  const throughLessons = async (again) => {
    for (let k = 0; k < 12; k++) {
      if (await ev(`!!window.__prog.quiz()`)) return;
      if (await ev(`!!(window.__learn && window.__learn.lesson())`)) {
        await ev(`window.__learn.cont()`); await W(700);
        if (again && !(await ev(`!!window.__learn.lesson()`))) { await ev(`window.__prog.clearCools()`); await W(300); await ev(`window.__prog.r()`); await W(500); }
      } else await W(300);
    }
  };
  const cashBefore = (await evs('cash')).length;
  // Sign reading: first R teaches, later Rs test; three wrong in a row stacks up to a wanted star.
  console.log('    sign:', await ev(`window.__prog.sign('medical hall')`)); await W(900);
  let b = await ev(`window.__prog.bubble()`);
  // someone stopped within reach in front of the shop has the bubble first (people before signs): they walk on
  for (let k = 0; k < 8 && !b?.id?.startsWith('sign-'); k++) { await W(1500); await ev(`window.__prog.sign('medical hall')`); await W(900); b = await ev(`window.__prog.bubble()`); }
  // The medical-hall signs come from Places data: the word taught is whatever the bubble shows (药, 堂, ...).
  const signWord = /Read the sign (\S+)/.exec(b?.lines?.[0] ?? '')?.[1] ?? '';
  ok(b && b.id.startsWith('sign-') && /\p{Script=Han}/u.test(signWord), `sign bubble: ${JSON.stringify(b)}`);
  await shot('1-sign-bubble');
  await ev(`window.__prog.r()`); await W(600);
  ok(!(await ev(`window.__prog.quiz()`)) && (await evs('banner')).includes(signWord), `first read teaches ${signWord} (no quiz)`);
  for (let n = 1; n <= 3; n++) {
    await ev(`window.__prog.clearCools()`); await W(300);
    await ev(`window.__prog.r()`); await W(500);
    const q = await ev(`window.__prog.quiz()`);
    ok(q && q.sign && q.stakes, `sign quiz ${n} with sign + stakes`);
    if (n === 1) await shot('2-sign-quiz');
    await answer(false); await W(1800);
    ok((await ev(`window.__prog.progression.failStreak`)) === n, `fail streak ${n}`);
  }
  ok((await ev(`window.__prog.progression.stars`)) === 0, 'third fail in a row gives no wanted star (no punishment for guessing)');
  const neg = await ev(`window.__ev.filter(e => e.type === 'cash' && e.amount < 0).length`);
  ok(neg >= 3, `fines charged (${neg})`);
  await shot('3-shame');
  await ev(`window.__prog.clearCools()`); await W(300);
  await ev(`window.__prog.r()`); await W(500); await answer(true); await W(800);
  ok(await has('kan') && (await ev(`window.__prog.progression.failStreak`)) === 0, '看 badge; a right answer resets the fail streak');
  // Haggling at the souvenir shop.
  console.log('    souvenir:', await ev(`window.__prog.sign('souvenir')`)); await W(900);
  b = await ev(`window.__prog.bubble()`);
  ok(b && b.lines[0].includes('讲价'), `haggle bubble: ${JSON.stringify(b)}`);
  await ev(`window.__prog.r()`); await W(500);
  // Teach first: untaught price numbers (二, 十, 块 ...) get a lesson card; the haggle is offered again after it.
  await throughLessons(true);
  ok(!!(await ev(`window.__prog.quiz()`)), 'haggle quiz'); await answer(true); await W(700);
  ok(await has('jiangjia'), '讲价 badge');
  // Menu reading at Tian Xian.
  await tp('stall-tiantian', 2.5); await W(300);
  // (the bubble follows the player's telemetry: at a low frame rate it can take a moment after a teleport)
  const bubbleWith = async (re) => { let x = null; for (let k = 0; k < 20; k++) { x = await ev(`window.__prog.bubble()`); if (x && x.lines.some((l) => re.test(l))) break; await W(250); } return x; };
  b = await bubbleWith(/菜单/);
  ok(b && b.lines.some((l) => l.includes('菜单')), `stall bubble offers the menu: ${JSON.stringify(b)}`);
  await ev(`window.__prog.r()`); await W(500);
  await ev(`window.__prog.r()`); await W(500);
  ok(!!(await ev(`window.__prog.quiz()`)), 'menu quiz after the menu lesson'); await answer(true); await W(700);
  ok(await has('caidan'), '菜单 badge');
  // Overhearing a conversation, then a listening test.
  console.log('    chat:', JSON.stringify(await ev(`window.__prog.near(0, 1.6, 'chat')`))); await W(500);
  b = await bubbleWith(/听/);
  ok(b && b.lines.some((l) => l.includes('听')), `eavesdrop offered: ${JSON.stringify(b)}`);
  await ev(`window.__prog.r()`); await W(600);
  await ev(`window.__prog.clearCools()`); await W(300);
  await ev(`window.__prog.r()`); await W(500);
  const lq = await ev(`window.__prog.quiz()`);
  ok(lq && lq.audio && lq.optionLang === 'english', 'listening quiz plays audio, answers in English');
  await shot('4-listen');
  await answer(true); await W(700);
  ok(await has('ting'), '听 badge');
  // Tone duel: a practice round, then one that counts.
  await tp('npc-river-guide', 9); await W(500);
  // Street crowds move: bring a passer-by within duel range first (the duel needs someone within 15 m).
  await ev(`window.__prog.near(0, 3, 'stroller')`); await W(300);
  for (const n of [1, 2]) {
    if (n === 2) { await ev(`window.__prog.near(1, 3, 'stroller')`); await W(300); }
    console.log('    duel with', await ev(`window.__prog.duel()`)); await W(400);
    b = await ev(`window.__prog.bubble()`);
    ok(b && b.id.startsWith('duel-'), `duel bubble ${n}: ${JSON.stringify(b)}`);
    if (n === 1) await shot('5-duel');
    await ev(`window.__prog.r()`); await W(500);
    // Teach first: an untaught tone pair (妈/骂 ...) gets a lesson card, then the duel quiz opens.
    await throughLessons(false);
    const tq = await ev(`window.__prog.quiz()`);
    ok(tq && tq.audio && (n === 1 ? tq.stakes.startsWith('Practice') : !tq.stakes.startsWith('Practice')), `duel ${n} ${n === 1 ? 'is practice' : 'counts'}`);
    await answer(true); await W(800);
  }
  ok(await has('shengdiao'), '声调 badge');
  // Drive-by hello: G opens a speaking test; failing it makes the person snub you.
  // The sign fails above earned a wanted star: shout prompts are (rightly) off mid-chase, so end the chase first.
  await ev(`(() => { window.__prog.progression.clearStars(); const ch = window.__zb.chaos; for (const c of ch.cops) if (c.active) ch.despawn(c); })()`); await W(600);
  await tp('car-blue-taxi', 2.4); await W(300);
  await ev(`window.__prog.taxi()`); await W(900);
  ok((await st()).inCar, 'in the car');
  await ev(`window.__prog.clearCools()`);
  let found = null;
  for (let k = 0; k < 6 && !found; k++) {
    b = await ev(`window.__prog.bubble()`);
    if (b && b.id.startsWith('shout-')) found = b;
    else { await ev(`(() => { const p = window.__prog.people()[0]; const g = window.__zb.activeVehicle.vehicleState.group.position; g.x = p.x + 6; g.z = p.z + 6; })()`); await W(700); }
  }
  ok(!!found, `shout bubble while driving slowly past people: ${JSON.stringify(found)}`);
  await shot('6-shout');
  await ev(`window.__prog.g()`); await W(500);
  ok(await ev(`!!document.querySelector('[data-target-hanzi="你好"]')`), 'shout opens a 你好 speaking test');
  await shot('7-shout-card');
  await ev(`window.__prog.failSay()`); await W(800);
  ok(Object.keys(await ev(`window.__prog.cools()`)).some((k) => k.startsWith('person:')), 'failed shout: that person is unavailable');
  await ev(`window.__prog.clearCools()`); await W(900);
  b = await ev(`window.__prog.bubble()`);
  if (b && b.g) { await ev(`window.__prog.g()`); await W(500); ok((await say()).startsWith('ok'), 'second shout passes'); await W(800); ok(await has('han'), '喊 badge'); }
  else ok(false, 'no second shout bubble ' + JSON.stringify(b));
  // Taxi directions: practice calls, then a test that cuts the fare.
  ok(await ev(`window.__prog.fare()`), 'fare started');
  const turn = (dh) => ev(`window.__zb.activeVehicle.vehicleState.heading += ${dh}`);
  for (const [id, dh, want] of [['left', 1.2, 5], ['right', -1.2, 10], ['left', -1.2, null]]) {
    await ev(`window.__prog.dir('${id}')`); await W(500);
    const ds = await ev(`window.__prog.dirState()`);
    ok(ds.call && ds.call.id === id, `passenger calls ${id} (practice ${ds.call?.practice})`);
    if (id === 'right') await shot('8-direction');
    await turn(dh); await W(600);
    const f = (await ev(`window.__prog.dirState()`)).fare;
    if (want) ok(f.tip === want, `followed ${id}: tip ${f.tip}`);
    else ok(f.cut === 10 && f.wrong === 1, `wrong turn cuts the fare: ${JSON.stringify(f)}`);
  }
  ok((await evs('cash')).length > cashBefore, 'cash events flowed');
  // A text message in Mandarin: read it, go there.
  await ev(`window.__zb.exitVehicle()`); await W(500);
  ok(await ev(`window.__prog.sms()`), 'SMS arrives');
  const sm = await ev(`window.__prog.smsState()`);
  await shot('9-sms');
  await ev(`(() => { const s = window.__prog.smsState(); const q = window.__zb.playerPos; q.x = s.x + 6; q.z = s.z + 6; })()`); await W(1200);
  ok((await evs('banner')).includes('到了！') && !(await ev(`window.__prog.smsState()`)), `went where the SMS said (${sm.text})`);
  // Errand failure: Uncle Lim refuses to sell, and is unavailable until later.
  await ev(`window.__prog.clearCools()`);
  await tp('npc-bakkwa', 2.5);
  await key('KeyE'); await W(400);
  if (await ev(`window.__prog.say('duoshaoqian')`) !== 'no card open') await W(1300);
  ok(!!(await ev(`window.__prog.quiz()`)), 'price quiz');
  await answer(false); await W(1500);
  ok(!(await ev(`window.__prog.quiz()`)) && 'spot:npc-bakkwa' in (await ev(`window.__prog.cools()`)), 'wrong price: Uncle Lim refuses (cooldown), no instant retry');
  await key('KeyE'); await W(500);
  ok(!(await ev(`window.__prog.quiz()`)), 'E on Uncle Lim while offended does not reopen the test');
  const bl = await ev(`window.__prog.bubble()`);
  ok(bl && bl.muted, `offended bubble: ${JSON.stringify(bl)}`);
  await shot('10-offended');
});

await b.close();
console.log(fails ? `\n${fails} FAILURE(S)` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
