// Hero shop fronts in the street (docs/playbook/shopfronts/METHOD.md).
//
// Opt-in: ?heroShopfront=1 or localStorage['zb.heroShopfront'] = '1' (default off: nothing here runs and the
// old shop fronts are built as before). With the switch on, shophouses.ts offers every ground-floor shop front
// on the streets in HERO_STREETS to claimHeroShopfront(); a claimed unit's opening is left empty there and is
// built here from src/game/objects/shopfront*.ts at three levels:
//   far    every unit, merged into one mesh per material for the whole district (a few draw calls in all);
//          a unit drawn at a nearer level has its triangles taken out of the merged index
//   near   within NEAR m of the camera: the unit's own meshes, structure with real laths, stock as pictures
//   hero   within HERO m (never on the low tier): every item as geometry
// Levels are built one per frame, nearest first, and released again when the camera has moved away.
// Units of kopitiam and restaurant fronts are not claimed: their rooms take orders (shopRooms/).
import * as THREE from 'three';
import { ROOM_MAX, type ShopType, type ShopfrontSpec, type ShutterState } from './objects/shopfront';
import { buildShopfront, setShopfrontNight, shopfrontGeometry, shopfrontMaterial, type MatKey } from './objects/shopfrontBuild';
import { lowTierNow } from './objects/switch';

export type HeroTier = 'low' | 'medium' | 'high';
/** camera distances (m) to the opening at which the hero and near levels are used, and how many are kept built */
export const HERO_LOD: Record<HeroTier, { hero: number; near: number; keepHero: number; keepNear: number }> = {
  low: { hero: 0, near: 16, keepHero: 0, keepNear: 5 },
  medium: { hero: 7, near: 26, keepHero: 2, keepNear: 9 },
  high: { hero: 9, near: 32, keepHero: 3, keepNear: 12 },
};
/** streets whose shop fronts are built this way (the roll-out so far) */
export const HERO_STREETS = /Pagoda/;
/**
 * Share of units open, half open and closed while the street trades (10:00 to 22:00), counted in the dated
 * photographs of Pagoda St (docs/playbook/shopfronts/MEASUREMENTS.md): 20 of 23 open around midday.
 */
export const OPEN_SHARE = { open: 0.87, half: 0.04 };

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

interface Unit {
  spec: ShopfrontSpec;
  M: THREE.Matrix4;
  cx: number; cz: number;
  /** built levels: 0 hero, 1 near */
  lod: [THREE.Group | null, THREE.Group | null];
  level: 0 | 1 | 2;
  /** index ranges of this unit in the merged far meshes */
  far: { mesh: THREE.Mesh; start: number; count: number }[];
  hidden: boolean;
  d: number;
}
const units: Unit[] = [];
/** shop fronts of a hero street that stay with the old path, and why (for the roll-out numbers) */
const refused: { x: number; z: number; why: string }[] = [];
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
  /** hour of the day the street is built for (the units outside trading hours are shut) */
  hour?: number;
}

/** Decides the kind of shop from the business on the signboard (fillers: by the street's mix in the photographs). */
function typeOf(c: HeroClaim): ShopType {
  const t = (c.front + ' ' + c.trade).toLowerCase();
  if (/souvenir|gift|craft|fashion|tailor|textile|toy|art|antique|jewel|gold|watch/.test(t)) return 'souvenir';
  if (/provision|herb|medic|mart|grocer|dried|bakkwa|tea|hardware|joss|pharm|mini/.test(t)) return 'provision';
  if (/kopitiam|restaurant|cafe|food|dessert|eating|bak kut|noodle/.test(t)) return 'eating';
  // shuttered and unnamed units of a souvenir street
  const r = hash(c.seed * 3.3);
  return r < 0.62 ? 'souvenir' : r < 0.87 ? 'provision' : 'eating';
}

/**
 * Called by shophouses.ts for each shop front. Returns the shutter's state if the unit is built here (the caller
 * then leaves the opening empty), else null.
 */
export function claimHeroShopfront(c: HeroClaim): ShutterState | null {
  if (!heroShopfrontEnabled() || !HERO_STREETS.test(c.road)) return null;
  if (c.front === 'kopitiam' || c.front === 'restaurant') { refused.push({ x: +((c.p0[0] + c.p1[0]) / 2).toFixed(1), z: +((c.p0[1] + c.p1[1]) / 2).toFixed(1), why: c.front }); return null; }
  const w = Math.hypot(c.p1[0] - c.p0[0], c.p1[1] - c.p0[1]);
  if (w < 2.2 || w > 6.4 || c.depth < 1.6 || c.h < 2.5) { refused.push({ x: +((c.p0[0] + c.p1[0]) / 2).toFixed(1), z: +((c.p0[1] + c.p1[1]) / 2).toFixed(1), why: w < 2.2 ? 'narrow' : w > 6.4 ? 'wide' : c.depth < 1.6 ? 'shallow plot' : 'low' }); return null; }
  const cx = (c.p0[0] + c.p1[0]) / 2, cz = (c.p0[1] + c.p1[1]) / 2;
  // local x: left to right for someone standing in the street looking at the shop; local z: out of the shop
  const X = new THREE.Vector3(c.nz, 0, -c.nx), Z = new THREE.Vector3(c.nx, 0, c.nz);
  const M = new THREE.Matrix4().makeBasis(X, new THREE.Vector3(0, 1, 0), Z).setPosition(cx, c.floorY, cz);
  const along = (p: [number, number]) => (p[0] - cx) * X.x + (p[1] - cz) * X.z;
  const ua = along(c.u0), ub = along(c.u1);
  const padL = Math.max(0, Math.min(0.5, -Math.min(ua, ub) - w / 2 - 0.02)), padR = Math.max(0, Math.min(0.5, Math.max(ua, ub) - w / 2 - 0.02));
  const hour = c.hour ?? 12, trading = hour >= 10 && hour < 22;
  const r = hash(c.seed * 7.7);
  const state: ShutterState = !trading ? 'closed' : r < OPEN_SHARE.open ? 'open' : r < OPEN_SHARE.open + OPEN_SHARE.half ? 'half' : 'closed';
  const spec: ShopfrontSpec = { w, h: c.h, walk: c.walkway, depth: Math.min(ROOM_MAX, c.depth - 0.12), padL, padR, type: typeOf(c), state, seed: c.seed };
  units.push({ spec, M, cx, cz, lod: [null, null], level: 2, far: [], hidden: false, d: Infinity });
  return state;
}

/** A new city build starts. */
export function resetHeroShopfronts() {
  units.length = 0;
  refused.length = 0;
}

class HeroShopfronts {
  private scene: THREE.Scene | null = null;
  private root = new THREE.Group();
  private farMeshes: THREE.Mesh[] = [];
  private builtCount = -1;
  private seen = 0;
  private stable = 0;
  private tier: HeroTier = 'medium';
  private night: boolean | null = null;
  private frame = 0;
  stats = { units: 0, hero: 0, near: 0, builds: 0, lastBuildMs: 0, maxBuildMs: 0 };

  attach(scene: THREE.Scene) {
    this.scene = scene;
    this.root.name = 'heroShopfronts';
  }
  setTier(t: HeroTier) { this.tier = t; }

  /** The merged far level of every claimed unit: built once, after the city. */
  private buildFar() {
    for (const m of this.farMeshes) { this.root.remove(m); m.geometry.dispose(); }
    this.farMeshes.length = 0;
    for (const u of units) { u.far.length = 0; u.hidden = false; }
    this.builtCount = units.length;
    if (!this.scene || !units.length) return;
    const lo = this.tier === 'low';
    const bins = new Map<MatKey, { pos: number[]; nor: number[]; uv: number[]; slit: number[]; col: number[]; idx: number[]; ranges: [Unit, number, number][] }>();
    const p = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const u of units) {
      const g = shopfrontGeometry(u.spec, 2);
      nm.getNormalMatrix(u.M);
      for (const part of g.parts) {
        let b = bins.get(part.mat);
        if (!b) bins.set(part.mat, (b = { pos: [], nor: [], uv: [], slit: [], col: [], idx: [], ranges: [] }));
        const G = part.geometry, P = G.attributes.position, N = G.attributes.normal, U = G.attributes.uv, S = G.attributes.slit, C = G.attributes.color;
        const base = b.pos.length / 3, start = b.idx.length;
        for (let i = 0; i < P.count; i++) {
          p.fromBufferAttribute(P, i).applyMatrix4(u.M); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
          b.pos.push(p.x, p.y, p.z); b.nor.push(n.x, n.y, n.z); b.uv.push(U.getX(i), U.getY(i)); b.slit.push(S.getX(i), S.getY(i));
          if (C) b.col.push(C.getX(i), C.getY(i), C.getZ(i)); else b.col.push(1, 1, 1);
        }
        const I = G.index!;
        for (let i = 0; i < I.count; i++) b.idx.push(base + I.getX(i));
        b.ranges.push([u, start, I.count]);
        G.dispose();
      }
    }
    for (const [mat, b] of bins) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('slit', new THREE.Float32BufferAttribute(b.slit, 2));
      if (mat === 'front') g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      const idx = new THREE.Uint32BufferAttribute(b.idx, 1);
      idx.setUsage(THREE.DynamicDrawUsage);
      g.setIndex(idx);
      g.userData.full = Uint32Array.from(b.idx);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, shopfrontMaterial(mat, 2, lo));
      m.name = 'heroShopFar:' + mat;
      m.userData.keepArrays = true; // the index is rewritten as units change level
      m.castShadow = false;
      m.receiveShadow = mat === 'front';
      m.matrixAutoUpdate = false;
      this.root.add(m);
      this.farMeshes.push(m);
      for (const [u, start, count] of b.ranges) u.far.push({ mesh: m, start, count });
    }
    this.scene.add(this.root);
    this.stats.units = units.length;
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

  private make(u: Unit, q: 0 | 1): THREE.Group {
    const t0 = performance.now();
    const { lod } = buildShopfront(u.spec, q, this.tier === 'low');
    const g = lod.toGroup();
    g.name = 'heroShop:L' + q;
    g.applyMatrix4(u.M);
    g.updateMatrixWorld(true);
    g.traverse((o) => { o.matrixAutoUpdate = false; });
    const ms = performance.now() - t0;
    this.stats.builds++; this.stats.lastBuildMs = ms; this.stats.maxBuildMs = Math.max(this.stats.maxBuildMs, ms);
    return g;
  }
  private drop(u: Unit, q: 0 | 1) {
    const g = u.lod[q];
    if (!g) return;
    this.root.remove(g);
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    u.lod[q] = null;
  }

  update(cam: THREE.Vector3, night: boolean) {
    if (!heroShopfrontEnabled()) return;
    // the far level is merged once the city has finished reporting its shop fronts
    if (units.length !== this.seen) { this.seen = units.length; this.stable = 0; } else this.stable++;
    if (units.length !== this.builtCount && this.stable > 20) { this.buildFar(); this.frame = 0; }
    if (units.length !== this.builtCount) return;
    if (!units.length) return;
    if (night !== this.night) { this.night = night; setShopfrontNight(night); }
    const L = HERO_LOD[this.tier];
    for (const u of units) u.d = Math.hypot(u.cx - cam.x, u.cz - cam.z);
    // wanted level, with a little hysteresis so a unit on the boundary does not flip
    let toBuild: { u: Unit; q: 0 | 1 } | null = null;
    for (const u of units) {
      const h = u.level === 0 ? 1.5 : 0, hn = u.level <= 1 ? 3 : 0;
      const want: 0 | 1 | 2 = u.d < L.hero + h ? 0 : u.d < L.near + hn ? 1 : 2;
      // drawn now: the wanted level if it is built, else the next coarser one that is
      const have: 0 | 1 | 2 = want === 0 && u.lod[0] ? 0 : want <= 1 && u.lod[1] ? 1 : 2;
      // to build: the near level first (it is cheap), then the hero level; the nearest unit goes first
      const need: 0 | 1 | null = want <= 1 && !u.lod[1] ? 1 : want === 0 && !u.lod[0] ? 0 : null;
      if (need !== null && (!toBuild || u.d < toBuild.u.d)) toBuild = { u, q: need };
      if (have !== u.level || this.frame === 0) {
        u.level = have;
        if (u.lod[0]) u.lod[0].visible = have === 0;
        if (u.lod[1]) u.lod[1].visible = have === 1;
        this.showFar(u, have === 2);
      }
    }
    // one build a frame at most
    if (toBuild) {
      const { u, q } = toBuild;
      const g = this.make(u, q);
      g.visible = false;
      u.lod[q] = g;
      this.root.add(g);
    }
    // release what the camera has left behind
    if (this.frame % 30 === 0) {
      const byD = units.filter((u) => u.lod[0] || u.lod[1]).sort((a, b) => b.d - a.d);
      let nh = byD.filter((u) => u.lod[0]).length, nn = byD.filter((u) => u.lod[1]).length;
      for (const u of byD) {
        if (u.lod[0] && nh > L.keepHero && u.d > L.hero + 4) { this.drop(u, 0); nh--; }
        if (u.lod[1] && nn > L.keepNear && u.d > L.near + 8) { this.drop(u, 1); nn--; }
      }
    }
    this.frame++;
    this.stats.hero = units.filter((u) => u.level === 0).length;
    this.stats.near = units.filter((u) => u.level === 1).length;
  }

  /** for the tests and the sheets: where the claimed units are */
  debug() {
    return { ...this.stats, tier: this.tier, refused: refused.slice(), list: units.map((u) => ({ x: +u.cx.toFixed(2), z: +u.cz.toFixed(2), w: +u.spec.w.toFixed(2), type: u.spec.type, state: u.spec.state, level: u.level, d: +u.d.toFixed(1), n: [+u.M.elements[8].toFixed(3), +u.M.elements[10].toFixed(3)] })) };
  }
}
export const heroShopfronts = new HeroShopfronts();
if (typeof window !== 'undefined') (window as unknown as { __heroShopfronts?: HeroShopfronts }).__heroShopfronts = heroShopfronts;
