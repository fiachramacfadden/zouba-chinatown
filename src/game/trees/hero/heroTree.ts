import * as THREE from 'three';
import { growSkeleton, type GrowOpts, type Skeleton } from './grow';
import { buildBark, windNodes, type Bole, type WindNodes } from './barkMesh';
import { buildLeafProto, crownOcclusion, placeLeaves } from './leaves';
import type { HeroSpecies } from './types';

// One hero tree: skeleton -> bark -> leaves -> epiphytes, at a level of detail. The same
// skeleton feeds every level, so the levels agree in silhouette.

export type HeroLevel = 0 | 1 | 2;

export interface HeroBuild {
  sk: Skeleton;
  wind: WindNodes;
  bole: Bole;
  bark: THREE.BufferGeometry;
  treeH: { value: number };
  stats: Record<string, number | string>;
}

export function buildHeroStructure(sp: HeroSpecies, seed: number, level: HeroLevel, o: GrowOpts = {}): HeroBuild {
  const sk = growSkeleton(sp, seed, o);
  const wind = windNodes(sk, seed);
  const t0 = performance.now();
  const { geo, bole } = buildBark(sk, sp, seed, wind, {
    tile: sp.bark.tile,
    minRadius: [0, 0.012, 0.05][level],
    radialDensity: [42, 18, 8][level],
    maxRadial: [40, 16, 8][level],
    ringSpacing: [1, 0.6, 0.35][level],
    boleRadial: [128, 40, 14][level],
    boleRing: [28, 8, 3][level],
    roots: level < 2,
  });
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
}

export interface HeroTree {
  group: THREE.Group;
  height: number;
  crownR: number;
  build: HeroBuild;
  stats: Record<string, number | string>;
}

export async function buildHeroTree(sp: HeroSpecies, seed: number, o: HeroTreeOpts, renderer?: THREE.WebGLRenderer): Promise<HeroTree> {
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
    const NP = 4;
    const protos = Array.from({ length: NP }, (_, i) => buildLeafProto(sp, 1000 + i * 7, { rows: level === 0 && i < 2 ? 3 : 2 }));
    const inst = placeLeaves(b.sk, sp, seed, b.wind, NP, o.leafDensity ?? 1);
    const area = protos.reduce((s, g) => s + g.userData.area, 0) / NP;
    const occ = crownOcclusion(inst.centres, area, b.sk);
    // crown occlusion per leaf and per bark vertex
    let ci = 0;
    const m4 = new THREE.Matrix4();
    const lm = leafMaterial(sp, b.treeH, renderer);
    let leafTris = 0;
    for (let p = 0; p < NP; p++) {
      const set = inst.sets[p];
      for (let i = 0; i < set.count; i++) {
        const e = set.matrices;
        set.ao[i] = occ(e[i * 16 + 12], e[i * 16 + 13], e[i * 16 + 14]);
        ci++;
      }
      const g = protos[p];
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
      void m4;
    }
    const info = b.bark.attributes.info as THREE.BufferAttribute;
    const P = b.bark.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < P.count; i++) info.setW(i, 0.25 + 0.75 * occ(P.getX(i), P.getY(i) + 0.3, P.getZ(i)));
    stats.leaves = inst.total;
    stats.leaflets = Math.round(inst.total * protos.reduce((s, g) => s + g.userData.leaflets, 0) / NP);
    stats.leafTris = Math.round(leafTris);
    stats.leafMs = Math.round(performance.now() - t0);
    void ci;
  }
  await heroTexturesReady();
  stats.tris = Math.round(+stats.barkTris + +(stats.leafTris ?? 0));
  return { group, height: b.sk.height, crownR: b.sk.crownR, build: b, stats };
}
