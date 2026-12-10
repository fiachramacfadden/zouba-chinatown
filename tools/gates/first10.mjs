// "First 10 minutes" smoke: plays the main flow headlessly and asserts nothing is broken.
//   title -> Enter -> 走 -> first steps -> controls help -> first learning label -> Maxwell (order, card)
//   -> talk to Auntie Ling -> carjack a moving car (F) -> drive (medium tier) -> crash -> knock someone over
//   -> police chase -> BUSTED (lesson -> quiz -> cleared) -> taxi fare -> SG bus.
// Asserts: no page errors; key prompts never overlap (learn tag / F prompt / context bubble / lesson /
// help); the player is never stuck; fps above a floor while driving and chasing.
// usage: ZB_URL=http://localhost:8080 node tools/gates/first10.mjs [outdir]      env: FPS_FLOOR (default 24), SHOTS=1 for screenshots,
//        DRIVE_MS / CHASE_MS (default 40000 / 25000; 60000 each = the 2-minute medium-tier drive + chase)
import { url, outDir } from '../lib/env.mjs';
import { launch, W, frameStats } from '../lib/play.mjs';
import { zouGate } from '../lib/zougate.mjs';
import fs from 'fs';
const OUT = process.argv[2] || outDir('gates/first10');
const FPS_FLOOR = Number(process.env.FPS_FLOOR || 24);
fs.mkdirSync(OUT, { recursive: true });
const T0 = Date.now();
const { b, p, errs, ev } = await launch(1280, 720);
let fails = 0;
const ok = (c, label) => { console.log(`  ${c ? 'PASS' : 'FAIL'} ${label}`); if (!c) fails++; };
const shot = (n) => (process.env.SHOTS ? p.screenshot({ path: `${OUT}/${n}.png` }) : null);
const mark = (m) => ev(`window.__play && (window.__play.mark = ${JSON.stringify(m)})`);
const held = new Set();
const setKeys = async (want) => { for (const k of [...held]) if (!want.includes(k)) { await p.keyboard.up(k); held.delete(k); } for (const k of want) if (!held.has(k)) { await p.keyboard.down(k); held.add(k); } };
const hold = async (keys, ms) => { await setKeys(keys); await W(ms); await setKeys([]); };
const pos = () => ev(`(() => { const z = window.__zb; const g = z.activeVehicle?.vehicleState?.group; const q = g ? g.position : z.playerPos; return [q.x, q.z]; })()`);
const dist = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1]);
const step = async (name, fn) => {
  await mark(name);
  const t = Date.now();
  try { await fn(); } catch (e) { ok(false, `${name}: threw ${e.message.slice(0, 160)}`); }
  console.log(`  .. ${name} ${((Date.now() - t) / 1000).toFixed(1)} s`);
};

// ------------------------------------------------------------------ title
await p.goto(url('title'), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__zb && !!window.__prog`, { timeout: 90000, polling: 250 });
// Overlap sampler (key prompts only) + frame-time logger, installed before the first input.
await ev(`(() => {
  // The controls overlay is a full panel drawn over everything on purpose; it is not part of this check.
  const KEY = ['#vehicle-prompt', '#context-bubble', '#learn-tag', '#hud-head-prompt', '#lesson-card', '#inspect-card', '#review-card', '#controls-hint'];
  const P = window.__play = { over: [], run: {}, dts: [], mark: 'title' };
  const vis = (el) => { if (!el) return null; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity < 0.2 || cs.display === 'none') return null; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) return null; return r; };
  setInterval(() => {
    const rs = KEY.map((s) => [s, vis(document.querySelector(s))]).filter((x) => x[1]);
    const now = {};
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i][1], c = rs[j][1];
      const ox = Math.min(a.right, c.right) - Math.max(a.left, c.left), oy = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
      if (ox > 4 && oy > 4) { const k = rs[i][0] + ' x ' + rs[j][0]; now[k] = (P.run[k] || 0) + 1; if (now[k] === 2) P.over.push({ mark: P.mark, k }); }
    }
    P.run = now;
  }, 200);
  let last = performance.now();
  const tick = (t) => { P.dts.push([t - last, P.mark]); last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})()`);
await step('title', async () => {
  // Ready = the title shows its Start button (it is not rendered while the street is still loading).
  const ready = await p.waitForFunction(`!!document.querySelector('[data-testid="title-start"]')`, { timeout: 90000, polling: 250 }).then(() => true, () => false);
  ok(ready, 'title screen loads and offers Enter to start');
  if (!ready) await ev(`window.__skipTitle && window.__skipTitle()`);
  await W(1500);
  await shot('00-title');
  await p.keyboard.press('Enter');
  // 黄老师 calls once the street is playable: one card teaches 走 and asks you to say it (no head card).
  const card = await p.waitForFunction(`!!document.getElementById('opening-card')`, { timeout: 30000, polling: 250 }).then(() => true, () => false);
  ok(card, "after Enter, 黄老师's opening card teaches 走");
  ok(await p.waitForFunction(`!document.querySelector('.zbt-root')`, { timeout: 5000 }).then(() => true, () => false), 'the title is gone');
  ok(await ev(`!document.getElementById('head-card') && /走/.test(document.getElementById('opening-card')?.innerText ?? '')`), 'her card shows 走; no card over the player\'s head');
  await shot('01-zou-card');
  await W(800);
});

await step('first steps', async () => {
  // frozen until 走 is said; no voice check on a test server, so "Press Enter to walk anyway"
  await zouGate({ p, ev, ok });
  const a = await pos();
  await hold(['KeyW'], 2200);
  const c = await pos();
  ok(dist(a, c) > 1.5, `walks once 走 is open (${dist(a, c).toFixed(1)} m)`);
  ok(await ev(`!document.getElementById('opening-card') && window.__prog.getBadges().some((b) => b.id === 'zou')`), '走 learned, her card closed');
  // Shift asks for 跑 the same way: a card over the player, and here its fallback
  await hold(['ShiftLeft', 'KeyW'], 1500);
  const pao = await p.waitForFunction(`document.querySelector('#head-card [data-target-hanzi]')?.dataset.targetHanzi === '跑'`, { timeout: 6000, polling: 250 }).then(() => true, () => false);
  ok(pao, 'Shift before 跑 is said: the 跑 card asks for it');
  const runAnyway = await p.waitForFunction(`/Press Enter to run anyway/.test(document.getElementById('gate-anyway')?.innerText ?? '')`, { timeout: 8000, polling: 250 }).then(() => true, () => false);
  ok(runAnyway, 'no voice check here: "Press Enter to run anyway"');
  await p.keyboard.press('Enter');
  await p.waitForFunction(`!document.getElementById('head-card') && window.__prog.getBadges().some((b) => b.id === 'pao')`, { timeout: 6000, polling: 250 }).catch(() => {});
  ok(await ev(`window.__prog.getBadges().some((b) => b.id === 'pao')`), '跑 learned');
  await W(3500); // the unlock notes clear
  const c2 = await pos();
  await hold(['ShiftLeft', 'KeyW'], 1500);
  ok(dist(c2, await pos()) > 2.5, 'runs with Shift');
  await p.keyboard.press('Slash'); await W(400);
  ok(await ev(`!!document.getElementById('controls-help')`), '? opens the controls overlay');
  const under = await ev(`['#vehicle-prompt', '#context-bubble', '#learn-tag', '#hud-head-prompt', '#hud-banner', '#hud-notify', '#hud-objective'].filter((s) => { const el = document.querySelector(s); return el && getComputedStyle(el).visibility !== 'hidden'; })`);
  ok(under.length === 0, 'nothing else on screen while the controls panel is open ' + JSON.stringify(under));
  await shot('02-controls');
  await p.keyboard.press('Escape'); await W(300);
  ok(!(await ev(`!!document.getElementById('controls-help')`)), 'Esc closes it');
});

await step('first label', async () => {
  // Labels are opt-in: walking past things shows nothing; hold Q to look and the name appears.
  await ev(`window.__prog.tp('stall-tiantian', 20)`); await W(1200);
  let walkTag = null;
  for (let i = 0; i < 12 && !walkTag; i++) { await hold(['KeyW'], 250); walkTag = await ev(`document.getElementById('learn-tag')?.dataset.hanzi ?? null`); }
  ok(!walkTag, `no label pops up just from walking past: ${walkTag}`);
  let tag = null;
  await p.keyboard.down('KeyQ');
  for (let i = 0; i < 24 && !tag; i++) {
    await W(250);
    tag = await ev(`document.getElementById('learn-tag')?.dataset.hanzi ?? null`);
    if (!tag && i % 4 === 3) { await p.keyboard.down('KeyW'); await W(250); await p.keyboard.up('KeyW'); }
  }
  await shot('03-first-label');
  await p.keyboard.up('KeyQ'); await W(400);
  ok(!!tag, `holding Q to look shows a learning label: ${tag}`);
  ok(!(await ev(`window.__learn.card()`)), 'letting go of a held Q does not open a card');
});

await step('teacher', async () => {
  // The opening's task: walk to 黄老师's table at Maxwell (her marker is on the map). Arriving on foot
  // opens her short debrief; Esc closes it (Enter would go on to the next lesson).
  const tgt = await ev(`window.__lessons.target()`);
  ok(!!tgt, `her marker is on the map: ${tgt?.caption}`);
  if (tgt) await ev(`window.__prog.tpXZ(${tgt.x + 1.2}, ${tgt.z})`);
  const deb = await p.waitForFunction(`window.__lessons.state().step === 'debrief'`, { timeout: 8000, polling: 250 }).then(() => true, () => false);
  ok(deb, 'arriving at her table opens her debrief');
  await shot('03b-teacher');
  await p.keyboard.press('Escape'); await W(700);
  ok(await ev(`window.__lessons.done('first-steps') && !window.__lessons.state().act && !window.__zb.inputPaused`), 'Esc closes it: first steps done, free to move');
});

await step('maxwell', async () => {
  await ev(`window.__prog.tp('stall-tiantian', 2.5)`); await W(1500);
  const bub = await ev(`window.__prog.bubble()`);
  ok(bub && /鸡饭|Order/.test(bub.lines[0]), `stall prompt: ${bub?.lines?.[0]}`);
  await shot('04-stall');
  await p.keyboard.press('KeyE'); await W(900);
  ok((await ev(`window.__prog.say('jifan')`)).startsWith('ok'), 'E at Tian Xian opens the order card');
  await W(1500);
  const t = await ev(`window.__learn.target()`);
  if (t) { await p.keyboard.press('KeyQ'); await W(700); ok(!!(await ev(`window.__learn.card()`)), `Q opens the inspect card (${t.hz})`); await shot('05-inspect'); await p.keyboard.press('KeyQ'); await W(300); }
});

await step('talk', async () => {
  await ev(`window.__prog.tp('npc-auntie-ling', 2.5)`); await W(1500);
  const bub = await ev(`window.__prog.bubble()`);
  ok(bub && bub.lines[0].includes('你好'), `Auntie Ling offers 你好: ${bub?.lines?.[0]}`);
  await shot('06-auntie');
  await p.keyboard.press('KeyE'); await W(900);
  await ev(`window.__prog.say()`); await W(1300);
  if (await ev(`!!window.__learn.lesson()`)) { await p.keyboard.press('Enter'); await W(800); }
  if (await ev(`!!window.__prog.quiz()`)) await ev(`window.__prog.answer(true)`);
  await W(800);
  ok(await ev(`window.__prog.getBadges().some((b) => b.id === 'nihao')`), '你好 learned from Auntie Ling');
});

await step('carjack', async () => {
  await ev(`window.__zb.setGraphicsQuality('medium')`);
  let placed = null;
  for (let i = 0; i < 6 && !placed; i++) {
    placed = await ev(`(() => { const z = window.__zb; const tv = z.trafficVehicles.filter((t) => (t.v ?? 0) > 2 && !z.city.isPointBlocked(t.group.position.x + Math.cos(t.group.rotation.y) * 2.6, t.group.position.z - Math.sin(t.group.rotation.y) * 2.6, 0.4))[${i}]; if (!tv) return null; const g = tv.group; const h = g.rotation.y; const x = g.position.x + Math.cos(h) * 2.6, zz = g.position.z - Math.sin(h) * 2.6; z.playerPos.set(x, z.floorY(x, zz), zz); z.playerYaw = Math.atan2(g.position.x - x, g.position.z - zz); z.cameraInitialized = false; return true; })()`);
    await W(250);
    if (placed && !(await ev(`!!window.__zb.vehiclePrompt()`))) placed = null;
  }
  ok(!!placed, 'stood next to a moving car with the F prompt up');
  await shot('07-jack-prompt');
  await p.keyboard.press('KeyF');
  const inCar = await p.waitForFunction(`!!window.__zb.activeVehicle && !window.__zb.entry`, { timeout: 6000, polling: 100 }).then(() => true, () => false);
  ok(inCar, 'F pulls the driver out and you are driving within 6 s');
  if (!inCar) { await ev(`window.__zb.enterVehicle('car-blue-taxi')`); await W(3500); }
});

// Autopilot along a traffic lane with real key presses. Stuck = under 5 cm of travel for 2.5 s; it reverses
// out; three stucks in one segment is a failure.
let stuckFails = 0;
const route = async () => ev(`(() => { const z = window.__zb; const vs = z.activeVehicle.vehicleState; const g = vs.group; let best = null;
  z.city.trafficPaths.forEach((tp, pi) => { const pts = tp.points; for (let i = 0; i < pts.length - 1; i++) { const d = Math.hypot(pts[i][0] - g.position.x, pts[i][1] - g.position.z); if (!best || d < best.d) best = { pi, i, d }; } });
  const tp = z.city.trafficPaths[best.pi]; const loop = []; for (let k = 0; k < 8; k++) loop.push(...tp.points.slice(best.i), ...tp.points.slice(0, best.i)); window.__route = loop;
  const [x, zz] = loop[0], [x1, z1] = loop[1]; g.position.x = x; g.position.z = zz; vs.heading = Math.atan2(x1 - x, z1 - zz); g.rotation.y = vs.heading; vs.speed = 0; z.cameraInitialized = false; return best.d; })()`);
const drive = async (ms, vmax) => {
  const t0 = Date.now();
  let last = null, stuckT = 0, stucks = 0, lastT = Date.now();
  while (Date.now() - t0 < ms) {
    const st = await ev(`(() => { const z = window.__zb; const vs = z.activeVehicle?.vehicleState; if (!vs) return null; const r = window.__route; const x = vs.group.position.x, zz = vs.group.position.z;
      let bi = 0, bd = 1e9; for (let i = 0; i < Math.min(r.length, 80); i++) { const d = Math.hypot(r[i][0] - x, r[i][1] - zz); if (d < bd) { bd = d; bi = i; } }
      const look = 8 + Math.abs(vs.speed) * 0.6; let j = bi, acc = 0; while (acc < look && j < r.length - 1) { acc += Math.hypot(r[j+1][0] - r[j][0], r[j+1][1] - r[j][1]); j++; }
      const want = Math.atan2(r[j][0] - x, r[j][1] - zz); const err = Math.atan2(Math.sin(want - vs.heading), Math.cos(want - vs.heading));
      if (bi > 3) window.__route = r.slice(bi - 2);
      return { err, v: vs.speed, x, z: zz, bd, paused: z.inputPaused, busted: z.chaos.state === 'busted' }; })()`);
    if (!st || st.paused || st.busted) { await setKeys([]); await W(100); last = null; continue; }
    const now = Date.now();
    if (last && Math.hypot(st.x - last[0], st.z - last[1]) < 0.05) stuckT += (now - lastT) / 1000; else stuckT = 0;
    last = [st.x, st.z]; lastT = now;
    if (stuckT > 2.5) {
      // Not moving forward: reverse out. If even reversing goes nowhere, the car is stuck in geometry.
      // A stopped bus or a jam ahead is not "stuck": after three tries, hop to the next stretch of lane.
      stucks++; stuckT = 0;
      const a = await pos();
      await hold(['KeyS', st.err > 0 ? 'KeyD' : 'KeyA'], 1100);
      const moved = dist(a, await pos());
      if (moved < 0.3) { stuckFails++; console.log('    STUCK (cannot reverse) at', st.x.toFixed(1), st.z.toFixed(1)); await route(); stucks = 0; }
      else if (stucks >= 3) { console.log('    blocked by traffic at', st.x.toFixed(1), st.z.toFixed(1), '- skipping ahead'); await ev(`window.__route = window.__route.slice(12)`); await ev(`(() => { const z = window.__zb; const vs = z.activeVehicle.vehicleState; const r = window.__route; vs.group.position.x = r[0][0]; vs.group.position.z = r[0][1]; vs.heading = Math.atan2(r[1][0] - r[0][0], r[1][1] - r[0][1]); vs.group.rotation.y = vs.heading; vs.speed = 0; })()`); stucks = 0; }
      continue;
    }
    if (st.bd > 14) await route();
    const keys = [];
    if (st.v < vmax - Math.min(8, Math.abs(st.err) * 20)) keys.push('KeyW'); else if (st.v > vmax + 4) keys.push('KeyS');
    if (st.err > 0.06) keys.push('KeyA'); else if (st.err < -0.06) keys.push('KeyD');
    await setKeys(keys);
    await W(60);
  }
  await setKeys([]);
};

await step('drive', async () => {
  await route();
  const a = await pos();
  await drive(Number(process.env.DRIVE_MS || 40000), 20);
  await shot('08-drive');
  ok(dist(a, await pos()) > 30, 'the car went somewhere');
  await p.keyboard.press('KeyV'); await W(800); await p.keyboard.press('KeyV'); await W(800);
  await setKeys(['KeyC']); await W(600); await shot('09-look-back'); await setKeys([]);
  await p.keyboard.press('KeyV'); await W(300); await p.keyboard.press('KeyV'); await W(300); await p.keyboard.press('KeyV'); await W(300);
  ok((await ev(`window.__zb.camRig.modeLabel`)) === 'near', 'V cycles back to the near chase cam');
});

await step('crash', async () => {
  if (!(await ev(`!!window.__zb.activeVehicle`))) { console.log('    note: on foot before the crash step', await ev(`JSON.stringify({ ev: window.__ev.slice(-4).map((e) => e.type + ':' + (e.text || e.title || '')), entry: !!window.__zb.entry })`)); await ev(`window.__zb.enterVehicle(window.__zb.nearestVehicleId())`); await W(3500); }
  await ev(`(() => { const z = window.__zb; window.__hits = 0; const h = z.knock.hit.bind(z.knock); z.knock.hit = (...a) => { window.__hits++; return h(...a); }; const ex = z.exitVehicle.bind(z); z.exitVehicle = (...a) => { window.__exitStack = new Error().stack; return ex(...a); }; })()`);
  const k0 = 0;
  // Chase down a moving car from 14 m behind and steer into it (real keys), three times.
  for (let i = 0; i < 3; i++) {
    const okp = await ev(`(() => { const z = window.__zb; const vs = z.activeVehicle.vehicleState; const g = vs.group; const tv = z.trafficVehicles.filter((t) => t.group.visible && !z.city.isPointBlocked(t.group.position.x - Math.sin(t.group.rotation.y) * 14, t.group.position.z - Math.cos(t.group.rotation.y) * 14, 1.4))[IDX]; if (!tv) return false; window.__tv = tv; const h = tv.group.rotation.y; g.position.x = tv.group.position.x - Math.sin(h) * 14; g.position.z = tv.group.position.z - Math.cos(h) * 14; vs.heading = h; g.rotation.y = h; vs.speed = 10; z.cameraInitialized = false; return true; })()`.replace('IDX', String(i * 2)));
    if (!okp) { console.log('    no traffic car to hit', await ev(`window.__zb.trafficVehicles.length`)); continue; }
    const h0 = await ev(`window.__hits`);
    const t0 = Date.now();
    while (Date.now() - t0 < 4000 && (await ev(`window.__hits`)) === h0) {
      const err = await ev(`(() => { const z = window.__zb; const vs = z.activeVehicle.vehicleState; const g = window.__tv.group; const a = Math.atan2(g.position.x - vs.group.position.x, g.position.z - vs.group.position.z); return Math.atan2(Math.sin(a - vs.heading), Math.cos(a - vs.heading)); })()`);
      await setKeys(['KeyW', ...(err > 0.04 ? ['KeyA'] : err < -0.04 ? ['KeyD'] : [])]);
      await W(50);
    }
    await setKeys([]);
    if (i === 0) await shot('10-crash');
    await hold(['KeyS'], 700);
  }
  ok((await ev(`window.__hits`)) > k0, `rear-ended traffic and it got knocked (${await ev('window.__hits')} hits)`);
  const still = await ev(`!!window.__zb.activeVehicle`);
  ok(still, 'still driving after the crashes' + (still ? '' : ' ' + (await ev(`(window.__exitStack || 'no exitVehicle call').split('\\n').slice(1, 7).join(' | ')`))));
});

await step('ped', async () => {
  await ev(`window.__zb.exitVehicle()`); await W(900);
  const kd = await ev(`window.__zb.debugKnockdown()`);
  await W(2500);
  // Stand next to the body: no learning tag, greeting or handshake may point at someone on the ground.
  await ev(`(() => { const z = window.__zb; const q = z.people.find((q) => z.chaos.isDown(q)); if (!q) return; const x = q.obj.position.x + 1.6, zz = q.obj.position.z; z.playerPos.set(x, z.floorY(x, zz), zz); z.playerYaw = -Math.PI / 2; z.cameraInitialized = false; })()`);
  await W(1500);
  const s = await ev(`(() => { const z = window.__zb; const t = window.__learn.target(); const down = z.people.map((q, i) => z.chaos.isDown(q) ? 'person-' + i : null).filter(Boolean); const b = window.__prog.bubble(); return { t: t?.key, down, near: z.learnPeopleNear(4, 4).map((q) => 'person-' + q.i), b: b?.id }; })()`);
  ok(s.down.length > 0, `someone was knocked down (${kd.name})`);
  ok(!s.down.includes(s.t) && !s.near.some((k) => s.down.includes(k)) && !s.down.some((k) => s.b === 'ped-' + k.slice(7)), `nothing points at the person on the ground ${JSON.stringify(s)}`);
  await shot('11-down');
});

await step('chase', async () => {
  await ev(`window.__zb.enterVehicle(window.__zb.nearestVehicleId())`); await W(3500);
  await ev(`window.__zb.debugWanted(2)`);
  await route();
  await drive(Number(process.env.CHASE_MS || 25000), 24);
  await shot('12-chase');
  ok((await ev(`window.__zb.chaos.cops.filter((c) => c.active).length`)) > 0, 'police are chasing');
});

await step('busted', async () => {
  await hold(['KeyS'], 1500);
  const t0 = Date.now();
  while (Date.now() - t0 < 30000 && (await ev(`window.__zb.chaos.state`)) !== 'busted') await W(500);
  const busted = (await ev(`window.__zb.chaos.state`)) === 'busted';
  ok(busted, `boxed in and BUSTED (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  if (!busted) { await ev(`window.__zb.debugBusted()`); }
  await W(2500);
  await shot('13-busted');
  if (await ev(`!!window.__learn.lesson()`)) {
    await W(5000);
    ok((await ev(`window.__zb.chaos.state`)) === 'busted', 'the officer waits while the lesson card is read');
    ok(!(await ev(`!!document.getElementById('vehicle-prompt')`)), 'no F prompt over the lesson card');
    await p.keyboard.press('Enter'); await W(900);
  }
  ok(await ev(`!!window.__prog.quiz()`), 'the 对不起 quiz is up');
  await ev(`window.__prog.answer(true)`);
  await W(2500);
  ok((await ev(`window.__zb.chaos.state`)) === 'free', 'cleared after 对不起');
  ok(!(await ev(`!!window.__learn.lesson()`)), 'no lesson card left behind');
  await ev(`window.__zb.debugWanted(0)`);
});

await step('taxi', async () => {
  if (await ev(`!!window.__zb.activeVehicle`)) { await ev(`window.__zb.exitVehicle()`); await W(600); }
  await ev(`window.__prog.learn('qu')`);
  await ev(`window.__prog.tp('car-yellow-taxi', 2.4)`); await W(1200);
  await p.keyboard.press('KeyF');
  await p.waitForFunction(`!!window.__zb.activeVehicle && !window.__zb.entry`, { timeout: 6000, polling: 100 }).catch(() => {});
  ok(await ev(`!!window.__prog.fare()`), 'taxi fare starts');
  await W(800);
  await ev(`(() => { const id = window.__prog.step().fare; const z = window.__zb; const map = { maxwell: [-24.5, -69.4] }; let t = map[id]; if (!t) { const sid = { temple: 'landmark-temple', bakkwa: 'npc-bakkwa', pagoda: 'landmark-pagoda', smith: 'npc-river-guide' }[id]; const q = z.spotXZ(sid); t = [q.x, q.z]; } const g = z.activeVehicle.vehicleState.group.position; g.x = t[0] + 8; g.z = t[1] + 8; })()`);
  await W(1800);
  ok(await ev(`window.__ev.some((e) => e.type === 'banner' && e.text === 'FARE PAID')`), 'FARE PAID on arrival');
});

await step('bus', async () => {
  if (await ev(`!!window.__zb.activeVehicle`)) { await ev(`window.__zb.exitVehicle()`); await W(600); }
  let got = false;
  for (let i = 0; i < 4 && !got; i++) {
    await ev(`(() => { const z = window.__zb; const bb = z.transitBuses.filter((q) => q.group.visible)[${'IDX'}]; if (!bb) return; const g = bb.group; const h = g.rotation.y; const x = g.position.x + Math.cos(h) * 2.9, zz = g.position.z - Math.sin(h) * 2.9; z.playerPos.set(x, z.floorY(x, zz), zz); z.playerYaw = Math.atan2(g.position.x - x, g.position.z - zz); z.cameraInitialized = false; })()`.replace('IDX', String(i)));
    await W(400);
    got = (await ev(`window.__zb.vehiclePrompt()?.kind`)) === 'bus';
  }
  ok(got, 'F Take the bus prompt next to a bus');
  await shot('14-bus-prompt');
  await p.keyboard.press('KeyF');
  const inBus = await p.waitForFunction(`/bus/i.test(window.__zb.activeVehicle?.spot?.name ?? '') && !window.__zb.entry`, { timeout: 8000, polling: 100 }).then(() => true, () => false);
  ok(inBus, 'driving the bus');
  if (inBus) { await route(); await drive(5000, 9); await shot('15-bus'); }
});

// ------------------------------------------------------------------ verdicts
const P = await ev(`window.__play`);
const by = {};
for (const d of P.dts) (by[d[1]] ||= []).push(d);
const fs2 = {};
for (const [k, v] of Object.entries(by)) fs2[k] = frameStats(v.slice(5));
for (const [k, v] of Object.entries(fs2)) console.log(`  frames ${k.padEnd(12)} ${JSON.stringify(v)}`);
for (const k of ['drive', 'chase']) ok(fs2[k] && fs2[k].fps >= FPS_FLOOR && fs2[k].p50 <= 1000 / FPS_FLOOR, `${k}: ${fs2[k]?.fps} fps (floor ${FPS_FLOOR}), p95 ${fs2[k]?.p95} ms`);
const overs = P.over.reduce((m, o) => ((m[`${o.mark}: ${o.k}`] = (m[`${o.mark}: ${o.k}`] || 0) + 1), m), {});
ok(P.over.length === 0, `no overlapping key prompts ${JSON.stringify(overs)}`);
ok(stuckFails === 0, `never stuck (${stuckFails} unrecoverable)`);
ok(errs.length === 0, 'no page errors ' + errs.slice(0, 4).join(' | '));
console.log(`\n${((Date.now() - T0) / 1000).toFixed(0)} s total`);
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
await b.close();
process.exit(fails ? 1 : 0);
