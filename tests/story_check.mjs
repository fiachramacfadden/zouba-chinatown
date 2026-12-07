// Headless play-through of the 红乐 storyline (src/story): jumps to each of the six chapters with the
// debug hook (window.__prog.story(n)) and drives it to the end through its asks, checking each one
// finishes with its badge. Needs a GPU machine for a sensible frame rate (the city is WebGL).
//
//   npm i --no-save puppeteer          # or puppeteer-core plus CHROME=/path/to/chrome
//   npm run dev:client -- --port 8095  # or a preview build on any port (then PORT=…)
//   node tests/story_check.mjs
//
// Env: PORT (default 8095) or URL, CHROME (a Chrome/Chromium binary for puppeteer-core), HEADLESS=0 to
// watch, OUT=dir for screenshots (default tests/out/story), ONLY=3 to run one chapter, SOFTWARE_GL=1 on a
// machine with no GPU (SwiftShader: slow, but the logic runs).
// Audio is muted (--mute-audio). Answers are given through window.__prog.missions; the in-world steps
// (walk to a target, take the van, the lanterns, the door signs, the lift) use teleports and the
// story hooks (story.points(), story.warp(), story.bothHands(), story.exit()).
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
  headless: process.env.HEADLESS === '0' ? false : 'new',
  args: [
    '--mute-audio',
    '--use-gl=angle',
    ...(process.env.SOFTWARE_GL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--enable-gpu']),
    '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required',
    '--window-size=1440,900',
    '--no-sandbox',
  ],
  defaultViewport: { width: 1440, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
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
await until(() => Boolean(window.__prog?.story?.state), 120000, 'the debug hooks');
// the world is in once its people and cars have spawned (story(n) needs them)
await until(() => {
  const st = window.__zb?.getLoadState?.();
  return Boolean(st && (st.ready || (st.marks?.people > 0 && st.marks?.cars > 0)));
}, 600000, 'the city, its people and cars');
await sleep(3000);

/**
 * Drive the open chapter to its summary. Cards: continue, answer right (the first ask of chapter 1 is
 * answered wrong once, to check the kind reply and hint). World steps: follow the objective.
 */
async function play(n) {
  const t0 = Date.now();
  let lastKey = '';
  let wrongOnce = n === 1;
  const lines = [];
  let sawNotice = false;
  let leg = 0;
  while (Date.now() - t0 < 8 * 60_000) {
    const v = await ev(() => window.__prog.missions.view());
    if (v?.kind === 'summary') return { v, lines, sawNotice };
    if (v?.kind === 'fail') {
      ok(false, `chapter ${n} failed: ${v.reason}`);
      await shot(`ch${n}-fail`);
      return { v, lines, sawNotice };
    }
    if (v?.kind === 'notice') {
      sawNotice = true;
      await shot(`ch${n}-notice`);
      await ev(() => window.__prog.missions.cont());
    } else if (v?.kind === 'intro') {
      if (n !== 1 || sawNotice) await shot(`ch${n}-intro`);
      await ev(() => window.__prog.missions.cont());
    } else if (v?.kind === 'line') {
      lines.push(v.hz);
      await ev(() => window.__prog.missions.cont());
    } else if (v?.kind === 'ask') {
      if (v.ok) {
        await sleep(300);
        continue;
      }
      if (v.reveal) {
        await ev(() => window.__prog.missions.cont());
        continue;
      }
      if (wrongOnce && v.tries === 0) {
        wrongOnce = false;
        await ev(() => window.__prog.missions.answer(false));
        await sleep(300);
        const w = await ev(() => window.__prog.missions.view());
        ok(w?.kind === 'ask' && w.tries === 1 && !w.ok, `chapter ${n}: a wrong answer gets a kind retry (no fail, no penalty)`);
        await shot(`ch${n}-wrong-answer`);
      }
      await ev(() => window.__prog.missions.answer(true));
    } else {
      // out in the world: follow the objective
      const st = await ev(() => {
        const h = window.__prog.missions.hud();
        const t = window.__prog.pos?.() ?? null;
        return { obj: h.objective, callout: h.callout, active: h.active, tel: t, story: window.__prog.story.state(), pts: window.__prog.story.points() };
      });
      if (!st.active) return { v: null, lines, sawNotice };
      const o = st.obj;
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
      } else if (/左边第二个/.test(text)) {
        const p = st.pts.lanterns[st.pts.right];
        if (key !== lastKey) await ev((x, z) => window.__prog.tpXZ(x, z), p.x, p.z);
      } else if (/找机房/.test(text) && !o?.target) {
        const p = st.pts.dc1RightDoor;
        if (key !== lastKey) await ev((x, z) => window.__prog.tpXZ(x, z), p.x, p.z);
      } else if (o?.target && key !== lastKey) {
        // driving legs (the van): warp the van; on foot: teleport
        const warped = await ev((x, z) => window.__prog.story.warp(x, z), o.target.x, o.target.z);
        if (!warped) await ev((x, z) => window.__prog.tpXZ(x, z), o.target.x + 0.4, o.target.z);
        else if (leg++ === 2) await shot(`ch${n}-van`);
      } else if (n === 5 && !o) {
        // the end of the drive: 停车 is done (warps stop the van); 下车 is getting out
        await ev(() => window.__prog.story.exit());
      }
      lastKey = key;
    }
    await sleep(450);
  }
  ok(false, `chapter ${n}: did not finish within 8 minutes`);
  await shot(`ch${n}-timeout`);
  return { v: null, lines, sawNotice };
}

const chapters = ONLY ? [ONLY] : [1, 2, 3, 4, 5, 6];
for (const n of chapters) {
  if (n === 1) await ev(() => window.__prog.story.reset());
  const id = await ev((k) => window.__prog.story(k), n);
  ok(id === `hongle${n}`, `chapter ${n}: story(${n}) opened ${id}`);
  await until(() => Boolean(window.__prog.missions.view()), 15000, `chapter ${n}'s first card`);
  const r = await play(n);
  if (n === 1) ok(r.sawNotice, 'chapter 1: the full-screen fiction notice comes first');
  if (n > 1) ok(!r.sawNotice, `chapter ${n}: no notice after the first time`);
  ok(r.v?.kind === 'summary', `chapter ${n}: finished (summary card)`);
  if (r.v?.kind === 'summary') {
    ok(Boolean(r.v.badge) || r.v.words.length > 0, `chapter ${n}: summary lists the words used${r.v.badge ? ` and badge ${r.v.badge}` : ''}`);
    await shot(`ch${n}-summary`);
    await ev(() => window.__prog.missions.cont());
  }
  if (n === 6) {
    const refusals = await ev(() => window.__prog.story.state().refusals);
    const finale = r.lines.find((l) => /你及格了/.test(l) && /这个不能说/.test(l));
    ok(Boolean(finale), `finale: 红乐 quotes the refusal score (${refusals} refusals): ${finale ?? 'line not seen'}`);
  }
  const st = await ev(() => window.__prog.story.state());
  ok(st.room === null, `chapter ${n}: you end outside the story rooms (room: ${st.room})`);
  await sleep(1500);
}
const st = await ev(() => window.__prog.story.state());
if (!ONLY) ok(st.chapters.every((c) => c.done > 0), 'all six chapters done');
const bad = errors.filter((e) => !/favicon|404|net::ERR|Failed to load resource|tts|speech|gemini|3D Tiles|Unexpected end of JSON/i.test(e));
ok(bad.length === 0, `no page errors${bad.length ? `: ${bad.slice(0, 3).join(' | ')}` : ''}`);
await browser.close();
console.log(fails ? `${fails} check(s) failed` : ONLY ? `STORY CHECK OK: chapter ${ONLY} plays through` : 'STORY CHECK OK: all six chapters play through');
process.exit(fails ? 1 : 0);
