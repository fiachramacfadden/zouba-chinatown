// District traffic simulation on the lane graph (laneGraph.ts), for hero traffic (?heroTraffic=1).
//
// Every vehicle follows the one ahead with the intelligent driver model (IDM: a desired speed, a time
// headway, a stand-still gap, comfortable braking), stops at the signal stop lines the LTA signal
// heads define (trafficSignals.ts, the same clock the lenses show), waits at a junction until the
// connectors it would cross are clear and nobody with priority is coming, changes lane to reach the
// lane its next turn needs (and round a stopped vehicle), and takes a turn chosen by road class at
// each junction. Vehicles come in at the edges of the map extract and leave there, at a density set
// by the hour. Behaviours: taxis pull in at the LTA taxi stands and at the kerb with hazards on, vans
// and lorries stop to deliver (double-parked beside the parked cars, hazards on) and the traffic goes
// round them, parked cars pull out of their lots and others pull into the free ones, motorcycles
// filter between queued lanes. Brake lights, indicators and hazards come from what the driver does.
// Far from the camera vehicles step less often (simulation LOD). Pure: no three.js.

import { pointAt, type LaneGraph, type Track, type Turn } from './laneGraph';

export type VKind = 'car' | 'taxi' | 'van' | 'lorry' | 'moto' | 'bus';
export type Mode = 'drive' | 'unpark' | 'park' | 'parked';
export type Aspect = 'green' | 'amber' | 'red';

export interface StopLine {
  s: number;
  off: number;
  grp: number;
}

export interface Obstacle {
  x: number;
  z: number;
  yaw: number;
  /** speed along yaw (m/s) */
  v: number;
  hl: number;
  hw: number;
}

export interface ParkSpot {
  x: number;
  z: number;
  yaw: number;
  /** lane (kerb lane) the lot lies beside, and the position along it */
  track: number;
  s: number;
  /** the vehicle in it (index into vehicles), -1 when free */
  by: number;
  /** a vehicle of the street dressing is drawn here until it is taken */
  take?: () => void;
  kind?: string;
  colour?: string;
  seed?: number;
}

export interface Vehicle {
  id: number;
  kind: VKind;
  /** render variant: body style, livery / colour, lorry body */
  style: string;
  colour: string;
  livery: string;
  seed: number;
  len: number;
  wid: number;
  // where
  track: number;
  s: number;
  v: number;
  acc: number;
  /** lateral offset from the track (+ left) and where it is easing to */
  lat: number;
  latTo: number;
  // route
  next: number;
  /** lane (a sibling of the current one) the next connector leaves from */
  want: number;
  // signals and junctions
  passStop: number;
  waitSince: number;
  /** braking for a red / amber stop line (others do not wait for it at junctions) */
  stopping: boolean;
  // behaviour
  mode: Mode;
  stopS: number;
  stopUntil: number;
  stopKind: '' | 'taxi' | 'deliver' | 'drop' | 'park' | 'bus';
  departAt: number;
  /** stopped at the kerb (taxi, delivery, drop-off) until departAt */
  held: boolean;
  spot: number;
  /** manoeuvre path (into / out of a lot) */
  path: [number, number][] | null;
  pathCum: number[];
  pathS: number;
  // lamps
  brake: boolean;
  indL: boolean;
  indR: boolean;
  hazard: boolean;
  // desire
  v0f: number;
  aMax: number;
  bComf: number;
  T: number;
  s0: number;
  // pose
  x: number;
  z: number;
  yaw: number;
  steer: number;
  /** distance rolled (wheel spin) */
  roll: number;
  alive: boolean;
  /** what holds it back most (debugging and the sheet's counts) */
  why: string;
  /** why the junction gate holds it */
  gate?: string;
  /** standing still since (s; -1 moving) */
  stillSince?: number;
  /** simulation LOD: steps to skip / skipped */
  skip: number;
  skipped: number;
  skipDt: number;
  lcAt: number;
  spawnedAt: number;
  /** next time this driver may sound the horn / squeal again (s) */
  soundAt?: number;
  /** destination: index into the sim's exits (sinks), -1 for none (random walk) */
  dest: number;
  /** buses: the route run (index into the sim's busRuns) and the next of its stops to serve */
  busRun: number;
  busNext: number;
  /** bus kneeling at a stop (body lowered on the kerb side) */
  kneel: boolean;
}

/**
 * Sound hooks for the audio system (the simulation makes no sound itself). One-shot events are queued
 * as they happen and drained each frame (HeroTraffic.onSound); continuous engine and tyre noise come
 * from engineSources(). intensity is 0..1.
 *   horn       a driver stuck behind a double-parked vehicle, or cut up and braking hard
 *   tyre       hard braking (more than 5.5 m/s^2 from over 18 km/h): tyre scrub / squeal
 *   brake      a bus or lorry air-brake squeal as it comes to a stand
 *   kneel      a bus kneeling at a stop (air suspension hiss); unkneel as it rises
 *   doors      bus doors open (k 1) / close (k 0) with the chime
 *   pullout    indicator on and pulling away from the kerb (tick, engine rising)
 */
export type SoundKind = 'horn' | 'tyre' | 'brake' | 'kneel' | 'unkneel' | 'doors' | 'pullout';
export interface SoundEvent {
  kind: SoundKind;
  t: number;
  id: number;
  vkind: VKind;
  x: number;
  z: number;
  intensity: number;
}
/** An engine to hear: speed, throttle (acceleration over the vehicle's maximum) and idling. */
export interface EngineSource {
  id: number;
  vkind: VKind;
  x: number;
  z: number;
  v: number;
  throttle: number;
  idle: boolean;
  dist: number;
}

/** A bus service's run through the district: its stops (kerb lane, position) in order, entry and exit. */
export interface BusRun {
  no: string;
  dest: string;
  stops: { lane: number; s: number; code: string }[];
  entries: number[];
  exit: number;
  /** seconds between buses at midday */
  headway: number;
  debt: number;
}

/** Bus frequency through the day relative to midday (no service ~00:30-05:30). */
export const BUS_HOURLY = [0.3, 0, 0, 0, 0, 0.3, 0.9, 1.4, 1.4, 1.2, 1, 1, 1, 1, 1, 1, 1.1, 1.3, 1.4, 1.2, 0.9, 0.8, 0.7, 0.5];

export interface SimContext {
  /** sim time (s) */
  t: number;
  camX: number;
  camZ: number;
  /** signal aspect for a stop line at signal time t */
  aspect: (sl: StopLine) => Aspect;
  /** stop lines along a lane (cached by the caller) */
  stopsOf: (lane: Track) => StopLine[];
  /** the player, the player's car, buses run by the engine... */
  obstacles: Obstacle[];
  /** speed cap for people in front of a vehicle near the camera (Infinity if clear) */
  pedCap?: (x: number, z: number, yaw: number, hl: number, hw: number) => number;
}

/** Vehicle mix of moving traffic (share). See docs/traffic/TRAFFIC_NUMBERS.md for the sources. */
export const MIX: [VKind, number][] = [
  ['car', 0.55],
  ['taxi', 0.15],
  ['moto', 0.13],
  ['van', 0.11],
  ['lorry', 0.06],
];

/** Weekday traffic in the district relative to midday (docs/traffic/TRAFFIC_NUMBERS.md). */
export const HOUR_CURVE = [0.25, 0.15, 0.1, 0.08, 0.08, 0.15, 0.4, 0.85, 1.15, 1.0, 0.9, 0.95, 1.0, 1.0, 0.95, 0.95, 1.0, 1.15, 1.2, 1.0, 0.8, 0.65, 0.5, 0.38];

export function hourFactor(h: number) {
  const a = Math.floor(h) % 24, b = (a + 1) % 24, f = h - Math.floor(h);
  return HOUR_CURVE[a] * (1 - f) + HOUR_CURVE[b] * f;
}

const CAR_STYLES: [string, number][] = [
  ['sedan', 0.42],
  ['suv', 0.2],
  ['mpv', 0.12],
  ['premium', 0.12],
  ['hatch', 0.09],
  ['prius', 0.05],
];
const CAR_COLOURS: [string, number][] = [
  ['#f2f3f4', 0.31],
  ['#17181b', 0.25],
  ['#5b6066', 0.15],
  ['#b9bdc2', 0.12],
  ['#8e1b1b', 0.1],
  ['#1f2f4f', 0.04],
  ['#6b5a45', 0.03],
];
const VAN_COLOURS: [string, number][] = [
  ['#f2f3f4', 0.7],
  ['#b9bdc2', 0.15],
  ['#5b6066', 0.15],
];
const LORRIES: [string, number][] = [
  ['#f2f3f4|box|none', 0.3],
  ['#f2f3f4|aluminium|crates', 0.32],
  ['#b9bdc2|green|tarp', 0.38],
];
const MOTO_COLOURS: [string, number][] = [
  ['#17181b', 0.45],
  ['#f2f3f4', 0.3],
  ['#a3121c', 0.13],
  ['#1f4f9e', 0.12],
];
/** Taxi liveries on the road (ComfortDelGro blue dominates; CityCab yellow). */
const TAXI_LIVERIES: [string, number][] = [
  ['cdg', 0.8],
  ['cdg_yellow', 0.2],
];

const pick = <T>(l: [T, number][], r: number): T => {
  const tot = l.reduce((s, [, w]) => s + w, 0);
  let a = 0;
  for (const [v, w] of l) {
    a += w / tot;
    if (r < a) return v;
  }
  return l[l.length - 1][0];
};

/** Deterministic random stream. */
export class Rng {
  constructor(private s = 1) {}
  next() {
    this.s = (this.s * 1664525 + 1013904223) >>> 0;
    return this.s / 4294967296;
  }
}

const CLASS_W = [1, 0.8, 0.2, 0.03];
/** Route cost per metre by road class: drivers keep to the arterials and use the shophouse streets only to reach them. */
const ROUTE_COST = [1, 1.15, 3, 8];
/**
 * Entry flow at the edge of the map at midday, vehicles per lane per hour, by road class (primary,
 * secondary, tertiary / residential, service). Turning traffic from the side streets and the routes
 * converging inside the district add to it, so the arterial lanes end up carrying 300-380 veh/h at
 * midday in the headless run (tools/traffic/sim.ts), about 40-50% of a signalised lane's capacity
 * (saturation ~1,800-1,900 veh/h of green x green share 0.3-0.5). Higher entry flows lock the
 * Maxwell / Neil / Tanjong Pagar junction cluster (a lane-geometry defect, see TRAFFIC_NUMBERS.md).
 * Confidence L: no counts for these roads could be fetched.
 */
export const ENTRY_Q = [230, 186, 36, 5];
/** Share of the moving fleet by road class, as density (vehicles per lane-km at midday). */
const DENSITY = [17, 14, 3.2, 0.6];

export interface SimOptions {
  /** vehicles in the district at midday (tier) */
  base: number;
  seed?: number;
  taxiStands?: { x: number; z: number; lots: number }[];
  /** kerbside parked vehicles that may leave (the street dressing) */
  parked?: ParkSpot[];
  /** LTA bus services through the district: stops in order (positions), where they come from and go */
  busRoutes?: { no: string; dest: string; stops: { x: number; z: number; code: string }[]; from?: [number, number]; to?: [number, number] }[];
  /** seconds between buses of one service at midday */
  busHeadway?: number;
}

export class TrafficSim {
  vehicles: Vehicle[] = [];
  rng: Rng;
  t = 0;
  hour = 12.5;
  base: number;
  /** per track: vehicles on it sorted by s (rebuilt each step) */
  occ: number[][];
  /** per lane: taxi stand positions along it */
  stands: Map<number, number[]> = new Map();
  spots: ParkSpot[] = [];
  /** spots indexed by lane */
  spotsByLane: Map<number, number[]> = new Map();
  stats: Record<string, number> = { cleared: 0, spawned: 0, left: 0, parkedOut: 0, parkedIn: 0, taxiStops: 0, deliveries: 0, laneChanges: 0, stepMs: 0, steps: 0, simulated: 0 };
  private nextId = 1;
  private sources: number[];
  /** entries at the map edge: the source lanes of one way, how many of them feed on, and the flow owed */
  entries: { lanes: number[]; q: number; debt: number; name: string }[] = [];
  /** experiments: scale every entry flow */
  entryScale = typeof process !== 'undefined' && process.env?.ZB_ENTRY ? +process.env.ZB_ENTRY : 1;
  private laneIdx: number[];
  private grid = new Map<number, number[]>();
  /** exits of the map (sink lanes) and, per exit, the route length from every track to it (m) */
  exits: number[] = [];
  private exitW: number[] = [];
  private toExit: Float32Array[] = [];

  constructor(public g: LaneGraph, o: SimOptions) {
    this.rng = new Rng(o.seed ?? 12345);
    this.base = o.base;
    this.occ = g.tracks.map(() => []);
    this.sources = g.sources.filter((i) => g.tracks[i].len > 8);
    // one entry per source way; its flow counts only as many lanes as the road beyond it has (a wide
    // painted stub at the edge of the map does not add traffic)
    const bySib = new Map<string, number[]>();
    for (const i of this.sources) {
      const k = g.tracks[i].sib.join(',');
      (bySib.get(k) ?? bySib.set(k, []).get(k)!).push(i);
    }
    for (const lanes of bySib.values()) {
      const t0 = g.tracks[lanes[0]];
      let down = 0;
      for (const sid of t0.sib) for (const c of g.tracks[sid].out) down = Math.max(down, g.tracks[g.tracks[c].out[0]].sib.length);
      const n = Math.max(1, Math.min(t0.sib.length, down || t0.sib.length));
      this.entries.push({ lanes, q: ENTRY_Q[t0.cls] * n * this.entryScale, debt: this.rng.next(), name: t0.name });
    }
    this.laneIdx = g.tracks.filter((t) => t.kind === 'lane').map((t) => t.id);
    for (const st of o.taxiStands ?? []) {
      const p = this.nearestKerb(st.x, st.z, 9);
      if (!p) continue;
      const l = this.stands.get(p.track) ?? [];
      l.push(Math.max(6, Math.min(this.g.tracks[p.track].len - 4, p.s)));
      this.stands.set(p.track, l);
    }
    for (const sp of o.parked ?? []) this.addSpot(sp);
    this.buildRoutes();
    if (o.busRoutes) this.buildBusRuns(o.busRoutes, o.busHeadway ?? 600);
  }

  busRuns: BusRun[] = [];
  /** one-shot sound events since the last drain (capped) */
  sounds: SoundEvent[] = [];
  private emit(kind: SoundKind, v: Vehicle, intensity: number) {
    if (this.sounds.length > 200) this.sounds.shift();
    this.sounds.push({ kind, t: this.t, id: v.id, vkind: v.kind, x: v.x, z: v.z, intensity: Math.max(0, Math.min(1, intensity)) });
  }
  drainSounds() {
    const out = this.sounds;
    this.sounds = [];
    return out;
  }
  /** The n nearest running engines within r m of (x, z), nearest first. */
  engineSources(x: number, z: number, r: number, n: number, out: EngineSource[] = []) {
    out.length = 0;
    for (const v of this.vehicles) {
      if (!v.alive || v.mode === 'parked') continue;
      const d = Math.hypot(v.x - x, v.z - z);
      if (d > r) continue;
      out.push({ id: v.id, vkind: v.kind, x: v.x, z: v.z, v: v.v, throttle: Math.max(0, v.acc / v.aMax), idle: v.v < 0.3, dist: d });
    }
    out.sort((a, b) => a.dist - b.dist);
    if (out.length > n) out.length = n;
    return out;
  }
  private toLane = new Map<number, Float32Array>();
  /** Route length from every track to the start of lane `lane` (cached reverse Dijkstra). */
  distTo(lane: number) {
    let d = this.toLane.get(lane);
    if (d) return d;
    d = this.dijkstra([lane], true);
    this.toLane.set(lane, d);
    return d;
  }

  private buildBusRuns(routes: NonNullable<SimOptions['busRoutes']>, headway: number) {
    const g = this.g;
    const stopAt = new Map<string, { lane: number; s: number } | null>();
    for (const r of routes) {
      const stops: BusRun['stops'] = [];
      for (const st of r.stops) {
        if (!stopAt.has(st.code)) {
          // the kerb lane the shelter stands beside (on the lane's left), the bus's front door at it
          const k = this.nearestKerb(st.x, st.z, 14, undefined, true) ?? this.nearestKerb(st.x, st.z, 9);
          stopAt.set(st.code, k && g.tracks[k.track].len > 6 ? { lane: k.track, s: Math.max(3, Math.min(g.tracks[k.track].len - 1.5, k.s + 3.5)) } : null);
        }
        const q = stopAt.get(st.code);
        if (!q) continue;
        // each stop must be reachable from the previous one
        const prev = stops[stops.length - 1];
        if (prev && !(prev.lane === q.lane && q.s > prev.s + 15) && !isFinite(this.distTo(q.lane)[g.tracks[prev.lane].out[0] ?? prev.lane])) continue;
        stops.push({ lane: q.lane, s: q.s, code: st.code });
      }
      if (!stops.length) continue;
      // entry: an edge entry that reaches the first stop, nearest to where the bus comes from
      const d0 = this.distTo(stops[0].lane);
      const from = r.from;
      let entries: number[] = [];
      let bestE = Infinity;
      for (const e of this.entries) {
        const dd = d0[e.lanes[0]];
        if (!isFinite(dd)) continue;
        const p = g.tracks[e.lanes[0]].pts[0];
        const score = (from ? Math.hypot(p[0] - from[0], p[1] - from[1]) : 0) + dd * 0.5;
        if (score < bestE) [bestE, entries] = [score, e.lanes];
      }
      // exit: reachable from the last stop, nearest to where it goes next
      const last = stops[stops.length - 1];
      let exit = -1, bestX = Infinity;
      this.exits.forEach((x, k) => {
        const dd = this.toExit[k][last.lane];
        if (!isFinite(dd)) return;
        const p = g.tracks[x].pts[g.tracks[x].pts.length - 1];
        const score = (r.to ? Math.hypot(p[0] - r.to[0], p[1] - r.to[1]) : 0) + dd * 0.5;
        if (score < bestX) [bestX, exit] = [score, k];
      });
      if (!entries.length || exit < 0) continue;
      this.busRuns.push({ no: r.no, dest: r.dest, stops, entries, exit, headway, debt: this.rng.next() });
    }
  }

  /** Buses arriving at the edge of the map at their services' frequency. */
  private busArrivals(dt: number, ctx: SimContext) {
    const h = BUS_HOURLY[Math.floor(this.hour) % 24];
    if (!h) return;
    this.busRuns.forEach((r, k) => {
      r.debt = Math.min(2, r.debt + (dt * h) / r.headway);
      if (r.debt < 1) return;
      const lane = r.entries[Math.floor(this.rng.next() * r.entries.length)];
      if (this.spawnBus(k, lane, 2.5 + 6, ctx, true)) r.debt -= 1;
    });
  }

  private spawnBus(run: number, lane: number, s: number, ctx: SimContext | null, edge: boolean) {
    const t = this.g.tracks[lane];
    for (const oi of this.occ[lane]) if (this.vehicles[oi] && Math.abs(this.vehicles[oi].s - s) < 16) return false;
    for (const v of this.vehicles) if (v.track === lane && Math.abs(v.s - s) < 16) return false;
    if (edge && ctx) {
      const p = t.pts[0];
      if (Math.hypot(p[0] - ctx.camX, p[1] - ctx.camZ) < 90) return false;
    }
    const v = this.newVehicle('bus');
    v.busRun = run;
    v.busNext = 0;
    v.livery = this.busRuns[run].no;
    v.track = lane;
    v.s = s;
    v.v = edge ? t.vmax * 0.5 : 0;
    v.dest = this.busRuns[run].exit;
    this.chooseRoute(v);
    this.vehicles.push(v);
    this.planStop(v);
    this.pose(v);
    this.stats.spawned++;
    this.stats.buses = (this.stats.buses ?? 0) + 1;
    return true;
  }

  /** The lane a bus heads for now: its next stop's lane, or -1 (then its exit). */
  private busTarget(v: Vehicle) {
    const r = this.busRuns[v.busRun];
    return r && v.busNext < r.stops.length ? r.stops[v.busNext].lane : -1;
  }

  /**
   * Route tables: for each exit of the map (one per sink lane group), the shortest route length from
   * every track, by reverse Dijkstra over the lane graph. A lane reaches the connectors of its sibling
   * lanes at a small lane-change cost; turns cost a little more than going straight, U-turns a lot.
   * Vehicles then drive to a destination instead of turning at random, so traffic passes through the
   * district along the arterials the way real through traffic does, and nothing circles the blocks.
   */
  private buildRoutes() {
    const g = this.g, n = g.tracks.length;
    // one exit per sink way (the kerb lane stands for its siblings)
    const seen = new Set<string>();
    for (const t of g.tracks) {
      if (t.kind !== 'lane' || !t.sink) continue;
      const k = t.sib.join(',');
      if (seen.has(k)) continue;
      seen.add(k);
      this.exits.push(t.id);
      this.exitW.push(CLASS_W[t.cls] * t.sib.length);
    }
    // reverse edges: lane L <- connectors ending in L; connector c <- its source lane and the siblings
    const preds: [number, number][][] = g.tracks.map(() => []);
    for (const c of g.tracks) {
      if (c.kind !== 'conn' || c.src < 0) continue;
      const turnCost = c.turn === 'S' ? 0 : c.turn === 'U' ? 250 : 12;
      preds[c.out[0]].push([c.id, 0]);
      for (const sib of g.tracks[c.src].sib) preds[c.id].push([sib, turnCost + (sib === c.src ? 0 : 8 * Math.abs(g.tracks[sib].idx - g.tracks[c.src].idx))]);
    }
    this.preds = preds;
    for (const e of this.exits) this.toExit.push(this.dijkstra(g.tracks[e].sib, false));
  }

  private preds: [number, number][][] = [];
  /** Reverse Dijkstra: route length from every track to the targets (whole lanes, or their start). */
  private dijkstra(targets: number[], toStart: boolean) {
    const g = this.g, n = g.tracks.length, preds = this.preds;
    const d = new Float32Array(n).fill(Infinity);
    const heap: [number, number][] = [];
    const push = (x: [number, number]) => {
      heap.push(x);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1, r = l + 1;
          let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]];
          i = m;
        }
      }
      return top;
    };
    for (const tg of targets) {
      d[tg] = toStart ? 0 : g.tracks[tg].len;
      push([d[tg], tg]);
    }
    while (heap.length) {
      const [du, u] = pop();
      if (du > d[u]) continue;
      for (const [p, w] of preds[u]) {
        const nd = du + w + g.tracks[p].len * ROUTE_COST[g.tracks[p].cls];
        if (nd < d[p]) {
          d[p] = nd;
          // (the heap holds the stored float32 value, or the pop test above would skip it)
          push([d[p], p]);
        }
      }
    }
    return d;
  }

  /** Pick a destination exit for a vehicle on track `from`: by road class and lanes, at least 150 m away. */
  private pickDest(v: Vehicle, from: number) {
    let tot = 0;
    const w = this.exits.map((e, k) => {
      const d = this.toExit[k][from];
      if (!isFinite(d) || d < 150) return 0;
      // lorries keep to the arterials
      const x = this.exitW[k] * (v.kind === 'lorry' && this.g.tracks[e].cls >= 2 ? 0.2 : 1);
      tot += x;
      return x;
    });
    if (tot <= 0) {
      v.dest = -1;
      return;
    }
    let r = this.rng.next() * tot;
    for (let k = 0; k < w.length; k++) {
      if (r < w[k]) {
        v.dest = k;
        return;
      }
      r -= w[k];
    }
    v.dest = w.length - 1;
  }

  /** Nearest kerb lane point within r m: lane, s, lateral (+ left). */
  nearestKerb(x: number, z: number, r: number, yaw?: number, leftOnly = false) {
    let best: { track: number; s: number; lat: number; d: number } | null = null;
    for (const id of this.laneIdx) {
      const t = this.g.tracks[id];
      if (t.idx !== 0) continue;
      const p = t.pts;
      // quick reject
      const a = p[0], b = p[p.length - 1];
      if (Math.hypot(x - (a[0] + b[0]) / 2, z - (a[1] + b[1]) / 2) > t.len / 2 + r + 2) continue;
      for (let i = 0; i < p.length - 1; i++) {
        const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1];
        const l2 = dx * dx + dz * dz || 1;
        const u = Math.max(0, Math.min(1, ((x - p[i][0]) * dx + (z - p[i][1]) * dz) / l2));
        const px = p[i][0] + dx * u, pz = p[i][1] + dz * u;
        const d = Math.hypot(x - px, z - pz);
        if (d > r || (best && d >= best.d)) continue;
        const l = Math.sqrt(l2);
        if (yaw !== undefined) {
          const c = (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / l;
          if (c < 0.85) continue;
        }
        const lat = ((x - px) * dz - (z - pz) * dx) / l;
        if (leftOnly && lat < 0.5) continue;
        best = { track: id, s: t.cum[i] + l * u, lat, d };
      }
    }
    return best;
  }

  addSpot(sp: Omit<ParkSpot, 'track' | 's' | 'by'> & Partial<ParkSpot>) {
    // a parallel lot beside a kerb lane, nose along the traffic
    const k = this.nearestKerb(sp.x, sp.z, 6.5, sp.yaw);
    if (!k || k.lat < 0.8) return -1;
    const t = this.g.tracks[k.track];
    if (k.s < 12 || k.s > t.len - 8) return -1;
    const i = this.spots.length;
    this.spots.push({ ...sp, track: k.track, s: k.s, by: sp.take ? -2 : -1 } as ParkSpot);
    const l = this.spotsByLane.get(k.track) ?? [];
    l.push(i);
    this.spotsByLane.set(k.track, l);
    return i;
  }

  target() {
    return Math.round(this.base * hourFactor(this.hour));
  }

  // --------------------------------------------------------------------------------- creation

  private newVehicle(kind: VKind): Vehicle {
    const r = this.rng;
    let style = 'sedan', colour = '#f2f3f4', livery = 'private', len = 4.6, wid = 1.8;
    if (kind === 'car') {
      style = pick(CAR_STYLES, r.next());
      colour = pick(CAR_COLOURS, r.next());
      len = style === 'hatch' ? 4.3 : style === 'mpv' ? 4.9 : 4.6;
    } else if (kind === 'taxi') {
      style = 'prius';
      livery = pick(TAXI_LIVERIES, r.next());
      colour = livery === 'cdg' ? '#1f6ee8' : '#f7d000';
      len = 4.55;
    } else if (kind === 'van') {
      style = 'van';
      colour = pick(VAN_COLOURS, r.next());
      len = 4.7;
      wid = 1.75;
    } else if (kind === 'lorry') {
      style = 'lorry';
      const [c, body, cargo] = pick(LORRIES, r.next()).split('|');
      colour = c;
      livery = `${body}|${cargo}`;
      len = 6.0;
      wid = 2.0;
    } else if (kind === 'bus') {
      // SBS Transit / SMRT / Tower Transit / Go-Ahead all run the same LTA lime-green livery; LTA's
      // fleet is roughly half double-deckers
      style = r.next() < 0.5 ? 'double' : 'single';
      colour = '#8fcf2f';
      livery = '';
      len = style === 'double' ? 11.4 : 12.0;
      wid = 2.52;
    } else {
      style = 'moto';
      colour = pick(MOTO_COLOURS, r.next());
      len = 1.9;
      wid = 0.75;
    }
    const heavy = kind === 'lorry' || kind === 'bus';
    return {
      id: this.nextId++,
      kind,
      style,
      colour,
      livery,
      seed: Math.floor(r.next() * 1e6),
      len,
      wid,
      track: -1,
      s: 0,
      v: 0,
      acc: 0,
      lat: 0,
      latTo: 0,
      next: -1,
      want: -1,
      passStop: -1,
      waitSince: -1,
      stopping: false,
      mode: 'drive',
      stopS: -1,
      stopUntil: 0,
      stopKind: '',
      departAt: 0,
      held: false,
      spot: -1,
      path: null,
      pathCum: [],
      pathS: 0,
      brake: false,
      indL: false,
      indR: false,
      hazard: false,
      v0f: kind === 'bus' ? 0.78 + r.next() * 0.12 : 0.85 + r.next() * 0.3,
      // IDM parameters (docs/traffic/TRAFFIC_NUMBERS.md): taxis and motorcycles brisker, vans and
      // lorries slower off the line; city headways of 1.0-1.5 s
      aMax: kind === 'moto' ? 2.8 + r.next() * 0.6 : kind === 'bus' ? 1.1 + r.next() * 0.2 : heavy ? 1.0 + r.next() * 0.3 : kind === 'van' ? 1.5 + r.next() * 0.4 : kind === 'taxi' ? 2.0 + r.next() * 0.5 : 1.7 + r.next() * 0.7,
      bComf: heavy ? 1.7 : kind === 'moto' ? 3.0 : 2.4,
      T: kind === 'moto' ? 0.8 : heavy ? 1.5 + r.next() * 0.3 : 1.0 + r.next() * 0.5,
      s0: kind === 'moto' ? 1.0 : 1.6 + r.next() * 0.6,
      x: 0,
      z: 0,
      yaw: 0,
      steer: 0,
      roll: 0,
      alive: true,
      why: '',
      skip: 0,
      skipped: 0,
      skipDt: 0,
      lcAt: 0,
      spawnedAt: this.t,
      dest: -1,
      busRun: -1,
      busNext: 0,
      kneel: false,
    };
  }

  /** Place a new vehicle on a lane at s (route chosen, pose set). */
  private place(v: Vehicle, track: number, s: number, speed: number) {
    v.track = track;
    v.s = s;
    v.v = speed;
    this.pickDest(v, track);
    this.chooseRoute(v);
    this.vehicles.push(v);
    this.planStop(v);
    this.pose(v);
    this.stats.spawned++;
  }

  /** Fill the district at the hour's density, then let it run a while so queues form at the lights. */
  seed(ctx: SimContext, warmS = 90) {
    const tgt = this.target();
    const g = this.g;
    // lanes weighted by density x length
    const lanes = this.laneIdx.map((i) => g.tracks[i]);
    const w = lanes.map((t) => DENSITY[t.cls] * t.len);
    const tot = w.reduce((a, b) => a + b, 0);
    let tries = 0;
    while (this.vehicles.length < tgt && tries++ < tgt * 20) {
      let r = this.rng.next() * tot, k = 0;
      while (k < lanes.length - 1 && r > w[k]) r -= w[k++];
      const t = lanes[k];
      if (t.len < 10) continue;
      const s = 3 + this.rng.next() * (t.len - 6);
      const clear = this.vehicles.every((o) => o.track !== t.id || Math.abs(o.s - s) > 11);
      if (!clear) continue;
      this.place(this.newVehicle(pick(MIX, this.rng.next())), t.id, s, t.vmax * 0.5);
    }
    for (let i = 0; i < warmS / 0.25; i++) {
      ctx.t += 0.25;
      this.step(0.25, ctx, true);
    }
  }

  /** Arrivals at every entry for dt seconds at the hour's flow (a queue owed off-map is kept, up to a few). */
  private arrive(dt: number, ctx: SimContext, cap: number) {
    const hf = hourFactor(this.hour);
    let moving = 0;
    for (const v of this.vehicles) if (v.mode !== 'parked') moving++;
    for (const e of this.entries) {
      e.debt = Math.min(6, e.debt + (e.q * hf * dt) / 3600);
      while (e.debt >= 1 && moving < cap) {
        const id = e.lanes[Math.floor(this.rng.next() * e.lanes.length)];
        if (!this.spawnAt(id, ctx)) break;
        e.debt -= 1;
        moving++;
      }
    }
  }

  private spawnAt(id: number, ctx: SimContext) {
    const t = this.g.tracks[id];
    const occ = this.occ[id];
    for (const oi of occ) if (this.vehicles[oi] && this.vehicles[oi].s < 14) return false;
    const p = t.pts[0];
    // never pop in where the camera can see it close up
    if (Math.hypot(p[0] - ctx.camX, p[1] - ctx.camZ) < 90) return false;
    this.place(this.newVehicle(pick(MIX, this.rng.next())), id, 2.5, t.vmax * 0.7);
    return true;
  }

  // ---------------------------------------------------------------------------------- routing

  /** On entering a lane: pick the next connector out of this way (any sibling lane) and the lane it needs. */
  chooseRoute(v: Vehicle) {
    const t = this.g.tracks[v.track];
    if (t.kind !== 'lane') return;
    // the way out first (by road class and turn), then the connector to it from the nearest lane
    const groups = new Map<string, { w: number; cs: number[] }>();
    for (const sid of t.sib) {
      const st = this.g.tracks[sid];
      for (const c of st.out) {
        const ct = this.g.tracks[c];
        const to = this.g.tracks[ct.out[0]];
        const key = `${to.road}:${to.dir}:${to.from}`;
        let gr = groups.get(key);
        if (!gr) {
          let w = CLASS_W[to.cls] * (ct.turn === 'S' ? 1.8 : ct.turn === 'U' ? 0.04 : 1);
          // lorries keep off the narrow streets
          if (v.kind === 'lorry' && to.cls >= 2) w *= 0.3;
          groups.set(key, (gr = { w, cs: [] }));
        }
        gr.cs.push(c);
      }
    }
    if (!groups.size) {
      v.next = -1;
      v.want = t.id;
      return;
    }
    // a bus: to its next stop (on the stop's own way it routes on to the stop after, from the kerb lane)
    let D = v.dest >= 0 ? this.toExit[v.dest] : null;
    let fromLane = -1;
    if (v.kind === 'bus' && v.busRun >= 0) {
      let tl = this.busTarget(v);
      if (tl >= 0 && t.sib.includes(tl)) {
        fromLane = tl;
        const r = this.busRuns[v.busRun];
        tl = v.busNext + 1 < r.stops.length ? r.stops[v.busNext + 1].lane : -1;
        if (tl >= 0 && t.sib.includes(tl)) tl = -1;
      }
      if (tl >= 0 && isFinite(this.distTo(tl)[t.id] ?? Infinity)) D = this.distTo(tl);
    }
    if (fromLane >= 0) {
      // out of the stop's kerb lane: its connector nearest the target
      const kl = this.g.tracks[fromLane];
      let best = -1;
      for (const c of kl.out) if (best < 0 || (D ? D[c] : 0) < (D ? D[best] : 0)) best = c;
      if (best >= 0 && (!D || isFinite(D[best]))) {
        v.next = best;
        v.want = fromLane;
        return;
      }
      if (kl.sink) {
        v.next = -1;
        v.want = fromLane;
        return;
      }
    }
    // at its exit (or an exit, when it has lost its way): leave the map
    if (t.sink && (!D || (v.kind === 'bus' && this.busTarget(v) < 0) || this.exits[v.dest] === t.id || t.sib.includes(this.exits[v.dest]) || !isFinite(D[t.id]))) {
      v.next = -1;
      v.want = t.id;
      return;
    }
    if (D && isFinite(D[t.id])) {
      // to the destination: the shortest way out of this way, with a little spread between near-equal
      // ways (drivers differ), never a way that cannot reach it
      let bestW = Infinity;
      const cost = new Map<{ w: number; cs: number[] }, number>();
      for (const gr of groups.values()) {
        let c = Infinity;
        for (const ci of gr.cs) c = Math.min(c, D[ci]);
        cost.set(gr, c);
        bestW = Math.min(bestW, c);
      }
      if (isFinite(bestW)) {
        let tot = 0;
        const ws: [{ w: number; cs: number[] }, number][] = [];
        for (const [gr, c] of cost) {
          if (!isFinite(c) || c > bestW + 120) continue;
          const w = Math.exp(-(c - bestW) / 25);
          ws.push([gr, w]);
          tot += w;
        }
        let r = this.rng.next() * tot;
        let pickG = ws[ws.length - 1][0];
        for (const [gr, w] of ws) {
          if (r < w) {
            pickG = gr;
            break;
          }
          r -= w;
        }
        // the connector of that way from the lane nearest this one (cheapest in lane changes)
        let best = pickG.cs[0], bd = Infinity;
        for (const c of pickG.cs) {
          const dd = Math.abs(this.g.tracks[this.g.tracks[c].src].idx - t.idx) * 6 + D[c] * 0.05 + this.rng.next() * 2;
          if (dd < bd) [bd, best] = [dd, c];
        }
        v.next = best;
        v.want = this.g.tracks[best].src;
        return;
      }
    }
    // an arterial cut off by the edge of the map: most of its traffic carries on out of it
    if (t.sink && this.rng.next() < 0.85) {
      v.next = -1;
      v.want = t.id;
      return;
    }
    const list = [...groups.values()];
    const tot = list.reduce((a, o) => a + o.w, 0);
    let r = this.rng.next() * tot;
    let gr = list[list.length - 1];
    for (const o of list) {
      if (r < o.w) {
        gr = o;
        break;
      }
      r -= o.w;
    }
    let best = gr.cs[0], bd = Infinity;
    for (const c of gr.cs) {
      const d = Math.abs(this.g.tracks[this.g.tracks[c].src].idx - t.idx) + this.rng.next() * 0.5;
      if (d < bd) [bd, best] = [d, c];
    }
    v.next = best;
    v.want = this.g.tracks[best].src;
  }

  /** Position along a lane nearest to (x, z). */
  private project(t: Track, x: number, z: number) {
    let bd = Infinity, bs = 0;
    const p = t.pts;
    for (let i = 0; i < p.length - 1; i++) {
      const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1];
      const l2 = dx * dx + dz * dz || 1;
      const u = Math.max(0, Math.min(1, ((x - p[i][0]) * dx + (z - p[i][1]) * dz) / l2));
      const d = Math.hypot(p[i][0] + dx * u - x, p[i][1] + dz * u - z);
      if (d < bd) [bd, bs] = [d, t.cum[i] + Math.sqrt(l2) * u];
    }
    return bs;
  }

  // ------------------------------------------------------------------------------------- step

  step(dt: number, ctx: SimContext, warm = false) {
    const t0 = performance.now();
    this.t = ctx.t;
    const g = this.g;
    // occupancy
    for (const l of this.occ) l.length = 0;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (!v.alive || v.mode === 'parked' || v.track < 0) continue;
      this.occ[v.track].push(i);
    }
    for (const l of this.occ) {
      if (l.length < 2) continue;
      l.sort((a, b) => this.vehicles[a].s - this.vehicles[b].s);
      // never inside one another: a follower that ended up overlapping (a merge, a squeeze) drops back
      for (let k = l.length - 2; k >= 0; k--) {
        const f = this.vehicles[l[k]], ld = this.vehicles[l[k + 1]];
        if (Math.abs(f.lat - ld.lat) > (f.wid + ld.wid) / 2 - 0.1 || f.mode !== 'drive') continue;
        const min = (f.len + ld.len) / 2 + 0.3;
        if (ld.s - f.s < min) {
          f.s = ld.s - min;
          f.v = Math.min(f.v, ld.v);
        }
      }
    }

    // spatial grid of every body (for the forward sensor)
    this.grid.clear();
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (!v.alive) continue;
      const k = (Math.floor(v.x / 12) + 2048) * 4096 + Math.floor(v.z / 12) + 2048;
      (this.grid.get(k) ?? this.grid.set(k, []).get(k)!).push(i);
    }

    this.kerbTick(ctx);
    let simulated = 0;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (!v.alive) continue;
      // simulation LOD: far vehicles step every few frames with the summed time
      const d = Math.hypot(v.x - ctx.camX, v.z - ctx.camZ);
      v.skip = warm ? 0 : d > 400 ? 5 : d > 250 ? 2 : 0;
      v.skipDt += dt;
      if (v.skipped < v.skip) {
        v.skipped++;
        continue;
      }
      const sdt = Math.min(0.3, v.skipDt);
      v.skipped = 0;
      v.skipDt = 0;
      simulated++;
      if (v.mode === 'parked') {
        this.parkedTick(v, ctx);
        continue;
      }
      if (v.mode === 'unpark' || v.mode === 'park') {
        this.manoeuvre(v, sdt, ctx, i);
        this.pose(v);
        continue;
      }
      this.drive(v, sdt, ctx, i, d < 80, d < 300);
      // a jam nobody can see clears itself: a vehicle stood still for 90 s well away from the camera
      // leaves (gridlock across closely spaced junctions is the model's weakness, not Singapore's)
      if (v.v < 0.1 && !v.held) {
        v.stillSince ??= ctx.t;
        if (!warm && ctx.t - v.stillSince > 90 && d > 150) {
          v.alive = false;
          this.stats.cleared = (this.stats.cleared ?? 0) + 1;
        }
      } else v.stillSince = undefined;
    }
    // the occupancy above is stale after moves within the step, which is fine at these speeds

    // remove the gone, keep the count at the hour's density
    if (this.vehicles.some((v) => !v.alive)) {
      const old = this.vehicles;
      this.vehicles = old.filter((v) => v.alive);
      // spots keep vehicle indices: remap
      const map = new Map<Vehicle, number>();
      this.vehicles.forEach((v, k) => map.set(v, k));
      for (const sp of this.spots) if (sp.by >= 0) sp.by = old[sp.by] && old[sp.by].alive ? map.get(old[sp.by])! : -1;
    }
    // arrivals at the edges at the hour's flow; the count in the district is what the flow and the
    // journey times make it, capped by the tier (base = the tier's cap at midday)
    const cap = Math.round(this.target() * 1.5);
    this.arrive(dt, ctx, cap);
    this.busArrivals(dt, ctx);
    const moving = this.vehicles.filter((v) => v.mode !== 'parked').length;
    const tgt = cap / 1.15;
    // a parked car near the camera pulls out every half a minute or so (the free lot is then taken again)
    if (!warm && this.rng.next() < dt / 30) this.leaveSpot(ctx);
    if (moving > tgt * 1.15) {
      // thin out far from the camera
      const far = this.vehicles.find((v) => v.mode === 'drive' && Math.hypot(v.x - ctx.camX, v.z - ctx.camZ) > 260);
      if (far) far.alive = false;
    }
    this.stats.simulated = simulated;
    this.stats.steps++;
    this.stats.stepMs = this.stats.stepMs * 0.95 + (performance.now() - t0) * 0.05;
    void g;
  }

  // ---------------------------------------------------------------------------------- driving

  /** IDM acceleration toward a stationary or moving obstacle `gap` m ahead moving at `lv`. */
  private idm(v: Vehicle, v0: number, gap: number, lv: number) {
    const sStar = v.s0 + Math.max(0, v.v * v.T + (v.v * (v.v - lv)) / (2 * Math.sqrt(v.aMax * v.bComf)));
    // (above the desired speed, e.g. on turning into a slower street, ease off at comfortable braking,
    // not the plain IDM's emergency stop)
    const free = Math.max(-v.bComf / v.aMax, 1 - Math.pow(v.v / Math.max(0.1, v0), 4));
    const inter = gap < 200 ? Math.pow(sStar / Math.max(0.1, gap), 2) : 0;
    return v.aMax * (free - inter);
  }

  /** The vehicle ahead on this track and the next ones on the route (gap m, its speed). */
  private leader(v: Vehicle, vi: number): { gap: number; lv: number; who: number } {
    const g = this.g;
    let track = v.track;
    let offs = 0;
    let best = { gap: Infinity, lv: 0, who: -1 };
    const front = v.s + v.len / 2;
    for (let hop = 0; hop < 3; hop++) {
      const list = this.occ[track];
      for (const oi of list) {
        if (oi === vi) continue;
        const o = this.vehicles[oi];
        if (!o || !o.alive) continue;
        const os = o.s + offs;
        if (os <= v.s) continue;
        // lateral overlap (motorcycles filter, a car pulled in to the kerb is out of the lane)
        if (Math.abs(o.lat - (hop === 0 ? v.lat : 0)) > (o.wid + v.wid) / 2 + 0.25) continue;
        const gap = os - o.len / 2 - front;
        if (gap < best.gap) best = { gap, lv: o.mode === 'drive' ? o.v : 0, who: oi };
        break;
      }
      if (best.gap < Infinity) break;
      const t = g.tracks[track];
      offs += t.len;
      if (offs - v.s > 90) break;
      if (t.kind === 'lane') {
        if (v.next < 0 || g.tracks[v.next].src !== track) break;
        track = v.next;
      } else track = t.out[0];
    }
    return best;
  }

  /** May this vehicle enter connector c now? */
  /** experiments: skip the junction gate */
  noGate = false;
  private mayEnter(v: Vehicle, c: Track, ctx: SimContext) {
    if (this.noGate) return true;
    const g = this.g;
    const waited = v.waitSince >= 0 ? ctx.t - v.waitSince : 0;
    // keep the box clear: only go if there is room for it beyond the junction (the yellow-box rule)
    if (v.kind !== 'moto') {
      // free road from the start of a lane, looking on through short links (a 4 m link between two
      // junctions holds nobody: the room is beyond it)
      const roomFrom = (lane: number, depth: number): number => {
        const lt = g.tracks[lane];
        for (const oi of this.occ[lane]) {
          const o = this.vehicles[oi];
          if (!o || !o.alive || o.kind === 'moto' || o.lat > 1.4) continue;
          return o.s - o.len / 2 + (o.v > 2.5 && o.why !== 'signal' ? Math.min(12, o.v * 1.5) : 0);
        }
        if (lt.len >= 18 || depth > 2 || !lt.out.length) return Infinity;
        let best = -Infinity;
        for (const c2 of lt.out) {
          const ct = g.tracks[c2];
          let busy = 0;
          for (const oi of this.occ[c2]) if (this.vehicles[oi]?.kind !== 'moto') busy += (this.vehicles[oi]?.len ?? 0) + 1.5;
          best = Math.max(best, lt.len + ct.len - busy + roomFrom(ct.out[0], depth + 1));
        }
        return best;
      };
      const room = roomFrom(c.out[0], 0);
      let inBox = 0;
      for (const oi of this.occ[c.id]) if (this.vehicles[oi]?.kind !== 'moto') inBox += (this.vehicles[oi]?.len ?? 0) + 1.5;
      if (room - inBox < v.len + 1.5) {
        v.gate = 'room';
        return false;
      }
    }
    const mySig = ctx.stopsOf(g.tracks[c.src]).length > 0;
    for (const k of c.conflicts) {
      // anyone already in a crossing connector has the junction
      for (const oi of this.occ[k]) {
        const o = this.vehicles[oi];
        if (!o || !o.alive) continue;
        // a merge: wait until the one ahead is well into it
        if (g.tracks[k].out[0] === c.out[0] && o.s > 8) continue;
        v.gate = 'box:' + g.tracks[k].turn + (o.v < 0.2 ? ':still:' + o.why : '');
        return false;
      }
      const ck = g.tracks[k];
      if (waited > 8) continue; // nobody waits for ever: only the occupied box stops it now
      // at a signal the phases keep the crossing streams apart: only a right turn (or U) gives way,
      // to the oncoming traffic running on the same green
      if (mySig) {
        if (c.turn !== 'R' && c.turn !== 'U') continue;
        const os = ctx.stopsOf(g.tracks[ck.src]);
        if (!os.length || ctx.aspect(os[os.length - 1]) !== 'green') continue;
      }
      // someone with priority about to take it
      const higher = ck.rank < c.rank || (ck.rank === c.rank && ck.turn === 'S' && c.turn !== 'S');
      if (!higher) continue;
      for (const oi of this.occ[ck.src]) {
        const o = this.vehicles[oi];
        if (!o || !o.alive || o.next !== k || o.stopping || o.mode !== 'drive') continue;
        // one who is itself held up (waiting at its own gate, in a queue) is not about to take it
        if (o.v < 0.5 && (o.why === 'gate' || o.why === 'lead' || o.why === 'signal')) continue;
        const dist = g.tracks[ck.src].len - (o.s + o.len / 2);
        if (dist < Math.max(10, o.v * 4) && (o.v > 1 || dist < 6)) {
          v.gate = 'prio:' + (o.v < 0.2 ? 'still:' + o.why : 'moving');
          return false;
        }
      }
    }
    return true;
  }

  private drive(v: Vehicle, dt: number, ctx: SimContext, vi: number, near: boolean, near250 = true) {
    const g = this.g;
    const t = g.tracks[v.track];
    const v0 = t.vmax * v.v0f * (v.kind === 'moto' ? 1.1 : v.kind === 'lorry' ? 0.85 : 1);
    const front = v.s + v.len / 2;
    let a = this.idm(v, v0, Infinity, 0);
    let why = 'free';
    const lim = (x: number, w: string) => {
      if (x < a) {
        a = x;
        why = w;
      }
    };
    let stopAhead = false;
    v.stopping = false;
    // the vehicle ahead (on the route)
    const ld = this.leader(v, vi);
    if (ld.gap < Infinity) lim(this.idm(v, v0, ld.gap, ld.lv), 'lead');
    const lead = ld.who >= 0 ? this.vehicles[ld.who] : null;
    // anything else in the way, on any track (merges, motorcycles, cars pulling out)
    if (near250) {
      const sn = this.sensor(v, vi);
      if (sn.gap < Infinity && sn.who !== ld.who) lim(this.idm(v, v0, sn.gap, sn.lv), 'sensor');
    }

    if (t.kind === 'lane') {
      // signal stop line
      for (const sl of ctx.stopsOf(t)) {
        const d = sl.s - 0.6 - front;
        if (d < -2.5 || d > 90) continue;
        if (v.passStop === sl.s) break;
        const asp = ctx.aspect(sl);
        if (asp === 'green') break;
        const need = (v.v * v.v) / (2 * Math.max(0.1, d));
        if (d < 0.3 && v.v > 2) {
          v.passStop = sl.s;
          break;
        }
        if (need > (asp === 'amber' ? 3.2 : 6.5)) {
          v.passStop = sl.s; // too close to stop: through on amber
          break;
        }
        lim(this.idm(v, v0, Math.max(0.05, d), 0), 'signal');
        v.stopping = true;
        stopAhead = true;
        break;
      }
      // junction: wait at the lane end until the way across is clear
      if (v.next >= 0 && g.tracks[v.next].src === t.id) {
        const c = g.tracks[v.next];
        const d = t.len - front - 0.3;
        // decide while there is still room to stop comfortably (the gate is asked from that far out)
        if (d < Math.max(25, (v.v * v.v) / (2 * v.bComf) + 8) && d > -1 && !v.stopping) {
          // already committed (it could only stop with an emergency stop): it goes on, like at an amber;
          // the forward sensor still keeps it off anyone in the way
          const committed = v.v > 4 && (v.v * v.v) / (2 * Math.max(0.1, d)) > 4.5;
          if (!committed && !this.mayEnter(v, c, ctx)) {
            lim(this.idm(v, v0, Math.max(0.05, d), 0), 'gate');
            stopAhead = true;
            if (v.v < 0.3 && v.waitSince < 0) v.waitSince = ctx.t;
          }
        }
        // slow for the turn
        if (d < 30) {
          const cap = Math.sqrt(c.vmax * c.vmax + 2 * 1.8 * Math.max(0, d));
          if (v.v > cap) a = Math.min(a, -1.8);
        }
      } else if (!t.sink || v.next >= 0) {
        // not (yet) in the lane its turn leaves from: wait at the end for the lane change; close
        // to the end, take a way out of this lane instead
        const d = t.len - front - 0.3;
        if (d < 18 && t.out.length) {
          // the best way on to its destination from the lane it is in (a missed turn re-routes)
          const D = v.dest >= 0 ? this.toExit[v.dest] : null;
          let pickC = t.out[Math.floor(this.rng.next() * t.out.length)];
          if (D) for (const c of t.out) if (D[c] < D[pickC]) pickC = c;
          v.next = pickC;
          v.want = t.id;
        } else lim(this.idm(v, v0, Math.max(0.05, d), 0), v.next < 0 ? 'noroute' : 'lanechg');
      }
      // a bus: its stop just beyond this lane (stops are often a few metres into a short lane)
      if (v.kind === 'bus' && v.stopS < 0 && v.next >= 0) {
        const tl = this.busTarget(v);
        const c = g.tracks[v.next];
        if (tl >= 0 && c.src === t.id && c.out[0] === tl) {
          const r = this.busRuns[v.busRun];
          const d = t.len - v.s + c.len + r.stops[v.busNext].s;
          if (d < 60) {
            v.indL = true;
            lim(this.idm(v, v0, Math.max(0.05, d + v.s0 - v.len / 2), 0), 'kerb');
          }
        }
      }
      // kerb stop (taxi, delivery, drop-off, parking)
      if (v.stopS >= 0) {
        const d = v.stopS - v.s;
        if (d < 45) {
          v.indL = true;
          v.latTo = this.kerbLat(v, t);
        }
        // (the stand-still gap added back: it stops at the point itself)
        lim(this.idm(v, v0, Math.max(0.05, d + v.s0), 0), v.held ? 'held' : 'kerb');
        if (d < 1.2 && v.v < 0.5 && !v.held) this.arriveStop(v, ctx);
      }
    }

    // others: the player, the engine's buses
    for (const ob of ctx.obstacles) {
      const dx = ob.x - v.x, dz = ob.z - v.z;
      if (dx * dx + dz * dz > 60 * 60) continue;
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      const ahead = dx * fx + dz * fz;
      const lat = dx * fz - dz * fx;
      if (ahead <= 0 || ahead > 50) continue;
      if (Math.abs(lat) > ob.hw + v.wid / 2 + 0.4) continue;
      const along = ob.v * Math.cos(ob.yaw - v.yaw);
      lim(this.idm(v, v0, Math.max(0.05, ahead - ob.hl - v.len / 2 - 0.5), Math.max(0, along)), 'obstacle');
    }
    if (near && ctx.pedCap) {
      const cap = ctx.pedCap(v.x, v.z, v.yaw, v.len / 2, v.wid / 2);
      if (cap < v.v + 0.5) lim(cap < 0.5 ? -6 : (cap - v.v) / 0.6, 'ped');
    }

    // stopped behind a stopped vehicle with hazards (or a slow one): change lane, or squeeze past
    this.laneChange(v, ctx, lead, ld.gap);

    a = Math.max(-7.5, Math.min(v.aMax, a));
    // sounds: hard braking, the horn, an air brake coming to a stand
    if (near && ctx.t >= (v.soundAt ?? 0)) {
      if (a < -5.5 && v.v > 5) {
        this.emit('tyre', v, (-a - 5.5) / 2 + v.v / 20);
        this.stats['hard:' + why] = (this.stats['hard:' + why] ?? 0) + 1;
        // cut up by someone pulling across: a short blast (Singapore drivers horn sparingly)
        if (why === 'sensor' && this.rng.next() < 0.4) this.emit('horn', v, 0.8);
        v.soundAt = ctx.t + 4;
      } else if (v.v < 0.3 && lead && (lead.held || lead.hazard) && v.waitSince >= 0 && ctx.t - v.waitSince > 6 && this.rng.next() < 0.05) {
        this.emit('horn', v, 0.5);
        v.soundAt = ctx.t + 15 + this.rng.next() * 20;
      } else if ((v.kind === 'bus' || v.kind === 'lorry') && v.v > 0.2 && v.v < 1.2 && a < -1) {
        this.emit('brake', v, 0.6);
        v.soundAt = ctx.t + 6;
      }
    }
    v.acc = a;
    v.why = why;
    const nv = Math.max(0, v.v + a * dt);
    const ds = (v.v + nv) * 0.5 * dt;
    v.v = nv;
    v.s += ds;
    v.roll += ds;
    v.brake = a < -0.6 || (v.v < 0.3 && (stopAhead || (lead !== null && ld.gap < 4)));
    if (v.v > 0.5) v.waitSince = -1;
    // motorcycles filter up between queued cars
    if (v.kind === 'moto') this.filter(v, t, lead, ld.gap);
    // lateral easing
    const dl = v.latTo - v.lat;
    v.lat += Math.sign(dl) * Math.min(Math.abs(dl), (v.kind === 'moto' ? 1.4 : 1.0) * dt);
    if (Math.abs(dl) < 0.05 && v.stopS < 0 && !v.hazard) {
      if (v.indL && v.mode === 'drive' && !this.turnSignal(v)) v.indL = false;
      if (v.indR && v.mode === 'drive' && !this.turnSignal(v)) v.indR = false;
    }
    // indicators before a turn
    const ts = this.turnSignal(v);
    if (ts === 'L') v.indL = true;
    if (ts === 'R') v.indR = true;

    // past the end of the track
    while (v.s > g.tracks[v.track].len) {
      const cur = g.tracks[v.track];
      const over = v.s - cur.len;
      if (cur.kind === 'lane') {
        if (v.next >= 0 && g.tracks[v.next].src === cur.id) {
          v.track = v.next;
          v.s = over;
          v.passStop = -1;
          v.waitSince = -1;
        } else if (cur.sink) {
          v.alive = false;
          this.stats.left++;
          return;
        } else {
          v.s = cur.len;
          v.v = 0;
          break;
        }
      } else {
        v.track = cur.out[0];
        v.s = over;
        v.indL = v.indR = false;
        this.chooseRoute(v);
        this.planStop(v);
      }
    }
    this.pose(v);
  }

  /** The turn ahead (for the indicator), within 40 m of the lane end or in the connector. */
  private turnSignal(v: Vehicle): Turn | null {
    const t = this.g.tracks[v.track];
    if (t.kind === 'conn') return t.turn === 'U' ? 'R' : t.turn === 'S' ? null : t.turn;
    if (v.next < 0) return null;
    const c = this.g.tracks[v.next];
    if (c.turn === 'S') return null;
    if (t.len - v.s > 40) return null;
    return c.turn === 'U' ? 'R' : c.turn;
  }

  /** Lateral offset of a vehicle stopped at the kerb on this lane. */
  private kerbLat(v: Vehicle, t: Track) {
    // into the room between the lane and the kerb (or beside the parked cars: double-parked)
    const room = t.parkLeft ? 0.3 : t.kerbRoom;
    return Math.max(0, Math.min(room + (t.w - v.wid) / 2 - 0.25, 1.6));
  }

  /**
   * Forward sensor: the nearest body of any other vehicle (on any lane or connector, parked or moving)
   * on the path this vehicle is about to drive, sampled along its own lane and route (so a car in the
   * next lane round a bend is not "ahead"). The lane leader sees only its own lane and route; this
   * catches merges from a neighbouring connector, a motorcycle easing back into the lane, a car
   * pulling out of a lot, so that no two bodies pass through each other. Nose to nose (each ahead of
   * the other) the one with the lower id goes first.
   */
  private sensor(v: Vehicle, vi: number): { gap: number; lv: number; who: number } {
    const best = { gap: Infinity, lv: 0, who: -1 };
    const t = this.g.tracks[v.track];
    const range = Math.min(24, Math.max(6, v.v * 2 + 4));
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    // candidates: near and roughly ahead
    const cand: number[] = [];
    const cx = Math.floor(v.x / 12), cz = Math.floor(v.z / 12);
    const r = Math.ceil((range + 8) / 12);
    for (let dx = -r; dx <= r; dx++)
      for (let dz = -r; dz <= r; dz++) {
        const list = this.grid.get((cx + dx + 2048) * 4096 + cz + dz + 2048);
        if (!list) continue;
        for (const oi of list) {
          if (oi === vi) continue;
          const o = this.vehicles[oi];
          if (!o || !o.alive) continue;
          const ox = o.x - v.x, oz = o.z - v.z;
          const a = ox * fx + oz * fz;
          if (a < -o.len / 2 || a > range + v.len / 2 + o.len) continue;
          if (Math.abs(ox * fz - oz * fx) > range * 0.6 + 4) continue;
          // nose to nose: both moving and each ahead of the other: the lower id has the way
          if (o.mode === 'drive' && o.v > 0.3 && v.id < o.id) {
            const back = -(ox * Math.sin(o.yaw) + oz * Math.cos(o.yaw));
            if (back > 0 && a > 0 && Math.cos(o.yaw - v.yaw) < 0.5) continue;
          }
          cand.push(oi);
        }
      }
    if (!cand.length) return best;
    const lx = Math.cos(v.yaw), lz = -Math.sin(v.yaw); // left normal (as pose)
    const front = v.len / 2;
    for (let d = 0.3; d <= range; d += 1.2) {
      let px: number, pz: number;
      if (v.path) {
        const q = pointOnPath(v.path, v.pathCum, v.pathS + front + d);
        [px, pz] = q;
      } else {
        const q = this.along(t, v.s + front + d, v);
        px = q[0] + lx * v.lat;
        pz = q[1] + lz * v.lat;
      }
      for (const oi of cand) {
        const o = this.vehicles[oi];
        const ofx = Math.sin(o.yaw), ofz = Math.cos(o.yaw);
        const qx = px - o.x, qz = pz - o.z;
        const a = qx * ofx + qz * ofz, l = qx * ofz - qz * ofx;
        if (Math.abs(a) < o.len / 2 + 0.25 && Math.abs(l) < o.wid / 2 + v.wid / 2 + 0.05) {
          best.gap = Math.max(0.02, d - 0.4);
          best.lv = o.mode === 'drive' ? Math.max(0, o.v * Math.cos(o.yaw - v.yaw)) : 0;
          best.who = oi;
          return best;
        }
      }
    }
    return best;
  }

  private laneChange(v: Vehicle, ctx: SimContext, lead: Vehicle | null, gap: number) {
    const g = this.g;
    const t = g.tracks[v.track];
    if (t.kind !== 'lane' || v.stopS >= 0 || ctx.t < v.lcAt) return;
    v.lcAt = ctx.t + 0.4 + this.rng.next() * 0.3;
    const remain = t.len - v.s;
    let dir = 0;
    // mandatory: the lane the next turn leaves from
    if (v.want >= 0 && v.want !== t.id && t.sib.includes(v.want)) dir = g.tracks[v.want].idx > t.idx ? 1 : -1;
    // round a stopped vehicle (hazards, a taxi at the kerb, a queue in this lane only)
    let blocked = !!(lead && gap < 25 && lead.v < 0.5 && (lead.hazard || lead.mode !== 'drive'));
    // further back in the queue behind it: the drivers ahead are going nowhere, so pull out too
    if (!blocked && lead && lead.v < 0.5 && remain > 25) {
      for (const oi of this.occ[t.id]) {
        const o = this.vehicles[oi];
        if (o && o.s > v.s && o.s - v.s < 40 && o.v < 0.5 && (o.held || o.hazard || o.mode !== 'drive') && Math.abs(o.lat) < 1.4) {
          blocked = true;
          break;
        }
      }
    }
    if (!dir && blocked && remain > 25) {
      const opts = [t.idx + 1, t.idx - 1].filter((k) => k >= 0 && k < t.sib.length);
      if (opts.length) dir = opts[0] - t.idx;
      else if (lead) {
        // one lane: squeeze past on the right where the street is wide enough (or wait)
        const need = (lead.wid + v.wid) / 2 + 0.35;
        const room = lead.lat + t.w / 2 + (t.parkLeft ? 0 : 0) - v.wid / 2 + 0.6;
        if (room >= need && v.kind !== 'lorry') v.latTo = Math.max(-1.4, lead.lat - need);
        return;
      } else return;
    } else if (!blocked && v.latTo < 0 && v.mode === 'drive' && v.kind !== 'moto') v.latTo = 0;
    if (!dir) {
      // discretionary: a much faster lane next door, away from the junction
      if (lead && gap < 30 && lead.v < v.v + 0.5 && remain > 120 && this.rng.next() < 0.1) {
        const k = t.idx + (this.rng.next() < 0.5 ? 1 : -1);
        if (k >= 0 && k < t.sib.length) {
          const nb = g.tracks[t.sib[k]];
          const s2 = this.project(nb, v.x, v.z);
          const ahead = this.gapIn(nb.id, s2, v, true);
          if (ahead.gap > gap + 25 && ahead.lv > lead.v + 2) dir = k - t.idx;
        }
      }
      if (!dir) return;
    }
    const k = t.idx + dir;
    if (k < 0 || k >= t.sib.length) return;
    const lcWhy = v.want >= 0 && v.want !== t.id && t.sib.includes(v.want) ? 'lcMandatory' : blocked ? 'lcBlocked' : 'lcDiscretionary';
    if (dir > 0) v.indR = true;
    else v.indL = true;
    const nb = g.tracks[t.sib[k]];
    const s2 = this.project(nb, v.x, v.z);
    if (s2 < 1 || s2 > nb.len - 1) return;
    const ahead = this.gapIn(nb.id, s2, v, true);
    const behind = this.gapIn(nb.id, s2, v, false);
    // in a slow queue drivers let one in (Singapore: a wave and a nose in)
    const slow = v.v < 2 && behind.lv < 2;
    // safety (as in MOBIL): neither this driver nor the new follower would have to brake harder than
    // ~3 m/s^2 for the change (IDM interaction term with a typical 1.3 s headway, 2 m stand-still gap)
    const need = (gapM: number, vf: number, vl: number) => {
      const sStar = 2 + Math.max(0, vf * 1.3 + (vf * (vf - vl)) / (2 * Math.sqrt(1.8 * 2.4)));
      return 1.8 * Math.pow(sStar / Math.max(0.1, gapM), 2);
    };
    const okAhead = ahead.gap > (slow ? 1.2 : 2.5) && (slow || need(ahead.gap, v.v, ahead.lv) < 3);
    const okBehind = behind.gap > (slow ? 1.0 : 3) && (slow || need(behind.gap, behind.lv, v.v) < 3);
    if (!okAhead || !okBehind) return;
    // move across: same place along the neighbour lane, easing over sideways from where it really is
    // (the lateral offset measured from the new lane's centre line, + left)
    const q = pointAt(nb.pts, nb.cum, s2);
    const latNow = (v.x - q.x) * q.tz - (v.z - q.z) * q.tx;
    // a sibling drawn far away (a split way) is not a lane change
    if (Math.abs(latNow) > (nb.w + t.w) / 2 + 1.2) return;
    v.track = nb.id;
    v.s = s2;
    v.lat = latNow;
    v.latTo = 0;
    this.stats.laneChanges++;
    this.stats[lcWhy] = (this.stats[lcWhy] ?? 0) + 1;
    // settle in the new lane before thinking of another change (no weaving)
    v.lcAt = ctx.t + 3 + this.rng.next() * 3;
    if (v.kind === 'bus') this.planStop(v);
    if (v.want === nb.id || v.want < 0) return;
  }

  /** Gap in a lane ahead of / behind position s (bumper to bumper) and that vehicle's speed. */
  private gapIn(track: number, s: number, self: Vehicle, ahead: boolean) {
    let best = { gap: Infinity, lv: 0 };
    for (const oi of this.occ[track]) {
      const o = this.vehicles[oi];
      if (!o || o === self || !o.alive) continue;
      if (Math.abs(o.lat) > 2.6) continue;
      const d = ahead ? o.s - s : s - o.s;
      if (d < -0.2) continue;
      const gap = d - (o.len + self.len) / 2;
      if (gap < best.gap) best = { gap, lv: o.v };
    }
    return best;
  }

  private filter(v: Vehicle, t: Track, lead: Vehicle | null, gap: number) {
    // queued traffic ahead: ride the line between this lane and the next one to the right
    const queued = lead && lead.kind !== 'moto' && lead.v < 2 && gap < 12;
    if (queued && t.kind === 'lane' && (t.idx < t.sib.length - 1 || t.w > 3.2)) v.latTo = -(t.w / 2 - 0.1);
    else if (!queued && Math.abs(v.latTo) > 0 && v.stopS < 0) {
      // back into the lane once clear, and only into a gap: never sideways into a car beside it
      if (!lead || gap > 25) {
        let beside = false;
        for (const oi of this.occ[t.id]) {
          const o = this.vehicles[oi];
          if (!o || o === v || o.kind === 'moto') continue;
          if (Math.abs(o.s - v.s) < (o.len + v.len) / 2 + 1.5) {
            beside = true;
            break;
          }
        }
        if (!beside) v.latTo = 0;
      }
    }
  }

  // ----------------------------------------------------------------------- stops at the kerb

  /** On entering a lane: decide on a stop along it (taxi stand, drop-off, delivery, parking). */
  private planStop(v: Vehicle) {
    const t = this.g.tracks[v.track];
    if (v.kind === 'bus') {
      // its next stop on this lane: pull in there (a stop already passed is skipped)
      const r = this.busRuns[v.busRun];
      while (r && v.busNext < r.stops.length && r.stops[v.busNext].lane === t.id && r.stops[v.busNext].s < v.s + 4) v.busNext++;
      if (r && v.busNext < r.stops.length && r.stops[v.busNext].lane === t.id) {
        v.stopS = r.stops[v.busNext].s;
        v.stopKind = 'bus';
      }
      return;
    }
    if (t.kind !== 'lane' || t.idx !== 0 || t.len < 30) return;
    const r = this.rng.next();
    v.stopS = -1;
    v.stopKind = '';
    const stands = this.stands.get(t.id);
    if (v.kind === 'taxi' && stands?.length && r < 0.5) {
      v.stopS = stands[Math.floor(this.rng.next() * stands.length)];
      v.stopKind = 'taxi';
    } else if ((v.kind === 'taxi' && r < 0.12) || (v.kind === 'car' && r < 0.035)) {
      // a drop-off where the others can get by: a second lane, or room at the kerb
      if (t.cls >= 1 && (t.sib.length > 1 || t.kerbRoom > 1.2 || t.parkLeft)) {
        v.stopS = 15 + this.rng.next() * (t.len - 30);
        v.stopKind = 'drop';
      }
    } else if ((v.kind === 'van' && r < 0.3) || (v.kind === 'lorry' && r < 0.25)) {
      // deliveries on the shophouse streets, and beside the parked cars of the secondary roads
      if (t.len > 40 && (t.cls >= 2 || (t.cls === 1 && (t.parkLeft || t.sib.length > 2)))) {
        v.stopS = 15 + this.rng.next() * (t.len - 30);
        v.stopKind = 'deliver';
      }
    } else if (v.kind === 'car' && r < 0.12) {
      const free = (this.spotsByLane.get(t.id) ?? []).filter((k) => this.spots[k].by === -1 && this.spots[k].s > v.s + 25);
      if (free.length) {
        const k = free[0];
        this.spots[k].by = this.vehicles.indexOf(v);
        v.spot = k;
        v.stopS = this.spots[k].s + 6.5;
        v.stopKind = 'park';
      }
    }
    if (v.stopS >= 0 && v.stopS < v.s + 15) {
      v.stopS = -1;
      v.stopKind = '';
    }
  }

  private arriveStop(v: Vehicle, ctx: SimContext) {
    if (v.stopKind === 'park' && v.spot >= 0) {
      this.startPark(v);
      return;
    }
    if (v.mode !== 'drive' || v.stopUntil > ctx.t) return;
    if (v.stopKind === 'bus') {
      // doors open, the bus kneels; boarding and alighting by card take 15-45 s at a busy stop
      v.indL = false;
      v.kneel = true;
      v.stopUntil = ctx.t + 12 + this.rng.next() * 33;
      v.departAt = v.stopUntil;
      v.stopS = v.s + 0.2;
      v.held = true;
      this.stats.busStops = (this.stats.busStops ?? 0) + 1;
      this.emit('kneel', v, 0.7);
      this.emit('doors', v, 1);
      return;
    }
    v.hazard = true;
    v.indL = false;
    const r = this.rng.next();
    const dwell = v.stopKind === 'deliver' ? 60 + r * 180 : v.stopKind === 'taxi' ? 12 + r * 40 : 10 + r * 25;
    v.stopUntil = ctx.t + dwell;
    v.mode = 'drive';
    if (v.stopKind === 'deliver') this.stats.deliveries++;
    else this.stats.taxiStops++;
    // held by stopS until stopUntil (see kerbTick)
    v.departAt = v.stopUntil;
    v.stopS = v.s + 0.2;
    v.stopKind = v.stopKind || 'drop';
    v.held = true;
  }

  // ------------------------------------------------------------------- parking in and out

  /** A parked car of the street dressing pulls out (taken from the instanced dressing). */
  private leaveSpot(ctx: SimContext) {
    const cand = this.spots
      .map((sp, k) => ({ sp, k, d: Math.hypot(sp.x - ctx.camX, sp.z - ctx.camZ) }))
      .filter((o) => (o.sp.by === -2 || (o.sp.by >= 0 && this.vehicles[o.sp.by]?.mode === 'parked')) && o.d > 25 && o.d < 170);
    if (!cand.length) return;
    const o = cand[Math.floor(this.rng.next() * cand.length)];
    let v: Vehicle;
    if (o.sp.by === -2) {
      v = this.newVehicle('car');
      if (o.sp.kind) {
        v.style = o.sp.kind;
        v.kind = o.sp.kind === 'van' ? 'van' : 'car';
      }
      if (o.sp.colour) v.colour = o.sp.colour;
      if (o.sp.seed !== undefined) v.seed = o.sp.seed;
      o.sp.take?.();
      o.sp.take = undefined;
      v.track = o.sp.track;
      v.s = o.sp.s;
      v.x = o.sp.x;
      v.z = o.sp.z;
      v.yaw = o.sp.yaw;
      v.mode = 'parked';
      this.vehicles.push(v);
      o.sp.by = this.vehicles.length - 1;
    } else v = this.vehicles[o.sp.by];
    v.spot = o.k;
    v.departAt = ctx.t;
    v.stopUntil = 0;
  }

  private parkedTick(v: Vehicle, ctx: SimContext) {
    v.brake = v.indL = v.indR = v.hazard = false;
    if (v.departAt <= 0 || ctx.t < v.departAt) return;
    // pull out once nobody is close behind in the kerb lane
    const sp = this.spots[v.spot];
    const t = this.g.tracks[sp.track];
    v.indR = true;
    const behind = this.gapIn(t.id, sp.s, v, false);
    if (behind.gap < Math.max(12, behind.lv * 3.5)) return;
    const ahead = this.gapIn(t.id, sp.s, v, true);
    if (ahead.gap < 10) return;
    const j = pointAt(t.pts, t.cum, Math.min(t.len - 0.5, sp.s + 8));
    const p0: [number, number] = [sp.x, sp.z];
    const f0: [number, number] = [Math.sin(sp.yaw), Math.cos(sp.yaw)];
    v.path = bezier(p0, f0, [j.x, j.z], [j.tx, j.tz]);
    v.pathCum = cum(v.path);
    v.pathS = 0;
    v.mode = 'unpark';
    v.v = 0.5;
    sp.by = -1;
    this.stats.parkedOut++;
  }

  private startPark(v: Vehicle) {
    const sp = this.spots[v.spot];
    const t = this.g.tracks[v.track];
    const a = pointAt(t.pts, t.cum, v.s);
    v.path = bezier([a.x, a.z], [a.tx, a.tz], [sp.x, sp.z], [Math.sin(sp.yaw), Math.cos(sp.yaw)]);
    v.pathCum = cum(v.path);
    v.pathS = 0;
    v.mode = 'park';
    v.stopS = -1;
    v.indL = true;
  }

  private manoeuvre(v: Vehicle, dt: number, ctx: SimContext, vi: number) {
    const L = v.pathCum[v.pathCum.length - 1];
    const target = Math.min(2.2, Math.sqrt(2 * 1.2 * Math.max(0, L - v.pathS)) + 0.3);
    v.v += Math.max(-3 * dt, Math.min(1.2 * dt, target - v.v));
    v.pathS += v.v * dt;
    v.roll += v.v * dt;
    v.brake = v.v < 0.6;
    if (v.pathS >= L) {
      if (v.mode === 'unpark') {
        const sp = this.spots[v.spot];
        v.track = sp.track;
        v.s = Math.min(this.g.tracks[sp.track].len - 0.5, sp.s + 8);
        v.mode = 'drive';
        v.path = null;
        v.indR = false;
        v.spot = -1;
        v.lat = v.latTo = 0;
        this.pickDest(v, v.track);
        this.chooseRoute(v);
      } else {
        v.mode = 'parked';
        v.v = 0;
        v.path = null;
        v.indL = false;
        const sp = this.spots[v.spot];
        sp.by = vi;
        v.departAt = ctx.t + 120 + this.rng.next() * 600;
        this.stats.parkedIn++;
      }
    }
  }

  // ----------------------------------------------------------------------------------- pose

  /** World pose from the track (chord between the axles, so turns are smooth) and the lateral offset. */
  pose(v: Vehicle) {
    let fx: number, fz: number, rx: number, rz: number;
    if (v.path) {
      const a = pointOnPath(v.path, v.pathCum, v.pathS + 1.3);
      const b = pointOnPath(v.path, v.pathCum, v.pathS - 1.3);
      fx = a[0];
      fz = a[1];
      rx = b[0];
      rz = b[1];
    } else {
      const t = this.g.tracks[v.track];
      const wb = v.kind === 'moto' ? 0.65 : 1.3;
      const a = this.along(t, v.s + wb, v);
      const b = this.along(t, v.s - wb, v);
      fx = a[0];
      fz = a[1];
      rx = b[0];
      rz = b[1];
    }
    const yaw = Math.atan2(fx - rx, fz - rz);
    let dy = yaw - v.yaw;
    while (dy > Math.PI) dy -= 2 * Math.PI;
    while (dy < -Math.PI) dy += 2 * Math.PI;
    v.steer = Math.max(-0.6, Math.min(0.6, dy * 6));
    v.yaw = yaw;
    const yawL = { x: Math.cos(yaw), z: -Math.sin(yaw) }; // left normal of the heading
    v.x = (fx + rx) / 2 + (v.path ? 0 : yawL.x * v.lat);
    v.z = (fz + rz) / 2 + (v.path ? 0 : yawL.z * v.lat);
  }

  /** Point at s along a track, running on into the next track of the route (or back into the previous one). */
  private along(t: Track, s: number, v: Vehicle): [number, number] {
    if (s > t.len) {
      const nx = t.kind === 'lane' ? (v.next >= 0 && this.g.tracks[v.next].src === t.id ? v.next : -1) : t.out[0];
      if (nx >= 0) {
        const n = this.g.tracks[nx];
        const q = pointAt(n.pts, n.cum, Math.min(n.len, s - t.len));
        return [q.x, q.z];
      }
    }
    const q = pointAt(t.pts, t.cum, s);
    return [q.x, q.z];
  }

  /** Vehicles within r m of (x, z) (for collisions, the engine's buses and the camera). */
  near(x: number, z: number, r: number, out: Vehicle[] = []) {
    out.length = 0;
    for (const v of this.vehicles) if (v.alive && Math.abs(v.x - x) < r && Math.abs(v.z - z) < r && Math.hypot(v.x - x, v.z - z) < r) out.push(v);
    return out;
  }

  /** Bumper gap to the nearest vehicle ahead of a box in a corridor (for the engine's buses). */
  gapAhead(x: number, z: number, yaw: number, hl: number, hw: number, range = 60) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    let gap = Infinity, lv = 0;
    for (const v of this.vehicles) {
      if (!v.alive) continue;
      const dx = v.x - x, dz = v.z - z;
      if (Math.abs(dx) > range || Math.abs(dz) > range) continue;
      const ahead = dx * fx + dz * fz;
      if (ahead <= 0 || ahead > range) continue;
      const lat = dx * fz - dz * fx;
      if (Math.abs(lat) > hw + v.wid / 2 + 0.3) continue;
      const gp = ahead - hl - v.len / 2;
      if (gp < gap) {
        gap = gp;
        lv = v.mode === 'drive' ? v.v * Math.cos(v.yaw - yaw) : 0;
      }
    }
    return { gap, lv: Math.max(0, lv) };
  }

  /** Kerb stops end: called each step for held vehicles (taxis, deliveries). */
  kerbTick(ctx: SimContext) {
    for (const v of this.vehicles) {
      const h = v;
      if (!h.held || v.mode !== 'drive') continue;
      if (ctx.t < v.departAt) {
        v.stopS = v.s + 0.2;
        continue;
      }
      // hazards off, right indicator, wait for a gap behind, then away
      v.hazard = false;
      v.indR = true;
      const t = this.g.tracks[v.track];
      const behind = this.gapIn(t.id, v.s, v, false);
      // a moving car close behind: wait; one stopped behind lets it out
      if (behind.lv > 1 && behind.gap < Math.max(8, behind.lv * 2.5)) continue;
      h.held = false;
      const wasBus = v.stopKind === 'bus';
      v.stopS = -1;
      v.stopKind = '';
      v.latTo = 0;
      this.emit('pullout', v, v.kind === 'bus' || v.kind === 'lorry' ? 0.8 : 0.5);
      if (wasBus) {
        // doors shut, up off the kerb, right indicator on while it pulls out; on to the next stop
        v.kneel = false;
        this.emit('doors', v, 0);
        this.emit('unkneel', v, 0.6);
        v.busNext++;
        v.lcAt = ctx.t + 3;
        this.chooseRoute(v);
        this.planStop(v);
      }
    }
  }
}

function cum(p: [number, number][]) {
  const c = [0];
  for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return c;
}

function pointOnPath(p: [number, number][], c: number[], s: number): [number, number] {
  if (s <= 0) {
    const l = c[1] || 1;
    return [p[0][0] + ((p[1][0] - p[0][0]) / l) * s, p[0][1] + ((p[1][1] - p[0][1]) / l) * s];
  }
  const L = c[c.length - 1];
  if (s >= L) {
    const n = p.length;
    const l = L - c[n - 2] || 1;
    return [p[n - 1][0] + ((p[n - 1][0] - p[n - 2][0]) / l) * (s - L), p[n - 1][1] + ((p[n - 1][1] - p[n - 2][1]) / l) * (s - L)];
  }
  let i = 1;
  while (c[i] < s) i++;
  const u = (s - c[i - 1]) / (c[i] - c[i - 1] || 1);
  return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * u, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * u];
}

function bezier(a: [number, number], ta: [number, number], b: [number, number], tb: [number, number]): [number, number][] {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const k = d * 0.45;
  const c1 = [a[0] + ta[0] * k, a[1] + ta[1] * k], c2 = [b[0] - tb[0] * k, b[1] - tb[1] * k];
  const out: [number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12, w = 1 - u;
    out.push([w * w * w * a[0] + 3 * w * w * u * c1[0] + 3 * w * u * u * c2[0] + u * u * u * b[0], w * w * w * a[1] + 3 * w * w * u * c1[1] + 3 * w * u * u * c2[1] + u * u * u * b[1]]);
  }
  return out;
}
