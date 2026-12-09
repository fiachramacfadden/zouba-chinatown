// Steam and smoke from pots, woks and grills: one instanced draw of camera-facing soft sprites,
// animated entirely in the vertex shader (rise, drift, grow, fade), no per-frame CPU work.
import * as THREE from 'three';

/**
 * One wisp: many small faint blobs scattered in a loose column, so a puff is ragged and thin, never a
 * round disc, and fades to nothing well inside the quad (no edge or corner can show).
 */
function puffTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) {
    // a column that leans and widens towards the top
    const t = r();
    const x = 64 + (r() - 0.5) * (16 + 30 * t) + Math.sin(t * 5.5) * 7;
    const y = 104 - t * 80;
    const rr = 7 + r() * (8 + 10 * t);
    const gr = g.createRadialGradient(x, y, 0, x, y, rr);
    const a = 0.05 + r() * 0.08;
    gr.addColorStop(0, `rgba(255,255,255,${a.toFixed(3)})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }
  g.globalCompositeOperation = 'destination-in';
  const edge = g.createRadialGradient(64, 64, 18, 64, 64, 62);
  edge.addColorStop(0, 'rgba(0,0,0,1)');
  edge.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = edge;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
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
          // the wisp stays upright (it rises), leaning a little with the drift; mirrored on half the puffs
          float a = sin(uTime * 0.6 + aParams.x * 17.0) * 0.35;
          vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * (position.xy * vec2(fract(aParams.x * 7.0) > 0.5 ? 1.0 : -1.0, 1.3));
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
          gl_FragColor = vec4(col, m * vA * 0.42 * uFade);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.name = 'steam'; // GI bakes skip it by name (a translucent plume is solid to a path tracer)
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
