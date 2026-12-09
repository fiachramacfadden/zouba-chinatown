// Plays every side mission end to end, headless (muted), with screenshots.
// node mis_missions.mjs [missionId ...]     (default: all six)
import { CHROME, ANGLE, url, outDir } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const URL = url('skipTitle');
const OUT = outDir('gates/missions');
fs.mkdirSync(OUT, { recursive: true });
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.argv.slice(2);
const ALL = ['chickenrice', 'taxi', 'bus', 'haggle', 'tourist', 'chase'];
const ids = only.length ? only : ALL;

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 800 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto(URL, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__prog && !!window.__lessons`, { timeout: 90000 });
await p.evaluate(() => window.__skipTitle && window.__skipTitle());
await W(12000);
const ev = (js) => p.evaluate(js);
let fails = 0;
const ok = (c, m) => { console.log(`  ${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) fails++; };
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });
const M = (js) => ev(`window.__prog.missions.${js}`);

// 黄老师's opening teaches 走 on her card (no head card): OK it, as a player pressing Enter would.
await p.waitForFunction(`!!document.getElementById('opening-card')`, { timeout: 60000, polling: 250 }).catch(() => {});
await p.keyboard.press('Enter'); await W(1500);
ok(await ev(`window.__prog.getBadges().some((b) => b.id === 'zou')`), '走 learned on the teacher\'s opening card');
// Nothing locked before the story: no missions offered yet.
ok((await M('list()')).every((m) => !m.unlocked), 'no side missions before the Act 1 words');
await ev(`window.__prog.learn('nihao', 'zaijian', 'jifan', 'qu', 'che', 'xiache', 'duoshaoqian', 'zainali')`);
await W(800);
const list = (await M('list()')).filter((m) => !m.id.startsWith('hongle')); // story chapters unlock in order (tests/story_check.mjs)
ok(list.every((m) => m.unlocked), `all side missions unlock with their words: ${list.map((m) => m.id + (m.unlocked ? '+' : '-')).join(' ')}`);
await W(4500);
ok((await ev(`window.__ev.filter(e => e.type === 'notify' && (/New side mission/.test(e.title) || /yellow ◆ on your map/.test(e.body || ''))).length`)) >= 1, 'unlock notification');

const START = { chickenrice: ['stall-tiantian', 2.2], taxi: ['car-blue-taxi', 2.4], bus: ['npc-bus-auntie', 2.2], haggle: ['npc-souvenir-auntie', 2.2], tourist: ['npc-lost-tourist', 2.2], chase: ['car-red-gt', 2.6] };

async function worldStep(id, hud) {
  const o = hud.objective?.text ?? '';
  if (/Carry your tray/.test(o)) { await ev(`window.__prog.tp('seat-maxwell', 1.2)`); await W(1500); }
  else if (/Get in the taxi/.test(o)) { await ev(`window.__zb.enterVehicle('car-blue-taxi')`); await W(2500); }
  else if (/Get in the (Crimson GT|red saloon)/.test(o)) { await ev(`window.__zb.enterVehicle('car-red-gt')`); await W(2500); }
  else if (id === 'taxi' && (await ev(`window.__prog.step().fare`))) {
    // Drive to the fare (teleport the taxi next to the destination, as session D does).
    await ev(`(() => { const id = window.__prog.step().fare; const z = window.__zb; const map = { maxwell: [-24.5, -69.4] }; let t = map[id]; if (!t) { const sid = { temple: 'landmark-temple', bakkwa: 'npc-bakkwa', pagoda: 'landmark-pagoda', smith: 'npc-river-guide' }[id]; const q = z.spotXZ(sid); t = [q.x, q.z]; } const g = z.activeVehicle.vehicleState.group.position; g.x = t[0] + 8; g.z = t[1] + 8; })()`);
    await W(1500);
  } else if (/Walk Mr Wang/.test(o)) {
    const d = await ev(`(() => { const t = window.__zb.spotXZ('landmark-temple'); const q = window.__zb.playerPos; return Math.hypot(t.x - q.x, t.z - q.z); })()`);
    if (!worldStep.half) { worldStep.half = true; await ev(`window.__prog.tp('landmark-temple', ${Math.max(26, Math.min(40, d * 0.5))})`); await W(2500); await shot(`${id}-3-follow`); }
    else { await ev(`window.__prog.tp('landmark-temple', 9)`); await W(2500); }
  } else if (/Floor it/.test(o)) {
    await p.keyboard.down('KeyW');
    for (let k = 0; k < 40; k++) { await W(250); const s = await ev(`window.__prog.missions.hud().objective?.text`); if (!/Floor it/.test(s ?? '')) break; }
    await p.keyboard.up('KeyW');
    if (/Floor it/.test((await M('hud()')).objective?.text ?? '')) console.log('    (could not reach 60 km/h on this road)');
  } else if (/police are coming/.test(o)) { await M('copNear(true)'); await W(800); }
  else if (hud.callout?.hz === '停车！') {
    await shot(`${id}-3-callout-tingche`);
    await p.keyboard.up('KeyW'); await p.keyboard.down('KeyS');
    for (let k = 0; k < 30 && (await M('hud()')).callout?.hz === '停车！'; k++) await W(200);
    await p.keyboard.up('KeyS');
  } else if (hud.callout?.hz === '下车！') {
    await shot(`${id}-4-callout-xiache`);
    await p.keyboard.press('KeyF'); await W(1500);
    if ((await M('hud()')).callout?.hz === '下车！') { await ev(`window.__zb.exitVehicle()`); await W(800); }
  } else await W(250);
}

async function play(id, { wrongFirst = true } = {}) {
  console.log(`\n== ${id}`);
  worldStep.half = false;
  const [spot, d] = START[id];
  await ev(`window.__prog.tp('${spot}', ${d})`); await W(1600);
  const offer = await M('offer()');
  const bub = await ev(`window.__prog.bubble()`);
  ok(offer === id && (bub?.lines ?? []).some((l) => l.startsWith('E ') && /Start|Replay/.test(l)), `${id}: start prompt (${JSON.stringify(bub?.lines)})`);
  if (offer !== id) console.log('    DIAG', JSON.stringify(await ev(`(() => { const z = window.__zb; const p = window.__prog.pos(); const c = z.spotXZ('${spot}'); return { pos: p, spot: c, d: c && p ? Math.hypot(c.x - p.x, c.z - p.z) : null, driving: Boolean(z.activeVehicle), hud: window.__prog.missions.hud(), view: window.__prog.missions.view(), ui: window.__ui?.state?.(), gates: window.__prog.missions.gates?.(), list: window.__prog.missions.list().filter((m) => m.id === '${id}') }; })()`)));
  await shot(`${id}-0-marker`);
  await p.keyboard.press('KeyE'); await W(900);
  let v = await M('view()');
  ok(v?.kind === 'intro' && v.mission === id && v.words.length >= 1 && v.words.length <= 3, `${id}: E opens a short briefing (you'll pick up ${v?.words?.join(' ')}), no vocab list`);
  await shot(`${id}-1-briefing`);
  await p.keyboard.press('Enter'); await W(700);
  // Action first: subtitles play while you act (Enter skips), words arrive on in-place cards,
  // one-key actions (T say, E pay/wave), at most one choice (digit keys).
  let subs = 0, cards = new Set(), prompts = 0, choices = new Set(), wrongShown = false, summary = null, subKey = '', subT = 0, cardShot = false, subShot = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 150000) {
    v = await M('view()');
    if (v?.kind === 'fail') { ok(false, `${id}: failed: ${v.reason}`); await shot(`${id}-fail`); await M('quit()'); return; }
    if (v?.kind === 'summary') { summary = v; break; }
    if (v) { ok(false, `${id}: unexpected standing card ${v.kind}`); await p.keyboard.press('Enter'); await W(500); continue; }
    const h = await M('hud()');
    if (!h.active) break;
    if (h.card) { cards.add(h.card.hz); if (!cardShot) { cardShot = true; await shot(`${id}-2-card`); } }
    if (h.choice && h.choice.ok === null) {
      choices.add(h.choice.id);
      if (h.choice.tries === 0) await shot(`${id}-3-choice`);
      if (wrongFirst && !wrongShown && h.choice.tries === 0 && h.choice.options.length > 1) {
        const wrongIdx = await ev(`(() => { const c = window.__prog.missions.hud().choice; return c.options.findIndex((_, i) => i !== c.right); })()`);
        // a wrong pick is only "wrong" if that option is not also right (some choices accept several)
        wrongShown = true;
        await p.keyboard.press(`Digit${wrongIdx + 1}`); await W(900);
        const w = await M('hud()');
        if (w.choice && w.choice.tries === 1) { ok(true, `${id}: a wrong pick gets a reply and a retry, no fail`); await shot(`${id}-3-hint`); }
        continue;
      }
      await p.keyboard.press(`Digit${h.choice.right + 1}`); await W(900);
      continue;
    }
    if (h.prompt && !h.prompt.pressed) {
      prompts++;
      if (prompts === 1) await shot(`${id}-4-prompt`);
      await p.keyboard.press(h.prompt.key === 'KeyE' ? 'KeyE' : 'KeyT'); await W(500);
      if ((await M('hud()')).prompt && !(await M('hud()')).prompt.pressed) await M('press()');
      continue;
    }
    if (h.sub) {
      const k = `${h.sub.who}|${h.sub.hz}|${h.sub.en}`;
      if (k !== subKey) { subKey = k; subT = Date.now(); subs++; if (!subShot && subs >= 2) { subShot = true; await shot(`${id}-2-subtitle`); } }
      else if (Date.now() - subT > 900) { await p.keyboard.press('Enter'); await W(250); }
    }
    await worldStep(id, h);
  }
  ok(!!summary, `${id}: reached the summary (${subs} subtitles, cards ${[...cards].join(' ')}, ${prompts} one-key actions, ${choices.size} choice)`);
  ok(choices.size <= 1, `${id}: at most one choice (${[...choices].join(',') || 'none'})`);
  if (!summary) { await shot(`${id}-stuck`); console.log('    view', JSON.stringify(await M('view()')), 'hud', JSON.stringify(await M('hud()'))); await M('quit()'); return; }
  await shot(`${id}-5-summary`);
  ok(summary.badge, `${id}: badge ${summary.badge}, +$${summary.cash}`);
  ok(summary.words.length >= 1 && summary.words.every((w) => w.dueIn > 0), `${id}: phrasebook updated (${summary.words.map((w) => `${w.hz}:${w.firstTry === undefined ? 'seen' : w.firstTry ? 'ok' : 'help'}`).join(' ')})`);
  await p.keyboard.press('Enter'); await W(800);
  ok(!(await M('view()')) && !(await M('hud()')).active, `${id}: card closed, mission over`);
}

const cash0 = await ev(`window.__prog.progression.money`);
for (const id of ids) await play(id);
const cash1 = await ev(`window.__prog.progression.money`);
ok(cash1 > cash0, `cash went up: ${cash0} -> ${cash1}`);
const bad = await ev(`window.__prog.getBadges().map(b => b.id)`);
ok(ids.every((id) => bad.includes({ chickenrice: 'diancai', taxi: 'zaike', bus: 'zuobashi', haggle: 'huanjia', tourist: 'dailu', chase: 'tingdong' }[id])), `mission badges: ${bad.join(',')}`);

// Kind fail + retry, and Esc to leave (on the bus mission, a replay now).
console.log('\n== fail / retry / leave');
const FS = ids.includes('bus') ? 'bus' : ids[0];
await ev(`window.__prog.tp('${START[FS][0]}', ${START[FS][1]})`); await W(1500);
ok(((await ev(`window.__prog.bubble()`))?.lines?.[0] ?? '').includes('Replay'), 'done missions offer a replay');
await M(`start('${FS}')`); await W(600);
await shot('replay-intro');
await p.keyboard.press('Enter'); await W(800);
await M(`fail('Test: this stage failed on purpose.')`); await W(1600);
let fv = await M('view()');
ok(fv?.kind === 'fail', `fail card: ${fv?.reason}`);
await shot('fail-card');
await p.keyboard.press('Enter'); await W(1200);
fv = await M('view()');
ok(fv && fv.kind !== 'intro' && fv.mission === FS || (!fv && (await M('hud()')).active === FS), 'Enter retries straight from the scene (no intro again)');
await p.keyboard.press('Escape'); await W(800);
ok(!(await M('view()')) && !(await M('hud()')).active, 'Esc leaves the mission');
ok((await ev(`window.__ev.filter(e => e.type === 'notify' && /Mission paused/.test(e.title)).length`)) >= 1, 'kind "mission paused" note');
await shot('map-markers');

ok(errs.length === 0, `no page errors ${errs.slice(0, 3).join(' | ')}`);
console.log(fails ? `\n${fails} FAILURE(S)` : '\nALL PASSED');
await b.close();
process.exit(fails ? 1 : 0);
