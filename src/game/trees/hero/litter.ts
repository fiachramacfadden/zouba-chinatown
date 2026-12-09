import * as THREE from 'three';
import { rng } from './rng';
import { heroTexture } from './materials';
import type { HeroSpecies } from './types';
import { addFade } from './fade';

// Fallen leaves under a street tree, in the game. Leaflets (and, for species with persistent pods,
// a few pods) lie flat on whatever is under the crown: thinly on the footpath, thicker where the
// kerb stops them in the road gutter, almost none on the open carriageway (traffic and the daily
// sweep clear it). Density falls off toward the crown edge. Counts are kept low on purpose: the
// streets are swept every morning (rule: no exaggeration), so this is a day's fall, not a carpet.
//
// Each leaflet is a quad from the species' leaflet atlas (the same leaflet drawings as the living
// leaves), tinted from fresh green to dry tan by its age, with a slight curl. Litter is built per
// tree once and drawn only for trees at level 0-1 (within ~25-60 m by tier).

/** leaflets per m^2 on the footpath under the crown centre, and in the kerb gutter band */
export const LITTER_DENSITY = { footpath: 2.5, gutter: 9, road: 0.25 };

export interface LitterGround {
  /** ground height at a point (footpath 0.12, road 0) */
  y: (x: number, z: number) => number;
  /** true on the carriageway */
  road: (x: number, z: number) => boolean;
}

export interface TreeLitter {
  matrices: Float32Array;
  dry: Float32Array;
  /** leaflet atlas cell per leaflet */
  cell: Float32Array;
  count: number;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

/** the litter under one tree (world space): crown radius R (m) round (x, z) */
export function treeLitter(sp: HeroSpecies, x: number, z: number, R: number, seed: number, g: LitterGround): TreeLitter {
  const r = rng(seed * 5.1 + 17);
  const m: number[] = [], dry: number[] = [], cell: number[] = [];
  const L = sp.leaf;
  // a fallen unit: a leaflet (pinnate) or a pinna fragment (bipinnate), metres
  const len = L.kind === 'bipinnate' ? 0.05 : (L.leafletLength[0] + L.leafletLength[1]) / 2;
  const area = Math.PI * R * R;
  // candidate points: as many as the densest class would need, thinned by the class density
  const n = Math.round(area * LITTER_DENSITY.gutter * 0.55);
  for (let i = 0; i < n; i++) {
    // under the crown, more toward the middle (the drip line holds less), a little past the edge
    const rr = R * 1.05 * Math.sqrt(r.next()) ;
    const a = r.next() * Math.PI * 2;
    const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
    const fall = Math.max(0, 1 - Math.pow(rr / (R * 1.05), 2.2));
    let dens: number;
    if (g.road(px, pz)) {
      // gutter: within ~0.5 m of the kerb (a footpath point close by), else open road
      const near = [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].some(([dx, dz]) => !g.road(px + dx, pz + dz));
      dens = near ? LITTER_DENSITY.gutter : LITTER_DENSITY.road;
    } else dens = LITTER_DENSITY.footpath;
    if (r.next() > (dens * fall) / (LITTER_DENSITY.gutter * 0.55)) continue;
    const s = len * r.range(0.75, 1.2);
    _e.set(r.gauss() * 0.12 - Math.PI / 2, r.next() * Math.PI * 2, 0, 'YXZ');
    _q.setFromEuler(_e);
    _p.set(px, g.y(px, pz) + 0.004 + r.next() * 0.004, pz);
    _s.set(s * 0.5, s, 1);
    _m.compose(_p, _q, _s);
    for (let k = 0; k < 16; k++) m.push(_m.elements[k]);
    // age: most fallen leaflets are yellowing or dry; a few fresh green
    const u = r.next();
    dry.push(u < 0.15 ? r.range(0, 0.2) : u < 0.55 ? r.range(0.3, 0.6) : r.range(0.65, 1));
    // healthy drawings (cells 0-4) and the insect-chewed one (5)
    cell.push(r.next() < 0.12 ? 5 : r.int(5));
  }
  return { matrices: new Float32Array(m), dry: new Float32Array(dry), cell: new Float32Array(cell), count: dry.length };
}

/** one leaflet quad (a cell of the species' leaflet atlas), 1 x 1 in its frame, a slight curl */
export function litterGeometry() {
  const g = new THREE.PlaneGeometry(1, 1, 1, 2);
  const P = g.attributes.position as THREE.BufferAttribute;
  // curl: the leaflet tips lift off the ground a little
  for (let i = 0; i < P.count; i++) P.setZ(i, Math.abs(P.getY(i)) * 0.08);
  g.computeVertexNormals();
  return g;
}

/** leaflet atlas, shaded from green to dry tan by the instance's dryness; flat on the ground */
export function litterMaterial(sp: HeroSpecies, renderer?: THREE.WebGLRenderer) {
  const map = heroTexture(`/textures/trees/hero/${sp.id}_leaf_a.webp`, true, renderer);
  const aux = heroTexture(`/textures/trees/hero/${sp.id}_leaf_x.webp`, false, renderer);
  const mat = new THREE.MeshStandardMaterial({ map, alphaMap: aux, alphaTest: 0.45, roughness: 0.85, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aDry;\nattribute float aCell;\nvarying float vDry;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
  vDry = aDry;
  {
    // one healthy leaflet cell of the 4 x 2 atlas (cells 0-4), picked per instance
    float c = aCell;
    vec2 cell = vec2(mod(c, 4.0), floor(c / 4.0));
    vec2 q = vec2(uv.x, 0.03 + uv.y * 0.94);
    vec2 auv = vec2((cell.x + q.x) / 4.0, 1.0 - (cell.y * 0.5 + (1.0 - q.y) * 0.5));
    #ifdef USE_MAP
      vMapUv = auv;
    #endif
    #ifdef USE_ALPHAMAP
      vAlphaMapUv = auv;
    #endif
  }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vDry;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  {
    // fresh green -> yellow -> tan-brown, the veins keeping their darker line
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    vec3 yel = vec3(0.62, 0.52, 0.16) * (0.6 + 2.2 * lum);
    vec3 tan = vec3(0.42, 0.3, 0.17) * (0.7 + 2.0 * lum);
    vec3 c = mix(diffuseColor.rgb, yel, smoothstep(0.1, 0.5, vDry));
    diffuseColor.rgb = mix(c, tan, smoothstep(0.5, 0.95, vDry));
  }`);
  };
  mat.customProgramCacheKey = () => 'heroLitter';
  // dissolves in with distance (aFade per leaflet)
  addFade(mat, 'attr');
  return mat;
}
