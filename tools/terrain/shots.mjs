// Fixed-camera terrain views. usage: PORT=8140 node shots.mjs <outdir> [viewName...]
import puppeteer from 'puppeteer-core';
const PORT = process.env.PORT || '8140';
const OUT = process.argv[2];
const ONLY = process.argv.slice(3);
const W = (ms) => new Promise((r) => setTimeout(r, ms));
// eye: camera height above the walkable floor under the camera; look target y is relative to floor under it
export const VIEWS = [
  { n: 'annsiang_from_sbr', cam: [-57, 88], eye: 1.7, look: [-112, 57], ly: 1.5 },
  { n: 'annsiang_road_up', cam: [-184, -58], eye: 1.7, look: [-145, -3], ly: 1.5 },
  { n: 'club_st', cam: [-295, 199], eye: 1.7, look: [-173, 150], ly: 1.5 },
  { n: 'pearls_hill', cam: [252, 296], eye: 1.7, look: [305, 370], ly: 3 },
  { n: 'duxton_plain', cam: [318, -36], eye: 1.7, look: [360, -125], ly: 1.5 },
  { n: 'erskine_rd', cam: [-53, 24], eye: 1.7, look: [-100, -72], ly: 1.5 },
  { n: 'overview_hill', cam: [10, 110], eye: 32, look: [-150, 30], ly: 0 },
];
const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 800 });
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message.slice(0, 300)));
await p.goto(`http://localhost:${PORT}/?skipTitle`, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__prog && !!window.__zb`, { timeout: 60000, polling: 250 });
await p.evaluate(() => window.__skipTitle && window.__skipTitle());
await p.waitForFunction(`window.__zb && window.__zb.city && window.__zb.city.buildStage && window.__zb.city.buildStage.frac >= 1`, { timeout: 120000, polling: 500 }).catch(() => {});
await W(8000);
for (const v of VIEWS) {
  if (ONLY.length && !ONLY.includes(v.n)) continue;
  const info = await p.evaluate((v) => {
    const z = window.__zb;
    const f = (x, zz) => z.city.getWalkableFloorY(x, zz);
    const cy = f(v.cam[0], v.cam[1]) + v.eye, ly = f(v.look[0], v.look[1]) + v.ly;
    z.playerPos.set(v.cam[0], f(v.cam[0], v.cam[1]), v.cam[1]);
    window.__shotCam = { cx: v.cam[0], cy, cz: v.cam[1], lx: v.look[0], ly, lz: v.look[1] };
    if (!z.__shotPatched) {
      z.__shotPatched = true;
      const orig = z.camRig.onFoot.bind(z.camRig);
      z.camRig.onFoot = (a, c) => { orig(a, c); const s = window.__shotCam; if (s) { z.camera.position.set(s.cx, s.cy, s.cz); z.camera.lookAt(s.lx, s.ly, s.lz); z.camera.updateMatrixWorld(); } };
    }
    if (z.playerModel) z.playerModel.visible = false;
    try { window.__learn && window.__learn.lesson && window.__learn.lesson() && window.__learn.cont(); } catch (e) {}
    for (const el of document.querySelectorAll('#head-card,#context-bubble,#learn-tag,#lesson-card')) el.style.visibility = 'hidden';
    return { cy, ly, fCam: f(v.cam[0], v.cam[1]), fLook: f(v.look[0], v.look[1]) };
  }, v);
  await W(9000);
  await p.screenshot({ path: `${OUT}/${v.n}.png` });
  console.log(v.n, JSON.stringify(info));
}
console.log('errors:', errs.slice(0, 5).join('\n') || 'none');
await b.close();
