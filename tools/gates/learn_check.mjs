// Learning layer check: approach labels, inspect card, review, and the quiz gate, in a real page.
import { CHROME, ANGLE, url, outDir } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import { zouGate } from '../lib/zougate.mjs';
const URL = url('skipTitle');
const OUT = outDir('gates/learn');
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 800 });
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message.slice(0, 200)));
let fails = 0;
const ok = (c, l) => { console.log(`  ${c ? 'PASS' : 'FAIL'} ${l}`); if (!c) fails++; };
const ev = (js) => p.evaluate(js);
await p.goto(URL, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__prog && !!window.__learn`, { timeout: 60000, polling: 250 });
await ev(`window.__skipTitle && window.__skipTitle()`);
// 黄老师's opening card teaches 走 (no head card). A new player is frozen until 走 is said; this test
// server has no voice check, so the card's "Press Enter to walk anyway" fallback opens walking.
const opened = await p.waitForFunction(`!!document.getElementById('opening-card')`, { timeout: 60000, polling: 250 }).then(() => true, () => false);
ok(opened && !(await ev(`!!document.getElementById('head-card')`)), "teacher's opening card is up (no head card)");
await zouGate({ p, ev, ok });
ok(!(await ev(`!!document.getElementById('opening-card')`)), 'Enter (walk anyway) continues past her 走 card');
ok(await ev(`window.__prog.getBadges().some(b => b.id === 'zou')`), '走 learned');
await p.waitForFunction(`window.__learn.size() > 500`, { timeout: 60000, polling: 500 }).catch(() => {});
console.log('    static index', await ev(`window.__learn.size()`), 'words', await ev(`window.__learn.count()`));
ok((await ev(`window.__learn.size()`)) > 500, 'static index built');

async function visit(name, setup, back = 4.5, side = 0, kind = null) {
  await ev(`window.__learn.only(${kind ? `'${kind}'` : 'null'})`);
  const at = await ev(setup);
  if (!at || typeof at === 'string') { ok(false, `${name}: setup ${JSON.stringify(at)}`); return null; }
  if (at.nx !== undefined && (at.nx || at.nz !== 1)) await ev(`window.__learn.place(${at.x + at.nx * back + at.nz * side}, ${at.z + at.nz * back - at.nx * side}, ${at.x}, ${at.z})`);
  else await ev(`window.__learn.goto(${at.x}, ${at.z}, ${back}, ${side})`);
  await W(2600);
  // Labels are opt-in: standing there shows nothing until you hold Q to look.
  const t0 = await ev(`window.__learn.target()`);
  ok(!t0, `${name}: no label until you look (${t0?.hz ?? 'none'})`);
  await p.keyboard.down('KeyQ');
  await W(1600);
  const t = await ev(`window.__learn.target()`);
  console.log(`    ${name}:`, JSON.stringify(t));
  await p.screenshot({ path: `${OUT}/learn-${name}-label.png` });
  ok(t && t.near, `${name}: holding Q shows the label (${t?.hz} ${t?.py} · ${t?.en})`);
  await p.keyboard.up('KeyQ');
  await W(400);
  ok(!(await ev(`window.__learn.card()`)), `${name}: letting go of a held Q opens nothing`);
  await p.keyboard.press('KeyQ');
  await W(700);
  const card = await ev(`window.__learn.card()`);
  await p.screenshot({ path: `${OUT}/learn-${name}-card.png` });
  ok(!!card, `${name}: Q opens the inspect card (${card?.hz})`);
  ok(!(await ev(`!!window.__prog.quiz()`)), `${name}: no quiz, nothing forced`);
  await p.keyboard.press('KeyQ');
  await W(400);
  ok(!(await ev(`window.__learn.card()`)), `${name}: Q closes it`);
  if (kind) ok(t?.kind === kind, `${name}: labelled as ${kind}`);
  await ev(`window.__learn.only(null)`);
  return t;
}

await W(9000); // let the unlock banners (and her brief objective line) clear before the screenshots
const before = await ev(`window.__learn.count()`);
await visit('blue-taxi', `window.__zb.spotXZ('car-blue-taxi')`, 3.2, -3.6, 'vehicle');
await visit('shop-sign', `window.__learn.nearest('shop', 2)`, 4.2, 0.8, 'shop');
await visit('tree', `window.__learn.nearest('tree', 3)`, 5.2, 1, 'tree');
await visit('bus-stop', `window.__learn.nearest('busstop')`, 5.5, 1.5, 'busstop');
await ev(`window.__prog.tp('stall-tiantian', 1)`); await W(1200);
await visit('hawker-stall', `window.__learn.nearest('stall')`, 3.6, 0.6, 'stall');
// A bus coming towards you: stand on the kerb ahead of it, looking at it.
{
  await ev(`window.__learn.only('bus')`);
  const b0 = await ev(`(() => { const b = window.__zb.transitBuses.find((t) => t.type === 'double') || window.__zb.transitBuses[0]; return [b.group.position.x, b.group.position.z]; })()`);
  await W(400);
  const at = await ev(`(() => { const b = window.__zb.transitBuses.find((t) => t.type === 'double') || window.__zb.transitBuses[0]; const x = b.group.position.x, z = b.group.position.z; let fx = x - ${b0[0]}, fz = z - ${b0[1]}; const l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l; const blocked = (px, pz) => window.__zb.city?.isPointBlocked?.(px, pz, 0); for (const sd of [4.2, -4.2, 6, -6]) { const px = x + fx * 18 + fz * sd, pz = z + fz * 18 - fx * sd; if (!blocked(px, pz)) { window.__learn.place(px, pz, x, z); return [px, pz, sd]; } } return null; })()`);
  console.log('    bus place', JSON.stringify(at));
  await ev(`window.__learn.look(true)`);
  await W(1100);
  const t = await ev(`window.__learn.target()`);
  await ev(`window.__learn.look(false)`);
  console.log('    bus:', JSON.stringify(t));
  await p.screenshot({ path: `${OUT}/learn-bus-label.png` });
  ok(t && t.kind === 'bus', `bus: labelled as it comes in (${t?.hz} · ${t?.en})`);
  await ev(`window.__learn.only(null)`);
}
await visit('street-sign', `window.__learn.nearest('sign')`, 4, 1, 'sign');
await visit('any', `window.__learn.nearest('shop', 6)`, 4, 0);
const after = await ev(`window.__learn.count()`);
ok(after > before + 8, `words met by walking up and looking: ${before} -> ${after}`);

// Review only uses seen words.
await ev(`Object.keys(window.__phrasebook.all()).forEach((id) => window.__phrasebook.queue(id, -1000))`);
await W(300);
await ev(`window.__learn.review()`);
await W(500);
const rs = await ev(`window.__learn.reviewState()`);
await p.screenshot({ path: `${OUT}/learn-review.png` });
ok(!!rs && (await ev(`!!window.__phrasebook.word('${rs?.id}')`)), `review asks about a seen word (${rs?.id}, ${rs?.kind})`);
await p.keyboard.press(`Digit${(rs?.correct ?? 0) + 1}`);
await W(1200);
await p.keyboard.press('KeyJ');
await W(300);

// The gate: wipe what was taught, then a police stop must teach before it tests.
await ev(`window.__phrasebook.reset()`);
await W(300);
await ev(`window.__zb.debugBusted ? window.__zb.debugBusted() : null`);
await W(1500);
let lesson = await ev(`window.__learn.lesson()`);
if (!lesson) { await ev(`(() => { window.__prog.learn(); })()`); }
console.log('    lesson', JSON.stringify(lesson), 'quiz', await ev(`!!window.__prog.quiz()`));
await p.screenshot({ path: `${OUT}/learn-gate-lesson.png` });
ok(!!lesson && !(await ev(`!!window.__prog.quiz()`)), 'police stop with nothing taught: lesson first, no quiz');
await p.keyboard.press('Enter');
await W(900);
ok(await ev(`!!window.__prog.quiz()`), 'after Continue, the quiz opens (taught, then tested)');
await ev(`window.__prog.answer(true)`);
await W(800);
ok(errs.length === 0, 'no page errors ' + errs.slice(0, 3).join(' | '));
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
await b.close();
process.exit(fails ? 1 : 0);
