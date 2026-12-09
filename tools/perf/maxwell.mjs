// Maxwell Food Centre: draw calls inside the hall (with a breakdown by owner) and the cost of walking in.
//   ZB_URL=... TIER=medium OUT=f.json node tools/perf/maxwell.mjs
// Headless Chrome, muted. The camera is placed by script (as tools/shots/views.mjs does): first 160 m
// from the hall (nothing of the close-up dressing built), then stepped in to the hall's west door and
// down the aisle in 2 m steps, one rendered frame per step, so every build, compile and capture the
// engine does on the way in falls inside one of the recorded frames.
// Reports: per-step main-thread frame time (rAF to rAF), the long frames and what fired in them
// (window.__mxPerf: dressing build, program compile on scene add, probe capture), program count
// before and after, and at four hall cameras the draw calls and triangles of one frame, split by
// the top-level object that issued them. On SwiftShader the frame times are CPU rasterisation and only
// the JS-side numbers (build, compile calls, programs) and the draw-call counts carry over to a GPU.
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import fs from 'fs';
import puppeteer from 'puppeteer-core';
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const TIER = process.env.TIER || 'medium', OUT = process.env.OUT;
const VW = Number(process.env.VW || 1280), VH = Number(process.env.VH || 720);
const T0 = Date.now();
const lap = (m) => console.error(`[${((Date.now() - T0) / 1000).toFixed(0)}s] ${m}`);
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', ...ANGLE, ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), '--enable-gpu', '--ignore-gpu-blocklist', `--window-size=${VW},${VH}`, '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const p = await b.newPage();
await p.setViewport({ width: VW, height: VH, deviceScaleFactor: 1 });
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message.slice(0, 200)));
p.on('console', (m) => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|favicon|net::ERR/.test(t)) errs.push(m.type() + ' ' + t.slice(0, 200)); });
const ev = (js, ...a) => p.evaluate(js, ...a);
const waitFor = async (js, ms = 120000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(js).catch(() => false)) return true; await W(300); } return false; };
await p.goto(url(`skipTitle&tier=${TIER}&gfx=${TIER}${process.env.Q || ''}`), { waitUntil: 'domcontentloaded' });
await waitFor(`!!window.__zb && !!window.__prog`);
await ev(`window.__skipTitle && window.__skipTitle()`);
await waitFor(`!!document.getElementById('opening-card')`, 20000);
await p.keyboard.press('Enter');
await waitFor(`!!window.__zb.gpuReady && window.__zb.isReady()`, 240000);
lap('ready');
await W(Number(process.env.SETTLE || 20000));

// hall frame: world = centre + rotY(local); hall-local y is world y
const hall = await ev(`(() => ({ cx: -24.5, cz: -69.4, ry: 0.721 }))()`);
const toWorld = ([x, y, z]) => { const c = Math.cos(hall.ry), s = Math.sin(hall.ry); return [hall.cx + x * c + z * s, y, hall.cz - x * s + z * c]; };

await ev(() => {
  const z = window.__zb; const r = z.renderer;
  z.playerRoot.visible = false;
  window.__cam = { p: [0, 1.7, 0], t: [0, 1.7, -1], fov: 62 };
  z.updateCamera = () => {
    const C = window.__cam;
    z.playerPos.set(C.p[0], 0.12, C.p[2]);
    z.camera.fov = C.fov; z.camera.updateProjectionMatrix();
    z.camera.position.set(...C.p); z.camera.lookAt(...C.t);
    z.skyDome && z.skyDome.mesh.position.copy(z.camera.position);
    z.updateSunShadowFollow && z.updateSunShadowFollow();
  };
  // per-frame main-thread time and draw calls
  r.info.autoReset = false;
  window.__fr = []; let last = performance.now();
  const tick = () => { if (window.__split) { window.__splitLast = window.__split; window.__split = {}; } const n = performance.now(); window.__fr.push({ ms: n - last, calls: r.info.render.calls, tris: r.info.render.triangles, progs: r.info.programs.length }); last = n; r.info.reset(); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  // draw calls by owner: the top-level child of the scene that holds the object (named), or the material name
  // top-level owner, and for the hall the next level down too
  const owner = (o) => {
    const chain = []; let a = o; while (a && a !== z.scene) { chain.push(a); a = a.parent; }
    chain.reverse();
    const nm = (x) => x.name || x.type;
    const top = chain[0] ? nm(chain[0]) : '?';
    if (/maxwell/i.test(top) && chain[1]) return top + '/' + nm(chain[1]) + (chain[2] && /Lod/.test(nm(chain[1])) ? '/' + nm(chain[2]).replace(/:\d+/, '') : '');
    return top;
  };
  const orig = r.renderBufferDirect.bind(r);
  window.__split = null;
  r.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    const S = window.__split;
    if (S) {
      const pass = material && (material.isMeshDepthMaterial || material.isMeshDistanceMaterial) ? 'shadow' : scene !== z.scene ? 'other' : 'main';
      const k = pass + ' ' + (scene !== z.scene ? (scene && (scene.name || scene.type)) : owner(object));
      S[k] = (S[k] || 0) + 1;
      S['=' + pass] = (S['=' + pass] || 0) + 1;
    }
    return orig(camera, scene, geometry, material, object, group);
  };
});
const setCam = (pos, tgt, fov = 62) => ev((a) => { window.__cam = a; }, { p: toWorld(pos), t: toWorld(tgt), fov });
const frames = async (n) => { const k0 = await ev(`window.__fr.length`); await waitFor(`window.__fr.length >= ${k0 + n}`, 600000); return ev(`window.__fr.slice(${k0}, ${k0 + n})`); };

// 1. far away (beyond FREE_RANGE): nothing of the dressing exists
await setCam([-160, 1.7, 0], [-200, 1.7, 0]);
await frames(30);
const progs0 = await ev(`window.__zb.renderer.info.programs.length`);
// 2. walk in: from 100 m west of the hall (hall-local -x) to the door at x -20, then down the aisle
const path = [];
if (!process.env.SKIPWALK) {
for (let x = -100; x <= -20; x += Number(process.env.STEP || 2)) path.push([[x, 1.7, 0.5], [x + 10, 1.7, 0.5]]);
for (let z = 0; z <= 25; z += 1) path.push([[-7.5, 1.7, z], [-7.5, 1.8, z - 10]]);
} else path.push([[-20, 1.7, 0.5], [0, 1.7, 0.5]]);
const steps = [];
for (const [pos, tgt] of path) {
  await setCam(pos, tgt);
  const before = await ev(`JSON.stringify(window.__mxPerf || {})`);
  const f = await frames(2);
  const after = await ev(`JSON.stringify(window.__mxPerf || {})`);
  lap(`step ${pos[0]},${pos[2]} ${Math.round(Math.max(...f.map((q) => q.ms)))} ms`);
  steps.push({ x: pos[0], z: pos[2], ms: Math.round(Math.max(...f.map((q) => q.ms))), calls: f[1].calls, progs: f[1].progs, fired: before !== after ? JSON.parse(after) : null });
}
await frames(60); // probe capture and anything delayed
const perf = await ev(`window.__mxPerf || {}`);
const progs1 = await ev(`window.__zb.renderer.info.programs.length`);

// 3. draw calls at the hall cameras (workshop sheet 12c cameras, hall-local)
// (the hall's floor is at y 0.88: 2.48 is a 1.6 m eye)
const cams = {
  aisle: [[7.5, 2.48, 25.5], [7.5, 2.78, 5]], // 2024-05-14 (05), set3 hawker_maxwell_02
  left: [[5.6, 2.48, 24.5], [9.6, 2.68, 12]], // toward the outer row: stock outside the stalls, 2024 (08)
  aisleW: [[-7.5, 2.48, 25.5], [-7.5, 2.78, 5]],
  cross: [[7.2, 2.48, -1.2], [1.5, 2.0, 1.6]],
  door: [[-21, 2.48, 0.5], [0, 2.68, 0.5]],
};
const hud = (on) => ev(on ? `[...document.querySelectorAll('div')].forEach(d=>d.style.removeProperty('visibility'))` : `[...document.querySelectorAll('div')].forEach(d=>{d.querySelector('canvas')||d.style.setProperty('visibility','hidden')})`);
const views = {};
for (const [n, [pos, tgt]] of Object.entries(cams)) {
  await setCam(pos, tgt);
  await frames(20);
  await ev(`window.__split = {}; window.__splitLast = null`);
  await frames(2);
  const split = await ev(`(() => { const s = window.__splitLast; window.__split = null; return Object.entries(s).sort((a, b) => b[1] - a[1]); })()`);
  await ev(`window.__split = {}; window.__splitLast = null`);
  await frames(2);
  const split2 = await ev(`(() => { const s = window.__splitLast; window.__split = null; return Object.entries(s).sort((a, b) => b[1] - a[1]); })()`);
  const tail = await frames(10);
  lap(`view ${n} ${tail[9].calls} calls`);
  views[n] = { calls: tail[9].calls, tris: tail[9].tris, ms: Math.round(tail.reduce((a, q) => a + q.ms, 0) / tail.length), split: split.slice(0, 18), split2: split2.slice(0, 18) };
  await hud(false);
  await frames(2);
  await p.screenshot({ path: `${process.env.SHOTS || '/tmp'}/mx_${n}.png` }).catch(() => {});
  await hud(true);
}
const long = steps.filter((s) => s.ms > 50 || s.fired);
const res = { tier: TIER, software: !!process.env.ZB_SOFTWARE_GL, programs: { before: progs0, after: progs1 }, mxPerf: perf, views, long, steps };
console.log(JSON.stringify({ ...res, steps: undefined }, null, 1));
if (OUT) fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
if (errs.length) console.log('errors:\n' + errs.slice(0, 20).join('\n'));
await b.close();
