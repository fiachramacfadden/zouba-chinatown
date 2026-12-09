// The interface audit's screenshots (docs/ui/AUDIT.md): one session walks every screen and overlay
// and saves a JPEG of each at 1280x720 and 1920x1080 into docs/ui/shots/.
//
//   tools/gates/withbrowser.sh node tools/ui/audit.mjs [prefix=after] [screen,...]
//
// Against the test server (tools/gates/serve.sh); ZB_SOFTWARE_GL=1 on a machine with no GPU. Takes
// 10 to 40 minutes depending on the GPU (the city loads once).
//
// Screens: title, opening, hud, subtitle, wordcard, choice, phone (home, teacher, words, places,
// settings), journal, badges, controls, mission, order (menu, teach, ask, pay, served), lesson, quiz.
// Uses the debug hooks the gates use (window.__ui, __prog, __zb, __learn). Each screen is tried on
// its own: one that cannot be reached is reported and skipped.
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { ANGLE, CHROME, REPO, url } from '../lib/env.mjs';

const PREFIX = process.argv[2] || 'after';
const ONLY = (process.argv[3] || '').split(',').filter(Boolean);
const OUT = path.join(REPO, 'docs/ui/shots');
fs.mkdirSync(OUT, { recursive: true });
const SIZES = [[1280, 720], [1920, 1080]];
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const want = (n) => !ONLY.length || ONLY.includes(n);

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 900000, args: ['--mute-audio', ...ANGLE, '--ignore-gpu-blocklist', '--window-size=1280,720'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 720 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
const ev = (fn, ...a) => p.evaluate(fn, ...a);
async function until(fn, ms, what, ...a) {
  const t0 = Date.now();
  for (;;) {
    try {
      const v = await p.evaluate(fn, ...a);
      if (v) return v;
    } catch {
      /* page busy */
    }
    if (Date.now() - t0 > ms) {
      console.log(`  (timed out waiting for ${what})`);
      return null;
    }
    await W(400);
  }
}
/** Both sizes (or one): resize, let the layout and the camera settle, save. */
async function shot(name, sizes = SIZES) {
  for (const [w, h] of sizes) {
    await p.setViewport({ width: w, height: h });
    await W(1800);
    const f = path.join(OUT, `${PREFIX}-${name}-${w}.jpg`);
    await p.screenshot({ path: f, type: 'jpeg', quality: w > 1500 ? 74 : 80 });
    console.log(`  ${path.relative(REPO, f)} ${(fs.statSync(f).size / 1024).toFixed(0)} KB`);
  }
  await p.setViewport({ width: 1280, height: 720 });
}
async function screen(name, fn) {
  if (!want(name)) return;
  console.log(name);
  try {
    await fn();
  } catch (e) {
    console.log(`  skipped: ${String(e.message || e).slice(0, 160)}`);
  }
}
const key = async (code, ms = 700) => {
  await p.keyboard.press(code);
  await W(ms);
};
const city = () => until(() => { const st = window.__zb?.getLoadState?.(); return Boolean(st && (st.ready || (st.marks?.people > 0 && st.marks?.cars > 0))); }, 900000, 'the city');

// ---- title and the opening, from a fresh page
await p.goto(url('title'), { waitUntil: 'domcontentloaded', timeout: 180000 });
await screen('loading', async () => {
  await W(5000);
  await shot('loading');
});
await city();
await until(() => /Start/.test(document.body.innerText), 300000, 'the start button');
await W(2500);
await screen('title', () => shot('title'));
await key('Enter', 3000);
await screen('opening', async () => {
  await until(() => document.getElementById('opening-card'), 30000, 'the opening card');
  await shot('opening');
});
await key('Enter', 1500);
await ev(() => window.__prog?.lessons?.skipOpening?.());
await W(4000);
await screen('hud', () => shot('hud'));

await screen('subtitle', async () => {
  await ev(() => void window.__ui.subtitle.say('Auntie Ling', '你要喝什么？', 'nǐ yào hē shénme?', 'What do you want to drink?', { target: ['喝'], ms: 60000 }));
  await shot('subtitle');
  await key('Enter');
});
await screen('wordcard', async () => {
  const near = await ev(() => window.__zb.learnPeopleNear?.(18, 6) ?? []);
  if (!near.length) throw new Error('nobody near');
  await ev((i) => window.__ui.wordCard.show({ person: i }, { hz: '你好', py: 'nǐ hǎo', en: 'hello' }, { actions: [{ code: 'KeyE', key: 'E', label: 'Say it', run: () => undefined }] }), near[0].i);
  await shot('wordcard');
  await key('Escape');
});
await screen('choice', async () => {
  await ev(() => void window.__ui.choice.ask([{ label: 'hello', hz: '你好' }, { label: 'thank you', hz: '谢谢' }, { label: 'goodbye', hz: '再见' }], 'Which one is “thank you”?'));
  await shot('choice');
  await key('Digit2');
});

// ---- the phone and its apps
await screen('phone', async () => {
  await key('Tab', 1200);
  await shot('phone');
  for (const app of ['teacher', 'passport', 'gps', 'settings']) {
    const ok = await ev((a) => {
      const el = document.querySelector(`#phone .pn-app[data-app="${a}"]`);
      el?.click();
      return Boolean(el);
    }, app);
    if (!ok) continue;
    await W(900);
    await shot(`phone-${app}`, [SIZES[0]]);
    await ev(() => document.querySelector('#phone [aria-label="Back"]')?.click());
    await W(600);
  }
  await key('Tab');
});
await screen('journal', async () => {
  await key('KeyJ', 1200);
  await shot('journal');
  await key('Escape');
});
await screen('badges', async () => {
  await key('KeyB', 1200);
  await shot('badges', [SIZES[0]]);
  await key('Escape');
});
await screen('controls', async () => {
  await key('Slash', 1200);
  await shot('controls');
  await key('Escape');
});

// ---- a side mission's card
await screen('mission', async () => {
  const list = await ev(() => window.__prog.missions.list());
  const m = list.find((x) => x.unlocked && !x.done) ?? list[0];
  if (!m) throw new Error('no mission');
  await ev((id) => window.__prog.missions.start(id), m.id);
  await W(2000);
  await shot('mission');
  await ev(() => window.__prog.missions.quit?.());
  await key('Escape', 1500);
});

// ---- ordering at Maxwell (Tian Tian)
await screen('order', async () => {
  await ev(() => window.__prog.learn('nihao', 'zaijian', 'jifan'));
  await ev(() => window.__prog.order.tp('tiantian'));
  await W(12000);
  await shot('maxwell');
  if ((await ev(() => window.__prog.order.open('tiantian'))) !== true) throw new Error('order did not open');
  await W(1500);
  await shot('order-menu');
  await ev(() => window.__prog.order.choose(0));
  const seen = new Set();
  for (let i = 0; i < 16; i++) {
    await W(900);
    const v = await ev(() => window.__prog.order.view());
    if (!v) break;
    const k = v.kind === 'teach' || v.kind === 'ask' ? `${v.kind}-${v.step}` : v.kind;
    if (!seen.has(k) && ['teach-order', 'ask-order', 'ask-here', 'pay', 'served'].includes(k)) {
      seen.add(k);
      await shot(`order-${k}`, k === 'teach-order' || k === 'ask-order' ? SIZES : [SIZES[0]]);
    }
    if (v.kind === 'teach' || v.kind === 'pay' || v.kind === 'served') await ev(() => window.__prog.order.cont());
    else if (v.kind === 'ask') await ev((c) => window.__prog.order.pick(c), v.step === 'here' || v.step === 'qty' ? 0 : v.correct);
  }
});

// ---- a quiz: the car one (its words are taught first if they are new: the lesson card)
await screen('quiz', async () => {
  await ev(() => window.__prog.carQuiz());
  await W(2500);
  if (await ev(() => Boolean(window.__learn?.lesson?.()))) {
    await shot('lesson');
    await key('Enter', 1500);
  }
  if (!(await until(() => Boolean(window.__prog.quiz()), 8000, 'the quiz'))) throw new Error('no quiz');
  await W(800);
  await shot('quiz');
  await ev(() => window.__prog.answer(false));
  await W(1500);
});

console.log(errs.length ? `page errors: ${errs.slice(0, 5).join(' | ')}` : 'no page errors');
await b.close();
