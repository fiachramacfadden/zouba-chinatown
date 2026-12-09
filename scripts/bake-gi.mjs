#!/usr/bin/env node
// Bake the GI probe zones (src/game/gi) in a browser and write public/gi/<zone>_<state>.bin.
//
//   npm run build && tools/gates/serve.sh start
//   node scripts/bake-gi.mjs                                  # every zone, day and night, 64 spp, 4 bounces
//   node scripts/bake-gi.mjs --zones=kaya,sbr3 --states=day --spp=128
//   node scripts/bake-gi.mjs --zones=sbr3:40-80 --spp=8       # a stretch of a zone (probes i 40..79)
//   ZB_SOFTWARE_GL=1 node scripts/bake-gi.mjs --zones=kaya --spp=4 --bounces=2   # no GPU (SwiftShader: slow)
//
// Options: --zones (default all), --states (day,night), --spp (64), --bounces (4), --depth (distance-pass
// samples, 8), --tile (direction cells per probe edge, 8), --wait (ms in each zone before baking, 12000),
// --out (public/gi), --batch (zones per browser session, 4: a fresh page between batches frees the tracer's GPU memory).
// docs/render/BAKED_GI.md has the expected times. Uses ZB_URL / the server from tools/gates/serve.sh.
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { CHROME, ANGLE, REPO, url } from '../tools/lib/env.mjs';

const arg = (k, d) => {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.slice(k.length + 3) : d;
};
const ALL = ['kaya', 'buddha', 'maxwell', 'pagoda1', 'pagoda2', 'pagoda3', 'smith1', 'smith2', 'trengganu1', 'trengganu2', 'temple1', 'temple2', 'sago1', 'sago2', 'sbr1', 'sbr2', 'sbr3', 'sbr4'];
const zones = arg('zones', ALL.join(',')).split(',').filter(Boolean);
const states = arg('states', 'day,night');
const spp = arg('spp', '64'), bounces = arg('bounces', '4'), depth = arg('depth', '8'), tile = arg('tile', '8'), wait = arg('wait', '12000');
const out = path.resolve(REPO, arg('out', 'public/gi'));
const batch = Number(arg('batch', '4'));
fs.mkdirSync(out, { recursive: true });

const t0 = Date.now();
const summary = [];
// One browser session per batch and light state: a second tracer built in the same page after the first was
// disposed traced nothing (every night probe came out black when day and night were baked in one session).
const jobs = [];
for (let b = 0; b < zones.length; b += batch) for (const st of states.split(',')) jobs.push([zones.slice(b, b + batch), st]);
for (const [list, state] of jobs) {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    protocolTimeout: 0,
    args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800', '--disable-gpu-watchdog', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('console', (m) => {
    const t = m.text();
    if (/^\[gibake\]/.test(t) || m.type() === 'error' || process.env.GI_VERBOSE) console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(6)}s ${t.slice(0, 400)}`);
  });
  page.on('pageerror', (e) => console.log('PAGEERR ' + e.message.slice(0, 300)));
  const q = `skipTitle&gfx=high&nogi&bakegi=${list.join(',')}&gistates=${state}&gispp=${spp}&gibounces=${bounces}&gidepth=${depth}&gitile=${tile}&giwait=${wait}`;
  console.log('open', url(q));
  await page.goto(url(q), { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction('window.__giDone === true', { timeout: 0, polling: 2000 });
  const res = await page.evaluate(() => ({ out: window.__giOut, stats: window.__giStats, err: window.__giError }));
  if (res.err) console.log('bake error:', res.err);
  for (const [name, b64] of Object.entries(res.out ?? {})) {
    const f = path.join(out, `${name}.bin`);
    fs.writeFileSync(f, Buffer.from(b64, 'base64'));
    console.log('wrote', path.relative(REPO, f), (fs.statSync(f).size / 1024).toFixed(0), 'KB');
  }
  summary.push(...(res.stats ?? []));
  await browser.close();
}
// the runtime fetches only what the index lists (no 404s for zones not baked yet)
const files = fs.readdirSync(out).filter((f) => /^[a-z0-9]+_(day|night)\.bin$/.test(f)).sort();
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify({ files, bytes: files.reduce((a, f) => a + fs.statSync(path.join(out, f)).size, 0) }, null, 1));
fs.writeFileSync(path.join(out, 'bake-log.json'), JSON.stringify({ when: new Date().toISOString(), spp: +spp, bounces: +bounces, stats: summary }, null, 1));
console.log(`done in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
