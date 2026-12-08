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
}

const NAMES: [RegExp, keyof SeatBones][] = [
  [/(^|[:_])Hips$/, 'hips'],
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
