import * as THREE from 'three';
import { lowTierNow } from '../../objects/switch';
import type { HeroData } from './build';
import type { HeroLod, HeroUnit } from './types';
import { type PlotInfo, pagodaSide, pagodaUnitAt } from './units/pagodaStreet';
import { heroGlbTakes } from './glbFronts';
let glbMod: typeof import('./glbFronts') | null = null;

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
    // on by default in the combined build as the whole of Pagoda St, above the low tier; ?hero=0 turns it off
    const v = q.get('hero') ?? localStorage.getItem('zb.hero') ?? (lowTierNow() ? '0' : 'street');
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
// by graphics tier: the low tier never builds the hero level
const TIER_DISTANCES: Record<string, [number, number, number]> = { low: [0, 12, 60], medium: [8, 18, 90], high: [12, 30, 130] };
export const HERO_LOD_DISTANCES: [number, number, number] = [8, 18, 90];
function readTier() {
  try {
    const t = (window as unknown as { __zb?: { quality?: { tier?: string } } }).__zb?.quality?.tier ?? new URLSearchParams(location.search).get('gfx') ?? 'medium';
    const d = TIER_DISTANCES[t] ?? TIER_DISTANCES.medium;
    HERO_LOD_DISTANCES[0] = d[0]; HERO_LOD_DISTANCES[1] = d[1]; HERO_LOD_DISTANCES[2] = d[2];
  } catch { /* keep medium */ }
}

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
  lv: (Level | null)[]; busy: boolean[]; failed: number[]; shown: number; d: number;
  /** stands as a hand-built front (glbFronts.ts): none of the levels here are made */
  glb?: boolean;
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
  units.push({ f, small, u: null, row: '', conf: '', m: mat, flip: mat.determinant() < 0, lv: [null, null, null, null], busy: [false, false, false, false], failed: [0, 0, 0, 0], shown: -1, d: 1e9 });
}

/** For gates (tools/gates/floating.mjs): every registered hero front with the eave its unit will have. */
(globalThis as unknown as { __heroFronts: () => unknown[] }).__heroFronts = () =>
  units.map((u) => ({ id: u.u?.id, x: u.f.x, z: u.f.z, nx: u.f.nx, nz: u.f.nz, rx: u.f.rx, rz: u.f.rz, width: u.f.width, eave: heroEaveAt(u.f.x, u.f.z, u.f.nx, u.f.nz), glb: !!u.glb }));
/** the records of the placed units (the hand-built fronts are made from these: tools/herofacades) */
(globalThis as unknown as { __heroRecords: () => unknown[] }).__heroRecords = () =>
  units.filter((u) => u.u).map((u) => ({ u: u.u, m: u.m.elements, row: u.row, conf: u.conf }));

export function resetHeroUnits() {
  for (const u of units) for (const l of u.lv) if (l?.group) { l.group.removeFromParent(); disposeGroup(l.group); }
  mods = null;
  units.length = 0;
  for (const b of batches.values()) { b.mesh?.removeFromParent(); b.mesh?.dispose(); }
  batches.clear();
  root?.removeFromParent();
  root = null;
}

// ---- batches: far and mid levels of every unit, one mesh per material -----------------------------
class Batch {
  mesh: THREE.BatchedMesh | null = null;
  /** vertices of live geometries, and where the next one would be written (freed ranges come back on optimize) */
  private used = 0;
  private top = 0;
  private cap = 0;
  private inst = 0;
  private icap = 0;
  private sizes = new Map<number, { gid: number; n: number }>();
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
      // Units are culled one by one inside the batch. The batch as a whole must not be: three works out its
      // bounding sphere once, from whatever it held at its first frame, and would then drop every unit
      // added later whenever those first ones leave the view.
      b.frustumCulled = false;
      b.userData.heroBatch = true;
      if (!this.shadow) b.userData.noShadow = true;
      this.mesh = b;
      root!.add(b);
    }
    if (this.top + n > this.cap) {
      // first take back what freed units left behind; grow only if that is not enough
      if (this.top - this.used > this.cap * 0.25) {
        this.mesh.optimize();
        // ask the batch where it will write next rather than assume: an emptied batch keeps its old mark
        this.top = (this.mesh as unknown as { _nextVertexStart?: number })._nextVertexStart ?? this.used;
      }
      if (this.top + n > this.cap) {
        while (this.top + n > this.cap) this.cap = Math.ceil(this.cap * 1.35);
        this.mesh.setGeometrySize(this.cap, 0);
      }
    }
    if (this.inst + 1 > this.icap) { this.icap *= 2; this.mesh.setInstanceCount(this.icap); }
    const gid = this.mesh.addGeometry(geo, n, 0);
    const id = this.mesh.addInstance(gid);
    this.mesh.setMatrixAt(id, m);
    this.mesh.setVisibleAt(id, false);
    this.used += n;
    this.top += n;
    this.inst++;
    this.sizes.set(id, { gid, n });
    return id;
  }
  remove(id: number) {
    const g = this.sizes.get(id);
    if (!g || !this.mesh) return;
    this.mesh.deleteGeometry(g.gid); // takes its instance with it
    this.sizes.delete(id);
    this.used -= g.n;
    this.inst--;
    // nothing left in it: give the whole buffer back; it is made again when next needed
    if (this.used <= 0) {
      this.mesh.removeFromParent();
      this.mesh.dispose();
      this.mesh = null;
      this.used = this.top = this.inst = 0;
      this.sizes.clear();
    }
  }
  /** megabytes held for the vertices in use, and allocated */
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
    // a sign's face textures are painted for that sign alone
    if (me.isMesh && o.parent?.name.startsWith('hero:sign') && (me.material as THREE.Material).name.startsWith('sign:face')) {
      const mt = me.material as THREE.MeshStandardMaterial & Record<string, unknown>;
      mt.dispose();
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) (mt[k] as THREE.Texture | null | undefined)?.dispose?.();
      const ex = (mt.userData?.extraSamplers ?? []) as THREE.Texture[];
      for (const t of ex) t.dispose?.();
    }
    // geometry is the unit's own; materials and the tile pair are shared
    if (me.isMesh && me.name !== 'hero:tiles' && !me.userData.sharedGeo) me.geometry.dispose();
    if ((me as unknown as THREE.InstancedMesh).isInstancedMesh) (me as unknown as THREE.InstancedMesh).dispose();
  });
}

type Mods = { B: typeof import('./build'); G: typeof import('./geo'); P: typeof import('./pool'); D: typeof import('./dress') };
let mods: Mods | null = null;

function addBatched(un: Unit, d: HeroData, fine = false): Level {
  const { B, G } = mods!;
  const handles: { b: Batch; id: number }[] = [];
  let bytes = 0, tris = 0;
  for (const pb of d.bufs) {
    // far and mid share the coarse shaders; the near level has the fine ones (mask and relief textures)
    const key = `${pb.name}${fine ? ':fine' : ''}`;
    let b = batches.get(key);
    if (!b) {
      const { mat, shadow, order } = B.heroMaterialFor(pb.name, fine);
      // what throws a shadow worth its triangles: the walls at any distance; joinery and roof only near by
      const casts = shadow && (pb.name === 'plaster' || (fine && (pb.name === 'timber' || pb.name === 'clay')));
      b = new Batch(key, mat, casts, order);
      batches.set(key, b);
    }
    const geo = G.geometryFromPacked(pb, { wide: true, flip: un.flip });
    try {
      handles.push({ b, id: b.add(geo, un.m) });
    } catch (e) {
      // leave nothing half-added behind
      for (const h of handles) h.b.remove(h.id);
      throw e;
    } finally {
      geo.dispose();
    }
    bytes += G.packedBytes(pb);
    tris += pb.n / 3;
  }
  return { handles, bytes, tris };
}

/** the near level: its surfaces in the fine batches, its roof tiles and what it wears (signs, lanterns, plants) as a small group */
async function addNear(un: Unit, d: HeroData): Promise<Level> {
  const { B, D } = mods!;
  const lv = addBatched(un, d, true);
  const g = new THREE.Group();
  g.name = `hero:${d.id}:L1:dress`;
  for (const e of d.extras) { g.add(B.tilesMesh(e)); lv.bytes += e.matrices.byteLength + e.colors.byteLength; }
  try {
    await D.dressHeroUnit({ group: g, lights: [], stats: null as never }, un.u!, d.lod, nightNow);
  } catch (e) {
    // the unit stands without its signs rather than not at all
    console.warn(`[hero] signs failed ${un.u?.id}: ${String((e as Error)?.stack ?? e).slice(0, 300)}`);
  }
  g.applyMatrix4(un.m);
  g.visible = false;
  g.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.castShadow = me.userData.noShadow !== true; me.receiveShadow = true; } });
  root!.add(g);
  lv.group = g;
  return lv;
}

async function addGroup(un: Unit, d: HeroData): Promise<Level> {
  const { B, D } = mods!;
  const built = B.assembleHeroUnit(d, true);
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
  if (un.failed[lod] && performance.now() - un.failed[lod] < 60000) return;
  un.busy[lod] = true;
  // nearest first; among equals the coarser level first, so something better than far shows soon
  mods.P.buildHeroDataAsync(un.u, lod, () => un.d + lod * -0.01 + (lod === 2 ? -1000 : 0))
    .then(async (d) => {
      if (!units.includes(un)) return;
      // the player may have walked on while this was being made
      if (lod <= 1 && un.d > (HERO_LOD_DISTANCES as number[])[lod] * 1.6 + 4) return;
      un.lv[lod] = lod >= 2 ? addBatched(un, d) : lod === 1 ? await addNear(un, d) : await addGroup(un, d);
      un.shown = -2; // re-pick what to show
    })
    .catch((e) => {
      console.warn(`[hero] build failed ${un.u?.id} level ${lod}: ${String((e as Error)?.stack ?? e).slice(0, 400)}`);
      // not again for a while: a level that cannot be made must not be asked for every frame
      un.failed[lod] = performance.now();
    })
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
  readTier();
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
  // hand-built fronts stand in for their units' levels (glbFronts.ts)
  const glb = live.filter((un) => heroGlbTakes(un.u!.id));
  if (glb.length) {
    const GF = await import('./glbFronts');
    glbMod = GF;
    for (const un of glb) {
      un.glb = true;
      void GF.placeGlbFront(un.u!, un.m, root, (g) => D.dressHeroUnit({ group: g, lights: [], stats: {} as never }, un.u!, 0, night));
    }
  }
  // far level at once (no rays: a few milliseconds for the whole street)
  for (const un of live.filter((u) => !u.glb)) {
    un.lv[3] = addBatched(un, B.buildHeroData(un.u!, 3));
    show(un, 3);
  }
  // mid level for every unit, in the background
  for (const un of live) if (!un.glb) request(un, 2);
  return live.length;
}

/** once a frame: ask for and show the level that suits the camera; free fine levels left behind */
export function updateHeroUnits(cam: THREE.Vector3, night = false) {
  if (!mods) return;
  camNow.copy(cam);
  if (glbMod) glbMod.updateGlbFronts(cam);
  for (const un of units) {
    if (!un.u || un.glb) continue;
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
        if (l.group) { l.group.removeFromParent(); disposeGroup(l.group); }
        if (l.handles) for (const h of l.handles) h.b.remove(h.id);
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
      if (i <= 1) fineBytes += l.bytes;
      if (l.group?.visible) { fineTris += l.tris; l.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) fineDraws++; }); }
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
