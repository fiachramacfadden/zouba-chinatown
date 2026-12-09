// Traffic shots: tools/audit/capture.mjs (same views, same camera code) plus, per view, the hero-traffic
// numbers at the moment of the shot: vehicles in the frame (by kind, within 150 m), moving / stopped and
// why, lamps lit, sim and draw ms. Written to <out prefix>_counts.json for the sheet.
//   node tools/traffic/shots.mjs <out prefix> <views.json> [only,comma]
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
await p.evaluate(`window.__skipTitle&&window.__skipTitle(); window.__prog&&window.__prog.learn&&window.__prog.learn('zou','che');`);
console.log('rooms', JSON.stringify(await p.evaluate(() => window.__interiors ? window.__interiors.debug().map((r) => [r.id, r.layout]) : null)));
const counts = {};
for (const v0 of views) {
  let v = v0;
  // "pre": page JS returning an object merged into the view (positions found at run time)
  if (v.pre) { const o = await p.evaluate(v.pre).catch((e) => { logs.push(v.n + ' pre: ' + e.message.slice(0, 200)); return null; }); if (o) v = { ...v, ...o }; }
  // "room": [id, s0, t0, s1, t1] stands at fraction (s0,t0) of a walk-in room's width/depth, looking at (s1,t1)
  if (v.room) { const o = await p.evaluate((R) => { const I = window.__interiors; const r = I.rooms.find((q) => q.def.id === R[0]); if (!r) return null; const L = r.entry.layout; const a = I.roomWorld(R[0], L.width * R[1], L.depth * R[2]); const b = I.roomWorld(R[0], L.width * R[3], L.depth * R[4]); return { x: a.x, z: a.z, look: [b.x, R[5] ?? 1.3, b.z] }; }, v.room); if (o) v = { ...v, ...o }; else logs.push(v.n + ': no room ' + v.room[0]); }
  await p.evaluate((n) => { const z = window.__zb; if ((z.timeOfDay === 'night') !== n) z.toggleTimeOfDay(); }, !!v.night);
  await p.evaluate((w) => { if (window.__nightP) window.__nightP.z = w; }, v.wet ?? 0);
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
  if (!v.hud) await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>{d.querySelector('canvas')||d.style.setProperty('visibility','hidden')})`);
  await p.screenshot({ path: `${prefix}_${v.n}.png` });
  counts[v.n] = await p.evaluate(() => {
    const h = window.__heroTraffic, z = window.__zb;
    const cam = z.camera;
    cam.updateMatrixWorld();
    const out = { inFrame: 0, byKind: {}, moving: 0, stopped: 0, why: {}, braking: 0, indicating: 0, hazards: 0, near30: 0 };
    if (!h) return { off: true };
    const V = new cam.position.constructor();
    for (const v of h.sim.vehicles) {
      const d = Math.hypot(v.x - cam.position.x, v.z - cam.position.z);
      if (d > 150) continue;
      V.set(v.x, 0.8, v.z).project(cam);
      if (V.z > 1 || Math.abs(V.x) > 1.05 || Math.abs(V.y) > 1.05) continue;
      out.inFrame++;
      out.byKind[v.kind] = (out.byKind[v.kind] || 0) + 1;
      if (v.mode === 'drive' && v.v > 0.5) out.moving++; else { out.stopped++; out.why[v.mode === 'drive' ? v.why : v.mode] = (out.why[v.mode === 'drive' ? v.why : v.mode] || 0) + 1; }
      if (v.brake) out.braking++;
      if ((v.indL || v.indR) && !v.hazard) out.indicating++;
      if (v.hazard) out.hazards++;
      if (d < 30) out.near30++;
    }
    // the parked dressing (untaken) in frame (by projection, like the counts above: hidden ones count too)
    const P = window.__zbParked;
    out.parkedDressing = 0;
    out.byState = { moving: 0, queued: 0, kerb: 0, parkedSim: 0 };
    for (const v of h.sim.vehicles) {
      const d = Math.hypot(v.x - cam.position.x, v.z - cam.position.z);
      if (d > 150) continue;
      V.set(v.x, 0.8, v.z).project(cam);
      if (V.z > 1 || Math.abs(V.x) > 1.05 || Math.abs(V.y) > 1.05) continue;
      out.byState[v.mode === 'parked' ? (v.loading ? 'kerb' : 'parkedSim') : v.held || v.hazard ? 'kerb' : v.v > 0.5 ? 'moving' : 'queued']++;
    }
    if (P) for (const e of P.all()) {
      if (e.taken) continue;
      if (Math.hypot(e.spot.x - cam.position.x, e.spot.z - cam.position.z) > 150) continue;
      V.set(e.spot.x, 0.8, e.spot.z).project(cam);
      if (V.z > 1 || Math.abs(V.x) > 1.05 || Math.abs(V.y) > 1.05) continue;
      out.parkedDressing++;
    }
    const i = h.info;
    return { ...out, district: i.vehicles, hour: i.hour, simMs: +i.simMs.toFixed(2), drawMs: +i.drawMs.toFixed(2), drawnNear: i.drawnNear, drawnFar: i.drawnFar, lamps: i.lamps, stats: h.sim.stats };
  });
  console.log('counts', v.n, JSON.stringify(counts[v.n]));
  await p.evaluate(`[...document.querySelectorAll('div')].forEach(d=>d.style.removeProperty('visibility'))`);
  console.log('shot', v.n);
}
fs.writeFileSync(`${prefix}_counts.json`, JSON.stringify(counts, null, 1));
console.log(logs.slice(0, 30).join('\n'));
await b.close();
