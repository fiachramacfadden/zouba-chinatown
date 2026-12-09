import { CarPhysics } from '../../src/game/drive/carPhysics';
import { classifyVehicle } from '../../src/game/drive/vehicleSpecs';
const spec = classifyVehicle({ id: 'traffic-car-1' } as any);
const host = { solidAt: (x: number, z: number) => (x > 8 || z > 8 ? 1 : 0) as any };
const c = new CarPhysics(spec, 0, 0, Math.PI / 4);
const tr: string[] = [];
for (let i = 0; i < 300; i++) { c.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false }, host); if (i % 30 === 0) tr.push(`${c.s.x.toFixed(2)},${c.s.z.toFixed(2)} v${c.speed.toFixed(1)}`); }
console.log('into corner:', tr.join(' | '));
const t2: string[] = [];
for (let i = 0; i < 90; i++) { c.step(1 / 60, { throttle: 0, brake: 1, steer: 0.5, handbrake: false }, host); if (i % 15 === 0) t2.push(`${c.s.x.toFixed(2)},${c.s.z.toFixed(2)} v${c.speed.toFixed(1)}`); }
console.log('reverse out:', t2.join(' | '));
// glancing along a wall: keeps speed?
const g = new CarPhysics(spec, 6.5, -20, 0.12);
const host2 = { solidAt: (x: number) => (x > 8 ? 1 : 0) as any };
for (let i = 0; i < 40; i++) g.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false }, host2);
const v0 = g.speed;
for (let i = 0; i < 120; i++) g.step(1 / 60, { throttle: 1, brake: 0, steer: 0, handbrake: false }, host2);
console.log('glance: v before', v0.toFixed(1), 'after 2s', g.speed.toFixed(1), 'x', g.s.x.toFixed(2), 'z', g.s.z.toFixed(1));
