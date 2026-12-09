// Runs the walk-in interiors: registers each room's collision as soon as its place is known, builds its
// geometry lazily (one room per few frames, nearest first, once the player is within range), lends the
// nearest room two warm point lights, and hands its staff and customers to the engine's people system.
import * as THREE from 'three';
import { prewarmGoods } from './goods';
import { Builder, forgetAtlasMaterials, RoomAtlas, sharedMaterials } from './kit';
import { freeSubtree } from '../game/gpuMemory';
import {
  frameFromFront,
  frameYaw,
  interiorAt,
  onUnitOpening,
  registerInterior,
  claimUnits,
  toWorld,
  type InteriorEntry,
  type InteriorLayout,
  type UnitOpening,
} from './registry';
import type { InteriorDef, InteriorPerson } from './types';

/** a room's staging: 0 paint its atlas, 1 upload the atlas, 2 upload its buffers, then shown */
const READY = 3;
/** a stepped build still running */
const BUILDING = -1;
/** a stepped build done, its merge next */
const MERGE = -2;

// Residency follows the camera: a room is built within BUILD_RANGE (one per few frames, nearest
// first), shown within SHOW_RANGE, and freed outright beyond FREE_RANGE (its geometry, its atlas and
// the materials drawing it; the materials every room shares stay cached). Rebuilt on the way back.
const BUILD_RANGE = 110;
const SHOW_RANGE = 130;
const FREE_RANGE = 170;
const LIGHT_RANGE = 34;

interface Room {
  def: InteriorDef;
  entry: InteriorEntry;
  opening?: UnitOpening;
  group: THREE.Group | null;
  atlas: RoomAtlas | null;
  cx: number;
  cz: number;
  calls: number;
  buildMs: number;
  /** ms in the place's own build, the atlas trim and the merge */
  split?: number[];
  /** 0 built and hidden, 1 atlas on the GPU, 2 buffers on the GPU: may be shown */
  stage: number;
  steps?: { it: Generator<unknown, void, void>; finish: () => void } | null;
  /** the longest single staging step (ms) */
  stageMs?: number;
}

export interface InteriorChange {
  id: string | null;
  prev: string | null;
  en: string | null;
  cn: string | null;
  ambience: InteriorDef['ambience'] | null;
}

export interface PeopleSink {
  hawkerCooks: { x: number; y: number; z: number; heading: number; female: boolean; outfit: number; attire?: unknown }[];
  hawkerDiners: { x: number; y: number; z: number; heading: number; female: boolean; outfit: number }[];
  hawkerStanding: { x: number; y: number; z: number; heading: number; female: boolean; outfit: number; talk: boolean; attire?: unknown }[];
}

class InteriorSystem {
  private defs: InteriorDef[] = [];
  private rooms: Room[] = [];
  private root = new THREE.Group();
  private lights: THREE.PointLight[] = [];
  private frame = 0;
  private inside: string | null = null;
  private peopleDone = false;

  /** Register the room definitions (before the city builds, so shophouses.ts can claim their units). */
  define(defs: InteriorDef[]) {
    for (const d of defs) {
      if (this.defs.some((x) => x.id === d.id)) continue;
      this.defs.push(d);
      if (d.fixed) {
        const { frame } = d.fixed();
        this.addRoom(d, frame, undefined, { width: 0, plotDepth: 0, ceil: 0 });
      } else if (d.unit) claimUnits([d.unit]);
    }
    onUnitOpening((o) => this.pending.push(o));
  }

  private pending: UnitOpening[] = [];
  /** Turn claimed openings into rooms (deferred until the city has registered every footprint). */
  private finalize() {
    if (!this.pending.length) return;
    const list = this.pending.splice(0);
    for (const o of list) {
      const d = this.defs.find((x) => x.unit?.id === o.id);
      if (!d || this.rooms.some((r) => r.def === d)) continue;
      const open = Math.hypot(o.p1[0] - o.p0[0], o.p1[1] - o.p0[1]);
      const ux = (o.p1[0] - o.p0[0]) / open, uz = (o.p1[1] - o.p0[1]) / open;
      // Shophouse plots are often parallelograms: align the room with its party walls (least-squares slope of
      // the plot's sides over the room's depth) and put the front wall where the shopfront is deepest; the
      // wedge in front of it becomes a shallow recess, as in many real skewed shopfronts.
      const D0 = d.layout({ width: open, plotDepth: o.plotDepth, ceil: o.ceil }).depth;
      const lat = o.lateral.filter((q) => q.t <= D0);
      const fit = (k: 'l' | 'r') => {
        const n = lat.length;
        if (n < 3) return { b: k === 'l' ? 0 : open, m: 0 };
        const mt = lat.reduce((a, q) => a + q.t, 0) / n, mv = lat.reduce((a, q) => a + q[k], 0) / n;
        const sxx = lat.reduce((a, q) => a + (q.t - mt) ** 2, 0), sxy = lat.reduce((a, q) => a + (q.t - mt) * (q[k] - mv), 0);
        const m = sxx > 0 ? sxy / sxx : 0;
        return { b: mv - m * mt, m };
      };
      const fl = fit('l'), fr = fit('r');
      let k = (fl.m + fr.m) / 2;
      if (Math.abs(k) < 0.015) k = 0;
      // the room spans the opening (clamped to the plot's sides where they come in)
      const sL = Math.max(0, fl.b + 0.03), sR = Math.min(open, fr.b - 0.03);
      const wl = Math.hypot(1, k);
      const wx = (-o.nx + k * ux) / wl, wz = (-o.nz + k * uz) / wl; // inward, along the party walls
      const nx = -wx, nz = -wz;
      const ax = -nz, az = nx;
      const width = (sR - sL) / wl;
      const FL = [o.p0[0] + ux * sL, o.p0[1] + uz * sL], FR = [o.p0[0] + ux * sR, o.p0[1] + uz * sR];
      const dFR = (FR[0] - FL[0]) * wx + (FR[1] - FL[1]) * wz; // how much deeper the right end of the front is
      const O = dFR >= 0 ? [FL[0] + wx * dFR, FL[1] + wz * dFR] : FL; // front wall at the deepest point
      const frame = { ox: O[0], oz: O[1], ax, az, nx, nz, floorY: 0.14 };
      const loc = (p: number[]) => ({ s: (p[0] - O[0]) * ax + (p[1] - O[1]) * az, t: -((p[0] - O[0]) * nx + (p[1] - O[1]) * nz) });
      const a0 = loc(FL), a1 = loc(FR);
      this.addRoom(d, frame, o, { width, plotDepth: o.plotDepth - Math.abs(dFR), ceil: o.ceil, shopfront: k ? { s0: a0.s, t0: a0.t, s1: a1.s, t1: a1.t } : undefined });
    }
  }

  private addRoom(def: InteriorDef, frame: ReturnType<typeof frameFromFront>, opening: UnitOpening | undefined, o: { width: number; plotDepth: number; ceil: number; shopfront?: InteriorLayout['shopfront'] }) {
    const L = def.layout(o);
    if (o.shopfront) {
      L.shopfront = o.shopfront;
      // the short side of the recess, along the party wall where the shopfront is shallow
      const sh = o.shopfront.t0 < o.shopfront.t1 ? { s: 0, t: o.shopfront.t0 } : { s: L.width, t: o.shopfront.t1 };
      if (sh.t < -0.05) L.solids.push({ x0: sh.s - 0.12, x1: sh.s + 0.12, z0: sh.t, z1: 0 });
    }
    const entry = registerInterior(def.id, frame, L);
    const c = toWorld(frame, L.width / 2, L.depth / 2);
    this.rooms.push({ def, entry, opening, group: null, atlas: null, cx: c.x, cz: c.z, calls: 0, buildMs: 0, stage: 0 });
  }

  /** Add the shared root and the light pool to the scene (once, at boot: a fixed light count, no shader rebuilds later). */
  attach(scene: THREE.Scene) {
    if (this.root.parent) return;
    this.root.name = 'interiors';
    scene.add(this.root);
    prewarmGoods(); // paint the shared packaging atlas in idle time, behind the title
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight('#ffe9c8', 0, 12, 1.6);
      l.castShadow = false;
      l.position.set(0, -50, 0);
      l.name = `interior-light-${i}`;
      this.lights.push(l);
      this.root.add(l);
    }
  }

  private build(r: Room) {
    const t0 = performance.now();
    const def = r.def;
    const L = r.entry.layout;
    const f = r.entry.frame;
    const g = new THREE.Group();
    g.name = `interior-${def.id}`;
    g.position.set(f.ox, f.floorY, f.oz);
    g.rotation.y = frameYaw(f);
    // with an uploader the atlas paints over the next frames (stage()), the geometry is built now
    const atlas = new RoomAtlas(2048, Boolean(this.uploader));
    const b = new Builder({ width: L.width, depth: L.depth, height: L.height }, atlas);
    const steps = def.build({ b, atlas, L, root: g, opening: r.opening });
    // hidden until built and its atlas and buffers are on the GPU (stage()), so no frame carries it all
    g.visible = false;
    this.root.add(g);
    r.group = g;
    r.atlas = atlas;
    r.buildMs = performance.now() - t0;
    this.builds++;
    const finish = () => {
      const t1 = performance.now();
      if (!this.uploader) atlas.trim();
      const t2 = performance.now();
      r.calls = b.flush(g);
      g.updateMatrixWorld(true);
      r.stage = this.uploader ? 0 : READY;
      r.split = [r.buildMs, t2 - t1, performance.now() - t2].map((x) => Math.round(x * 10) / 10);
      r.buildMs += performance.now() - t1;
    };
    if (steps && this.uploader) {
      // the rest of a stepped build runs in stage() a few ms at a time
      r.stage = BUILDING;
      r.steps = { it: steps, finish };
      return;
    }
    if (steps) for (const _ of steps) void _;
    finish();
  }

  /** How a built room's atlas and buffers reach the GPU ahead of its first frame (GameEngine). */
  private uploader: { texture: (t: THREE.Texture) => void; meshes: (m: THREE.Object3D[]) => void } | null = null;
  setUploader(u: { texture: (t: THREE.Texture) => void; meshes: (m: THREE.Object3D[]) => void }) {
    this.uploader = u;
  }
  private stage(r: Room) {
    const t0 = performance.now();
    this.stageOne(r);
    r.stageMs = Math.max(r.stageMs ?? 0, Math.round((performance.now() - t0) * 10) / 10);
  }
  private stageOne(r: Room) {
    const g = r.group;
    if (!g || !this.uploader) return;
    if (r.stage === MERGE) {
      const st = r.steps!;
      r.steps = null;
      st.finish();
      return;
    }
    if (r.stage === BUILDING) {
      const st = r.steps!;
      const t0 = performance.now();
      for (;;) {
        if (st.it.next().done) {
          r.buildMs += performance.now() - t0;
          // the merge (which sets stage 0) gets a frame of its own
          r.steps = { it: (function* () {})(), finish: st.finish };
          r.steps.it.next();
          r.stage = MERGE;
          return;
        }
        if (performance.now() - t0 > 3) break;
      }
      r.buildMs += performance.now() - t0;
      return;
    }
    if (r.stage === 0) {
      // paint the atlas a few regions at a time, then trim it to the rows in use
      if (r.atlas && !r.atlas.drain(4)) return;
      r.atlas?.trim();
    } else if (r.stage === 1) {
      if (r.atlas) this.uploader.texture(r.atlas.texture);
    } else if (r.stage === 2) {
      const meshes: THREE.Object3D[] = [];
      g.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o.visible) meshes.push(o);
      });
      this.uploader.meshes(meshes);
    }
    r.stage++;
  }

  /** Free a room built earlier: nothing of it stays resident (gpuMemory.freeSubtree). */
  private free(r: Room) {
    const g = r.group;
    if (!g) return;
    const scene = this.root.parent ?? this.root;
    if (r.atlas) forgetAtlasMaterials(r.atlas.texture);
    freeSubtree(g, scene, (m) => !sharedMaterials.has(m));
    r.group = null;
    r.atlas = null;
    r.steps = null;
    r.stage = 0;
    this.frees++;
  }
  private builds = 0;
  private frees = 0;

  /**
   * Per frame, from the engine: lazy builds and frees, visibility, the light pool, entering / leaving.
   * The player's position decides entering and the lights; the camera's (cx, cz) what is resident.
   */
  update(px: number, pz: number, cx = px, cz = pz) {
    this.finalize();
    const f = ++this.frame;
    // a room being built or uploaded: one step of a few ms a frame (in between the other work)
    const staging = this.rooms.find((r) => r.group && r.stage < READY);
    if (staging && f % 4 !== 0) this.stage(staging);
    if (f % 4 !== 0) return;
    let nearest: Room | null = null;
    let nearestD = Infinity;
    let toBuild: Room | null = null;
    let toBuildD = Infinity;
    for (const r of this.rooms) {
      const d = Math.hypot(r.cx - px, r.cz - pz);
      const dc = Math.min(d, Math.hypot(r.cx - cx, r.cz - cz));
      if (r.group && dc > FREE_RANGE && r.def.id !== this.inside) this.free(r);
      if (!r.group && dc < BUILD_RANGE && dc < toBuildD) {
        toBuild = r;
        toBuildD = dc;
      }
      if (r.group) r.group.visible = r.stage >= READY && dc < SHOW_RANGE;
      if (d < nearestD) {
        nearestD = d;
        nearest = r;
      }
    }
    // one build at a time, nearest first, once the last is built and on the GPU
    if (toBuild && f % 8 === 0 && !staging) this.build(toBuild);
    // light pool: the nearest built room's two practical lights, faded in with distance
    const lit = nearest && nearest.group && nearestD < LIGHT_RANGE ? nearest : null;
    const defs = lit ? lit.def.lights(lit.entry.layout) : [];
    const fade = lit ? Math.min(1, Math.max(0, (LIGHT_RANGE - nearestD) / 10)) : 0;
    this.lights.forEach((l, i) => {
      const d = defs[i];
      if (!d || !lit) {
        l.intensity = 0;
        return;
      }
      const w = toWorld(lit.entry.frame, d.x, d.z);
      l.position.set(w.x, lit.entry.frame.floorY + d.y, w.z);
      l.color.set(d.color);
      l.distance = d.distance;
      l.intensity = d.intensity * fade;
    });
    // entering / leaving (for HUD, audio and missions)
    const inside = interiorAt(px, pz)?.id ?? null;
    if (inside !== this.inside) {
      const prev = this.inside;
      this.inside = inside;
      const def = inside ? this.defs.find((d) => d.id === inside) : null;
      const ev = { id: inside, prev, en: def?.en ?? null, cn: def?.cn ?? null, ambience: def?.ambience ?? null };
      for (const l of this.listeners) l(ev);
    }
  }

  private listeners = new Set<(e: InteriorChange) => void>();
  /** Entering / leaving a room (HUD place name, ambient audio, missions). */
  onChange(f: (e: InteriorChange) => void) {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  /** The room the player is in, if any. */
  current() {
    return this.inside;
  }

  /** Staff and customers for every room, appended to the engine's hawker spawn lists (call before they spawn). */
  pushPeople(sink: PeopleSink) {
    if (this.peopleDone) return;
    this.finalize();
    this.peopleDone = true;
    let n = 0;
    for (const r of this.rooms) {
      const f = r.entry.frame;
      for (const p of r.def.people(r.entry.layout) as InteriorPerson[]) {
        const w = toWorld(f, p.x, p.z);
        // local facing (sin, cos) in (x, z) -> world: a * sin - n * cos
        const dx = f.ax * Math.sin(p.face) - f.nx * Math.cos(p.face);
        const dz = f.az * Math.sin(p.face) - f.nz * Math.cos(p.face);
        const heading = Math.atan2(dx, dz);
        const base = { x: w.x, y: f.floorY, z: w.z, heading, female: p.female, outfit: 300 + n++ };
        if (p.role === 'diner') sink.hawkerDiners.push(base);
        else if (p.role === 'cook') sink.hawkerCooks.push({ ...base, attire: p.attire });
        else sink.hawkerStanding.push({ ...base, talk: Boolean(p.talk), attire: p.role === 'staff' ? p.attire ?? {} : p.attire });
      }
    }
  }

  /** World position of an interior ordering point (`interior-<id>` spot ids), for missions and prompts. */
  spotXZ(id: string): { x: number; z: number } | null {
    this.finalize();
    for (const r of this.rooms)
      for (const c of r.def.counters(r.entry.layout))
        if (c.spot === id) return toWorld(r.entry.frame, c.x, c.z);
    return null;
  }

  /** All ordering points with their menus (for the generic food-ordering flow). */
  counters() {
    this.finalize();
    return this.rooms.flatMap((r) => r.def.counters(r.entry.layout).map((c) => ({ ...c, room: r.def.id, en: r.def.en, cn: r.def.cn, ...toWorld(r.entry.frame, c.x, c.z) })));
  }

  /** Debug / test info. */
  debug() {
    this.finalize();
    return this.rooms.map((r) => ({ id: r.def.id, builds: this.builds, frees: this.frees, built: Boolean(r.group), visible: r.group?.visible ?? false, calls: r.calls, buildMs: +r.buildMs.toFixed(1), split: r.split, stage: r.stage, stageMs: r.stageMs, frame: r.entry.frame, layout: { w: r.entry.layout.width, d: r.entry.layout.depth }, door: this.doorWorld(r) }));
  }

  /** Where to stand outside the main door, and the inward yaw (for tests and teleports). */
  doorWorld(r: Room) {
    const L = r.entry.layout, f = r.entry.frame;
    const d = L.doors[0];
    if (!d) return null;
    let p: { x: number; z: number }, dir: [number, number];
    if (d.side === 'front') {
      p = toWorld(f, (d.a0 + d.a1) / 2, -1.6);
      dir = [-f.nx, -f.nz];
    } else {
      const s = d.side === 'left' ? -1.6 : L.width + 1.6;
      p = toWorld(f, s, (d.a0 + d.a1) / 2);
      dir = d.side === 'left' ? [f.ax, f.az] : [-f.ax, -f.az];
    }
    return { x: p.x, z: p.z, yaw: Math.atan2(dir[0], dir[1]) };
  }

  roomWorld(id: string, x: number, z: number) {
    const r = this.rooms.find((q) => q.def.id === id);
    return r ? toWorld(r.entry.frame, x, z) : null;
  }
}

export const interiors = new InteriorSystem();
