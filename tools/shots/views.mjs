// usage: [ZB_QUERY=a=b&c=d] node tools/shots/views.mjs <outprefix> <views.json> [only]
// Headless, muted. Fixed camera per view; logs draw calls / triangles (one full frame) per view.
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const [, , prefix, viewsFile, only] = process.argv;
const views = JSON.parse(fs.readFileSync(viewsFile, 'utf8')).filter((v) => !only || only.split(',').includes(v.n));
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 800 });
const logs = [];
p.on('pageerror', (e) => logs.push('PAGEERR: ' + e.message.slice(0, 300)));
p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /\[world\]|\[skyline\]|\[heroTrees\]/.test(t)) logs.push(m.type() + ': ' + t.slice(0, 200)); });
// ZB_Q / ZB_QUERY add address parameters (e.g. ZB_QUERY=hero=row for the hero shophouse switch)
await p.goto(url(`skipTitle&gfx=${process.env.GFX || 'medium'}${process.env.ZB_Q ? '&' + process.env.ZB_Q : ''}${process.env.ZB_QUERY ? '&' + process.env.ZB_QUERY : ''}`), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__zb && !!window.__prog`, { timeout: 90000, polling: 500 });
await new Promise((r) => setTimeout(r, 16000));
// ZB_WAIT_FOR: a page expression to wait for before the first view (e.g. window.__surveyTrees)
if (process.env.ZB_WAIT_FOR) await p.waitForFunction(process.env.ZB_WAIT_FOR, { timeout: 600000, polling: 1000 });
await p.evaluate(`window.__skipTitle&&window.__skipTitle(); window.__prog&&window.__prog.learn&&window.__prog.learn('zou','che');`);
await p.evaluate(() => {
  const r = window.__zb.renderer;
  r.info.autoReset = false;
  window.__dc = [];
  const tick = () => { window.__dc.push([r.info.render.calls, r.info.render.triangles]); if (window.__dc.length > 400) window.__dc.shift(); r.info.reset(); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
for (const v of views) {
  await p.evaluate((n) => { const z = window.__zb; if ((z.timeOfDay === 'night') !== n) z.toggleTimeOfDay(); }, !!v.night);
  await p.evaluate((v) => {
    const z = window.__zb; const h = v.h ?? 1.7; const a = (v.hdg * Math.PI) / 180;
    window.__view = { x: v.x, z: v.z, a, h, pitch: ((v.pitch ?? 0) * Math.PI) / 180 };
    z.playerPos.set(v.x, 0.12, v.z); z.cameraInitialized = false; z.playerRoot.visible = false;
    z.updateCamera = () => {
      const V = window.__view; const dx = -Math.sin(V.a), dz = Math.cos(V.a);
      z.playerPos.set(V.x, 0.12, V.z);
      z.camera.fov = v.fov ?? 60; z.camera.updateProjectionMatrix();
      z.camera.position.set(V.x, V.h, V.z);
      z.camera.lookAt(V.x + dx * 10, V.h + Math.tan(V.pitch) * 10, V.z + dz * 10);
      z.skyDome && z.skyDome.mesh.position.copy(z.camera.position);
      // the engine moves the sun's shadow box from its own updateCamera: without this every view away
      // from the start point is drawn with no sun shadows at all
      z.updateSunShadowFollow && z.updateSunShadowFollow();
    };
  }, v);
  await new Promise((r) => setTimeout(r, v.wait ?? 6000));
  const st = await p.evaluate(() => { const d = window.__dc.slice(-60); const m = (k) => Math.round(d.reduce((a, x) => a + x[k], 0) / d.length); return { calls: m(0), tris: m(1) }; });
  if (!v.hud) await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>{d.querySelector('canvas')||d.style.setProperty('visibility','hidden')})`);
  await p.screenshot({ path: `${prefix}_${v.n}.png` });
  await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>d.style.removeProperty('visibility'))`);
  console.log(v.n, JSON.stringify(st));
}
console.log(logs.slice(0, 30).join('\n'));
await b.close();
