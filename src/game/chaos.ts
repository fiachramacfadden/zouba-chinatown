// Street chaos: pedestrian knockdowns, wanted stars and Singapore Police pursuits.
// Hits are physical (a ragdoll over the real skeleton, body/ragdoll.ts) but never gory: people stumble,
// tumble, get up and give you a piece of their mind in Mandarin. Bad hits leave someone lying still until
// the street is out of view, then they are quietly recycled.
import * as THREE from 'three';
import { progression } from './progression';
import { gameEvents } from './gameEvents';
import { learnBus } from '../learn/bus';
import { samplePolyline } from './singaporeWorld';
import { buildPoliceCar } from './policeCar';
import { kitOfficer, kitOptions } from './policeOfficer';
import type { Look } from './peopleLook';
import { Ragdoll, RagdollPool, rigFor, B_ARM_L, B_ARM_R, B_FORE_L, B_FORE_R, B_SPINE, B_SPINE1, type CarBox, type RagdollWorld } from './body/ragdoll';
import { aimBone } from './body/crowd';

// ---------------------------------------------------------------- shared shapes

/** The parts of the engine's PersonEntity the chaos system touches. */
export interface ChaosPerson {
  obj: THREE.Object3D;
  name: string;
  kind: string;
  female: boolean;
  mixer: THREE.AnimationMixer;
  homeX: number;
  homeZ: number;
  homeYaw: number;
  faceYaw: number | null;
  faceUntil: number;
  stepX: number;
  stepZ: number;
  arm?: THREE.Object3D;
  fore?: THREE.Object3D;
  spot?: { position: THREE.Vector3; marker?: THREE.Mesh };
  stroller?: {
    group: THREE.Group;
    path: { points: [number, number][]; cumLengths: number[]; totalLength: number; speed: number };
    dist: number;
    dir: 1 | -1;
    pauseUntil: number;
    side: number;
    sideTarget: number;
  };
  knock?: KnockState;
  /** Animation state shared with the engine (PersonEntity). */
  base?: THREE.AnimationAction;
  react?: THREE.AnimationAction | null;
  reactUntil?: number;
  clips?: { idle: THREE.AnimationClip; talk: THREE.AnimationClip; walk?: THREE.AnimationClip };
}

export interface ChaosHost {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  people: () => ChaosPerson[];
  blocked: (x: number, z: number, pad: number) => boolean;
  player: () => { x: number; z: number; driving: boolean; speed: number; heading: number };
  /** Civilian cars (traffic + parked, not the player's) as obstacles. */
  civilianCars: () => THREE.Object3D[];
  playerCar: () => THREE.Object3D | null;
  makeHuman: (female: boolean, variant: number) => { model: THREE.Object3D; mixer: THREE.AnimationMixer; clips: any; look?: Look | null; rocketbox?: boolean } | null;
  audio: () => AudioContext | null;
  startReact: (p: ChaosPerson, ms: number, which: 'talk' | 'idle') => void;
  aimArm: (p: ChaosPerson, upper: THREE.Vector3, lower: THREE.Vector3, k: number) => void;
  shake: (amp: number, ms: number) => void;
  inputPaused: () => boolean;
  /** Ask the UI to run the 对不起 police quiz. false = nobody handled it (auto warning). */
  onBusted: () => boolean;
  /** Failed the police quiz: eject from the car, impound it, put the player on the pavement. */
  confiscate: (pavement: (x: number, z: number) => { x: number; z: number }) => void;
  /** Walkable ground height. */
  floorY: (x: number, z: number) => number;
  /** Vehicles near (x, z) as boxes with their velocity (bodies land on them and are carried). */
  carBoxes: (x: number, z: number, out: CarBox[]) => number;
  /** The player on foot (null when driving): bodies on the ground are pushed aside, not walked through. */
  playerBody: () => { x: number; y: number; z: number; vx: number; vz: number } | null;
}

type KnockPhase = 'stagger' | 'ragdoll' | 'down' | 'getup' | 'angry' | 'limp' | 'out';

interface KnockState {
  phase: KnockPhase;
  t: number;
  /** Stagger: feet sliding velocity (m/s). */
  vx: number;
  vz: number;
  dur: number;
  /** Stagger: push direction (unit), initial speed, lean sign (+1 with the push), turning to face the pusher. */
  dirX: number;
  dirZ: number;
  spd0: number;
  lean: number;
  turn: boolean;
  yaw: number;
  y0: number;
  floor0: number;
  downFor: number;
  byX: number;
  byZ: number;
  /** Blob shadows and carried props hidden while the body is off its feet. */
  hidden: THREE.Object3D[];
  bubble: Bubble | null;
  line: number;
  rag: Ragdoll | null;
  /** Lies still until recycled out of view. */
  severe: boolean;
  /** A gentle nudge (no shouting match afterwards). */
  mild: boolean;
  /** Says something when back on their feet (shoves, hits). */
  angryLines: [string, string][];
}

interface Bubble {
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  text: string;
  until: number;
  follow: THREE.Object3D | null;
  person: ChaosPerson | null;
  start: number;
}

/** Below this a car only shoves (stagger, no fall); m/s, about 15 km/h. */
const STAGGER_MAX = 4.2;
/** At or above this a hit is severe: they stay down (never a spot NPC); m/s, about 50 km/h. */
const SEVERE_SPEED = 14;
const ANGRY_LINES: [string, string][] = [
  ['你会不会开车啊！', 'nǐ huì bu huì kāichē a! · Do you even know how to drive?!'],
  ['看路啊！', 'kàn lù a! · Watch the road!'],
  ['开慢一点！', 'kāi màn yìdiǎn! · Slow down!'],
  ['哎呀，我的腰！', 'āiyā, wǒ de yāo! · Aiyah, my back!'],
  ['你干什么！', 'nǐ gàn shénme! · What are you doing?!'],
];
const OUCH_LINES: [string, string][] = [
  ['哎哟！', 'āiyō! · Ouch!'],
  ['哎哟喂！', 'āiyō wèi! · Owww!'],
  ['救命啊！', 'jiùmìng a! · Help!'],
];
const SHOVE_LINES: [string, string][] = [
  ['你干什么！', 'nǐ gàn shénme! · What are you doing?!'],
  ['别推我！', 'bié tuī wǒ! · Don\'t push me!'],
  ['看路！', 'kàn lù! · Watch where you\'re going!'],
  ['小心点！', 'xiǎoxīn diǎn! · Be careful!'],
  ['没礼貌！', 'méi lǐmào! · So rude!'],
];
const NUDGE_LINES: [string, string][] = [
  ['不好意思…', 'bù hǎoyìsi… · Excuse me…'],
  ['借过。', 'jièguò. · Coming through.'],
  ['小心！', 'xiǎoxīn! · Careful!'],
];
const HONK_LINES: [string, string][] = [
  ['你干什么！', 'nǐ gàn shénme! · What are you doing?!'],
  ['停车！', 'tíngchē! · Stop the car!'],
];

/** A stumbling copy of each walk clip (its own action, so the walking base clip is untouched). */
const stumbleClips = new WeakMap<THREE.AnimationClip, THREE.AnimationClip>();
function stumbleClip(walk: THREE.AnimationClip) {
  let c = stumbleClips.get(walk);
  if (!c) {
    c = walk.clone();
    c.name = walk.name + '_stumble';
    stumbleClips.set(walk, c);
  }
  return c;
}

function wrap(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// ---------------------------------------------------------------- road graph (OSM carriageways)

class RoadGraph {
  xs: number[] = [];
  zs: number[] = [];
  adj: { n: number; w: number }[][] = [];
  comp: number[] = [];
  segs: { ax: number; az: number; bx: number; bz: number; hw: number }[] = [];

  constructor(roads: { p: [number, number][]; w: number; k: string }[]) {
    const keyIdx = new Map<string, number>();
    const node = (x: number, z: number, shared: boolean) => {
      if (shared) {
        const k = `${Math.round(x * 2)},${Math.round(z * 2)}`;
        const got = keyIdx.get(k);
        if (got !== undefined) return got;
        keyIdx.set(k, this.xs.length);
      }
      this.xs.push(x);
      this.zs.push(z);
      this.adj.push([]);
      return this.xs.length - 1;
    };
    const link = (a: number, b: number) => {
      if (a === b) return;
      const w = Math.hypot(this.xs[a] - this.xs[b], this.zs[a] - this.zs[b]);
      this.adj[a].push({ n: b, w });
      this.adj[b].push({ n: a, w });
    };
    for (const r of roads) {
      if (r.k === 'pedestrian' || r.p.length < 2) continue;
      let prev = node(r.p[0][0], r.p[0][1], true);
      for (let i = 1; i < r.p.length; i++) {
        const [ax, az] = r.p[i - 1];
        const [bx, bz] = r.p[i];
        this.segs.push({ ax, az, bx, bz, hw: Math.max(2.5, r.w / 2) });
        const len = Math.hypot(bx - ax, bz - az);
        const pieces = Math.max(1, Math.ceil(len / 12));
        for (let s = 1; s < pieces; s++) {
          const t = s / pieces;
          const n = node(ax + (bx - ax) * t, az + (bz - az) * t, false);
          link(prev, n);
          prev = n;
        }
        const end = node(bx, bz, true);
        link(prev, end);
        prev = end;
      }
    }
    this.labelComponents();
    // Stitch loose ends (OSM ways that stop just short of a junction) to the nearest other piece.
    for (let i = 0; i < this.xs.length; i++) {
      if (this.adj[i].length > 1) continue;
      let best = -1;
      let bd = 15 * 15;
      for (let j = 0; j < this.xs.length; j++) {
        if (this.comp[j] === this.comp[i]) continue;
        const d = (this.xs[j] - this.xs[i]) ** 2 + (this.zs[j] - this.zs[i]) ** 2;
        if (d < bd) {
          bd = d;
          best = j;
        }
      }
      if (best >= 0) link(i, best);
    }
    this.labelComponents();
  }

  private labelComponents() {
    // Connected components, so spawns are always reachable.
    this.comp = new Array(this.xs.length).fill(-1);
    let c = 0;
    for (let i = 0; i < this.xs.length; i++) {
      if (this.comp[i] >= 0) continue;
      const stack = [i];
      this.comp[i] = c;
      while (stack.length) {
        const u = stack.pop()!;
        for (const e of this.adj[u]) {
          if (this.comp[e.n] < 0) {
            this.comp[e.n] = c;
            stack.push(e.n);
          }
        }
      }
      c++;
    }
  }

  nearest(x: number, z: number, comp = -1) {
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < this.xs.length; i++) {
      if (comp >= 0 && this.comp[i] !== comp) continue;
      const d = (this.xs[i] - x) ** 2 + (this.zs[i] - z) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  }

  /** Distance from a point to the nearest carriageway edge (negative = on the road). */
  roadClearance(x: number, z: number) {
    let best = Infinity;
    for (const s of this.segs) {
      const dx = s.bx - s.ax, dz = s.bz - s.az;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / l2));
      const d = Math.hypot(s.ax + dx * t - x, s.az + dz * t - z) - s.hw;
      if (d < best) best = d;
    }
    return best;
  }

  /** A* over the road network; returns node indices from a to b. */
  path(a: number, b: number): number[] {
    if (a === b) return [a];
    const n = this.xs.length;
    const g = new Float64Array(n).fill(Infinity);
    const from = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const heap: [number, number][] = [];
    const push = (f: number, i: number) => {
      heap.push([f, i]);
      let k = heap.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (heap[p][0] <= heap[k][0]) break;
        [heap[p], heap[k]] = [heap[k], heap[p]];
        k = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = k * 2 + 1, r = l + 1;
          let m = k;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k], heap[m]];
          k = m;
        }
      }
      return top;
    };
    const h = (i: number) => Math.hypot(this.xs[i] - this.xs[b], this.zs[i] - this.zs[b]);
    g[a] = 0;
    push(h(a), a);
    let guard = 0;
    while (heap.length && guard++ < 20000) {
      const [, u] = pop();
      if (closed[u]) continue;
      if (u === b) break;
      closed[u] = 1;
      for (const e of this.adj[u]) {
        const ng = g[u] + e.w;
        if (ng < g[e.n]) {
          g[e.n] = ng;
          from[e.n] = u;
          push(ng + h(e.n), e.n);
        }
      }
    }
    if (from[b] < 0) return [];
    const out: number[] = [];
    for (let u = b; u >= 0; u = from[u]) out.push(u);
    return out.reverse();
  }
}

// ---------------------------------------------------------------- police

interface Officer {
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  run: THREE.AnimationAction;
  idle: THREE.AnimationAction;
  busy: boolean;
  /** Next shout (ms) and how many so far. */
  shoutAt: number;
  shoutN: number;
}

/**
 * What SPF officers shout on foot: short commands in English and Mandarin. Shouts are not quizzes;
 * the Mandarin is in the lexicon (停下 tingxia, 不要动 buyaodong, 站住 zhanzhu, 警察 jingcha).
 */
const OFFICER_SHOUTS = {
  chase: [
    { cn: '停下！', en: 'tíng xià! · Stop!' },
    { cn: 'Police! Stop!', en: 'Police! Stop!' },
    { cn: '警察！停下！', en: 'jǐngchá! tíng xià! · Police! Stop!' },
    { cn: '站住！', en: 'zhànzhù! · Stop right there!' },
  ],
  close: [
    { cn: '不要动！', en: "bú yào dòng! · Don't move!" },
    { cn: "Police! Don't move!", en: "Police! Don't move!" },
  ],
};

interface Cop {
  /** Crash shove from the player's car (m/s, rad/s), decays on the tyres. */
  kvx?: number;
  kvz?: number;
  kw?: number;
  /** Boxed in behind stopped traffic: seconds so far, and until when it squeezes past civilian cars. */
  carBlockT?: number;
  passUntil?: number;
  group: THREE.Group;
  wheels: THREE.Object3D[];
  red: THREE.MeshBasicMaterial;
  blue: THREE.MeshBasicMaterial;
  glowR: THREE.Sprite;
  glowB: THREE.Sprite;
  active: boolean;
  mode: 'chase' | 'leave' | 'stop';
  x: number;
  z: number;
  heading: number;
  speed: number;
  path: number[];
  wi: number;
  repathAt: number;
  goalNode: number;
  stuck: number;
  stuckTotal: number;
  reverseUntil: number;
  reverseSteer: number;
  lastRam: number;
  officer: Officer | null;
  officerState: 'none' | 'out' | 'back';
  ox: number;
  oz: number;
  los: boolean;
  dist: number;
}

const MAX_COPS = 4;

function makeCanvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class ChaosSystem {
  private host: ChaosHost;
  private graph: RoadGraph | null = null;
  private cops: Cop[] = [];
  private officers: Officer[] = [];
  private pool = new RagdollPool(4);
  private lastThud = 0;
  private outCheck = 0;
  private world: RagdollWorld = {
    floorY: (x, z) => this.host.floorY(x, z),
    blocked: (x, z, pad) => this.host.blocked(x, z, pad),
    cars: (x, z, out) => {
      let n = this.host.carBoxes(x, z, out);
      for (const c of this.cops) {
        if (!c.active || n >= out.length || (c.x - x) ** 2 + (c.z - z) ** 2 > 7.5 * 7.5) continue;
        const b = out[n++];
        b.x = c.x;
        b.z = c.z;
        b.heading = c.heading;
        b.vx = Math.sin(c.heading) * c.speed;
        b.vz = Math.cos(c.heading) * c.speed;
        b.halfW = 0.95;
        b.halfL = 2.4;
        b.boxH = 0;
      }
      return n;
    },
    playerBody: () => this.host.playerBody(),
  };
  private _ax = new THREE.Vector3();
  private _qa = new THREE.Quaternion();
  private _qb = new THREE.Quaternion();
  private _qc = new THREE.Quaternion();
  private bubbles: Bubble[] = [];
  private knocked = new Set<ChaosPerson>();
  private fleeing: { p: ChaosPerson; until: number; speed: number }[] = [];
  private lastStarAt = 0;
  private lastCivRam = 0;
  private nextSpawn = 0;
  private losAt = 0;
  private unseenT = 0;
  private lastKnown = { x: 0, z: 0 };
  private seen = false;
  private bustT = 0;
  private state: 'free' | 'busted' = 'free';
  private bustedAt = 0;
  private bustHandled = false;
  private bustQuizSeen = false;
  private bustPendingAt = 0;
  private stars = 0;
  private lineIdx = 0;
  private flash = 0;
  private glowTex: THREE.CanvasTexture | null = null;
  private siren: { osc: OscillatorNode[]; gain: GainNode; next: number; hi: boolean } | null = null;
  private _v1 = new THREE.Vector3();
  private _v2 = new THREE.Vector3();
  private _v3 = new THREE.Vector3();
  private _frustum = new THREE.Frustum();
  private _pv = new THREE.Matrix4();
  private _sphere = new THREE.Sphere(new THREE.Vector3(), 3);

  constructor(host: ChaosHost) {
    this.host = host;
    fetch('/data/chinatown_real.json')
      .then((r) => r.json())
      .then((d) => {
        this.graph = new RoadGraph(d.roads);
      })
      .catch(() => undefined);
    gameEvents.on((e) => {
      if (e.type === 'wanted') this.onStars(e.stars);
    });
  }

  // ------------------------------------------------------------ public API

  /** Police car positions for the minimap. */
  policeBlips() {
    const out: { x: number; z: number }[] = [];
    for (const c of this.cops) if (c.active) out.push({ x: c.x, z: c.z });
    return out;
  }

  /** Where the police are searching (minimap circle) while you are out of sight. */
  searchArea() {
    if (this.stars <= 0 || this.seen || this.state !== 'free') return null;
    return { x: this.lastKnown.x, z: this.lastKnown.z, r: 60 };
  }

  isKnocked(p: ChaosPerson) {
    return Boolean(p.knock);
  }

  /** Is any police car within r metres of (x, z)? */
  policeNear(x: number, z: number, r: number) {
    for (const c of this.cops) if (c.active && Math.hypot(c.x - x, c.z - z) < r) return true;
    return false;
  }

  /** Active police car groups (solid for the player). */
  copGroups() {
    const out: THREE.Object3D[] = [];
    for (const c of this.cops) if (c.active) out.push(c.group);
    return out;
  }

  /** The player is taking this police car: it leaves the police fleet (a fresh one spawns later). */
  releaseCop(group: THREE.Object3D): { group: THREE.Group; wheels: THREE.Object3D[] } | null {
    const i = this.cops.findIndex((c) => c.active && c.group === group);
    if (i < 0) return null;
    const c = this.cops[i];
    this.despawn(c);
    this.cops.splice(i, 1);
    c.group.visible = true;
    c.red.color.setRGB(0.4, 0.02, 0.02);
    c.blue.color.setRGB(0.02, 0.05, 0.4);
    c.glowR.visible = false;
    c.glowB.visible = false;
    this.bustT = 0;
    return { group: c.group, wheels: c.wheels };
  }

  addStars(n: number, why: string) {
    const before = progression.stars;
    const next = Math.min(5, before + n);
    if (next === before) return;
    progression.stars = next;
    gameEvents.emit({ type: 'wanted', stars: next });
    if (before === 0) {
      this.lastKnown.x = this.host.player().x;
      this.lastKnown.z = this.host.player().z;
      this.unseenT = 0;
      gameEvents.emit({
        type: 'notify',
        title: `Wanted · 通缉 tōngjī`,
        body: 'Lose the police, or say 对不起 if caught.',
        hanzi: '警',
      });
    }
  }

  /**
   * A vehicle hit a pedestrian. Under ~15 km/h the bumper shoves them and they stagger; faster, a ragdoll
   * takes the hit from the car's velocity and where it struck them: knocked down and rolling, or, at
   * speed, scooped over the bonnet (centre hits) or thrown off to the side (corner hits).
   * Hits by the player draw police heat.
   */
  knockdown(p: ChaosPerson, carX: number, carZ: number, heading: number, speed: number, halfW = 0.95, halfL = 2.3, byPlayer = true) {
    if (p.kind === 'diner' || p.kind === 'cook') return;
    // Someone already lying in the road is shoved along by the car, never driven through.
    const lying = p.knock?.phase === 'down' || p.knock?.phase === 'out';
    if (p.knock && !this.upright(p.knock) && !lying) return;
    void halfL;
    const now = performance.now();
    const spd = Math.abs(speed);
    const sgn = speed >= 0 ? 1 : -1;
    const fx = Math.sin(heading) * sgn, fz = Math.cos(heading) * sgn;
    const o = p.obj;
    const dx = o.position.x - carX, dz = o.position.z - carZ;
    // Across the car: where on the front they were struck (-1..1 = corner to corner).
    const sx = fz, sz = -fx;
    const off = Math.max(-1.6, Math.min(1.6, (dx * sx + dz * sz) / Math.max(0.5, halfW)));
    let severe = false;
    if (spd < STAGGER_MAX && !lying) {
      // The bumper shoves them: stumbling forwards-and-aside, no fall.
      const push = 0.9 + spd * 0.5;
      const side = (off >= 0 ? 1 : -1) * (0.3 + Math.abs(off) * 0.45);
      this.stagger(p, (fx + sx * side) * push, (fz + sz * side) * push, carX, carZ, 0.8, -1, ANGRY_LINES, false);
      this.host.shake(0.08, 220);
      this.playBonk(spd * 0.5);
    } else {
      severe = (spd >= SEVERE_SPEED || (lying && p.knock!.severe)) && !p.spot && p.kind !== 'npc' && p.kind !== 'chat';
      const rag = this.beginRagdoll(p, carX, carZ, severe);
      if (!rag) {
        this.stagger(p, fx * 3, fz * 3, carX, carZ, 1, -1, ANGRY_LINES, false);
        return;
      }
      const k = p.knock!;
      k.downFor = severe ? Infinity : spd < 8 ? 2.2 + Math.random() * 1.2 : 3.4 + Math.random() * 1.6;
      // Bumper height takes the legs at the car's speed, the bonnet edge the hips, the upper body lags:
      // the body folds onto the bonnet. Corner hits add sideways speed (thrown clear of the car).
      const P = rag.pos;
      const gy = this.host.floorY(o.position.x, o.position.z);
      const latV = off * spd * (0.1 + 0.22 * Math.min(1, Math.abs(off)));
      for (let i = 0; i < 16; i++) {
        const h = P[i * 3 + 1] - gy;
        const kk = h < 0.6 ? 1.04 : h < 1.0 ? 0.78 : 0.32;
        const up = h < 0.6 ? spd * 0.1 : h < 1.0 ? spd * 0.05 : 0;
        rag.setVelocity(i, fx * spd * kk + sx * latV, up, fz * spd * kk + sz * latV);
      }
      if (!severe && !lying) {
        const [ouch, ouchEn] = OUCH_LINES[k.line % OUCH_LINES.length];
        k.bubble = this.say(o, ouch, 1800, p);
        gameEvents.emit({ type: 'taunt', speaker: p.name, text: ouch, english: ouchEn });
      }
      this.host.shake(0.22 + Math.min(0.3, spd * 0.012), 450);
      this.playBonk(spd);
    }
    this.scatter(o.position.x, o.position.z, carX, carZ, p);
    // Each knockdown is a wanted star (a short grace window so one sweep through a crowd is not five).
    if (byPlayer && now - this.lastStarAt > 900) {
      this.lastStarAt = now;
      this.addStars(severe ? 2 : 1, 'You knocked someone over!');
      progression.loseFace(severe ? 0.12 : 0.06);
    }
  }

  /** A car crept into someone at walking pace (the car stops): they step back, turn and tell the driver off. */
  nudge(p: ChaosPerson, carX: number, carZ: number, heading: number) {
    if (p.knock || p.kind === 'diner' || p.kind === 'cook') return;
    const dx = p.obj.position.x - carX, dz = p.obj.position.z - carZ;
    const d = Math.hypot(dx, dz) || 1;
    const vx = Math.sin(heading) * 0.7 + (dx / d) * 0.4, vz = Math.cos(heading) * 0.7 + (dz / d) * 0.4;
    this.stagger(p, vx, vz, carX, carZ, 0.45, -1, HONK_LINES, false);
  }

  /**
   * The player on foot ran into (or shoved, Q) someone. `speed` is the player's speed, (dirX, dirZ) the push
   * direction. Walking pace barely rocks them; a sprint sends them stumbling and sometimes off their feet.
   * Returns true if anything happened.
   */
  shove(p: ChaosPerson, px: number, pz: number, dirX: number, dirZ: number, speed: number, fallChance: number) {
    if (p.kind === 'diner' || p.kind === 'cook') return false;
    if (p.knock && !this.upright(p.knock)) return false;
    if (speed > 7 && Math.random() < fallChance) {
      const rag = this.beginRagdoll(p, px, pz, false);
      if (rag) {
        const k = p.knock!;
        k.downFor = 1.4 + Math.random() * 0.9;
        k.angryLines = SHOVE_LINES;
        // Pushed at the chest: the upper body goes, the feet stay, they sit down hard / fall backwards.
        const P = rag.pos;
        const gy = this.host.floorY(p.obj.position.x, p.obj.position.z);
        for (let i = 0; i < 16; i++) {
          const h = P[i * 3 + 1] - gy;
          const kk = h > 1.05 ? 0.62 : h > 0.7 ? 0.42 : 0.06;
          rag.setVelocity(i, dirX * speed * kk, h > 1.05 ? 0.4 : 0, dirZ * speed * kk);
        }
        const [ouch, ouchEn] = OUCH_LINES[k.line % OUCH_LINES.length];
        k.bubble = this.say(p.obj, ouch, 1500, p);
        gameEvents.emit({ type: 'taunt', speaker: p.name, text: ouch, english: ouchEn });
        this.playThud(0.35);
        this.onlookers(p, 9);
        return true;
      }
    }
    const push = 0.7 + speed * 0.34;
    this.stagger(p, dirX * push, dirZ * push, px, pz, 0.35 + speed * 0.05, 1, speed > 5 ? SHOVE_LINES : NUDGE_LINES, speed <= 5);
    this.playThud(0.12 + Math.min(0.2, speed * 0.02));
    if (speed > 5) this.onlookers(p, 7);
    return true;
  }

  /** Standing (not on the ground): can be hit or shoved again. */
  private upright(k: KnockState) {
    return k.phase === 'stagger' || k.phase === 'angry' || k.phase === 'limp';
  }

  /** A body the ragdoll is moving right now (cars push it physically instead of hitting it again). */
  isSimulating(p: ChaosPerson) {
    return Boolean(p.knock?.rag);
  }

  /** On the ground (traffic stops for them; strollers give them room). */
  isDown(p: ChaosPerson) {
    const k = p.knock;
    return Boolean(k && !this.upright(k));
  }

  private ensureKnock(p: ChaosPerson, byX: number, byZ: number): KnockState {
    let k = p.knock;
    if (!k) {
      const hidden: THREE.Object3D[] = [];
      p.obj.traverse((o: any) => {
        if (o.isMesh && !o.isSkinnedMesh && o.geometry?.type === 'PlaneGeometry' && o.visible) {
          o.visible = false;
          hidden.push(o);
        }
      });
      k = {
        phase: 'stagger',
        t: 0,
        vx: 0,
        vz: 0,
        dur: 0,
        dirX: 0,
        dirZ: 1,
        spd0: 0,
        lean: 1,
        turn: false,
        yaw: p.obj.rotation.y,
        y0: p.obj.position.y,
        floor0: this.host.floorY(p.obj.position.x, p.obj.position.z),
        downFor: 3,
        byX,
        byZ,
        hidden,
        bubble: null,
        line: this.lineIdx++,
        rag: null,
        severe: false,
        mild: false,
        angryLines: ANGRY_LINES,
      };
      p.knock = k;
      this.knocked.add(p);
      p.faceYaw = null;
      p.stepX = p.stepZ = 0;
      if (p.stroller) p.stroller.pauseUntil = Infinity;
    }
    k.byX = byX;
    k.byZ = byZ;
    return k;
  }

  /** Knocked off their feet: bind a pooled ragdoll to their current pose. Null if none can be had. */
  private beginRagdoll(p: ChaosPerson, byX: number, byZ: number, severe: boolean): Ragdoll | null {
    if (!rigFor(p.obj)) return null;
    let rag = this.pool.take();
    if (!rag) {
      // All busy: the longest-running body goes still where it is.
      let oldest: ChaosPerson | null = null;
      for (const q of this.knocked) {
        const qk = q.knock!;
        if (qk.rag && qk.phase === 'ragdoll' && (!oldest || qk.t > oldest.knock!.t)) oldest = q;
      }
      if (oldest) {
        this.settle(oldest);
        rag = this.pool.take();
      }
    }
    if (!rag) return null;
    const o = p.obj;
    const vis = o.visible;
    o.visible = true;
    const ok = rag.bind(o, o.rotation.y);
    o.visible = vis;
    if (!ok) {
      rag.release();
      return null;
    }
    const k = this.ensureKnock(p, byX, byZ);
    // Props carried on the root (shopping trolley) are left where they fell.
    for (const c of o.children) {
      if (!c.visible || k.hidden.includes(c)) continue;
      let skinned = false;
      c.traverse((m: any) => {
        if (m.isSkinnedMesh) skinned = true;
      });
      if (!skinned) {
        c.visible = false;
        k.hidden.push(c);
      }
    }
    // The ragdoll owns the skeleton now (no clip writes over it while it lies still).
    p.mixer.stopAllAction();
    p.react = null;
    k.rag = rag;
    k.phase = 'ragdoll';
    k.t = 0;
    k.severe = severe;
    k.vx = k.vz = 0;
    return rag;
  }

  /** The player's car rammed something. kind 'police' always counts; civilian cars only when fast. The crash
   *  itself is heard from the drive model (ambientAudio.impact), so nothing is played here. */
  ram(kind: 'police' | 'car', speed: number) {
    const now = performance.now();
    if (kind === 'police') {
      if (now - this.lastStarAt < 2500) return;
      this.lastStarAt = now;
      this.host.shake(0.3, 500);
      this.addStars(progression.stars === 0 ? 2 : 1, 'You rammed a police car!');
      gameEvents.emit({ type: 'taunt', speaker: '警察 Police', text: '喂！停车！', english: 'Hey! Pull over!' });
    } else {
      if (Math.abs(speed) < 9 || now - this.lastCivRam < 4000) return;
      this.lastCivRam = now;
      this.host.shake(0.25, 400);
      this.addStars(1, 'You rammed a car!');
      gameEvents.emit({ type: 'taunt', speaker: 'Driver', text: '我的车！你疯了吗？', english: 'My car! Are you crazy?' });
    }
  }

  /**
   * Public property smashed with the player's car (src/game/props: lamp posts, signs, railings...).
   * Points decay over time; a rampage draws one star at most, and only when not already wanted.
   */
  private vandalPts = 0;
  private vandalAt = 0;
  vandalism(points: number) {
    const now = performance.now();
    this.vandalPts = Math.max(0, this.vandalPts - ((now - this.vandalAt) / 1000) * 0.2) + points;
    this.vandalAt = now;
    if (this.vandalPts < 7 || progression.stars > 0) return;
    this.vandalPts = 0;
    this.addStars(1, 'vandalism');
    gameEvents.emit({ type: 'taunt', speaker: '路人 Passer-by', text: '喂！那是公共财产！', english: 'Hey! That is public property!' });
  }

  /** The player's car hit police car `g`: velocity change (dvx, dvz) at world point (px, pz). */
  shoveCop(g: THREE.Object3D, dvx: number, dvz: number, px: number, pz: number) {
    const c = this.cops.find((k) => k.active && k.group === g);
    if (!c) return;
    c.kvx = (c.kvx ?? 0) + dvx;
    c.kvz = (c.kvz ?? 0) + dvz;
    // Spin from an off-centre hit (+ turns left, same as the heading).
    const rx = px - c.x, rz = pz - c.z;
    c.kw = Math.max(-2.5, Math.min(2.5, (c.kw ?? 0) + ((rz * dvx - rx * dvz) * 12) / (4.6 * 4.6 + 2 * 2)));
    c.speed *= 0.6;
  }

  /** Front of the player's car vs police cars (for ramming). */
  copAt(x: number, z: number, pad: number) {
    for (const c of this.cops) {
      if (!c.active) continue;
      const dx = x - c.x, dz = z - c.z;
      if (dx * dx + dz * dz > 16) continue;
      const h = c.heading;
      const lx = dx * Math.cos(h) - dz * Math.sin(h);
      const lz = dx * Math.sin(h) + dz * Math.cos(h);
      if (Math.abs(lx) < 1.0 + pad && Math.abs(lz) < 2.3 + pad) return c;
    }
    return null;
  }

  /** The UI finished the 对不起 quiz. */
  resolveBusted(ok: boolean) {
    if (this.state !== 'busted') return;
    this.state = 'free';
    this.bustT = 0;
    for (const c of this.cops) if (c.active) c.mode = 'leave';
    if (ok) {
      progression.money = Math.max(0, progression.money - 20);
      gameEvents.emit({ type: 'cash', amount: -20, streak: 0, label: 'Fine' });
      progression.clearStars();
      gameEvents.emit({
        type: 'notify',
        title: 'Let off with a warning · 警告 jǐnggào',
        body: '对不起 worked. The officer lets you go with a $20 fine. 下次小心！ (Be careful next time!)',
        hanzi: '警',
      });
    } else {
      progression.money = Math.max(0, progression.money - 100);
      gameEvents.emit({ type: 'cash', amount: -100, streak: 0, label: 'Fine' });
      progression.stars = 0;
      gameEvents.emit({ type: 'wanted', stars: 0 });
      progression.loseFace(0.2);
      this.host.confiscate((x, z) => this.pavementNear(x, z));
      gameEvents.emit({ type: 'banner', text: 'BUSTED', sub: 'Fined $100 · car impounded · -面子 face', tone: 'fail' });
      gameEvents.emit({
        type: 'notify',
        title: 'Car impounded · 罚款 fákuǎn',
        body: 'Fined $100 and the car is towed. Next time say 对不起 duìbuqǐ (sorry)!',
        hanzi: '罚',
      });
    }
    this.stars = 0;
    this.stopSiren();
  }

  /** Force a bust right now (dev hook). */
  debugBusted() {
    if (progression.stars === 0) this.addStars(1, 'Test.');
    this.bust();
  }

  debugWanted(n: number) {
    const s = Math.max(0, Math.min(5, Math.round(n)));
    if (s === 0) {
      progression.stars = 0;
      gameEvents.emit({ type: 'wanted', stars: 0 });
      return 0;
    }
    if (progression.stars === 0) this.addStars(s, 'Test.');
    else {
      progression.stars = s;
      gameEvents.emit({ type: 'wanted', stars: s });
    }
    return s;
  }

  debugState() {
    return {
      stars: this.stars,
      state: this.state,
      seen: this.seen,
      unseenT: +this.unseenT.toFixed(1),
      bustT: +this.bustT.toFixed(2),
      graphNodes: this.graph?.xs.length ?? 0,
      cops: this.cops.filter((c) => c.active).map((c) => ({ x: +c.x.toFixed(1), z: +c.z.toFixed(1), mode: c.mode, spd: +c.speed.toFixed(1), d: +c.dist.toFixed(1), off: c.officerState })),
      knocked: [...this.knocked].map((p) => ({ name: p.name, phase: p.knock?.phase })),
    };
  }

  // ------------------------------------------------------------ frame update

  update(dt: number, now: number) {
    this.flash += dt;
    if (this.knocked.size) this.updateKnocked(dt, now);
    this.updateFleeing(now);
    this.updateBubbles(now);
    if (this.cops.length === 0 && this.stars === 0) return;
    this.updatePolice(dt, now);
  }

  /** After the mixers: ragdoll bodies, stagger leans, raised shaking fists. */
  applyPoses(now: number) {
    if (!this.knocked.size) return;
    for (const p of this.knocked) {
      const k = p.knock;
      if (!k) continue;
      if (k.rag) {
        k.rag.pose();
        continue;
      }
      if (k.phase === 'stagger') {
        this.staggerPose(p, k);
        continue;
      }
      if (k.phase !== 'angry' || k.mild) continue;
      const yaw = p.obj.rotation.y;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      const rx = -Math.cos(yaw), rz = Math.sin(yaw);
      const shake = Math.sin(now / 55) * 0.25;
      const ease = Math.min(1, k.t / 0.25, (2.6 - k.t) / 0.3);
      const upper = this._v1.set(fx * 0.35 - rx * 0.25, 0.85, fz * 0.35 - rz * 0.25).normalize();
      const lower = this._v2.set(fx * 0.25 + rx * shake * 0.4, 1, fz * 0.25 + rz * shake * 0.4).normalize();
      this.host.aimArm(p, upper, lower, Math.max(0, ease));
    }
  }

  /** Off balance: the upper body tips (with the push for a shove, against it when the feet are taken), arms out. */
  private staggerPose(p: ChaosPerson, k: KnockState) {
    const rig = rigFor(p.obj);
    if (!rig) return;
    const e = Math.min(1, k.t / 0.1) * Math.max(0, 1 - k.t / (k.dur + 0.3));
    if (e <= 0) return;
    const amt = Math.min(1, k.spd0 / 2.2);
    const ang = 0.34 * amt * e * k.lean;
    const spine = rig.bones[B_SPINE1] ?? rig.bones[B_SPINE];
    if (spine?.parent) {
      spine.parent.updateWorldMatrix(true, false);
      const ax = this._ax.set(k.dirZ, 0, -k.dirX).normalize();
      spine.parent.matrixWorld.decompose(this._v1, this._qb, this._v2);
      this._qa.setFromAxisAngle(ax, ang);
      // world' = R * world, so local' = parent^-1 * R * parent * local
      this._qc.copy(this._qb).invert().multiply(this._qa).multiply(this._qb);
      spine.quaternion.premultiply(this._qc);
    }
    // arms out for balance
    const yaw = p.obj.rotation.y;
    const lx = Math.cos(yaw), lz = -Math.sin(yaw);
    const w = 0.75 * e * Math.min(1, amt + 0.3);
    for (const [arm, fore, side] of [[B_ARM_L, B_FORE_L, 1], [B_ARM_R, B_FORE_R, -1]] as const) {
      const up = rig.bones[arm];
      if (!up?.parent) continue;
      up.parent.updateWorldMatrix(true, false);
      const d1 = this._v1.set(lx * side * 0.8 - k.dirX * 0.25 * k.lean, 0.1, lz * side * 0.8 - k.dirZ * 0.25 * k.lean).normalize();
      aimBone(up, d1, w);
      const d2 = this._v2.set(lx * side * 0.5 - k.dirX * 0.3, 0.6, lz * side * 0.5 - k.dirZ * 0.3).normalize();
      aimBone(rig.bones[fore] ?? undefined, d2, w);
    }
  }

  // ------------------------------------------------------------ knockdowns

  /**
   * Stumble with the push: feet sliding with decaying speed, stumbling steps, upper body off balance.
   * lean: +1 pushed at the chest (tips with the push), -1 feet taken (tips against it).
   */
  private stagger(p: ChaosPerson, vx: number, vz: number, byX: number, byZ: number, dur: number, lean: number, lines: [string, string][], mild: boolean) {
    const k = this.ensureKnock(p, byX, byZ);
    if (k.rag) return;
    const sp = Math.hypot(vx, vz) || 1;
    k.phase = 'stagger';
    k.t = 0;
    k.vx = vx;
    k.vz = vz;
    k.spd0 = sp;
    k.dirX = vx / sp;
    k.dirZ = vz / sp;
    k.dur = dur;
    k.lean = lean;
    k.angryLines = lines;
    k.mild = mild;
    // Pushed from in front: they back-step and turn to face whoever did it; from behind: stumble forwards.
    const yaw = p.obj.rotation.y;
    const fwd = Math.sin(yaw) * k.dirX + Math.cos(yaw) * k.dirZ;
    k.turn = fwd < 0.3;
    const walk = p.clips?.walk;
    if (walk && sp > 0.5) {
      const act = p.mixer.clipAction(stumbleClip(walk));
      if (p.react !== act) {
        act.reset();
        act.setEffectiveTimeScale(k.turn ? -1.5 : 1.6);
        act.setEffectiveWeight(1);
        act.play();
        act.fadeIn(0.12);
        if (p.react) p.react.fadeOut(0.12);
        else p.base?.fadeOut(0.12);
        p.react = act;
        p.reactUntil = Infinity;
      }
    }
  }

  /** The body has come to rest: free its ragdoll slot (the pose stays, the mixer is stopped). */
  private settle(p: ChaosPerson) {
    const k = p.knock!;
    if (k.rag) {
      k.rag.pose();
      k.rag.release();
      k.rag = null;
    }
    k.phase = k.severe ? 'out' : 'down';
    k.t = 0;
    if (k.severe) {
      // Someone nearby calls for an ambulance.
      let best: ChaosPerson | null = null;
      let bd = 18;
      for (const q of this.host.people()) {
        if (q === p || q.knock || q.kind === 'diner' || q.kind === 'cook') continue;
        const d = Math.hypot(q.obj.position.x - p.obj.position.x, q.obj.position.z - p.obj.position.z);
        if (d < bd) (bd = d), (best = q);
      }
      if (best) {
        this.say(best.obj, '快叫救护车！', 2600, best);
        gameEvents.emit({ type: 'taunt', speaker: best.name, text: '快叫救护车！', english: 'kuài jiào jiùhùchē! · Call an ambulance!' });
        best.faceYaw = Math.atan2(p.obj.position.x - best.obj.position.x, p.obj.position.z - best.obj.position.z);
        best.faceUntil = performance.now() + 5000;
        this.host.startReact(best, 3000, 'talk');
      }
    }
  }

  /** Back on their feet: ragdoll blends into the idle clip. */
  private startGetup(p: ChaosPerson) {
    const k = p.knock!;
    const rag = this.pool.take();
    if (!rag) return; // try again next frame
    const o = p.obj;
    const vis = o.visible;
    o.visible = true;
    const ok = rag.bind(o, o.rotation.y);
    o.visible = vis;
    if (!ok) {
      rag.release();
      this.release(p, performance.now());
      return;
    }
    rag.beginGetup(this.world, k.y0, k.floor0);
    o.position.set(rag.standX, rag.standY, rag.standZ);
    o.rotation.y = rag.standYaw;
    k.yaw = rag.standYaw;
    // Clips back on underneath (idle), the ragdoll pose on top until it hands over.
    const idle = p.clips?.idle;
    if (p.base) {
      p.base.reset();
      p.base.setEffectiveTimeScale(1);
      p.base.play();
    }
    if (idle && p.base && p.base.getClip() !== idle) {
      const a = p.mixer.clipAction(idle);
      a.reset();
      a.setEffectiveWeight(1);
      a.play();
      p.base.setEffectiveWeight(0);
      p.react = a;
      p.reactUntil = Infinity;
    } else {
      p.base?.setEffectiveWeight(1);
      p.react = null;
    }
    k.rag = rag;
    k.phase = 'getup';
    k.t = 0;
  }

  private toAngry(p: ChaosPerson) {
    const k = p.knock!;
    k.phase = 'angry';
    k.t = 0;
    const [line, en] = k.angryLines[k.line % k.angryLines.length];
    k.bubble = this.say(p.obj, line, k.mild ? 1600 : 2400, p);
    gameEvents.emit({ type: 'taunt', speaker: p.name, text: line, english: en });
    this.host.startReact(p, k.mild ? 1500 : 2600, 'talk');
  }

  private updateKnocked(dt: number, now: number) {
    for (const p of this.knocked) {
      const k = p.knock!;
      const o = p.obj;
      k.t += dt;
      switch (k.phase) {
        case 'stagger': {
          const sp = Math.hypot(k.vx, k.vz);
          if (sp > 0) {
            const ns = Math.max(0, sp - 4.5 * dt);
            k.vx *= ns / sp;
            k.vz *= ns / sp;
            const nx = o.position.x + k.vx * dt, nz = o.position.z + k.vz * dt;
            if (this.host.blocked(nx, nz, 0.25)) k.vx = k.vz = 0;
            else {
              o.position.x = nx;
              o.position.z = nz;
              o.position.y = k.y0 + (this.host.floorY(nx, nz) - k.floor0);
            }
          }
          if (k.turn) {
            const want = Math.atan2(k.byX - o.position.x, k.byZ - o.position.z);
            k.yaw += wrap(want - k.yaw) * Math.min(1, dt * 6);
          }
          if (k.t > k.dur && sp < 0.35) {
            if (p.react) p.react.fadeOut(0.2);
            this.toAngry(p);
          }
          break;
        }
        case 'ragdoll': {
          const rag = k.rag!;
          rag.step(dt, this.world);
          const P = rag.pos;
          o.position.x = P[0];
          o.position.z = P[2];
          o.position.y = k.y0 + (this.host.floorY(P[0], P[2]) - k.floor0);
          if (rag.impact > 2.5) {
            if (now - this.lastThud > 160) {
              this.lastThud = now;
              this.playThud(Math.min(0.75, 0.2 + rag.impact * 0.05));
            }
          }
          rag.impact = 0;
          if (rag.settled) this.settle(p);
          break;
        }
        case 'down':
          if (k.t > k.downFor) this.startGetup(p);
          break;
        case 'getup': {
          const rag = k.rag!;
          rag.step(dt, this.world);
          if (rag.getupDone) {
            rag.release();
            k.rag = null;
            this.toAngry(p);
          }
          break;
        }
        case 'out':
          // Lies still; once nobody can see, quietly recycled (strollers rejoin their walk elsewhere).
          if (k.t > 10 && Math.floor(k.t) !== Math.floor(k.t - dt)) this.tryRecycle(p, now);
          break;
        case 'angry': {
          const pl = this.host.player();
          const want = Math.atan2(pl.x - o.position.x, pl.z - o.position.z);
          k.yaw += wrap(want - k.yaw) * Math.min(1, dt * 5);
          if (k.t > (k.mild ? 1.4 : 2.6)) {
            k.phase = 'limp';
            k.t = 0;
            if (p.stroller && p.base && p.react) {
              // walk back onto their path
              p.base.enabled = true;
              p.base.setEffectiveTimeScale(1);
              p.base.play();
              p.react.crossFadeTo(p.base, 0.3, false);
              p.react = null;
            }
          }
          break;
        }
        case 'limp': {
          // Strollers walk back to where they were going; everyone else stays where they ended up.
          let done = true;
          if (p.stroller?.path) { // the crowd director's walkers carry only a pause, no path: they stay where they ended up
            const st = p.stroller;
            const smp = samplePolyline(st.path.points, st.path.cumLengths, st.dist);
            const dx = smp.x - o.position.x, dz = smp.z - o.position.z;
            const d = Math.hypot(dx, dz);
            done = d < 0.08 || k.t > 8;
            if (!done) {
              const step = Math.min(d, 1.15 * dt);
              o.position.x += (dx / d) * step;
              o.position.z += (dz / d) * step;
              k.yaw += wrap(Math.atan2(dx, dz) - k.yaw) * Math.min(1, dt * 6);
              done = k.t > 1.2 && d < 0.3;
            }
            if (done) {
              o.position.set(smp.x, k.y0, smp.z);
              st.side = 0;
              st.sideTarget = 0;
            }
          } else {
            p.homeX = o.position.x;
            p.homeZ = o.position.z;
          }
          if (done) {
            this.release(p, now);
            continue;
          }
          break;
        }
      }
      if (!k.rag) o.rotation.set(0, k.yaw, 0);
      if (p.spot) {
        p.spot.position.x = o.position.x;
        p.spot.position.z = o.position.z;
        p.spot.marker?.position.set(o.position.x, p.spot.marker.position.y, o.position.z);
      }
    }
  }

  /** A body that stays down is recycled once out of view: strollers reappear further along their walk, others at home. */
  private tryRecycle(p: ChaosPerson, now: number) {
    const k = p.knock!;
    const cam = this.host.camera;
    this._pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._pv);
    const pl = this.host.player();
    const o = p.obj;
    const seen = (x: number, z: number) => this.inView(x, z) && Math.hypot(x - pl.x, z - pl.z) < 140;
    if (seen(o.position.x, o.position.z)) return;
    if (p.stroller?.path) {
      const st = p.stroller;
      for (const off of [70, -70, 140, -140, 35, -35]) {
        const d = Math.max(8, Math.min(st.path.totalLength - 8, st.dist + off));
        const smp = samplePolyline(st.path.points, st.path.cumLengths, d);
        if (seen(smp.x, smp.z) || Math.hypot(smp.x - pl.x, smp.z - pl.z) < 25) continue;
        st.dist = d;
        st.side = 0;
        st.sideTarget = 0;
        o.position.set(smp.x, o.position.y, smp.z);
        k.yaw = st.dir > 0 ? smp.heading : smp.heading + Math.PI;
        this.release(p, now);
        return;
      }
      return;
    }
    if (seen(p.homeX, p.homeZ)) return;
    o.position.set(p.homeX, o.position.y, p.homeZ);
    k.yaw = p.homeYaw;
    this.release(p, now);
  }

  private release(p: ChaosPerson, now: number) {
    const k = p.knock!;
    for (const s of k.hidden) s.visible = true;
    if (k.rag) k.rag.release();
    k.rag = null;
    const o = p.obj;
    o.rotation.set(0, k.yaw, 0);
    o.position.y = k.y0 + (this.host.floorY(o.position.x, o.position.z) - k.floor0);
    p.knock = undefined;
    p.faceYaw = null;
    if (p.stroller) p.stroller.pauseUntil = now;
    // Make sure the base clip is running again (a recycled body's mixer was stopped).
    if (p.base && !p.base.isRunning()) {
      p.base.reset();
      p.base.setEffectiveTimeScale(1);
      p.base.setEffectiveWeight(1);
      p.base.play();
      if (p.react && !p.react.isRunning()) p.react = null;
    }
    this.host.startReact(p, 10, 'idle');
    this.knocked.delete(p);
  }

  /** People nearby stop and look (a shove on the pavement: no panic). */
  private onlookers(victim: ChaosPerson, r: number) {
    const now = performance.now();
    let n = 0;
    for (const q of this.host.people()) {
      if (q === victim || q.knock || q.kind === 'diner' || q.kind === 'cook') continue;
      const dx = victim.obj.position.x - q.obj.position.x, dz = victim.obj.position.z - q.obj.position.z;
      if (dx * dx + dz * dz > r * r) continue;
      q.faceYaw = Math.atan2(dx, dz);
      q.faceUntil = now + 2200;
      if (q.stroller) q.stroller.pauseUntil = Math.max(q.stroller.pauseUntil, now + 1400);
      this.host.startReact(q, 1500, 'talk');
      if (n === 0) this.say(q.obj, '哇！', 1300, q);
      if (++n >= 4) break;
    }
  }

  /** A car smashing through street furniture, a shopfront or a column at (x, z): people near it dive aside and run. */
  panic(x: number, z: number, carX: number, carZ: number) {
    this.scatter(x, z, carX, carZ, null as unknown as ChaosPerson);
  }

  /** Nearby pedestrians scream 小心! and scatter from the crash. */
  private scatter(x: number, z: number, carX: number, carZ: number, victim: ChaosPerson) {
    const now = performance.now();
    let shouted = 0;
    for (const p of this.host.people()) {
      if (p === victim || p.knock || p.kind === 'diner' || p.kind === 'cook') continue;
      const dx = p.obj.position.x - x, dz = p.obj.position.z - z;
      const d = Math.hypot(dx, dz);
      if (d > 14) continue;
      if (shouted < 2) {
        this.say(p.obj, shouted === 0 ? '小心！' : '哇！', 1600, p);
        shouted++;
      }
      if (p.stroller?.path) {
        const st = p.stroller;
        if (this.fleeing.some((f) => f.p === p)) continue;
        // Run along the pavement away from the car.
        const smp = samplePolyline(st.path.points, st.path.cumLengths, st.dist);
        const ax = p.obj.position.x - carX, az = p.obj.position.z - carZ;
        st.dir = Math.sin(smp.heading) * ax + Math.cos(smp.heading) * az >= 0 ? 1 : -1;
        st.pauseUntil = now + 250;
        this.fleeing.push({ p, until: now + 3200, speed: st.path.speed });
        st.path.speed *= 2.6;
        p.mixer.timeScale = 2;
      } else {
        p.faceYaw = Math.atan2(carX - p.obj.position.x, carZ - p.obj.position.z);
        p.faceUntil = now + 2500;
        this.host.startReact(p, 2000, 'talk');
        if (d > 0.01) {
          const tx = p.obj.position.x + (dx / d) * 0.6;
          const tz = p.obj.position.z + (dz / d) * 0.6;
          if (Math.hypot(tx - p.homeX, tz - p.homeZ) < 1.2) {
            p.stepX = tx - p.obj.position.x;
            p.stepZ = tz - p.obj.position.z;
          }
        }
      }
    }
  }

  private updateFleeing(now: number) {
    for (let i = this.fleeing.length - 1; i >= 0; i--) {
      const f = this.fleeing[i];
      if (now < f.until) continue;
      if (f.p.stroller?.path) f.p.stroller.path.speed = f.speed;
      f.p.mixer.timeScale = 1;
      this.fleeing.splice(i, 1);
    }
  }

  // ------------------------------------------------------------ speech bubbles

  /** A speech bubble over anyone's head (vehicles/jackedDriver.ts, bus/busRide.ts). */
  bubble(follow: THREE.Object3D, text: string, ms: number) {
    this.say(follow, text, ms, null);
  }

  /** A comic speech bubble over someone's head (world space, always on top). */
  private say(follow: THREE.Object3D, text: string, ms: number, person: ChaosPerson | null): Bubble {
    const now = performance.now();
    let b = this.bubbles.find((x) => x.until < now) ?? null;
    if (!b) {
      if (this.bubbles.length >= 6) b = this.bubbles.reduce((a, c) => (a.until < c.until ? a : c));
      else {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 176;
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
        sprite.renderOrder = 999;
        sprite.visible = false;
        this.host.scene.add(sprite);
        b = { sprite, canvas, tex, text: '', until: 0, follow: null, person: null, start: 0 };
        this.bubbles.push(b);
      }
    }
    if (b.text !== text) {
      const ctx = b.canvas.getContext('2d')!;
      ctx.clearRect(0, 0, 512, 176);
      ctx.font = "900 64px 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', 'Microsoft YaHei', sans-serif";
      const tw = Math.min(470, ctx.measureText(text).width + 56);
      const x0 = (512 - tw) / 2, y0 = 8, h = 118;
      ctx.beginPath();
      ctx.roundRect(x0, y0, tw, h, 40);
      ctx.moveTo(236, y0 + h - 2);
      ctx.lineTo(256, 168);
      ctx.lineTo(280, y0 + h - 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#111111';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(240, y0 + h - 8, 38, 9);
      ctx.fillStyle = '#d61f2c';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 256, y0 + h / 2 + 3, 450);
      b.tex.needsUpdate = true;
      b.text = text;
    }
    b.follow = follow;
    b.person = person;
    b.start = now;
    b.until = now + ms;
    b.sprite.visible = true;
    b.sprite.scale.set(0.01, 0.01, 1);
    return b;
  }

  private updateBubbles(now: number) {
    for (const b of this.bubbles) {
      if (!b.sprite.visible) continue;
      if (now > b.until || !b.follow) {
        b.sprite.visible = false;
        b.follow = null;
        continue;
      }
      const o = b.follow;
      const k = b.person?.knock;
      let x = o.position.x, y = o.position.y + 2.4, z = o.position.z;
      if (k && (k.phase === 'ragdoll' || k.phase === 'down' || k.phase === 'out' || (k.phase === 'getup' && k.t < 1.2))) {
        // On the ground: the root follows the pelvis, so float just over the body.
        y = o.position.y + 1.25;
      }
      const s = Math.min(1, (now - b.start) / 140, (b.until - now) / 140);
      // Close to the camera a world-sized bubble fills a third of the screen and runs off the top:
      // shrink it with distance (about a quarter of the screen width at most) and keep it near the head.
      const cam = this.host.camera.position;
      const f = Math.max(0.3, Math.min(1, Math.hypot(x - cam.x, y - cam.y, z - cam.z) / 9));
      b.sprite.position.set(x, y - 0.42 * (1 - f), z);
      b.sprite.scale.set(2.4 * s * f, 0.82 * s * f, 1);
    }
  }

  // ------------------------------------------------------------ sounds

  private noiseBuf: AudioBuffer | null = null;

  /** A body hit: a dull low thump with a short muffled scuff (no cartoon pitch sweep). Louder with speed. */
  private playBonk(speed: number) {
    const ctx = this.host.audio();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const k = Math.min(1, Math.abs(speed) / 12);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(110 + 30 * k, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.16);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16 + 0.22 * k, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.24);
      if (!this.noiseBuf || this.noiseBuf.sampleRate !== ctx.sampleRate) {
        const n = Math.floor(ctx.sampleRate * 0.25);
        this.noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      }
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 600 + 900 * k;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.exponentialRampToValueAtTime(0.1 + 0.18 * k, t + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.14 + 0.1 * k);
      src.connect(lp).connect(ng).connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.26);
    } catch {
      // audio unavailable
    }
  }

  private playThud(vol: number) {
    const ctx = this.host.audio();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(95, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      g.gain.setValueAtTime(0.25 * vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.16);
    } catch {
      // audio unavailable
    }
  }

  /** Singapore-style two-tone siren (hi-lo), louder as the nearest police car closes in. */
  private updateSiren(nearest: number) {
    const ctx = this.host.audio();
    if (!ctx) return;
    const want = this.state === 'free' && nearest < 220 ? 0.055 * Math.max(0.08, 1 - nearest / 220) : 0;
    if (!this.siren) {
      if (want <= 0) return;
      try {
        const gain = ctx.createGain();
        gain.gain.value = 0;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 2400;
        lp.connect(gain).connect(ctx.destination);
        const osc: OscillatorNode[] = [];
        for (const [type, det] of [['square', 0], ['sawtooth', 7]] as const) {
          const o = ctx.createOscillator();
          o.type = type;
          o.detune.value = det;
          o.frequency.value = 960;
          o.connect(lp);
          o.start();
          osc.push(o);
        }
        this.siren = { osc, gain, next: ctx.currentTime, hi: true };
      } catch {
        return;
      }
    }
    const s = this.siren;
    s.gain.gain.setTargetAtTime(want, ctx.currentTime, 0.15);
    while (s.next < ctx.currentTime + 0.25) {
      for (const o of s.osc) o.frequency.setValueAtTime(s.hi ? 960 : 770, s.next);
      s.hi = !s.hi;
      s.next += 0.5;
    }
  }

  private stopSiren() {
    const ctx = this.host.audio();
    if (this.siren && ctx) this.siren.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
  }

  // ------------------------------------------------------------ police

  private onStars(stars: number) {
    const was = this.stars;
    this.stars = stars;
    if (stars === 0 && was > 0) {
      for (const c of this.cops) if (c.active && c.mode !== 'stop') c.mode = 'leave';
      this.stopSiren();
    }
    if (stars > 0 && was === 0) {
      this.nextSpawn = performance.now() + 1500;
      this.unseenT = 0;
    }
  }

  private buildLivery() {
    this.glowTex ??= makeCanvasTex(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });
  }

  private copSerial = 0;

  private makeCop(): Cop | null {
    this.buildLivery();
    const { group, wheels, red, blue, bar } = buildPoliceCar(`QX ${1211 + this.copSerial++ * 37}Z`);
    const glowR = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: '#ff2a2a', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glowR.position.set(-0.32, 0.12, 0);
    glowR.scale.setScalar(1.6);
    const glowB = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: '#2a6bff', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glowB.position.set(0.32, 0.12, 0);
    glowB.scale.setScalar(1.6);
    bar.add(glowR, glowB);
    group.visible = false;
    this.host.scene.add(group);
    return {
      group, wheels, red, blue, glowR, glowB,
      active: false, mode: 'chase', x: 0, z: 0, heading: 0, speed: 0,
      path: [], wi: 0, repathAt: 0, goalNode: -1, stuck: 0, stuckTotal: 0, reverseUntil: 0, reverseSteer: 1, lastRam: 0,
      officer: null, officerState: 'none', ox: 0, oz: 0, los: false, dist: 999,
    };
  }

  private inView(x: number, z: number) {
    this._sphere.center.set(x, 1, z);
    return this._frustum.intersectsSphere(this._sphere);
  }

  /** Build the first police car up front (livery bake, meshes) so the first chase does not hitch. */
  prewarm() {
    if (this.cops.length) return;
    const c = this.makeCop();
    if (c) this.cops.push(c);
  }

  private spawnCop(now: number): boolean {
    const g = this.graph;
    if (!g) return false;
    let cop = this.cops.find((c) => !c.active) ?? null;
    if (!cop) {
      if (this.cops.length >= MAX_COPS) return false;
      cop = this.makeCop();
      if (!cop) return false;
      this.cops.push(cop);
    }
    const pl = this.host.player();
    const ref = this.seen ? pl : this.lastKnown;
    const target = g.nearest(ref.x, ref.z);
    const comp = g.comp[target];
    const cam = this.host.camera;
    this._pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._pv);
    let best = -1;
    let bestScore = -Infinity;
    for (let tries = 0; tries < 400; tries++) {
      const i = Math.floor(Math.random() * g.xs.length);
      if (g.comp[i] !== comp) continue;
      const d = Math.hypot(g.xs[i] - pl.x, g.zs[i] - pl.z);
      if (d < 55 || d > 140) continue;
      if (this.cops.some((c) => c.active && Math.hypot(c.x - g.xs[i], c.z - g.zs[i]) < 20)) continue;
      let score = -Math.abs(d - 85);
      if (this.inView(g.xs[i], g.zs[i])) score -= 60;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best < 0) return false;
    const path = g.path(best, target);
    const nx = path.length > 1 ? path[1] : best;
    cop.x = g.xs[best];
    cop.z = g.zs[best];
    cop.heading = Math.atan2(g.xs[nx] - cop.x, g.zs[nx] - cop.z);
    cop.speed = 8;
    cop.path = path;
    cop.wi = 1;
    cop.goalNode = target;
    cop.repathAt = now + 800;
    cop.mode = 'chase';
    cop.stuck = cop.stuckTotal = 0;
    cop.active = true;
    cop.group.visible = true;
    cop.group.position.set(cop.x, 0.04, cop.z);
    cop.group.rotation.y = cop.heading;
    return true;
  }

  private despawn(c: Cop) {
    c.active = false;
    c.group.visible = false;
    if (c.officer) {
      c.officer.busy = false;
      c.officer.model.visible = false;
      c.officer = null;
    }
    c.officerState = 'none';
  }

  private hasLos(ax: number, az: number, bx: number, bz: number) {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.min(40, Math.ceil(d / 5));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (this.host.blocked(ax + (bx - ax) * t, az + (bz - az) * t, 0)) return false;
    }
    return true;
  }

  private obstacleAt(x: number, z: number, self: Cop, includePlayer: boolean) {
    if (this.host.blocked(x, z, 0.7)) return true;
    // Sirens on and stuck behind a queue: traffic makes room (the cop threads past).
    if (!(performance.now() < (self.passUntil ?? 0))) for (const g of this.host.civilianCars()) {
      const dx = g.position.x - x, dz = g.position.z - z;
      if (dx * dx + dz * dz < 2.6 * 2.6) return true;
    }
    for (const c of this.cops) {
      if (c === self || !c.active) continue;
      const dx = c.x - x, dz = c.z - z;
      if (dx * dx + dz * dz < 2.8 * 2.8) return true;
    }
    // nobody drives over someone lying in the road
    for (const p of this.knocked) {
      if (!this.isDown(p)) continue;
      const dx = p.obj.position.x - x, dz = p.obj.position.z - z;
      if (dx * dx + dz * dz < 2.2 * 2.2) return true;
    }
    if (includePlayer) {
      const pc = this.host.playerCar();
      if (pc) {
        const dx = pc.position.x - x, dz = pc.position.z - z;
        if (dx * dx + dz * dz < 2.8 * 2.8) return true;
      }
    }
    return false;
  }

  private getOfficer(): Officer | null {
    let o = this.officers.find((x) => !x.busy) ?? null;
    if (!o) {
      if (this.officers.length >= MAX_COPS) return null;
      // Officers come in pairs of a man and a woman per two cars; variants spread faces, ethnicity and kit.
      const n = this.officers.length;
      const female = n % 2 === 1;
      const variant = 3 + n * 7;
      const h = this.host.makeHuman(female, variant);
      if (!h) return null;
      // SPF frontline kit over the uniform (policeOfficer.ts); the uniform colours come from the police look.
      const rb = Boolean(h.rocketbox);
      kitOfficer(h.model, kitOptions(female, variant, !rb && h.look?.hairStyle === 'tudung', !rb || female));
      if (!rb && h.look) h.model.scale.set(h.look.build, h.look.height, h.look.build);
      h.model.traverse((x: any) => {
        if (x.isMesh) x.castShadow = true;
      });
      h.model.visible = false;
      this.host.scene.add(h.model);
      o = {
        model: h.model,
        mixer: h.mixer,
        run: h.mixer.clipAction(h.clips.jog),
        idle: h.mixer.clipAction(h.clips.idle),
        busy: false,
        shoutAt: 0,
        shoutN: 0,
      };
      o.run.play();
      o.idle.play();
      this.officers.push(o);
    }
    o.busy = true;
    return o;
  }

  private bust() {
    if (this.state === 'busted') return;
    this.state = 'busted';
    this.bustedAt = performance.now();
    this.bustHandled = false;
    for (const c of this.cops) if (c.active) c.mode = 'stop';
    this.host.shake(0.15, 300);
    gameEvents.emit({ type: 'banner', text: 'BUSTED', sub: '警察: 站住！ zhànzhù! · Stop right there!', tone: 'fail' });
    gameEvents.emit({ type: 'taunt', speaker: '警察 Police', text: '站住！你知道你做了什么吗？', english: 'Stop! Do you know what you did?' });
  }

  /** A safe pavement spot near (x, z): off the carriageway and not inside anything. */
  private pavementNear(x: number, z: number) {
    const g = this.graph;
    for (let r = 3; r <= 30; r += 1.5) {
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const px = x + Math.cos(ang) * r, pz = z + Math.sin(ang) * r;
        if (this.host.blocked(px, pz, 0.5)) continue;
        if (g && g.roadClearance(px, pz) < 0.6) continue;
        return { x: px, z: pz };
      }
    }
    return { x, z };
  }

  private updatePolice(dt: number, now: number) {
    const pl = this.host.player();
    const paused = this.host.inputPaused();
    const cam = this.host.camera;
    this._pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._pv);

    // How many cars the stars call for; spawn them one at a time.
    const want = this.state === 'free' && this.stars > 0 ? Math.min(MAX_COPS, this.stars) : 0;
    const chasing = this.cops.filter((c) => c.active && c.mode === 'chase');
    if (chasing.length > want) {
      chasing.sort((a, b) => b.dist - a.dist);
      for (let i = 0; i < chasing.length - want; i++) chasing[i].mode = 'leave';
    } else if (chasing.length < want && now > this.nextSpawn && !paused) {
      this.nextSpawn = now + 2600;
      this.spawnCop(now);
    }

    // Line of sight and escape (4 Hz).
    if (now > this.losAt) {
      this.losAt = now + 250;
      let seen = false;
      for (const c of this.cops) {
        if (!c.active) continue;
        c.dist = Math.hypot(c.x - pl.x, c.z - pl.z);
        c.los = c.dist < 180 && this.hasLos(c.x, c.z, pl.x, pl.z);
        if (c.mode === 'chase' && (c.dist < 120 || c.los)) seen = true;
        if (c.officer && c.officerState === 'out' && Math.hypot(c.ox - pl.x, c.oz - pl.z) < 60) seen = true;
      }
      this.seen = seen;
      if (seen) {
        this.lastKnown.x = pl.x;
        this.lastKnown.z = pl.z;
      }
    }
    if (this.stars > 0 && this.state === 'free' && !paused) {
      if (this.seen) this.unseenT = 0;
      else this.unseenT += dt;
      if (this.unseenT > 15) {
        this.unseenT = 9; // the next star drops 6 s later
        const s = Math.max(0, progression.stars - 1);
        progression.stars = s;
        gameEvents.emit({ type: 'wanted', stars: s });
        if (s === 0) {
          gameEvents.emit({ type: 'banner', text: 'LOST THEM', sub: '甩掉警察了！ shuǎidiào jǐngchá le · You lost the police', tone: 'success' });
          progression.addXp(10);
        }
      }
    }

    // Busted: a police car boxes you in while you are (nearly) stopped, or an officer reaches you on foot.
    if (this.state === 'free' && this.stars > 0 && !paused) {
      let close = false;
      for (const c of this.cops) {
        if (!c.active || c.mode !== 'chase') continue;
        // Never while moving: only a fully stopped, boxed-in car (or someone standing still on foot).
        if (Math.hypot(c.x - pl.x, c.z - pl.z) < (pl.driving ? 5.2 : 4.5) && Math.abs(pl.speed) < (pl.driving ? 0.3 : 0.5)) close = true;
        if (c.officer && c.officerState === 'out' && Math.hypot(c.ox - pl.x, c.oz - pl.z) < 1.5) close = true;
      }
      if (close) this.bustT += dt;
      else this.bustT = Math.max(0, this.bustT - dt * 0.5);
      if (this.bustT > (pl.driving ? 2.5 : 2)) this.bust();
    }
    if (this.state === 'busted' && !this.bustHandled && pl.driving && Math.abs(pl.speed) > 0.5) {
      // Drove off before the officer reached the window: the chase is back on, no quiz.
      this.state = 'free';
      this.bustT = 0;
      for (const c of this.cops) if (c.active && c.mode === 'stop') c.mode = 'chase';
    }
    if (this.state === 'busted' && !this.bustHandled && now - this.bustedAt > 1300) {
      this.bustHandled = true;
      this.bustQuizSeen = false;
      if (!this.host.onBusted()) setTimeout(() => this.resolveBusted(true), 1500);
    }
    if (this.state === 'busted' && this.bustHandled) {
      // The quiz closed without an answer (walked away): that counts as failing it.
      // The quiz may first show a "learn this first" lesson (no input pause): that is still the officer
      // waiting for an answer, and so is the short hand-over from the lesson to the quiz.
      if (paused || learnBus.current()) {
        this.bustQuizSeen = true;
        this.bustPendingAt = now;
      } else if (this.bustQuizSeen) {
        if (now - this.bustPendingAt > 700) this.resolveBusted(false);
      } else if (now - this.bustedAt > 6000) this.resolveBusted(true);
    }

    // Drive.
    let nearest = Infinity;
    const g = this.graph;
    for (const c of this.cops) {
      if (!c.active) continue;
      const dP = Math.hypot(c.x - pl.x, c.z - pl.z);
      c.dist = dP;
      if (c.mode !== 'leave') nearest = Math.min(nearest, dP);
      if (c.mode === 'leave' && (dP > 140 || (dP > 55 && !this.inView(c.x, c.z)))) {
        this.despawn(c);
        continue;
      }
      if (!paused) this.driveCop(c, dt, now, pl, g);
      // Flashing light bar: red, dark, blue, dark (about 9 flashes a second).
      const ph = Math.floor(now / 110 + c.x * 0.1) & 3;
      const r = ph === 0;
      const b = ph === 2;
      c.red.color.setRGB(r ? 6 : 0.35, r ? 0.35 : 0.02, r ? 0.3 : 0.02);
      c.blue.color.setRGB(b ? 0.3 : 0.02, b ? 0.6 : 0.04, b ? 6 : 0.35);
      c.glowR.visible = r;
      c.glowB.visible = b;
      this.updateOfficer(c, dt, now, pl);
    }
    this.updateSiren(nearest);
  }

  private driveCop(c: Cop, dt: number, now: number, pl: { x: number; z: number; driving: boolean; speed: number; heading: number }, g: RoadGraph | null) {
    if (c.mode === 'stop' || c.officerState !== 'none') {
      c.speed *= Math.pow(0.02, dt);
      if (Math.abs(c.speed) < 0.05) c.speed = 0;
    } else {
      // Goal: the player when seen, else where they were last seen; leaving cars head away.
      let gx = this.seen ? pl.x : this.lastKnown.x;
      let gz = this.seen ? pl.z : this.lastKnown.z;
      if (c.mode === 'leave') {
        gx = c.x + (c.x - pl.x) * 3;
        gz = c.z + (c.z - pl.z) * 3;
      }
      if (g && now > c.repathAt) {
        c.repathAt = now + 700 + Math.random() * 300;
        let goal = g.nearest(gx, gz);
        if (c.mode === 'chase' && !this.seen && Math.hypot(c.x - this.lastKnown.x, c.z - this.lastKnown.z) < 15) {
          // Reached the last known spot: search nearby streets.
          for (let i = 0; i < 30; i++) {
            const j = Math.floor(Math.random() * g.xs.length);
            if (Math.hypot(g.xs[j] - this.lastKnown.x, g.zs[j] - this.lastKnown.z) < 60) {
              goal = j;
              break;
            }
          }
        }
        if (goal !== c.goalNode || c.wi >= c.path.length) {
          const start = g.nearest(c.x, c.z);
          // Goal on a disconnected piece of road: aim for the closest reachable point instead.
          if (g.comp[goal] !== g.comp[start]) goal = g.nearest(g.xs[goal], g.zs[goal], g.comp[start]);
          const path = g.path(start, goal);
          if (path.length) {
            c.path = path;
            c.goalNode = goal;
            c.wi = 0;
          }
        }
      }
      let tx = gx, tz = gz;
      const direct = c.mode === 'chase' && this.seen && c.dist < 40 && c.los;
      if (!direct && c.path.length && g) {
        while (c.wi < c.path.length - 1 && Math.hypot(g.xs[c.path[c.wi]] - c.x, g.zs[c.path[c.wi]] - c.z) < 7) c.wi++;
        const n = c.path[Math.min(c.wi, c.path.length - 1)];
        tx = g.xs[n];
        tz = g.zs[n];
        if (c.wi >= c.path.length - 1 && Math.hypot(tx - c.x, tz - c.z) < 7) {
          tx = gx;
          tz = gz;
        }
      } else if (direct) {
        // Lead the target a little.
        tx = pl.x + Math.sin(pl.heading) * pl.speed * 0.4;
        tz = pl.z + Math.cos(pl.heading) * pl.speed * 0.4;
      }
      const want = Math.atan2(tx - c.x, tz - c.z);
      let diff = wrap(want - c.heading);

      // Whisker avoidance (buildings, cars, other police).
      const look = 3 + Math.abs(c.speed) * 0.35;
      const chaseNear = c.mode === 'chase' && c.dist < 12;
      const probe = (a: number) => this.obstacleAt(c.x + Math.sin(c.heading + a) * look, c.z + Math.cos(c.heading + a) * look, c, !chaseNear);
      const fwdBlocked = probe(0);
      let slow = 1;
      if (fwdBlocked) {
        const l = probe(0.55), r = probe(-0.55);
        if (!l && r) diff = Math.max(diff, 0.6);
        else if (!r && l) diff = Math.min(diff, -0.6);
        else if (!l && !r) diff += diff >= 0 ? 0.5 : -0.5;
        slow = l && r ? 0.25 : 0.6;
      }

      const reversing = now < c.reverseUntil;
      // Pursuit pace matches the player's cars (sedans top out near 40 m/s); a cop that has fallen far
      // behind but still has eyes on you pushes harder so the chase never just evaporates.
      // Only as fast as the chase needs: against a slow or parked player they keep the old, careful
      // approach pace (faster cops wedge themselves on tight corners).
      const pursuit = Math.min(22 + this.stars * 2.2 + (this.seen && c.dist > 45 ? 6 : 0), Math.abs(pl.speed) + 8);
      const maxSp = c.mode === 'leave' ? 13 : Math.max(17 + this.stars * 1.2, pursuit);
      let target = reversing ? -4.5 : maxSp * (1 - Math.min(0.75, Math.abs(diff) / 1.3)) * slow;
      if (c.mode === 'chase' && !reversing) {
        // Brake to box the player in rather than ploughing into them.
        const stopAt = pl.driving ? 4.6 : 6.5;
        if (c.dist < stopAt + 8) target = Math.min(target, Math.max(0, (c.dist - stopAt) * 1.8));
      }
      const acc = target > c.speed ? (Math.abs(pl.speed) > 12 ? 10.5 : 9) : 18;
      c.speed += Math.max(-acc * dt, Math.min(acc * dt, target - c.speed));
      const turnRate = 0.7 + 1.7 * Math.min(1, Math.abs(c.speed) / 6);
      const steer = reversing ? c.reverseSteer : Math.max(-1, Math.min(1, diff * 2));
      c.heading = wrap(c.heading + steer * turnRate * dt * (c.speed >= 0 ? 1 : -1) * (reversing ? 1 : Math.min(1, Math.abs(diff) * 3 + 0.2)));
    }

    const nx = c.x + Math.sin(c.heading) * c.speed * dt;
    const nz = c.z + Math.cos(c.heading) * c.speed * dt;
    const blocked = Math.abs(c.speed) > 0.05 && this.obstacleAt(nx + Math.sin(c.heading) * 1.6 * Math.sign(c.speed), nz + Math.cos(c.heading) * 1.6 * Math.sign(c.speed), c, true);
    if (!blocked) {
      c.x = nx;
      c.z = nz;
      c.stuck = Math.max(0, c.stuck - dt);
    } else {
      c.speed *= 0.3;
      if (c.mode === 'chase' && c.dist > 12 && !this.host.blocked(nx + Math.sin(c.heading) * 1.6, nz + Math.cos(c.heading) * 1.6, 0.7)) {
        c.carBlockT = (c.carBlockT ?? 0) + dt;
        if (c.carBlockT > 1.2) { c.passUntil = now + 2500; c.carBlockT = 0; }
      }
      if (c.mode !== 'stop' && c.officerState === 'none' && !(c.mode === 'chase' && c.dist < 7)) {
        c.stuck += dt;
        c.stuckTotal += dt;
      }
    }
    if (c.stuck > 1.0 && now > c.reverseUntil) {
      c.reverseUntil = now + 1100;
      c.reverseSteer = Math.random() < 0.5 ? -1 : 1;
      c.stuck = 0;
    }
    // Hopelessly wedged and off-screen: quietly re-enter from elsewhere.
    if (c.stuckTotal > 8 && !this.inView(c.x, c.z)) {
      this.despawn(c);
      this.nextSpawn = 0;
      return;
    }
    if (c.kvx || c.kvz || c.kw) {
      // Rammed: slide and spin with the hit, scrubbing it off.
      const kx = c.x + (c.kvx ?? 0) * dt, kz = c.z + (c.kvz ?? 0) * dt;
      if (!this.host.blocked(kx, kz, 0.7)) { c.x = kx; c.z = kz; }
      c.heading = wrap(c.heading + (c.kw ?? 0) * dt);
      const sp = Math.hypot(c.kvx ?? 0, c.kvz ?? 0);
      const k = sp > 0 ? Math.max(0, sp - 8 * dt) / sp : 0;
      c.kvx = (c.kvx ?? 0) * k;
      c.kvz = (c.kvz ?? 0) * k;
      c.kw = (c.kw ?? 0) * Math.exp(-dt * 2.6);
      if (sp < 0.05 && Math.abs(c.kw) < 0.02) c.kvx = c.kvz = c.kw = 0;
    }
    c.group.position.set(c.x, 0.04, c.z);
    c.group.rotation.y = c.heading;
    for (const w of c.wheels) w.rotation.x -= c.speed * dt * 2.3;

    // On foot nearby: the officer gets out and runs at you.
    if (c.mode === 'chase' && !pl.driving && (c.dist < 28 || (c.dist < 60 && (c.stuck > 0.4 || Math.abs(c.speed) < 1))) && c.officerState === 'none' && Math.abs(c.speed) < 3 && this.state === 'free') {
      const o = this.getOfficer();
      if (o) {
        c.officer = o;
        c.officerState = 'out';
        const h = c.heading;
        c.ox = c.x - Math.cos(h) * 1.6;
        c.oz = c.z + Math.sin(h) * 1.6;
        o.model.position.set(c.ox, 0.06, c.oz);
        o.model.visible = true;
        gameEvents.emit({ type: 'taunt', speaker: '警察 Police', text: '警察！停下！', english: 'jǐngchá! tíng xià! · Police! Stop!' });
        this.say(o.model, '警察！停下！', 2200, null);
        o.shoutAt = performance.now() + 2600;
        o.shoutN = 1;
      }
    }
  }

  private updateOfficer(c: Cop, dt: number, now: number, pl: { x: number; z: number; driving: boolean; speed: number }) {
    const o = c.officer;
    if (!o) return;
    const paused = this.host.inputPaused();
    if (c.officerState === 'out' && (pl.driving || c.mode !== 'chase')) c.officerState = 'back';
    let tx = pl.x, tz = pl.z;
    if (c.officerState === 'back') {
      tx = c.x;
      tz = c.z;
    }
    const dx = tx - c.ox, dz = tz - c.oz;
    const d = Math.hypot(dx, dz);
    const stopAt = c.officerState === 'out' ? 1.1 : 0.8;
    let running = false;
    if (!paused && this.state === 'free' && d > stopAt) {
      const sp = c.officerState === 'out' ? 6.4 : 7;
      const step = Math.min(d - stopAt, sp * dt);
      const nx = c.ox + (dx / d) * step, nz = c.oz + (dz / d) * step;
      if (!this.host.blocked(nx, nz, 0.3)) {
        c.ox = nx;
        c.oz = nz;
      } else if (!this.host.blocked(nx, c.oz, 0.3)) c.ox = nx;
      else if (!this.host.blocked(c.ox, nz, 0.3)) c.oz = nz;
      running = true;
    }
    o.run.setEffectiveWeight(running ? 1 : 0);
    o.idle.setEffectiveWeight(running ? 0 : 1);
    o.model.position.set(c.ox, 0.06, c.oz);
    if (d > 0.05) o.model.rotation.y = Math.atan2(dx, dz);
    o.mixer.update(dt);
    // Commands while on foot after you: Mandarin and English, "don't move" once they are on you.
    if (c.officerState === 'out' && !paused && this.state === 'free' && now > o.shoutAt) {
      const set = d < 4 ? OFFICER_SHOUTS.close : OFFICER_SHOUTS.chase;
      const line = set[o.shoutN % set.length];
      o.shoutN++;
      o.shoutAt = now + 2600 + Math.random() * 1400;
      this.say(o.model, line.cn, 1800, null);
      if (o.shoutN % 2 === 0) gameEvents.emit({ type: 'taunt', speaker: '警察 Police', text: line.cn, english: line.en });
    }
    if (c.officerState === 'back' && d < 1.0) {
      o.busy = false;
      o.model.visible = false;
      c.officer = null;
      c.officerState = 'none';
    }
  }
}

