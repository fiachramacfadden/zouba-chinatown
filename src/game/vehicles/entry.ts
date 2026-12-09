// Getting into and out of vehicles, GTA-style. On F the player walks (or jogs round the car) to the
// driver's door, takes the handle and swings the real door open (vehicles/doorRig.ts), pulls the driver
// out if there is one (they leave on a ragdoll: vehicles/jackedDriver.ts), climbs in, sits, and pulls
// the door shut behind them. The player then stays visible at the wheel. Getting out is the reverse.
// Scooters are mounted from the stand side; buses and coaches are boarded by the front door and the
// player walks up to the cab. Every timing is short (about 2 s in, 3 s with a jack, 1.5 s out).
import * as THREE from 'three';
import { splitDoor, doorEase, type DoorRig, type DoorSpec } from './doorRig';
import { applySeatPose, poseAtWheel, reachFor, seatBones, type SeatStyle } from './seatPose';
import { ensureStandPose } from './jackedDriver';
import { doorGlazing, type ModelStyle } from '../carModels';
import { LORRY_CAB_Z } from '../lorry';
import { PARKED_LEAN } from '../motorcycle';

export type EntryKind = 'car' | 'bike' | 'bus';

/** The engine's vehicle spot, as far as getting in is concerned. */
export interface EnterableInst {
  spot: { id: string; name: string };
  vehicleState?: { group: THREE.Group; heading: number; speed: number; wheels: THREE.Object3D[] };
  bus?: { halfLen: number; halfWid: number };
}

/** A seated driver model (GameEngine CarDriver). */
export interface SeatedDriver {
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  clips: { idle: THREE.AnimationClip; walk: THREE.AnimationClip; talk: THREE.AnimationClip };
}

export interface EntryHost {
  scene: THREE.Scene;
  playerPos: THREE.Vector3;
  playerRoot: THREE.Object3D;
  playerModel(): THREE.Object3D | null;
  getYaw(): number;
  setYaw(y: number): void;
  setLoco(s: 'idle' | 'walk' | 'run'): void;
  mixerUpdate(dt: number): void;
  floorY(x: number, z: number): number;
  /** Buildings and street furniture (not vehicles). */
  blocked(x: number, z: number, pad: number): boolean;
  shake(amp: number, ms: number): void;
  audio(): AudioContext | null;
  /** The car's near-LOD meshes (to cut the door from, and to add the door to). */
  lodNear(group: THREE.Object3D): THREE.Object3D[] | null;
  doorSpan(group: THREE.Object3D): { hingeZ: number; len: number };
  defaultSeat: THREE.Vector3;
  /** The driver has been pulled clear: hand them to the ragdoll / reactions. */
  onYank(d: SeatedDriver, name: string, vel: THREE.Vector3, bus: boolean): void;
  /** The player has sat down (in) or stepped clear (out). */
  onDone(dir: 'in' | 'out', inst: EnterableInst): void;
  yell(text: string, english: string): void;
}

export interface EntrySeq {
  dir: 'in' | 'out';
  inst: EnterableInst;
  kind: EntryKind;
  t0: number;
  door: DoorRig | null;
  busDoors: { set(i: number, k: number): void } | null;
  driver: SeatedDriver | null;
  driverName: string;
  yanked: boolean;
  /** Walk route (bus-local points, converted each frame): start, corners, door point. */
  route: THREE.Vector3[];
  /** Local points: outside the door, the seat, inside the door (buses). */
  doorL: THREE.Vector3;
  seatL: THREE.Vector3;
  insideL: THREE.Vector3 | null;
  tw: number;
  tOpen: number;
  tClimb: number;
  tClose: number;
  tEnd: number;
  /** Pull-out: driver start (world), seat-pose weight at release. */
  pullFrom: THREE.Vector3 | null;
  fromYaw: number;
  closed: boolean;
  /** Where this sequence last put the player (a teleport in between cuts it short). */
  wrote: THREE.Vector3 | null;
}

const smooth = (x: number) => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function entryKind(inst: EnterableInst): EntryKind {
  const g = inst.vehicleState!.group;
  if (g.userData.fleetStyle === 'motorcycle') return 'bike';
  if (inst.bus) return 'bus';
  return 'car';
}

export class EntryDirector {
  seq: EntrySeq | null = null;
  /** Seated in a vehicle (after the sequence): the seat in the vehicle's frame and the pose style. */
  seated: { inst: EnterableInst; seatL: THREE.Vector3; style: SeatStyle } | null = null;
  private _v = new THREE.Vector3();
  private _v2 = new THREE.Vector3();
  private _q = new THREE.Quaternion();

  constructor(private host: EntryHost) {}

  // ------------------------------------------------------------ doors

  /** The driver's door of a car, cut from its own body (cached on the group). */
  doorFor(g: THREE.Object3D): DoorRig | null {
    if (g.userData.zbDoorRig !== undefined) return g.userData.zbDoorRig as DoorRig | null;
    const spec = this.doorSpec(g);
    let rig: DoorRig | null = null;
    try {
      rig = spec ? splitDoor(g, spec, this.host.lodNear(g)) : null;
    } catch (err) {
      console.warn('door split failed', err);
      rig = null;
    }
    if (rig) {
      const near = this.host.lodNear(g);
      if (near) near.push(...rig.meshes);
    }
    g.userData.zbDoorRig = rig;
    return rig;
  }

  /** A front door on either side (crash damage hangs it): -1 the driver's (shared with entry), +1 the left. */
  sideDoorFor(g: THREE.Object3D, side: -1 | 1): DoorRig | null {
    if (side === -1) return this.doorFor(g);
    if (g.userData.zbDoorRigL !== undefined) return g.userData.zbDoorRigL as DoorRig | null;
    const spec = this.doorSpec(g);
    let rig: DoorRig | null = null;
    try {
      rig = spec ? splitDoor(g, { ...spec, side: 1 }, this.host.lodNear(g)) : null;
    } catch (err) {
      console.warn('door split failed', err);
      rig = null;
    }
    if (rig) this.host.lodNear(g)?.push(...rig.meshes);
    g.userData.zbDoorRigL = rig;
    return rig;
  }

  private doorSpec(g: THREE.Object3D): DoorSpec | null {
    const info = g.userData.zbDoorInfo as { halfW: number; y0: number; y1: number; roof: number } | undefined;
    const span = this.host.doorSpan(g);
    const fleet = g.userData.fleetStyle as string | undefined;
    if (info) {
      const style: ModelStyle | null = fleet === 'lorry' ? 'cab' : fleet && fleet !== 'motorcycle' ? (fleet as ModelStyle) : g.userData.vehicleKind && g.userData.vehicleKind !== 'lorry' ? (g.userData.vehicleKind as ModelStyle) : null;
      const top = info.roof;
      let aPillar: DoorSpec['aPillar'];
      if (style) {
        try {
          const G = doorGlazing(style);
          const off = style === 'cab' ? LORRY_CAB_Z : 0;
          aPillar = { zBelt: Math.min(span.hingeZ, G.dloFront + off + 0.02), yBelt: info.y1, zTop: Math.min(span.hingeZ - 0.05, Math.max(G.screenTop + off + 0.08, G.bPillar + off + 0.5)) };
        } catch {
          aPillar = undefined;
        }
      }
      aPillar ??= { zBelt: span.hingeZ - 0.02, yBelt: info.y1, zTop: span.hingeZ - (top - info.y1) * 1.15 };
      return { side: -1, hingeZ: span.hingeZ, rearZ: span.hingeZ - span.len, y0: Math.max(0.22, info.y0), y1: top, halfW: info.halfW, aPillar };
    }
    // Measured model (car.glb): the shell's extent, sill to roof rail.
    g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
    const box = new THREE.Box3();
    const tmp = new THREE.Box3();
    g.traverse((o: any) => {
      if (!o.isMesh || !/^body$/i.test(o.name || '')) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      tmp.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      box.union(tmp);
    });
    if (box.isEmpty()) return null;
    const hw = Math.min(1.05, Math.max(-box.min.x, box.max.x));
    const roof = box.max.y - 0.1;
    return { side: -1, hingeZ: span.hingeZ, rearZ: span.hingeZ - span.len, y0: 0.3, y1: roof, halfW: hw, aPillar: { zBelt: span.hingeZ - 0.05, yBelt: 0.86, zTop: span.hingeZ - 0.62 } };
  }

  // ------------------------------------------------------------ start

  /** Begin getting in. `driver` is still seated (a child of the car) if this is a jacking. */
  startIn(inst: EnterableInst, driver: SeatedDriver | null, driverName: string) {
    const vs = inst.vehicleState!;
    const g = vs.group;
    const kind = entryKind(inst);
    g.updateMatrixWorld(true);
    const from = this.host.playerPos.clone();
    const local = g.worldToLocal(from.clone());
    let door: DoorRig | null = null;
    let busDoors: EntrySeq['busDoors'] = null;
    let doorL: THREE.Vector3, seatL: THREE.Vector3, insideL: THREE.Vector3 | null = null;
    const route: THREE.Vector3[] = [local.clone().setY(0)];
    const info = g.userData.zbDoorInfo as { seat?: THREE.Vector3; halfW?: number } | undefined;
    const hl = inst.bus?.halfLen ?? (g.userData.halfLen as number | undefined) ?? 2.35;
    if (kind === 'car') {
      door = this.doorFor(g);
      const span = this.host.doorSpan(g);
      const hw = door ? Math.abs(door.pivot.position.x) : info?.halfW ?? 0.95;
      doorL = new THREE.Vector3(-hw - 0.5, 0, span.hingeZ - span.len - 0.32);
      seatL = (info?.seat ?? this.host.defaultSeat).clone();
      // round the nearer end of the car when starting on the far side or in front / behind
      if (local.x > -hw) {
        const zc = local.z >= 0 ? hl + 0.8 : -hl - 0.8;
        const wx = hw + 0.75;
        if (local.x > -wx * 0.5) route.push(new THREE.Vector3(Math.max(local.x, wx), 0, zc));
        route.push(new THREE.Vector3(-wx, 0, zc));
      }
    } else if (kind === 'bike') {
      // mount from the stand (left) side
      doorL = new THREE.Vector3(0.72, 0, -0.05);
      seatL = new THREE.Vector3(0, -0.12, -0.18);
      if (local.x < 0.3) {
        const zc = local.z >= 0 ? hl + 0.6 : -hl - 0.6;
        route.push(new THREE.Vector3(Math.min(local.x, -0.8), 0, zc), new THREE.Vector3(0.8, 0, zc));
      }
    } else {
      const hw = inst.bus!.halfWid;
      busDoors = (g.userData.zbBus?.doors as EntrySeq['busDoors']) ?? null;
      const zDoor = hl - 1.35;
      doorL = new THREE.Vector3(hw + 0.7, 0, zDoor);
      insideL = new THREE.Vector3(hw - 0.6, 0.6, zDoor);
      seatL = new THREE.Vector3(-hw + 0.75, 0.19, hl - 1.28);
      if (local.x < hw) {
        const zc = local.z >= 0 ? hl + 1.0 : -hl - 1.0;
        if (local.x < hw * 0.5) route.push(new THREE.Vector3(Math.min(local.x, -hw - 0.9), 0, zc));
        route.push(new THREE.Vector3(hw + 0.9, 0, zc));
      }
    }
    route.push(doorL.clone());
    let dist = 0;
    for (let i = 1; i < route.length; i++) dist += route[i].distanceTo(route[i - 1]);
    if (dist > 11) {
      // too far to walk convincingly (teleports, dev hooks): start a step from the door
      route.length = 0;
      route.push(doorL.clone().add(new THREE.Vector3(kind === 'bike' ? 0.6 : kind === 'bus' ? 0.8 : -0.6, 0, -0.9)), doorL.clone());
      dist = 1.1;
    }
    const corners = route.length > 2;
    const tw = Math.max(0.3, Math.min(corners ? 2.4 : 1.4, dist / (corners ? 4.6 : 2.6)));
    let tOpen: number, tClimb: number, tClose: number, tEnd: number;
    if (kind === 'car') {
      tOpen = tw + 0.08;
      tClimb = tw + (driver ? 1.65 : 0.62);
      tClose = tClimb + 0.62;
      tEnd = tClose + 0.48;
    } else if (kind === 'bike') {
      tOpen = tw;
      tClimb = tw + 0.05;
      tClose = tEnd = tClimb + 0.7;
    } else {
      tOpen = tw - 0.4;
      tClimb = tw + 0.45 + (driver ? 1.75 : 0.6); // step in, up to the cab (pull the captain out)
      tClose = tClimb + 0.9;
      tEnd = tClose + 0.6;
    }
    if (driver) ensureStandPose(this.detachToWorld(driver.model), driver.mixer);
    if (driver) {
      // ensureStandPose may have moved it to the scene: back into the seat until the pull
      g.attach(driver.model);
    }
    this.seated = null;
    this.seq = {
      dir: 'in', inst, kind, t0: performance.now(), door, busDoors, driver, driverName, yanked: false,
      route, doorL, seatL, insideL, tw, tOpen, tClimb, tClose, tEnd, pullFrom: null, fromYaw: this.host.getYaw(), closed: false, wrote: this.host.playerPos.clone(),
    };
    this.host.playerRoot.visible = true;
    vs.speed = 0;
    if (kind === 'car') this.playClick(0.6);
  }

  /** Begin getting out (the vehicle has stopped). */
  startOut(inst: EnterableInst) {
    const vs = inst.vehicleState!;
    const g = vs.group;
    const kind = entryKind(inst);
    const info = g.userData.zbDoorInfo as { seat?: THREE.Vector3; halfW?: number } | undefined;
    const hl = inst.bus?.halfLen ?? (g.userData.halfLen as number | undefined) ?? 2.35;
    let door: DoorRig | null = null, busDoors: EntrySeq['busDoors'] = null;
    let doorL: THREE.Vector3, seatL: THREE.Vector3, insideL: THREE.Vector3 | null = null;
    if (kind === 'car') {
      door = this.doorFor(g);
      const span = this.host.doorSpan(g);
      const hw = door ? Math.abs(door.pivot.position.x) : info?.halfW ?? 0.95;
      doorL = new THREE.Vector3(-hw - 0.55, 0, span.hingeZ - span.len * 0.55);
      seatL = (info?.seat ?? this.host.defaultSeat).clone();
    } else if (kind === 'bike') {
      doorL = new THREE.Vector3(0.75, 0, -0.1);
      seatL = new THREE.Vector3(0, -0.12, -0.18);
    } else {
      const hw = inst.bus!.halfWid;
      busDoors = (g.userData.zbBus?.doors as EntrySeq['busDoors']) ?? null;
      doorL = new THREE.Vector3(hw + 0.9, 0, hl - 1.35);
      insideL = new THREE.Vector3(hw - 0.6, 0.6, hl - 1.35);
      seatL = new THREE.Vector3(-hw + 0.75, 0.19, hl - 1.28);
    }
    // Something in the way of the door (a wall, a bollard): step out on the other side instead.
    const w = g.localToWorld(doorL.clone());
    if (this.host.blocked(w.x, w.z, 0.3)) doorL.x = -doorL.x;
    const T = kind === 'car' ? { open: 0.42, climb: 0.25, close: 1.0, end: 1.5 } : kind === 'bike' ? { open: 0, climb: 0, close: 0.6, end: 0.65 } : { open: 0.3, climb: 0.2, close: 1.7, end: 2.1 };
    this.seated = null;
    this.seq = {
      dir: 'out', inst, kind, t0: performance.now(), door, busDoors, driver: null, driverName: '', yanked: true,
      route: [seatL.clone(), doorL.clone()], doorL, seatL, insideL, tw: 0, tOpen: T.open, tClimb: T.climb, tClose: T.close, tEnd: T.end,
      pullFrom: null, fromYaw: this.host.getYaw(), closed: false, wrote: this.host.playerPos.clone(),
    };
    this.host.playerRoot.visible = true;
    if (kind === 'car') this.playClick(0.7);
  }

  private detachToWorld(o: THREE.Object3D) {
    const p = o.getWorldPosition(this._v);
    const q = o.getWorldQuaternion(this._q);
    o.removeFromParent();
    o.position.copy(p);
    o.quaternion.copy(q);
    // upright, keep the yaw
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    o.rotation.set(0, e.y, 0);
    this.host.scene.add(o);
    o.updateMatrixWorld(true);
    return o;
  }

  /** Getting out, cut short by a teleport: the door shuts, the player stays where they were put. */
  private abortOut() {
    const e = this.seq!;
    this.seq = null;
    if (e.door) e.door.setOpen(0);
    if (e.busDoors) e.busDoors.set(0, 0);
    if (e.kind === 'bike') this.setBikeLean(e.inst.vehicleState!.group, 1);
    const m = this.host.playerModel();
    if (m) {
      m.position.set(0, 0, 0);
      m.rotation.set(0, 0, 0);
    }
    this.host.setLoco('idle');
    this.host.onDone('out', e.inst);
  }

  /** Skip to the end (F again / Esc, or another system takes over). */
  finish() {
    const e = this.seq;
    if (!e) return;
    if (e.dir === 'in' && e.driver && !e.yanked) this.release(e, 0);
    this.seq = null;
    if (e.door) e.door.setOpen(0);
    if (e.busDoors) e.busDoors.set(0, 0);
    const vs = e.inst.vehicleState!;
    if (e.dir === 'in') {
      this.seated = { inst: e.inst, seatL: e.seatL, style: e.kind === 'bike' ? 'bike' : e.kind === 'bus' ? 'bus-wheel' : 'wheel' };
      if (e.kind === 'bike') this.setBikeLean(vs.group, 0);
      this.host.setLoco('idle');
      this.host.onDone('in', e.inst);
    } else {
      const w = vs.group.localToWorld(e.doorL.clone());
      this.host.playerPos.set(w.x, this.host.floorY(w.x, w.z), w.z);
      this.host.playerRoot.position.copy(this.host.playerPos);
      const m = this.host.playerModel();
      if (m) {
        m.position.set(0, 0, 0);
        m.rotation.set(0, 0, 0);
      }
      if (e.kind === 'bike') this.setBikeLean(vs.group, 1);
      this.host.setLoco('idle');
      this.host.onDone('out', e.inst);
    }
  }

  // ------------------------------------------------------------ per frame

  update(dt: number, now: number) {
    const e = this.seq;
    if (!e) return;
    const t = (now - e.t0) / 1000;
    const g = e.inst.vehicleState!.group;
    const vs = e.inst.vehicleState!;
    if (e.wrote && Math.hypot(this.host.playerPos.x - e.wrote.x, this.host.playerPos.z - e.wrote.z) > 1.5) {
      // Something else moved the player (a teleport, a cutscene): getting in completes at once,
      // getting out just stops where they were put.
      if (e.dir === 'in') this.finish();
      else this.abortOut();
      return;
    }
    g.updateMatrixWorld(true);
    const toW = (l: THREE.Vector3, out = this._v) => out.copy(l).applyMatrix4(g.matrixWorld);
    const heading = vs.heading;
    let px: number, pz: number, py = 0, yaw = this.host.getYaw();
    let loco: 'idle' | 'walk' | 'run' = 'idle';
    const doorW = toW(e.doorL, new THREE.Vector3());
    const faceCar = Math.atan2(g.position.x - doorW.x, g.position.z - doorW.z);

    if (e.dir === 'in') {
      // ---- door
      if (e.door) {
        const open = doorEase((t - e.tOpen) / 0.5) * (1 - doorEase((t - e.tClose) / 0.42));
        e.door.setOpen(open);
      }
      if (e.busDoors) e.busDoors.set(0, smooth((t - e.tOpen) / 0.8) * (1 - smooth((t - e.tClose) / 0.8)));
      if (!e.closed && t >= e.tClose + (e.kind === 'car' ? 0.4 : 0.7)) {
        e.closed = true;
        if (e.kind !== 'bike') this.playShut(e.kind === 'bus' ? 0.6 : 1);
      }
      // ---- player
      if (t < e.tw) {
        const k = smooth(t / e.tw);
        const R = e.route;
        let total = 0;
        for (let i = 1; i < R.length; i++) total += R[i].distanceTo(R[i - 1]);
        let want = k * total, seg = 1;
        for (; seg < R.length - 1; seg++) {
          const l = R[seg].distanceTo(R[seg - 1]);
          if (want <= l) break;
          want -= l;
        }
        const a = toW(R[seg - 1], new THREE.Vector3()), b = toW(R[seg], new THREE.Vector3());
        const u = Math.min(1, want / Math.max(1e-4, a.distanceTo(b)));
        px = a.x + (b.x - a.x) * u;
        pz = a.z + (b.z - a.z) * u;
        const walkYaw = Math.atan2(b.x - a.x, b.z - a.z);
        yaw += wrap((k > 0.85 ? faceCar : walkYaw) - yaw) * Math.min(1, dt * 12);
        loco = R.length > 2 ? 'run' : 'walk';
      } else if (e.kind === 'bus') {
        ({ px, py, pz, yaw, loco } = this.busIn(e, t, dt, yaw, toW));
      } else if (t < e.tClimb) {
        px = doorW.x;
        pz = doorW.z;
        yaw += wrap(faceCar - yaw) * Math.min(1, dt * 12);
        if (e.driver && !e.yanked) this.pull(e, t, doorW);
      } else {
        // climb in: across the sill, sink into the seat, turn to face forward
        const k = smooth((t - e.tClimb) / (e.kind === 'bike' ? 0.6 : 0.72));
        const s = toW(e.seatL, this._v2);
        px = doorW.x + (s.x - doorW.x) * k;
        pz = doorW.z + (s.z - doorW.z) * k;
        py = (s.y - g.position.y) * k + (e.kind === 'bike' ? Math.sin(k * Math.PI) * 0.15 : 0);
        yaw = faceCar + wrap(heading - faceCar) * Math.min(1, k * 1.3);
        if (e.kind === 'bike') this.setBikeLean(g, 1 - k);
        loco = k < 0.5 ? 'walk' : 'idle';
      }
    } else {
      // ---- getting out
      if (e.door) {
        const open = doorEase(t / 0.45) * (1 - doorEase((t - e.tClose) / 0.42));
        e.door.setOpen(open);
      }
      if (e.busDoors) e.busDoors.set(0, smooth(t / 0.7) * (1 - smooth((t - e.tClose) / 0.7)));
      if (!e.closed && e.kind === 'car' && t >= e.tClose + 0.38) {
        e.closed = true;
        this.playShut(1);
      }
      const s = toW(e.seatL, this._v2).clone();
      if (e.kind === 'bus') {
        // up from the seat, to the door, down the step, out
        const a = smooth((t - e.tClimb) / 0.7), b = smooth((t - e.tClimb - 0.7) / 0.6);
        const ins = toW(e.insideL!, new THREE.Vector3());
        const mx = s.x + (ins.x - s.x) * a, mz = s.z + (ins.z - s.z) * a;
        px = mx + (doorW.x - mx) * b;
        pz = mz + (doorW.z - mz) * b;
        py = (s.y - g.position.y) * (1 - a) + 0.6 * a * (1 - b);
        const toDoor = Math.atan2(ins.x - s.x, ins.z - s.z);
        yaw = b > 0 ? Math.atan2(doorW.x - ins.x, doorW.z - ins.z) : heading + wrap(toDoor - heading) * a;
        loco = t > e.tClimb && t < e.tClimb + 1.3 ? 'walk' : 'idle';
      } else {
        const k = smooth((t - e.tClimb) / (e.kind === 'bike' ? 0.55 : 0.7));
        px = s.x + (doorW.x - s.x) * k;
        pz = s.z + (doorW.z - s.z) * k;
        py = (s.y - g.position.y) * (1 - k) + (e.kind === 'bike' ? Math.sin(k * Math.PI) * 0.15 : 0);
        const out = faceCar + Math.PI;
        yaw = heading + wrap((t > e.tClose - 0.1 ? faceCar + 0.6 : out) - heading) * Math.min(1, k * 1.2);
        if (e.kind === 'bike') this.setBikeLean(g, k);
        loco = k > 0.4 && k < 1 ? 'walk' : 'idle';
      }
    }

    if (t >= e.tEnd) {
      this.finish();
      return;
    }
    this.host.setYaw(yaw);
    this.host.playerPos.set(px, 0, pz);
    (e.wrote ??= new THREE.Vector3()).set(px, 0, pz);
    const fy = e.kind === 'bus' || py !== 0 ? g.position.y : this.host.floorY(px, pz);
    this.host.playerRoot.position.set(px, fy + py, pz);
    this.host.playerRoot.rotation.set(0, yaw, 0);
    this.host.setLoco(loco);
    this.host.mixerUpdate(dt);
  }

  /** Bus / coach: step in by the front door, walk up to the cab (pull the captain out), sit. */
  private busIn(e: EntrySeq, t: number, dt: number, yaw: number, toW: (l: THREE.Vector3, out?: THREE.Vector3) => THREE.Vector3) {
    const g = e.inst.vehicleState!.group;
    const doorW = toW(e.doorL, new THREE.Vector3());
    const ins = toW(e.insideL!, new THREE.Vector3());
    const seat = toW(e.seatL, new THREE.Vector3());
    // standing spot beside the captain's seat, in the gangway
    const cabL = e.seatL.clone().setX(e.seatL.x + 0.85).setY(0.6).setZ(e.seatL.z - 0.1);
    const cab = toW(cabL, new THREE.Vector3());
    let px: number, pz: number, py: number, loco: 'idle' | 'walk' | 'run' = 'walk';
    const a = smooth((t - e.tw) / 0.45);
    const tCab = e.tw + 0.45;
    const b = smooth((t - tCab) / 0.6);
    if (t < tCab) {
      px = doorW.x + (ins.x - doorW.x) * a;
      pz = doorW.z + (ins.z - doorW.z) * a;
      py = 0.6 * a;
      yaw += wrap(Math.atan2(ins.x - doorW.x, ins.z - doorW.z) - yaw) * Math.min(1, dt * 10);
    } else if (t < e.tClimb) {
      px = ins.x + (cab.x - ins.x) * b;
      pz = ins.z + (cab.z - ins.z) * b;
      py = 0.6;
      const want = b < 1 ? Math.atan2(cab.x - ins.x, cab.z - ins.z) : Math.atan2(seat.x - cab.x, seat.z - cab.z);
      yaw += wrap(want - yaw) * Math.min(1, dt * 8);
      if (b >= 1) loco = 'idle';
      if (e.driver && !e.yanked && t > tCab + 0.55) this.pullBus(e, t - tCab - 0.55, cab, doorW);
    } else {
      const k = smooth((t - e.tClimb) / 0.7);
      px = cab.x + (seat.x - cab.x) * k;
      pz = cab.z + (seat.z - cab.z) * k;
      py = 0.6 + (seat.y - g.position.y - 0.6) * k;
      const heading = e.inst.vehicleState!.heading;
      const from = Math.atan2(seat.x - cab.x, seat.z - cab.z);
      yaw = from + wrap(heading - from) * k;
      loco = k < 0.6 ? 'walk' : 'idle';
    }
    return { px, py, pz, yaw, loco };
  }

  /** Car jack: reach in, grab, haul the driver out past the door, let go. */
  private pull(e: EntrySeq, t: number, doorW: THREE.Vector3) {
    const d = e.driver!;
    const g = e.inst.vehicleState!.group;
    const t0 = e.tOpen + 0.55; // door open, reaching in
    if (t < t0 + 0.2) return;
    if (!e.pullFrom) {
      e.pullFrom = d.model.getWorldPosition(new THREE.Vector3());
      this.detachToWorld(d.model);
      e.fromYaw = d.model.rotation.y;
      this.host.yell('下车！', 'Get out of the car!');
      this.host.shake(0.08, 220);
    }
    const k = smooth((t - t0 - 0.2) / 0.7);
    // out through the doorway and down to the road, turning to face out
    const out = g.localToWorld(new THREE.Vector3(e.doorL.x - 0.35, 0, e.doorL.z + 0.45));
    const m = d.model;
    const fy = this.host.floorY(out.x, out.z);
    m.position.set(e.pullFrom.x + (out.x - e.pullFrom.x) * k, e.pullFrom.y + (fy - e.pullFrom.y) * k + Math.sin(k * Math.PI) * 0.25, e.pullFrom.z + (out.z - e.pullFrom.z) * k);
    m.rotation.set(0, e.fromYaw + wrap(Math.atan2(out.x - doorW.x, out.z - doorW.z) - e.fromYaw) * k * 0.6 - k * 0.5, 0);
    if (k >= 1) this.release(e, 1);
  }

  /** Bus: haul the captain out of the cab and shove them out of the front door. */
  private pullBus(e: EntrySeq, t: number, cab: THREE.Vector3, doorW: THREE.Vector3) {
    const d = e.driver!;
    const g = e.inst.vehicleState!.group;
    if (!e.pullFrom) {
      e.pullFrom = d.model.getWorldPosition(new THREE.Vector3());
      this.detachToWorld(d.model);
      e.fromYaw = d.model.rotation.y;
      this.host.yell('下车！', 'Get off the bus!');
      this.host.shake(0.08, 220);
    }
    const m = d.model;
    const ins = g.localToWorld(e.insideL!.clone());
    // out of the seat into the gangway, then dragged to the door and pushed down the step
    const k1 = smooth(t / 0.55), k2 = smooth((t - 0.55) / 0.55);
    const deckY = g.position.y + 0.6;
    const ax = e.pullFrom.x + (cab.x - e.pullFrom.x) * k1, az = e.pullFrom.z + (cab.z - e.pullFrom.z) * k1;
    const ay = e.pullFrom.y + (deckY - e.pullFrom.y) * k1;
    const ex = ins.x + (doorW.x - ins.x) * 0.35, ez = ins.z + (doorW.z - ins.z) * 0.35;
    m.position.set(ax + (ex - ax) * k2, ay + (deckY - 0.25 - ay) * k2, az + (ez - az) * k2);
    m.rotation.set(0, e.fromYaw + wrap(Math.atan2(doorW.x - cab.x, doorW.z - cab.z) - e.fromYaw) * k1, 0);
    if (t >= 1.1) this.release(e, 1, true);
  }

  private release(e: EntrySeq, strength: number, bus = false) {
    if (!e.driver || e.yanked) return;
    e.yanked = true;
    const d = e.driver;
    if (d.model.parent !== this.host.scene) this.detachToWorld(d.model);
    const g = e.inst.vehicleState!.group;
    // thrown outward from the door, a little rearward
    const outL = bus ? new THREE.Vector3(1, 0, -0.15) : new THREE.Vector3(-1, 0, -0.25);
    const dir = outL.normalize().applyQuaternion(g.getWorldQuaternion(this._q));
    const vel = new THREE.Vector3(dir.x * 3.2 * strength, 0.6 * strength, dir.z * 3.2 * strength);
    this.host.onYank(d, e.driverName, vel, bus);
    this.host.shake(0.1, 260);
  }

  private setBikeLean(g: THREE.Object3D, k: number) {
    for (const c of g.children) if ((c as THREE.Mesh).isMesh) c.rotation.z = PARKED_LEAN * k;
  }

  // ------------------------------------------------------------ seated

  /** While driving: the player sits in the seat, moving with the vehicle (pitch and roll included). */
  updateSeated(dt: number) {
    const s = this.seated;
    if (!s || this.seq) return;
    const g = s.inst.vehicleState!.group;
    g.updateMatrixWorld(true);
    const r = this.host.playerRoot;
    r.position.copy(s.seatL).applyMatrix4(g.matrixWorld);
    g.getWorldQuaternion(r.quaternion);
    r.visible = true;
    this.host.setLoco('idle');
    this.host.mixerUpdate(dt);
  }

  // ------------------------------------------------------------ poses (after the mixers)

  applyPoses(now: number) {
    const m = this.host.playerModel();
    const s = this.seated;
    if (s && m && !this.seq) {
      if (s.style === 'bike') applySeatPose(m, s.inst.vehicleState!.group.getWorldQuaternion(this._q), s.style, 1);
      else poseAtWheel(m, s.inst.vehicleState!.group, 1, s.style);
      return;
    }
    const e = this.seq;
    if (!e || !m) return;
    const t = (now - e.t0) / 1000;
    const g = e.inst.vehicleState!.group;
    const q = g.getWorldQuaternion(this._q);
    const style: SeatStyle = e.kind === 'bike' ? 'bike' : e.kind === 'bus' ? 'bus-wheel' : 'wheel';
    let k: number;
    if (e.dir === 'in') k = e.kind === 'bus' ? smooth((t - e.tClimb) / 0.7) : smooth((t - e.tClimb - 0.15) / 0.55);
    else k = e.kind === 'bus' ? 1 - smooth((t - e.tClimb) / 0.5) : 1 - smooth((t - e.tClimb) / 0.55);
    if (style === 'bike') applySeatPose(m, q, style, k);
    else poseAtWheel(m, g, k, style);
    if (e.kind === 'car' && e.door) {
      // hand on the handle while the door swings: open on the way in, pull shut from inside / outside
      const handle = this._v.set(0, (e.door.spec.y0 + e.door.spec.y1) * 0.48, -(e.door.spec.hingeZ - e.door.spec.rearZ) + 0.18);
      e.door.pivot.updateMatrixWorld(true);
      handle.applyMatrix4(e.door.pivot.matrixWorld);
      let reach = 0;
      if (e.dir === 'in') reach = Math.max(0, Math.min(1, (t - e.tOpen + 0.15) / 0.15, (e.tOpen + 0.55 - t) / 0.15)) + Math.max(0, Math.min(1, (t - e.tClose + 0.1) / 0.15, (e.tClose + 0.45 - t) / 0.15));
      else reach = Math.max(0, Math.min(1, (t - e.tClose + 0.15) / 0.15, (e.tClose + 0.4 - t) / 0.12));
      if (reach > 0) reachFor(m, false, handle, Math.min(1, reach));
      // reach in and haul: both hands at the driver's collar
      if (e.dir === 'in' && e.driver && t > e.tOpen + 0.45 && t < e.tClimb) {
        const neck = seatBones(e.driver.model).head;
        if (neck) {
          const at = neck.getWorldPosition(this._v2);
          const kk = Math.min(1, (t - e.tOpen - 0.45) / 0.2, (e.tClimb - t) / 0.15);
          reachFor(m, true, at, kk);
          reachFor(m, false, at, kk);
        }
      }
    }
    if (e.kind === 'bus' && e.dir === 'in' && e.driver && !e.yanked) {
      const neck = seatBones(e.driver.model).head;
      if (neck && t > e.tw + 0.8) {
        const at = neck.getWorldPosition(this._v2);
        reachFor(m, true, at, 1);
        reachFor(m, false, at, 1);
      }
    }
    // the driver being hauled: legs come out of the seated pose
    if (e.driver && !e.yanked) {
      const pk = e.pullFrom ? 1 - Math.min(0.75, (t - e.tOpen - 0.75) / 0.7) : 1;
      if (e.pullFrom) applySeatPose(e.driver.model, e.driver.model.getWorldQuaternion(this._q), e.kind === 'bus' ? 'bus-wheel' : 'wheel', Math.max(0.25, pk));
      else poseAtWheel(e.driver.model, g, 1, e.kind === 'bus' ? 'bus-wheel' : 'wheel');
    }
  }

  // ------------------------------------------------------------ sounds

  /** Door handle: a short latch click. */
  private playClick(vol: number) {
    const ctx = this.host.audio();
    if (!ctx) return;
    try {
      const t = ctx.currentTime + 0.01;
      const n = Math.floor(ctx.sampleRate * 0.03);
      const buf = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3200;
      bp.Q.value = 2;
      const gn = ctx.createGain();
      gn.gain.value = 0.08 * vol;
      src.connect(bp).connect(gn).connect(ctx.destination);
      src.start(t);
    } catch {
      // ignore
    }
  }

  /** Door pulled shut: a muffled body thud and the latch. */
  private playShut(vol: number) {
    const ctx = this.host.audio();
    if (!ctx) return;
    try {
      const t = ctx.currentTime + 0.01;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(90, t);
      o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22 * vol, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.2);
    } catch {
      // ignore
    }
    this.playClick(1);
  }
}
