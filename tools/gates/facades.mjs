// Facade lighting faults: fails if a wall shows pixel speckle or blotches that its own surface does not have.
//   speckle  single dark pixels scattered over a flat face: a light term switching on and off per pixel (a room or
//            zone box whose edge lies on the face itself, where float error decides inside or outside), z-fighting
//            or shadow acne
//   blotch   what the baked probe GI adds to the frame, where that addition has sharp, small-scale structure (a
//            grid of dots, scalloped edges): probes in or behind a wall lighting its outer face. Real probe light
//            changes smoothly across a wall. Measured as the frame with the probes on minus the frame with them off
//            (window.__pgP.y = 0), high-passed, less the same measure between two frames with nothing changed.
// Both are scored per 64 px tile of the 1280 x 800 frame. People and moving vehicles are hidden, overlays too.
// Views: the standins sites (stand-ins gate), Ya Kuan's Erskine Rd wall near and far (where both faults were
// found, 2026-12-10), and a sweep of the hero shopfront streets and landmarks from tools/audit/views.audit.json.
// Every frame is saved; --base <dir> also writes a side-by-side of each view against the same view in an earlier
// run's output folder (ZB_OUT of that run), for an eye check against a reference build.
//   node tools/gates/facades.mjs     ZB_TIERS=high,low (default)   ZB_VIEWS=btrt,yakun,... (default all)
import { CHROME, ANGLE, url, outDir } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const OUT = outDir('gates/facades');
const TIERS = (process.env.ZB_TIERS || 'high,low').split(',');
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const BASE = process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : null;
// thresholds per 64 px tile. Ya Kuan's wall before the fixes: speckle 127-132 px, blotch 121-186 cells; after: 13-47
// and 3-29; other streets on high up to 47 and 73.
const SPECKLE_MAX = 80;
const BLOTCH_MAX = 100;

// x, z, compass heading (deg, the views.audit.json convention), optional pitch
const V = {
  btrt: [-31, 38, -74],
  yakun: [-43.9, 23.1, -144.4],
  yakunFar: [-27.6, 0.3, -144.4, 4],
  pagoda: [36, 277, -61, 6],
  ffw: [40, 283, -61],
  signsClose: [69.7, 302.3, 30, 10],
  temple: [69, 225, -60],
  templeHero: [92, 238.2, -150, 12],
  smith: [7.5, 124, -60.5],
  trengganu: [76.3, 152.7, 29],
  sago: [13, 71, -61.5],
  club: [-181, 148.7, 56],
  amoy: [-260.9, -70, 23],
  foodStreet: [120, 193, -60, 8],
  ccclose: [79, 76, -60.5, 10],
  mariamman: [-120.3, 178.1, -80, 14],
  masjid: [-152, 236, -79, 12],
  ppc: [62, 425, -117.6, 10],
};
const VIEWS = (process.env.ZB_VIEWS || Object.keys(V).join(',')).split(',');

// runs in the page: per-tile speckle and blotch scores from PNG data URLs (a: frame, b: probes off, c: frame again)
const SCORE = async ([a, b, c]) => {
  const load = (u) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = u; });
  const luma = async (u) => {
    if (!u) return null;
    const im = await load(u);
    const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
    const x = cv.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, im.width, im.height).data, L = new Float32Array(im.width * im.height);
    for (let i = 0; i < L.length; i++) L[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
    return { L, w: im.width, h: im.height };
  };
  const A = await luma(a), B = await luma(b), C = await luma(c);
  const { w, h } = A, T = 64, tw = Math.floor(w / T), th = Math.floor(h / T);
  const speck = new Array(tw * th).fill(0), blotch = new Array(tw * th).fill(0);
  // speckle: a pixel at least 20 darker than the mean of its 8 neighbours, which are flat among themselves (texture,
  // foliage and print have busy neighbourhoods; a light term failing per pixel on a plain wall does not)
  for (let y = 1; y < th * T - 1; y++) for (let x = 1; x < tw * T - 1; x++) {
    const i = y * w + x, l = A.L[i];
    const nb = [i - w - 1, i - w, i - w + 1, i - 1, i + 1, i + w - 1, i + w, i + w + 1];
    let s = 0, s2 = 0;
    for (const j of nb) { s += A.L[j]; s2 += A.L[j] * A.L[j]; }
    const m = s / 8, sd = Math.sqrt(Math.max(0, s2 / 8 - m * m));
    if (m - l > 20 && sd < 6) speck[Math.floor(y / T) * tw + Math.floor(x / T)]++;
  }
  // blotch: on plain surfaces (flat in the frame without probes), cells where the probes' addition (A - B) has
  // sharp structure while two frames with nothing changed (A - C) agree. Worked on 4 x 4 px cells, so the
  // per-frame grain of the screen-space passes averages out; a 64 px tile is 16 x 16 cells.
  if (B && C) {
    const k = 4, cw = Math.floor(w / k), ch = Math.floor(h / k);
    const ds = (P) => { const o = new Float32Array(cw * ch); for (let y = 0; y < ch * k; y++) for (let x = 0; x < cw * k; x++) o[Math.floor(y / k) * cw + Math.floor(x / k)] += P.L[y * w + x] / (k * k); return o; };
    const a2 = ds(A), b2 = ds(B), c2 = ds(C);
    const at = (X, x, y) => X[Math.min(ch - 1, Math.max(0, y)) * cw + Math.min(cw - 1, Math.max(0, x))];
    const hp = (D, x, y) => { let s = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) s += at(D, x + dx, y + dy); return Math.abs(at(D, x, y) - s / 25); };
    const dAB = a2.map((v, i) => v - b2[i]), dAC = a2.map((v, i) => v - c2[i]);
    for (let y = 0; y < Math.min(ch, th * 16); y++) for (let x = 0; x < Math.min(cw, tw * 16); x++) {
      let s = 0, s2 = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const v = at(b2, x + dx, y + dy); s += v; s2 += v * v; }
      const sd = Math.sqrt(Math.max(0, s2 / 25 - (s / 25) ** 2));
      if (sd < 3 && hp(dAB, x, y) > 2 && hp(dAC, x, y) < 1) blotch[Math.floor(y / 16) * tw + Math.floor(x / 16)]++;
    }
  }
  const worst = (arr) => { let k = 0; arr.forEach((v, i) => { if (v > arr[k]) k = i; }); return { v: +arr[k].toFixed(2), tile: [(k % tw) * T, Math.floor(k / tw) * T] }; };
  return { speck: worst(speck), blotch: worst(blotch) };
};

let fail = 0;
const report = {};
for (const tier of TIERS) {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--window-size=1280,800', ...ANGLE] });
  try {
    const p = await b.newPage();
    await p.setViewport({ width: 1280, height: 800 });
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    await p.goto(url(`skipTitle&tier=${tier}&gfx=${tier}`), { waitUntil: 'domcontentloaded' });
    await p.waitForFunction('!!window.__zb && !!window.__prog', { timeout: 150000, polling: 250 });
    await p.evaluate(() => window.__skipTitle && window.__skipTitle());
    await p.waitForFunction(`!!document.getElementById('opening-card')`, { timeout: 120000, polling: 250 }).catch(() => {});
    await p.keyboard.press('Enter');
    await p.waitForFunction('!!window.__zb.gpuReady', { timeout: 120000, polling: 250 }).catch(() => {});
    await W(6000);
    const shot = async () => 'data:image/png;base64,' + (await p.screenshot({ encoding: 'base64' }));
    for (const name of VIEWS) {
      const [x, zz, hdg, pitch = 3] = V[name];
      await p.evaluate(([x, zz, h, pt]) => {
        const z = window.__zb;
        window.__zbHidePeople = 1e9;
        z.playerPos.set(x, 0.12, zz);
        z.cameraInitialized = false;
        z.debugCam([x, 1.6, zz], [x + Math.sin(h) * 10, 1.6 + Math.tan(pt * Math.PI / 180) * 10, zz - Math.cos(h) * 10], 55);
      }, [x, zz, (hdg * Math.PI) / 180, pitch]);
      await W(8000);
      // still frames: moving vehicles hidden, every overlay hidden
      await p.evaluate(() => {
        const z = window.__zb;
        for (const v of [...(z.trafficVehicles || []), ...(z.transitBuses || [])]) if (v && v.group) v.group.visible = false;
        const keep = new Set();
        for (let e = z.renderer.domElement; e; e = e.parentElement) keep.add(e);
        for (const e of document.body.querySelectorAll('*')) if (!keep.has(e) && !e.contains(z.renderer.domElement) && e.parentElement && keep.has(e.parentElement)) e.style.setProperty('visibility', 'hidden');
      });
      await W(600);
      const a = await shot();
      const gi = await p.evaluate(() => !!window.__pgP && window.__pgP.x > 0);
      let bb = null, c = null;
      if (gi) {
        await p.evaluate(() => { window.__pgP.y = 0; });
        await W(500);
        bb = await shot();
        await p.evaluate(() => { window.__pgP.y = 1; });
        await W(500);
        c = await shot();
      }
      fs.writeFileSync(path.join(OUT, `${tier}_${name}.png`), Buffer.from(a.split(',')[1], 'base64'));
      if (bb) fs.writeFileSync(path.join(OUT, `${tier}_${name}.noprobes.png`), Buffer.from(bb.split(',')[1], 'base64'));
      if (c) fs.writeFileSync(path.join(OUT, `${tier}_${name}.again.png`), Buffer.from(c.split(',')[1], 'base64'));
      const r = await p.evaluate(SCORE, [a, bb, c]);
      report[`${tier}_${name}`] = { ...r, gi };
      const bad = [];
      if (r.speck.v > SPECKLE_MAX) bad.push(`speckle ${r.speck.v} in the tile at ${r.speck.tile}`);
      if (r.blotch.v > BLOTCH_MAX) bad.push(`probe-light blotches ${r.blotch.v} in the tile at ${r.blotch.tile}`);
      console.log(`${bad.length ? 'FAIL' : 'PASS'} ${tier} ${name}: speckle ${r.speck.v}, blotch ${gi ? r.blotch.v : '- (no probe zone)'}${bad.length ? ' -- ' + bad.join('; ') : ''}`);
      if (bad.length) fail++;
      await p.evaluate(() => { window.__zbHidePeople = 0; const z = window.__zb; for (const v of [...(z.trafficVehicles || []), ...(z.transitBuses || [])]) if (v && v.group) v.group.visible = true; });
    }
    if (errs.length) { console.log(`FAIL ${tier} page errors: ${errs.slice(0, 3).join(' | ')}`); fail++; }
  } finally {
    await b.close();
  }
}
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
if (BASE) {
  // side by side with the reference run's frames (left: reference, right: this build), for the eye check
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--mute-audio'] });
  try {
    const p = await b.newPage();
    for (const k of Object.keys(report)) {
      const ref = path.join(BASE, 'gates/facades', `${k}.png`);
      if (!fs.existsSync(ref)) continue;
      const u = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
      const out = await p.evaluate(async ([l, r]) => {
        const load = (s) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = s; });
        const [A, B] = await Promise.all([load(l), load(r)]);
        const cv = document.createElement('canvas'); cv.width = A.width + B.width; cv.height = Math.max(A.height, B.height);
        const x = cv.getContext('2d'); x.drawImage(A, 0, 0); x.drawImage(B, A.width, 0);
        return cv.toDataURL('image/jpeg', 0.85);
      }, [u(ref), u(path.join(OUT, `${k}.png`))]);
      fs.writeFileSync(path.join(OUT, `${k}_vs_base.jpg`), Buffer.from(out.split(',')[1], 'base64'));
    }
  } finally {
    await b.close();
  }
}
console.log(fail ? `FAIL facades (${fail})` : 'ALL PASSED');
process.exit(fail ? 1 : 0);
