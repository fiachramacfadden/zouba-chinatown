// Maxwell stand-ins: fails if the hall's far stand-ins (hawker/stallFar.ts: the simple stall props, the old
// sphere steam puffs) are on screen close to the camera, where the close-up dressing (hawker/maxwellDressing.ts)
// must be. Checked on every frame from the page's first frame (a start at the hall) and then on a walk from
// 70 m outside the hall to its middle and along an aisle.
//   node tools/gates/maxwell_standins.mjs          GPU (Metal on macOS)
//   ZB_SOFTWARE_GL=1 node tools/gates/maxwell_standins.mjs   SwiftShader
// Optional: ZB_TIER=low|medium|high (default medium).
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';

const NEAR = 6; // m: nothing of the far kit may be in view nearer than this (the smallest tier's zone is 7 m)
const SW = Boolean(process.env.ZB_SOFTWARE_GL);
// software GL renders the hall at a frame every second or two: the low tier and a coarser walk there
const tier = process.env.ZB_TIER || (SW ? 'low' : 'medium');
const STEP = SW ? 5 : 1;
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: SW ? 1200000 : 240000, args: ['--mute-audio', '--window-size=1280,800', ...ANGLE] });
let fail = 0;
try {
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 800 });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  // the per-frame check is installed before the game's own code runs, so it sees the first frame
  await p.evaluateOnNewDocument((NEAR) => {
    const st = (window.__standIn = { frames: 0, hallFrames: 0, bad: [], firstHall: -1 });
    const tick = () => {
      requestAnimationFrame(tick);
      const z = window.__zb;
      if (!z || !z.scene || !z.camera || !window.THREE_FRUSTUM_READY) return;
      st.frames++;
      const lod = z.scene.getObjectByName('maxwellStallLod');
      if (!lod) return;
      const T = window.THREE_FRUSTUM_READY;
      const cam = z.camera;
      cam.updateMatrixWorld();
      const fr = T.frustum.setFromProjectionMatrix(T.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      lod.updateWorldMatrix(true, true);
      const hallBox = T.box.setFromObject(lod);
      if (hallBox.isEmpty() || !fr.intersectsBox(hallBox)) return;
      st.hallFrames++;
      if (st.firstHall < 0) st.firstHall = st.frames;
      const c = cam.position;
      const add = (what) => { if (st.bad.length < 40) st.bad.push(`frame ${st.frames}: ${what} (camera ${c.x.toFixed(1)}, ${c.z.toFixed(1)}; dressing ${window.__mxDressing ? 'up' : 'not built'})`); };
      // far stand-in zones in view and near
      for (const g of lod.children) {
        if (!g.visible) continue;
        let vis = true;
        for (let o = g.parent; o; o = o.parent) if (!o.visible) vis = false;
        if (!vis) continue;
        g.traverse((o) => {
          if (!o.isMesh || !o.visible) return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          const bb = T.box2.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
          if (!fr.intersectsBox(bb)) return;
          // per mesh the zone is merged: measure to the nearest of its parts' boxes is too coarse, so sample the
          // vertices near the camera
          const pos = o.geometry.attributes.position;
          if (!pos || !pos.array || !pos.array.length) {
            if (bb.distanceToPoint(c) < NEAR) add(`far zone ${g.name} within ${bb.distanceToPoint(c).toFixed(1)} m (no CPU copy to sample)`);
            return;
          }
          if (bb.distanceToPoint(c) > NEAR) return;
          const v = T.v;
          for (let i = 0; i < pos.count; i += 7) {
            v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
            if (v.distanceTo(c) < NEAR && fr.containsPoint(v)) { add(`far stand-in ${g.name} ${o.name || o.material?.name || ''} at ${v.distanceTo(c).toFixed(1)} m`); return; }
          }
        });
      }
      // the old steam was sphere meshes: any sphere mesh near the hall in view is a stand-in
      const hall = z.scene.getObjectByName('hallSteam');
      if (hall && hall.visible && window.__mxDressing && hall.parent) add('far steam shown with the dressing up');
      let sp = 0;
      lod.parent?.traverse((o) => { if (!sp && o.isMesh && o.visible && o.geometry?.type === 'SphereGeometry' && o.material?.type === 'MeshBasicMaterial' && o.material.transparent && o.position.distanceTo(c) < 40 && fr.containsPoint(o.getWorldPosition(T.v))) sp = 1; });
      if (sp) add('sphere steam puff in view');
    };
    requestAnimationFrame(tick);
  }, NEAR);
  await p.goto(url(`skipTitle&tier=${tier}&gfx=${tier}`), { waitUntil: 'domcontentloaded' });
  await p.waitForFunction('!!window.__zb && !!window.__zb.scene', { timeout: 150000, polling: 100 });
  await p.evaluate(() => {
    // find Box3, Frustum, Matrix4, Vector3 through objects the engine already holds
    const z = window.__zb;
    const V = z.camera.position.constructor;
    const M = z.camera.matrixWorld.constructor;
    // Box3 and Frustum are not reachable through the camera: build small equivalents
    class Box { constructor() { this.min = new V(Infinity, Infinity, Infinity); this.max = new V(-Infinity, -Infinity, -Infinity); }
      isEmpty() { return this.max.x < this.min.x; }
      copy(b) { this.min.copy(b.min); this.max.copy(b.max); return this; }
      setFromObject(o) { this.min.set(Infinity, Infinity, Infinity); this.max.set(-Infinity, -Infinity, -Infinity); const t = new V(); o.traverse((m) => { if (!m.isMesh || !m.geometry) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox; if (!bb || bb.isEmpty()) return; for (let i = 0; i < 8; i++) { t.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(m.matrixWorld); this.min.min(t); this.max.max(t); } }); return this; }
      applyMatrix4(m) { const t = new V(); const a = this.min.clone(), b2 = this.max.clone(); this.min.set(Infinity, Infinity, Infinity); this.max.set(-Infinity, -Infinity, -Infinity); for (let i = 0; i < 8; i++) { t.set(i & 1 ? b2.x : a.x, i & 2 ? b2.y : a.y, i & 4 ? b2.z : a.z).applyMatrix4(m); this.min.min(t); this.max.max(t); } return this; }
      distanceToPoint(p) { const q = p.clone().max(this.min).min(this.max); return q.distanceTo(p); } }
    class Frustum { constructor() { this.planes = Array.from({ length: 6 }, () => ({ n: new V(), c: 0 })); }
      setFromProjectionMatrix(m) { const e = m.elements; const set = (k, x, y, zz, w) => { const pl = this.planes[k]; pl.n.set(x, y, zz); const l = pl.n.length(); pl.n.multiplyScalar(1 / l); pl.c = w / l; };
        set(0, e[3] - e[0], e[7] - e[4], e[11] - e[8], e[15] - e[12]); set(1, e[3] + e[0], e[7] + e[4], e[11] + e[8], e[15] + e[12]);
        set(2, e[3] + e[1], e[7] + e[5], e[11] + e[9], e[15] + e[13]); set(3, e[3] - e[1], e[7] - e[5], e[11] - e[9], e[15] - e[13]);
        set(4, e[3] - e[2], e[7] - e[6], e[11] - e[10], e[15] - e[14]); set(5, e[3] + e[2], e[7] + e[6], e[11] + e[10], e[15] + e[14]); return this; }
      containsPoint(p) { return this.planes.every((pl) => pl.n.dot(p) + pl.c >= 0); }
      intersectsBox(b) { const v = new V(); return this.planes.every((pl) => { v.set(pl.n.x > 0 ? b.max.x : b.min.x, pl.n.y > 0 ? b.max.y : b.min.y, pl.n.z > 0 ? b.max.z : b.min.z); return pl.n.dot(v) + pl.c >= 0; }); } }
    window.THREE_FRUSTUM_READY = { frustum: new Frustum(), m: new M(), box: new Box(), box2: new Box(), v: new V() };
  });
  await p.evaluate(() => window.__skipTitle && window.__skipTitle());
  await p.waitForFunction(`!!document.getElementById('opening-card')`, { timeout: 120000, polling: 250 }).catch(() => {});
  await p.keyboard.press('Enter');
  await p.waitForFunction('!!window.__zb.gpuReady', { timeout: 120000, polling: 250 }).catch(() => {});
  await W(4000);
  const start = await p.evaluate(() => ({ ...window.__standIn, bad: window.__standIn.bad.length, cam: window.__zb.camera.position.toArray().map((x) => +x.toFixed(1)) }));
  console.log('start', JSON.stringify(start));
  // the owner's path: teleport to a stall in the hall (as the ordering does) and look from the first frame there
  const tp = await p.evaluate(async () => {
    if (!window.__prog?.order?.tp) return 'no teleport hook';
    const before = window.__standIn.hallFrames;
    window.__prog.order.tp('tiantian');
    await new Promise((r) => setTimeout(r, 4000));
    return `hall frames after the teleport ${window.__standIn.hallFrames - before}`;
  });
  console.log('teleport:', tp);
  // the walk: from 70 m out along the hall's long axis, into the middle, then down an aisle and back (camera only)
  const walk = await p.evaluate(async (STEP, PAUSE) => {
    const z = window.__zb;
    const cx = -24.5, cz = -69.4, ry = 0.721;
    const L = (lx, lz) => [cx + Math.cos(ry) * lx + Math.sin(ry) * lz, cz - Math.sin(ry) * lx + Math.cos(ry) * lz];
    const pts = [];
    for (let s = 70; s >= 0; s -= STEP) pts.push([0, s, 0, s - 8]);
    for (let s = 0; s <= 30; s += STEP) pts.push([-11, s, -11, s + 8]);
    for (let s = 30; s >= -30; s -= 1.5 * STEP) pts.push([11, s, 11, s - 8]);
    for (const [lx, lz, tx, tz] of pts) {
      const [x, zz] = L(lx, lz);
      const [x2, z2] = L(tx, tz);
      z.debugCam([x, 1.6, zz], [x2, 1.5, z2], 60);
      await new Promise((r) => setTimeout(r, PAUSE));
    }
    z.debugCam(null);
    return pts.length;
  }, STEP, SW ? 2500 : 120);
  await W(500);
  const res = await p.evaluate(() => ({ ...window.__standIn, bad: [...window.__standIn.bad] }));
  // the checker must see stand-ins when they are there: drop the dressing (and keep it from coming back),
  // stand in the hall, and expect failures
  const neg = await p.evaluate(async () => {
    const z = window.__zb;
    const before = window.__standIn.bad.length;
    z.updateMaxwellDressing = () => {};
    z.mxDressing?.dispose?.();
    z.mxDressing = null;
    window.__mxDressing = null;
    const lod = z.scene.getObjectByName('maxwellStallLod');
    lod?.traverse((o) => { if (o.userData.mxZone >= 0) o.visible = true; });
    const cx = -24.5, cz = -69.4, ry = 0.721;
    const L = (lx, lz) => [cx + Math.cos(ry) * lx + Math.sin(ry) * lz, cz - Math.sin(ry) * lx + Math.cos(ry) * lz];
    const [x, zz] = L(11, 0), [x2, z2] = L(11, -8);
    z.debugCam([x, 1.6, zz], [x2, 1.5, z2], 60);
    await new Promise((r) => setTimeout(r, 1500));
    z.debugCam(null);
    return window.__standIn.bad.length - before;
  });
  console.log('negative control (dressing removed):', neg, 'frame(s) flagged');
  if (!neg) { console.log('FAIL the check did not see the far stand-ins with the dressing removed: it is blind'); fail++; }
  console.log('walk points', walk, 'frames', res.frames, 'hall frames', res.hallFrames, 'first hall frame', res.firstHall);
  if (!res.hallFrames) { console.log('FAIL the hall was never in view: the check saw nothing'); fail++; }
  for (const x of res.bad) console.log('  ', x);
  if (res.bad.length) { console.log(`FAIL ${res.bad.length} frame(s) with a stand-in in view`); fail++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3).join(' | ')); fail++; }
} finally {
  await b.close();
}
console.log(fail ? 'FAIL maxwell_standins' : 'ALL PASSED');
process.exit(fail ? 1 : 0);
