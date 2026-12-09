// Stand-ins and floating props: fails if any known stand-in is in the scene, or anything hangs in the air.
//   balls     plain spheres / ellipsoids in poultry colours (the old yellow-ball chickens, brown-ball ducks)
//   cards     a flat fridge front: a fridge-sized picture on the face of a fridge-sized box, no inside behind a door
//   discs     bare disc tables: a flat, untextured, one-colour horizontal disc 55-160 cm across
//   floating  signboards, lanterns, props (any part) with nothing within 10 cm: no bracket, wire, pole, wall or
//             floor holding it, directly or through the parts it touches
// Looked at in the Maxwell hall (from the Tian Tian stall), on Pagoda St (the framematch v04 view), Smith St, Temple
// St, Trengganu St and South Bridge Rd at the Buddha Tooth Relic Temple (tools/audit/views.audit.json), on the
// high and the low tier, after the close-up dressing is up. Everything drawn within 35 m is checked, the far
// levels of detail included (whatever is visible at that moment). Before the real check the gate puts one of
// each stand-in into the scene and fails if it does not find all four: a check that cannot see is no check.
// The scene audit itself is tools/gates/standins_probe.js (runs in the page).
//   node tools/gates/standins.mjs            ZB_TIERS=high,low (default)   ZB_SITES=maxwell,pagoda,smith,temple,trengganu,btrt (default)
import { CHROME, ANGLE, url, outDir } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const OUT = outDir('gates/standins');
const PROBE = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'standins_probe.js'), 'utf8');
const TIERS = (process.env.ZB_TIERS || 'high,low').split(',');
const SITES = (process.env.ZB_SITES || 'maxwell,pagoda,smith,temple,trengganu,btrt').split(',');
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const SITE = {
  // the hall centre (chinatownGps.ts MAXWELL_CENTER_X/Z); the player is put at Tian Tian by the ordering teleport
  maxwell: { centre: [-24.5, -69.4], radius: 35, go: async (p) => p.evaluate(() => { window.__prog.learn('nihao', 'zaijian', 'jifan'); window.__prog.order.tp('tiantian'); }) },
  // Pagoda St looking east to the CBD: framematch v04 (x 52.967, z 290.645, h 1.6, yaw 120.546, pitch 7.177)
  pagoda: { centre: [40, 283], radius: 35, go: async (p) => p.evaluate(() => { const z = window.__zb; z.playerPos.set(52.967, 0.12, 290.645); z.cameraInitialized = false; z.debugCam([52.967, 1.6, 290.645], [27.13, 5.378, 275.398], 42.389); }) },
  // the other default street views (tools/audit/views.audit.json): the player stands at the view, the check
  // looks 35 m round it
  smith: view(7.5, 124, -60.5),
  temple: view(69, 225, -60),
  trengganu: view(76.3, 152.7, 29),
  // South Bridge Rd at the Buddha Tooth Relic Temple
  btrt: view(-31, 38, -74),
};
function view(x, zz, hdg) {
  const h = (hdg * Math.PI) / 180;
  return { centre: [x, zz], radius: 35, go: async (p) => p.evaluate(([x, zz, h]) => { const z = window.__zb; z.playerPos.set(x, 0.12, zz); z.cameraInitialized = false; z.debugCam([x, 1.6, zz], [x + Math.sin(h) * 10, 2.2, zz - Math.cos(h) * 10], 55); }, [x, zz, h]) };
}
let fail = 0;
const fmt = (x) => `${x.what} at ${JSON.stringify(x.at)}${x.size != null ? ' size ' + JSON.stringify(x.size) : ''}${x.diameter != null ? ' diameter ' + x.diameter : ''}${x.depthInFront != null ? ' depth in front ' + x.depthInFront : ''}${x.parts ? ' (' + x.parts + ' parts)' : ''}${x.gap != null ? ', nearest support ' + x.gap + (String(x.gap).startsWith('<') ? ' m' : '') + ' away' + (x.nearest ? ' (' + x.nearest + (x.from ? ', from ' + x.from : '') + ')' : '') : ''}`;
const report = {};
for (const tier of TIERS) {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--window-size=1280,800', ...ANGLE] });
  try {
    const p = await b.newPage();
    await p.setViewport({ width: 1280, height: 800 });
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    // (keepGeo: the hero street keeps its vertex arrays, so the check can read its walls back)
    await p.goto(url(`skipTitle&keepGeo&tier=${tier}&gfx=${tier}`), { waitUntil: 'domcontentloaded' });
    await p.waitForFunction('!!window.__zb && !!window.__prog', { timeout: 150000, polling: 250 });
    await p.evaluate(() => window.__skipTitle && window.__skipTitle());
    await p.waitForFunction(`!!document.getElementById('opening-card')`, { timeout: 120000, polling: 250 }).catch(() => {});
    await p.keyboard.press('Enter');
    await p.waitForFunction('!!window.__zb.gpuReady', { timeout: 120000, polling: 250 }).catch(() => {});
    await W(6000);
    await p.evaluate(PROBE);
    let controlled = false;
    for (const site of SITES) {
      const S = SITE[site];
      await S.go(p);
      if (site === 'maxwell') await p.waitForFunction('!!window.__zb.mxDressing && window.__zb.mxDressing.ready', { timeout: 120000, polling: 500 }).catch(() => {});
      await W(8000);
      await p.screenshot({ path: `${OUT}/${tier}_${site}.jpg`, type: 'jpeg', quality: 80 });
      if (!controlled) {
        controlled = true;
        await p.evaluate(() => window.__standinsControl());
        const c = await p.evaluate((o) => window.__standinsAudit(o), { centre: S.centre, radius: S.radius });
        await p.evaluate(() => window.__standinsControlRemove());
        const seen = {
          ball: c.balls.some((x) => /controlBall/.test(x.what)),
          disc: c.discs.some((x) => /controlDisc/.test(x.what)),
          card: c.cards.some((x) => /standinsControl/.test(x.what)),
          floating: c.floating.some((x) => /standinsControl floater/.test(x.what)),
        };
        console.log(`${tier} control (one of each stand-in put in on purpose): ${JSON.stringify(seen)}`);
        for (const [k, v] of Object.entries(seen)) if (!v) { console.log(`FAIL ${tier}: the check did not see the ${k} put in on purpose: it is blind there`); fail++; }
      }
      const t0 = Date.now();
      const r = await p.evaluate((o) => window.__standinsAudit(o), { centre: S.centre, radius: S.radius });
      report[`${tier}_${site}`] = r;
      if (r.heads) console.log(`  (info: ${r.heads} round heads on the plain far-level figures behind shop windows; not a stand-in prop)`);
      if (r.flatTops.length) console.log(`  (info: ${r.flatTops.length} coloured flat table tops on a far level, with their settings; not a stand-in)`);
      console.log(`${tier} ${site}: ${r.parts} parts, ${r.tris} triangles, ${r.skipped} effects skipped, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      if (r.unreadable.length) { fail++; console.log(`  FAIL unreadable: ${r.unreadable.length} drawn meshes keep no vertex arrays to check (${[...new Set(r.unreadable)].slice(0, 4).join(' | ')})`); }
      for (const k of ['balls', 'cards', 'discs', 'floating']) {
        const list = r[k];
        if (!list.length) { console.log(`  PASS ${k}: none`); continue; }
        fail++;
        console.log(`  FAIL ${k}: ${list.length}`);
        for (const x of list.slice(0, 25)) console.log('     ', fmt(x));
        if (list.length > 25) console.log(`      ... and ${list.length - 25} more (see ${OUT}/report.json)`);
      }
    }
    if (errs.length) { console.log(`FAIL ${tier} page errors: ${errs.slice(0, 3).join(' | ')}`); fail++; }
  } finally {
    await b.close();
  }
}
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(fail ? `FAIL standins (${fail})` : 'ALL PASSED');
process.exit(fail ? 1 : 0);
