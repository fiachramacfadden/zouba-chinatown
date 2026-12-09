// What makes the hero look alive: everything that is added after the animation mixer has posed her.
//
//   gait      the crowd's walk clip made hers: the planted foot pinned to the ground (heroGait.ts), a shorter
//             stride, less arm swing, a little sway and lean; walkSpeed() is the speed the game must move her at
//   breath    about fourteen a minute, never two alike; trunk, shoulders, a counter-nod so the head stays level
//   stance    slow weight shifts from foot to foot when she stands (feet stay planted)
//   gaze      a target in the world (or wandering attention): eyes jump there first, the head follows part of the
//             way, the eyes hold the target while the head moves; small fixation jumps; convergence; the upper lid
//             rides down with a lowered gaze; the pupil answers to light
//   blinks    75 ms shut, 35 ms closed, 160 ms open, every two to six seconds, sometimes two together, and with
//             big gaze shifts
//   face      moods (smile, concern ...) eased in and kept slightly moving, and speech (heroSpeech.ts)
//   hands     relaxed curl and slow small movement of the fingers
//
// Rules it keeps: deterministic for a seed (reset(seed), then the same updates give the same frames), no
// allocation per frame, and it never fights other writers: for bones and expression shapes it remembers what it
// last wrote, so it adds to whatever the mixer or other code set and never accumulates on a value nobody refreshed.
// Other code that poses bones after it (a hand closing on a bag handle) should write absolute rotations, or start
// from clipQuaternion().
import * as THREE from 'three';
import type { HeroPerson } from './heroPerson';
import { AUNTIE_GAIT, GaitTable, rotateWorld, soles, solveLeg, type GaitNumbers, type GaitStyle, type Soles } from './heroGait';
import { buildSpeech, SPEECH_CHANNELS, type SpeechOptions, type SpeechTrack } from './heroSpeech';

const DEG = Math.PI / 180;

/** Named faces: expression-shape weights. Shapes are those of tools/people/hero/build_body.py (EXPR). */
export const MOODS: Record<string, Record<string, number>> = {
  rest: {},
  // a real smile reaches the eyes: lids narrow from below, brows ease
  smile: { smile: 0.62, squintL: 0.30, squintR: 0.26, browUpL: 0.06, browUpR: 0.04, lipsPart: 0.05 },
  smileOpen: { smileOpen: 0.75, smile: 0.15, squintL: 0.42, squintR: 0.38, browUpL: 0.10, browUpR: 0.08 },
  concern: { browInnerUp: 1.4, browDown: 0.35, frown: 0.5, squintL: 0.16, squintR: 0.12, press: 0.15, noseWrinkle: 0.15 },
  browsUp: { browUpL: 1.25, browUpR: 1.1, wideL: 0.55, wideR: 0.5, lipsPart: 0.25, jawOpen: 0.07 },
  listening: { smile: 0.14, browInnerUp: 0.10, browUpL: 0.05, browUpR: 0.05 },
  thinking: { press: 0.45, browDown: 0.55, squintL: 0.2, squintR: 0.3, pucker: 0.25 },
  doubt: { browDown: 0.35, browUpL: 0.30, squintR: 0.22, press: 0.20, frown: 0.12 },
};

// every shape this file may write; index = channel
const CH = ['blinkL', 'blinkR', 'squintL', 'squintR', 'wideL', 'wideR', 'browUpL', 'browUpR', 'browInnerUp', 'browDown', 'smile', 'smileOpen', 'frown', 'jawOpen', 'lipsPart',
  'pucker', 'funnel', 'press', 'wide', 'upperUp', 'lowerDown', 'noseWrinkle', 'neckTense'] as const;
const NCH = CH.length;
const chIndex: Record<string, number> = {};
CH.forEach((c, i) => (chIndex[c] = i));
const SPEECH_TO_CH = SPEECH_CHANNELS.map((c) => chIndex[c]);

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(i: number, ch: number) {
  let h = (Math.imul(i, 374761393) + Math.imul(ch, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Smooth noise, -1..1, about one feature per unit of t; a different curve for every channel. */
function noise(t: number, ch: number) {
  const i = Math.floor(t), f = t - i;
  const u = f * f * (3 - 2 * f);
  return (hash(i, ch) * (1 - u) + hash(i + 1, ch) * u) * 2 - 1;
}
function smooth(x: number) {
  const t = x < 0 ? 0 : x > 1 ? 1 : x;
  return t * t * (3 - 2 * t);
}
/** Lid closure 0..1 at a time (seconds) into a blink: fast down, a short hold, slower up. */
export function blinkCurve(t: number) {
  if (t <= 0 || t >= BLINK_LEN) return 0;
  if (t < BLINK_CLOSE) { const x = t / BLINK_CLOSE; return x * x * (3 - 2 * x); }
  if (t < BLINK_CLOSE + BLINK_HOLD) return 1;
  const x = (t - BLINK_CLOSE - BLINK_HOLD) / BLINK_OPEN;
  return 1 - Math.pow(x, 0.75) * (2 - Math.pow(x, 0.75)); // quick at first, settling
}
export const BLINK_CLOSE = 0.075, BLINK_HOLD = 0.035, BLINK_OPEN = 0.16, BLINK_LEN = BLINK_CLOSE + BLINK_HOLD + BLINK_OPEN;

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _t0 = new THREE.Vector3(), _t1 = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _m3 = new THREE.Matrix3();
const UP = new THREE.Vector3(0, 1, 0);

interface Spring { x: number; v: number }
function springTo(s: Spring, target: number, omega: number, dt: number) {
  // critically damped, exact for any dt
  const e = Math.exp(-omega * dt);
  const d = s.x - target;
  const tmp = (s.v + omega * d) * dt;
  s.v = (s.v - omega * tmp) * e;
  s.x = target + (d + tmp) * e;
}

export interface LifeShotFlags {
  /** false switches life off for the shot. */
  life?: boolean;
  seed?: number;
  /** Seconds to run (steps of 1/60 s) before the frame, after everything below has been set. */
  sim?: number;
  /** World point to look at, or 'camera'. `face: true` makes her read it as a face (eyes, mouth, eyes). */
  gaze?: [number, number, number] | 'camera' | null;
  face?: boolean;
  /** Hold the eyes exactly on the target (no fixation jumps): for stills that must show a direction. */
  steady?: boolean;
  mood?: string | Record<string, number>;
  moodAmount?: number;
  /** A line of pinyin, and the time into it of this frame. */
  say?: string;
  sayT?: number;
  rate?: number;
  /** Seconds into a blink (the scheduler is held off). */
  blink?: number;
  /** 0 dark .. 1 sunlight. */
  light?: number;
  /** Show marks on the ground that move at walkSpeed (to see that the planted foot does not slide). */
  floor?: boolean;
  gait?: Partial<GaitStyle>;
  /** Measure the gait (clip numbers and what is left after the foot lock) into window.__heroMotion. */
  measure?: boolean;
}

export class HeroLife {
  enabled = true;
  /** How she walks the shared clips. */
  gait: GaitStyle = { ...AUNTIE_GAIT };
  /** Breaths per minute at rest. */
  breathRate = 14;
  breathDepth = 1;
  /** Blinks: mean seconds between them. */
  blinkEvery = 3.8;
  /** Share of a gaze shift the head takes (the eyes do the rest). */
  headShare = 0.55;
  /** Leave a hand's fingers alone (something else poses them). */
  handBusy = { L: false, R: false };
  handRelax = 1;
  /** 0..1, set by the game when it plays recorded speech (jaw follows loudness). */
  voiceLevel = 0;

  private rand = mulberry(1);
  private seed = 1;
  private time = 0;
  // --- pose layer
  private bones: THREE.Bone[] = [];
  private baseQ = new Float32Array(0);
  private writQ = new Float32Array(0);
  private written = false;
  private root: THREE.Bone;
  private basePos = new THREE.Vector3();
  private writPos = new THREE.Vector3();
  private bi: Record<string, number> = {};
  // --- shapes
  private slots: { inf: number[]; idx: number; ch: number }[] = [];
  private slotN = -1;
  private lastW = new Float64Array(0);
  private applied = new Float64Array(0);
  private val = new Float32Array(NCH);
  private rest = new Float32Array(NCH);
  // --- gait
  private tables = new Map<string, GaitTable>();
  private soleDef: Soles;
  private legs: { up: THREE.Bone; leg: THREE.Bone; foot: THREE.Bone }[];
  private ankle = [new THREE.Vector3(), new THREE.Vector3()];
  private floor: THREE.Group | null = null;
  // --- breath
  private breathPhase = 0;
  private breathPeriod = 4.3;
  private breathAmp = 1;
  private breath = 0;
  // --- stance
  private shift: Spring = { x: 0, v: 0 };
  private shiftTarget = 0;
  private shiftNext = 4;
  // --- gaze
  private gazeTarget: THREE.Vector3 | null = null;
  private gazePoint = new THREE.Vector3();
  private gazeIsFace = false;
  private gazeSteady = false;
  private fixNext = 0;
  private fixOff = new THREE.Vector3();
  private avert = 0;
  private wantYaw = 0;
  private wantPitch = 0;
  private wantDist = 3;
  private eyeYaw = 0; // eye direction in her body's frame (what the saccade system holds)
  private eyePitch = 0;
  private sacFromY = 0; private sacFromP = 0; private sacToY = 0; private sacToP = 0; private sacT = 1; private sacLen = 0.04;
  private microNext = 0.6; private microY = 0; private microP = 0;
  private headYaw: Spring = { x: 0, v: 0 };
  private headPitch: Spring = { x: 0, v: 0 };
  private headRoll: Spring = { x: 0, v: 0 };
  private rollTarget = 0;
  private headTy = 0;
  private headTp = 0;
  private pupil = 0.3;
  private light = 0.6;
  private inHeadPitch = 0;
  // --- blink
  private blinkT = -1; // seconds into the current blink, < 0 none
  private blinkNext = 2.5;
  private blinkAgain = false;
  private blinkDepth = 1;
  private blinkHold = -1; // workshop: frozen blink time
  // --- face
  private mood = new Float32Array(NCH);
  private moodS: Spring[] = Array.from({ length: NCH }, () => ({ x: 0, v: 0 }));
  private moodAmount = 1;
  private track: SpeechTrack | null = null;
  private sayT = 0;
  private sayHold = false;
  private mouth = new Float32Array(SPEECH_CHANNELS.length);
  private voice: Spring = { x: 0, v: 0 };
  /** Called with the index of each syllable as it starts (subtitles, karaoke highlighting). */
  onSyllable: ((index: number, text: string) => void) | null = null;
  private sylLast = -1;
  // --- hands
  private fingers: { bone: number; axis: THREE.Vector3; curl: number; side: 'L' | 'R'; k: number }[] = [];

  constructor(readonly hero: HeroPerson) {
    this.root = hero.bones.get('Bip01')!;
    this.soleDef = soles(hero);
    this.bones = hero.skeleton.bones.filter((b) => !b.name.startsWith('HeroEye'));
    this.bones.forEach((b, i) => (this.bi[b.name] = i));
    this.baseQ = new Float32Array(4 * this.bones.length);
    this.writQ = new Float32Array(4 * this.bones.length);
    this.legs = (['Left', 'Right'] as const).map((S) => ({ up: hero.bones.get(`${S}UpLeg`)!, leg: hero.bones.get(`${S}Leg`)!, foot: hero.bones.get(`${S}Foot`)! }));
    for (const [k, v] of Object.entries(hero.info.rest ?? {})) if (chIndex[k] !== undefined) this.rest[chIndex[k]] = v;
    this.setupFingers();
    this.reset(1);
  }

  // ------------------------------------------------------------------------------------------- public

  /** Start again from a seed: same seed and same updates, same frames. */
  reset(seed = 1) {
    this.unapply();
    this.seed = seed;
    this.rand = mulberry(seed * 7919 + 13);
    this.time = 0;
    this.breathPhase = this.rand();
    this.newBreath();
    this.shift.x = this.shift.v = 0; this.shiftTarget = 0; this.shiftNext = 3 + this.rand() * 5;
    this.fixNext = 0; this.fixOff.set(0, 0, 0); this.avert = 0;
    this.eyeYaw = this.eyePitch = 0; this.sacT = 1; this.microNext = 0.4 + this.rand() * 0.6; this.microY = this.microP = 0;
    this.headYaw.x = this.headYaw.v = this.headPitch.x = this.headPitch.v = this.headRoll.x = this.headRoll.v = 0;
    this.rollTarget = 0;
    this.blinkT = -1; this.blinkNext = 1.2 + this.rand() * 3; this.blinkAgain = false; this.blinkHold = -1;
    for (const s of this.moodS) s.x = s.v = 0;
    this.sayT = 0; this.sylLast = -1; this.voice.x = this.voice.v = 0;
    this.pupil = 0.5 - 0.24 * this.light;
  }

  /** Look at a point in the world (kept by reference: move it and she follows), or null to let her attention wander. */
  lookAt(target: THREE.Vector3 | null, opts: { face?: boolean; steady?: boolean } = {}) {
    this.gazeTarget = target;
    this.gazeIsFace = !!opts.face;
    this.gazeSteady = !!opts.steady;
    this.fixNext = 0;
  }

  /** A named face from MOODS or explicit shape weights; eased in over about a third of a second. */
  setMood(mood: string | Record<string, number>, amount = 1) {
    const w = typeof mood === 'string' ? MOODS[mood] ?? {} : mood;
    this.mood.fill(0);
    for (const k in w) if (chIndex[k] !== undefined) this.mood[chIndex[k]] = w[k];
    this.moodAmount = amount;
    this.rollTarget = mood === 'listening' ? 4 * DEG : mood === 'doubt' ? -3 * DEG : mood === 'thinking' ? 2.5 * DEG : 0;
  }

  /** Speak a line of pinyin ('ni3 hao3, chi1 bao3 le ma?'). Returns its length in seconds. */
  say(text: string, opts: SpeechOptions = {}): number {
    this.track = buildSpeech(text, opts);
    this.sayT = 0;
    this.sylLast = -1;
    this.sayHold = false;
    return this.track.duration;
  }
  stopSpeaking() { this.track = null; }
  get speaking() { return !!this.track && this.sayT < this.track.duration; }
  /** The line being spoken (syllable times for subtitles), or null. */
  get speech() { return this.track; }

  /** Light level for the pupils: 0 dark, 1 full sun. */
  setLight(level: number) { this.light = Math.min(1, Math.max(0, level)); }

  /** Blink now. */
  blink() { if (this.blinkT < 0) { this.blinkT = 0; this.blinkDepth = 1; } }

  /** The gait numbers of a clip on her skeleton (measured once, then kept). */
  gaitNumbers(clip = 'walk'): GaitNumbers | null { return this.table(clip)?.numbers ?? null; }

  /** Metres per second the game must move her at while `clip` plays so her planted foot stays where it is. */
  walkSpeed(clip = 'walk'): number {
    const t = this.table(clip);
    return t ? t.speed(this.gait) : 0;
  }

  /** The rotation the mixer gave a bone this frame, before anything here was added. */
  clipQuaternion(bone: string, out: THREE.Quaternion): THREE.Quaternion {
    const i = this.bi[bone];
    if (i === undefined || !this.written) return out.copy(this.hero.bones.get(bone)?.quaternion ?? out);
    return out.fromArray(this.baseQ, 4 * i);
  }

  // ------------------------------------------------------------------------------------------- update

  update(dt: number) {
    if (!this.enabled) { this.unapply(); return; }
    const hero = this.hero;
    this.time += dt;
    this.begin();
    const cur = (hero as unknown as { current: THREE.AnimationAction | null }).current;
    const clipName = cur ? cur.getClip().name : '';
    const tab = cur && (clipName === 'walk' || clipName === 'jog') ? this.table(clipName) : null;
    const walking = tab ? cur!.getEffectiveWeight() : 0;
    if (cur) cur.timeScale = tab ? this.gait.cadence : 1;
    const phase = tab ? cur!.time / tab.clip.duration : 0;
    const group = hero.group;
    group.updateWorldMatrix(true, false);
    this.root.parent!.updateWorldMatrix(true, false);
    // hero-space directions in the world, and world -> the root bone's parent (centimetres)
    group.getWorldQuaternion(_q2);
    const right = _t0.set(1, 0, 0).applyQuaternion(_q2);
    const fwd = _t1.set(0, 0, 1).applyQuaternion(_q2);
    _m3.setFromMatrix4(_m.copy(this.root.parent!.matrixWorld).invert());

    // ---- breath
    this.stepBreath(dt, walking);
    const b = this.breath * this.breathDepth * (1 - 0.45 * walking);
    // ---- stance: weight from foot to foot while standing
    this.shiftNext -= dt;
    if (this.shiftNext <= 0) {
      const r = this.rand();
      this.shiftTarget = r < 0.42 ? -1 : r < 0.84 ? 1 : 0;
      if (this.shiftTarget !== 0 && this.rand() < 0.3) this.shiftTarget *= 0.5;
      this.shiftNext = 5 + this.rand() * 9;
    }
    springTo(this.shift, walking > 0.5 ? 0 : this.shiftTarget, 2.2, dt);
    const sh = this.shift.x * (1 - walking);

    // ---- trunk: sole height, lean, sway, shift
    const gs = this.gait;
    const lock = clipName === 'walk' ? gs.footLock : 0; // the jog has a flight phase: its feet are left as recorded
    if (gs.sole) this.root.position.y += _v.set(0, gs.sole, 0).applyMatrix3(_m3).y;
    this.root.updateWorldMatrix(false, true);
    const needLegs = walking > 0 || Math.abs(sh) > 1e-4;
    if (needLegs) {
      for (let s = 0; s < 2; s++) {
        this.ankle[s].setFromMatrixPosition(this.legs[s].foot.matrixWorld);
        if (tab) {
          tab.correction(s as 0 | 1, phase, gs.stride, lock, _v).multiplyScalar(walking);
          this.ankle[s].addScaledVector(right, _v.x).addScaledVector(UP, _v.y).addScaledVector(fwd, _v.z);
        }
      }
    }
    let dx = sh * 0.019, dy = -Math.abs(sh) * 0.004;
    if (tab) { dx += tab.sway(phase) * (gs.sway / 0.012) * walking; dy += tab.hip(phase) * lock * walking; } // the clip's own side-to-side, made a little more
    if (dx || dy) {
      _v.copy(right).multiplyScalar(dx).addScaledVector(UP, dy).applyMatrix3(_m3);
      this.root.position.add(_v);
    }
    const spine = this.bone('Spine'), spine1 = this.bone('Spine1'), spine2 = this.bone('Spine2'), neck = this.bone('Neck'), head = this.bone('Head'), pelvis = this.bone('Pelvis');
    this.root.updateWorldMatrix(false, false);
    pelvis.updateWorldMatrix(false, false);
    // hips drop toward the free leg, the trunk leans back over the standing one
    if (sh) rotateWorld(pelvis, fwd, sh * 2.2 * DEG);
    pelvis.updateWorldMatrix(false, false);
    rotateWorld(spine, right, gs.lean * walking - 0.35 * DEG * b);
    if (sh) rotateWorld(spine, fwd, -sh * 2.6 * DEG);
    spine.updateWorldMatrix(false, false);
    rotateWorld(spine1, right, -0.55 * DEG * b);
    spine1.updateWorldMatrix(false, false);
    rotateWorld(spine2, right, -0.5 * DEG * b);
    if (sh) rotateWorld(spine2, fwd, -sh * 0.8 * DEG);
    spine2.updateWorldMatrix(false, false);
    // shoulders rise with the breath; arms swing less than the clip's
    const shL = this.bone('LeftShoulder'), shR = this.bone('RightShoulder');
    rotateWorld(shL, fwd, 1.0 * DEG * b);
    rotateWorld(shR, fwd, -1.0 * DEG * b);
    if (tab && walking > 0) {
      this.damp('LeftShoulder', tab, 1 - (1 - gs.armSwingL) * walking);
      this.damp('LeftArm', tab, 1 - (1 - gs.armSwingL) * walking);
      this.damp('LeftForeArm', tab, 1 - (1 - gs.armSwingL) * walking);
      this.damp('RightShoulder', tab, 1 - (1 - gs.armSwingR) * walking);
      this.damp('RightArm', tab, 1 - (1 - gs.armSwingR) * walking);
      this.damp('RightForeArm', tab, 1 - (1 - gs.armSwingR) * walking);
    }
    if (needLegs) {
      for (let s = 0; s < 2; s++) {
        const L = this.legs[s];
        L.up.updateWorldMatrix(true, false);
        L.leg.updateWorldMatrix(false, false);
        L.foot.updateWorldMatrix(false, false);
        solveLeg(L.up, L.leg, L.foot, this.ankle[s]);
      }
    }

    // ---- face first (speech energy feeds the head), then gaze and head
    this.val.fill(0);
    const energy = this.stepSpeech(dt);
    this.stepMood(dt);
    this.stepGaze(dt, energy);
    // head: gaze share, nods with the voice, a slow drift so it is never frozen
    const t = this.time;
    const drift = 1 - 0.5 * walking;
    const hy = this.headYaw.x + noise(t * 0.23, 11) * 1.1 * DEG * drift;
    const hp = this.headPitch.x + noise(t * 0.19, 12) * 0.8 * DEG * drift + 0.9 * DEG * b * -1 - energy * 1.2 * DEG * (0.5 + 0.5 * noise(t * 2.1, 13));
    const hr = this.headRoll.x + noise(t * 0.17, 14) * 0.9 * DEG * drift;
    neck.updateWorldMatrix(true, false);
    rotateWorld(neck, UP, hy * 0.4);
    rotateWorld(neck, right, -hp * 0.4);
    neck.updateWorldMatrix(false, false);
    rotateWorld(head, UP, hy * 0.6);
    rotateWorld(head, right, -hp * 0.6);
    rotateWorld(head, fwd, hr);
    head.updateWorldMatrix(false, true);
    this.aimEyes();
    this.stepBlink(dt);
    this.stepHands();
    this.writeShapes();
    this.end();
  }

  // ------------------------------------------------------------------------------------------- pose layer

  private bone(n: string) { return this.bones[this.bi[n]]; }

  /** Start of a frame: a bone nobody has touched since our last write goes back to its clip value. */
  private begin() {
    const n = this.bones.length, B = this.baseQ, W = this.writQ;
    for (let i = 0; i < n; i++) {
      const q = this.bones[i].quaternion, o = 4 * i;
      if (this.written && q.x === W[o] && q.y === W[o + 1] && q.z === W[o + 2] && q.w === W[o + 3]) q.set(B[o], B[o + 1], B[o + 2], B[o + 3]);
      else { B[o] = q.x; B[o + 1] = q.y; B[o + 2] = q.z; B[o + 3] = q.w; }
    }
    const p = this.root.position;
    if (this.written && p.equals(this.writPos)) p.copy(this.basePos);
    else this.basePos.copy(p);
  }
  private end() {
    const n = this.bones.length, W = this.writQ;
    for (let i = 0; i < n; i++) {
      const q = this.bones[i].quaternion, o = 4 * i;
      // through Float32 so the comparison next frame is exact
      W[o] = q.x; W[o + 1] = q.y; W[o + 2] = q.z; W[o + 3] = q.w;
      q.set(W[o], W[o + 1], W[o + 2], W[o + 3]);
    }
    this.writPos.copy(this.root.position);
    this.written = true;
  }
  /** Take back everything this file has written (bones and shapes). */
  private unapply() {
    if (this.written) {
      const n = this.bones.length, B = this.baseQ, W = this.writQ;
      for (let i = 0; i < n; i++) {
        const q = this.bones[i].quaternion, o = 4 * i;
        if (q.x === W[o] && q.y === W[o + 1] && q.z === W[o + 2] && q.w === W[o + 3]) q.set(B[o], B[o + 1], B[o + 2], B[o + 3]);
      }
      if (this.root.position.equals(this.writPos)) this.root.position.copy(this.basePos);
      this.written = false;
    }
    for (let k = 0; k < this.slots.length; k++) {
      const s = this.slots[k];
      if (s.inf[s.idx] === this.lastW[k]) s.inf[s.idx] -= this.applied[k];
      this.applied[k] = 0;
      this.lastW[k] = NaN;
    }
  }

  // ------------------------------------------------------------------------------------------- shapes

  private bindShapes() {
    if (this.slotN === this.hero.meshes.length) return;
    this.unapplyShapesOnly();
    this.slots.length = 0;
    for (const m of this.hero.meshes) {
      if (!m.morphTargetDictionary || !m.morphTargetInfluences) continue;
      for (let c = 0; c < NCH; c++) {
        const idx = m.morphTargetDictionary[CH[c]];
        if (idx !== undefined) this.slots.push({ inf: m.morphTargetInfluences, idx, ch: c });
      }
    }
    this.lastW = new Float64Array(this.slots.length).fill(NaN);
    this.applied = new Float64Array(this.slots.length);
    this.slotN = this.hero.meshes.length;
  }
  private unapplyShapesOnly() {
    for (let k = 0; k < this.slots.length; k++) {
      const s = this.slots[k];
      if (s.inf[s.idx] === this.lastW[k]) s.inf[s.idx] -= this.applied[k];
    }
  }
  /** Add this frame's shape values on top of whatever is set (rest face, the game's own expression). */
  private writeShapes() {
    this.bindShapes();
    const val = this.val;
    for (let k = 0; k < this.slots.length; k++) {
      const s = this.slots[k];
      const cur = s.inf[s.idx];
      const base = cur === this.lastW[k] ? cur - this.applied[k] : cur;
      let v = val[s.ch];
      // lids cannot close past shut
      if (s.ch < 2 && base + v > 1) v = 1 - base;
      s.inf[s.idx] = base + v;
      this.applied[k] = v;
      this.lastW[k] = s.inf[s.idx];
    }
  }

  // ------------------------------------------------------------------------------------------- gait

  private table(clip: string): GaitTable | null {
    let t = this.tables.get(clip);
    if (!t) {
      const c = this.hero.clips.get(clip);
      if (!c) return null;
      // the table is measured on the clip alone: take our own additions off the bones while it is sampled
      t = new GaitTable(this.hero, c, this.soleDef);
      this.tables.set(clip, t);
    }
    return t;
  }

  /** Pull an arm bone toward its mean over the cycle (k = 1 leaves the clip's swing, 0 holds the arm still). */
  private damp(name: string, tab: GaitTable, k: number) {
    if (k >= 0.999) return;
    const mean = tab.armMean.get(name);
    if (!mean) return;
    const i = this.bi[name];
    // work from the clip value: the shoulder may already carry the breath
    _q.fromArray(this.baseQ, 4 * i);
    const bq = this.bones[i].quaternion;
    // delta = own additions so far (q = add * base, both in the parent frame)
    _q2.copy(_q).invert().premultiply(bq); // add = q * base^-1
    _q.slerp(mean, 1 - k);
    bq.copy(_q).premultiply(_q2);
  }

  // ------------------------------------------------------------------------------------------- breath

  private newBreath() {
    this.breathPeriod = (60 / this.breathRate) * (1 + 0.16 * (this.rand() * 2 - 1));
    this.breathAmp = 1 + 0.28 * (this.rand() * 2 - 1);
    if (this.rand() < 0.06) { this.breathAmp *= 1.7; this.breathPeriod *= 1.35; } // now and then a deeper one
  }
  private stepBreath(dt: number, walking: number) {
    this.breathPhase += (dt / this.breathPeriod) * (1 + 0.5 * walking);
    if (this.breathPhase >= 1) { this.breathPhase -= 1; this.newBreath(); }
    const p = this.breathPhase;
    // in over 38 % of the cycle, out over 45 %, then a rest before the next
    const x = p < 0.38 ? smooth(p / 0.38) : p < 0.83 ? 1 - smooth((p - 0.38) / 0.45) : 0;
    this.breath = x * this.breathAmp;
  }
  /** 0 breathed out .. about 1 breathed in (for cloth or a chest shape to follow). */
  get breathLevel() { return this.breath; }

  // ------------------------------------------------------------------------------------------- face

  private stepSpeech(dt: number): number {
    let energy = 0;
    const tr = this.track;
    springTo(this.voice, this.voiceLevel, 28, dt);
    const amp = this.voice.x;
    if (tr) {
      if (!this.sayHold) this.sayT += dt;
      if (this.sayT >= tr.duration + 0.05 && !this.sayHold) { this.track = null; if (this.rand() < 0.6) this.blinkNext = Math.min(this.blinkNext, 0.15); return 0; }
      tr.sample(this.sayT, this.mouth);
      const loud = this.voiceLevel > 0 ? 0.55 + 0.9 * amp : 1;
      for (let i = 0; i < this.mouth.length; i++) this.val[SPEECH_TO_CH[i]] += this.mouth[i] * (i === 0 ? loud : 1);
      energy = tr.energy(this.sayT);
      const si = tr.syllableAt(this.sayT);
      if (si !== this.sylLast && si >= 0) { this.sylLast = si; this.onSyllable?.(si, tr.syllables[si].text); }
      // a question lifts the brows over its last two syllables
      if (tr.question >= 0) {
        const q = smooth((this.sayT - (tr.question - 0.55)) / 0.25) * (1 - smooth((this.sayT - tr.question - 0.1) / 0.5));
        this.val[chIndex.browUpL] += 0.30 * q; this.val[chIndex.browUpR] += 0.26 * q; this.val[chIndex.wideL] += 0.08 * q; this.val[chIndex.wideR] += 0.08 * q;
      }
    } else if (amp > 0.01) {
      // recorded voice with no text: the jaw follows loudness, the lips wander between spread and round
      const t = this.time;
      this.val[chIndex.jawOpen] += 0.42 * amp;
      this.val[chIndex.lipsPart] += 0.40 * Math.min(1, amp * 1.6);
      this.val[chIndex.wide] += 0.22 * amp * Math.max(0, noise(t * 5.3, 31));
      this.val[chIndex.funnel] += 0.30 * amp * Math.max(0, noise(t * 4.1, 32));
      this.val[chIndex.pucker] += 0.18 * amp * Math.max(0, noise(t * 3.7, 33));
      energy = amp;
    }
    return energy;
  }

  private stepMood(dt: number) {
    const t = this.time;
    for (let c = 0; c < NCH; c++) {
      const s = this.moodS[c];
      const target = this.mood[c] * this.moodAmount;
      if (target === 0 && s.x === 0 && s.v === 0) continue;
      // faces arrive quicker than they leave
      springTo(s, target, target > s.x ? 9 : 5.5, dt);
      if (Math.abs(s.x) < 1e-5 && target === 0) { s.x = s.v = 0; continue; }
      // a held expression breathes: a few per cent, slowly, each shape on its own
      this.val[c] += s.x * (1 + 0.07 * noise(t * 0.6, 40 + c) + 0.03 * noise(t * 2.3, 70 + c));
    }
  }

  // ------------------------------------------------------------------------------------------- gaze

  private stepGaze(dt: number, energy: number) {
    const hero = this.hero;
    const t = this.time;
    // where attention is
    this.fixNext -= dt;
    if (this.gazeTarget) {
      if (this.fixNext <= 0 && !this.gazeSteady) {
        const r = this.rand();
        this.avert = 0;
        if (this.gazeIsFace) {
          // eye, eye, mouth: how people read a face; and now and then away, more often while talking
          const away = this.speaking ? 0.22 : 0.08;
          if (r < away) { this.avert = 1; this.fixOff.set((this.rand() < 0.5 ? -1 : 1) * (0.25 + 0.3 * this.rand()), -0.1 - 0.25 * this.rand(), 0); this.fixNext = 0.35 + 0.7 * this.rand(); }
          else if (r < away + 0.36) { this.fixOff.set(-0.031, 0.0, 0); this.fixNext = 0.5 + 1.6 * this.rand(); }
          else if (r < away + 0.72) { this.fixOff.set(0.031, 0.0, 0); this.fixNext = 0.5 + 1.6 * this.rand(); }
          else { this.fixOff.set(0, -0.065, 0); this.fixNext = 0.3 + 0.7 * this.rand(); }
        } else { this.fixOff.set((this.rand() - 0.5) * 0.04, (this.rand() - 0.5) * 0.04, 0); this.fixNext = 0.6 + 2 * this.rand(); }
      }
      if (this.gazeSteady) this.fixOff.set(0, 0, 0);
      // offsets are in the target's plane as she sees it: her right is the target's left
      hero.group.getWorldQuaternion(_q);
      _v.copy(this.fixOff).applyQuaternion(_q);
      this.gazePoint.copy(this.gazeTarget).add(_v);
      // direction from between the eyes, in her body's frame
      const eL = hero.bones.get('HeroEyeL'), eR = hero.bones.get('HeroEyeR');
      if (eL && eR) _v2.setFromMatrixPosition(eL.matrixWorld).add(_v3.setFromMatrixPosition(eR.matrixWorld)).multiplyScalar(0.5);
      else _v2.setFromMatrixPosition(this.bone('Head').matrixWorld);
      _v.copy(this.gazePoint).sub(_v2);
      this.wantDist = _v.length();
      _v.applyQuaternion(_q.invert());
      this.wantYaw = Math.atan2(_v.x, _v.z);
      this.wantPitch = Math.atan2(_v.y, Math.hypot(_v.x, _v.z));
    } else if (this.fixNext <= 0) {
      // nothing in particular: mostly ahead and a little down, sometimes a real glance to the side
      const r = this.rand();
      const big = r < 0.14;
      const g = (this.rand() + this.rand() + this.rand() - 1.5) / 1.5; // roughly normal, -1..1
      this.wantYaw = g * (big ? 38 : 11) * DEG;
      this.wantPitch = (-4 + (this.rand() * 2 - 1) * (big ? 9 : 6)) * DEG;
      this.wantDist = 2 + 6 * this.rand();
      this.fixNext = big ? 0.7 + 1.2 * this.rand() : 0.9 + 2.8 * this.rand();
    }
    // the eyes: jump when the wanted direction has moved far enough from where they point
    const ey = this.sacT < 1 ? this.sacToY : this.eyeYaw, ep = this.sacT < 1 ? this.sacToP : this.eyePitch;
    const err = Math.hypot(this.wantYaw - ey, this.wantPitch - ep);
    if (err > (this.gazeSteady ? 0.002 : 0.6 * DEG) && this.sacT >= 1) {
      this.sacFromY = this.eyeYaw; this.sacFromP = this.eyePitch; this.sacToY = this.wantYaw; this.sacToP = this.wantPitch;
      this.sacLen = 0.022 + 0.0024 * (err / DEG);
      this.sacT = 0;
      // big shifts come with a blink more often than not
      if (err > 22 * DEG && this.blinkT < 0 && this.rand() < 0.7) { this.blinkT = 0; this.blinkDepth = 1; }
    }
    if (this.sacT < 1) {
      this.sacT = Math.min(1, this.sacT + dt / this.sacLen);
      const k = smooth(this.sacT);
      this.eyeYaw = this.sacFromY + (this.sacToY - this.sacFromY) * k;
      this.eyePitch = this.sacFromP + (this.sacToP - this.sacFromP) * k;
    }
    // fixation is never still: small jumps a few times a second and a slow drift between them
    this.microNext -= dt;
    if (this.microNext <= 0) {
      this.microY = (this.rand() - 0.5) * 0.5 * DEG; this.microP = (this.rand() - 0.5) * 0.35 * DEG;
      this.microNext = 0.35 + 0.9 * this.rand();
    }
    // the head takes part of any shift beyond a few degrees, late and slowly
    const dead = 4 * DEG;
    const share = this.headShare * (this.avert ? 0.25 : 1);
    const ty = Math.sign(this.wantYaw) * Math.max(0, Math.abs(this.wantYaw) - dead) * share;
    // looking up is mostly the head's work (the brow is in the way); looking down mostly the eyes'
    const tp = Math.sign(this.wantPitch) * Math.max(0, Math.abs(this.wantPitch) - dead) * (this.wantPitch > 0 ? Math.max(share, 0.8) : share * 0.8);
    this.headTy = Math.max(-60 * DEG, Math.min(60 * DEG, ty));
    this.headTp = Math.max(-28 * DEG, Math.min(30 * DEG, tp));
    springTo(this.headYaw, this.headTy, 6.5, dt);
    springTo(this.headPitch, this.headTp, 6.5, dt);
    springTo(this.headRoll, this.rollTarget + 0.06 * this.headYaw.x, 4, dt);
    // pupils: quick to close, slow to open, never quite still
    const want = 0.5 - 0.24 * this.light + 0.02 * Math.min(1, this.moodS[chIndex.smile].x * 2) + 0.012 * noise(t * 0.7, 21) + 0.01 * energy;
    this.pupil += (want - this.pupil) * (1 - Math.exp(-dt / (want < this.pupil ? 0.22 : 1.1)));
  }

  /** Turn the eyeballs so they point along the held gaze direction whatever the head is doing. */
  private aimEyes() {
    const hero = this.hero;
    const eyes = hero.eyes;
    if (!eyes) return;
    const eL = hero.bones.get('HeroEyeL');
    if (!eL) return;
    const steady = this.gazeSteady ? 0 : 1;
    const y = this.eyeYaw + (this.microY + 0.08 * DEG * noise(this.time * 1.3, 22)) * steady;
    const p = this.eyePitch + (this.microP + 0.06 * DEG * noise(this.time * 1.1, 23)) * steady;
    // body-frame direction -> world -> the eye bones' frame (they ride on the head)
    hero.group.getWorldQuaternion(_q);
    _v.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).applyQuaternion(_q);
    eL.getWorldQuaternion(_q).invert();
    _v.applyQuaternion(_q);
    let yaw = Math.atan2(_v.x, _v.z), pitch = Math.atan2(_v.y, Math.hypot(_v.x, _v.z));
    yaw = Math.max(-38 * DEG, Math.min(38 * DEG, yaw));
    pitch = Math.max(-30 * DEG, Math.min(13 * DEG, pitch)); // the lids give little room above
    this.inHeadPitch = pitch;
    const conv = Math.atan2(0.0295, Math.max(0.12, this.wantDist));
    eyes.look(yaw, pitch, conv);
    eyes.setPupil(this.pupil);
  }

  // ------------------------------------------------------------------------------------------- blink

  private stepBlink(dt: number) {
    let c = 0;
    if (this.blinkHold >= 0) c = blinkCurve(this.blinkHold);
    else {
      this.blinkNext -= dt;
      if (this.blinkT < 0 && this.blinkNext <= 0) {
        this.blinkT = 0;
        this.blinkDepth = this.rand() < 0.18 ? 0.72 + 0.15 * this.rand() : 1; // some blinks do not quite close
        this.blinkAgain = this.rand() < 0.12;
      }
      if (this.blinkT >= 0) {
        c = blinkCurve(this.blinkT) * this.blinkDepth;
        this.blinkT += dt;
        if (this.blinkT >= BLINK_LEN) {
          this.blinkT = -1;
          // two to six seconds apart, more often while she talks; sometimes a second one straight after
          const u = this.rand();
          const gap = this.blinkEvery * (0.5 + 1.1 * u * u + 0.25 * this.rand()) * (this.speaking ? 0.7 : 1);
          this.blinkNext = this.blinkAgain ? 0.09 + 0.1 * this.rand() : gap;
          this.blinkAgain = false;
        }
      }
    }
    // the lids ride with the gaze: down with a lowered look, up and wide with a raised one
    const down = Math.max(0, -this.inHeadPitch) / (30 * DEG), up = Math.max(0, this.inHeadPitch) / (22 * DEG);
    const follow = 0.50 * Math.min(1, down);
    const v = this.val;
    const rL = this.rest[0], rR = this.rest[1];
    // the right lid trails the left by a few milliseconds' worth
    const cR = this.blinkHold >= 0 ? c : this.blinkT >= 0 ? blinkCurve(this.blinkT - dt - 0.006) * this.blinkDepth : 0;
    const closeL = Math.max(c, follow), closeR = Math.max(cR, follow);
    v[0] += (1 - rL) * closeL;
    v[1] += (1 - rR) * closeR;
    v[chIndex.wideL] += 0.45 * up * (1 - c); v[chIndex.wideR] += 0.45 * up * (1 - c);
    v[chIndex.browUpL] += 0.12 * up; v[chIndex.browUpR] += 0.12 * up;
    // a blink is more than the lid: the lower lid and brow come in a little
    v[chIndex.squintL] += 0.18 * c; v[chIndex.squintR] += 0.18 * cR; v[chIndex.browDown] += 0.05 * c;
    this.hero.eyes?.setLids(Math.max(0, 1 - (rL + (1 - rL) * closeL) - 0.5 * this.moodS[chIndex.squintL].x));
  }

  // ------------------------------------------------------------------------------------------- hands

  private setupFingers() {
    const sk = this.hero.skeleton;
    const world = (i: number) => _m.copy(sk.boneInverses[i]).invert();
    const pos = (n: string) => new THREE.Vector3().setFromMatrixPosition(world(sk.bones.findIndex((b) => b.name === n)));
    for (const S of ['L', 'R'] as const) {
      if (sk.bones.findIndex((b) => b.name === `Bip01_${S}_Finger1`) < 0) continue;
      // the palm's normal: across the knuckles and along the hand, pointing out of the palm (the thumb sits on that side)
      const hw = pos(S === 'L' ? 'LeftHand' : 'RightHand'), pi = pos(`Bip01_${S}_Finger1`), pp = pos(`Bip01_${S}_Finger4`), th = pos(`Bip01_${S}_Finger02`);
      const across = pp.clone().sub(pi).normalize();
      const palm = pi.clone().add(pp).multiplyScalar(0.5).sub(hw).cross(across).normalize();
      const mid = pi.clone().add(pp).multiplyScalar(0.5).add(hw).multiplyScalar(0.5);
      if (palm.dot(th.clone().sub(mid)) > 0) palm.negate(); // (in the bind pose the thumb's tip lies behind the plane of the knuckles)
      for (let f = 0; f < 5; f++) {
        const ids = [0, 1, 2].map((s) => sk.bones.findIndex((b) => b.name === `Bip01_${S}_Finger${f}${s ? s : ''}`));
        if (ids.some((i) => i < 0)) continue;
        const p = ids.map((i) => new THREE.Vector3().setFromMatrixPosition(world(i)));
        const d1 = p[1].clone().sub(p[0]).normalize();
        // fingers curl toward the palm; the thumb closes across it, toward the little finger
        const axis = f === 0 ? d1.clone().cross(across.clone().multiplyScalar(0.7).add(palm.clone().multiplyScalar(0.5))) : d1.clone().cross(palm);
        axis.normalize();
        ids.forEach((i, s) => {
          const wq = new THREE.Quaternion().setFromRotationMatrix(world(i));
          const local = axis.clone().applyQuaternion(wq.invert());
          const base = f === 0 ? [4, 7, 6][s] : [13, 17, 10][s] * (1 + 0.12 * (f - 1));
          const bi = this.bi[sk.bones[i].name];
          if (bi !== undefined) this.fingers.push({ bone: bi, axis: local, curl: base * DEG, side: S, k: f * 3 + s + (S === 'L' ? 0 : 20) });
        });
      }
    }
  }
  private stepHands() {
    const t = this.time;
    for (const f of this.fingers) {
      if (this.handBusy[f.side]) continue;
      // each finger drifts on its own, neighbours loosely together; now and then the whole hand eases
      const ang = f.curl * this.handRelax * (1 + 0.22 * noise(t * 0.21, 100 + Math.floor(f.k / 3)) + 0.10 * noise(t * 0.5, 140 + f.k) + 0.25 * noise(t * 0.09, f.side === 'L' ? 190 : 191));
      _q.setFromAxisAngle(f.axis, ang);
      this.bones[f.bone].quaternion.multiply(_q);
    }
  }

  // ------------------------------------------------------------------------------------------- workshop

  /** Workshop shots: spec.flags (LifeShotFlags) sets a repeatable state for one still frame. */
  applyShot(spec: unknown) {
    const s = spec as { flags?: LifeShotFlags; cam?: { pos: [number, number, number] }; t?: number; clip?: string | null };
    const f = s.flags ?? {};
    this.enabled = f.life !== false;
    this.reset(f.seed ?? 1);
    this.showFloor(false);
    if (!this.enabled) return;
    Object.assign(this.gait, AUNTIE_GAIT, f.gait ?? {});
    if (f.light !== undefined) this.setLight(f.light);
    this.pupil = 0.5 - 0.24 * this.light;
    const g = f.gaze === 'camera' ? s.cam?.pos : f.gaze;
    this.lookAt(g ? new THREE.Vector3(g[0], g[1], g[2]) : null, { face: !!f.face, steady: f.steady ?? !!g });
    this.setMood(f.mood ?? 'rest', f.moodAmount ?? 1);
    this.track = null;
    if (f.say) { this.say(f.say, { rate: f.rate }); this.sayT = f.sayT ?? 0; this.sayHold = f.sim === undefined || f.sim === 0; }
    this.blinkHold = f.blink ?? -1;
    if (f.blink === undefined && !f.sim) this.blinkNext = 1e9; // a still with no time in it does not catch a blink by chance
    // settle what would otherwise ease in: a still shows the state, not the way to it
    this.hero.group.updateMatrixWorld(true);
    this.update(0);
    for (let c = 0; c < NCH; c++) { this.moodS[c].x = this.mood[c] * this.moodAmount; this.moodS[c].v = 0; }
    this.eyeYaw = this.wantYaw; this.eyePitch = this.wantPitch; this.sacT = 1;
    for (let i = 0; i < 5; i++) {
      // head and eyes depend on each other (the eyes ride on the head): a few rounds bring both home
      this.headYaw.x = this.headTy; this.headPitch.x = this.headTp; this.headRoll.x = this.rollTarget + 0.06 * this.headTy;
      this.headYaw.v = this.headPitch.v = this.headRoll.v = 0;
      this.eyeYaw = this.wantYaw; this.eyePitch = this.wantPitch; this.sacT = 1;
      this.update(0);
    }
    const n = Math.round((f.sim ?? 0) * 60);
    for (let i = 0; i < n; i++) this.hero.update(1 / 60);
    if (!n) this.update(0);
    if (f.floor) this.showFloor(true, s.clip ?? 'walk');
    if (f.measure) (globalThis as unknown as { __heroMotion: unknown }).__heroMotion = this.measure(s.clip ?? 'walk');
  }

  /** Ground marks that move at walkSpeed: a 10 cm ruler and a tile where the ball of each foot is planted. */
  private showFloor(on: boolean, clip = 'walk') {
    if (!on) { if (this.floor) this.floor.removeFromParent(); return; }
    const tab = this.table(clip);
    if (!tab) return;
    const cur = (this.hero as unknown as { current: THREE.AnimationAction | null }).current;
    const T = tab.clip.duration, v = tab.numbers.clipSpeed * this.gait.stride; // per second of clip time
    if (this.floor) { this.floor.removeFromParent(); this.floor.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
    const g = new THREE.Group();
    g.name = 'gait_floor';
    const mat = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });
    const dark = mat('#3a3a3c'), light = mat('#d8d6d0'), cols = [mat('#c8452f'), mat('#2f6fc8')];
    for (let k = -40; k <= 40; k++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(k % 5 === 0 ? 0.16 : 0.08, 0.002, 0.006), k % 5 === 0 ? dark : light);
      m.position.set(-0.36, 0.001, k * 0.1);
      m.receiveShadow = true;
      g.add(m);
    }
    const L = v * T;
    for (let s = 0; s < 2; s++) {
      const pl = tab.plant[s];
      _v.set(0, 0, 0);
      tab.correction(s as 0 | 1, pl.phase, this.gait.stride, this.gait.footLock, _v);
      const z0 = pl.z + _v.z + v * pl.phase * T;
      for (let n = -3; n <= 3; n++) {
        // a line across the ground through the ball of the planted foot, drawn out to the near side
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.002, 0.014), cols[s]);
        m.position.set(-0.2, 0.0012, z0 + n * L);
        m.receiveShadow = true;
        g.add(m);
      }
    }
    g.position.z = -v * (cur ? cur.time : 0);
    this.hero.group.add(g);
    this.floor = g;
  }

  /** Gait numbers: the clip as recorded, and what is left of the slide after the foot lock, with the style applied. */
  measure(clip = 'walk') {
    const hero = this.hero;
    const tab = this.table(clip);
    if (!tab) return null;
    const cur = (hero as unknown as { current: THREE.AnimationAction | null }).current;
    if (!cur || cur.getClip().name !== clip) return { ...tab.numbers, error: 'clip not playing' };
    const T = tab.clip.duration, v = tab.numbers.clipSpeed * this.gait.stride;
    const N = 96;
    const keep = cur.time;
    const inv = new THREE.Matrix4();
    let slide = 0, sink = 0, float = 0, reach = 0;
    const so = this.soleDef;
    const p = new THREE.Vector3();
    for (let s = 0; s < 2; s++) {
      let lo = Infinity, hi = -Infinity, xlo = Infinity, xhi = -Infinity;
      for (let i = 0; i < N; i++) {
        cur.time = (i / N) * T;
        hero.mixer.update(0);
        this.update(0);
        hero.group.updateMatrixWorld(true);
        inv.copy(hero.group.matrixWorld).invert();
        const w = tab.weight(s as 0 | 1, i / N);
        const heel = p.copy(so[s].heel).applyMatrix4(so[s].foot.matrixWorld).applyMatrix4(inv).clone();
        const ball = p.copy(so[s].ball).applyMatrix4(so[s].toe.matrixWorld).applyMatrix4(inv).clone();
        const tip = p.copy(so[s].tip).applyMatrix4(so[s].toe.matrixWorld).applyMatrix4(inv).clone();
        const low = Math.min(heel.y, ball.y, tip.y) - this.gait.sole;
        sink = Math.min(sink, low);
        if (w > 0.999) {
          float = Math.max(float, low);
          // the ball of the foot while it bears weight (the heel may already be lifting)
          if (ball.y - this.gait.sole < 0.006) {
            const z = ball.z + v * (i / N) * T;
            lo = Math.min(lo, z); hi = Math.max(hi, z); xlo = Math.min(xlo, ball.x); xhi = Math.max(xhi, ball.x);
          }
        }
        const a = new THREE.Vector3().setFromMatrixPosition(this.legs[s].foot.matrixWorld);
        reach = Math.max(reach, a.distanceTo(this.ankle[s]));
      }
      slide = Math.max(slide, hi - lo, xhi - xlo);
    }
    cur.time = keep;
    hero.mixer.update(0);
    this.update(0);
    return {
      ...tab.numbers, style: { ...this.gait }, walkSpeed: tab.speed(this.gait), stride: tab.speed(this.gait) * T / this.gait.cadence, cadenceStepsPerMin: (120 / T) * this.gait.cadence,
      lockedSlideMm: slide * 1000, lockedSinkMm: sink * 1000, lockedFloatMm: float * 1000, ikMissMm: reach * 1000,
      hip: hero.bones.get('Bip01')!.getWorldPosition(new THREE.Vector3()).y,
    };
  }
}
