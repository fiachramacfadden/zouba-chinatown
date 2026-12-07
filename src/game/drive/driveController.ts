// Glue between the engine and the arcade car model: reads keys, steps CarPhysics, writes the car's
// transform (yaw, body roll / pitch / heave, kerb bumps), spins and steers the wheels, and drives
// skid marks, tyre smoke, impacts and the engine-sound telemetry.
import * as THREE from 'three';
import { CarPhysics, type Impact, type SolidKind } from './carPhysics';
import { classifyVehicle, type VehicleSpec } from './vehicleSpecs';
import { SkidMarks, TyreSmoke } from './driveFx';

export interface DriveHost {
  scene: THREE.Scene;
  /** What is solid at a point for the player's car (buildings, colliders, other vehicles). */
  solidAt(x: number, z: number): SolidKind;
  floorY(x: number, z: number): number;
  /** A collision worth feeling: shake, sound, police ram bookkeeping. */
  onImpact(imp: Impact, carSpeed: number): void;
  /** Every contact with another vehicle (not throttled): momentum goes to the car that was hit. */
  onVehicleContact?(imp: Impact): void;
  /** Mass (kg) of the vehicle at a point, for the momentum exchange. */
  massAt?(x: number, z: number, kind: SolidKind): number | undefined;
}

export interface DrivenVehicle {
  id: string;
  group: THREE.Object3D;
  wheels: THREE.Object3D[];
  isSports?: boolean;
  isTaxi?: boolean;
  bus?: { halfLen: number; halfWid: number } | null;
}

/** What the camera and HUD want to know about the car each frame. */
export interface DriveTelemetry {
  speed: number; // m/s, magnitude
  vLong: number; // m/s, signed along the nose
  slip: number; // body slip angle (rad, + = sliding to the left)
  yawRate: number; // rad/s
  aLong: number;
  aLat: number;
  rpm: number; // 0..1
  gear: number; // -1 R, 0 N, 1..n
  throttle: number;
  skid: number; // 0..1
  burnout: number; // 0..1
  topSpeed: number;
  halfLen: number;
  pitch: number;
  roll: number;
  heave: number;
  impact: number; // strongest impact this frame (m/s)
  /** Sliding contact this frame (m/s along the surface, 0 = none) and where (world), for sparks and scrape sound. */
  scrape: number;
  scrapeX: number;
  scrapeZ: number;
  scrapeTx: number;
  scrapeTz: number;
  scrapeKind: number;
}

interface Spring { x: number; v: number }
const spring = (s: Spring, target: number, hz: number, zeta: number, dt: number) => {
  const w = 2 * Math.PI * hz;
  // semi-implicit Euler is stable for these frequencies at dt <= 50 ms
  s.v += (w * w * (target - s.x) - 2 * zeta * w * s.v) * dt;
  s.x += s.v * dt;
};
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export class DriveController {
  readonly skids = new SkidMarks();
  readonly smoke = new TyreSmoke();
  car: CarPhysics | null = null;
  spec: VehicleSpec | null = null;
  private veh: DrivenVehicle | null = null;
  private lift = 0.04;
  private pitch: Spring = { x: 0, v: 0 };
  private roll: Spring = { x: 0, v: 0 };
  private heave: Spring = { x: 0, v: 0 };
  private floorAvg = 0;
  private wheelFloor = [0, 0, 0, 0];
  private written = { x: 0, z: 0, h: 0, speed: 0 };
  private lastSpinF = 0;
  private lastSpinR = 0;
  private axleF = 1.4;
  private axleR = -1.4;
  private track = 0.8;
  private lastImpactAt = 0;
  private bikeLean = 0;
  private smokeAcc = 0;
  readonly tel: DriveTelemetry = {
    speed: 0, vLong: 0, slip: 0, yawRate: 0, aLong: 0, aLat: 0, rpm: 0, gear: 0, throttle: 0, skid: 0,
    burnout: 0, topSpeed: 40, halfLen: 2.3, pitch: 0, roll: 0, heave: 0, impact: 0,
    scrape: 0, scrapeX: 0, scrapeZ: 0, scrapeTx: 0, scrapeTz: 0, scrapeKind: 0,
  };

  constructor(private host: DriveHost) {
    host.scene.add(this.skids.mesh);
    host.scene.add(this.smoke.points);
  }

  /** Start driving a vehicle (or keep driving the same one). */
  attach(v: DrivenVehicle, heading: number) {
    if (this.veh && this.veh.group === v.group && this.car) return;
    this.detach();
    const g = v.group;
    this.veh = v;
    this.spec = classifyVehicle({ id: v.id, isSports: v.isSports, isTaxi: v.isTaxi, bus: v.bus, fleetStyle: g.userData.fleetStyle });
    this.car = new CarPhysics(this.spec, g.position.x, g.position.z, heading);
    g.rotation.order = 'YXZ';
    this.floorAvg = this.host.floorY(g.position.x, g.position.z);
    this.lift = Math.max(0, Math.min(0.3, g.position.y - this.floorAvg));
    this.pitch = { x: 0, v: 0 };
    this.roll = { x: 0, v: 0 };
    this.heave = { x: 0, v: 0 };
    this.lastSpinF = this.lastSpinR = 0;
    // Axle positions from the wheels where the model says which are the fronts.
    const fz = v.wheels.filter((w) => w.userData.front === true).map((w) => w.position.z);
    const rz = v.wheels.filter((w) => w.userData.front === false).map((w) => w.position.z);
    this.axleF = fz.length ? Math.max(...fz) : this.spec.halfLen * 0.62;
    this.axleR = rz.length ? Math.min(...rz) : -this.spec.halfLen * 0.62;
    const xs = v.wheels.filter((w) => w.userData.front !== undefined).map((w) => Math.abs(w.position.x));
    this.track = xs.length ? Math.max(...xs) : this.spec.halfWid - 0.15;
    for (let i = 0; i < 4; i++) this.skids.break(i);
    this.markWritten(g, heading, 0);
    this.tel.topSpeed = this.spec.topSpeed;
    this.tel.halfLen = this.spec.halfLen;
  }

  /** Back on foot: leave the car level on the ground. */
  detach() {
    const v = this.veh;
    if (v) {
      const g = v.group;
      g.rotation.x = 0;
      g.rotation.z = 0;
      g.position.y = this.floorAvg + this.lift;
      for (const w of v.wheels) if (w.userData.front === true) w.rotation.y = 0;
    }
    for (let i = 0; i < 4; i++) this.skids.break(i);
    this.veh = null;
    this.car = null;
    this.tel.speed = this.tel.vLong = this.tel.rpm = this.tel.throttle = this.tel.skid = this.tel.burnout = 0;
    this.tel.gear = 0;
    (window as unknown as { __zbDrive?: DriveTelemetry | null }).__zbDrive = null;
  }

  get active() {
    return this.car !== null;
  }

  private markWritten(g: THREE.Object3D, h: number, speed: number) {
    this.written.x = g.position.x;
    this.written.z = g.position.z;
    this.written.h = h;
    this.written.speed = speed;
  }

  /**
   * One frame of driving. `vs` is the engine's vehicle state (heading + signed speed), kept in sync so the
   * police, chaos and HUD code keep reading it. Outside changes (teleport, a pedestrian stopping the car)
   * are picked up here.
   */
  update(dt: number, keys: Set<string>, vs: { heading: number; speed: number }, frozen = false) {
    const car = this.car, v = this.veh, sp = this.spec;
    if (!car || !v || !sp) return;
    const g = v.group;
    const s = car.s;
    // Someone else moved or turned the car (debug placement, impound, teleport): start from there.
    if (Math.abs(g.position.x - this.written.x) > 0.01 || Math.abs(g.position.z - this.written.z) > 0.01 || Math.abs(vs.heading - this.written.h) > 1e-4) {
      car.reset(g.position.x, g.position.z, vs.heading);
      for (let i = 0; i < 4; i++) this.skids.break(i);
    } else if (vs.speed !== this.written.speed) {
      // Speed changed outside (hit a pedestrian, stopped by one, busted): scale the motion to match.
      const k = Math.abs(this.written.speed) > 0.05 ? clamp(vs.speed / this.written.speed, 0, 1) : 0;
      car.scaleVelocity(k);
    }

    const up = keys.has('KeyW') || keys.has('ArrowUp');
    const down = keys.has('KeyS') || keys.has('ArrowDown');
    const left = keys.has('KeyA') || keys.has('ArrowLeft');
    const right = keys.has('KeyD') || keys.has('ArrowRight');
    const input = frozen
      ? { throttle: 0, brake: 1, steer: 0, handbrake: true }
      : { throttle: up ? 1 : 0, brake: down ? 1 : 0, steer: (left ? 1 : 0) - (right ? 1 : 0), handbrake: keys.has('Space') };
    car.step(dt, input, this.host);

    // ---------- transform
    g.position.x = s.x;
    g.position.z = s.z;
    const signed = (s.vLong >= 0 ? 1 : -1) * car.speed;
    vs.heading = s.h;
    vs.speed = signed;

    // Ground under the four wheels: kerbs tip and lift the body through the suspension springs.
    const c = Math.cos(s.h), sn = Math.sin(s.h);
    const wx = (lx: number, lz: number) => s.x + lx * c + lz * sn;
    const wz = (lx: number, lz: number) => s.z - lx * sn + lz * c;
    const t = this.track, F = this.axleF, R = this.axleR;
    const f = this.wheelFloor;
    const prev = [f[0], f[1], f[2], f[3]];
    f[0] = this.host.floorY(wx(t, F), wz(t, F)); // front left
    f[1] = this.host.floorY(wx(-t, F), wz(-t, F)); // front right
    f[2] = this.host.floorY(wx(t, R), wz(t, R)); // rear left
    f[3] = this.host.floorY(wx(-t, R), wz(-t, R)); // rear right
    const avg = (f[0] + f[1] + f[2] + f[3]) / 4;
    // Kerb strike: a sudden step under a wheel kicks the springs.
    for (let i = 0; i < 4; i++) {
      const step = f[i] - prev[i];
      if (Math.abs(step) > 0.04 && Math.abs(step) < 0.5 && car.speed > 1.5) {
        const kick = clamp(step * Math.min(1, car.speed / 8), -0.2, 0.2);
        this.heave.v += kick * 9;
        this.pitch.v += (i < 2 ? -1 : 1) * kick * 3.5;
        this.roll.v += (i % 2 === 0 ? 1 : -1) * kick * 4;
      }
    }
    this.floorAvg = avg;
    const wb = Math.max(1, F - R);
    const groundPitch = -((f[0] + f[1]) / 2 - (f[2] + f[3]) / 2) / wb;
    const groundRoll = ((f[0] + f[2]) / 2 - (f[1] + f[3]) / 2) / Math.max(0.6, 2 * t);
    const hz = sp.bodyHz;
    spring(this.pitch, clamp(-s.aLong * sp.pitchGain, -0.06, 0.06) + groundPitch, hz * 1.2, 0.5, dt);
    spring(this.roll, clamp(s.aLat * sp.rollGain, -0.085, 0.085) + groundRoll, hz, 0.45, dt);
    spring(this.heave, avg, hz * 2.2, 0.55, dt);
    this.pitch.x = clamp(this.pitch.x, -0.14, 0.14);
    this.roll.x = clamp(this.roll.x, -0.16, 0.16);
    g.position.y = this.heave.x + this.lift - Math.abs(this.roll.x) * 0.15;
    g.rotation.order = 'YXZ';
    if (sp.cls === 'motorbike') {
      // two wheels: lean into the turn (balance angle for the cornering force), no body roll
      this.bikeLean += (clamp(-Math.atan2(s.aLat, 9.81), -0.75, 0.75) - this.bikeLean) * Math.min(1, dt * 6);
      g.rotation.set(this.pitch.x * 0.5, s.h, this.bikeLean);
    } else g.rotation.set(this.pitch.x, s.h, this.roll.x);

    // ---------- wheels: spin (incremental, so GLB wheel nodes keep their own base pose) and steer
    const dF = s.spinF - this.lastSpinF, dR = s.spinR - this.lastSpinR;
    this.lastSpinF = s.spinF;
    this.lastSpinR = s.spinR;
    for (const w of v.wheels) {
      const fr = w.userData.front;
      w.rotation.x -= fr === true ? dF : fr === false ? dR : (dF + dR) / 2;
      if (fr === true) w.rotation.y = s.steer * 1.1;
    }
    this.markWritten(g, s.h, signed);

    // ---------- tyre marks and smoke
    const sideX = c, sideZ = -sn; // unit vector across the car (left)
    const yL = (i: number) => f[i];
    this.skids.add(0, wx(t, R), wz(t, R), yL(2), sideX, sideZ, s.skidR);
    this.skids.add(1, wx(-t, R), wz(-t, R), yL(3), sideX, sideZ, s.skidR);
    this.skids.add(2, wx(t, F), wz(t, F), yL(0), sideX, sideZ, s.skidF);
    this.skids.add(3, wx(-t, F), wz(-t, F), yL(1), sideX, sideZ, s.skidF);
    this.skids.flush();
    const smokeAmt = Math.max(s.burnout, s.wheelspin * 0.9, s.skidR > 0.45 ? s.skidR * 0.8 : 0, s.skidF > 0.6 ? 0.35 : 0);
    if (smokeAmt > 0.25) {
      this.smokeAcc += dt * 70 * smokeAmt;
      while (this.smokeAcc > 1) {
        this.smokeAcc -= 1;
        const side = Math.random() < 0.5 ? t : -t;
        this.smoke.emit(wx(side, R), f[2], wz(side, R), s.vx, s.vz, smokeAmt);
      }
    } else this.smokeAcc = 0;
    this.smoke.update(dt);

    // ---------- impacts
    let strongest = 0;
    let best: Impact | null = null;
    const tel0 = this.tel;
    tel0.scrape = 0;
    for (const imp of s.impacts) {
      if (imp.strength > strongest) { strongest = imp.strength; best = imp; }
      if (imp.kind >= 2) this.host.onVehicleContact?.(imp);
      if (imp.slide > 2 && imp.slide > tel0.scrape) {
        // metal sliding along metal (or a wall): the direction it slides, for the sparks
        tel0.scrape = imp.slide;
        tel0.scrapeX = imp.x;
        tel0.scrapeZ = imp.z;
        const tx = -imp.nz, tz = imp.nx;
        const sg = tx * s.vx + tz * s.vz >= 0 ? 1 : -1;
        tel0.scrapeTx = tx * sg;
        tel0.scrapeTz = tz * sg;
        tel0.scrapeKind = imp.kind;
      }
    }
    const now = performance.now();
    if (best && (best.strength > 1.2 || best.slide > 6) && now - this.lastImpactAt > 140) {
      this.lastImpactAt = now;
      this.host.onImpact(best, car.speed);
    }

    // ---------- telemetry
    const tel = this.tel;
    tel.speed = car.speed;
    tel.vLong = s.vLong;
    tel.slip = car.speed > 2 ? Math.atan2(s.vLat, Math.abs(s.vLong)) : 0;
    tel.yawRate = s.w;
    tel.aLong = s.aLong;
    tel.aLat = s.aLat;
    tel.rpm = s.rpm;
    tel.gear = s.gear;
    tel.throttle = s.throttleOut;
    tel.skid = Math.max(s.skidR, s.skidF * 0.8);
    tel.burnout = s.burnout;
    tel.pitch = this.pitch.x;
    tel.roll = this.roll.x;
    tel.heave = this.heave.v;
    tel.impact = strongest;
    (window as unknown as { __zbDrive?: DriveTelemetry | null }).__zbDrive = tel;
  }

  /** Smoke keeps drifting away after you get out. */
  idle(dt: number) {
    this.smoke.update(dt);
  }
}
