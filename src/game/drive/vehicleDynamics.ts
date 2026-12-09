// Per-wheel vehicle dynamics: four ray suspensions carrying a sprung body (heave, pitch, roll), tyre
// forces from slip angle and slip ratio through a peaked curve with combined slip, a spin state per wheel
// (so wheelspin, lock-up, ABS and a locked-rear handbrake are physics, not flags), an engine with a
// torque curve, gears and an automatic box, FWD / RWD / AWD, and the arcade assists on top.
//
// The chassis itself moves in the plane (x, z, heading); carPhysics.ts owns that state, the collision
// response and the stuck-recovery rules. This file turns driver input into the next planar velocity.
//
// Frame: heading h, forward f = (sin h, cos h), left l = (cos h, -sin h); yaw rate w positive = turning
// left; steering positive = left. Wheels: 0 front-left, 1 front-right, 2 rear-left, 3 rear-right.
// Body angles follow three.js rotation.x / rotation.z: pitch positive = nose down, roll positive = left
// side up (leaning right).
//
// Methods used (no third-party code): ray-cast suspension as in the classic raycast-vehicle approach,
// the simplified "magic formula" tyre shape with similarity-method combined slip, and the usual
// weight-transfer / drivetrain equations from the car-physics literature.
import type { VehicleSpec } from './vehicleSpecs';

export interface DriveInput {
  throttle: number; // 0..1
  brake: number; // 0..1: brake while rolling forward, reverse when stopped
  steer: number; // -1..1, + = left
  handbrake: boolean;
}

/** The planar state the dynamics read and the driver-facing values they write (a subset of CarState). */
export interface PlanarState {
  h: number;
  vx: number;
  vz: number;
  w: number;
  steer: number;
  gear: number;
  rpm: number;
  shiftT: number;
  throttleOut: number;
  burnout: number;
  wheelspin: number;
  skidF: number;
  skidR: number;
  spinF: number;
  spinR: number;
}

export interface Wheel {
  /** Lever arms from the centre of mass: + left, + forward (m). */
  x: number;
  z: number;
  front: boolean;
  /** Share of the drive torque (sums to 1 over the driven wheels). */
  drive: number;
  /** Spin (rad/s) and accumulated rotation (rad). */
  omega: number;
  rot: number;
  /** Road-wheel steering angle (rad). */
  steer: number;
  /** Ground height under the wheel: raw sample and the tyre-smoothed value (m). */
  groundRaw: number;
  ground: number;
  /** Suspension compression beyond the static ride height (m, + = compressed) and its rate. */
  comp: number;
  compV: number;
  /** Vertical load (N). */
  load: number;
  /** Slip ratio, slip angle (rad), and the combined slip normalised so 1 = the grip peak. */
  ratio: number;
  angle: number;
  slip: number;
  /** Tyre force in the wheel's own frame (N): along its heading, and to its left. */
  fx: number;
  fy: number;
  /** 0..1: how hard this tyre is sliding (marks, smoke, squeal), and how fast its contact patch slides over the road (m/s). */
  skid: number;
  slideV: number;
  /** ABS release factor (1 = full brake pressure). */
  abs: number;
  /** Static load (N), spring rate (N/m), damper (N s/m), anti-roll rate (N/m). */
  n0: number;
  k: number;
  c: number;
  arb: number;
}

const G = 9.81;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Speed (m/s) under which slip angles and ratios are measured against a floor (keeps tyres stable near rest). */
const V0_ANGLE = 2.2;
const V0_RATIO = 2.6;

export class VehicleDynamics {
  readonly wheels: Wheel[] = [];
  /** Sprung body: height of its reference plane at the centre (world y, equals the ground when at rest), pitch, roll. */
  y = 0;
  yV = 0;
  pitch = 0;
  pitchV = 0;
  roll = 0;
  rollV = 0;
  /** Body-frame acceleration from the tyres last step (m/s²), for effects. */
  aLong = 0;
  aLat = 0;
  /** Engine speed (rad/s) and the torque it is making (N m). */
  engineW = 0;
  engineT = 0;
  /** 0..1 of the redline, straight from the model (the smoothed one for sound is PlanarState.rpm). */
  /** Gear ratios (engine rev per wheel rev) for 1..n, and reverse. */
  readonly ratios: number[] = [];
  readonly ratioR: number;
  /** Surface grip multiplier (1 = dry asphalt). */
  surface = 1;
  /** Progression perk (1 = stock) and crash damage: steering pull (rad) and power left (0..1). */
  perf = 1;
  dmgSteer = 0;
  dmgPower = 1;
  /** Seconds since the last gear change (hysteresis). */
  private sinceShift = 9;
  private liftT = 0;
  private tcCut = 1;
  /** ABS is working this step (for a pedal-pulse sound / feel). */
  absActive = 0;
  /** Just changed gear this step: +1 up, -1 down, 0 none (consumed by the sound). */
  shifted = 0;
  private readonly wheelbase: number;
  private readonly iz: number;
  private readonly ip: number;
  private readonly ir: number;
  private readonly iw: number;
  private readonly ie: number;
  private readonly tyreB: number;
  private readonly tyreC: number;
  private readonly redW: number;
  private readonly idleW: number;
  private readonly tanPeak: number;
  private grounded = false;

  constructor(readonly spec: VehicleSpec, geom?: { axleF: number; axleR: number; halfTrack: number }) {
    const sp = spec;
    const L = geom ? Math.max(1, geom.axleF - geom.axleR) : sp.cgToFront + sp.cgToRear;
    const a = (L * sp.cgToFront) / (sp.cgToFront + sp.cgToRear), b = L - a;
    const t = geom ? geom.halfTrack : sp.halfTrack;
    this.wheelbase = L;
    const m = sp.mass;
    const bodyL = sp.halfLen * 2, bodyW = sp.halfWid * 2;
    // (a two-wheeler's own yaw inertia is tiny and the rider steadies it: three times the box value)
    this.iz = ((m * (bodyL * bodyL + bodyW * bodyW)) / 12) * (sp.cls === 'motorbike' ? 3 : 1);
    this.ip = m * a * b * 0.95;
    this.ir = ((m * (4 * t * t + 4 * sp.cgHeight * sp.cgHeight)) / 12) * 1.25;
    const mw = 12 + m * 0.006;
    this.iw = 0.5 * mw * sp.wheelR * sp.wheelR;
    this.ie = 0.02 + sp.torque * 0.0005;
    // slideGrip = sin(C * pi/2) on the falling side of the curve; B puts the peak at slip = 1
    this.tyreC = (2 * (Math.PI - Math.asin(clamp(sp.slideGrip, 0.3, 0.99)))) / Math.PI;
    this.tyreB = Math.tan(Math.PI / (2 * this.tyreC));
    this.tanPeak = Math.tan(sp.peakSlip);
    this.redW = (sp.redline * Math.PI) / 30;
    this.idleW = (sp.idle * Math.PI) / 30;
    for (let g = 0; g < sp.gears; g++) {
      const f = sp.gears > 1 ? g / (sp.gears - 1) : 0;
      const kmh = sp.firstGearKmh * Math.pow(sp.topGearKmh / sp.firstGearKmh, f);
      this.ratios.push((this.redW * sp.wheelR) / (kmh / 3.6));
    }
    this.ratioR = this.ratios[0] * 1.05;
    const nf = (m * G * b) / L / 2, nr = (m * G * a) / L / 2;
    const dF = sp.drive === 'FWD' ? 0.5 : sp.drive === 'RWD' ? 0 : sp.driveBiasFront / 2;
    const dR = 0.5 - dF;
    for (let i = 0; i < 4; i++) {
      const front = i < 2;
      const n0 = front ? nf : nr;
      const hz = front ? sp.rideHzF : sp.rideHzR;
      const mc = n0 / G;
      const k = mc * (2 * Math.PI * hz) * (2 * Math.PI * hz);
      this.wheels.push({
        x: i % 2 === 0 ? t : -t, z: front ? a : -b, front, drive: front ? dF : dR, omega: 0, rot: 0, steer: 0, groundRaw: 0, ground: 0,
        comp: 0, compV: 0, load: n0, ratio: 0, angle: 0, slip: 0, fx: 0, fy: 0, skid: 0, slideV: 0, abs: 1, n0, k,
        c: 2 * sp.dampRatio * Math.sqrt(k * mc), arb: ((front ? sp.antiRollF : sp.antiRollR) * k) / 2,
      });
    }
  }

  /** Normalised tyre force for a normalised slip (1 = peak): rises to 1, then falls toward slideGrip. */
  private mf(s: number) {
    return Math.sin(this.tyreC * Math.atan(this.tyreB * s));
  }

  /** Ground height under wheel i this step (world y). */
  setGround(i: number, y: number) {
    this.wheels[i].groundRaw = y;
  }

  /** Sit the body at rest on the ground it has been given (attach, teleport). */
  settle() {
    const w = this.wheels;
    for (const wh of w) {
      wh.ground = wh.groundRaw;
      wh.comp = wh.compV = 0;
      wh.load = wh.n0;
      wh.abs = 1;
    }
    const gF = (w[0].ground + w[1].ground) / 2, gR = (w[2].ground + w[3].ground) / 2;
    const gL = (w[0].ground + w[2].ground) / 2, gRt = (w[1].ground + w[3].ground) / 2;
    const a = w[0].z, b = -w[2].z;
    this.pitch = -(gF - gR) / (a + b);
    this.roll = (gL - gRt) / (2 * w[0].x);
    this.y = gR + ((gF - gR) * b) / (a + b);
    this.yV = this.pitchV = this.rollV = 0;
    this.grounded = true;
  }

  /** Stop everything that spins or sways (teleport, reset). */
  rest() {
    for (const wh of this.wheels) wh.omega = 0;
    this.yV = this.pitchV = this.rollV = 0;
    this.tcCut = 1;
  }

  scaleSpin(k: number) {
    for (const wh of this.wheels) wh.omega *= k;
  }

  /** A knock to the body (crash, hard landing): angular velocities in rad/s, heave in m/s. */
  kick(pitchV: number, rollV: number, yV: number) {
    this.pitchV += pitchV;
    this.rollV += rollV;
    this.yV += yV;
  }

  /** Road speed (m/s) at the redline in a gear (1..n). */
  gearTop(g: number) {
    return (this.redW * this.spec.wheelR) / this.ratios[clamp(g, 1, this.ratios.length) - 1];
  }

  /**
   * One step of length dt: reads the planar state and the input, writes the new planar velocity
   * (s.vx, s.vz, s.w) and the driver-facing values. Position is integrated by the caller.
   */
  step(dt: number, inp: DriveInput, s: PlanarState) {
    const sp = this.spec, m = sp.mass, R = sp.wheelR, W = this.wheels;
    if (!this.grounded) this.settle();
    const fx = Math.sin(s.h), fz = Math.cos(s.h);
    const lx = fz, lz = -fx;
    const vLong = s.vx * fx + s.vz * fz;
    const vLat = s.vx * lx + s.vz * lz;
    const speed = Math.hypot(vLong, vLat);
    this.shifted = 0;

    // ---------------- what the driver is asking for
    let thr = 0, brk = 0, dir = s.gear === -1 ? -1 : 1;
    const burnWant = inp.throttle > 0.6 && inp.brake > 0.6 && Math.abs(vLong) < 4 && s.gear !== -1;
    if (burnWant) {
      thr = inp.throttle;
      dir = 1;
    } else if (inp.throttle > 0 && inp.brake > 0) {
      brk = inp.brake; // both pedals at speed: the brake wins
    } else if (inp.throttle > 0) {
      if (vLong > -0.6) {
        thr = inp.throttle;
        dir = 1;
      } else brk = inp.throttle; // rolling backwards: stop first
    } else if (inp.brake > 0) {
      if (vLong > 0.8) brk = inp.brake;
      else {
        thr = inp.brake;
        dir = -1;
      }
    }
    if (dir === -1) s.gear = -1;
    else if (thr > 0 && s.gear < 1) s.gear = 1;
    else if (s.gear === -1 && vLong > -0.3) s.gear = 0;
    if (thr === 0 && brk === 0 && speed < 0.4 && s.gear > 0) s.gear = 0;
    if (s.gear === 0 && vLong > 1) s.gear = 1;
    s.burnout += ((burnWant ? 1 : 0) - s.burnout) * Math.min(1, dt * (burnWant ? 6 : 10));

    // ---------------- gearbox (decisions on road speed, so wheelspin does not shift up)
    s.shiftT = Math.max(0, s.shiftT - dt);
    this.sinceShift += dt;
    if (s.gear >= 1) {
      const vRoad = Math.max(0, vLong);
      const rRoad = (vRoad * this.ratios[s.gear - 1]) / R / this.redW;
      let spinning = false;
      for (const wh of W) if (wh.drive > 0 && wh.ratio > sp.peakRatio * 3) spinning = true;
      // on the power: change up later the harder the pedal; on a lift the box holds the gear for a moment
      // (so a mid-corner lift does not leave the car in top), then settles into a cruising gear
      this.liftT = thr > 0.1 ? 0 : this.liftT + dt;
      const upAt = thr > 0.1 ? 0.55 + 0.39 * thr : this.liftT > 1.2 && brk === 0 ? 0.62 : 0.985;
      if (s.gear < sp.gears && rRoad > upAt && !spinning && this.sinceShift > 0.5 && !burnWant) {
        s.gear++;
        s.shiftT = sp.shiftTime;
        this.sinceShift = 0;
        this.shifted = 1;
      } else if (s.gear > 1 && this.sinceShift > 0.45) {
        const rLower = (vRoad * this.ratios[s.gear - 2]) / R / this.redW;
        // kick-down under power, a lazy change down when cruising or braking
        if (rLower < (thr > 0.7 ? 0.74 : brk > 0.3 ? 0.62 : 0.4 + 0.3 * thr) && rRoad < upAt - 0.12) {
          s.gear--;
          s.shiftT = sp.shiftTime * 0.7;
          this.sinceShift = 0;
          this.shifted = -1;
        }
      }
    }
    const ratio = s.gear === -1 ? this.ratioR : s.gear >= 1 ? this.ratios[s.gear - 1] : 0;

    // ---------------- engine
    let wd = 0;
    for (const wh of W) wd += wh.drive * wh.omega;
    const wWheels = Math.abs(wd) * ratio;
    const stall = this.idleW + thr * (0.36 * this.redW - this.idleW);
    // (under the brakes or the handbrake the converter lets go: the wheels do not have to drag the engine down)
    const coupled = ratio > 0 && s.shiftT <= 0 && brk === 0 && !inp.handbrake;
    let we = coupled ? Math.max(wWheels, stall) : ratio > 0 && thr === 0 ? Math.max(this.idleW, wWheels) : this.idleW + thr * (0.8 * this.redW - this.idleW);
    if (!coupled) we = this.engineW + (we - this.engineW) * Math.min(1, dt * 5);
    const r = we / this.redW;
    let te = 0;
    if (coupled) {
      if (thr > 0) {
        const shape = clamp(1 - 1.6 * (r - 0.55) * (r - 0.55), 0.35, 1);
        te = sp.torque * shape * thr * this.perf * this.dmgPower;
        if (wWheels < stall) te *= 1 + 0.45 * (1 - wWheels / stall); // pulling away: converter multiplication
        if (r > 1) te *= Math.max(0, 1 - (r - 1) * 25); // limiter
        if (dir < 0 && -vLong > sp.reverseSpeed) te = 0;
        // traction control: ease off while the driven tyres are past their peak (relaxed once the car is sliding)
        te *= burnWant ? 1 : this.tcCut;
      } else if (wWheels > this.idleW * 1.4) te = -sp.torque * (0.05 + 0.11 * r); // engine braking
    }
    this.engineW = we;
    this.engineT = te;
    const tWheel = te * ratio * 0.92 * dir; // total torque at the driven wheels
    // Slide angle, measured at the rear axle: zero in a clean corner at any speed, grows as the tail steps out.
    const beta = speed > 3 ? Math.atan2(vLat + s.w * W[2].z, Math.abs(vLong)) : 0;

    // ---------------- brakes
    const cap = sp.brakeG * m * G * R;
    let tbF = (cap * sp.brakeBias * brk) / 2, tbR = (cap * (1 - sp.brakeBias) * brk) / 2;
    let hold = false;
    if (thr === 0 && brk === 0 && speed < 0.7) {
      hold = true; // at rest with no pedal: the box holds the car
      tbF = (cap * 0.5) / 2;
      tbR = (cap * 0.5) / 2;
    }
    let absOn = brk > 0;
    if (burnWant) {
      // line-lock: the undriven axle is held, the driven one spins
      if (sp.drive === 'FWD') tbR = (sp.handbrakeG * m * G * R) / 2;
      else tbF = (cap * sp.brakeBias) / 2;
      absOn = false;
    }
    const hb = inp.handbrake;
    const tbHb = hb ? (sp.handbrakeG * m * G * R) / 2 : 0;
    // Off both pedals in gear the drivetrain drags on the driven wheels (about 0.07 g): the car slows when you
    // lift, and lifting mid-corner shifts the balance the way it does in a real car.
    const tbCoast = thr === 0 && brk === 0 && !hold && s.gear !== 0 ? 0.07 * m * G * R : 0;

    // ---------------- steering: lock shrinks to what the tyres can use, the wheels turn into a slide
    const mu0 = sp.grip * this.surface;
    const vAbs = Math.abs(vLong);
    const useful = Math.atan((this.wheelbase * mu0 * G * 0.92) / Math.max(1, vAbs * vAbs)) + sp.peakSlip * 1.15;
    // (the handbrake frees up more lock: the car is being thrown, not steered)
    const lock = Math.min(sp.steerLock, hb ? useful + (sp.steerLock - useful) * 0.5 : useful);
    let target = inp.steer * lock + this.dmgSteer * Math.min(1, speed / 6);
    if (vLong > 3) {
      // slip of the rear axle: zero in a clean corner, grows as the tail steps out
      const dead = 0.04;
      const over = Math.abs(beta) > dead ? beta - Math.sign(beta) * dead : 0;
      // Hands off (or steering against the slide) the wheels follow the slide fully; holding the wheel
      // into the turn keeps most of the player's lock, so a slide can be held and steered.
      const into = inp.steer * over < 0 ? Math.abs(inp.steer) : 0;
      target += sp.counterSteer * over * (1 - 0.7 * into);
    }
    target = clamp(target, -sp.steerLock, sp.steerLock);
    const rate = sp.steerRate * (hb ? 1.25 : 1) * dt;
    s.steer += clamp(target - s.steer, -rate, rate);
    // Ackermann: the inner wheel turns a little more
    const st = s.steer;
    if (Math.abs(st) > 1e-4) {
      const rad = this.wheelbase / Math.tan(Math.abs(st));
      const inner = Math.atan(this.wheelbase / Math.max(0.5, rad - W[0].x)), outer = Math.atan(this.wheelbase / (rad + W[0].x));
      W[0].steer = st > 0 ? inner : -outer;
      W[1].steer = st > 0 ? outer : -inner;
    } else W[0].steer = W[1].steer = st;

    // ---------------- suspension: springs, dampers, anti-roll -> wheel loads
    const gk = Math.min(1, dt * (7 + speed * 3.2));
    for (let i = 0; i < 4; i++) {
      const wh = W[i];
      const g0 = wh.ground;
      wh.ground += (wh.groundRaw - wh.ground) * gk;
      const gV = (wh.ground - g0) / dt;
      const corner = this.y - this.pitch * wh.z + this.roll * wh.x;
      const cornerV = this.yV - this.pitchV * wh.z + this.rollV * wh.x;
      wh.comp = wh.ground - corner;
      wh.compV = clamp(gV - cornerV, -3, 3);
    }
    let sumN = 0, mPitch = 0, mRoll = 0;
    for (let i = 0; i < 4; i++) {
      const wh = W[i], other = W[i ^ 1];
      let f = wh.k * wh.comp + wh.c * wh.compV + wh.arb * (wh.comp - other.comp);
      if (wh.comp > sp.travel) f += wh.k * 5 * (wh.comp - sp.travel); // bump stop
      const n = Math.max(0, wh.n0 + f);
      wh.load = n;
      const dn = n - wh.n0;
      sumN += dn;
      mPitch -= dn * wh.z;
      mRoll += dn * wh.x;
    }

    // ---------------- tyres
    let Fx = 0, Fy = 0, Mz = 0;
    let slipDrive = 0, absAny = 0, skF = 0, skR = 0;
    const kp = sp.peakRatio;
    for (let i = 0; i < 4; i++) {
      const wh = W[i];
      const cd = Math.cos(wh.steer), sd = Math.sin(wh.steer);
      const vbx = vLong - s.w * wh.x, vby = vLat + s.w * wh.z;
      const vwx = vbx * cd + vby * sd, vwy = -vbx * sd + vby * cd;
      // grip: surface, axle bias, load sensitivity
      const ls = clamp(1 - sp.loadSens * (wh.load / wh.n0 - 1), 0.7, 1.12);
      const mu = mu0 * (wh.front ? sp.gripBiasFront : 1) * ls;
      const fmax = mu * wh.load;
      const tan = vwy / Math.max(Math.abs(vwx), V0_ANGLE);
      const sy = tan / this.tanPeak;
      const kden = 1 / (Math.max(Math.abs(vwx), V0_RATIO) * kp);
      // torques on the wheel
      const td = wh.drive > 0 ? tWheel * wh.drive : 0;
      let tb = wh.front ? tbF : tbR;
      if (absOn && !hold) {
        // ABS: never ask for more than the tyre can give, and let go when the wheel is about to lock
        if (wh.ratio < -kp * 2.4 && Math.abs(vwx) > 3) wh.abs = Math.max(0.2, wh.abs - dt * 14);
        else wh.abs = Math.min(1, wh.abs + dt * 7);
        if (wh.abs < 0.95) absAny = 1;
        tb = Math.min(tb, fmax * R * 1.0) * wh.abs;
      } else wh.abs = 1;
      if (!wh.front) tb += tbHb;
      // (shared 40 / 60 front / rear whatever the layout: lifting mid-corner lightens the tail's grip a touch, so
      // any car tucks its nose in when you come off the power, the keyboard driver's way to tighten a line)
      tb += tbCoast * (wh.front ? 0.2 : 0.3);
      const inertia = this.iw + (coupled && wh.drive > 0 ? this.ie * ratio * ratio * wh.drive : 0);
      // implicit wheel spin: solve w1 = w0 + dt/I * (td - tb*sign(w1) - Fx(w1)*R) by bisection (Fx is bounded and
      // rising in w1 through the working range, so the root is bracketed)
      const k1 = dt / inertia;
      let lo = wh.omega + k1 * (td - tb - fmax * R), hi = wh.omega + k1 * (td + tb + fmax * R);
      let om = wh.omega, fxw = 0, sN = 0, sx = 0;
      for (let it = 0; it < 16; it++) {
        om = (lo + hi) / 2;
        sx = (om * R - vwx) * kden;
        sN = Math.hypot(sx, sy);
        fxw = sN > 1e-6 ? (fmax * this.mf(sN) * sx) / sN : 0;
        const res = om - wh.omega - k1 * (td - tb * (om > 0 ? 1 : om < 0 ? -1 : 0) - fxw * R);
        if (res > 0) hi = om;
        else lo = om;
      }
      if (Math.abs(om) < 0.02 && tb > 0) om = 0;
      sx = (om * R - vwx) * kden;
      sN = Math.hypot(sx, sy);
      const fN = sN > 1e-6 ? (fmax * this.mf(sN)) / sN : 0;
      fxw = fN * sx;
      let fyw = -fN * sy;
      // a tyre cannot do more than stop its own contact patch within the step
      const mEff = (wh.n0 / G) * 0.55;
      const capY = (Math.abs(vwy) * mEff) / dt;
      if (fyw > capY) fyw = capY;
      else if (fyw < -capY) fyw = -capY;
      if (om === 0) {
        const capX = (Math.abs(vwx) * mEff) / dt;
        fxw = clamp(fxw, -capX, capX);
      }
      wh.omega = om;
      wh.rot += om * dt;
      wh.fx = fxw;
      wh.fy = fyw;
      wh.ratio = sx * kp;
      wh.angle = Math.atan(tan);
      wh.slip = sN;
      // sliding intensity for marks and smoke: past the peak, with load on the tyre and some speed
      const slideV = Math.hypot(om * R - vwx, vwy);
      const sk = wh.load > wh.n0 * 0.15 ? smooth(1.15, 2.6, sN) * smooth(0.8, 3.5, slideV) : 0;
      wh.skid = sk;
      wh.slideV = slideV;
      if (wh.front) skF = Math.max(skF, sk);
      else skR = Math.max(skR, sk);
      if (wh.drive > 0) slipDrive = Math.max(slipDrive, wh.ratio * dir);
      // to the body frame
      const bx = fxw * cd - fyw * sd, by = fxw * sd + fyw * cd;
      Fx += bx;
      Fy += by;
      Mz += wh.z * by - wh.x * bx;
    }
    this.absActive = absAny;

    // limited slip: pull the two driven wheels of an axle toward each other
    if (sp.lsd > 0) {
      const kL = Math.min(0.5, sp.lsd * dt * 30);
      for (const a of [0, 2]) {
        if (W[a].drive <= 0) continue;
        const d = (W[a].omega - W[a + 1].omega) * kL;
        W[a].omega -= d;
        W[a + 1].omega += d;
      }
    }
    // traction control state for the next step
    {
      const tcEff = sp.tc * (1 - 0.75 * smooth(0.08, 0.3, Math.abs(beta))) * (hb ? 0 : 1);
      const over = slipDrive - kp * 1.4;
      const want = over > 0 ? Math.max(1 - tcEff, 1 - (tcEff * over) / (kp * 1.6)) : 1;
      this.tcCut += (want - this.tcCut) * Math.min(1, dt * (want < this.tcCut ? 30 : 8));
    }

    // ---------------- resistances
    const drag = sp.dragArea * vLong * Math.abs(vLong) / (this.perf * this.perf);
    const roll = 0.013 * m * G * clamp(vLong / 0.5, -1, 1);
    Fx -= drag + roll;
    Fy -= sp.dragArea * 2.5 * vLat * Math.abs(vLat);

    // ---------------- body: heave, pitch, roll on the springs
    const hcg = sp.cgHeight;
    const yA = sumN / m - (W[0].load + W[1].load + W[2].load + W[3].load <= 0 ? G : 0);
    const pA = (mPitch - Fx * hcg) / this.ip;
    const rA = (mRoll + Fy * hcg) / this.ir;
    this.yV += yA * dt;
    this.pitchV += pA * dt;
    this.rollV += rA * dt;
    this.y += this.yV * dt;
    this.pitch = clamp(this.pitch + this.pitchV * dt, -0.22, 0.22);
    this.roll = clamp(this.roll + this.rollV * dt, -0.24, 0.24);
    if (Math.abs(this.pitch) >= 0.22) this.pitchV *= 0.5;
    if (Math.abs(this.roll) >= 0.24) this.rollV *= 0.5;

    // ---------------- integrate the planar velocity
    let nvx = s.vx + ((fx * Fx + lx * Fy) / m) * dt;
    let nvz = s.vz + ((fz * Fx + lz * Fy) / m) * dt;
    // Handbrake turns: the locked rears alone rotate a car slower than it feels it should, so steering
    // with the handbrake on swings the tail round a little harder.
    if (hb && vLong > 4) Mz += this.iz * inp.steer * sp.handbrakeTurn * smooth(4, 10, vLong);
    let w = s.w + (Mz / this.iz) * dt;
    this.aLong = Fx / m;
    this.aLat = Fy / m;

    // ---------------- arcade assists
    const stab = sp.stability;
    // yaw damping, growing with the slide angle: slides build and come back smoothly, no snap spin
    const slide = smooth(0.1, 0.5, Math.abs(beta));
    w *= Math.exp(-dt * (0.25 + (hb ? 0.6 : 2.4) * slide * stab));
    if (speed > 3 && !hb) {
      const b = Math.abs(beta);
      // off the power the direction of travel swings back toward the nose (speed kept): lift to end a slide
      const lift = 1 - 0.85 * thr;
      // (only past the angle the tyres work at, so it never adds cornering grip)
      const free = sp.peakSlip * 1.5;
      let rot = b > free ? Math.min(b - free, (0.35 + 1.5 * stab) * lift * dt) : 0;
      // past ~50 degrees it comes back whatever the pedals say
      if (b > 0.85) rot = Math.max(rot, Math.min(b - 0.85, 2.2 * dt));
      if (rot > 0) {
        const ang = -Math.sign(beta) * rot * (vLong >= 0 ? 1 : -1);
        const c = Math.cos(ang), sn = Math.sin(ang);
        const rx = nvx * c + nvz * sn, rz = -nvx * sn + nvz * c;
        nvx = rx;
        nvz = rz;
      }
    }
    // come to a clean stop
    if (thr === 0 && speed < 0.25 && Math.abs(w) < 0.15 && Math.hypot(nvx, nvz) < 0.25) {
      nvx = nvz = 0;
      w = 0;
      for (const wh of W) wh.omega = 0;
    }
    s.vx = nvx;
    s.vz = nvz;
    s.w = w;

    // ---------------- driver-facing values
    s.throttleOut = thr * (this.dmgPower > 0 ? 1 : 0.15);
    s.skidF = Math.max(s.skidF, skF);
    s.skidR = Math.max(s.skidR, skR);
    const spinNow = clamp((slipDrive - kp * 1.5) / 0.6, 0, 1);
    s.wheelspin += (spinNow - s.wheelspin) * Math.min(1, dt * 12);
    s.spinF = (W[0].rot + W[1].rot) / 2;
    s.spinR = (W[2].rot + W[3].rot) / 2;
    const rpmT = clamp(r, 0, 1.02);
    s.rpm += (rpmT - s.rpm) * Math.min(1, dt * (s.shiftT > 0 ? 9 : 16));
  }
}
