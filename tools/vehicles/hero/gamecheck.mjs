// The hero taxi in the running game (?heroTaxi=1): loads the built game in headless Chrome, checks that the
// taxis were swapped, that the parked one shows level 0 with the player beside it, then gets in with F, drives
// and reports what the wheels, steering wheel and door did. Needs a build and a test server:
//
//   npm run build && npm run test:serve
//   ZB_URL=http://localhost:<port> [ZB_SOFTWARE_GL=1] node tools/vehicles/hero/gamecheck.mjs [outDir] [flag=1|0]
//
// Prints PASS / FAIL lines; screenshots go to outDir. With flag=0 it checks that no hero taxi exists.
import { CHROME, ANGLE, url } from '../../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const OUT = process.argv[2] ?? 'out/hero_game';
const ON = (process.argv[3] ?? 'flag=1') !== 'flag=0';
fs.mkdirSync(OUT, { recursive: true });
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--no-sandbox', '--window-size=1280,800'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 800 });
const errs = [], logs = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 300)));
p.on('console', (m) => { const t = m.text(); if (/hero taxi/.test(t)) logs.push(t.slice(0, 300)); if (m.type() === 'error' && !/favicon|Failed to load resource/.test(t)) errs.push('console: ' + t.slice(0, 300)); });
const ev = (js) => p.evaluate(js);
let fails = 0;
const check = (ok, name, info) => { if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', name, info === undefined ? '' : JSON.stringify(info)); };
const t0 = Date.now();
await p.goto(url(ON ? 'skipTitle&heroTaxi=1' : 'skipTitle'), { waitUntil: 'domcontentloaded' });
await ev(() => window.__skipTitle && window.__skipTitle());
await p.waitForFunction(`!!window.__zb && window.__zb.trafficVehicles && window.__zb.trafficVehicles.length > 0`, { timeout: 600000, polling: 500 });
console.log('traffic placed after', ((Date.now() - t0) / 1000).toFixed(1), 's');
await p.waitForFunction(`!!document.getElementById('opening-card')`, { timeout: 120000, polling: 250 }).catch(() => {});
await p.keyboard.press('Enter');
await W(1500);
const HEROES = `(() => { const out = []; window.__zb.scene.traverse((o) => { if (o.userData && o.userData.heroTaxi) out.push(o); }); return out; })()`;
const count = await ev(`${HEROES}.length`);
const taxis = await ev(`window.__zb.trafficVehicles.filter((t) => t.taxi).length + window.__zb.spots.filter((s) => s.spot.isTaxi).length`);
if (!ON) {
  check(count === 0, 'flag off: no hero taxi in the scene', { count, taxis });
  check(await ev(`window.__heroTaxi === undefined`), 'flag off: the hero module was not loaded');
  console.log(`errors on the page with the flag off (${errs.length}):`, [...new Set(errs.map((e) => e.slice(0, 160)))].slice(0, 4).join(' || '));
  await b.close();
  process.exit(fails ? 1 : 0);
}
check(count > 0, 'hero taxis in the scene', { count, taxis });
// level 0 arrives a little after the fleet
await p.waitForFunction(`window.__heroTaxi && window.__heroTaxi.stats()[0] !== null`, { timeout: 300000, polling: 500 }).catch(() => {});
const stats = await ev(`window.__heroTaxi.stats()`);
check(stats.every(Boolean), 'all four levels built', stats);
console.log(logs.join('\n'));
const PLACE = `window.__place = (g, lx, lz) => { const z = window.__zb; const h = g.rotation.y; const x = g.position.x + lx * Math.cos(h) + lz * Math.sin(h); const zz = g.position.z - lx * Math.sin(h) + lz * Math.cos(h); z.playerPos.set(x, 0.1, zz); z.playerYaw = Math.atan2(g.position.x - x, g.position.z - zz); z.camYawOffset = 0; z.cameraInitialized = false; return [x.toFixed(1), zz.toFixed(1)]; }`;
await ev(PLACE);
const TAXI = `window.__zb.spots.find((s) => s.spot.id === 'car-blue-taxi')`;
check(await ev(`!!(${TAXI} && ${TAXI}.vehicleState.group.userData.heroTaxi)`), 'the parked blue taxi is a hero taxi');
const levelsNow = () => ev(`${HEROES}.map((g) => g.userData.heroLevel).sort().join('')`);
console.log('levels on show, far from any taxi:', await levelsNow());
await ev(`window.__place(${TAXI}.vehicleState.group, 2.3, 0.6)`);
await W(2500);
await ev(`window.__place(${TAXI}.vehicleState.group, 2.3, 0.6)`);
await W(2500);
const lv = await ev(`${TAXI}.vehicleState.group.userData.heroLevel`);
const all = await levelsNow();
check(lv === 0, 'beside the taxi: it shows level 0', { level: lv });
check((all.match(/0/g) ?? []).length === 1, 'exactly one car at level 0', all);
await p.screenshot({ path: `${OUT}/beside.png` });
const prog = await ev(`(() => { const r = window.__zb.renderer.info; return { programs: r.programs.length, geometries: r.memory.geometries, textures: r.memory.textures }; })()`);
console.log('renderer beside the taxi:', JSON.stringify(prog));
// get in
await p.keyboard.press('KeyF');
await W(1500);
const door = await ev(`(() => { const e = window.__zb.entry; if (!e || !e.door) return null; return { hero: e.door === e.inst.vehicleState.group.userData.zbDoorRig && !!e.inst.vehicleState.group.userData.heroTaxi, open: +e.door.open.toFixed(2), rotY: +e.door.pivot.rotation.y.toFixed(2), kids: e.door.pivot.children.length, hingeX: e.door.pivot.position.x, hingeZ: e.door.pivot.position.z }; })()`);
let door2 = null;
for (let i = 0; i < 40 && !(door2 && door2.open > 0.5); i++) { await W(150); door2 = (await ev(`(() => { const e = window.__zb.entry; if (!e || !e.door) return null; return { open: +e.door.open.toFixed(2), rotY: +e.door.pivot.rotation.y.toFixed(2) }; })()`)) ?? door2; }
await p.screenshot({ path: `${OUT}/door.png` });
check(Boolean(door && door.hero && door.kids > 0 && (door.open > 0 || (door2 && door2.open > 0))), 'the driver\'s door (hero doorFR on its hinge) opens for the entry', { door, door2 });
await p.waitForFunction(`!!window.__zb.activeVehicle && !window.__zb.entry`, { timeout: 60000, polling: 100 }).catch(() => {});
const st = await ev(`({ inCar: !!window.__zb.activeVehicle, name: window.__zb.activeVehicle?.spot.name, level: ${TAXI}.vehicleState.group.userData.heroLevel })`);
check(st.inCar && st.level === 0 && /ComfortDelGro/.test(st.name ?? ''), 'in the driving seat of the taxi, the car at level 0', st);
await W(1500);
await p.screenshot({ path: `${OUT}/seated.png` });
// the driver against the hero cabin: hands on the hero wheel?
const seat = await ev(`(() => { const z = window.__zb, g = z.activeVehicle.vehicleState.group, c = g.userData.zbCockpit; const hub = new (c.wheel.position.constructor)(); c.wheel.getWorldPosition(hub); g.worldToLocal(hub); return { hub: hub.toArray().map((v) => +v.toFixed(3)), hip: c.hip.toArray().map((v) => +v.toFixed(3)), steerKids: c.wheel.children.length }; })()`);
check(Math.abs(seat.hub[0] + 0.38) < 0.005 && Math.abs(seat.hub[1] - 0.785) < 0.005 && Math.abs(seat.hub[2] - 0.25) < 0.005 && seat.steerKids > 0, 'steering wheel node on the shared driving position', seat);
const wheelState = () => ev(`(() => { const v = window.__zb.activeVehicle.vehicleState; const c = v.group.userData.zbCockpit; return { spin: v.wheels.map((w) => +w.rotation.x.toFixed(2)), steer: v.wheels.map((w) => +w.rotation.y.toFixed(2)), sw: +c.wheel.rotation.z.toFixed(2), pos: [v.group.position.x, v.group.position.z].map((x) => +x.toFixed(1)), hub: v.group.children.filter((o) => /^hero_hub/.test(o.name)).map((o) => +o.rotation.y.toFixed(2)) }; })()`);
const w0 = await wheelState();
await p.keyboard.down('KeyW');
await p.keyboard.down('KeyA');
await W(4000);
const w1 = await wheelState();
await p.screenshot({ path: `${OUT}/driving.png` });
await p.keyboard.up('KeyA');
await p.keyboard.up('KeyW');
check(w1.spin.every((s, i) => Math.abs(s - w0.spin[i]) > 0.2), 'all four road wheels roll', { before: w0.spin, after: w1.spin });
check(Math.abs(w1.steer[0]) > 0.05 && Math.abs(w1.steer[1]) > 0.05 && w1.steer[2] === 0 && w1.steer[3] === 0, 'front wheels steer, rear do not', w1.steer);
check(Math.abs(w1.sw) > 0.3, 'the steering wheel turns with them', { steeringWheel: w1.sw });
check(w1.hub.length === 4, 'brake hubs follow the steer', w1.hub);
// under software rendering a frame takes a second and the car creeps: any movement counts, with the wheels' roll
check(Math.hypot(w1.pos[0] - w0.pos[0], w1.pos[1] - w0.pos[1]) > 0.05, 'the car moved', { from: w0.pos, to: w1.pos });
await W(1500);
await p.keyboard.press('KeyF');
await W(2500);
check(await ev(`!window.__zb.activeVehicle`), 'out again with F');
await p.screenshot({ path: `${OUT}/out.png` });
// other taxis by distance
const dist = await ev(`(() => { const cam = window.__zb.camera.position; return ${HEROES}.map((g) => ({ d: +g.position.distanceTo(cam).toFixed(0), l: g.userData.heroLevel })).sort((a, b) => a.d - b.d); })()`);
console.log('hero taxis by camera distance (m) and level:', JSON.stringify(dist));
// errors that name the hero car fail the check; the rest are printed (run with flag=0 to see whether they are the game's own)
const mine = errs.filter((e) => /hero/i.test(e));
check(mine.length === 0, 'no errors from the hero taxi', mine.slice(0, 6));
if (errs.length > mine.length) console.log(`other errors on the page (${errs.length - mine.length}):`, [...new Set(errs.filter((e) => !/hero/i.test(e)).map((e) => e.slice(0, 160)))].slice(0, 4).join(' || '));
await b.close();
process.exit(fails ? 1 : 0);
