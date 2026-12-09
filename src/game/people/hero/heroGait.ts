// Gait for the hero person: what a walk clip from the crowd actually does with the feet, and what has to be
// added after the mixer so a named character walks on the ground and not over it.
//
//   GaitTable     one clip sampled over its cycle on HER skeleton (leg length, foot size): where each foot's
//                 heel and ball are, when each is on the ground, the one speed at which the planted foot stands
//                 still (walkSpeed), the stride, how much the clip slides by itself, and per phase the small
//                 correction that pins the planted foot to a floor moving at exactly that speed.
//   GaitStyle     how one character walks the shared clip: stride, arm swing, sway, lean, cadence.
//   solveLeg      two-bone leg solve (hip and knee turn, the foot keeps its own orientation).
//
// Everything is a function of the clip's phase, not of history: the same frame always gives the same pose.
import * as THREE from 'three';
import type { HeroPerson } from './heroPerson';

export interface GaitStyle {
  /** Stride relative to the clip (0.9 = a tenth shorter). The speed she must be moved at scales with it. */
  stride: number;
  /** Arm swing relative to the clip, per side (a hand that carries a bag swings less). */
  armSwingL: number;
  armSwingR: number;
  /** Extra sideways travel of the hips over the standing foot, metres. */
  sway: number;
  /** Forward lean of the trunk, radians. */
  lean: number;
  /** Clip speed (1 = as recorded). Cadence and speed scale with it. */
  cadence: number;
  /** How firmly the planted foot is pinned (0 leaves the clip alone). */
  footLock: number;
  /** Thickness of what she stands on (sandal sole), metres: the whole figure is raised by it. */
  sole: number;
}

/** A woman of fifty-eight on an errand: unhurried, a little less swing, a little more side to side. */
export const AUNTIE_GAIT: GaitStyle = { stride: 0.92, armSwingL: 0.72, armSwingR: 0.72, sway: 0.006, lean: 0.03, cadence: 0.97, footLock: 1, sole: 0 };

const N = 96; // samples over the cycle
const SIDES = ['Left', 'Right'] as const;

const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const m0 = new THREE.Matrix4();

function smooth01(x: number) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

/** Sole points of a foot in its bones' own frames, from the bind pose (soles on y = 0 there). */
interface Sole { foot: THREE.Bone; toe: THREE.Bone; heel: THREE.Vector3; ball: THREE.Vector3; tip: THREE.Vector3 }

export interface GaitNumbers {
  clip: string;
  duration: number;
  /** m/s at which the planted foot stands still, at clip speed and full stride. */
  clipSpeed: number;
  /** Two steps, metres, at full stride. */
  clipStride: number;
  /** How far the planted ball of the foot wanders in the clip as recorded while it is on the ground (mm, worst foot). */
  clipSlideMm: number;
  /** Lowest and highest the sole gets during stance in the clip as recorded, mm (negative = through the floor). */
  clipSinkMm: number;
  clipFloatMm: number;
  /** Fraction of the cycle each foot is on the ground. */
  stance: number;
  steps: number;
}

export class GaitTable {
  readonly numbers: GaitNumbers;
  /** Per sample, per side: correction to the ankle (hero space, metres) that pins the planted foot. [side][3 * i] */
  private fix = [new Float32Array(3 * N), new Float32Array(3 * N)];
  /** Per sample, per side: ball of the foot z relative to its mean (for stride scaling). */
  private zrel = [new Float32Array(N), new Float32Array(N)];
  /** Per sample, per side: 1 while that foot carries weight. */
  readonly ground = [new Float32Array(N), new Float32Array(N)];
  /** How far the hips must come down (or up) so the planted feet meet the floor without the knees doing all of it. */
  readonly hipY = new Float32Array(N);
  /** Hip (Bip01) x relative to its mean, for adding sway in step with the clip's own. */
  readonly hipX = new Float32Array(N);
  /** Cycle-mean rotation of the arm bones (swing is scaled toward these). */
  readonly armMean = new Map<string, THREE.Quaternion>();
  /** Where the ball of each foot is planted at mid-stance (hero space z) and the phase of that moment. */
  readonly plant = [{ z: 0, x: 0, phase: 0 }, { z: 0, x: 0, phase: 0 }];

  constructor(hero: HeroPerson, readonly clip: THREE.AnimationClip, soles: Sole[]) {
    const T = clip.duration;
    // evaluate the clip straight from its tracks (the mixer and whatever is playing are not disturbed)
    const tracks = clip.tracks.map((t) => {
      const [name, prop] = t.name.split('.');
      return { bone: hero.bones.get(name)!, prop, interp: t.createInterpolant() };
    }).filter((t) => t.bone);
    const saved = tracks.map((t) => (t.prop === 'position' ? t.bone.position.clone() : t.bone.quaternion.clone()));
    const root = hero.bones.get('Bip01')!;
    const inv = new THREE.Matrix4();
    const heel = [new Float32Array(3 * N), new Float32Array(3 * N)];
    const ball = [new Float32Array(3 * N), new Float32Array(3 * N)];
    const low = [new Float32Array(N), new Float32Array(N)];
    const armNames = ['LeftShoulder', 'LeftArm', 'LeftForeArm', 'RightShoulder', 'RightArm', 'RightForeArm'];
    const armSum = armNames.map(() => new THREE.Vector4());
    const armRef = armNames.map(() => new THREE.Quaternion());
    for (let i = 0; i < N; i++) {
      const t = (i / N) * T;
      for (const tr of tracks) {
        const r = tr.interp.evaluate(t) as ArrayLike<number>;
        if (tr.prop === 'position') tr.bone.position.set(r[0], r[1], r[2]);
        else if (tr.prop === 'quaternion') tr.bone.quaternion.set(r[0], r[1], r[2], r[3]);
      }
      hero.group.updateWorldMatrix(true, false);
      root.parent!.updateWorldMatrix(true, false);
      root.updateWorldMatrix(false, true);
      inv.copy(hero.group.matrixWorld).invert();
      this.hipX[i] = v0.setFromMatrixPosition(root.matrixWorld).applyMatrix4(inv).x;
      for (let s = 0; s < 2; s++) {
        const so = soles[s];
        v0.copy(so.heel).applyMatrix4(so.foot.matrixWorld).applyMatrix4(inv);
        v1.copy(so.ball).applyMatrix4(so.toe.matrixWorld).applyMatrix4(inv);
        v2.copy(so.tip).applyMatrix4(so.toe.matrixWorld).applyMatrix4(inv);
        heel[s].set([v0.x, v0.y, v0.z], 3 * i);
        ball[s].set([v1.x, v1.y, v1.z], 3 * i);
        low[s][i] = Math.min(v0.y, v1.y, v2.y);
      }
      armNames.forEach((n, k) => {
        const q = hero.bones.get(n)!.quaternion;
        if (i === 0) armRef[k].copy(q);
        const sgn = q.dot(armRef[k]) < 0 ? -1 : 1;
        armSum[k].x += q.x * sgn; armSum[k].y += q.y * sgn; armSum[k].z += q.z * sgn; armSum[k].w += q.w * sgn;
      });
    }
    tracks.forEach((t, k) => (t.prop === 'position' ? t.bone.position.copy(saved[k] as THREE.Vector3) : t.bone.quaternion.copy(saved[k] as THREE.Quaternion)));
    root.updateWorldMatrix(false, true);
    armNames.forEach((n, k) => this.armMean.set(n, new THREE.Quaternion(armSum[k].x, armSum[k].y, armSum[k].z, armSum[k].w).normalize()));
    const mean = (a: Float32Array) => a.reduce((x, y) => x + y, 0) / a.length;
    const hx = mean(this.hipX);
    for (let i = 0; i < N; i++) this.hipX[i] -= hx;

    // --- when is each foot on the ground, and how fast does the ground have to go by.
    // A foot is planted from the moment its heel stops travelling forward until the ball of the foot stops
    // travelling back (heights are not trusted for this: a clip made for other legs may float or sink).
    const dt = T / N;
    const starts = [0, 0], lens = [0, 0];
    const speeds: number[] = [];
    for (let s = 0; s < 2; s++) {
      let i0 = 0, i1 = 0;
      for (let i = 0; i < N; i++) {
        if (heel[s][3 * i + 2] > heel[s][3 * i0 + 2]) i0 = i;
        if (ball[s][3 * i + 2] < ball[s][3 * i1 + 2]) i1 = i;
      }
      // ... and has stopped coming down (the heel is still in the air when it first starts back)
      for (let k = 0; k < N / 4; k++) {
        const i = (i0 + k) % N, j = (i + 1) % N;
        if ((low[s][j] - low[s][i]) / dt > -0.1) { i0 = i; break; }
      }
      starts[s] = i0;
      lens[s] = ((i1 - i0 + N) % N) + 1;
      // the ground's speed: how fast the ball of the foot goes back through the middle half of stance
      for (let k = Math.floor(lens[s] * 0.3); k < Math.floor(lens[s] * 0.75); k++) {
        const i = (i0 + k) % N, j = (i + 1) % N;
        speeds.push(-(ball[s][3 * j + 2] - ball[s][3 * i + 2]) / dt);
      }
    }
    speeds.sort((x, y) => x - y);
    const speed = speeds.length ? speeds[speeds.length >> 1] : 0;
    // --- the contact point's path while planted, against a floor moving at that speed
    let slide = 0, sink = 0, float = 0, stanceFrac = 0;
    for (let s = 0; s < 2; s++) {
      const best = starts[s], bestLen = lens[s];
      stanceFrac += bestLen / N / 2;
      // contact path: z of the weight-bearing point with the floor's motion taken out, and the hand-over
      // from heel to ball taken out (the foot rolls; the contact point jumps, the foot does not)
      const cz = new Float32Array(bestLen), cx = new Float32Array(bestLen), cy = new Float32Array(bestLen);
      let off = 0, offx = 0;
      let prevBall: boolean = false;
      for (let k = 0; k < bestLen; k++) {
        const i = (best + k) % N;
        const useBall: boolean = ball[s][3 * i + 1] <= heel[s][3 * i + 1] - (prevBall ? -0.003 : 0.001);
        const p = useBall ? ball[s] : heel[s];
        if (k > 0 && useBall !== prevBall) {
          const o = useBall ? heel[s] : ball[s];
          off += o[3 * i + 2] - p[3 * i + 2];
          offx += o[3 * i] - p[3 * i];
        }
        prevBall = useBall;
        cz[k] = p[3 * i + 2] + off + speed * k * dt;
        cx[k] = p[3 * i] + offx;
        cy[k] = low[s][i];
      }
      const mz = mean(cz), mx = mean(cx);
      let lo = Infinity, hi = -Infinity;
      for (let k = 0; k < bestLen; k++) { lo = Math.min(lo, cz[k]); hi = Math.max(hi, cz[k]); }
      slide = Math.max(slide, hi - lo);
      sink = Math.min(sink, Math.min(...cy));
      float = Math.max(float, Math.max(...cy));
      // the correction: put the contact point back on its mean (in the floor's frame), level with the floor;
      // eased in and out over the first and last eighth of stance and zero in the air
      const mid = (best + bestLen / 2) % N;
      this.plant[s].phase = mid / N;
      const im = Math.floor(mid) % N;
      this.plant[s].z = ball[s][3 * im + 2];
      this.plant[s].x = ball[s][3 * im];
      for (let k = 0; k < bestLen; k++) {
        const i = (best + k) % N;
        const edge = Math.max(2, bestLen / 8);
        const w = smooth01(k / edge) * smooth01((bestLen - 1 - k) / edge);
        this.fix[s][3 * i] = (mx - cx[k]) * w;
        this.fix[s][3 * i + 1] = -cy[k] * w;
        this.fix[s][3 * i + 2] = (mz - cz[k]) * w;
        this.ground[s][i] = w;
      }
      // in the air a foot through the floor is lifted clear (never pushed down)
      for (let i = 0; i < N; i++) if (low[s][i] < 0 && this.fix[s][3 * i + 1] < -low[s][i]) this.fix[s][3 * i + 1] = -low[s][i];
      const bz = new Float32Array(N);
      for (let i = 0; i < N; i++) bz[i] = ball[s][3 * i + 2];
      const bm = mean(bz);
      for (let i = 0; i < N; i++) this.zrel[s][i] = bz[i] - bm;
    }
    // hips: the weight-averaged lift the planted feet ask for, smoothed over a sixth of the cycle
    const raw = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const w0 = this.ground[0][i], w1 = this.ground[1][i];
      raw[i] = w0 + w1 > 1e-3 ? (this.fix[0][3 * i + 1] * w0 + this.fix[1][3 * i + 1] * w1) / (w0 + w1) : 0;
    }
    const R = N / 12;
    for (let i = 0; i < N; i++) {
      let a = 0, n = 0;
      for (let k = -R; k <= R; k++) { const w = 1 - Math.abs(k) / (R + 1); a += raw[(i + k + N) % N] * w; n += w; }
      this.hipY[i] = a / n;
    }
    this.numbers = {
      clip: clip.name, duration: T, clipSpeed: speed, clipStride: speed * T, clipSlideMm: slide * 1000, clipSinkMm: sink * 1000, clipFloatMm: float * 1000,
      stance: stanceFrac, steps: 2,
    };
  }

  private lerp(a: Float32Array, stride: number, comp: number, phase: number) {
    const x = (((phase % 1) + 1) % 1) * N;
    const i = Math.floor(x) % N, j = (i + 1) % N, f = x - Math.floor(x);
    return a[stride * i + comp] * (1 - f) + a[stride * j + comp] * f;
  }

  /** Ankle correction for a side at a phase (0..1) into `out` (hero space, metres), for a stride scale. */
  correction(side: 0 | 1, phase: number, stride: number, lock: number, out: THREE.Vector3) {
    const f = this.fix[side];
    out.set(this.lerp(f, 3, 0, phase) * lock, this.lerp(f, 3, 1, phase) * lock, this.lerp(f, 3, 2, phase) * lock + (stride - 1) * this.lerp(this.zrel[side], 1, 0, phase));
    return out;
  }

  weight(side: 0 | 1, phase: number) { return this.lerp(this.ground[side], 1, 0, phase); }
  sway(phase: number) { return this.lerp(this.hipX, 1, 0, phase); }
  hip(phase: number) { return this.lerp(this.hipY, 1, 0, phase); }

  /** The speed the game must move her at so the planted foot stays put. */
  speed(style: GaitStyle) { return this.numbers.clipSpeed * style.stride * style.cadence; }
}

export type Soles = Sole[];
export function soles(hero: HeroPerson): Sole[] {
  const idx = (n: string) => hero.skeleton.bones.findIndex((b) => b.name === n);
  return SIDES.map((S) => {
    const fi = idx(`${S}Foot`), ti = idx(`${S}ToeBase`);
    const foot = hero.skeleton.bones[fi], toe = hero.skeleton.bones[ti];
    const invF = hero.skeleton.boneInverses[fi], invT = hero.skeleton.boneInverses[ti];
    const a = new THREE.Vector3().setFromMatrixPosition(m0.copy(invF).invert()); // ankle in the bind pose (metres, soles on y = 0)
    const b = new THREE.Vector3().setFromMatrixPosition(m0.copy(invT).invert()); // toe joint
    const fwd = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
    const heel = new THREE.Vector3(a.x, 0, a.z).addScaledVector(fwd, -0.042).applyMatrix4(invF);
    const ball = new THREE.Vector3(b.x, 0, b.z).applyMatrix4(invT);
    const tip = new THREE.Vector3(b.x, 0, b.z).addScaledVector(fwd, 0.055).applyMatrix4(invT);
    return { foot, toe, heel, ball, tip };
  });
}

/**
 * Turn hip and knee so the ankle reaches `target` (world space). The knee keeps bending the way it bends in the
 * pose it is given. Bones' world matrices must be current on entry; they are current for the three bones on exit.
 */
export function solveLeg(up: THREE.Bone, leg: THREE.Bone, foot: THREE.Bone, target: THREE.Vector3) {
  const a = v0.setFromMatrixPosition(up.matrixWorld);
  const b = v1.setFromMatrixPosition(leg.matrixWorld);
  const c = v2.setFromMatrixPosition(foot.matrixWorld);
  foot.getWorldQuaternion(q2); // the foot keeps its orientation
  const lab = a.distanceTo(b), lcb = b.distanceTo(c);
  const lat = Math.min(Math.max(a.distanceTo(target), 1e-4), (lab + lcb) * 0.9995);
  const ac = v3.subVectors(c, a), ab = v4.subVectors(b, a);
  const lac = ac.length();
  const ang = (x: THREE.Vector3, y: THREE.Vector3) => Math.acos(Math.min(1, Math.max(-1, x.dot(y) / Math.max(x.length() * y.length(), 1e-12))));
  const acab0 = ang(ac, ab);
  const ba = new_v(a, b, tmpA), bc = new_v(c, b, tmpB);
  const babc0 = ang(ba, bc);
  const acab1 = Math.acos(Math.min(1, Math.max(-1, (lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat))));
  const babc1 = Math.acos(Math.min(1, Math.max(-1, (lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb))));
  const axis = tmpC.crossVectors(ac, ab);
  if (axis.lengthSq() < 1e-12) axis.set(1, 0, 0);
  axis.normalize();
  // hip: open or close the triangle, then swing the whole leg onto the target
  rotateWorld(up, axis, acab1 - acab0);
  up.updateWorldMatrix(false, false);
  leg.updateWorldMatrix(false, false);
  rotateWorld(leg, axis, babc1 - babc0);
  leg.updateWorldMatrix(false, false);
  foot.updateWorldMatrix(false, false);
  const c2 = tmpA.setFromMatrixPosition(foot.matrixWorld).sub(a);
  const at = tmpB.subVectors(target, a);
  const ax2 = tmpC.crossVectors(c2, at);
  if (ax2.lengthSq() > 1e-16 && lac > 1e-6) {
    const ang2 = ang(c2, at);
    rotateWorld(up, ax2.normalize(), ang2);
    up.updateWorldMatrix(false, false);
    leg.updateWorldMatrix(false, false);
  }
  // foot back to the orientation it had
  leg.getWorldQuaternion(q0).invert();
  foot.quaternion.copy(q0.multiply(q2));
  foot.updateWorldMatrix(false, true);
}
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();
function new_v(p: THREE.Vector3, o: THREE.Vector3, out: THREE.Vector3) { return out.subVectors(p, o); }

/** Rotate a bone about a world-space axis through its own origin. Its parent's world matrix must be current. */
export function rotateWorld(bone: THREE.Object3D, axisWorld: THREE.Vector3, angle: number) {
  if (Math.abs(angle) < 1e-7) return;
  bone.parent!.getWorldQuaternion(q0);
  q1.setFromAxisAngle(axisWorld, angle); // world delta
  // local' = parent^-1 * delta * parent * local
  bone.quaternion.premultiply(q0).premultiply(q1).premultiply(q0.invert());
}
