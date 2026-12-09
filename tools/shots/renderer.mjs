// Renderer shots and measurements: the same fixed views on either render path, with frame time, draw calls
// and memory per view. Headless, muted. Used for docs/playbook/shots/renderer/.
//
//   RENDERER=webgl|webgpu GFX=low|medium|high AA=traa|spatial node tools/shots/renderer.mjs <outprefix> <views.json> [only]
//
// RENDERER=webgpu adds ?renderer=webgpu and Chrome's --enable-unsafe-webgpu. On a machine without a GPU
// (ZB_SOFTWARE_GL=1) run it under xvfb-run: headless Chrome loses the WebGPU device on SwiftShader. The page reports the path it actually took (window.__zbRenderer): a fallback
// to WebGL is printed, never hidden. Each view: fixed camera, `wait` ms to settle (the temporal AA history
// and eye adaptation converge), then MEASURE_MS of frames: mean fps, median and p95 frame time, draw calls and
// triangles per frame, JS heap, and the browser's GPU and renderer process RSS (on SwiftShader the "GPU"
// memory is in the GPU process's RSS: an upper bound for a real GPU, see docs/tech/RENDERER.md).
// TONES=agx,neutral also saves each view under those tone curves (_<curve>.png).
// A view may set "light": "day" | "dusk" | "night" and "fov" (default: the 26 mm lens, renderPipeline.ts LENS).
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import { execSync } from 'child_process';

const [, , prefix, viewsFile, only] = process.argv;
const RENDERER = process.env.RENDERER || 'webgl';
const GFX = process.env.GFX || 'medium';
const AA = process.env.AA || '';
const TONE = process.env.TONE || '';
const MEASURE_MS = Number(process.env.MEASURE_MS || 8000);
const SETTLE_FRAMES = Number(process.env.SETTLE_FRAMES || 16);
const MIN_FRAMES = Number(process.env.MIN_FRAMES || 6);
const views = JSON.parse(fs.readFileSync(viewsFile, 'utf8')).filter((v) => !only || only.split(',').includes(v.n));
const args = ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800', '--enable-precise-memory-info'];
// WebGPU: headless Chrome loses the device on SwiftShader ("A valid external Instance reference no longer exists");
// a headed Chrome on a virtual display with SwiftShader's Vulkan keeps it. Run under xvfb-run there (DISPLAY set).
if (RENDERER === 'webgpu') args.push('--enable-unsafe-webgpu');
// (and without the GPU watchdog: SwiftShader's pipeline compiles outlast it, and the device is lost mid-load)
if (RENDERER === 'webgpu' && process.env.ZB_SOFTWARE_GL) args.push('--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-webgpu-adapter=swiftshader', '--disable-gpu-watchdog');
const headed = RENDERER === 'webgpu' && !!process.env.DISPLAY && process.platform === 'linux';
const b = await puppeteer.launch({ executablePath: CHROME, headless: headed ? false : 'new', protocolTimeout: 1200000, args });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 800 });
const logs = new Map();
const log = (s) => logs.set(s, (logs.get(s) || 0) + 1);
p.on('pageerror', (e) => log('PAGEERR: ' + e.message.slice(0, 300)));
p.on('console', (m) => { if (m.type() === 'error' || /\[renderer\]/.test(m.text())) log(m.type() + ': ' + m.text().slice(0, 240)); });
const q = [`skipTitle`, `gfx=${GFX}`];
if (RENDERER === 'webgpu') q.push('renderer=webgpu');
if (AA) q.push(`aa=${AA}`);
if (TONE) q.push(`tone=${TONE}`);
const t0 = Date.now();
await p.goto(url(q.join('&')), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__zb && !!window.__prog`, { timeout: 180000, polling: 500 });
for (let t = Date.now(); Date.now() - t < 600000; await new Promise((r) => setTimeout(r, 1000)))
  if (await p.evaluate(() => { const m = window.__zb.getLoadState?.().marks; return !m || !!(m.world && m.people && m.cars && m.batched); })) break;
await p.evaluate(`window.__skipTitle&&window.__skipTitle();`);
for (let t = Date.now(); Date.now() - t < 30000; await new Promise((r) => setTimeout(r, 500)))
  if (await p.evaluate(() => !!document.getElementById('opening-card'))) { await p.keyboard.press('Enter'); break; }
for (let t = Date.now(); Date.now() - t < 1200000; await new Promise((r) => setTimeout(r, 1000)))
  if (await p.evaluate(() => !!window.__zb.gpuReady)) break;
const path = await p.evaluate(() => window.__zbRenderer || { kind: 'webgl', reason: 'unknown' });
console.log(`renderer ${path.kind} (${path.reason}) tier ${GFX} aa ${AA || 'default'} tone ${TONE || 'default'}; ready after ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await p.evaluate(`window.__prog&&window.__prog.learn&&window.__prog.learn('zou','che');`);
// per-frame counters from the renderer (WebGL: info.render.calls; WebGPU: info.render.drawCalls)
await p.evaluate(() => {
  const r = window.__zb.renderer;
  r.info.autoReset = false;
  window.__fr = [];
  let last = performance.now();
  const tick = () => {
    const now = performance.now();
    const ri = r.info.render;
    window.__fr.push([now - last, ri.drawCalls ?? ri.calls, ri.triangles]);
    last = now;
    if (window.__fr.length > 2000) window.__fr.shift();
    r.info.reset();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
const procRss = () => {
  try {
    const out = execSync('ps -eo rss,args', { encoding: 'utf8' }).split('\n');
    let gpu = 0, rend = 0;
    for (const l of out) {
      if (!/chrome|chromium/.test(l)) continue;
      const kb = parseInt(l.trim(), 10) || 0;
      if (/--type=gpu-process/.test(l)) gpu += kb;
      else if (/--type=renderer/.test(l) && !/--extension-process/.test(l)) rend += kb;
    }
    return { gpuMB: Math.round(gpu / 1024), rendererMB: Math.round(rend / 1024) };
  } catch { return {}; }
};
const results = [];
for (const v of views) {
  await p.evaluate((l) => { const z = window.__zb; if (z.setTimeOfDay) z.setTimeOfDay(l); }, v.light ?? 'day');
  await p.evaluate((v) => {
    const z = window.__zb; const h = v.h ?? 1.7; const a = (v.hdg * Math.PI) / 180;
    window.__view = { x: v.x, z: v.z, a, h, pitch: ((v.pitch ?? 0) * Math.PI) / 180 };
    z.playerPos.set(v.x, 0.12, v.z); z.cameraInitialized = false; z.playerRoot.visible = false;
    // 26 mm equivalent on a 36 x 24 frame, filling the width (renderPipeline.ts lensFovY)
    const asp = z.camera.aspect, hh = asp >= 1.5 ? 18 / asp : 12;
    const fov = v.fov ?? (2 * Math.atan(hh / 26) * 180) / Math.PI;
    z.updateCamera = () => {
      const V = window.__view; const dx = -Math.sin(V.a), dz = Math.cos(V.a);
      z.playerPos.set(V.x, 0.12, V.z);
      if (z.camera.fov !== fov) { z.camera.fov = fov; z.camera.updateProjectionMatrix(); }
      z.camera.position.set(V.x, V.h, V.z);
      z.camera.lookAt(V.x + dx * 10, V.h + Math.tan(V.pitch) * 10, V.z + dz * 10);
      z.skyDome && z.skyDome.mesh.position.copy(z.camera.position);
      z.updateSunShadowFollow && z.updateSunShadowFollow();
    };
  }, v);
  // settle: `wait` ms and at least SETTLE_FRAMES drawn frames at the new view (temporal AA history, eye adaptation;
  // software WebGPU draws a frame every few seconds), at most 15 minutes
  await new Promise((r) => setTimeout(r, v.wait ?? 15000));
  await p.evaluate(() => (window.__fr.length = 0));
  for (let t = Date.now(); Date.now() - t < 900000; await new Promise((r) => setTimeout(r, 1000)))
    if ((await p.evaluate(() => window.__fr.length)) >= SETTLE_FRAMES) break;
  await p.evaluate(() => (window.__fr.length = 0));
  await new Promise((r) => setTimeout(r, MEASURE_MS));
  for (let t = Date.now(); Date.now() - t < 600000; await new Promise((r) => setTimeout(r, 1000)))
    if ((await p.evaluate(() => window.__fr.length)) >= MIN_FRAMES + 1) break;
  const st = await p.evaluate(() => {
    const f = window.__fr.slice(1);
    const dts = f.map((x) => x[0]).sort((a, b) => a - b);
    const q = (k) => dts[Math.min(dts.length - 1, Math.floor(dts.length * k))] ?? 0;
    const mean = (i) => Math.round(f.reduce((a, x) => a + x[i], 0) / Math.max(1, f.length));
    const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
    const im = window.__zb.renderer.info.memory || {};
    return { frames: f.length, fps: +(1000 / (dts.reduce((a, x) => a + x, 0) / Math.max(1, dts.length))).toFixed(2), p50ms: Math.round(q(0.5)), p95ms: Math.round(q(0.95)), calls: mean(1), tris: mean(2), heapMB: mem, textures: im.textures, geometries: im.geometries };
  });
  Object.assign(st, procRss());
  const hidden = await p.evaluate(() => [...(window.__zb.pipeline.hidden ?? [])]);
  if (hidden.length) st.hiddenWebGPU = hidden;
  // hide the HUD: every div without the game's canvas, and every other canvas (the minimap)
  await p.evaluate(() => {
    const main = window.__zb.renderer.domElement;
    document.querySelectorAll('div').forEach((d) => { if (!d.contains(main)) d.style.setProperty('visibility', 'hidden'); });
    document.querySelectorAll('canvas').forEach((c) => { if (c !== main) c.style.setProperty('visibility', 'hidden'); });
  });
  await p.screenshot({ path: `${prefix}_${v.n}.png` });
  // TONES=agx,neutral: the same frame again under each tone curve (look-dev against the dated photos)
  for (const tc of (process.env.TONES || '').split(',').filter(Boolean)) {
    await p.evaluate((tc) => window.__zb.pipeline.setToneCurve(tc), tc);
    await p.evaluate(() => (window.__fr.length = 0));
    for (let t = Date.now(); Date.now() - t < 300000; await new Promise((r) => setTimeout(r, 1000)))
      if ((await p.evaluate(() => window.__fr.length)) >= 8) break;
    await p.screenshot({ path: `${prefix}_${v.n}_${tc}.png` });
  }
  if (process.env.TONES) await p.evaluate((t) => window.__zb.pipeline.setToneCurve(t), TONE || 'neutral');
  await p.evaluate(`[...document.querySelectorAll('div,canvas')].forEach(d=>d.style.removeProperty('visibility'))`);
  console.log(v.n, JSON.stringify(st));
  results.push({ view: v.n, renderer: path.kind, reason: path.reason, tier: GFX, aa: AA || 'default', tone: TONE || 'default', ...st });
}
fs.writeFileSync(`${prefix}_stats.json`, JSON.stringify(results, null, 1));
for (const [k, n] of logs) console.log(n + 'x', k);
await b.close();
