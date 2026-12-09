// Hero shop fronts in the street (docs/playbook/shopfronts/METHOD.md).
//
// On by default above the low tier; ?heroShopfront=0 or localStorage['zb.heroShopfront'] = '0' turns it off (then
// nothing here runs and the old shop fronts are built as before). With the switch on, shophouses.ts offers every ground-floor shop front
// on the streets in HERO_STREETS to claimHeroShopfront(); a claimed unit's opening is left empty there and is
// built here from src/game/objects/shopfront*.ts at three levels:
//   far    every unit, merged into one mesh per material for the whole district (a few draw calls in all);
//          a unit drawn at a nearer level has its triangles taken out of the merged index
//   near   within NEAR m of the camera: the unit's own meshes, structure with real laths, stock as pictures
//   hero   within HERO m (never on the low tier): every item as geometry
// Geometry is built in a worker (objects/shopfrontWorker.ts); the main thread only wraps the arrays, lets
// the GPU take one part a frame while the unit is still hidden, and then cross-fades to it. Nothing coarser
// than the far level is ever shown, and a level is shown only when it is complete.
//
// Trade, hours and state: each unit has a trade (from its signboard, or the street's mix for an unnamed
// unit), each trade its opening hours (HOURS), and the shutter follows the hour: ?clock=HH[:MM] pins it,
// otherwise the game's day reads as noon and its night as 19:30 (the streets' busiest hour: every trade is open).
//
// For other systems: heroShopfrontSlots() (places for staff, shoppers, queues and seats, world frame) for the
// crowd; heroShopfrontColliders() (what stands on the five-foot way) for collision.
import * as THREE from 'three';
import { ROOM_MAX, type Q, type ShopType, type ShopfrontSpec, type ShutterState } from './objects/shopfront';
import { canFade, FADE, mergeFar, packUnit, setShopfrontNight, shopfrontMaterial, spillGroups, spillMaterials, stockPlan, unpackUnit, type FarBin, type MatKey, type PackedUnit } from './objects/shopfrontBuild';
import type { SlotKind } from './objects/shopfrontStock';
import { lowTierNow } from './objects/switch';

export type HeroTier = 'low' | 'medium' | 'high';
/** camera distances (m) to the opening at which the hero and near levels are used, and how many are kept built */
export const HERO_LOD: Record<HeroTier, { hero: number; near: number; keepHero: number; keepNear: number }> = {
  low: { hero: 0, near: 16, keepHero: 0, keepNear: 5 },
  medium: { hero: 7, near: 26, keepHero: 2, keepNear: 9 },
  high: { hero: 9, near: 32, keepHero: 3, keepNear: 12 },
};
/** streets whose shop fronts are built this way: the five trading streets of the conservation core */
export const HERO_STREETS = /Pagoda|Trengganu|Smith|Temple|Sago/;
/**
 * Share of units open, half open and closed while their trade's hours say open, counted in the dated
 * photographs of Pagoda St (docs/playbook/shopfronts/MEASUREMENTS.md): 20 of 23 open around midday.
 */
export const OPEN_SHARE = { open: 0.87, half: 0.04 };
/**
 * Opening and closing hour by trade. Not measured: no dated evening or early-morning photograph of these
 * fronts is in the look-only sets (MEASUREMENTS.md, confidence L). Each unit moves both by up to half an hour.
 */
export const HOURS: Record<ShopType, [number, number]> = {
  eating: [6.5, 22], provision: [8, 21.5], medicine: [9, 20.5], changer: [9.5, 21],
  souvenir: [10, 22], tailor: [10.5, 20.5], restaurant: [11, 22.5],
};
/** seconds a cross-fade between two levels takes */
const FADE_S = 0.3;
/** vertices of a newly built level handed to the GPU in one frame (a hero unit has about 250,000) */
const WARM_VERTS = 70000;

let enabled: boolean | null = null;
export function heroShopfrontEnabled(): boolean {
  if (enabled !== null) return enabled;
  enabled = false;
  try {
    if (typeof location !== 'undefined') {
      const q = new URLSearchParams(location.search).get('heroShopfront');
      const ls = localStorage.getItem('zb.heroShopfront');
      enabled = q !== null ? q !== '0' : ls !== null ? ls === '1' : !lowTierNow(); // on by default above the low tier
    }
  } catch { /* no storage: off */ }
  return enabled;
}
let pinned: number | null | undefined;
/** The hour the shops go by: ?clock=HH or HH:MM if given, else noon by day and 19:30 by night. */
export function heroHour(night: boolean): number {
  if (pinned === undefined) {
    pinned = null;
    try {
      const c = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('clock') : null;
      if (c) { const [h, m] = c.split(':').map(Number); if (isFinite(h)) pinned = ((h + (isFinite(m) ? m / 60 : 0)) % 24 + 24) % 24; }
    } catch { /* no location */ }
  }
  return pinned ?? (night ? 19.5 : 12);
}

interface FarRange { mesh: THREE.Mesh; start: number; count: number }
interface Unit {
  spec: ShopfrontSpec;
  M: THREE.Matrix4;
  cx: number; cz: number;
  road: string;
  front: string; trade: string;
  hours: [number, number];
  /** built and GPU-ready levels: 0 hero, 1 near */
  lod: [THREE.Group | null, THREE.Group | null];
  /** a level that has arrived from the worker and is being handed to the GPU a part a frame */
  warm: { q: 0 | 1; g: THREE.Group; i: number; state: ShutterState } | null;
  level: 0 | 1 | 2;
  far: FarRange[];
  hidden: boolean;
  d: number;
  /** what stands on the five-foot way when the unit is open, as collision footprints (world XZ) */
  rings: [number, number][][];
  entries: { off?: boolean }[];
  slots: { kind: SlotKind; x: number; z: number; ry: number }[];
}
const units: Unit[] = [];
/** shop fronts of a hero street that stay with the old path, and why (for the roll-out numbers) */
const refused: { x: number; z: number; road: string; why: string }[] = [];
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

export interface HeroClaim {
  road: string;
  /** the clear opening between the piers, world XZ, either order */
  p0: [number, number];
  p1: [number, number];
  /** outward normal */
  nx: number; nz: number;
  floorY: number;
  /** height of the opening above the floor */
  h: number;
  walkway: number;
  /** the unit's span between party walls on the shopfront line */
  u0: [number, number];
  u1: [number, number];
  /** plot depth behind the shopfront line */
  depth: number;
  /** SHOPS front kind and trade of the business */
  front: string;
  trade: string;
  seed: number;
}

/**
 * The street's mix for an unnamed unit: [trade, share]. Pagoda St from the 2019 and 2025 photographs (souvenir
 * shops with the odd eating place); the other four are not counted in any dated photograph of the set and follow
 * what each street is known for (Smith St food, Temple St dry goods and crafts, Sago St provisions) at confidence L.
 */
const MIX: [RegExp, [ShopType, number][]][] = [
  [/Pagoda/, [['souvenir', 0.52], ['provision', 0.14], ['tailor', 0.1], ['medicine', 0.08], ['changer', 0.08], ['eating', 0.08]]],
  [/Smith/, [['restaurant', 0.34], ['eating', 0.3], ['provision', 0.12], ['souvenir', 0.12], ['medicine', 0.12]]],
  [/Temple/, [['souvenir', 0.3], ['provision', 0.2], ['medicine', 0.15], ['tailor', 0.15], ['eating', 0.1], ['changer', 0.1]]],
  [/Trengganu/, [['souvenir', 0.4], ['provision', 0.24], ['eating', 0.14], ['tailor', 0.12], ['changer', 0.1]]],
  [/Sago/, [['provision', 0.3], ['medicine', 0.2], ['eating', 0.2], ['souvenir', 0.2], ['tailor', 0.1]]],
];
/** trades whose ground floor is not a shop front of these kinds (they keep the old front) */
const NOT_A_SHOP = /hotel|hostel|office|association|clinic|beauty|fitness|cowork|bank|gallery|museum|temple/;
/** Decides the kind of shop from the business on the signboard (unnamed units: by the street's mix). */
function typeOf(c: HeroClaim): ShopType {
  const t = (c.front + ' ' + c.trade).toLowerCase();
  // an unspecific "retail" record says only that it is a shop: the kind follows the retail trades of these streets by the unit's seed
  if (c.trade === 'retail') { const r = hash(c.seed * 5.9); return r < 0.4 ? 'souvenir' : r < 0.62 ? 'tailor' : r < 0.82 ? 'medicine' : 'provision'; }
  // a licensed eating place that is not a named restaurant is a coffee shop (stools, round tables, a drinks counter)
  if (/eatery|eating house|kopitiam/.test(c.trade)) return 'eating';
  if (/medic|herb|tcm/.test(t)) return 'medicine';
  if (/tailor|textile|fabric|fashion|cloth/.test(t)) return 'tailor';
  if (/money|changer|exchange|remit/.test(t)) return 'changer';
  if (/restaurant|japanese|izakaya|seafood|steamboat|dim sum|\bbar\b|bak kut/.test(t)) return 'restaurant';
  if (/kopitiam|eating|cafe|eatery|dessert|food|bakery|noodle|chicken rice|dumpling/.test(t)) return 'eating';
  if (/provision|mart|grocer|dried|bakkwa|bak kwa|tea|hardware|joss|pharm|mini|convenience|phones/.test(t)) return 'provision';
  if (/souvenir|gift|craft|toy|art|antique|jewel|gold|watch|retail/.test(t)) return 'souvenir';
  const mix = (MIX.find(([re]) => re.test(c.road)) ?? MIX[0])[1];
  let r = hash(c.seed * 3.3);
  for (const [type, share] of mix) { if (r < share) return type; r -= share; }
  return mix[0][0];
}
/** The shutter at an hour: down outside the trade's hours, at one metre in the half hour either side, else by the day's luck. */
function stateAt(u: Unit, hour: number): ShutterState {
  const [o, c] = u.hours;
  if (/closed|to let/.test(u.trade) || hour < o - 0.5 || hour >= c + 0.25) return 'closed';
  if (hour < o || hour >= c) return 'half';
  const r = hash(u.spec.seed * 7.7);
  return r < OPEN_SHARE.open ? 'open' : r < OPEN_SHARE.open + OPEN_SHARE.half ? 'half' : 'closed';
}

/**
 * Called by shophouses.ts for each shop front. Returns the shutter's state if the unit is built here (the caller
 * then leaves the opening empty), else null.
 */
export function claimHeroShopfront(c: HeroClaim): ShutterState | null {
  if (!heroShopfrontEnabled() || !HERO_STREETS.test(c.road)) return null;
  const cx = (c.p0[0] + c.p1[0]) / 2, cz = (c.p0[1] + c.p1[1]) / 2;
  const no = (why: string) => { refused.push({ x: +cx.toFixed(1), z: +cz.toFixed(1), road: c.road, why }); return null; };
  if (NOT_A_SHOP.test((c.front + ' ' + c.trade).toLowerCase())) return no('trade: ' + c.trade);
  const w = Math.hypot(c.p1[0] - c.p0[0], c.p1[1] - c.p0[1]);
  if (w < 2.2 || w > 7.6 || c.depth < 1.6 || c.h < 2.5) return no(w < 2.2 ? 'narrow' : w > 7.6 ? 'wide' : c.depth < 1.6 ? 'shallow plot' : 'low');
  // local x: left to right for someone standing in the street looking at the shop; local z: out of the shop
  const X = new THREE.Vector3(c.nz, 0, -c.nx), Z = new THREE.Vector3(c.nx, 0, c.nz);
  const M = new THREE.Matrix4().makeBasis(X, new THREE.Vector3(0, 1, 0), Z).setPosition(cx, c.floorY, cz);
  const along = (p: [number, number]) => (p[0] - cx) * X.x + (p[1] - cz) * X.z;
  const ua = along(c.u0), ub = along(c.u1);
  const padL = Math.max(0, Math.min(0.5, -Math.min(ua, ub) - w / 2 - 0.02)), padR = Math.max(0, Math.min(0.5, Math.max(ua, ub) - w / 2 - 0.02));
  const type = typeOf(c), j = (hash(c.seed * 4.1) - 0.5);
  const spec: ShopfrontSpec = { w, h: c.h, walk: c.walkway, depth: Math.min(ROOM_MAX, c.depth - 0.12), padL, padR, type, state: 'open', seed: c.seed, colL: Math.min(ua, ub), colR: Math.max(ua, ub) };
  const u: Unit = { spec, M, cx, cz, road: c.road, front: c.front, trade: c.trade, hours: [HOURS[type][0] + j, HOURS[type][1] + j], lod: [null, null], warm: null, level: 2, far: [], hidden: false, d: Infinity, rings: [], entries: [], slots: [] };
  // what the open shop puts on the five-foot way (collision), and where people can stand in it
  const plan = stockPlan(spec);
  const P = (x: number, z: number): [number, number] => { const v = new THREE.Vector3(x, 0, z).applyMatrix4(M); return [v.x, v.z]; };
  for (const t of plan.taken) {
    if (t[4] === 'way in' || t[4] === 'behind the counter' || t[3] < 0.12) continue;
    const z0 = Math.max(0.02, t[1]);
    u.rings.push([P(t[0], z0), P(t[2], z0), P(t[2], t[3]), P(t[0], t[3])]);
  }
  u.slots = plan.slots;
  u.spec = { ...spec, state: stateAt(u, heroHour(false)) };
  units.push(u);
  return u.spec.state;
}

/** A new city build starts. */
let generation = 0;
export function resetHeroShopfronts() {
  units.length = 0;
  refused.length = 0;
  generation++;
}

/**
 * Collision footprints of what open hero shops stand on the five-foot way (racks, spinners, sacks, tables).
 * The world registers each ring and hands back its entry; the entry is switched off while the unit is shut.
 */
export function heroShopfrontColliders(register: (ring: [number, number][]) => { off?: boolean } | undefined) {
  for (const u of units) {
    u.entries = [];
    for (const r of u.rings) { const e = register(r); if (e) { e.off = u.spec.state !== 'open'; u.entries.push(e); } }
  }
}

export interface HeroSlot { kind: SlotKind; x: number; y: number; z: number; heading: number; trade: ShopType; unit: number }
/**
 * Places for people in the open hero shops, world frame: 'staff' behind a counter or at a work table, 'browse'
 * in front of stock, 'queue' at a window or drinks counter, 'seat' on a stool or chair. `heading` is the way the
 * person faces (radians about y, 0 = +z). Shut and half-open units offer none. The crowd system fills them;
 * nothing here creates people.
 */
export function heroShopfrontSlots(): HeroSlot[] {
  const out: HeroSlot[] = [], v = new THREE.Vector3();
  units.forEach((u, i) => {
    if (u.spec.state !== 'open') return;
    const yaw = Math.atan2(u.M.elements[8], u.M.elements[10]);
    for (const s of u.slots) { v.set(s.x, s.z > 0 ? 0 : 0.04, s.z).applyMatrix4(u.M); out.push({ kind: s.kind, x: v.x, y: v.y, z: v.z, heading: s.ry + yaw, trade: u.spec.type, unit: i }); }
  });
  return out;
}

const WARM = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
WARM.name = 'obj:shopWarm';

class HeroShopfronts {
  private scene: THREE.Scene | null = null;
  private root = new THREE.Group();
  private farMeshes: THREE.Mesh[] = [];
  private farFor = -1;
  private farDirty = false;
  private farJob = false;
  private seen = 0;
  private stable = 0;
  private tier: HeroTier = 'medium';
  private night: boolean | null = null;
  private hour = -1;
  private frame = 0;
  private gen = 0;
  private last = 0;
  private lastCam = new THREE.Vector3(1e9, 0, 0);
  private worker: Worker | null = null;
  private noWorker = typeof Worker === 'undefined';
  private jobs = new Map<number, (d: { unit?: PackedUnit; bins?: FarBin[]; ms?: number; error?: string }) => void>();
  private nextId = 1;
  /** units with a build in the worker's queue */
  private building = new Set<Unit>();
  private fade: { u: Unit; from: 0 | 1 | 2; to: 0 | 1 | 2; t: number } | null = null;
  stats = { units: 0, hero: 0, near: 0, builds: 0, lastBuildMs: 0, maxBuildMs: 0, farMs: 0, maxUpdateMs: 0, updateMsSum: 0, frames: 0, worker: true, fades: 0 };

  attach(scene: THREE.Scene) {
    this.scene = scene;
    this.root.name = 'heroShopfronts';
  }
  setTier(t: HeroTier) { this.tier = t; }

  // ---- the worker ----
  private post(job: Record<string, unknown>, done: (d: { unit?: PackedUnit; bins?: FarBin[]; ms?: number; error?: string }) => void) {
    if (!this.worker && !this.noWorker) {
      try {
        this.worker = new Worker(new URL('./objects/shopfrontWorker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = (e) => { const f = this.jobs.get(e.data.id); this.jobs.delete(e.data.id); f?.(e.data); };
        this.worker.onerror = (e) => { console.warn('shop-front worker failed, building on the main thread', e.message); this.noWorker = true; this.worker = null; const fs = [...this.jobs.values()]; this.jobs.clear(); for (const f of fs) f({ error: 'worker' }); };
      } catch { this.noWorker = true; }
    }
    this.stats.worker = !this.noWorker;
    if (this.worker) { const id = this.nextId++; this.jobs.set(id, done); this.worker.postMessage({ ...job, id }); return; }
    // no worker: the same build here (one a frame at most; the callers see to that)
    const t0 = performance.now();
    if (job.kind === 'unit') { const { unit } = packUnit(job.spec as ShopfrontSpec, job.q as Q); done({ unit, ms: performance.now() - t0 }); }
    else { const { bins } = mergeFar(job.list as { spec: ShopfrontSpec; m: number[] }[]); done({ bins, ms: performance.now() - t0 }); }
  }

  // ---- the far level ----
  private requestFar() {
    if (this.farJob || !units.length) return;
    this.farJob = true; this.farDirty = false;
    const snapshot = units.slice(), n = units.length;
    this.post({ kind: 'far', list: snapshot.map((u) => ({ spec: u.spec, m: u.M.toArray() })) }, (d) => {
      this.farJob = false;
      if (d.error || !d.bins) { if (d.error === 'worker') this.farDirty = true; else console.warn('shop-front far level failed', d.error); return; }
      if (units.length !== n || snapshot.some((u, i) => units[i] !== u)) { this.farDirty = true; return; } // the city was rebuilt meanwhile
      this.stats.farMs = d.ms ?? 0;
      this.setFar(d.bins);
    });
  }
  private setFar(bins: FarBin[]) {
    if (this.fade) this.endFade();
    for (const m of this.farMeshes) { this.root.remove(m); m.geometry.dispose(); }
    this.farMeshes.length = 0;
    for (const u of units) { u.far.length = 0; u.hidden = false; }
    const lo = this.tier === 'low';
    for (const b of bins) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(b.pos, 3));
      if (b.mat === 'spill') g.setAttribute('color', new THREE.BufferAttribute(b.col, 3));
      else {
        g.setAttribute('normal', new THREE.BufferAttribute(b.nor, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2));
        g.setAttribute('slit', new THREE.BufferAttribute(b.slit, 2));
        if (b.mat === 'front') g.setAttribute('color', new THREE.BufferAttribute(b.col, 3));
      }
      const idx = new THREE.BufferAttribute(b.idx, 1);
      idx.setUsage(THREE.DynamicDrawUsage);
      g.setIndex(idx);
      g.userData.full = b.idx.slice();
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, shopfrontMaterial(b.mat, 2, lo));
      m.name = 'heroShopFar:' + b.mat;
      m.userData.mat = b.mat;
      m.userData.keepArrays = true; // the index is rewritten as units change level
      m.castShadow = false;
      m.receiveShadow = b.mat === 'front';
      if (b.mat === 'spill') { m.renderOrder = 2; spillGroups(g); m.material = spillMaterials() as unknown as THREE.Material; }
      m.matrixAutoUpdate = false;
      this.root.add(m);
      this.farMeshes.push(m);
      for (const [ui, start, count] of b.ranges) units[ui].far.push({ mesh: m, start, count });
    }
    if (this.scene && !this.root.parent) this.scene.add(this.root);
    this.farFor = units.length;
    this.stats.units = units.length;
    for (const u of units) this.showFar(u, u.level === 2);
  }
  private showFar(u: Unit, show: boolean) {
    if (u.hidden === !show) return;
    u.hidden = !show;
    for (const f of u.far) {
      const idx = f.mesh.geometry.index!, full = f.mesh.geometry.userData.full as Uint32Array, a = idx.array as Uint32Array;
      if (show) a.set(full.subarray(f.start, f.start + f.count), f.start);
      else a.fill(0, f.start, f.start + f.count);
      idx.needsUpdate = true;
    }
  }

  // ---- the near and hero levels ----
  private drop(u: Unit, q: 0 | 1) {
    const g = u.lod[q];
    if (!g) return;
    this.root.remove(g);
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    u.lod[q] = null;
  }
  private request(u: Unit, q: 0 | 1) {
    this.building.add(u);
    const state = u.spec.state;
    this.post({ kind: 'unit', spec: u.spec, q }, (d) => {
      this.building.delete(u);
      if (d.error || !d.unit) { if (d.error !== 'worker') console.warn('shop-front build failed', d.error); return; }
      if (!units.includes(u) || u.spec.state !== state) return; // rebuilt or re-opened meanwhile: built again when wanted
      const ms = d.ms ?? 0;
      this.stats.builds++; this.stats.lastBuildMs = ms; this.stats.maxBuildMs = Math.max(this.stats.maxBuildMs, ms);
      const g = unpackUnit(d.unit, q, this.tier === 'low');
      g.name = 'heroShop:L' + q;
      g.applyMatrix4(u.M);
      g.updateMatrixWorld(true);
      g.traverse((o) => { o.matrixAutoUpdate = false; (o as THREE.Mesh).visible = !(o as THREE.Mesh).isMesh; });
      this.root.add(g);
      u.warm = { q, g, i: 0, state };
    });
  }
  /**
   * Hands an arrived level to the GPU: its parts are drawn once with a material that writes nothing, at most
   * `budget` vertices of them a frame (always one part), so no frame takes the whole upload. Returns what is
   * left of the budget; the level becomes usable the frame after its last part.
   */
  private warmStep(u: Unit, budget: number): number {
    const w = u.warm!;
    const ms = w.g.children as THREE.Mesh[];
    for (let k = 0; k < w.i; k++) if (ms[k].material === WARM) { ms[k].material = ms[k].userData.mat === 'spill' ? (spillMaterials() as unknown as THREE.Material) : shopfrontMaterial(ms[k].userData.mat as MatKey, w.q, this.tier === 'low'); ms[k].visible = false; }
    if (w.i < ms.length) {
      do { const m = ms[w.i++]; m.material = WARM; m.visible = true; budget -= m.geometry.attributes.position.count; } while (w.i < ms.length && budget > ms[w.i].geometry.attributes.position.count);
      return budget;
    }
    for (const m of ms) m.visible = true;
    w.g.visible = false;
    u.warm = null;
    if (w.state !== u.spec.state) { this.root.remove(w.g); w.g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); return budget; }
    this.drop(u, w.q);
    u.lod[w.q] = w.g;
    return budget;
  }

  // ---- cross-fade ----
  private paint(u: Unit, level: 0 | 1 | 2, mode: 'in' | 'out' | null) {
    const lo = this.tier === 'low';
    if (level < 2) {
      const g = u.lod[level as 0 | 1];
      if (!g) return;
      g.visible = true;
      for (const m of g.children as THREE.Mesh[]) {
        const k = m.userData.mat as MatKey;
        if (canFade(k)) m.material = shopfrontMaterial(k, level, lo, mode ?? undefined);
        else m.visible = mode !== 'in';
      }
      return;
    }
    this.showFar(u, true);
    for (const f of u.far) {
      const k = f.mesh.userData.mat as MatKey, geo = f.mesh.geometry;
      if (k === 'spill') continue;
      geo.clearGroups();
      if (mode && canFade(k)) {
        f.mesh.material = [shopfrontMaterial(k, 2, lo), shopfrontMaterial(k, 2, lo, mode)];
        const total = geo.index!.count;
        if (f.start > 0) geo.addGroup(0, f.start, 0);
        geo.addGroup(f.start, f.count, 1);
        if (f.start + f.count < total) geo.addGroup(f.start + f.count, total - f.start - f.count, 0);
      } else f.mesh.material = shopfrontMaterial(k, 2, lo);
    }
  }
  private endFade() {
    const f = this.fade;
    if (!f) return;
    this.fade = null;
    FADE.value = 1;
    this.paint(f.u, f.from, null);
    this.paint(f.u, f.to, null);
    this.show(f.u, f.to);
  }
  /** Draws a unit at one level and nothing else. */
  private show(u: Unit, level: 0 | 1 | 2) {
    u.level = level;
    if (u.lod[0]) u.lod[0].visible = level === 0;
    if (u.lod[1]) u.lod[1].visible = level === 1;
    this.showFar(u, level === 2);
  }

  update(cam: THREE.Vector3, night: boolean) {
    if (!heroShopfrontEnabled()) return;
    const t0 = performance.now(), dt = Math.min(0.1, this.last ? (t0 - this.last) / 1000 : 0.016);
    this.last = t0;
    if (generation !== this.gen) {
      // a new city: everything built for the old one goes
      this.gen = generation; this.fade = null; FADE.value = 1; this.farFor = -1;
      for (const m of this.farMeshes) m.geometry.dispose();
      this.farMeshes.length = 0;
      this.root.clear();
    }
    // the far level is merged once the city has finished reporting its shop fronts
    if (units.length !== this.seen) { this.seen = units.length; this.stable = 0; } else this.stable++;
    if (units.length !== this.farFor && this.stable > 20) this.farDirty = true;
    // the hour: shops open and shut by their trade's hours
    const hour = heroHour(night);
    if (hour !== this.hour && units.length) {
      this.hour = hour;
      for (const u of units) {
        const s = stateAt(u, hour);
        if (s === u.spec.state) continue;
        if (this.fade?.u === u) this.endFade();
        u.spec = { ...u.spec, state: s };
        this.drop(u, 0); this.drop(u, 1);
        this.show(u, 2);
        for (const e of u.entries) e.off = s !== 'open';
        this.farDirty = true;
      }
    }
    if (this.farDirty) this.requestFar();
    if (units.length !== this.farFor || !units.length) return;
    if (night !== this.night) { this.night = night; setShopfrontNight(night); }
    const L = HERO_LOD[this.tier];
    for (const u of units) u.d = Math.hypot(u.cx - cam.x, u.cz - cam.z);
    // a cut (teleport, a new camera): no fades, the levels just change
    const cut = this.lastCam.distanceTo(cam) > 12 || this.frame === 0;
    this.lastCam.copy(cam);
    if (cut && this.fade) this.endFade();
    // the fade in hand
    if (this.fade) {
      this.fade.t += dt / FADE_S;
      if (this.fade.t >= 1) this.endFade();
      else { FADE.value = this.fade.t; const hf = this.fade.t > 0.5; for (const [lv, on] of [[this.fade.from, !hf], [this.fade.to, hf]] as const) if (lv < 2) for (const m of (this.fade.u.lod[lv as 0 | 1]?.children ?? []) as THREE.Mesh[]) if (!canFade(m.userData.mat as MatKey)) m.visible = on; }
    }
    // wanted level, with a little hysteresis so a unit on the boundary does not flip
    const toBuild: { u: Unit; q: 0 | 1 }[] = [], toWarm: Unit[] = [];
    // below ten frames a second a fade is a single frame: the levels just change
    const snap = cut || dt >= 0.1;
    for (const u of units) {
      const h = u.level === 0 ? 1.5 : 0, hn = u.level <= 1 ? 3 : 0;
      const want: 0 | 1 | 2 = u.d < L.hero + h ? 0 : u.d < L.near + hn ? 1 : 2;
      // drawn: the wanted level if it is ready, else the next coarser one that is
      const have: 0 | 1 | 2 = want === 0 && u.lod[0] ? 0 : want <= 1 && u.lod[1] ? 1 : 2;
      // to build: the near level first (it is cheap), then the hero level; the nearest unit goes first
      const need: 0 | 1 | null = want <= 1 && !u.lod[1] ? 1 : want === 0 && !u.lod[0] ? 0 : null;
      if (u.warm) toWarm.push(u);
      else if (need !== null && !this.building.has(u)) toBuild.push({ u, q: need });
      if (have === u.level || this.fade?.u === u) continue;
      if (snap) this.show(u, have);
      else if (!this.fade) {
        this.fade = { u, from: u.level, to: have, t: 0 };
        FADE.value = 0;
        this.paint(u, u.level, 'out');
        this.paint(u, have, 'in');
        this.stats.fades++;
      }
    }
    // arrived levels go to the GPU nearest first, within the frame's budget; up to three builds wait in the worker
    let budget = WARM_VERTS;
    for (const u of toWarm.sort((a, b) => a.d - b.d)) { budget = this.warmStep(u, budget); if (budget <= 0) break; }
    toBuild.sort((a, b) => a.u.d - b.u.d);
    for (let i = 0; i < toBuild.length && this.building.size < 3; i++) this.request(toBuild[i].u, toBuild[i].q);
    // release what the camera has left behind
    if (this.frame % 30 === 0) {
      const byD = units.filter((u) => (u.lod[0] || u.lod[1]) && this.fade?.u !== u).sort((a, b) => b.d - a.d);
      let nh = byD.filter((u) => u.lod[0]).length, nn = byD.filter((u) => u.lod[1]).length;
      for (const u of byD) {
        if (u.lod[0] && u.level !== 0 && nh > L.keepHero && u.d > L.hero + 4) { this.drop(u, 0); nh--; }
        if (u.lod[1] && u.level !== 1 && nn > L.keepNear && u.d > L.near + 8) { this.drop(u, 1); nn--; }
      }
    }
    this.frame++;
    this.stats.hero = units.filter((u) => u.level === 0).length;
    this.stats.near = units.filter((u) => u.level === 1).length;
    const ms = performance.now() - t0;
    this.stats.maxUpdateMs = Math.max(this.stats.maxUpdateMs, ms); this.stats.updateMsSum += ms; this.stats.frames++;
  }

  /** for the tests and the sheets: where the claimed units are */
  debug() {
    const by = (f: (u: Unit) => string) => { const o: Record<string, number> = {}; for (const u of units) o[f(u)] = (o[f(u)] ?? 0) + 1; return o; };
    return {
      ...this.stats, tier: this.tier, hour: this.hour, byStreet: by((u) => u.road), byTrade: by((u) => u.spec.type), byState: by((u) => u.spec.state),
      colliders: units.reduce((a, u) => a + u.entries.length, 0), slots: heroShopfrontSlots().length,
      refused: refused.slice(),
      list: units.map((u) => ({ x: +u.cx.toFixed(2), z: +u.cz.toFixed(2), w: +u.spec.w.toFixed(2), road: u.road, type: u.spec.type, front: u.front, trade: u.trade, state: u.spec.state, hours: u.hours.map((h) => +h.toFixed(2)), level: u.level, d: +u.d.toFixed(1), n: [+u.M.elements[8].toFixed(3), +u.M.elements[10].toFixed(3)] })),
    };
  }
  slots() { return heroShopfrontSlots(); }
  /** resets the frame-cost counters (the sheets measure a walk) */
  resetStats() { this.stats.maxUpdateMs = 0; this.stats.updateMsSum = 0; this.stats.frames = 0; this.stats.maxBuildMs = 0; this.stats.fades = 0; }
}
export const heroShopfronts = new HeroShopfronts();
if (typeof window !== 'undefined') (window as unknown as { __heroShopfronts?: HeroShopfronts }).__heroShopfronts = heroShopfronts;
