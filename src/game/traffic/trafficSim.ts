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
}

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
/** Share of the moving fleet by road class, as density (vehicles per lane-km at midday). */
const DENSITY = [17, 14, 3.2, 0.6];

export interface SimOptions {
  /** vehicles in the district at midday (tier) */
  base: number;
  seed?: number;
  taxiStands?: { x: number; z: number; lots: number }[];
  /** kerbside parked vehicles that may leave (the street dressing) */
  parked?: ParkSpot[];
  /** LTA bus stops */
  busStops?: { x: number; z: number; code: string }[];
  /** bus corridors: the road the buses run along, the services on it (number, destination shown) and buses per hour at midday */
  busLines?: BusLine[];
}

export interface BusLine {
  road: string;
  services: { no: string; dest: string }[];
  perHour: number;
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
  /** per kerb lane: bus stop positions along it */
  busStopsAt: Map<number, number[]> = new Map();
  private busLines: { line: BusLine; starts: number[]; next: number }[] = [];
  spots: ParkSpot[] = [];
  /** spots indexed by lane */
  spotsByLane: Map<number, number[]> = new Map();
  stats: Record<string, number> = { cleared: 0, spawned: 0, left: 0, parkedOut: 0, parkedIn: 0, taxiStops: 0, deliveries: 0, laneChanges: 0, stepMs: 0, steps: 0, simulated: 0 };
  private nextId = 1;
  private sources: number[];
  private srcW: number[];
  private laneIdx: number[];

  constructor(public g: LaneGraph, o: SimOptions) {
    this.rng = new Rng(o.seed ?? 12345);
    this.base = o.base;
    this.occ = g.tracks.map(() => []);
    this.sources = g.sources.filter((i) => g.tracks[i].len > 8);
    this.srcW = this.sources.map((i) => CLASS_W[g.tracks[i].cls] * (g.tracks[i].idx === 0 ? 1 : 0.8));
    this.laneIdx = g.tracks.filter((t) => t.kind === 'lane').map((t) => t.id);
    for (const st of o.taxiStands ?? []) {
      const p = this.nearestKerb(st.x, st.z, 9);
      if (!p) continue;
      const l = this.stands.get(p.track) ?? [];
      l.push(Math.max(6, Math.min(this.g.tracks[p.track].len - 4, p.s)));
      this.stands.set(p.track, l);
    }
    for (const sp of o.parked ?? []) this.addSpot(sp);
    for (const bs of o.busStops ?? []) {
      const p = this.nearestKerb(bs.x, bs.z, 13);
      if (!p || p.lat < 0) continue;
      const l = this.busStopsAt.get(p.track) ?? [];
      l.push(p.s);
      this.busStopsAt.set(p.track, l);
    }
    for (const line of o.busLines ?? []) {
      // the upstream ends of the corridor: its kerb lanes no lane of the same road feeds
      const kerb = this.laneIdx.map((i) => g.tracks[i]).filter((t) => t.name === line.road && t.idx === 0);
      const fed = new Set<number>();
      for (const t of kerb) for (const c of t.out) fed.add(g.tracks[c].out[0]);
      const starts = kerb.filter((t) => !fed.has(t.id)).map((t) => t.id);
      if (starts.length) this.busLines.push({ line, starts, next: 0 });
    }
  }

  /** Nearest kerb lane point within r m: lane, s, lateral (+ left). */
  nearestKerb(x: number, z: number, r: number, yaw?: number) {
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
    } else if (kind === 'bus') {
      // LTA's fleet is roughly half double-deckers
      style = r.next() < 0.5 ? 'double' : 'single';
      len = style === 'double' ? 11.4 : 12.0;
      wid = 2.5;
      colour = '#8fcf2f';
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
      v0f: 0.85 + r.next() * 0.3,
      aMax: kind === 'moto' ? 2.6 : heavy ? 1.0 : 1.5 + r.next() * 0.5,
      bComf: heavy ? 1.6 : 2.2,
      T: kind === 'moto' ? 0.8 : 0.9 + r.next() * 0.4,
      s0: kind === 'moto' ? 1.0 : 1.5 + r.next() * 0.5,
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
    };
  }

  /** Place a new vehicle on a lane at s (route chosen, pose set). */
  private place(v: Vehicle, track: number, s: number, speed: number) {
    v.track = track;
    v.s = s;
    v.v = speed;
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
    // buses already on their corridors (about one per 250 m of corridor at midday)
    for (const b of this.busLines) {
      const kerb = this.laneIdx.map((i) => g.tracks[i]).filter((t) => t.name === b.line.road && t.idx === 0 && t.len > 30);
      const corridor = kerb.reduce((a, t) => a + t.len, 0);
      const n = Math.round(((corridor / 250) * b.line.perHour * hourFactor(this.hour)) / 24);
      for (let k = 0; k < n && kerb.length; k++) {
        const t = kerb[Math.floor(this.rng.next() * kerb.length)];
        const s = 8 + this.rng.next() * (t.len - 16);
        if (this.vehicles.some((o) => o.track === t.id && Math.abs(o.s - s) < 16)) continue;
        this.placeBus(b.line, t.id, s);
      }
    }
    for (let i = 0; i < warmS / 0.25; i++) {
      ctx.t += 0.25;
      this.step(0.25, ctx, true);
    }
  }

  /** Buses of the real services on their corridors, at the hour's frequency. */
  private spawnBuses(ctx: SimContext, warm: boolean) {
    for (const b of this.busLines) {
      if (ctx.t < b.next) continue;
      const f = Math.max(0.25, hourFactor(this.hour));
      b.next = ctx.t + (3600 / (b.line.perHour * f)) * (0.6 + this.rng.next() * 0.8);
      const id = b.starts[Math.floor(this.rng.next() * b.starts.length)];
      const t = this.g.tracks[id];
      const occ = this.occ[id];
      if (occ.some((i) => this.vehicles[i] && this.vehicles[i].s < 16)) continue;
      if (!warm && Math.hypot(t.pts[0][0] - ctx.camX, t.pts[0][1] - ctx.camZ) < 90) continue;
      this.placeBus(b.line, id, 6);
    }
  }

  private placeBus(line: BusLine, track: number, s: number) {
    const v = this.newVehicle('bus');
    const sv = line.services[Math.floor(this.rng.next() * line.services.length)];
    v.livery = `${sv.no}|${sv.dest}`;
    v.aMax = 0.9;
    v.bComf = 1.5;
    v.T = 1.5;
    v.s0 = 2.5;
    v.v0f = 0.85;
    (v as Vehicle & { busRoad?: string }).busRoad = line.road;
    this.place(v, track, s, 6);
    this.stats.buses = (this.stats.buses ?? 0) + 1;
  }

  private spawnAtSource(ctx: SimContext) {
    if (!this.sources.length) return;
    const tot = this.srcW.reduce((a, b) => a + b, 0);
    let r = this.rng.next() * tot, k = 0;
    while (k < this.sources.length - 1 && r > this.srcW[k]) r -= this.srcW[k++];
    const id = this.sources[k];
    const t = this.g.tracks[id];
    const occ = this.occ[id];
    if (occ.length && this.vehicles[occ[0]] && this.vehicles[occ[0]].s < 14) return;
    const p = t.pts[0];
    // never pop in where the camera can see it close up
    if (Math.hypot(p[0] - ctx.camX, p[1] - ctx.camZ) < 90) return;
    this.place(this.newVehicle(pick(MIX, this.rng.next())), id, 2.5, t.vmax * 0.7);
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
          // buses keep to their corridor
          if (v.kind === 'bus') {
            const road = (v as Vehicle & { busRoad?: string }).busRoad;
            w = to.cls > 1 || ct.turn === 'U' ? 0 : to.name === road ? 50 : ct.turn === 'S' ? 1 : 0.05;
          }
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
      // buses keep to the kerb lane (the stops)
      const want = v.kind === 'bus' ? 0 : t.idx;
      const d = Math.abs(this.g.tracks[this.g.tracks[c].src].idx - want) + Math.abs(this.g.tracks[this.g.tracks[c].out[0]].idx - (v.kind === 'bus' ? 0 : this.g.tracks[this.g.tracks[c].out[0]].idx)) + this.rng.next() * 0.5;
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
        if (f.kind === 'moto' || ld.kind === 'moto' || Math.abs(f.lat - ld.lat) > 1.0 || f.mode !== 'drive') continue;
        const min = (f.len + ld.len) / 2 + 0.3;
        if (ld.s - f.s < min) {
          f.s = ld.s - min;
          f.v = Math.min(f.v, ld.v);
        }
      }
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
      this.drive(v, sdt, ctx, i, d < 80);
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
    const tgt = this.target();
    const moving = this.vehicles.filter((v) => v.mode !== 'parked').length;
    if (moving < tgt) for (let k = 0; k < (warm ? 3 : 1); k++) this.spawnAtSource(ctx);
    this.spawnBuses(ctx, warm);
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
    const free = 1 - Math.pow(v.v / Math.max(0.1, v0), 4);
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
          return o.s - o.len / 2 - (o.v > 2.5 ? o.v * 2 : 0);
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
    // at a signalised junction the lights keep the crossing flows apart: only traffic released in the
    // same phase (turns across oncoming traffic, merges) has to be given way to
    const sigOf = (lane: number) => {
      const sl = ctx.stopsOf(g.tracks[lane]);
      return sl.length ? sl[sl.length - 1].grp + sl[sl.length - 1].off * 10 : null;
    };
    const mine = sigOf(c.src);
    for (const k of c.conflicts) {
      const theirs = sigOf(g.tracks[k].src);
      const otherPhase = mine !== null && theirs !== null && mine !== theirs;
      // anyone already in a crossing connector (and not nearly through it) has the junction
      for (const oi of this.occ[k]) {
        const o = this.vehicles[oi];
        if (!o || !o.alive) continue;
        if (otherPhase && o.s > g.tracks[k].len * 0.6) continue;
        // a merge: wait until the one ahead is well into it
        if (g.tracks[k].out[0] === c.out[0] && o.s > 8) continue;
        v.gate = 'box:' + g.tracks[k].turn + (o.v < 0.2 ? ':still:' + o.why : '');
        return false;
      }
      const ck = g.tracks[k];
      if (waited > 14 || otherPhase) continue; // nobody waits for ever: only the occupied box stops it now
      // someone with priority about to take it
      const higher = ck.rank < c.rank || (ck.rank === c.rank && ck.turn === 'S' && c.turn !== 'S');
      if (!higher) continue;
      for (const oi of this.occ[ck.src]) {
        const o = this.vehicles[oi];
        if (!o || !o.alive || o.next !== k || o.stopping || o.mode !== 'drive') continue;
        const dist = g.tracks[ck.src].len - (o.s + o.len / 2);
        if (dist < Math.max(10, o.v * 4) && (o.v > 1 || dist < 6)) {
          v.gate = 'prio:' + (o.v < 0.2 ? 'still:' + o.why : 'moving');
          return false;
        }
      }
    }
    return true;
  }

  private drive(v: Vehicle, dt: number, ctx: SimContext, vi: number, near: boolean) {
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
        if (d < 25 && d > -1 && !v.stopping) {
          if (!this.mayEnter(v, c, ctx)) {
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
          v.next = t.out[Math.floor(this.rng.next() * t.out.length)];
          v.want = t.id;
        } else lim(this.idm(v, v0, Math.max(0.05, d), 0), v.next < 0 ? 'noroute' : 'lanechg');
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
    const blocked = lead && gap < 25 && lead.v < 0.5 && (lead.hazard || lead.mode !== 'drive');
    if (!dir && blocked && remain > 25) {
      const opts = [t.idx + 1, t.idx - 1].filter((k) => k >= 0 && k < t.sib.length);
      if (opts.length) dir = opts[0] - t.idx;
      else {
        // one lane: squeeze past on the right where the street is wide enough (or wait)
        const need = (lead.wid + v.wid) / 2 + 0.35;
        const room = lead.lat + t.w / 2 + (t.parkLeft ? 0 : 0) - v.wid / 2 + 0.6;
        if (room >= need && v.kind !== 'lorry') v.latTo = Math.max(-1.4, lead.lat - need);
        return;
      }
    } else if (!blocked && v.latTo < 0 && v.mode === 'drive' && v.kind !== 'moto') v.latTo = 0;
    if (!dir) {
      // discretionary: a much faster lane next door, away from the junction
      if (v.kind !== 'bus' && lead && gap < 30 && lead.v < v.v + 0.5 && remain > 120 && this.rng.next() < 0.1) {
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
    if (dir > 0) v.indR = true;
    else v.indL = true;
    const nb = g.tracks[t.sib[k]];
    const s2 = this.project(nb, v.x, v.z);
    if (s2 < 1 || s2 > nb.len - 1) return;
    const ahead = this.gapIn(nb.id, s2, v, true);
    const behind = this.gapIn(nb.id, s2, v, false);
    // in a slow queue drivers let one in (Singapore: a wave and a nose in)
    const slow = v.v < 2 && behind.lv < 2;
    const okAhead = ahead.gap > (slow ? 1.2 : Math.max(2.5, v.v * 0.6));
    const okBehind = behind.gap > (slow ? 1.0 : Math.max(3, behind.lv * 1.1 - v.v * 0.5));
    if (!okAhead || !okBehind) return;
    // move across: same place along the neighbour lane, easing over sideways
    const off = (nb.idx - t.idx) * -((nb.w + t.w) / 2); // + left: a higher index is to the right
    v.track = nb.id;
    v.s = s2;
    v.lat = v.lat - off;
    v.latTo = 0;
    this.stats.laneChanges++;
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
      // back into the lane once clear
      if (!lead || gap > 25) v.latTo = 0;
    }
  }

  // ----------------------------------------------------------------------- stops at the kerb

  /** On entering a lane: decide on a stop along it (taxi stand, drop-off, delivery, parking). */
  private planStop(v: Vehicle) {
    const t = this.g.tracks[v.track];
    if (t.kind !== 'lane' || t.idx !== 0 || t.len < 30) return;
    const r = this.rng.next();
    v.stopS = -1;
    v.stopKind = '';
    const stands = this.stands.get(t.id);
    if (v.kind === 'bus') {
      // the next bus stop along this kerb lane: front door at the pole
      const st = (this.busStopsAt.get(t.id) ?? []).map((q) => q + v.len / 2 - 3.2).filter((q) => q > v.s + 12 && q < t.len - 1);
      if (st.length) {
        v.stopS = Math.min(...st);
        v.stopKind = 'bus';
      }
    } else if (v.kind === 'taxi' && stands?.length && r < 0.5) {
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
    // (a bus at its stop shows no hazards)
    v.hazard = v.stopKind !== 'bus';
    v.indL = false;
    const r = this.rng.next();
    const dwell = v.stopKind === 'bus' ? 12 + r * 25 : v.stopKind === 'deliver' ? 60 + r * 180 : v.stopKind === 'taxi' ? 12 + r * 40 : 10 + r * 25;
    if (v.stopKind === 'bus') this.stats.busStops = (this.stats.busStops ?? 0) + 1;
    v.stopUntil = ctx.t + dwell;
    v.mode = 'drive';
    if (v.stopKind === 'deliver') this.stats.deliveries++;
    else if (v.stopKind !== 'bus') this.stats.taxiStops++;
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
      v.stopS = -1;
      v.stopKind = '';
      v.latTo = 0;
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
