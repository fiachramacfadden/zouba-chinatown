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
// of its own levels. Off by default; ?heroGlb=1 (or localStorage 'zb.heroGlb' = '1') turns them on.
// The models are not in git: tools/herofacades/build.sh makes them and fills glbFronts.gen.ts.

let on: boolean | null = null;
export function heroGlbOn(): boolean {
  if (on !== null) return on;
  // off by default: the judged v04 frame did not score higher with them yet (2026-12-10, median 4 vs 4.5)
  on = false;
  try {
    const v = new URLSearchParams(location.search).get('heroGlb') ?? localStorage.getItem('zb.heroGlb');
    if (v === '1') on = true;
  } catch { /* no page */ }
  return on;
}

/** true: this unit has a hand-built front (and it is switched on) */
export function heroGlbTakes(id: string): boolean {
  return heroGlbOn() && !!HERO_GLB_FRONTS[id];
}

/** camera distance (m) beyond which each level hands over to the next coarser one */
const LOD_TO = [18, 60];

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

export interface GlbFront { lod: THREE.LOD; id: string; x: number; z: number; hero: 'none' | 'loading' | 'shown'; dress?: (g: THREE.Group) => Promise<unknown> }
const fronts: GlbFront[] = [];
const prep = (g: THREE.Group) => {
  g.traverse((o) => {
    const me = o as THREE.Mesh;
    if (!me.isMesh) return;
    me.receiveShadow = true;
    me.castShadow = true;
    const mat = me.material as THREE.MeshStandardMaterial;
    if (!mat) return;
    if (mat.map) mat.map.anisotropy = 8;
    // plant cards: cut out, both sides, no blending
    if (/leaves/i.test(me.name)) { mat.transparent = false; mat.alphaTest = 0.5; mat.side = THREE.DoubleSide; }
  });
  return g;
};
const url = (id: string, i: number) => `/models/herofacades/${id}.lod${i}.glb`;

/**
 * Stand the unit's hand-built front at its placement (m: the unit frame, origin on the street at the
 * middle of the front wall line, x along the front, y up, z out to the street). The mid and far levels
 * load at once; the hero level only when the camera comes within HERO_IN (updateGlbFronts).
 */
export async function placeGlbFront(u: HeroUnit, m: THREE.Matrix4, root: THREE.Object3D, dress?: (g: THREE.Group) => Promise<unknown>): Promise<GlbFront | null> {
  if (!HERO_GLB_FRONTS[u.id]) return null;
  const lod = new THREE.LOD();
  lod.name = `hero:glb:${u.id}`;
  lod.matrixAutoUpdate = false;
  lod.matrix.copy(m);
  root.add(lod);
  lod.updateMatrixWorld(true);
  const e = new THREE.Vector3().setFromMatrixPosition(lod.matrixWorld);
  const f: GlbFront = { lod, id: u.id, x: e.x, z: e.z, hero: 'none', dress };
  fronts.push(f);
  try {
    const far = prep(await load(url(u.id, 2)));
    lod.addLevel(far, LOD_TO[1]);
    lod.addLevel(prep(await load(url(u.id, 1))), 0);
  } catch (err) {
    console.warn('hero glb', u.id, err);
  }
  return f;
}

const HERO_IN = 28;
/** once a frame (place.ts): bring in the hero level of fronts the camera comes close to, drop it behind */
export function updateGlbFronts(cam: THREE.Vector3) {
  for (const f of fronts) {
    const d = Math.hypot(cam.x - f.x, cam.z - f.z);
    if (d < HERO_IN && f.hero === 'none') {
      f.hero = 'loading';
      load(url(f.id, 0)).then(async (g) => {
        prep(g);
        // levels sorted by distance: hero at 0, near from LOD_TO[0]
        const near = f.lod.levels.find((l) => l.distance === 0);
        if (near) near.distance = LOD_TO[0];
        f.lod.levels.sort((a, b) => a.distance - b.distance);
        f.lod.addLevel(g, 0);
        f.hero = 'shown';
        if (f.dress) await f.dress(g).catch(() => {});
      }).catch(() => { f.hero = 'none'; });
    } else if (d > HERO_IN * 1.6 && f.hero === 'shown') {
      const lv = f.lod.levels.find((l) => l.distance === 0);
      if (lv) {
        f.lod.remove(lv.object);
        f.lod.levels.splice(f.lod.levels.indexOf(lv), 1);
        lv.object.traverse((o) => { const me = o as THREE.Mesh; if (me.isMesh) { me.geometry.dispose(); (me.material as THREE.Material).dispose(); } });
        const near = f.lod.levels.find((l) => l.distance === LOD_TO[0]);
        if (near) near.distance = 0;
        f.hero = 'none';
      }
    }
  }
}

export function glbFrontStats() {
  return { on: heroGlbOn(), listed: Object.keys(HERO_GLB_FRONTS), placed: fronts.map((f) => ({ id: f.id, levels: f.lod.levels.length, hero: f.hero, shown: f.lod.getCurrentLevel() })) };
}
if (typeof window !== 'undefined') (window as unknown as { __heroGlb: typeof glbFrontStats }).__heroGlb = glbFrontStats;
