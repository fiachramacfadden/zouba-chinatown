// A page kept open for probing (the game takes minutes to load on SwiftShader): loads once, then runs
// each *.js file dropped into <dir>/in (page JS; the value is written to <dir>/out/<name>.json). A file
// whose first line is "//shot" also screenshots to <dir>/out/<name>.png after the JS ran.
//   node tools/traffic/repl.mjs <dir> [query]
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const [, , dir, query = ''] = process.argv;
for (const d of ['in', 'out']) fs.mkdirSync(`${dir}/${d}`, { recursive: true });
const W = Number(process.env.ZB_W || 1280), H = Number(process.env.ZB_H || 800);
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
  args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const p = await b.newPage();
await p.setViewport({ width: W, height: H });
const logs = [];
p.on('pageerror', (e) => logs.push('PAGEERR: ' + e.message.slice(0, 300)));
p.on('console', (m) => logs.push(m.type() + ': ' + m.text().slice(0, 300)));
await p.goto(url(`skipTitle&gfx=${process.env.GFX || 'high'}${query ? '&' + query : ''}`), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`(()=>{const m=window.__zb&&window.__zb.loadMarks;return m&&m.world&&m.batched&&m.cars&&m.people})()`, { timeout: 900000, polling: 1000 });
await p.evaluate(`window.__skipTitle&&window.__skipTitle()`);
fs.writeFileSync(`${dir}/out/_ready`, '1');
for (;;) {
  for (const f of fs.readdirSync(`${dir}/in`).filter((f) => f.endsWith('.js')).sort()) {
    const src = fs.readFileSync(`${dir}/in/${f}`, 'utf8');
    fs.unlinkSync(`${dir}/in/${f}`);
    const n = f.replace(/\.js$/, '');
    if (src.startsWith('//quit')) { await b.close(); process.exit(0); }
    let r;
    try { r = await p.evaluate(src); } catch (e) { r = { error: e.message.slice(0, 500) }; }
    if (src.startsWith('//shot')) await p.screenshot({ path: `${dir}/out/${n}.png` });
    fs.writeFileSync(`${dir}/out/${n}.json`, JSON.stringify({ r, logs: logs.splice(0) }, null, 1));
  }
  await new Promise((r) => setTimeout(r, 500));
}
