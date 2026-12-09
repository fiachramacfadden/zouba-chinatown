// SG Bus dimensions and the cabin plan, shared by the body (transit.ts), the interior geometry
// (busInterior.ts) and riding inside (busRide.ts): seats, poles, the driver's cab, doors and the
// double-decker's staircase all come from one layout, so what you see is what you walk round.
import * as THREE from 'three';

export type BusType = 'single' | 'double';

export const BUS_DIMS: Record<BusType, { L: number; W: number; H: number; axles: number[] }> = {
  // Mercedes-Benz Citaro (O530 facelift, rigid two-door): 11.95 x 2.55 m, front overhang 2.705 m, wheelbase
  // 5.845 m. The roof skin is 2.92 m up (measured by ratio to the tyres in two photographs); the type's
  // 3.08 m overall height is to the top of the air-conditioning pod (docs/vehicles/REFS.md)
  single: { L: 11.95, W: 2.55, H: 2.92, axles: [3.27, -2.575] },
  // Alexander Dennis Enviro500 MMC (facelift) as run in Singapore: 12.5 x 2.55 x 4.3 m (maker's sheet);
  // axle positions measured from photographs (docs/vehicles/REFS.md): steer 2.65 m, tag 7.85 m, drive 9.35 m from the nose
  double: { L: 12.5, W: 2.55, H: 4.3, axles: [3.6, -1.6, -3.1] },
};
/** Which rear axles carry twin tyres (the Enviro500's centre axle is a single-tyred tag axle). */
export const TWIN_AXLE: Record<BusType, boolean[]> = { single: [false, true], double: [false, false, true] };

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
export const ROOF_R: Record<BusType, number> = { single: 0.07, double: 0.16 };
/** Radius of the rounded front dome where the front meets the roof. */
export const DOME: Record<BusType, number> = { single: 0.17, double: 0.34 };
/**
 * Plan outline of each end: corner radius R and nose depth d (how far the centre line stands ahead of the
 * point where the side wall ends). The face is one large arc running tangent into the corner arcs.
 */
export const PLAN: Record<BusType, { front: { R: number; d: number }; rear: { R: number; d: number } }> = {
  single: { front: { R: 0.3, d: 0.42 }, rear: { R: 0.2, d: 0.22 } },
  double: { front: { R: 0.4, d: 0.58 }, rear: { R: 0.2, d: 0.24 } },
};

export interface EndCurve { R: number; d: number; hw: number; Rf: number; alpha: number; k: number; sFace: number; sHalf: number }
const curves = new Map<string, EndCurve>();
/** The end outline's arcs: face radius Rf over +-alpha, then the corner radius R round to the side. */
export function endCurve(type: BusType, front: boolean): EndCurve {
  const key = type + (front ? 'f' : 'r');
  let c = curves.get(key);
  if (c) return c;
  const { R, d } = front ? PLAN[type].front : PLAN[type].rear;
  const hw = BUS_DIMS[type].W / 2;
  if (d - R < 1e-4) c = { R, d, hw, Rf: Infinity, alpha: 0, k: Infinity, sFace: hw - R, sHalf: hw - R + (Math.PI / 2) * R };
  else {
    const alpha = 2 * Math.atan((d - R) / (hw - R));
    const k = (hw - R) / Math.sin(alpha), Rf = k + R;
    c = { R, d, hw, Rf, alpha, k, sFace: Rf * alpha, sHalf: Rf * alpha + R * (Math.PI / 2 - alpha) };
  }
  curves.set(key, c);
  return c;
}
/**
 * A point on an end's plan outline: `c` is the distance along the skin from the centre line (m, + toward
 * the bus's left at the front). Returns x, z and the outward normal. The nose tip is at z = +-L/2.
 */
export function endPoint(type: BusType, front: boolean, c: number, out: { x: number; z: number; nx: number; nz: number }) {
  const e = endCurve(type, front);
  const zt = BUS_DIMS[type].L / 2;
  const a = Math.abs(c), s = c < 0 ? -1 : 1;
  if (a <= e.sFace) {
    if (e.alpha === 0) {
      out.x = c; out.z = zt; out.nx = 0; out.nz = 1;
    } else {
      const th = a / e.Rf;
      out.x = s * e.Rf * Math.sin(th); out.z = zt - e.Rf * (1 - Math.cos(th)); out.nx = s * Math.sin(th); out.nz = Math.cos(th);
    }
  } else {
    const ph = Math.min(Math.PI / 2, e.alpha + (a - e.sFace) / e.R);
    const cx = e.hw - e.R, cz = zt - e.d;
    out.x = s * (cx + e.R * Math.sin(ph)); out.z = cz + e.R * Math.cos(ph); out.nx = s * Math.sin(ph); out.nz = Math.cos(ph);
  }
  if (!front) { out.x = -out.x; out.z = -out.z; out.nx = -out.nx; out.nz = -out.nz; }
  return out;
}
/** z of the front skin at lateral position x (the plan outline as a height field), bus space. */
export function frontZAt(type: BusType, x: number) {
  const e = endCurve(type, true), zt = BUS_DIMS[type].L / 2, a = Math.min(Math.abs(x), e.hw);
  const xa = e.alpha === 0 ? e.hw - e.R : e.Rf * Math.sin(e.alpha);
  if (a <= xa) return e.alpha === 0 ? zt : zt - e.Rf + Math.sqrt(e.Rf * e.Rf - a * a);
  const dx = a - (e.hw - e.R);
  return zt - e.d + Math.sqrt(Math.max(0, e.R * e.R - dx * dx));
}
/** The straight part of the side walls: z from the rear corner's tangent point to the front corner's. */
export function sideSpan(type: BusType): [number, number] {
  const zt = BUS_DIMS[type].L / 2;
  return [-zt + PLAN[type].rear.d, zt - PLAN[type].front.d];
}

/**
 * The rake of the front in side elevation: how far the skin at height y stands behind the nose (m). The
 * Enviro500's bumper tucks under, the foot of the windscreen is the most forward point, and both
 * windscreens lean back to the roof.
 */
const RAKE: Record<BusType, [number, number][]> = {
  // the Citaro's screen leans back a few degrees from its foot; the bumper tucks under a little
  single: [[0.25, 0.06], [0.45, 0.02], [0.6, 0], [1.0, 0], [1.5, 0.03], [2.05, 0.075], [2.5, 0.115], [2.92, 0.155], [5, 0.155]],
  double: [[0.25, 0.1], [0.45, 0.035], [0.62, 0.008], [0.8, 0], [1.05, 0], [1.3, 0.02], [1.8, 0.07], [2.2, 0.11], [2.55, 0.155], [2.9, 0.21], [3.25, 0.275], [3.7, 0.36], [4.0, 0.42], [4.3, 0.48], [5, 0.48]],
};
export function rakeAt(type: BusType, y: number) {
  const t = RAKE[type];
  if (y <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) {
    if (y <= t[i][0]) {
      const k = (y - t[i - 1][0]) / (t[i][0] - t[i - 1][0]);
      const m = k * k * (3 - 2 * k) * 0.35 + k * 0.65;
      return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * m;
    }
  }
  return t[t.length - 1][1];
}
/** Where the rake's shear starts behind the nose at height y (ahead of the front door below, at the first upper pillar above). */
function rakeZone(type: BusType, y: number) {
  const d = PLAN[type].front.d;
  if (type !== 'double') return LAYOUT.single.doors[0][0] - 0.03;
  const lo = LAYOUT.double.doors[0][0] - 0.03, hi = 1.9;
  const k = Math.min(1, Math.max(0, (y - 2.25) / 0.45));
  return lo + (hi - lo) * k * k * (3 - 2 * k);
}

/** Window bands (y0, y1) per deck, doors (metres from the front) on the kerb side. */
export const LAYOUT: Record<BusType, { bands: [number, number][]; pitch: number; doors: [number, number][]; doorTop: number; screens: [number, number][]; led: [number, number]; decks: { floor: number; ceil: number }[] }> = {
  // Citaro, measured from photographs: one glazing band, clear from the sill at 1.35 m to 2.45 m with an
  // opaque black strip above it to the roof edge; the front door behind the corner, the exit door between
  // the body pillars just ahead of the rear wheel arch; windscreen 1.08-2.42 m, destination display above it
  single: { bands: [[1.35, 2.45]], pitch: 1.3, doors: [[0.74, 1.98], [6.25, 7.6]], doorTop: 2.42, screens: [[1.08, 2.42]], led: [2.485, 2.785], decks: [{ floor: FLOOR, ceil: 2.64 }] },
  double: {
    // Enviro500: sills and heads measured from photographs (lower glazing 1.32-2.2 m, upper 3.25-4.05 m)
    bands: [[1.32, 2.2], [3.25, 4.05]],
    pitch: 1.4,
    doors: [[0.86, 1.98], [5.5, 6.72]],
    doorTop: 2.16,
    screens: [[1.3, 2.5], [3.27, 4.14]],
    led: [2.72, 3.1],
    // headroom 1.82 m below, 1.73 m on the top deck (the roof's inner skin is flattened to make room)
    decks: [{ floor: FLOOR, ceil: 2.2 }, { floor: 2.32, ceil: 4.05 }],
  },
};

/**
 * Shape the front of anything built on the upright plan outline: round the front top edge into the roof
 * (square-to-circle map in the y-z plane, following the plan's bow), then lean the front back by the
 * model's rake. Everything on the bus (skins, glass, detail, cabin linings) goes through this.
 */
export function domeDeform(g: THREE.BufferGeometry, type: BusType, keepInside = 0) {
  const { L, H } = BUS_DIMS[type];
  const rd = DOME[type];
  const yc = H - rd;
  const zt = L / 2, ze = zt - PLAN[type].front.d;
  const raked = true;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let z = pos.getZ(i), y = pos.getY(i);
    if (z < zt - 2.2) continue;
    // cabin parts built to a square plan are drawn in behind the bowed front
    if (keepInside > 0) z = Math.min(z, frontZAt(type, Math.min(Math.abs(pos.getX(i)) + keepInside, BUS_DIMS[type].W / 2)) - keepInside);
    const dy = y - yc;
    if (dy > 0) {
      const dz = z - (frontZAt(type, pos.getX(i)) - rd);
      if (dz > 0) {
        const k = Math.max(dz, dy) / Math.hypot(dz, dy);
        z += dz * k - dz;
        y = yc + dy * k;
        pos.setY(i, y);
      }
    }
    if (raked) {
      const zs = zt - rakeZone(type, y);
      if (z > zs) {
        const t = Math.min(1, (z - zs) / (ze - zs));
        z -= rakeAt(type, y) * t * t * (3 - 2 * t);
      }
    }
    pos.setZ(i, z);
  }
  pos.needsUpdate = true;
  return g;
}

/** Height rows for the body skin, denser towards the roof where the front dome curves. */
export function skinRows(type: BusType) {
  const top = BUS_DIMS[type].H - ROOF_R[type];
  const out: number[] = [];
  const n = type === 'double' ? 30 : 26;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push(BOT + (top - BOT) * (1 - (1 - t) * (1 - t) * 0.5 - (1 - t) * 0.5));
  }
  return out;
}

/** Stations along the straight side (z), closer together toward the front where the rake shears the wall. */
export function sideStations(type: BusType, coarse = false) {
  const [zA, zB] = sideSpan(type);
  if (coarse) return [zA, zB - 2.0, zB - 1.0, zB - 0.4, zB];
  const out: number[] = [];
  for (let z = zA; z < zB - 2.2; z += 0.3) out.push(z);
  for (let z = zB - 2.2; z < zB - 1e-4; z += 0.085) out.push(z);
  out.push(zB);
  return out;
}

/**
 * Stations along one end of the body skin: distance along the outline from the centre line, from one side
 * tangent round to the other (the skin's own columns: the corners in `cornerSeg` steps, the face in `faceSeg`).
 */
export function endStations(type: BusType, front: boolean, cornerSeg = 12, faceSeg = 24) {
  const e = endCurve(type, front);
  const cs: number[] = [];
  for (let i = 0; i < cornerSeg; i++) cs.push(-e.sHalf + ((e.sHalf - e.sFace) * i) / cornerSeg);
  for (let i = 0; i <= faceSeg; i++) cs.push(-e.sFace + (2 * e.sFace * i) / faceSeg);
  for (let i = 1; i <= cornerSeg; i++) cs.push(e.sFace + ((e.sHalf - e.sFace) * i) / cornerSeg);
  return cs;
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
    // upstairs the front row sits behind the raked screen and its dash shelf
    const zStart = di === 0 ? zf - lay.doors[0][1] - 0.5 : zf - (type === 'double' ? 1.12 : 0.72);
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
 * Citaro glazing (metres from the nose), on the body pillars measured from photographs (1.95, 3.55, 5.0,
 * 6.1, 7.6, 9.3, 10.45 m): the cab window and seven saloon panes offside; three panes between the doors
 * and three behind the exit on the kerb side.
 */
export const CITARO_PILLARS = [1.95, 3.55, 5.0, 6.1, 7.6, 9.3, 10.45, 11.62];
const CITARO_OFF: [number, number][] = [[0.46, 1.9], [2.0, 3.5], [3.6, 4.95], [5.05, 6.05], [6.15, 7.55], [7.65, 9.25], [9.35, 10.4], [10.5, 11.6]];
const CITARO_KERB: [number, number][] = [[2.08, 3.5], [3.6, 4.95], [5.05, 6.18], [7.72, 9.25], [9.35, 10.4], [10.5, 11.6]];
/** The Citaro's side grilles behind the rear axle: [z0, z1 from the nose, y0, y1]; a small one on the kerb side, the engine bay's tall one on the offside. */
export const CITARO_VENTS_KERB: [number, number, number, number][] = [[9.62, 10.14, 0.7, 1.0]];
export const CITARO_VENTS_OFF: [number, number, number, number][] = [[10.6, 11.58, 0.5, 1.22]];
export const citaroVents = (kerb: boolean) => (kerb ? CITARO_VENTS_KERB : CITARO_VENTS_OFF);

/** Engine-bay grilles on each side at the rear of the Enviro500: [z0, z1 from the nose, y0, y1]. */
export const E500_GRILLES: [number, number, number, number][] = [[11.72, 12.26, 0.56, 1.62], [10.42, 11.36, 0.46, 1.1], [11.98, 12.2, 1.95, 2.9]];

export interface Pane {
  band: number;
  /** Frit extents and the clear rectangular opening (metres from the nose). */
  f0: number; f1: number; o0: number; o1: number;
  /** Clear opening as a quadrilateral where an end follows the livery's diagonal: z at the head and at the sill, front then rear. */
  quad?: [number, number, number, number];
}

/**
 * Enviro500 glazing, measured from photographs (metres from the nose): the upper deck is one band of nine
 * bonded panes on each side; the lower deck differs by side. Offside: the cab window, then four saloon panes
 * whose ends follow the livery's diagonals. Kerb side: two panes between the doors, three behind the exit.
 */
const E500_UPPER = [1.25, 1.9, 3.3, 4.45, 6.0, 7.15, 8.55, 10.0, 11.4, 12.2];
const E500_LOWER_OFF: [number, number, [number, number, number, number]?][] = [[0.68, 1.85], [3.62, 6.14, [3.64, 4.55, 6.14, 6.14]], [6.24, 7.24], [7.34, 8.69], [8.79, 10.78, [8.79, 8.79, 10.76, 9.96]]];
const E500_LOWER_KERB: [number, number][] = [[2.12, 3.72], [3.82, 5.4], [6.84, 8.2], [8.3, 9.6], [9.7, 10.85]];

/**
 * Side window panes per band (metres from the front, the glazed opening), the same split as the body
 * texture (transit.ts sideMaterial): door openings on the kerb side are skipped.
 */
export function windowPanes(type: BusType, kerb: boolean): Pane[] {
  if (type === 'double') {
    const out: Pane[] = [];
    for (const [a, b, q] of kerb ? E500_LOWER_KERB : E500_LOWER_OFF) {
      const o0 = q ? Math.max(q[0], q[1]) : a + 0.03, o1 = q ? Math.min(q[2], q[3]) : b - 0.03;
      out.push({ band: 0, f0: a, f1: b, o0, o1, quad: q });
    }
    for (let i = 0; i < E500_UPPER.length - 1; i++) {
      const a = E500_UPPER[i] + 0.045, b = E500_UPPER[i + 1] - 0.045;
      out.push({ band: 1, f0: a, f1: b, o0: a + 0.03, o1: b - 0.03 });
    }
    return out;
  }
  return (kerb ? CITARO_KERB : CITARO_OFF).map(([a, b]) => ({ band: 0, f0: a, f1: b, o0: a + 0.03, o1: b - 0.03 }));
}
