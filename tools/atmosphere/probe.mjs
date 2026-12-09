// Loads the game, waits for the world, prints console warnings and info lines matching a pattern, then
// evaluates an expression: node tools/atmosphere/probe.mjs '<js expr>' [pattern]
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
const [, , expr, pat] = process.argv;
const re = new RegExp(pat || 'atmo|AO bake|shader|error', 'i');
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--no-sandbox', ...ANGLE, '--window-size=960,600'] });
const p = await b.newPage();
await p.setViewport({ width: 960, height: 600 });
p.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 400)));
p.on('console', (m) => { const t = m.text(); if (re.test(t) || m.type() === 'error') console.log(m.type(), t.slice(0, 600)); });
await p.goto(url(`skipTitle&gfx=${process.env.GFX || 'high'}${process.env.ZB_QUERY ? '&' + process.env.ZB_QUERY : ''}`), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(process.env.WAITFOR || `(()=>{const z=window.__zb;const m=z&&z.loadMarks;return m&&m.world&&m.batched})()`, { timeout: 800000, polling: 2000 }).catch(() => console.log("wait timeout"));
await new Promise((r) => setTimeout(r, 15000));
console.log('RESULT', JSON.stringify(await p.evaluate(expr).catch((e) => 'ERR ' + e.message)));
await b.close();
