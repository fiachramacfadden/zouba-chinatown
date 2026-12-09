// Browser check for the lesson course (src/lessons). Needs a GPU machine (the city is WebGL).
//
//   npm i --no-save puppeteer-core
//   npm run dev            # or a preview build
//   URL=http://localhost:5173 CHROME=/path/to/chrome node tests/lessons_check.mjs
//   (or PORT=8094 for a local server; CHROME defaults to Google Chrome on macOS, else /usr/bin/google-chrome)
//
// Optional env: HEADLESS=0 to watch, OUT=dir for screenshots (default tests/out).
// Covers: the teacher's opening (走 taught once, no head card, no "didn't hear you"), the teacher
// lesson flow (pre-teach → task in the world → debrief with your exchange replayed), a tour stop,
// an errand by text, a context review moment, no word labels while driving, and classes on Z
// (desk and board, 2-3 items, rotating check formats).
// Uses the debug hooks on window.__prog (lessons, labels, tp, tpXZ, taxi, unlock).
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

// ?title: headless browsers skip the title screen by default; this check starts from it.
const URL = process.env.URL || `http://localhost:${process.env.PORT || 5173}/?title`;
const CHROME =
  process.env.CHROME ||
  process.env.PUPPETEER_EXECUTABLE_PATH ||
  (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : '/usr/bin/google-chrome');
const OUT = process.env.OUT || 'tests/out';
fs.mkdirSync(OUT, { recursive: true });

let fails = 0;
const results = [];
const ok = (cond, msg) => {
  results.push(`${cond ? 'PASS' : 'FAIL'} ${msg}`);
  console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`);
  if (!cond) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: process.env.HEADLESS === '0' ? false : 'new',
  args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist', '--enable-gpu', '--autoplay-policy=no-user-gesture-required', '--window-size=1440,900'],
  defaultViewport: { width: 1440, height: 900 },
});
const page = await browser.newPage();
// The word budget (src/ui/words.ts): every surface shown during this run is measured against it.
await page.evaluateOnNewDocument(() => {
  try {
    sessionStorage.setItem('zbWordsWatch', '1');
  } catch {
    /* no storage: the check below reports nothing measured */
  }
});
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const ev = (fn, ...a) => page.evaluate(fn, ...a);
const shot = (name) => page.screenshot({ path: path.join(OUT, `${name}.png`) });
async function until(fn, ms, what, ...args) {
  const t0 = Date.now();
  for (;;) {
    try {
      const v = await page.evaluate(fn, ...args);
      if (v) return v;
    } catch {
      /* page busy */
    }
    if (Date.now() - t0 > ms) {
      ok(false, `timed out waiting for ${what}`);
      return null;
    }
    await sleep(300);
  }
}
const L = () => ev(() => window.__prog?.lessons?.state());
const step = () => ev(() => window.__prog?.lessons?.state()?.step ?? null);

/** Drive the current activity: continue cards, answer asks right, teleport to each task target. */
async function drive(stopAt, maxMs = 90_000) {
  const t0 = Date.now();
  let lastTp = '';
  while (Date.now() - t0 < maxMs) {
    const s = await L();
    if (!s?.act) return s;
    if (stopAt && stopAt(s)) return s;
    if (s.step === 'ask') await ev(() => window.__prog.lessons.answer(true));
    else if (s.step) await ev(() => window.__prog.lessons.cont());
    else if (s.target) {
      const key = `${s.objective}|${s.target.x.toFixed(1)}|${s.target.z.toFixed(1)}`;
      if (key !== lastTp) {
        lastTp = key;
        await ev((x, z) => window.__prog.tpXZ(x, z), s.target.x + 1.2, s.target.z);
      }
    }
    await sleep(450);
  }
  ok(false, 'activity did not finish in time');
  return L();
}

// ---------------------------------------------------------------- boot, fresh learner
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await ev(() => {
  for (const k of Object.keys(localStorage)) if (k.startsWith('zouba')) localStorage.removeItem(k);
});
await page.reload({ waitUntil: 'domcontentloaded' });
// ready = the title shows its Start button (it is not rendered while the street is still loading)
await until(() => !!document.querySelector('[data-testid="title-start"]'), 180_000, 'title screen ready');
await page.keyboard.press('Enter');
await until(() => window.__zbTitleGone && window.__prog?.lessons, 60_000, 'title gone and hooks up');

// ---------------------------------------------------------------- 1. the opening
const opening = // (!! : a DOM node does not survive page.evaluate's serialisation, it comes back undefined)
await until(() => !!document.getElementById('opening-card'), 60_000, 'the teacher opening card');
ok(Boolean(opening), 'opening: 黄老师 opening card appears once the street is playable');
await shot('01-opening');
ok((await L())?.act?.id === 'first-steps', 'opening: the first-steps lesson is running');
ok(!(await ev(() => /Didn't hear you/i.test(document.body.innerText))), 'opening: no "didn\'t hear you" nagging');
// Walking off is the proof: hold W.
await page.keyboard.down('KeyW');
await sleep(2200);
await page.keyboard.up('KeyW');
await until(() => !document.getElementById('opening-card'), 10_000, 'opening card to close on walking');
ok(await ev(() => window.__prog.getBadges().some((b) => b.id === 'zou')), 'opening: 走 learned by walking');
const obj = await L();
ok(/Maxwell|黄老师/.test(obj?.objective ?? ''), `opening: objective points to the teacher (${obj?.objective})`);
// No 走 card hanging over the player's head while walking around, and no 走 word sheet either.
await sleep(1500);
ok(!(await ev(() => !!(document.getElementById('opening-card') || document.getElementById('head-card')))), 'opening: no head card after 走 is learned');
ok(!(await ev(() => window.__prog.lessons.onScreen())).includes('lesson-sheet'), 'opening: no persistent word sheet for the walk to her table');
// Her line is brief: it fades from the HUD after a few seconds, while her marker stays on the map.
await sleep(8000);
ok(!(await ev(() => window.__prog.objective()?.text)), 'opening: the objective line fades');
ok(Boolean(await ev(() => window.__prog.lessons.target())), 'opening: her map marker stays');
await drive((s) => s.step === 'debrief');
await shot('02-opening-debrief');
await drive();
ok(await ev(() => window.__prog.lessons.done('first-steps')), 'opening: first-steps done after meeting her');

// ---------------------------------------------------------------- 2. a teacher lesson, in person
await ev(() => window.__prog.tp('npc-teacher-ng', 1.5));
await sleep(1200);
const started = await ev(() => window.__prog.lessons.start('greetings'));
ok(started === true, `lesson: greetings starts at her table (${started})`);
ok((await L())?.act?.via === 'person', 'lesson: taken in person next to 黄老师');
const seen = new Set();
await drive((s) => {
  if (s.step) seen.add(s.step);
  return s.step === 'debrief';
});
ok(['intro', 'model', 'teach', 'focus', 'ask'].every((x) => seen.has(x)), `lesson: listen → teach → focus → check, in order (saw ${[...seen].join(',')})`);
ok(await ev(() => Boolean(document.getElementById('ls-replay'))), 'lesson: debrief replays your exchange at the kopi stall');
await shot('03-lesson-debrief');
await ev(() => window.__prog.lessons.cont());
await sleep(600);
ok(await ev(() => window.__prog.lessons.done('greetings')), 'lesson: greetings done');

// A lesson "about what I'm doing now" at the kopi stall respects the course order.
await ev(() => window.__prog.tp('stall-kopi', 2));
await sleep(1500);
const now = await ev(() => window.__prog.lessons.now());
ok(now === 'survival' || now === 'numbers' || now === 'kopi', `lesson: at the kopi stall the teacher offers ${now} (kopi, or what it builds on)`);

// ---------------------------------------------------------------- 3. a tour stop
await ev(() => window.__prog.lessons.tour());
await drive((s) => s.step === 'stop', 60_000);
await shot('04-tour-stop');
ok((await L())?.step === 'stop', 'tour: arrived at stop 1 (Pagoda Street) and the story card is up');
await drive((s) => s.step === 'ask');
ok(Boolean((await L())?.ask), 'tour: the stop has a small task');
await ev(() => window.__prog.lessons.answer(true));
await sleep(400);
await ev(() => window.__prog.lessons.cont());
await until(() => window.__prog.lessons.store().tourStop === 1, 8000, 'tour progress saved');
await ev(() => window.__prog.lessons.quit());

// ---------------------------------------------------------------- 4. an errand by text
await ev(() => window.__prog.lessons.complete('survival', 'numbers', 'kopi'));
await ev(() => window.__prog.lessons.sendErrand('teacher-kopi'));
await until(() => !!document.getElementById('teacher-toast'), 5000, 'the errand text toast');
await shot('05-errand-text');
ok((await ev(() => window.__prog.lessons.errand('teacher-kopi'))) === true, 'errand: taken from the text');
await drive();
ok(await ev(() => Boolean(window.__prog.lessons.store().errandsDone['teacher-kopi'])), 'errand: kopi bought and brought back to 黄老师');

// ---------------------------------------------------------------- 5. a context review moment
await ev(() => window.__prog.tp('stall-kopi', 2));
await sleep(800);
ok((await ev(() => window.__prog.lessons.review('rv-kopi-dabao'))) === true, 'review: the kopi auntie asks "here or takeaway?"');
await sleep(600);
await shot('06-review-moment');
await drive();

// ---------------------------------------------------------------- 6. no labels while driving
await ev(() => window.__prog.unlock());
await ev(() => window.__prog.labels.look(false));
await sleep(1500);
ok((await ev(() => window.__prog.labels.target())) === null, 'labels: on foot, nothing labelled unless you hold Q (or it is your task)');
await ev(() => window.__prog.labels.look(true));
await sleep(1500);
const onFoot = await ev(() => window.__prog.labels.target());
results.push(`INFO hold-to-look on foot: ${onFoot ? onFoot.hz : 'nothing in view'}`);
await ev(() => window.__prog.tp('car-blue-taxi', 2.5));
await sleep(1000);
await ev(() => window.__prog.taxi());
await until(() => (window.__prog.lessons.ctx() || []).includes('driving'), 8000, 'in a car');
await page.keyboard.down('KeyW');
let labelled = 0;
for (let i = 0; i < 16; i++) {
  await sleep(300);
  if (await ev(() => window.__prog.labels.target())) labelled++;
  if (i === 8) await shot('07-driving');
}
await page.keyboard.up('KeyW');
ok(labelled === 0, `driving: no word labels while driving, even holding Q (${labelled}/16 samples)`);
const ui = await ev(() => window.__prog.lessons.onScreen());
ok(!ui.includes('quick-check') && !ui.includes('lesson-sheet'), `driving: no review or cheat sheet popups (${ui.join(',')})`);
await ev(() => window.__prog.labels.look(false));

// ---------------------------------------------------------------- classes on Z (on foot)
await ev(() => window.__zb.exitVehicle(true));
await sleep(1500);
/** Take one class, answering right; returns the check prompts and how many items it had. */
async function takeClass(id) {
  // classes wait for anything else on screen (a lesson card, a quiz, a mission): clear it first
  await ev(() => window.__prog.lessons.quit?.());
  await sleep(500);
  let started = ev((cid) => window.__class.start(cid), id);
  await sleep(300);
  if ((await ev(() => window.__class.state().phase)) === 'idle') {
    // something else was on screen first (one card at a time): note it, close it as a player would, retry
    const why = await started;
    const card = await ev(() => document.getElementById('lesson-card')?.innerText.replace(/\s+/g, ' ').slice(0, 90) ?? '');
    console.log(`    class ${id} waited: ${why}${card ? ` (${card})` : ''}`);
    await page.keyboard.press('Enter');
    await sleep(1200);
    await page.keyboard.press('Escape');
    await sleep(600);
    started = ev((cid) => window.__class.start(cid), id);
  }
  await until(() => window.__class.state().phase === 'class', 20000, `class ${id}: teacher arrives`);
  const items = (await ev(() => window.__class.state().items)).length;
  const props = await ev(() => window.__class.props());
  const prompts = new Set();
  let cover = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    const st = await ev(() => ({ ui: window.__ui.state(), ph: window.__class.state().phase }));
    if (st.ph === 'idle') break;
    // the word card never covers the whiteboard (it docks beside it once it has settled)
    if (st.ui.card && cover === null) {
      await sleep(600);
      cover = await ev(() => {
        const el = document.getElementById('word-card')?.firstElementChild;
        const b = window.__class.boardRect?.();
        if (!el || !b) return null;
        const r = el.getBoundingClientRect();
        return Math.max(0, Math.min(r.right, b[2]) - Math.max(r.left, b[0])) * Math.max(0, Math.min(r.bottom, b[3]) - Math.max(r.top, b[1]));
      });
    }
    if (st.ui.choice) {
      prompts.add(/means…$/.test(st.ui.prompt) ? 'meaning' : /^Which one/.test(st.ui.prompt) ? 'which' : /^Space/.test(st.ui.prompt) ? 'listen' : st.ui.prompt);
      // pick the right one: the label whose lexicon entry matches the item being checked
      const i = await ev(() => {
        const s = window.__ui.state();
        const L = window.__LEX;
        const hz = (s.prompt.match(/^(\S+) means…/) || [])[1];
        const en = (s.prompt.match(/“(.+)”/) || [])[1];
        const x = Object.values(L).find((e) => (hz && e.hz === hz) || (en && e.en.split(/[;(]/)[0].trim() === en));
        const want = x ? (hz ? x.en.split(/[;(]/)[0].trim() : x.py) : null;
        const k = s.choice.findIndex((l) => l === want);
        return k < 0 ? 0 : k;
      });
      await page.keyboard.press(`Digit${i + 1}`);
    } else if (st.ui.card || st.ui.sub) await page.keyboard.press('Enter');
    await sleep(350);
  }
  await started;
  return { items, props, prompts: [...prompts], cover };
}
await ev(() => localStorage.setItem('zb-classes-taken', '0'));
const c1 = await takeClass('greetings-1');
ok(c1.props?.desk && c1.props?.board, 'class: a school desk and a whiteboard are set up where you stand');
ok(c1.items >= 2 && c1.items <= 3, `class: 2-3 items (${c1.items})`);
ok(c1.cover === 0, `class: the word card leaves the whiteboard uncovered (${c1.cover} px² over it)`);
await shot('08-class');
const c2 = await takeClass('greetings-2');
ok(c1.prompts.length && c2.prompts.length && c1.prompts.join() !== c2.prompts.join(), `class: the check format rotates (${c1.prompts.join()} → ${c2.prompts.join()})`);
ok(await ev(() => window.__class.state().phase === 'idle' && !window.__class.props()), 'class: she leaves and the set folds away');
const classes = await ev(() => window.__class.classes());
ok(classes.length >= 15 && classes.every((c) => c.n >= 2 && c.n <= 3), `class: her 15 lessons map onto ${classes.length} classes of 2-3 items`);

// ---------------------------------------------------------------- done
const wordsOver = (await page.evaluate(() => (window.__words ? window.__words.over() : null)).catch(() => null)) ?? null;
ok(wordsOver !== null && wordsOver.length === 0, `every surface stayed within its word budget${wordsOver === null ? ' (not measured)' : wordsOver.length ? ': ' + wordsOver.slice(0, 6).map((o) => `${o.kind} ${o.words}/${o.max} ${o.where} "${o.text.slice(0, 70)}"`).join(' | ') : ''}`);
const real = errors.filter((e) => !/favicon|net::ERR|404|Failed to load resource/i.test(e));
ok(real.length === 0, `no page errors (${real.slice(0, 3).join(' | ')})`);
fs.writeFileSync(path.join(OUT, 'lessons_check.txt'), results.join('\n') + '\n');
await browser.close();
console.log(fails ? `${fails} FAILED` : 'LESSONS CHECK OK');
process.exit(fails ? 1 : 0);
