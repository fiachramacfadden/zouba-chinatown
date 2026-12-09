// Render the fixed vehicle cameras with headless Chromium (software WebGL is fine for stills).
//
//   node tools/vehicles/capture.mjs <outDir> [vehicles] [cams] [lod]
//
// vehicles: comma list or "all"; cams: semicolon list or "all" (a custom camera is "x,y,z,tx,ty,tz,fov",
// optionally named "name=x,y,z,..."). Starts its own Vite server unless VIEWER_URL is set.
// Writes <outDir>/<vehicle>_<cam>.png at 1600x1000 and <outDir>/stats.json (triangles, draw calls,
// texture memory for each level of detail).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }

const ALL_V = ['busDouble', 'busSingle', 'taxi', 'sedan', 'premium', 'suv', 'hatch', 'mpv', 'van', 'lorry', 'police'];
const ALL_C = ['front34', 'side', 'rear34', 'front', 'driver', 'wheel', 'interior'];
const [outDir = 'out/vehicles', vArg = 'all', cArg = 'all', lod = 'near'] = process.argv.slice(2);
const vehicles = vArg === 'all' ? ALL_V : vArg.split(',');
const cams = cArg === 'all' ? ALL_C : cArg.split(';');
fs.mkdirSync(outDir, { recursive: true });

const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
let base = process.env.VIEWER_URL, server = null;
if (!base) {
  const port = Number(process.env.PORT ?? 5197);
  server = spawn('npx', ['vite', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: repo, stdio: 'ignore' });
  base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(base + '/tools/vehicles/viewer.html')).ok) break; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
}
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('  page error:', String(e).slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error') console.log('  console:', m.text().slice(0, 300)); });
const statsFile = path.join(outDir, 'stats.json');
const stats = fs.existsSync(statsFile) ? JSON.parse(fs.readFileSync(statsFile, 'utf8')) : {};
const open = async (v, cam, l, driver = 1) => {
  // the dev server may re-optimise its dependencies on the first load and answer 504 once: load again
  for (let attempt = 0; ; attempt++) {
    await page.goto(`${base}/tools/vehicles/viewer.html?v=${v}&cam=${encodeURIComponent(cam)}&lod=${l}&driver=${driver}&w=1600&h=1000${process.env.VIEWER_Q ?? ''}`);
    try {
      await page.waitForFunction('window.__ready === true', null, { timeout: attempt < 3 ? 60000 : 240000 });
      break;
    } catch (e) {
      if (attempt >= 3) throw e;
    }
  }
  return page.evaluate('window.__stats');
};
try {
  for (const v of vehicles) {
    for (const cam of cams) {
      const t0 = Date.now();
      // a custom camera may be named: "name=x,y,z,tx,ty,tz,fov" is saved as <vehicle>_<name>.png
      const eq = cam.indexOf('=');
      const camSpec = eq > 0 ? cam.slice(eq + 1) : cam;
      const s = await open(v, camSpec, lod);
      const name = eq > 0 ? cam.slice(0, eq) : /^[a-z0-9]+$/i.test(cam) ? cam : 'custom';
      await page.screenshot({ path: path.join(outDir, `${v}_${name}${lod === 'near' ? '' : '_' + lod}.png`) });
      if (s.errs?.length) console.log('  errs', s.errs);
      console.log(`${v} ${name} ${lod}: ${s.tris} tris, ${s.calls} calls, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    }
    if (process.env.STATS !== '0') {
      stats[v] = {};
      for (const l of ['near', 'mid', 'far']) {
        const s = await open(v, 'front34', l, 0);
        stats[v][l] = { tris: s.tris, draws: s.draws, calls: s.calls, textures: s.textures, texMB: s.texMB };
      }
      console.log(v, JSON.stringify(stats[v]));
      fs.writeFileSync(statsFile, JSON.stringify(stats, null, 1));
    }
  }
} finally {
  await browser.close();
  server?.kill();
}
