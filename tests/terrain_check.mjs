// Terrain check on a machine with a GPU (the cloud build machines have none).
//
//   npm i --no-save puppeteer-core
//   npm run dev                                   # or serve dist/
//   URL=http://localhost:5173 CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
//     node tests/terrain_check.mjs [outdir]
//
// Writes screenshots and terrain_check.json to outdir (default tests/out/terrain):
//   annsiang_from_sbr   looking up Ann Siang Hill from South Bridge Rd (the climb should be obvious)
//   annsiang_park_steps the Ann Siang Hill Park steps (OSM way 746726530, 39 steps)
//   club_st_up          Club St from Cross St end, climbing to the Ann Siang junction
//   pearls_hill         Park Crescent and the Pearl's Hill bank
//   duxton_plain        Duxton Plain Park from Neil Rd
//   erskine_rd          Erskine Rd sloping up from Maxwell Rd
//   car_climb_*         a car driven up Club St (frames + its height, pitch and speed)
// plus the window.__zbTerrain.probe() float/burial report at each view. Exits 1 when the probe
// finds anything floating or buried by more than 5 cm (15 cm for moving actors), or the car does
// not climb.
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const URL = process.env.URL || 'http://localhost:5173';
const CHROME = process.env.CHROME || process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/bin/google-chrome';
const OUT = process.argv[2] || 'tests/out/terrain';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// game frame: x WEST, z NORTH (metres), origin South Bridge Rd / Maxwell Rd / Neil Rd
const VIEWS = [
  { n: 'annsiang_from_sbr', cam: [-50, 84], eye: 1.7, look: [-108, 57], ly: 2.0 },
  { n: 'annsiang_park_steps', cam: [-214, -100], eye: 1.7, look: [-190, -80], ly: 2.0 },
  { n: 'club_st_up', cam: [-201, 166], eye: 1.7, look: [-143, 108], ly: 2.0 },
  { n: 'pearls_hill', cam: [255, 285], eye: 1.7, look: [300, 360], ly: 4 },
  { n: 'duxton_plain', cam: [262, -168], eye: 1.7, look: [357, -102], ly: 2.0 },
  { n: 'erskine_rd', cam: [-33, 50], eye: 1.7, look: [-100, -70], ly: 2.0 },
  { n: 'overview_annsiang', cam: [20, 140], eye: 40, look: [-170, 0], ly: 0 },
];

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,800'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 300)));
page.on('console', (m) => { if (/\[terrain\]/.test(m.text())) console.log('page:', m.text()); });
await page.goto(`${URL.replace(/\/$/, '')}/?skipTitle`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction('!!window.__zb', { timeout: 90000, polling: 250 });
await page.evaluate(() => window.__skipTitle && window.__skipTitle());
await page.waitForFunction('!!window.__zbTerrain', { timeout: 180000, polling: 500 }).catch(() => {});
const report = { url: URL, terrain: await page.evaluate(() => window.__zbTerrain ? { stats: window.__zbTerrain.stats, flights: window.__zbTerrain.flights.length } : null), views: [], car: null, errors };
if (!report.terrain) {
  console.error('window.__zbTerrain never appeared: the relief did not load or the drape failed (see the console).');
}
await wait(6000);

let fail = 0;
for (const v of VIEWS) {
  const info = await page.evaluate((v) => {
    const z = window.__zb;
    const f = (x, zz) => z.city.getWalkableFloorY(x, zz);
    z.playerPos.set(v.cam[0], f(v.cam[0], v.cam[1]), v.cam[1]);
    window.__shotCam = { cx: v.cam[0], cy: f(v.cam[0], v.cam[1]) + v.eye, cz: v.cam[1], lx: v.look[0], ly: f(v.look[0], v.look[1]) + v.ly, lz: v.look[1] };
    if (!z.__shotPatched) {
      z.__shotPatched = true;
      const orig = z.camRig.onFoot.bind(z.camRig);
      z.camRig.onFoot = (a, c) => {
        orig(a, c);
        const s = window.__shotCam;
        if (s) { z.camera.position.set(s.cx, s.cy, s.cz); z.camera.lookAt(s.lx, s.ly, s.lz); z.camera.updateMatrixWorld(); }
      };
    }
    if (z.playerModel) z.playerModel.visible = false;
    for (const el of document.querySelectorAll('#head-card,#context-bubble,#learn-tag,#lesson-card')) el.style.visibility = 'hidden';
    const T = window.__zbTerrain;
    return { floorCam: f(v.cam[0], v.cam[1]), floorLook: f(v.look[0], v.look[1]), groundCam: T ? T.heightAt(v.cam[0], v.cam[1]) : null, groundLook: T ? T.heightAt(v.look[0], v.look[1]) : null };
  }, v);
  await wait(7000); // tiles stream in
  await page.screenshot({ path: path.join(OUT, `${v.n}.png`) });
  const probe = await page.evaluate(() => (window.__zbTerrain ? window.__zbTerrain.probe(90) : null));
  const bad = probe ? probe.worst.filter((h) => Math.abs(h.off) > (h.kind === 'vehicle' || h.kind === 'walker' ? 0.15 : 0.05)) : [];
  if (bad.length) fail++;
  report.views.push({ ...v, ...info, rise: info.floorLook - info.floorCam, probe });
  console.log(`${v.n}: floor ${info.floorCam.toFixed(2)} -> ${info.floorLook.toFixed(2)} m (${(info.floorLook - info.floorCam >= 0 ? '+' : '') + (info.floorLook - info.floorCam).toFixed(2)}), probe problems ${probe ? probe.problems : 'n/a'}`);
  for (const h of bad.slice(0, 6)) console.log(`   ${h.kind} ${h.name} at (${h.x}, ${h.z}) off ${h.off} m`);
}

// ---- a car up Club St: from the Cross St end to the Ann Siang junction
await page.evaluate(() => { window.__shotCam = null; });
const carStart = await page.evaluate(() => {
  const z = window.__zb;
  const inst = z.spots.find((s) => s.vehicleState && !s.bus);
  if (!inst) return null;
  const vs = inst.vehicleState;
  const [ax, az, bx, bz] = [-200.66, 164.38, -143.68, 108.27];
  vs.heading = Math.atan2(bx - ax, bz - az);
  vs.group.position.set(ax + (bx - ax) * 0.05, 0.04, az + (bz - az) * 0.05);
  vs.group.rotation.y = vs.heading;
  z.playerPos.set(ax + 3, z.city.getWalkableFloorY(ax + 3, az), az);
  z.enterVehicle(inst.spot.id);
  return inst.spot.id;
});
if (carStart) {
  await wait(4000); // climb-in animation
  const samples = [];
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 8; i++) {
    await wait(700);
    const s = await page.evaluate(() => {
      const z = window.__zb, v = z.activeVehicle && z.activeVehicle.vehicleState, d = window.__zbDrive;
      if (!v) return null;
      const g = v.group;
      return { x: g.position.x, y: g.position.y, z: g.position.z, pitch: g.rotation.x, roll: g.rotation.z, ground: window.__zbTerrain ? window.__zbTerrain.heightAt(g.position.x, g.position.z) : null, speed: d ? d.speed : v.speed };
    });
    samples.push(s);
    if (i % 3 === 2) await page.screenshot({ path: path.join(OUT, `car_climb_${i}.png`) });
  }
  await page.keyboard.up('KeyW');
  // let go on the slope: with no pedal the car should hold or creep back, never run on uphill
  await wait(2500);
  const after = await page.evaluate(() => { const v = window.__zb.activeVehicle?.vehicleState; return v ? { x: v.group.position.x, z: v.group.position.z, speed: v.speed } : null; });
  const ok = samples.filter(Boolean);
  const climbed = ok.length > 1 ? ok[ok.length - 1].y - ok[0].y : 0;
  const bodyOff = ok.map((s) => s.y - s.ground);
  report.car = { id: carStart, samples, after, climbed, bodyOffMin: Math.min(...bodyOff), bodyOffMax: Math.max(...bodyOff) };
  console.log(`car up Club St: climbed ${climbed.toFixed(2)} m over ${ok.length} samples; body above ground ${Math.min(...bodyOff).toFixed(2)}..${Math.max(...bodyOff).toFixed(2)} m; pitch ${ok.map((s) => s.pitch.toFixed(3)).join(' ')}`);
  if (!(climbed > 0.5)) { console.log('   FAIL: the car did not climb'); fail++; }
  if (Math.min(...bodyOff) < -0.05 || Math.max(...bodyOff) > 0.5) { console.log('   FAIL: the car body left the road'); fail++; }
} else console.log('car climb: no parked car to take');

fs.writeFileSync(path.join(OUT, 'terrain_check.json'), JSON.stringify(report, null, 1));
console.log(`page errors: ${errors.length ? errors.slice(0, 5).join(' | ') : 'none'}`);
console.log(`wrote ${OUT}; ${fail ? fail + ' check(s) failed' : 'all checks passed'}`);
await browser.close();
process.exit(fail ? 1 : 0);
