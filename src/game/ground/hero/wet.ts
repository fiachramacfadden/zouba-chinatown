// Hero ground: rain and the street's planar reflection.
//
// After a tropical shower the street is a mirror only where water stands; elsewhere it is a dark,
// glossy film that reflects soft and broken. The environment map cannot show the shophouses, so the
// scene is drawn once more, mirrored in the street plane, into a small render target (half the
// screen's width and height), only while the street is wet and a hero stretch is near. The floor
// shaders read it through the projected position, pushed sideways by their own normal, and blur it
// with their roughness.
//
// Cost when wet: one extra scene render at a quarter of the pixels (RGBA16F: 8 bytes a pixel, 4 MB at
// 1920 x 1080); nothing when dry.
import * as THREE from 'three';

class SharedF { value: number; constructor(v: number) { this.value = v; } clone() { return this; } }

export const heroWet = {
  /** 0 dry .. 1 just after a heavy shower */
  wet: { value: 0 } as THREE.IUniform<number>,
  tex: { value: null as THREE.Texture | null } as THREE.IUniform<THREE.Texture | null>,
  mat: { value: new THREE.Matrix4() } as THREE.IUniform<THREE.Matrix4>,
  on: { value: 0 } as THREE.IUniform<number>,
};
void SharedF;

export const REFL_GLSL_PARS = /* glsl */ `
uniform sampler2D hgRefl;
uniform mat4 hgReflMat;
uniform float hgReflOn;
`;

/** after the engine's IBL: swap the environment's specular for the mirrored street where it is wet */
export const REFL_GLSL_APPLY = /* glsl */ `
#if defined( USE_ENVMAP ) || defined( STANDARD )
if (hgReflOn > 0.5 && (hgWetF > 0.02 || hgPud > 0.02)) {
  vec4 rp = hgReflMat * vec4(vHgW, 1.0);
  vec2 ruv = rp.xy / rp.w;
  // the surface's own normal breaks the reflection up (view-space xz of the perturbed normal)
  vec3 nw = (vec4(normal, 0.0) * viewMatrix).xyz;
  ruv += nw.xz * (0.04 + 0.25 * material.roughness);
  float r = material.roughness;
  // blur grows with roughness: a puddle is a mirror, a wet film on the aggregate smears it to streaks
  // (stretched along the view, as on a real wet road: the film's facets tilt mostly towards the camera)
  vec2 px = vec2(0.003, 0.012) * (0.2 + r * 9.0) * (1.0 - hgPud * 0.85);
  vec3 refl = texture2D(hgRefl, ruv).rgb * 0.2;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.785398 + 0.39;
    vec2 o = vec2(cos(a), sin(a)) * px * (0.55 + 0.45 * float(i & 1));
    refl += texture2D(hgRefl, ruv + o).rgb * 0.1;
  }
  float edge = smoothstep(0.0, 0.04, ruv.x) * smoothstep(1.0, 0.96, ruv.x) * smoothstep(0.0, 0.04, ruv.y) * smoothstep(1.0, 0.96, ruv.y);
  float k = max(hgPud, hgWetF * 0.65 * (1.0 - smoothstep(0.08, 0.5, r))) * edge;
  radiance = mix(radiance, refl, k);
}
#endif
`;

/**
 * The mirror camera and target. `update()` is called once per frame before the main render (the
 * engine, or the bench), with the hero meshes hidden so the street does not reflect itself.
 */
export class HeroReflection {
  readonly rt: THREE.WebGLRenderTarget;
  private cam = new THREE.PerspectiveCamera();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.06);
  enabled = true;
  constructor(w: number, h: number) {
    this.rt = new THREE.WebGLRenderTarget(Math.max(4, w >> 1), Math.max(4, h >> 1), { type: THREE.HalfFloatType, depthBuffer: true });
    this.rt.texture.name = 'heroReflection';
    heroWet.tex.value = this.rt.texture;
  }
  setSize(w: number, h: number) {
    this.rt.setSize(Math.max(4, w >> 1), Math.max(4, h >> 1));
  }
  /** mirror `camera` in the street plane (y = 0.06 m: between the road and the footway) and draw `scene` */
  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, hide: THREE.Object3D[]) {
    if (!this.enabled || heroWet.wet.value < 0.02) {
      heroWet.on.value = 0;
      return;
    }
    const c = this.cam;
    c.copy(camera);
    const y0 = -this.plane.constant;
    c.position.y = 2 * y0 - camera.position.y;
    // mirror the orientation: reflect the forward and up vectors in the plane
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    fwd.y = -fwd.y;
    up.y = -up.y;
    c.up.copy(up);
    c.lookAt(c.position.clone().add(fwd));
    c.updateMatrixWorld();
    c.projectionMatrix.copy(camera.projectionMatrix);
    // oblique near plane at the street plane, so nothing under the street is drawn
    const clip = new THREE.Vector4();
    const pl = this.plane.clone().applyMatrix4(c.matrixWorldInverse);
    clip.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
    const P = c.projectionMatrix;
    const q = new THREE.Vector4(
      (Math.sign(clip.x) + P.elements[8]) / P.elements[0],
      (Math.sign(clip.y) + P.elements[9]) / P.elements[5],
      -1.0,
      (1.0 + P.elements[10]) / P.elements[14]
    );
    clip.multiplyScalar(2.0 / clip.dot(q));
    P.elements[2] = clip.x;
    P.elements[6] = clip.y;
    P.elements[10] = clip.z + 1.0;
    P.elements[14] = clip.w;
    c.projectionMatrixInverse.copy(P).invert();
    // texture matrix: world -> mirror clip -> 0..1
    heroWet.mat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(P).multiply(c.matrixWorldInverse);
    const vis = hide.map((o) => o.visible);
    hide.forEach((o) => (o.visible = false));
    heroWet.on.value = 0; // the floors in the reflection pass do not read the target they write
    const prevT = renderer.getRenderTarget();
    const prevVp = renderer.getViewport(new THREE.Vector4()), prevSc = renderer.getScissor(new THREE.Vector4());
    const prevScT = renderer.getScissorTest(), prevAuto = renderer.autoClear;
    const prevInfo = renderer.info.autoReset;
    renderer.info.autoReset = false;
    renderer.autoClear = true;
    renderer.setScissorTest(false);
    const prevX = renderer.xr.enabled;
    const prevShadow = renderer.shadowMap.autoUpdate;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, c);
    renderer.setRenderTarget(prevT);
    renderer.setViewport(prevVp);
    renderer.setScissor(prevSc);
    renderer.setScissorTest(prevScT);
    renderer.autoClear = prevAuto;
    renderer.info.autoReset = prevInfo;
    renderer.xr.enabled = prevX;
    renderer.shadowMap.autoUpdate = prevShadow;
    hide.forEach((o, i) => (o.visible = vis[i]));
    heroWet.on.value = 1;
  }
}
