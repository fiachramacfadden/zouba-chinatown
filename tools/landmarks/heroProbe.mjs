// Prints how the hero temple sits in the live scene: its LOD levels, their meshes, and any hero
// material that ended up outside the temple's own group (e.g. taken by the static-batching pass).
//   node tools/landmarks/heroProbe.mjs [gfx]
import puppeteer from 'puppeteer-core';
import { CHROME, ANGLE, url } from '../lib/env.mjs';
const gfx = process.argv[2] || 'medium';
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--no-sandbox', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=800,500'] });
const p = await b.newPage();
await p.setViewport({ width: 800, height: 500 });
await p.goto(url(`skipTitle&tier=${gfx}&heroTemple=1`), { waitUntil: 'domcontentloaded' });
await p.waitForFunction('!!window.__zb && !!window.__heroTemple', { timeout: 300000, polling: 500 });
await p.evaluate('window.__skipTitle && window.__skipTitle()');
await p.waitForFunction('!!window.__zb.staticBatchInfo', { timeout: 1500000, polling: 2000 }).catch(() => console.log('no static batching info'));
// move next to the temple so the hero level is built and shown
await p.evaluate(() => { const T = window.__heroTemple, z = window.__zb; const fx = Math.sin(T.yaw), fz = Math.cos(T.yaw); const d = T.D / 2 + 25; z.playerPos.set(T.x + fx * d, 0.12, T.z + fz * d); });
await p.waitForFunction('window.__heroTemple.lod.phase === "ready"', { timeout: 600000, polling: 1000 }).catch(() => console.log('hero level not ready'));
await new Promise((r) => setTimeout(r, 3000));
const r = await p.evaluate(() => {
  const z = window.__zb, T = window.__heroTemple, L = T.lod;
  let hero = null;
  z.scene.traverse((o) => { if (o.name === 'buddhaToothHero') hero = o; });
  const inHero = new Set(); hero.traverse((o) => inHero.add(o));
  const stray = [];
  z.scene.traverse((o) => { if (o.isMesh && !inHero.has(o) && /^hero:/.test(o.material?.name || '')) stray.push({ parent: o.parent?.name, mat: o.material.name }); });
  // every part the builder made must be in the live level, at its full count (the engine's batching
  // and chunking passes once took parts out of the temple)
  const count = (g) => { const c = {}; g.traverse((o) => { if (o.isInstancedMesh) { const k = o.name.replace(/^hero:/, ''); c[k] = (c[k] || 0) + o.count; } }); return c; };
  const levels = L.slots.map((g, i) => (g ? { slot: i, visible: g.visible, inst: count(g) } : null));
  const want = L.heroStats ? Object.fromEntries(Object.entries(L.heroStats.instances).filter(([, v]) => v.n).map(([k, v]) => [k, v.n])) : {};
  const have = levels[0] ? levels[0].inst : {};
  const missing = Object.keys(want).filter((k) => have[k] !== want[k]).map((k) => `${k}: built ${want[k]}, in scene ${have[k] ?? 0}`);
  return { phase: L.phase, shown: L.shown, batch: z.staticBatchInfo, chunks: z.instanceChunkInfo, log: L.log, missing, stray, levels: levels.map((l) => l && { slot: l.slot, visible: l.visible, parts: Object.keys(l.inst).length }) };
});
console.log(JSON.stringify(r, null, 1));
if (r.missing.length || r.stray.length) { console.log('FAIL: parts missing from or outside the temple'); process.exitCode = 1; }
await b.close();
