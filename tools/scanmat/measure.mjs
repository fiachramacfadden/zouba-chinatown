// Texture / geometry memory and draw calls with and without ?scanMat=1, at one fixed view (Pagoda St).
// Uses the in-page breakdown of tools/perf/membreak.js with timeouts long enough for software GL.
//   node tools/scanmat/measure.mjs <out.json> [tier,tier]   (env as tools/lib/env.mjs; ZB_SOFTWARE_GL=1 without a GPU)
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const BREAK = fs.readFileSync(new URL('../perf/membreak.js', import.meta.url), 'utf8');
const [, , outF, tiersArg] = process.argv;
const tiers = (tiersArg || 'medium,low').split(',');

// GPU texture bytes as allocated through WebGL (texStorage2D / texImage2D / compressedTexImage2D), so textures
// bound through onBeforeCompile uniforms (which the scene walk in membreak.js cannot see) are counted too
const GL_HOOK = `(() => {
  const BPP = { 0x8058: 4, 0x8C43: 4, 0x8051: 4, 0x8229: 1, 0x822B: 2, 0x881A: 8, 0x8814: 16, 0x822E: 4, 0x822D: 2, 0x88F0: 4, 0x81A6: 4, 0x8CAC: 4, 0x8C3A: 4, 0x8D62: 2,
    0x8E8C: 1, 0x8E8D: 1, 0x93B0: 1, 0x93D0: 1, 0x83F0: 0.5, 0x83F1: 0.5, 0x8C4C: 0.5, 0x8C4D: 0.5, 0x83F3: 1, 0x8C4F: 1, 0x9274: 0.5, 0x9275: 0.5, 0x9278: 1, 0x9279: 1, 0x8D64: 0.5 };
  const size = new WeakMap(); const bound = {}; let total = 0; let compressed = 0;
  const P = WebGL2RenderingContext.prototype;
  const wrap = (n, f) => { const o = P[n]; P[n] = function (...a) { f.call(this, a); return o.apply(this, a); }; };
  const set = (t, b, c) => { if (!t) return; const prev = size.get(t) || [0, 0]; total += b - prev[0]; compressed += c - prev[1]; size.set(t, [b, c]); };
  wrap('bindTexture', function (a) { bound[a[0]] = a[1]; });
  wrap('deleteTexture', function (a) { set(a[0], 0, 0); });
  wrap('texStorage2D', function (a) { const [tg, lv, f, w, h] = a; let b = 0; for (let i = 0; i < lv; i++) b += Math.max(1, w >> i) * Math.max(1, h >> i) * (BPP[f] ?? 4); const c = BPP[f] !== undefined && BPP[f] <= 1 && ![0x8229].includes(f) ? b : 0; set(bound[tg === 0x8513 ? 0x8513 : tg] , b * (tg === 0x8513 ? 6 : 1), c); });
  wrap('texStorage3D', function (a) { const [tg, lv, f, w, h, d] = a; let b = 0; for (let i = 0; i < lv; i++) b += Math.max(1, w >> i) * Math.max(1, h >> i) * d * (BPP[f] ?? 4); set(bound[tg], b, 0); });
  wrap('texImage2D', function (a) { if (a[1] !== 0) return; const tg = a[0]; if (tg !== 0x0DE1) return; let w = a[3], h = a[4]; if (a.length === 6) { const s = a[5]; w = s.width || s.videoWidth || 0; h = s.height || s.videoHeight || 0; } set(bound[tg], w * h * 4 * 4 / 3, 0); });
  window.__glTexBytes = () => ({ totalMB: Math.round(total / 1048576), compressedMB: Math.round(compressed / 1048576) });
})();`;
const res = [];
for (const tier of tiers) for (const scan of [false, true]) {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 1800000, args: ['--no-sandbox', '--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800', '--enable-precise-memory-info'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 800 });
  await p.evaluateOnNewDocument(GL_HOOK);
  await p.goto(url(`skipTitle&tier=${tier}&gfx=${tier}${scan ? '&scanMat=1' : ''}`), { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(`(()=>{const m=window.__zb&&window.__zb.loadMarks;return m&&m.world&&m.batched&&m.people&&m.cars})()`, { timeout: 900000, polling: 2000 }).catch(() => console.log('load timeout'));
  await p.evaluate(`window.__skipTitle&&window.__skipTitle()`);
  await p.evaluate(() => {
    const z = window.__zb; z.quality.frozen = true; z.playerRoot.visible = false; const a = (119 * Math.PI) / 180;
    z.updateCamera = () => { z.playerPos.set(36, 0.12, 277); z.camera.position.set(36, 1.7, 277); z.camera.lookAt(36 - Math.sin(a) * 10, 1.7 + 0.5, 277 + Math.cos(a) * 10); };
  });
  await new Promise((r) => setTimeout(r, 30000));
  const inPage = await p.evaluate(BREAK);
  const frame = await p.evaluate(`new Promise((res) => requestAnimationFrame(() => { const i = window.__zb.renderer.info; const was = i.autoReset; i.autoReset = false; i.reset(); requestAnimationFrame(() => { const r = { calls: i.render.calls, triangles: i.render.triangles }; i.autoReset = was; res(r); }); }))`);
  const scanR = await p.evaluate(() => (window.__zbScanMat ? window.__zbScanMat() : null));
  const heap = await p.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null));
  const gl = await p.evaluate(() => window.__glTexBytes && window.__glTexBytes());
  const row = { tier, scanMat: scan, frame, glTextures: gl, heapMB: heap, summary: (({ texCount, texGpuMB, texCpuMB, geoMB, rtMB, programs, info, heap }) => ({ texCount, texGpuMB, texCpuMB, geoMB, rtMB, programs, info, heap }))(inPage.summary), scan: scanR && { tierPx: scanR.tierPx, mb: scanR.mb, n: scanR.rows.length } };
  console.log(JSON.stringify(row));
  res.push(row);
  await b.close();
}
fs.writeFileSync(outF, JSON.stringify(res, null, 1));
