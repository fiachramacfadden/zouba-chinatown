// Renders character workshop shots to PNG.
//   node tools/people/capture.mjs <shots.json | set name> [--only a,b] [--w 1200 --h 1500] [--name auntie]
// A shot file is { "<shot>": ShotSpec, ... } (see tools/people/viewer.ts); a set name is tools/people/shots/<set>.json.
// Output: $ZB_OUT/hero/<set>/<shot>.png and stats.json (default ZB_OUT = <repo>/out).
// No GPU needed: Chromium draws with SwiftShader. WS_GPU=1 uses the real GPU.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const setArg = args[0];
const file = fs.existsSync(setArg) ? setArg : path.join(here, 'shots', setArg + '.json');
const set = path.basename(file, '.json');
const shots = JSON.parse(fs.readFileSync(file, 'utf8'));
const only = opt('only', '') ? opt('only').split(',') : null;
const OUT = path.resolve(process.env.ZB_OUT || path.join(repo, 'out'), 'hero', set);
fs.mkdirSync(OUT, { recursive: true });

// no file watching: a bake or another capture rewriting a file must not reload the page in the middle of a shot
const server = await createServer({ configFile: path.join(repo, 'tools', 'workshop', 'vite.config.ts'), logLevel: 'warn', server: { hmr: false, watch: null }, optimizeDeps: { entries: ['tools/people/viewer.html'] }, cacheDir: path.join(repo, 'node_modules', '.vite-people-' + (process.env.HERO_CACHE || 'main')) });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
const flags = ['--mute-audio', '--ignore-gpu-blocklist', '--enable-webgl', ...(process.env.WS_GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])];
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const browser = await chromium.launch({ args: flags, executablePath: process.env.ZB_CHROME || undefined });
const errors = [];
const statsFile = path.join(OUT, 'stats.json');
const stats = fs.existsSync(statsFile) ? JSON.parse(fs.readFileSync(statsFile, 'utf8')) : {};
let failed = 0;
let page = null, size = '';
for (const [name, spec] of Object.entries(shots)) {
  if (name.startsWith('_') || (only && !only.some((o) => name.startsWith(o)))) continue;
  const w = spec.w ?? Number(opt('w', 1200)), h = spec.h ?? Number(opt('h', 1500));
  if (!page || size !== `${w}x${h}`) {
    if (page) await page.close();
    page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.error('  [page]', m.text().slice(0, 600)); } });
    page.on('pageerror', (e) => { errors.push(String(e)); console.error('  [page]', String(e).slice(0, 600)); });
    await page.goto(`${base}/tools/people/viewer.html?hud=0&auto=0&name=${opt('name', 'auntie')}`, { waitUntil: 'load' });
    await page.waitForFunction('window.__ready || window.__error', undefined, { timeout: 300000 });
    size = `${w}x${h}`;
  }
  const t0 = Date.now();
  let st = null, err = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    err = null;
    try {
      st = await page.evaluate((s) => window.__shot(s), spec);
    } catch (e) { err = String(e).slice(0, 400); }
    err = err || (await page.evaluate('window.__error || window.__shaderError || null').catch((e) => String(e)));
    if (!err) break;
    // a texture half written by a running bake, or a page that went away: wait, reload, try again
    await new Promise((r) => setTimeout(r, 8000));
    await page.goto(`${base}/tools/people/viewer.html?hud=0&auto=0&name=${opt('name', 'auntie')}`, { waitUntil: 'load' }).catch(() => {});
    await page.waitForFunction('window.__ready || window.__error', undefined, { timeout: 300000 }).catch(() => {});
  }
  const out = path.join(OUT, name + '.png');
  await page.screenshot({ path: out });
  if (st) stats[name] = st;
  if (err) failed++;
  console.log(`${name}: ${err ? 'FAILED ' + err : 'ok'} ${((Date.now() - t0) / 1000).toFixed(1)} s${st ? `, ${st.tris} tris, ${st.textures} tex ${st.textureMB} MB` : ''}`);
}
fs.writeFileSync(statsFile, JSON.stringify(stats, null, 1));
await browser.close();
await server.close();
process.exit(failed || errors.some((e) => /\[shader\]/.test(e)) ? 1 : 0);
