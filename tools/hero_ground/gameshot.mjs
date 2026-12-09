// usage: node tools/hero_ground/gameshot.mjs <outprefix> <views.json> [query]
// Game screenshots for the hero-ground sheets. Like tools/shots/views.mjs, but waits until the
// street ground is built (SwiftShader takes minutes), can switch the hero ground on (query
// "heroGround=1"), set wetness and time of day per view, and runs as root (--no-sandbox).
// A view: {n, x, z, hdg, pitch, h, fov, tod: "day"|"dusk"|"night", wet: 0..1, wait}
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const [, , prefix, viewsFile, query = ''] = process.argv;
const views = JSON.parse(fs.readFileSync(viewsFile, 'utf8'));
const W = Number(process.env.SHOT_W || 1280), H = Number(process.env.SHOT_H || 800);
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 1800000,
  args: ['--no-sandbox', '--mute-audio', '--disable-gpu-watchdog', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const p = await b.newPage();
await p.setViewport({ width: W, height: H });
const logs = [];
p.on('pageerror', (e) => logs.push('PAGEERR: ' + e.message.slice(0, 300)));
p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || m.type() === 'warning' || /\[hero|\[world\]/.test(t)) logs.push(m.type() + ': ' + t.slice(0, 300)); });
const t0 = Date.now();
await p.goto(url(`skipTitle&gfx=${process.env.GFX || 'high'}${query ? '&' + query : ''}`), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__zb && !!window.__prog`, { timeout: 600000, polling: 1000 });
await p.evaluate(`window.__skipTitle&&window.__skipTitle(); window.__prog&&window.__prog.learn&&window.__prog.learn('zou','che');`);
// wait for the city: the street ground and the shophouses
await p.waitForFunction(`(() => { const s = window.__zb && window.__zb.scene; if (!s) return false; let n = 0; s.traverse((o) => { if (o.isMesh) n++; }); return !!s.getObjectByName('carriageway') && n > 400; })()`, { timeout: 1500000, polling: 5000 });
console.log('city up after', ((Date.now() - t0) / 1000).toFixed(0), 's');
await new Promise((r) => setTimeout(r, Number(process.env.SETTLE || 60000)));
for (const v of views) {
  await p.evaluate((v) => {
    const z = window.__zb; const h = v.h ?? 1.7; const a = (v.hdg * Math.PI) / 180;
    if (z.setTimeOfDay) z.setTimeOfDay(v.tod || "day");
    else { const want = v.tod === 'night'; if ((z.timeOfDay === 'night') !== want) z.toggleTimeOfDay(); }
    // rain: the engine's own wetness (the whole city), which the hero ground follows
    {
      const w = v.wet || 0;
      if (window.__nightP) window.__nightP.z = w;
      if (window.__heroGround && window.__heroGround.setWet) window.__heroGround.setWet(window.__nightP ? null : w);
    }
    window.__wetLog = (window.__wetLog || []).concat([[v.n, !!window.__nightP, window.__nightP && window.__nightP.z]]);
    window.__view = { x: v.x, z: v.z, a, h, pitch: ((v.pitch ?? 0) * Math.PI) / 180, fov: v.fov ?? 60 };
    z.playerPos.set(v.x, 0.12, v.z); z.cameraInitialized = false; z.playerRoot.visible = false;
    z.updateCamera = () => {
      const V = window.__view; const dx = -Math.sin(V.a), dz = Math.cos(V.a);
      z.playerPos.set(V.x, 0.12, V.z);
      z.camera.fov = V.fov; z.camera.near = 0.05; z.camera.updateProjectionMatrix();
      z.camera.position.set(V.x, V.h, V.z);
      z.camera.lookAt(V.x + dx * 10, V.h + Math.tan(V.pitch) * 10, V.z + dz * 10);
      z.skyDome && z.skyDome.mesh.position.copy(z.camera.position);
      z.updateSunShadowFollow && z.updateSunShadowFollow();
    };
  }, v);
  await new Promise((r) => setTimeout(r, v.wait ?? 25000));
  await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>{d.querySelector('canvas')||d.style.setProperty('visibility','hidden')})`);
  await p.screenshot({ path: `${prefix}_${v.n}.png` });
  await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>d.style.removeProperty('visibility'))`);
  console.log(v.n, 'done', ((Date.now() - t0) / 1000).toFixed(0), 's');
}
console.log('wet', JSON.stringify(await p.evaluate('window.__wetLog')));
console.log(logs.slice(0, 40).join('\n'));
await b.close();
