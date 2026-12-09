// GTA-style breakable street props. Every lamp post, sign post, small signal pole, beacon, mirror,
// bollard, bin, hydrant, railing panel, food-street table set and sapling is registered here with its
// collision footprint and its drawn parts (InstancedMesh instances, or a vertex range of a merged mesh,
// or a survey tree). The car's collision query asks this layer first: below the prop's speed it is a
// wall; above, the prop is knocked over. A knocked prop's instance is hidden (zero matrix / collapsed
// vertices), and a pooled stand-in that shares its geometry and material falls, tumbles and settles.
// After RESET_AFTER_S, once out of sight, it quietly stands back up.
import * as THREE from 'three';
import type { ColliderEntry, SingaporeCityResult } from '../singaporeWorld';
import { ltaRailPanels } from '../ltaFurniture';
import { foodStreetSets } from '../foodStreet';
import type { SurveyTreeResult } from '../surveyTrees';
import { BASE_SHADOWS, INSTANCED_KINDS, POLE_ATTACHMENTS, PROP_KINDS, RESET_AFTER_S, type PropKind } from './propCatalog';
import { Debris } from './debris';
import { SoftZones } from './softZones';

const G = 9.81;
const GRID = 4;
const MAX_BODIES = 28;
const gkey = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);

interface InstPart {
  name: string;
  x: number;
  y: number;
  z: number;
  /** hidden with the prop but not part of the falling body (contact shadow) */
  hideOnly: boolean;
  mesh: THREE.InstancedMesh | null;
  idx: number;
  saved: Float32Array;
}

interface RangePart {
  mesh: THREE.Mesh;
  v0: number;
  v1: number;
  saved: Float32Array | null;
}

interface Body {
  group: THREE.Group;
  /** pooled one-instance stand-ins in use: [source geometry, mesh] */
  insts: [THREE.BufferGeometry, THREE.InstancedMesh][];
  /** stand-ins with their own geometry (vertex ranges): disposed on release */
  owned: THREE.Mesh[];
  mode: 'pole' | 'tumble';
  // pole: hinge on the ground
  axis: THREE.Vector3;
  theta: number;
  omega: number;
  thetaMax: number;
  bounced: boolean;
  len: number;
  // shared: velocity of the base (pole) or the centre (tumble)
  vel: THREE.Vector3;
  // tumble
  angVel: THREE.Vector3;
  hx: number;
  hy: number;
  hz: number;
  restT: number;
  settled: boolean;
  /** a flat body (table set, railing panel) comes to rest on its broad face: this axis vertical; -1 = whichever is nearest */
  flatAxis: number;
}

interface Prop {
  id: number;
  kind: PropKind;
  x: number;
  z: number;
  /** base height (instance origin y) */
  y: number;
  yaw: number;
  /** contact segment for railing panels (ax, az, bx, bz) */
  seg: [number, number, number, number] | null;
  inst: InstPart[];
  range: RangePart | null;
  tree: number;
  colliders: ColliderEntry[];
  down: boolean;
  pending: boolean;
  downAt: number;
  body: Body | null;
  /** half height for pole length / tumble extents */
  height: number;
}

export interface PropHost {
  scene: THREE.Scene;
  city: SingaporeCityResult;
  camera: () => THREE.Camera;
  renderer: THREE.WebGLRenderer;
  floorY: (x: number, z: number) => number;
  survey: () => SurveyTreeResult | null;
  /** camera kick */
  trauma: (a: number) => void;
  /** a thump for the hit (strength m/s) */
  sound: (strength: number, kind: string) => void;
  /** wanted heat for damaged public property */
  vandalism: (points: number) => void;
}

/** Minimal view of the player's car model this layer needs. */
export interface PropCar {
  s: { x: number; z: number; h: number; vx: number; vz: number };
  scaleVelocity(k: number): void;
  readonly speed: number;
  spec: { halfLen: number; halfWid: number };
}

export class PropSystem {
  readonly props: Prop[] = [];
  readonly debris: Debris;
  readonly soft = new SoftZones();
  private grid = new Map<number, Prop[]>();
  private pending: Prop[] = [];
  private downList: Prop[] = [];
  private bodies: Body[] = [];
  private freeInst = new Map<THREE.BufferGeometry, THREE.InstancedMesh[]>();
  private byName = new Map<string, { meshes: THREE.InstancedMesh[]; grid: Map<number, [number, number][]> }>();
  private ready = false;
  /** speed of the player's car this frame (m/s), set before the drive step */
  carSpeed = 0;
  private carVX = 0;
  private carVZ = 0;
  private prevX = 0;
  private prevZ = 0;
  private prevH = 0;
  private lastTrauma = 0;
  private frustum = new THREE.Frustum();
  private pv = new THREE.Matrix4();
  private m4 = new THREE.Matrix4();
  private m4b = new THREE.Matrix4();
  private v3 = new THREE.Vector3();
  private v3b = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private q2 = new THREE.Quaternion();
  private sphere = new THREE.Sphere();
  stats: Record<string, number> = {};

  constructor(private host: PropHost) {
    this.debris = new Debris(host.scene);
  }

  // ------------------------------------------------------------------ registry

  /** Build the registry. Call once the city is built (before static batching, which merges loose meshes). */
  init() {
    if (this.ready) return;
    this.ready = true;
    const t0 = performance.now();
    const city = this.host.city;
    this.host.scene.updateMatrixWorld();
    // instances of every mesh we care about, by name
    const names = new Set<string>(['ltaPoles', 'ltaSignalHeads', ...POLE_ATTACHMENTS, ...BASE_SHADOWS]);
    for (const k of INSTANCED_KINDS) for (const n of [...k.bodies, ...(k.companions ?? [])]) names.add(n);
    for (const n of names) this.index(n);

    const claim = (x: number, z: number, srcs: string[], r = 0.12, max = 0.7) => {
      const out = city.collidersNear(x, z, r, max).filter((c) => !c.car && c.src && srcs.includes(c.src));
      for (const c of out) c.car = 'prop';
      return out;
    };

    // ---- instanced kinds (lamps, bollards, bins, hydrants, mirrors, beacons)
    for (const def of INSTANCED_KINDS) {
      const kind = PROP_KINDS[def.kind];
      for (const bodyName of def.bodies) {
        const ent = this.byName.get(bodyName);
        if (!ent) continue;
        ent.meshes.forEach((mesh) => {
          const arr = mesh.instanceMatrix.array as Float32Array;
          for (let i = 0; i < mesh.count; i++) {
            const o = i * 16;
            if (arr[o] === 0 && arr[o + 5] === 0) continue; // already hidden
            const x = arr[o + 12], y = arr[o + 13], z = arr[o + 14];
            const p = this.addProp(kind, x, y, z, Math.atan2(arr[o + 8], arr[o + 10]));
            p.inst.push(this.part(bodyName, x, y, z, false));
            for (const cn of def.companions ?? []) {
              const c = this.nearest(cn, x, z, 0.06);
              if (c) p.inst.push(this.part(cn, c[0], c[1], c[2], false));
            }
            if (kind.mode === 'pole') this.attach(p, kind.id === 'lamp' ? 0.55 : 0.4);
            for (const sn of BASE_SHADOWS) {
              const c = this.nearest(sn, x, z, 0.08);
              if (c) p.inst.push(this.part(sn, c[0], c[1], c[2], true));
            }
            p.height = kind.mode === 'pole' ? this.poleHeight(mesh, i, kind) : kind.hy;
            p.colliders = claim(x, z, def.colliderSrc, 0.12, 0.7);
            this.insert(p);
          }
        });
      }
    }

    // ---- sign posts and pedestrian-only signal poles (straight posts in 'ltaPoles')
    const poles = this.byName.get('ltaPoles');
    if (poles) {
      // overhead mast arms (not upright) mark gantries / vehicle signal masts: those stay solid
      const armAt: [number, number][] = [];
      poles.meshes.forEach((mesh) => {
        const a = mesh.instanceMatrix.array as Float32Array;
        for (let i = 0; i < mesh.count; i++) {
          const o = i * 16;
          const ly = Math.hypot(a[o + 4], a[o + 5], a[o + 6]);
          if (ly > 0 && a[o + 5] / ly < 0.95) armAt.push([a[o + 12], a[o + 14]]);
        }
      });
      poles.meshes.forEach((mesh) => {
        const a = mesh.instanceMatrix.array as Float32Array;
        for (let i = 0; i < mesh.count; i++) {
          const o = i * 16;
          const ly = Math.hypot(a[o + 4], a[o + 5], a[o + 6]);
          if (!ly || a[o + 5] / ly < 0.95) continue;
          const x = a[o + 12], y = a[o + 13], z = a[o + 14];
          const cs = city.collidersNear(x, z, 0.1, 0.4).filter((c) => !c.car && (c.src === 'lta:sign' || c.src === 'lta:signal'));
          if (!cs.length) continue;
          const signal = cs.some((c) => c.src === 'lta:signal');
          if (signal) {
            // vehicle heads or a mast arm: a real traffic signal post stays solid (GTA keeps the big ones)
            if (this.nearest('ltaSignalHeads', x, z, 1.0)) continue;
            if (armAt.some(([ax, az]) => Math.hypot(ax - x, az - z) < 1.5)) continue;
            if (!this.nearest('ltaPedHeads', x, z, 0.8)) continue;
          }
          const kind = PROP_KINDS[signal ? 'pedSignal' : 'sign'];
          const p = this.addProp(kind, x, y, z, 0);
          p.inst.push(this.part('ltaPoles', x, y, z, false));
          this.attach(p, signal ? 0.7 : 0.45);
          p.height = Math.max(1.5, ly);
          for (const c of cs) c.car = 'prop';
          p.colliders = cs;
          this.insert(p);
        }
      });
    }

    // ---- railing panels (merged 'lta_rail' meshes, one vertex range each)
    {
      const ringEntry = new Map<[number, number][], ColliderEntry>();
      for (const r of city.colliderRings()) ringEntry.set(r.p, r);
      for (const r of ltaRailPanels) {
        const kind = PROP_KINDS.rail;
        const mx = (r.ax + r.bx) / 2, mz = (r.az + r.bz) / 2;
        const p = this.addProp(kind, mx, 0.12, mz, Math.atan2(r.bx - r.ax, r.bz - r.az));
        p.seg = [r.ax, r.az, r.bx, r.bz];
        p.range = { mesh: r.mesh, v0: r.v0, v1: r.v1, saved: null };
        p.height = 1;
        const e = ringEntry.get(r.ring);
        if (e) { e.car = 'prop'; p.colliders = [e]; }
        this.insert(p);
      }
    }

    // ---- food street table sets
    for (const s of foodStreetSets) {
      const p = this.addProp(PROP_KINDS.tableSet, s.x, s.y, s.z, s.yaw);
      p.range = { mesh: s.mesh, v0: s.v0, v1: s.v1, saved: null };
      p.height = 0.8;
      p.colliders = claim(s.x, s.z, ['foodStreet'], 0.1, 2.0);
      this.insert(p);
    }

    // ---- saplings and slim young street trees (NParks survey)
    const sv = this.host.survey();
    if (sv) for (const t of sv.props) {
      if (!t.breakable) continue;
      const p = this.addProp(PROP_KINDS.sapling, t.x, 0.12, t.z, 0);
      p.tree = t.k;
      p.height = t.H;
      this.insert(p);
    }

    // ---- drive-through greenery
    this.soft.init(this.host.scene, city.colliderRings());

    for (const p of this.props) this.stats[p.kind.id] = (this.stats[p.kind.id] || 0) + 1;
    this.stats.softCells = this.soft.cells;
    this.stats.softMats = this.soft.patched;
    this.stats.ms = Math.round(performance.now() - t0);
    (window as unknown as { __zbProps: unknown }).__zbProps = this;
  }

  private addProp(kind: PropKind, x: number, y: number, z: number, yaw: number): Prop {
    const p: Prop = { id: this.props.length, kind, x, z, y, yaw, seg: null, inst: [], range: null, tree: -1, colliders: [], down: false, pending: false, downAt: 0, body: null, height: kind.hy };
    this.props.push(p);
    return p;
  }

  private part(name: string, x: number, y: number, z: number, hideOnly: boolean): InstPart {
    return { name, x, y, z, hideOnly, mesh: null, idx: -1, saved: new Float32Array(16) };
  }

  /** Sign plates, ped heads, lenses and globes standing within r of the post. */
  private attach(p: Prop, r: number) {
    for (const n of POLE_ATTACHMENTS) {
      const ent = this.byName.get(n);
      if (!ent) continue;
      const cx = Math.floor(p.x / 2), cz = Math.floor(p.z / 2);
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const l = ent.grid.get(gkey(cx + i, cz + j));
          if (l) for (const [mi, ii] of l) {
            const a = ent.meshes[mi].instanceMatrix.array as Float32Array;
            const o = ii * 16;
            const x = a[o + 12], y = a[o + 13], z = a[o + 14];
            if (Math.hypot(x - p.x, z - p.z) > r || y < p.y + 0.6) continue;
            if (p.inst.some((q) => q.name === n && Math.abs(q.x - x) < 1e-4 && Math.abs(q.y - y) < 1e-4 && Math.abs(q.z - z) < 1e-4)) continue;
            p.inst.push(this.part(n, x, y, z, false));
          }
        }
    }
  }

  private poleHeight(mesh: THREE.InstancedMesh, i: number, kind: PropKind) {
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const a = mesh.instanceMatrix.array as Float32Array;
    const sy = Math.hypot(a[i * 16 + 4], a[i * 16 + 5], a[i * 16 + 6]);
    const h = g.boundingBox!.max.y * sy;
    return h > 0.5 ? h : kind.hy;
  }

  private insert(p: Prop) {
    const r = p.kind.r + 0.1;
    let x0 = p.x - r, x1 = p.x + r, z0 = p.z - r, z1 = p.z + r;
    if (p.seg) {
      x0 = Math.min(p.seg[0], p.seg[2]) - r; x1 = Math.max(p.seg[0], p.seg[2]) + r;
      z0 = Math.min(p.seg[1], p.seg[3]) - r; z1 = Math.max(p.seg[1], p.seg[3]) + r;
    }
    for (let cx = Math.floor(x0 / GRID); cx <= Math.floor(x1 / GRID); cx++)
      for (let cz = Math.floor(z0 / GRID); cz <= Math.floor(z1 / GRID); cz++) {
        const k = gkey(cx, cz);
        let l = this.grid.get(k);
        if (!l) this.grid.set(k, (l = []));
        l.push(p);
      }
  }

  /** (Re)index the instances of every mesh called `name` in a 2 m grid. */
  private index(name: string) {
    const meshes: THREE.InstancedMesh[] = [];
    this.host.scene.traverse((o) => {
      if (o.name === name && (o as THREE.InstancedMesh).isInstancedMesh) meshes.push(o as THREE.InstancedMesh);
    });
    const grid = new Map<number, [number, number][]>();
    meshes.forEach((m, mi) => {
      const a = m.instanceMatrix.array as Float32Array;
      for (let i = 0; i < m.count; i++) {
        const k = gkey(Math.floor(a[i * 16 + 12] / 2), Math.floor(a[i * 16 + 14] / 2));
        let l = grid.get(k);
        if (!l) grid.set(k, (l = []));
        l.push([mi, i]);
      }
    });
    const ent = { meshes, grid };
    this.byName.set(name, ent);
    return ent;
  }

  /** Nearest instance of `name` within r (horizontal) of (x, z): its translation. */
  private nearest(name: string, x: number, z: number, r: number): [number, number, number] | null {
    const ent = this.byName.get(name);
    if (!ent) return null;
    let best: [number, number, number] | null = null, bd = r;
    const cx = Math.floor(x / 2), cz = Math.floor(z / 2);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const l = ent.grid.get(gkey(cx + i, cz + j));
        if (l) for (const [mi, ii] of l) {
          const a = ent.meshes[mi].instanceMatrix.array as Float32Array;
          const d = Math.hypot(a[ii * 16 + 12] - x, a[ii * 16 + 14] - z);
          if (d <= bd) { bd = d; best = [a[ii * 16 + 12], a[ii * 16 + 13], a[ii * 16 + 14]]; }
        }
      }
    return best;
  }

  /**
   * Find a part's instance as the scene stands now (the engine splits big instanced meshes into
   * per-cell chunks after the build, so the mesh and index are looked up when needed).
   */
  private resolve(pt: InstPart): boolean {
    if (pt.mesh && pt.mesh.parent) {
      const a = pt.mesh.instanceMatrix.array as Float32Array;
      const o = pt.idx * 16;
      if (pt.idx < pt.mesh.count && Math.abs(a[o + 12] - pt.x) < 1e-3 && Math.abs(a[o + 13] - pt.y) < 1e-3 && Math.abs(a[o + 14] - pt.z) < 1e-3) return true;
    }
    let ent = this.byName.get(pt.name);
    if (!ent || ent.meshes.some((m) => !m.parent)) ent = this.index(pt.name);
    const l = ent.grid.get(gkey(Math.floor(pt.x / 2), Math.floor(pt.z / 2)));
    if (l) for (const [mi, ii] of l) {
      const a = ent.meshes[mi].instanceMatrix.array as Float32Array;
      const o = ii * 16;
      if (Math.abs(a[o + 12] - pt.x) < 1e-3 && Math.abs(a[o + 13] - pt.y) < 1e-3 && Math.abs(a[o + 14] - pt.z) < 1e-3) {
        pt.mesh = ent.meshes[mi];
        pt.idx = ii;
        return true;
      }
    }
    pt.mesh = null;
    return false;
  }

  // ------------------------------------------------------------------ car contact

  /** Before the drive step: the car's pose and velocity. */
  setCar(car: PropCar) {
    const s = car.s;
    this.carVX = s.vx;
    this.carVZ = s.vz;
    this.carSpeed = Math.hypot(s.vx, s.vz);
    this.prevX = s.x;
    this.prevZ = s.z;
    this.prevH = s.h;
  }

  /** Distance² from (x, z) to prop p's contact shape (0 inside a table set's square). */
  private dist2(p: Prop, x: number, z: number) {
    if (p.seg) {
      const [ax, az, bx, bz] = p.seg;
      const dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const ex = ax + dx * t - x, ez = az + dz * t - z;
      return ex * ex + ez * ez;
    }
    if (p.kind.id === 'tableSet') {
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      const lx = Math.abs((x - p.x) * c - (z - p.z) * s) - 0.85, lz = Math.abs((x - p.x) * s + (z - p.z) * c) - 0.85;
      return Math.max(0, lx) ** 2 + Math.max(0, lz) ** 2;
    }
    return (x - p.x) ** 2 + (z - p.z) ** 2;
  }

  /**
   * The car's collision query for one body sample. A prop the car is too slow to break is a wall,
   * widened by half the spacing of the car's outline samples so a thin post can't slip between them.
   * Fast enough, props are never walls here: afterDrive() sweeps the body and knocks them over.
   */
  carSolidAt(x: number, z: number): boolean {
    if (!this.ready) return false;
    const l = this.grid.get(gkey(Math.floor(x / GRID), Math.floor(z / GRID)));
    if (!l) return false;
    for (const p of l) {
      if (p.down || this.carSpeed >= p.kind.minSpeed) continue;
      const r = p.kind.r + 0.25;
      if (this.dist2(p, x, z) < r * r) return true;
    }
    return false;
  }

  /** After the drive step: sweep the body from the last pose, knock over what it went through. */
  afterDrive(car: PropCar | null) {
    if (!car || !this.ready) return;
    const s = car.s, hl = car.spec.halfLen + 0.05, hw = car.spec.halfWid + 0.05;
    const steps = Math.max(1, Math.ceil(Math.hypot(s.x - this.prevX, s.z - this.prevZ) / 0.3));
    const hits = this.pending;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = this.prevX + (s.x - this.prevX) * t, z = this.prevZ + (s.z - this.prevZ) * t;
      let dh = s.h - this.prevH;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const h = this.prevH + dh * t;
      const c = Math.cos(h), sn = Math.sin(h);
      const ext = hl + 1.2;
      for (let cx = Math.floor((x - ext) / GRID); cx <= Math.floor((x + ext) / GRID); cx++)
        for (let cz = Math.floor((z - ext) / GRID); cz <= Math.floor((z + ext) / GRID); cz++) {
          const l = this.grid.get(gkey(cx, cz));
          if (l) for (const p of l) {
            if (p.down || p.pending || this.carSpeed < p.kind.minSpeed) continue;
            // nearest point of the body rectangle (local: x left, z forward) to the prop
            const probe = (px: number, pz: number) => {
              const dx = px - x, dz = pz - z;
              const lx = Math.max(-hw, Math.min(hw, dx * c - dz * sn));
              const lz = Math.max(-hl, Math.min(hl, dx * sn + dz * c));
              return [x + lx * c + lz * sn, z - lx * sn + lz * c];
            };
            let hit = false;
            if (p.seg) {
              // railing panel: a few points along it
              for (let k = 0; k <= 4 && !hit; k++) {
                const px = p.seg[0] + (p.seg[2] - p.seg[0]) * (k / 4), pz = p.seg[1] + (p.seg[3] - p.seg[1]) * (k / 4);
                const [qx, qz] = probe(px, pz);
                if ((qx - px) ** 2 + (qz - pz) ** 2 < p.kind.r * p.kind.r + 0.01) hit = true;
              }
            } else {
              const [qx, qz] = probe(p.x, p.z);
              const r = p.kind.r;
              hit = this.dist2(p, qx, qz) < r * r;
            }
            if (hit) { p.pending = true; hits.push(p); }
          }
        }
    }
    if (!hits.length) return;
    const now = performance.now();
    for (const p of hits) {
      p.pending = false;
      if (p.down) continue;
      this.knock(p, this.carVX, this.carVZ);
      car.scaleVelocity(p.kind.keep);
      if (now - this.lastTrauma > 140) {
        this.lastTrauma = now;
        this.host.trauma(p.kind.trauma);
      }
      this.host.sound(Math.min(8, 1.5 + this.carSpeed * 0.25 * (1 - p.kind.keep) * 6), p.kind.id);
      this.host.vandalism(p.kind.heat);
    }
    hits.length = 0;
  }

  /** Foliage the car is in this frame: drag and leaves. Returns the foliage fraction. */
  softFrame(car: PropCar | null, dt: number): number {
    if (!this.ready) return 0;
    if (!car) {
      this.soft.idle(dt);
      return 0;
    }
    const s = car.s;
    const frac = this.soft.carFrame(dt, s.x, s.z, s.h, car.spec.halfLen, car.spec.halfWid, car.speed);
    if (frac > 0 && car.speed > 0.5) {
      // a little drag (no hard stop), and leaves thrown up in proportion to speed
      car.scaleVelocity(Math.exp(-dt * 0.32 * frac));
      if (Math.random() < Math.min(1, car.speed * frac * dt * 3)) {
        const fx = Math.sin(s.h), fz = Math.cos(s.h);
        this.debris.leafBurst(s.x + fx * car.spec.halfLen, 0.8, s.z + fz * car.spec.halfLen, s.vx, s.vz, 2 + Math.floor(car.speed * 0.25));
      }
    }
    return frac;
  }

  // ------------------------------------------------------------------ knock over

  /** Knock prop p over, flung along (vx, vz). Also a test hook (window.__zbProps.knock). */
  knock(p: Prop, vx: number, vz: number) {
    if (p.down) return;
    if (this.bodies.length >= MAX_BODIES) {
      // oldest stand-in goes: its prop is reset (it is the one longest on the ground)
      let oldest: Prop | null = null;
      for (const q of this.downList) if (q.body && (!oldest || q.downAt < oldest.downAt)) oldest = q;
      if (oldest) this.restore(oldest);
    }
    p.down = true;
    p.downAt = performance.now();
    for (const c of p.colliders) c.off = true;
    if (p.tree >= 0) this.host.survey()?.setDown(p.tree, true);
    this.downList.push(p);

    const speed = Math.max(3, Math.hypot(vx, vz));
    const dx = vx / speed, dz = vz / speed;
    const floor = this.host.floorY(p.x, p.z);
    const b = this.acquireBody(p);
    const k = p.kind;
    b.mode = k.mode;
    if (k.mode === 'pole') {
      // snap at the base and topple away from the car, a little to one side
      const side = (Math.random() - 0.5) * 0.5;
      const fx = dx + -dz * side, fz = dz + dx * side;
      const fl = Math.hypot(fx, fz) || 1;
      b.axis.set(0, 1, 0).cross(this.v3.set(fx / fl, 0, fz / fl)).normalize();
      b.len = Math.max(1.5, p.height);
      b.theta = 0.04;
      b.omega = Math.min(5.5, Math.max(0.9, (speed * k.fling) / (b.len * 0.5)));
      b.thetaMax = Math.PI / 2 - 0.03;
      b.bounced = false;
      b.vel.set(vx * 0.3 * k.fling, 0, vz * 0.3 * k.fling);
      b.group.position.set(p.x, p.y, p.z);
      b.group.quaternion.identity();
    } else {
      b.vel.set(vx * k.fling * (0.7 + Math.random() * 0.25), 1.5 + Math.min(4, speed * 0.16), vz * k.fling * (0.7 + Math.random() * 0.25));
      // glanced off the bumper to one side, so it clears the car instead of riding in front of it
      const side = (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.25) * speed;
      b.vel.x += -dz * side;
      b.vel.z += dx * side;
      // spin about the axis across the direction of travel, plus some wobble
      b.angVel.set(-dz, 0, dx).multiplyScalar(Math.min(11, speed * 0.7)).add(this.v3.set((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3));
      b.hx = p.seg ? Math.hypot(p.seg[2] - p.seg[0], p.seg[3] - p.seg[1]) / 2 : k.hx;
      b.hy = k.hy; b.hz = k.hz;
      const e3 = [b.hx, b.hy, b.hz], mi = e3.indexOf(Math.min(...e3));
      b.flatAxis = e3.every((v, i) => i === mi || e3[mi] < v * 0.6) ? mi : -1;
      b.restT = 0;
      // the body starts at the prop's centre, turned to its yaw for panels and table sets
      b.group.position.set(p.x, (p.range ? floor : p.y) + k.hy, p.z);
      if (p.range) b.group.quaternion.setFromAxisAngle(this.v3.set(0, 1, 0), p.range && p.seg ? p.yaw - Math.PI / 2 : p.yaw);
      else b.group.quaternion.identity();
    }
    b.settled = false;
    this.buildVisual(p, b);
    p.body = b;
    // debris: paint / concrete chips at the base, glass from lenses, leaves from saplings
    const hy = k.mode === 'pole' ? Math.min(1.2, p.height * 0.2) : k.hy;
    if (p.tree >= 0) this.debris.leafBurst(p.x, floor + 1.5, p.z, vx, vz, k.debris);
    else this.debris.burst(p.x, floor + hy * 0.5, p.z, vx * 0.5, vz * 0.5, k.debris, k.debrisColor);
    if (k.glass) this.debris.glass(p.x + dx * 0.5, floor + 0.3, p.z + dz * 0.5, vx, vz, 8);
  }

  private acquireBody(p: Prop): Body {
    const group = new THREE.Group();
    group.name = 'propDyn_' + p.kind.id;
    group.matrixAutoUpdate = true;
    const b: Body = {
      group, insts: [], owned: [], mode: 'pole',
      axis: new THREE.Vector3(1, 0, 0), theta: 0, omega: 0, thetaMax: Math.PI / 2, bounced: false, len: 1,
      vel: new THREE.Vector3(), angVel: new THREE.Vector3(), hx: 0.1, hy: 0.1, hz: 0.1, restT: 0, settled: false, flatAxis: -1,
    };
    this.host.scene.add(group);
    this.bodies.push(b);
    return b;
  }

  /** Hide the prop where it stood and give its body a stand-in made of the same geometry and material. */
  private buildVisual(p: Prop, b: Body) {
    // body frame: pivot (pole) or centre (tumble), plus the starting rotation
    b.group.updateMatrix();
    const inv = this.m4b.copy(b.group.matrix).invert();
    for (const pt of p.inst) {
      if (!this.resolve(pt)) continue;
      const mesh = pt.mesh!;
      const arr = mesh.instanceMatrix.array as Float32Array;
      const o = pt.idx * 16;
      for (let i = 0; i < 16; i++) pt.saved[i] = arr[o + i];
      if (!pt.hideOnly) {
        const st = this.instStandIn(mesh, pt.idx);
        this.m4.fromArray(pt.saved);
        this.m4.premultiply(mesh.matrixWorld).premultiply(inv);
        st.setMatrixAt(0, this.m4);
        st.instanceMatrix.needsUpdate = true;
        b.group.add(st);
        b.insts.push([mesh.geometry, st]);
      }
      for (let i = 0; i < 16; i++) arr[o + i] = 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (p.range) {
      const { mesh, v0, v1 } = p.range;
      const geo = mesh.geometry;
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const a = pos.array as Float32Array;
      p.range.saved = a.slice(v0 * 3, v1 * 3);
      // stand-in geometry: the range, in the body frame
      const g = new THREE.BufferGeometry();
      const n = v1 - v0;
      const P = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        this.v3.set(a[(v0 + i) * 3], a[(v0 + i) * 3 + 1], a[(v0 + i) * 3 + 2]).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
        P[i * 3] = this.v3.x; P[i * 3 + 1] = this.v3.y; P[i * 3 + 2] = this.v3.z;
      }
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      for (const name of ['normal', 'color', 'uv']) {
        const at = geo.attributes[name] as THREE.BufferAttribute | undefined;
        if (!at) continue;
        const s = (at.array as Float32Array).slice(v0 * at.itemSize, v1 * at.itemSize);
        g.setAttribute(name, new THREE.BufferAttribute(s, at.itemSize));
      }
      if (g.attributes.normal) {
        // rotate the normals into the body frame
        this.q.copy(b.group.quaternion).invert();
        const N = g.attributes.normal.array as Float32Array;
        for (let i = 0; i < n; i++) {
          this.v3.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]).applyQuaternion(this.q);
          N[i * 3] = this.v3.x; N[i * 3 + 1] = this.v3.y; N[i * 3 + 2] = this.v3.z;
        }
      }
      if (geo.index) {
        // merged meshes are indexed: keep the triangles that use this range, renumbered
        const I = geo.index.array;
        const out: number[] = [];
        for (let t = 0; t + 2 < I.length; t += 3) {
          const a0 = I[t], a1 = I[t + 1], a2 = I[t + 2];
          if (a0 >= v0 && a0 < v1 && a1 >= v0 && a1 < v1 && a2 >= v0 && a2 < v1) out.push(a0 - v0, a1 - v0, a2 - v0);
        }
        g.setIndex(out);
      }
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mesh.material);
      m.castShadow = true;
      m.receiveShadow = true;
      b.group.add(m);
      b.owned.push(m);
      // hide the range in the merged mesh: every vertex collapsed onto the first (zero-area triangles)
      const x0 = a[v0 * 3], y0 = a[v0 * 3 + 1], z0 = a[v0 * 3 + 2];
      for (let i = v0; i < v1; i++) { a[i * 3] = x0; a[i * 3 + 1] = y0; a[i * 3 + 2] = z0; }
      pos.addUpdateRange(v0 * 3, n * 3);
      pos.needsUpdate = true;
    }
    if (p.tree >= 0) {
      const sv = this.host.survey();
      if (sv) for (const part of sv.partsOf(p.tree)) {
        const m = new THREE.Mesh(part.geo, part.mat);
        m.matrixAutoUpdate = false;
        m.matrix.copy(part.matrix).premultiply(inv);
        m.castShadow = true;
        b.group.add(m);
        b.owned.push(m);
        m.userData.sharedGeo = true;
      }
    }
  }

  /** A one-instance stand-in for instance `idx` of `src` (pooled per geometry; same program as the original). */
  private instStandIn(src: THREE.InstancedMesh, idx: number): THREE.InstancedMesh {
    const free = this.freeInst.get(src.geometry);
    let st = free && free.pop();
    if (!st) {
      const g = new THREE.BufferGeometry();
      for (const [name, at] of Object.entries(src.geometry.attributes)) {
        if ((at as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) {
          const ia = at as THREE.InstancedBufferAttribute;
          g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(ia.itemSize), ia.itemSize));
        } else g.setAttribute(name, at);
      }
      if (src.geometry.index) g.setIndex(src.geometry.index);
      for (const gr of src.geometry.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12);
      st = new THREE.InstancedMesh(g, src.material, 1);
      st.frustumCulled = false;
      st.name = 'propDynPart';
    }
    st.castShadow = src.castShadow;
    st.receiveShadow = src.receiveShadow;
    st.onBeforeRender = src.onBeforeRender;
    // per-instance attributes (atlas cell of a sign face, lens phase of a signal) copied from the original
    for (const [name, at] of Object.entries(src.geometry.attributes)) {
      const ia = at as THREE.InstancedBufferAttribute;
      if (!ia.isInstancedBufferAttribute) continue;
      const dst = st.geometry.attributes[name] as THREE.InstancedBufferAttribute;
      for (let c = 0; c < ia.itemSize; c++) (dst.array as Float32Array)[c] = (ia.array as Float32Array)[idx * ia.itemSize + c];
      dst.needsUpdate = true;
    }
    if (src.instanceColor) {
      const col = new THREE.Color();
      src.getColorAt(idx, col);
      st.setColorAt(0, col);
      st.instanceColor!.needsUpdate = true;
    }
    return st;
  }

  private restore(p: Prop) {
    if (!p.down) return;
    p.down = false;
    for (const c of p.colliders) c.off = false;
    if (p.tree >= 0) this.host.survey()?.setDown(p.tree, false);
    for (const pt of p.inst) {
      if (!pt.mesh || !pt.mesh.parent) { if (!this.resolveSaved(pt)) continue; }
      const arr = pt.mesh!.instanceMatrix.array as Float32Array;
      for (let i = 0; i < 16; i++) arr[pt.idx * 16 + i] = pt.saved[i];
      pt.mesh!.instanceMatrix.needsUpdate = true;
    }
    if (p.range && p.range.saved) {
      const pos = p.range.mesh.geometry.attributes.position as THREE.BufferAttribute;
      (pos.array as Float32Array).set(p.range.saved, p.range.v0 * 3);
      pos.addUpdateRange(p.range.v0 * 3, p.range.saved.length);
      pos.needsUpdate = true;
      p.range.saved = null;
    }
    const b = p.body;
    if (b) {
      for (const [geo, st] of b.insts) {
        b.group.remove(st);
        let l = this.freeInst.get(geo);
        if (!l) this.freeInst.set(geo, (l = []));
        l.push(st);
      }
      for (const m of b.owned) {
        b.group.remove(m);
        if (!m.userData.sharedGeo) m.geometry.dispose();
      }
      this.host.scene.remove(b.group);
      const i = this.bodies.indexOf(b);
      if (i >= 0) this.bodies.splice(i, 1);
      p.body = null;
    }
    const j = this.downList.indexOf(p);
    if (j >= 0) this.downList.splice(j, 1);
  }

  /** A hidden instance after the engine re-chunked its mesh: find the zeroed slot by its saved place. */
  private resolveSaved(pt: InstPart): boolean {
    const ent = this.index(pt.name);
    for (const m of ent.meshes) {
      const a = m.instanceMatrix.array as Float32Array;
      for (let i = 0; i < m.count; i++) {
        const o = i * 16;
        if (a[o] === 0 && a[o + 5] === 0 && a[o + 10] === 0 && a[o + 15] === 0) {
          // a zeroed slot: the chunker copied our zero matrix; take the first one in the same cell
          pt.mesh = m;
          pt.idx = i;
          return true;
        }
      }
    }
    return false;
  }

  // ------------------------------------------------------------------ simulation

  update(dt: number, playerX: number, playerZ: number) {
    if (!this.ready) return;
    dt = Math.min(dt, 1 / 20);
    for (const b of this.bodies) if (!b.settled) this.step(b, dt);
    this.debris.update(dt, this.host.floorY);
    // quiet reset: on the ground long enough, out of view, nobody standing on it
    if (this.downList.length) {
      const now = performance.now();
      const cam = this.host.camera();
      let fr = false;
      for (let i = this.downList.length - 1; i >= 0; i--) {
        const p = this.downList[i];
        if (now - p.downAt < RESET_AFTER_S * 1000) continue;
        if (!fr) {
          this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
          this.frustum.setFromProjectionMatrix(this.pv);
          fr = true;
        }
        const bx = p.body ? p.body.group.position.x : p.x, bz = p.body ? p.body.group.position.z : p.z;
        if (Math.hypot(bx - playerX, bz - playerZ) < 30 || Math.hypot(p.x - playerX, p.z - playerZ) < 30) continue;
        this.sphere.center.set(p.x, p.y + p.height / 2, p.z);
        this.sphere.radius = p.height + 1;
        if (this.frustum.intersectsSphere(this.sphere)) continue;
        if (p.body) {
          this.sphere.center.copy(p.body.group.position);
          if (this.frustum.intersectsSphere(this.sphere)) continue;
        }
        this.restore(p);
      }
    }
  }

  private step(b: Body, dt: number) {
    const g = b.group;
    const city = this.host.city;
    if (b.mode === 'pole') {
      // hinge on the base: theta'' = 3g / (2L) sin(theta)
      const alpha = ((3 * G) / (2 * b.len)) * Math.sin(Math.max(0.05, b.theta));
      b.omega += alpha * dt;
      b.theta += b.omega * dt;
      if (b.theta >= b.thetaMax) {
        b.theta = b.thetaMax;
        if (!b.bounced && b.omega > 1.2) {
          b.omega = -b.omega * 0.22;
          b.bounced = true;
          this.debris.burst(g.position.x + b.axis.z * -b.len * 0.9, this.host.floorY(g.position.x, g.position.z) + 0.1, g.position.z + b.axis.x * b.len * 0.9, 0, 0, 5, 0x5d6166, 0.05);
          this.host.sound(3, 'land');
        } else b.omega = 0;
      }
      if (b.theta < 0.04) { b.theta = 0.04; b.omega = Math.abs(b.omega) * 0.3; }
      // the snapped base skids a little
      const sp = Math.hypot(b.vel.x, b.vel.z);
      if (sp > 0.01) {
        const nx = g.position.x + b.vel.x * dt, nz = g.position.z + b.vel.z * dt;
        if (city.isPointBlocked(nx, nz, 0)) b.vel.set(0, 0, 0);
        else { g.position.x = nx; g.position.z = nz; }
        const k = Math.max(0, sp - 7 * dt) / sp;
        b.vel.x *= k; b.vel.z *= k;
      }
      g.quaternion.setFromAxisAngle(b.axis, b.theta);
      if (b.theta >= b.thetaMax && b.omega === 0 && sp < 0.02) b.settled = true;
      return;
    }
    // ---- tumbling box
    b.vel.y -= G * dt;
    let nx = g.position.x + b.vel.x * dt, nz = g.position.z + b.vel.z * dt;
    if (city.isPointBlocked(nx, nz, 0)) {
      // hit a wall: bounce back off it
      b.vel.x *= -0.3; b.vel.z *= -0.3;
      nx = g.position.x; nz = g.position.z;
    }
    g.position.x = nx; g.position.z = nz;
    g.position.y += b.vel.y * dt;
    // integrate the spin: q += 0.5 * (0, w) * q * dt
    const w = b.angVel;
    const wl = w.length();
    if (wl > 1e-4) {
      this.q2.setFromAxisAngle(this.v3b.copy(w).divideScalar(wl), wl * dt);
      g.quaternion.premultiply(this.q2).normalize();
    }
    // lowest point of the box below its centre
    const e = this.m4.makeRotationFromQuaternion(g.quaternion).elements;
    const depth = b.hx * Math.abs(e[1]) + b.hy * Math.abs(e[5]) + b.hz * Math.abs(e[9]);
    const floor = this.host.floorY(g.position.x, g.position.z);
    if (g.position.y - depth < floor) {
      g.position.y = floor + depth;
      if (b.vel.y < -1.5) {
        b.vel.y = -b.vel.y * 0.28;
        b.vel.x *= 0.72; b.vel.z *= 0.72;
        w.multiplyScalar(0.6);
      } else {
        b.vel.y = 0;
        // ground friction and rolling resistance
        const sp = Math.hypot(b.vel.x, b.vel.z);
        const k = sp > 0 ? Math.max(0, sp - 6 * dt) / sp : 0;
        b.vel.x *= k; b.vel.z *= k;
        w.multiplyScalar(Math.exp(-dt * 5));
        // settle onto the nearest face: turn the most vertical local axis to vertical
        let ax = b.flatAxis, best = -1;
        if (ax < 0)
          for (let i = 0; i < 3; i++) {
            const c = Math.abs(e[i * 4 + 1]);
            if (c > best) { best = c; ax = i; }
          }
        const sgn = e[ax * 4 + 1] >= 0 ? 1 : -1;
        this.v3.set(e[ax * 4] * sgn, e[ax * 4 + 1] * sgn, e[ax * 4 + 2] * sgn);
        this.q2.setFromUnitVectors(this.v3, this.v3b.set(0, 1, 0));
        this.q.identity().slerp(this.q2, Math.min(1, dt * 6));
        g.quaternion.premultiply(this.q).normalize();
        if (sp < 0.05 && wl < 0.15) {
          b.restT += dt;
          if (b.restT > 0.6) b.settled = true;
        } else b.restT = 0;
      }
    }
  }

  // ------------------------------------------------------------------ debug / tests

  /** Props of a kind near (x, z), nearest first (test hook). */
  near(x: number, z: number, r: number, kind?: string) {
    return this.props
      .filter((p) => (!kind || p.kind.id === kind) && Math.hypot(p.x - x, p.z - z) < r)
      .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))
      .map((p) => ({ id: p.id, kind: p.kind.id, x: +p.x.toFixed(2), z: +p.z.toFixed(2), yaw: +p.yaw.toFixed(3), down: p.down, parts: p.inst.length, colliders: p.colliders.length, h: +p.height.toFixed(1), seg: p.seg }));
  }

  knockId(id: number, vx: number, vz: number) {
    const p = this.props[id];
    if (p) this.knock(p, vx, vz);
  }

  resetAll() {
    for (const p of [...this.downList]) this.restore(p);
  }

  get downCount() {
    return this.downList.length;
  }

  get bodyCount() {
    return this.bodies.length;
  }

  /** Compile the stand-in programs up front (a stand-in uses the original's material and instancing). */
  warm() {
    // nothing extra: instanced stand-ins share the originals' programs; merged ranges are plain meshes
    // like their sources; survey-tree stand-ins compile on the first sapling (rare).
  }
}
