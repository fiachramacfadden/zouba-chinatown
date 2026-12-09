import * as THREE from 'three';
import { growSkeleton, type GrowOpts, type Skeleton } from './grow';
import { buildBark, windNodes, type Bole, type WindNodes } from './barkMesh';
import { buildLeafProto, crownOcclusion, placeLeaves, type LeafInstances } from './leaves';
import type { HeroSpecies } from './types';
import { epiphyteData, type EpiphyteData } from './epiphytes';

// One hero tree: skeleton -> bark -> leaves -> epiphytes, at a level of detail. The same
// skeleton feeds every level, so the levels agree in silhouette.

export type HeroLevel = 0 | 1 | 2;

/**
 * Bark tessellation per level (triangle counts for the reference angsana, 19 m, in brackets):
 *  0 hero  every limb and twig below the real-leaf band, thin twigs dropped above it  (~275 k)
 *  1 near  limbs over 4 cm                                                           (~46 k)
 *  2 mid   limbs over 7 cm                                                           (~15 k)
 * The hero budget was 1.2 M before 2026-12-09; a GPU check measured 24.8 M triangles under one
 * tree (two heroes, leaves and bark drawn again into the shadow map).
 */
export const HERO_BARK_LOD: ((tile: number, roots: boolean) => import('./barkMesh').BarkMeshOpts)[] = [
  (tile, roots) => ({ tile, minRadius: 0, radialDensity: 18, maxRadial: 14, ringSpacing: 0.45, boleRadial: 72, boleRing: 12, thinAbove: { y: HERO_REAL_LEAF_Y, r: 0.006 }, roots }),
  (tile) => ({ tile, minRadius: 0.04, radialDensity: 8, maxRadial: 8, ringSpacing: 0.35, boleRadial: 24, boleRing: 4, roots: false }),
  (tile) => ({ tile, minRadius: 0.07, radialDensity: 6, maxRadial: 6, ringSpacing: 0.25, boleRadial: 12, boleRing: 2, roots: false }),
];

/**
 * On the hero, leaves below this height (m above the base) are modelled leaf by leaf (leaflets,
 * rachis, fold): the ones a person under the tree sees within a few metres. Above it each leaf
 * is one card from the baked leaf atlas (the same leaf, same outline and normals, 2 triangles).
 */
export const HERO_REAL_LEAF_Y = 5.5;

export interface HeroBuild {
  sk: Skeleton;
  wind: WindNodes;
  bole: Bole;
  bark: THREE.BufferGeometry;
  treeH: { value: number };
  stats: Record<string, number | string>;
}

export function buildHeroStructure(sp: HeroSpecies, seed: number, level: HeroLevel, o: GrowOpts = {}, roots = true): HeroBuild {
  const sk = growSkeleton(sp, seed, o);
  const wind = windNodes(sk, seed);
  const t0 = performance.now();
  const { geo, bole } = buildBark(sk, sp, seed, wind, HERO_BARK_LOD[level](sp.bark.tile, roots && level < 2));
  const tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
  return {
    sk,
    wind,
    bole,
    bark: geo,
    treeH: { value: sk.height },
    stats: {
      height: +sk.height.toFixed(1),
      crownSpread: +(sk.crownR * 2).toFixed(1),
      girth: +(sk.trunkR * 2 * Math.PI).toFixed(2),
      forkY: +sk.forkY.toFixed(1),
      nodes: sk.n,
      tips: sk.stats.tips,
      shoots: sk.stats.shoots,
      attractors: sk.stats.attractors,
      iterations: sk.stats.iterations,
      pipeN: +sk.pipeN.toFixed(2),
      growMs: sk.stats.ms,
      barkMs: Math.round(performance.now() - t0),
      barkTris: Math.round(tris),
    },
  };
}

export interface HeroTreeOpts {
  /** 0 hero (near the player), 1 near, 2 mid, 3 far impostor */
  level: HeroLevel | 3;
  leaves?: boolean;
  season?: 'leaf' | 'flower';
  /** the blue hour: leaflets that fold at night are folding */
  evening?: boolean;
  /** the tree's own verge / pit (studio) */
  verge?: boolean;
  epiphytes?: boolean;
  grow?: GrowOpts;
  /** leaves per metre of shoot, multiplier */
  leafDensity?: number;
  /** pods and (in season) flowers */
  fruits?: boolean;
  /** hero level: modelled leaves only low in the crown, leaf cards above (as in the game); default on */
  hybrid?: boolean;
}

export interface HeroTree {
  group: THREE.Group;
  height: number;
  crownR: number;
  build: HeroBuild;
  stats: Record<string, number | string>;
}

export async function buildHeroTree(sp: HeroSpecies, seed: number, o: HeroTreeOpts, renderer?: THREE.WebGLRenderer): Promise<HeroTree> {
  if (o.level > 0 && renderer) return buildLevelTree(sp, seed, o, renderer);
  const level = Math.min(2, o.level) as HeroLevel;
  const b = buildHeroStructure(sp, seed, level, o.grow);
  const group = new THREE.Group();
  group.name = `heroTree:${sp.id}:${seed}`;
  const { barkMaterial, leafMaterial, heroTexturesReady } = await import('./materials');
  const stats: Record<string, number | string> = { ...b.stats };
  const bm = barkMaterial(sp, b.treeH, renderer);
  const bark = new THREE.Mesh(b.bark, bm.material);
  bark.customDepthMaterial = bm.depth;
  bark.castShadow = bark.receiveShadow = true;
  bark.userData.bark = true;
  bark.name = 'heroBark';
  group.add(bark);
  if (o.leaves !== false) {
    const t0 = performance.now();
    const lm = leafMaterial(sp, b.treeH, renderer);
    const d = heroLeafData(sp, seed, b, o.leafDensity ?? 1);
    let leafTris = 0;
    // as in the game: modelled leaves low in the crown, one baked card per leaf above
    const hybrid = level === 0 && renderer && o.hybrid !== false;
    const split = hybrid ? splitLeaves(d.sets, HERO_REAL_LEAF_Y) : { real: d.sets, card: [] as LeafSet[] };
    if (hybrid) {
      const la = await leafCardAtlas(sp, renderer!);
      const cm = leafMaterial(sp, b.treeH, renderer, la, { perLeaf: true });
      const { leafCardProto } = await import('./cards');
      split.card.forEach((set, p) => {
        if (!set.count) return;
        const g = leafCardProto(la.cells[p], p);
        g.setAttribute('windA', new THREE.InstancedBufferAttribute(set.wind, 4));
        g.setAttribute('leafAO', new THREE.InstancedBufferAttribute(set.ao, 1));
        const im = new THREE.InstancedMesh(g, cm.material, set.count);
        (im.instanceMatrix.array as Float32Array).set(set.matrices);
        im.instanceColor = new THREE.InstancedBufferAttribute(set.color, 3);
        im.customDepthMaterial = cm.depth;
        im.castShadow = im.receiveShadow = true;
        im.frustumCulled = false;
        im.name = 'heroLeafCards';
        group.add(im);
        leafTris += (g.index!.count / 3) * set.count;
      });
      stats.leafCards = split.card.reduce((a, x) => a + x.count, 0);
    }
    split.real.forEach((set, p) => {
      if (!set.count) return;
      const g = buildLeafProto(sp, 1000 + p * 7, { rows: level === 0 && p < 1 ? 3 : 2 });
      g.setAttribute('windA', new THREE.InstancedBufferAttribute(set.wind, 4));
      g.setAttribute('leafAO', new THREE.InstancedBufferAttribute(set.ao, 1));
      const im = new THREE.InstancedMesh(g, lm.material, set.count);
      (im.instanceMatrix.array as Float32Array).set(set.matrices);
      im.instanceColor = new THREE.InstancedBufferAttribute(set.color, 3);
      im.customDepthMaterial = lm.depth;
      im.castShadow = im.receiveShadow = true;
      im.frustumCulled = false;
      im.name = 'heroLeaves';
      group.add(im);
      leafTris += (g.index!.count / 3) * set.count;
    });
    stats.leaves = d.total;
    stats.leaflets = Math.round(d.total * ((sp.leaf.leaflets[0] + sp.leaf.leaflets[1]) / 2) * (sp.leaf.kind === 'bipinnate' ? (sp.leaf.pinnae[0] + sp.leaf.pinnae[1]) / 2 : 1));
    stats.leafTris = Math.round(leafTris);
    stats.leafMs = Math.round(performance.now() - t0);
  }
  if (o.epiphytes !== false) {
    const { epiphyteData, epiphyteMesh } = await import('./epiphytes');
    const ed = epiphyteData(b.sk, sp, seed, b.wind);
    if (ed.count) group.add(epiphyteMesh(ed, b.treeH));
    stats.birdsNestFerns = ed.count;
  }
  if (o.fruits !== false && (sp.season.fruit || sp.season.flower)) {
    const { buildFruits } = await import('./fruits');
    const fr = buildFruits(b.sk, sp, seed, b.wind, b.treeH, { flowering: o.season === 'flower' });
    group.add(fr);
    let n = 0;
    fr.traverse((x) => { const im = x as THREE.InstancedMesh; if (im.isInstancedMesh) n += im.count; });
    stats.fruitsAndFlowers = n;
  }
  await heroTexturesReady();
  stats.tris = Math.round(+stats.barkTris + +(stats.leafTris ?? 0));
  return { group, height: b.sk.height, crownR: b.sk.crownR, build: b, stats };
}

/** prototype leaves per species (instanced); the leaf placement picks one of these per leaf */
export const LEAF_PROTOS = 4;

/**
 * Hero leaf data, no GPU: leaf instances along every shoot and the crown occlusion of every leaf
 * and every bark vertex (written into the bark's info.w). Runs in the worker for the game.
 */
export function heroLeafData(sp: HeroSpecies, seed: number, b: HeroBuild, density = 1) {
  const inst = placeLeaves(b.sk, sp, seed, b.wind, LEAF_PROTOS, density);
  // one leaf's area: leaflets x mean leaflet (length x width x 0.65 for the outline)
  const L = sp.leaf;
  const units = L.kind === 'bipinnate' ? (L.pinnae[0] + L.pinnae[1]) / 2 : (L.leaflets[0] + L.leaflets[1]) / 2;
  const area = units * ((L.leafletLength[0] + L.leafletLength[1]) / 2) * ((L.leafletWidth[0] + L.leafletWidth[1]) / 2) * 0.65;
  const occ = crownOcclusion(inst.centres, area, b.sk);
  for (const set of inst.sets) for (let i = 0; i < set.count; i++) set.ao[i] = occ(set.matrices[i * 16 + 12], set.matrices[i * 16 + 13], set.matrices[i * 16 + 14]);
  const info = b.bark.attributes.info as THREE.BufferAttribute;
  const P = b.bark.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < P.count; i++) info.setW(i, 0.4 + 0.6 * occ(P.getX(i), P.getY(i) + 0.3, P.getZ(i)));
  return inst;
}

type LeafSet = LeafInstances['sets'][number];
/** splits leaf instances into the modelled ones (below `y`) and the carded ones (above) */
export function splitLeaves(sets: LeafSet[], y: number) {
  const part = (keep: (yy: number) => boolean) =>
    sets.map((s) => {
      const ids: number[] = [];
      for (let i = 0; i < s.count; i++) if (keep(s.matrices[i * 16 + 13])) ids.push(i);
      const m = new Float32Array(ids.length * 16), w = new Float32Array(ids.length * 4), c = new Float32Array(ids.length * 3), a = new Float32Array(ids.length);
      ids.forEach((i, k) => {
        m.set(s.matrices.subarray(i * 16, i * 16 + 16), k * 16);
        w.set(s.wind.subarray(i * 4, i * 4 + 4), k * 4);
        c.set(s.color.subarray(i * 3, i * 3 + 3), k * 3);
        a[k] = s.ao[i];
      });
      return { matrices: m, wind: w, color: c, ao: a, count: ids.length };
    });
  return { real: part((yy) => yy < y), card: part((yy) => yy >= y) };
}

// ---------------------------------------------------------------- levels 1-3

export interface HeroVariant {
  sp: HeroSpecies;
  seed: number;
  sk: Skeleton;
  treeH: { value: number };
  /** near (1) and mid (2) bark and leaf cards, tree frame */
  bark: [THREE.BufferGeometry, THREE.BufferGeometry];
  cards: [THREE.BufferGeometry, THREE.BufferGeometry];
  bole: Bole;
  epi: EpiphyteData;
  stats: Record<string, number>;
}

/** one shared spray atlas per species and renderer */
const atlases = new Map<string, import('./cards').SprayAtlas>();
export async function sprayAtlas(sp: HeroSpecies, renderer: THREE.WebGLRenderer, px = 1024) {
  const k = sp.id + '|' + px;
  let a = atlases.get(k);
  if (!a) {
    const { heroTexturesReady, heroTexture } = await import('./materials');
    heroTexture(`/textures/trees/hero/${sp.id}_leaf_a.webp`, true, renderer);
    heroTexture(`/textures/trees/hero/${sp.id}_leaf_x.webp`, false, renderer);
    await heroTexturesReady();
    const { bakeSprays } = await import('./cards');
    a = bakeSprays(renderer, sp, px);
    atlases.set(k, a);
  }
  return a;
}

const leafAtlases = new Map<string, import('./cards').LeafCardAtlas>();
/** one baked leaf-card atlas per species and renderer (the hero crown's carded leaves) */
export async function leafCardAtlas(sp: HeroSpecies, renderer: THREE.WebGLRenderer, px = 1024) {
  const k = sp.id + '|' + px;
  let a = leafAtlases.get(k);
  if (!a) {
    const { heroTexturesReady, heroTexture } = await import('./materials');
    heroTexture(`/textures/trees/hero/${sp.id}_leaf_a.webp`, true, renderer);
    heroTexture(`/textures/trees/hero/${sp.id}_leaf_x.webp`, false, renderer);
    await heroTexturesReady();
    const { bakeLeafCards } = await import('./cards');
    a = bakeLeafCards(renderer, sp, px);
    leafAtlases.set(k, a);
  }
  return a;
}

/** a variant's near and mid geometry (no textures, no GPU): can run on the main thread or a worker */
export function buildVariant(sp: HeroSpecies, seed: number, atlas: { cols: number; rows: number; size: number }, o: GrowOpts = {}, buildCards?: typeof import('./cards').buildCards): HeroVariant {
  const t0 = performance.now();
  const sk = growSkeleton(sp, seed, o);
  const wind = windNodes(sk, seed);
  // in the game the trees stand in grates and paved beds: no surface roots
  const mk = (level: 1 | 2) => buildBark(sk, sp, seed, wind, HERO_BARK_LOD[level](sp.bark.tile, false));
  const b1 = mk(1), b2 = mk(2);
  // crown occlusion from the hero leaf density (leaf centres approximated by shoot nodes)
  const cs: number[] = [];
  for (let i = 0; i < sk.n; i++) if (sk.kind[i] === 3) cs.push(sk.pos[i * 3], sk.pos[i * 3 + 1], sk.pos[i * 3 + 2]);
  const occ = crownOcclusion(new Float32Array(cs), 0.12 * (sp.leaf.perMetre / 11), sk);
  for (const g of [b1.geo, b2.geo]) {
    const info = g.attributes.info as THREE.BufferAttribute, P = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < P.count; i++) info.setW(i, 0.4 + 0.6 * occ(P.getX(i), P.getY(i) + 0.3, P.getZ(i)));
  }
  const bc = buildCards!;
  const c1 = bc(sk, wind, atlas, occ, { perShoot: 1.0, keep: 1, scale: 1.15, seed });
  // level 2's larger, sparser cards read a little lighter than level 1's: toned to match (tree_lods sheet)
  const c2 = bc(sk, wind, atlas, occ, { perShoot: 1, keep: 0.7, scale: 1.4, seed: seed + 1, tone: 0.96 });
  const tri = (g: THREE.BufferGeometry) => Math.round((g.index ? g.index.count : g.attributes.position.count) / 3);
  // the bird's-nest ferns: the same ferns as the hero grown from this seed (drawn at levels 0-1)
  const epi = epiphyteData(sk, sp, seed, wind);
  return {
    sp, seed, sk, treeH: { value: sk.height }, bark: [b1.geo, b2.geo], cards: [c1, c2], bole: b1.bole, epi,
    stats: { ms: Math.round(performance.now() - t0), bark1: tri(b1.geo), cards1: tri(c1), bark2: tri(b2.geo), cards2: tri(c2), ferns: epi.index.length / 3 },
  };
}

/** a tree at level 1, 2 (bark + cards) or 3 (impostor), for the studio and the level sheet */
async function buildLevelTree(sp: HeroSpecies, seed: number, o: HeroTreeOpts, renderer: THREE.WebGLRenderer): Promise<HeroTree> {
  const { barkMaterial, leafMaterial, heroTexturesReady } = await import('./materials');
  const cards = await import('./cards');
  const atlas = await sprayAtlas(sp, renderer);
  const v = buildVariant(sp, seed, atlas, o.grow, cards.buildCards);
  const group = new THREE.Group();
  const stats: Record<string, number | string> = { height: +v.sk.height.toFixed(1), crownSpread: +(v.sk.crownR * 2).toFixed(1), variantMs: v.stats.ms };
  if (o.level === 3) {
    const { bakeImpostor, impostorMaterial, impostorQuad } = await import('./impostor');
    const imp = bakeImpostor(renderer, v.bark[0], v.cards[0], atlas.albedo, new THREE.Color(sp.bark.ridge).multiplyScalar(0.8), { frames: 8, cell: 256 });
    if (new URLSearchParams(location.search).get('dbg') === '1') {
      for (const [name, t] of [['spray', atlas.targets[0]], ['imp', imp.targets[0]], ['impN', imp.targets[1]]] as [string, THREE.WebGLRenderTarget][]) {
        const w = 256, buf = new Uint8Array(w * w * 4);
        renderer.readRenderTargetPixels(t, Math.floor(t.width / 2) - 128, Math.floor(t.height / 2) - 128, w, w, buf);
        let r = 0, g = 0, b = 0, a = 0, n = 0;
        for (let i = 0; i < w * w; i++) if (buf[i * 4 + 3] > 128) { r += buf[i * 4]; g += buf[i * 4 + 1]; b += buf[i * 4 + 2]; a += buf[i * 4 + 3]; n++; }
        console.log(`[tree] ${name} mean of ${n}: ${(r / n).toFixed(0)} ${(g / n).toFixed(0)} ${(b / n).toFixed(0)} a ${(a / n).toFixed(0)}`);
      }
    }
    const im = new THREE.InstancedMesh(impostorQuad(), impostorMaterial(imp), 1);
    im.setMatrixAt(0, new THREE.Matrix4());
    im.frustumCulled = false;
    group.add(im);
    stats.tris = 2;
    stats.impostor = `${imp.frames}x${imp.frames} views, ${imp.albedo.image?.width ?? 2048} px`;
  } else {
    const L = o.level - 1;
    const bm = barkMaterial(sp, v.treeH, renderer);
    const bark = new THREE.Mesh(v.bark[L], bm.material);
    bark.customDepthMaterial = bm.depth;
    bark.castShadow = bark.receiveShadow = true;
    bark.userData.bark = true;
    group.add(bark);
    const lm = leafMaterial(sp, v.treeH, renderer, atlas);
    const cm = new THREE.Mesh(v.cards[L], lm.material);
    cm.customDepthMaterial = lm.depth;
    cm.castShadow = cm.receiveShadow = true;
    group.add(cm);
    stats.barkTris = L ? v.stats.bark2 : v.stats.bark1;
    stats.cardTris = L ? v.stats.cards2 : v.stats.cards1;
    stats.tris = +stats.barkTris + +stats.cardTris;
  }
  await heroTexturesReady();
  return { group, height: v.sk.height, crownR: v.sk.crownR, build: { sk: v.sk, wind: windNodes(v.sk, seed), bole: v.bole, bark: v.bark[0], treeH: v.treeH, stats: {} }, stats };
}
