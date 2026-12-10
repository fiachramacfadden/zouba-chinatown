import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ktxEnabled, ktxGlbUrl, ktxGltfPlugin, ktxLoader } from '../../ktx';
import type { HeroUnit } from './types';
import { HERO_GLB_FRONTS } from './glbFronts.gen';

// Hand-built fronts: Blender models (tools/herofacades) that stand in for the procedural hero unit of
// the same id, made from that unit's own record so they sit on its plot, at its eave, in its paints.
// Each comes in three levels (0 hero, 1 near, 2 mid) in /models/herofacades/<id>.lod<n>.glb with its
// textures baked (occlusion, curvature grime, water stains, chipped paint); the levels switch by
// distance like the procedural ones. place.ts hands a unit here when its id is listed and leaves it out
// of its own levels. ?heroGlb=0 (or localStorage 'zb.heroGlb' = '0') turns them all off.

let on: boolean | null = null;
export function heroGlbOn(): boolean {
  if (on !== null) return on;
  on = true;
  try {
    const v = new URLSearchParams(location.search).get('heroGlb') ?? localStorage.getItem('zb.heroGlb');
    if (v === '0') on = false;
  } catch { /* no page */ }
  return on;
}

/** true: this unit has a hand-built front (and it is switched on) */
export function heroGlbTakes(id: string): boolean {
  return heroGlbOn() && !!HERO_GLB_FRONTS[id];
}

/** camera distance (m) beyond which each level hands over to the next coarser one */
const LOD_TO = [16, 45];

let gltf: GLTFLoader | null = null;
function loaderFor(url: string) {
  if (!gltf) {
    gltf = new GLTFLoader();
    gltf.setMeshoptDecoder(MeshoptDecoder);
  }
  const k = ktxLoader();
  if (!ktxEnabled() || !k) return gltf;
  const l = new GLTFLoader();
  l.setMeshoptDecoder(MeshoptDecoder);
  l.setKTX2Loader(k);
  (l as unknown as { pluginCallbacks: unknown[] }).pluginCallbacks.unshift(ktxGltfPlugin(url));
  return l;
}
const load = (url: string) => new Promise<THREE.Group>((res, rej) => loaderFor(url).load(ktxGlbUrl(url), (g) => res(g.scene), undefined, rej));

export interface GlbFront { lod: THREE.LOD; id: string }

/**
 * Stand the unit's hand-built front at its placement (m: the unit frame, origin on the street at the
 * middle of the front wall line, x along the front, y up, z out to the street). The mid level comes
 * first, the finer two after it.
 */
export async function placeGlbFront(u: HeroUnit, m: THREE.Matrix4, root: THREE.Object3D, dress?: (g: THREE.Group) => Promise<unknown>): Promise<GlbFront | null> {
  const e = HERO_GLB_FRONTS[u.id];
  if (!e) return null;
  const lod = new THREE.LOD();
  lod.name = `hero:glb:${u.id}`;
  lod.matrixAutoUpdate = false;
  lod.matrix.copy(m);
  lod.autoUpdate = true;
  root.add(lod);
  const prep = (g: THREE.Group) => {
    g.traverse((o) => {
      const me = o as THREE.Mesh;
      if (!me.isMesh) return;
      me.castShadow = !/glass|wire/i.test(me.name);
      me.receiveShadow = true;
      const mat = me.material as THREE.MeshStandardMaterial;
      if (mat && mat.map) mat.map.anisotropy = 8;
    });
    return g;
  };
  const urls = [0, 1, 2].map((i) => `/models/herofacades/${u.id}.lod${i}.glb`);
  try {
    const mid = prep(await load(urls[2]));
    lod.addLevel(mid, LOD_TO[1]);
    const [hero, near] = await Promise.all([load(urls[0]).then(prep), load(urls[1]).then(prep)]);
    lod.addLevel(hero, 0);
    lod.addLevel(near, LOD_TO[0]);
    if (dress) await dress(hero).catch(() => {});
  } catch (err) {
    console.warn('hero glb', u.id, err);
  }
  return { lod, id: u.id };
}

export function glbFrontStats() {
  return { on: heroGlbOn(), fronts: Object.keys(HERO_GLB_FRONTS) };
}
if (typeof window !== 'undefined') (window as unknown as { __heroGlb: typeof glbFrontStats }).__heroGlb = glbFrontStats;
