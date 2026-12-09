// Measures the hero's gait in the workshop page: the walk clip as recorded on her skeleton, and what is left of
// the foot slide once the foot lock and her own style are applied.
//   HERO_CACHE=motion node tools/people/motion_measure.mjs [clip] [--gait '{"stride":1}']
// Prints JSON (and writes out/hero/motion_<clip>.json).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const clip = args[0] && !args[0].startsWith('--') ? args[0] : 'walk';
const gi = args.indexOf('--gait');
const gait = gi >= 0 ? JSON.parse(args[gi + 1]) : {};
const server = await createServer({ configFile: path.join(repo, 'tools', 'workshop', 'vite.config.ts'), logLevel: 'warn', optimizeDeps: { entries: ['tools/people/viewer.html'] }, cacheDir: path.join(repo, 'node_modules', '.vite-people-' + (process.env.HERO_CACHE || 'motion')) });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const browser = await chromium.launch({ args: ['--mute-audio', '--ignore-gpu-blocklist', '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 320, height: 400 } });
page.on('console', (m) => { if (m.type() === 'error') console.error('[page]', m.text().slice(0, 400)); });
page.on('pageerror', (e) => console.error('[page]', String(e).slice(0, 400)));
await page.goto(`${base}/tools/people/viewer.html?hud=0&auto=0`, { waitUntil: 'load' });
await page.waitForFunction('window.__ready || window.__error', undefined, { timeout: 300000 });
let out = null;
for (let tries = 0; tries < 4 && !out; tries++) {
  try {
    await page.goto(`${base}/tools/people/viewer.html?hud=0&auto=0`, { waitUntil: 'load' });
    await page.waitForFunction('window.__ready || window.__error', undefined, { timeout: 300000 });
    out = await page.evaluate(async ({ clip, gait }) => {
      await window.__shot({ cam: { pos: [0, 1, 4], target: [0, 1, 0] }, lod: 1, clip, t: 0, flags: { measure: true, gait, clothes: false, props: false } });
      return window.__heroMotion;
    }, { clip, gait });
  } catch (e) { console.error('retry:', String(e).slice(0, 80)); } // the page reloads when a source file changes under it
}
console.log(JSON.stringify(out, null, 1));
fs.mkdirSync(path.join(repo, 'out', 'hero'), { recursive: true });
fs.writeFileSync(path.join(repo, 'out', 'hero', `motion_${clip}.json`), JSON.stringify(out, null, 1));
await browser.close();
await server.close();
