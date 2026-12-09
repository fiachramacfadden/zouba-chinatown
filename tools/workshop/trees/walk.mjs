// The level system on a street of trees, measured (headless Chromium, SwiftShader unless WS_GPU=1).
//   node tools/workshop/trees/walk.mjs <tier> <stop>[,<stop>...] [--fade from:to:t,...] [--w 1280 --h 800]
// Stops are in studio.ts (WALK_STOPS). Output: out/trees/walk/<tier>_<stop>.png and <tier>.json
// with the renderer's own triangle and draw-call counts for the whole frame (shadow map included),
// the system's counts (camera and shadow triangles, heroes, trees in view, dissolves running) and
// its GPU memory estimate.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, '..', '..', '..');
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const [tier, stopList] = args;
const W = Number(opt('w', 1280)), H = Number(opt('h', 800));
const fades = opt('fade', '');
// --fadeset stop:prev:t,... holds the stop's nearest tree part-way through a dissolve from level prev
const fadesets = opt('fadeset', '');
const flags = ['--mute-audio', '--ignore-gpu-blocklist', '--enable-webgl', ...(process.env.WS_GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])];
const server = await createServer({ configFile: path.join(here, '..', 'vite.config.ts'), logLevel: 'warn' });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: flags });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.setDefaultTimeout(1800000);
page.on('console', (m) => { if (m.type() === 'error' || /heroTrees|\[shader\]/.test(m.text())) console.log('  [page]', m.text().slice(0, 400)); });
page.on('pageerror', (e) => console.error('  [page]', String(e).slice(0, 400)));
const outDir = path.join(REPO, 'out', 'trees', 'walk');
fs.mkdirSync(outDir, { recursive: true });
const t0 = Date.now();
await page.goto(`${base}/tools/workshop/trees/studio.html?walk=1&tier=${tier}&hud=0`, { waitUntil: 'load' });
await page.waitForFunction('window.__ready || window.__error', undefined, { timeout: 1800000, polling: 1000 });
const err = await page.evaluate('window.__error || window.__shaderError || null');
if (err) console.log('FAILED', err);
console.log(`ready after ${((Date.now() - t0) / 1000).toFixed(0)} s`);
const out = [];
for (const s of (stopList || '').split(',').filter(Boolean)) {
  const st = await page.evaluate((s) => window.__walk(s), s);
  await page.screenshot({ path: path.join(outDir, `${tier}_${s}.png`) });
  out.push(st);
  console.log(JSON.stringify(st));
}
for (const f of fades.split(',').filter(Boolean)) {
  const [from, to, t] = f.split(':');
  const st = await page.evaluate(([a, b, t]) => window.__fadeAt(a, b, Number(t)), [from, to, t]);
  await page.screenshot({ path: path.join(outDir, `${tier}_fade_${from}_${to}_${t}.png`) });
  out.push(st);
  console.log(JSON.stringify(st));
}
for (const f of fadesets.split(',').filter(Boolean)) {
  const [stop, prev, t] = f.split(':');
  const st = await page.evaluate(([a, b, t]) => window.__fadeSet(a, Number(b), Number(t)), [stop, prev, t]);
  await page.screenshot({ path: path.join(outDir, `${tier}_fadeset_${stop}_${prev}_${t}.png`) });
  out.push(st);
  console.log(JSON.stringify(st));
}
const se = await page.evaluate('window.__shaderError || null');
if (se) console.log('SHADER ERROR', se);
const file = path.join(outDir, `${tier}.json`);
const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
fs.writeFileSync(file, JSON.stringify([...prev.filter((p) => !out.some((o) => o.stop === p.stop)), ...out], null, 1));
await browser.close();
await server.close();
