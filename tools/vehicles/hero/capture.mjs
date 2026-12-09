// Photograph the hero workshop with headless Chromium (software WebGL).
//   node tools/vehicles/hero/capture.mjs <outDir> <shots.json | name=query ...> [--w 1600 --h 1000]
// Each shot is a name and a viewer query string. Starts its own Vite server unless VIEWER_URL is set.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const args = process.argv.slice(2);
const outDir = args.shift() ?? 'out/hero';
let W = 1600, H = 1000;
const shots = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--w') W = Number(args[++i]);
  else if (args[i] === '--h') H = Number(args[++i]);
  else if (args[i].endsWith('.json')) for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(args[i], 'utf8')))) shots.push([k, v]);
  else { const e = args[i].indexOf('='); shots.push([args[i].slice(0, e), args[i].slice(e + 1)]); }
}
fs.mkdirSync(outDir, { recursive: true });
const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
let base = process.env.VIEWER_URL, server = null;
if (!base) {
  const port = Number(process.env.PORT ?? 5196);
  server = spawn('npx', ['vite', '--config', 'tools/workshop/vite.config.ts', '--port', String(port), '--strictPort'], { cwd: repo, stdio: 'ignore' });
  base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(base + '/tools/vehicles/hero/viewer.html')).ok) break; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
}
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const stats = {};
try {
  for (const [name, query] of shots) {
    const m = /(?:^|&)w=(\d+)&h=(\d+)/.exec(query);
    const w = m ? Number(m[1]) : W, h = m ? Number(m[2]) : H;
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.log('  page error:', String(e).slice(0, 400)));
    page.on('console', (msg) => { if (msg.type() === 'error') console.log('  console:', msg.text().slice(0, 400)); });
    const t0 = Date.now();
    for (let attempt = 0; ; attempt++) {
      await page.goto(`${base}/tools/vehicles/hero/viewer.html?${query}&w=${w}&h=${h}`, { waitUntil: 'commit', timeout: 0 });
      try { await page.waitForFunction('window.__ready === true', null, { timeout: 600000 }); break; } catch (e) { if (attempt >= 2) throw e; }
    }
    const s = await page.evaluate('window.__stats');
    // software WebGL now and then hands back an empty frame: ask the page to draw again until it is not
    for (let k = 0; k < 4; k++) {
      await page.screenshot({ path: path.join(outDir, name + '.png') });
      if (fs.statSync(path.join(outDir, name + '.png')).size > 60000 || !(await page.evaluate('typeof window.__redraw'))) break;
      await page.evaluate('window.__redraw && window.__redraw()');
      await new Promise((r) => setTimeout(r, 1500));
    }
    stats[name] = s;
    console.log(`${name}: ${Math.round(s.tris)} tris, build ${s.buildMs} ms, ${((Date.now() - t0) / 1000).toFixed(1)} s`, s.errs?.length ? s.errs : '');
    await page.close();
  }
} finally {
  fs.writeFileSync(path.join(outDir, 'stats.json'), JSON.stringify(stats, null, 1));
  await browser.close();
  server?.kill();
}
