// The engine's per-frame call into the hero ground. A no-op until the (lazily loaded) hero ground has
// registered its frame function, so the default game never loads the hero code.
import type * as THREE from 'three';

type FrameFn = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) => void;
let fn: FrameFn | null = null;
export function setHeroFrame(f: FrameFn) {
  fn = f;
}
export function heroGroundFrame(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  if (fn) fn(renderer, scene, camera);
}
