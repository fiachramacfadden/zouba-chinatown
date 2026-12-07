// Tyre feedback: skid marks (a ring buffer of decal quads) and tyre smoke (one Points draw call).
import * as THREE from 'three';

const SKID_SEGS = 900;

export class SkidMarks {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array;
  private col: Float32Array;
  private head = 0;
  private dirty = false;
  /** Last point and side vector per track (one track per wheel). */
  private last = new Map<number, { x: number; y: number; z: number; on: boolean }>();

  constructor() {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(SKID_SEGS * 4 * 3);
    this.col = new Float32Array(SKID_SEGS * 4 * 4);
    const idx = new Uint16Array(SKID_SEGS * 6);
    for (let i = 0; i < SKID_SEGS; i++) {
      const v = i * 4, k = i * 6;
      idx[k] = v; idx[k + 1] = v + 2; idx[k + 2] = v + 1;
      idx[k + 3] = v + 1; idx[k + 4] = v + 2; idx[k + 5] = v + 3;
    }
    // Park every vertex far below the world until used.
    for (let i = 1; i < this.pos.length; i += 3) this.pos[i] = -1000;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.MeshBasicMaterial({
      color: 0x16130f,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.name = 'skidMarks';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.matrixAutoUpdate = false;
  }

  /** Lay rubber for track `id` at (x, y, z) with intensity 0..1; `sx, sz` is the unit vector across the tyre. */
  add(id: number, x: number, y: number, z: number, sx: number, sz: number, intensity: number, width = 0.24) {
    const prev = this.last.get(id);
    if (intensity < 0.12) {
      if (prev) prev.on = false;
      return;
    }
    if (!prev || !prev.on) {
      this.last.set(id, { x, y, z, on: true });
      return;
    }
    const dx = x - prev.x, dz = z - prev.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < 0.3 * 0.3) return;
    if (d2 > 4 * 4) {
      // Teleport or a huge frame gap: start a fresh mark.
      prev.x = x; prev.y = y; prev.z = z;
      return;
    }
    const hw = width / 2;
    const i = this.head;
    this.head = (this.head + 1) % SKID_SEGS;
    const p = this.pos, c = this.col, o = i * 12, oc = i * 16;
    const y0 = prev.y + 0.018, y1 = y + 0.018;
    p[o] = prev.x + sx * hw; p[o + 1] = y0; p[o + 2] = prev.z + sz * hw;
    p[o + 3] = prev.x - sx * hw; p[o + 4] = y0; p[o + 5] = prev.z - sz * hw;
    p[o + 6] = x + sx * hw; p[o + 7] = y1; p[o + 8] = z + sz * hw;
    p[o + 9] = x - sx * hw; p[o + 10] = y1; p[o + 11] = z - sz * hw;
    const a = Math.min(0.62, 0.18 + intensity * 0.5);
    for (let k = 0; k < 4; k++) { c[oc + k * 4] = 1; c[oc + k * 4 + 1] = 1; c[oc + k * 4 + 2] = 1; c[oc + k * 4 + 3] = a; }
    prev.x = x; prev.y = y; prev.z = z;
    this.dirty = true;
  }

  break(id: number) {
    const prev = this.last.get(id);
    if (prev) prev.on = false;
  }

  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
  }
}

const SMOKE_N = 160;

export class TyreSmoke {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private vel: Float32Array;
  private age: Float32Array;
  private life: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  private next = 0;
  private live = 0;
  private mat: THREE.ShaderMaterial;

  constructor() {
    this.pos = new Float32Array(SMOKE_N * 3);
    this.vel = new Float32Array(SMOKE_N * 3);
    this.age = new Float32Array(SMOKE_N).fill(1e9);
    this.life = new Float32Array(SMOKE_N).fill(1);
    this.size = new Float32Array(SMOKE_N);
    this.alpha = new Float32Array(SMOKE_N);
    for (let i = 1; i < this.pos.length; i += 3) this.pos[i] = -1000;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 }, uTint: { value: new THREE.Color(0.86, 0.86, 0.84) } },
      vertexShader: /* glsl */ `
        attribute float aSize; attribute float aAlpha; uniform float uScale; varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uScale / max(0.5, -mv.z);
          vA = aAlpha;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTint; varying float vA;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = dot(d, d) * 4.0;
          float a = vA * smoothstep(1.0, 0.0, r) * (0.75 + 0.25 * sin(gl_PointCoord.x * 9.0 + gl_PointCoord.y * 7.0));
          if (a < 0.004) discard;
          gl_FragColor = vec4(uTint, a);
        }`,
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.name = 'tyreSmoke';
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    this.points.matrixAutoUpdate = false;
  }

  /** Night: darker, cooler smoke so it does not glow. */
  setTint(r: number, g: number, b: number) {
    this.mat.uniforms.uTint.value.setRGB(r, g, b);
  }

  setViewport(heightPx: number, fovDeg: number) {
    this.mat.uniforms.uScale.value = heightPx / (2 * Math.tan((fovDeg * Math.PI) / 360));
  }

  emit(x: number, y: number, z: number, vx: number, vz: number, strength: number) {
    const i = this.next;
    this.next = (this.next + 1) % SMOKE_N;
    const o = i * 3;
    this.pos[o] = x + (Math.random() - 0.5) * 0.3;
    this.pos[o + 1] = y + 0.15;
    this.pos[o + 2] = z + (Math.random() - 0.5) * 0.3;
    this.vel[o] = vx * 0.25 + (Math.random() - 0.5) * 1.2;
    this.vel[o + 1] = 0.5 + Math.random() * 0.6;
    this.vel[o + 2] = vz * 0.25 + (Math.random() - 0.5) * 1.2;
    this.age[i] = 0;
    this.life[i] = 1.1 + Math.random() * 0.9 + strength * 0.6;
    this.size[i] = 0.7;
    this.alpha[i] = 0;
    this.live = SMOKE_N;
  }

  update(dt: number) {
    if (this.live <= 0) return;
    let alive = 0;
    const drag = Math.exp(-dt * 1.8);
    for (let i = 0; i < SMOKE_N; i++) {
      const a = this.age[i];
      if (a > this.life[i]) {
        if (this.alpha[i] !== 0) { this.alpha[i] = 0; this.pos[i * 3 + 1] = -1000; }
        continue;
      }
      alive++;
      const na = a + dt;
      this.age[i] = na;
      const o = i * 3;
      this.vel[o] *= drag; this.vel[o + 2] *= drag; this.vel[o + 1] *= Math.exp(-dt * 0.6);
      this.pos[o] += this.vel[o] * dt;
      this.pos[o + 1] += this.vel[o + 1] * dt;
      this.pos[o + 2] += this.vel[o + 2] * dt;
      const t = na / this.life[i];
      this.size[i] = 0.8 + t * 4.2;
      this.alpha[i] = 0.34 * Math.min(1, t * 6) * (1 - t) * (1 - t);
    }
    this.live = alive;
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
    g.attributes.aAlpha.needsUpdate = true;
  }
}
