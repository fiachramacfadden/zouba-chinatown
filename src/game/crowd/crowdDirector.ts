// Crowd director (switch heroCrowd): the population and behaviour layer over the existing people code.
//
// Everyone in the district is an agent: cheap data that walks its street lane, stops at stalls and shop fronts,
// joins queues, stands talking in groups, sits on stools in the five-foot ways or minds a shop door. Only the
// agents nearest the camera get a body: a full skinned Rocketbox person from the engine (the same bodies, clothes,
// props, faces and reactions as every other person, peopleLook.ts), made on demand, cached and reused. Beyond the
// tier's people distance the far crowd (farCrowd.ts) draws the rest as instanced 3D bodies baked from the same
// people in walk-cycle frames. Nothing is a sprite or a silhouette, and nothing cheaper than a full body is drawn
// inside the tier's people distance (45 / 65 / 110 m).
//
// How many people stand where at what hour comes from crowdPlan.ts (measured from dated photos).
import * as THREE from 'three';
import {
  ACTIVITY_MIX, BROWSE_CHANCE, BROWSE_DWELL, BUDGETS, WALK_SPEED, densityAt, groupSize, hawkerOccupancy, rng, streetDef, weighted, whoMix,
  type CrowdBudget, type DayKind, type StreetDef, type Who,
} from './crowdPlan';
import type { FarCrowd } from './farCrowd';

export interface CrowdRoad { p: [number, number][]; w: number; k: string; n?: string }

/** A place people stop at: a stall or shop front (browse), a takeaway counter (queue), a door (keeper), a stool (sit). */
export interface CrowdSpot {
  x: number; z: number;
  /** the way a person there faces */
  yaw: number;
  kind: 'browse' | 'queue' | 'keeper' | 'sit';
  /** a restaurant seat (terrace tables): filled by the meal-time occupancy, by diners of the street's own mix */
  diner?: boolean;
}

export type BodyMode = 'walk' | 'stand' | 'chat' | 'sit' | 'keeper';
export type Pose = 'walk' | 'idle' | 'talk';

export interface SpawnReq {
  who: Who;
  female: boolean;
  seed: number;
  mode: BodyMode;
  x: number; z: number; yaw: number;
  /** a child walking with this body's parent */
  parent?: CrowdBody;
  /** faces bound near the spawn point (no two alike within FACE_RADIUS) */
  avoidFaces?: Set<string>;
  cap?: string;
}

/** What the engine hands back for a spawned person. */
export interface CrowdBody {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  person: {
    base: THREE.AnimationAction;
    react: THREE.AnimationAction | null;
    homeYaw: number;
    stroller?: { pauseUntil: number };
    knock?: unknown;
  };
  clips: { idle: THREE.AnimationClip; walk: THREE.AnimationClip; talk: THREE.AnimationClip };
  /** ground speed (m/s) of the walk clip at time scale 1 */
  walkSpeed: number;
  mode: BodyMode;
  who: Who;
  female: boolean;
  child: boolean;
  pose: Pose;
  /** the ethnicity of the body (for a child beside a parent) */
  eth?: string;
  /** the face it wears (crowd bodies share heads): no two alike close together */
  face?: string;
  /** fade uniforms of its materials (crowd/fade.ts): 1 solid, 0 gone */
  fade?: { value: number }[];
}

export interface CrowdHost {
  spawn(q: SpawnReq): CrowdBody | null;
  despawn(b: CrowdBody): void;
  /** take a body out of the world but keep it for reuse (its carried things are dropped) */
  park(b: CrowdBody): void;
  /** put a parked body back (it picks up something to carry again) */
  unpark(b: CrowdBody): void;
  floorY(x: number, z: number): number;
  /** a person of radius r cannot stand here */
  blocked(x: number, z: number, r: number): boolean;
  /** the player's position (people step round them) */
  player(): { x: number; z: number } | null;
}

interface Lane {
  id: number;
  street: StreetDef;
  pts: [number, number][];
  cum: number[];
  len: number;
  /** street width this lane stands for (m), for the area that sets its head count */
  width: number;
  /** half-width people spread over either side of the line */
  spread: number;
  spots: LaneSpot[];
  ends: [LaneEnd[], LaneEnd[]];
}
interface LaneEnd { lane: Lane; atStart: boolean }
interface LaneSpot {
  id: number;
  s: number;
  side: number;
  yaw: number;
  kind: 'browse' | 'queue';
  users: number;
  cap: number;
  queue: Agent[];
  servedAt: number;
}

type State = 'walk' | 'stop' | 'queue' | 'chat' | 'sit' | 'keeper' | 'pause';

interface Agent {
  id: number;
  who: Who;
  female: boolean;
  child: boolean;
  seed: number;
  cap?: string;
  state: State;
  // lane agents
  lane?: Lane;
  s: number;
  side: number;
  sideHome: number;
  dir: 1 | -1;
  speed: number;
  until: number;
  spot?: LaneSpot;
  lastSpot?: LaneSpot;
  tS: number;
  tSide: number;
  faceYaw: number;
  leader?: Agent;
  followers: Agent[];
  offSide: number;
  offBack: number;
  // where it is now
  x: number;
  z: number;
  yaw: number;
  moving: boolean;
  pose: Pose;
  phase: number;
  heldUntil: number;
  body?: CrowdBody;
  mode: BodyMode;
  dist: number;
  lastBound: number;
  /** lane distance at which this walker next considers a short pause (look round, check a phone, wait in shade) */
  nextPause: number;
  /** how solid the near body is (0..1); the far crowd draws the rest (crowd/fade.ts) */
  fade: number;
}

/** metres within which no two bound people wear the same face (faces read to about 25 m) */
const FACE_RADIUS = 30;
/** metres over which a near body dissolves into its far-crowd copy, and seconds a new body takes to dissolve in */
export const FADE_BAND = 6;
export const FADE_IN = 0.6;
/** the far crowd also stands in for people inside the people distance that have no body yet (still being made,
 *  or over the tier's body cap), but never closer than this */
export const FAR_MIN = 30;
/** seconds simulated when the clock is set */
const PREROLL = 60;

const _v = new THREE.Vector3();
const _sphere = new THREE.Sphere(new THREE.Vector3(), 1.4);

function who(a: { who: Who }) {
  return a.who;
}

function wrap(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function cumOf(pts: [number, number][]) {
  const c = [0];
  for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return c;
}

function offsetLine(pts: [number, number][], off: number): [number, number][] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    return [p[0] + (dz / l) * off, p[1] - (dx / l) * off];
  });
}

/** Point, unit direction (increasing s) and left normal on a lane at distance s. */
function sampleLane(l: Lane, s: number, out: { x: number; z: number; hx: number; hz: number }) {
  const c = l.cum;
  const ss = Math.max(0, Math.min(l.len, s));
  let lo = 0, hi = c.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (c[m] <= ss) lo = m;
    else hi = m;
  }
  const a = l.pts[lo], b = l.pts[hi];
  const seg = c[hi] - c[lo] || 1;
  const f = (ss - c[lo]) / seg;
  out.x = a[0] + (b[0] - a[0]) * f;
  out.z = a[1] + (b[1] - a[1]) * f;
  out.hx = (b[0] - a[0]) / seg;
  out.hz = (b[1] - a[1]) / seg;
  return out;
}
const _p = { x: 0, z: 0, hx: 1, hz: 0 };

/** Project a point onto a lane: distance along it and signed offset (left of increasing s positive). */
function projectLane(l: Lane, x: number, z: number) {
  let best = { s: 0, side: 0, d: Infinity };
  for (let i = 0; i < l.pts.length - 1; i++) {
    const [ax, az] = l.pts[i], [bx, bz] = l.pts[i + 1];
    const dx = bx - ax, dz = bz - az;
    const L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    const px = ax + dx * t, pz = az + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best.d) {
      const L = Math.sqrt(L2);
      // left normal of (hx, hz) is (-hz, hx)
      const side = ((x - px) * -dz + (z - pz) * dx) / L;
      best = { s: l.cum[i] + t * L, side, d };
    }
  }
  return best;
}

export interface CrowdStats {
  agents: number;
  bound: number;
  far: number;
  cached: number;
  byState: Record<string, number>;
  spawnMs: number;
  /** agents due a body that have none yet (bodies are made a few per frame) */
  pending: number;
  updateMs: number;
  hour: number;
  day: DayKind;
}

/** Chains the ways of one street (same name and kind) whose ends meet within 1.5 m into single polylines. */
function joinWays(roads: CrowdRoad[]): CrowdRoad[] {
  const out: CrowdRoad[] = [];
  const pool = roads.map((r) => ({ ...r, p: r.p.slice() as [number, number][] }));
  const used = new Set<number>();
  const near = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.5;
  for (let i = 0; i < pool.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    const r = pool[i];
    if (!r.n || r.p.length < 2 || r.k === 'hall') { out.push(r); continue; }
    let grew = true;
    while (grew) {
      grew = false;
      for (let j = 0; j < pool.length; j++) {
        if (used.has(j)) continue;
        const q = pool[j];
        if (q.n !== r.n || q.k !== r.k || q.p.length < 2) continue;
        const a0 = r.p[0], a1 = r.p[r.p.length - 1], b0 = q.p[0], b1 = q.p[q.p.length - 1];
        if (near(a1, b0)) r.p = [...r.p, ...q.p.slice(1)];
        else if (near(a1, b1)) r.p = [...r.p, ...q.p.slice(0, -1).reverse()];
        else if (near(a0, b1)) r.p = [...q.p.slice(0, -1), ...r.p];
        else if (near(a0, b0)) r.p = [...q.p.slice(1).reverse(), ...r.p];
        else continue;
        r.w = Math.max(r.w, q.w);
        used.add(j);
        grew = true;
      }
    }
    out.push(r);
  }
  return out;
}

export class CrowdDirector {
  readonly budget: CrowdBudget;
  private lanes: Lane[] = [];
  agents: Agent[] = [];
  private free: CrowdBody[] = [];
  private time = 0;
  private lastPick = -1;
  private hour = 12.5;
  private day: DayKind = 'weekday';
  private nextId = 1;
  private frustum = new THREE.Frustum();
  private pv = new THREE.Matrix4();
  far: FarCrowd | null = null;
  /** how many bodies exist (bound + cached) */
  private made = 0;
  stats: CrowdStats = { agents: 0, bound: 0, far: 0, cached: 0, byState: {}, spawnMs: 0, pending: 0, updateMs: 0, hour: 12.5, day: 'weekday' };
  /** centre and radius of the populated area (the play area) */
  private centre = { x: 0, z: 150 };
  private radius = 330;
  private fixedSpots: { spot: CrowdSpot; street: StreetDef; used: boolean }[] = [];

  constructor(
    private host: CrowdHost,
    roads: CrowdRoad[],
    spots: CrowdSpot[],
    tier: 'low' | 'medium' | 'high',
    opts: { centre?: { x: number; z: number }; radius?: number } = {},
  ) {
    this.budget = BUDGETS[tier];
    if (opts.centre) this.centre = opts.centre;
    if (opts.radius) this.radius = opts.radius;
    this.buildLanes(roads);
    this.attachSpots(spots);
  }

  // ---------------------------------------------------------------- lanes and spots

  private buildLanes(roads: CrowdRoad[]) {
    const host = this.host;
    const free = (x: number, z: number) => !host.blocked(x, z, 0.4) && Math.abs(host.floorY(x, z) - 0.12) < 0.35;
    let id = 0;
    // a street that OSM splits into several ways (Pagoda St breaks at every junction and kerb change) is walked as one
    // line: lanes built way by way each ended at the joint, and the short ways lost every line an obstacle cut below
    // the minimum run, which left the middle of Pagoda St empty for 30 m in front of the v04 camera (2026-12-10)
    roads = joinWays(roads);
    for (const r of roads) {
      if (!r.n || r.p.length < 2) continue;
      const mid = r.p[Math.floor(r.p.length / 2)];
      if (Math.hypot(mid[0] - this.centre.x, mid[1] - this.centre.z) > this.radius + 60) continue;
      const hall = r.k === 'hall';
      const ped = r.k === 'pedestrian' || r.k === 'footway';
      const road = /primary|secondary|tertiary|residential|unclassified|service|living_street/.test(r.k);
      if (!ped && !road && !hall) continue;
      const st = streetDef(r.n);
      if (hall) {
        // an aisle inside a building (Maxwell Food Centre): one line at the given width, on its own raised floor
        const cum = cumOf(r.p);
        let run: [number, number][] = [];
        const flushHall = () => {
          if (run.length > 2) {
            const c = cumOf(run);
            if (c[c.length - 1] >= 8) this.lanes.push({ id: id++, street: st, pts: run, cum: c, len: c[c.length - 1], width: r.w, spread: Math.max(0.15, r.w * 0.18), spots: [], ends: [[], []] });
          }
          run = [];
        };
        const lnTmp: Lane = { id: -1, street: st, pts: r.p, cum, len: cum[cum.length - 1], width: 0, spread: 0, spots: [], ends: [[], []] };
        for (let d = 0; d <= lnTmp.len; d += 1) {
          sampleLane(lnTmp, d, _p);
          if (host.blocked(_p.x, _p.z, 0.3)) flushHall();
          else run.push([_p.x, _p.z]);
        }
        flushHall();
        continue;
      }
      // pedestrian streets: the open paving between stall fronts (or shop fronts) measured in the game, not the OSM
      // width (Pagoda St: OSM 6.2 m, stall front to stall front 9 m, as in the photos the density was counted on)
      const W = ped ? this.openWidth(r.p, r.w) : r.w;
      // pedestrian streets: three lines across the paving; roads: a line on each footpath (five-foot way side)
      // (five lines across a pedestrian street, each person wandering about its line: on three lines a view down
      // the street lined people up one behind another, and the photos show them spread across the whole width)
      const offs = ped ? [-W * 0.38, -W * 0.19, 0, W * 0.19, W * 0.38] : [-(r.w / 2 + 1.3), r.w / 2 + 1.3];
      const width = ped ? W / offs.length : 3.2;
      const spread = ped ? Math.max(0.35, W * 0.05) : 0.45;
      for (const off of offs) {
        const line = offsetLine(r.p, off);
        const dense: [number, number][] = [];
        for (let i = 0; i < line.length - 1; i++) {
          const [ax, az] = line[i], [bx, bz] = line[i + 1];
          const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5));
          for (let k = 0; k < n; k++) dense.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
        }
        dense.push(line[line.length - 1]);
        let run: [number, number][] = [];
        const flush = () => {
          if (run.length > 2) {
            const cum = cumOf(run);
            const len = cum[cum.length - 1];
            // (6 m on pedestrian streets: between a kiosk and the next the walkable run is often 8-12 m, and the people
            // walking it are the ones nearest a camera in the street)
            if (len >= (ped ? 6 : 14)) this.lanes.push({ id: id++, street: st, pts: run, cum, len, width, spread, spots: [], ends: [[], []] });
          }
          run = [];
        };
        for (const pt of dense) {
          if (Math.hypot(pt[0] - this.centre.x, pt[1] - this.centre.z) > this.radius || !free(pt[0], pt[1])) flush();
          else run.push(pt);
        }
        flush();
      }
    }
    // lane ends within 7 m of each other join up (walkers carry on round corners instead of turning back)
    for (const a of this.lanes) {
      for (const ea of [0, 1] as const) {
        const pa = ea === 0 ? a.pts[0] : a.pts[a.pts.length - 1];
        for (const b of this.lanes) {
          if (b === a) continue;
          for (const eb of [0, 1] as const) {
            const pb = eb === 0 ? b.pts[0] : b.pts[b.pts.length - 1];
            if (Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) < 7) a.ends[ea].push({ lane: b, atStart: eb === 0 });
          }
        }
      }
    }
  }

  /** Median open width across a pedestrian street: from the centreline out to the first stall, step or wall. */
  private openWidth(p: [number, number][], osmW: number): number {
    const ws: number[] = [];
    const cum = cumOf(p);
    const len = cum[cum.length - 1];
    const l: Lane = { id: -1, street: streetDef(''), pts: p, cum, len, width: 0, spread: 0, spots: [], ends: [[], []] };
    for (let s = 4; s < len - 4; s += 6) {
      sampleLane(l, s, _p);
      if (this.host.blocked(_p.x, _p.z, 0.3)) continue;
      let w = 0;
      for (const sg of [-1, 1]) {
        let d = 0.5;
        while (d < 9 && !this.host.blocked(_p.x - _p.hz * d * sg, _p.z + _p.hx * d * sg, 0.3) && Math.abs(this.host.floorY(_p.x - _p.hz * d * sg, _p.z + _p.hx * d * sg) - 0.12) < 0.35) d += 0.5;
        w += d;
      }
      ws.push(w);
    }
    if (!ws.length) return osmW;
    ws.sort((a, b) => a - b);
    return Math.max(osmW, ws[Math.floor(ws.length / 2)]);
  }

  private attachSpots(spots: CrowdSpot[]) {
    let id = 0;
    for (const sp of spots) {
      if (Math.hypot(sp.x - this.centre.x, sp.z - this.centre.z) > this.radius) continue;
      if (this.host.blocked(sp.x, sp.z, 0.25)) continue;
      if (sp.kind === 'browse' || sp.kind === 'queue') {
        // the lane it is beside (within 5 m)
        let best: { l: Lane; s: number; side: number; d: number } | null = null;
        for (const l of this.lanes) {
          const pr = projectLane(l, sp.x, sp.z);
          if (pr.d < 5.5 && (!best || pr.d < best.d)) best = { l, ...pr };
        }
        if (!best || best.s < 2 || best.s > best.l.len - 2) continue;
        best.l.spots.push({ id: id++, s: best.s, side: best.side, yaw: sp.yaw, kind: sp.kind, users: 0, cap: sp.kind === 'queue' ? 6 : 3, queue: [], servedAt: 0 });
      } else {
        // fixed spots belong to the nearest street
        let st: StreetDef | null = null, bd = 12;
        for (const l of this.lanes) {
          const pr = projectLane(l, sp.x, sp.z);
          if (pr.d < bd) {
            bd = pr.d;
            st = l.street;
          }
        }
        if (st) this.fixedSpots.push({ spot: sp, street: st, used: false });
      }
    }
    for (const l of this.lanes) l.spots.sort((a, b) => a.s - b.s);
  }

  /** Lanes and spots, for the map sheet. */
  /** Diagnostics (frame-match): hide every near body within `within` metres of (x, z) for this frame. */
  hideWithin(x: number, z: number, within: number) {
    for (const a of this.agents) if (a.body && Math.hypot(a.body.root.position.x - x, a.body.root.position.z - z) < within) a.body.root.visible = false;
  }

  /** Every near body that is drawn: feet position, heading, its fade, and whether it is seated. */
  forEachBody(cb: (x: number, y: number, z: number, yaw: number, fade: number, seated: boolean) => void) {
    for (const a of this.agents) {
      const b = a.body;
      if (!b || !b.root.visible || a.fade < 0.02) continue;
      const r = b.root;
      const y = this.host.floorY(r.position.x, r.position.z);
      cb(r.position.x, y > -0.5 ? y : r.position.y, r.position.z, r.rotation.y, a.fade, a.state === 'sit');
    }
  }

  layout() {
    return {
      lanes: this.lanes.map((l) => ({ street: l.street.name, cls: l.street.cls, pts: l.pts, len: +l.len.toFixed(1), width: l.width, spots: l.spots.map((s) => ({ kind: s.kind, s: +s.s.toFixed(1), side: +s.side.toFixed(2) })) })),
      fixed: this.fixedSpots.map((f) => ({ kind: f.spot.kind, x: f.spot.x, z: f.spot.z, street: f.street.name })),
    };
  }

  // ---------------------------------------------------------------- population

  /** Set the crowd's clock and re-plan everyone (bodies go back to the cache and are reused). */
  setClock(hour: number, day: DayKind, wet = 0) {
    this.hour = hour;
    this.day = day;
    for (const a of this.agents) this.unbind(a);
    this.agents = [];
    for (const f of this.fixedSpots) f.used = false;
    for (const l of this.lanes)
      for (const s of l.spots) {
        s.users = 0;
        s.queue = [];
      }
    const r = rng(Math.floor(hour * 60) * 31 + (day === 'weekday' ? 0 : day === 'saturday' ? 7 : 13));
    // per street: total people from area x density, split by activity
    const byStreet = new Map<StreetDef, Lane[]>();
    for (const l of this.lanes) {
      const a = byStreet.get(l.street) ?? [];
      a.push(l);
      byStreet.set(l.street, a);
    }
    for (const [st, lanes] of byStreet) {
      const dens = densityAt(st, hour, day, wet);
      const mix = ACTIVITY_MIX[st.cls];
      const who = whoMix(st, hour, day);
      for (const l of lanes) {
        const total = (dens * l.len * l.width) / 100;
        // the browsers' share starts already stopped at the lane's stalls (up to each spot's cap): the stalls are
        // where the 2026-01-10 photo's people bunch, and walkers passing by rarely topped them up to the counted
        // 13%. They walk on when their dwell ends; the rest of the share walks the lane and stops on the way.
        let nBrowse = total * mix.browse;
        if (l.spots.length) {
          const order = l.spots.filter((sp) => sp.kind === 'browse').sort(() => r() - 0.5);
          for (let k = 0; nBrowse >= 1 || (nBrowse > 0 && r() < nBrowse); k++) {
            const sp = order[k % Math.max(1, order.length)];
            if (!sp || k >= order.length * 3) break;
            if (sp.users >= sp.cap) continue;
            this.addBrowser(l, sp, who, r);
            nBrowse--;
          }
        }
        // walkers, browsers and queuers all walk the lane (browsing and queueing are stops on the way)
        let nWalk = total * (mix.walk + mix.queue) + Math.max(0, nBrowse);
        while (nWalk > 0) {
          if (nWalk < 1 && r() > nWalk) break;
          const g = Math.min(groupSize(r()), Math.max(1, Math.round(nWalk + 0.49)));
          nWalk -= this.addWalkGroup(l, g, who, r);
        }
        // standing groups talking at the lane's edge
        let nChat = total * mix.chat;
        while (nChat > 0) {
          if (nChat < 1 && r() > nChat) break;
          const g = r() < 0.6 ? 2 : r() < 0.7 ? 3 : 4;
          this.addChatGroup(l, g, who, r);
          nChat -= g;
        }
      }
      // sitters and shopkeepers at this street's fixed spots
      const area = lanes.reduce((s, l) => s + l.len * l.width, 0);
      let nSit = (dens * area * mix.sit) / 100;
      let nKeep = (dens * area * mix.keeper) / 100;
      const fixed = this.fixedSpots.filter((f) => f.street === st && !f.used);
      for (let i = fixed.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [fixed[i], fixed[j]] = [fixed[j], fixed[i]];
      }
      const occ = hawkerOccupancy(hour, day);
      for (const f of fixed) {
        if (f.spot.diner) {
          if (r() < occ) {
            this.addFixed(f.spot, 'sit', st, hour, day, r, true);
            f.used = true;
          }
          continue;
        }
        if (f.spot.kind === 'sit' && nSit > 0 && (nSit >= 1 || r() < nSit)) {
          this.addFixed(f.spot, 'sit', st, hour, day, r);
          f.used = true;
          nSit--;
        } else if (f.spot.kind === 'keeper' && nKeep > 0 && (nKeep >= 1 || r() < nKeep) && hour >= 9.5 && hour <= 22.5) {
          this.addFixed(f.spot, 'keeper', st, hour, day, r);
          f.used = true;
          nKeep--;
        }
      }
    }
    // a minute of the street's life before anyone sees it: people already stopped at stalls, queueing, pausing,
    // spread along their lanes, instead of everyone setting off walking at once
    for (let t = 0; t < PREROLL; t += 0.25) this.simulate(0.25, null);
    this.stats.hour = hour;
    this.stats.day = day;
  }

  private newAgent(who: Who, female: boolean, r: () => number, state: State, mode: BodyMode): Agent {
    const [v0, v1] = WALK_SPEED[who];
    return {
      id: this.nextId++, who, female, child: who === 'child', seed: Math.floor(r() * 1e9), state, mode,
      s: 0, side: 0, sideHome: 0, dir: 1, speed: v0 + (v1 - v0) * r(), until: 0, tS: 0, tSide: 0, faceYaw: 0,
      followers: [], offSide: 0, offBack: 0, x: 0, z: 0, yaw: 0, moving: false, pose: 'idle', phase: r(), heldUntil: 0,
      dist: Infinity, lastBound: -1e9, nextPause: 8 + r() * 40, fade: 0,
      // caps on about a third of the tourists and a few young locals (M: Pagoda 2025 and 2026 photos)
      cap: (who === 'tourist' && r() < 0.32) || (who === 'local' && r() < 0.08) ? (['#f2f0ea', '#1f2937', '#2f4858', '#b91c1c', '#e8dcc0', '#1e3a8a'] as const)[Math.floor(r() * 6)] : undefined,
    };
  }

  private pickWho(mix: Record<Who, number>, r: () => number, allowChild: boolean): Who {
    const m = { ...mix };
    if (!allowChild) m.child = 0;
    return weighted(r(), m);
  }

  private addWalkGroup(l: Lane, n: number, mix: Record<Who, number>, r: () => number): number {
    let leadWho = this.pickWho(mix, r, false);
    // delivery riders and other workers go alone; a party of six or more is a tour group
    if (leadWho === 'worker') n = 1;
    if (n >= 6) leadWho = 'tourist';
    const lead = this.newAgent(leadWho, r() < 0.52, r, 'walk', 'walk');
    lead.lane = l;
    lead.s = 2 + r() * Math.max(1, l.len - 4);
    lead.dir = r() < 0.5 ? 1 : -1;
    lead.sideHome = lead.side = (r() * 2 - 1) * l.spread;
    this.agents.push(lead);
    for (let k = 1; k < n; k++) {
      // families: a child or two with tourists and locals; couples otherwise; a guided group walks in a loose file
      const kid = n >= 3 && k >= n - 2 && (lead.who === 'tourist' || lead.who === 'local') && r() < 0.55;
      const f = this.newAgent(kid ? 'child' : lead.who === 'office' ? 'office' : lead.who === 'elder' ? (r() < 0.6 ? 'elder' : 'local') : lead.who, kid ? r() < 0.5 : k === 1 ? !lead.female || r() < 0.3 : r() < 0.5, r, 'walk', 'walk');
      f.lane = l;
      f.leader = lead;
      f.speed = lead.speed;
      const row = Math.floor((k - 1) / 2);
      f.offSide = (k % 2 ? 1 : -1) * (0.62 + r() * 0.12) * (n >= 6 ? 0.8 : 1);
      f.offBack = n >= 6 ? 0.9 * (row + 1) : row * 0.85 + (r() - 0.5) * 0.25;
      if (kid) f.offSide *= 0.85;
      lead.followers.push(f);
      this.agents.push(f);
    }
    return n;
  }

  /** Someone already stopped at a stall spot on this lane (dwell as a passer-by's, the clock started at random). */
  private addBrowser(l: Lane, sp: LaneSpot, mix: Record<Who, number>, r: () => number) {
    const a = this.newAgent(this.pickWho(mix, r, false), r() < 0.55, r, 'stop', 'walk');
    a.lane = l;
    a.dir = r() < 0.5 ? 1 : -1;
    a.spot = sp;
    sp.users++;
    a.tS = a.s = Math.max(0.3, Math.min(l.len - 0.3, sp.s + (r() - 0.5) * 1.6));
    a.tSide = a.side = sp.side + (r() - 0.5) * 0.3;
    a.sideHome = (r() * 2 - 1) * l.spread;
    a.until = this.time + (BROWSE_DWELL[0] + (BROWSE_DWELL[1] - BROWSE_DWELL[0]) * r()) * (0.3 + r()) + PREROLL;
    a.faceYaw = sp.yaw;
    this.agents.push(a);
  }

  private addChatGroup(l: Lane, n: number, mix: Record<Who, number>, r: () => number) {
    const s = 3 + r() * Math.max(1, l.len - 6);
    const side = (r() < 0.5 ? -1 : 1) * l.spread * (0.9 + r() * 0.4);
    sampleLane(l, s, _p);
    const cx = _p.x - _p.hz * side, cz = _p.z + _p.hx * side;
    if (this.host.blocked(cx, cz, 0.9)) return;
    const who0 = this.pickWho(mix, r, false);
    const rad = n === 2 ? 0.45 : 0.6;
    const a0 = r() * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * Math.PI * 2 + (r() - 0.5) * 0.3;
      const x = cx + Math.sin(a) * rad, z = cz + Math.cos(a) * rad;
      if (this.host.blocked(x, z, 0.25)) continue;
      const g = this.newAgent(k === 0 || r() < 0.7 ? who0 : this.pickWho(mix, r, false), r() < 0.5, r, 'chat', 'chat');
      g.x = x;
      g.z = z;
      g.yaw = g.faceYaw = Math.atan2(cx - x, cz - z);
      g.pose = k % 2 === 0 ? 'talk' : 'idle';
      g.lane = l;
      this.agents.push(g);
    }
  }

  private addFixed(sp: CrowdSpot, kind: 'sit' | 'keeper', st: StreetDef, hour: number, day: DayKind, r: () => number, diner = false) {
    const mix = whoMix(st, hour, day);
    // stools in the five-foot ways: mostly older locals and staff on a break (M: five-foot-way photos 2012, 2016);
    // restaurant diners are the street's own mix (tourists and locals at lunch, as on the 2026 Pagoda St terrace)
    const who: Who = diner ? weighted(r(), { tourist: mix.tourist, local: mix.local, elder: mix.elder * 0.5 } as Record<Who, number>) : kind === 'sit' ? (r() < 0.5 ? 'elder' : r() < 0.6 ? 'local' : 'worker') : weighted(r(), { local: mix.local + mix.elder * 0.5, elder: mix.elder * 0.5, worker: 0.1 } as Record<Who, number>);
    const a = this.newAgent(who, r() < 0.5, r, kind, kind === 'sit' ? 'sit' : 'keeper');
    a.cap = undefined;
    a.x = sp.x;
    a.z = sp.z;
    a.yaw = a.faceYaw = sp.yaw;
    a.pose = 'idle';
    this.agents.push(a);
  }

  // ---------------------------------------------------------------- per frame

  update(dt: number, camera: THREE.Camera, opts: { nearDist?: number; driving?: boolean } = {}) {
    const t0 = performance.now();
    this.simulate(Math.min(dt, 0.1), this.host.player());
    this.bind(camera, opts);
    this.apply(dt, (opts.nearDist ?? this.budget.nearDist) * (opts.driving ? 0.6 : 1));
    if (this.far) this.stats.far = this.far.update(this.agents, camera, this.budget, opts.nearDist ?? this.budget.nearDist);
    this.stats.updateMs = performance.now() - t0;
  }

  /** Move everyone on by dt seconds (no bodies touched). */
  private simulate(dt: number, player: { x: number; z: number } | null) {
    this.time += dt;
    const now = performance.now();
    for (const a of this.agents) {
      if (a.body?.person.stroller && a.body.person.stroller.pauseUntil > now) {
        a.heldUntil = this.time + 0.05; // bumped or waiting for the player: the engine holds them
      }
      if (a.leader || !a.lane || a.state === 'chat' || a.state === 'sit' || a.state === 'keeper') continue;
      if (a.heldUntil > this.time) {
        a.moving = false;
        continue;
      }
      this.stepLeader(a, dt, player);
    }
    for (const a of this.agents) if (a.leader) this.stepFollower(a, dt);
    for (const a of this.agents) {
      if (!a.lane || a.state === 'chat') continue;
      sampleLane(a.lane, a.s, _p);
      const nx = _p.x - _p.hz * a.side, nz = _p.z + _p.hx * a.side;
      const mx = nx - a.x, mz = nz - a.z;
      const moved = Math.hypot(mx, mz);
      a.x = nx;
      a.z = nz;
      let want = a.faceYaw;
      if (a.moving && moved > 1e-4) want = Math.atan2(mx, mz);
      else if (a.moving) want = Math.atan2(_p.hx * a.dir, _p.hz * a.dir);
      a.yaw += wrap(want - a.yaw) * Math.min(1, dt * 6);
      a.pose = a.moving ? 'walk' : a.state === 'stop' && a.followers.length && a.seed % 3 === 0 ? 'talk' : 'idle';
      if (a.moving) a.phase = (a.phase + (dt * a.speed) / 1.35) % 1;
    }
  }

  private stepLeader(a: Agent, dt: number, player: { x: number; z: number } | null) {
    const l = a.lane!;
    if (a.state === 'walk') {
      a.moving = true;
      // a stall or shop front a few metres ahead on this side: stop and look (once per spot)
      for (const sp of l.spots) {
        if (sp === a.lastSpot) continue;
        const ds = (sp.s - a.s) * a.dir;
        if (ds < 2.5 || ds > 5.2) continue;
        if (Math.abs(sp.side - a.side) > l.spread * 2 + 3) continue;
        if (sp.kind === 'browse' && sp.users >= sp.cap) continue;
        if (sp.kind === 'queue' && sp.queue.length >= sp.cap) continue;
        a.lastSpot = sp;
        const roll = rng(a.seed + sp.id * 7919)();
        const chance = sp.kind === 'queue' ? BROWSE_CHANCE[l.street.cls] * 0.6 : BROWSE_CHANCE[l.street.cls];
        if (roll > chance) continue;
        a.spot = sp;
        if (sp.kind === 'queue') {
          sp.queue.push(a);
          a.state = 'queue';
        } else {
          sp.users++;
          a.state = 'stop';
          const r = rng(a.seed + sp.id);
          a.until = this.time + BROWSE_DWELL[0] + (BROWSE_DWELL[1] - BROWSE_DWELL[0]) * r() + 3;
          a.tS = sp.s + (r() - 0.5) * 1.6;
          a.tSide = sp.side + (r() - 0.5) * 0.3;
        }
        break;
      }
      if (a.state === 'walk' && Math.abs(a.s - a.tS) >= a.nextPause && a.tS !== 0) {
        // a short pause every so often: looking up at a shophouse or a sign, checking a phone, waiting for the
        // others, catching the shade of the five-foot way (L: no video yet; about one pause per 40 m walked)
        const r = rng(a.seed + Math.floor(this.time * 3));
        a.nextPause = 20 + r() * 45;
        if (r() < (l.street.cls === 'main' ? 0.25 : 0.6)) {
          a.state = 'pause';
          a.until = this.time + 2 + r() * (who(a) === 'tourist' ? 9 : 5);
          a.tS = a.s;
          a.tSide = a.side;
          // look across the street at the shopfronts, or along it
          sampleLane(l, a.s, _p);
          a.faceYaw = Math.atan2(_p.hx * a.dir, _p.hz * a.dir) + (r() < 0.6 ? (r() < 0.5 ? 1 : -1) * (0.9 + r() * 0.7) : (r() - 0.5) * 0.6);
          a.moving = false;
          return;
        }
      }
      if (a.state === 'walk' && a.tS === 0) a.tS = a.s;
      if (a.state === 'walk') {
        if (Math.abs(a.s - a.tS) >= a.nextPause) a.tS = a.s;
        // overtaking: a slower walker just ahead on the same line is passed on the side with more room
        if (a.body) {
          for (const o of this.agents) {
            if (o === a || o.lane !== l || o.leader === a) continue;
            const ahead = (o.s - a.s) * a.dir;
            if (ahead < 0.4 || ahead > 2.2 || Math.abs(o.side - a.side) > 0.55) continue;
            if (o.moving && o.dir === a.dir && o.speed >= a.speed * 0.95) continue;
            const pass = o.side > a.side ? -0.75 : 0.75;
            a.sideHome = Math.max(-l.spread * 2 - 0.3, Math.min(l.spread * 2 + 0.3, o.side + pass));
            break;
          }
        }
        // step aside round the player
        if (player) {
          sampleLane(l, a.s + a.dir * 1.2, _p);
          const px = _p.x - _p.hz * a.side, pz = _p.z + _p.hx * a.side;
          if (Math.hypot(px - player.x, pz - player.z) < 0.9) {
            const rel = (player.x - _p.x) * -_p.hz + (player.z - _p.z) * _p.hx;
            a.sideHome = Math.max(-l.spread * 2 - 0.5, Math.min(l.spread * 2 + 0.5, rel + (rel > a.side ? -1.1 : 1.1)));
          }
        }
        a.side += Math.max(-dt * 0.7, Math.min(dt * 0.7, a.sideHome - a.side));
        // keep to clear paving: racks, stall goods and A-boards spill past the lane (checked for people with bodies)
        if (a.body) {
          sampleLane(l, a.s + a.dir * 0.8, _p);
          if (this.host.blocked(_p.x - _p.hz * a.side, _p.z + _p.hx * a.side, 0.35)) a.sideHome = a.side * 0.5;
        }
        // nobody holds one pace: a slow drift of about 7% either way
        a.s += a.dir * a.speed * (1 + 0.07 * Math.sin(this.time * 0.37 + (a.seed % 628) / 100)) * dt;
        if (a.s > l.len - 0.5 || a.s < 0.5) this.laneEnd(a);
      }
      return;
    }
    if (a.state === 'pause') {
      a.moving = false;
      if (this.time > a.until) {
        a.state = 'walk';
        a.tS = a.s;
      }
      return;
    }
    if (a.state === 'stop' || a.state === 'queue') {
      const sp = a.spot!;
      if (a.state === 'queue') {
        const idx = sp.queue.indexOf(a);
        // the queue runs along the shop front from the counter, people 0.75 m apart
        a.tS = Math.max(0.3, Math.min(l.len - 0.3, sp.s + idx * 0.75 * (sp.id % 2 ? 1 : -1)));
        a.tSide = sp.side;
        if (idx === 0) {
          if (!sp.servedAt) sp.servedAt = this.time + 14 + rng(a.seed)() * 22;
          if (this.time > sp.servedAt) {
            sp.queue.shift();
            sp.servedAt = 0;
            a.state = 'walk';
            a.lastSpot = sp;
            a.spot = undefined;
            a.sideHome = (rng(a.seed + 3)() * 2 - 1) * l.spread;
            return;
          }
        }
      }
      const ds = a.tS - a.s, dsd = a.tSide - a.side;
      const d = Math.hypot(ds, dsd);
      if (d > 0.08) {
        const k = Math.min(1, (a.speed * 0.8 * dt) / d);
        a.s += ds * k;
        a.side += dsd * k;
        a.moving = true;
      } else {
        a.moving = false;
        a.faceYaw = sp.yaw;
        if (a.state === 'stop' && this.time > a.until) {
          sp.users = Math.max(0, sp.users - 1);
          a.state = 'walk';
          a.spot = undefined;
          a.lastSpot = sp;
          a.sideHome = (rng(a.seed + 5)() * 2 - 1) * l.spread;
        }
      }
    }
  }

  private laneEnd(a: Agent) {
    const l = a.lane!;
    const end = a.s >= l.len - 0.5 ? 1 : 0;
    const links = l.ends[end];
    const r = rng(a.seed + Math.floor(this.time));
    if (links.length && r() < 0.85) {
      const nx = links[Math.floor(r() * links.length)];
      const group = [a, ...a.followers];
      for (const g of group) {
        g.lane = nx.lane;
        g.s = nx.atStart ? 0.6 : nx.lane.len - 0.6;
        g.dir = nx.atStart ? 1 : -1;
        g.lastSpot = undefined;
      }
      a.sideHome = Math.max(-nx.lane.spread, Math.min(nx.lane.spread, a.side));
      return;
    }
    a.dir = a.dir > 0 ? -1 : 1;
    a.s = Math.max(0.5, Math.min(l.len - 0.5, a.s));
    for (const f of a.followers) f.dir = a.dir;
  }

  private stepFollower(f: Agent, dt: number) {
    const L = f.leader!;
    if (f.lane !== L.lane) {
      f.lane = L.lane;
      f.s = L.s;
    }
    f.dir = L.dir;
    let ts: number, tside: number;
    if (L.state === 'walk' || (L.moving && L.state !== 'stop')) {
      ts = L.s - L.dir * f.offBack;
      tside = L.side + f.offSide * (L.dir > 0 ? 1 : -1);
    } else {
      // stopped: gather beside the leader
      ts = L.tS - L.dir * f.offBack * 0.6;
      tside = L.tSide + f.offSide * 0.9;
    }
    const lane = f.lane!;
    ts = Math.max(0.3, Math.min(lane.len - 0.3, ts));
    tside = Math.max(-lane.spread * 2 - 0.4, Math.min(lane.spread * 2 + 0.4, tside));
    const ds = ts - f.s, dsd = tside - f.side;
    const d = Math.hypot(ds, dsd);
    if (d > 2.5) {
      f.s = ts;
      f.side = tside;
    }
    const v = L.moving ? L.speed * (d > 0.25 ? 1.15 : 1) : f.speed * 0.8;
    if (d > (L.moving ? 0.03 : 0.12)) {
      const k = Math.min(1, (v * dt) / d);
      f.s += ds * k;
      f.side += dsd * k;
      f.moving = L.moving || d > 0.12;
    } else f.moving = L.moving;
    f.state = L.state === 'walk' ? 'walk' : 'stop';
    if (!L.moving) {
      // face the stall with the leader, or turn to the leader now and then (talking about it)
      const talk = (f.seed + Math.floor(this.time / 7)) % 4 === 0;
      f.faceYaw = talk ? Math.atan2(L.x - f.x, L.z - f.z) : L.faceYaw;
    }
  }

  // ---------------------------------------------------------------- bodies

  private bind(camera: THREE.Camera, opts: { nearDist?: number; driving?: boolean }) {
    const B = this.budget;
    const near = (opts.nearDist ?? B.nearDist) * (opts.driving ? 0.6 : 1);
    const cp = camera.position;
    this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pv);
    for (const a of this.agents) {
      a.dist = Math.hypot(a.x - cp.x, a.z - cp.z);
    }
    // the full choice of who has a body runs five times a second, or while bodies are still due
    if (this.time - this.lastPick < 0.2 && !this.stats.pending) {
      for (const a of this.agents) if (a.body && a.dist > near + 0.5) this.unbind(a);
      return;
    }
    this.lastPick = this.time;
    // every frame: release the clearly far; pick who gets a body by distance (in view first)
    const cand: { a: Agent; p: number }[] = [];
    for (const a of this.agents) {
      if (a.dist > near + 0.5) {
        if (a.body) this.unbind(a);
        continue;
      }
      if (a.dist > near) continue;
      _sphere.center.set(a.x, 0.9, a.z);
      const inView = this.frustum.intersectsSphere(_sphere);
      cand.push({ a, p: inView ? a.dist : a.dist < 10 ? a.dist * 1.5 : a.dist * 3 + 30 });
    }
    cand.sort((x, y) => x.p - y.p);
    const keep = new Set<Agent>();
    for (let i = 0; i < cand.length && keep.size < B.near; i++) keep.add(cand[i].a);
    for (const a of this.agents) if (a.body && !keep.has(a)) this.unbind(a);
    let spawned = 0;
    const t0 = performance.now();
    for (const c of cand) {
      if (!keep.has(c.a) || c.a.body) continue;
      if (this.bindOne(c.a)) spawned++;
      if (spawned >= B.spawnsPerFrame) break;
    }
    if (spawned) this.stats.spawnMs = performance.now() - t0;
    let pending = 0;
    for (const a of keep) if (!a.body) pending++;
    this.stats.pending = pending;
    this.stats.agents = this.agents.length;
    this.stats.bound = this.agents.reduce((n, a) => n + (a.body ? 1 : 0), 0);
    this.stats.cached = this.free.length;
    const bs: Record<string, number> = {};
    for (const a of this.agents) bs[a.state] = (bs[a.state] ?? 0) + 1;
    this.stats.byState = bs;
  }

  private bindOne(a: Agent): boolean {
    const child = a.who === 'child';
    // a cached body of the same kind first (same mode, who and sex), else a new one
    // and never a face already worn by someone bound within the face radius
    const faceBusy = (b: CrowdBody) => {
      if (!b.face) return false;
      for (const o of this.agents) if (o.body && o.body.face === b.face && Math.hypot(o.x - a.x, o.z - a.z) < FACE_RADIUS) return true;
      return false;
    };
    let i = this.free.findIndex((b) => b.mode === a.mode && b.who === a.who && b.female === a.female && b.child === child && !faceBusy(b));
    let b: CrowdBody | null = null;
    let cached = false;
    if (i >= 0) {
      b = this.free[i];
      this.free.splice(i, 1);
      cached = true;
    } else {
      // at the cap, reuse a cached body of the same mode (another look), else free one for a new body
      if (this.made >= this.budget.near + Math.ceil(this.budget.near * 0.25) && this.free.length) {
        i = this.free.findIndex((q) => q.mode === a.mode && q.child === child && !faceBusy(q));
        if (i >= 0) {
          b = this.free.splice(i, 1)[0];
          cached = true;
        } else {
          this.host.despawn(this.free.shift()!);
          this.made--;
        }
      }
      if (!b) {
        const parent = a.leader?.body;
        const avoidFaces = new Set<string>();
        for (const o of this.agents) if (o.body?.face && Math.hypot(o.x - a.x, o.z - a.z) < FACE_RADIUS) avoidFaces.add(o.body.face);
        b = this.host.spawn({ who: a.who, female: a.female, seed: a.seed, mode: a.mode, x: a.x, z: a.z, yaw: a.yaw, parent, cap: a.cap, avoidFaces });
        if (!b) return false;
        this.made++;
      }
    }
    if (cached) this.host.unpark(b!);
    a.body = b!;
    a.lastBound = this.time;
    b.root.visible = true;
    if (b.mode !== 'sit') {
      const y = this.host.floorY(a.x, a.z);
      b.root.position.set(a.x, y > -0.5 ? y : 0.12, a.z);
    }
    b.root.rotation.y = a.yaw;
    b.person.homeYaw = a.yaw;
    this.setPose(b, a, true);
    return true;
  }

  private unbind(a: Agent) {
    const b = a.body;
    if (!b) return;
    a.body = undefined;
    // sitters are fitted to their own stool: not reused
    if (b.mode === 'sit') {
      this.host.despawn(b);
      this.made--;
      return;
    }
    // a small cache of parked bodies for reuse as the camera moves; beyond it, bodies are released
    if (this.free.length >= Math.ceil(this.budget.near * 0.25)) {
      this.host.despawn(b);
      this.made--;
      return;
    }
    this.host.park(b);
    this.free.push(b);
  }

  private setPose(b: CrowdBody, a: Agent, force = false) {
    const pose: Pose = b.mode === 'sit' ? 'idle' : a.pose;
    if (!force && b.pose === pose) return;
    if (b.person.react) return; // reacting to the player: the engine hands back to base when done
    const clip = pose === 'walk' ? b.clips.walk : pose === 'talk' ? b.clips.talk : b.clips.idle;
    const act = b.mixer.clipAction(clip);
    // Binding a body (force): its clip must be running whatever happened to it while parked. A body with no
    // action running stands in its bind pose (an A-pose).
    if (force && b.person.base === act && !act.isRunning()) {
      act.enabled = true;
      act.setEffectiveTimeScale(1);
      act.setEffectiveWeight(1);
      act.play();
      act.time = (a.phase * clip.duration) % clip.duration;
    }
    if (b.person.base !== act) {
      act.enabled = true;
      act.setEffectiveTimeScale(1);
      act.setEffectiveWeight(1);
      act.play();
      if (force) {
        b.person.base.stop();
        act.time = (a.phase * clip.duration) % clip.duration;
      } else b.person.base.crossFadeTo(act, 0.3, false);
      b.person.base = act;
    }
    b.pose = pose;
  }

  private apply(dt: number, near: number) {
    for (const a of this.agents) {
      const b = a.body;
      if (!b) {
        a.fade = 0;
        continue;
      }
      // dissolve over the last FADE_BAND metres of the people distance, and in over FADE_IN s when a body arrives
      const fd = Math.max(0, Math.min(1, (near - a.dist) / FADE_BAND));
      const fb = Math.max(0, Math.min(1, (this.time - a.lastBound) / FADE_IN));
      a.fade = fd * fb;
      if (b.fade) for (const u of b.fade) u.value = a.fade;
      b.root.visible = a.fade > 0.001;
      const y = this.host.floorY(a.x, a.z);
      if (b.mode === 'walk') {
        b.root.position.set(a.x, y > -0.5 ? y : 0.12, a.z);
        b.root.rotation.y = a.yaw;
      } else {
        // fixed people stand where they were placed (sitters are fitted to their stool by the engine)
        b.root.rotation.y += wrap(a.faceYaw - b.root.rotation.y) * Math.min(1, dt * 4);
      }
      b.person.homeYaw = a.mode === 'walk' ? a.yaw : a.faceYaw;
      this.setPose(b, a);
      if (b.pose === 'walk') {
        const act = b.person.base;
        if (!b.person.react) act.timeScale = Math.max(0.5, Math.min(1.6, a.speed / Math.max(0.3, b.walkSpeed)));
      }
    }
  }

  /** Debug: positions of everyone, for the activity sheet. */
  dump() {
    return this.agents.map((a) => ({ id: a.id, who: a.who, state: a.state, x: +a.x.toFixed(2), z: +a.z.toFixed(2), bound: !!a.body, lead: a.leader?.id ?? null, street: a.lane?.street.name ?? null }));
  }

  /** Agents for the far crowd. */
  get all(): readonly Agent[] {
    return this.agents;
  }

  dispose() {
    for (const a of this.agents) this.unbind(a);
    for (const b of this.free) this.host.despawn(b);
    this.free = [];
    this.agents = [];
    this.made = 0;
  }
}

export type { Agent as CrowdAgent };
// reused vector (kept for callers measuring screen size)
export const _crowdTmp = _v;
