// Seated poses laid over a character's animation (after the mixer): at the wheel, astride a scooter,
// on a bus seat. The characters have no sitting clips, so the limbs are aimed bone by bone in the
// vehicle's frame (aimBone from body/crowd.ts), blended by k so getting in / out eases in and out.
import * as THREE from 'three';
import { aimBone } from '../body/crowd';

export interface SeatBones {
  hips?: THREE.Object3D;
  spine?: THREE.Object3D;
  thighL?: THREE.Object3D;
  shinL?: THREE.Object3D;
  thighR?: THREE.Object3D;
  shinR?: THREE.Object3D;
  armL?: THREE.Object3D;
  foreL?: THREE.Object3D;
  armR?: THREE.Object3D;
  foreR?: THREE.Object3D;
  head?: THREE.Object3D;
  handL?: THREE.Object3D;
  handR?: THREE.Object3D;
  footL?: THREE.Object3D;
  footR?: THREE.Object3D;
  chest?: THREE.Object3D;
  neck?: THREE.Object3D;
}

const NAMES: [RegExp, keyof SeatBones][] = [
  [/(^|[:_])(Hips|Pelvis)$/, 'hips'],
  [/(^|[:_])Spine1$/, 'spine'],
  [/(^|[:_])LeftUpLeg$/, 'thighL'],
  [/(^|[:_])LeftLeg$/, 'shinL'],
  [/(^|[:_])RightUpLeg$/, 'thighR'],
  [/(^|[:_])RightLeg$/, 'shinR'],
  [/(^|[:_])LeftArm$/, 'armL'],
  [/(^|[:_])LeftForeArm$/, 'foreL'],
  [/(^|[:_])RightArm$/, 'armR'],
  [/(^|[:_])RightForeArm$/, 'foreR'],
  [/(^|[:_])Head$/, 'head'],
  [/(^|[:_])LeftHand$/, 'handL'],
  [/(^|[:_])RightHand$/, 'handR'],
  [/(^|[:_])LeftFoot$/, 'footL'],
  [/(^|[:_])RightFoot$/, 'footR'],
  [/(^|[:_])Spine2$/, 'chest'],
  [/(^|[:_])Neck$/, 'neck'],
];

export function seatBones(model: THREE.Object3D): SeatBones {
  const cached = model.userData.zbSeatBones as SeatBones | undefined;
  if (cached) return cached;
  const b: SeatBones = {};
  model.traverse((o) => {
    if (!(o as THREE.Bone).isBone) return;
    for (const [re, k] of NAMES) if (!b[k] && re.test(o.name)) b[k] = o;
  });
  model.userData.zbSeatBones = b;
  return b;
}

export type SeatStyle = 'wheel' | 'bike' | 'bench' | 'bus-wheel' | 'grab';

const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();

/** Directions in the vehicle's frame (x left, y up, z forward) per limb, [L, R]. */
const POSES: Record<SeatStyle, { thigh: [number, number, number][]; shin: [number, number, number][]; arm: [number, number, number][]; fore: [number, number, number][] }> = {
  // hands at ten to two on the wheel
  wheel: { thigh: [[0.08, -0.12, 1], [-0.08, -0.12, 1]], shin: [[0.05, -1, 0.32], [-0.05, -1, 0.32]], arm: [[-0.05, -0.75, 0.6], [0.05, -0.75, 0.6]], fore: [[-0.25, 0.25, 1], [0.25, 0.25, 1]] },
  // big flat bus wheel: arms lower and further forward
  'bus-wheel': { thigh: [[0.1, -0.1, 1], [-0.1, -0.1, 1]], shin: [[0.05, -1, 0.25], [-0.05, -1, 0.25]], arm: [[-0.02, -0.7, 0.7], [0.02, -0.7, 0.7]], fore: [[-0.2, 0.05, 1], [0.2, 0.05, 1]] },
  // astride: knees out round the tank, feet on the boards, arms to the bars
  bike: { thigh: [[0.38, -0.25, 1], [-0.38, -0.25, 1]], shin: [[0.12, -1, -0.15], [-0.12, -1, -0.15]], arm: [[0.3, -0.55, 0.85], [-0.3, -0.55, 0.85]], fore: [[0.12, -0.2, 1], [-0.12, -0.2, 1]] },
  // passenger seat: hands in the lap
  bench: { thigh: [[0.1, -0.1, 1], [-0.1, -0.1, 1]], shin: [[0.04, -1, 0.15], [-0.04, -1, 0.15]], arm: [[0.08, -1, 0.25], [-0.08, -1, 0.25]], fore: [[-0.35, -0.25, 1], [0.35, -0.25, 1]] },
  // standing, one hand up on the ceiling rail (legs left to the clip)
  grab: { thigh: [], shin: [], arm: [[0, 0, 0], [0.05, 1, 0.1]], fore: [[0, 0, 0], [0, 1, 0.02]] },
};

/**
 * Lay a seated pose over the current (mixer) pose. `frame` is the vehicle's world orientation; k 0..1.
 * Call after the mixer update, with the model's world matrices current.
 */
export function applySeatPose(model: THREE.Object3D, frame: THREE.Quaternion, style: SeatStyle, k: number) {
  if (k <= 0) return;
  const b = seatBones(model);
  const P = POSES[style];
  model.updateMatrixWorld(true);
  const dir = (v: [number, number, number]) => _d.set(v[0], v[1], v[2]).normalize().applyQuaternion(frame);
  const aim = (bone: THREE.Object3D | undefined, v: [number, number, number] | undefined) => {
    if (!bone || !v || (v[0] === 0 && v[1] === 0 && v[2] === 0)) return;
    aimBone(bone, dir(v), k);
  };
  aim(b.thighL, P.thigh[0]);
  aim(b.shinL, P.shin[0]);
  aim(b.thighR, P.thigh[1]);
  aim(b.shinR, P.shin[1]);
  aim(b.armL, P.arm[0]);
  aim(b.foreL, P.fore[0]);
  aim(b.armR, P.arm[1]);
  aim(b.foreR, P.fore[1]);
}

/** Aim an arm (upper + fore) at a world point, blended by k (reaching for a handle, grabbing a driver). */
export function reachFor(model: THREE.Object3D, right: boolean, target: THREE.Vector3, k: number) {
  if (k <= 0) return;
  const b = seatBones(model);
  const arm = right ? b.armR : b.armL, fore = right ? b.foreR : b.foreL;
  if (!arm) return;
  model.updateMatrixWorld(true);
  const p = arm.getWorldPosition(_d);
  const dx = target.x - p.x, dy = target.y - p.y, dz = target.z - p.z;
  const v = new THREE.Vector3(dx, dy, dz).normalize();
  aimBone(arm, v, k);
  aimBone(fore, v, k);
}

const _s = new THREE.Vector3();
const _e = new THREE.Vector3();
const _h = new THREE.Vector3();
const _u = new THREE.Vector3();
const _n = new THREE.Vector3();
const _el = new THREE.Vector3();
const _t = new THREE.Vector3();

/** Upper arm + forearm length of a body (m), measured once. */
export function armReach(model: THREE.Object3D, right: boolean): number {
  const key = right ? 'zbReachR' : 'zbReachL';
  const got = model.userData[key] as number | undefined;
  if (got) return got;
  const b = seatBones(model);
  const arm = right ? b.armR : b.armL, fore = right ? b.foreR : b.foreL, hand = right ? b.handR : b.handL;
  if (!arm || !fore || !hand) return 0;
  model.updateMatrixWorld(true);
  const r = arm.getWorldPosition(_s).distanceTo(fore.getWorldPosition(_e)) + fore.getWorldPosition(_e).distanceTo(hand.getWorldPosition(_h));
  model.userData[key] = r;
  return r;
}

/**
 * Two-bone IK: put the wrist on a world point (a grab pole, a strap), the elbow bending toward `hint`
 * (a world direction: down and out for a hand up on a rail). Blended by k over the current pose. True when
 * the point is within reach.
 */
export function reachIK(model: THREE.Object3D, right: boolean, target: THREE.Vector3, k: number, hint: THREE.Vector3): boolean {
  const b = seatBones(model);
  const arm = right ? b.armR : b.armL, fore = right ? b.foreR : b.foreL, hand = right ? b.handR : b.handL;
  if (!arm || !fore || !hand || k <= 0) return false;
  model.updateMatrixWorld(true);
  const S = arm.getWorldPosition(_s);
  const la = S.distanceTo(fore.getWorldPosition(_e));
  const lb = _e.distanceTo(hand.getWorldPosition(_h));
  _u.subVectors(target, S);
  const full = _u.length();
  if (full < 1e-4) return false;
  _u.divideScalar(full);
  const d = Math.max(Math.abs(la - lb) + 1e-3, Math.min((la + lb) * 0.999, full));
  const cosA = Math.max(-1, Math.min(1, (la * la + d * d - lb * lb) / (2 * la * d)));
  const sinA = Math.sqrt(1 - cosA * cosA);
  _n.copy(hint).addScaledVector(_u, -hint.dot(_u));
  if (_n.lengthSq() < 1e-6) _n.set(0, -1, 0).addScaledVector(_u, _u.y);
  _n.normalize();
  _el.copy(S).addScaledVector(_u, la * cosA).addScaledVector(_n, la * sinA);
  aimBone(arm, _d.subVectors(_el, S).normalize(), k);
  fore.updateWorldMatrix(false, false);
  _t.copy(S).addScaledVector(_u, d);
  aimBone(fore, _d.subVectors(_t, fore.getWorldPosition(_e)).normalize(), k);
  hand.updateWorldMatrix(false, false);
  return full <= la + lb + 0.02;
}

/** A fist shaken over the head (angry drivers). */
export function shakeFist(model: THREE.Object3D, yaw: number, now: number, k: number) {
  if (k <= 0) return;
  const b = seatBones(model);
  model.updateMatrixWorld(true);
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const shake = Math.sin(now / 55) * 0.25;
  aimBone(b.armR, _d.set(fx * 0.35, 0.85, fz * 0.35).normalize(), k);
  aimBone(b.foreR, _d.set(fx * 0.25 + shake * 0.3, 1, fz * 0.25).normalize(), k);
}

/** Phone held to the ear (calling the police). */
export function phoneToEar(model: THREE.Object3D, yaw: number, k: number) {
  if (k <= 0) return;
  const b = seatBones(model);
  model.updateMatrixWorld(true);
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const rx = -Math.cos(yaw), rz = Math.sin(yaw); // character's right
  aimBone(b.armR, _d.set(rx * 0.5 + fx * 0.25, -0.75, rz * 0.5 + fz * 0.25).normalize(), k);
  aimBone(b.foreR, _d.set(-rx * 0.35 + fx * 0.25, 1, -rz * 0.35 + fz * 0.25).normalize(), k);
}

/** Arms thrown up to shield the head (screaming passengers, someone fleeing). */
export function armsUp(model: THREE.Object3D, yaw: number, now: number, k: number) {
  if (k <= 0) return;
  const b = seatBones(model);
  model.updateMatrixWorld(true);
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const w = Math.sin(now / 90) * 0.15;
  aimBone(b.armL, _d.set(fx * 0.3 + w, 0.9, fz * 0.3).normalize(), k);
  aimBone(b.foreL, _d.set(fx * 0.5, 0.6, fz * 0.5).normalize(), k);
  aimBone(b.armR, _d.set(fx * 0.3 - w, 0.9, fz * 0.3).normalize(), k);
  aimBone(b.foreR, _d.set(fx * 0.5, 0.6, fz * 0.5).normalize(), k);
}

export function quatOf(o: THREE.Object3D, out = _q) {
  o.updateMatrixWorld(true);
  return o.getWorldQuaternion(out);
}


// ------------------------------------------------------------------ at the wheel (every vehicle type)

/**
 * The driving position of a vehicle, in the vehicle group's own space (x left, y up, z forward). Each
 * vehicle builder puts one on `group.userData.zbCockpit`; poseAtWheel() seats a body in it.
 */
export interface Cockpit {
  /**
   * The steering wheel's node: origin at the hub, local +z up the column toward the driver, the rim in
   * the local xy plane. It turns about local z (poseAtWheel and turnSteeringWheel write rotation.z).
   */
  wheel: THREE.Object3D;
  /** Rim centre-line radius and the rim's own (tube) radius. */
  rimR: number;
  tubeR: number;
  /** Seated hip point. */
  hip: THREE.Vector3;
  /** Ankle points: right foot over the accelerator, left foot on the rest. */
  footR: THREE.Vector3;
  footL: THREE.Vector3;
  /** Steering-wheel angle per radian of road-wheel angle. */
  ratio: number;
  /** Lean of the upper body into the seat back (rad). */
  recline: number;
  /** Where on the rim the hands sit at rest (rad from 3 o'clock, mirrored for the left hand). 0 = quarter to three. */
  grip?: number;
  /** Filled in on first use: the front road wheel the steering follows. */
  roadWheel?: THREE.Object3D | null;
}

/** Most the hands follow the rim before it slides through them (rad). */
const HAND_FOLLOW = 1.35;
const WHEEL_STOP = 7.5;

/** Turn the steering wheel to match the front road wheels (also done by poseAtWheel). Returns the wheel angle. */
export function turnSteeringWheel(group: THREE.Object3D, steer?: number): number {
  const c = group.userData.zbCockpit as Cockpit | undefined;
  if (!c) return 0;
  if (steer === undefined) {
    if (c.roadWheel === undefined) {
      c.roadWheel = null;
      for (const o of group.children) if (o.userData.front === true) { c.roadWheel = o; break; }
    }
    steer = c.roadWheel ? c.roadWheel.rotation.y : 0;
  }
  // seen from the seat the wheel turns anticlockwise for a left turn: + about the axis that points at the driver
  const a = Math.max(-WHEEL_STOP, Math.min(WHEEL_STOP, steer * c.ratio));
  c.wheel.rotation.z = a;
  return a;
}

const _ik0 = new THREE.Vector3();
const _ik1 = new THREE.Vector3();
const _ik2 = new THREE.Vector3();
const _ikU = new THREE.Vector3();
const _ikN = new THREE.Vector3();
const _ikE = new THREE.Vector3();
const _ikD = new THREE.Vector3();

/** Two-bone IK on any limb: `end` (wrist, ankle) goes to the world point, the middle joint bending toward `hint`. */
export function limbIK(upper: THREE.Object3D | undefined, lower: THREE.Object3D | undefined, end: THREE.Object3D | undefined, target: THREE.Vector3, hint: THREE.Vector3, k = 1) {
  if (!upper || !lower || !end || k <= 0) return;
  upper.updateWorldMatrix(true, true);
  const S = upper.getWorldPosition(_ik0);
  const la = S.distanceTo(lower.getWorldPosition(_ik1));
  const lb = _ik1.distanceTo(end.getWorldPosition(_ik2));
  _ikU.subVectors(target, S);
  const full = _ikU.length();
  if (full < 1e-4) return;
  _ikU.divideScalar(full);
  const d = Math.max(Math.abs(la - lb) + 1e-3, Math.min((la + lb) * 0.995, full));
  const cosA = Math.max(-1, Math.min(1, (la * la + d * d - lb * lb) / (2 * la * d)));
  const sinA = Math.sqrt(1 - cosA * cosA);
  _ikN.copy(hint).addScaledVector(_ikU, -hint.dot(_ikU));
  if (_ikN.lengthSq() < 1e-6) _ikN.set(0, -1, 0).addScaledVector(_ikU, _ikU.y);
  _ikN.normalize();
  _ikE.copy(S).addScaledVector(_ikU, la * cosA).addScaledVector(_ikN, la * sinA);
  aimBone(upper, _ikD.subVectors(_ikE, S).normalize(), k);
  lower.updateWorldMatrix(false, false);
  _ikE.copy(S).addScaledVector(_ikU, d);
  aimBone(lower, _ikD.subVectors(_ikE, lower.getWorldPosition(_ik1)).normalize(), k);
  end.updateWorldMatrix(false, false);
}

interface HandRig {
  hand: THREE.Object3D;
  rest: THREE.Quaternion;
  /** In the hand bone's own frame: along the palm to the knuckles, out of the palm, across it (the curl axis). */
  fwd: THREE.Vector3;
  palm: THREE.Vector3;
  /** Palm centre from the wrist, along fwd (m). */
  reach: number;
  fingers: { bone: THREE.Object3D; rest: THREE.Quaternion; axis: THREE.Vector3; thumb: boolean; joint: number }[];
}

const _hq = new THREE.Quaternion();
const _hq2 = new THREE.Quaternion();
const _hm = new THREE.Matrix4();
const _hm2 = new THREE.Matrix4();
const _hx = new THREE.Vector3();
const _hy = new THREE.Vector3();
const _hz = new THREE.Vector3();

/** Measure a hand once (in whatever pose it is in: the fingers are near straight in every clip the game plays). */
function handRig(model: THREE.Object3D, right: boolean): HandRig | null {
  const key = right ? 'zbHandR' : 'zbHandL';
  const got = model.userData[key] as HandRig | null | undefined;
  if (got !== undefined) return got;
  const b = seatBones(model);
  const hand = right ? b.handR : b.handL;
  let rig: HandRig | null = null;
  if (hand) {
    model.updateMatrixWorld(true);
    const bones: THREE.Object3D[] = [];
    hand.traverse((o) => { if (o !== hand && (o as THREE.Bone).isBone) bones.push(o); });
    const base = (n: number) => hand.children.find((c) => new RegExp(`Finger${n}$`).test(c.name));
    const idx = base(1), mid = base(2) ?? base(1), pinky = base(4) ?? base(3);
    if (idx && mid && pinky) {
      const hw = hand.getWorldPosition(new THREE.Vector3());
      const pm = mid.getWorldPosition(new THREE.Vector3());
      const fwdW = pm.clone().sub(hw);
      const reach = fwdW.length();
      fwdW.normalize();
      const across = idx.getWorldPosition(new THREE.Vector3()).sub(pinky.getWorldPosition(new THREE.Vector3())).normalize();
      const palmW = new THREE.Vector3().crossVectors(fwdW, across).normalize();
      // the palm faces down (T pose) or in toward the thigh (A pose), never up and out
      const mq = model.getWorldQuaternion(new THREE.Quaternion());
      const inDown = new THREE.Vector3(right ? 0.6 : -0.6, -1, 0).applyQuaternion(mq);
      if (palmW.dot(inDown) < 0) palmW.negate();
      const inv = hand.getWorldQuaternion(new THREE.Quaternion()).invert();
      const curlW = new THREE.Vector3().crossVectors(fwdW, palmW).normalize();
      const fingers: HandRig['fingers'] = [];
      for (const f of bones) {
        const m = /Finger(\d)(\d?)$/.exec(f.name);
        if (!m) continue;
        const fi = f.getWorldQuaternion(new THREE.Quaternion()).invert();
        const thumb = m[1] === '0';
        // the thumb closes across the palm: about the palm's long axis
        const ax = thumb ? fwdW.clone().multiplyScalar(right ? -1 : 1) : curlW.clone();
        fingers.push({ bone: f, rest: f.quaternion.clone(), axis: ax.applyQuaternion(fi).normalize(), thumb, joint: m[2] ? Number(m[2]) : 0 });
      }
      rig = { hand, rest: hand.quaternion.clone(), fwd: fwdW.clone().applyQuaternion(inv), palm: palmW.clone().applyQuaternion(inv), reach: reach * 0.8, fingers };
    }
  }
  model.userData[key] = rig;
  return rig;
}

/** Open the hands again after a grip (bones no clip drives would otherwise keep the fist). */
export function relaxHands(model: THREE.Object3D) {
  if (!model.userData.zbGrip) return;
  model.userData.zbGrip = false;
  for (const right of [true, false]) {
    const rig = handRig(model, right);
    if (!rig) continue;
    rig.hand.quaternion.copy(rig.rest);
    for (const f of rig.fingers) f.bone.quaternion.copy(f.rest);
  }
}

/** Close (1) or relax (0) a hand's fingers. `around` is the grip size: 1 = a fist round a thin rim, 0.5 = a loose hold. */
export function curlFingers(model: THREE.Object3D, right: boolean, k: number, around = 1) {
  const rig = handRig(model, right);
  if (!rig) return;
  for (const f of rig.fingers) {
    const a = f.thumb ? [0.35, 0.3, 0.45][f.joint] * around : [1.0, 1.25, 0.85][f.joint] * around;
    f.bone.quaternion.copy(f.rest).multiply(_hq.setFromAxisAngle(f.axis, a * k));
  }
}

/** Turn a hand so its palm faces `palmDir` with the knuckles toward `fwdDir` (world directions). */
function orientHand(rig: HandRig, fwdDir: THREE.Vector3, palmDir: THREE.Vector3, k: number) {
  const hand = rig.hand;
  if (!hand.parent) return;
  // target frame (x = fwd, y = palm, z = x cross y) against the same frame measured in the hand
  _hx.copy(fwdDir).normalize();
  _hy.copy(palmDir).addScaledVector(_hx, -palmDir.dot(_hx)).normalize();
  _hz.crossVectors(_hx, _hy);
  _hm.makeBasis(_hx, _hy, _hz);
  _hx.copy(rig.fwd);
  _hy.copy(rig.palm).addScaledVector(_hx, -rig.palm.dot(_hx)).normalize();
  _hz.crossVectors(_hx, _hy);
  _hm2.makeBasis(_hx, _hy, _hz);
  _hq.setFromRotationMatrix(_hm).multiply(_hq2.setFromRotationMatrix(_hm2).invert()); // world orientation wanted
  hand.parent.updateWorldMatrix(true, false);
  hand.parent.getWorldQuaternion(_hq2).invert();
  _hq2.multiply(_hq);
  if (k >= 1) hand.quaternion.copy(_hq2);
  else hand.quaternion.slerp(_hq2, k);
  hand.updateWorldMatrix(false, true);
}

const _w0 = new THREE.Vector3();
const _wAxis = new THREE.Vector3();
const _wX = new THREE.Vector3();
const _wY = new THREE.Vector3();
const _wR = new THREE.Vector3();
const _wT = new THREE.Vector3();
const _wF = new THREE.Vector3();
const _wP = new THREE.Vector3();
const _wHint = new THREE.Vector3();
const _gq = new THREE.Quaternion();
const _gm = new THREE.Matrix4();
const _v3 = new THREE.Vector3();

/**
 * Seat a body at the wheel of `group` (its userData.zbCockpit): upper body into the seat back, thighs on the
 * cushion, right foot over the accelerator and left on the rest, both hands closed on the rim, elbows bent,
 * head up. The steering wheel is turned to the front road wheels and the hands go round with it. Call after
 * the mixer; `k` blends in (getting in / out). Falls back to the plain aimed pose on a vehicle with no cockpit.
 */
export function poseAtWheel(model: THREE.Object3D, group: THREE.Object3D, k: number, fallback: SeatStyle = 'wheel') {
  if (k <= 0) {
    relaxHands(model);
    return;
  }
  model.userData.zbGrip = true;
  const c = group.userData.zbCockpit as Cockpit | undefined;
  group.updateWorldMatrix(true, false);
  if (!c) {
    applySeatPose(model, group.getWorldQuaternion(_gq), fallback, k);
    return;
  }
  const b = seatBones(model);
  const angle = turnSteeringWheel(group);
  c.wheel.updateWorldMatrix(true, false);
  group.getWorldQuaternion(_gq);
  _gm.copy(group.matrixWorld);
  model.updateMatrixWorld(true);
  const dir = (x: number, y: number, z: number) => _d.set(x, y, z).normalize().applyQuaternion(_gq);
  // upper body: into the seat back, head level
  _wX.set(1, 0, 0).applyQuaternion(_gq);
  pitchBone(b.spine, _wX, -c.recline * k);
  pitchBone(b.neck, _wX, c.recline * 0.85 * k);
  // legs: knees up and a little apart
  for (const right of [true, false]) {
    const thigh = right ? b.thighR : b.thighL, shin = right ? b.shinR : b.shinL, foot = right ? b.footR : b.footL;
    const t = _wP.copy(right ? c.footR : c.footL).applyMatrix4(_gm);
    _wHint.set(right ? -0.25 : 0.25, 1, 0.25).applyQuaternion(_gq);
    limbIK(thigh, shin, foot, t, _wHint, k);
    // the sole on the pedal / rest: toes forward and up
    aimBone(foot, dir(right ? -0.04 : 0.06, right ? 0.42 : 0.3, 1), k);
  }
  // arms: wrists behind the rim, palms closed on it
  const m = c.wheel.matrixWorld;
  _w0.setFromMatrixPosition(m);
  _wX.setFromMatrixColumn(m, 0).normalize();
  _wY.setFromMatrixColumn(m, 1).normalize();
  _wAxis.setFromMatrixColumn(m, 2).normalize();
  const follow = Math.max(-HAND_FOLLOW, Math.min(HAND_FOLLOW, angle));
  // the node's own rotation.z is already in _wX / _wY: take it back out, then put the hands' share in
  const base = follow - angle;
  const grip = c.grip ?? 0;
  for (const right of [true, false]) {
    const rig = handRig(model, right);
    const arm = right ? b.armR : b.armL, fore = right ? b.foreR : b.foreL, hand = right ? b.handR : b.handL;
    if (!rig || !arm || !fore || !hand) continue;
    // angle on the rim in the wheel's frame, anticlockwise from local +x as the driver sees it. Local +y is up
    // the wheel and +z points at the driver, so local +x is the driver's right: the right hand rests at 0.
    const phi = (right ? grip : Math.PI - grip) + base;
    _wR.copy(_wX).multiplyScalar(Math.cos(phi)).addScaledVector(_wY, Math.sin(phi)); // out along the spoke
    _wT.copy(_wX).multiplyScalar(-Math.sin(phi)).addScaledVector(_wY, Math.cos(phi)); // along the rim
    if (!right) _wT.negate(); // toward twelve o'clock on both sides at rest
    // knuckles away from the driver and up the rim, palm to the hub
    _wF.copy(_wAxis).multiplyScalar(-0.8).addScaledVector(_wT, 0.55).addScaledVector(_wR, -0.12).normalize();
    _wP.copy(_w0).addScaledVector(_wR, c.rimR + c.tubeR + 0.018).addScaledVector(_wF, -rig.reach);
    _wHint.set(right ? -0.55 : 0.55, -1, -0.25).applyQuaternion(_gq);
    limbIK(arm, fore, hand, _wP, _wHint, k);
    orientHand(rig, _wF, _v3.copy(_wR).negate(), k);
    curlFingers(model, right, k, 1);
  }
}

/** Turn a bone about a world axis through its own origin (leaning the trunk back, levelling the head). */
function pitchBone(bone: THREE.Object3D | undefined, axis: THREE.Vector3, angle: number) {
  if (!bone || !bone.parent || !angle) return;
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(_hq2);
  bone.updateMatrix();
  // world' = R * world  =>  local' = parent^-1 * R * parent * local
  _hq.setFromAxisAngle(axis, angle).multiply(_hq2);
  bone.quaternion.premultiply(_hq2.invert().multiply(_hq));
  bone.updateWorldMatrix(false, true);
}

/** Hands resting on the thighs, fingers loose (seated passengers). Call after applySeatPose(…, 'bench'). */
export function handsOnLap(model: THREE.Object3D, frame: THREE.Quaternion, k: number) {
  if (k <= 0) return;
  const b = seatBones(model);
  model.updateMatrixWorld(true);
  for (const right of [true, false]) {
    const thigh = right ? b.thighR : b.thighL, shin = right ? b.shinR : b.shinL;
    const arm = right ? b.armR : b.armL, fore = right ? b.foreR : b.foreL, hand = right ? b.handR : b.handL;
    const rig = handRig(model, right);
    if (!thigh || !shin || !arm || !fore || !hand || !rig) continue;
    const hipP = thigh.getWorldPosition(_w0), knee = shin.getWorldPosition(_wR);
    _wF.subVectors(knee, hipP).normalize();
    _wT.set(0, 1, 0).applyQuaternion(frame);
    // palm down on the top of the thigh, two thirds of the way to the knee
    _wP.copy(hipP).lerp(knee, 0.62).addScaledVector(_wT, 0.085).addScaledVector(_wF, -rig.reach);
    _wHint.set(right ? -0.7 : 0.7, -0.6, -0.6).applyQuaternion(frame);
    limbIK(arm, fore, hand, _wP, _wHint, k);
    _wX.set(right ? 0.3 : -0.3, 0, 0).applyQuaternion(frame);
    orientHand(rig, _wF.add(_wX).normalize(), _v3.copy(_wT).negate(), k);
    curlFingers(model, right, k, 0.3);
  }
}
