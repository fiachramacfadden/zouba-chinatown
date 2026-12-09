// The Blender taxi in the running game street: loads ?heroTaxi=1 in headless Chromium, waits for the fleet,
// stands the player beside the parked blue taxi, and saves screenshots plus the level statistics.
//   npm run build && npm run test:serve
//   ZB_URL=http://localhost:8080 node tools/vehicles/blender/gameshot.mjs <out dir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // the machine's global Playwright
import fs from 'node:fs';
const OUT = process.argv[2] ?? 'out/herocar_game';
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.ZB_URL ?? 'http://localhost:8080';
const W = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const logs = [];
p.on('console', (m) => { const t = m.text(); if (/hero|error|KTX|glb/i.test(t)) logs.push(`[${m.type()}] ${t.slice(0, 240)}`); });
p.on('pageerror', (e) => logs.push('[pageerror] ' + e.message.slice(0, 240)));
const t0 = Date.now();
await p.goto(`${BASE}/?skipTitle&heroTaxi=1`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await p.evaluate(() => window.__skipTitle && window.__skipTitle());
const TAXI = () => window.__zb?.spots?.find((s) => s.spot.id === 'car-blue-taxi' && s.vehicleState?.group?.userData?.heroTaxi);
await p.waitForFunction(TAXI, null, { timeout: 1500000, polling: 1000 });
console.log('parked hero taxi after', ((Date.now() - t0) / 1000).toFixed(0), 's');
await p.waitForFunction(() => !!document.getElementById('opening-card'), null, { timeout: 120000 }).catch(() => {});
await p.keyboard.press('Enter');
await W(2000);
await p.waitForFunction(() => window.__heroTaxi && window.__heroTaxi.stats()[0] !== null, null, { timeout: 600000, polling: 1000 }).catch(() => {});
const stats = await p.evaluate(() => window.__heroTaxi && window.__heroTaxi.stats());
console.log('levels', JSON.stringify(stats));
const shots = [[3.2, 1.2, 'beside'], [2.6, 4.2, 'front_quarter'], [2.4, -4.4, 'rear_quarter']];
for (const [lx, lz, name] of shots) {
  await p.evaluate(([lx, lz]) => {
    const z = window.__zb, sp = z.spots.find((s) => s.spot.id === 'car-blue-taxi'), g = sp.vehicleState.group, h = g.rotation.y;
    const x = g.position.x + lx * Math.cos(h) + lz * Math.sin(h), zz = g.position.z - lx * Math.sin(h) + lz * Math.cos(h);
    z.playerPos.set(x, 0.1, zz); z.playerYaw = Math.atan2(g.position.x - x, g.position.z - zz); z.camYawOffset = 0; z.cameraInitialized = false;
  }, [lx, lz]);
  await W(6000);
  const lv = await p.evaluate(() => window.__zb.spots.find((s) => s.spot.id === 'car-blue-taxi').vehicleState.group.userData.heroLevel);
  await p.screenshot({ path: `${OUT}/${name}.png` });
  console.log(name, 'level', lv);
}
const info = await p.evaluate(() => { const r = window.__zb.renderer.info; return { calls: r.render.calls, triangles: r.render.triangles, textures: r.memory.textures, geometries: r.memory.geometries }; });
console.log('renderer', JSON.stringify(info));
fs.writeFileSync(`${OUT}/log.txt`, logs.join('\n'));
console.log(logs.slice(0, 20).join('\n'));
await b.close();
