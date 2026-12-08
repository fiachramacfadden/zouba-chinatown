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
const ev = (fn, ...a) => page.evaluate(fn, ...a);
// Audio requests: TTS fetches and Web Speech calls. Nothing may play unless the player asks.
let ttsCalls = 0;
page.on('request', (r) => {
  if (r.url().includes('/api/tts')) ttsCalls++;
});
await page.evaluateOnNewDocument(() => {
  window.__speakCalls = 0;
  const wrap = () => {
    if (typeof speechSynthesis === 'undefined') return;
    const orig = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = (u) => {
      window.__speakCalls++;
      return orig(u);
    };
  };
  window.addEventListener('DOMContentLoaded', () => setTimeout(wrap, 0));
});
const audioCalls = async () => ttsCalls + (await ev(() => window.__speakCalls || 0));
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

  // ---- (b) opt-in word cards from the world: hold Q looks, tap Q opens, opening teaches, no auto-play
  await until(() => window.__learn?.size?.() > 500, 90000, 'the static index');
  const at = await ev(() => {
    window.__learn.only('shop');
    return window.__learn.nearest('shop', 2);
  });
  if (at) {
    await ev((a) => window.__learn.place(a.x + a.nx * 4.2 + a.nz * 0.8, a.z + a.nz * 4.2 - a.nx * 0.8, a.x, a.z), at);
    await sleep(2600);
    const a0 = await audioCalls();
    await page.keyboard.down('KeyQ');
    await sleep(1500);
    const look = await ev(() => {
      const el = document.getElementById('learn-tag');
      return el ? { hz: el.dataset.hanzi, text: el.innerText } : null;
    });
    await shot('look-label');
    ok(look && look.hz && !look.text.includes(look.hz), `hold Q: a quiet label names the kind of thing, not the word (${look?.text})`);
    await page.keyboard.up('KeyQ');
    await sleep(300);
    const before = await ev(() => window.__phrasebook?.count?.() ?? window.__learn.count());
    await page.keyboard.press('KeyQ');
    await sleep(800);
    const wc = await ev(() => {
      const el = document.getElementById('word-card');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const [ax, ay] = (el.dataset.anchorXy || '0,0').split(',').map(Number);
      const card = window.__learn.card();
      return { hz: el.dataset.hanzi, dx: Math.abs(r.left + r.width / 2 - ax), above: r.bottom <= ay + 4, beside: r.left >= ax + 8 || r.right <= ax - 8, onFace: (window.__zb?.learnFacesOnScreen?.() ?? []).some((f) => r.left < f.x1 && r.right > f.x0 && r.top < f.y1 && r.bottom > f.y0), count: window.__learn.count(), card, taught: Boolean(card && card.ids.length && card.ids.every((id) => window.__phrasebook.word(id))) };
    });
    await shot('world-wordcard');
    ok(wc && wc.card && wc.hz === wc.card.hz, `tap Q opens the word card for the thing (${wc?.hz})`);
    ok(wc && (wc.above || wc.beside), `the card sits above its anchor, or beside the head when above won't fit (${wc?.above ? 'above' : 'beside'})`);
    ok(wc && !wc.onFace, 'the card never covers a face');
    ok(wc && wc.taught, `opening the card teaches its words (${wc?.card?.ids?.join(', ')}; ${before} -> ${wc?.count})`);
    ok((await audioCalls()) === a0, 'no audio on look or on opening the card');
    await page.keyboard.press('Space');
    await sleep(600);
    // with the AI down (out of credit), "hear it" stays silent and says so once instead of asking the server
    // (notices wait while a card is open, so the note shows once Q closes it)
    const aiDown = await ev(() => window.__ai?.state().available === false);
    const asked = (await audioCalls()) > a0;
    await page.keyboard.press('KeyQ');
    await sleep(900);
    const offlineNote = await ev(() => /Voice offline/.test(document.body.innerText));
    ok(asked || (aiDown && offlineNote), `Space on the card asks for the word (opt-in audio${aiDown ? '; AI down: silent, then a "Voice offline" note' : ''})`);
    ok(!(await ev(() => window.__learn.card())), 'Q closes it');
    await ev(() => window.__learn.only(null));
  } else ok(false, 'no shop sign near the start');

  // ---- nothing learnable docks on the left: only the minimap lives there
  const leftOnes = await ev(() => {
    const ids = ['learn-tag', 'word-card', 'review-card', 'lesson-card', 'opening-card', 'lesson-sheet', 'radio-sub', 'overheard-sub', 'teacher-toast', 'quick-check', 'hud-notify', 'hud-objective', 'zb-subtitle', 'controls-hint', 'boot-hint'];
    return ids.filter((id) => {
      const el = document.getElementById(id);
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.right < 260;
    });
  });
  ok(leftOnes.length === 0, `no learning surface docked on the left (${leftOnes.join(', ') || 'none'})`);

  // ---- (d) journal on J: three goals, streets, words due; Esc closes
  await page.keyboard.press('KeyJ');
  await sleep(700);
  const jr = await ev(() => {
    const el = document.getElementById('journal');
    return el ? { goals: el.querySelectorAll('[data-goal]').length, streets: document.getElementById('journal-streets')?.children.length ?? 0, busy: window.__ui.learnUi.busy() } : null;
  });
  await shot('journal');
  ok(jr && jr.goals === 3, `J opens the journal with three goals (${jr?.goals})`);
  ok(jr && jr.streets > 0, `the journal lists street progress (${jr?.streets})`);
  ok(jr && jr.busy, 'the journal claims the screen (notices wait)');
  await page.keyboard.press('Escape');
  await sleep(300);
  ok(!(await ev(() => document.getElementById('journal'))), 'Esc closes the journal');

  // ---- (d) recycling: using a due word counts as a review; using it early does not jump its box
  const rec = await ev(() => {
    const id = Object.keys(window.__phrasebook.all()).find((k) => window.__LEX[k] && window.__LEX[k].hz.length >= 2);
    return id ? { id } : null;
  });
  if (rec) {
    const r2 = await ev((id) => {
      const pb = window.__phrasebook;
      const w = pb.word(id);
      const box0 = w.box;
      const hz = window.__LEX[id].hz;
      w.due = Date.now() + 3600e3;
      const goalsBefore = window.__goals.list().find((g) => g.kind === 'use')?.have ?? null;
      pb.used(hz ?? '', true);
      const early = pb.word(id).box;
      pb.word(id).due = Date.now() - 1000;
      pb.used(hz ?? '', true);
      return { hz, box0, early, after: pb.word(id).box, goalsBefore };
    }, rec.id);
    ok(r2.hz && r2.early === r2.box0 && r2.after === r2.box0 + 1, `a used word is reviewed only when due (box ${r2.box0} -> early ${r2.early} -> due ${r2.after})`);
  } else ok(false, 'no taught word to recycle');

  // ---- (c) the teacher on Z: desk and board appear, she walks over, a 2-3 item class, then she leaves
  await ev(() => {
    window.__learn.close?.();
    window.__class.resetIntro();
  });
  await sleep(500);
  const a1 = await audioCalls();
  await ev(() => {
    window.__gap = 0;
    let last = performance.now();
    const tick = (t) => {
      window.__gap = Math.max(window.__gap, t - last);
      last = t;
      if (window.__gapOn) requestAnimationFrame(tick);
    };
    window.__gapOn = true;
    requestAnimationFrame(tick);
  });
  await page.keyboard.press('KeyZ');
  await sleep(1800);
  console.log('  longest frame gap while the class set up (headless, info only):', Math.round(await ev(() => { window.__gapOn = false; return window.__gap; })), 'ms');
  await shot('class-arrive');
  const cs0 = await ev(() => ({ st: window.__class.state(), props: window.__class.props() }));
  ok(cs0.st.phase === 'arriving' || cs0.st.phase === 'class', `Z summons a class (${cs0.st.phase}, ${cs0.st.cls})`);
  ok(cs0.props && cs0.props.desk && cs0.props.board, 'a desk and a whiteboard appear');
  ok(cs0.props && cs0.props.clear, 'the desk and board stand on open ground (no traffic lane, no wall)');
  ok(cs0.props && cs0.props.open, 'nothing waist-high under the desk or the board (no shrub bed, bench or planter)');
  const fm = await ev(() => ({ total: window.__classFindMs, slice: window.__classSliceMs }));
  console.log('  class set found in', fm.total, 'ms; longest frame slice', fm.slice, 'ms');
  // 40 ms on a quiet machine; headroom for a shared, loaded test box
  ok(fm.slice < 50, `finding a place for the class never stalls a frame (${fm.slice} ms)`);
  ok(cs0.props && cs0.props.seen, 'the staged camera has a clear view of the board and the desk');
  ok(cs0.st.items.length >= 1 && cs0.st.items.length <= 3, `the class has 1-3 items (${cs0.st.items.join(', ')})`);
  await until(() => window.__class.state().phase === 'class', 20000, 'her to arrive');
  await sleep(600);
  const intro = await ev(() => document.getElementById('zb-subtitle')?.innerText ?? '');
  await shot('class-intro');
  ok(/I'm your teacher/.test(intro), `first class opens with her one-time intro (${intro.slice(0, 50)})`);
  const tgap = await ev(() => {
    const z = window.__zb;
    const i = z.learnPersonIndex('npc-teacher-ng');
    const p = z.learnPersonPos(i);
    const pl = z.learnWorld().player;
    return Math.hypot(p.x - pl.x, p.z - pl.z);
  });
  ok(tgap > 0.9, `she stands clear of the player (${tgap.toFixed(2)} m)`);
  // Z again during the class: a dry aside, nothing restarts
  await page.keyboard.press('KeyZ');
  await sleep(300);
  const asideTxt = await ev(() => document.getElementById('class-aside')?.innerText ?? '');
  ok(/Already here/.test(asideTxt), `Z during a class gets her aside, not a restart (${asideTxt})`);
  const lines = new Set();
  let sawBoard = false;
  let sawCheck = false;
  let sawLeave = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    const st = await ev(() => ({ ui: window.__ui.state(), cls: window.__class.state() }));
    if (st.cls.phase === 'idle') break;
    if (st.ui.sub) lines.add(st.ui.sub.hz);
    if (st.cls.phase === 'leaving' && !sawLeave) {
      sawLeave = true;
      await shot('class-leave');
    }
    if (st.ui.card && !sawBoard) {
      sawBoard = true;
      await shot('class-board');
    }
    if (st.ui.choice) {
      if (!sawCheck) await shot('class-check');
      sawCheck = true;
      await page.keyboard.press('Digit1');
    } else if (st.ui.card || st.ui.sub) await page.keyboard.press('Enter');
    await sleep(400);
  }
  ok(sawBoard, 'each item is taught on a word card at the board');
  ok(sawCheck, 'each item is checked once');
  ok([...lines].some((l) => l.includes('上课')) && [...lines].some((l) => l.includes('下课')), `she opens with 上课！ and closes with 下课！ (${[...lines].filter((l) => /课/.test(l)).join(' ')})`);
  await until(() => window.__class.state().phase === 'idle', 15000, 'the class to end');
  ok(!(await ev(() => window.__class.props())), 'the set folds away after class');
  await shot('class-after');
  ok((await audioCalls()) === a1, 'no audio during the class unless asked');

  // ---- meeting spots: the story never starts with someone standing inside the player
  for (const n of [1, 4]) {
    await ev((k) => window.__prog.story(k), n);
    await sleep(2500);
    const gap = await ev(() => window.__prog.gap());
    await shot(`story${n}-start`);
    ok(gap > 0.9, `chapter ${n} starts with room around the player (nearest person ${gap?.toFixed(2)} m)`);
    await ev(() => window.__prog.missions.quit());
    await sleep(800);
  }

  // Police alert: the game's own mark (警 and a level), readable by tests through its count.
  const wanted = await page.evaluate(async () => {
    window.__hud.emit({ type: 'wanted', stars: 3 });
    await new Promise((r) => setTimeout(r, 300));
    const el = document.querySelector('[data-testid="hud-wanted"]');
    const on = el ? { count: el.getAttribute('data-count'), text: el.textContent, svg: el.querySelectorAll('svg').length } : null;
    window.__hud.emit({ type: 'wanted', stars: 0 });
    await new Promise((r) => setTimeout(r, 300));
    return { on, off: !document.querySelector('[data-testid="hud-wanted"]') };
  });
  ok(wanted.on?.count === '3' && /警/.test(wanted.on.text) && wanted.on.svg === 0 && wanted.off, `police alert shows 警 with its level and clears (${JSON.stringify(wanted)})`);
  // Credits: the page is the repository's own CREDITS.md and SOURCES.md, and the attribution line is always there.
  const cr = await page.evaluate(async () => {
    const slot = document.getElementById('attribution');
    window.__credits.open();
    await new Promise((r) => setTimeout(r, 300));
    const el = document.getElementById('credits');
    const text = el ? el.textContent : '';
    const openNow = el ? [...el.querySelectorAll('details[open] > summary')].map((x) => x.textContent) : [];
    window.__credits.close();
    await new Promise((r) => setTimeout(r, 100));
    return { slot: slot ? slot.textContent : null, text, openNow, sections: window.__credits.sections(), closed: !document.getElementById('credits') };
  });
  ok(/OpenStreetMap/.test(cr.slot ?? ''), `the map data credit is on screen (${cr.slot})`);
  for (const need of ['OpenStreetMap contributors', 'Open Database Licence', 'Singapore Open Data Licence', 'Microsoft Rocketbox', 'MIT', 'three.js', 'Poly Haven', 'ambientCG'])
    ok(cr.text.includes(need), `credits page names ${need}`);
  ok(['Open map data', 'Libraries'].every((t) => cr.openNow.some((o) => o.includes(t))), `map data and libraries are shown without a tap (${cr.openNow.join(', ')})`);
  ok(cr.sections.length >= 12 && cr.closed, `credits list ${cr.sections.length} sections from the two files, and close`);
  const wordsOver = (await page.evaluate(() => (window.__words ? window.__words.over() : null)).catch(() => null)) ?? null;
  ok(wordsOver !== null && wordsOver.length === 0, `every surface stayed within its word budget${wordsOver === null ? ' (not measured)' : wordsOver.length ? ': ' + wordsOver.slice(0, 6).map((o) => `${o.kind} ${o.words}/${o.max} ${o.where} "${o.text.slice(0, 70)}"`).join(' | ') : ''}`);
  ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
} catch (e) {
  ok(false, `crashed: ${e}`);
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
