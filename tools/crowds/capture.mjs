// Crowd capture (switch heroCrowd): fixed cameras like tools/audit/capture.mjs, plus the crowd's numbers per view.
//   node tools/crowds/capture.mjs <out prefix> <views.json> [only,comma]
// View fields (beyond tools/audit/capture.mjs): "clock": "HH:MM", "day": "weekday|saturday|sunday" (re-plans the
// crowd before the shot), "settle": seconds to let people walk before the shot (default 12).
// Env: GFX=low|medium|high (default high), ZB_SOFTWARE_GL=1 with no GPU, ZB_QUERY extra query (e.g. heroCrowd=1),
// ZB_W / ZB_H frame size.
// Writes <prefix>_<view>.png and <prefix>.json: per view, the crowd stats, people in frame (full bodies and far
// crowd, inside the view and not behind the camera; occlusion by buildings is NOT tested, so this is an upper
// bound of people a viewer can see) and the frame time measured over ZB_FRAMES frames (default 60).
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import { execSync } from 'child_process';
// resident memory of this browser's renderer and GPU processes (MB); with SwiftShader the GPU process holds the
// textures and buffers in system memory, so renderer + GPU is the page-plus-GPU figure of docs/perf/BUDGETS.md
const rss = (b) => {
  try {
    const me = b.process()?.pid; const out = {};
    const rows = execSync('ps -eo pid,ppid,rss,command').toString().split('\n').map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean);
    // every process under this browser (a wrapper script may sit between)
    const kids = new Set([me]); let grew = true;
    while (grew) { grew = false; for (const m of rows) if (kids.has(+m[2]) && !kids.has(+m[1])) { kids.add(+m[1]); grew = true; } }
    for (const m of rows) {
      if (!kids.has(+m[1])) continue;
      const k = /--type=renderer/.test(m[4]) ? 'renderer' : /--type=gpu-process/.test(m[4]) ? 'gpu' : null;
      if (k) out[k] = Math.max(out[k] || 0, Math.round(+m[3] / 1024));
    }
    out.total = (out.renderer || 0) + (out.gpu || 0);
    return out;
  } catch { return {}; }
};
const [, , prefix, viewsFile, only] = process.argv;
fs.mkdirSync(prefix.replace(/[^/]*$/, '') || '.', { recursive: true });
const views = JSON.parse(fs.readFileSync(viewsFile, 'utf8')).filter((v) => !only || only.split(',').includes(v.n));
const W = Number(process.env.ZB_W || 1280), H = Number(process.env.ZB_H || 800);
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 900000,
  args: ['--mute-audio', '--no-sandbox', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const p = await b.newPage();
await p.setViewport({ width: W, height: H });
const logs = [];
p.on('pageerror', (e) => logs.push('PAGEERR: ' + e.message.slice(0, 300)));
p.on('console', (m) => { if (m.type() === 'error' || /heroCrowd|shader/i.test(m.text())) logs.push(m.type() + ': ' + m.text().slice(0, 300)); });
await p.goto(url(`skipTitle&gfx=${process.env.GFX || 'high'}${process.env.ZB_QUERY ? '&' + process.env.ZB_QUERY : ''}`), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__zb && !!window.__prog`, { timeout: 240000, polling: 500 });
const t0 = Date.now();
await p.waitForFunction(`(()=>{const m=window.__zb.loadMarks;return m&&m.world&&m.batched&&m.cars&&m.people})()`, { timeout: 600000, polling: 1000 }).catch(() => logs.push('load marks timeout'));
console.log('loaded in', Math.round((Date.now() - t0) / 1000), 's');
await p.evaluate(`window.__skipTitle&&window.__skipTitle(); window.__prog&&window.__prog.learn&&window.__prog.learn('zou','che');`);
const out = [];
for (const v of views) {
  await p.evaluate((n) => { const z = window.__zb; if ((z.timeOfDay === 'night') !== n) z.toggleTimeOfDay(); }, !!v.night);
  if (v.clock || v.day) await p.evaluate((v) => { if (window.__crowd) { const [h, m] = (v.clock || '12:30').split(':').map(Number); window.__crowd.setClock(h + (m || 0) / 60, v.day || 'weekday'); } }, v);
  await p.evaluate((v) => {
    const z = window.__zb; const h = v.h ?? 1.7; const a = ((v.hdg ?? 0) * Math.PI) / 180;
    window.__view = { x: v.x, z: v.z, a, h, pitch: ((v.pitch ?? 0) * Math.PI) / 180 };
    z.playerPos.set(v.px ?? v.x, 0.12, v.pz ?? v.z); z.cameraInitialized = false; z.playerRoot.visible = !!v.player;
    z.updateCamera = () => {
      const V = window.__view; const dx = -Math.sin(V.a), dz = Math.cos(V.a);
      // the player stands behind the camera, out of everyone's way
      z.playerPos.set(v.px ?? V.x - dx * 1.5, 0.12, v.pz ?? V.z - dz * 1.5);
      z.camera.fov = v.fov ?? 60; z.camera.updateProjectionMatrix();
      z.camera.position.set(V.x, V.h, V.z);
      if (v.look) z.camera.lookAt(v.look[0], v.look[1], v.look[2]);
      else z.camera.lookAt(V.x + dx * 10, V.h + Math.tan(V.pitch) * 10, V.z + dz * 10);
      z.skyDome && z.skyDome.mesh.position.copy(z.camera.position);
      z.updateSunShadowFollow && z.updateSunShadowFollow();
    };
  }, v);
  // let bodies bind and people walk, then measure 60 frames
  await new Promise((r) => setTimeout(r, (v.settle ?? 12) * 1000));
  // every agent due a body has one (bodies are made a few per frame; software GL runs a frame every few seconds)
  await p.waitForFunction(`!window.__crowd || window.__crowd.stats().pending === 0`, { timeout: 900000, polling: 2000 }).catch(() => logs.push(v.n + ': bodies still pending'));
  await p.evaluate(() => { const i = window.__zb.renderer.info; i.autoReset = false; i.reset(); });
  const frame = await p.evaluate((N) => new Promise((res) => {
    const ts = []; let last = performance.now();
    const tick = () => { const n = performance.now(); ts.push(n - last); last = n; if (ts.length < N) requestAnimationFrame(tick); else res(ts); };
    requestAnimationFrame(tick);
  }), Number(process.env.ZB_FRAMES || 60));
  const st = await p.evaluate((FR) => {
    const c = window.__crowd; const z = window.__zb; const cam = z.camera;
    const V = new cam.position.constructor();
    const inFrame = (x, y, zz) => { V.set(x, y, zz).project(cam); return V.z < 1 && V.z > -1 && Math.abs(V.x) < 1 && Math.abs(V.y) < 1; };
    // everyone the engine draws as a person (any system), in frame
    let engine = 0;
    for (const q of (z.people || [])) { if (!q.obj.visible || !q.obj.parent) continue; const w = q.obj.getWorldPosition(new cam.position.constructor()); if (inFrame(w.x, w.y + 1.0, w.z)) engine++; }
    let far = 0;
    if (c) for (const a of c.director.all) { if (a.body) continue; const d = Math.hypot(a.x - cam.position.x, a.z - cam.position.z); if (d < (z.peopleHideDist ?? 65) - 1 || d > c.director.budget.farDist) continue; if (inFrame(a.x, 1.0, a.z)) far++; }
    // visible: not hidden behind buildings, stalls or awnings (rays to the head and the chest; people do not
    // block each other here, so this is still a little high where the crowd is thick)
    const T = cam.position.constructor;
    let visible = null;
    if (window.__zbTHREE?.Raycaster) {
      const RC = new window.__zbTHREE.Raycaster();
      const blockers = [];
      z.scene.traverse((o) => {
        if (!o.isMesh || o.isSkinnedMesh || !o.visible || o.name === 'farCrowdPart') return;
        for (let q = o; q; q = q.parent) { if (!q.visible) return; if (q.userData && q.userData.rocketbox) return; }
        const m = o.material; if (m && (m.transparent && m.opacity < 0.6)) return;
        blockers.push(o);
      });
      const seen = (x, y, zz) => {
        for (const h of [1.55, 1.1]) {
          const to = new T(x, y + h, zz); const dir = to.clone().sub(cam.position); const d = dir.length(); dir.normalize();
          RC.set(cam.position, dir); RC.far = d - 0.4; RC.firstHitOnly = true;
          if (!RC.intersectObjects(blockers, false).length) return true;
        }
        return false;
      };
      let vb = 0, vf = 0;
      const faces = [], mix = {};
      for (const q of (z.people || [])) {
        if (!q.obj.visible || !q.obj.parent) continue; const w = q.obj.getWorldPosition(new T());
        if (!(inFrame(w.x, w.y + 1.0, w.z) && seen(w.x, w.y, w.z))) continue;
        vb++;
        let rb = null; q.obj.traverse((o) => { if (!rb && o.userData && o.userData.rocketbox) rb = o.userData.rocketbox; });
        const inf = rb && window.__rbInfo ? window.__rbInfo(rb) : null;
        if (inf) { const d = w.distanceTo(cam.position); if (d < 30) faces.push(inf.head); for (const k of ['e:' + inf.eth, 'a:' + inf.age, 's:' + inf.sex]) mix[k] = (mix[k] || 0) + 1; }
      }
      const fc = {}; for (const f of faces) fc[f] = (fc[f] || 0) + 1;
      const repeats = Object.entries(fc).filter(([, n]) => n > 1).map(([f, n]) => f + ' x' + n);
      if (c) for (const a of c.director.all) { if (a.body && a.fade > 0.5) continue; const d = Math.hypot(a.x - cam.position.x, a.z - cam.position.z); if (d < 30 || d > c.director.budget.farDist) continue; if (inFrame(a.x, 1.0, a.z) && seen(a.x, 0.12, a.z)) vf++; }
      visible = { bodies: vb, far: vf, blockers: blockers.length, facesWithin30: faces.length, faceRepeats: repeats, mix };
    }
    const info = z.renderer ? z.renderer.info : null;
    const nFr = Math.max(1, info ? info.render.frame : 1);
    return { crowd: c ? c.stats() : null, inFrame: { bodies: engine, far }, visible, calls: info ? Math.round(info.render.calls / FR) : null, tris: info ? Math.round(info.render.triangles / FR) : null, renderPasses: info ? +(nFr / FR).toFixed(1) : null,
      mem: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null };
  }, Number(process.env.ZB_FRAMES || 60));
  st.rssMB = rss(b);
  st.three = await p.evaluate(() => { const i = window.__zb.renderer.info; return { geometries: i.memory.geometries, textures: i.memory.textures, programs: (i.programs || []).length }; });
  const sorted = [...frame].sort((a, b) => a - b);
  st.frameMs = { mean: +(frame.reduce((a, b) => a + b, 0) / frame.length).toFixed(1), p95: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1) };
  // HUD off: everything but the game canvas and the elements holding it (the minimap is a canvas too)
  if (!v.hud) await p.evaluate(`(()=>{const c=window.__zb.renderer.domElement;document.querySelectorAll('body *').forEach(d=>{if(d!==c&&!d.contains(c))d.style.setProperty('visibility','hidden')});c.style.setProperty('visibility','visible')})()`);
  await p.screenshot({ path: `${prefix}_${v.n}.png` });
  // a strip: more shots from the same camera, `dt` seconds of game time apart (the hand-off band, behaviours),
  // each with the people in the hand-off band and their fades
  if (v.strip) {
    st.strip = [];
    for (let k = 1; k <= v.strip.n; k++) {
      // software GL draws a frame every few seconds: step the crowd itself by dt of game time, then let two frames draw
      await p.evaluate((dt) => { const z = window.__zb; for (let t = 0; t < dt; t += 0.1) window.__crowd.update(0.1, z.camera, { nearDist: z.peopleHideDist }); }, v.strip.dt);
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await p.screenshot({ path: `${prefix}_${v.n}_s${k}.png` });
      st.strip.push(await p.evaluate(() => { const c = window.__crowd; const cam = window.__zb.camera.position; const near = window.__zb.peopleHideDist ?? 65;
        return c.director.all.filter((a) => { const d = Math.hypot(a.x - cam.x, a.z - cam.z); return d > near - 8 && d < near + 2; }).map((a) => ({ d: +Math.hypot(a.x - cam.x, a.z - cam.z).toFixed(1), body: !!a.body, fade: +a.fade.toFixed(2) })); }));
    }
  }
  await p.evaluate(`document.querySelectorAll('body *').forEach(d=>d.style.removeProperty('visibility'))`);
  console.log('shot', v.n, JSON.stringify({ inFrame: st.inFrame, visible: st.visible, rss: st.rssMB, calls: st.calls, frameMs: st.frameMs, bound: st.crowd?.bound, agents: st.crowd?.agents, far: st.crowd?.far }));
  if (process.env.ZB_DUMP) st.dump = await p.evaluate((v) => { const c = window.__crowd; if (!c) return null; const near = (o) => Math.hypot(o.x - v.x, o.z - v.z) < 120; const L = c.director.layout(); return { agents: c.director.dump().filter(near), lanes: L.lanes.filter((l) => l.pts.some((q) => Math.hypot(q[0] - v.x, q[1] - v.z) < 120)), fixed: L.fixed.filter(near) }; }, v);
  out.push({ view: v, ...st });
  fs.writeFileSync(`${prefix}.json`, JSON.stringify({ views: out, logs }, null, 1));
}
fs.writeFileSync(`${prefix}.json`, JSON.stringify({ views: out, logs }, null, 1));
console.log(logs.slice(0, 30).join('\n'));
await b.close();
