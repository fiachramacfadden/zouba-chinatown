// Photographs tools/signs/proof.html (flat proofs of sign faces and the typeface strips).
//   node tools/signs/proof.mjs "set=types&t=carved" out.png [width]
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const [query = 'set=types', out = 'out/signs/proof.png', width = '1600'] = process.argv.slice(2);
const server = await createServer({ configFile: path.join(here, '../workshop/vite.config.ts'), logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.ZB_CHROME || undefined });
const page = await browser.newPage({ viewport: { width: +width, height: 900 } });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error(m.text()); });
await page.goto(server.resolvedUrls.local[0] + 'tools/signs/proof.html?' + query);
await page.waitForFunction('window.__ready || window.__error', undefined, { timeout: 180000 });
const err = await page.evaluate('window.__error');
if (err) console.error(err);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
await server.close();
process.exit(err ? 1 : 0);
