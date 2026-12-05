import * as THREE from 'three';
import type { CarStyle } from './sedan';
import { buildParkedFleet } from './vehicles';
import { queueStaticCollider } from './busStop';

// Static parked cars in the kerbside bays (Telok Ayer / Amoy / Club St, Street View): about 78% of
// bays taken, Singapore's real colour mix (white, silver, grey, black; the odd dark blue or red),
// black plates. All instanced: coarse bodies far away, the detailed model within ~14 m.

export interface ParkingBay {
  x: number;
  z: number;
  /** heading: the way the car's nose points (into the bay, towards the kerb) */
  yaw: number;
}

const COLOURS: [string, number][] = [
  ['#f2f3f4', 0.3], // white
  ['#b9bdc2', 0.2], // silver
  ['#5b6066', 0.15], // grey
  ['#17181b', 0.2], // black
  ['#1f2f4f', 0.08], // dark blue
  ['#8e1b1b', 0.07], // red
];
const STYLES: [CarStyle, number][] = [
  ['sedan', 0.45],
  ['suv', 0.3],
  ['prius', 0.25],
];

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function pick<T>(list: [T, number][], h: number): T {
  let acc = 0;
  for (const [v, w] of list) {
    acc += w;
    if (h < acc) return v;
  }
  return list[list.length - 1][0];
}

export function buildParkedCars(scene: THREE.Scene, bays: ParkingBay[], y: number, occupancy = 0.78) {
  type Car = { bay: ParkingBay; style: CarStyle; color: string; seed: number };
  const cars: Car[] = [];
  bays.forEach((b, i) => {
    const h = hash(b.x * 0.37 + b.z * 1.91 + i);
    if (h > occupancy) return;
    const style = pick(STYLES, hash(h * 51.3));
    const color = pick(COLOURS, hash(h * 97.7));
    cars.push({ bay: b, style, color, seed: i + 101 });
    // solid: two boxes along the car's length
    for (const s of [-1.15, 1.15]) queueStaticCollider(b.x + Math.sin(b.yaw) * s, b.z + Math.cos(b.yaw) * s, 0.95);
  });
  if (!cars.length) return;

  // Drawn instanced (vehicles.ts): per style one coarse far mesh for every car plus four detailed
  // meshes holding just the cars within ~14 m, so about 5 draw calls per style in total.
  buildParkedFleet(scene, cars.map((c) => ({ kind: c.style, colour: c.color, x: c.bay.x, y, z: c.bay.z, yaw: c.bay.yaw, seed: c.seed })));
}
