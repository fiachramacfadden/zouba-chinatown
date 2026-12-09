// Photographs a run of shopfronts in the real game and measures the district's signs.
//   node tools/signs/row.mjs <out prefix> [views.json]     (server: tools/gates/serve.sh; ZB_URL, GFX)
// Writes <prefix>_<view>.png for each view and <prefix>_stats.json: sign meshes found in the scene
// (triangles, textures and their bytes), and, on a build with the new sign layer, its own counts
// and the triangles of every sign at each level of detail.
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const [, , prefix, viewsFile = path.join(here, 'row.views.json')] = process.argv;
const views = JSON.parse(fs.readFileSync(viewsFile, 'utf8'));
const W = Number(process.env.ROW_W || 1600), H = Number(process.env.ROW_H || 900);
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 1200000, args: ['--mute-audio', '--no-sandbox', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const p = await b.newPage();
await p.setViewport({ width: W, height: H });
const logs = [];
p.on('error', (e) => console.log('PAGE CRASH', String(e).slice(0, 300)));
p.on('pageerror', (e) => logs.push('PAGEERR: ' + e.message.slice(0, 300)));
p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /\[signs\]|\[shader\]/.test(t)) logs.push(m.type() + ': ' + t.slice(0, 300)); });
await p.goto(url(`skipTitle&gfx=${process.env.GFX || 'high'}`), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__zb && !!window.__prog`, { timeout: 600000, polling: 1000 });
await p.waitForFunction(`!!window.__zb.scene.getObjectByName('shophouses')`, { timeout: 900000, polling: 2000 });
await new Promise((r) => setTimeout(r, Number(process.env.ROW_SETTLE || 20000)));
await p.evaluate(`window.__skipTitle&&window.__skipTitle(); window.__prog&&window.__prog.learn&&window.__prog.learn('zou','che');`);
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
  // new build: paint the far atlas and the near signs for this camera now rather than over the next frames
  await new Promise((r) => setTimeout(r, 3000));
  await p.evaluate((v) => window.__signLayer && window.__signLayer.flush(v.x, v.z), v);
  await new Promise((r) => setTimeout(r, v.wait ?? 15000));
  await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>{d.querySelector('canvas')||d.style.setProperty('visibility','hidden')})`);
  await p.screenshot({ path: `${prefix}_${v.n}.png` });
  await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>d.style.removeProperty('visibility'))`);
  console.log(v.n, 'ok');
}
const stats = await p.evaluate(() => {
  const z = window.__zb, out = { meshes: {}, layer: null };
  const texOf = new Map();
  z.scene.traverse((o) => {
    if (!o.isMesh || !/^(signs|sign-near|signs-far)/.test(o.name)) return;
    const g = o.geometry, tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
    const e = (out.meshes[o.name] ??= { meshes: 0, tris: 0, textures: [] });
    e.meshes++; e.tris += tris;
    for (const v of Object.values(o.material)) if (v && v.isTexture && v.image) {
      const k = `${v.image.width}x${v.image.height}`;
      if (!texOf.has(v.uuid)) { texOf.set(v.uuid, 1); e.textures.push({ size: k, bytes: Math.round(v.image.width * v.image.height * 4 * (v.generateMipmaps ? 1.33 : 1)) }); }
    }
  });
  const L = window.__signLayer;
  if (L) { for (const q of [2, 1, 0]) L.measure(q); out.layer = JSON.parse(JSON.stringify(L.stats)); }
  return out;
});
fs.writeFileSync(`${prefix}_stats.json`, JSON.stringify(stats, null, 1));
console.log(JSON.stringify(stats).slice(0, 1500));
console.log(logs.slice(0, 30).join('\n'));
await b.close();
