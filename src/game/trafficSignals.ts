// Signal state on the CPU, so the traffic and the walkers obey what the lenses show.
//
// The LTA signal heads (ltaFurniture.ts) light their lenses in the vertex shader from one clock:
// every junction runs a 60 s cycle from its own offset (a coordinated green wave, junctionOffset);
// phase group 0 (the main axis) is green 0-30 s, amber 30-33 s, red after; group 1 (the cross axis)
// is green 35-54 s, amber to 57 s. The green man shows with the traffic running alongside (steady,
// then flashing, then the red man: WALK_END / FLASH_END per group). The shader takes its timing
// constants and its clock from here, so what you see is what the cars obey.
//
// Stop points: each traffic lane polyline gets, once, the places where it meets a signalised
// approach (a vehicle head facing it a few metres off the lane), with the stop line put on the
// LTA painted stop line (lane marking J) when there is one there, else on the signalised crossing's
// near edge, else just short of the first head. Walker polylines get their signalised crossings.
import { loadLtaRoadData, type LtaRoadData } from './ltaRoadPaint';

export const SIGNAL_CYCLE = 60;
/**
 * Split: the main axis (group 0) gets the longer green, as on any arterial: green 0-30 s, amber to
 * 33 s, 2 s all-red; the cross axis (group 1) from 35 s: green 19 s, amber 3 s, 3 s all-red. Cycle and
 * split are the game's assumption (no published timing plan for these junctions; see
 * docs/traffic/TRAFFIC_NUMBERS.md), the amber of 3 s is the usual LTA value for 50 km/h roads.
 */
export const SIGNAL_GROUP_SHIFT = 35;
export const GREEN_END = [30, 19];
export const AMBER_END = [33, 22];
/** green man steady / flashing ends, per group (the crossing runs with the traffic alongside) */
export const WALK_END = [20, 11];
export const FLASH_END = [27, 17];
/** group 0 values (older callers) */
export const SIGNAL_GREEN_END = GREEN_END[0];
export const SIGNAL_AMBER_END = AMBER_END[0];
export const PED_WALK_END = WALK_END[0];
export const PED_FLASH_END = FLASH_END[0];
/** GLSL: a per-group constant, `grp` a float 0 or 1 */
export const glslByGroup = (v: number[], grp: string) => `(${grp} < 0.5 ? ${v[0].toFixed(1)} : ${v[1].toFixed(1)})`;

/** Progression speed of the coordinated green wave (m/s, ~40 km/h). */
export const WAVE_SPEED = 11;

/**
 * Cycle offset of a junction (s). Singapore's signals are linked and coordinated (LTA's GLIDE system),
 * so traffic along a corridor meets successive greens instead of a red at every junction. Each
 * junction's main-axis green starts when a vehicle travelling the axis southward at WAVE_SPEED from a
 * common origin would arrive, so neighbours along the same road form a green wave. (Southward is chosen
 * because South Bridge Rd and Eu Tong Sen St, the district's busiest one-way roads, run that way; the
 * north-bound roads get the wave half a cycle later in the shared phase plan.)
 *   cx, cz: junction centre in the game frame (x west, z north); ax: main-axis compass bearing (rad).
 */
export function junctionOffset(cx: number, cz: number, ax: number) {
  // the southward direction of the axis, as a compass bearing
  const wb = Math.cos(ax) > 0 ? ax + Math.PI : ax;
  const d = -cx * Math.sin(wb) + cz * Math.cos(wb);
  const off = -d / WAVE_SPEED;
  return off - SIGNAL_CYCLE * Math.floor(off / SIGNAL_CYCLE);
}

/** The clock the lens shader is fed with (seconds). */
export const signalClock = () => performance.now() / 1000;

export interface SignalHead {
  x: number;
  z: number;
  /** unit vector the head faces (towards the traffic or the pedestrian it controls) */
  fx: number;
  fz: number;
  ped: boolean;
  grp: number;
  /** junction cycle offset (s) */
  off: number;
  junction: number;
}

/** Every placed signal head (vehicle and pedestrian) with its phase. Filled by ltaFurniture.ts. */
export const signalHeads: SignalHead[] = [];
let headsVersion = 0;
export function resetSignalHeads() {
  signalHeads.length = 0;
  headsVersion++;
}
export function addSignalHead(h: SignalHead) {
  signalHeads.push(h);
  headsVersion++;
}

/** Seconds into the junction's cycle for a phase group: the shader's `tg`. */
export function phaseTime(off: number, grp: number, t = signalClock()) {
  const x = t + off - grp * SIGNAL_GROUP_SHIFT;
  return x - SIGNAL_CYCLE * Math.floor(x / SIGNAL_CYCLE);
}

export type Aspect = 'green' | 'amber' | 'red';
export function vehicleAspect(off: number, grp: number, t = signalClock()): Aspect {
  const tg = phaseTime(off, grp, t);
  const k = grp ? 1 : 0;
  return tg <= GREEN_END[k] ? 'green' : tg <= AMBER_END[k] ? 'amber' : 'red';
}

export type PedAspect = 'walk' | 'flash' | 'dont';
export function pedAspect(off: number, grp: number, t = signalClock()): PedAspect {
  const tg = phaseTime(off, grp, t);
  const k = grp ? 1 : 0;
  return tg <= WALK_END[k] ? 'walk' : tg <= FLASH_END[k] ? 'flash' : 'dont';
}

/** Aspect for a junction id and phase group (as the probes ask it). */
export function junctionAspect(junction: number, grp: number, t = signalClock()): Aspect | null {
  const h = signalHeads.find((q) => q.junction === junction);
  return h ? vehicleAspect(h.off, grp, t) : null;
}

// ------------------------------------------------------------------------------- stop points

export interface StopPoint {
  /** distance along the lane polyline of the stop line */
  s: number;
  x: number;
  z: number;
  grp: number;
  off: number;
  junction: number;
  /** where the line came from */
  src: 'line' | 'crossing' | 'head';
  /** vehicle heads that face this approach */
  heads: number;
}

let road: LtaRoadData | null = null;
let roadVersion = 0;
loadLtaRoadData()
  .then((d) => {
    road = d;
    roadVersion++;
  })
  .catch(() => undefined);

type P2 = [number, number];

/** Nearest point of a polyline: distance along, signed lateral (+ = drivers' left), unit tangent. */
export function projectOnLane(points: P2[], cum: number[], x: number, z: number) {
  let best = Infinity, s = 0, lat = 0, tx = 0, tz = 1;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], dx = points[i + 1][0] - ax, dz = points[i + 1][1] - az;
    const l2 = dx * dx + dz * dz;
    if (l2 < 1e-6) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const px = ax + dx * t, pz = az + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best) {
      best = d;
      const l = Math.sqrt(l2);
      s = cum[i] + l * t;
      tx = dx / l;
      tz = dz / l;
      // local +x is the drivers' left: (cos h, -sin h) with h = atan2(tx, tz) is (tz, -tx)
      lat = (x - px) * tz - (z - pz) * tx;
    }
  }
  return { d: best, s, lat, tx, tz };
}

const stopCache = new WeakMap<P2[], { v: string; stops: StopPoint[] }>();

/** Stop lines along a lane (sorted by s). Computed once per polyline (and again when data lands). */
export function stopPointsFor(points: P2[], cum: number[]): StopPoint[] {
  const v = `${headsVersion}/${roadVersion}`;
  const c = stopCache.get(points);
  if (c && c.v === v) return c.stops;
  const stops = signalHeads.length ? buildStops(points, cum) : [];
  stopCache.set(points, { v, stops });
  return stops;
}

function buildStops(points: P2[], cum: number[]): StopPoint[] {
  // vehicle heads facing the oncoming traffic of this lane, a few metres off it
  const byJ = new Map<number, { s: number; grp: number; off: number }[]>();
  for (const h of signalHeads) {
    if (h.ped) continue;
    const p = projectOnLane(points, cum, h.x, h.z);
    if (p.d > 12) continue;
    if (h.fx * p.tx + h.fz * p.tz > -0.82) continue;
    const l = byJ.get(h.junction) ?? [];
    l.push({ s: p.s, grp: h.grp, off: h.off });
    byJ.set(h.junction, l);
  }
  const lines = road ? road.lanes.filter((l) => l.t === 'J' && l.p.length >= 2) : [];
  const sigX = road ? road.crossings.filter((c) => c.length >= 2) : [];
  const A4 = road ? road.lanes.filter((l) => l.t === 'A4') : [];
  const out: StopPoint[] = [];
  for (const [junction, hs] of byJ) {
    // a junction can straddle the lane's wrap point: take the first head of the run in front
    hs.sort((a, b) => a.s - b.s);
    const s0 = hs[0].s;
    const votes = [0, 0];
    for (const h of hs) votes[h.grp ? 1 : 0]++;
    const grp = votes[1] > votes[0] ? 1 : 0;
    let s = s0 - 1.5;
    let src: StopPoint['src'] = 'head';
    // the LTA stop line across this lane, short of (or level with) the first head
    let bestD = Infinity;
    for (const l of lines) {
      const a = l.p[0], b = l.p[l.p.length - 1];
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const p = projectOnLane(points, cum, mx, mz);
      // the line spans the lane (its midpoint may sit a lane over)
      if (p.d > Math.max(3, len / 2 + 1)) continue;
      if (Math.abs(((b[0] - a[0]) * p.tx + (b[1] - a[1]) * p.tz) / len) > 0.5) continue;
      const ds = s0 - p.s;
      if (ds < -4 || ds > 22) continue;
      if (Math.abs(ds - 2) < bestD) {
        bestD = Math.abs(ds - 2);
        s = p.s;
        src = 'line';
      }
    }
    if (src === 'head') {
      // else the near edge of a signalised crossing over the lane (bounded by A4 studs)
      for (const c of sigX) {
        const a = c[0], b = c[c.length - 1];
        const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
        const p = projectOnLane(points, cum, mx, mz);
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        if (p.d > len / 2 + 2) continue;
        const ds = s0 - p.s;
        if (ds < -6 || ds > 24) continue;
        if (!A4.some((l) => l.p.some((q) => Math.hypot(q[0] - mx, q[1] - mz) < 7))) continue;
        s = p.s - 3.2;
        src = 'crossing';
        break;
      }
    }
    const at = pointAt(points, cum, s);
    out.push({ s, x: at[0], z: at[1], grp, off: hs[0].off, junction, src, heads: hs.length });
  }
  return out.sort((a, b) => a.s - b.s);
}

function pointAt(points: P2[], cum: number[], s: number): P2 {
  for (let i = 0; i < points.length - 1; i++) {
    if (cum[i + 1] < s) continue;
    const l = cum[i + 1] - cum[i] || 1;
    const t = Math.max(0, Math.min(1, (s - cum[i]) / l));
    return [points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t];
  }
  return points[points.length - 1];
}

// ------------------------------------------------------------------------- walker crossings

export interface PedCrossing {
  /** carriageway run along the walk polyline */
  s0: number;
  s1: number;
  grp: number;
  off: number;
  junction: number;
}

const pedCache = new WeakMap<P2[], { v: number; xs: PedCrossing[] }>();

/**
 * Signalised crossings a walk polyline makes: each carriageway run on it (2..30 m long) with a
 * pedestrian head facing back along the walk at either end. `isRoad` samples the carriageway.
 */
export function pedCrossingsFor(points: P2[], cum: number[], isRoad: (x: number, z: number) => boolean): PedCrossing[] {
  const c = pedCache.get(points);
  if (c && c.v === headsVersion) return c.xs;
  const xs: PedCrossing[] = [];
  const peds = signalHeads.filter((h) => h.ped);
  if (peds.length && points.length > 1) {
    const total = cum[cum.length - 1];
    const runs: [number, number][] = [];
    let r0: number | null = null;
    for (let s = 0; s <= total; s += 0.5) {
      const [x, z] = pointAt(points, cum, s);
      const on = isRoad(x, z);
      if (on && r0 === null) r0 = s;
      if (!on && r0 !== null) {
        runs.push([r0, s]);
        r0 = null;
      }
    }
    for (const [s0, s1] of runs) {
      if (s1 - s0 < 2 || s1 - s0 > 30) continue;
      const a = pointAt(points, cum, s0), b = pointAt(points, cum, s1);
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      // a ped head across the road, facing the walker waiting at either end
      const h = peds.find((q) => Math.hypot(q.x - mx, q.z - mz) < L / 2 + 6 && Math.abs(q.fx * ux + q.fz * uz) > 0.75);
      if (h) xs.push({ s0, s1, grp: h.grp, off: h.off, junction: h.junction });
    }
  }
  pedCache.set(points, { v: headsVersion, xs });
  return xs;
}

// probes and the dev console
(globalThis as unknown as { __signals?: unknown }).__signals = { signalHeads, phaseTime, vehicleAspect, pedAspect, junctionAspect, stopPointsFor, pedCrossingsFor, signalClock };
