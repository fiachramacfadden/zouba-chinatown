// Headless handling tests for the car model (no browser): launch, braking, steady cornering, a handbrake
// turn, a powerslide, a step steer and a slalom for every vehicle class, on flat dry or wet ground.
//   npx tsx scripts/drive-sim.ts [out.json] [class|all] [wet]

import { CarPhysics } from '../src/game/drive/carPhysics';
import { VEHICLE_SPECS } from '../src/game/drive/vehicleSpecs';
(globalThis as any).performance ??= { now: () => 0 };
const host: any = { solidAt: () => 0 };
const DT = 1 / 120;
const I = (throttle = 0, brake = 0, steer = 0, handbrake = false) => ({ throttle, brake, steer, handbrake });
const beta = (c: CarPhysics) => (c.speed > 2 ? Math.atan2(c.s.vLat + c.s.w * c.dyn.wheels[2].z, Math.abs(c.s.vLong)) : 0);
const out: any = {};
const only = process.argv[3];
const wet = process.argv[4] === 'wet';
for (const cls of Object.keys(VEHICLE_SPECS) as (keyof typeof VEHICLE_SPECS)[]) {
  if (only && only !== 'all' && cls !== only) continue;
  const sp = VEHICLE_SPECS[cls];
  const mk = () => { const c = new CarPhysics(sp, 0, 0, 0); if (wet) c.surface = 0.78; return c; };
  const r: any = { drv: sp.drive };
  let c = mk();
  let t = 0, t100 = -1, t50 = -1, maxSpin = 0;
  for (; t < 90; t += DT) { c.step(DT, I(1), host); maxSpin = Math.max(maxSpin, c.s.wheelspin); if (t50 < 0 && c.speed >= 50 / 3.6) t50 = t; if (t100 < 0 && c.speed >= 100 / 3.6) t100 = t; }
  r.t0_50 = +t50.toFixed(2); r.t0_100 = +t100.toFixed(2); r.topKmh = +(c.speed * 3.6).toFixed(0); r.topGear = c.s.gear;
  for (const v0 of [50, 100]) {
    c = mk();
    for (t = 0; t < 90 && c.speed < v0 / 3.6; t += DT) c.step(DT, I(1), host);
    if (c.speed < v0 / 3.6 - 0.5) { r['brake' + v0] = null; continue; }
    const z0 = c.s.z; let n = 0;
    while (c.speed > 0.1 && n++ < 4000) c.step(DT, I(0, 1), host);
    r['brake' + v0] = +(c.s.z - z0).toFixed(1);
  }
  for (const kmh of [30, 60, 90]) {
    c = mk();
    const vt = kmh / 3.6;
    for (t = 0; t < 60 && c.speed < vt; t += DT) c.step(DT, I(1), host);
    let ws = 0, vs = 0, n = 0, bs = 0;
    for (let i = 0; i < 1200; i++) { c.step(DT, I(Math.max(0, Math.min(1, (vt - c.speed) * 0.6 + 0.15)), 0, 1), host); if (i >= 720) { ws += c.s.w; vs += c.speed; bs += beta(c); n++; } }
    r['R' + kmh] = +(vs / ws).toFixed(1); r['g' + kmh] = +((vs / n) * (ws / n) / 9.81).toFixed(2); r['b' + kmh] = +((bs / n) * 57.3).toFixed(1);
  }
  // handbrake slide at 60 km/h: steer + handbrake 0.8 s, then hands off with part throttle; time until settled
  c = mk();
  for (t = 0; t < 60 && c.speed < 60 / 3.6; t += DT) c.step(DT, I(1), host);
  let maxB = 0;
  for (let i = 0; i < 96; i++) { c.step(DT, I(0, 0, 1, true), host); maxB = Math.max(maxB, Math.abs(beta(c))); }
  let rec = -1, calm = 0; const vAfter = c.speed;
  for (let i = 0; i < 1200; i++) {
    c.step(DT, I(0.6, 0, 0), host);
    const b = Math.abs(beta(c));
    maxB = Math.max(maxB, b);
    if (b < 0.05 && Math.abs(c.s.w) < 0.06) { if (++calm > 24 && rec < 0) rec = (i - 24) * DT; } else calm = 0;
  }
  r.hbMaxB = +(maxB * 57.3).toFixed(0); r.hbRec = +rec.toFixed(2); r.hbTurn = +(c.s.h * 57.3).toFixed(0); r.hbV = +(vAfter * 3.6).toFixed(0);
  // powerslide: 50 km/h, full steer + full throttle for 4 s: max and mean slip angle, did it spin (heading change vs path)
  c = mk();
  for (t = 0; t < 60 && c.speed < 50 / 3.6; t += DT) c.step(DT, I(1), host);
  let pm = 0, pa = 0, pn = 0, spun = false;
  for (let i = 0; i < 480; i++) { c.step(DT, I(1, 0, 1), host); const b = Math.abs(beta(c)); pm = Math.max(pm, b); if (i > 180) { pa += b; pn++; } if (c.s.vLong < 0) spun = true; }
  r.psMax = +(pm * 57.3).toFixed(0); r.psMean = +((pa / pn) * 57.3).toFixed(0); r.psSpin = spun ? 'SPIN' : 'ok'; r.psV = +(c.speed * 3.6).toFixed(0);
  let rec2 = -1; calm = 0;
  for (let i = 0; i < 720; i++) { c.step(DT, I(0.3, 0, 0), host); const b = Math.abs(beta(c)); if (b < 0.05 && Math.abs(c.s.w) < 0.06) { if (++calm > 24 && rec2 < 0) rec2 = (i - 24) * DT; } else calm = 0; }
  r.psRec = +rec2.toFixed(2);
  // step steer at 60 km/h: time to 90% of the settled yaw rate, overshoot
  c = mk();
  for (t = 0; t < 60 && c.speed < 60 / 3.6; t += DT) c.step(DT, I(1), host);
  const ws2: number[] = [];
  for (let i = 0; i < 360; i++) { c.step(DT, I(0.3, 0, 0.5), host); ws2.push(c.s.w); }
  const wEnd = ws2.slice(-60).reduce((a, b) => a + b, 0) / 60; const wPk = Math.max(...ws2);
  r.stT90 = +((ws2.findIndex((x) => x >= 0.9 * wEnd) + 1) * DT).toFixed(2); r.stOver = +((wPk / wEnd - 1) * 100).toFixed(0);
  // slalom: cones 18 m apart, constant throttle hold at each speed; fastest speed that keeps |lateral error| small and no spin
  let best = 0;
  for (let kmh = 30; kmh <= 120; kmh += 5) {
    c = mk(); const vt = kmh / 3.6;
    for (t = 0; t < 60 && c.speed < vt; t += DT) c.step(DT, I(1), host);
    const z0 = c.s.z; let okRun = true, maxB2 = 0, amp = 0;
    for (let i = 0; i < 120 * 8; i++) {
      const zz = c.s.z - z0; const want = 1.6 * Math.sin((zz / 36) * 2 * Math.PI); // +x is left
      const ahead = 1.6 * Math.sin(((zz + c.speed * 0.35) / 36) * 2 * Math.PI);
      const err = ahead - (c.s.x + Math.sin(c.s.h) * c.speed * 0.35);
      const st = Math.max(-1, Math.min(1, err * 0.9));
      c.step(DT, I(Math.max(0, Math.min(1, (vt - c.speed) * 0.6 + 0.2)), 0, st), host);
      maxB2 = Math.max(maxB2, Math.abs(beta(c))); if (zz > 40) amp = Math.max(amp, Math.abs(c.s.x - want));
      if (c.s.vLong < 2 || Math.abs(c.s.x) > 6) { okRun = false; break; }
    }
    if (okRun && amp < 1.2 && maxB2 < 0.35) best = kmh; else if (kmh > best + 10) break;
  }
  r.slalom = best;
  out[cls] = r;
}
console.table(out);
import('fs').then((fs) => fs.writeFileSync(process.argv[2] || 'new.json', JSON.stringify(out, null, 1)));
