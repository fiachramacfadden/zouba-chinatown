#!/usr/bin/env node
// Slow-link load timings in a real Chrome (docs/perf/SLOWLINK.md). Needs a GPU machine: the title
// waits for the GPU warm-up, which software GL takes minutes over.
//
//   npm i --no-save puppeteer-core
//   SLOWLINK_URL=https://<deploy>/ CHROME_PATH=/path/to/chrome node tests/slowlink_check.mjs
//
// Env:
//   SLOWLINK_URL   page to load (default http://localhost:8080/); ?title is added so the title shows
//   CHROME_PATH    Chrome / Chromium binary (default: the usual install paths)
//   KBPS           throughput in kbit/s (default 1600), RTT_MS round trip (default 150)
//   RUNS           repeat count (default 1); each run uses a fresh profile (cold cache)
//   HEADLESS       '0' for a visible window
//   OUT            JSON report path (default slowlink-report.json)
//
// Records per run (ms from navigation start):
//   title          the title screen shows its first frame of the city (curtain lifted)
//   titleReady     the title says the street is ready (Start would open a complete street)
//   walkable       first frame after Start with the player's body in, keys accepted
//   people         first pedestrians in the scene; cars: first moving traffic in the scene
//   netIdle        staged downloads begin (slow mode); upgraded: full-size textures all in
//   bytes          bytes received by each of those moments, and the slow-mode verdict
import fs from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

let puppeteer;
try {
  puppeteer = (await import('puppeteer-core')).default;
} catch {
  console.error('puppeteer-core is not installed: npm i --no-save puppeteer-core');
  process.exit(2);
}

const URL_ = new URL(process.env.SLOWLINK_URL || 'http://localhost:8080/');
URL_.searchParams.set('title', '');
const KBPS = Number(process.env.KBPS || 1600);
const RTT = Number(process.env.RTT_MS || 150);
const RUNS = Number(process.env.RUNS || 1);
const OUT = process.env.OUT || 'slowlink-report.json';
const CANDIDATES = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].filter(Boolean);
const executablePath = CANDIDATES.find((p) => fs.existsSync(p));
if (!executablePath) {
  console.error('No Chrome found: set CHROME_PATH');
  process.exit(2);
}

async function run(i) {
  const browser = await puppeteer.launch({
    executablePath,
    headless: process.env.HEADLESS === '0' ? false : 'new',
    args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--window-size=1600,900'],
    defaultViewport: { width: 1600, height: 900 },
  });
  const page = await browser.newPage();
  const cdp = await page.createCDPSession();
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: RTT,
    downloadThroughput: (KBPS * 1000) / 8,
    uploadThroughput: (Math.min(KBPS, 750) * 1000) / 8,
    connectionType: 'wifi',
  });
  let bytes = 0;
  cdp.on('Network.dataReceived', (e) => (bytes += e.encodedDataLength || 0));
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));

  const t0 = Date.now();
  await page.goto(URL_.toString(), { waitUntil: 'domcontentloaded', timeout: 120000 });
  const marks = {};
  const at = (k) => {
    if (marks[k] === undefined) {
      marks[k] = { ms: Date.now() - t0, bytes };
      console.log(`  run ${i + 1}: ${k.padEnd(10)} ${(marks[k].ms / 1000).toFixed(1).padStart(6)} s  ${(bytes / 1048576).toFixed(1).padStart(5)} MB`);
    }
  };
  const deadline = t0 + Number(process.env.TIMEOUT_MS || 300000);
  let started = false;
  while (Date.now() < deadline) {
    const s = await page
      .evaluate(() => {
        const w = window;
        const z = w.__zb;
        const st = z?.getLoadState?.();
        const boot = (w.__zbBoot || []).map((b) => b[0]);
        return {
          curtain: w.__zbHoldRender === false,
          ready: Boolean(st?.ready),
          people: (z?.people?.length ?? 0) > 1 || Boolean(st?.marks?.people),
          cars: (z?.trafficVehicles?.length ?? 0) > 0,
          player: Boolean(z?.playerModel),
          netIdle: boot.includes('net idle'),
          upgraded: boot.includes('textures upgraded'),
          net: w.__zbNet ? { slow: w.__zbNet.slow, why: w.__zbNet.why } : null,
        };
      })
      .catch(() => null);
    if (s) {
      if (s.curtain) at('title');
      if (s.ready) at('titleReady');
      if (s.people) at('people');
      if (s.cars) at('cars');
      if (s.netIdle) at('netIdle');
      if (s.upgraded) at('upgraded');
      marks.net ??= s.net;
      if (s.ready && !started) {
        started = true;
        await page.evaluate(() => (window).__skipTitle?.());
      }
      if (started && s.player && marks.walkable === undefined) {
        // one more frame actually drawn after Start
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        at('walkable');
      }
      if (marks.walkable && marks.people && marks.cars && (marks.upgraded || !s.net?.slow)) break;
    }
    await sleep(250);
  }
  await browser.close();
  return { run: i + 1, kbps: KBPS, rttMs: RTT, marks, errors: errors.slice(0, 10) };
}

const results = [];
for (let i = 0; i < RUNS; i++) results.push(await run(i));
fs.writeFileSync(OUT, JSON.stringify({ url: URL_.toString(), results }, null, 1));
console.log('\nwrote', OUT);
const fails = results.filter((r) => !r.marks.walkable);
if (fails.length) {
  console.error('FAIL: never reached a walkable frame in', fails.length, 'run(s)');
  process.exit(1);
}
