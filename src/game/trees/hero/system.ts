import * as THREE from 'three';
import { HERO_SPECIES } from './species/index';
import { sprayAtlas, LEAF_PROTOS, type HeroVariant } from './heroTree';
import { barkMaterial, leafMaterial, heroTexturesReady, setHeroTextureLimit, LEAF_ENV } from './materials';
import { buildLeafProto } from './leaves';
import { bakeImpostor, impostorMaterial, impostorQuad, type Impostor } from './impostor';
import { WIND } from './wind';
import { epiphyteMesh, type EpiphyteData } from './epiphytes';
import type { HeroSpecies } from './types';

// Hero trees in the game, opt-in (?herotrees=1, or localStorage zb.heroTrees = '1'; off by default).
//
// Levels, by distance from the camera (metres; per graphics tier, low / medium / high):
//   0 hero  < 35        unique tree grown for that spot in a worker; real compound leaves instanced
//                       (only the nearest 0 / 1 / 2 trees)
//   1 near  < 30/50/70  per-variant bark (twigs over 1.4 cm) + one baked spray card per shoot
//   2 mid   < 90/130/170 bark limbs over 5 cm + 0.7 cards per shoot, 1.4x larger
//   3 far   beyond      hemi-octahedral impostor (8 x 8 views) baked from level 1, one quad
// Each species has 3 / 4 / 6 variants (own seeds) shared by instancing; every placed tree takes a
// variant, its surveyed height (uniform scale), its own yaw and a slight tint, so neighbours differ.
// Textures per species: bark 4, leaves 3, spray atlas 2 (baked on the GPU at load), impostor 2.

export type HeroTier = 'low' | 'medium' | 'high';

export function heroTreesEnabled() {
  try {
    const q = new URLSearchParams(location.search).get('herotrees');
    if (q != null) return q === '1';
    return localStorage.getItem('zb.heroTrees') !== '0'; // on by default (its own low tier)
  } catch {
    return false;
  }
}

export interface HeroSpot {
  x: number;
  y: number;
  z: number;
  species: string;
  height: number;
  girth: number;
  yaw: number;
}

const TIER = {
  low: { variants: 3, heroes: 0, d1: 30, d2: 90, impCell: 128, spray: 512 },
  medium: { variants: 4, heroes: 1, d1: 50, d2: 130, impCell: 256, spray: 1024 },
  high: { variants: 6, heroes: 2, d1: 70, d2: 170, impCell: 256, spray: 1024 },
} as const;
const HERO_R = 35;

type VariantGeo = Pick<HeroVariant, 'bark' | 'cards' | 'treeH'> & { sk: { height: number; crownR: number } };
interface SpeciesSet {
  sp: HeroSpecies;
  variants: VariantGeo[];
  /** per variant, per level 1-2: bark and card instanced meshes */
  meshes: { bark: THREE.InstancedMesh; cards: THREE.InstancedMesh }[][];
  far: THREE.InstancedMesh;
  imp: Impostor;
  barkMat: ReturnType<typeof barkMaterial>;
  cardMat: ReturnType<typeof leafMaterial>;
  leafMat: ReturnType<typeof leafMaterial>;
  protos: THREE.BufferGeometry[];
  treeH: { value: number };
}

interface Tree {
  spot: HeroSpot;
  set: SpeciesSet;
  variant: number;
  scale: number;
  level: number;
  matrix: THREE.Matrix4;
  hero?: THREE.Group;
  heroPending?: boolean;
  seed: number;
}

export class HeroTreeSystem {
  readonly group = new THREE.Group();
  private sets = new Map<string, SpeciesSet>();
  private trees: Tree[] = [];
  private tier: (typeof TIER)[HeroTier];
  private worker: Worker | null = null;
  private jobs = new Map<number, Tree>();
  private jobId = 0;
  private lastCam = new THREE.Vector3(1e9, 0, 1e9);
  stats: Record<string, number | string> = {};

  constructor(private scene: THREE.Object3D, private renderer: THREE.WebGLRenderer, tier: HeroTier) {
    this.tier = TIER[tier];
    setHeroTextureLimit(tier === 'low' ? 1024 : 4096);
    this.group.name = 'heroTrees';
    scene.add(this.group);
  }

  async build(spots: HeroSpot[]) {
    const t0 = performance.now();
    const bySp = new Map<string, HeroSpot[]>();
    for (const s of spots) if (HERO_SPECIES[s.species]) (bySp.get(s.species) ?? bySp.set(s.species, []).get(s.species)!).push(s);
    for (const [id, list] of bySp) {
      const sp = HERO_SPECIES[id];
      const atlas = await sprayAtlas(sp, this.renderer, this.tier.spray);
      // the variants are grown and meshed in the worker, so the page never stalls on them
      const variants = await Promise.all(Array.from({ length: this.tier.variants }, (_, v) => this.variantInWorker(sp, 101 + v * 37, atlas)));
      const treeH = { value: variants[0].sk.height };
      const barkMat = barkMaterial(sp, treeH, this.renderer);
      const cardMat = leafMaterial(sp, treeH, this.renderer, atlas);
      const leafMat = leafMaterial(sp, treeH, this.renderer);
      const imp = bakeImpostor(this.renderer, variants[0].bark[0], variants[0].cards[0], atlas.albedo, new THREE.Color(sp.bark.ridge).multiplyScalar(0.8), { frames: 8, cell: this.tier.impCell });
      const counts = variants.map(() => 0);
      const assign = list.map((s, i) => {
        const v = Math.floor(hashXZ(s.x, s.z) * variants.length) % variants.length;
        counts[v]++;
        return { s, v, i };
      });
      const meshes = variants.map((vr, v) =>
        [0, 1].map((L) => {
          const bark = new THREE.InstancedMesh(vr.bark[L], barkMat.material, Math.max(1, counts[v]));
          bark.customDepthMaterial = barkMat.depth;
          const cards = new THREE.InstancedMesh(vr.cards[L], cardMat.material, Math.max(1, counts[v]));
          cards.customDepthMaterial = cardMat.depth;
          for (const m of [bark, cards]) {
            m.castShadow = m.receiveShadow = true;
            m.count = 0;
            m.name = `heroTree:${id}:v${v}:L${L + 1}`;
            m.userData.heroTrees = true;
            this.group.add(m);
          }
          return { bark, cards };
        }),
      );
      const far = new THREE.InstancedMesh(impostorQuad(), impostorMaterial(imp), list.length);
      far.count = 0;
      far.frustumCulled = false;
      far.name = `heroTree:${id}:far`;
      far.userData.heroTrees = true;
      this.group.add(far);
      const protos = Array.from({ length: LEAF_PROTOS }, (_, p) => buildLeafProto(sp, 1000 + p * 7, { rows: p < 1 ? 3 : 2 }));
      const set: SpeciesSet = { sp, variants, meshes, far, imp, barkMat, cardMat, leafMat, protos, treeH };
      this.sets.set(id, set);
      for (const { s, v } of assign) {
        const vr = variants[v];
        const scale = s.height / vr.sk.height;
        const m = new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw), new THREE.Vector3(scale, scale, scale));
        this.trees.push({ spot: s, set, variant: v, scale, level: -1, matrix: m, seed: Math.floor(hashXZ(s.z, s.x) * 1e6) });
      }
      // bounding spheres over every possible instance, so frustum culling never drops a level
      for (let v = 0; v < variants.length; v++)
        for (const L of [0, 1]) {
          const mine = this.trees.filter((t) => t.set === set && t.variant === v);
          for (const mm of [meshes[v][L].bark, meshes[v][L].cards]) {
            mine.forEach((t, i) => mm.setMatrixAt(i, t.matrix));
            mm.count = mine.length;
            mm.computeBoundingSphere();
            mm.count = 0;
          }
        }
    }
    await heroTexturesReady();
    this.stats.buildMs = Math.round(performance.now() - t0);
    this.stats.trees = this.trees.length;
    this.stats.memoryMB = +this.memory().toFixed(1);
    console.info(`[heroTrees] ${this.trees.length} trees, ${this.sets.size} species, built in ${this.stats.buildMs} ms, ~${this.stats.memoryMB} MB GPU`);
  }

  /** GPU memory estimate: geometry of every variant and level, textures with mips */
  memory() {
    let bytes = 0;
    const geo = (g: THREE.BufferGeometry) => {
      for (const a of Object.values(g.attributes)) bytes += (a as THREE.BufferAttribute).array.byteLength;
      if (g.index) bytes += g.index.array.byteLength;
    };
    for (const s of this.sets.values()) {
      for (const v of s.variants) [...v.bark, ...v.cards].forEach(geo);
      s.protos.forEach(geo);
      const px = (w: number, h: number) => w * h * 4 * 1.33;
      const B = (s.barkMat.material.map!.image as { width: number } | undefined)?.width ?? 2048;
      bytes += px(B, B) * 3 + px(1024, 1024) * 4; // bark set + cover + leaflet atlas (3)
      const A = s.cardMat.material.map!.image as { width: number; height: number };
      bytes += px(A.width, A.height) * 2;
      const I = s.imp.albedo.image as { width: number; height: number };
      bytes += px(I.width, I.height) * 2;
    }
    for (const t of this.trees) if (t.hero) t.hero.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) geo(m.geometry); });
    return bytes / 1048576;
  }

  update(cam: THREE.Vector3, time: number) {
    WIND.uTime.value = time;
    if (cam.distanceToSquared(this.lastCam) < 1) return;
    this.lastCam.copy(cam);
    const T = this.tier;
    // levels with 10 % hysteresis
    const byDist = this.trees.map((t) => ({ t, d: Math.hypot(t.spot.x - cam.x, t.spot.z - cam.z, (t.spot.y + 6) - cam.y) }));
    for (const { t, d } of byDist) {
      const h = (x: number, lv: number) => (t.level >= lv ? x * 1.1 : x);
      t.level = d < h(T.d1, 2) ? 1 : d < h(T.d2, 3) ? 2 : 3;
    }
    // hero slots: the nearest trees within HERO_R
    if (T.heroes > 0) {
      const near = byDist.filter((e) => e.d < HERO_R).sort((a, b) => a.d - b.d).slice(0, T.heroes).map((e) => e.t);
      for (const t of this.trees) {
        if (near.includes(t)) {
          if (t.hero) t.level = 0;
          else if (!t.heroPending) this.requestHero(t);
        } else if (t.hero) {
          this.group.remove(t.hero);
          t.hero.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
          t.hero = undefined;
        }
      }
    }
    // rebuild the instance lists
    for (const s of this.sets.values()) {
      const n = s.meshes.map((lv) => lv.map(() => 0));
      let nf = 0;
      for (const t of this.trees) {
        if (t.set !== s) continue;
        if (t.level === 1 || t.level === 2) {
          const L = t.level - 1;
          const k = n[t.variant][L]++;
          s.meshes[t.variant][L].bark.setMatrixAt(k, t.matrix);
          s.meshes[t.variant][L].cards.setMatrixAt(k, t.matrix);
        } else if (t.level === 3) s.far.setMatrixAt(nf++, t.matrix);
      }
      s.meshes.forEach((lv, v) =>
        lv.forEach((m, L) => {
          for (const mm of [m.bark, m.cards]) {
            mm.count = n[v][L];
            mm.instanceMatrix.needsUpdate = true;
          }
        }),
      );
      s.far.count = nf;
      s.far.instanceMatrix.needsUpdate = true;
    }
  }

  private variantWaits = new Map<number, (d: VariantMsg) => void>();
  private ensureWorker() {
    if (!this.worker) {
      this.worker = new Worker(new URL('./heroWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e) => {
        if (e.data.kind === 'variant') {
          const f = this.variantWaits.get(e.data.id);
          this.variantWaits.delete(e.data.id);
          f?.(e.data);
        } else this.onHero(e.data);
      };
    }
    return this.worker;
  }

  /** a variant's near and mid levels, built in the worker; the main thread only wraps the arrays */
  private variantInWorker(sp: HeroSpecies, seed: number, atlas: { cols: number; rows: number; size: number }): Promise<Pick<HeroVariant, 'bark' | 'cards' | 'treeH'> & { sk: { height: number; crownR: number } }> {
    const w = this.ensureWorker();
    const id = ++this.jobId;
    return new Promise((res) => {
      this.variantWaits.set(id, (d) => {
        const geo = (p: PackedGeo) => {
          const g = new THREE.BufferGeometry();
          for (const [k, a] of Object.entries(p)) if (k !== 'index') g.setAttribute(k, new THREE.BufferAttribute(a.array as Float32Array, a.itemSize));
          g.setIndex(new THREE.BufferAttribute(p.index.array as Uint32Array, 1));
          g.computeBoundingSphere();
          return g;
        };
        const [b1, b2, c1, c2] = d.geos.map(geo);
        res({ bark: [b1, b2], cards: [c1, c2], treeH: { value: d.height }, sk: { height: d.height, crownR: d.crownR } });
      });
      w.postMessage({ id, kind: 'variant', species: sp.id, seed, height: sp.height, girth: sp.girth, atlas: { cols: atlas.cols, rows: atlas.rows, size: atlas.size } });
    });
  }

  private requestHero(t: Tree) {
    this.ensureWorker();
    t.heroPending = true;
    const id = ++this.jobId;
    this.jobs.set(id, t);
    this.worker!.postMessage({ id, kind: 'hero', species: t.set.sp.id, seed: t.seed, height: t.spot.height, girth: t.spot.girth });
  }

  private onHero(d: { id: number; bark: Record<string, Float32Array | Uint32Array | Uint16Array>; sets: { matrices: Float32Array; wind: Float32Array; color: Float32Array; ao: Float32Array; count: number }[]; epi: EpiphyteData; ms: number }) {
    const t = this.jobs.get(d.id);
    this.jobs.delete(d.id);
    if (!t) return;
    t.heroPending = false;
    const s = t.set;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.bark.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(d.bark.normal, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(d.bark.uv, 2));
    g.setAttribute('windA', new THREE.BufferAttribute(d.bark.windA, 4));
    g.setAttribute('info', new THREE.BufferAttribute(d.bark.info, 4));
    g.setIndex(new THREE.BufferAttribute(d.bark.index, 1));
    g.computeBoundingSphere();
    const grp = new THREE.Group();
    grp.name = 'heroTree:hero';
    // the hero is grown at the surveyed height: no scale, own yaw
    grp.position.set(t.spot.x, t.spot.y, t.spot.z);
    grp.rotation.y = t.spot.yaw;
    const bark = new THREE.Mesh(g, s.barkMat.material);
    bark.customDepthMaterial = s.barkMat.depth;
    bark.castShadow = bark.receiveShadow = true;
    grp.add(bark);
    d.sets.forEach((set, p) => {
      const pg = s.protos[p].clone();
      pg.setAttribute('windA', new THREE.InstancedBufferAttribute(set.wind, 4));
      pg.setAttribute('leafAO', new THREE.InstancedBufferAttribute(set.ao, 1));
      const im = new THREE.InstancedMesh(pg, s.leafMat.material, set.count);
      (im.instanceMatrix.array as Float32Array).set(set.matrices);
      im.instanceColor = new THREE.InstancedBufferAttribute(set.color, 3);
      im.customDepthMaterial = s.leafMat.depth;
      im.castShadow = im.receiveShadow = true;
      im.frustumCulled = false;
      grp.add(im);
    });
    if (d.epi.count) grp.add(epiphyteMesh(d.epi, s.treeH));
    grp.userData.heroTrees = true;
    t.hero = grp;
    this.group.add(grp);
    this.lastCam.set(1e9, 0, 1e9); // re-run the level pass
    this.stats.lastHeroMs = d.ms;
  }

  /** blue hour / night: less light through the leaves (the sky is the only light) */
  setNight(night: boolean) {
    LEAF_ENV.uTransmit.value = night ? 0.2 : 1;
  }
}

type PackedGeo = Record<string, { array: ArrayLike<number>; itemSize: number }>;
interface VariantMsg {
  id: number;
  kind: 'variant';
  height: number;
  crownR: number;
  geos: PackedGeo[];
}

function hashXZ(x: number, z: number) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

// ---- engine hook: the city build registers spots, the engine's frame ticks the system
let pending: HeroSpot[] | null = null;
let system: HeroTreeSystem | null = null;
let starting = false;
export function registerHeroSpots(spots: HeroSpot[]) {
  pending = spots;
}
export function heroTreesTick(scene: THREE.Scene, renderer: THREE.WebGLRenderer, cam: THREE.Vector3, time: number, tier: HeroTier) {
  if (system) {
    system.update(cam, time);
    return;
  }
  if (!pending || starting) return;
  starting = true;
  const s = new HeroTreeSystem(scene, renderer, tier);
  const spots = pending;
  pending = null;
  s.build(spots).then(() => {
    system = s;
    (window as unknown as { __heroTrees: HeroTreeSystem }).__heroTrees = s;
  }).catch((e) => console.error('[heroTrees]', e));
}
export function heroTreesSetNight(night: boolean) {
  system?.setNight(night);
}
