// Floating plaster: fails if any shophouse kit plaster stands above a hero front's own eave, in the band from the
// front line to 1.5 m out over the street along the hero unit's width. A building whose fronts are only partly
// hero units keeps the kit roof; its eave fascia and gutter once ran at the kit height (11.8 m) over Pagoda St's
// south row, whose hero fronts end near 10 m, and read in the v04 frame as a pole hanging in the sky.
//   node tools/gates/floating.mjs          (ZB_URL: the test server; ZB_TIER low|medium|high, default medium)
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';

const TOL = 0.35; // m above the hero eave (its own cornice and gutter sit just over it)
const OUT = 1.5; // m in front of the hero front line
// (0.6 m in from each end of the unit: a taller neighbour's own cornice ends on its own wall at the party line)
const tier = process.env.ZB_TIER || 'medium';
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 300000, args: ['--mute-audio', '--window-size=1280,800', ...ANGLE] });
let fail = 0;
try {
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 800 });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  await p.goto(url(`skipTitle&gfx=${tier}&fair=0`), { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForFunction('!!window.__zb && !!window.__prog', { timeout: 240000, polling: 500 });
  await p.evaluate('window.__skipTitle && window.__skipTitle()');
  // the whole city built (the shophouse builder registers hero fronts as it goes)
  await p.waitForFunction('(()=>{const m=window.__zb.loadMarks;return m&&m.world})()', { timeout: 420000, polling: 1000 });
  await p.waitForFunction(() => window.__heroFronts && window.__heroFronts().length > 0 && window.__zb.scene.getObjectByName('shophouses'), { timeout: 60000, polling: 1000 });
  // stand on Pagoda St (the hero street): world cells park the geometry of far blocks off the CPU after a few
  // seconds out of range, and bring it back when the player comes near
  await p.evaluate(() => { const z = window.__zb; z.playerPos.set(56.8, 0.12, 290); if (z.playerRoot) z.playerRoot.position.set(56.8, 0.12, 290); });
  await new Promise((res) => setTimeout(res, 12000));
  const r = await p.evaluate(({ TOL, OUT }) => {
    const z = window.__zb;
    const fronts = window.__heroFronts().filter((f) => f.eave);
    const sh = z.scene.getObjectByName('shophouses');
    const bad = [];
    let checked = 0, nBad = 0;
    const badFronts = new Set();
    sh.updateMatrixWorld(true);
    // every triangle edge, sampled each 0.4 m: a long fascia or gutter box has vertices only at its two ends
    let minE = Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const f of fronts) { minE = Math.min(minE, f.eave); x0 = Math.min(x0, f.x); x1 = Math.max(x1, f.x); z0 = Math.min(z0, f.z); z1 = Math.max(z1, f.z); }
    x0 -= 6; x1 += 6; z0 -= 6; z1 += 6;
    const test = (x, y, zz) => {
      for (const f of fronts) {
        const dx = x - f.x, dz = zz - f.z;
        const out = dx * f.nx + dz * f.nz, along = dx * f.rx + dz * f.rz;
        if (out < 0.05 || out > OUT || Math.abs(along) > f.width / 2 - 0.6) continue;
        checked++;
        if (y <= f.eave + TOL) continue;
        nBad++;
        badFronts.add(`${f.x.toFixed(1)},${f.z.toFixed(1)}`);
        if (bad.length < 12) bad.push(`plaster at (${x.toFixed(1)}, ${y.toFixed(2)}, ${zz.toFixed(1)}): ${(y - f.eave).toFixed(2)} m above the hero eave ${f.eave.toFixed(2)} of the front at (${f.x.toFixed(1)}, ${f.z.toFixed(1)}), ${out.toFixed(2)} m out`);
      }
    };
    const P = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    sh.traverse((o) => {
      if (!o.isMesh || !/^plaster/.test(o.name)) return;
      const pos = o.geometry.attributes.position;
      if (!pos || !pos.array || !pos.array.length) return;
      const idx = o.geometry.index;
      const e = o.matrixWorld.elements;
      const w = (i, q) => {
        const lx = pos.getX(i), ly = pos.getY(i), lz = pos.getZ(i);
        q[0] = e[0] * lx + e[4] * ly + e[8] * lz + e[12]; q[1] = e[1] * lx + e[5] * ly + e[9] * lz + e[13]; q[2] = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
      };
      const n = idx ? idx.count : pos.count;
      for (let t = 0; t + 2 < n; t += 3) {
        for (let k = 0; k < 3; k++) w(idx ? idx.getX(t + k) : t + k, P[k]);
        if (Math.max(P[0][1], P[1][1], P[2][1]) < minE + TOL) continue;
        if (Math.max(P[0][0], P[1][0], P[2][0]) < x0 || Math.min(P[0][0], P[1][0], P[2][0]) > x1) continue;
        if (Math.max(P[0][2], P[1][2], P[2][2]) < z0 || Math.min(P[0][2], P[1][2], P[2][2]) > z1) continue;
        for (let k = 0; k < 3; k++) {
          const a = P[k], c = P[(k + 1) % 3];
          const m = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[2] - a[2]) / 0.4));
          for (let u = 0; u < m; u++) test(a[0] + ((c[0] - a[0]) * u) / m, a[1] + ((c[1] - a[1]) * u) / m, a[2] + ((c[2] - a[2]) * u) / m);
        }
      }
    });
    return { fronts: fronts.length, checked, bad, nBad, badFronts: [...badFronts] };
  }, { TOL, OUT });
  console.log(`hero fronts ${r.fronts}, plaster edge samples in front bands ${r.checked}`);
  if (!r.fronts) { console.log('FAIL no hero fronts registered (is the hero street on?)'); fail++; }
  for (const m of r.bad) console.log('FAIL ' + m);
  if (r.nBad) console.log(`FAIL ${r.nBad} plaster edge samples above a hero eave, at ${r.badFronts.length} fronts: ${r.badFronts.join(' ')}`);
  fail += r.bad.length;
  if (errs.length) { console.log('FAIL page errors: ' + errs.slice(0, 3).join(' | ')); fail++; }
  if (!r.checked) { console.log('FAIL no plaster above the lowest hero eave was found near any hero front, so nothing was checked (geometry not ready, or no CPU copy)'); fail++; }
  if (!fail) console.log('PASS no kit plaster above a hero eave');
} finally {
  await b.close();
}
process.exit(fail ? 1 : 0);
