// Smoke test for ?scanMat=1: loads the game, waits for the world, reports shader failures, the scan textures
// that loaded (format, GPU MB) and draw calls.   node tools/scanmat/smoke.mjs [extra query]
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
const q = process.argv[2] ?? 'scanMat=1';
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox', '--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 800 });
const logs = [];
p.on('console', (m) => { const t = m.text(); if (/scanMat|shader|error/i.test(t) || m.type() === 'error') logs.push(m.type() + ': ' + t.slice(0, 400)); });
p.on('pageerror', (e) => logs.push('PAGEERR ' + e.message.slice(0, 300)));
await p.goto(url(`skipTitle&gfx=${process.env.GFX || 'high'}&${q}`), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`(()=>{const m=window.__zb&&window.__zb.loadMarks;return m&&m.world&&m.batched})()`, { timeout: 600000, polling: 2000 }).catch(() => logs.push('timeout'));
await new Promise((r) => setTimeout(r, 20000));
console.log(JSON.stringify(await p.evaluate(() => {
  const r = window.__zbScanMat ? window.__zbScanMat() : null;
  const ext = (() => { const gl = window.__zb.renderer.getContext(); return gl.getSupportedExtensions().filter((e) => /compressed/.test(e)); })();
  return { scan: r && { tierPx: r.tierPx, mb: r.mb, n: r.rows.length, formats: [...new Set(r.rows.map((x) => x.format))] }, ext, info: window.__zb.renderer.info.render };
})));
console.log(logs.slice(0, 40).join('\n'));
await b.close();
