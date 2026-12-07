// SG Bus dimensions and the cabin plan, shared by the body (transit.ts), the interior geometry
// (busInterior.ts) and riding inside (busRide.ts): seats, poles, the driver's cab, doors and the
// double-decker's staircase all come from one layout, so what you see is what you walk round.
import * as THREE from 'three';

export type BusType = 'single' | 'double';

export const BUS_DIMS: Record<BusType, { L: number; W: number; H: number; axles: number[] }> = {
  single: { L: 12.0, W: 2.5, H: 3.2, axles: [3.45, -2.6] },
  double: { L: 11.4, W: 2.52, H: 4.35, axles: [3.2, -2.15, -3.55] },
};

export const LIME = '#8fcf2f';
export const WHEEL_R = 0.5;
export const BOT = 0.32;
/** Low floor height inside (m). */
export const FLOOR = 0.6;
/** Plan-view corner radius of the body, roof-edge radius, windscreen bulge (m). */
export const CORNER = 0.25;
export const ROOF_R = 0.2;
export const BULGE = 0.05;
/** Radius of the rounded front dome where the front meets the roof. */
export const DOME: Record<BusType, number> = { single: 0.3, double: 0.6 };

/** Window bands (y0, y1) per deck, doors (metres from the front) on the kerb side. */
export const LAYOUT: Record<BusType, { bands: [number, number][]; pitch: number; doors: [number, number][]; doorTop: number; screens: [number, number][]; led: [number, number]; decks: { floor: number; ceil: number }[] }> = {
  single: { bands: [[1.2, 2.88]], pitch: 1.55, doors: [[0.75, 1.95], [4.3, 5.5]], doorTop: 2.82, screens: [[1.22, 2.56]], led: [2.64, 3.06], decks: [{ floor: FLOOR, ceil: 2.72 }] },
  double: {
    bands: [[1.22, 2.2], [2.62, 4.08]],
    pitch: 1.3,
    doors: [[0.75, 1.9], [3.9, 5.0]],
    doorTop: 2.16,
    screens: [[1.22, 2.14], [2.78, 4.19]],
    led: [2.22, 2.64],
    decks: [{ floor: FLOOR, ceil: 2.22 }, { floor: 2.46, ceil: 3.86 }],
  },
};

/** Round the front top edge of the body into a dome (square-to-circle map in the y-z plane). */
export function domeDeform(g: THREE.BufferGeometry, type: BusType) {
  const { L, H } = BUS_DIMS[type];
  const rd = DOME[type];
  const zc = L / 2 + BULGE - rd, yc = H - rd;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const dz = pos.getZ(i) - zc, dy = pos.getY(i) - yc;
    if (dz <= 0 || dy <= 0) continue;
    const k = Math.max(dz, dy) / Math.hypot(dz, dy);
    pos.setZ(i, zc + dz * k);
    pos.setY(i, yc + dy * k);
  }
  pos.needsUpdate = true;
  return g;
}

/** Wheel-arch spans along z (tandem axles merged). */
export function archSpans(type: BusType) {
  const { axles } = BUS_DIMS[type];
  const archHalf = WHEEL_R + 0.12;
  const spans: [number, number][] = [];
  for (const a of [...axles].sort((p, q) => q - p)) {
    const s: [number, number] = [a - archHalf, a + archHalf];
    const last = spans[spans.length - 1];
    if (last && s[1] >= last[0] - 0.05) last[0] = s[0];
    else spans.push(s);
  }
  return spans;
}

// ---------------------------------------------------------------- cabin plan

export interface BusSeat {
  /** Cushion centre, bus space. */
  x: number;
  y: number;
  z: number;
  deck: number;
  /** Reserved (priority) seat: red moquette. */
  prio: boolean;
  /** Facing: 0 = forward (+z). */
  yaw: number;
}

export interface Bench {
  cx: number;
  z: number;
  /** Floor under the bench (raised over the wheel arches). */
  fy: number;
  deck: number;
  w: number;
  prio: boolean;
  /** Bench on a plinth (over the arches): no leg. */
  plinth: boolean;
}

export interface Aabb { x0: number; x1: number; z0: number; z1: number }

export interface BusPlan {
  type: BusType;
  L: number;
  W: number;
  decks: { floor: number; ceil: number }[];
  benches: Bench[];
  seats: BusSeat[];
  poles: { x: number; z: number; deck: number; bell: boolean }[];
  /** Driver's cab (deck 0) and the captain's seat. */
  cab: Aabb;
  driverSeat: THREE.Vector3;
  /** Kerb-side doors: z range (bus space) and the standing spot just inside each. */
  doors: { z0: number; z1: number; inside: THREE.Vector3; outside: THREE.Vector3 }[];
  /** Card readers: [x, y, z] of the screen face. */
  readers: [number, number, number][];
  /** Double-decker staircase on the offside behind the cab: foot at zBottom (deck 0), head at zTop (deck 1). */
  stairs: { x0: number; x1: number; zBottom: number; zTop: number; steps: number } | null;
  /** Things you cannot walk through, per deck (benches, cab, stair wells handled separately). */
  blocks: Aabb[][];
}

const plans = new Map<BusType, BusPlan>();

export function busPlan(type: BusType): BusPlan {
  const got = plans.get(type);
  if (got) return got;
  const { L, W } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const spans = archSpans(type);
  const zf = L / 2;
  const benches: Bench[] = [];
  const seats: BusSeat[] = [];
  const poles: BusPlan['poles'] = [];
  const blocks: Aabb[][] = lay.decks.map(() => []);
  const doors = lay.doors.map(([d0, d1]) => {
    const z0 = zf - d1, z1 = zf - d0, zc = (z0 + z1) / 2;
    return { z0, z1, inside: new THREE.Vector3(W / 2 - 0.55, FLOOR, zc), outside: new THREE.Vector3(W / 2 + 0.75, 0, zc) };
  });
  // staircase: offside, behind the cab, rising towards the rear
  const stairs = type === 'double' ? { x0: -W / 2 + 0.16, x1: -0.42, zBottom: zf - 2.05, zTop: zf - 4.55, steps: 9 } : null;
  const ex = doors[1];
  lay.decks.forEach((deck, di) => {
    const zStart = di === 0 ? zf - lay.doors[0][1] - 0.5 : zf - 0.72;
    const zEnd = -L / 2 + 0.75;
    let row = 0;
    for (let z = zStart; z > zEnd + 0.4; z -= 0.8, row++) {
      for (const sx of [-1, 1]) {
        if (di === 0 && z > ex.z0 - 0.35 && z < ex.z1 + 0.25) continue; // exit door and the wheelchair bay opposite
        if (stairs && sx < 0 && z < stairs.zBottom + 0.5 && z > stairs.zTop - 0.45) continue; // stairs / stairwell
        if (di === 0 && type === 'single' && sx < 0 && z > zf - 2.3) continue;
        const over = di === 0 && spans.some(([a, b]) => z > a - 0.1 && z < b + 0.1);
        const fy = over ? deck.floor + 0.42 : deck.floor;
        const cx = sx * 0.66;
        const prio = di === 0 && row < 2;
        benches.push({ cx, z, fy, deck: di, w: 0.86, prio, plinth: over });
        for (const k of [-1, 1]) seats.push({ x: cx + k * 0.215, y: fy + 0.48, z, deck: di, prio, yaw: 0 });
        blocks[di].push({ x0: cx - 0.42, x1: cx + 0.42, z0: z - 0.3, z1: z + 0.28 });
        if (row % 2 === 0) poles.push({ x: sx * 0.2, z: z - 0.27, deck: di, bell: true });
      }
    }
    // back row: five across
    const zb = -L / 2 + 0.68;
    const fyb = deck.floor + (di === 0 ? 0.42 : 0);
    benches.push({ cx: 0, z: zb, fy: fyb, deck: di, w: W - 0.4, prio: false, plinth: di === 0 });
    for (let k = -2; k <= 2; k++) seats.push({ x: k * 0.43, y: fyb + 0.48, z: zb, deck: di, prio: false, yaw: 0 });
    blocks[di].push({ x0: -W / 2, x1: W / 2, z0: zb - 0.4, z1: zb + 0.28 });
  });
  // door poles with stop buttons
  for (const d of doors) {
    poles.push({ x: W / 2 - 0.38, z: d.z0 + 0.05, deck: 0, bell: true });
    poles.push({ x: W / 2 - 0.38, z: d.z1 - 0.05, deck: 0, bell: false });
  }
  const cab: Aabb = { x0: -W / 2, x1: -0.1, z0: zf - 2.0, z1: zf };
  blocks[0].push(cab);
  blocks[0].push({ x0: -W / 2, x1: W / 2, z0: zf - 0.5, z1: zf }); // dashboard / screen
  if (type === 'double') blocks[1].push({ x0: -W / 2, x1: W / 2, z0: zf - 0.3, z1: zf });
  if (stairs) {
    // handrail walls: the stairs are entered from their foot (deck 0) or their head (deck 1) only
    blocks[0].push({ x0: stairs.x1 + 0.06, x1: stairs.x1 + 0.12, z0: stairs.zTop - 0.2, z1: stairs.zBottom - 0.6 });
    blocks[1].push({ x0: stairs.x1 + 0.06, x1: stairs.x1 + 0.12, z0: stairs.zTop + 0.6, z1: stairs.zBottom + 0.2 });
  }
  const readers: [number, number, number][] = [
    [0.12, FLOOR + 1.12, zf - 1.2], // by the driver, facing the front door
    [W / 2 - 0.42, FLOOR + 1.12, ex.z1 + 0.25], // exit door
  ];
  const plan: BusPlan = {
    type, L, W, decks: lay.decks, benches, seats, poles, cab,
    driverSeat: new THREE.Vector3(-W / 2 + 0.75, FLOOR + 0.48, zf - 1.28),
    doors, readers, stairs, blocks,
  };
  plans.set(type, plan);
  return plan;
}

/** Floor height at (x, z) on a deck (the stairs ramp from deck 0 to deck 1); null = not walkable. */
export function floorAt(plan: BusPlan, deck: number, x: number, z: number, pad = 0.1): number | null {
  const { L, W } = plan;
  if (Math.abs(x) > W / 2 - 0.3 || z > L / 2 - 0.3 || z < -L / 2 + 0.3) return null;
  const st = plan.stairs;
  if (st && x > st.x0 - 0.05 && x < st.x1 + 0.05 && z < st.zBottom + 0.05 && z > st.zTop - 0.05) {
    const t = (st.zBottom - z) / (st.zBottom - st.zTop);
    const f0 = plan.decks[0].floor, f1 = plan.decks[1].floor;
    // stepped, not a ramp: snap to the tread under the feet
    const k = Math.min(st.steps, Math.max(0, Math.floor(t * (st.steps + 1))));
    return f0 + ((f1 - f0) * k) / st.steps;
  }
  for (const b of plan.blocks[deck]) if (x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad) return null;
  return plan.decks[deck].floor;
}
