import { CarPhysics } from '../../src/game/drive/carPhysics';
import { classifyVehicle } from '../../src/game/drive/vehicleSpecs';
const spec = classifyVehicle({ id: 'traffic-car-1' } as any);
const host = { solidAt: (x: number, z: number) => ((x > -100.6 && x < -99.65 && z > -55.6 && z < -54.95) || (x < -101.1 && z > -54.9) ? 1 : 0) as any };
for (const [x0, z0, h0] of [[-97.80449120557725, -57.5543335123361, -2.725], [-99.76, -56.75, -2.985], [-99.9, -57.32, -2.985]]) {
  const c = new CarPhysics(spec, x0, z0, h0);
  const tr: string[] = [];
  for (let i = 0; i < 120; i++) { c.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false }, host); if (i % 20 === 0) tr.push(`${c.s.x.toFixed(2)},${c.s.z.toFixed(2)},${c.s.h.toFixed(2)} v${c.speed.toFixed(1)}`); }
  console.log(x0, z0, '->', tr.join(' | '));
}
{
  const c: any = new CarPhysics(spec, -99.78, -57.25, -3.10);
  console.log('hl/hw samples', c.samples.length, JSON.stringify(c.samples.map((q: number[]) => q.map((v) => +v.toFixed(2)))));
  console.log('hit at pose', JSON.stringify(c.firstHit(-99.78, -57.25, -3.10, host)));
  console.log('hit 5cm fwd', JSON.stringify(c.firstHit(-99.78 + Math.sin(-3.1) * 0.05, -57.25 + Math.cos(-3.1) * 0.05, -3.10, host)));
  console.log('overlap pose', c.overlap(-99.78, -57.25, -3.10, host), 'fwd', c.overlap(-99.78 + Math.sin(-3.1) * 0.05, -57.25 + Math.cos(-3.1) * 0.05, -3.10, host));
}
