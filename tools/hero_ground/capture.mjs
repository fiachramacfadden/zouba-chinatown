// Renders the hero-ground bench to PNG.
//   node tools/hero_ground/capture.mjs <shot,shot|all> [--tod day|dusk|night] [--wet 0..1] [--tier high] [--tag x] [--w 1280 --h 800]
// Output: $ZB_OUT/hero/<shot>-<tod>-w<wet>[-tag].png and stats.json. SwiftShader, no GPU needed.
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
const shotsAll = Object.keys(JSON.parse(fs.readFileSync(path.join(here, 'shots.json'), 'utf8')));
const shots = !args[0] || args[0] === 'all' ? shotsAll : args[0].split(',');
const tods = opt('tod', 'day').split(',');
const wets = opt('wet', '0').split(',');
const tier = opt('tier', 'high');
const W = Number(opt('w', 1280)), H = Number(opt('h', 800));
const OUT = path.join(process.env.ZB_OUT || path.join(repo, 'out'), 'hero');
fs.mkdirSync(OUT, { recursive: true });
const server = await createServer({ configFile: path.join(here, 'vite.config.ts'), logLevel: 'warn' });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--no-sandbox', '--mute-audio', '--ignore-gpu-blocklist', '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { errors.push(m.text()); console.error('  [page]', m.text().slice(0, 1500)); } });
page.on('pageerror', (e) => { errors.push(String(e)); console.error('  [page]', String(e).slice(0, 1500)); });
const statsFile = path.join(OUT, 'stats.json');
const stats = fs.existsSync(statsFile) ? JSON.parse(fs.readFileSync(statsFile, 'utf8')) : {};
let failed = 0;
for (const s of shots)
  for (const tod of tods)
    for (const wet of wets)
      for (let attempt = 0; attempt < 3; attempt++) {
      try {
      const t0 = Date.now();
      await page.goto(`${base}/tools/hero_ground/bench.html?shot=${s}&tod=${tod}&wet=${wet}&tier=${tier}&hud=0${opt('extra', '')}`, { waitUntil: 'load' });
      try { await page.waitForFunction('window.__ready || window.__error || window.__shaderError', undefined, { timeout: 900000, polling: 1000 }); } catch { errors.push('timeout'); }
      const err = await page.evaluate('window.__error || window.__shaderError || null');
      const key = `${s}-${tod}-w${wet}${opt('tag') ? '-' + opt('tag') : ''}`;
      const file = path.join(OUT, key + '.png');
      await page.screenshot({ path: file, timeout: 600000 });
      const st = await page.evaluate('window.__stats || null');
      if (st) stats[key] = st;
      if (err) failed++;
      console.log(`${key}: ${err ? 'FAILED ' + String(err).slice(0, 3000) : 'ok'} ${((Date.now() - t0) / 1000).toFixed(1)} s -> ${path.relative(repo, file)}`);
      break;
      } catch (e) {
        // a source edit reloads the page under us: try again
        console.error('  retry', s, String(e).slice(0, 200));
      }
    }
fs.writeFileSync(statsFile, JSON.stringify(stats, null, 1));
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
