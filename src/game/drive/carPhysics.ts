// The player's car as a body in the plane: position, heading and velocity, moved by the per-wheel
// dynamics in vehicleDynamics.ts (tyres, suspension, engine, brakes, assists) and stopped by an
// impulse-based collision response against the game's point-query collision world (building
// footprints, collider boxes, other cars), with the rules that keep it from ever getting stuck.
//
// Frame: heading h (rad), forward f = (sin h, cos h), left l = (cos h, -sin h).
// Yaw rate w = dh/dt (positive turns left). Steering angle positive = left.
import type { VehicleSpec } from './vehicleSpecs';
import { VehicleDynamics, type DriveInput } from './vehicleDynamics';

export type { DriveInput } from './vehicleDynamics';

/** What a sample point hit: 0 nothing, 1 world (building, wall, post), 2 car, 3 police car, 4 bus. */
export type SolidKind = 0 | 1 | 2 | 3 | 4;

export interface PhysHost {
  solidAt(x: number, z: number): SolidKind;
  /** Mass (kg) of the vehicle at a point (for momentum exchange); undefined = the class default. */
  massAt?(x: number, z: number, kind: SolidKind): number | undefined;
  /** Ground height (world y) under a wheel; flat at 0 when absent. */
  floorY?(x: number, z: number): number;
}

/** Where the model's wheels really are (m, local): axle positions along the body and half the track. */
export interface WheelGeom {
  axleF: number;
  axleR: number;
  halfTrack: number;
}

export interface Impact {
  /** Closing speed along the contact normal (m/s). */
  strength: number;
  /** Speed sliding along the contact (m/s), for scrapes. */
  slide: number;
  kind: SolidKind;
  x: number;
  z: number;
  nx: number;
  nz: number;
  /** Normal impulse given to the player's car (N s). The other vehicle receives the opposite. */
  j: number;
  /** Mass (kg) of what was hit (Infinity for the world). */
  m2: number;
}

/** Mass (kg) the model assumes for what it hit: walls are immovable, vehicles are not. */
export const OTHER_MASS: Record<SolidKind, number> = { 0: Infinity, 1: Infinity, 2: 1500, 3: 1650, 4: 12000 };

export interface CarState {
  x: number;
  z: number;
  h: number;
  vx: number;
  vz: number;
  w: number;
  /** Actual road-wheel angle (rad). */
  steer: number;
  /** Local acceleration (m/s²), smoothed: longitudinal (+ = speeding up) and lateral (+ = to the left). */
  aLong: number;
  aLat: number;
  vLong: number;
  vLat: number;
  /** 1..gears, or -1 for reverse, 0 neutral. */
  gear: number;
  rpm: number;
  shiftT: number;
  throttleOut: number;
  /** 0..1 how hard the burnout is. */
  burnout: number;
  /** Seconds of launch boost left after a burnout. */
  launchT: number;
  /** Rear handbrake grip multiplier, eased back to 1 after release (smooth drift recovery). */
  hbGrip: number;
  /** Skid intensity 0..1 per axle (front, rear). */
  skidF: number;
  skidR: number;
  /** Rear wheels spinning faster than the road (burnout / launch), 0..1. */
  wheelspin: number;
  /** Wheel rotation accumulators (rad). */
  spinF: number;
  spinR: number;
  impacts: Impact[];
  /** Seconds the car has been pressed against something without moving. */
  pinned: number;
}

const G = 9.81;
/** Fastest the car is slid out of an overlap it starts a frame in (m/s). */
const DEPEN_RATE = 6;

export function makeCarState(x: number, z: number, h: number): CarState {
  return {
    x, z, h, vx: 0, vz: 0, w: 0, steer: 0, aLong: 0, aLat: 0, vLong: 0, vLat: 0,
    gear: 0, rpm: 0.18, shiftT: 0, throttleOut: 0, burnout: 0, launchT: 0, hbGrip: 1,
    skidF: 0, skidR: 0, wheelspin: 0, spinF: 0, spinR: 0, impacts: [], pinned: 0,
  };
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export class CarPhysics {
  readonly s: CarState;
  /** Tyres, suspension, engine and gearbox. */
  readonly dyn: VehicleDynamics;
  private geom: WheelGeom;
  private samples: [number, number][] = [];
  /** The whole footprint on a ~0.4 m grid: finds a thin solid sitting inside the body between the outline samples. */
  private inner: [number, number][] = [];
  private inertia: number;
  private wheelbase: number;
  /** Progression perk: scales top speed and pull (1 = stock). */
  perf = 1;
  /** Crash damage: steering knocked out of line (rad, + pulls left) and engine power left (0 = dead). */
  dmgSteer = 0;
  dmgPower = 1;
  /** Road grip multiplier (1 = dry; lower in the wet). */
  surface = 1;

  constructor(readonly spec: VehicleSpec, x: number, z: number, h: number, geom?: WheelGeom) {
    this.s = makeCarState(x, z, h);
    this.geom = geom ?? { axleF: spec.cgToFront, axleR: -spec.cgToRear, halfTrack: spec.halfTrack };
    this.dyn = new VehicleDynamics(spec, this.geom);
    this.wheelbase = this.geom.axleF - this.geom.axleR;
    const L = spec.halfLen * 2, Wd = spec.halfWid * 2;
    this.inertia = (spec.mass * (L * L + Wd * Wd)) / 12;
    // Collision samples round the body outline, at most ~0.5 m apart (the world widens thinner solids to
    // that gap, singaporeWorld CAR_SAMPLE_GAP, so the car meets a column about where it is drawn).
    const hw = spec.halfWid, hl = spec.halfLen;
    const nl = Math.max(2, Math.ceil((hl * 2) / 0.5));
    const nw = Math.max(1, Math.ceil((hw * 2) / 0.5));
    for (let i = 0; i <= nl; i++) {
      const lz = -hl + (2 * hl * i) / nl;
      this.samples.push([hw, lz], [-hw, lz]);
    }
    for (let i = 1; i < nw; i++) {
      const lx = -hw + (2 * hw * i) / nw;
      this.samples.push([lx, hl], [lx, -hl]);
    }
    // Rounded nose / tail corners help the car glance off rather than snag.
    this.samples.push([hw * 0.6, hl + 0.08], [-hw * 0.6, hl + 0.08], [hw * 0.6, -hl - 0.05], [-hw * 0.6, -hl - 0.05]);
    const gl = Math.max(2, Math.ceil((hl * 2) / 0.4)), gw = Math.max(2, Math.ceil((hw * 2) / 0.4));
    for (let i = 0; i <= gl; i++) for (let j = 0; j <= gw; j++) this.inner.push([-hw + (2 * hw * j) / gw, -hl + (2 * hl * i) / gl]);
  }

  /** Put the car somewhere new (teleport, re-entry) with no motion. */
  reset(x: number, z: number, h: number) {
    const s = this.s;
    s.x = x; s.z = z; s.h = h;
    s.vx = s.vz = s.w = 0;
    s.aLong = s.aLat = 0;
    s.burnout = s.launchT = 0;
    s.hbGrip = 1;
    s.gear = 0;
    s.steer = 0;
    this.dyn.rest();
    this.grounded = false;
  }
  private grounded = false;

  /** How many steps one overlap check stands for (the game checks once a frame: the ease-out rate covers the frame). */
  freeScale = 1;

  /** Sample the ground under the wheels on every step (tests, simple callers). The game samples once a frame instead (ground()). */
  autoGround = true;

  /** Read the ground under the four wheels now (the tyres ease onto it over the following steps). */
  ground(host: PhysHost) {
    this.sampleGround(host);
  }

  /** Sit the body on the ground where it is now (after a teleport or on getting in). */
  place(host: PhysHost) {
    this.grounded = false;
    this.sampleGround(host);
  }

  /** Ground heights under the four wheels (the model's real wheel positions). */
  private sampleGround(host: PhysHost) {
    const s = this.s, g = this.geom, d = this.dyn;
    if (!host.floorY) {
      if (!this.grounded) { for (let i = 0; i < 4; i++) d.setGround(i, 0); d.settle(); this.grounded = true; }
      return;
    }
    const c = Math.cos(s.h), sn = Math.sin(s.h);
    for (let i = 0; i < 4; i++) {
      const lx = i % 2 === 0 ? g.halfTrack : -g.halfTrack, lz = i < 2 ? g.axleF : g.axleR;
      d.setGround(i, host.floorY(s.x + lx * c + lz * sn, s.z - lx * sn + lz * c));
    }
    if (!this.grounded) { d.settle(); this.grounded = true; }
  }

  /** Scale the velocity (e.g. after hitting a pedestrian), or stop it with 0. */
  scaleVelocity(k: number) {
    const s = this.s;
    s.vx *= k; s.vz *= k; s.w *= k;
    this.dyn.scaleSpin(k);
  }

  get speed() {
    return Math.hypot(this.s.vx, this.s.vz);
  }

  /**
   * @param freeCheck look for (and work out of) an overlap the body starts in. The game steps several times a
   *   frame and asks for this on the first step only, as before; each substep still tests its own move.
   */
  step(dt: number, input: DriveInput, host: PhysHost, freeCheck = true) {
    const s = this.s;
    s.impacts.length = 0;
    s.skidF = 0;
    s.skidR = 0;
    const v = Math.hypot(s.vx, s.vz);
    // Small fixed substeps, more at speed so no sample travels more than ~0.25 m per step (no tunnelling).
    const n = Math.min(12, Math.max(Math.ceil(dt * 120), Math.ceil((v * dt) / 0.25)));
    const h = dt / n;
    const prevVL = s.vLong, prevVT = s.vLat;
    const d = this.dyn;
    d.perf = this.perf;
    d.dmgSteer = this.dmgSteer;
    d.dmgPower = this.dmgPower;
    d.surface = this.surface;
    if (this.autoGround || !this.grounded) this.sampleGround(host);
    // Never trapped: a body that starts the frame inside something (a parked car shoved onto it, a prop
    // that turned solid as the car slowed, a teleport) is moved out to the nearest free pose first.
    if (freeCheck && this.firstHit(s.x, s.z, s.h, host)) this.depenetrate(dt * this.freeScale, host);
    for (let i = 0; i < n; i++) this.substep(h, input, host);
    // Smoothed local accelerations for weight transfer and body motion (exclude collision spikes a bit).
    const aL = (s.vLong - prevVL) / dt;
    const aT = (s.vLat - prevVT) / dt + s.w * s.vLong; // lateral accel incl. centripetal
    const k = 1 - Math.exp(-dt * 10);
    s.aLong += (clamp(aL, -25, 25) - s.aLong) * k;
    s.aLat += (clamp(aT, -25, 25) - s.aLat) * k;
  }

  private substep(h: number, inp: DriveInput, host: PhysHost) {
    const s = this.s;
    // Tyres, engine, brakes, suspension and the assists: the next planar velocity (vehicleDynamics.ts).
    this.dyn.step(h, inp, s);
    const nvx = s.vx, nvz = s.vz, w = s.w;

    // ---------------- move + collide
    const px = s.x, pz = s.z, ph = s.h;
    let nx = px + nvx * h, nz = pz + nvz * h, nh = ph + w * h;
    s.vx = nvx; s.vz = nvz; s.w = w;
    let hit = this.firstHit(nx, nz, nh, host);
    if (hit) {
      // Already straddling something thin (a column inside the body after a teleport or a shove): the
      // move is allowed as long as it does not bury the body deeper, so the car can always drive out.
      const bur = this.innerOverlap(px, pz, ph, host);
      if (bur && (nx - px) * (px - this._bx) + (nz - pz) * (pz - this._bz) >= 0) {
        s.x = nx; s.z = nz; s.h = nh;
        s.vx = nvx; s.vz = nvz; s.w = w;
        hit = null;
      }
    }
    if (hit) {
      this.collide(hit, h, host);
      // Back to the last free pose, then try to keep the part of the move along the wall (slide).
      const prevBlocked = this.firstHit(px, pz, ph, host);
      if (prevBlocked) {
        // Started inside something (spawned in a car, teleported): the driver's own move is kept when it
        // gets the body less buried (reversing out works); otherwise ease out along the normal.
        if (this.overlap(nx, nz, nh, host) < this.overlap(px, pz, ph, host)) { s.x = nx; s.z = nz; s.h = nh; }
        else { s.x = px + hit.nx * 0.04; s.z = pz + hit.nz * 0.04; s.h = nh; }
      } else {
        const mx = nx - px, mz = nz - pz;
        const into = mx * hit.nx + mz * hit.nz;
        const tx = mx - hit.nx * Math.min(0, into), tz = mz - hit.nz * Math.min(0, into);
        if (!this.firstHit(px + tx, pz + tz, nh, host)) { s.x = px + tx; s.z = pz + tz; s.h = nh; }
        else if (!this.firstHit(px + tx, pz + tz, ph, host)) { s.x = px + tx; s.z = pz + tz; s.h = ph; s.w *= 0.3; }
        else if (!this.firstHit(px + tx + hit.nx * 0.03, pz + tz + hit.nz * 0.03, ph, host)) {
          // scraping along a wall or a column: stand off a hair and keep the sliding motion (never glue)
          s.x = px + tx + hit.nx * 0.03; s.z = pz + tz + hit.nz * 0.03; s.h = ph; s.w *= 0.5;
        }
        else if (!this.firstHit(px, pz, nh, host)) { s.x = px; s.z = pz; s.h = nh; }
        else if (!this.glance(hit, px, pz, ph, mx, mz, host)) { s.x = px; s.z = pz; s.h = ph; s.w *= 0.3; }
      }
      // Wedged (in a corner, or the slide is blocked too): the body did not move at all, so it must not keep
      // a speed it cannot use. Otherwise the speedo reads 50 km/h against a wall and the wheels never
      // grip again until the player happens to steer out.
      if (s.x === px && s.z === pz) {
        s.vx *= 0.5;
        s.vz *= 0.5;
      }
      s.pinned += h;
    } else {
      s.x = nx; s.z = nz; s.h = nh;
      s.pinned = 0;
    }
    if (s.h > Math.PI * 4 || s.h < -Math.PI * 4) s.h = Math.atan2(Math.sin(s.h), Math.cos(s.h));

    const fx = Math.sin(s.h), fz = Math.cos(s.h);
    s.vLong = s.vx * fx + s.vz * fz;
    s.vLat = s.vx * fz - s.vz * fx;
  }

  /**
   * Clipped a post or a corner with the edge of the bumper: slip sideways past it (and turn a touch away)
   * instead of stopping dead. Only for contacts well off the centre line; a wall straight ahead still stops you.
   */
  private glance(hit: { px: number; pz: number }, px: number, pz: number, ph: number, mx: number, mz: number, host: PhysHost) {
    const s = this.s;
    const lx = Math.cos(ph), lz = -Math.sin(ph);
    const lat = (hit.px - px) * lx + (hit.pz - pz) * lz; // + = contact on the left
    if (Math.abs(lat) < this.spec.halfWid * 0.45) return false;
    const away = lat > 0 ? -1 : 1;
    const adv = Math.hypot(mx, mz);
    for (const shift of [0.05, 0.1]) {
      const sx = lx * away * shift, sz = lz * away * shift;
      const turn = away * Math.min(0.02, adv * 0.05);
      if (!this.firstHit(px + mx * 0.7 + sx, pz + mz * 0.7 + sz, ph + turn, host)) {
        s.x = px + mx * 0.7 + sx;
        s.z = pz + mz * 0.7 + sz;
        s.h = ph + turn;
        return true;
      }
    }
    return false;
  }

  private _bx = 0;
  private _bz = 0;
  /** How many points of the whole footprint are inside something at a pose (0 = free); their centre in _bx, _bz. */
  private innerOverlap(x: number, z: number, hd: number, host: PhysHost) {
    const c = Math.cos(hd), sn = Math.sin(hd);
    let n = 0, sx = 0, sz = 0;
    for (const [lx, lz] of this.inner) {
      const wx = x + lx * c + lz * sn, wz = z - lx * sn + lz * c;
      if (host.solidAt(wx, wz)) { n++; sx += wx; sz += wz; }
    }
    if (n) { this._bx = sx / n; this._bz = sz / n; }
    return n;
  }

  /** How many body samples are inside something at a pose (0 = free). */
  private overlap(x: number, z: number, hd: number, host: PhysHost) {
    const c = Math.cos(hd), sn = Math.sin(hd);
    let n = 0;
    for (const [lx, lz] of this.samples) if (host.solidAt(x + lx * c + lz * sn, z - lx * sn + lz * c)) n++;
    return n;
  }

  /**
   * Inside something at the start of a frame: find the nearest free pose (rings of offsets, then small
   * turns) and move toward it, at most DEPEN_RATE m/s so a deep overlap slides out rather than jumps.
   * Nothing free within reach: shove the body along the contact normal so it keeps working its way out.
   */
  private depenetrate(dt: number, host: PhysHost) {
    const s = this.s;
    // Something thin inside the body: ease straight away from it (the nearest pose whose outline is clear
    // can lie the other side of it, and the car then rocks on the spot for good).
    if (this.innerOverlap(s.x, s.z, s.h, host)) {
      let ax = s.x - this._bx, az = s.z - this._bz;
      const al = Math.hypot(ax, az);
      if (al > 0.05) {
        ax /= al; az /= al;
        s.x += ax * DEPEN_RATE * dt;
        s.z += az * DEPEN_RATE * dt;
        const vin = s.vx * ax + s.vz * az;
        if (vin < 0) { s.vx -= ax * vin; s.vz -= az * vin; }
        return;
      }
    }
    const rings = [0.06, 0.12, 0.2, 0.3, 0.45, 0.6, 0.8, 1.05, 1.35, 1.7, 2.1, 2.6];
    let bx = 0, bz = 0, bh = s.h, found = false;
    for (const r of rings) {
      const nDir = r < 0.5 ? 12 : 20;
      let best = Infinity;
      for (const dh of [0, 0.12, -0.12]) {
        for (let i = 0; i < nDir; i++) {
          const a = (i / nDir) * Math.PI * 2;
          const dx = Math.sin(a) * r, dz = Math.cos(a) * r;
          if (this.firstHit(s.x + dx, s.z + dz, s.h + dh, host)) continue;
          // among the free poses at this distance, prefer the one the car is already moving toward
          const score = -(dx * s.vx + dz * s.vz) + Math.abs(dh) * 2;
          if (score < best) { best = score; bx = dx; bz = dz; bh = s.h + dh; found = true; }
        }
        if (found) break;
      }
      if (found) break;
    }
    if (!found) {
      const hit = this.firstHit(s.x, s.z, s.h, host);
      if (hit) { s.x += hit.nx * DEPEN_RATE * dt; s.z += hit.nz * DEPEN_RATE * dt; }
      return;
    }
    const d = Math.hypot(bx, bz), k = d > DEPEN_RATE * dt ? (DEPEN_RATE * dt) / d : 1;
    s.x += bx * k;
    s.z += bz * k;
    if (k === 1) s.h = bh;
    // kill the velocity into the overlap
    const ux = d > 1e-6 ? bx / d : 0, uz = d > 1e-6 ? bz / d : 0;
    const vin = s.vx * ux + s.vz * uz;
    if (vin < 0) { s.vx -= ux * vin; s.vz -= uz * vin; }
  }

  /** First sample point of the body (at pose x, z, h) that is inside something, with a contact normal. */
  private firstHit(x: number, z: number, hd: number, host: PhysHost): { px: number; pz: number; nx: number; nz: number; kind: SolidKind } | null {
    const c = Math.cos(hd), sn = Math.sin(hd);
    let sumX = 0, sumZ = 0, cnt = 0, kind: SolidKind = 0, hx = 0, hz = 0;
    for (const [lx, lz] of this.samples) {
      // local x = left, local z = forward
      const wx = x + lx * c + lz * sn;
      const wz = z - lx * sn + lz * c;
      const k = host.solidAt(wx, wz);
      if (k) {
        if (!kind || k > kind) kind = k;
        sumX += wx; sumZ += wz; cnt++;
      }
    }
    if (!cnt) return null;
    hx = sumX / cnt; hz = sumZ / cnt;
    // Contact normal: directions around the contact point that are free, averaged.
    let nx = 0, nz = 0;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const dx = Math.sin(a), dz = Math.cos(a);
      if (!host.solidAt(hx + dx * 0.7, hz + dz * 0.7)) { nx += dx; nz += dz; }
    }
    let nl = Math.hypot(nx, nz);
    // The contact is on the body outline, so the way back to the car centre always leads out of the
    // obstacle. Against a column thinner than the probe ring, the free directions all but cancel and can
    // point back into it (it then held a car pressed against it for good, the engine pushing the
    // wrong way): steer such a normal toward the centre.
    const cx = x - hx, cz = z - hz, cl = Math.hypot(cx, cz) || 1;
    if (nl < 1e-3) {
      nx = cx; nz = cz; nl = cl; // buried: push toward the car centre
    } else if ((nx * cx + nz * cz) / (nl * cl) < 0.2) {
      nx = nx / nl + (2 * cx) / cl;
      nz = nz / nl + (2 * cz) / cl;
      nl = Math.hypot(nx, nz) || 1;
    }
    return { px: hx, pz: hz, nx: nx / nl, nz: nz / nl, kind };
  }

  /** Impulse response at a contact: restitution along the normal, friction along the wall, spin from the offset. */
  private collide(hit: { px: number; pz: number; nx: number; nz: number; kind: SolidKind }, _h: number, host: PhysHost) {
    const s = this.s, m = this.spec.mass, I = this.inertia;
    const rx = hit.px - s.x, rz = hit.pz - s.z;
    // velocity of the contact point: v + w * perp(r), perp(x, z) = (z, -x)
    const cvx = s.vx + s.w * rz, cvz = s.vz - s.w * rx;
    const vn = cvx * hit.nx + cvz * hit.nz;
    if (vn >= 0) return;
    const rn = rz * hit.nx - rx * hit.nz; // perp(r) . n
    const car = hit.kind >= 2;
    // Crashes are mostly plastic: crumpling metal soaks up the energy, so the harder the hit the less it
    // bounces (a parking-speed nudge springs back, a 90 km/h smash barely rebounds). Cars give a bit more.
    const e = car ? clamp(0.34 - 0.011 * -vn, 0.1, 0.34) : clamp(0.26 - 0.008 * -vn, 0.06, 0.26);
    // Another vehicle gives way by its own mass (momentum is shared: a bus barely moves, a hatchback is
    // shoved); a wall does not.
    const m2 = car ? (this.hostMass(hit, host) ?? OTHER_MASS[hit.kind]) : Infinity;
    const invOther = 1 / m2;
    const j = (-(1 + e) * vn) / (1 / m + invOther + (rn * rn) / I);
    s.vx += (j * hit.nx) / m;
    s.vz += (j * hit.nz) / m;
    // Spin from an off-centre hit: a clipped corner slews the car round (more against another car, which
    // gives, than a wall); capped so a glancing blow deflects rather than pirouettes forever.
    s.w += car ? clamp(((j * rn) / I) * 0.6, -3.4, 3.4) : clamp(((j * rn) / I) * 0.35, -2.2, 2.2);
    // Scrape: friction along the wall, capped (keeps most of the speed on glancing hits).
    const tvx = cvx - vn * hit.nx, tvz = cvz - vn * hit.nz;
    const tl = Math.hypot(tvx, tvz);
    if (tl > 1e-3) {
      const jt = Math.min(0.18 * j, tl * m * 0.5);
      s.vx -= (jt * tvx) / tl / m;
      s.vz -= (jt * tvz) / tl / m;
    }
    s.impacts.push({ strength: -vn, slide: tl, kind: hit.kind, x: hit.px, z: hit.pz, nx: hit.nx, nz: hit.nz, j, m2 });
  }

  /** Mass of the vehicle at the contact: probed a little way inside it, against the normal. */
  private hostMass(hit: { px: number; pz: number; nx: number; nz: number; kind: SolidKind }, host: PhysHost) {
    return host.massAt?.(hit.px - hit.nx * 0.25, hit.pz - hit.nz * 0.25, hit.kind);
  }
}
