// Pooled crash effects: glass and trim shards that settle on the road and stay a while, bumpers and
// panels that come off, spark streaks from scraping metal, engine smoke, fire and the fireball of an
// explosion. Every pool has a fixed capacity built at start-up; updates run only while something is
// live and allocate nothing.
import * as THREE from 'three';

const G = 9.81;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Instanced shards: glass cubes, plastic and metal bits. They bounce, settle, lie there, then shrink away. */
class ShardPool {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private readonly f: Record<'px' | 'py' | 'pz' | 'vx' | 'vy' | 'vz' | 'ax' | 'ay' | 'az' | 'wx' | 'wy' | 'life' | 'size' | 'flat', Float32Array>;
  private rest: Uint8Array;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  private dirtyColor = false;

  constructor(readonly cap: number, geo: THREE.BufferGeometry, mat: THREE.Material, name: string) {
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.name = name;
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, this.c.set(0xffffff));
    this.mesh.userData.noBatch = true;
    const mk = () => new Float32Array(cap);
    this.f = { px: mk(), py: mk(), pz: mk(), vx: mk(), vy: mk(), vz: mk(), ax: mk(), ay: mk(), az: mk(), wx: mk(), wy: mk(), life: mk(), size: mk(), flat: mk() };
    this.rest = new Uint8Array(cap);
  }

  get active() {
    return this.n;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, color: number, life: number, flat = 0.5) {
    let i = this.n;
    if (i >= this.cap) i = (Math.random() * this.cap) | 0; // full: recycle one at random
    else this.n++;
    const f = this.f;
    f.px[i] = x; f.py[i] = y; f.pz[i] = z;
    f.vx[i] = vx; f.vy[i] = vy; f.vz[i] = vz;
    f.ax[i] = Math.random() * 6.28; f.ay[i] = Math.random() * 6.28; f.az[i] = Math.random() * 6.28;
    f.wx[i] = rnd(-20, 20); f.wy[i] = rnd(-20, 20);
    f.life[i] = life;
    f.size[i] = size;
    f.flat[i] = flat;
    this.rest[i] = 0;
    this.mesh.setColorAt(i, this.c.set(color).multiplyScalar(rnd(0.8, 1.15)));
    this.dirtyColor = true;
  }

  private kill(i: number) {
    const j = --this.n;
    if (i === j) return;
    const f = this.f;
    for (const k in f) {
      const a = f[k as keyof typeof f];
      a[i] = a[j];
    }
    this.rest[i] = this.rest[j];
    if (this.mesh.instanceColor) {
      this.mesh.getColorAt(j, this.c);
      this.mesh.setColorAt(i, this.c);
      this.dirtyColor = true;
    }
  }

  update(dt: number, floorY: (x: number, z: number) => number) {
    if (!this.n) {
      this.mesh.count = 0;
      return;
    }
    const f = this.f;
    for (let i = this.n - 1; i >= 0; i--) {
      f.life[i] -= dt;
      if (f.life[i] <= 0) {
        this.kill(i);
        continue;
      }
      if (!this.rest[i]) {
        const k = Math.exp(-0.35 * dt);
        f.vx[i] *= k; f.vz[i] *= k;
        f.vy[i] -= G * dt;
        f.px[i] += f.vx[i] * dt; f.py[i] += f.vy[i] * dt; f.pz[i] += f.vz[i] * dt;
        f.ax[i] += f.wx[i] * dt; f.ay[i] += f.wy[i] * dt;
        const fy = floorY(f.px[i], f.pz[i]) + f.size[i] * 0.25;
        if (f.py[i] < fy) {
          f.py[i] = fy;
          if (Math.abs(f.vy[i]) < 1.1) {
            // settle flat on the road, keeping a random spin about the vertical
            this.rest[i] = 1;
            f.ax[i] = Math.round(f.ax[i] / Math.PI) * Math.PI;
            f.az[i] = 0;
          } else {
            f.vy[i] *= -0.28; f.vx[i] *= 0.55; f.vz[i] *= 0.55; f.wx[i] *= 0.5; f.wy[i] *= 0.5;
          }
        }
      }
      const sc = f.size[i] * Math.min(1, f.life[i] * 0.5);
      this.q.setFromEuler(this.e.set(f.ax[i], f.ay[i], f.az[i]));
      this.m.compose(this.p.set(f.px[i], f.py[i], f.pz[i]), this.q, this.s.set(sc, sc * f.flat[i], sc * (0.6 + f.flat[i] * 0.5)));
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.dirtyColor && this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
      this.dirtyColor = false;
    }
  }

  clear() {
    this.n = 0;
    this.mesh.count = 0;
  }
}

/** A broken-off lump (plaster, brick, plastic): an irregular faceted chunk, not a cube. */
function chunkGeometry() {
  const g = new THREE.IcosahedronGeometry(0.62, 0).toNonIndexed();
  const p = g.attributes.position as THREE.BufferAttribute;
  // the same corner must move the same way in every face that shares it: jitter by position hash
  const h = (x: number, y: number, z: number, k: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 19.3) * 43758.5453;
    return s - Math.floor(s);
  };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.62 + h(x, y, z, 1) * 0.6;
    p.setXYZ(i, x * k * (0.8 + h(x, y, z, 2) * 0.4), y * k, z * k * (0.8 + h(x, y, z, 3) * 0.4));
  }
  g.computeVertexNormals();
  return g;
}

/** A part that came off (bumper cover, bonnet skin): a rigid body that tumbles, lands and stays. */
interface Part {
  mesh: THREE.Mesh;
  vx: number; vy: number; vz: number;
  wx: number; wy: number; wz: number;
  life: number;
  rest: boolean;
  half: number;
}

const PART_CAP = 10;

/** Bumper cover: a shallow curved shell with a black lower lip, built once and scaled per car. */
function bumperGeometry() {
  const segs = 18;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  // a strip across x in [-1, 1], wrapping back at the ends; rows: top, mid, lip
  const rows: [number, number, number, number][] = [
    // y, inset, paint (1) or black (0), forward bulge
    [0.17, 0.03, 1, 0.0],
    [0.06, 0.0, 1, 0.03],
    [-0.06, 0.0, 1, 0.03],
    [-0.1, 0.01, 0, 0.02],
    [-0.17, 0.05, 0, 0.0],
  ];
  for (let r = 0; r < rows.length; r++) {
    const [y, inset, paint, bulge] = rows[r];
    for (let i = 0; i <= segs; i++) {
      const u = -1 + (2 * i) / segs;
      const wrap = Math.max(0, Math.abs(u) - 0.8) / 0.2; // 0..1 at the corners
      const x = u * (1 - 0.05 * wrap);
      const z = bulge + 0.06 * Math.cos(u * Math.PI * 0.5) - inset - wrap * wrap * 0.3;
      pos.push(x, y, z);
      const c = paint ? 1 : 0.06;
      col.push(c, c, c);
    }
  }
  const w = segs + 1;
  for (let r = 0; r < rows.length - 1; r++)
    for (let i = 0; i < segs; i++) {
      const a = r * w + i, b = a + 1, c = a + w, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Spark streaks: additive line segments from each spark's position back along its velocity. */
const SPARK_CAP = 320;
class Sparks {
  readonly lines: THREE.LineSegments;
  private pos: Float32Array;
  private col: Float32Array;
  private px = new Float32Array(SPARK_CAP);
  private py = new Float32Array(SPARK_CAP);
  private pz = new Float32Array(SPARK_CAP);
  private vx = new Float32Array(SPARK_CAP);
  private vy = new Float32Array(SPARK_CAP);
  private vz = new Float32Array(SPARK_CAP);
  private life = new Float32Array(SPARK_CAP);
  private life0 = new Float32Array(SPARK_CAP);
  private next = 0;
  private live = 0;

  constructor() {
    this.pos = new Float32Array(SPARK_CAP * 6);
    this.col = new Float32Array(SPARK_CAP * 6);
    for (let i = 1; i < this.pos.length; i += 3) this.pos[i] = -1000;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.lines = new THREE.LineSegments(g, m);
    this.lines.name = 'crashSparks';
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 3;
    this.lines.matrixAutoUpdate = false;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number) {
    const i = this.next;
    this.next = (this.next + 1) % SPARK_CAP;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.life[i] = life;
    this.life0[i] = life;
    this.live = SPARK_CAP;
  }

  update(dt: number, floorY: (x: number, z: number) => number) {
    if (!this.live) return;
    let alive = 0;
    const p = this.pos, c = this.col;
    for (let i = 0; i < SPARK_CAP; i++) {
      const o = i * 6;
      if (this.life[i] <= 0) {
        if (p[o + 1] !== -1000) { p[o + 1] = -1000; p[o + 4] = -1000; c[o] = c[o + 1] = c[o + 2] = c[o + 3] = c[o + 4] = c[o + 5] = 0; }
        continue;
      }
      alive++;
      this.life[i] -= dt;
      this.vy[i] -= G * dt;
      this.px[i] += this.vx[i] * dt; this.py[i] += this.vy[i] * dt; this.pz[i] += this.vz[i] * dt;
      const fy = floorY(this.px[i], this.pz[i]) + 0.01;
      if (this.py[i] < fy) {
        // skitter along the road
        this.py[i] = fy;
        this.vy[i] = Math.abs(this.vy[i]) * 0.25;
        this.vx[i] *= 0.7; this.vz[i] *= 0.7;
      }
      const t = Math.max(0, this.life[i] / this.life0[i]);
      const tail = 0.022 + 0.01 * t;
      p[o] = this.px[i]; p[o + 1] = this.py[i]; p[o + 2] = this.pz[i];
      p[o + 3] = this.px[i] - this.vx[i] * tail; p[o + 4] = this.py[i] - this.vy[i] * tail; p[o + 5] = this.pz[i] - this.vz[i] * tail;
      // white-hot head cooling to orange, the tail dimmer
      const hot = t * t;
      c[o] = 4 * t; c[o + 1] = (1.2 + 2 * hot) * t; c[o + 2] = (0.25 + 1.6 * hot) * t;
      c[o + 3] = 1.4 * t; c[o + 4] = 0.35 * t; c[o + 5] = 0.05 * t;
    }
    this.live = alive;
    const g = this.lines.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
  }
}

/** Soft billboard particles: smoke (normal blending, per-particle grey) or fire (additive, colour by age). */
class Puffs {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private vel: Float32Array;
  private age: Float32Array;
  private life: Float32Array;
  private size: Float32Array;
  private size0: Float32Array;
  private grow: Float32Array;
  private alpha: Float32Array;
  private shade: Float32Array;
  private peak: Float32Array;
  private next = 0;
  private live = 0;
  readonly mat: THREE.ShaderMaterial;

  constructor(readonly cap: number, readonly fire: boolean, name: string) {
    this.pos = new Float32Array(cap * 3);
    this.vel = new Float32Array(cap * 3);
    this.age = new Float32Array(cap).fill(1e9);
    this.life = new Float32Array(cap).fill(1);
    this.size = new Float32Array(cap);
    this.size0 = new Float32Array(cap);
    this.grow = new Float32Array(cap);
    this.alpha = new Float32Array(cap);
    this.shade = new Float32Array(cap);
    this.peak = new Float32Array(cap);
    for (let i = 1; i < this.pos.length; i += 3) this.pos[i] = -1000;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aShade', new THREE.BufferAttribute(this.shade, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 }, uLight: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float aSize; attribute float aAlpha; attribute float aShade; uniform float uScale;
        varying float vA; varying float vS; varying float vR;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uScale / max(0.5, -mv.z);
          vA = aAlpha; vS = aShade; vR = fract(sin(dot(position.xz, vec2(12.9898, 78.233))) * 43758.5453);
        }`,
      fragmentShader: fire
        ? /* glsl */ `
        varying float vA; varying float vS; varying float vR;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = dot(d, d) * 4.0;
          float n = 0.7 + 0.3 * sin(gl_PointCoord.x * 11.0 + vR * 20.0) * sin(gl_PointCoord.y * 9.0 - vR * 13.0);
          float a = vA * smoothstep(1.0, 0.0, r) * n;
          if (a < 0.004) discard;
          // vS: 1 = white-hot core .. 0 = dull red flame tip
          vec3 c = mix(vec3(1.0, 0.18, 0.02), mix(vec3(1.0, 0.55, 0.12), vec3(1.0, 0.92, 0.7), smoothstep(0.6, 1.0, vS)), smoothstep(0.0, 0.6, vS));
          gl_FragColor = vec4(c * (1.2 + 2.4 * vS) * a, a);
        }`
        : /* glsl */ `
        uniform float uLight; varying float vA; varying float vS; varying float vR;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = dot(d, d) * 4.0;
          float n = 0.72 + 0.28 * sin(gl_PointCoord.x * 8.0 + vR * 17.0) * sin(gl_PointCoord.y * 7.0 + vR * 9.0);
          float a = vA * smoothstep(1.0, 0.0, r) * n;
          if (a < 0.004) discard;
          // lit from above a little: the top of each puff paler
          float lit = 0.85 + 0.3 * (0.5 - gl_PointCoord.y);
          gl_FragColor = vec4(vec3(vS) * lit * uLight, a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: fire ? THREE.AdditiveBlending : THREE.NormalBlending,
      toneMapped: !fire,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.name = name;
    this.points.frustumCulled = false;
    this.points.renderOrder = fire ? 4 : 2;
    this.points.matrixAutoUpdate = false;
  }

  setViewport(scale: number) {
    this.mat.uniforms.uScale.value = scale;
  }

  /** shade: grey level for smoke (0 black .. 1 white), heat for fire (0 .. 1). peak: max alpha. */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, grow: number, life: number, shade: number, peak: number) {
    const i = this.next;
    this.next = (this.next + 1) % this.cap;
    const o = i * 3;
    this.pos[o] = x; this.pos[o + 1] = y; this.pos[o + 2] = z;
    this.vel[o] = vx; this.vel[o + 1] = vy; this.vel[o + 2] = vz;
    this.age[i] = 0;
    this.life[i] = life;
    this.size0[i] = size;
    this.size[i] = size;
    this.grow[i] = grow;
    this.shade[i] = shade;
    this.peak[i] = peak;
    this.alpha[i] = 0;
    this.live = this.cap;
  }

  update(dt: number) {
    if (this.live <= 0) return;
    let alive = 0;
    const drag = Math.exp(-dt * 1.4);
    for (let i = 0; i < this.cap; i++) {
      const a = this.age[i];
      if (a > this.life[i]) {
        if (this.alpha[i] !== 0) { this.alpha[i] = 0; this.pos[i * 3 + 1] = -1000; }
        continue;
      }
      alive++;
      const na = a + dt;
      this.age[i] = na;
      const o = i * 3;
      this.vel[o] *= drag; this.vel[o + 2] *= drag;
      // buoyant: rises faster for a while, then drifts
      this.vel[o + 1] = this.vel[o + 1] * Math.exp(-dt * (this.fire ? 0.4 : 0.5)) + (this.fire ? 2.2 : 0.35) * dt;
      this.pos[o] += this.vel[o] * dt;
      this.pos[o + 1] += this.vel[o + 1] * dt;
      this.pos[o + 2] += this.vel[o + 2] * dt;
      const t = na / this.life[i];
      this.size[i] = this.size0[i] + this.grow[i] * t;
      if (this.fire) {
        this.alpha[i] = this.peak[i] * Math.min(1, t * 10) * (1 - t);
        this.shade[i] = Math.max(0, this.shade[i] - dt * 1.6);
      } else this.alpha[i] = this.peak[i] * Math.min(1, t * 5) * (1 - t) * (1 - t);
    }
    this.live = alive;
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
    g.attributes.aAlpha.needsUpdate = true;
    g.attributes.aShade.needsUpdate = true;
  }
}

export class CrashFx {
  readonly glass: ShardPool;
  readonly bits: ShardPool;
  readonly sparks = new Sparks();
  readonly smoke = new Puffs(300, false, 'crashSmoke');
  readonly fire = new Puffs(220, true, 'crashFire');
  private parts: Part[] = [];
  private partNext = 0;
  private bumperGeo = bumperGeometry();
  private _e = new THREE.Euler();

  constructor(scene: THREE.Object3D, private floorY: (x: number, z: number) => number) {
    // Tempered glass breaks into little cubes; laminated windscreens and lamp lenses into flakes.
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0.35, transparent: true, opacity: 0.85, envMapIntensity: 2.2 });
    this.glass = new ShardPool(760, new THREE.BoxGeometry(1, 1, 1), glassMat, 'crashGlass');
    const bitMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.3 });
    this.bits = new ShardPool(260, chunkGeometry(), bitMat, 'crashBits');
    scene.add(this.glass.mesh, this.bits.mesh, this.sparks.lines, this.smoke.points, this.fire.points);
    for (let i = 0; i < PART_CAP; i++) {
      const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.4, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.15, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(this.bumperGeo, mat);
      mesh.name = 'crashPart';
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.visible = false;
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      mesh.rotation.order = 'YXZ'; // yaw about the world up, then the tumble
      scene.add(mesh);
      this.parts.push({ mesh, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, life: 0, rest: false, half: 1 });
    }
  }

  setViewport(heightPx: number, fovDeg: number) {
    const s = heightPx / (2 * Math.tan((fovDeg * Math.PI) / 360));
    this.smoke.setViewport(s);
    this.fire.setViewport(s);
  }

  /** Night: smoke is lit only by the street, so it reads darker. */
  setNight(night: boolean) {
    this.smoke.mat.uniforms.uLight.value = night ? 0.35 : 1;
  }

  get active() {
    return this.glass.active + this.bits.active;
  }

  /** Glass bursting out of a window or lamp at (x, y, z), thrown along (vx, vz). color: 0xc9d8de clear, red, amber. */
  glassBurst(x: number, y: number, z: number, vx: number, vz: number, n: number, color = 0xc9d8de, spread = 0.5, size = 0.016) {
    for (let i = 0; i < n; i++) {
      this.glass.emit(
        x + rnd(-spread, spread), y + rnd(-0.15, 0.2), z + rnd(-spread, spread),
        vx * rnd(0.15, 0.55) + rnd(-2.2, 2.2), rnd(0.3, 2.8), vz * rnd(0.15, 0.55) + rnd(-2.2, 2.2),
        size * rnd(0.6, 1.5), color, rnd(28, 45), 0.75,
      );
    }
  }

  /**
   * A toughened shop pane letting go: the glass all over the broken area (centre (x, z) on the wall,
   * outward normal (nx, nz), `halfW` either side, up to `top` metres) drops as granules and clumps of
   * granules still stuck together. Near the car it is carried inward; the rest pours straight down and
   * skitters out a little either side of the wall. It lies where it lands for a couple of minutes.
   * `delay` (s) holds each piece in the frame until the break has reached it (it spreads from the impact).
   */
  paneBurst(x: number, z: number, nx: number, nz: number, halfW: number, top: number, vx: number, vz: number, n: number) {
    const tx = nz, tz = -nx;
    for (let i = 0; i < n; i++) {
      const a = rnd(-halfW, halfW), y = rnd(0.35, top);
      const clump = Math.random() < 0.16;
      const mid = 1 - Math.min(1, Math.abs(a) / halfW);
      // (what goes into the shop is lost to view behind the shopfront: most of it is shown falling on the street side)
      const carry = rnd(0.0, 0.25) * mid * (y < 1.5 ? 1 : 0.35);
      const out = Math.random() < 0.35 ? rnd(0.6, 2.4) : rnd(0.05, 0.7);
      this.glass.emit(
        x + tx * a + nx * 0.06, y, z + tz * a + nz * 0.06,
        -Math.abs(vx * nx + vz * nz) * nx * carry + nx * out + tx * rnd(-0.7, 0.7), rnd(-0.8, 0.6), -Math.abs(vx * nx + vz * nz) * nz * carry + nz * out + tz * rnd(-0.7, 0.7),
        clump ? rnd(0.05, 0.085) : rnd(0.02, 0.036), Math.random() < 0.5 ? 0xcfe6e2 : 0xb8d6d2, rnd(110, 160), clump ? rnd(0.45, 0.7) : rnd(0.7, 1),
      );
    }
  }

  /** Trim, plastic and paint bits knocked off at a crash point. */
  bitsBurst(x: number, y: number, z: number, vx: number, vz: number, n: number, color: number) {
    for (let i = 0; i < n; i++) {
      const dark = Math.random() < 0.55;
      this.bits.emit(
        x + rnd(-0.3, 0.3), y + rnd(-0.1, 0.2), z + rnd(-0.3, 0.3),
        vx * rnd(0.2, 0.7) + rnd(-2.5, 2.5), rnd(0.8, 3.4), vz * rnd(0.2, 0.7) + rnd(-2.5, 2.5),
        rnd(0.025, 0.09), dark ? 0x121314 : color, rnd(25, 40), rnd(0.15, 0.5),
      );
    }
  }

  /** A spray of sparks at a scraping contact; (tx, tz) the sliding direction. */
  sparkBurst(x: number, y: number, z: number, tx: number, tz: number, speed: number, n: number) {
    for (let i = 0; i < n; i++) {
      const k = rnd(0.25, 0.75) * speed;
      this.sparks.emit(x + rnd(-0.12, 0.12), y + rnd(-0.08, 0.1), z + rnd(-0.12, 0.12), tx * k + rnd(-2.5, 2.5), rnd(0.4, 3.6), tz * k + rnd(-2.5, 2.5), rnd(0.18, 0.5));
    }
  }

  /** One puff of engine smoke; shade 0.85 steam .. 0.08 black. */
  smokePuff(x: number, y: number, z: number, vx: number, vz: number, shade: number, heavy: number) {
    this.smoke.emit(x + rnd(-0.2, 0.2), y, z + rnd(-0.2, 0.2), vx * 0.3 + rnd(-0.3, 0.3), rnd(0.6, 1.3) + heavy, vz * 0.3 + rnd(-0.3, 0.3), 0.5 + heavy * 0.5, 2.5 + heavy * 4, rnd(2.2, 3.6) + heavy * 2, shade, 0.32 + heavy * 0.3);
  }

  /**
   * Masonry dust: a pale cloud thrown off a struck wall that billows out and hangs in the air for several
   * seconds before it thins (plaster dust does not vanish like exhaust).
   */
  dustCloud(x: number, y: number, z: number, nx: number, nz: number, amount: number, shade = 0.86) {
    const n = Math.max(2, Math.min(9, Math.round(amount * 9)));
    for (let i = 0; i < n; i++) {
      const out = rnd(0.6, 2.4) * (0.5 + amount);
      this.smoke.emit(x + rnd(-0.4, 0.4), y + rnd(-0.2, 0.7), z + rnd(-0.4, 0.4), nx * out + rnd(-0.5, 0.5), rnd(0.15, 0.7), nz * out + rnd(-0.5, 0.5),
        0.5 + amount * 0.5, 2.2 + amount * 2.6, rnd(5, 8.5), shade * rnd(0.92, 1.05), 0.2 + amount * 0.16);
    }
  }

  /** A tongue of flame. */
  flame(x: number, y: number, z: number, big: number) {
    this.fire.emit(x + rnd(-0.35, 0.35) * big, y, z + rnd(-0.35, 0.35) * big, rnd(-0.3, 0.3), rnd(0.8, 2.2), rnd(-0.3, 0.3), 0.45 * big, 0.9 * big, rnd(0.45, 0.9), rnd(0.7, 1), 0.55);
  }

  /** The fireball: a flash, a ball of fire boiling up, black smoke after it, burning bits flung out. */
  explosion(x: number, y: number, z: number) {
    this.fire.emit(x, y + 0.6, z, 0, 0.5, 0, 9, 6, 0.28, 1, 1);
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2, s = rnd(2, 9);
      this.fire.emit(x + rnd(-1, 1), y + rnd(0.2, 1.4), z + rnd(-1, 1), Math.cos(a) * s, rnd(2, 8), Math.sin(a) * s, rnd(1.2, 2.4), rnd(1.5, 3.5), rnd(0.5, 1.3), rnd(0.6, 1), 0.85);
    }
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, s = rnd(1, 4);
      this.smoke.emit(x + rnd(-1.2, 1.2), y + rnd(0.5, 2), z + rnd(-1.2, 1.2), Math.cos(a) * s, rnd(2, 5), Math.sin(a) * s, rnd(1.5, 2.5), rnd(6, 10), rnd(4, 7), rnd(0.04, 0.12), 0.75);
    }
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2, s = rnd(4, 16);
      this.sparks.emit(x, y + 0.8, z, Math.cos(a) * s, rnd(3, 11), Math.sin(a) * s, rnd(0.6, 1.4));
    }
    this.bitsBurst(x, y + 0.8, z, 0, 0, 40, 0x1a1a1a);
  }

  /**
   * A bumper cover (or other panel) comes off: `width` across, at world (x, y, z) with yaw `h` (its front
   * facing +z rotated by h), thrown with (vx, vz). `color` the car's paint.
   */
  dropPart(x: number, y: number, z: number, h: number, width: number, vx: number, vz: number, color: THREE.Color | number) {
    const p = this.parts[this.partNext];
    this.partNext = (this.partNext + 1) % PART_CAP;
    const m = p.mesh;
    m.visible = true;
    m.position.set(x, y, z);
    m.rotation.set(0, h, 0);
    m.scale.set(width / 2, 1, 1);
    (m.material as THREE.MeshPhysicalMaterial).color.set(color);
    p.vx = vx; p.vy = rnd(1.2, 2.6); p.vz = vz;
    p.wx = rnd(-3, 3); p.wy = rnd(-2.5, 2.5); p.wz = rnd(-4, 4);
    p.life = 75;
    p.rest = false;
    p.half = width / 2;
    m.updateMatrix();
  }

  update(dt: number) {
    const fy = this.floorY;
    this.glass.update(dt, fy);
    this.bits.update(dt, fy);
    this.sparks.update(dt, fy);
    this.smoke.update(dt);
    this.fire.update(dt);
    for (const p of this.parts) {
      const m = p.mesh;
      if (!m.visible) continue;
      p.life -= dt;
      if (p.life <= 0) {
        m.visible = false;
        continue;
      }
      if (!p.rest) {
        p.vy -= G * dt;
        m.position.x += p.vx * dt; m.position.y += p.vy * dt; m.position.z += p.vz * dt;
        m.rotation.x += p.wx * dt; m.rotation.y += p.wy * dt; m.rotation.z += p.wz * dt;
        const floor = fy(m.position.x, m.position.z) + 0.05;
        if (m.position.y < floor) {
          m.position.y = floor;
          if (Math.abs(p.vy) < 1.4) {
            // lie on the road, on its back or its face
            p.rest = true;
            this._e.set(Math.sin(m.rotation.x) > 0 ? -Math.PI / 2 : Math.PI / 2, m.rotation.y, 0, 'YXZ');
            m.rotation.copy(this._e);
            m.position.y = floor + 0.02;
          } else {
            p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; p.wx *= 0.5; p.wz *= 0.5;
          }
        } else {
          const k = Math.exp(-0.4 * dt);
          p.vx *= k; p.vz *= k;
        }
      }
      if (p.life < 1) m.scale.y = m.scale.z = p.life;
      m.updateMatrix();
    }
  }

  clear() {
    this.glass.clear();
    this.bits.clear();
    for (const p of this.parts) p.mesh.visible = false;
  }
}
