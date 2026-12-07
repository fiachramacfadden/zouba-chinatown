// Pedestrian ragdolls: a position-based (Verlet) particle body laid over the character's real skeleton.
// 16 particles (pelvis, hips, knees, ankles, chest, neck, head, shoulders, elbows, wrists), range
// constraints with joint limits, gravity, ground friction, walls, and car-shaped moving obstacles.
// The skinned mesh is driven bone by bone from the particles (delta frames from the pose at impact,
// so there is never a pop), and a scripted "puppet" pass on the same solver gets the person back up.
// A small fixed pool: settled bodies give their slot back and cost nothing (the mixer is stopped).
import * as THREE from 'three';

// ---------------------------------------------------------------- particles

export const PELVIS = 0, HIP_L = 1, HIP_R = 2, KNEE_L = 3, KNEE_R = 4, FOOT_L = 5, FOOT_R = 6, CHEST = 7, NECK = 8, HEAD = 9;
export const SH_L = 10, SH_R = 11, EL_L = 12, EL_R = 13, HAND_L = 14, HAND_R = 15;
const NP = 16;
const RADIUS = [0.12, 0.08, 0.08, 0.075, 0.075, 0.07, 0.07, 0.13, 0.07, 0.11, 0.08, 0.08, 0.06, 0.06, 0.055, 0.055];
const MASS = [12, 8, 8, 5, 5, 2.5, 2.5, 14, 3, 5, 4, 4, 2.5, 2.5, 1.5, 1.5];
const INV_MASS = MASS.map((m) => 1 / m);

const G = 9.81;
const SUB_DT = 1 / 90;
const MAX_SUB = 4;
const ITER = 8;
/** Kinetic friction on the ground (asphalt / tiles against clothes). */
const MU = 0.75;

// Constraint kinds: rigid bones, soft torso (twist/bend), head range, minimum distances (joint limits / self-collision).
const enum CK {
  Bone,
  Soft,
  Head,
  Min,
}
type CDef = [number, number, CK, number?];
const CDEFS: CDef[] = [
  // bones
  [PELVIS, HIP_L, CK.Bone], [PELVIS, HIP_R, CK.Bone], [HIP_L, HIP_R, CK.Bone],
  [HIP_L, KNEE_L, CK.Bone], [KNEE_L, FOOT_L, CK.Bone], [HIP_R, KNEE_R, CK.Bone], [KNEE_R, FOOT_R, CK.Bone],
  [PELVIS, CHEST, CK.Bone], [CHEST, NECK, CK.Bone], [NECK, HEAD, CK.Bone],
  [CHEST, SH_L, CK.Bone], [CHEST, SH_R, CK.Bone], [SH_L, SH_R, CK.Bone], [NECK, SH_L, CK.Bone], [NECK, SH_R, CK.Bone],
  [SH_L, EL_L, CK.Bone], [EL_L, HAND_L, CK.Bone], [SH_R, EL_R, CK.Bone], [EL_R, HAND_R, CK.Bone],
  // torso: a little bend and twist through the spine, no more
  [HIP_L, CHEST, CK.Soft], [HIP_R, CHEST, CK.Soft], [HIP_L, SH_L, CK.Soft], [HIP_R, SH_R, CK.Soft],
  [HIP_L, SH_R, CK.Soft], [HIP_R, SH_L, CK.Soft], [PELVIS, NECK, CK.Soft], [PELVIS, SH_L, CK.Soft], [PELVIS, SH_R, CK.Soft],
  // neck range
  [HEAD, CHEST, CK.Head], [HEAD, SH_L, CK.Head], [HEAD, SH_R, CK.Head],
  // joint limits and self-collision (absolute metres or fraction of limb length, set at bind)
  [HIP_L, FOOT_L, CK.Min, -0.42], [HIP_R, FOOT_R, CK.Min, -0.42], [SH_L, HAND_L, CK.Min, -0.3], [SH_R, HAND_R, CK.Min, -0.3],
  [KNEE_L, KNEE_R, CK.Min, 0.15], [FOOT_L, FOOT_R, CK.Min, 0.13], [KNEE_L, CHEST, CK.Min, 0.32], [KNEE_R, CHEST, CK.Min, 0.32],
  [HAND_L, CHEST, CK.Min, 0.17], [HAND_R, CHEST, CK.Min, 0.17], [HAND_L, PELVIS, CK.Min, 0.15], [HAND_R, PELVIS, CK.Min, 0.15],
  [HAND_L, HEAD, CK.Min, 0.15], [HAND_R, HEAD, CK.Min, 0.15], [HAND_L, HAND_R, CK.Min, 0.1], [EL_L, PELVIS, CK.Min, 0.16], [EL_R, PELVIS, CK.Min, 0.16],
  [FOOT_L, CHEST, CK.Min, 0.4], [FOOT_R, CHEST, CK.Min, 0.4], [KNEE_L, HEAD, CK.Min, 0.3], [KNEE_R, HEAD, CK.Min, 0.3],
];
const NC = CDEFS.length;
const CA = new Uint8Array(CDEFS.map((c) => c[0]));
const CB = new Uint8Array(CDEFS.map((c) => c[1]));
const CSTIFF = new Float32Array(CDEFS.map((c) => (c[2] === CK.Soft ? 0.55 : c[2] === CK.Head ? 0.8 : 1)));

// ---------------------------------------------------------------- frames and driven bones

const enum FT {
  Torso,
  Limb,
}
// [type, a, b, parentFrame | refA, refB]
const FR_P = 0, FR_C = 1, FR_H = 2, FR_TL = 3, FR_SL = 4, FR_TR = 5, FR_SR = 6, FR_UL = 7, FR_FL = 8, FR_UR = 9, FR_FR = 10;
const NF = 11;
const FDEFS: [FT, number, number, number, number][] = [
  [FT.Torso, PELVIS, CHEST, HIP_L, HIP_R],
  [FT.Torso, CHEST, NECK, SH_L, SH_R],
  [FT.Torso, NECK, HEAD, SH_L, SH_R],
  [FT.Limb, HIP_L, KNEE_L, FR_P, 0],
  [FT.Limb, KNEE_L, FOOT_L, FR_TL, 0],
  [FT.Limb, HIP_R, KNEE_R, FR_P, 0],
  [FT.Limb, KNEE_R, FOOT_R, FR_TR, 0],
  [FT.Limb, SH_L, EL_L, FR_C, 0],
  [FT.Limb, EL_L, HAND_L, FR_UL, 0],
  [FT.Limb, SH_R, EL_R, FR_C, 0],
  [FT.Limb, EL_R, HAND_R, FR_UR, 0],
];
// bone name(s), frame a, frame b, slerp t  (order = parents before children)
const BDEFS: [string[], number, number, number][] = [
  [['Pelvis', 'Hips'], FR_P, FR_P, 0],
  [['Spine'], FR_P, FR_C, 0.34],
  [['Spine1'], FR_P, FR_C, 0.67],
  [['Spine2'], FR_C, FR_C, 0],
  [['Neck'], FR_C, FR_H, 0.5],
  [['Head'], FR_H, FR_H, 0],
  [['LeftShoulder'], FR_C, FR_C, 0],
  [['LeftArm'], FR_UL, FR_UL, 0],
  [['LeftForeArm'], FR_FL, FR_FL, 0],
  [['RightShoulder'], FR_C, FR_C, 0],
  [['RightArm'], FR_UR, FR_UR, 0],
  [['RightForeArm'], FR_FR, FR_FR, 0],
  [['LeftUpLeg'], FR_TL, FR_TL, 0],
  [['LeftLeg'], FR_SL, FR_SL, 0],
  [['RightUpLeg'], FR_TR, FR_TR, 0],
  [['RightLeg'], FR_SR, FR_SR, 0],
];
const NB = BDEFS.length;
// particle sources: bone name pairs averaged (second optional)
const PSRC: [string[], string[] | null][] = [
  [['Pelvis', 'Hips'], null],
  [['LeftUpLeg'], null],
  [['RightUpLeg'], null],
  [['LeftLeg'], null],
  [['RightLeg'], null],
  [['LeftFoot'], null],
  [['RightFoot'], null],
  [['Spine2'], null],
  [['Neck'], null],
  [['Head'], ['HeadTop_End']],
  [['LeftArm'], null],
  [['RightArm'], null],
  [['LeftForeArm'], null],
  [['RightForeArm'], null],
  [['LeftHand'], null],
  [['RightHand'], null],
];

/** Per-character bones and standing pose, found once and cached on the model. */
export interface RigInfo {
  root: THREE.Object3D;
  bones: (THREE.Object3D | null)[];
  /** Index into bones of each driven bone's parent, or -1 (parent not driven: read its matrixWorld). */
  parentIdx: Int8Array;
  psrc: (THREE.Object3D | null)[];
  psrc2: (THREE.Object3D | null)[];
  /** Particle positions standing upright, in the root's frame (x left, y up, z forward). */
  stand: Float32Array | null;
  /** +1 if the rig's +Z is the body's forward (measured standing). */
  fwd: number;
}

/** Driven-bone indices (RigInfo.bones) used for additive poses such as a stagger. */
export const B_SPINE = 1, B_SPINE1 = 2, B_ARM_L = 7, B_FORE_L = 8, B_ARM_R = 10, B_FORE_R = 11;

const rigCache = new WeakMap<THREE.Object3D, RigInfo | null>();

function findBone(root: THREE.Object3D, names: string[]): THREE.Object3D | null {
  for (const n of names) {
    const b = root.getObjectByName(n);
    if (b) return b;
  }
  return null;
}

export function rigFor(root: THREE.Object3D): RigInfo | null {
  if (rigCache.has(root)) return rigCache.get(root)!;
  const bones = BDEFS.map((d) => findBone(root, d[0]));
  const psrc = PSRC.map((s) => findBone(root, s[0]));
  const psrc2 = PSRC.map((s) => (s[1] ? findBone(root, s[1]) : null));
  let ok = psrc.every(Boolean) && bones[0] && bones[3] && bones[5] && bones[7] && bones[8] && bones[10] && bones[11] && bones[12] && bones[13] && bones[14] && bones[15];
  let info: RigInfo | null = null;
  if (ok) {
    const parentIdx = new Int8Array(NB);
    for (let i = 0; i < NB; i++) {
      const b = bones[i];
      parentIdx[i] = -1;
      if (!b) continue;
      let p = b.parent;
      // walk up through undriven bones (e.g. a missing Spine1) to the nearest driven one
      while (p) {
        const j = bones.indexOf(p);
        if (j >= 0) {
          parentIdx[i] = j;
          break;
        }
        if (p === bones[0]?.parent) break;
        p = p.parent;
      }
      if (parentIdx[i] >= 0 && b.parent !== bones[parentIdx[i]]) ok = false;
    }
    if (ok) info = { root, bones, parentIdx, psrc, psrc2, stand: null, fwd: 1 };
  }
  rigCache.set(root, info);
  return info;
}

// ---------------------------------------------------------------- world access

export interface CarBox {
  x: number;
  z: number;
  heading: number;
  vx: number;
  vz: number;
  halfW: number;
  halfL: number;
  /** Flat-topped box (bus, lorry) instead of the car profile. */
  boxH: number;
}

export interface RagdollWorld {
  floorY(x: number, z: number): number;
  blocked(x: number, z: number, pad: number): boolean;
  /** Fill `out` with vehicles near (x, z) (pre-allocated boxes); return how many. */
  cars(x: number, z: number, out: CarBox[]): number;
  /** The player on foot (null in a car). */
  playerBody(): { x: number; y: number; z: number; vx: number; vz: number } | null;
}

/** Car body height over its length (lz from the centre, +front): bumper, bonnet, windscreen, roof, boot. */
function carTop(lz: number, halfL: number) {
  const u = lz / halfL; // -1 rear .. +1 front
  if (u > 0.4) return 0.98 - (u - 0.4) * 0.45; // bonnet sloping down to the nose
  if (u > 0.06) return 0.98 + (0.4 - u) * 1.35; // windscreen
  if (u > -0.5) return 1.44; // roof
  if (u > -0.78) return 1.44 - (-0.5 - u) * 1.5; // rear window
  return 1.0; // boot
}

// ---------------------------------------------------------------- the ragdoll

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _qp = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _s = new THREE.Vector3();

type Mode = 'sim' | 'getup' | 'idle';

export class Ragdoll {
  rig: RigInfo | null = null;
  mode: Mode = 'idle';
  pos = new Float32Array(NP * 3);
  prev = new Float32Array(NP * 3);
  private start = new Float32Array(NP * 3);
  private floor = new Float32Array(NP);
  private contact = new Uint8Array(NP);
  private cmin = new Float32Array(NC);
  private cmax = new Float32Array(NC);
  private f0inv: THREE.Quaternion[] = Array.from({ length: NF }, () => new THREE.Quaternion());
  private x0: THREE.Vector3[] = Array.from({ length: NF }, () => new THREE.Vector3());
  private D: THREE.Quaternion[] = Array.from({ length: NF }, () => new THREE.Quaternion());
  private q0: THREE.Quaternion[] = Array.from({ length: NB }, () => new THREE.Quaternion());
  private wq: THREE.Quaternion[] = Array.from({ length: NB }, () => new THREE.Quaternion());
  private cars: CarBox[] = Array.from({ length: 8 }, () => ({ x: 0, z: 0, heading: 0, vx: 0, vz: 0, halfW: 1, halfL: 2.3, boxH: 0 }));
  private nCars = 0;
  /** Which car hit us (index-free: its live box is refreshed each frame by the world). */
  private acc = 0;
  t = 0;
  private still = 0;
  private slow = false;
  settled = false;
  /** Largest ground/car impact speed since last read (for thuds). */
  impact = 0;
  /** +1 if the rig's +Z is the body's forward (always for these models, measured anyway). */
  private fwdSign = 1;
  // get-up puppet
  private gu = 0;
  private guDur = 2.4;
  private guFrom = new Float32Array(NP * 3);
  private guK = new Float32Array(NP * 3);
  private guC = new Float32Array(NP * 3);
  private guS = new Float32Array(NP * 3);
  private guTarget = new Float32Array(NP * 3);
  /** Pose weight over the animation (1 = all ragdoll). */
  weight = 1;
  /** Where/which way the person stands once up. */
  standX = 0;
  standZ = 0;
  standYaw = 0;
  standY = 0;
  faceUp = true;

  /** Bind to a character's current pose. Returns false if the rig cannot be ragdolled. */
  bind(root: THREE.Object3D, rootYaw: number): boolean {
    const rig = rigFor(root);
    if (!rig) return false;
    this.rig = rig;
    root.updateWorldMatrix(true, true);
    const P = this.pos;
    for (let i = 0; i < NP; i++) {
      rig.psrc[i]!.getWorldPosition(_v);
      const b2 = rig.psrc2[i];
      if (b2) {
        b2.getWorldPosition(_v2);
        _v.add(_v2).multiplyScalar(0.5);
      }
      P[i * 3] = _v.x;
      P[i * 3 + 1] = _v.y;
      P[i * 3 + 2] = _v.z;
    }
    this.prev.set(P);
    // Record the standing pose once (before the first fall), in the root's frame.
    if (!rig.stand) {
      const st = new Float32Array(NP * 3);
      const c = Math.cos(rootYaw), sn = Math.sin(rootYaw);
      const rx = root.position.x, ry = root.position.y, rz = root.position.z;
      for (let i = 0; i < NP; i++) {
        const dx = P[i * 3] - rx, dz = P[i * 3 + 2] - rz;
        st[i * 3] = c * dx - sn * dz;
        st[i * 3 + 1] = P[i * 3 + 1] - ry;
        st[i * 3 + 2] = sn * dx + c * dz;
      }
      rig.stand = st;
      // Body forward from the pelvis frame vs the root's forward.
      this.fwdSign = 1;
      this.torsoFwd(_v);
      rig.fwd = _v.x * sn + _v.z * c >= 0 ? 1 : -1;
    }
    this.fwdSign = rig.fwd;
    // Rest lengths and ranges from this pose.
    let leg = 0, arm = 0;
    for (let k = 0; k < NC; k++) {
      const d = this.dist(CA[k], CB[k]);
      const def = CDEFS[k];
      switch (def[2]) {
        case CK.Bone:
          this.cmin[k] = this.cmax[k] = d;
          break;
        case CK.Soft:
          this.cmin[k] = d * 0.9;
          this.cmax[k] = d * 1.04;
          break;
        case CK.Head:
          this.cmin[k] = d * 0.88;
          this.cmax[k] = d * 1.08;
          break;
        default:
          this.cmin[k] = def[3]!;
          this.cmax[k] = Infinity;
      }
    }
    leg = this.dist(HIP_L, KNEE_L) + this.dist(KNEE_L, FOOT_L);
    arm = this.dist(SH_L, EL_L) + this.dist(EL_L, HAND_L);
    for (let k = 0; k < NC; k++) {
      const v = CDEFS[k][3];
      if (CDEFS[k][2] === CK.Min && v !== undefined && v < 0) this.cmin[k] = -v * (CA[k] === SH_L || CA[k] === SH_R ? arm : leg);
    }
    // Reference frames and bone world rotations at bind.
    for (let f = 0; f < NF; f++) {
      this.frame(f, _q, true);
      this.f0inv[f].copy(_q).invert();
      this.D[f].identity();
    }
    for (let b = 0; b < NB; b++) {
      const bone = rig.bones[b];
      if (bone) bone.matrixWorld.decompose(_v, this.q0[b], _s);
    }
    this.t = 0;
    this.still = 0;
    this.slow = false;
    this.settled = false;
    this.acc = 0;
    this.impact = 0;
    this.weight = 1;
    this.mode = 'sim';
    return true;
  }

  release() {
    this.rig = null;
    this.mode = 'idle';
  }

  private dist(a: number, b: number) {
    const P = this.pos;
    const dx = P[b * 3] - P[a * 3], dy = P[b * 3 + 1] - P[a * 3 + 1], dz = P[b * 3 + 2] - P[a * 3 + 2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  private sub(out: THREE.Vector3, a: number, b: number) {
    const P = this.pos;
    return out.set(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
  }

  /** Body forward (unit) from hips and spine. */
  torsoFwd(out: THREE.Vector3) {
    this.sub(_x, HIP_L, HIP_R);
    this.sub(_y, CHEST, PELVIS);
    return out.crossVectors(_x, _y).normalize().multiplyScalar(this.fwdSign || 1);
  }

  /** Orthonormal frame f as a quaternion (y along the segment). */
  private frame(f: number, out: THREE.Quaternion, init: boolean) {
    const d = FDEFS[f];
    this.sub(_y, d[2], d[1]).normalize();
    if (d[0] === FT.Torso) this.sub(_x, d[3], d[4]);
    else if (init) {
      // reference: the parent frame's x axis at bind
      _x.set(1, 0, 0).applyQuaternion(_q2.copy(this.f0inv[d[3]]).invert());
    } else _x.copy(this.x0[f]).applyQuaternion(this.D[d[3]]);
    _x.addScaledVector(_y, -_x.dot(_y));
    if (_x.lengthSq() < 1e-8) {
      if (Math.abs(_y.x) < 0.9) _x.set(0, _y.z, -_y.y);
      else _x.set(-_y.z, 0, _y.x);
    }
    _x.normalize();
    _z.crossVectors(_x, _y);
    if (init && d[0] === FT.Limb) this.x0[f].copy(_x);
    _m.makeBasis(_x, _y, _z);
    return out.setFromRotationMatrix(_m);
  }

  /** Give every particle a velocity (m/s). */
  setVelocity(i: number, vx: number, vy: number, vz: number) {
    const P = this.pos, Q = this.prev;
    Q[i * 3] = P[i * 3] - vx * SUB_DT;
    Q[i * 3 + 1] = P[i * 3 + 1] - vy * SUB_DT;
    Q[i * 3 + 2] = P[i * 3 + 2] - vz * SUB_DT;
  }

  addVelocity(i: number, vx: number, vy: number, vz: number) {
    const Q = this.prev;
    Q[i * 3] -= vx * SUB_DT;
    Q[i * 3 + 1] -= vy * SUB_DT;
    Q[i * 3 + 2] -= vz * SUB_DT;
  }

  // ------------------------------------------------------------ simulation

  step(dt: number, world: RagdollWorld) {
    if (this.mode === 'idle') return;
    this.t += dt;
    const P = this.pos;
    // Per frame: floor under each particle, nearby cars, where each particle started (for walls).
    for (let i = 0; i < NP; i++) this.floor[i] = world.floorY(P[i * 3], P[i * 3 + 2]);
    this.nCars = world.cars(P[PELVIS * 3], P[PELVIS * 3 + 2], this.cars);
    this.start.set(P);
    const pl = world.playerBody();
    this.acc += dt;
    let n = 0;
    while (this.acc >= SUB_DT && n < MAX_SUB) {
      this.acc -= SUB_DT;
      n++;
      if (this.mode === 'getup') this.puppetTargets();
      this.substep(pl);
    }
    if (n === MAX_SUB) this.acc = 0;
    this.walls(world);
    if (this.mode === 'sim') {
      // Asleep once nothing has moved for a while.
      let vmax = 0;
      const Q = this.prev;
      for (let i = 0; i < NP; i++) {
        const dx = P[i * 3] - Q[i * 3], dy = P[i * 3 + 1] - Q[i * 3 + 1], dz = P[i * 3 + 2] - Q[i * 3 + 2];
        const v2 = dx * dx + dy * dy + dz * dz;
        if (v2 > vmax) vmax = v2;
      }
      const v = Math.sqrt(vmax) / SUB_DT;
      let grounded = 0;
      for (let i = 0; i < NP; i++) grounded += this.contact[i];
      this.slow = this.t > 1.2 && v < 1.2 && grounded >= 5;
      this.still = v < 0.3 ? this.still + dt : 0;
      if ((this.still > 0.45 && this.t > 1.0) || this.t > 9) this.settled = true;
    } else if (this.mode === 'getup') {
      this.gu += dt / this.guDur;
      if (this.gu >= 1) this.weight = Math.max(0, this.weight - dt / 0.35);
    }
  }

  private substep(pl: { x: number; y: number; z: number; vx: number; vz: number } | null) {
    const P = this.pos, Q = this.prev;
    const puppet = this.mode === 'getup';
    const g = puppet ? 0 : G * SUB_DT * SUB_DT;
    // Nearly at rest on the ground: damp harder so it settles instead of twitching.
    const damp = puppet ? 0 : this.slow ? 0.93 : 0.998;
    for (let i = 0; i < NP; i++) {
      const ix = i * 3;
      const vx = (P[ix] - Q[ix]) * damp, vy = (P[ix + 1] - Q[ix + 1]) * damp, vz = (P[ix + 2] - Q[ix + 2]) * damp;
      Q[ix] = P[ix];
      Q[ix + 1] = P[ix + 1];
      Q[ix + 2] = P[ix + 2];
      P[ix] += vx;
      P[ix + 1] += vy - g;
      P[ix + 2] += vz;
      this.contact[i] = 0;
    }
    if (puppet) {
      // Follow the get-up key poses; the constraints keep the body in one piece.
      const T = this.guTarget;
      const k = 0.35;
      for (let j = 0; j < NP * 3; j++) P[j] += (T[j] - P[j]) * k;
    }
    for (let it = 0; it < ITER; it++) {
      for (let k = 0; k < NC; k++) this.solve(k);
      if (it & 1) {
        this.kneeHinge(HIP_L, KNEE_L, FOOT_L);
        this.kneeHinge(HIP_R, KNEE_R, FOOT_R);
        this.hipCone(HIP_L, KNEE_L, FOOT_L, 1);
        this.hipCone(HIP_R, KNEE_R, FOOT_R, -1);
      }
      this.ground(false);
    }
    this.carCollide();
    if (pl) this.playerCollide(pl);
    this.ground(true);
  }

  private solve(k: number) {
    const P = this.pos;
    const a = CA[k] * 3, b = CB[k] * 3;
    const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2];
    const d2 = dx * dx + dy * dy + dz * dz;
    const mn = this.cmin[k], mx = this.cmax[k];
    if (d2 >= mn * mn && d2 <= mx * mx) return;
    const d = Math.sqrt(d2);
    if (d < 1e-6) return;
    const target = d < mn ? mn : mx;
    const wa = INV_MASS[CA[k]], wb = INV_MASS[CB[k]];
    const s = ((d - target) / d) * CSTIFF[k] / (wa + wb);
    P[a] += dx * s * wa;
    P[a + 1] += dy * s * wa;
    P[a + 2] += dz * s * wa;
    P[b] -= dx * s * wb;
    P[b + 1] -= dy * s * wb;
    P[b + 2] -= dz * s * wb;
  }

  /**
   * Knees only bend one way: signed bend about the pelvis' left-right axis (the knee's hinge axis)
   * may not go past a few degrees of hyperextension. Mass-weighted, so it adds no momentum.
   */
  private kneeHinge(h: number, k: number, f: number) {
    this.sub(_z, HIP_L, HIP_R).normalize(); // hinge axis (left)
    this.sub(_x, k, h).normalize(); // thigh
    this.sub(_y, f, k); // shin
    const sl = _y.length();
    if (sl < 1e-4) return;
    _y.divideScalar(sl);
    const c = _v.crossVectors(_x, _y).dot(_z); // >0 = flexed
    if (c >= -0.1) return;
    // move the foot round towards flexion, the knee the other way
    _v2.crossVectors(_z, _x);
    if (_v2.lengthSq() < 1e-6) return;
    _v2.normalize();
    const e = (-0.1 - c) * sl * 0.5;
    const wf = INV_MASS[f], wk = INV_MASS[k], ws = wf + wk;
    this.nudge(f, _v2, (e * wf) / ws);
    this.nudge(k, _v2, (-e * wk) / ws);
  }

  private nudge(i: number, d: THREE.Vector3, s: number) {
    const P = this.pos;
    P[i * 3] += d.x * s;
    P[i * 3 + 1] += d.y * s;
    P[i * 3 + 2] += d.z * s;
  }

  /** Thigh swing limits in the pelvis frame: little hyperextension, limited splits, no folding into the chest. */
  private hipCone(h: number, k: number, f: number, side: number) {
    const P = this.pos;
    // a knee on the ground is held by the ground (fighting it only makes the leg twitch)
    if (this.contact[k] && this.mode === 'sim') return;
    this.sub(_x, HIP_L, HIP_R).normalize(); // left
    this.sub(_y, CHEST, PELVIS);
    _y.addScaledVector(_x, -_y.dot(_x)).normalize(); // up
    _z.crossVectors(_x, _y).multiplyScalar(this.fwdSign); // forward
    this.sub(_v, k, h);
    const len = _v.length();
    if (len < 1e-4) return;
    _v.divideScalar(len);
    let df = _v.dot(_z), du = _v.dot(_y), dl = _v.dot(_x) * side;
    let changed = false;
    if (df < -0.55) (df = -0.55), (changed = true);
    if (du > 0.75) (du = 0.75), (changed = true);
    if (dl > 0.7) (dl = 0.7), (changed = true);
    if (dl < -0.35) (dl = -0.35), (changed = true);
    if (!changed) return;
    _v2.set(0, 0, 0).addScaledVector(_z, df).addScaledVector(_y, du).addScaledVector(_x, dl * side).normalize().multiplyScalar(len);
    // knee towards the allowed direction, hip the other way (mass-weighted: no added momentum)
    _v.set(P[h * 3] + _v2.x - P[k * 3], P[h * 3 + 1] + _v2.y - P[k * 3 + 1], P[h * 3 + 2] + _v2.z - P[k * 3 + 2]);
    const wk = INV_MASS[k], wh = INV_MASS[h], ws = wk + wh;
    this.nudge(k, _v, (0.25 * wk) / ws);
    this.nudge(h, _v, (-0.25 * wh) / ws);
    void f;
  }

  private ground(friction: boolean) {
    const P = this.pos, Q = this.prev;
    for (let i = 0; i < NP; i++) {
      const ix = i * 3;
      const fy = this.floor[i] + RADIUS[i];
      if (P[ix + 1] >= fy) continue;
      P[ix + 1] = fy;
      this.contact[i] = 1;
      if (!friction) continue;
      // Coulomb friction on the horizontal velocity, a small bounce on the vertical.
      const vx = (P[ix] - Q[ix]) / SUB_DT, vz = (P[ix + 2] - Q[ix + 2]) / SUB_DT;
      const vy = (P[ix + 1] - Q[ix + 1]) / SUB_DT;
      if (vy < -2.5 && -vy > this.impact) this.impact = -vy;
      const sp = Math.sqrt(vx * vx + vz * vz);
      const dv = MU * G * SUB_DT * (this.mode === 'getup' ? 0 : 1);
      const k = sp > dv ? (sp - dv) / sp : 0;
      Q[ix] = P[ix] - vx * k * SUB_DT;
      Q[ix + 2] = P[ix + 2] - vz * k * SUB_DT;
      if (vy < 0) Q[ix + 1] = P[ix + 1] + vy * 0.12 * SUB_DT;
    }
  }

  private carCollide() {
    const P = this.pos, Q = this.prev;
    for (let c = 0; c < this.nCars; c++) {
      const car = this.cars[c];
      const ch = Math.cos(car.heading), sh = Math.sin(car.heading);
      for (let i = 0; i < NP; i++) {
        const ix = i * 3;
        const r = RADIUS[i];
        const dx = P[ix] - car.x, dz = P[ix + 2] - car.z;
        // local: lz along the car's forward (sin h, cos h), lx across
        const lz = dx * sh + dz * ch;
        const lx = dx * ch - dz * sh;
        const hw = car.halfW + r, hl = car.halfL + r;
        if (lx > hw || lx < -hw || lz > hl || lz < -hl) continue;
        const top = (car.boxH > 0 ? car.boxH : carTop(lz, car.halfL)) + r;
        const y = P[ix + 1];
        if (y > top) continue;
        // smallest way out: over the top, off a side, off the nose or tail
        const pUp = top - y, pSide = hw - Math.abs(lx), pFront = hl - lz, pBack = hl + lz;
        let nx = 0, ny = 0, nz = 0, pen = pUp;
        ny = 1;
        if (pSide < pen) (pen = pSide), (ny = 0), (nx = lx >= 0 ? ch : -ch), (nz = lx >= 0 ? -sh : sh);
        if (pFront < pen) (pen = pFront), (ny = 0), (nx = sh), (nz = ch);
        if (pBack < pen) (pen = pBack), (ny = 0), (nx = -sh), (nz = -ch);
        P[ix] += nx * pen;
        P[ix + 1] += ny * pen;
        P[ix + 2] += nz * pen;
        // velocity relative to the car's surface: no inward motion, some sliding friction
        let rvx = (P[ix] - Q[ix]) / SUB_DT - car.vx;
        let rvy = (P[ix + 1] - Q[ix + 1]) / SUB_DT;
        let rvz = (P[ix + 2] - Q[ix + 2]) / SUB_DT - car.vz;
        const vn = rvx * nx + rvy * ny + rvz * nz;
        if (vn < 0) {
          if (-vn > this.impact) this.impact = -vn;
          rvx -= nx * vn * 1.1;
          rvy -= ny * vn * 1.1;
          rvz -= nz * vn * 1.1;
        }
        const fr = ny > 0 ? 0.82 : 0.9;
        rvx *= fr;
        rvz *= fr;
        Q[ix] = P[ix] - (rvx + car.vx) * SUB_DT;
        Q[ix + 1] = P[ix + 1] - rvy * SUB_DT;
        Q[ix + 2] = P[ix + 2] - (rvz + car.vz) * SUB_DT;
      }
    }
  }

  /** The player's legs and body push a body on the ground aside (no walking through it). */
  private playerCollide(pl: { x: number; y: number; z: number; vx: number; vz: number }) {
    const P = this.pos, Q = this.prev;
    const R = 0.3;
    for (let i = 0; i < NP; i++) {
      const ix = i * 3;
      if (P[ix + 1] > pl.y + 1.8) continue;
      const dx = P[ix] - pl.x, dz = P[ix + 2] - pl.z;
      const d2 = dx * dx + dz * dz;
      const rr = R + RADIUS[i];
      if (d2 >= rr * rr || d2 < 1e-8) continue;
      const d = Math.sqrt(d2);
      const push = (rr - d) * 0.5;
      P[ix] += (dx / d) * push;
      P[ix + 2] += (dz / d) * push;
      Q[ix] += (dx / d) * push * 0.5;
      Q[ix + 2] += (dz / d) * push * 0.5;
    }
  }

  /** Buildings and walls: a particle that ended the frame inside one goes back to where it was, bouncing a little. */
  private walls(world: RagdollWorld) {
    const P = this.pos, Q = this.prev, S = this.start;
    for (let i = 0; i < NP; i++) {
      const ix = i * 3;
      if (P[ix] === S[ix] && P[ix + 2] === S[ix + 2]) continue;
      if (P[ix + 1] > this.floor[i] + 4) continue;
      if (!world.blocked(P[ix], P[ix + 2], RADIUS[i] * 0.5)) continue;
      if (world.blocked(S[ix], S[ix + 2], RADIUS[i] * 0.5)) continue;
      const vx = (P[ix] - Q[ix]), vz = (P[ix + 2] - Q[ix + 2]);
      const sp = Math.sqrt(vx * vx + vz * vz) / SUB_DT;
      if (sp > this.impact) this.impact = sp;
      // keep the axis that is free if there is one (slide along the wall)
      if (!world.blocked(P[ix], S[ix + 2], RADIUS[i] * 0.5)) {
        P[ix + 2] = S[ix + 2];
        Q[ix + 2] = P[ix + 2] + vz * 0.25;
      } else if (!world.blocked(S[ix], P[ix + 2], RADIUS[i] * 0.5)) {
        P[ix] = S[ix];
        Q[ix] = P[ix] + vx * 0.25;
      } else {
        P[ix] = S[ix];
        P[ix + 2] = S[ix + 2];
        Q[ix] = P[ix] + vx * 0.25;
        Q[ix + 2] = P[ix + 2] + vz * 0.25;
      }
    }
  }

  // ------------------------------------------------------------ get up

  /**
   * Start getting up from the current (lying) pose. Face up: sit up, knees in, crouch, stand.
   * Face down: push up onto hands and knees, crouch, stand. Ends standing at standX/standZ facing standYaw.
   */
  beginGetup(world: RagdollWorld, rootY0: number, floor0: number) {
    const rig = this.rig!;
    const S = rig.stand!;
    const P = this.pos;
    this.guFrom.set(P);
    this.prev.set(P);
    this.torsoFwd(_v);
    this.faceUp = _v.y > 0;
    const px = P[PELVIS * 3], pz = P[PELVIS * 3 + 2];
    // Face up: they sit up towards their feet. Face down: they push up towards their head.
    let fx: number, fz: number;
    if (this.faceUp) {
      fx = (P[FOOT_L * 3] + P[FOOT_R * 3]) * 0.5 - px;
      fz = (P[FOOT_L * 3 + 2] + P[FOOT_R * 3 + 2]) * 0.5 - pz;
    } else {
      fx = P[HEAD * 3] - px;
      fz = P[HEAD * 3 + 2] - pz;
    }
    const fl = Math.hypot(fx, fz) || 1;
    fx /= fl;
    fz /= fl;
    const yaw = Math.atan2(fx, fz);
    const fy = world.floorY(px, pz);
    const h = Math.max(0.8, Math.min(1.2, S[HEAD * 3 + 1] / 1.62));
    const fs = this.fwdSign;
    const sx = (i: number) => S[i * 3] * fs;
    // key poses in the get-up frame: x = body left, y up from the floor, z forward
    const K = this.guK, C = this.guC, St = this.guS;
    const set = (A: Float32Array, i: number, x: number, y: number, z: number) => {
      A[i * 3] = x;
      A[i * 3 + 1] = y * h;
      A[i * 3 + 2] = z * h;
    };
    const legs = (A: Float32Array, pairs: [number, number, number, number][]) => {
      for (const [i, xm, y, z] of pairs) set(A, i, sx(i) * xm, y, z);
    };
    const zc = this.faceUp ? 0.42 : 0.12; // crouch sits over the feet
    if (this.faceUp) {
      // sitting, leaning back on the hands
      set(K, PELVIS, 0, 0.14, 0);
      legs(K, [[HIP_L, 1, 0.15, 0.02], [HIP_R, 1, 0.15, 0.02], [KNEE_L, 1.4, 0.44, 0.36], [KNEE_R, 1.4, 0.44, 0.36], [FOOT_L, 1.2, 0.08, 0.6], [FOOT_R, 1.2, 0.08, 0.6]]);
      set(K, CHEST, 0, 0.52, -0.12);
      set(K, NECK, 0, 0.7, -0.12);
      set(K, HEAD, 0, 0.82, -0.08);
      legs(K, [[SH_L, 1, 0.62, -0.14], [SH_R, 1, 0.62, -0.14], [EL_L, 1.35, 0.36, -0.3], [EL_R, 1.35, 0.36, -0.3], [HAND_L, 1.35, 0.07, -0.38], [HAND_R, 1.35, 0.07, -0.38]]);
    } else {
      // hands and knees
      set(K, PELVIS, 0, 0.56, -0.02);
      legs(K, [[HIP_L, 1, 0.56, 0], [HIP_R, 1, 0.56, 0], [KNEE_L, 1.1, 0.08, 0.06], [KNEE_R, 1.1, 0.08, 0.06], [FOOT_L, 1.1, 0.08, -0.38], [FOOT_R, 1.1, 0.08, -0.38]]);
      set(K, CHEST, 0, 0.62, 0.44);
      set(K, NECK, 0, 0.66, 0.6);
      set(K, HEAD, 0, 0.7, 0.74);
      legs(K, [[SH_L, 1, 0.62, 0.54], [SH_R, 1, 0.62, 0.54], [EL_L, 1.1, 0.33, 0.57], [EL_R, 1.1, 0.33, 0.57], [HAND_L, 1.1, 0.06, 0.6], [HAND_R, 1.1, 0.06, 0.6]]);
    }
    // crouch: weight over the feet, hands on the knees
    set(C, PELVIS, 0, 0.52, zc - 0.04);
    legs(C, [[HIP_L, 1, 0.53, zc - 0.02], [HIP_R, 1, 0.53, zc - 0.02], [KNEE_L, 1.35, 0.52, zc + 0.36], [KNEE_R, 1.35, 0.52, zc + 0.36], [FOOT_L, 1.2, 0.08, zc + 0.12], [FOOT_R, 1.2, 0.08, zc + 0.12]]);
    set(C, CHEST, 0, 0.9, zc + 0.24);
    set(C, NECK, 0, 1.08, zc + 0.32);
    set(C, HEAD, 0, 1.2, zc + 0.38);
    legs(C, [[SH_L, 1, 1.0, zc + 0.28], [SH_R, 1, 1.0, zc + 0.28], [EL_L, 1.25, 0.74, zc + 0.4], [EL_R, 1.25, 0.74, zc + 0.4], [HAND_L, 1.15, 0.55, zc + 0.48], [HAND_R, 1.15, 0.55, zc + 0.48]]);
    // standing: the recorded pose, root at the crouch spot
    for (let i = 0; i < NP; i++) {
      St[i * 3] = S[i * 3] * fs;
      St[i * 3 + 1] = S[i * 3 + 1] + (rootY0 - floor0);
      St[i * 3 + 2] = S[i * 3 + 2] * fs + zc;
    }
    // to world (rotate by yaw, add origin and floor)
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const A of [K, C, St]) {
      for (let i = 0; i < NP; i++) {
        const lx = A[i * 3], lz = A[i * 3 + 2];
        A[i * 3] = px + c * lx + s * lz;
        A[i * 3 + 1] = fy + A[i * 3 + 1];
        A[i * 3 + 2] = pz - s * lx + c * lz;
      }
    }
    this.standX = px + s * zc;
    this.standZ = pz + c * zc;
    this.standYaw = fs > 0 ? yaw : yaw + Math.PI;
    this.standY = rootY0 + (world.floorY(this.standX, this.standZ) - floor0);
    // the standing pose relative to the new root height (stairs, kerbs)
    const dy = this.standY - rootY0 - (fy - floor0);
    for (let i = 0; i < NP; i++) St[i * 3 + 1] += dy;
    this.gu = 0;
    this.guDur = this.faceUp ? 2.5 : 2.2;
    this.weight = 1;
    this.mode = 'getup';
    this.settled = false;
    this.t = 0;
  }

  private puppetTargets() {
    const u = Math.min(1, this.gu);
    const T = this.guTarget;
    let A: Float32Array, B: Float32Array, w: number;
    if (u < 0.4) (A = this.guFrom), (B = this.guK), (w = u / 0.4);
    else if (u < 0.68) (A = this.guK), (B = this.guC), (w = (u - 0.4) / 0.28);
    else (A = this.guC), (B = this.guS), (w = (u - 0.68) / 0.32);
    const e = w * w * (3 - 2 * w);
    // The head and chest lead a little, the legs follow.
    for (let i = 0; i < NP; i++) {
      const lead = i === CHEST || i === NECK || i === HEAD || i === SH_L || i === SH_R ? 1.15 : 1;
      const ee = Math.min(1, e * lead);
      for (let j = 0; j < 3; j++) T[i * 3 + j] = A[i * 3 + j] + (B[i * 3 + j] - A[i * 3 + j]) * ee;
    }
  }

  get getupDone() {
    return this.mode === 'getup' && this.gu >= 1 && this.weight <= 0;
  }

  // ------------------------------------------------------------ skinning

  /** Write the particle pose into the skeleton (after the mixer), blended over the animation by `weight`. */
  pose() {
    const rig = this.rig;
    if (!rig || this.weight <= 0) return;
    for (let f = 0; f < NF; f++) {
      this.frame(f, _q, false);
      this.D[f].multiplyQuaternions(_q, this.f0inv[f]);
    }
    const w = Math.min(1, this.weight);
    const pelvis = rig.bones[0]!;
    // parent of the pelvis (Bip01 / armature): current world transform
    const pp = pelvis.parent!;
    pp.updateWorldMatrix(true, false);
    for (let b = 0; b < NB; b++) {
      const bone = rig.bones[b];
      if (!bone) continue;
      const d = BDEFS[b];
      if (d[1] === d[2]) _q.copy(this.D[d[1]]);
      else _q.slerpQuaternions(this.D[d[1]], this.D[d[2]], d[3]);
      const wq = this.wq[b].multiplyQuaternions(_q, this.q0[b]);
      const pi = rig.parentIdx[b];
      if (pi >= 0) _qp.copy(this.wq[pi]);
      else bone.parent!.matrixWorld.decompose(_v, _qp, _s);
      _q2.copy(_qp).invert().multiply(wq);
      if (w >= 1) bone.quaternion.copy(_q2);
      else bone.quaternion.slerp(_q2, w);
    }
    // pelvis position in its parent's space
    _v.set(this.pos[0], this.pos[1], this.pos[2]);
    _m2.copy(pp.matrixWorld).invert();
    _v.applyMatrix4(_m2);
    if (w >= 1) pelvis.position.copy(_v);
    else pelvis.position.lerp(_v, w);
  }
}

/** A fixed set of ragdolls shared by everyone (at most POOL simulate at once). */
export class RagdollPool {
  readonly slots: Ragdoll[];
  constructor(n = 4) {
    this.slots = Array.from({ length: n }, () => new Ragdoll());
  }
  take(): Ragdoll | null {
    for (const r of this.slots) if (r.mode === 'idle') return r;
    return null;
  }
  get active() {
    let n = 0;
    for (const r of this.slots) if (r.mode !== 'idle') n++;
    return n;
  }
}
