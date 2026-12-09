// Photographs fontProof.html: the sign atlas drawn before the street-name typeface has loaded and
// after its guard has redrawn it. Fails unless the guard really fired and the font is then in use.
//   node tools/workshop/fontProof.mjs      -> $ZB_OUT/workshop/streetSign/fontproof.png
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { OUT } from './base.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const server = await createServer({ configFile: path.join(here, 'vite.config.ts'), logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.ZB_CHROME || undefined });
const page = await browser.newPage({ viewport: { width: 1364, height: 440 } });
await page.goto(server.resolvedUrls.local[0] + 'tools/workshop/fontProof.html');
await page.waitForFunction('window.__res', undefined, { timeout: 60000 });
const res = await page.evaluate('window.__res');
const dir = path.join(OUT, 'streetSign');
fs.mkdirSync(dir, { recursive: true });
await page.screenshot({ path: path.join(dir, 'fontproof.png') });
await browser.close();
await server.close();
console.log(JSON.stringify(res));
process.exit(!res.readyBefore && res.readyAfter && res.redrawn ? 0 : 1);
