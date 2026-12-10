// Scene audit: walks every mesh drawn in the district and reports mesh and scene hygiene problems with world
// positions (tools/audit/scene_audit_probe.js runs in the page; see its header for the categories).
//
//   node tools/audit/scene_audit.mjs [out.json]
//
//   ZB_TIERS=high,low       tiers to load (default high,low)
//   ZB_SITES=a,b|all        sites (default: all playable sites, see SITES)
//   ZB_LODS=near,far        near: the camera stands at the site; far: the camera 140 m away, so the site's objects
//                           are on their far levels (default near,far)
//   ZB_SHOTS=n              screenshot the n worst cases per category (default 0), into <out dir>/shots
//   ZB_PICKS=1              also report what the camera sees at a 5 x 3 grid of screen points at each site
//   ZB_RADIUS=40            half size of the square looked at round each site
// Playwright (playwright-core) drives Chrome (Metal on macOS: tools/lib/env.mjs). Run it through
// tools/gates/withbrowser.sh. The gate (pass / fail on the playable area) is tools/audit/audit_gate.mjs.
import { CHROME, ANGLE, url, outDir } from '../lib/env.mjs';
import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROBE = fs.readFileSync(path.join(HERE, 'scene_audit_probe.js'), 'utf8');
const OUTF = process.argv[2] || path.join(outDir('audit'), 'scene_audit.json');
fs.mkdirSync(path.dirname(OUTF), { recursive: true });
const TIERS = (process.env.ZB_TIERS || 'high,low').split(',');
const LODS = (process.env.ZB_LODS || 'near,far').split(',');
const RADIUS = Number(process.env.ZB_RADIUS || 40);
const SHOTS = Number(process.env.ZB_SHOTS || 0);
const W = (ms) => new Promise((r) => setTimeout(r, ms));

// Playable sites: the street views every gate uses plus a sweep of the walkable streets (x, z, heading).
export const SITES = {
  btrt: [-31, 38, -74], // South Bridge Rd at the Buddha Tooth Relic Temple, Ya Kun
  pagoda: [52.967, 290.645, 120.5],
  smith: [7.5, 124, -60.5],
  temple: [69, 225, -60],
  trengganu: [76.3, 152.7, 29],
  maxwell: [-24.5, -52, 180],
  sago: [30, 60, 30],
  keongsaik: [150, 60, 120],
  neilrd: [120, -40, 90],
  ccx: [40, 180, 120],
  mosque: [-60, 230, 0],
  erskine: [-80, 10, -60],
  clubst: [-130, 90, 0],
  eutongsen: [110, 360, 150],
  newbridge: [160, 260, 150],
  kretaayer: [110, 110, 0],
};
const pick = process.env.ZB_SITES && process.env.ZB_SITES !== 'all' ? process.env.ZB_SITES.split(',') : Object.keys(SITES);

const go = (p, [x, zz, hd], far) => p.evaluate(([x, zz, hd, far]) => {
  const z = window.__zb; const h = (hd * Math.PI) / 180;
  const cx = far ? x - Math.sin(h) * 140 : x, cz = far ? zz + Math.cos(h) * 140 : zz;
  z.playerPos.set(cx, 0.12, cz); z.cameraInitialized = false;
  z.debugCam([cx, far ? 30 : 1.6, cz], [x + Math.sin(h) * 10, 2.2, zz - Math.cos(h) * 10], 55);
}, [x, zz, hd, !!far]);

const report = { when: new Date().toISOString(), url: url(''), radius: RADIUS, runs: {} };
for (const tier of TIERS) {
  const b = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    p.setDefaultTimeout(600000);
    await p.goto(url(`skipTitle&keepGeo&tier=${tier}&gfx=${tier}`), { waitUntil: 'domcontentloaded' });
    await p.waitForFunction('!!window.__zb && !!window.__prog', null, { timeout: 180000, polling: 250 });
    await p.evaluate(() => window.__skipTitle && window.__skipTitle());
    await p.waitForFunction(`!!document.getElementById('opening-card')`, null, { timeout: 60000, polling: 250 }).catch(() => {});
    await p.keyboard.press('Enter');
    await p.waitForFunction('!!window.__zb.gpuReady', null, { timeout: 120000, polling: 250 }).catch(() => {});
    await p.waitForFunction(`(()=>{const m=window.__zb.loadMarks;return !m || (m.world&&m.batched)})()`, null, { timeout: 240000, polling: 1000 }).catch(() => {});
    await W(5000);
    await p.evaluate(PROBE);
    for (const site of pick) {
      for (const lod of LODS) {
        const S = SITES[site];
        await go(p, S, lod === 'far');
        await W(lod === 'far' ? 6000 : 8000);
        const shot = path.join(path.dirname(OUTF), 'views', `${tier}_${site}_${lod}.jpg`);
        fs.mkdirSync(path.dirname(shot), { recursive: true });
        await p.screenshot({ path: shot, type: 'jpeg', quality: 80 });
        const picks = process.env.ZB_PICKS ? [-0.8, -0.4, 0, 0.4, 0.8].flatMap((u) => [0.5, 0.1, -0.3].map((v) => [u, v])) : null;
        const t0 = Date.now();
        const r = await p.evaluate((o) => window.__sceneAudit(o), { centre: [S[0], S[1]], radius: RADIUS, picks });
        r.site = site; r.tier = tier; r.lod = lod; r.view = S; r.secs = (Date.now() - t0) / 1000;
        report.runs[`${tier}_${site}_${lod}`] = r;
        const n = (k) => (Array.isArray(r[k]) ? r[k].length : 0);
        console.log(`${tier} ${site} ${lod}: ${r.stats.owners} owners ${r.stats.tris} tris ${r.stats.views} views ${r.secs}s | occl ${n('occluders')} helpers ${n('helpersVisible')} zfight ${n('zfight')} back ${n('backfaces')} mirror ${n('mirrored')} nflip ${n('normalsFlipped')} openCasters ${r.shadow.openCasters.length} dup ${n('duplicates')} degen ${n('degenerate')} mat ${n('materials')} float ${n('floating')} scale ${n('scale')} lod ${n('lod')} gaps ${n('groundGaps')} flatFacades ${n('flatFacades')}${r.stats.unreadable.length ? ' UNREADABLE ' + r.stats.unreadable.length : ''}${r.stats.truncated ? ' TRUNC ' + r.stats.truncated : ''}`);
        if (lod === 'near') {
          // the camera's own view of the site, kept so the report's crops can be taken from it
          report.runs[`${tier}_${site}_${lod}`].camera = await p.evaluate(() => { const c = window.__zb.camera; return { pos: c.position.toArray(), proj: c.projectionMatrix.toArray(), inv: c.matrixWorldInverse.toArray() }; });
        }
      }
    }
    report.edgeOwners = report.edgeOwners || {};
    report.edgeOwners[tier] = await p.evaluate(() => (window.__zbEdgeOwners || []).slice());
    if (SHOTS) await shots(p, tier);
    report.errors = (report.errors || []).concat(errs.map((e) => tier + ': ' + e));
  } finally {
    await b.close();
  }
}
fs.writeFileSync(OUTF, JSON.stringify(report));
console.log('wrote', OUTF);

// screenshots of the worst cases: the camera stands off the case along its normal and looks at it
async function shots(p, tier) {
  const dir = path.join(path.dirname(OUTF), 'shots'); fs.mkdirSync(dir, { recursive: true });
  const cases = worst(report, tier, SHOTS).filter((c) => c.from || process.env.ZB_SHOTS_ALL);
  for (const c of cases) {
    const at = c.at; const n = c.nrm || null; const from = c.from || null;
    await p.evaluate(([at, n, from]) => {
      const z = window.__zb;
      let cam;
      if (from) cam = from;
      else if (!n) cam = [at[0] + 6, Math.max(1.6, at[1] + 1), at[2] + 6];
      else if (n && Math.abs(n[1]) < 0.8) cam = [at[0] + n[0] * 5, Math.max(1.6, at[1] + n[1] * 5), at[2] + n[2] * 5];
      else cam = [at[0] + 4, Math.max(1.6, at[1] + 2.5), at[2] + 4];
      z.playerPos.set(cam[0], 0.12, cam[2]); z.cameraInitialized = false; z.debugCam(cam, at, 50);
    }, [at, n, from]);
    // go to the case's site first, so what streams in round it is there, then to the viewpoint
    await W(3500);
    c.shot = path.join(dir, `${tier}_${c.cat}_${c.rank}.jpg`);
    await p.screenshot({ path: c.shot, type: 'jpeg', quality: 82, clip: { x: 320, y: 150, width: 640, height: 500 } });
  }
  report.shots = (report.shots || []).concat(cases);
}

export function worst(rep, tier, n) {
  const out = [];
  const runs = Object.values(rep.runs).filter((r) => r.tier === tier && r.lod === 'near');
  const take = (cat, list, score) => { const seen = new Set(); list.sort((a, b) => score(b) - score(a)); let k = 0; for (const x of list) { const key = (x.what || x.front || x.a) + Math.round(x.at[0]) + Math.round(x.at[2]); if (seen.has(key)) continue; seen.add(key); out.push({ cat, rank: ++k, ...x }); if (k >= n) break; } };
  const all = (k) => runs.flatMap((r) => (r[k] || []).map((x) => ({ ...x, site: r.site })));
  take('occluder', all('occluders'), (x) => x.covered * x.frontArea);
  take('flatfacade', all('flatFacades'), (x) => x.area);
  take('zfight', all('zfight'), (x) => x.area);
  take('backface', all('backfaces'), (x) => x.backRays);
  take('opencaster', runs.flatMap((r) => r.shadow.openCasters.map((x) => ({ ...x, site: r.site }))), (x) => x.openWallArea * (x.double ? 2 : 1));
  take('floating', all('floating'), (x) => x.gap || x.sunk || 0);
  take('groundgap', all('groundGaps'), (x) => x.worst * x.gaps);
  return out;
}
