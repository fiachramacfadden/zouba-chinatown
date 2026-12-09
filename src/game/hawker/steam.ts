// Steam and smoke from pots, woks and grills: one instanced draw of camera-facing soft sprites,
// animated entirely in the vertex shader (rise, drift, grow, fade), no per-frame CPU work.
import * as THREE from 'three';

function puffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  // soft billow: a few overlapping radial blobs
  let s = 3;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9; i++) {
    const x = 64 + (r() - 0.5) * 40, y = 64 + (r() - 0.5) * 40, rr = 26 + r() * 30;
    const gr = g.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, 'rgba(255,255,255,0.32)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }
  // the blobs reach past the quad's edge: fade everything to nothing well inside it, so no puff ever
  // shows a straight edge or a corner
  g.globalCompositeOperation = 'destination-in';
  const edge = g.createRadialGradient(64, 64, 20, 64, 64, 62);
  edge.addColorStop(0, 'rgba(0,0,0,1)');
  edge.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = edge;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  return t;
}

export interface SteamSource {
  x: number;
  y: number;
  z: number;
  /** puffs from this source */
  n: number;
  /** 0 = white steam, 1 = grey smoke */
  smoke?: number;
  size?: number;
}

export class Steam {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  constructor(sources: SteamSource[]) {
    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.attributes.position);
    geo.setAttribute('uv', quad.attributes.uv);
    const origin: number[] = [], params: number[] = [];
    let k = 0;
    for (const s of sources)
      for (let i = 0; i < s.n; i++) {
        origin.push(s.x, s.y, s.z);
        // phase, speed, size, smoke
        params.push((i / s.n + (k++ * 0.137) % 1) % 1, 0.75 + ((k * 0.31) % 1) * 0.5, s.size ?? 1, s.smoke ?? 0);
      }
    geo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(new Float32Array(origin), 3));
    geo.setAttribute('aParams', new THREE.InstancedBufferAttribute(new Float32Array(params), 4));
    geo.instanceCount = origin.length / 3;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uMap: { value: puffTexture() }, uFade: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec3 aOrigin; attribute vec4 aParams;
        uniform float uTime;
        varying vec2 vUv; varying float vA; varying float vSmoke;
        void main() {
          float t = fract(uTime * 0.22 * aParams.y + aParams.x);
          vec3 p = aOrigin + vec3(sin(uTime * 0.7 + aParams.x * 20.0) * 0.08 * t, t * 1.35, cos(uTime * 0.5 + aParams.x * 13.0) * 0.06 * t);
          float size = aParams.z * (0.18 + t * 0.75);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float a = aParams.x * 40.0 + uTime * 0.3;
          vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
          mv.xy += q * size;
          gl_Position = projectionMatrix * mv;
          vUv = uv;
          vA = smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.45, 1.0, t));
          vSmoke = aParams.w;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uFade;
        varying vec2 vUv; varying float vA; varying float vSmoke;
        void main() {
          float m = texture2D(uMap, vUv).a;
          vec3 col = mix(vec3(0.96, 0.97, 0.98), vec3(0.62, 0.6, 0.58), vSmoke);
          gl_FragColor = vec4(col, m * vA * 0.55 * uFade);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.name = 'hawkerSteam';
  }
  update(t: number) {
    this.mat.uniforms.uTime.value = t;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mat.uniforms.uMap.value as THREE.Texture).dispose();
    this.mat.dispose();
  }
}
