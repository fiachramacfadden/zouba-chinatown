// Third-person camera rig: spring-damped chase camera for vehicles (near / far / hood / cinematic),
// and an over-the-shoulder follow camera on foot. Handles look-ahead, speed FOV, trauma shake,
// mouse-look recentring, look-behind, and pulls in so it never ends up inside a building.
import * as THREE from 'three';

export type DriveCamMode = 'near' | 'far' | 'hood' | 'cinematic';
export type FootCamMode = 'near' | 'far';

export interface RigVehicle {
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  vLong: number;
  slip: number;
  yawRate: number;
  aLong: number;
  halfLen: number;
  isBus: boolean;
  pitch: number;
  roll: number;
  vx: number;
  vz: number;
  /** Lateral acceleration (m/s², + = left), tyre slide 0..1, a kerb or bump just struck 0..1, reverse selected. */
  aLat?: number;
  skid?: number;
  bump?: number;
  reversing?: boolean;
}

export interface RigFoot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  sprint: boolean;
}

export interface RigCommon {
  dt: number;
  /** Mouse-look offsets owned by the engine (mutated here when they recentre). */
  offsets: { yaw: number; pitch: number };
  /** Seconds since the mouse last moved the camera. */
  mouseIdle: number;
  lookBehind: boolean;
  snap: boolean;
  /** Building / wall test for camera collision (true = solid). */
  blocked(x: number, z: number): boolean;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);

/** Cheap smooth 1D noise from a few sines (deterministic, no allocations). */
const noise = (t: number, seed: number) => Math.sin(t * 1.0 + seed) * 0.5 + Math.sin(t * 2.31 + seed * 1.7) * 0.3 + Math.sin(t * 4.77 + seed * 0.3) * 0.2;

export class CameraRig {
  driveMode: DriveCamMode = 'near';
  footMode: FootCamMode = 'near';
  private yaw = 0;
  private yawV = 0;
  private pitchSm = 0;
  private dist = 6;
  private shoulder = 0.42;
  private dodge = 0;
  private dodgeT = 0;
  private dodgeTick = 0;
  private vSm = 0;
  private lookLat = 0;
  private camY = 0;
  private trauma = 0;
  private t = 0;
  private fov = 52;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private lookSm = new THREE.Vector3();
  private snapNext = true;
  private wasDriving = false;
  private cine: { x: number; y: number; z: number; age: number } | null = null;
  private behind = 0;

  constructor(private camera: THREE.PerspectiveCamera) {}

  /**
   * 0 on a desktop or sideways phone, rising to 1 on an upright phone (aspect about 0.46). A tall screen has a
   * narrow sideways view, so the same rig puts the car across the whole width with a sliver of road above it:
   * the camera goes further back and higher, looks down more and takes a wider vertical angle.
   */
  private get tall() {
    return clamp((1.2 - this.camera.aspect) / 0.72, 0, 1);
  }

  /** Add camera shake (0..1, squared falloff). */
  addTrauma(a: number) {
    this.trauma = Math.min(1, this.trauma + a);
  }

  /** A crash jolt: the camera is thrown along (x, y, z) (m/s) and springs back, like the body it rides on. */
  kick(x: number, y: number, z: number) {
    this.kv.x += x;
    this.kv.y += y;
    this.kv.z += z;
  }
  private kp = new THREE.Vector3();
  private kv = new THREE.Vector3();
  private sh = { ox: 0, oy: 0, oz: 0, roll: 0 };

  /** V: next view. Returns 'top' when the engine's top-down map view should take over. */
  cycle(driving: boolean): 'chase' | 'top' {
    this.snapNext = true;
    if (driving) {
      const order: (DriveCamMode | 'top')[] = ['near', 'far', 'hood', 'cinematic', 'top'];
      const i = order.indexOf(this.topActive ? 'top' : this.driveMode);
      const nx = order[(i + 1) % order.length];
      this.topActive = nx === 'top';
      if (nx !== 'top') this.driveMode = nx;
      else this.driveMode = 'near';
    } else {
      const order: (FootCamMode | 'top')[] = ['near', 'far', 'top'];
      const i = order.indexOf(this.topActive ? 'top' : this.footMode);
      const nx = order[(i + 1) % order.length];
      this.topActive = nx === 'top';
      this.footMode = nx === 'top' ? 'near' : nx;
    }
    this.cine = null;
    return this.topActive ? 'top' : 'chase';
  }
  topActive = false;

  get modeLabel() {
    return this.topActive ? 'top' : this.wasDriving ? this.driveMode : this.footMode;
  }

  private recentre(c: RigCommon, moving: boolean) {
    if (c.mouseIdle > 1.1 && moving) {
      const k = damp(2.4, c.dt);
      c.offsets.yaw = wrap(c.offsets.yaw) * (1 - k);
      c.offsets.pitch *= 1 - k * 0.6;
    }
  }

  /** Spring the camera yaw toward a target (critically damped, angular). */
  private springYaw(target: number, w: number, dt: number) {
    const d = wrap(target - this.yaw);
    this.yawV += (w * w * d - 2 * w * this.yawV) * dt;
    this.yaw = wrap(this.yaw + this.yawV * dt);
  }

  /**
   * Sphere-ish cast: three rays fanning out from the character (centre, and a camera-width either side)
   * toward the wanted camera spot. Returns the distance the camera can sit at without anything solid
   * between it and the character. A lone sample (a lamp post, a bollard) is ignored; two in a row is a wall,
   * a stall or a pillar.
   */
  private clearDist(ox: number, oz: number, dx: number, dz: number, want: number, blocked: RigCommon['blocked'], minD = 0.7) {
    const rx = -dz, rz = dx;
    const step = 0.18;
    let best = want;
    for (const off of [0, 0.3, -0.3]) {
      let run = 0;
      for (let d = 0.3; d <= best + 0.3; d += step) {
        const f = off * Math.min(1, d / 1.2);
        if (blocked(ox + dx * d + rx * f, oz + dz * d + rz * f)) {
          if (++run >= 2) {
            best = Math.min(best, Math.max(minD, d - step - 0.35));
            break;
          }
        } else run = 0;
      }
    }
    return best;
  }

  /**
   * Spring arm: push in quickly but smoothly when something gets in the way (a hard cut in reads as a
   * glitch; ~60 ms to close most of the gap, and anything left near the lens is dithered out by
   * camera/sightFade.ts), ease back out slowly when it clears.
   */
  private follow(target: number, dt: number, snap: boolean) {
    if (snap) this.dist = target;
    else if (target < this.dist) this.dist += (target - this.dist) * damp(18, dt);
    else this.dist += (target - this.dist) * damp(2.6, dt);
    return this.dist;
  }

  private shake(dt: number, speedFrac: number) {
    this.t += dt;
    this.trauma = Math.max(0, this.trauma - dt * 1.3);
    const tr = this.trauma * this.trauma;
    const hi = 0.012 * speedFrac * speedFrac + 0.004 * speedFrac; // fine buzz, there from town speeds, stronger flat out
    const t = this.t;
    // jolt spring (about 4 Hz, a little under-damped)
    const kp = this.kp, kv = this.kv;
    if (kv.x || kv.y || kv.z || kp.x || kp.y || kp.z) {
      const w = 26, z2 = 2 * 0.45 * w;
      kv.x += (-w * w * kp.x - z2 * kv.x) * dt;
      kv.y += (-w * w * kp.y - z2 * kv.y) * dt;
      kv.z += (-w * w * kp.z - z2 * kv.z) * dt;
      kp.x += kv.x * dt;
      kp.y += kv.y * dt;
      kp.z += kv.z * dt;
      if (Math.abs(kp.x) + Math.abs(kp.y) + Math.abs(kp.z) + Math.abs(kv.x) + Math.abs(kv.y) + Math.abs(kv.z) < 1e-4) {
        kp.set(0, 0, 0);
        kv.set(0, 0, 0);
      }
    }
    const o = this.sh;
    o.ox = noise(t * 24, 1) * tr * 0.32 + Math.sin(t * 57) * hi + kp.x;
    o.oy = noise(t * 26, 7) * tr * 0.24 + Math.sin(t * 71 + 1) * hi + kp.y;
    o.oz = noise(t * 22, 3) * tr * 0.32 + kp.z;
    o.roll = noise(t * 18, 5) * tr * 0.05;
    return o;
  }

  private applyFov(target: number, dt: number) {
    this.fov += (target - this.fov) * damp(4, dt);
    if (Math.abs(this.camera.fov - this.fov) > 0.02) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /**
   * Ease from wherever the camera is now into what the rig computes over the next `ms` (getting into or
   * out of a vehicle, stepping off a bus): the rig's state snaps, the view glides.
   */
  beginBlend(ms = 900) {
    const cam = this.camera;
    this.blend = { pos: cam.position.clone(), quat: cam.quaternion.clone(), fov: cam.fov, t0: performance.now(), ms };
  }

  private blend: { pos: THREE.Vector3; quat: THREE.Quaternion; fov: number; t0: number; ms: number } | null = null;

  private finishBlend() {
    const b = this.blend;
    if (!b) return;
    const k = (performance.now() - b.t0) / b.ms;
    if (k >= 1) {
      this.blend = null;
      return;
    }
    const e = k * k * (3 - 2 * k);
    const cam = this.camera;
    cam.position.lerpVectors(b.pos, cam.position, e);
    cam.quaternion.slerpQuaternions(b.quat, cam.quaternion, e);
    const fov = b.fov + (cam.fov - b.fov) * e;
    if (Math.abs(fov - cam.fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }

  driving(v: RigVehicle, c: RigCommon) {
    if (!this.wasDriving && !c.snap) this.beginBlend(1100);
    this.drivingInner(v, c);
    this.finishBlend();
  }

  private drivingInner(v: RigVehicle, c: RigCommon) {
    const dt = c.dt;
    const cam = this.camera;
    const snap = c.snap || this.snapNext || !this.wasDriving;
    this.snapNext = false;
    this.wasDriving = true;
    const speedFrac = clamp(v.speed / 40, 0, 1);
    const sh = this.shake(dt, speedFrac);
    this.recentre(c, v.speed > 2);

    if (this.driveMode === 'hood') {
      // On the bonnet, riding the body's pitch and roll.
      const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
      // Looking back from the bonnet would only show your own roof: look back from the boot instead.
      const fwd = c.lookBehind ? -(v.isBus ? v.halfLen - 0.4 : v.halfLen * 0.92) : v.isBus ? v.halfLen - 0.9 : v.halfLen * 0.5;
      const hgt = v.isBus ? 2.55 : c.lookBehind ? 1.05 : 1.28;
      this.pos.set(v.x + fx * fwd, v.y + hgt, v.z + fz * fwd);
      const yawL = v.heading + c.offsets.yaw + (c.lookBehind ? Math.PI : 0);
      cam.position.set(this.pos.x + sh.ox * 0.4, this.pos.y + sh.oy * 0.4, this.pos.z + sh.oz * 0.4);
      cam.lookAt(this.pos.x + Math.sin(yawL) * 30, this.pos.y - 0.4 - v.pitch * 30 - c.offsets.pitch * 8, this.pos.z + Math.cos(yawL) * 30);
      cam.rotateZ(v.roll * 0.7 + sh.roll);
      this.applyFov(snap ? 68 : 64 + 12 * speedFrac, snap ? 1e3 : dt);
      this.yaw = v.heading;
      this.yawV = 0;
      return;
    }

    if (this.driveMode === 'cinematic') {
      if (this.cinematic(v, c, sh)) return;
    }

    const far = this.driveMode === 'far';
    const sizeK = v.isBus ? 2.3 : Math.max(1, Math.pow(v.halfLen / 2.3, 0.8));
    // Kerbs and bumps thump the camera; a sliding car rumbles it a little.
    const bump = v.bump ?? 0;
    if (bump > this.lastBump + 0.15) this.kv.y -= bump * 1.1;
    this.lastBump = bump;
    this.rumble += ((v.skid ?? 0) * clamp(v.speed / 12, 0, 1) - this.rumble) * damp(8, dt);
    // Reversing for more than a moment: the camera comes round to look where the car is going.
    const revWant = Boolean(v.reversing) && v.vLong < -1.2;
    this.revT = revWant ? this.revT + dt : Math.max(0, this.revT - dt * 3);
    if (!revWant && v.vLong > 0.5) this.revT = 0;
    const revView = this.revT > 0.7 ? 1 : 0;
    this.rev += (revView - this.rev) * damp(snap ? 1e3 : 5, dt);
    // Yaw: follow the nose, swing toward the direction of travel in a slide (so the car is seen
    // three-quarter on while it drifts), and look back along the road in reverse.
    let target = v.heading;
    if (v.speed > 3 && v.vLong > 0) target += clamp(v.slip, -0.9, 0.9) * 0.6;
    this.behind += ((c.lookBehind ? 1 : 0) - this.behind) * damp(14, dt);
    target += c.offsets.yaw + (c.lookBehind ? Math.PI : revView * Math.PI);
    if (snap) {
      this.yaw = target;
      this.yawV = 0;
    } else {
      // Loose in town (the car turns in frame and the camera swings wide behind it), tighter at speed
      // where lag would hide the road ahead.
      const w = c.lookBehind ? 14 : 2.3 + speedFrac * 2.1;
      this.springYaw(target, w, dt);
    }
    const yaw = this.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);

    // Distance: grows with speed, stretches while accelerating, closes in under braking.
    this.vSm += (v.speed - this.vSm) * damp(snap ? 1e3 : 1.6, dt);
    const lag = clamp((v.speed - this.vSm) * 0.24, -1.1, 1.9);
    const base = (far ? 8.6 : 5.5) * sizeK;
    const tall = this.tall;
    let want = (base + v.speed * (far ? 0.09 : 0.075) + lag) * (1 + 0.6 * tall);
    want = Math.max(2.5, want);
    const height = ((far ? 2.9 : 1.9) + clamp(c.offsets.pitch, -0.3, 0.6) * 2.6) * (v.isBus ? 1.9 : Math.max(1, sizeK * 0.9)) + 1.5 * tall;

    // Camera collision: pull in at once, ease back out.
    const px = v.x, pz = v.z;
    const safe = this.clearDist(px, pz, -fx, -fz, want, c.blocked, 1.2);
    // Plain distance changes (speed, acceleration lag) stay smooth; only obstacles snap.
    let d: number;
    if (safe < want - 0.05) d = this.follow(safe, dt, snap);
    else {
      // Coming back out from behind an obstacle eases slowly; ordinary speed changes follow quickly.
      const rate = this.dist < want - 0.6 ? 2.6 : 10;
      d = this.dist = snap ? want : this.dist + (want - this.dist) * damp(rate, dt);
    }
    // Closer in = a bit higher, looking down over the roof.
    const pulled = clamp((want - d) / want, 0, 1);
    const y = v.y + height + pulled * 1.3;
    this.camY = snap ? y : this.camY + (y - this.camY) * damp(7, dt);

    // Swing wide: in a turn the camera drifts to the outside of it, so the car is seen from its outer
    // rear quarter and the inside of the corner opens up ahead of it.
    const lx = Math.cos(yaw), lz = -Math.sin(yaw);
    const wideT = clamp(-v.yawRate * (1.9 + v.speed * 0.06), -3.2, 3.2) * (1 - this.behind) * (1 - this.rev) * (v.vLong > 1 ? 1 : 0);
    this.wide = snap ? wideT : this.wide + (wideT - this.wide) * damp(2.4, dt);
    // (not into a wall: the side step is given up where it is blocked)
    let wide = this.wide;
    if (Math.abs(wide) > 0.2 && c.blocked(px - fx * d + lx * wide * 1.25, pz - fz * d + lz * wide * 1.25)) wide = 0;
    this.wideSafe = snap ? wide : this.wideSafe + (wide - this.wideSafe) * damp(6, dt);
    this.pos.set(px - fx * d + lx * this.wideSafe, this.camY, pz - fz * d + lz * this.wideSafe);
    // Look ahead: further along the road with speed, and well into the turn with yaw rate.
    const ahead = 3.5 + v.speed * 0.22 + 2.5 * tall;
    const latT = clamp(v.yawRate * Math.max(4, v.speed) * 0.32, -6.5, 6.5) * (1 - this.behind) * (1 - this.rev);
    this.lookLat = snap ? latT : this.lookLat + (latT - this.lookLat) * damp(3.0, dt);
    this.look.set(v.x + fx * ahead + lx * this.lookLat, v.y + 1.05 * (v.isBus ? 2 : 1) - c.offsets.pitch * 1.2, v.z + fz * ahead + lz * this.lookLat);
    if (snap) this.lookSm.copy(this.look);
    else this.lookSm.lerp(this.look, damp(12, dt));
    const rb = this.rumble * 0.035;
    cam.position.set(this.pos.x + sh.ox + Math.sin(this.t * 43) * rb, this.pos.y + sh.oy + Math.sin(this.t * 61 + 2) * rb, this.pos.z + sh.oz);
    cam.lookAt(this.lookSm);
    // The horizon leans a degree or two with the cornering load, like a head in the seat.
    const lean = clamp(-(v.aLat ?? 0) * 0.0028, -0.04, 0.04) * (1 - this.behind) * (1 - this.rev);
    this.leanSm = snap ? lean : this.leanSm + (lean - this.leanSm) * damp(4, dt);
    if (sh.roll || this.leanSm) cam.rotateZ(sh.roll + this.leanSm);
    // FOV opens with speed from town pace up (52 standing, about 60 at 30 km/h, 66 at 60, 74 flat out) and kicks under power
    const fovT = (far ? 51 : 52) + 22 * Math.pow(clamp(v.speed / 30, 0, 1), 0.85) + clamp(v.aLong, 0, 8) * 0.45 + 12 * tall;
    this.applyFov(fovT, snap ? 1e3 : dt);
  }
  private lastBump = 0;
  private rumble = 0;
  private revT = 0;
  private rev = 0;
  private leanSm = 0;
  private wide = 0;
  private wideSafe = 0;

  /** Roadside shots: a spot ahead of the car, held until the car is past it. False = fall back to chase. */
  private cinematic(v: RigVehicle, c: RigCommon, sh: { ox: number; oy: number; oz: number; roll: number }) {
    const cam = this.camera;
    const s = this.cine;
    const dist = s ? Math.hypot(s.x - v.x, s.z - v.z) : 0;
    let need = !s || s.age > 6 || dist > 42;
    if (s && !need) {
      // Car went behind a building from this spot: cut.
      const dx = v.x - s.x, dz = v.z - s.z, L = Math.hypot(dx, dz) || 1;
      if (this.clearDist(s.x, s.z, dx / L, dz / L, L - 2.5, c.blocked) < L - 2.6) need = true;
    }
    if (need) {
      this.cine = null;
      const sp = Math.max(4, v.speed);
      const dirX = sp > 4 ? v.vx / Math.hypot(v.vx, v.vz) : Math.sin(v.heading);
      const dirZ = sp > 4 ? v.vz / Math.hypot(v.vx, v.vz) : Math.cos(v.heading);
      const ahead = clamp(sp * 1.6, 10, 34);
      for (const side of [Math.random() < 0.5 ? 1 : -1, 0, 0]) {
        for (const lat of [7, 4.5, 2.5]) {
          const sd = side || (Math.random() < 0.5 ? 1 : -1);
          const x = v.x + dirX * ahead + dirZ * lat * sd;
          const z = v.z + dirZ * ahead - dirX * lat * sd;
          if (c.blocked(x, z)) continue;
          const dx = v.x - x, dz = v.z - z, L = Math.hypot(dx, dz) || 1;
          if (this.clearDist(x, z, dx / L, dz / L, L - 2.5, c.blocked) < L - 2.6) continue;
          this.cine = { x, z, y: v.y + (Math.random() < 0.5 ? 0.9 : 2.6 + Math.random() * 2), age: 0 };
          break;
        }
        if (this.cine) break;
      }
      if (!this.cine) return false;
    }
    const sc = this.cine!;
    sc.age += c.dt;
    cam.position.set(sc.x + sh.ox * 0.3, sc.y + sh.oy * 0.3, sc.z);
    this.look.set(v.x, v.y + 0.8, v.z);
    cam.lookAt(this.look);
    const d = Math.hypot(sc.x - v.x, sc.z - v.z);
    // Keep the car about the same size in frame: zoom with distance.
    this.applyFov(clamp((2 * Math.atan(5.5 / Math.max(3, d)) * 180) / Math.PI, 18, 62), 1e3);
    // Keep the chase state warm so switching back is smooth.
    this.yaw = v.heading;
    this.yawV = 0;
    this.camY = v.y + 2;
    return true;
  }

  onFoot(p: RigFoot, c: RigCommon) {
    if (this.wasDriving && !c.snap) this.beginBlend(900);
    this.onFootInner(p, c);
    this.finishBlend();
  }

  private onFootInner(p: RigFoot, c: RigCommon) {
    const dt = c.dt;
    const cam = this.camera;
    const snap = c.snap || this.snapNext || this.wasDriving;
    this.snapNext = false;
    this.wasDriving = false;
    const sh = this.shake(dt, 0);
    this.recentre(c, p.speed > 0.5);
    const far = this.footMode === 'far';
    // Back to a wall or a stall with no room behind: swing round to the side that has room, so the
    // character stays in view, and drift back behind once there is space again.
    const base = p.yaw + c.offsets.yaw;
    const room = (a: number) => this.clearDist(p.x, p.z, -Math.sin(a), -Math.cos(a), 3.2, c.blocked, 0);
    if (snap || ++this.dodgeTick % 3 === 0) {
      if (room(base + this.dodge) >= 2.3 && room(base) >= 2.3) this.dodgeT = 0;
      else if (room(base + this.dodgeT) < 2.3) {
        let bestA = this.dodgeT, bestR = room(base + this.dodgeT);
        for (const off of [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.8, -1.8, 2.4, -2.4]) {
          const r = room(base + off);
          if (r >= 2.3) { bestA = off; bestR = r; break; }
          if (r > bestR + 0.2) { bestA = off; bestR = r; }
        }
        this.dodgeT = bestA;
      }
    }
    this.dodge = snap ? this.dodgeT : this.dodge + (this.dodgeT - this.dodge) * damp(6, dt);
    const target = base + this.dodge;
    if (snap) {
      this.yaw = target;
      this.yawV = 0;
    } else this.springYaw(target, 7.5, dt);
    const yaw = this.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = -Math.cos(yaw), rz = Math.sin(yaw); // camera-right (over the right shoulder)
    const want = ((far ? 5.6 : 3.7) + (p.sprint ? 0.5 : 0)) * (1 + 0.3 * this.tall);
    // Over the right shoulder, unless that side is a wall or a stall: then straight behind.
    let shoulderT = far ? 0.15 : 0.42;
    if (c.blocked(p.x + rx * (shoulderT + 0.35), p.z + rz * (shoulderT + 0.35))) shoulderT = 0;
    this.shoulder = snap ? shoulderT : this.shoulder + (shoulderT - this.shoulder) * damp(6, dt);
    const shoulder = this.shoulder;
    const pitch = clamp(c.offsets.pitch, -0.3, 0.6);
    // Where the camera wants to be, then cast from the character to it.
    const wx = rx * shoulder - fx * want, wz = rz * shoulder - fz * want;
    const wl = Math.hypot(wx, wz);
    const safe = this.clearDist(p.x, p.z, wx / wl, wz / wl, wl, c.blocked, 0.25);
    const d = this.follow(safe, dt, snap);
    const k = d / wl;
    // Tight spots (stall aisles, five-foot ways): a closer, slightly higher shoulder view.
    const tight = clamp((want - d) / (want - 0.75), 0, 1);
    // Squeezed right up to the head (no room at all): just above it, looking over the top.
    const squeeze = clamp((0.9 - d) / 0.65, 0, 1);
    const height = (far ? 2.3 : 1.62) + pitch * 2.4 + tight * 0.22 + squeeze * 0.3;
    const y = p.y + height;
    this.camY = snap ? y : this.camY + (y - this.camY) * damp(10, dt);
    this.pos.set(p.x + wx * k, Math.max(p.y + 0.6, this.camY), p.z + wz * k);
    this.look.set(p.x + fx * 6.5 + rx * shoulder * 0.6, p.y + 1.46 - pitch * 1.4, p.z + fz * 6.5 + rz * shoulder * 0.6);
    if (snap) this.lookSm.copy(this.look);
    else this.lookSm.lerp(this.look, damp(16, dt));
    cam.position.set(this.pos.x + sh.ox * 0.5, this.pos.y + sh.oy * 0.5, this.pos.z + sh.oz * 0.5);
    cam.lookAt(this.lookSm);
    if (sh.roll) cam.rotateZ(sh.roll * 0.5);
    const run = clamp((p.speed - 4.4) / 4.4, 0, 1);
    this.applyFov(50 + (p.sprint ? 8 * run : 0) + (far ? -2 : 0) + 9 * this.tall, snap ? 1e3 : dt);
  }
}

const CAM_NAMES: Record<string, string> = { near: 'Chase', far: 'Chase (far)', hood: 'Bonnet', cinematic: 'Cinematic', top: 'Top-down' };
let toastEl: HTMLDivElement | null = null;
let toastTimer = 0;
/** Small centred label when the view changes (same look as the graphics toast). */
export function showCamToast(mode: string) {
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.id = 'cam-toast';
    Object.assign(toastEl.style, {
      position: 'fixed', top: '18px', left: '50%', transform: 'translateX(-50%)', padding: '6px 14px', borderRadius: '6px',
      background: 'rgba(0,0,0,0.62)', color: '#fff', font: '600 13px/1.3 system-ui, -apple-system, sans-serif',
      letterSpacing: '0.02em', zIndex: '9999', pointerEvents: 'none', transition: 'opacity 0.25s',
    } as CSSStyleDeclaration);
    document.body.appendChild(toastEl);
  }
  toastEl.textContent = `Camera: ${CAM_NAMES[mode] ?? mode}`;
  toastEl.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { if (toastEl) toastEl.style.opacity = '0'; }, 1400);
}
