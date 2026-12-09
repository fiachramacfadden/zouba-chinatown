// usage: [ZB_QUERY=hero=street] [GFX=medium] node tools/facades/street_shots.mjs <outprefix> <views.json> [only]
// Like tools/shots/views.mjs, for the hero-method street: before each shot it waits until the unit
// builders have nothing left to do for that camera, and it writes <outprefix>_stats.json with, per view,
// draw calls and triangles of a full frame, what the hero manager reports (units per level, batch and
// fine draw calls, buffer megabytes), the renderer's geometry and texture counts and the page's heap.
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const [, , prefix, viewsFile, only] = process.argv;
const views = JSON.parse(fs.readFileSync(viewsFile, 'utf8')).filter((v) => !only || only.split(',').includes(v.n));
const W = +(process.env.ZB_W || 1280), H = +(process.env.ZB_H || 800);
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--mute-audio', '--no-sandbox', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info', `--window-size=${W},${H}`] });
const p = await b.newPage();
await p.setViewport({ width: W, height: H });
const logs = [];
p.on('pageerror', (e) => logs.push('PAGEERR: ' + e.message.slice(0, 300)));
p.on('console', (m) => { const t = m.text(); if (!/Texture marked for update/.test(t) && (m.type() === 'error' || /\[hero\]|THREE\.|shader/i.test(t))) logs.push(m.type() + ': ' + t.slice(0, 300)); });
await p.goto(url(`skipTitle&gfx=${process.env.GFX || 'medium'}${process.env.ZB_QUERY ? '&' + process.env.ZB_QUERY : ''}`), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__zb && !!window.__prog`, { timeout: 180000, polling: 500 });
await new Promise((r) => setTimeout(r, 16000));
// with the hero switch on, the street is ready when the manager has stood its far level (the world loads in stages)
if (/hero=/.test(process.env.ZB_QUERY || '')) await p.waitForFunction(`window.__heroStats && window.__heroStats().built[3] > 0`, { timeout: 300000, polling: 1000 }).catch(() => logs.push('hero units never installed'));
await p.evaluate(`window.__skipTitle&&window.__skipTitle(); window.__prog&&window.__prog.learn&&window.__prog.learn('zou','che');`);
// The world goes on building for minutes under software rendering (shop units, then their meshes). A
// frame counted before that is done reads far too low, so wait until the geometry count stops moving.
{
  let last = -1, same = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < +(process.env.ZB_WORLD_WAIT || 420) * 1000) {
    const g = await p.evaluate(() => window.__zb.renderer.info.memory.geometries + (window.__shopUnits ? window.__shopUnits.length : 0));
    same = Math.abs(g - last) <= Math.max(3, last * 0.01) ? same + 1 : 0;
    last = g;
    if (same >= 4 && Date.now() - t0 > 60000) break;
    await new Promise((r) => setTimeout(r, 10000));
  }
}
await p.evaluate(() => {
  const r = window.__zb.renderer;
  r.info.autoReset = false;
  window.__dc = [];
  const tick = () => { window.__dc.push([r.info.render.calls, r.info.render.triangles]); if (window.__dc.length > 400) window.__dc.shift(); r.info.reset(); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
const stats = {};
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
      z.updateSunShadowFollow && z.updateSunShadowFollow();
    };
  }, v);
  await new Promise((r) => setTimeout(r, 3000));
  // wait for the builders (at most ZB_SETTLE seconds, default 240)
  const t0 = Date.now();
  for (;;) {
    const pend = await p.evaluate(() => (window.__heroStats ? window.__heroStats().pending : 0));
    if (!pend || Date.now() - t0 > +(process.env.ZB_SETTLE || 240) * 1000) break;
    await new Promise((r) => setTimeout(r, 1500));
  }
  await new Promise((r) => setTimeout(r, v.wait ?? 5000));
  const st = await p.evaluate(() => {
    const d = window.__dc.slice(-40); const m = (k) => Math.round(d.reduce((a, x) => a + x[k], 0) / d.length);
    const r = window.__zb.renderer;
    return { calls: m(0), tris: m(1), hero: window.__heroStats ? window.__heroStats() : null, geometries: r.info.memory.geometries, textures: r.info.memory.textures, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null };
  });
  st.settleS = Math.round((Date.now() - t0) / 1000);
  stats[v.n] = st;
  if (!v.hud) await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>{d.querySelector('canvas')||d.style.setProperty('visibility','hidden')})`);
  await p.screenshot({ path: `${prefix}_${v.n}.png` });
  await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>d.style.removeProperty('visibility'))`);
  console.log(v.n, JSON.stringify(st));
}
fs.writeFileSync(`${prefix}_stats.json`, JSON.stringify(stats, null, 1));
console.log(logs.slice(0, 40).join('\n'));
await b.close();
