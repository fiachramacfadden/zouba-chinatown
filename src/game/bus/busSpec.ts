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
/** Low floor height inside (m): the kneeling low-floor entrance of an SG bus, about 0.35 m off the road. */
export const FLOOR = 0.38;
/** The driver's cab stands on a raised dais (the seat and wheel keep their height above the road). */
export const CAB_FLOOR = 0.6;
/**
 * The single-decker's saloon behind the exit door is raised over the rear axle and engine: two steps up
 * (the double-decker keeps a flat gangway under its upper deck, the rear seats on plinths).
 */
export const REAR_RISE: Record<BusType, number> = { single: 0.34, double: 0 };
/** Top of the wheel housings (the seats over the arches sit on them). */
export const WELL_TOP = WHEEL_R * 2 + 0.16;
/** Plan-view corner radius of the body, roof-edge radius, windscreen bulge (m). */
export const CORNER = 0.25;
export const ROOF_R = 0.2;
export const BULGE = 0.05;
/** Radius of the rounded front dome where the front meets the roof. */
export const DOME: Record<BusType, number> = { single: 0.3, double: 0.6 };

/** Window bands (y0, y1) per deck, doors (metres from the front) on the kerb side. */
export const LAYOUT: Record<BusType, { bands: [number, number][]; pitch: number; doors: [number, number][]; doorTop: number; screens: [number, number][]; led: [number, number]; decks: { floor: number; ceil: number }[] }> = {
  single: { bands: [[1.2, 2.88]], pitch: 1.55, doors: [[0.75, 1.95], [4.3, 5.5]], doorTop: 2.82, screens: [[1.22, 2.56]], led: [2.64, 3.06], decks: [{ floor: FLOOR, ceil: 2.64 }] },
  double: {
    bands: [[1.22, 2.2], [2.62, 4.08]],
    pitch: 1.3,
    doors: [[0.75, 1.9], [3.9, 5.0]],
    doorTop: 2.16,
    screens: [[1.22, 2.14], [2.78, 4.19]],
    led: [2.22, 2.64],
    // headroom 1.82 m below, 1.73 m on the top deck (the roof's inner skin is flattened to make room)
    decks: [{ floor: FLOOR, ceil: 2.2 }, { floor: 2.32, ceil: 4.05 }],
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
  /** The floor the feet are on (the aisle floor at this row). */
  floorY: number;
  deck: number;
  w: number;
  prio: boolean;
  /** Bench on a plinth (over the arches, the back row over the engine): no leg. */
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
  /** Lower saloon: the rear section is raised `rise` in two steps; the first step's nosing is at `z`, each tread `run` deep. */
  rear: { z: number; run: number; rise: number };
  /** Wheel-arch housings standing up from the lower deck floor (outboard, under the raised seats). */
  arches: (Aabb & { y0: number; y1: number })[];
  /** Wheelchair bay opposite the exit door (offside). */
  bay: Aabb;
  /** Things you cannot walk through, per deck (benches, cab, stair wells handled separately). */
  blocks: Aabb[][];
  /** Solid volumes the camera must stay out of (bus space, both decks): seats, cab, stairs, arches. */
  solids: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }[];
  /** The next-stop displays (centre, size, facing -z): the TFT over the first kerb-side priority pair, the LED board upstairs. */
  screens: { x: number; y: number; z: number; w: number; h: number; drop: number; kind: 'tft' | 'led' }[];
}

const plans = new Map<BusType, BusPlan>();

/** Lower deck floor height at z (the raised rear section, two steps). */
export function lowerFloorAt(plan: Pick<BusPlan, 'rear'>, z: number) {
  const { z: zs, run, rise } = plan.rear;
  if (z > zs) return FLOOR;
  if (z > zs - run) return FLOOR + rise / 2;
  return FLOOR + rise;
}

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
  const solids: BusPlan['solids'] = [];
  const doors = lay.doors.map(([d0, d1]) => {
    const z0 = zf - d1, z1 = zf - d0, zc = (z0 + z1) / 2;
    return { z0, z1, inside: new THREE.Vector3(W / 2 - 0.55, FLOOR, zc), outside: new THREE.Vector3(W / 2 + 0.75, 0, zc) };
  });
  // staircase: offside, behind the cab, rising towards the rear
  const stairs = type === 'double' ? { x0: -W / 2 + 0.16, x1: -0.42, zBottom: zf - 2.05, zTop: zf - 4.45, steps: 8 } : null;
  const ex = doors[1];
  // the wheelchair bay opposite the exit door (behind the foot of the stairs' enclosure on a double-decker),
  // then the rear saloon steps up behind it
  const bayZ1 = stairs ? Math.min(ex.z1 + 0.3, stairs.zTop - 0.05) : ex.z1 + 0.3;
  const bay: Aabb = { x0: -W / 2 + 0.04, x1: -0.3, z0: bayZ1 - 1.35, z1: bayZ1 };
  const rear = { z: Math.min(bay.z0, ex.z0 - 0.1) - 0.15, run: 0.32, rise: REAR_RISE[type] };
  const floor0 = (z: number) => lowerFloorAt({ rear }, z);
  // wheel-arch housings: outboard boxes up to the arch tops
  const arches: BusPlan['arches'] = [];
  for (const [a, b] of spans) {
    for (const sx of [-1, 1]) {
      const x0 = sx > 0 ? 0.36 : -W / 2 + 0.04, x1 = sx > 0 ? W / 2 - 0.04 : -0.36;
      const y0 = Math.min(floor0(a), floor0(b));
      arches.push({ x0, x1, z0: a, z1: b, y0, y1: WELL_TOP });
    }
  }
  const overArch = (z: number) => spans.some(([a, b]) => z > a - 0.12 && z < b + 0.12);
  lay.decks.forEach((deck, di) => {
    const zStart = di === 0 ? zf - lay.doors[0][1] - 0.5 : zf - 0.72;
    const zEnd = -L / 2 + 0.75;
    let row = 0;
    for (let z = zStart; z > zEnd + 0.4; z -= 0.8, row++) {
      for (const sx of [-1, 1]) {
        if (di === 0 && sx > 0 && z > ex.z0 - 0.35 && z < ex.z1 + 0.25) continue; // exit door
        if (di === 0 && sx < 0 && z > bay.z0 - 0.3 && z < bay.z1 + 0.25) continue; // the wheelchair bay opposite
        if (di === 0 && rear.rise > 0 && z < rear.z + 0.3 && z > rear.z - rear.run - 0.3) continue; // the steps up to the rear
        if (stairs && sx < 0 && z < stairs.zBottom + 0.5 && z > stairs.zTop - 0.45) continue; // stairs / stairwell
        if (di === 0 && type === 'single' && sx < 0 && z > zf - 2.3) continue;
        const floorY = di === 0 ? floor0(z) : deck.floor;
        const over = di === 0 && overArch(z);
        // over an arch the bench stands on the housing (its cushion a hand above the housing top)
        const fy = over ? WELL_TOP - 0.33 : floorY;
        const cx = sx * 0.66;
        const prio = di === 0 && row < 2;
        benches.push({ cx, z, fy, floorY, deck: di, w: 0.86, prio, plinth: over });
        for (const k of [-1, 1]) seats.push({ x: cx + k * 0.215, y: fy + 0.48, z, deck: di, prio, yaw: 0 });
        blocks[di].push({ x0: cx - 0.42, x1: cx + 0.42, z0: z - 0.3, z1: z + 0.28 });
        // the seat back (to the grab rail on top) and the cushion with its frame
        solids.push({ x0: cx - 0.45, x1: cx + 0.45, y0: floorY, y1: fy + 1.16, z0: z - 0.34, z1: z - 0.17 });
        solids.push({ x0: cx - 0.45, x1: cx + 0.45, y0: floorY, y1: fy + 0.5, z0: z - 0.34, z1: z + 0.24 });
        if (row % 2 === 0) poles.push({ x: sx * 0.2, z: z - 0.27, deck: di, bell: true });
      }
    }
    // back row: five across (over the engine on the lower deck: one more step up)
    const zb = -L / 2 + 0.68;
    const floorB = di === 0 ? floor0(zb) : deck.floor;
    const fyb = floorB + (di === 0 ? 0.2 : 0);
    benches.push({ cx: 0, z: zb, fy: fyb, floorY: floorB, deck: di, w: W - 0.4, prio: false, plinth: di === 0 });
    for (let k = -2; k <= 2; k++) seats.push({ x: k * 0.43, y: fyb + 0.48, z: zb, deck: di, prio: false, yaw: 0 });
    blocks[di].push({ x0: -W / 2, x1: W / 2, z0: zb - 0.4, z1: zb + 0.28 });
    solids.push({ x0: -W / 2, x1: W / 2, y0: floorB, y1: fyb + 1.16, z0: -L / 2, z1: zb + 0.26 });
  });
  // door poles with stop buttons
  for (const d of doors) {
    poles.push({ x: W / 2 - 0.38, z: d.z0 + 0.05, deck: 0, bell: true });
    poles.push({ x: W / 2 - 0.38, z: d.z1 - 0.05, deck: 0, bell: false });
  }
  // the wheelchair bay: a pole at its aisle corner with the blue wheelchair bell
  poles.push({ x: -0.3, z: bay.z1, deck: 0, bell: true });
  const cab: Aabb = { x0: -W / 2, x1: -0.1, z0: zf - 2.0, z1: zf };
  blocks[0].push(cab);
  blocks[0].push({ x0: -W / 2, x1: W / 2, z0: zf - 0.5, z1: zf }); // dashboard / screen
  solids.push({ x0: -W / 2, x1: -0.08, y0: 0, y1: lay.decks[0].ceil, z0: zf - 2.04, z1: zf });
  solids.push({ x0: -W / 2, x1: W / 2, y0: 0, y1: FLOOR + 1.0, z0: zf - 0.55, z1: zf });
  if (type === 'double') blocks[1].push({ x0: -W / 2, x1: W / 2, z0: zf - 0.3, z1: zf });
  for (const a of arches) {
    blocks[0].push(a);
    solids.push({ ...a });
  }
  if (stairs) {
    // handrail walls: the stairs are entered from their foot (deck 0) or their head (deck 1) only
    blocks[0].push({ x0: stairs.x1 + 0.06, x1: stairs.x1 + 0.12, z0: stairs.zTop - 0.2, z1: stairs.zBottom - 0.6 });
    blocks[1].push({ x0: stairs.x1 + 0.06, x1: stairs.x1 + 0.12, z0: stairs.zTop + 0.6, z1: stairs.zBottom + 0.2 });
    // the enclosed space under the flight, and the stairwell balustrade upstairs
    // (in slices under the treads: the space over the flight stays free for the camera)
    const f0 = lay.decks[0].floor, f1 = lay.decks[1].floor, zl = stairs.zBottom - stairs.zTop;
    for (let k = 0; k < 6; k++) {
      const za = stairs.zTop + (zl * k) / 6, zb = stairs.zTop + (zl * (k + 1)) / 6;
      const yTread = f0 + (f1 - f0) * ((stairs.zBottom - zb) / zl);
      if (yTread - 0.15 > f0) solids.push({ x0: stairs.x0 - 0.2, x1: stairs.x1 + 0.12, y0: FLOOR, y1: yTread - 0.15, z0: za, z1: zb });
    }
    // the enclosure panel along the gangway side of the flight
    solids.push({ x0: stairs.x1 + 0.06, x1: stairs.x1 + 0.12, y0: FLOOR, y1: lay.decks[0].ceil, z0: stairs.zTop - 0.1, z1: stairs.zBottom - 0.4 });
    solids.push({ x0: stairs.x1 + 0.04, x1: stairs.x1 + 0.12, y0: lay.decks[1].floor, y1: lay.decks[1].floor + 1.0, z0: stairs.zTop, z1: stairs.zBottom });
  }
  // the TFT: on the single-decker it hangs over the first kerb-side priority pair (seated heads only beneath
  // it); on the double-decker (1.82 m lower saloon, no room to drop one) it sits flush on the rear face of the
  // staircase enclosure, facing the lower saloon and clear of the people standing by the front door
  const prio = benches.filter((b) => b.prio && b.deck === 0 && b.cx > 0).sort((a, b) => b.z - a.z)[0];
  const d0c = lay.decks[0].ceil;
  const screens: BusPlan['screens'] = [];
  if (stairs) {
    screens.push({ x: (stairs.x0 + stairs.x1) / 2, y: d0c - 0.24, z: stairs.zTop - 0.15, w: 0.5, h: 0.17, drop: 0, kind: 'tft' });
  } else {
    screens.push({ x: prio ? prio.cx - 0.02 : -0.62, y: d0c - 0.035 - 0.06 - 0.1, z: (prio ? prio.z + 0.5 : cab.z0 - 0.06) - 0.04, w: 0.56, h: 0.2, drop: 0.06, kind: 'tft' });
  }
  // the amber board in the bulkhead over the panoramic windscreen
  if (lay.decks.length > 1) screens.push({ x: 0, y: lay.decks[1].ceil - 0.13, z: zf - 0.5, w: 1.0, h: 0.18, drop: 0, kind: 'led' });
  for (const sc of screens) solids.push({ x0: sc.x - sc.w / 2 - 0.04, x1: sc.x + sc.w / 2 + 0.04, y0: sc.y - sc.h / 2 - 0.04, y1: sc.y + sc.h / 2 + sc.drop + 0.1, z0: sc.z - 0.02, z1: sc.z + 0.1 });
  const readers: [number, number, number][] = [
    [0.12, FLOOR + 1.12, zf - 1.2], // by the driver, facing the front door
    [W / 2 - 0.42, FLOOR + 1.12, ex.z1 + 0.25], // exit door
  ];
  const plan: BusPlan = {
    type, L, W, decks: lay.decks, benches, seats, poles, cab,
    // the captain's seat keeps its height above the road (the cab floor is a raised dais)
    driverSeat: new THREE.Vector3(-W / 2 + 0.75, CAB_FLOOR + 0.48, zf - 1.28),
    doors, readers, stairs, rear, arches, bay, blocks, solids, screens,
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
  return deck === 0 ? lowerFloorAt(plan, z) : plan.decks[deck].floor;
}

/**
 * Side window panes per band (metres from the front, the glazed opening), the same split as the body
 * texture (transit.ts sideMaterial): door openings on the kerb side are skipped.
 */
export function windowPanes(type: BusType, kerb: boolean) {
  const { L } = BUS_DIMS[type];
  const lay = LAYOUT[type];
  const out: { band: number; f0: number; f1: number; o0: number; o1: number }[] = [];
  lay.bands.forEach(([y0], bi) => {
    const blocked = kerb && y0 < lay.doorTop ? lay.doors.map(([d0, d1]) => [d0 - 0.06, d1 + 0.06]) : [];
    let at = 0.2;
    const free: [number, number][] = [];
    for (const [b0, b1] of [...blocked, [L - 0.45, L]].sort((p, q) => p[0] - q[0])) {
      if (b0 - at > 0.3) free.push([at, b0]);
      at = Math.max(at, b1);
    }
    for (const [f0, f1] of free) {
      const n = Math.max(1, Math.round((f1 - f0) / lay.pitch));
      const step = (f1 - f0) / n;
      for (let k = 0; k < n; k++) {
        const a = f0 + k * step + 0.05, b = f0 + (k + 1) * step - 0.05;
        out.push({ band: bi, f0: a, f1: b, o0: a + 0.08, o1: b - 0.08 });
      }
    }
  });
  return out;
}
