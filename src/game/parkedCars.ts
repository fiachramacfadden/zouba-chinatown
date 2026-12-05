import * as THREE from 'three';
import { buildParkedFleet, pickWeighted, SG_CAR_COLOURS, type ParkedKind, type ParkedSpot } from './vehicles';
import type { LorryBody, LorryCargo } from './lorry';
import { queueStaticCollider } from './busStop';

// Static parked vehicles in the kerbside lots (Street View survey of the conservation streets): most
// lots taken, mostly saloons, SUVs and MPVs in Singapore's real colour mix, with the odd Hiace-type
// van and a small drop-side or box lorry across two lots. All instanced (vehicles.ts buildParkedFleet):
// coarse bodies far away, the detailed model within ~14 m.

export interface ParkingBay {
  x: number;
  z: number;
  /** heading: the way the nose points */
  yaw: number;
  /** share of these lots taken (survey) */
  occ?: number;
  /** parallel lot length (m): consecutive lots of a strip are `len` apart */
  len?: number;
  /** motorcycle lot */
  moto?: boolean;
  /** ground height, when not the carriageway (surface car parks on the paving) */
  y?: number;
}

// Kerbside mix from the vehicle survey (parked rows only: commercials ~12%). Hatchbacks and Priuses
// (~9%) are folded into saloons: each extra body style costs ~5 draw calls for the whole fleet.
const KINDS: [ParkedKind, number][] = [
  ['sedan', 0.53],
  ['premium', 0.09],
  ['suv', 0.13],
  ['mpv', 0.09],
  ['van', 0.1],
  ['lorry', 0.06],
];
const VAN_COLOURS: [string, number][] = [
  ['#f2f3f4', 0.6],
  ['#5b6066', 0.18],
  ['#b9bdc2', 0.12],
  ['#8e1b1b', 0.05],
  ['#d9b51c', 0.05],
];
// Lorries and scooters are instanced per paint/body combination, so the survey's mix is kept to a few
// presets: white box body, white Dyna drop-side with crates, silver cab with green boards and a tarp
// (V016 / V036 / V048); scooters black, white or red, all with top boxes.
const LORRIES: [[string, LorryBody, LorryCargo], number][] = [
  [['#f2f3f4', 'box', 'none'], 0.3],
  [['#f2f3f4', 'aluminium', 'crates'], 0.32], // worn crates + cartons
  [['#b9bdc2', 'green', 'tarp'], 0.38],
];
const SCOOTERS: [string, number][] = [
  ['#17181b', 0.45],
  ['#f2f3f4', 0.35],
  ['#a3121c', 0.2],
];

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function buildParkedCars(scene: THREE.Scene, bays: ParkingBay[], roadY: number, occupancy = 0.8) {
  const spots: ParkedSpot[] = [];
  const taken = new Set<number>();
  const collide = (x: number, z: number, yaw: number, halfLen: number) => {
    const n = Math.max(2, Math.round(halfLen / 1.15));
    for (let k = 0; k < n; k++) {
      const s = -halfLen + 0.95 + ((2 * halfLen - 1.9) * k) / Math.max(1, n - 1);
      queueStaticCollider(x + Math.sin(yaw) * s, z + Math.cos(yaw) * s, 0.95);
    }
  };
  bays.forEach((b, i) => {
    if (taken.has(i)) return;
    const y = b.y ?? roadY;
    const h = hash(b.x * 0.37 + b.z * 1.91 + i);
    if (h > (b.occ ?? occupancy)) return;
    const h2 = hash(h * 51.3 + 7.1), h3 = hash(h * 97.7 + 3.3);
    if (b.moto) {
      spots.push({ kind: 'motorcycle', colour: pickWeighted(SCOOTERS, h2), x: b.x, y, z: b.z, yaw: b.yaw + (h3 > 0.5 ? Math.PI : 0), seed: i + 101, topBox: true });
      queueStaticCollider(b.x, b.z, 0.5);
      return;
    }
    let kind = pickWeighted(KINDS, h2);
    if (kind === 'lorry') {
      // a 6 m lorry needs the next parallel lot free as well
      const n = bays[i + 1];
      const L = b.len ?? 0;
      if (!L || !n || taken.has(i + 1) || Math.hypot(n.x - b.x, n.z - b.z) > L + 0.1) kind = 'van';
      else {
        taken.add(i + 1);
        const x = b.x + (n.x - b.x) * 0.3, z = b.z + (n.z - b.z) * 0.3;
        const [cab, body, cargo] = pickWeighted(LORRIES, h3);
        spots.push({ kind: 'lorry', colour: cab, x, y, z, yaw: b.yaw, seed: i + 101, lorryBody: body, cargo });
        collide(x, z, b.yaw, 3.0);
        return;
      }
    }
    if (kind === 'van' && !b.len) kind = 'mpv'; // raked bays: cars only
    const colour = kind === 'van' ? pickWeighted(VAN_COLOURS, h3) : pickWeighted(SG_CAR_COLOURS, h3);
    // parked a little off-centre in the lot, nose either way along the kerb
    const flip = b.len && hash(h * 7.7) < 0.12 ? Math.PI : 0;
    const slide = b.len ? (hash(h * 3.1) - 0.5) * 0.5 : 0;
    const x = b.x + Math.sin(b.yaw) * slide, z = b.z + Math.cos(b.yaw) * slide;
    spots.push({ kind, colour, x, y, z, yaw: b.yaw + flip, seed: i + 101 });
    collide(x, z, b.yaw, 2.3);
  });
  if (!spots.length) return;
  buildParkedFleet(scene, spots);
}
