import * as THREE from 'three';
import { NOISE_GLSL, crumbTexture } from './crumbVolume';

// Steam off a hot drink, warmth off toast: thin, slow, mostly not there. A few upright sheets
// that turn to the camera; the vapour is a noise field scrolling upward through them, so wisps
// form, lean, thin and vanish. It adds a little light (it scatters what falls on it), never dark.

export interface SteamOpts {
  /** radius of the source (m) and how high the wisps reach (m) */
  radius: number;
  height: number;
  /** 0..1: kopi is about 0.5, toast 0.15 */
  strength: number;
  seed?: number;
}

export class HeroSteam {
  readonly mesh: THREE.Mesh;
  private readonly u: { uTime: THREE.IUniform<number>; uStrength: THREE.IUniform<number> };
  constructor(o: SteamOpts) {
    const N = 5, pos: number[] = [], uv: number[] = [], off: number[] = [], idx: number[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + (o.seed ?? 0), r = o.radius * 0.45 * ((i % 2) + 0.4);
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r, b = i * 4;
      for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { pos.push(cx, v * o.height, cz); uv.push(u, v); off.push((u - 0.5) * o.radius * 2.4, i); }
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aOff', new THREE.Float32BufferAttribute(off, 2));
    g.setIndex(idx);
    this.u = { uTime: { value: 0 }, uStrength: { value: o.strength } };
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.u, uCrumb: { value: crumbTexture() } },
      vertexShader: /* glsl */ `
        attribute vec2 aOff; varying vec2 vUv; varying float vId; varying vec3 vP;
        void main() {
          vUv = uv; vId = aOff.y;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          mv.x += aOff.x * (1.0 + uv.y * 0.9);   // the sheet faces the camera and widens as it rises
          vP = position * 1000.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform highp sampler3D uCrumb; uniform float uTime; uniform float uStrength; varying vec2 vUv; varying float vId; varying vec3 vP;
        ${NOISE_GLSL}
        void main() {
          float x = (vUv.x - 0.5) * 2.0;
          vec3 q = vec3(x * 26.0 + vId * 37.0, vP.y * 0.55 - uTime * 14.0, vId * 11.0 + uTime * 2.0);
          float lean = (crumbN(q * 0.4, 90.0, 0.2).a - 0.5) * 1.4 * vUv.y;
          float n = crumbN(vec3(q.x + lean * 26.0, q.y, q.z), 70.0, 0.5).a * 0.65 + crumbN(q, 23.0, 0.1).a * 0.35;
          float wisp = smoothstep(0.5, 0.78, n);
          float edge = (1.0 - x * x) * smoothstep(0.0, 0.12, vUv.y) * pow(1.0 - vUv.y, 1.6);
          float a = wisp * edge * uStrength * 0.5;
          gl_FragColor = vec4(vec3(1.0) * a, a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
    });
    mat.toneMapped = true;
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.mesh.userData.noShadow = true;
    this.mesh.userData.steam = true;
  }
  /** seconds since the drink was set down */
  update(t: number) {
    this.u.uTime.value = t;
  }
  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
