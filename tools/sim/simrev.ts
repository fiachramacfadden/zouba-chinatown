import { CarPhysics } from '../../src/game/drive/carPhysics';
import { classifyVehicle } from '../../src/game/drive/vehicleSpecs';
const spec = classifyVehicle({ id: 'traffic-car-1' } as any);
for (const pw of [1, 0.28]) for (const steer of [0, 1]) {
  const c = new CarPhysics(spec, 0, 0, 0); c.dmgPower = pw;
  const host = { solidAt: () => 0 as const };
  for (let i = 0; i < 66; i++) c.step(1 / 60, { throttle: 0, brake: 1, steer, handbrake: false }, host);
  const rev = Math.hypot(c.s.x, c.s.z);
  const c2 = new CarPhysics(spec, 0, 0, 0); c2.dmgPower = pw;
  for (let i = 0; i < 150; i++) c2.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false }, host);
  console.log({ pw, steer, rev1_1s: rev.toFixed(2), fwdSpeed2_5s: c2.speed.toFixed(2), accel: spec.accel });
}
