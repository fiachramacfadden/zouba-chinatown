import * as THREE from 'three';
import { HERO_SPECIES } from './species/index';
import { sprayAtlas, leafCardAtlas, LEAF_PROTOS, type HeroVariant } from './heroTree';
import { barkMaterial, leafMaterial, heroTexturesReady, setHeroTextureLimit, heroTextureBytes, LEAF_ENV } from './materials';
import { buildLeafProto } from './leaves';
import { leafCardProto, type LeafCardAtlas } from './cards';
import { bakeImpostor, impostorMaterial, impostorQuad, type Impostor } from './impostor';
import { WIND } from './wind';
import { epiphyteGeometry, epiphyteMaterial, type EpiphyteData } from './epiphytes';
import { fadeIn, fadeOut } from './fade';
import { treeLitter, litterGeometry, litterMaterial, type LitterGround, type TreeLitter } from './litter';
import type { HeroSpecies } from './types';

// Hero trees in the game: on by default (?herotrees=0, or localStorage zb.heroTrees = '0', turns them off).
//
// Levels, by distance from the camera (metres; per graphics tier, low / medium / high):
//   0 hero  < -/24/30   the tree's own variant at full detail: every limb, modelled leaves low in
//                       the crown, one baked card per leaf above (nearest 0 / 1 / 2 trees)
//   1 near  < 25/45/60  variant bark (limbs over 4 cm) + one baked spray card per shoot + ferns
//   2 mid   < 80/120/160 bark limbs over 7 cm + 0.7 cards per shoot, 1.4x larger
//   3 far   beyond      hemi-octahedral impostor (8 x 8 views) baked from that variant's level 1
// Every level of a tree is built from the same skeleton (the variant's seed), so a change of level
// only adds or removes detail, never moves a branch. Changes are dissolved over FADE_S seconds with
// a screen-space dither (fade.ts): both levels drawn, each pixel kept by exactly one of them.
// Shadows: only trees inside the sun's shadow box cast, at level 1 geometry within castNear (the
// hero casts through its own level 1, which has the same limbs and the same shoots) and level 2
// beyond, so the shadow map never draws hero leaves. Instances are culled against the view frustum on the CPU each frame.

export type HeroTier = 'low' | 'medium' | 'high';

/**
 * Which street-tree drawer the switch selects: ?herotrees=1 (or localStorage zb.heroTrees = '1')
 * draws the Blender-built trees (src/game/trees/baked); ?herotrees=proc the earlier procedural hero
 * trees; ?herotrees=0 the survey-tree batches. No setting: the Blender trees.
 */
export function heroTreesMode(): 'off' | 'baked' | 'proc' {
  try {
    // on by default in the combined build (the Blender trees); ?herotrees=0 for the survey batches
    const q = new URLSearchParams(location.search).get('herotrees') ?? localStorage.getItem('zb.heroTrees') ?? '1';
    return q === '1' || q === 'baked' ? 'baked' : q === 'proc' ? 'proc' : 'off';
  } catch {
    return 'off';
  }
}
export function heroTreesEnabled() {
  return heroTreesMode() === 'proc';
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

export const HERO_TIERS = {
  low: { variants: 3, heroes: 0, heroR: 0, heroCache: 0, d1: 25, d2: 80, impCell: 80, spray: 512, leafCard: 512, shadowR: 52, castNear: 0 },
  medium: { variants: 4, heroes: 1, heroR: 24, heroCache: 2, d1: 45, d2: 120, impCell: 112, spray: 1024, leafCard: 1024, shadowR: 66, castNear: 30 },
  high: { variants: 6, heroes: 2, heroR: 30, heroCache: 3, d1: 60, d2: 160, impCell: 128, spray: 1024, leafCard: 1024, shadowR: 76, castNear: 40 },
} as const;
/** seconds a change of level takes to dissolve */
export const FADE_S = 0.6;

type VariantGeo = Pick<HeroVariant, 'bark' | 'cards' | 'treeH'> & { sk: { height: number; crownR: number }; epi: EpiphyteData; seed: number };

/** a part drawn instanced: one mesh for the camera (culled per instance), one for the shadow map */
interface Part {
  draw: THREE.InstancedMesh;
  cast: THREE.InstancedMesh;
  tris: number;
}

/** hero geometry of one variant, shared by every tree of that variant at level 0 */
interface HeroGeo {
  bark: THREE.BufferGeometry;
  real: { geo: THREE.BufferGeometry; m: THREE.InstancedBufferAttribute; c: THREE.InstancedBufferAttribute; count: number }[];
  card: { geo: THREE.BufferGeometry; m: THREE.InstancedBufferAttribute; c: THREE.InstancedBufferAttribute; count: number }[];
  tris: number;
  lastUsed: number;
}

interface SpeciesSet {
  sp: HeroSpecies;
  variants: VariantGeo[];
  /** per variant, per level 1-2: bark and cards */
  parts: { bark: Part; cards: Part }[][];
  /** per variant: the ferns (levels 0 and 1) */
  ferns: Part[];
  /** per variant: the far impostor */
  fars: THREE.InstancedMesh[];
  imps: Impostor[];
  barkMat: ReturnType<typeof barkMaterial>;
  cardMat: ReturnType<typeof leafMaterial>;
  protos: THREE.BufferGeometry[];
  leafAtlas: LeafCardAtlas | null;
  cardProtos: THREE.BufferGeometry[];
  treeH: { value: number };
  heroes: Map<number, HeroGeo | 'pending'>;
  /** fallen leaves of the trees near the camera, one mesh per species */
  litter: { mesh: THREE.InstancedMesh | null; geo: THREE.BufferGeometry; mat: THREE.Material; key: string };
}

interface HeroInst {
  group: THREE.Group;
  fade: { value: number };
  mats: THREE.Material[];
  variant: number;
}

interface Tree {
  spot: HeroSpot;
  set: SpeciesSet;
  variant: number;
  scale: number;
  matrix: THREE.Matrix4;
  /** bounding sphere for culling (world) */
  centre: THREE.Vector3;
  radius: number;
  dist: number;
  level: number;
  /** the level being dissolved out (-1 none) and the progress 0..1 */
  prev: number;
  t: number;
  hero?: HeroInst;
  litter?: TreeLitter;
}

/** litter is drawn for trees nearer than this (m); it dissolves in over the last LITTER_FADE m */
const LITTER_R = 40, LITTER_FADE = 8;

const _frustum = new THREE.Frustum();
const _pv = new THREE.Matrix4();
const _sphere = new THREE.Sphere();

export class HeroTreeSystem {
  readonly group = new THREE.Group();
  private sets = new Map<string, SpeciesSet>();
  private trees: Tree[] = [];
  private tier: (typeof HERO_TIERS)[HeroTier];
  private worker: Worker | null = null;
  private jobs = new Map<number, { set: SpeciesSet; variant: number }>();
  private waits = new Map<number, (d: unknown) => void>();
  private jobId = 0;
  private first = true;
  private lastTime = 0;
  stats: Record<string, number | string> = {};

  constructor(private scene: THREE.Object3D, private renderer: THREE.WebGLRenderer, tier: HeroTier) {
    this.tier = HERO_TIERS[tier];
    // bark sets are 2048 px for 0.8 m of bark: kept whole on high, drawn down to 1024 on medium (still
    // ~1.3 px per mm on the hero at arm's length) and to 512 on low (no hero there)
    setHeroTextureLimit(tier === 'low' ? 512 : tier === 'medium' ? 1024 : 2048);
    this.group.name = 'heroTrees';
    scene.add(this.group);
  }

  private part(geo: THREE.BufferGeometry, mat: { material: THREE.Material; depth: THREE.Material }, n: number, name: string): Part {
    const mk = (cast: boolean) => {
      // own attribute set per mesh (so each has its own aFade), sharing the vertex buffers
      const g = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
      g.setIndex(geo.index);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
      g.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n)).fill(1), 1));
      const m = new THREE.InstancedMesh(g, mat.material, Math.max(1, n));
      m.customDepthMaterial = mat.depth as THREE.MeshDepthMaterial;
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      m.name = `${name}:${cast ? 'cast' : 'draw'}`;
      m.userData.heroTrees = true;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (cast) {
        // drawn into the shadow map only: the camera passes see no instances
        m.castShadow = true;
        m.receiveShadow = false;
        let keep = 0;
        m.onBeforeRender = () => {
          keep = m.count;
          m.count = 0;
        };
        m.onAfterRender = () => {
          m.count = keep;
        };
      } else {
        m.castShadow = false;
        m.receiveShadow = true;
      }
      this.group.add(m);
      return m;
    };
    return { draw: mk(false), cast: mk(true), tris: (geo.index ? geo.index.count : geo.attributes.position.count) / 3 };
  }

  async build(spots: HeroSpot[]) {
    const t0 = performance.now();
    const bySp = new Map<string, HeroSpot[]>();
    for (const s of spots) if (HERO_SPECIES[s.species]) (bySp.get(s.species) ?? bySp.set(s.species, []).get(s.species)!).push(s);
    for (const [id, list] of bySp) {
      const sp = HERO_SPECIES[id];
      const atlas = await sprayAtlas(sp, this.renderer, this.tier.spray);
      const leafAtlas = this.tier.heroes > 0 ? await leafCardAtlas(sp, this.renderer, this.tier.leafCard) : null;
      // the variants are grown and meshed in the worker, so the page never stalls on them
      const variants = await Promise.all(Array.from({ length: this.tier.variants }, (_, v) => this.variantInWorker(sp, 101 + v * 37, atlas)));
      const treeH = { value: variants[0].sk.height };
      const barkMat = barkMaterial(sp, treeH, this.renderer, { fade: 'attr' });
      const cardMat = leafMaterial(sp, treeH, this.renderer, atlas, { fade: 'attr' });
      const fernMat = epiphyteMaterial(treeH);
      // one impostor per variant, so the far level keeps that tree's own silhouette
      const imps = variants.map((vr) => bakeImpostor(this.renderer, vr.bark[0], vr.cards[0], atlas.albedo, new THREE.Color(sp.bark.ridge).multiplyScalar(0.8), { frames: 8, cell: this.tier.impCell }));
      const counts = variants.map(() => 0);
      const assign = list.map((s) => {
        const v = Math.floor(hashXZ(s.x, s.z) * variants.length) % variants.length;
        counts[v]++;
        return { s, v };
      });
      const parts = variants.map((vr, v) =>
        [0, 1].map((L) => ({
          bark: this.part(vr.bark[L], barkMat, counts[v], `heroTree:${id}:v${v}:L${L + 1}:bark`),
          cards: this.part(vr.cards[L], cardMat, counts[v], `heroTree:${id}:v${v}:L${L + 1}:cards`),
        })),
      );
      const ferns = variants.map((vr, v) => this.part(epiphyteGeometry(vr.epi), fernMat, counts[v], `heroTree:${id}:v${v}:ferns`));
      // the far level: one mesh per variant (each its own impostor atlas)
      const fars = imps.map((imp, v) => {
        const g = impostorQuad(counts[v]);
        const m = new THREE.InstancedMesh(g, impostorMaterial(imp), Math.max(1, counts[v]));
        m.count = 0;
        m.visible = false;
        m.frustumCulled = false;
        m.name = `heroTree:${id}:v${v}:far`;
        m.userData.heroTrees = true;
        this.group.add(m);
        return m;
      });
      const protos = Array.from({ length: LEAF_PROTOS }, (_, p) => buildLeafProto(sp, 1000 + p * 7, { rows: p < 1 ? 3 : 2 }));
      const cardProtos = leafAtlas ? leafAtlas.cells.map((c, p) => leafCardProto(c, p)) : [];
      const set: SpeciesSet = { sp, variants, parts, ferns, fars, imps, barkMat, cardMat, protos, leafAtlas, cardProtos, treeH, heroes: new Map(), litter: { mesh: null, geo: litterGeometry(), mat: litterMaterial(sp, this.renderer), key: '' } };
      this.sets.set(id, set);
      for (const { s, v } of assign) {
        const vr = variants[v];
        const scale = s.height / vr.sk.height;
        const m = new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw), new THREE.Vector3(scale, scale, scale));
        const H = vr.sk.height * scale, R = vr.sk.crownR * scale;
        this.trees.push({ spot: s, set, variant: v, scale, matrix: m, centre: new THREE.Vector3(s.x, s.y + H * 0.55, s.z), radius: Math.hypot(R * 1.15, H * 0.55), dist: 1e9, level: -1, prev: -1, t: 1 });
      }
    }
    await heroTexturesReady();
    this.stats.buildMs = Math.round(performance.now() - t0);
    this.stats.trees = this.trees.length;
    this.stats.memoryMB = +this.memory().toFixed(1);
    console.info(`[heroTrees] ${this.trees.length} trees, ${this.sets.size} species, built in ${this.stats.buildMs} ms, ~${this.stats.memoryMB} MB GPU`);
  }

  /** GPU memory estimate: geometry of every variant and level, live heroes, textures with mips */
  memory() {
    let bytes = 0;
    const seen = new Set<THREE.BufferAttribute | THREE.InterleavedBufferAttribute>();
    const geo = (g: THREE.BufferGeometry) => {
      for (const a of [...Object.values(g.attributes), ...(g.index ? [g.index] : [])]) {
        if (seen.has(a)) continue;
        seen.add(a);
        bytes += ((a as THREE.BufferAttribute).array as ArrayLike<number> & { byteLength: number }).byteLength;
      }
    };
    const px = (w: number, h: number) => w * h * 4 * 1.33;
    // the loaded textures (bark sets, cover masks, leaflet atlases) as they sit on the GPU
    bytes += heroTextureBytes();
    for (const s of this.sets.values()) {
      for (const v of s.variants) [...v.bark, ...v.cards].forEach(geo);
      s.protos.forEach(geo);
      s.cardProtos.forEach(geo);
      const A = s.cardMat.material.map!.image as { width: number; height: number };
      bytes += px(A.width, A.height) * 2;
      if (s.leafAtlas) {
        const L = s.leafAtlas.albedo.image as { width: number; height: number };
        bytes += px(L.width, L.height) * 2;
      }
      for (const imp of s.imps) {
        const I = imp.albedo.image as { width: number; height: number };
        bytes += px(I.width, I.height) * 2;
      }
      for (const h of s.heroes.values()) {
        if (h === 'pending') continue;
        geo(h.bark);
        for (const r of [...h.real, ...h.card]) {
          geo(r.geo);
          bytes += r.m.array.byteLength + r.c.array.byteLength;
        }
      }
    }
    return bytes / 1048576;
  }

  update(camera: THREE.Camera, time: number) {
    WIND.uTime.value = time;
    const dt = this.first ? 1 : Math.min(0.25, Math.max(0, time - this.lastTime));
    this.lastTime = time;
    const cam = camera.getWorldPosition(new THREE.Vector3());
    camera.updateMatrixWorld();
    _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_pv);
    const T = this.tier;
    // 1. target levels (10 % hysteresis), hero slots
    for (const t of this.trees) t.dist = Math.hypot(t.spot.x - cam.x, t.spot.z - cam.z, t.centre.y - cam.y);
    const want = new Map<Tree, number>();
    for (const t of this.trees) {
      const cur = t.level;
      const h = (x: number, lv: number) => (cur >= 0 && cur < lv ? x * 1.1 : x);
      want.set(t, t.dist < h(T.d1, 2) ? 1 : t.dist < h(T.d2, 3) ? 2 : 3);
    }
    if (T.heroes > 0) {
      const byD = this.trees.filter((t) => t.dist < T.heroR * 1.7).sort((a, b) => a.dist - b.dist);
      // prefetch: the hero geometry of the variants coming up is built before it is needed
      for (const t of byD.slice(0, T.heroCache)) if (!t.set.heroes.has(t.variant)) this.requestHero(t.set, t.variant);
      let slots = T.heroes;
      for (const t of byD) {
        if (slots <= 0) break;
        const hr = t.level === 0 ? T.heroR * 1.1 : T.heroR;
        if (t.dist >= hr) continue;
        const g = t.set.heroes.get(t.variant);
        if (g && g !== 'pending') {
          want.set(t, 0);
          slots--;
        }
      }
    }
    // 2. start or advance the dissolves
    for (const t of this.trees) {
      const w = want.get(t)!;
      if (this.first || t.level < 0) {
        t.level = w;
        t.prev = -1;
        t.t = 1;
      } else if (w !== t.level) {
        if (t.prev === w) {
          // turning back half-way: run the same dissolve backwards
          t.prev = t.level;
          t.t = 1 - t.t;
        } else {
          t.prev = t.level;
          t.t = 0;
        }
        t.level = w;
      }
      if (t.prev >= 0) {
        t.t += dt / FADE_S;
        if (t.t >= 1) {
          t.t = 1;
          t.prev = -1;
        }
      }
    }
    this.first = false;
    // 3. hero objects: live for trees at level 0 (or dissolving from it)
    for (const t of this.trees) {
      const needs = t.level === 0 || t.prev === 0;
      if (needs && !t.hero) t.hero = this.heroInst(t);
      else if (!needs && t.hero) {
        this.group.remove(t.hero.group);
        t.hero.mats.forEach((m) => m.dispose());
        t.hero = undefined;
      }
      if (t.hero) t.hero.fade.value = t.level === 0 ? (t.prev >= 0 ? fadeIn(t.t) : 1) : fadeOut(t.t);
    }
    this.evictHeroes(time);
    // 4. instance lists
    let tris = 0, castTris = 0, calls = 0, inView = 0;
    for (const s of this.sets.values()) {
      const fars = s.fars;
      const nD = s.parts.map((lv) => lv.map(() => 0)), nC = s.parts.map((lv) => lv.map(() => 0));
      const nFD = s.ferns.map(() => 0), nFC = s.ferns.map(() => 0), nFar = fars.map(() => 0);
      const put = (m: THREE.InstancedMesh, k: number, mat: THREE.Matrix4, f: number) => {
        m.setMatrixAt(k, mat);
        (m.geometry.attributes.aFade as THREE.InstancedBufferAttribute).setX(k, f);
      };
      for (const t of this.trees) {
        if (t.set !== s) continue;
        _sphere.set(t.centre, t.radius);
        const vis = _frustum.intersectsSphere(_sphere);
        if (vis) inView++;
        const casts = t.dist < T.shadowR + t.radius;
        const entries: [number, number][] = [[t.level, t.prev >= 0 ? fadeIn(t.t) : 1]];
        if (t.prev >= 0) entries.push([t.prev, fadeOut(t.t)]);
        const v = t.variant;
        // camera: levels 1-2 instanced, 3 the impostor (level 0 is the hero object)
        if (vis)
          for (const [lv, f] of entries) {
            if (lv === 1 || lv === 2) {
              const L = lv - 1, k = nD[v][L]++;
              put(s.parts[v][L].bark.draw, k, t.matrix, f);
              put(s.parts[v][L].cards.draw, k, t.matrix, f);
            } else if (lv === 3) put(fars[v], nFar[v]++, t.matrix, f);
          }
        // ferns at levels 0 and 1 (the hero's ferns are these)
        const fernF = fernFade(entries);
        if (fernF > 0 && vis) put(s.ferns[v].draw, nFD[v]++, t.matrix, fernF);
        if (fernF > 0 && casts) put(s.ferns[v].cast, nFC[v]++, t.matrix, fernF);
        // shadow map: level 0 casts through level 1; level 3 never casts (outside the shadow box)
        if (casts) {
          const ce = new Map<number, number>();
          // the hero casts through level 1; past castNear every tree casts with level 2 (a 1024 px
          // shadow map over 90 m cannot tell the two apart; on low that is every tree)
          const near = t.dist < T.castNear;
          for (const [lv, f] of entries) {
            const cl = lv === 3 ? 3 : near && lv <= 1 ? 1 : 2;
            if (cl === 3) continue;
            // a dissolve between hero and level 1 is the same caster: draw it whole
            ce.set(cl, ce.has(cl) ? 1 : f);
          }
          for (const [cl, f] of ce) {
            const L = cl - 1, k = nC[v][L]++;
            put(s.parts[v][L].bark.cast, k, t.matrix, f);
            put(s.parts[v][L].cards.cast, k, t.matrix, f);
          }
        }
      }
      const fin = (m: THREE.InstancedMesh, n: number, ptris: number, cast: boolean) => {
        m.count = n;
        m.visible = n > 0;
        if (n > 0) {
          m.instanceMatrix.needsUpdate = true;
          (m.geometry.attributes.aFade as THREE.InstancedBufferAttribute).needsUpdate = true;
          if (cast) castTris += n * ptris;
          else {
            tris += n * ptris;
            calls++;
          }
        }
      };
      s.parts.forEach((lv, v) =>
        lv.forEach((p, L) => {
          for (const q of [p.bark, p.cards]) {
            fin(q.draw, nD[v][L], q.tris, false);
            fin(q.cast, nC[v][L], q.tris, true);
          }
        }),
      );
      s.ferns.forEach((p, v) => {
        fin(p.draw, nFD[v], p.tris, false);
        fin(p.cast, nFC[v], p.tris, true);
      });
      fars.forEach((m, v) => fin(m, nFar[v], 2, false));
    }
    // fallen leaves under the trees near the camera
    for (const s of this.sets.values()) tris += this.updateLitter(s);
    // heroes (drawn whole: the hero group is not culled per leaf)
    let heroes = 0;
    for (const t of this.trees) {
      if (!t.hero) continue;
      const g = t.set.heroes.get(t.hero.variant) as HeroGeo;
      _sphere.set(t.centre, t.radius);
      const vis = _frustum.intersectsSphere(_sphere);
      t.hero.group.visible = vis;
      if (vis) {
        tris += g.tris;
        calls += t.hero.group.children.length;
        heroes++;
      }
    }
    this.stats.tris = Math.round(tris);
    this.stats.shadowTris = Math.round(castTris);
    this.stats.calls = calls;
    this.stats.heroes = heroes;
    this.stats.inView = inView;
    this.stats.fading = this.trees.filter((t) => t.prev >= 0).length;
  }

  /** rebuilds the species' litter mesh when the set of near trees changes; returns its triangles */
  private updateLitter(s: SpeciesSet) {
    const near = this.trees.filter((t) => t.set === s && t.dist < LITTER_R + t.radius * 0.5);
    for (const t of near)
      if (!t.litter) {
        const R = s.variants[t.variant].sk.crownR * t.scale;
        t.litter = treeLitter(s.sp, t.spot.x, t.spot.z, R, Math.floor(hashXZ(t.spot.x, t.spot.z) * 1e6), heroGround ?? { y: () => t.spot.y, road: () => false });
      }
    const key = near.map((t) => this.trees.indexOf(t)).join(',');
    const L = s.litter;
    const total = near.reduce((a, t) => a + t.litter!.count, 0);
    if (key !== L.key) {
      L.key = key;
      if (!L.mesh || (L.mesh.instanceMatrix.count < total)) {
        if (L.mesh) {
          this.group.remove(L.mesh);
          L.mesh.dispose();
        }
        const cap = Math.max(64, Math.ceil(total * 1.3));
        const g = new THREE.BufferGeometry();
        for (const [k, a] of Object.entries(L.geo.attributes)) g.setAttribute(k, a);
        g.setIndex(L.geo.index);
        g.setAttribute('aDry', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1));
        g.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1));
        g.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1));
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
        L.mesh = new THREE.InstancedMesh(g, L.mat, cap);
        L.mesh.name = `heroTree:${s.sp.id}:litter`;
        L.mesh.userData.heroTrees = true;
        L.mesh.frustumCulled = false;
        L.mesh.castShadow = false;
        L.mesh.receiveShadow = true;
        this.group.add(L.mesh);
      }
      const m = L.mesh;
      const A = m.instanceMatrix.array as Float32Array;
      const dry = m.geometry.attributes.aDry as THREE.InstancedBufferAttribute, cell = m.geometry.attributes.aCell as THREE.InstancedBufferAttribute;
      let o = 0;
      for (const t of near) {
        const l = t.litter!;
        A.set(l.matrices, o * 16);
        (dry.array as Float32Array).set(l.dry, o);
        (cell.array as Float32Array).set(l.cell, o);
        o += l.count;
      }
      m.count = o;
      m.instanceMatrix.needsUpdate = dry.needsUpdate = cell.needsUpdate = true;
    }
    if (!L.mesh) return 0;
    // the dissolve by distance, per tree
    const fade = L.mesh.geometry.attributes.aFade as THREE.InstancedBufferAttribute;
    let o = 0;
    for (const t of near) {
      const f = fadeIn((LITTER_R + t.radius * 0.5 - t.dist) / LITTER_FADE);
      (fade.array as Float32Array).fill(f, o, o + t.litter!.count);
      o += t.litter!.count;
    }
    fade.needsUpdate = true;
    L.mesh.visible = o > 0;
    return o * 4;
  }

  /** the hero object of a tree: shared variant geometry, own materials (own dissolve) */
  private heroInst(t: Tree): HeroInst {
    const s = t.set;
    const g = s.heroes.get(t.variant) as HeroGeo;
    g.lastUsed = this.lastTime;
    const fade = { value: 0 };
    const bm = barkMaterial(s.sp, s.treeH, this.renderer, { fade: 'uni', fadeU: fade });
    const lm = leafMaterial(s.sp, s.treeH, this.renderer, undefined, { fade: 'uni', fadeU: fade });
    const cm = s.leafAtlas ? leafMaterial(s.sp, s.treeH, this.renderer, s.leafAtlas, { perLeaf: true, fade: 'uni', fadeU: fade }) : lm;
    const grp = new THREE.Group();
    grp.name = 'heroTree:hero';
    grp.matrixAutoUpdate = false;
    grp.matrix.copy(t.matrix);
    grp.userData.heroTrees = true;
    const bark = new THREE.Mesh(g.bark, bm.material);
    bark.castShadow = false; // the tree's level 1 casts its shadow
    bark.receiveShadow = true;
    bark.frustumCulled = false;
    grp.add(bark);
    for (const [list, mat] of [[g.real, lm], [g.card, cm]] as const)
      for (const r of list) {
        if (!r.count) continue;
        const im = new THREE.InstancedMesh(r.geo, mat.material, r.count);
        im.instanceMatrix = r.m;
        im.instanceColor = r.c;
        im.castShadow = false;
        im.receiveShadow = true;
        im.frustumCulled = false;
        grp.add(im);
      }
    this.group.add(grp);
    grp.updateMatrixWorld(true);
    return { group: grp, fade, mats: [bm.material, bm.depth, lm.material, lm.depth, cm.material, cm.depth], variant: t.variant };
  }

  private evictHeroes(time: number) {
    for (const s of this.sets.values()) {
      const live = new Set(this.trees.filter((t) => t.set === s && t.hero).map((t) => t.variant));
      for (const t of this.trees) if (t.set === s && t.hero) (s.heroes.get(t.variant) as HeroGeo).lastUsed = time;
      const built = [...s.heroes.entries()].filter(([, h]) => h !== 'pending') as [number, HeroGeo][];
      if (built.length <= this.tier.heroCache) continue;
      built.sort((a, b) => a[1].lastUsed - b[1].lastUsed);
      for (const [v, h] of built.slice(0, built.length - this.tier.heroCache)) {
        if (live.has(v)) continue;
        h.bark.dispose();
        for (const r of [...h.real, ...h.card]) r.geo.dispose();
        s.heroes.delete(v);
      }
    }
  }

  private ensureWorker() {
    if (!this.worker) {
      this.worker = new Worker(new URL('./heroWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e) => {
        const f = this.waits.get(e.data.id);
        this.waits.delete(e.data.id);
        if (f) f(e.data);
        else this.onHero(e.data);
      };
    }
    return this.worker;
  }

  /** a variant's near and mid levels and ferns, built in the worker; the main thread only wraps the arrays */
  private variantInWorker(sp: HeroSpecies, seed: number, atlas: { cols: number; rows: number; size: number }): Promise<VariantGeo> {
    const w = this.ensureWorker();
    const id = ++this.jobId;
    return new Promise((res) => {
      this.waits.set(id, (dd) => {
        const d = dd as VariantMsg;
        const [b1, b2, c1, c2] = d.geos.map(unpack);
        res({ bark: [b1, b2], cards: [c1, c2], treeH: { value: d.height }, sk: { height: d.height, crownR: d.crownR }, epi: d.epi, seed });
      });
      w.postMessage({ id, kind: 'variant', species: sp.id, seed, atlas: { cols: atlas.cols, rows: atlas.rows, size: atlas.size } });
    });
  }

  private requestHero(set: SpeciesSet, variant: number) {
    this.ensureWorker();
    set.heroes.set(variant, 'pending');
    const id = ++this.jobId;
    this.jobs.set(id, { set, variant });
    this.worker!.postMessage({ id, kind: 'hero', species: set.sp.id, seed: set.variants[variant].seed });
  }

  private onHero(d: HeroMsg) {
    const job = this.jobs.get(d.id);
    this.jobs.delete(d.id);
    if (!job) return;
    const { set: s, variant } = job;
    const bark = unpack(d.bark);
    let tris = bark.index!.count / 3;
    const wrap = (protos: THREE.BufferGeometry[], list: HeroMsg['real']) =>
      list.map((set, p) => {
        const pg = new THREE.BufferGeometry();
        const src = protos[p];
        for (const [k, a] of Object.entries(src.attributes)) pg.setAttribute(k, a);
        pg.setIndex(src.index);
        pg.setAttribute('windA', new THREE.InstancedBufferAttribute(set.wind, 4));
        pg.setAttribute('leafAO', new THREE.InstancedBufferAttribute(set.ao, 1));
        tris += (src.index!.count / 3) * set.count;
        return { geo: pg, m: new THREE.InstancedBufferAttribute(set.matrices, 16), c: new THREE.InstancedBufferAttribute(set.color, 3), count: set.count };
      });
    const real = wrap(s.protos, d.real);
    // without a leaf-card atlas (never on tiers that draw heroes) the carded leaves are modelled
    const card = wrap(s.cardProtos.length ? s.cardProtos : s.protos, d.card);
    s.heroes.set(variant, { bark, real, card, tris, lastUsed: this.lastTime });
    this.stats.lastHeroMs = d.ms;
    this.stats[`heroTris:${s.sp.id}:v${variant}`] = Math.round(tris);
  }

  /** blue hour / night: less light through the leaves (the sky is the only light) */
  setNight(night: boolean) {
    LEAF_ENV.uTransmit.value = night ? 0.2 : 1;
  }

  /** tree positions with their current level (for the gates and the capture tools) */
  levels() {
    return this.trees.map((t) => ({ x: t.spot.x, z: t.spot.z, sp: t.set.sp.id, v: t.variant, level: t.level, prev: t.prev, d: +t.dist.toFixed(1) }));
  }
}

/** the ferns' dissolve: they belong to levels 0 and 1, so a change between those two keeps them */
function fernFade(entries: [number, number][]) {
  const has = (lv: number) => entries.some(([l]) => l === lv);
  if (has(0) && has(1)) return 1;
  for (const [lv, f] of entries) if (lv === 0 || lv === 1) return f;
  return 0;
}

type PackedGeo = Record<string, { array: ArrayLike<number>; itemSize: number }>;
function unpack(p: PackedGeo) {
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(p)) if (k !== 'index') g.setAttribute(k, new THREE.BufferAttribute(a.array as Float32Array, a.itemSize));
  g.setIndex(new THREE.BufferAttribute(p.index.array as Uint32Array, 1));
  g.computeBoundingSphere();
  return g;
}
interface VariantMsg {
  id: number;
  kind: 'variant';
  height: number;
  crownR: number;
  geos: PackedGeo[];
  epi: EpiphyteData;
}
interface HeroMsg {
  id: number;
  kind: 'hero';
  bark: PackedGeo;
  real: { matrices: Float32Array; wind: Float32Array; color: Float32Array; ao: Float32Array; count: number }[];
  card: { matrices: Float32Array; wind: Float32Array; color: Float32Array; ao: Float32Array; count: number }[];
  ms: number;
}

function hashXZ(x: number, z: number) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

// ---- engine hook: the city build registers spots, the engine's frame ticks the system
let pending: HeroSpot[] | null = null;
let heroGround: LitterGround | null = null;
/** the ground under the trees (footpath and road heights, where the carriageway is): for the litter */
export function registerHeroGround(g: LitterGround) {
  heroGround = g;
}
let system: HeroTreeSystem | null = null;
let starting = false;
export function registerHeroSpots(spots: HeroSpot[]) {
  pending = spots;
}
export function heroTreesTick(scene: THREE.Scene, renderer: THREE.WebGLRenderer, camera: THREE.Camera, time: number, tier: HeroTier) {
  if (system) {
    system.update(camera, time);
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
