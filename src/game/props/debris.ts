// Pooled debris for prop hits: small chunks (paint, concrete, metal), glass shards and leaves. Two
// InstancedMeshes (chunks + glass, leaves), fixed capacity, simulated on the CPU only while something
// is flying; nothing is allocated per frame.
import * as THREE from 'three';

const CAP = 192;
const LEAF_CAP = 160;
const G = 9.81;

class Pool {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private px: Float32Array;
  private py: Float32Array;
  private pz: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private vz: Float32Array;
  private ax: Float32Array; // rotation angles
  private ay: Float32Array;
  private wx: Float32Array; // spin rates
  private wy: Float32Array;
  private life: Float32Array;
  private size: Float32Array;
  private drag: Float32Array;
  private rest: Uint8Array;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();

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
    const f = () => new Float32Array(cap);
    this.px = f(); this.py = f(); this.pz = f();
    this.vx = f(); this.vy = f(); this.vz = f();
    this.ax = f(); this.ay = f(); this.wx = f(); this.wy = f();
    this.life = f(); this.size = f(); this.drag = f();
    this.rest = new Uint8Array(cap);
  }

  get active() {
    return this.n;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, color: number, life: number, drag: number) {
    let i = this.n;
    if (i >= this.cap) i = Math.floor(Math.random() * this.cap); // full: recycle a random one
    else this.n++;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z;
    this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.ax[i] = Math.random() * 6.28; this.ay[i] = Math.random() * 6.28;
    this.wx[i] = (Math.random() - 0.5) * 18; this.wy[i] = (Math.random() - 0.5) * 18;
    this.life[i] = life;
    this.size[i] = size;
    this.drag[i] = drag;
    this.rest[i] = 0;
    this.mesh.setColorAt(i, this.c.set(color).multiplyScalar(0.8 + Math.random() * 0.4));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  private kill(i: number) {
    const j = --this.n;
    if (i === j) return;
    this.px[i] = this.px[j]; this.py[i] = this.py[j]; this.pz[i] = this.pz[j];
    this.vx[i] = this.vx[j]; this.vy[i] = this.vy[j]; this.vz[i] = this.vz[j];
    this.ax[i] = this.ax[j]; this.ay[i] = this.ay[j]; this.wx[i] = this.wx[j]; this.wy[i] = this.wy[j];
    this.life[i] = this.life[j]; this.size[i] = this.size[j]; this.drag[i] = this.drag[j]; this.rest[i] = this.rest[j];
    if (this.mesh.instanceColor) {
      this.mesh.getColorAt(j, this.c);
      this.mesh.setColorAt(i, this.c);
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  update(dt: number, floorY: (x: number, z: number) => number, flutter: boolean) {
    if (!this.n) {
      this.mesh.count = 0;
      return;
    }
    for (let i = this.n - 1; i >= 0; i--) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.kill(i);
        continue;
      }
      if (!this.rest[i]) {
        const k = Math.exp(-this.drag[i] * dt);
        this.vx[i] *= k; this.vz[i] *= k;
        this.vy[i] = this.vy[i] * (flutter ? k : 1) - G * dt * (flutter ? 0.35 : 1);
        if (flutter) {
          // leaves rock side to side on the way down
          this.vx[i] += Math.sin(this.life[i] * 7 + i) * 1.4 * dt;
          this.vz[i] += Math.cos(this.life[i] * 6 + i * 1.7) * 1.4 * dt;
        }
        this.px[i] += this.vx[i] * dt; this.py[i] += this.vy[i] * dt; this.pz[i] += this.vz[i] * dt;
        this.ax[i] += this.wx[i] * dt; this.ay[i] += this.wy[i] * dt;
        const fy = floorY(this.px[i], this.pz[i]) + this.size[i] * 0.3;
        if (this.py[i] < fy) {
          this.py[i] = fy;
          if (flutter || Math.abs(this.vy[i]) < 1.2) {
            this.rest[i] = 1;
            this.ax[i] = flutter ? Math.PI / 2 : Math.round(this.ax[i] / Math.PI) * Math.PI;
          } else {
            this.vy[i] *= -0.3; this.vx[i] *= 0.6; this.vz[i] *= 0.6; this.wx[i] *= 0.5; this.wy[i] *= 0.5;
          }
        }
      }
      // shrink away in the last half second
      const sc = this.size[i] * Math.min(1, this.life[i] * 2);
      this.q.setFromEuler(this.e.set(this.ax[i], this.ay[i], 0));
      this.m.compose(this.p.set(this.px[i], this.py[i], this.pz[i]), this.q, this.s.set(sc, sc * (flutter ? 1 : 0.6), sc));
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class Debris {
  private chunks: Pool;
  private leaves: Pool;

  constructor(scene: THREE.Object3D) {
    const chunkGeo = new THREE.BoxGeometry(1, 1, 1);
    const chunkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0.2 });
    this.chunks = new Pool(CAP, chunkGeo, chunkMat, 'propDebris');
    const leafGeo = new THREE.PlaneGeometry(1, 0.6);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide });
    this.leaves = new Pool(LEAF_CAP, leafGeo, leafMat, 'propDebrisLeaves');
    scene.add(this.chunks.mesh, this.leaves.mesh);
  }

  get active() {
    return this.chunks.active + this.leaves.active;
  }

  /** A burst of chunks thrown along the car's direction (vx, vz). */
  burst(x: number, y: number, z: number, vx: number, vz: number, n: number, color: number, size = 0.045) {
    const sp = Math.hypot(vx, vz);
    for (let i = 0; i < n; i++) {
      const k = 0.35 + Math.random() * 0.6;
      this.chunks.emit(
        x + (Math.random() - 0.5) * 0.3, y + Math.random() * 0.4, z + (Math.random() - 0.5) * 0.3,
        vx * k + (Math.random() - 0.5) * 3, 1.5 + Math.random() * 2.5 + sp * 0.05, vz * k + (Math.random() - 0.5) * 3,
        size * (0.5 + Math.random()), color, 2.5 + Math.random() * 2, 0.6
      );
    }
  }

  /** Glass from a broken lamp or signal lens: small, bright, scattering. */
  glass(x: number, y: number, z: number, vx: number, vz: number, n: number) {
    for (let i = 0; i < n; i++) {
      this.chunks.emit(
        x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3,
        vx * 0.2 + (Math.random() - 0.5) * 4, Math.random() * 2, vz * 0.2 + (Math.random() - 0.5) * 4,
        0.012 + Math.random() * 0.018, 0xc9d4da, 3 + Math.random() * 2, 0.3
      );
    }
  }

  /** Leaves shaken loose from a bush or a snapped sapling. */
  leafBurst(x: number, y: number, z: number, vx: number, vz: number, n: number, color = 0x4c7a2e) {
    for (let i = 0; i < n; i++) {
      this.leaves.emit(
        x + (Math.random() - 0.5) * 1.2, y + Math.random() * 0.5, z + (Math.random() - 0.5) * 1.2,
        vx * 0.3 + (Math.random() - 0.5) * 2.5, 1 + Math.random() * 2.2, vz * 0.3 + (Math.random() - 0.5) * 2.5,
        0.035 + Math.random() * 0.035, color, 2.5 + Math.random() * 2.5, 1.6
      );
    }
  }

  update(dt: number, floorY: (x: number, z: number) => number) {
    this.chunks.update(dt, floorY, false);
    this.leaves.update(dt, floorY, true);
  }
}
