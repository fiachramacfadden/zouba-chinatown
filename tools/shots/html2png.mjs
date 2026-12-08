// Render local HTML pages to PNG (full page), next to each file: node tools/shots/html2png.mjs /abs/a.html [...]
// For sheets laid out in HTML (tables of screenshots with captions). Headless, muted.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CHROME } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--mute-audio', '--allow-file-access-from-files'] });
const p = await b.newPage(); await p.setViewport({ width: 1600, height: 800 });
for (const f of process.argv.slice(2)) { await p.goto(pathToFileURL(path.resolve(f)).href); await new Promise(r=>setTimeout(r,800)); await p.screenshot({ path: path.resolve(f).replace(/\.html$/, '.png'), fullPage: true }); }
await b.close();
