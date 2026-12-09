// Quickest check there is: load the page, wait 12 s, report whether the engine came up and list
// page and console errors. Exit code 1 if the engine did not start or the page threw.
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--mute-audio', ...ANGLE] });
const p = await b.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 200)); });
await p.goto(url());
await new Promise((r) => setTimeout(r, 12000));
const up = await p.evaluate(() => !!window.__zb);
console.log('zb?', up);
console.log(errs.slice(0, 8).join('\n'));
await b.close();
const bad = !up || errs.some((e) => e.startsWith('PAGEERR'));
console.log(bad ? 'FAIL boot' : 'ALL PASSED');
process.exit(bad ? 1 : 0);
