import * as THREE from 'three';
import type { HeroData } from './build';
import type { HeroLod, HeroUnit } from './types';
import { type PlotInfo, pagodaSide, pagodaUnitAt } from './units/pagodaStreet';

// The switch that stands hero-method units in the street. Off by default.
//   ?hero=street   every plot on Pagoda Street (units/pagodaStreet.ts): no kit front is left on the street
//   ?hero=row      nos. 69, 71, 73, 75 only, among kit neighbours
//   ?hero=1        no. 71 only
// (or the same value in localStorage 'zb.hero'). With it on, shophouses.ts asks heroClaims() for each
// unit it is about to draw, leaves its own front out for a claimed one and reports where the plot is.
//
// How a street of them stays cheap:
//   - Geometry is built in workers (pool.ts), nearest plot first. Only the far level (156 triangles a
//     unit) is made at load; the game starts at once and the street fills in.
//   - Far and mid levels of every unit live in one batched mesh per material: the whole street is a
//     dozen draw calls however many units it has, and a unit changes level by a visibility flag.
//   - Near and hero levels exist only for the few units round the player, and are freed behind them.
//
// This file must stay cheap to import: the builders load only when the switch is on.

export type HeroMode = 'off' | 'one' | 'row' | 'street';
let mode: HeroMode | null = null;
export function heroMode(): HeroMode {
  if (mode !== null) return mode;
  mode = 'off';
  try {
    const q = new URLSearchParams(location.search);
    const v = q.get('hero') ?? localStorage.getItem('zb.hero');
    mode = v === 'street' ? 'street' : v === 'row' ? 'row' : v === '1' ? 'one' : 'off';
  } catch { /* no page: off */ }
  return mode;
}
export const heroEnabled = (): boolean => heroMode() !== 'off';

/** the measured row for the two small modes: a point on each frontage, world metres (x west, z north) */
const SMALL: { id: string; at: [number, number]; row: boolean }[] = [
  { id: 'pagoda71', at: [80.55, 293.6], row: false },
  { id: 'pagoda69', at: [76.54, 291.34], row: true },
  { id: 'pagoda73', at: [84.56, 295.86], row: true },
  { id: 'pagoda75', at: [88.57, 298.12], row: true },
];

/** camera distances (m) at which the near, mid and far models take over */
// (hero: the plots the player stands in front of; near: the next few either way; mid: the rest of the street)
export const HERO_LOD_DISTANCES: [number, number, number] = [9, 26, 120];

/** shophouses.ts asks this for each front unit it is about to draw: true = leave the kit front out */
export function heroClaims(x: number, z: number, nx: number, nz: number): boolean {
  const m = heroMode();
  if (m === 'off') return false;
  if (m === 'street') return pagodaSide(x, z, nx, nz) !== null;
  return SMALL.some((s) => (m === 'row' || !s.row) && Math.hypot(x - s.at[0], z - s.at[1]) <= 2.6 && !units.some((u) => u.small === s.id));
}

/** the eave height the hero units on this front will have, so the kit can end its side and rear walls there (null: not a hero front) */
export function heroEaveAt(x: number, z: number, nx: number, nz: number): number | null {
  if (heroMode() !== 'street') return null;
  const r = pagodaUnitAt({ x, z, nx, nz, width: 5, depth: 20 });
  return r ? r.u.roof.eave : null;
}

export interface HeroFront extends PlotInfo {
  /** the viewer's right along the front */
  rx: number; rz: number;
}

interface Level { handles?: { b: Batch; id: number }[]; group?: THREE.Group; bytes: number; tris: number }
interface Unit {
  f: HeroFront; small?: string; u: HeroUnit | null; row: string; conf: string;
  m: THREE.Matrix4; flip: boolean;
  lv: (Level | null)[]; busy: boolean[]; shown: number; d: number;
}
const units: Unit[] = [];
let sceneRef: THREE.Object3D | null = null;
let root: THREE.Group | null = null;
let nightNow = false;
const camNow = new THREE.Vector3();

/** where a claimed unit stands: the middle of its frontage on the wall line, its right and outward normal, width, depth, shop */
export function registerHeroFront(f: HeroFront) {
  const m = heroMode();
  let small: string | undefined;
  if (m !== 'street') small = SMALL.find((s) => (m === 'row' || !s.row) && Math.hypot(f.x - s.at[0], f.z - s.at[1]) <= 2.6 && !units.some((u) => u.small === s.id))?.id;
  const mat = new THREE.Matrix4().makeBasis(new THREE.Vector3(f.rx, 0, f.rz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(f.nx, 0, f.nz));
  mat.setPosition(f.x, 0, f.z);
  units.push({ f, small, u: null, row: '', conf: '', m: mat, flip: mat.determinant() < 0, lv: [null, null, null, null], busy: [false, false, false, false], shown: -1, d: 1e9 });
}

export function resetHeroUnits() {
  for (const u of units) for (const l of u.lv) if (l?.group) { l.group.removeFromParent(); disposeGroup(l.group); }
  units.length = 0;
  for (const b of batches.values()) { b.mesh?.removeFromParent(); b.mesh?.dispose(); }
  batches.clear();
  root?.removeFromParent();
  root = null;
}

// ---- batches: far and mid levels of every unit, one mesh per material -----------------------------
class Batch {
  mesh: THREE.BatchedMesh | null = null;
  private verts = 0;
  private cap = 0;
  private inst = 0;
  private icap = 0;
  constructor(public name: string, private mat: THREE.Material, private shadow: boolean, private order: number) {}
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4): number {
    const n = geo.attributes.position.count;
    if (!this.mesh) {
      this.cap = Math.max(n * 8, 6000);
      this.icap = 64;
      const b = new THREE.BatchedMesh(this.icap, this.cap, 0, this.mat);
      b.name = `hero:batch:${this.name}`;
      b.castShadow = this.shadow;
      b.receiveShadow = true;
      b.renderOrder = this.order;
      b.sortObjects = false;
      b.userData.heroBatch = true;
      if (!this.shadow) b.userData.noShadow = true;
      this.mesh = b;
      root!.add(b);
    }
    if (this.verts + n > this.cap) {
      while (this.verts + n > this.cap) this.cap = Math.ceil(this.cap * 1.7);
      this.mesh.setGeometrySize(this.cap, 0);
    }
    if (this.inst + 1 > this.icap) { this.icap *= 2; this.mesh.setInstanceCount(this.icap); }
    const gid = this.mesh.addGeometry(geo, n, 0);
    const id = this.mesh.addInstance(gid);
    this.mesh.setMatrixAt(id, m);
    this.mesh.setVisibleAt(id, false);
    this.verts += n;
    this.inst++;
    return id;
  }
  get bytes() {
    if (!this.mesh) return 0;
    let b = 0;
    const at = this.mesh.geometry.attributes;
    for (const k in at) b += (at[k].array as Float32Array).byteLength;
    return b;
  }
}
const batches = new Map<string, Batch>();

function disposeGroup(g: THREE.Object3D) {
  g.traverse((o) => {
    const me = o as THREE.Mesh;
    // geometry is the unit's own; materials and the tile pair are shared
    if (me.isMesh && me.name !== 'hero:tiles' && !me.userData.sharedGeo) me.geometry.dispose();
    if ((me as unknown as THREE.InstancedMesh).isInstancedMesh) (me as unknown as THREE.InstancedMesh).dispose();
  });
}

type Mods = { B: typeof import('./build'); G: typeof import('./geo'); P: typeof import('./pool'); D: typeof import('./dress') };
let mods: Mods | null = null;

function addBatched(un: Unit, d: HeroData): Level {
  const { B, G } = mods!;
  const handles: { b: Batch; id: number }[] = [];
  let bytes = 0, tris = 0;
  for (const pb of d.bufs) {
    const key = `${pb.name}`;
    let b = batches.get(key);
    if (!b) {
      const { mat, shadow, order } = B.heroMaterialFor(pb.name, false);
      b = new Batch(key, mat, shadow, order);
      batches.set(key, b);
    }
    const geo = G.geometryFromPacked(pb, { wide: true, flip: un.flip });
    handles.push({ b, id: b.add(geo, un.m) });
    bytes += G.packedBytes(pb);
    tris += pb.n / 3;
    geo.dispose();
  }
  return { handles, bytes, tris };
}

async function addGroup(un: Unit, d: HeroData): Promise<Level> {
  const { B, D } = mods!;
  const built = B.assembleHeroUnit(d);
  await D.dressHeroUnit(built, un.u!, d.lod, nightNow);
  const g = built.group;
  g.applyMatrix4(un.m);
  g.visible = false;
  g.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.castShadow = me.userData.noShadow !== true; me.receiveShadow = true; } });
  root!.add(g);
  return { group: g, bytes: built.stats.bufferMB * 1048576, tris: built.stats.tris };
}

function request(un: Unit, lod: HeroLod) {
  if (un.busy[lod] || un.lv[lod] || !un.u || !mods) return;
  un.busy[lod] = true;
  // nearest first; among equals the coarser level first, so something better than far shows soon
  mods.P.buildHeroDataAsync(un.u, lod, () => un.d + lod * -0.01 + (lod === 2 ? -1000 : 0))
    .then(async (d) => {
      if (!units.includes(un)) return;
      // the player may have walked on while this was being made
      if (lod <= 1 && un.d > (HERO_LOD_DISTANCES as number[])[lod] * 1.6 + 4) return;
      un.lv[lod] = lod >= 2 ? addBatched(un, d) : await addGroup(un, d);
      un.shown = -2; // re-pick what to show
    })
    .catch((e) => console.warn('[hero] build failed', un.u?.id, lod, e))
    .finally(() => { un.busy[lod] = false; });
}

function show(un: Unit, lod: number) {
  un.lv.forEach((l, i) => {
    if (!l) return;
    const on = i === lod;
    if (l.group) l.group.visible = on;
    if (l.handles) for (const h of l.handles) h.b.mesh!.setVisibleAt(h.id, on);
  });
  un.shown = lod;
}

/**
 * Works out every placed unit's record and stands its far level in the scene; everything finer is made
 * in the background as the camera calls for it. Call once the street is built.
 */
export async function installHeroUnits(scene: THREE.Object3D, night = false, _pause?: () => Promise<void>): Promise<number> {
  if (!heroEnabled() || !units.length) return 0;
  const [B, G, P, D, M] = await Promise.all([import('./build'), import('./geo'), import('./pool'), import('./dress'), import('./materials')]);
  mods = { B, G, P, D };
  M.setHeroNight(night);
  nightNow = night;
  sceneRef = scene;
  root = new THREE.Group();
  root.name = 'hero:street';
  scene.add(root);

  // records
  const m = heroMode();
  for (const un of units) {
    if (m === 'street') {
      const r = pagodaUnitAt(un.f);
      if (r) { un.u = r.u; un.row = r.row; un.conf = r.conf; }
    } else if (un.small) {
      const R = await import('./units/pagodaRow');
      const base = R.PAGODA_ROW.find((u) => u.id === un.small)!;
      un.u = { ...base, party: [true, true] };
      un.row = 'nos. 69 to 75 (measured)'; un.conf = 'H';
      // these records are 4.48 m wide: stretch to the plot as before
      un.m.multiply(new THREE.Matrix4().makeScale(un.f.width / base.width, 1, 1));
    }
  }
  // each party line is built once: where two units of the same height meet, the one on the viewer's left keeps it
  const live = units.filter((u) => u.u);
  for (const a of live) {
    for (const b of live) {
      if (a === b || a.f.nx * b.f.nx + a.f.nz * b.f.nz < 0.98) continue;
      // b's middle in a's frame
      const s = (b.f.x - a.f.x) * a.f.rx + (b.f.z - a.f.z) * a.f.rz, t = (b.f.x - a.f.x) * a.f.nx + (b.f.z - a.f.z) * a.f.nz;
      const gap = s - (a.f.width + b.f.width) / 2;
      if (s <= 0 || Math.abs(gap) > 0.7 || Math.abs(t) > 0.8) continue;
      // b is a's right-hand neighbour
      const ea = a.u!.roof.eave, eb = b.u!.roof.eave;
      const p = (u: HeroUnit) => (u.party ? [...u.party] : [true, true]) as [boolean, boolean];
      if (Math.abs(ea - eb) < 0.05 || ea > eb) { const q = p(b.u!); q[0] = false; b.u = { ...b.u!, party: q }; }
      else { const q = p(a.u!); q[1] = false; a.u = { ...a.u!, party: q }; }
    }
  }
  // far level at once (no rays: a few milliseconds for the whole street)
  for (const un of live) {
    un.lv[3] = addBatched(un, B.buildHeroData(un.u!, 3));
    show(un, 3);
  }
  // mid level for every unit, in the background
  for (const un of live) request(un, 2);
  return live.length;
}

/** once a frame: ask for and show the level that suits the camera; free fine levels left behind */
export function updateHeroUnits(cam: THREE.Vector3, night = false) {
  if (!mods) return;
  camNow.copy(cam);
  for (const un of units) {
    if (!un.u) continue;
    const d = Math.hypot(cam.x - un.f.x, cam.z - un.f.z);
    un.d = d;
    const k = un.shown < 0 ? 1 : 1.08;
    let want = 3;
    for (let i = 0; i < 3; i++) if (d < HERO_LOD_DISTANCES[i] * (un.shown >= 0 && un.shown <= i ? k : 1 / k)) { want = i; break; }
    if (!un.lv[want]) request(un, want as HeroLod);
    // the near level is quick to make and stands in while the hero level is on its way
    if (want === 0 && !un.lv[1]) request(un, 1);
    // show the best there is: the wanted level, else the next coarser one that exists
    let best = want;
    while (best < 3 && !un.lv[best]) best++;
    if (best !== un.shown) show(un, best);
    // free fine levels well out of range
    for (const lod of [0, 1] as const) {
      const l = un.lv[lod];
      if (l && d > HERO_LOD_DISTANCES[lod] * 1.6 + 4 && un.shown !== lod) {
        l.group!.removeFromParent();
        disposeGroup(l.group!);
        un.lv[lod] = null;
      }
    }
  }
  if (night !== nightNow) {
    nightNow = night;
    void import('./materials').then((m) => m.setHeroNight(night));
    void import('../../signs/materials').then((m) => m.setSignNight(night));
  }
}

export const heroUnitCount = () => units.length;

/** numbers for the sheets and the perf probes: what is standing, at which level, what it costs */
export function heroStreetStats() {
  const shown = [0, 0, 0, 0], built = [0, 0, 0, 0];
  let fineBytes = 0, fineDraws = 0, fineTris = 0;
  for (const un of units) {
    if (un.shown >= 0) shown[un.shown]++;
    un.lv.forEach((l, i) => {
      if (!l) return;
      built[i]++;
      if (l.group) {
        fineBytes += l.bytes;
        if (l.group.visible) { fineTris += l.tris; l.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) fineDraws++; }); }
      }
    });
  }
  let batchBytes = 0, batchDraws = 0;
  for (const b of batches.values()) { batchBytes += b.bytes; if (b.mesh) batchDraws++; }
  return {
    mode: heroMode(), units: units.length, shown, built,
    pending: mods ? mods.P.heroJobsPending() : 0,
    batchDraws, fineDraws, fineTris,
    batchMB: +(batchBytes / 1048576).toFixed(1), fineMB: +(fineBytes / 1048576).toFixed(1),
    rows: [...new Set(units.map((u) => `${u.row} [${u.conf}]`))],
  };
}
if (typeof window !== 'undefined') (window as unknown as { __heroStats: typeof heroStreetStats }).__heroStats = heroStreetStats;
void sceneRef;
