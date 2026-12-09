// Ride an SG Bus: G at the front door, tap card, walk the aisle, E sit, the bus drives on, G bell,
// F off at an open door. Then: board again, F at the cab, the captain pulled out, drive the bus.
// Screenshots per step (frames for the clips with FRAMES=1).
import { CHROME, ANGLE, url, outDir } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const OUT = outDir('gates/bus_ride');
fs.mkdirSync(OUT, { recursive: true });
const FRAMES = process.env.FRAMES === '1';
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 800 });
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message.slice(0, 300)));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 200)); });
await p.goto(url('skipTitle'), { waitUntil: 'domcontentloaded' });
await p.evaluate(() => window.__skipTitle && window.__skipTitle());
await W(14000);
const ev = (js) => p.evaluate(js);
await p.waitForFunction(`!!document.getElementById('opening-card')`, { timeout: 60000, polling: 250 }).catch(() => {});
await p.keyboard.press('Enter'); // OK 黄老师's 走 card (the opening; there is no head card any more)
await W(1500);
let n = 0;
const shot = async (tag) => p.screenshot({ path: `${OUT}/${String(n++).padStart(3, '0')}-${tag}.png` });
const film = async (ms, tag, every = 120) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (FRAMES) await shot(tag);
    else await W(every);
  }
};
const dbg = () => ev(`window.__zb.busDebug.debug()`);
const results = [];
const check = (name, ok, info) => {
  results.push({ name, ok });
  console.log(ok ? 'PASS' : 'FAIL', name, JSON.stringify(info));
};

const pick = (type) => `(() => { const z = window.__zb; const bus = z.transitBuses.find((t) => t.type === '${type}'); if (!bus) return 'none'; z.busDebug.debugHold = bus; window.__bus = bus; return bus.group.uuid; })()`;
// Stand on the kerb by the front door (kerb side is local +x).
const atDoor = `(() => { const z = window.__zb; const bus = window.__bus; const g = bus.group; const h = g.rotation.y; const lx = bus.halfWid + 1.4, lz = bus.halfLen - 1.6; const x = g.position.x + lx * Math.cos(h) + lz * Math.sin(h); const zz = g.position.z - lx * Math.sin(h) + lz * Math.cos(h); z.playerPos.set(x, 0.1, zz); z.playerYaw = h - Math.PI / 2; z.camYawOffset = 0; z.cameraInitialized = false; return [bus.v.toFixed(2)]; })()`;

for (const type of ['double', 'single']) {
  console.log('---', type);
  // the buses come in after the car models (the hero taxi, on by default, is parsed first): wait for one
  for (let i = 0; i < 120 && (await ev(pick(type))) === 'none'; i++) await W(500);
  for (let i = 0; i < 20; i++) {
    await W(300);
    if (await ev(`window.__bus.v < 0.2`)) break;
  }
  await W(1200);
  await ev(atDoor);
  await W(1200);
  const prompt = await ev(`(() => { const el = document.getElementById('vehicle-prompt'); return el ? el.innerText.replace(/\\s+/g, ' ').trim() : null; })()`);
  await shot(`${type}-prompt`);
  check(`${type}: prompt offers ride`, /Ride the bus/.test(prompt || ''), { prompt });
  await p.keyboard.press('KeyG');
  await film(3200, `${type}-board`);
  // the boarding walk up the steps can run past the film: give it up to 4 s more to finish
  for (let i = 0; i < 20 && (await dbg())?.state === 'board'; i++) await W(200);
  let d = await dbg();
  check(`${type}: boarded`, d.riding && d.state === 'walk', d);
  // the bus may go now
  await ev(`window.__zb.busDebug.debugHold = null`);
  // walk down the aisle a little
  await p.keyboard.down('KeyW');
  await film(1500, `${type}-aisle`);
  await p.keyboard.up('KeyW');
  d = await dbg();
  check(`${type}: walked the aisle`, d.riding && d.local && d.local[2] < 3.6, d);
  // sit at the nearest free seat
  const seat = await ev(`(() => { const r = window.__zb.busDebug.ride; const plan = r.plan; const occ = new Set(); const s = plan.seats.filter((s) => s.deck === 0 && s.z < r.p.z && s.x > 0).sort((a, b) => b.z - a.z)[1]; window.__zb.busDebug.debugPlace(0.05, s.z + 0.05, 0); return [s.x, s.z]; })()`);
  await W(200);
  const p2 = await ev(`window.__zb.vehiclePrompt()`);
  await p.keyboard.press('KeyE');
  await film(1200, `${type}-sit`);
  // the sit-down animation can run past the film: up to 3 s more
  for (let i = 0; i < 15 && (await dbg())?.state === 'sitting'; i++) await W(200);
  d = await dbg();
  check(`${type}: seated`, d.state === 'seated', { d, seat, p2 });
  await film(5000, `${type}-ride`);
  d = await dbg();
  check(`${type}: bus moving with the player`, d.riding && d.state === 'seated', d);
  if (type === 'double') {
    // up the stairs to the top deck
    await p.keyboard.press('KeyE');
    await W(700);
    const st = await ev(`(() => { const r = window.__zb.busDebug.ride; const s = r.plan.stairs; window.__zb.busDebug.debugPlace((s.x0 + s.x1) / 2, s.zBottom - 0.1, 0); r.yaw = Math.PI; return s; })()`);
    await p.keyboard.down('KeyW');
    await film(2600, `${type}-stairs`);
    await p.keyboard.up('KeyW');
    d = await dbg();
    check(`${type}: top deck`, d.deck === 1, { d, st });
    await ev(`(() => { const r = window.__zb.busDebug.ride; window.__zb.busDebug.debugPlace(0.05, r.plan.L / 2 - 2.2, 1); r.yaw = 0; })()`);
    await film(2500, `${type}-upper`);
    await ev(`window.__zb.busDebug.debugPlace(0.2, 0, 0)`);
  }
  // ring the bell, wait for the doors
  await p.keyboard.press('KeyG');
  await W(300);
  d = await dbg();
  check(`${type}: bell`, d.bell, d);
  await ev(`window.__zb.busDebug.debugHold = window.__bus`);
  for (let i = 0; i < 20; i++) {
    await W(300);
    if ((await dbg()).doors > 0.9) break;
  }
  // stand by the exit door and get off
  await ev(`(() => { const r = window.__zb.busDebug.ride; const d = r.plan.doors[1]; window.__zb.busDebug.debugPlace(r.plan.W / 2 - 0.7, (d.z0 + d.z1) / 2, 0); })()`);
  await W(300);
  const p3 = await ev(`window.__zb.vehiclePrompt()`);
  await p.keyboard.press('KeyF');
  await film(2500, `${type}-alight`);
  d = await dbg();
  check(`${type}: got off`, !d.riding, { d, p3 });
  await ev(`window.__zb.busDebug.debugHold = null`);
}

// Hijack from inside: board the single-decker, walk to the cab, F.
console.log('--- hijack');
for (let i = 0; i < 120 && (await ev(pick('single'))) === 'none'; i++) await W(500);
for (let i = 0; i < 20; i++) {
  await W(300);
  if (await ev(`window.__bus.v < 0.2`)) break;
}
await W(800);
await ev(atDoor);
await W(800);
await p.keyboard.press('KeyG');
await W(3200);
await ev(`(() => { const r = window.__zb.busDebug.ride; window.__zb.busDebug.debugPlace(0.3, r.plan.L / 2 - 1.6, 0); r.yaw = 0; })()`);
await W(300);
const p4 = await ev(`window.__zb.vehiclePrompt()`);
await p.keyboard.press('KeyF');
await film(3200, 'hijack');
let st = await ev(`({ driving: !!window.__zb.activeVehicle, name: window.__zb.activeVehicle?.spot.name, ride: window.__zb.busDebug.debug(), jacked: window.__zb.tossed })`);
check('hijack: driving the bus, captain out', st.driving && /Bus/.test(st.name || '') && st.jacked.length > 0, { st, p4 });
await ev(`window.__zb.busDebug.debugHold = null`);
await p.keyboard.down('KeyW');
await film(3500, 'drive');
await p.keyboard.up('KeyW');
await p.keyboard.down('KeyS');
await film(1200, 'brake');
await p.keyboard.up('KeyS');
await film(5000, 'stop');
st = await ev(`({ ride: window.__zb.busDebug.debug(), jacked: window.__zb.tossed })`);
console.log('after', JSON.stringify(st));
console.log(errs.join('\n'));
console.log(results.every((r) => r.ok) ? 'ALL PASSED' : 'SOME FAILED');
await b.close();
process.exit(results.every((r) => r.ok) ? 0 : 1);
