// Orders at every food stall headlessly (muted): flow, quiz gate (no untaught option ever shown),
// payment, energy, "the usual", prompts at the counter, screenshots.
// ZB_URL=http://localhost:8080 node tools/gates/order_check.mjs
import { CHROME, ANGLE, url, outDir } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const URL = url('skipTitle');
const OUT = outDir('gates/order');
fs.mkdirSync(OUT, { recursive: true });
const W = (ms) => new Promise((r) => setTimeout(r, ms));

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 800 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => { if (m.type() === 'error' && /order/i.test(m.text())) errs.push(m.text()); });
await p.goto(URL, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__prog && !!window.__lessons`, { timeout: 90000 });
await p.evaluate(() => window.__skipTitle && window.__skipTitle());
await W(12000);
const ev = (js) => p.evaluate(js);
let fails = 0;
const ok = (c, m) => { if (!c || process.env.V) console.log(`  ${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const O = (js) => ev(`window.__prog.order.${js}`);

// 黄老师's opening teaches 走 on her card (no head card): OK it, as a player pressing Enter would.
await p.waitForFunction(`!!document.getElementById('opening-card')`, { timeout: 60000, polling: 250 }).catch(() => {});
await p.keyboard.press('Enter'); await W(1500);
ok(await ev(`window.__prog.getBadges().some((b) => b.id === 'zou')`), '走 learned on the teacher\'s opening card');
await ev(`window.__prog.learn('nihao', 'zaijian', 'jifan')`); await W(500);

const stalls = await O('stalls()');
const mx = stalls.filter((s) => s.cuisine !== 'kopitiam');
const kopitiams = stalls.filter((s) => s.cuisine === 'kopitiam');
console.log(`stalls: ${mx.length} in Maxwell, ${kopitiams.length} kopitiams`);
ok(mx.length >= 60, `at least 60 Maxwell stalls can be ordered from (${mx.length})`);

let asks = 0, opts = 0, teach = 0;
/**
 * Run one order to the end. Returns the served view. `wrongFirst`: answer the order ask wrongly once.
 * `shots`: prefix for screenshots of each view kind (first of each kind).
 */
async function order(id, dishIdx, { qty = 1, here = 0, wrongFirst = false, shots = null, usual = false } = {}) {
  const r = await O(`open('${id}')`);
  ok(r === true, `${id}: order card opens (${r})`);
  await W(250);
  let v = await O('view()');
  ok(v?.kind === 'menu', `${id}: menu first (${v?.kind})`);
  if (shots) { await W(400); await shot(`${shots}-1-menu`); }
  const before = await O('stats()');
  if (usual) {
    ok(v.usual != null, `${id}: "the usual" offered (${v.usual})`);
    await O('choose(-1)');
  } else await O(`choose(${dishIdx})`);
  const seen = new Set();
  for (let step = 0; step < 30; step++) {
    await W(120);
    v = await O('view()');
    if (!v) { ok(false, `${id}: card closed early`); return null; }
    if (shots && !seen.has(v.kind + (v.step ?? ''))) { seen.add(v.kind + (v.step ?? '')); await W(300); await shot(`${shots}-${2 + seen.size}-${v.kind}${v.step ? '-' + v.step : ''}`); }
    if (v.kind === 'teach') { teach++; await O('cont()'); continue; }
    if (v.kind === 'ask') {
      asks++;
      // the gate: every option and every tested word is taught by now
      for (const h of [...v.options, ...v.tests]) {
        opts++;
        const un = await O(`untaught(${JSON.stringify(h)})`);
        ok(!un, `${id} ${v.ask}: option/test "${h}" is taught`);
      }
      let pick = v.correct;
      if (v.step === 'here') pick = here;
      if (v.step === 'qty') pick = qty - 1;
      if (wrongFirst && v.step === 'order' && v.options.length > 1) {
        const w = v.options.findIndex((_, k) => k !== v.correct && !v.accept.includes(k));
        await O(`pick(${w})`); await W(200);
        const v2 = await O('view()');
        ok(v2.kind === 'ask' && v2.ok === false && v2.tries === 1, `${id}: wrong order answer gets a hint and another go`);
        if (shots) await shot(`${shots}-wrong`);
        wrongFirst = false;
      }
      await O(`pick(${pick})`); await W(800);
      continue;
    }
    if (v.kind === 'pay') { await O('cont()'); continue; }
    if (v.kind === 'served') break;
  }
  ok(v.kind === 'served', `${id}: food served (${v.kind})`);
  const after = await O('stats()');
  const menu = stalls.find((s) => s.id === id).menu;
  const item = usual ? menu.find((m) => m.dish === v.dish) : menu[dishIdx];
  ok(v.dish === item.dish, `${id}: got ${v.dish} (ordered ${item.dish})`);
  ok(v.qty === (usual ? 1 : qty), `${id}: quantity ${v.qty}`);
  ok(v.cents === item.cents * v.qty, `${id}: total ${v.cents} = ${item.cents} x ${v.qty}`);
  ok(v.paid === v.cents, `${id}: paid ${v.paid}`);
  ok(Math.abs(before.cash - after.cash - v.cents / 100) < 0.011, `${id}: cash ${before.cash} -> ${after.cash} (-${v.cents / 100})`);
  ok(v.qi >= 0 && after.qi >= before.qi, `${id}: 气 energy ${before.qi.toFixed(2)} -> ${after.qi.toFixed(2)}`);
  ok(v.takeaway === (here === 1), `${id}: takeaway ${v.takeaway}`);
  await O('cont()'); await W(150);
  ok((await O('view()')) === null, `${id}: card closes`);
  return v;
}

// 1. Teach first: with nothing about ordering taught, the first order shows teach cards, never an ask.
await ev(`window.__prog.progression.qi = 0.3`);
const first = await O(`open('porridge')`); await W(200);
await O('choose(0)'); await W(300);
let v1 = await O('view()');
ok(v1.kind === 'teach' && v1.step === 'order', `first ever order is a teach card, not a test (${v1.kind} ${v1.step} ${v1.phrase})`);
ok(/^我要一碗/.test(v1.phrase), `porridge is ordered by the bowl: ${v1.phrase}`);
await O('quit()'); await W(200);
ok((await O('view()')) === null, 'Esc leaves without paying');

// 2. Prompts at the counter: walk up (teleport) to 4 stalls, check the E Order prompt, press E.
const SHOW = ['porridge', 'kopi', 'oyster', 'sugarcane', mx.find((s) => !['tiantian', 'kopi', 'porridge', 'oyster', 'roast', 'hokkien', 'sugarcane', 'fritters'].includes(s.id) && /Satay|Nasi|Prata|Briyani|Rojak/.test(s.en))?.id, mx.find((s) => /Laksa/.test(s.en) && s.id.startsWith('mx-'))?.id].filter(Boolean);
for (const [k, id] of SHOW.entries()) {
  await O(`tp('${id}')`);
  await W(2200);
  // (a queue at the counter can shoulder the player along to the next stall: step up again, up to 3 times)
  for (let k = 0; k < 3 && (await O('near()')) !== id; k++) { await O(`tp('${id}')`); await W(1500); }
  const near = await O('near()');
  const bub = await ev(`window.__prog.bubble()`);
  ok(near === id, `${id}: you are at its counter (${near})`);
  ok(bub && bub.lines.some((l) => /^E Order/.test(l)), `${id}: prompt "E Order <signature dish>": ${JSON.stringify(bub?.lines)}`);
  const tag = await ev(`document.getElementById('learn-tag')?.dataset.hanzi ?? null`);
  if (k === 0) await shot(`${id}-0-prompt`);
  await p.keyboard.press('KeyE'); await W(500);
  const v = await O('view()');
  ok(v?.kind === 'menu' && v.stall === id, `${id}: E opens its menu (${v?.kind} ${v?.stall})`);
  ok(!(await ev(`!!document.getElementById('context-bubble')`)), `${id}: other prompts hidden while the card is open`);
  ok(!(await ev(`!!document.getElementById('learn-tag')`)), `${id}: approach label hidden while the card is open`);
  await O('quit()'); await W(300);
  // full order, with screenshots, a wrong answer on the first one
  const dish = k % Math.min(3, stalls.find((s) => s.id === id).menu.length);
  await order(id, dish, { qty: 1 + (k % 2), here: k % 2, wrongFirst: k === 1, shots: `${String(k + 1).padStart(2, '0')}-${id}` });
  if (tag) console.log(`    ${id}: approach label ${tag}`);
}

// 3. Every Maxwell stall, every dish once (cycling eat-in / takeaway / quantities), driven in-page.
await O('fast(true)');
const sweep = await ev(`(async () => {
  const O = window.__prog.order;
  const W = (ms) => new Promise((r) => setTimeout(r, ms));
  const bad = [];
  let n = 0, asks = 0, opts = 0, teach = 0;
  const stalls = O.stalls().filter((s) => s.cuisine !== 'kopitiam');
  for (const [k, s] of stalls.entries()) {
    for (let i = 0; i < s.menu.length; i++) {
      const qty = 1 + ((k + i) % 3), here = (k + i) % 2;
      await W(20);
      const before = O.stats();
      if (O.open(s.id) !== true) { bad.push(s.id + ': did not open'); continue; }
      await W(5);
      let v = O.view();
      if (v?.kind !== 'menu') bad.push(s.id + ': no menu');
      O.choose(i);
      for (let step = 0; step < 40; step++) {
        await W(5);
        v = O.view();
        if (!v || v.kind === 'served') break;
        if (v.kind === 'teach' || v.kind === 'pay') { if (v.kind === 'teach') teach++; O.cont(); continue; }
        if (v.kind === 'ask') {
          if (v.ok) continue;
          asks++;
          for (const h of [...v.options, ...v.tests]) { opts++; if (O.untaught(h)) bad.push(s.id + ' ' + v.ask + ': untaught ' + h); }
          O.pick(v.step === 'here' ? here : v.step === 'qty' ? qty - 1 : v.correct);
          await W(5);
        }
      }
      await W(40);
      const after = O.stats();
      const m = s.menu[i];
      if (!v || v.kind !== 'served') { bad.push(s.id + ' ' + m.dish + ': not served (' + (v && v.kind) + ')'); O.quit(); continue; }
      if (v.dish !== m.dish) bad.push(s.id + ': got ' + v.dish + ' not ' + m.dish);
      if (v.qty !== qty) bad.push(s.id + ' ' + m.dish + ': qty ' + v.qty + ' != ' + qty);
      if (v.cents !== m.cents * qty || v.paid !== v.cents) bad.push(s.id + ' ' + m.dish + ': paid ' + v.paid + ' of ' + v.cents);
      if (Math.abs(before.cash - after.cash - v.cents / 100) > 0.011 && after.cash < before.cash + 1) bad.push(s.id + ' ' + m.dish + ': cash ' + before.cash + ' -> ' + after.cash);
      if (after.qi < before.qi) bad.push(s.id + ': qi dropped');
      if (v.takeaway !== (here === 1)) bad.push(s.id + ': takeaway wrong');
      O.cont();
      n++;
      // top up so cash never runs out mid-sweep
      if (after.cash < 40) { window.__prog.progression.reward(200, 'TEST'); await W(80); }
    }
  }
  return { n, asks, opts, teach, bad: bad.slice(0, 30), nbad: bad.length };
})()`);
asks += sweep.asks; opts += sweep.opts; teach += sweep.teach;
ok(sweep.nbad === 0, `sweep: ${sweep.n} orders served on every Maxwell board, ${sweep.nbad} problems ${JSON.stringify(sweep.bad)}`);
console.log(`ordered every dish on ${mx.length} stall boards: ${sweep.n} orders`);
await O('fast(false)');

// 4. A kopitiam in the shophouses.
if (kopitiams.length) {
  const kt = kopitiams[0];
  await O(`tp('${kt.id}')`); await W(2500);
  const bub = await ev(`window.__prog.bubble()`);
  ok(bub && bub.lines.some((l) => /^E Order/.test(l)), `kopitiam ${kt.id}: E Order prompt (${JSON.stringify(bub)})`);
  await order(kt.id, 0, { shots: `05-${kt.id}` });
} else ok(false, 'no kopitiam counters found');

// 5. The usual: after the same dish twice at a stall, it is offered; it skips straight to paying.
await order('tiantian', 0);
const u = await order('tiantian', 0, { usual: true, shots: '06-tiantian-usual' });
ok(u && u.dish === 'hainanjifan', `the usual at Tian Xian is ${u?.dish}`);

// 6. Speaking is optional and pays a bonus.
await O(`open('roast')`); await W(200); await O('choose(0)'); await W(300);
let vs = await O('view()');
const stats0 = await O('stats()');
await O('said()'); await W(900);
const stats1 = await O('stats()');
ok(stats1.cash > stats0.cash, `saying it aloud pays a bonus (${stats0.cash} -> ${stats1.cash})`);
await O('quit()');

console.log(`asks ${asks} · options/tests checked ${opts} (all taught) · teach cards ${teach}`);
ok(errs.length === 0, `no page errors: ${errs.slice(0, 3).join(' | ')}`);
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
await b.close();
process.exit(fails ? 1 : 0);
