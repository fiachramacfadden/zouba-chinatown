// Headless play-through of the 红乐 storyline (src/story) as ACTION: jumps to each of the six chapters with
// the debug hook (window.__prog.story(n)) and plays it the way a player does: get a car, pick 红乐 up,
// drive (warps), walk (teleports), stand under the lantern, carry the box, sneak, read the doors, take
// the exit. There is no multiple-choice path any more: subtitles play while you act (the check skips
// each one after a beat, as Enter does), the one choice per chapter is picked, one-key actions are
// pressed, the keypad is typed. Needs a GPU machine for a sensible frame rate (the city is WebGL).
//
//   npm run build && PORT=8107 ZB_NO_TTS=1 node dist-server/index.js
//   CHROME=/path/to/chrome PORT=8107 node tests/story_check.mjs        (ONLY=3 runs one chapter)
//
// Env: PORT (default 8095) or URL, CHROME (a Chrome binary for puppeteer-core), OUT=dir for screenshots
// (default tests/out/story), ONLY=n, SOFTWARE_GL=1 on a machine with no GPU (slow, but the logic runs).
// Always headless and muted.
//
// Checks per chapter: it finishes (summary) with 1-3 new items; no standing line or question cards
// exist (only the briefing, fail and summary views); at most one choice; the player is never inside
// 红乐 (> 0.9 m on foot at every beat, after every jump and teleport); and chapter 6 quotes the refusals.
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT || 8095);
const URL = process.env.URL || `http://localhost:${PORT}`;
const OUT = process.env.OUT || 'tests/out/story';
const ONLY = process.env.ONLY ? Number(process.env.ONLY) : 0;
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
  args: [
    '--mute-audio',
    '--use-gl=angle',
    ...(process.env.SOFTWARE_GL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=metal', '--enable-gpu']),
    '--ignore-gpu-blocklist',
    '--window-size=1440,900',
    '--no-sandbox',
  ],
  defaultViewport: { width: 1440, height: 900 },
});
const page = await browser.newPage();
// The word budget (src/ui/words.ts): every surface shown during the chapters is measured against it.
await page.evaluateOnNewDocument(() => {
  try {
    sessionStorage.setItem('zbWordsWatch', '1');
  } catch {
    /* no storage */
  }
});
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
  recent.push(`${m.type()}: ${m.text().slice(0, 200)}`);
  if (recent.length > 15) recent.shift();
});
const recent = [];
browser.on('disconnected', () => console.log('browser disconnected'));
page.on('close', () => console.log('page closed'));
page.on('error', (e) => console.log(`RENDERER CRASH: ${e}`));
page.on('framenavigated', (f) => f === page.mainFrame() && console.log(`navigated: ${f.url()}`));
const trail = [];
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
    await sleep(400);
  }
}

console.log(`story check · ${URL}`);
await page.goto(`${URL}/?skipTitle`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await until(() => Boolean(window.__prog?.story?.state && window.__ui), 120000, 'the debug hooks');
await until(() => {
  const st = window.__zb?.getLoadState?.();
  return Boolean(st && (st.ready || (st.marks?.people > 0 && st.marks?.cars > 0)));
}, 600000, 'the city, its people and cars');
await sleep(3000);
// 黄老师's opening card (the first-run call) would sit on screen through the story: OK it as a player would
if (await ev(() => Boolean(document.getElementById('opening-card')))) {
  await page.keyboard.press('Enter');
  await sleep(1200);
}

/** in-page helpers */
await ev(() => {
  window.__st = {
    /** distance from the player to 红乐 (on foot only; in a car she rides with you) */
    toHer() {
      const z = window.__zb;
      const h = z.spotXZ('npc-hongle');
      const p = window.__prog.pos();
      return h && p ? Math.hypot(h.x - p.x, h.z - p.z) : 99;
    },
    driving: () => Boolean(window.__zb.activeVehicle),
    /** is the chase camera inside something? (a ray from the car to the camera hitting geometry first) */
    camCheck() {
      const z = window.__zb;
      const cam = z.camera?.position;
      const car = z.activeVehicle?.vehicleState?.group?.position;
      if (!cam || !car) return null;
      const T = cam.constructor;
      const dir = new T().subVectors(cam, car);
      const len = dir.length();
      const ray = new (window.__THREE?.Raycaster ?? Object)();
      let blocked = null;
      if (ray.set && z.scene) {
        ray.set(car.clone().setY(car.y + 1.2), dir.normalize());
        ray.far = len;
        const hit = ray.intersectObjects(z.scene.children, true).find((i) => !i.object.isSprite && i.distance > 2.5);
        blocked = hit ? +hit.distance.toFixed(1) : false;
      }
      return { kmh: Math.round(z.telemetry?.speedKmh ?? 0), camDist: +len.toFixed(1), blocked };
    },
    /** into the nearest car (not the van), as F does */
    car() {
      const z = window.__zb;
      let id = z.nearestVehicleId();
      if (!id) return null;
      // not Megaswee's van (it is chapter 5's): any other car will do
      if (id === 'car-swee-van') id = 'car-blue-taxi';
      window.__prog.tp(id, 2.6);
      setTimeout(() => z.enterVehicle(id), 600);
      return id;
    },
    /** on foot at a point, never inside a person */
    walkTo(x, z, off = 0.3) {
      if (window.__zb.activeVehicle) window.__zb.exitVehicle();
      // clear of people, but still at the target: in a crowd the first free point can be metres away
      // (a stall with a queue), which no objective radius accepts
      let q = window.__zb.storyClearPoint(x + off, z, 1.0);
      if (Math.hypot(q.x - x, q.z - z) > 2.8) q = window.__zb.storyClearPoint(x + off, z, 0.6);
      if (Math.hypot(q.x - x, q.z - z) > 2.8) q = { x: x + off, z };
      window.__prog.tpXZ(q.x, q.z);
      return +Math.hypot(q.x - x, q.z - z).toFixed(2);
    },
  };
});

const SHOTS_PER = 8;

/** Play the open chapter to its summary. */
async function play(n) {
  const t0 = Date.now();
  let lastKey = '';
  let wrongOnce = n === 1;
  const lines = [];
  const choices = new Set();
  const views = new Set();
  let sawNotice = false;
  let minHer = 99;
  let shots = 0;
  let subKey = '';
  let subSince = 0;
  let leg = 0;
  let lastCard = '';
  let radioShots = 0;
  let hallShot = false, chopeShot = false;
  const snap = async (tag) => {
    if (shots >= SHOTS_PER + 1) return;
    shots++;
    await shot(`ch${n}-${shots}-${tag}`);
  };
  while (Date.now() - t0 < 9 * 60_000) {
    const v = await ev(() => window.__prog.missions.view());
    if (v) views.add(v.kind);
    if (v?.kind === 'summary') return { v, lines, sawNotice, choices, views, minHer };
    if (v?.kind === 'fail') {
      ok(false, `chapter ${n} failed: ${v.reason}`);
      await shot(`ch${n}-fail`);
      return { v, lines, sawNotice, choices, views, minHer };
    }
    if (v?.kind === 'notice') {
      sawNotice = true;
      await shot(`ch${n}-0-notice`);
      await sleep(3800);
      await ev(() => window.__prog.missions.cont());
    } else if (v?.kind === 'intro') {
      if (n !== 1 || sawNotice) await shot(`ch${n}-0-briefing`);
      await ev(() => window.__prog.missions.cont());
    } else if (v) {
      await sleep(400);
    } else {
      const st = await ev(() => ({ h: window.__prog.missions.hud(), pts: window.__prog.story.points(), drv: window.__st.driving(), her: window.__st.toHer() }));
      const h = st.h;
      if (!h.active) return { v: null, lines, sawNotice, choices, views, minHer };
      if (!st.drv) minHer = Math.min(minHer, st.her);
      // the subtitle: let it show a beat (a screenshot now and then), then skip it as Enter does
      if (h.sub) {
        const k = `${h.sub.who}|${h.sub.hz}|${h.sub.en}`;
        if (k !== subKey) {
          subKey = k;
          subSince = Date.now();
          lines.push(h.sub.hz || h.sub.en);
          if ((st.drv && leg < 1) || /红乐/.test(h.sub.who) && shots < 2) {
            if (st.drv) {
              // a real driving frame: roll forward a moment so the camera settles behind the moving car
              leg++;
              await page.keyboard.down('KeyW');
              await sleep(1500);
              await page.keyboard.up('KeyW');
              const cam = await ev(() => window.__st.camCheck());
              console.log(`  drive frame: ${JSON.stringify(cam)}`);
            } else await sleep(350);
            await snap(st.drv ? 'drive' : 'talk');
          }
        } else if (Date.now() - subSince > 700) await ev(() => window.__prog.missions.skip());
      }
      // the moments worth a frame: a radio call at the wheel, the server-room reveal
      if (h.callout && st.drv && radioShots < 2) {
        radioShots++;
        await snap('radio');
      }
      if (h.sub && /choped you a space/.test(h.sub.en) && !chopeShot) {
        chopeShot = true;
        await sleep(300);
        await snap('chope');
      }
      if (h.sub && /GPUs|giant screen/.test(h.sub.en) && !hallShot) {
        hallShot = true;
        await sleep(400);
        await snap('hall');
      }
      if (h.card && h.card.hz !== lastCard) {
        lastCard = h.card.hz;
        await sleep(300);
        await snap('card');
      }
      if (h.choice) {
        choices.add(h.choice.id);
        if (h.choice.ok === null) {
          await snap('choice');
          if (wrongOnce && h.choice.options.length > 1 && h.choice.right >= 0) {
            wrongOnce = false;
            await ev(() => window.__prog.missions.answer(false));
            await sleep(500);
            continue;
          }
          await ev(() => window.__prog.missions.answer(true));
          await sleep(500);
          continue;
        }
      }
      if (h.prompt && !h.prompt.pressed) {
        await snap('prompt');
        await ev(() => window.__prog.missions.press());
        await sleep(300);
        continue;
      }
      if (h.keypad) {
        await ev(() => window.__prog.missions.keypad('8888'));
        await sleep(500);
        continue;
      }
      const o = h.objective;
      const text = o?.text ?? '';
      const key = `${text}|${o?.target ? `${o.target.x.toFixed(1)},${o.target.z.toFixed(1)}` : '-'}`;
      if (/both Shift/.test(text)) {
        await ev(() => window.__prog.story.bothHands());
      } else if (/Take the van/.test(text)) {
        if (key !== lastKey) {
          await ev(() => window.__prog.tp('car-swee-van', 2.6));
          await sleep(800);
          await ev(() => window.__prog.carjack('car-swee-van', '保安 Security guard'));
        }
      } else if (/Get a car|Back to the car/.test(text)) {
        if (key !== lastKey || !st.drv) {
          await ev(() => window.__st.car());
          await sleep(1800);
        }
      } else if (/Park and walk/.test(text) && o?.target) {
        // in front of the person you are visiting (their face, not a hedge), else beside the spot
        const front = /bak kwa/i.test(o.target.caption ?? '') ? await ev(() => (window.__zb.activeVehicle && window.__zb.exitVehicle(), window.__prog.tpFront?.('npc-bakkwa'))) : null;
        if (front !== 'ok') {
          const d = await ev((x, z) => window.__st.walkTo(x, z, 1.2), o.target.x, o.target.z);
          if (key !== lastKey) console.log(`  park and walk: placed ${d} m from ${o.target.caption ?? 'the stall'}`);
        }
        await sleep(600);
      } else if (/左边 · the second/.test(text)) {
        const p = st.pts.lanterns[st.pts.right];
        if (key !== lastKey) {
          await ev((x, z) => window.__prog.tpXZ(x + 2.5, z), p.x, p.z);
          await sleep(1500);
          await snap('lanterns');
          await ev((x, z) => window.__prog.tpXZ(x, z), p.x, p.z);
        }
      } else if (/Find the 机房/.test(text) && !o?.target) {
        const p = st.pts.dc1RightDoor;
        if (key !== lastKey) await ev((x, z) => window.__prog.tpXZ(x, z), p.x, p.z);
      } else if (/^Move:/.test(text)) {
        const p = st.pts.dc1RightDoor;
        await ev((x, z) => window.__prog.tpXZ(x, z), p.x - 0.3, p.z);
        await snap('sneak');
      } else if (/Get out: the 出口/.test(text)) {
        const p = st.pts.dc1Exit;
        if (key !== lastKey) await ev((x, z) => window.__prog.tpXZ(x, z), p.x, p.z);
      } else if (o?.target && key !== lastKey) {
        // driving legs: warp the car near the target; on foot: walk there (beside a person, not in them)
        // stop 6 m short, on the side you come from (a blind offset can land you inside a building)
        const warped = st.drv
          ? await ev((x, z) => {
              const p = window.__prog.pos();
              const d = Math.hypot(p.x - x, p.z - z) || 1;
              return window.__prog.story.warp(x + ((p.x - x) / d) * 6, z + ((p.z - z) / d) * 6);
            }, o.target.x, o.target.z)
          : false;
        if (!warped) await ev((x, z, off) => window.__st.walkTo(x, z, off), o.target.x, o.target.z, /红乐|Maxwell/.test(text) ? 1.6 : 0.3);
      } else if (n === 5 && !o && st.drv && /停车|下车/.test(h.callout?.hz ?? '')) {
        await ev(() => window.__prog.story.exit());
      }
      if (key !== lastKey) {
        trail.push(`${((Date.now() - t0) / 1000).toFixed(0)}s ${text}`);
        if (trail.length > 8) trail.shift();
      }
      lastKey = key;
    }
    await sleep(250);
  }
  ok(false, `chapter ${n}: did not finish within 9 minutes`);
  await shot(`ch${n}-timeout`);
  return { v: null, lines, sawNotice, choices, views, minHer };
}

const chapters = ONLY ? [ONLY] : [1, 2, 3, 4, 5, 6];
process.on('unhandledRejection', (e) => {
  console.log(`ABORT: ${e?.message ?? e}\n  last objectives: ${trail.join(' | ')}`);
  browser.close().finally(() => process.exit(1));
});
for (const n of chapters) {
  if (n === 1) await ev(() => window.__prog.story.reset());
  const id = await ev((k) => window.__prog.story(k), n);
  ok(id === `hongle${n}`, `chapter ${n}: story(${n}) opened ${id}`);
  await sleep(1200);
  const d0 = await ev(() => window.__st.toHer());
  if (n === 1 || n === 4) ok(d0 > 0.9, `chapter ${n}: after the jump the player is clear of 红乐 (${d0.toFixed(2)} m)`);
  await until(() => Boolean(window.__prog.missions.view()), 15000, `chapter ${n}'s briefing`);
  let r;
  try {
    r = await play(n);
  } catch (e) {
    console.log(`ABORT in chapter ${n}: ${e?.message ?? e}\n  last objectives: ${trail.join(' | ')}\n  last console:\n    ${recent.join('\n    ')}`);
    console.log(`  url now: ${page.url()}`);
    await shot(`ch${n}-abort`);
    await browser.close().catch(() => undefined);
    process.exit(1);
  }
  if (n === 1) ok(r.sawNotice, 'chapter 1: the full-screen fiction notice comes first');
  if (n > 1) ok(!r.sawNotice, `chapter ${n}: no notice after the first time`);
  ok(r.v?.kind === 'summary', `chapter ${n}: finished (summary card)`);
  ok([...r.views].every((k) => ['notice', 'intro', 'summary', 'fail'].includes(k)), `chapter ${n}: no standing line or question cards (views: ${[...r.views].join(',')})`);
  ok(r.choices.size <= 1, `chapter ${n}: at most one choice (${[...r.choices].join(',') || 'none'})`);
  ok(r.minHer > 0.9, `chapter ${n}: never inside 红乐 (closest on foot ${r.minHer.toFixed(2)} m)`);
  if (r.v?.kind === 'summary') {
    ok(r.v.words.length >= 1 && r.v.words.length <= 8, `chapter ${n}: summary lists ${r.v.words.map((w) => w.hz).join(' ')}${r.v.badge ? `, badge ${r.v.badge}` : ''}`);
    await shot(`ch${n}-9-summary`);
    await ev(() => window.__prog.missions.cont());
  }
  if (n === 6) {
    const finale = r.lines.find((l) => /You passed/.test(l));
    ok(Boolean(finale), `finale: 红乐 quotes the refusals: ${finale ?? 'line not seen'}`);
  }
  // the game walks you out of a sealed story room within a second of the chapter ending
  await until(() => window.__prog.story.state().room === null, 6000, `chapter ${n}: leaving the story room`);
  const st = await ev(() => window.__prog.story.state());
  ok(st.room === null, `chapter ${n}: you end outside the story rooms (room: ${st.room})`);
  console.log(`  ${r.lines.length} subtitles while playing`);
  await sleep(1500);
}
const st = await ev(() => window.__prog.story.state());
if (!ONLY) ok(st.chapters.every((c) => c.done > 0), 'all six chapters done');
const wordsOver = (await page.evaluate(() => (window.__words ? window.__words.over() : null)).catch(() => null)) ?? null;
ok(wordsOver !== null && wordsOver.length === 0, `every surface stayed within its word budget${wordsOver === null ? ' (not measured)' : wordsOver.length ? ': ' + wordsOver.slice(0, 6).map((o) => `${o.kind} ${o.words}/${o.max} ${o.where} "${o.text.slice(0, 70)}"`).join(' | ') : ''}`);
const bad = errors.filter((e) => !/favicon|404|net::ERR|Failed to load resource|tts|speech|gemini|3D Tiles|Unexpected end of JSON/i.test(e));
ok(bad.length === 0, `no page errors${bad.length ? `: ${bad.slice(0, 3).join(' | ')}` : ''}`);
await browser.close();
console.log(fails ? `${fails} check(s) failed` : ONLY ? `STORY CHECK OK: chapter ${ONLY} plays through` : 'STORY CHECK OK: all six chapters play through');
process.exit(fails ? 1 : 0);
