// For every vehicle kind: stand next to it, check the centred "F" prompt over the player's head,
// press F, and assert the player ends up driving it (door + driver pulled out, no quiz).
import { CHROME, ANGLE, url, outDir } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const OUT = outDir('gates/jack_all');
fs.mkdirSync(OUT, { recursive: true });
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.argv[2];
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 800 });
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message.slice(0, 300)));
await p.goto(url('skipTitle'), { waitUntil: 'domcontentloaded' });
await p.evaluate(() => window.__skipTitle && window.__skipTitle());
await W(14000);
const ev = (js) => p.evaluate(js);
await p.waitForFunction(`!!document.getElementById('opening-card')`, { timeout: 60000, polling: 250 }).catch(() => {});
await p.keyboard.press('Enter'); // OK 黄老师's 走 card (the opening; there is no head card any more) await W(1500);

// Put the player at a local offset (lx right(+x)/left, lz forward) from a vehicle group.
const PLACE = `window.__place = (g, lx, lz) => { const z = window.__zb; const h = g.rotation.y; const x = g.position.x + lx * Math.cos(h) + lz * Math.sin(h); const zz = g.position.z - lx * Math.sin(h) + lz * Math.cos(h); z.playerPos.set(x, 0.1, zz); z.playerYaw = Math.atan2(g.position.x - x, g.position.z - zz); z.camYawOffset = 0; z.cameraInitialized = false; return [x.toFixed(1), zz.toFixed(1)]; }`;
await ev(PLACE);
// the cars come in after the hero taxi model is parsed (on by default): wait for the parked taxi to be drivable
for (let i = 0; i < 120 && !(await ev(`!!window.__zb.spots.find((s) => s.spot.id === 'car-blue-taxi')?.vehicleState`)); i++) await W(500);

const cases = [
  { name: 'parked-taxi', setup: `(() => { const z = window.__zb; const sp = z.spots.find((s) => s.spot.id === 'car-blue-taxi'); if (!sp) return 'none'; return window.__place(sp.vehicleState.group, 2.3, 0.6); })()`, expect: 'ComfortDelGro' },
  { name: 'traffic-taxi', setup: `(() => { const z = window.__zb; const pp = z.playerPos; const tv = z.trafficVehicles.filter((t) => t.taxi).sort((a, b) => Math.hypot(a.group.position.x - pp.x, a.group.position.z - pp.z) - Math.hypot(b.group.position.x - pp.x, b.group.position.z - pp.z))[0]; if (!tv) return 'none'; return window.__place(tv.group, -2.6, 0); })()` },
  { name: 'traffic-sedan', setup: `(() => { const z = window.__zb; const pp = z.playerPos; const tv = z.trafficVehicles.filter((t) => !t.taxi).sort((a, b) => Math.hypot(a.group.position.x - pp.x, a.group.position.z - pp.z) - Math.hypot(b.group.position.x - pp.x, b.group.position.z - pp.z))[0]; if (!tv) return 'none'; return window.__place(tv.group, -2.6, 0); })()` },
  { name: 'traffic-hatch', pre: async () => { console.log('spawned', await ev(`window.__zb.debugTrafficStyle('hatch')`)); await W(400); }, setup: `(() => { const z = window.__zb; const pp = z.playerPos; const tv = z.trafficVehicles.filter((t) => t.group.userData.fleetStyle === 'hatch').sort((a, b) => Math.hypot(a.group.position.x - pp.x, a.group.position.z - pp.z) - Math.hypot(b.group.position.x - pp.x, b.group.position.z - pp.z))[0]; if (!tv) return 'none'; const di = tv.group.userData.zbDoorInfo || {}; return window.__place(tv.group, -2.6, (di.hingeZ ?? 0.5) - 0.5); })()`, door: true },
  { name: 'traffic-lorry', pre: async () => { console.log('spawned', await ev(`window.__zb.debugTrafficStyle('lorry')`)); await W(400); }, setup: `(() => { const z = window.__zb; const pp = z.playerPos; const tv = z.trafficVehicles.filter((t) => t.group.userData.fleetStyle === 'lorry').sort((a, b) => Math.hypot(a.group.position.x - pp.x, a.group.position.z - pp.z) - Math.hypot(b.group.position.x - pp.x, b.group.position.z - pp.z))[0]; if (!tv) return 'none'; /* the lorry is spawned into live traffic: a taxi close behind it can be the nearer door, so other traffic within 15 m is taken off the street for this case */ const L = tv.group.position; z.spots = z.spots.filter((s) => { const g = s.vehicleState?.group; if (!g || g === tv.group || !/^traffic-car-/.test(s.spot.id) || Math.hypot(g.position.x - L.x, g.position.z - L.z) > 15) return true; g.position.set(9999, -50, 9999); return false; }); const di = tv.group.userData.zbDoorInfo || {}; return window.__place(tv.group, -2.6, (di.hingeZ ?? 0.5) - 0.5); })()`, door: true },
  { name: 'bus-single', setup: `(() => { const z = window.__zb; const bus = (z.transitBuses.find((t) => t.type === 'single' && t.dist < t.path.totalLength - 60) || z.transitBuses.find((t) => t.type === 'single')); if (!bus) return 'none'; return window.__place(bus.group, -bus.halfWid - 1.4, bus.halfLen - 1.5); })()` },
  { name: 'bus-double', setup: `(() => { const z = window.__zb; const bus = (z.transitBuses.find((t) => t.type === 'double' && t.dist < t.path.totalLength - 60) || z.transitBuses.find((t) => t.type === 'double')); if (!bus) return 'none'; return window.__place(bus.group, -bus.halfWid - 1.4, bus.halfLen - 1.5); })()` },
  { name: 'police', pre: async () => {
      await ev(`window.__zb.debugWanted(2)`);
      for (let i = 0; i < 30; i++) {
        await W(500);
        if (await ev(`window.__zb.chaos.cops.some((c) => c.active)`)) break;
      }
    }, setup: `(() => { const z = window.__zb; const c = z.chaos.cops.find((c) => c.active); if (!c) return 'none'; return window.__place(c.group, -2.4, 0); })()` },
];

const results = [];
for (const c of cases) {
  if (only && c.name !== only) continue;
  // Back on foot, no wanted level left over from the last case (except police).
  await ev(`(() => { const z = window.__zb; if (z.activeVehicle) z.exitVehicle(); })()`);
  await W(600);
  if (c.pre) await c.pre();
  const where = await ev(c.setup);
  await W(900);
  await ev(c.setup); // again, in case the vehicle kept moving
  await W(200);
  const prompt = await ev(`(() => { const el = document.getElementById('vehicle-prompt'); if (!el) return null; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { text: el.innerText.replace(/\\s+/g, ' ').trim(), cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2), w: Math.round(r.width), vis: cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.5 && r.width > 0 }; })()`);
  await p.screenshot({ path: `${OUT}/${c.name}-prompt.png` });
  await p.keyboard.press('KeyF');
  await W(400);
  const door = await ev(`(() => { const e = window.__zb.entry; if (!e || !e.door) return null; const g = e.inst.vehicleState.group; const pv = e.door.pivot; const di = g.userData.zbDoorInfo || {}; const front = Math.max(...e.inst.vehicleState.wheels.filter((w) => w.userData.front).map((w) => w.position.z)); return { style: g.userData.fleetStyle, hingeZ: +pv.position.z.toFixed(2), len: di.len && +di.len.toFixed(2), frontAxle: +front.toFixed(2), halfLen: g.userData.halfLen }; })()`);
  await p.screenshot({ path: `${OUT}/${c.name}-door.png` });
  await W(1200);
  await p.screenshot({ path: `${OUT}/${c.name}-yank.png` });
  // Real hinged doors and a pulled-out driver (am-vehicles): about 3.5 s for a car, 6 s for a bus.
  // Wait for the entry to finish (at most 8 s after F) instead of a fixed 1.6 s.
  const tEntry = Date.now();
  await p.waitForFunction(`!!window.__zb.activeVehicle && !window.__zb.entry`, { timeout: 6400, polling: 100 }).catch(() => {});
  const entryMs = 1600 + Date.now() - tEntry;
  const st = await ev(`({ inCar: !!window.__zb.activeVehicle, entry: !!window.__zb.entry, name: window.__zb.activeVehicle?.spot.name, quiz: !!(window.__prog.quiz && window.__prog.quiz()), tossed: window.__zb.tossed.length, exiting: window.__zb.exitingDrivers.length })`);
  st.entryMs = entryMs;
  await p.screenshot({ path: `${OUT}/${c.name}-driving.png` });
  // Exit with F.
  await p.keyboard.press('KeyF');
  await W(600);
  const out = await ev(`!window.__zb.activeVehicle`);
  // Park the abandoned vehicle out of the way so it can't be the nearest one in the next case.
  await ev(`(() => { const z = window.__zb; z.spots = z.spots.filter((s) => { if (!/^(traffic-car|bus|police-car)-/.test(s.spot.id)) return true; s.vehicleState.group.position.set(9999, -50, 9999); return false; }); })()`);
  const centred = prompt && Math.abs(prompt.cx - 640) < 140 && prompt.cy < 400;
  const ok = where !== 'none' && (!c.door || door?.style === c.name.slice(8)) && (!c.expect || (st.name || '').includes(c.expect)) && Boolean(prompt?.vis && centred && st.inCar && !st.entry && !st.quiz && out);
  results.push({ name: c.name, ok, where, prompt, st, exited: out, door });
  console.log(ok ? 'PASS' : 'FAIL', c.name, JSON.stringify({ where, prompt, st, exited: out, door }));
  if (c.name === 'police') await ev(`window.__zb.debugWanted(0)`);
}
console.log(errs.join('\n'));
console.log(results.every((r) => r.ok) ? 'ALL PASSED' : 'SOME FAILED');
await b.close();
process.exit(results.every((r) => r.ok) ? 0 : 1);
