// Atmosphere capture (from tools/audit/capture.mjs): adds "rain" (0..1 falling rain, needs ?atmo=1), and per
// view the draw calls, triangles, frame time and GPU-object counts into <prefix>_stats.json.
// Audit capture: fixed cameras like tools/shots/views.mjs, but waits for the world to finish loading
// (loadMarks world + batched + warm) and takes per-view extras for the hyper-real audit.
//   node tools/audit/capture.mjs <out prefix> <views.json> [only,comma]
// View fields (beyond views.mjs): "wet": 0..1 road wetness, "player": true keeps the player model,
// "js": page JS run before the wait, "look": [x,y,z] aims the camera at a point instead of hdg/pitch.
// Env: GFX=low|medium|high (default high), ZB_SOFTWARE_GL=1 on machines with no GPU, ZB_QUERY extra URL query.
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const [, , prefix, viewsFile, only] = process.argv;
fs.mkdirSync(prefix.replace(/[^/]*$/, '') || '.', { recursive: true });
const views = JSON.parse(fs.readFileSync(viewsFile, 'utf8')).filter((v) => !only || only.split(',').includes(v.n));
const W = Number(process.env.ZB_W || 1280), H = Number(process.env.ZB_H || 800);
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000,
  args: ['--mute-audio', '--no-sandbox', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const p = await b.newPage();
await p.setViewport({ width: W, height: H });
const logs = [];
p.on('pageerror', (e) => logs.push('PAGEERR: ' + e.message.slice(0, 300)));
p.on('console', (m) => { if (m.type() === 'error') logs.push('error: ' + m.text().slice(0, 200)); });
await p.goto(url(`skipTitle&gfx=${process.env.GFX || 'high'}${process.env.ZB_QUERY ? '&' + process.env.ZB_QUERY : ''}`), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__zb && !!window.__prog`, { timeout: 180000, polling: 500 });
const t0 = Date.now();
await p.waitForFunction(`(()=>{const m=window.__zb.loadMarks;return m&&m.world&&m.batched&&m.cars&&m.people})()`, { timeout: 480000, polling: 1000 }).catch(() => logs.push('load marks timeout'));
console.log('loaded in', Math.round((Date.now() - t0) / 1000), 's', JSON.stringify(await p.evaluate(() => window.__zb.loadMarks)));
// On SwiftShader the GPU warm-up (texture uploads spread over frames of 3 to 4 s) never finishes, so the world AO
// and night-light bake that follows it never runs: no night field, no wet parameters, no atmosphere. Bake once here.
console.log('bake', JSON.stringify(await p.evaluate(() => { const had = !!window.__nightP; if (!had) window.__zb.bakeWorldAO(); return { had, now: !!window.__nightP, atmo: !!window.__atmo, hero: window.__heroGround ? window.__heroGround.stats().summary : null }; }).catch((e) => e.message)));
await p.evaluate(`window.__skipTitle&&window.__skipTitle(); window.__prog&&window.__prog.learn&&window.__prog.learn('zou','che');`);
console.log('rooms', JSON.stringify(await p.evaluate(() => window.__interiors ? window.__interiors.debug().map((r) => [r.id, r.layout]) : null)));
const stats = {};
for (const v0 of views) {
  let v = v0;
  // "pre": page JS returning an object merged into the view (positions found at run time)
  if (v.pre) { const o = await p.evaluate(v.pre).catch((e) => { logs.push(v.n + ' pre: ' + e.message.slice(0, 200)); return null; }); if (o) v = { ...v, ...o }; }
  // "room": [id, s0, t0, s1, t1] stands at fraction (s0,t0) of a walk-in room's width/depth, looking at (s1,t1)
  if (v.room) { const o = await p.evaluate((R) => { const I = window.__interiors; const r = I.rooms.find((q) => q.def.id === R[0]); if (!r) return null; const L = r.entry.layout; const a = I.roomWorld(R[0], L.width * R[1], L.depth * R[2]); const b = I.roomWorld(R[0], L.width * R[3], L.depth * R[4]); return { x: a.x, z: a.z, look: [b.x, R[5] ?? 1.3, b.z] }; }, v.room); if (o) v = { ...v, ...o }; else logs.push(v.n + ': no room ' + v.room[0]); }
  await p.evaluate((n) => { const z = window.__zb; if ((z.timeOfDay === 'night') !== n) z.toggleTimeOfDay(); }, !!v.night);
  await p.evaluate((w) => { if (window.__nightP) window.__nightP.z = w; if (window.__atmo) window.__atmo.setWet(w); }, v.wet ?? 0);
  await p.evaluate((r) => { if (window.__atmo) window.__atmo.setRain(r); }, v.rain ?? 0);
  await p.evaluate((v) => {
    const z = window.__zb; const h = v.h ?? 1.7; const a = ((v.hdg ?? 0) * Math.PI) / 180;
    window.__view = { x: v.x, z: v.z, a, h, pitch: ((v.pitch ?? 0) * Math.PI) / 180 };
    z.playerPos.set(v.px ?? v.x, 0.12, v.pz ?? v.z); z.cameraInitialized = false; z.playerRoot.visible = !!v.player;
    z.updateCamera = () => {
      const V = window.__view; const dx = -Math.sin(V.a), dz = Math.cos(V.a);
      z.playerPos.set(v.px ?? V.x, 0.12, v.pz ?? V.z);
      z.camera.fov = v.fov ?? 60; z.camera.updateProjectionMatrix();
      z.camera.position.set(V.x, V.h, V.z);
      if (v.track) { const o = (0, eval)(v.track); if (o) { const q = o.getWorldPosition ? o.getWorldPosition(new o.position.constructor()) : o.position; const f = v.off || [3, 1.6, 3]; const c = o.rotation ? o.rotation.y : 0; const ox = f[0] * Math.cos(c) + f[2] * Math.sin(c), oz = -f[0] * Math.sin(c) + f[2] * Math.cos(c); z.camera.position.set(q.x + ox, q.y + f[1], q.z + oz); z.playerPos.set(q.x + ox * 3, 0.12, q.z + oz * 3); z.camera.lookAt(q.x, q.y + (v.ly ?? 1), q.z); } }
      else if (v.look) z.camera.lookAt(v.look[0], v.look[1], v.look[2]);
      else z.camera.lookAt(V.x + dx * 10, V.h + Math.tan(V.pitch) * 10, V.z + dz * 10);
      z.skyDome && z.skyDome.mesh.position.copy(z.camera.position);
      z.updateSunShadowFollow && z.updateSunShadowFollow();
    };
  }, v);
  if (v.js) await p.evaluate(v.js).catch((e) => logs.push(v.n + ' js: ' + e.message.slice(0, 200)));
  await new Promise((r) => setTimeout(r, v.wait ?? 9000));
  if (!v.hud) await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>{d.querySelector('canvas')||d.style.setProperty('visibility','hidden')});[...document.querySelectorAll('canvas')].forEach(c=>{if(c!==window.__zb.renderer.domElement)c.style.setProperty('visibility','hidden')})`);
  await p.screenshot({ path: `${prefix}_${v.n}.png` });
  await p.evaluate((n) => { window.__statN = n; }, Number(process.env.ZB_STATN || 6));
  stats[v.n] = await p.evaluate(async () => {
    const r = window.__zb.renderer; const inf = r.info; const N = window.__statN || 6;
    inf.autoReset = false; inf.reset();
    // draw calls spent in the hero ground's planar mirror (render target 'heroReflection'), if it is drawn
    if (!r.__planarWrap) { r.__planarWrap = true; const R = r.render.bind(r); r.render = (sc, cam) => { const t = r.getRenderTarget(); const c0 = inf.render.calls; R(sc, cam); if (t && t.texture && t.texture.name === 'heroReflection') window.__planarCalls = (window.__planarCalls || 0) + inf.render.calls - c0; }; }
    window.__planarCalls = 0;
    const t0 = performance.now();
    for (let i = 0; i < N; i++) await new Promise((res) => requestAnimationFrame(res));
    const ms = (performance.now() - t0) / N;
    const o = { calls: Math.round(inf.render.calls / N), tris: Math.round(inf.render.triangles / N), frameMs: Math.round(ms), geometries: inf.memory.geometries, textures: inf.memory.textures,
      heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, planarCalls: Math.round((window.__planarCalls || 0) / N), planar: window.__heroGround && window.__heroGround.planar ? window.__heroGround.planar() : null, atmo: window.__atmo ? window.__atmo.stats() : null };
    inf.autoReset = true; return o;
  }).catch((e) => ({ err: e.message.slice(0, 200) }));
  console.log('stats', v.n, JSON.stringify(stats[v.n]));
  await p.evaluate(`[...document.querySelectorAll('div,canvas')].forEach(d=>d.style.removeProperty('visibility'))`);
  console.log('shot', v.n);
}
fs.writeFileSync(`${prefix}_stats.json`, JSON.stringify(stats, null, 1));
console.log(logs.slice(0, 30).join('\n'));
await b.close();
