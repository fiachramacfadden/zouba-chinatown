// Renders tree-studio shots to PNG (headless Chromium, SwiftShader unless WS_GPU=1).
//   node tools/workshop/trees/capture.mjs <species> <shot>[,<shot>...] [--q key=value&...] [--tag t] [--w 1600 --h 1000]
// Output: out/trees/<species>/<shot>[-tag].png and stats.json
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
const [species, shotList] = args;
const W = Number(opt('w', 1600)), H = Number(opt('h', 1000));
const extra = opt('q', '');
const tag = opt('tag', '');
const flags = ['--mute-audio', '--ignore-gpu-blocklist', '--enable-webgl', ...(process.env.WS_GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])];
const server = await createServer({ configFile: path.join(here, '..', 'vite.config.ts'), logLevel: 'warn' });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: flags });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('[tree]')) console.log('  [page]', m.text().slice(0, 400)); });
page.on('pageerror', (e) => console.error('  [page]', String(e).slice(0, 400)));
page.on('response', (r) => { if (r.status() >= 500) page.evaluate((u) => { window.__error = 'load failed: ' + u; }, r.url()).catch(() => {}); });
const outDir = path.join(REPO, 'out', 'trees', species);
fs.mkdirSync(outDir, { recursive: true });
const statsFile = path.join(outDir, 'stats.json');
const stats = fs.existsSync(statsFile) ? JSON.parse(fs.readFileSync(statsFile, 'utf8')) : {};
let failed = 0;
for (const s of shotList.split(',')) {
  const t0 = Date.now();
  await page.goto(`${base}/tools/workshop/trees/studio.html?sp=${species}&shot=${s}&hud=0${extra ? '&' + extra : ''}`, { waitUntil: 'load' });
  try { await page.waitForFunction('window.__ready || window.__error', undefined, { timeout: 1500000, polling: 1000 }); } catch { console.log('timeout'); }
  const err = await page.evaluate('window.__error || window.__shaderError || null');
  const file = path.join(outDir, `${s}${tag ? '-' + tag : ''}.png`);
  await page.screenshot({ path: file });
  const st = await page.evaluate('window.__stats || null');
  if (st) stats[`${s}${tag ? '-' + tag : ''}`] = st;
  if (err) failed++;
  console.log(`${s}: ${err ? 'FAILED ' + err : 'ok'} ${((Date.now() - t0) / 1000).toFixed(1)} s -> ${path.relative(REPO, file)}${st ? ' ' + JSON.stringify(st) : ''}`);
}
fs.writeFileSync(statsFile, JSON.stringify(stats, null, 1));
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
