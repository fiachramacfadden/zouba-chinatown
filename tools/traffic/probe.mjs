// Loads the game with hero traffic on, waits for it, then prints its numbers every few seconds:
// vehicles, moving, drawn near / far, lamps, sim and draw ms, what holds stopped vehicles, and the
// frame time. ZB_SOFTWARE_GL=1 on machines without a GPU (frame times then mean nothing).
//   node tools/traffic/probe.mjs [seconds=30] [extra query]
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
const secs = Number(process.argv[2] || 30);
const q = process.argv[3] || '';
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--no-sandbox', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 800 });
const logs = [];
p.on('pageerror', (e) => logs.push('PAGEERR: ' + e.message.slice(0, 300)));
p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /heroTraffic/.test(t)) logs.push(m.type() + ': ' + t.slice(0, 300)); });
await p.goto(url(`skipTitle&heroTraffic=1&gfx=${process.env.GFX || 'medium'}${q ? '&' + q : ''}`), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__zb`, { timeout: 180000, polling: 500 });
const t0 = Date.now();
await p.waitForFunction(`!!window.__heroTraffic || (window.__zb.loadMarks && window.__zb.loadMarks.cars && window.__zb.loadMarks.world && Date.now() < 0)`, { timeout: 600000, polling: 1000 }).catch(() => logs.push('no __heroTraffic'));
console.log('hero traffic up after', Math.round((Date.now() - t0) / 1000), 's');
await p.evaluate(`window.__skipTitle&&window.__skipTitle()`);
for (let i = 0; i < secs / 5; i++) {
  await new Promise((r) => setTimeout(r, 5000));
  console.log(JSON.stringify(await p.evaluate(() => { const h = window.__heroTraffic; if (!h) return null; const i = h.info; return { ...i, simMs: +i.simMs.toFixed(2), drawMs: +i.drawMs.toFixed(2), stats: h.sim.stats, t: +h.sim.t.toFixed(1) }; })));
}
console.log(logs.slice(0, 40).join('\n'));
await b.close();
