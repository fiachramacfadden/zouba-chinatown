// Crowd physics for people on foot: a spatial grid over everyone, strollers steering round each other
// and the player (keeping left, as Singaporeans do), corridor checks so traffic brakes for people and
// for anyone lying in the road, the car-vs-person hit test, and the player's two-handed shove pose.
// No allocation per frame: fixed typed arrays, grown only when the crowd grows.
import * as THREE from 'three';

export interface CrowdPerson {
  obj: THREE.Object3D;
  kind: string;
  knock?: unknown;
  stroller?: { pauseUntil: number; side: number; sideTarget: number };
}

export interface CrowdHost {
  blocked: (x: number, z: number, pad: number) => boolean;
  isRoad: (x: number, z: number) => boolean;
  /** Is this person lying in the road / knocked over (traffic stops for them). */
  isDown: (p: CrowdPerson) => boolean;
}

const CELL = 4;
const HASH = 4096;
/** Clearance strollers keep from each other when passing (centre to centre, metres). */
const PASS = 0.62;

export class Crowd {
  private host: CrowdHost;
  private head = new Int32Array(HASH).fill(-1);
  private next = new Int32Array(256);
  private list: CrowdPerson[] = [];
  /** Per person: lateral avoidance offset (m, + = to their left), applied offset, last written position. */
  private avoid = new Float32Array(256);
  private appliedX = new Float32Array(256);
  private appliedZ = new Float32Array(256);
  private lastX = new Float32Array(256);
  private lastZ = new Float32Array(256);
  private holdUntil = new Float64Array(256);
  private q = new Int32Array(64);
  private frame = 0;

  constructor(host: CrowdHost) {
    this.host = host;
  }

  private grow(n: number) {
    if (n <= this.next.length) return;
    const m = Math.max(n, this.next.length * 2);
    const g = <T extends Float32Array | Float64Array | Int32Array>(a: T, C: new (n: number) => T) => {
      const b = new C(m);
      b.set(a);
      return b;
    };
    this.next = g(this.next, Int32Array);
    this.avoid = g(this.avoid, Float32Array);
    this.appliedX = g(this.appliedX, Float32Array);
    this.appliedZ = g(this.appliedZ, Float32Array);
    this.lastX = g(this.lastX, Float32Array);
    this.lastZ = g(this.lastZ, Float32Array);
    this.holdUntil = g(this.holdUntil, Float64Array);
  }

  private cell(x: number, z: number) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    return ((cx * 73856093) ^ (cz * 19349663)) & (HASH - 1);
  }

  /** Rebuild the grid (call once a frame, after everyone has moved). */
  rebuild(people: CrowdPerson[]) {
    this.list = people;
    this.grow(people.length);
    this.head.fill(-1);
    for (let i = 0; i < people.length; i++) {
      const o = people[i].obj.position;
      const h = this.cell(o.x, o.z);
      this.next[i] = this.head[h];
      this.head[h] = i;
    }
  }

  /** Indices of people within r of (x, z) into this.q; returns the count (capped at 64). */
  near(x: number, z: number, r: number): number {
    let n = 0;
    const r2 = r * r;
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
    const z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const h = ((cx * 73856093) ^ (cz * 19349663)) & (HASH - 1);
        for (let i = this.head[h]; i >= 0; i = this.next[i]) {
          const o = this.list[i].obj.position;
          const dx = o.x - x, dz = o.z - z;
          if (dx * dx + dz * dz > r2) continue;
          // hash collisions can list a person twice across cells: skip repeats
          let dup = false;
          for (let k = 0; k < n; k++) if (this.q[k] === i) dup = true;
          if (dup) continue;
          if (n < this.q.length) this.q[n++] = i;
        }
      }
    }
    return n;
  }

  person(k: number) {
    return this.list[this.q[k]];
  }

  /**
   * Strollers steer round people ahead of them (and the player) instead of walking through them:
   * keep left when meeting head-on, otherwise pass on the open side. Runs after the strollers have
   * been placed on their paths this frame; the offset is layered on top and removed again next frame.
   */
  steer(dt: number, now: number, px: number, pz: number, playerOnFoot: boolean) {
    const L = this.list;
    this.frame++;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      const st = p.stroller;
      if (!st || p.knock) {
        this.appliedX[i] = this.appliedZ[i] = 0;
        this.avoid[i] = 0;
        continue;
      }
      const o = p.obj.position;
      // Base position = where the path code put them (or last frame's base if it did not move them).
      let bx = o.x, bz = o.z;
      if (o.x === this.lastX[i] && o.z === this.lastZ[i]) {
        bx -= this.appliedX[i];
        bz -= this.appliedZ[i];
      }
      const moving = now >= st.pauseUntil;
      const yaw = p.obj.rotation.y;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      const lx = Math.cos(yaw), lz = -Math.sin(yaw); // their left
      let want = 0;
      let best = 9;
      if (moving) {
        const n = this.near(bx + fx * 0.9, bz + fz * 0.9, 1.3);
        for (let k = 0; k < n; k++) {
          const j = this.q[k];
          if (j === i) continue;
          const q = L[j];
          const qo = q.obj.position;
          const rx = qo.x - bx, rz = qo.z - bz;
          const ahead = rx * fx + rz * fz;
          if (ahead < 0.05 || ahead > 1.9 || ahead > best) continue;
          const lat = rx * lx + rz * lz - this.avoid[i];
          const clear = q.knock ? PASS + 0.35 : PASS;
          if (Math.abs(lat) >= clear) continue;
          best = ahead;
          // Head-on (the other walks towards us): both keep left. Otherwise go round the open side.
          const qs = q.stroller;
          const qyaw = q.obj.rotation.y;
          const headOn = qs && Math.sin(qyaw) * fx + Math.cos(qyaw) * fz < -0.5;
          if (headOn || Math.abs(lat) < 0.12) want = lat > 0.12 ? -(clear - lat) : clear + Math.min(0, lat);
          else want = lat > 0 ? -(clear - lat) : clear + lat;
        }
        if (playerOnFoot) {
          const rx = px - bx, rz = pz - bz;
          const ahead = rx * fx + rz * fz;
          const lat = rx * lx + rz * lz - this.avoid[i];
          if (ahead > 0.05 && ahead < 2.2 && ahead < best && Math.abs(lat) < 0.75) {
            want = lat > 0.05 ? -(0.75 - lat) : 0.75 + Math.min(0, lat);
          }
        }
      }
      const cur = this.avoid[i];
      let target = cur;
      if (want !== 0) {
        target = Math.max(-1.1, Math.min(1.1, cur + want));
        this.holdUntil[i] = now + 700;
      } else if (now > this.holdUntil[i]) target = 0;
      // never into a wall or a shopfront: try the other side, else stay on the path
      if (target !== 0 && Math.abs(target - cur) > 0.02 && (i + this.frame) % 3 === 0) {
        if (this.host.blocked(bx + lx * target, bz + lz * target, 0.25)) {
          const alt = -target;
          target = this.host.blocked(bx + lx * alt, bz + lz * alt, 0.25) ? 0 : alt;
        }
      }
      const rate = (moving ? 0.9 : 0.5) * dt;
      const a = cur + Math.max(-rate, Math.min(rate, target - cur));
      this.avoid[i] = a;
      const ax = lx * a, az = lz * a;
      o.x = bx + ax;
      o.z = bz + az;
      this.appliedX[i] = ax;
      this.appliedZ[i] = az;
      this.lastX[i] = o.x;
      this.lastZ[i] = o.z;
    }
  }

  /**
   * Nearest person in a vehicle's path: distance ahead of its nose (m), or Infinity.
   * `down` (out) is set when that person is lying on the ground rather than walking.
   */
  pedAhead(x: number, z: number, heading: number, halfL: number, halfW: number, reach: number, out: { down: boolean }) {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const mid = halfL + reach * 0.5;
    const n = this.near(x + fx * mid, z + fz * mid, reach * 0.5 + halfW + 0.6);
    let best = Infinity;
    out.down = false;
    for (let k = 0; k < n; k++) {
      const p = this.list[this.q[k]];
      if (p.kind === 'diner' || p.kind === 'cook') continue;
      const o = p.obj.position;
      const dx = o.x - x, dz = o.z - z;
      const ahead = dx * fx + dz * fz - halfL;
      if (ahead < -0.5 || ahead > reach) continue;
      const lat = Math.abs(dx * fz - dz * fx);
      const down = this.host.isDown(p);
      if (lat > halfW + (down ? 0.9 : 0.45)) continue;
      // walking people only count on the carriageway (not on the pavement beside it)
      if (!down && !this.host.isRoad(o.x, o.z)) continue;
      if (ahead < best) {
        best = ahead;
        out.down = down;
      }
    }
    return best;
  }

  /** First person a moving vehicle's box (plus a margin for their body) touches this frame, or null. */
  carHit<T extends CrowdPerson>(x: number, z: number, heading: number, speed: number, halfW: number, halfL: number, dt: number, skip: (p: T) => boolean): T | null {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const n = this.near(x, z, halfL + 1.5 + Math.abs(speed) * dt);
    let best: T | null = null;
    let bestA = Infinity;
    const sgn = speed >= 0 ? 1 : -1;
    const sweep = Math.abs(speed) * dt;
    for (let k = 0; k < n; k++) {
      const p = this.list[this.q[k]] as T;
      if (skip(p)) continue;
      const o = p.obj.position;
      const dx = o.x - x, dz = o.z - z;
      const lz = (dx * fx + dz * fz) * sgn; // along the direction of travel
      const lx = dx * fz - dz * fx;
      if (Math.abs(lx) > halfW + 0.28) continue;
      // the leading face (plus this frame's travel), or anywhere along the side if already overlapping
      if (lz > halfL + 0.3 + sweep || lz < halfL * 0.1) continue;
      if (lz < halfL - 0.6 && Math.abs(lx) < halfW - 0.1) continue; // already inside: it was handled
      const a = -lz;
      if (a < bestA) {
        bestA = a;
        best = p;
      }
    }
    return best;
  }
}

// ---------------------------------------------------------------- the player's shove pose

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _s = new THREE.Vector3();

/** Turn a bone so its child points (blended by k) along dir (world). Bone's parent matrices must be current. */
export function aimBone(bone: THREE.Object3D | undefined, dir: THREE.Vector3, k: number) {
  if (!bone || !bone.parent || k <= 0) return;
  let child: THREE.Object3D | null = null;
  for (const c of bone.children) if ((c as THREE.Bone).isBone) {
    child = c;
    break;
  }
  if (!child) return;
  bone.updateMatrix();
  bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
  const bp = _a.setFromMatrixPosition(bone.matrixWorld);
  const cur = _b.copy(child.position).applyMatrix4(bone.matrixWorld).sub(bp).normalize();
  const target = _c.copy(cur).lerp(dir, k).normalize();
  const delta = _q1.setFromUnitVectors(cur, target);
  bone.matrixWorld.decompose(_a, _q2, _s);
  bone.parent.matrixWorld.decompose(_a, _q3, _s);
  _q3.invert();
  bone.quaternion.copy(_q3.multiply(delta.multiply(_q2)));
  bone.updateMatrix();
  bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
}

/** Both arms thrust forward for a shove (after the mixer, on the player's model). */
export class ShovePose {
  private arms: { up?: THREE.Object3D; fore?: THREE.Object3D; side: number }[] = [];
  private start = -1e9;
  private model: THREE.Object3D | null = null;
  private d1 = new THREE.Vector3();
  private d2 = new THREE.Vector3();
  static readonly MS = 420;

  bind(model: THREE.Object3D) {
    if (this.model === model) return;
    this.model = model;
    this.arms = [
      { up: model.getObjectByName('LeftArm') ?? undefined, fore: model.getObjectByName('LeftForeArm') ?? undefined, side: 1 },
      { up: model.getObjectByName('RightArm') ?? undefined, fore: model.getObjectByName('RightForeArm') ?? undefined, side: -1 },
    ];
  }

  trigger(now: number) {
    this.start = now;
  }

  get busy() {
    return performance.now() - this.start < ShovePose.MS;
  }

  apply(now: number, yaw: number) {
    const t = (now - this.start) / ShovePose.MS;
    if (t < 0 || t >= 1 || !this.model) return;
    // quick thrust out (first 30%), hold, ease back
    const k = t < 0.3 ? Math.sin((t / 0.3) * Math.PI * 0.5) : 1 - Math.max(0, (t - 0.55) / 0.45) ** 2;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const lx = Math.cos(yaw), lz = -Math.sin(yaw);
    this.model.updateWorldMatrix(true, false);
    for (const a of this.arms) {
      if (!a.up) continue;
      a.up.parent?.updateWorldMatrix(true, false);
      this.d1.set(fx * 0.85 + lx * a.side * 0.18, -0.12, fz * 0.85 + lz * a.side * 0.18).normalize();
      this.d2.set(fx * 0.97 - lx * a.side * 0.12, 0.05, fz * 0.97 - lz * a.side * 0.12).normalize();
      aimBone(a.up, this.d1, k);
      aimBone(a.fore, this.d2, k);
    }
  }
}
