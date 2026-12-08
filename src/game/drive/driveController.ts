// Glue between the engine and the car model: reads the driver (keyboard, gamepad, touch), steps
// CarPhysics on a fixed 120 Hz clock and draws the car interpolated between steps: yaw, the body riding
// on its four springs (squat, dive, roll, kerb strikes), wheels spinning at their own speed, steering and
// moving on their suspension, brake and reverse lamps, skid marks, tyre smoke, kerb dust, rain spray and
// exhaust, impacts, and the telemetry the camera, sound and HUD read.
import * as THREE from 'three';
import { CarPhysics, type Impact, type SolidKind } from './carPhysics';
import { classifyVehicle, type VehicleSpec } from './vehicleSpecs';
import { SkidMarks, TyreSmoke } from './driveFx';
import { DriveInputReader } from './driveInput';
import { DriveLights } from './driveLights';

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

/** What the camera, sound and HUD want to know about the car each frame. */
export interface DriveTelemetry {
  speed: number; // m/s, magnitude
  vLong: number; // m/s, signed along the nose
  slip: number; // slide angle at the rear axle (rad, + = tail out to the right)
  yawRate: number; // rad/s
  aLong: number;
  aLat: number;
  rpm: number; // 0..1 of the redline
  gear: number; // -1 R, 0 N, 1..n
  throttle: number;
  /** Brake pedal 0..1 as the car sees it (not the reverse request). */
  brake: number;
  /** Engine load 0..1 (how hard it is pulling), for the sound. */
  load: number;
  skid: number; // 0..1
  burnout: number; // 0..1
  /** Driven wheels spinning up (0..1), ABS working (0/1), gear change this frame (+1 up, -1 down). */
  wheelspin: number;
  abs: number;
  shifted: number;
  topSpeed: number;
  halfLen: number;
  pitch: number;
  roll: number;
  heave: number;
  /** Road grip 0..1 (1 = dry) and whether the road is wet. */
  grip: number;
  wet: boolean;
  /** Vehicle class and engine redline (rpm), so the sound can pick a voice. */
  cls: string;
  redline: number;
  /** A kerb or bump just struck (m of step, decays), for the camera and sound. */
  bump: number;
  impact: number; // strongest impact this frame (m/s)
  /** Sliding contact this frame (m/s along the surface, 0 = none) and where (world), for sparks and scrape sound. */
  scrape: number;
  scrapeX: number;
  scrapeZ: number;
  scrapeTx: number;
  scrapeTz: number;
  scrapeKind: number;
  /** Input device in use. */
  device: string;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** Physics step (s). */
export const DRIVE_STEP = 1 / 120;
const MAX_STEPS = 8;
/** The body's pitch and roll are drawn a little larger than the springs give, so squat, dive and lean read from the chase camera. */
const PITCH_SHOW = 2.0;
const ROLL_SHOW = 1.7;
/** Wheel travel is drawn to match, so the tyres stay in their arches as the body moves. */
const TRAVEL_SHOW = 1.5;

interface WheelVis {
  obj: THREE.Object3D;
  /** Index into the model's four wheels (0 FL, 1 FR, 2 RL, 3 RR). */
  i: number;
  baseY: number;
  front: boolean;
  /** The model tags its wheels (our own car bodies): they steer and ride the suspension. Imported models only spin. */
  rig: boolean;
  lastRot: number;
}

export class DriveController {
  readonly skids = new SkidMarks();
  readonly smoke = new TyreSmoke();
  readonly input = new DriveInputReader();
  readonly lights = new DriveLights();
  car: CarPhysics | null = null;
  spec: VehicleSpec | null = null;
  /** How wet the road is, 0..1 (live weather or the ?wet test switch): less grip, spray off the tyres. */
  wetness = 0;
  private get wet() {
    return this.wetness > 0.12;
  }
  private veh: DrivenVehicle | null = null;
  private lift = 0.04;
  private written = { x: 0, z: 0, h: 0, speed: 0 };
  private axleF = 1.4;
  private axleR = -1.4;
  private track = 0.8;
  private lastImpactAt = 0;
  private bikeLean = 0;
  private acc = 0;
  private wheelVis: WheelVis[] = [];
  /** Pose at the previous physics step, for interpolation: x, z, h, body y / pitch / roll, four suspension compressions. */
  private prev = new Float64Array(10);
  private emitAcc = [0, 0, 0, 0];
  private sprayAcc = 0;
  private exhaustAcc = 0;
  private wheelGround = [0, 0, 0, 0];
  private impacts: Impact[] = [];
  private physHost: { solidAt: DriveHost['solidAt']; massAt?: DriveHost['massAt']; floorY: DriveHost['floorY'] };
  readonly tel: DriveTelemetry = {
    speed: 0, vLong: 0, slip: 0, yawRate: 0, aLong: 0, aLat: 0, rpm: 0, gear: 0, throttle: 0, brake: 0, load: 0, skid: 0,
    burnout: 0, wheelspin: 0, abs: 0, shifted: 0, topSpeed: 40, halfLen: 2.3, pitch: 0, roll: 0, heave: 0, grip: 1, wet: false,
    cls: 'sedan', redline: 6500, bump: 0, impact: 0,
    scrape: 0, scrapeX: 0, scrapeZ: 0, scrapeTx: 0, scrapeTz: 0, scrapeKind: 0, device: 'keyboard',
  };

  constructor(private host: DriveHost) {
    host.scene.add(this.skids.mesh);
    host.scene.add(this.smoke.points);
    this.physHost = { solidAt: host.solidAt, massAt: host.massAt, floorY: host.floorY };
  }

  /** Start driving a vehicle (or keep driving the same one). */
  attach(v: DrivenVehicle, heading: number) {
    if (this.veh && this.veh.group === v.group && this.car) return;
    this.detach();
    const g = v.group;
    this.veh = v;
    const style = g.userData.fleetStyle as string | undefined;
    const double = Boolean(v.bus && ((g.userData.learn as { double?: boolean } | undefined)?.double || v.bus.halfLen > 6.05));
    this.spec = classifyVehicle({ id: v.id, isSports: v.isSports, isTaxi: v.isTaxi, bus: v.bus, busDouble: double, fleetStyle: style });
    const sp = this.spec;
    // Axle positions from the wheels where the model says which are the fronts.
    const fz = v.wheels.filter((w) => w.userData.front === true).map((w) => w.position.z);
    const rz = v.wheels.filter((w) => w.userData.front === false).map((w) => w.position.z);
    this.axleF = fz.length ? Math.max(...fz) : sp.halfLen * 0.62;
    this.axleR = rz.length ? Math.min(...rz) : -sp.halfLen * 0.62;
    if (this.axleF - this.axleR < 0.8) {
      this.axleF = sp.halfLen * 0.62;
      this.axleR = -sp.halfLen * 0.62;
    }
    const xs = v.wheels.filter((w) => w.userData.front !== undefined).map((w) => Math.abs(w.position.x));
    const tr = xs.length ? Math.max(...xs) : 0;
    // a two-wheeler's wheels are on the centre line: keep the handling track from its spec
    this.track = tr > 0.35 ? tr : sp.cls === 'motorbike' ? sp.halfTrack : sp.halfWid - 0.15;
    this.car = new CarPhysics(sp, g.position.x, g.position.z, heading, { axleF: this.axleF, axleR: this.axleR, halfTrack: this.track });
    g.rotation.order = 'YXZ';
    const floor = this.host.floorY(g.position.x, g.position.z);
    this.lift = Math.max(0, Math.min(0.3, g.position.y - floor));
    // Which of the four model wheels each drawn wheel follows (a bus's extra axle follows the rear pair).
    this.wheelVis.length = 0;
    const mid = (this.axleF + this.axleR) / 2;
    for (const w of v.wheels) {
      const fr = w.userData.front === true ? true : w.userData.front === false ? false : w.position.z > mid;
      const left = w.position.x >= 0;
      // steer about the upright, then spin about the (steered) axle: without this a turned wheel wobbles as it rolls
      if (w.userData.front !== undefined) w.rotation.order = 'YXZ';
      this.wheelVis.push({ obj: w, i: (fr ? 0 : 2) + (left ? 0 : 1), baseY: w.position.y, front: fr, rig: w.userData.front !== undefined, lastRot: 0 });
    }
    for (let i = 0; i < 4; i++) this.skids.break(i);
    this.acc = 0;
    this.input.reset();
    this.car.place(this.physHost);
    this.snapPrev();
    this.markWritten(g, heading, 0);
    this.tel.topSpeed = sp.topSpeed;
    this.tel.halfLen = sp.halfLen;
    this.tel.cls = sp.cls;
    this.tel.redline = sp.redline;
    this.lights.attach(g, v.bus ? 'bus' : sp.cls === 'lorry' ? 'lorry' : sp.cls === 'motorbike' ? 'bike' : 'car', sp.halfWid, sp.halfLen);
  }

  /** Back on foot: leave the car level on the ground. */
  detach() {
    const v = this.veh;
    if (v) {
      const g = v.group;
      g.rotation.x = 0;
      g.rotation.z = 0;
      g.position.y = this.host.floorY(g.position.x, g.position.z) + this.lift;
      for (const wv of this.wheelVis) {
        if (wv.front && wv.rig) wv.obj.rotation.y = 0;
        if (wv.rig) wv.obj.position.y = wv.baseY;
      }
    }
    this.lights.detach();
    this.wheelVis.length = 0;
    for (let i = 0; i < 4; i++) this.skids.break(i);
    this.veh = null;
    this.car = null;
    const t = this.tel;
    t.speed = t.vLong = t.rpm = t.throttle = t.skid = t.burnout = t.brake = t.load = t.wheelspin = t.bump = 0;
    t.gear = 0;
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

  private snapPrev() {
    const car = this.car;
    if (!car) return;
    const p = this.prev, s = car.s, d = car.dyn;
    p[0] = s.x; p[1] = s.z; p[2] = s.h; p[3] = d.y; p[4] = d.pitch; p[5] = d.roll;
    for (let i = 0; i < 4; i++) p[6 + i] = d.wheels[i].comp;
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
    const s = car.s, d = car.dyn;
    // Someone else moved or turned the car (debug placement, impound, teleport): start from there.
    if (Math.abs(g.position.x - this.written.x) > 0.01 || Math.abs(g.position.z - this.written.z) > 0.01 || Math.abs(vs.heading - this.written.h) > 1e-4) {
      car.reset(g.position.x, g.position.z, vs.heading);
      for (let i = 0; i < 4; i++) this.skids.break(i);
      this.acc = 0;
      car.place(this.physHost);
      this.snapPrev();
    } else if (vs.speed !== this.written.speed) {
      // Speed changed outside (hit a pedestrian, stopped by one, busted): scale the motion to match.
      const k = Math.abs(this.written.speed) > 0.05 ? clamp(vs.speed / this.written.speed, 0, 1) : 0;
      car.scaleVelocity(k);
    }

    const input = this.input.update(dt, keys, car.speed, s.vLong, frozen);
    car.surface = 1 - 0.24 * clamp(this.wetness, 0, 1);

    // ---------- fixed-step physics, impacts gathered over the steps of this frame
    const impacts = this.impacts;
    impacts.length = 0;
    let skF = 0, skR = 0, shifted = 0, absOn = 0;
    this.acc = Math.min(this.acc + dt, DRIVE_STEP * MAX_STEPS);
    let stepped = false;
    // the ground under the wheels is read once a frame (the tyres ease onto it), not on every physics step
    car.autoGround = false;
    if (this.acc >= DRIVE_STEP) car.ground(this.physHost);
    // an overlap the car starts the frame in is looked for once a frame, and eased out of at the frame's pace
    car.freeScale = Math.max(1, Math.floor(this.acc / DRIVE_STEP));
    while (this.acc >= DRIVE_STEP) {
      this.acc -= DRIVE_STEP;
      this.snapPrev();
      const h0 = s.h;
      car.step(DRIVE_STEP, input, this.physHost, !stepped);
      // heading re-wrapped inside the step: keep the previous pose on the same turn
      if (Math.abs(s.h - h0) > Math.PI) this.prev[2] += Math.round((s.h - h0) / (2 * Math.PI)) * 2 * Math.PI;
      stepped = true;
      skF = Math.max(skF, s.skidF);
      skR = Math.max(skR, s.skidR);
      if (d.shifted) shifted = d.shifted;
      if (d.absActive) absOn = 1;
      for (const imp of s.impacts) {
        impacts.push({ ...imp });
        // the body is thrown against its springs by the blow
        const dv = Math.min(12, imp.j / sp.mass);
        const fx = Math.sin(s.h), fz = Math.cos(s.h);
        const nLong = imp.nx * fx + imp.nz * fz, nLat = imp.nx * fz - imp.nz * fx;
        d.kick(clamp(-nLong * dv * 0.07, -0.7, 0.7), clamp(nLat * dv * 0.06, -0.6, 0.6), 0);
      }
    }
    const a = clamp(this.acc / DRIVE_STEP, 0, 1);
    const p = this.prev;
    const ix = p[0] + (s.x - p[0]) * a, iz = p[1] + (s.z - p[1]) * a, ih = p[2] + (s.h - p[2]) * a;
    const iy = p[3] + (d.y - p[3]) * a, ipitch = p[4] + (d.pitch - p[4]) * a, iroll = p[5] + (d.roll - p[5]) * a;

    // ---------- transform
    g.position.x = ix;
    g.position.z = iz;
    const signed = (s.vLong >= 0 ? 1 : -1) * car.speed;
    vs.heading = ih;
    vs.speed = signed;
    g.position.y = iy + this.lift;
    g.rotation.order = 'YXZ';
    if (sp.cls === 'motorbike') {
      // two wheels: lean into the turn (balance angle for the cornering force), no body roll
      this.bikeLean += (clamp(-Math.atan2(s.aLat, 9.81), -0.75, 0.75) - this.bikeLean) * Math.min(1, dt * 6);
      g.rotation.set(ipitch * 0.6, ih, this.bikeLean);
    } else g.rotation.set(ipitch * PITCH_SHOW, ih, iroll * ROLL_SHOW);

    // ---------- wheels: each spins at its own speed, the fronts steer, all ride their suspension
    const W = d.wheels;
    for (const wv of this.wheelVis) {
      const wh = W[wv.i];
      const dr = wh.rot - wv.lastRot;
      wv.lastRot = wh.rot;
      // incremental, so GLB wheel nodes keep their own base pose
      if (Math.abs(dr) < 50) wv.obj.rotation.x -= dr;
      if (wv.front && wv.rig) wv.obj.rotation.y = wh.steer;
      if (wv.rig && sp.cls !== 'motorbike') {
        const comp = p[6 + wv.i] + (wh.comp - p[6 + wv.i]) * a;
        wv.obj.position.y = wv.baseY + clamp(comp * TRAVEL_SHOW, -0.17, sp.travel + 0.05);
      }
    }
    this.markWritten(g, ih, signed);

    // ---------- lamps
    const braking = frozen ? 1 : input.brake > 0.02 && s.gear !== -1 && s.vLong > -0.5 ? input.brake : input.throttle > 0 && s.vLong < -0.6 ? input.throttle : 0;
    this.lights.update(dt, braking, s.gear === -1);

    // ---------- tyre marks, smoke, dust, spray, exhaust
    const c = Math.cos(ih), sn = Math.sin(ih);
    const wx = (lx: number, lz: number) => ix + lx * c + lz * sn;
    const wz = (lx: number, lz: number) => iz - lx * sn + lz * c;
    const t = this.track, F = this.axleF, R = this.axleR;
    const sideX = c, sideZ = -sn; // unit vector across the car (left)
    const tel = this.tel;
    let bump = tel.bump * Math.exp(-dt * 6);
    for (let i = 0; i < 4; i++) {
      const wh = W[i];
      const lx = i % 2 === 0 ? t : -t, lz = i < 2 ? F : R;
      const px = wx(lx, lz), pz = wz(lx, lz);
      const gy = wh.ground;
      // rubber: a wet road shows far less of it
      const mark = wh.load > 200 ? wh.skid * (this.wet ? 0.45 : 1) : 0;
      this.skids.add(i, px, gy, pz, sideX, sideZ, mark, sp.cls === 'bus' || sp.cls === 'busDouble' || sp.cls === 'lorry' ? 0.32 : sp.cls === 'motorbike' ? 0.14 : 0.24);
      // smoke where a tyre is really sliding (wet: steam-thin)
      // (rubber only smokes when it is dragged fast: a slow scrub at full lock squeals and marks, no more)
      const smokeAmt = wh.skid * clamp((wh.slideV - 2.6) / 3.2, 0, 1) * (this.wet ? 0.35 : 1) * (wh.load > 200 ? 1 : 0);
      if (smokeAmt > 0.2 && stepped) {
        this.emitAcc[i] += dt * 60 * (0.35 + 0.65 * smokeAmt);
        while (this.emitAcc[i] > 1) {
          this.emitAcc[i] -= 1;
          this.smoke.emit(px, gy, pz, s.vx * 0.1, s.vz * 0.1, smokeAmt, 'smoke');
        }
      } else this.emitAcc[i] = 0;
      // kerb strike: a step under a rolling wheel throws dust and thumps the camera
      const stepUp = wh.groundRaw - this.wheelGround[i];
      this.wheelGround[i] = wh.groundRaw;
      if (Math.abs(stepUp) > 0.05 && Math.abs(stepUp) < 0.6 && car.speed > 2) {
        bump = Math.max(bump, Math.min(1, (Math.abs(stepUp) / 0.15) * Math.min(1, car.speed / 9)));
        const n = Math.min(5, 1 + Math.floor(car.speed / 4));
        for (let k = 0; k < n; k++) this.smoke.emit(px, Math.max(gy, wh.groundRaw), pz, s.vx * 0.3, s.vz * 0.3, 0.4, 'dust');
      }
    }
    this.skids.flush();
    tel.bump = bump;
    // rain spray off the rear tyres
    if (this.wet && car.speed > 6) {
      this.sprayAcc += dt * Math.min(70, car.speed * 2.6) * clamp(this.wetness * 1.5, 0.3, 1);
      while (this.sprayAcc > 1) {
        this.sprayAcc -= 1;
        const side = Math.random() < 0.5 ? t : -t;
        const ax = Math.random() < 0.7 ? R : F;
        this.smoke.emit(wx(side, ax - 0.25), W[2].ground, wz(side, ax - 0.25), s.vx * 0.55, s.vz * 0.55, 0.3, 'spray');
      }
    } else this.sprayAcc = 0;
    // exhaust: a few puffs pulling away and on a hard pull (darker from a diesel)
    const diesel = sp.cls === 'bus' || sp.cls === 'busDouble' || sp.cls === 'lorry';
    const exAmt = s.throttleOut * (diesel ? 1 : 0.6) * (car.speed < 9 ? 1 : 0.25) + (shifted ? 0.5 : 0);
    if (exAmt > 0.3 && sp.cls !== 'motorbike') {
      this.exhaustAcc += dt * 14 * exAmt;
      while (this.exhaustAcc > 1) {
        this.exhaustAcc -= 1;
        const ex = diesel ? -sp.halfWid * 0.7 : sp.halfWid * 0.55;
        this.smoke.emit(wx(ex, -sp.halfLen - 0.1), iy + 0.22, wz(ex, -sp.halfLen - 0.1), s.vx * 0.5 - sn * 0.8, s.vz * 0.5 - c * 0.8, exAmt, diesel ? 'diesel' : 'exhaust');
      }
    } else this.exhaustAcc = 0;
    this.smoke.update(dt);

    // ---------- impacts
    let strongest = 0;
    let best: Impact | null = null;
    tel.scrape = 0;
    for (const imp of impacts) {
      if (imp.strength > strongest) { strongest = imp.strength; best = imp; }
      if (imp.kind >= 2) this.host.onVehicleContact?.(imp);
      if (imp.slide > 2 && imp.slide > tel.scrape) {
        // metal sliding along metal (or a wall): the direction it slides, for the sparks
        tel.scrape = imp.slide;
        tel.scrapeX = imp.x;
        tel.scrapeZ = imp.z;
        const tx = -imp.nz, tz = imp.nx;
        const sg = tx * s.vx + tz * s.vz >= 0 ? 1 : -1;
        tel.scrapeTx = tx * sg;
        tel.scrapeTz = tz * sg;
        tel.scrapeKind = imp.kind;
      }
    }
    const now = performance.now();
    if (best && (best.strength > 1.2 || best.slide > 6) && now - this.lastImpactAt > 140) {
      this.lastImpactAt = now;
      this.host.onImpact(best, car.speed);
    }

    // ---------- telemetry
    tel.speed = car.speed;
    tel.vLong = s.vLong;
    tel.slip = car.speed > 2 ? Math.atan2(s.vLat + s.w * W[2].z, Math.abs(s.vLong)) : 0;
    tel.yawRate = s.w;
    tel.aLong = s.aLong;
    tel.aLat = s.aLat;
    tel.rpm = s.rpm;
    tel.gear = s.gear;
    tel.throttle = s.throttleOut;
    tel.brake = braking;
    tel.load = clamp(d.engineT / Math.max(1, sp.torque), 0, 1);
    tel.skid = Math.max(skR, skF, W[0].skid, W[1].skid, W[2].skid, W[3].skid);
    tel.burnout = s.burnout;
    tel.wheelspin = s.wheelspin;
    tel.abs = absOn;
    tel.shifted = shifted;
    tel.pitch = ipitch;
    tel.roll = iroll;
    tel.heave = d.yV;
    tel.grip = car.surface;
    tel.wet = this.wet;
    tel.impact = strongest;
    tel.device = this.input.device;
    (window as unknown as { __zbDrive?: DriveTelemetry | null }).__zbDrive = tel;
  }

  /** Smoke keeps drifting away after you get out. */
  idle(dt: number) {
    this.smoke.update(dt);
  }
}
