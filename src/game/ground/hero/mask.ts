// Hero ground: hide the old street floor inside the hero stretches.
//
// The old floor (streetscape.ts: footpath plane, asphalt ribbons, kerbs, gratings, paint, covers,
// tactile) is left built, so placements and collisions are unchanged; its materials get a discard
// inside each stretch's box (frame origin, direction, s and c range). Only materials marked with
// hideUnderHero() are touched; the props standing on the street are not.
import * as THREE from 'three';
import type { StretchData } from './stretch';

const MAX = 4;
class SharedArr<T> { value: T; constructor(v: T) { this.value = v; } clone() { return this; } }
export const heroMask = {
  frames: new SharedArr<THREE.Vector4[]>(Array.from({ length: MAX }, () => new THREE.Vector4(0, 0, 1, 0))),
  boxes: new SharedArr<THREE.Vector4[]>(Array.from({ length: MAX }, () => new THREE.Vector4(0, -1, 0, -1))),
};

/** set the boxes (s0, s1, c0, c1, local to each stretch) */
export function setHeroMask(list: { data: StretchData; box: { s0: number; s1: number; c0: number; c1: number } }[]) {
  list.slice(0, MAX).forEach(({ data: d, box }, i) => {
    heroMask.frames.value[i].set(d.O[0], d.O[1], d.u[0], d.u[1]);
    // a centimetre inside the hero edge, so no gap opens at the seam
    heroMask.boxes.value[i].set(box.s0 + 0.01, box.s1 - 0.01, box.c0 + 0.01, box.c1 - 0.01);
  });
}

const PARS = /* glsl */ `
uniform vec4 zbHeroF[${MAX}];
uniform vec4 zbHeroB[${MAX}];
varying vec3 vZbHeroW;
`;
const TEST = /* glsl */ `
for (int i = 0; i < ${MAX}; i++) {
  vec2 dq = vZbHeroW.xz - zbHeroF[i].xy;
  float hs = dq.x * zbHeroF[i].z + dq.y * zbHeroF[i].w, hc = -dq.x * zbHeroF[i].w + dq.y * zbHeroF[i].z;
  if (hs > zbHeroB[i].x && hs < zbHeroB[i].y && hc > zbHeroB[i].z && hc < zbHeroB[i].w) discard;
}
`;

/** add the discard to a material (keeps its own onBeforeCompile and program cache key) */
export function hideUnderHero(m: THREE.Material) {
  if ((m as any).__zbHero) return;
  (m as any).__zbHero = true;
  const prev = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.zbHeroF = heroMask.frames as unknown as THREE.IUniform;
    sh.uniforms.zbHeroB = heroMask.boxes as unknown as THREE.IUniform;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vZbHeroW;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n#ifdef USE_INSTANCING\nvZbHeroW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvZbHeroW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif'
      );
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS).replace('void main() {', 'void main() {\n' + TEST);
  };
  m.customProgramCacheKey = () => prevKey.call(m) + '|zbHero';
  m.needsUpdate = true;
}

/** hide every flat, street-level mesh (top below 0.2 m) among `objs` and their children */
export function hideOldFloor(objs: THREE.Object3D[]) {
  let n = 0;
  const box = new THREE.Box3();
  for (const o of objs)
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      if (/^hero/.test(m.name)) return;
      box.setFromObject(m);
      if (box.max.y > 0.2) return;
      for (const mat of ([] as THREE.Material[]).concat(m.material)) hideUnderHero(mat);
      n++;
    });
  return n;
}
