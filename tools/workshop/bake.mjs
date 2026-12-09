// Bakes an object's texture set with its recipe (tools/workshop/bake/recipes/<set>.ts) and writes
// the images to public/textures/objects/. Runs in headless Chromium for its canvas and WebP
// encoder; no GPU is used.
//   node tools/workshop/bake.mjs <set> [<set> ...]        e.g. detail heritageLamp
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { OUT, REPO } from './base.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const sets = process.argv.slice(2);
if (!sets.length) {
  console.error('usage: bake.mjs <set> [<set> ...]');
  process.exit(2);
}
const server = await createServer({ configFile: path.join(here, 'vite.config.ts'), logLevel: 'warn' });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const browser = await chromium.launch({ executablePath: process.env.ZB_CHROME || undefined });
const page = await browser.newPage();
page.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('[bake]')) console.log('  ' + m.text().slice(0, 300)); });
page.on('pageerror', (e) => console.error('  [page]', String(e).slice(0, 400)));
page.on('response', (r) => { if (r.status() >= 500) page.evaluate((u) => { window.__error = 'load failed: ' + u; }, r.url()).catch(() => {}); });
const dir = path.join(REPO, 'public', 'textures', 'objects');
fs.mkdirSync(dir, { recursive: true });
fs.mkdirSync(path.join(OUT, 'bake'), { recursive: true });
let failed = 0;
for (const set of sets) {
  const t0 = Date.now();
  await page.goto(`${base}/tools/workshop/bake.html?set=${set}`, { waitUntil: 'load' });
  await page.waitForFunction('window.__baked || window.__error', undefined, { timeout: 900000 });
  const err = await page.evaluate('window.__error || null');
  if (err) {
    console.error(`${set}: FAILED ${err}`);
    failed++;
    continue;
  }
  const out = await page.evaluate('window.__baked');
  for (const { file, data } of out) {
    const buf = Buffer.from(data.split(',')[1], 'base64');
    // *.preview.png are for looking at only (out/workshop/bake), everything else ships
    const dest = file.includes('.preview.') ? path.join(OUT, 'bake', file) : path.join(dir, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    console.log(`${set}: ${path.relative(REPO, dest)} ${(buf.length / 1024).toFixed(0)} kB`);
  }
  console.log(`${set}: done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
