// Cross-fade between the near crowd (full skinned bodies) and the far crowd (baked instanced bodies), switch
// heroCrowd. Both are opaque: the fade is a screen-door dissolve (a fragment is kept when a per-pixel noise value
// is below the fade), so there is no sorting, no transparency pass and the depth buffer stays right. Over the
// hand-off band both are drawn with fades that sum to one, so a person dissolves from one into the other instead of
// popping, and never disappears while a body is still being made.
import * as THREE from 'three';

const NOISE = /* glsl */ `
  // interleaved gradient noise (Jimenez 2014): even, stable per pixel
  float zbIgn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
`;

const ORIG = new WeakMap<THREE.Material, THREE.Material>();
/** The material a fading clone was made from (the far crowd bakes from the originals). */
export function unfaded(m: THREE.Material): THREE.Material {
  return ORIG.get(m) ?? m;
}

/** Clone a body material with a `zbFade` uniform (1 = solid, 0 = gone); one per near body. */
export function fadeUniformMaterial(m: THREE.Material): THREE.Material & { userData: { zbFade: { value: number } } } {
  const c = m.clone() as THREE.Material & { userData: { zbFade: { value: number } } };
  ORIG.set(c, m);
  const u = { value: 1 };
  c.userData.zbFade = u;
  const prev = m.onBeforeCompile;
  c.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.zbFade = u;
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform float zbFade;\nvoid main() {')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${NOISE}\n  if (zbFade < 0.999 && zbIgn >= zbFade) discard;`);
  };
  const key = m.customProgramCacheKey?.bind(m);
  c.customProgramCacheKey = () => (key ? key() : '') + '|zbFadeU';
  return c;
}

/** Clone a far-crowd material to read a per-instance fade from the `zbFade` instanced attribute. It keeps the
 *  pixels the near body drops (noise >= the near fade, which is 1 - this fade), so over the hand-off band the two
 *  tile the figure exactly: keeping noise < fade on both sides left holes through to the street behind (people
 *  speckled with sky and paving at 12-20 m in the v04 frame) where the two overlapped elsewhere. */
export function fadeInstancedMaterial(m: THREE.Material): THREE.Material {
  const c = m.clone();
  const prev = m.onBeforeCompile;
  c.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'attribute float zbFade;\nvarying float vZbFade;\nvoid main() {\n  vZbFade = zbFade;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'varying float vZbFade;\nvoid main() {')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${NOISE}\n  if (vZbFade < 0.999 && zbIgn < 1.0 - vZbFade) discard;`);
  };
  const key = m.customProgramCacheKey?.bind(m);
  c.customProgramCacheKey = () => (key ? key() : '') + '|zbFadeI';
  return c;
}

/** Give every mesh under a body its own fading materials; returns the fade uniforms to drive. */
export function makeBodyFadeable(root: THREE.Object3D): { value: number }[] {
  const out: { value: number }[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((mm) => {
        const f = fadeUniformMaterial(mm);
        out.push(f.userData.zbFade);
        return f;
      });
    } else {
      const f = fadeUniformMaterial(mesh.material);
      out.push(f.userData.zbFade);
      mesh.material = f;
    }
  });
  return out;
}
