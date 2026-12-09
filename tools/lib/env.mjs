// Shared settings for every browser tool in tools/. Nothing here is specific to one machine:
//   ZB_URL       base URL of the game server (default http://localhost:$ZB_PORT, port 8080)
//   ZB_OUT       where screenshots, logs and JSON results go (default <repo>/out)
//   ZB_CHROME    Chrome or Chromium binary (default: the usual install path for this OS)
//   ZB_SOFTWARE_GL=1  render with SwiftShader on machines without a GPU (functional gates only)
//   ZB_NO_SANDBOX=1   launch the browser with --no-sandbox (containers running as root)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const raw = process.env.ZB_URL || `http://localhost:${process.env.ZB_PORT || process.env.PORT || 8080}`;
/** Base URL without a path or query, e.g. http://localhost:8080 */
export const BASE = new URL(raw).origin;
/** Page URL with a query string: url('skipTitle') -> http://localhost:8080/?skipTitle
 *  ZB_QS adds switches to every page a gate opens, e.g. ZB_QS='heroTraffic=0&tier=low'. */
const EXTRA_QS = (process.env.ZB_QS || '').replace(/^[?&]+/, '');
export const url = (query = '') => {
  const q = [String(query).replace(/^[?&]/, ''), EXTRA_QS].filter(Boolean).join('&');
  return `${BASE}/${q ? '?' + q : ''}`;
};

const OUT_ROOT = path.resolve(process.env.ZB_OUT || path.join(REPO, 'out'));
/** Output folder for one tool, created on demand: outDir('gates/open') */
export function outDir(name = '') {
  const d = path.join(OUT_ROOT, name);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function findChrome() {
  const given = process.env.ZB_CHROME || process.env.CHROME || process.env.PUPPETEER_EXECUTABLE_PATH;
  if (given) return given;
  const home = os.homedir();
  const candidates = {
    darwin: [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      path.join(home, 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ],
    linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
    win32: [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    ],
  }[process.platform] || [];
  const hit = candidates.find((c) => fs.existsSync(c));
  if (!hit) throw new Error('No Chrome found. Set ZB_CHROME to a Chrome or Chromium binary.');
  return hit;
}
/** Chrome binary for puppeteer-core. */
export const CHROME = findChrome();

/** GPU flags: Metal on macOS, the platform default elsewhere, SwiftShader when ZB_SOFTWARE_GL=1. As
 * root (cloud containers) Chrome refuses to start without --no-sandbox, so that is added there (or with ZB_NO_SANDBOX=1). */
export const ANGLE = [
  ...(process.env.ZB_SOFTWARE_GL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : process.platform === 'darwin' ? ['--use-angle=metal'] : []),
  ...(process.env.ZB_NO_SANDBOX || process.getuid?.() === 0 ? ['--no-sandbox'] : []),
];

/** playwright-core's WebKit, for the Safari-engine runs (npx playwright-core install webkit). */
export async function loadWebkit() {
  try {
    return (await import('playwright-core')).webkit;
  } catch {
    throw new Error('ENGINE=webkit needs playwright-core: npm i, then npx playwright-core install webkit');
  }
}
