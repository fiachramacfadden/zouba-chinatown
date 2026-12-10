// T-pose gate: fails if anyone within 30 m of the camera, the player included, is drawn without their
// animation for more than a second: upper arms within 40 degrees of horizontal (a T- or A-pose), or all four arm
// bones still at the bind pose. The probe is tools/gates/tpose_probe.js; it samples every 250 ms.
// Looked at, on the high tier, where people are hidden and shown again in play:
//   start      the spawn, as the game opens
//   pagoda     Pagoda St (the framematch v04 view), the busiest street
//   lookaway   the same view after looking away for 6 s (everyone off screen is hidden, then shown again)
//   car        getting into the nearest car, driving off screen for a moment, and getting out again
//   hideshow   the player hidden for 5 s and shown again (cutscenes and the bus cabin camera do this)
//   maxwell    Maxwell hall from the Tian Tian stall (the ordering teleport; the hall's people come in on approach)
// Before the real check it puts one person into their bind pose on purpose and fails if the probe does not
// see them: a check that cannot see is no check.
//   node tools/gates/tpose.mjs          ZB_TIER=high (default)   ZB_SITES=start,pagoda,... (default all)
import { CHROME, ANGLE, url, outDir } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const OUT = outDir('gates/tpose');
const PROBE = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'tpose_probe.js'), 'utf8');
const tier = process.env.ZB_TIER || 'high';
const SITES = (process.env.ZB_SITES || 'start,pagoda,lookaway,car,hideshow,maxwell,control').split(',');
const DIST = 30, STEP = 250, HOLD = 1000;
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const V04 = [[52.967, 1.6, 290.645], [27.13, 5.378, 275.398], 42.389];

const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--window-size=1280,800', ...ANGLE] });
let fail = 0;
const ok = (c, msg) => { console.log(`${c ? 'PASS' : 'FAIL'} ${msg}`); if (!c) fail++; };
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
  await p.evaluate(PROBE);

  // Sample for ms; returns everyone flagged for longer than HOLD (by person), with what was seen.
  const watch = async (site, ms, exclude = []) => {
    const run = new Map(), bad = new Map();
    let seen = 0, playerSeen = false;
    for (let t = 0; t < ms; t += STEP) {
      const r = await p.evaluate((d) => window.__tposeAudit(d), DIST);
      seen = Math.max(seen, r.people.length);
      const now = Date.now();
      const flagged = new Set();
      for (const x of r.people) {
        if (x.player) playerSeen = true;
        if (!x.flag || exclude.includes(x.id)) continue;
        flagged.add(x.id);
        if (!run.has(x.id)) run.set(x.id, now);
        if (now - run.get(x.id) > HOLD && !bad.has(x.id)) {
          bad.set(x.id, x);
          // a close-up of the first one at this site, for the record
          if (bad.size === 1 && x.scr) {
            const s = Math.round(Math.max(160, Math.min(420, 2600 / Math.max(2, x.d))));
            const cx = Math.max(0, Math.min(1280 - s, x.scr[0] - s / 2)), cy = Math.max(0, Math.min(800 - s, x.scr[1] - s / 2));
            await p.screenshot({ path: `${OUT}/${tier}_${site}_flagged.jpg`, type: 'jpeg', quality: 88, clip: { x: cx, y: cy, width: s, height: s } }).catch(() => {});
          }
        }
      }
      for (const id of [...run.keys()]) if (!flagged.has(id)) run.delete(id);
      await W(STEP);
    }
    await p.screenshot({ path: `${OUT}/${tier}_${site}.jpg`, type: 'jpeg', quality: 82 });
    const list = [...bad.values()];
    console.log(`  ${site}: up to ${seen} people within ${DIST} m, player ${playerSeen ? 'seen' : 'not in range'}`);
    for (const x of list) console.log(`    ${x.player ? 'PLAYER' : x.name} ${x.id} at ${JSON.stringify(x.at)}, ${x.d} m: ${x.flag} (arm angles ${JSON.stringify(x.ang)}, ${x.rest} arm bones at rest)`);
    return { list, seen };
  };
  const cam = (args) => p.evaluate((a) => { const z = window.__zb; if (a) { z.playerPos.set(a[0][0], 0.12, a[0][2]); z.cameraInitialized = false; } z.debugCam(...(a || [null])); }, args);

  for (const site of SITES) {
    if (site === 'start') {
      await W(4000);
      const r = await watch(site, 20000);
      ok(!r.list.length, `${site}: nobody unanimated for over ${HOLD / 1000} s`);
    } else if (site === 'pagoda') {
      await cam(V04);
      await W(5000);
      const r = await watch(site, 20000);
      ok(!r.list.length, `${site}: nobody unanimated for over ${HOLD / 1000} s`);
    } else if (site === 'lookaway') {
      await cam(V04);
      await W(2000);
      await cam([V04[0], [V04[0][0] * 2 - V04[1][0], V04[1][1], V04[0][2] * 2 - V04[1][2]], V04[2]]);
      await W(6000);
      await cam(V04);
      const r = await watch(site, 8000);
      ok(!r.list.length, `${site}: nobody unanimated for over ${HOLD / 1000} s after looking back`);
    } else if (site === 'car') {
      await cam(null);
      // as the story test does: walk up to the blue taxi and get in
      const id = await p.evaluate(() => { const id = 'car-blue-taxi'; window.__prog.tp(id, 2.6); return id; });
      await W(2500);
      await p.evaluate((id) => window.__zb.enterVehicle(id), id);
      await W(5000);
      const inCar = await p.evaluate(() => !!window.__zb.activeVehicle);
      const r1 = await watch(site + '_in', 4000);
      await p.evaluate(() => window.__zb.exitVehicle());
      await W(2500);
      const r2 = await watch(site + '_out', 8000);
      ok(!!id && inCar, `${site}: got into ${id || 'no car'}`);
      ok(!r1.list.length && !r2.list.length, `${site}: nobody unanimated for over ${HOLD / 1000} s while in the car or after getting out`);
    } else if (site === 'hideshow') {
      await p.evaluate(() => { const z = window.__zb; if (z.activeVehicle) z.exitVehicle(true); z.playerRoot.visible = false; });
      await W(5000);
      await p.evaluate(() => { window.__zb.playerRoot.visible = true; });
      const r = await watch(site, 6000);
      ok(!r.list.length, `${site}: the player and everyone near animated after the player is shown again`);
    } else if (site === 'maxwell') {
      await cam(null);
      await p.evaluate(() => { window.__prog.learn('nihao', 'zaijian', 'jifan'); window.__prog.order.tp('tiantian'); });
      await p.waitForFunction('!!window.__zb.mxDressing && window.__zb.mxDressing.ready', { timeout: 120000, polling: 500 }).catch(() => {});
      await W(5000);
      const r = await watch(site, 20000);
      ok(!r.list.length, `${site}: nobody unanimated for over ${HOLD / 1000} s`);
    } else if (site === 'control') {
      // the control, on Pagoda St (plenty of walkers): one person put into their bind pose on purpose must be found
      await cam(V04);
      await W(4000);
      const ctl = await p.evaluate((d) => {
        const z = window.__zb, cp = z.camera.position;
        const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
        const under = (o, r) => { for (let q = o; q; q = q.parent) if (q === r) return true; return false; };
        let best = null, bd = d * 0.8;
        const wp = cp.clone();
        z.scene.traverse((m) => {
          if (!m.isSkinnedMesh || !m.skeleton?.bones.length || !shown(m) || under(m, z.playerRoot)) return;
          const dd = m.skeleton.bones[0].getWorldPosition(wp).distanceTo(cp);
          if (dd < bd) { bd = dd; best = m; }
        });
        if (!best) return null;
        // held in the bind pose just before it is drawn, every frame: after the animation and any arm layer on top
        const sk = best.skeleton;
        best.onBeforeRender = () => sk.pose();
        sk.pose();
        return sk.bones[0].uuid.slice(0, 8);
      }, DIST);
      if (!ctl) ok(false, 'control: nobody near enough to pose');
      else {
        const c = await watch('control', 2500);
        ok(c.list.some((x) => x.id === ctl), `control: the person put into the bind pose on purpose (${ctl}) is seen`);
      }
    }
  }
  ok(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
} finally {
  await b.close();
}
console.log(fail ? `${fail} check(s) failed` : 'all passed');
process.exit(fail ? 1 : 0);
