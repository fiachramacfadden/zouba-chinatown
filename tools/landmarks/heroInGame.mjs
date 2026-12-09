// In-game check of the hero temple: walks the camera out along the temple's axis and records, per
// distance, which level of detail is shown, draw calls and triangles for the frame, and a screenshot;
// then measures the frames while the camera comes into view of the temple for the first time (stalls).
//   tools/gates/serve.sh start      (built server, no keys)
//   node tools/landmarks/heroInGame.mjs [out dir] [dists=30,50,60,80,120,200,350] [--night] [--gfx medium]
// Output: <out>/ingame-<gfx>-d<N>.png and ingame-<gfx>.json. Headless and muted; SwiftShader without a GPU
// (ZB_SOFTWARE_GL=1): frame times there are a CPU figure, not a GPU one.
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { CHROME, ANGLE, url, outDir } from '../lib/env.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && args[i - 1] !== '--night'));
const out = pos[0] ? path.resolve(pos[0]) : outDir('heroInGame');
fs.mkdirSync(out, { recursive: true });
const dists = (pos[1] || '30,50,60,80,120,200,350').split(',').map(Number);
const gfx = opt('gfx', 'medium');
const night = args.includes('--night');
const side = Number(opt('side', '0')); // metres to the left of the axis (the P1 camera stands left)
const fov = Number(opt('fov', '60'));
const W = Number(opt('w', '1280')), H = Number(opt('h', '800'));

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--no-sandbox', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const p = await b.newPage();
await p.setViewport({ width: W, height: H });
const logs = [];
p.on('pageerror', (e) => logs.push('PAGEERR: ' + e.message.slice(0, 300)));
p.on('console', (m) => { if (m.type() === 'error') logs.push('error: ' + m.text().slice(0, 300)); });
await p.goto(url(`skipTitle&gfx=${gfx}&tier=${gfx}&heroTemple=1`), { waitUntil: 'domcontentloaded' });
await p.waitForFunction('!!window.__zb && !!window.__heroTemple', { timeout: 240000, polling: 500 });
await p.evaluate(`window.__skipTitle&&window.__skipTitle(); window.__prog&&window.__prog.learn&&window.__prog.learn('zou','che');`);
// the world is complete once the engine's static batching has run
await p.waitForFunction('!!window.__zb.staticBatchInfo', { timeout: 1800000, polling: 2000 }).catch(() => logs.push('world not complete (no static batching info)'));
await p.evaluate((n) => { const z = window.__zb; if ((z.timeOfDay === 'night') !== n) z.toggleTimeOfDay(); }, night);
// per-frame counters and frame times
await p.evaluate(() => {
  const r = window.__zb.renderer;
  r.info.autoReset = false;
  window.__dc = []; window.__ft = [];
  let last = performance.now();
  const tick = () => { const t = performance.now(); window.__ft.push(t - last); last = t; window.__dc.push([r.info.render.calls, r.info.render.triangles]); if (window.__dc.length > 400) { window.__dc.shift(); } r.info.reset(); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
const camAt = (d, h = 1.7, look = 14) => p.evaluate((d, h, look, side, fov) => {
  const T = window.__heroTemple, z = window.__zb;
  const fx = Math.sin(T.yaw), fz = Math.cos(T.yaw); // the temple's front direction
  const lx = fz, lz = -fx; // to the temple's left (as seen from the street: the camera's right) — sign checked by the shot
  const zFront = T.D / 2 + 0.5;
  const cx = T.x + fx * (zFront + d) + lx * side, cz = T.z + fz * (zFront + d) + lz * side;
  const tx = T.x + fx * zFront, tz = T.z + fz * zFront;
  window.__view = { cx, cz, tx, tz, h, look, fov };
  z.playerPos.set(cx, 0.12, cz); z.cameraInitialized = false; z.playerRoot.visible = false;
  z.updateCamera = () => {
    const V = window.__view;
    z.playerPos.set(V.cx, 0.12, V.cz);
    z.camera.fov = V.fov; z.camera.updateProjectionMatrix();
    z.camera.position.set(V.cx, V.h, V.cz);
    z.camera.lookAt(V.tx, V.look, V.tz);
    z.skyDome && z.skyDome.mesh.position.copy(z.camera.position);
    z.updateSunShadowFollow && z.updateSunShadowFollow();
  };
}, d, h, look, side, fov);
const lodState = () => p.evaluate(() => {
  const L = window.__heroTemple.lod;
  return { shown: L.shown, phase: L.phase, dist: Math.round(L.dist(window.__zb.camera)), log: L.log };
});

const res = { gfx, night, views: [], approach: null, logs };
// 1) the first view of the temple: start far away facing it, then cut in to 40 m and record frame times
await camAt(400);
await new Promise((r) => setTimeout(r, 5000));
await p.evaluate(() => { window.__ft.length = 0; });
await camAt(40);
const t0 = Date.now();
await p.waitForFunction(() => window.__heroTemple.lod.phase === 'ready' && window.__heroTemple.lod.shown === 0, { timeout: 300000, polling: 250 }).catch(() => {});
await new Promise((r) => setTimeout(r, 1500));
res.approach = await p.evaluate(() => { const f = window.__ft.slice(1); const s = [...f].sort((a, b) => a - b); return { frames: f.length, maxMs: Math.round(Math.max(...f)), p95Ms: Math.round(s[Math.floor(s.length * 0.95)]), medianMs: Math.round(s[Math.floor(s.length / 2)]), over50: f.filter((x) => x > 50).length, heroStats: (() => { const h = window.__heroTemple.lod.heroStats; return h ? { tris: h.mergedTris + h.instancedTris, geometryMB: h.geometryMB } : null; })(), log: window.__heroTemple.lod.log }; });
res.approach.wallS = (Date.now() - t0) / 1000;
console.log('approach', JSON.stringify(res.approach));
// 2) distances
for (const d of dists) {
  await camAt(d, 1.7, d > 150 ? 12 : 14);
  await new Promise((r) => setTimeout(r, 4000));
  const st = await p.evaluate(() => { const d = window.__dc.slice(-30); const m = (k) => Math.round(d.reduce((a, x) => a + x[k], 0) / d.length); return { calls: m(0), tris: m(1) }; });
  const lod = await lodState();
  // the temple's own share, counted from the scene: every mesh drawn (all ancestors visible, in the camera's
  // frustum) in the colour pass, and every caster in the sun's shadow camera's frustum in the shadow pass
  const own = await p.evaluate(() => {
    const z = window.__zb;
    let g = null; z.scene.traverse((o) => { if (o.name === 'buddhaToothHero') g = o; });
    // frustum planes from a camera (Gribb-Hartmann), sphere test
    const planes = (c) => {
      c.updateMatrixWorld();
      const m = c.projectionMatrix.clone().multiply(c.matrixWorldInverse).elements;
      const r = (i) => [m[i], m[i + 4], m[i + 8], m[i + 12]];
      const R0 = r(0), R1 = r(1), R2 = r(2), R3 = r(3);
      return [0, 1, 2].flatMap((k) => { const Rk = [R0, R1, R2][k]; return [R3.map((v, i) => v + Rk[i]), R3.map((v, i) => v - Rk[i])]; }).map((p) => { const l = Math.hypot(p[0], p[1], p[2]); return p.map((v) => v / l); });
    };
    const inside = (P, o) => {
      const bs = o.isInstancedMesh ? (o.boundingSphere || (o.computeBoundingSphere(), o.boundingSphere)) : (o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere));
      const c = bs.center.clone().applyMatrix4(o.matrixWorld); const e = o.matrixWorld.elements;
      const rad = bs.radius * Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
      return P.every((p) => p[0] * c.x + p[1] * c.y + p[2] * c.z + p[3] > -rad);
    };
    const PC = planes(z.camera), PS = planes(z.sunLight.shadow.camera);
    let calls = 0, tris = 0, scalls = 0, stris = 0;
    const full = (o) => (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
    const walk = (o) => {
      if (!o.visible) return;
      if (o.isMesh) {
        const shown = o.geometry.drawRange.count > 0 && !o.userData.shadowOnly;
        if (shown && (!o.frustumCulled || inside(PC, o))) { calls++; tris += full(o); }
        if (o.castShadow && (!o.frustumCulled || inside(PS, o))) { scalls++; stris += full(o); }
      }
      for (const c of o.children) walk(c);
    };
    walk(g);
    return { templeCalls: calls, templeTris: Math.round(tris), templeShadowCalls: scalls, templeShadowTris: Math.round(stris) };
  });
  Object.assign(st, own);
  await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>{d.querySelector('canvas')||d.style.setProperty('visibility','hidden')})`);
  const file = path.join(out, `ingame-${gfx}${night ? '-night' : ''}-d${d}.png`);
  await p.screenshot({ path: file });
  await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>d.style.removeProperty('visibility'))`);
  res.views.push({ d, ...st, lod, file: path.basename(file) });
  console.log(d, JSON.stringify(st), JSON.stringify(lod));
}
// 3) the reference cameras (building frame, tools/workshop/objects/heroTemple.json shots), day and night
const shots = JSON.parse(fs.readFileSync(new URL('../workshop/objects/heroTemple.json', import.meta.url), 'utf8')).shots;
for (const [name, night2] of (opt('refs', 'p2025:day,p2024night:night')).split(',').map((x) => x.split(':'))) {
  const sh = shots[name];
  if (!sh) continue;
  await p.evaluate((n) => { const z = window.__zb; if ((z.timeOfDay === 'night') !== n) z.toggleTimeOfDay(); }, night2 === 'night');
  await p.evaluate((sh) => {
    const T = window.__heroTemple, z = window.__zb, c = Math.cos(T.yaw), s = Math.sin(T.yaw);
    // the shots are in the workshop's building frame (W 30, D 40); in the game the plot is deeper, which moves
    // the front by (D - 40) / 2
    const dz = (T.D - 40) / 2;
    const w = ([x, y, zz]) => [T.x + x * c + (zz + dz) * s, y, T.z - x * s + (zz + dz) * c];
    const P = w(sh.pos), Q = w(sh.target);
    window.__view = { P, Q, fov: sh.fov };
    z.playerPos.set(P[0], 0.12, P[2]); z.cameraInitialized = false; z.playerRoot.visible = false;
    z.updateCamera = () => {
      const V = window.__view;
      z.playerPos.set(V.P[0], 0.12, V.P[2]);
      z.camera.fov = V.fov; z.camera.updateProjectionMatrix();
      z.camera.position.set(V.P[0], V.P[1], V.P[2]);
      z.camera.lookAt(V.Q[0], V.Q[1], V.Q[2]);
      z.skyDome && z.skyDome.mesh.position.copy(z.camera.position);
      z.updateSunShadowFollow && z.updateSunShadowFollow();
    };
  }, sh);
  await new Promise((r) => setTimeout(r, 9000));
  const st = await p.evaluate(() => { const d = window.__dc.slice(-30); const m = (k) => Math.round(d.reduce((a, x) => a + x[k], 0) / d.length); return { calls: m(0), tris: m(1) }; });
  await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>{d.querySelector('canvas')||d.style.setProperty('visibility','hidden')})`);
  const file = path.join(out, `ingame-${gfx}-${name}-${night2}.png`);
  await p.screenshot({ path: file });
  await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>d.style.removeProperty('visibility'))`);
  res.views.push({ ref: name, night: night2 === 'night', ...st, lod: await lodState(), file: path.basename(file) });
  console.log(name, night2, JSON.stringify(st));
}
res.memory = await p.evaluate(() => { const i = window.__zb.renderer.info.memory; const pm = performance.memory; return { geometries: i.geometries, textures: i.textures, jsHeapMB: pm ? Math.round(pm.usedJSHeapSize / 1048576) : null }; });
fs.writeFileSync(path.join(out, `ingame-${gfx}${night ? '-night' : ''}.json`), JSON.stringify(res, null, 1));
console.log(logs.slice(0, 20).join('\n'));
await b.close();
