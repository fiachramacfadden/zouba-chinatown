// Renders hero-workshop shots to PNG.
//   node tools/workshop/hero/capture.mjs <item> [--shots a,b] [--spp 48] [--rig name] [--w 1400 --h 1050] [--tag x] [--lod n] [--variant v] [--mode rt]
// Output: out/hero/<item>/<shot>[-tag].png and stats.json. Chromium draws with SwiftShader (no GPU needed).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..');
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const item = args[0];
const all = JSON.parse(fs.readFileSync(path.join(here, 'shots.json'), 'utf8'));
if (!item || !all[item]) { console.error('usage: capture.mjs <item> ...\nitems: ' + Object.keys(all).join(', ')); process.exit(2); }
const shots = (opt('shots', '') || Object.keys(all[item]).join(',')).split(',');
const tag = opt('tag', '');
// no hot reload: a source file edited while a long render runs must not restart the page
const server = await createServer({ configFile: path.join(here, '..', 'vite.config.ts'), logLevel: 'warn', server: { hmr: false, watch: null } });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
const { chromium } = require('playwright');
const flags = ['--mute-audio', '--ignore-gpu-blocklist', '--enable-webgl', ...(process.env.WS_GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])];
const browser = await chromium.launch({ args: flags, executablePath: process.env.ZB_CHROME || undefined });
const outDir = path.join(repo, 'out', 'hero', item);
fs.mkdirSync(outDir, { recursive: true });
const statsFile = path.join(outDir, 'stats.json');
const stats = fs.existsSync(statsFile) ? JSON.parse(fs.readFileSync(statsFile, 'utf8')) : {};
let failed = 0;
for (const s of shots) {
  const sh = all[item][s] || {};
  const W = Number(opt('w', sh.w || 1400)), H = Number(opt('h', sh.h || 1050));
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.error('  [page]', m.text().slice(0, 900)); } });
  page.on('pageerror', (e) => { errors.push(String(e)); console.error('  [page]', String(e).slice(0, 600)); });
  page.on('response', (r) => { if (r.status() >= 500) page.evaluate((u) => { window.__error = 'load failed: ' + u; }, r.url()).catch(() => {}); });
  const t0 = Date.now();
  const url = `${base}/tools/workshop/hero/hero.html?item=${item}&shot=${s}&hud=0&spp=${opt('spp', sh.spp || 32)}${opt('rig') ? '&rig=' + opt('rig') : ''}${opt('lod') ? '&lod=' + opt('lod') : ''}${opt('variant') ? '&variant=' + opt('variant') : ''}${opt('mode') ? '&mode=' + opt('mode') : ''}`;
  await page.goto(url, { waitUntil: 'load' });
  try { await page.waitForFunction('window.__ready || window.__error', undefined, { timeout: 1800000 }); } catch { errors.push('timeout'); }
  const err = await page.evaluate('window.__error || window.__shaderError || null');
  const file = path.join(outDir, `${s}${tag ? '-' + tag : ''}.png`);
  await page.screenshot({ path: file });
  const st = await page.evaluate('window.__stats || null');
  if (st) stats[`${s}${tag ? '-' + tag : ''}`] = st;
  if (err || errors.some((e) => /\[shader\]/.test(e))) failed++;
  console.log(`${s}: ${err ? 'FAILED ' + err : 'ok'} ${((Date.now() - t0) / 1000).toFixed(1)} s${st ? `, ${st.tris} tris, build ${st.buildMs} ms, render ${st.renderS} s` : ''} -> ${path.relative(process.cwd(), file)}`);
  await page.close();
}
fs.writeFileSync(statsFile, JSON.stringify(stats, null, 1));
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
