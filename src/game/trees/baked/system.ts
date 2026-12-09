import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { WIND } from '../hero/wind';
import { fadeIn, fadeOut } from '../hero/fade';
import { impostorMaterial, impostorQuad, type Impostor } from '../hero/impostor';
import { bakedBarkMaterial, bakedLeafMaterial, type TreeMats } from './materials';
import { TreeGround, type GroundQuery } from './ground';

// Street trees built in Blender (tools/blender/trees, docs/pipeline/BLENDER_TREES.md): every
// species' variants come as glTF (meshopt) at two levels plus a hemi-octahedral impostor (KTX2),
// with the light of the crown path-traced into the vertices. The game only places, levels, sways
// and dissolves them.
//
// Levels by distance (m; low / medium / high), all from one skeleton per variant:
//   0 hero  < - / 22 / 32   every twig, every leaf as a folded arched card (nearest 0 / 2 / 4 trees)
//   1 mid   < 45 / 80 / 120 limbs over ~3.5 cm, a third of the leaves kept and enlarged
//   2 far   beyond          impostor, one quad
// A change of level dissolves over FADE_S (screen-space dither; shadow passes dissolve with it).
// Shadows: trees in the sun's shadow box cast with the mid level (a hero never draws into the
// shadow map); impostors never cast.

export type BakedTier = 'low' | 'medium' | 'high';
export const BAKED_TIERS = {
  low: { heroes: 0, heroR: 0, dMid: 45, shadowR: 50, impMax: 1024, variants: 1 },
  medium: { heroes: 2, heroR: 22, dMid: 80, shadowR: 64, impMax: 1024, variants: 9 },
  high: { heroes: 4, heroR: 32, dMid: 120, shadowR: 76, impMax: 1024, variants: 9 },
} as const;
const FADE_S = 0.6;
const BASE = '/models/trees/';

export interface BakedSpot {
  x: number;
  y: number;
  z: number;
  species: string;
  height: number;
  girth: number;
  yaw: number;
}

interface Manifest {
  id: string;
  name: string;
  genera: string[];
  palm: boolean;
  shaft?: number[] | null;
  leaf: { kind: string; lower: number[]; gloss: number };
  litter: { leaf: number[]; pod: number[]; podSize: number; podShape: string; flower: number[] };
  variants: { seed: number; height: number; crownR: number; hero: string; mid: string; tris: { hero: number; mid: number }; imp: { a: string; n: string; radius: number; centerY: number; frames: number; cell: number } | null }[];
}

/** the species index (public/models/trees/index.json): genus -> species id */
let INDEX: { species: string[]; genus: Record<string, string> } | null = null;
export async function loadBakedIndex() {
  if (INDEX) return INDEX;
  try {
    const r = await fetch(BASE + 'index.json');
    INDEX = r.ok ? await r.json() : { species: [], genus: {} };
  } catch {
    INDEX = { species: [], genus: {} };
  }
  return INDEX!;
}
/** the baked species that draws a Trees.SG scientific name (by genus), or null; needs loadBakedIndex() first */
export function bakedSpeciesFor(scientific: string): string | null {
  if (!INDEX) return null;
  const genus = (scientific || '').replace(/^[^A-Za-z]+/, '').split(/[\s']/)[0];
  return INDEX.genus[genus] ?? null;
}

interface LevelMesh {
  draw: THREE.InstancedMesh[];
  cast: THREE.InstancedMesh[];
  tris: number;
}
interface Variant {
  height: number;
  crownR: number;
  mid: LevelMesh;
  hero: LevelMesh | null | 'pending';
  heroFile: string;
  far: THREE.InstancedMesh;
  count: number;
  heroTris: number;
  bytes: number;
}
interface SpeciesSet {
  m: Manifest;
  variants: Variant[];
  bark: TreeMats;
  shaft: TreeMats;
  leaf: TreeMats;
  treeH: { value: number };
  texBytes: number;
}
interface Tree {
  spot: BakedSpot;
  set: SpeciesSet;
  v: number;
  matrix: THREE.Matrix4;
  centre: THREE.Vector3;
  radius: number;
  scale: number;
  dist: number;
  level: number;
  prev: number;
  t: number;
}

const _frustum = new THREE.Frustum();
const _pv = new THREE.Matrix4();
const _sphere = new THREE.Sphere();

/** float copy of a (possibly quantised) attribute with the node transform applied */
function bakeNode(mesh: THREE.Mesh) {
  mesh.updateWorldMatrix(true, false);
  const src = mesh.geometry;
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(src.attributes)) {
    const at = a as THREE.BufferAttribute;
    const n = at.count, s = at.itemSize;
    const f = new Float32Array(n * s);
    for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) f[i * s + c] = at.getComponent(i, c);
    const name = k === '_winda' ? 'windA' : k === '_windb' ? 'windB' : k === 'color' ? 'bakeC' : k;
    let attr = new THREE.BufferAttribute(f, s);
    if (name === 'bakeC' && s === 3) {
      const f4 = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        f4[i * 4] = f[i * 3];
        f4[i * 4 + 1] = f[i * 3 + 1];
        f4[i * 4 + 2] = f[i * 3 + 2];
        f4[i * 4 + 3] = 1;
      }
      attr = new THREE.BufferAttribute(f4, 4);
    }
    g.setAttribute(name, attr);
  }
  if (src.index) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(src.index.array as ArrayLike<number>), 1));
  g.applyMatrix4(mesh.matrixWorld);
  // smaller on the GPU: baked light as 4 bytes, normals as 3 (+1) bytes per vertex
  const bc = g.attributes.bakeC as THREE.BufferAttribute | undefined;
  if (bc) {
    const u8 = new Uint8Array(bc.count * 4);
    for (let i = 0; i < bc.count; i++) for (let c = 0; c < 4; c++) u8[i * 4 + c] = Math.round(Math.min(1, Math.max(0, bc.getComponent(i, c))) * 255);
    g.setAttribute('bakeC', new THREE.BufferAttribute(u8, 4, true));
  }
  const nr = g.attributes.normal as THREE.BufferAttribute | undefined;
  if (nr) {
    const i8 = new Int8Array(nr.count * 4);
    for (let i = 0; i < nr.count; i++) for (let c = 0; c < 3; c++) i8[i * 4 + c] = Math.round(Math.max(-1, Math.min(1, nr.getComponent(i, c))) * 127);
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(i8, 4), 3, 0, true));
  }
  if (!g.attributes.windA) g.setAttribute('windA', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
  if (!g.attributes.bakeC) g.setAttribute('bakeC', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count * 4).fill(255), 4, true));
  return g;
}

function geoBytes(g: THREE.BufferGeometry) {
  let b = 0;
  for (const a of Object.values(g.attributes)) b += ((a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as THREE.InterleavedBufferAttribute).data.array : (a as THREE.BufferAttribute).array as Float32Array).byteLength;
  if (g.index) b += (g.index.array as Uint32Array).byteLength;
  return b;
}

export class BakedTreeSystem {
  readonly group = new THREE.Group();
  private sets = new Map<string, SpeciesSet>();
  private trees: Tree[] = [];
  private tier: (typeof BAKED_TIERS)[BakedTier];
  private gltf = new GLTFLoader();
  private ktx2: KTX2Loader;
  private first = true;
  private lastTime = 0;
  private ground: TreeGround | null = null;
  stats: Record<string, number | string> = {};
  /** sheets and checks: draw every tree at this level (0 hero where loaded, 1 mid, 2 far); -1 = by distance */
  forceLevel = -1;

  constructor(private scene: THREE.Object3D, private renderer: THREE.WebGLRenderer, tier: BakedTier, private groundQ: GroundQuery | null) {
    this.tier = BAKED_TIERS[tier];
    this.gltf.setMeshoptDecoder(MeshoptDecoder);
    this.ktx2 = new KTX2Loader().setTranscoderPath('/basis/').detectSupport(renderer);
    this.group.name = 'bakedTrees';
    scene.add(this.group);
  }

  private tex(url: string, srgb: boolean, repeat = false) {
    return this.ktx2.loadAsync(url).then((t) => {
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = 4;
      if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    });
  }

  private level(geos: { bark: THREE.BufferGeometry[]; shaft: THREE.BufferGeometry[]; leaves: THREE.BufferGeometry[] }, set: SpeciesSet, n: number, name: string): LevelMesh {
    const draw: THREE.InstancedMesh[] = [], cast: THREE.InstancedMesh[] = [];
    let tris = 0;
    const mk = (geo: THREE.BufferGeometry, mats: TreeMats, isCast: boolean) => {
      const g = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
      g.setIndex(geo.index);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
      g.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n)).fill(1), 1));
      const m = new THREE.InstancedMesh(g, mats.material, Math.max(1, n));
      m.customDepthMaterial = mats.depth as unknown as THREE.MeshDepthMaterial;
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      m.name = `${name}:${isCast ? 'cast' : 'draw'}`;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (isCast) {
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
    for (const g of geos.bark) {
      draw.push(mk(g, set.bark, false));
      cast.push(mk(g, set.bark, true));
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
    for (const g of geos.shaft) {
      draw.push(mk(g, set.shaft, false));
      cast.push(mk(g, set.shaft, true));
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
    for (const g of geos.leaves) {
      draw.push(mk(g, set.leaf, false));
      cast.push(mk(g, set.leaf, true));
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
    return { draw, cast, tris };
  }

  private async loadLevel(url: string) {
    const gl = await this.gltf.loadAsync(url);
    const bark: THREE.BufferGeometry[] = [], leaves: THREE.BufferGeometry[] = [], shaft: THREE.BufferGeometry[] = [];
    gl.scene.updateMatrixWorld(true);
    gl.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const g = bakeNode(m);
      const nm = m.name + ' ' + (m.parent?.name ?? '');
      (/leaves/.test(nm) ? leaves : /shaft/.test(nm) ? shaft : bark).push(g);
    });
    return { bark, shaft, leaves };
  }

  async build(spots: BakedSpot[]) {
    const t0 = performance.now();
    const bySp = new Map<string, BakedSpot[]>();
    for (const s of spots) (bySp.get(s.species) ?? bySp.set(s.species, []).get(s.species)!).push(s);
    let bytes = 0;
    await Promise.all(
      [...bySp].map(async ([id, list]) => {
        const r = await fetch(`${BASE}${id}/manifest.json`);
        if (!r.ok) return;
        const m = (await r.json()) as Manifest;
        // low tier: one variant per species (mid geometry is dequantised to float on load, and every variant's mid
        // level is resident: all 36 put the low tier at about 228 MB of trees against a 75 MB allowance)
        if (m.variants.length > this.tier.variants) m.variants = m.variants.slice(0, this.tier.variants);
        const dir = `${BASE}${id}/`;
        const [leafMap, barkA, barkN] = await Promise.all([this.tex(dir + 'leaf.ktx2', true), this.tex(dir + 'bark_a.ktx2', true, true), this.tex(dir + 'bark_n.ktx2', false, true)]);
        const treeH = { value: m.variants[0].height };
        const set: SpeciesSet = {
          m,
          variants: [],
          bark: bakedBarkMaterial(barkA, barkN, treeH),
          shaft: bakedBarkMaterial(barkA, barkN, treeH, m.shaft ? new THREE.Color(m.shaft[0] / 255, m.shaft[1] / 255, m.shaft[2] / 255).convertSRGBToLinear().multiplyScalar(2.2) : undefined),
          leaf: bakedLeafMaterial(leafMap, new THREE.Color(m.leaf.lower[0] / 255, m.leaf.lower[1] / 255, m.leaf.lower[2] / 255).convertSRGBToLinear(), m.leaf.gloss, treeH),
          treeH,
          texBytes: (1024 * 1024 * 4 + 2 * 1024 * 1024 * 4) * 1.33 * 0.25,
        };
        const counts = m.variants.map(() => 0);
        const assign = list.map((s) => {
          const v = Math.floor(hashXZ(s.x, s.z) * m.variants.length) % m.variants.length;
          counts[v]++;
          return { s, v };
        });
        set.variants = await Promise.all(
          m.variants.map(async (vm, v) => {
            const geos = await this.loadLevel(dir + vm.mid);
            const mid = this.level(geos, set, counts[v], `bakedTree:${id}:v${v}:mid`);
            let far: THREE.InstancedMesh;
            let vb = [...geos.bark, ...geos.shaft, ...geos.leaves].reduce((a, g) => a + geoBytes(g), 0);
            if (vm.imp) {
              const [ia, inn] = await Promise.all([this.tex(dir + vm.imp.a, true), this.tex(dir + vm.imp.n, false)]);
              const imp: Impostor = { albedo: ia, normal: inn, frames: vm.imp.frames, radius: vm.imp.radius, centerY: vm.imp.centerY, targets: [] };
              far = new THREE.InstancedMesh(impostorQuad(counts[v]), impostorMaterial(imp), Math.max(1, counts[v]));
              vb += vm.imp.frames * vm.imp.cell * vm.imp.frames * vm.imp.cell * 2 * 1.33;
            } else far = new THREE.InstancedMesh(impostorQuad(1), new THREE.MeshBasicMaterial({ visible: false }), 1);
            far.count = 0;
            far.visible = false;
            far.frustumCulled = false;
            far.name = `bakedTree:${id}:v${v}:far`;
            this.group.add(far);
            return { height: vm.height, crownR: vm.crownR, mid, hero: null, heroFile: dir + vm.hero, far, count: counts[v], heroTris: vm.tris.hero, bytes: vb } as Variant;
          }),
        );
        for (const vr of set.variants) bytes += vr.bytes;
        bytes += set.texBytes;
        this.sets.set(id, set);
        for (const { s, v } of assign) {
          const vr = set.variants[v];
          const scale = s.height / vr.height;
          const mat = new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw), new THREE.Vector3(scale, scale, scale));
          const H = vr.height * scale, R = vr.crownR * scale;
          this.trees.push({ spot: s, set, v, matrix: mat, scale, centre: new THREE.Vector3(s.x, s.y + H * 0.55, s.z), radius: Math.hypot(R * 1.1, H * 0.55), dist: 1e9, level: -1, prev: -1, t: 1 });
        }
      }),
    );
    if (this.groundQ) {
      this.ground = new TreeGround(this.group, this.groundQ, this.renderer);
      await this.ground.build(
        this.trees.map((t) => ({ x: t.spot.x, z: t.spot.z, y: t.spot.y, girth: t.spot.girth, crownR: this.sets.get(t.spot.species)!.variants[t.v].crownR * t.scale, species: t.spot.species, litter: t.set.m.litter, palm: t.set.m.palm })),
        (id) => `${BASE}${id}/litter.ktx2`,
        (url) => this.tex(url, true),
      );
    }
    this.stats.buildMs = Math.round(performance.now() - t0);
    this.stats.trees = this.trees.length;
    this.stats.species = this.sets.size;
    this.stats.baseMB = +(bytes / 1048576).toFixed(1);
    console.info(`[bakedTrees] ${this.trees.length} trees, ${this.sets.size} species, ${this.stats.buildMs} ms, ~${this.stats.baseMB} MB GPU before heroes`);
  }

  private requestHero(vr: Variant, set: SpeciesSet, v: number) {
    if (vr.hero) return;
    vr.hero = 'pending';
    this.loadLevel(vr.heroFile)
      .then((geos) => {
        const lm = this.level(geos, set, this.tier.heroes, `bakedTree:${set.m.id}:v${v}:hero`);
        // the hero never draws into the shadow map: it casts through its mid level
        for (const c of lm.cast) {
          this.group.remove(c);
          c.dispose();
        }
        lm.cast = [];
        vr.hero = lm;
        vr.bytes += [...geos.bark, ...geos.shaft, ...geos.leaves].reduce((a, g) => a + geoBytes(g), 0);
      })
      .catch((e) => {
        console.warn('[bakedTrees] hero', e);
        vr.hero = null;
      });
  }

  memoryMB() {
    let b = 0;
    for (const s of this.sets.values()) {
      b += s.texBytes;
      for (const v of s.variants) b += v.bytes;
    }
    return b / 1048576;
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
    for (const t of this.trees) t.dist = Math.hypot(t.spot.x - cam.x, t.spot.z - cam.z, t.centre.y - cam.y);
    const want = new Map<Tree, number>();
    for (const t of this.trees) want.set(t, t.dist < (t.level === 2 ? T.dMid : T.dMid * 1.1) ? 1 : 2);
    if (T.heroes > 0) {
      const byD = this.trees.filter((t) => t.dist < T.heroR * 1.6).sort((a, b) => a.dist - b.dist);
      for (const t of byD.slice(0, T.heroes + 1)) this.requestHero(t.set.variants[t.v], t.set, t.v);
      let slots = T.heroes;
      for (const t of byD) {
        if (slots <= 0) break;
        if (t.dist >= (t.level === 0 ? T.heroR * 1.1 : T.heroR)) continue;
        const h = t.set.variants[t.v].hero;
        if (h && h !== 'pending') {
          want.set(t, 0);
          slots--;
        }
      }
    }
    if (this.forceLevel >= 0)
      for (const t of this.trees) {
        // (heroes only within 60 m: every variant's hero at once would not fit)
        const lv = this.forceLevel === 0 && t.dist > 60 ? 1 : this.forceLevel;
        if (lv === 0) this.requestHero(t.set.variants[t.v], t.set, t.v);
        const h = t.set.variants[t.v].hero;
        want.set(t, lv === 0 && !(h && h !== 'pending') ? 1 : lv);
      }
    for (const t of this.trees) {
      const w = want.get(t)!;
      if (this.first || t.level < 0) {
        t.level = w;
        t.prev = -1;
        t.t = 1;
      } else if (w !== t.level) {
        if (t.prev === w) {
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
    let tris = 0, castTris = 0, calls = 0, inView = 0, heroes = 0;
    for (const s of this.sets.values()) {
      const n = s.variants.map(() => ({ hero: 0, mid: 0, cast: 0, far: 0 }));
      const put = (ms: THREE.InstancedMesh[], k: number, mat: THREE.Matrix4, f: number) => {
        for (const m of ms) {
          m.setMatrixAt(k, mat);
          (m.geometry.attributes.aFade as THREE.InstancedBufferAttribute).setX(k, f);
        }
      };
      for (const t of this.trees) {
        if (t.set !== s) continue;
        _sphere.set(t.centre, t.radius);
        const vis = _frustum.intersectsSphere(_sphere);
        if (vis) inView++;
        const vr = s.variants[t.v];
        const entries: [number, number][] = [[t.level, t.prev >= 0 ? fadeIn(t.t) : 1]];
        if (t.prev >= 0) entries.push([t.prev, fadeOut(t.t)]);
        if (vis)
          for (const [lv, f] of entries) {
            if (lv === 0 && vr.hero && vr.hero !== 'pending') {
              put(vr.hero.draw, n[t.v].hero++, t.matrix, f);
              heroes++;
            } else if (lv === 1 || lv === 0) put(vr.mid.draw, n[t.v].mid++, t.matrix, f);
            else put([vr.far], n[t.v].far++, t.matrix, f);
          }
        if (t.dist < T.shadowR + t.radius) {
          // hero and mid cast as the mid level, whole; the far level casts nothing
          const near = entries.filter(([lv]) => lv <= 1);
          if (near.length) put(vr.mid.cast, n[t.v].cast++, t.matrix, near.length === entries.length ? 1 : near[0][1]);
        }
      }
      const fin = (ms: THREE.InstancedMesh[], cnt: number, ptris: number, isCast: boolean) => {
        for (const m of ms) {
          m.count = cnt;
          m.visible = cnt > 0;
          if (cnt > 0) {
            m.instanceMatrix.needsUpdate = true;
            (m.geometry.attributes.aFade as THREE.InstancedBufferAttribute).needsUpdate = true;
            if (!isCast) calls++;
          }
        }
        if (isCast) castTris += cnt * ptris;
        else tris += cnt * ptris;
      };
      s.variants.forEach((vr, v) => {
        if (vr.hero && vr.hero !== 'pending') fin(vr.hero.draw, n[v].hero, vr.hero.tris, false);
        fin(vr.mid.draw, n[v].mid, vr.mid.tris, false);
        fin(vr.mid.cast, n[v].cast, vr.mid.tris, true);
        fin([vr.far], n[v].far, 2, false);
      });
    }
    if (this.ground) {
      const g = this.ground.update(cam);
      tris += g.tris;
      calls += g.calls;
    }
    this.stats.tris = Math.round(tris);
    this.stats.shadowTris = Math.round(castTris);
    this.stats.calls = calls;
    this.stats.heroes = heroes;
    this.stats.inView = inView;
    this.stats.memoryMB = +this.memoryMB().toFixed(1);
  }

  levels() {
    return this.trees.map((t) => ({ x: t.spot.x, z: t.spot.z, sp: t.set.m.id, v: t.v, level: t.level, d: +t.dist.toFixed(1) }));
  }
}

function hashXZ(x: number, z: number) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

// ---- engine hook
let pending: BakedSpot[] | null = null;
let groundQ: GroundQuery | null = null;
let system: BakedTreeSystem | null = null;
let starting = false;
export function registerBakedSpots(spots: BakedSpot[], ground: GroundQuery | null) {
  pending = spots;
  groundQ = ground;
}
export function bakedTreesTick(scene: THREE.Scene, renderer: THREE.WebGLRenderer, camera: THREE.Camera, time: number, tier: BakedTier) {
  if (system) {
    system.update(camera, time);
    return;
  }
  if (!pending || starting) return;
  starting = true;
  const s = new BakedTreeSystem(scene, renderer, tier, groundQ);
  const spots = pending;
  pending = null;
  s.build(spots)
    .then(() => {
      system = s;
      (window as unknown as { __bakedTrees: BakedTreeSystem }).__bakedTrees = s;
    })
    .catch((e) => console.error('[bakedTrees]', e));
}
