// Headless check of the learning UI (src/ui, docs/learn/LEARN_UX.md "Public API"): subtitles, the one
// word card, hints, the rare choice, and the HUD clean-up (no stat bars, no left-side counters).
//
//   node tests/ui_check.mjs            # against a build on PORT (default 8095) or URL
//
// Env: PORT or URL, CHROME (a Chrome binary for puppeteer-core), OUT (screenshots, default tests/out/ui).
// Audio is muted (--mute-audio). Drives the API through window.__ui and real key presses.
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT || 8095);
const URL = process.env.URL || `http://localhost:${PORT}`;
const OUT = process.env.OUT || 'tests/out/ui';
fs.mkdirSync(OUT, { recursive: true });

let puppeteer;
try {
  puppeteer = (await import('puppeteer')).default;
} catch {
  puppeteer = (await import('puppeteer-core')).default;
}

let fails = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`);
  if (!cond) fails++;
  return cond;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
  headless: 'new',
  args: ['--mute-audio', '--use-gl=angle', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1440,900', '--no-sandbox'],
  defaultViewport: { width: 1440, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const shot = (name) => page.screenshot({ path: path.join(OUT, `${name}.png`) }).catch(() => undefined);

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

try {
  console.log(`ui check · ${URL}`);
  await page.goto(`${URL}/?skipTitle`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await until(() => Boolean(window.__ui && window.__prog?.lessons), 120000, 'the UI hooks');
  await until(() => {
    const st = window.__zb?.getLoadState?.();
    return Boolean(st && (st.ready || (st.marks?.people > 0 && st.marks?.cars > 0)));
  }, 400000, 'the city');
  // past the teacher's opening card, so the street is clear
  await ev(() => window.__prog.lessons.skipOpening?.());
  await sleep(2500);

  // ---- HUD clean-up: nothing on the left but the minimap
  const left = await ev(() => ({
    stats: Boolean(document.querySelector('.vh-stats')),
    strip: Boolean(document.querySelector('.bp-strip')),
    counter: /Words\s*\d+\/\d+/.test(document.body.innerText),
    level: /Lv\s*\d/.test(document.getElementById('hud-top-right')?.innerText ?? ''),
  }));
  ok(!left.stats, 'no stat bars (面子/气/耳)');
  ok(!left.strip, 'no badge strip on the left');
  ok(!left.counter, 'no "Words x/13" counter over the minimap');
  ok(!left.level, 'top right: clock only, no level line');

  // ---- subtitle: shows, underlines the target with pinyin, Enter skips
  await ev(() => {
    window.__subRes = null;
    window.__ui.subtitle.say('Auntie Ling', '你要喝什么？', 'nǐ yào hē shénme?', 'What do you want to drink?', { target: ['喝'] }).then((r) => (window.__subRes = r));
  });
  await sleep(400);
  const sub = await ev(() => {
    const el = document.getElementById('zb-subtitle');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const t = el.querySelector('[data-target]');
    return { who: el.dataset.who, target: t?.getAttribute('data-target'), rt: t?.querySelector('rt')?.textContent, bottom: innerHeight - r.bottom, cx: r.left + r.width / 2, w: innerWidth };
  });
  ok(sub && sub.who === 'Auntie Ling', 'subtitle shows with the speaker');
  ok(sub && sub.target === '喝' && sub.rt === 'hē', 'target word underlined with its pinyin over it');
  ok(sub && Math.abs(sub.cx - sub.w / 2) < 4 && sub.bottom < 160, 'subtitle sits bottom centre');
  await shot('subtitle');
  await page.keyboard.press('Enter');
  await sleep(200);
  ok((await ev(() => window.__subRes)) === 'skipped' && !(await ev(() => document.getElementById('zb-subtitle'))), 'Enter skips the line');

  // holding Enter fast-forwards a conversation
  await ev(() => {
    window.__convo = (async () => {
      const t0 = performance.now();
      for (let i = 0; i < 4; i++) await window.__ui.subtitle.say('Uncle', '好的好的，没问题。', 'hǎo de hǎo de, méi wèntí.', 'OK, OK, no problem.');
      return performance.now() - t0;
    })();
  });
  await sleep(150);
  await page.keyboard.down('Enter');
  await sleep(1600);
  await page.keyboard.up('Enter');
  const convoMs = await ev(() => window.__convo);
  ok(convoMs < 2600, `holding Enter fast-forwards four lines (${Math.round(convoMs)} ms)`);

  // ---- word card: above the nearest person, on screen, off the player; Esc closes; one at a time
  const near = await ev(() => window.__zb.learnPeopleNear?.(14, 6) ?? []);
  const pi = Array.isArray(near) && near.length ? near[0].i : null;
  if (typeof pi === 'number') {
    await ev((i) => {
      window.__closed = 0;
      window.__ui.wordCard.show({ person: i }, { hz: '你好', py: 'nǐ hǎo', en: 'hello', ctx: 'Say hello' }, { onClose: () => window.__closed++, actions: [{ code: 'KeyE', key: 'E', label: 'Say it', run: () => (window.__said = 1) }] });
    }, pi);
    await sleep(700);
    const c = await ev(() => {
      const el = document.getElementById('word-card');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const w = window.__zb.learnWorld();
      const pl = w.player;
      const head = window.__zb.learnProject(pl.x, pl.y + 1.9, pl.z);
      const feet = window.__zb.learnProject(pl.x, pl.y, pl.z);
      const half = Math.max(24, Math.abs(feet.y - head.y) * 0.22);
      const overlap = r.left < head.x + half && r.right > head.x - half && r.top < feet.y && r.bottom > head.y - 8;
      return { l: r.left, t: r.top, r: r.right, b: r.bottom, W: innerWidth, H: innerHeight, overlap, op: getComputedStyle(el).opacity, busy: window.__ui.learnUi.busy() };
    });
    ok(c && c.l >= 20 && c.t >= 20 && c.r <= c.W - 20 && c.b <= c.H - 20, 'word card is fully on screen');
    ok(c && !c.overlap, 'word card does not cover the player');
    ok(c && c.busy, 'arbiter reports busy while the card is open');
    await shot('wordcard');
    // a second card replaces the first (one at a time)
    await ev((i) => window.__ui.wordCard.show({ person: i }, { hz: '谢谢', py: 'xièxie', en: 'thanks' }), pi);
    await sleep(200);
    ok((await ev(() => document.querySelectorAll('#word-card').length)) === 1 && (await ev(() => window.__closed)) === 1, 'one card at a time (the old one closes)');
    await page.keyboard.press('Escape');
    await sleep(200);
    ok(!(await ev(() => document.getElementById('word-card'))), 'Escape closes the card');
    // action key runs and closes
    await ev((i) => window.__ui.wordCard.show({ person: i }, { hz: '你好', py: 'nǐ hǎo', en: 'hello' }, { actions: [{ code: 'KeyE', key: 'E', label: 'Say it', run: () => (window.__said = 1) }] }), pi);
    await sleep(300);
    await page.keyboard.press('KeyE');
    await sleep(200);
    ok((await ev(() => window.__said)) === 1 && !(await ev(() => document.getElementById('word-card'))), 'card action key runs and closes it');
  } else ok(false, 'no person near the start to anchor a card to');

  // ---- hints: at most three show, nearest first
  const hs = await ev(() => {
    const w = window.__zb.learnWorld();
    const pl = w.player;
    // in front of the camera: along camera -> player, fanned out to the sides
    const fx = pl.x - w.camera.position.x, fz = pl.z - w.camera.position.z, l = Math.hypot(fx, fz) || 1;
    const ux = fx / l, uz = fz / l;
    for (let i = 0; i < 5; i++) {
      const ahead = 4 + i * 1.5, side = (i - 2) * 1.2;
      window.__ui.hint.mark({ at: { x: pl.x + ux * ahead - uz * side, y: pl.y + 1.8, z: pl.z + uz * ahead + ux * side } }, { id: `t-${i}` });
    }
    return true;
  });
  await sleep(600);
  const shown = await ev(() => [...document.querySelectorAll('.zb-hint')].filter((e) => e.dataset.shown === '1').map((e) => e.dataset.hint));
  ok(hs && shown.length >= 1 && shown.length <= 3, `hints show, at most three (${shown.length} of 5)`);
  await shot('hints');
  await ev(() => window.__ui.hint.clearAll('t-'));

  // ---- choice: number keys pick
  await ev(() => {
    window.__pick = null;
    window.__ui.choice.ask([{ label: 'Pay', hz: '买单' }, { label: 'Leave' }], 'Auntie waits.').then((i) => (window.__pick = i));
  });
  await sleep(300);
  await shot('choice');
  await page.keyboard.press('Digit2');
  await sleep(150);
  ok((await ev(() => window.__pick)) === 1, 'number keys pick a choice');

  // ---- notices wait while a card is open
  const held = await ev(async () => {
    const pl = window.__zb.learnWorld().player;
    window.__ui.wordCard.show({ at: { x: pl.x + 2, y: pl.y + 1.8, z: pl.z } }, { hz: '走', py: 'zǒu', en: 'go' });
    window.__hud.emit({ type: 'notify', title: 'Test', body: 'A notice' });
    await new Promise((r) => setTimeout(r, 700));
    const during = Boolean(document.getElementById('hud-notify'));
    window.__ui.wordCard.hide();
    await new Promise((r) => setTimeout(r, 900));
    return { during, after: Boolean(document.getElementById('hud-notify')) };
  });
  ok(!held.during, 'notices wait while a word card is open');
  ok(held.after, 'the held notice shows once the card closes');

  ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
} catch (e) {
  ok(false, `crashed: ${e}`);
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
