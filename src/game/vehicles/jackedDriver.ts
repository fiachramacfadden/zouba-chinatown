// What happens to a driver the player pulls out of their seat: they leave the door on a real ragdoll
// (body/ragdoll.ts, bound to the pose they were pulled in, so there is no pop), hit the road, get up
// with the ragdoll's puppet get-up, and react, a different way each time: shout and shake a fist, chase
// the car for a few seconds, get the phone out and call the police (a wanted star), or run off scared.
// Every line is short Mandarin in a speech bubble with the English under it (the HUD subtitle), and
// spoken through the game's TTS path outside automated tests.
import * as THREE from 'three';
import { Ragdoll, RagdollPool, rigFor, type RagdollWorld } from '../body/ragdoll';
import { gameEvents } from '../gameEvents';
import { phoneToEar, shakeFist, armsUp } from './seatPose';

export interface JackedPerson {
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  clips: { idle: THREE.AnimationClip; walk: THREE.AnimationClip; talk: THREE.AnimationClip };
}

export type Reaction = 'fist' | 'chase' | 'phone' | 'flee';

export interface JackHost {
  scene: THREE.Scene;
  world: RagdollWorld;
  player(): { x: number; z: number; driving: boolean };
  blocked(x: number, z: number, pad: number): boolean;
  floorY(x: number, z: number): number;
  /** A speech bubble over someone's head (chaos.ts bubbles). */
  bubble(follow: THREE.Object3D, text: string, ms: number): void;
  addStars(n: number, why: string): void;
  speak(text: string): void;
  thud(vol: number): void;
}

/** Lines per moment: [Chinese, English]. */
export const JACK_LINES = {
  pulled: [['喂！你干什么？！', 'Hey! What are you doing?!'], ['哎哟！', 'Ow!'], ['放开我！', 'Let go of me!']] as [string, string][],
  fist: [['我的车！', 'My car!'], ['喂！你干什么？！', 'Hey! What are you doing?!'], ['神经病！', "You're crazy!"]] as [string, string][],
  chase: [['小偷！站住！', 'Thief! Stop!'], ['小偷！', 'Thief!'], ['回来！我的车！', 'Come back! My car!']] as [string, string][],
  phone: [['报警！', 'Call the police!'], ['喂，警察吗？有人抢车！', 'Hello, police? Someone stole a car!']] as [string, string][],
  flee: [['救命啊！', 'Help!'], ['不要打我！', "Don't hit me!"]] as [string, string][],
  bus: [['你疯了吗？！', 'Are you crazy?!'], ['我的巴士！', 'My bus!'], ['下来！你不能开！', "Get down! You can't drive it!"]] as [string, string][],
  /** Crashed into: out of the car to have a go at the player. */
  crash: [['你怎么开车的？！', 'How do you drive?!'], ['我的车！你看看！', 'My car! Look at it!'], ['你瞎了吗？！', 'Are you blind?!'], ['神经病！', "You're crazy!"]] as [string, string][],
  crash2: [['赔钱！', 'Pay for it!'], ['下车！', 'Get out of the car!'], ['你会不会开车？', 'Can you even drive?']] as [string, string][],
  crashPhone: [['喂，警察吗？有人撞了我的车！', 'Hello, police? Someone crashed into my car!']] as [string, string][],
};

interface Jacked {
  p: JackedPerson;
  name: string;
  rag: Ragdoll | null;
  phase: 'fall' | 'down' | 'getup' | 'react' | 'home' | 'leave' | 'fade';
  t: number;
  reaction: Reaction;
  yaw: number;
  y0: number;
  floor0: number;
  lineIdx: number;
  actions: { idle: THREE.AnimationAction; walk: THREE.AnimationAction; talk: THREE.AnimationAction };
  called: boolean;
  bus: boolean;
  /** Crash victim (not pulled out): own lines; `home` is where to walk back to, `done` re-seats them. */
  crash?: { home: () => { x: number; z: number } | null; done: (() => void) | null };
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const _tmpRag = new Ragdoll();
/**
 * The ragdoll's get-up stands the body in the pose recorded at its first bind. A driver is first bound
 * while seated, so record the standing pose beforehand: the clip pose (mixer.update(0) rewrites the
 * bones from the running idle), bound once and let go. `model` must be a scene child, upright.
 */
export function ensureStandPose(model: THREE.Object3D, mixer: THREE.AnimationMixer) {
  const rig = rigFor(model);
  if (!rig || rig.stand) return;
  mixer.update(0);
  model.updateMatrixWorld(true);
  if (_tmpRag.bind(model, model.rotation.y)) _tmpRag.release();
}

export class JackedDrivers {
  private list: Jacked[] = [];
  private pool = new RagdollPool(3);
  private serial = 0;
  constructor(private host: JackHost) {}

  get count() {
    return this.list.length;
  }

  /** Reaction for the next jacking: varied, but never the police twice in a row. */
  private pick(bus: boolean): Reaction {
    const order: Reaction[] = bus ? ['fist', 'phone', 'chase', 'fist'] : ['fist', 'chase', 'phone', 'flee', 'chase', 'fist', 'flee', 'phone'];
    return order[this.serial++ % order.length];
  }

  /**
   * The driver has been pulled clear of the door: drop them onto the ragdoll with this velocity.
   * `model` is already a scene child at its world pose.
   */
  begin(p: JackedPerson, name: string, vel: THREE.Vector3, opts: { bus?: boolean; reaction?: Reaction } = {}) {
    const o = p.model;
    o.traverse((m: any) => {
      if (m.isMesh) {
        m.material = m.material.clone(); // own materials, so the fade-out touches only this driver
        m.castShadow = true;
      }
    });
    const idle = p.mixer.clipAction(p.clips.idle);
    const walk = p.mixer.clipAction(p.clips.walk);
    const talk = p.mixer.clipAction(p.clips.talk);
    const j: Jacked = {
      p, name, rag: null, phase: 'fall', t: 0, reaction: opts.reaction ?? this.pick(Boolean(opts.bus)), yaw: o.rotation.y,
      y0: this.host.floorY(o.position.x, o.position.z), floor0: this.host.floorY(o.position.x, o.position.z), lineIdx: this.serial,
      actions: { idle, walk, talk }, called: false, bus: Boolean(opts.bus),
    };
    const rag = this.pool.take();
    if (rag && rag.bind(o, o.rotation.y)) {
      p.mixer.stopAllAction();
      j.rag = rag;
      for (let i = 0; i < 16; i++) rag.setVelocity(i, vel.x, vel.y, vel.z);
      // the upper body is pulled harder than the feet that are still in the footwell
      for (const i of [7, 8, 9, 10, 11]) rag.addVelocity(i, vel.x * 0.35, 0.3, vel.z * 0.35);
    } else {
      rag?.release();
      // No ragdoll free: land on the feet, staggering.
      o.rotation.set(0, o.rotation.y, 0);
      o.position.y = j.floor0;
      j.phase = 'react';
      this.startReact(j);
    }
    const [text, en] = (j.bus ? JACK_LINES.bus : JACK_LINES.pulled)[j.lineIdx % (j.bus ? JACK_LINES.bus.length : JACK_LINES.pulled.length)];
    this.say(j, text, en, 1500);
    this.list.push(j);
    return j.reaction;
  }

  /**
   * A crash victim climbs out of their car (`p.model` already standing by the door, a scene child) and
   * reacts: 'fist' (shouts, shakes a fist, then walks back and gets in: `done` re-seats them), 'phone'
   * (calls the police: a wanted star, then back in), or 'flee' (runs off and is gone; `done` is not called).
   */
  confront(p: JackedPerson, name: string, reaction: Reaction, home: () => { x: number; z: number } | null, done: (() => void) | null) {
    const o = p.model;
    o.traverse((m: any) => {
      if (m.isMesh) {
        m.material = m.material.clone();
        m.castShadow = true;
      }
    });
    const idle = p.mixer.clipAction(p.clips.idle);
    const walk = p.mixer.clipAction(p.clips.walk);
    const talk = p.mixer.clipAction(p.clips.talk);
    p.mixer.stopAllAction();
    const fy = this.host.floorY(o.position.x, o.position.z);
    o.position.y = fy;
    const j: Jacked = {
      p, name, rag: null, phase: 'react', t: 0, reaction, yaw: o.rotation.y, y0: fy, floor0: fy, lineIdx: this.serial++,
      actions: { idle, walk, talk }, called: false, bus: false, crash: { home, done },
    };
    this.list.push(j);
    this.startReact(j);
    return reaction;
  }

  private say(j: Jacked, text: string, english: string, ms = 2200) {
    this.host.bubble(j.p.model, text, ms);
    gameEvents.emit({ type: 'taunt', speaker: j.name, text, english });
    this.host.speak(text);
  }

  private play(j: Jacked, which: 'idle' | 'walk' | 'talk', timeScale = 1) {
    const a = j.actions[which];
    for (const k of ['idle', 'walk', 'talk'] as const) if (k !== which) j.actions[k].fadeOut(0.25);
    a.reset();
    a.setEffectiveTimeScale(timeScale);
    a.setEffectiveWeight(1);
    a.fadeIn(0.25);
    a.play();
  }

  private startReact(j: Jacked) {
    j.phase = 'react';
    j.t = 0;
    const L = j.crash
      ? JACK_LINES[j.reaction === 'flee' ? 'flee' : j.reaction === 'phone' ? 'crashPhone' : 'crash']
      : JACK_LINES[j.reaction === 'fist' && j.bus ? 'bus' : j.reaction];
    const [text, en] = L[j.lineIdx % L.length];
    this.say(j, text, en, 2400);
    if (j.reaction === 'chase') this.play(j, 'walk', 1.9);
    else if (j.reaction === 'flee') this.play(j, 'walk', 2.0);
    else this.play(j, 'talk');
  }

  update(dt: number, now: number) {
    const pl = this.host.player();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const j = this.list[i];
      const o = j.p.model;
      j.t += dt;
      switch (j.phase) {
        case 'fall': {
          const rag = j.rag!;
          rag.step(dt, this.host.world);
          const P = rag.pos;
          o.position.set(P[0], j.y0 + (this.host.floorY(P[0], P[2]) - j.floor0), P[2]);
          if (rag.impact > 2.2) this.host.thud(Math.min(0.6, 0.15 + rag.impact * 0.05));
          rag.impact = 0;
          if (rag.settled || j.t > 2.4) {
            j.phase = 'down';
            j.t = 0;
          }
          break;
        }
        case 'down':
          if (j.t > 0.5) {
            const rag = j.rag!;
            rag.beginGetup(this.host.world, j.y0, j.floor0);
            o.position.set(rag.standX, rag.standY, rag.standZ);
            o.rotation.set(0, rag.standYaw, 0);
            j.yaw = rag.standYaw;
            this.play(j, 'idle');
            j.phase = 'getup';
            j.t = 0;
          }
          break;
        case 'getup': {
          const rag = j.rag!;
          rag.step(dt, this.host.world);
          if (rag.getupDone || j.t > 4) {
            rag.release();
            j.rag = null;
            o.rotation.set(0, j.yaw, 0);
            this.startReact(j);
          }
          break;
        }
        case 'react': {
          const toP = Math.atan2(pl.x - o.position.x, pl.z - o.position.z);
          const dP = Math.hypot(pl.x - o.position.x, pl.z - o.position.z);
          if (j.reaction === 'chase') {
            // Run after the car while it is close; give up once it has got away.
            j.yaw += wrap(toP - j.yaw) * Math.min(1, dt * 5);
            const sp = dP > 2.2 ? 3.6 : 0;
            this.step(j, sp, dt);
            if (j.t > 1.2 && Math.floor(j.t / 1.8) !== Math.floor((j.t - dt) / 1.8) && dP < 25) {
              const [text, en] = JACK_LINES.chase[(j.lineIdx + Math.floor(j.t)) % JACK_LINES.chase.length];
              this.say(j, text, en, 1400);
            }
            if (j.t > 5.5 || dP > 30) this.leave(j, 'fist');
          } else if (j.reaction === 'flee') {
            j.yaw += wrap(toP + Math.PI - j.yaw) * Math.min(1, dt * 6);
            this.step(j, 4.2, dt);
            if (j.t > 3.2) this.leave(j, 'flee');
          } else if (j.reaction === 'phone') {
            j.yaw += wrap(toP - j.yaw) * Math.min(1, dt * 4);
            if (!j.called && j.t > 2.2) {
              j.called = true;
              const [text, en] = j.crash ? JACK_LINES.crashPhone[0] : JACK_LINES.phone[1];
              this.say(j, text, en, 2600);
              this.host.addStars(1, 'Someone called the police on you!');
            }
            if (j.t > 5.2) this.leave(j, 'phone');
          } else {
            j.yaw += wrap(toP - j.yaw) * Math.min(1, dt * 5);
            if (j.crash && !j.called && j.t > 2.0) {
              // a second go at the player before getting back in
              j.called = true;
              const [text, en] = JACK_LINES.crash2[j.lineIdx % JACK_LINES.crash2.length];
              this.say(j, text, en, 1800);
            }
            if (j.t > (j.crash ? 4.0 : 2.8)) this.leave(j, 'fist');
          }
          break;
        }
        case 'home': {
          // back to the car door, then into the seat
          const h = j.crash?.home();
          if (!h) {
            this.leave(j, 'fist');
            j.crash = undefined;
            break;
          }
          const d = Math.hypot(h.x - o.position.x, h.z - o.position.z);
          j.yaw += wrap(Math.atan2(h.x - o.position.x, h.z - o.position.z) - j.yaw) * Math.min(1, dt * 6);
          this.step(j, Math.min(1.5, d * 2), dt);
          if (d < 0.45 || j.t > 7) {
            j.p.mixer.stopAllAction();
            this.list.splice(i, 1);
            j.crash?.done?.();
            continue;
          }
          break;
        }
        case 'leave':
          this.step(j, j.reaction === 'flee' ? 3.6 : 1.3, dt);
          if (j.t > 4) {
            j.phase = 'fade';
            j.t = 0;
          }
          break;
        case 'fade': {
          this.step(j, j.reaction === 'flee' ? 3.6 : 1.3, dt);
          const k = Math.max(0, 1 - j.t);
          o.traverse((m: any) => {
            if (!m.isMesh) return;
            m.material.transparent = true;
            m.material.opacity = k;
          });
          if (j.t > 1) {
            o.removeFromParent();
            j.p.mixer.stopAllAction();
            this.list.splice(i, 1);
            continue;
          }
          break;
        }
      }
      if (!j.rag) o.rotation.set(0, j.yaw, 0);
      j.p.mixer.update(dt);
    }
  }

  private leave(j: Jacked, why: Reaction) {
    j.t = 0;
    if (j.crash?.done && why !== 'flee') {
      j.phase = 'home';
      this.play(j, 'walk', 1);
      return;
    }
    j.phase = 'leave';
    // walk away from the player, at a run if scared
    const pl = this.host.player();
    const o = j.p.model;
    j.yaw = Math.atan2(o.position.x - pl.x, o.position.z - pl.z) + (Math.random() - 0.5) * 0.8;
    this.play(j, 'walk', why === 'flee' ? 2 : 1);
  }

  private step(j: Jacked, speed: number, dt: number) {
    if (speed <= 0) return;
    const o = j.p.model;
    const nx = o.position.x + Math.sin(j.yaw) * speed * dt;
    const nz = o.position.z + Math.cos(j.yaw) * speed * dt;
    if (!this.host.blocked(nx, nz, 0.3)) o.position.set(nx, this.host.floorY(nx, nz), nz);
    else j.yaw += 1.4 * dt * 4;
  }

  /** After the mixers: ragdoll poses, fists, phones, arms over the head. */
  applyPoses(now: number) {
    for (const j of this.list) {
      if (j.rag) {
        j.rag.pose();
        continue;
      }
      if (j.phase !== 'react') continue;
      const k = Math.min(1, j.t / 0.3);
      if (j.reaction === 'fist' || (j.reaction === 'chase' && Math.sin(j.t * 3) > 0.3)) shakeFist(j.p.model, j.yaw, now, k);
      else if (j.reaction === 'phone' && j.t > 1.2) phoneToEar(j.p.model, j.yaw, Math.min(1, (j.t - 1.2) / 0.4));
      else if (j.reaction === 'flee' && j.t < 1.5) armsUp(j.p.model, j.yaw, now, k * (1 - Math.max(0, j.t - 1) / 0.5));
    }
  }

  /** Dev / tests. */
  state() {
    return this.list.map((j) => ({ name: j.name, phase: j.phase, reaction: j.reaction }));
  }
}
