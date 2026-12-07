import puppeteer from 'puppeteer-core';
const PORT = process.env.PORT || '8140';
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--mute-audio', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 800 });
await p.goto(`http://localhost:${PORT}/?skipTitle`, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__zb && window.__zb.city`, { timeout: 60000, polling: 250 });
await p.evaluate(() => window.__skipTitle && window.__skipTitle());
await W(25000);
const r = await p.evaluate(() => {
  const z = window.__zb; const s = z.scene;
  const out = [];
  let totV = 0, totInst = 0;
  for (const c of s.children) {
    let v = 0, meshes = 0, inst = 0, skinned = 0, batched = 0;
    c.traverse((o) => { if (o.isMesh) { meshes++; if (o.isInstancedMesh) inst += o.count; if (o.isSkinnedMesh) skinned++; if (o.isBatchedMesh) batched++; const g = o.geometry; if (g && g.attributes && g.attributes.position) v += g.attributes.position.count; } });
    totV += v; totInst += inst;
    out.push([c.type, c.name, c.isTilesGroup ? 'TILES' : '', meshes, v, inst, skinned, batched, +c.position.x.toFixed(1), +c.position.y.toFixed(2), +c.position.z.toFixed(1), Object.keys(c.userData).join(',')]);
  }
  return { n: s.children.length, totV, totInst, out };
});
console.log(r.n, r.totV, r.totInst);
for (const o of r.out) console.log(JSON.stringify(o));
await b.close();
