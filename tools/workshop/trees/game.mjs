// Photographs hero trees in the running game (tools/gates/serve.sh start first).
//   node tools/workshop/trees/game.mjs <views.json> <out prefix> [extra query]
// Waits for the hero-tree system (window.__heroTrees) with long timeouts: under SwiftShader the
// world and the GPU bakes take minutes. Prints the system's stats, memory and draw numbers.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const [viewsFile, prefix, extra = ''] = process.argv.slice(2);
const views = JSON.parse(fs.readFileSync(viewsFile, 'utf8'));
const base = process.env.ZB_URL || 'http://localhost:8080';
const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--mute-audio', '--ignore-gpu-blocklist', '--enable-webgl', ...(process.env.WS_GPU ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])] });
const page = await browser.newPage({ viewport: { width: Number(process.env.W || 1280), height: Number(process.env.H || 800) } });
page.setDefaultTimeout(1800000);
page.on('console', (m) => { const t = m.text(); if (/heroTrees|bakedTrees|error/i.test(t)) console.log('  [page]', t.slice(0, 300)); });
page.on('pageerror', (e) => console.log('  [pageerror]', String(e).slice(0, 300)));
const t0 = Date.now();
const OFF = !!process.env.OFF; // OFF=1: the same views with the switch off (the existing trees)
// SYS=proc: the procedural hero trees (?herotrees=proc); default the Blender-built trees (?herotrees=1)
const PROC = process.env.SYS === 'proc';
const SYS = PROC ? '__heroTrees' : '__bakedTrees';
await page.goto(`${base}/?skipTitle&gfx=${process.env.GFX || 'high'}&herotrees=${OFF ? 0 : PROC ? 'proc' : 1}${extra ? '&' + extra : ''}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction('!!window.__zb', undefined, { polling: 2000, timeout: 1800000 });
await page.evaluate('window.__skipTitle && window.__skipTitle()');
// park the camera at the first view so the system starts there
const setView = async (v) => page.evaluate((v) => {
  const z = window.__zb; const h = v.h ?? 1.7; const a = (v.hdg * Math.PI) / 180;
  window.__view = { x: v.x, z: v.z, a, h, pitch: ((v.pitch ?? 0) * Math.PI) / 180, fov: v.fov ?? 60 };
  z.playerPos.set(v.x, 0.12, v.z); z.cameraInitialized = false; z.playerRoot.visible = false;
  z.updateCamera = () => {
    const V = window.__view; const dx = -Math.sin(V.a), dz = Math.cos(V.a);
    z.playerPos.set(V.x, 0.12, V.z);
    z.camera.fov = V.fov; z.camera.updateProjectionMatrix();
    z.camera.position.set(V.x, V.h, V.z);
    z.camera.lookAt(V.x + dx * 10, V.h + Math.tan(V.pitch) * 10, V.z + dz * 10);
    z.skyDome && z.skyDome.mesh.position.copy(z.camera.position);
    z.updateSunShadowFollow && z.updateSunShadowFollow();
  };
}, v);
await setView(views[0]);
await page.waitForFunction(OFF ? '!!window.__surveyTrees' : `!!window.${SYS}`, undefined, { polling: 3000, timeout: 1800000 });
const hstats = () => page.evaluate(`window.${SYS} ? Object.assign({}, window.${SYS}.stats, window.${SYS}.ground ? window.${SYS}.ground.stats : {}) : null`);
console.log(`ready after ${((Date.now() - t0) / 1000).toFixed(0)} s`, JSON.stringify(await hstats()));
for (const v of views) {
  await setView(v);
  if (v.night != null) await page.evaluate((n) => { const z = window.__zb; if (n && z.setTimeOfDay) z.setTimeOfDay(n); }, v.night);
  if (!PROC && !OFF) await page.evaluate((lv) => { window.__bakedTrees.forceLevel = lv; }, v.level ?? -1);
  await page.waitForTimeout(v.wait ?? 8000);
  if (v.heroWait && !OFF) await page.waitForFunction(PROC ? '[...window.__heroTrees.group.children].some((g) => g.name === "heroTree:hero")' : 'window.__bakedTrees.stats.heroes > 0', undefined, { polling: 2000, timeout: 900000 }).catch(() => console.log('  no hero tree built'));
  await page.waitForTimeout(3000);
  // the whole frame (every pass, the shadow map included): count one engine frame at a time, twice
  // (the shadow map is redrawn every other frame on high), and keep the larger
  const info = await page.evaluate(() => new Promise((res) => {
    const r = window.__zb.renderer;
    const out = [];
    const one = (k) => requestAnimationFrame(() => {
      r.info.autoReset = false;
      r.info.reset();
      requestAnimationFrame(() => {
        out.push({ calls: r.info.render.calls, tris: r.info.render.triangles });
        r.info.autoReset = true;
        if (k > 0) one(k - 1);
        else res({ calls: Math.max(...out.map((o) => o.calls)), tris: Math.max(...out.map((o) => o.tris)), frames: out, geometries: r.info.memory.geometries, textures: r.info.memory.textures });
      });
    });
    one(1);
  }));
  const mem = await page.evaluate(PROC ? 'window.__heroTrees ? +window.__heroTrees.memory().toFixed(1) : null' : 'window.__bakedTrees ? +window.__bakedTrees.memoryMB().toFixed(1) : null');
  info.heroTreesMB = mem;
  await page.evaluate(`[...document.querySelectorAll('div')].forEach(d=>{d.querySelector('canvas')||d.style.setProperty('visibility','hidden')})`);
  await page.screenshot({ path: `${prefix}_${v.n}.png` });
  // pair: a second frame a moment later, for the wind sheet (difference of the two)
  if (v.pair) {
    await page.waitForTimeout(v.pair);
    await page.screenshot({ path: `${prefix}_${v.n}_b.png` });
  }
  await page.evaluate(`[...document.querySelectorAll('div')].forEach(d=>d.style.removeProperty('visibility'))`);
  console.log(v.n, JSON.stringify(info), JSON.stringify(await hstats()));
}
await browser.close();
