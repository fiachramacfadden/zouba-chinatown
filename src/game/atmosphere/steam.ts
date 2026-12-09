// Steam: wisps rising from where food is cooked (the Maxwell stalls' woks and soup pots, the kopitiam counters
// at the shop front), and off the hot road when the sun comes out on a wet street.
//
// One instanced draw of soft billboards. A wisp is born at its source, rises at 0.3 to 0.6 m/s while it spreads
// and thins, and is gone in 2 to 4 s; the wind leans it. It is lit by what lights the air around it: the sky
// by day, the night light field at night (steam over a stall glows in the stall's light, the strongest cue in
// the night stall photographs). Road steam only appears with sun on a wet surface (film above a third, daytime,
// no rain falling) and fades as the film dries. Counts: low 0, medium 260, high 520 wisps.
import * as THREE from 'three';
import { atmoP, atmoQ } from './state';
import type { FieldRefs } from './rain';
import type { AtmoTier } from './switch';

export interface SteamSource {
  x: number;
  y: number;
  z: number;
  /** wisps per second */
  rate: number;
  /** 0 food (always), 1 road (only after rain in the sun) */
  kind: number;
}

const MAX: Record<AtmoTier, number> = { low: 0, medium: 260, high: 520 };

export class Steam {
  readonly mesh: THREE.Mesh;
  private src: SteamSource[] = [];
  private tier: AtmoTier = 'medium';
  private mat: THREE.ShaderMaterial;
  private A: THREE.InstancedBufferAttribute;
  private B: THREE.InstancedBufferAttribute;
  private next = 0;
  constructor(f: FieldRefs) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const n = MAX.high;
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.B = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    const b = this.B.array as Float32Array;
    for (let i = 0; i < b.length; i++) b[i] = Math.random();
    g.setAttribute('aA', this.A);
    g.setAttribute('aB', this.B);
    g.instanceCount = 0;
    const bx = f.box;
    this.mat = new THREE.ShaderMaterial({
      name: 'atmoSteam',
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        zbNight: { value: f.night },
        zbNightP: { value: f.nightP },
        uSky: { value: new THREE.Color(0.8, 0.82, 0.85) },
        uTime: { value: 0 },
        uWind: { value: 0.5 },
        uRoad: { value: 0 },
        uNightK: { value: 0 },
      },
      vertexShader: /* glsl */ `
uniform sampler2D zbNight;
uniform vec4 zbNightP;
uniform vec3 uSky;
uniform float uTime, uWind, uRoad, uNightK;
attribute vec4 aA; // source x, y, z, kind
attribute vec4 aB; // random
varying vec2 vUv;
varying float vA;
varying vec3 vCol;
void main() {
  float life = mix(2.0, 4.0, aB.x);
  float age = mod(uTime + aB.y * 17.0, life) / life;
  float rise = mix(0.3, 0.6, aB.z) * age * life;
  vec3 p = aA.xyz + vec3((aB.w - 0.5) * 0.5 + uWind * age * life * 0.35, rise, (aB.x - 0.5) * 0.5);
  float size = mix(0.12, 0.6, sqrt(age)) * (aA.w > 0.5 ? 2.2 : 1.0);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  p += (right * position.x + up * position.y) * size;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vUv = position.xy;
  float d = length(p - cameraPosition);
  vA = smoothstep(0.0, 0.12, age) * (1.0 - age) * (1.0 - age) * smoothstep(0.6, 2.0, d) * (1.0 - smoothstep(35.0, 55.0, d));
  vA *= aA.w > 0.5 ? uRoad * 0.5 : 1.0;
  vec4 nl = texture2D(zbNight, (p.xz - vec2(${bx.x0.toFixed(1)}, ${bx.z0.toFixed(1)})) / ${bx.size.toFixed(1)}) * ${bx.nightScale.toFixed(1)};
  vCol = uSky * 1.35 + (nl.rgb + vec3(1.0, 0.93, 0.82) * nl.a) * zbNightP.x * uNightK * 0.9;
}`,
      fragmentShader: /* glsl */ `
varying vec2 vUv;
varying float vA;
varying vec3 vCol;
void main() {
  float r2 = dot(vUv, vUv);
  float a = exp(-r2 * 3.2) * (1.0 - smoothstep(0.6, 1.0, r2)) * vA * 0.34;
  if (a < 0.002) discard;
  gl_FragColor = vec4(vCol * a, a);
}`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.name = 'atmoSteam';
    this.mesh.raycast = () => {};
  }
  setSources(s: SteamSource[]) {
    this.src = s;
    this.next = 0;
  }
  setTier(t: AtmoTier) {
    this.tier = t;
    this.next = 0;
  }
  count() {
    return (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount;
  }
  /** wisps go to the sources nearest the camera, re-chosen every second */
  update(cam: THREE.Camera, t: number, sky: THREE.Color, night: number, day: boolean) {
    const u = this.mat.uniforms;
    u.uTime.value = t;
    u.uWind.value = atmoQ.w;
    (u.uSky.value as THREE.Color).copy(sky);
    u.uNightK.value = night;
    // road steam: wet, warm road in the sun with the rain stopped
    u.uRoad.value = day && atmoP.x < 0.05 ? Math.max(0, atmoQ.x - 0.3) * (1 - atmoQ.y) : 0;
    if (t < this.next) return;
    this.next = t + 1;
    const max = MAX[this.tier];
    const g = this.mesh.geometry as THREE.InstancedBufferGeometry;
    if (!max || !this.src.length) {
      g.instanceCount = 0;
      this.mesh.visible = false;
      return;
    }
    const c = cam.position;
    const road = u.uRoad.value > 0.01;
    const near = this.src
      .filter((s) => s.kind === 0 || road)
      .map((s) => ({ s, d: (s.x - c.x) ** 2 + (s.z - c.z) ** 2 }))
      .filter((o) => o.d < 55 * 55)
      .sort((a, b) => a.d - b.d);
    const a = this.A.array as Float32Array;
    let n = 0;
    for (const { s } of near) {
      const k = Math.max(1, Math.round(s.rate * 3));
      for (let j = 0; j < k && n < max; j++, n++) a.set([s.x, s.y, s.z, s.kind], n * 4);
      if (n >= max) break;
    }
    g.instanceCount = n;
    this.mesh.visible = n > 0;
    this.A.needsUpdate = true;
  }
}
