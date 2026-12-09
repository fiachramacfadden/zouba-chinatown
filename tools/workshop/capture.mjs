// Renders the workshop shots of one object to PNG.
//   node tools/workshop/capture.mjs <object> [--variant after|before|both] [--shots a,b] [--lods 0,1,2] [--tag name]
// Output: $ZB_OUT/workshop/<object>/<variant>-lod<N>-<shot>.png and stats.json (default ZB_OUT = <repo>/out).
// No GPU needed: Chromium draws with SwiftShader (about 10-40 s per frame). WS_GPU=1 uses the real GPU.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { OUT, prepareBase } from './base.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const FLAGS = ['clay', 'night', 'dusk'];
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? (FLAGS.includes(n) ? true : args[i + 1]) : d; };
const objId = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && !FLAGS.includes(args[i - 1].slice(2))));
const cfg = JSON.parse(fs.readFileSync(path.join(here, 'objects.json'), 'utf8'));
for (const f of fs.existsSync(path.join(here, 'objects')) ? fs.readdirSync(path.join(here, 'objects')) : []) if (f.endsWith('.json')) cfg.objects[f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(here, 'objects', f), 'utf8'));
if (!objId || !cfg.objects[objId]) {
  console.error('usage: capture.mjs <object> [--variant after|before|both] [--shots a,b] [--lods 0,1,2]\nobjects: ' + Object.keys(cfg.objects).join(', '));
  process.exit(2);
}
const variantArg = opt('variant', 'after');
const variants = variantArg === 'both' ? ['before', 'after'] : [variantArg];
const shots = (opt('shots', '') || Object.keys(cfg.objects[objId].shots).join(',')).split(',');
const lods = opt('lods', '0').split(',').map(Number);
const W = Number(opt('w', 1600)), H = Number(opt('h', 1000));

async function launch() {
  const flags = ['--mute-audio', '--ignore-gpu-blocklist', '--enable-webgl', ...(process.env.WS_GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])];
  for (const name of ['playwright', 'playwright-core']) {
    try {
      const { chromium } = require(name);
      const browser = await chromium.launch({ args: flags, executablePath: process.env.ZB_CHROME || undefined });
      const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      return { browser, page, shot: (p) => page.screenshot({ path: p }) };
    } catch (e) {
      if (!/Cannot find module/.test(String(e))) throw e;
    }
  }
  const puppeteer = require('puppeteer-core');
  const { CHROME } = await import('../lib/env.mjs');
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: [...flags, '--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  return { browser, page, shot: (p) => page.screenshot({ path: p }) };
}

if (variants.includes('before')) prepareBase(objId);
const server = await createServer({ configFile: path.join(here, 'vite.config.ts'), logLevel: 'warn' });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
const { browser, page, shot } = await launch();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.error('  [page]', m.text().slice(0, 400)); } });
page.on('pageerror', (e) => { errors.push(String(e)); console.error('  [page]', String(e).slice(0, 400)); });
// a module that fails to transform (HTTP 500 from vite) would otherwise leave the page waiting forever
page.on('response', (r) => { if (r.status() >= 500) page.evaluate((u) => { window.__error = 'load failed: ' + u; }, r.url()).catch(() => {}); });
const outDir = path.join(OUT, objId);
fs.mkdirSync(outDir, { recursive: true });
const statsFile = path.join(outDir, 'stats.json');
const stats = fs.existsSync(statsFile) ? JSON.parse(fs.readFileSync(statsFile, 'utf8')) : {};
let failed = 0;
for (const variant of variants)
  for (const lod of variant === 'before' ? [0] : lods)
    for (const s of shots) {
      const t0 = Date.now();
      const url = `${base}/tools/workshop/viewer.html?obj=${objId}&variant=${variant}&lod=${lod}&shot=${s}&hud=0${opt('night') ? '&night=1' : ''}${opt('dusk') ? '&dusk=1' : ''}${opt('q') ? '&' + opt('q') : ''}${args.includes('--clay') ? '&clay=1' : ''}`;
      await page.goto(url, { waitUntil: 'load' });
      try {
        await page.waitForFunction('window.__ready || window.__error', undefined, { timeout: 300000 });
      } catch {
        errors.push('timeout');
      }
      const err = await page.evaluate('window.__error || window.__shaderError || null');
      const key = `${variant}-lod${lod}-${s}`;
      const file = path.join(outDir, `${key}${opt('tag') ? '-' + opt('tag') : ''}.png`);
      await shot(file);
      const st = await page.evaluate('window.__stats || null');
      if (st) stats[`${variant}-lod${lod}`] = st;
      if (err) failed++;
      console.log(`${key}: ${err ? 'FAILED ' + err : 'ok'} ${((Date.now() - t0) / 1000).toFixed(1)} s${st ? `, ${st.tris} tris, ${st.textures} textures` : ''} -> ${path.relative(process.cwd(), file)}`);
    }
fs.writeFileSync(statsFile, JSON.stringify(stats, null, 1));
await browser.close();
await server.close();
process.exit(failed || errors.some((e) => /\[shader\]/.test(e)) ? 1 : 0);
