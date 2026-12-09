// Riding the SG Bus, and taking it over. Buses pull in at the real LTA stops and open their doors; G
// (GTA's passenger key) boards: through the front door, tap the card on the SimplyGo reader (beep), and
// you are inside, free to walk the aisle, climb to the top deck of a double-decker, and sit down (E).
// The bus carries on along its route with the city going past the windows. Ring the bell (G, 下一站)
// and it stops at the next stop; walk to a door and press F to get off. F at the cab (or F outside,
// GTA's driver key) hauls the bus captain out of the seat and you drive; the passengers scream and get
// off at the first chance. Captains and passengers near the player are real rigged people.
import * as THREE from 'three';
import { BUS_DIMS, busPlan, floorAt, lowerFloorAt, type BusPlan, type BusSeat, type BusType } from './busSpec';
import { busGrips, type BusDoors, type BusScreens } from './busInterior';
import { applySeatPose, armReach, armsUp, handsOnLap, poseAtWheel, reachFor, reachIK, seatBones } from '../vehicles/seatPose';
import { ensureStandPose, type JackedDrivers } from '../vehicles/jackedDriver';

/** Bus captains' uniform shirt: the muted mauve short-sleeved shirt seen at the wheel in the reference photographs. */
const CAPTAIN_SHIRT = '#7c6aa6';

export interface RideBus {
  group: THREE.Group;
  type: BusType;
  v: number;
  dist: number;
  dwellUntil: number;
  served: number;
  halfLen: number;
  halfWid: number;
  path: { totalLength: number };
}

type Human = { model: THREE.Object3D; mixer: THREE.AnimationMixer; clips: { idle: THREE.AnimationClip; walk: THREE.AnimationClip; talk: THREE.AnimationClip } };

export interface BusHost {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  buses(): RideBus[];
  stops(): { dist: number; code: string }[];
  playerPos: THREE.Vector3;
  playerRoot: THREE.Object3D;
  playerModel(): THREE.Object3D | null;
  getYaw(): number;
  setYaw(y: number): void;
  setLoco(s: 'idle' | 'walk' | 'run', speed?: number): void;
  mixerUpdate(dt: number): void;
  keys: Set<string>;
  camOffsets(): { yaw: number; pitch: number };
  /** `uniform`: a plain uniform shirt of this colour (bus captains). */
  makeHuman(female: boolean, variant: number, uniform?: string): Human | null;
  floorY(x: number, z: number): number;
  blocked(x: number, z: number, pad: number): boolean;
  jack: JackedDrivers;
  bubble(follow: THREE.Object3D, text: string, ms: number): void;
  speak(text: string): void;
  audio(): AudioContext | null;
  notify(title: string, body: string, hanzi?: string): void;
  taunt(speaker: string, text: string, english: string): void;
  /** Hijack done: the bus becomes the player's vehicle, the player in the captain's seat. */
  takeBus(bus: RideBus): void;
  /** The ride is over: the camera rig takes back over (blend). */
  onRideEnd(): void;
}

/** Stop names for the next-stop screen (LTA codes as in busStop.ts). */
const STOP_NAMES: Record<string, [string, string]> = {
  '05049': ['Maxwell Stn Exit 2', '麦士威地铁站'],
  '05059': ['Opp Hong Lim Cplx', '芳林大厦对面'],
  '05069': ['Opp Sri Mariamman Tp', '马里安曼兴都庙对面'],
  '05013': ['Chinatown Stn Exit C', '牛车水地铁站'],
  '05271': ['Aft Kreta Ayer Rd', '克达亚逸路'],
  '05023': ['New Bridge Ctr', '新桥中心'],
  '05261': ['Opp Fairfield Meth', '花菲卫理公会对面'],
};

type RideState = 'board' | 'walk' | 'sitting' | 'seated' | 'standing' | 'alight' | 'hijack';

interface Ride {
  bus: RideBus;
  plan: BusPlan;
  state: RideState;
  t: number;
  /** Bus-space position (feet) and facing (0 = towards the front). */
  p: THREE.Vector3;
  yaw: number;
  deck: number;
  /** Scripted walk: bus-space points, and what to do on arrival. */
  path: THREE.Vector3[];
  seat: BusSeat | null;
  standFrom: THREE.Vector3 | null;
  bell: boolean;
  tapped: boolean;
  /** Hijack: the captain being pulled, the pull clock. */
  captain: Human | null;
  pullT: number;
  pullFrom: THREE.Vector3 | null;
  camL: THREE.Vector3 | null;
  /** Standing: the grip the hand is on (bus space), which hand, and how far the arm is on it (0..1). */
  hold: { p: THREE.Vector3; right: boolean } | null;
  holdK: number;
  /** Camera arm swung round an obstruction (radians, eased) and the swing it is heading for. */
  swing: number;
  swingT: number;
  /** The body hidden because the lens is in the head (with hysteresis, no flicker). */
  hideBody: boolean;
  turnV?: number;
  /** Through the door: the camera cuts in or out of the cabin behind a quick dip to black (never sweeps through the wall). */
  cut?: 'out' | 'snap' | null;
  cutAt?: number;
  /** After boarding: turn to face the front (the camera then has the open gangway behind the player). */
  faceTo?: number | null;
}

/** A short dip to black over the game (getting on and off the bus): `mid` runs at the darkest point. */
function dipToBlack(ms: number, mid: () => void) {
  let el = document.getElementById('zb-dip') as HTMLDivElement | null;
  if (!el) {
    el = document.createElement('div');
    el.id = 'zb-dip';
    Object.assign(el.style, { position: 'fixed', inset: '0', background: '#000', opacity: '0', pointerEvents: 'none', zIndex: '40', transition: `opacity ${ms / 2}ms ease-in-out` });
    document.body.appendChild(el);
  }
  el.style.transition = `opacity ${ms / 2}ms ease-in-out`;
  // force the start state before the transition
  void el.offsetWidth;
  el.style.opacity = '1';
  window.setTimeout(() => {
    mid();
    window.setTimeout(() => {
      if (el) el.style.opacity = '0';
    }, 40);
  }, ms / 2);
}

interface Crew {
  bus: RideBus;
  captain: Human | null;
  passengers: { h: Human; seat: BusSeat; state: 'seated' | 'leaving' | 'out'; t: number; path: THREE.Vector3[]; p: THREE.Vector3; yaw: number; scare: number }[];
  holder: THREE.Group;
  acc?: number;
}

interface Hijacked {
  bus: RideBus;
  crew: Crew;
  stillT: number;
  doorK: number;
  screamed: boolean;
}

const smooth = (x: number) => {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const SCREAMS: [string, string][] = [['啊！', 'Aah!'], ['救命啊！', 'Help!'], ['司机！', 'Driver!'], ['停车！', 'Stop the bus!']];

export class BusSystem {
  ride: Ride | null = null;
  /** Dev / tests: keep this bus standing with its doors open. */
  debugHold: RideBus | null = null;
  private crews = new Map<RideBus, Crew>();
  private hijacked: Hijacked | null = null;
  private humanPool: Human[] = [];
  /** Captains are their own pool: they are the ones in uniform. */
  private captainPool: Human[] = [];
  private captains = new WeakSet<Human>();
  private humanSerial = 0;
  private hipH = new WeakMap<THREE.Object3D, number>();
  private doorK = new WeakMap<RideBus, number>();
  private lastCrew = 0;
  private walkers: { h: Human; yaw: number; t: number }[] = [];
  private fareNotified = false;
  /** Where the ride last put the player (a teleport in between ends the ride). */
  private placed: THREE.Vector3 | null = null;
  private _v = new THREE.Vector3();
  private _q = new THREE.Quaternion();
  private camSm = new THREE.Vector3();
  private lookSm = new THREE.Vector3();

  constructor(private host: BusHost) {}

  get riding() {
    return this.ride !== null;
  }

  /** The bus the player is inside (stop it skipping stops, keep it from stopping for the player). */
  isRiding(b: RideBus) {
    return this.ride?.bus === b;
  }

  // ------------------------------------------------------------ stop policy (GameEngine.updateBuses)

  /** Riding and nobody rang: the bus runs past the stops. */
  skipStops(b: RideBus) {
    return this.ride?.bus === b && !this.ride.bell && this.ride.state !== 'board';
  }

  /** Hold the bus where it is (boarding, getting off, a hijack in progress). */
  holds(b: RideBus) {
    if (b === this.debugHold) return true;
    const r = this.ride;
    if (!r || r.bus !== b) return false;
    return r.state === 'board' || r.state === 'alight' || r.state === 'hijack' || (r.state === 'walk' && this.nearDoor(r) >= 0 && (this.doorK.get(b) ?? 0) > 0.5 && b.v < 0.2);
  }

  // ------------------------------------------------------------ starting a ride / hijack from outside

  /** G next to a stopped bus: walk in by the front door. */
  board(b: RideBus) {
    if (this.ride) return false;
    const plan = busPlan(b.type);
    const local = b.group.worldToLocal(this.host.playerPos.clone()).setY(0);
    const d = plan.doors[0];
    const out = d.outside.clone().setZ(d.inside.z);
    const reader = new THREE.Vector3(0.55, plan.decks[0].floor, plan.readers[0][2]);
    // inside, a step past the cab (standing at the cab offered "pull out the captain"), by the first grips
    const aisle = new THREE.Vector3(0.05, plan.decks[0].floor, plan.L / 2 - 3.15);
    const path = [local, out, d.inside.clone(), reader, aisle];
    if (local.distanceTo(out) > 8) path.splice(0, 1, out.clone().add(new THREE.Vector3(0.6, 0, -1)));
    this.ride = this.newRide(b, plan, 'board', path);
    this.ensureCrew(b, true);
    return true;
  }

  /** F at a bus from outside: in by the front door and straight to the cab. */
  hijackFromOutside(b: RideBus) {
    if (this.ride) return false;
    const plan = busPlan(b.type);
    const local = b.group.worldToLocal(this.host.playerPos.clone()).setY(0);
    const d = plan.doors[0];
    const out = d.outside.clone().setZ(d.inside.z);
    const path = [local, out, d.inside.clone(), this.cabSpot(plan)];
    if (local.distanceTo(out) > 8) path.splice(0, 1, out.clone().add(new THREE.Vector3(0.6, 0, -1)));
    this.ride = this.newRide(b, plan, 'hijack', path);
    this.ensureCrew(b, true);
    return true;
  }

  private newRide(b: RideBus, plan: BusPlan, state: RideState, path: THREE.Vector3[]): Ride {
    // start exactly where the player stands (height too: the pavement is above the bus's road level)
    const p = path[0].clone();
    p.y = this.host.playerPos.y - b.group.position.y;
    // and facing the way the player faces (the walk then turns toward the door)
    const yaw0 = wrap(this.host.getYaw() - b.group.rotation.y);
    const r: Ride = { bus: b, plan, state, t: 0, p, yaw: yaw0, deck: 0, path: path.slice(1), seat: null, standFrom: null, bell: false, tapped: false, captain: null, pullT: 0, pullFrom: null, camL: null, hold: null, holdK: 0, swing: 0, swingT: 0, hideBody: false };
    this.host.playerRoot.visible = true;
    return r;
  }

  private cabSpot(plan: BusPlan) {
    return new THREE.Vector3(0.28, plan.decks[0].floor, plan.L / 2 - 0.85);
  }

  // ------------------------------------------------------------ keys and prompts

  /** Keys while riding. true = handled. */
  handleKey(code: string): boolean {
    const r = this.ride;
    if (!r) return false;
    if (code === 'KeyE') {
      if (r.state === 'walk') {
        const s = this.freeSeatNear(r);
        if (s) {
          r.seat = s;
          r.standFrom = r.p.clone();
          r.state = 'sitting';
          r.t = 0;
        }
        return true;
      }
      if (r.state === 'seated') {
        r.state = 'standing';
        r.t = 0;
        return true;
      }
      return true;
    }
    if (code === 'KeyG') {
      if ((r.state === 'walk' || r.state === 'seated') && !r.bell) this.ringBell(r);
      return true;
    }
    if (code === 'KeyF') {
      if (r.state !== 'walk') return true;
      const di = this.nearDoor(r);
      if (di >= 0 && (this.doorK.get(r.bus) ?? 0) > 0.6) {
        const d = r.plan.doors[di];
        const outside = d.outside.clone();
        outside.z = Math.max(d.z0 + 0.25, Math.min(d.z1 - 0.25, r.p.z));
        // step down, then a pace along the kerb toward the front: the player ends up beside the bus, facing
        // along it, so the street camera behind them is out on the pavement and not inside the bus
        const along = outside.clone();
        along.x += Math.sign(outside.x) * 0.35;
        along.z += 0.9;
        r.path = [d.inside.clone().setZ(outside.z), outside, along];
        r.state = 'alight';
        r.t = 0;
        return true;
      }
      if (this.nearCab(r)) {
        r.path = [this.cabSpot(r.plan)];
        r.state = 'hijack';
        r.t = 0;
        return true;
      }
      return true;
    }
    return false;
  }

  /** What the on-screen prompt should say while riding. */
  prompt(): { key: string; verb: string; cn: string; alt?: { key: string; verb: string; cn: string } } | null {
    const r = this.ride;
    if (!r) return null;
    const bell = !r.bell ? { key: 'G', verb: 'Ring the bell', cn: '下一站' } : undefined;
    if (r.state === 'seated') return { key: 'E', verb: 'Stand up', cn: '站起来', alt: bell };
    if (r.state !== 'walk') return null;
    const di = this.nearDoor(r);
    if (di >= 0 && (this.doorK.get(r.bus) ?? 0) > 0.6) return { key: 'F', verb: 'Get off', cn: '下车' };
    if (this.nearCab(r)) return { key: 'F', verb: 'Pull out the bus captain', cn: '抢巴士', alt: bell };
    if (this.freeSeatNear(r)) return { key: 'E', verb: 'Sit down', cn: '坐下', alt: bell };
    if (di >= 0) return { key: 'G', verb: r.bell ? 'Wait for the doors' : 'Ring the bell', cn: '下一站' };
    return bell ? { ...bell } : null;
  }

  private nearDoor(r: Ride) {
    if (r.deck !== 0) return -1;
    return r.plan.doors.findIndex((d) => r.p.x > r.plan.W / 2 - 0.95 && r.p.z > d.z0 - 0.15 && r.p.z < d.z1 + 0.15);
  }

  private nearCab(r: Ride) {
    return r.deck === 0 && r.p.z > r.plan.L / 2 - 2.6 && r.p.x > -0.15 && r.p.x < 0.9 && Boolean(this.crews.get(r.bus)?.captain);
  }

  private occupied(r: Ride, s: BusSeat) {
    const c = this.crews.get(r.bus);
    return Boolean(c?.passengers.some((p) => p.seat === s && p.state === 'seated'));
  }

  private freeSeatNear(r: Ride): BusSeat | null {
    let best: BusSeat | null = null, bd = 1.0;
    for (const s of r.plan.seats) {
      if (s.deck !== r.deck || this.occupied(r, s)) continue;
      const d = Math.hypot(s.x - r.p.x, s.z - r.p.z);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  private ringBell(r: Ride) {
    r.bell = true;
    this.ding();
    this.host.taunt('Bus', '下一站停车', 'Bus stopping at the next stop');
  }

  // ------------------------------------------------------------ per frame

  update(dt: number, now: number) {
    const buses = this.host.buses();
    // crews: real people in the buses near the camera (a few times a second)
    if (now - this.lastCrew > 400) {
      this.lastCrew = now;
      this.assignCrews(buses);
    }
    // doors and next-stop screens
    const stops = this.host.stops();
    for (const b of buses) {
      const dwell = b.v < 0.15 && now < b.dwellUntil;
      const want = dwell || this.holds(b) ? 1 : 0;
      let k = this.doorK.get(b) ?? 0;
      k += Math.max(-dt / 0.9, Math.min(dt / 0.9, want - k));
      this.doorK.set(b, k);
      const info = b.group.userData.zbBus as { doors: BusDoors; screens: BusScreens; inner?: THREE.Object3D | null } | undefined;
      if (info) {
        // the cabin (seats, poles, linings: ~130k vertices) only near the camera
        if (info.inner === undefined) info.inner = b.group.getObjectByName('busInterior') ?? null;
        {
          // level of detail: the cabin and every fitting near, the large shapes to 120 m, a coarse hull beyond
          const cam = this.host.camera.position;
          const d = Math.hypot(b.group.position.x - cam.x, b.group.position.z - cam.z);
          const setLod = (info as { setLod?: (l: 0 | 1 | 2) => void }).setLod;
          if (setLod) setLod(this.ride?.bus === b || d < 45 ? 0 : d < 120 ? 1 : 2);
          else if (info.inner) info.inner.visible = this.ride?.bus === b || d < 45;
        }
        info.doors.set(0, k);
        info.doors.set(1, k);
        if (stops.length && (this.ride?.bus === b || (now | 0) % 1000 < 40)) {
          const total = b.path.totalLength;
          let next = stops[0], bestA = Infinity;
          for (const st of stops) {
            const a = (((st.dist + b.halfLen - 3.2 - b.dist) % total) + total) % total;
            if (a > 1 && a < bestA) {
              bestA = a;
              next = st;
            }
          }
          const nm = STOP_NAMES[next.code] ?? [next.code, next.code];
          info.screens.setNextStop(nm[0], nm[1], this.ride?.bus === b && this.ride.bell);
        }
      }
    }
    this.updateCrews(dt, now);
    this.updateHijacked(dt, now);
    this.updateWalkers(dt);
    const r = this.ride;
    if (!r) return;
    if (this.placed && Math.hypot(this.host.playerPos.x - this.placed.x, this.host.playerPos.z - this.placed.z) > 3) {
      // teleported off the bus (map travel, a scripted move): the ride just ends
      this.placed = null;
      this.endRide(r, false);
      return;
    }
    r.t += dt;
    switch (r.state) {
      case 'board':
        if (this.followPath(r, dt, 1.7)) {
          r.state = 'walk';
          r.t = 0;
          // card tapped: turn to face down the aisle (bus space -z, toward the rear; the door is at the front)
          r.faceTo = Math.PI;
        }
        // tap the card at the reader
        if (!r.tapped && r.path.length === 1) {
          r.tapped = true;
          this.beep();
          if (!this.fareNotified) {
            this.fareNotified = true;
            this.host.notify('刷卡 shuā kǎ · tap your card', 'Beep! The 车费 chēfèi (fare) comes off your card. Walk in and find a seat: E to sit, G to ring the bell.', '刷卡');
          }
        }
        break;
      case 'walk':
        this.freeWalk(r, dt);
        if (r.bell && (this.doorK.get(r.bus) ?? 0) > 0.95) r.bell = false; // doors open: the bell resets
        break;
      case 'sitting': {
        const k = smooth(r.t / 0.6);
        const s = r.seat!;
        r.p.set(r.standFrom!.x + (s.x - r.standFrom!.x) * k, r.standFrom!.y + (s.y - 0.48 - r.standFrom!.y) * k, r.standFrom!.z + (s.z - r.standFrom!.z) * k);
        r.yaw += wrap(s.yaw - r.yaw) * Math.min(1, dt * 8);
        if (r.t >= 0.6) {
          r.state = 'seated';
          r.t = 0;
        }
        this.host.setLoco(k < 0.6 ? 'walk' : 'idle', 1.1);
        break;
      }
      case 'seated':
        if (r.bell && (this.doorK.get(r.bus) ?? 0) > 0.95) r.bell = false;
        this.host.setLoco('idle');
        break;
      case 'standing': {
        const k = smooth(r.t / 0.5);
        const s = r.seat!;
        const to = r.standFrom!;
        r.p.set(s.x + (to.x - s.x) * k, s.y - 0.48 + (to.y - (s.y - 0.48)) * k, s.z + (to.z - s.z) * k);
        if (r.t >= 0.5) {
          r.state = 'walk';
          r.seat = null;
          r.t = 0;
        }
        this.host.setLoco('idle');
        break;
      }
      case 'alight':
        if (this.followPath(r, dt, 1.8)) {
          this.endRide(r, true);
          return;
        }
        break;
      case 'hijack':
        if (this.hijackStep(r, dt)) return;
        break;
    }
    this.place(r);
    this.host.mixerUpdate(dt);
  }

  /** Walk a scripted path in bus space; true when done. Steps up / down at the doors. */
  private followPath(r: Ride, dt: number, speed: number) {
    const tgt = r.path[0];
    if (!tgt) return true;
    const dx = tgt.x - r.p.x, dz = tgt.z - r.p.z;
    const d = Math.hypot(dx, dz);
    const step = speed * dt;
    if (d > 0.02) r.yaw += wrap(Math.atan2(dx, dz) - r.yaw) * Math.min(1, dt * 10);
    if (d <= step) {
      r.p.x = tgt.x;
      r.p.z = tgt.z;
      r.path.shift();
    } else {
      r.p.x += (dx / d) * step;
      r.p.z += (dz / d) * step;
    }
    // inside the body: the deck floor; outside: the pavement or road under the feet (in bus space)
    const inside = Math.abs(r.p.x) < r.plan.W / 2 - 0.05;
    let fy: number;
    if (inside) fy = lowerFloorAt(r.plan, r.p.z);
    else {
      const w = this._v.copy(r.p).applyMatrix4(r.bus.group.matrixWorld);
      fy = this.host.floorY(w.x, w.z) - r.bus.group.position.y;
    }
    // a step up or down is taken over a stride, not in one frame
    r.p.y += (fy - r.p.y) * Math.min(1, dt * 9);
    r.deck = 0;
    this.host.setLoco(r.path.length ? 'walk' : 'idle', speed);
    return r.path.length === 0;
  }

  /** On foot inside the bus: WASD within the cabin, the stairs between the decks. */
  private freeWalk(r: Ride, dt: number) {
    const keys = this.host.keys;
    const fwd = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const turn = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
    const run = keys.has('ShiftLeft') || keys.has('ShiftRight');
    // turning eases in and out like on the street
    r.turnV = (r.turnV ?? 0) + (turn * 2.2 - (r.turnV ?? 0)) * (1 - Math.exp(-dt / 0.08));
    r.yaw += r.turnV * dt;
    if (turn || fwd) r.faceTo = null;
    else if (r.faceTo != null) {
      const d = wrap(r.faceTo - r.yaw);
      r.yaw += d * (1 - Math.exp(-dt * 3.2));
      if (Math.abs(d) < 0.02) r.faceTo = null;
    }
    if (!fwd) {
      this.host.setLoco('idle');
      return;
    }
    const sp = (run ? 2.8 : 1.55) * (fwd > 0 ? 1 : -0.6);
    const nx = r.p.x + Math.sin(r.yaw) * sp * dt, nz = r.p.z + Math.cos(r.yaw) * sp * dt;
    const tryMove = (x: number, z: number) => {
      const f = floorAt(r.plan, r.deck, x, z);
      if (f === null) return false;
      // stairs: no jumping more than a step
      if (Math.abs(f - r.p.y) > 0.4) return false;
      r.p.set(x, f, z);
      const st = r.plan.stairs;
      if (st) {
        const mid = (r.plan.decks[0].floor + r.plan.decks[1].floor) / 2;
        r.deck = f > mid ? 1 : 0;
      }
      return true;
    };
    // slide along walls and seat ends
    if (!tryMove(nx, nz) && !tryMove(nx, r.p.z)) tryMove(r.p.x, nz);
    this.host.setLoco(run ? 'run' : 'walk', Math.abs(sp));
  }

  /**
   * After the buses have moved this frame: put the player back on the ride's spot in the bus. update()
   * runs before the traffic step, so without this the player is drawn where the bus was a frame ago, and
   * shakes against the cabin by however far the bus moved (worse the uneven the frames).
   */
  follow() {
    const r = this.ride;
    if (r) this.place(r);
  }

  /** Put the player's model where the ride says (bus space to world). */
  private place(r: Ride) {
    const g = r.bus.group;
    g.updateMatrixWorld(true);
    const w = this._v.copy(r.p).applyMatrix4(g.matrixWorld);
    const busYaw = g.rotation.y;
    this.host.playerRoot.position.copy(w);
    this.host.playerRoot.rotation.set(0, busYaw + r.yaw, 0);
    this.host.playerPos.set(w.x, w.y, w.z);
    (this.placed ??= new THREE.Vector3()).copy(w);
    this.host.setYaw(busYaw + r.yaw);
  }

  private endRide(r: Ride, onStreet: boolean) {
    const g = r.bus.group;
    if (onStreet) {
      const w = g.localToWorld(r.p.clone());
      w.y = this.host.floorY(w.x, w.z);
      this.host.playerPos.copy(w);
      this.host.playerRoot.position.copy(w);
      this.host.playerRoot.rotation.set(0, g.rotation.y + r.yaw, 0);
      this.host.setYaw(g.rotation.y + r.yaw);
      this.host.setLoco('idle');
    }
    this.ride = null;
    this.placed = null;
    this.host.playerRoot.visible = true;
    this.host.onRideEnd();
  }

  // ------------------------------------------------------------ hijack

  private hijackStep(r: Ride, dt: number): boolean {
    const crew = this.crews.get(r.bus);
    if (r.path.length) {
      this.followPath(r, dt, 2.2);
      return false;
    }
    if (!r.captain && r.pullT === 0) {
      // no rigged captain (yet): get one into the seat first (none to be had: the seat is free)
      const cap = crew?.captain ?? null;
      if (!cap) {
        this.ensureCrew(r.bus, true);
        if (r.t > 1.5) r.pullT = 1.3;
        return false;
      }
      r.captain = cap;
      crew!.captain = null;
      r.pullT = 0;
      // face the captain, record the standing pose, then haul
      const m = cap.model;
      const wp = m.getWorldPosition(new THREE.Vector3());
      const wq = m.getWorldQuaternion(new THREE.Quaternion());
      m.removeFromParent();
      m.position.copy(wp);
      m.rotation.set(0, new THREE.Euler().setFromQuaternion(wq, 'YXZ').y, 0);
      this.host.scene.add(m);
      ensureStandPose(m, cap.mixer);
      r.pullFrom = wp.clone();
      this.host.taunt('You', '下车！', 'Get off the bus!');
      this.passengersPanic(r.bus);
    }
    const cap = r.captain;
    r.pullT += dt;
    const g = r.bus.group;
    const plan = r.plan;
    const seatSide = plan.driverSeat;
    r.yaw += wrap(Math.atan2(seatSide.x - r.p.x, seatSide.z - r.p.z) - r.yaw) * Math.min(1, dt * 10);
    const t = r.pullT;
    if (cap && r.pullFrom) {
      // up out of the seat into the gangway, dragged to the front door, shoved down the step
      const k1 = smooth((t - 0.25) / 0.5), k2 = smooth((t - 0.75) / 0.5);
      const deck = g.localToWorld(new THREE.Vector3(0.2, plan.decks[0].floor, plan.L / 2 - 1.1));
      const door = g.localToWorld(plan.doors[0].inside.clone().add(new THREE.Vector3(0.2, 0, 0)));
      const m = cap.model;
      const ax = r.pullFrom.x + (deck.x - r.pullFrom.x) * k1, ay = r.pullFrom.y + (deck.y - r.pullFrom.y) * k1, az = r.pullFrom.z + (deck.z - r.pullFrom.z) * k1;
      m.position.set(ax + (door.x - ax) * k2, ay + (door.y - 0.2 - ay) * k2, az + (door.z - az) * k2);
      m.rotation.y = g.rotation.y + Math.PI / 2 * k1;
      if (t >= 1.3) {
        const dir = new THREE.Vector3(1, 0, -0.1).normalize().applyQuaternion(g.getWorldQuaternion(this._q));
        this.host.jack.begin(cap, 'Bus Captain 巴士司机', new THREE.Vector3(dir.x * 3.4, 0.7, dir.z * 3.4), { bus: true });
        r.captain = null;
        r.pullFrom = null;
        r.pullT = 1.3;
      }
    }
    if (t >= 1.35) {
      // into the seat
      const k = smooth((t - 1.35) / 0.7);
      const from = this.cabSpot(plan);
      const to = new THREE.Vector3(plan.driverSeat.x, plan.driverSeat.y - 0.48 + 0.0, plan.driverSeat.z);
      r.p.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k, from.z + (to.z - from.z) * k);
      r.yaw += wrap(0 - r.yaw) * Math.min(1, dt * 6);
      if (t >= 2.05) {
        const b = r.bus;
        const crewNow = this.crews.get(b);
        this.crews.delete(b);
        this.ride = null;
        this.placed = null;
        if (crewNow) {
          if (this.hijacked) this.dropCrew(this.hijacked.crew);
          this.hijacked = { bus: b, crew: crewNow, stillT: 0, doorK: this.doorK.get(b) ?? 1, screamed: true };
        }
        this.host.playerRoot.visible = true;
        this.host.takeBus(b);
        this.host.onRideEnd();
        return true;
      }
    }
    this.host.setLoco('idle');
    return false;
  }

  /**
   * The bus is being taken from outside (F): hand over the rigged captain in the seat (still a child of
   * the bus, or null); the riders panic and get off at the first stop.
   */
  releaseCaptain(b: RideBus): Human | null {
    const c = this.crews.get(b);
    if (!c) return null;
    this.crews.delete(b);
    const cap = c.captain;
    c.captain = null;
    if (c.passengers.length) {
      if (this.hijacked) this.dropCrew(this.hijacked.crew);
      this.hijacked = { bus: b, crew: c, stillT: 0, doorK: this.doorK.get(b) ?? 0, screamed: true };
      this.panic(c);
    } else c.holder.removeFromParent();
    return cap;
  }

  private passengersPanic(b: RideBus) {
    const c = this.crews.get(b);
    if (c) this.panic(c);
  }

  private panic(c: Crew) {
    let n = 0;
    for (const p of c.passengers) {
      p.scare = 1.6;
      if (n < 2) {
        const [text, en] = SCREAMS[(n + this.humanSerial) % SCREAMS.length];
        this.host.bubble(p.h.model, text, 1600);
        if (n === 0) this.host.taunt('Passenger 乘客', text, en);
        n++;
      }
    }
  }

  /** The player is driving a bus with people still on it: they get off at the first stop. */
  private updateHijacked(dt: number, now: number) {
    const h = this.hijacked;
    if (!h) return;
    const g = h.bus.group;
    if (!g.parent) {
      this.hijacked = null;
      return;
    }
    const prev = h.bus.group.userData.zbPrevPos as THREE.Vector3 | undefined;
    const cur = g.position.clone();
    const sp = prev ? prev.distanceTo(cur) / Math.max(1e-3, dt) : 0;
    g.userData.zbPrevPos = cur;
    h.stillT = sp < 0.4 ? h.stillT + dt : 0;
    const leaving = h.stillT > 1.0 && h.crew.passengers.some((p) => p.state !== 'out');
    h.doorK += Math.max(-dt / 0.9, Math.min(dt / 0.9, (leaving ? 1 : 0) - h.doorK));
    const info = g.userData.zbBus as { doors: BusDoors } | undefined;
    info?.doors.set(0, h.doorK);
    info?.doors.set(1, h.doorK);
    const plan = busPlan(h.bus.type);
    for (const p of h.crew.passengers) {
      if (p.state === 'seated' && leaving && h.doorK > 0.8) {
        // up and out of the nearest door
        p.state = 'leaving';
        const door = plan.doors.reduce((a, d) => (Math.abs((d.z0 + d.z1) / 2 - p.seat.z) < Math.abs((a.z0 + a.z1) / 2 - p.seat.z) ? d : a));
        const aisle = new THREE.Vector3(0.05, p.seat.deck === 0 ? lowerFloorAt(plan, p.seat.z + 0.35) : plan.decks[1].floor, p.seat.z + 0.35);
        const path: THREE.Vector3[] = [aisle];
        if (p.seat.deck === 1 && plan.stairs) {
          path.push(new THREE.Vector3(0.05, plan.decks[1].floor, plan.stairs.zTop - 0.3), new THREE.Vector3((plan.stairs.x0 + plan.stairs.x1) / 2, plan.decks[1].floor, plan.stairs.zTop - 0.2), new THREE.Vector3((plan.stairs.x0 + plan.stairs.x1) / 2, plan.decks[0].floor, plan.stairs.zBottom + 0.2), new THREE.Vector3(0.05, plan.decks[0].floor, plan.stairs.zBottom + 0.3));
        }
        path.push(new THREE.Vector3(0.05, plan.decks[0].floor, (door.z0 + door.z1) / 2), door.inside.clone(), door.outside.clone().setX(door.outside.x + 1.2));
        p.path = path;
        p.p = new THREE.Vector3(p.seat.x, p.seat.y - 0.48, p.seat.z);
        p.t = Math.random() * 0.8;
        p.h.mixer.clipAction(p.h.clips.walk).reset().play();
        p.h.mixer.clipAction(p.h.clips.idle).fadeOut(0.2);
      }
    }
    if (h.crew.passengers.every((p) => p.state === 'out')) {
      this.hijacked = null;
      h.crew.holder.removeFromParent();
    }
    void now;
  }

  // ------------------------------------------------------------ crews

  private takeHuman(captain = false): Human | null {
    const free = (captain ? this.captainPool : this.humanPool).pop();
    if (free) return free;
    const h = captain ? this.host.makeHuman(this.humanSerial % 4 === 3, 70 + this.humanSerial * 3, CAPTAIN_SHIRT) : this.host.makeHuman(this.humanSerial % 3 !== 0, 70 + this.humanSerial * 3);
    if (h && captain) this.captains.add(h);
    this.humanSerial++;
    if (!h) return null;
    h.model.traverse((o: any) => {
      if (o.isMesh) o.castShadow = false;
    });
    h.mixer.clipAction(h.clips.idle).play();
    h.mixer.update(Math.random() * 2);
    return h;
  }

  private giveBack(h: Human) {
    h.model.removeFromParent();
    (this.captains.has(h) ? this.captainPool : this.humanPool).push(h);
  }

  /** Standing hip height of a model (to sit it on a cushion). */
  private hips(h: Human) {
    let v = this.hipH.get(h.model);
    if (v !== undefined) return v;
    const b = seatBones(h.model).hips;
    h.model.updateMatrixWorld(true);
    v = b ? b.getWorldPosition(this._v).y - h.model.getWorldPosition(new THREE.Vector3()).y : 0.95;
    if (!(v > 0.5 && v < 1.3)) v = 0.95;
    this.hipH.set(h.model, v);
    return v;
  }

  private ensureCrew(b: RideBus, withPassengers: boolean) {
    let c = this.crews.get(b);
    if (!c) {
      const holder = new THREE.Group();
      holder.name = 'busPeople';
      holder.userData.zbNotDriver = true;
      b.group.add(holder);
      c = { bus: b, captain: null, passengers: [], holder };
      this.crews.set(b, c);
    }
    const plan = busPlan(b.type);
    if (!c.captain) {
      const h = this.takeHuman(true);
      if (h) {
        c.captain = h;
        const s = plan.driverSeat;
        b.group.add(h.model);
        h.model.position.set(s.x, s.y + 0.06 - this.hips(h), s.z);
        h.model.rotation.set(0, 0, 0);
        h.model.visible = true;
      }
    }
    if (withPassengers && !c.passengers.length) {
      // a handful of riders in deterministic seats (not the front pair, kept free for the player)
      const seats = plan.seats.filter((s, i) => (i * 7 + b.group.id) % 4 === 0 && !(s.deck === 0 && s.z > plan.L / 2 - 3.3)).slice(0, 6);
      for (const seat of seats) {
        const h = this.takeHuman();
        if (!h) break;
        c.holder.add(h.model);
        h.model.position.set(seat.x, seat.y + 0.06 - this.hips(h), seat.z);
        h.model.rotation.set(0, seat.yaw, 0);
        h.model.visible = true;
        c.passengers.push({ h, seat, state: 'seated', t: 0, path: [], p: new THREE.Vector3(), yaw: seat.yaw, scare: 0 });
      }
    }
    return c;
  }

  private dropCrew(c: Crew) {
    if (c.captain) this.giveBack(c.captain);
    for (const p of c.passengers) if (p.state !== 'out') this.giveBack(p.h);
    c.holder.removeFromParent();
    this.crews.delete(c.bus);
  }

  private assignCrews(buses: RideBus[]) {
    const cam = this.host.camera.position;
    const ridden = this.ride?.bus;
    const want = new Set<RideBus>();
    const sorted = buses
      .map((b) => ({ b, d: Math.hypot(b.group.position.x - cam.x, b.group.position.z - cam.z) }))
      .filter((x) => x.d < 90 || x.b === ridden)
      .sort((a, c) => a.d - c.d);
    // captains in the four nearest buses (past 90 m the cab is too small to read through the tinted glass);
    // riders only in the nearest one close up (or the one you are on)
    for (const { b } of sorted.slice(0, 4)) want.add(b);
    if (ridden) want.add(ridden);
    for (const c of [...this.crews.values()]) if (!want.has(c.bus)) this.dropCrew(c);
    const first = sorted[0];
    for (const b of want) {
      const riders = b === ridden || (first?.b === b && first.d < 24);
      const c = this.ensureCrew(b, riders);
      if (!riders && c.passengers.length && (first?.b !== b || first.d > 32)) {
        for (const p of c.passengers) if (p.state !== 'out') this.giveBack(p.h);
        c.passengers.length = 0;
      }
    }
  }

  private updateCrews(dt: number, now: number) {
    const all = [...this.crews.values()];
    if (this.hijacked) all.push(this.hijacked.crew);
    for (const c of all) {
      const q = c.bus.group.getWorldQuaternion(this._q).clone();
      // Seated people barely move: pose them at 10 Hz unless the player is on board (the pose sticks to
      // the bones in between, and turns with the bus).
      const close = this.ride?.bus === c.bus || this.hijacked?.crew === c;
      c.acc = (c.acc ?? 0) + dt;
      const tick = close || c.acc >= 0.1;
      const sdt = c.acc;
      if (tick) c.acc = 0;
      if (c.captain && tick) {
        c.captain.mixer.update(sdt);
        poseAtWheel(c.captain.model, c.bus.group, 1, 'bus-wheel');
      }
      for (const p of c.passengers) {
        if (p.state === 'out') continue;
        if (p.state === 'seated' && !tick && p.scare <= 0) continue;
        p.h.mixer.update(p.state === 'seated' ? sdt : dt);
        if (p.state === 'seated') {
          applySeatPose(p.h.model, q, 'bench', 1);
          handsOnLap(p.h.model, q, 1);
          if (p.scare > 0) {
            p.scare -= dt;
            armsUp(p.h.model, c.bus.group.rotation.y, now, Math.min(1, p.scare));
          }
          continue;
        }
        // leaving: walk the path in bus space, then out on to the pavement as a walker
        p.t -= dt;
        if (p.t > 0) {
          applySeatPose(p.h.model, q, 'bench', 1);
          continue;
        }
        const tgt = p.path[0];
        if (!tgt) {
          // off the bus: hand to the pavement walkers
          const m = p.h.model;
          const w = m.getWorldPosition(new THREE.Vector3());
          m.removeFromParent();
          m.position.set(w.x, this.host.floorY(w.x, w.z), w.z);
          this.host.scene.add(m);
          p.state = 'out';
          this.walkers.push({ h: p.h, yaw: c.bus.group.rotation.y + Math.PI / 2 + (Math.random() - 0.5), t: 0 });
          continue;
        }
        const dx = tgt.x - p.p.x, dz = tgt.z - p.p.z, d = Math.hypot(dx, dz);
        const step = 1.9 * dt;
        p.yaw = Math.atan2(dx, dz);
        if (d <= step) {
          p.p.copy(tgt);
          p.path.shift();
        } else {
          p.p.x += (dx / d) * step;
          p.p.z += (dz / d) * step;
          p.p.y += (tgt.y - p.p.y) * Math.min(1, dt * 6);
        }
        const inside = Math.abs(p.p.x) < BUS_DIMS[c.bus.type].W / 2;
        p.h.model.position.set(p.p.x, inside ? p.p.y : 0, p.p.z);
        p.h.model.rotation.set(0, p.yaw, 0);
      }
    }
  }

  private updateWalkers(dt: number) {
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      const w = this.walkers[i];
      w.t += dt;
      const m = w.h.model;
      const nx = m.position.x + Math.sin(w.yaw) * 1.6 * dt, nz = m.position.z + Math.cos(w.yaw) * 1.6 * dt;
      if (!this.host.blocked(nx, nz, 0.3)) m.position.set(nx, this.host.floorY(nx, nz), nz);
      else w.yaw += 2 * dt;
      m.rotation.set(0, w.yaw, 0);
      w.h.mixer.update(dt);
      if (w.t > 6) {
        w.h.mixer.stopAllAction();
        w.h.mixer.clipAction(w.h.clips.idle).reset().play();
        this.giveBack(w.h);
        this.walkers.splice(i, 1);
      }
    }
  }

  // ------------------------------------------------------------ poses and camera

  /** After the mixers: the player seated / holding on, reaching for the captain. */
  applyPoses(now: number, dt = 1 / 60) {
    const r = this.ride;
    const m = this.host.playerModel();
    if (!r || !m) return;
    const q = r.bus.group.getWorldQuaternion(this._q);
    this.holdOn(r, m, dt);
    if (r.state === 'seated') {
      applySeatPose(m, q, 'bench', 1);
      if (!r.hold) handsOnLap(m, q, 1);
    }
    else if (r.state === 'sitting') applySeatPose(m, q, 'bench', smooth(r.t / 0.6));
    else if (r.state === 'standing') applySeatPose(m, q, 'bench', 1 - smooth(r.t / 0.5));
    else if (r.state === 'hijack' && r.captain) {
      const head = seatBones(r.captain.model).head;
      if (head) {
        const at = head.getWorldPosition(this._v);
        reachFor(m, true, at, 1);
        reachFor(m, false, at, 1);
      }
    } else if (r.state === 'hijack' && !r.path.length && r.pullT > 1.35) poseAtWheel(m, r.bus.group, smooth((r.pullT - 1.35) / 0.7), 'bus-wheel');
    void now;
  }

  private _g = new THREE.Vector3();
  private _hint = new THREE.Vector3();

  /**
   * Standing in the bus, a hand goes to the nearest hanging strap, pole or seat-back handle within reach
   * (two-bone IK, so the hand is on it, not waving at the ceiling); it eases on and off, and lets go to
   * walk. Bus space throughout, so the grip rides with the bus.
   */
  private holdOn(r: Ride, m: THREE.Object3D, dt: number) {
    const keys = this.host.keys;
    const moving = keys.has('KeyW') || keys.has('KeyS') || keys.has('ArrowUp') || keys.has('ArrowDown');
    const standing = r.state === 'walk' && !moving && Math.abs(r.p.x) < r.plan.W / 2 - 0.3;
    const reachR = armReach(m, true) || 0.55, reachL = armReach(m, false) || 0.55;
    if (standing) {
      // shoulders in bus space (facing r.yaw; +x local of the body is its left)
      const fx = Math.sin(r.yaw), fz = Math.cos(r.yaw);
      const shY = r.p.y + 1.42;
      const keep = r.hold;
      if (keep) {
        const right = keep.right;
        const sx = r.p.x + (right ? -fz : fz) * 0.19, sz = r.p.z + (right ? fx : -fx) * 0.19;
        const d = Math.hypot(keep.p.x - sx, keep.p.y - shY, keep.p.z - sz);
        if (d > (right ? reachR : reachL) + 0.12) r.hold = null;
      }
      if (!r.hold && r.holdK < 0.05) r.hold = this.nearestGrip(r, shY, reachR, reachL);
    }
    const want = standing && r.hold ? 1 : 0;
    r.holdK += Math.max(-dt / 0.3, Math.min(dt / 0.35, want - r.holdK));
    if (r.holdK <= 0.001 || !r.hold) {
      if (!standing) r.hold = null;
      return;
    }
    const g = r.bus.group;
    const wp = this._g.copy(r.hold.p).applyMatrix4(g.matrixWorld);
    // elbow down and out to the side of the hand
    const yaw = g.rotation.y + r.yaw;
    const side = r.hold.right ? -1 : 1;
    this._hint.set(Math.cos(yaw) * side * 0.8 - Math.sin(yaw) * 0.2, -1, -Math.sin(yaw) * side * 0.8 - Math.cos(yaw) * 0.2);
    reachIK(m, r.hold.right, wp, smooth(r.holdK), this._hint);
  }

  /** The nearest grip either hand can reach: straps, poles (at hand height), seat-back handles. */
  private nearestGrip(r: Ride, shY: number, reachR: number, reachL: number): Ride['hold'] {
    const fx = Math.sin(r.yaw), fz = Math.cos(r.yaw);
    let best: Ride['hold'] = null, bd = Infinity;
    const consider = (x: number, y: number, z: number) => {
      for (const right of [true, false]) {
        const sx = r.p.x + (right ? -fz : fz) * 0.19, sz = r.p.z + (right ? fx : -fx) * 0.19;
        const d = Math.hypot(x - sx, y - shY, z - sz);
        // a little in front reads better than behind the shoulder
        const ahead = (x - r.p.x) * fx + (z - r.p.z) * fz;
        const score = d - Math.min(0.25, Math.max(-0.25, ahead)) * 0.4 + (right ? 0 : 0.03);
        if (d < (right ? reachR : reachL) * 0.98 && score < bd) {
          bd = score;
          best = { p: new THREE.Vector3(x, y, z), right };
        }
      }
    };
    for (const gp of busGrips(r.bus.type)) if (gp.deck === r.deck) consider(gp.x, gp.y, gp.z);
    const deck = r.plan.decks[r.deck];
    for (const pl of r.plan.poles) {
      if (pl.deck !== r.deck) continue;
      const fy = r.deck === 0 ? lowerFloorAt(r.plan, pl.z) : deck.floor;
      consider(pl.x, Math.max(fy + 1.0, Math.min(deck.ceil - 0.2, shY + 0.1)), pl.z);
    }
    for (const b of r.plan.benches) {
      if (b.deck !== r.deck || b.w > 1.2) continue;
      // the handle on top of the seat back, at its gangway end
      consider(b.cx - Math.sign(b.cx) * 0.38, b.fy + 1.12, b.z - 0.26);
    }
    return best;
  }

  /** Inside the bus: a close shoulder camera kept inside the cabin. true = handled. */
  updateCamera(dt: number): boolean {
    const r = this.ride;
    const cam = this.host.camera;
    if (!r) {
      this.setNear(cam, false);
      return false;
    }
    const g = r.bus.group;
    g.updateMatrixWorld(true);
    const { W, L } = r.plan;
    const off = this.host.camOffsets();
    const yaw = r.yaw + off.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const inside = Math.abs(r.p.x) < W / 2 - 0.05;
    const seated = r.state === 'seated' || r.state === 'sitting';
    const deck = r.plan.decks[r.deck];
    // the arm's pivot: the head; seated, out over the aisle above the seat backs (a seat back behind the
    // head leaves no room for a camera)
    const headY = r.p.y + (seated ? 1.18 : 1.52);
    const pivot = this._pivot.set(r.p.x, headY, r.p.z);
    if (seated && inside) {
      pivot.x = Math.sign(r.p.x || 1) * 0.06;
      pivot.y = Math.min(deck.ceil - 0.16, headY + 0.32);
      pivot.z = r.p.z + 0.1;
    }
    let back = seated ? 0.75 : 1.25;
    let up = seated ? 0.05 : 0.2;
    if (!inside) {
      back = 3.2;
      up = 0.5;
    }
    // standing in the gangway the camera stays on its centre line (the poles stand at its edges)
    const side = inside ? (seated ? 0.22 : 0.04) : 0.18;
    const want = this._want.set(pivot.x - fx * back + Math.cos(yaw) * side, pivot.y + up - off.pitch * 0.8, pivot.z - fz * back - Math.sin(yaw) * side);
    const hijackView = r.state === 'hijack' && !r.path.length && inside;
    if (hijackView) {
      // pulling the captain out: stand the camera back in the gangway, three-quarter on the cab, so the
      // captain is seen hauled from the seat to the door
      want.set(r.plan.W / 2 - 0.42, r.plan.decks[0].floor + 1.62, r.plan.L / 2 - 0.95);
    }
    const look0 = hijackView ? this._look0.set(-0.6, r.plan.decks[0].floor + 0.9, r.plan.L / 2 - 1.6) : null;
    const lookY = inside ? Math.min(headY, deck.ceil - 0.3) - 0.12 - off.pitch * 1.6 : headY - 0.1 - off.pitch * 1.6;
    const look = look0 ?? this._look1.set(pivot.x + fx * 3, lookY, pivot.z + fz * 3);
    if (!r.camL) {
      // start from where the camera is now (no cut)
      r.camL = g.worldToLocal(cam.position.clone());
      this.lookSm.copy(look);
    }
    // the player has gone through the door but the camera is still on the other side of the wall (or the
    // other way round): dip to black and cut, rather than flying the lens through the bodywork
    const camIn = Math.abs(r.camL.x) < W / 2 - 0.1;
    const now = performance.now();
    if (camIn !== inside && !r.cut && !hijackView && now - (r.cutAt ?? -1e9) > 1500) {
      r.cut = 'out';
      r.cutAt = now;
      dipToBlack(260, () => {
        if (this.ride === r) r.cut = 'snap';
      });
    }
    if (inside && !hijackView) {
      // the arm straight back may be blocked (a partition, the stairs, a seat): swing it round to the
      // side with the most room instead of collapsing into the player's head. The swing is chosen with
      // hysteresis (the current one is kept unless another is clearly better) and eased, so the view
      // glides round instead of cutting between candidates frame to frame.
      const len = Math.hypot(want.x - pivot.x, want.z - pivot.z);
      const a0 = Math.atan2(want.x - pivot.x, want.z - pivot.z);
      const freeAt = (dy: number) => {
        this._probe.set(pivot.x + Math.sin(a0 + dy) * len, want.y, pivot.z + Math.cos(a0 + dy) * len);
        return this.armFree(r, pivot, this._probe) * (1 - Math.abs(dy) * 0.12);
      };
      let best = freeAt(r.swingT) + 0.08, bestYaw = r.swingT;
      for (const dy of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
        if (dy === r.swingT) continue;
        const free = freeAt(dy);
        if (free > best) {
          best = free;
          bestYaw = dy;
        }
        if (dy === 0 && free > 0.85) break;
      }
      r.swingT = bestYaw;
      r.swing += (r.swingT - r.swing) * (1 - Math.exp(-dt * 5));
      if (Math.abs(r.swing) > 1e-3) want.set(pivot.x + Math.sin(a0 + r.swing) * len, want.y, pivot.z + Math.cos(a0 + r.swing) * len);
    }
    const k = r.cut === 'out' ? 0 : r.cut === 'snap' ? 1 : 1 - Math.exp(-dt * (inside ? 10 : 5));
    r.camL.lerp(want, k);
    if (inside && r.cut !== 'out') this.keepInCabin(r, r.camL, hijackView ? null : pivot);
    // a lens inside the head shows its inside: closer than a hand to it, the player model steps out of view
    // (with hysteresis: a lens hovering at the threshold must not flicker the body on and off)
    const dHead = r.camL.distanceTo(this._probe.set(r.p.x, headY, r.p.z));
    r.hideBody = inside && (r.hideBody ? dHead < 0.5 : dHead < 0.36);
    this.host.playerRoot.visible = !r.hideBody;
    if (r.cut === 'snap') {
      this.lookSm.copy(look);
      r.cut = null;
    } else this.lookSm.lerp(look, 1 - Math.exp(-dt * 12));
    this.camSm.copy(r.camL).applyMatrix4(g.matrixWorld);
    cam.position.copy(this.camSm);
    cam.lookAt(this._v.copy(this.lookSm).applyMatrix4(g.matrixWorld));
    this.setNear(cam, inside);
    const fov = inside ? 66 : 55;
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 4);
      cam.updateProjectionMatrix();
    }
    return true;
  }

  private _pivot = new THREE.Vector3();
  private _look0 = new THREE.Vector3();
  private _look1 = new THREE.Vector3();
  private _want = new THREE.Vector3();
  private _probe = new THREE.Vector3();
  private nearSaved: number | null = null;

  /** Inside a 2.5 m cabin the street camera's 25 cm near plane slices through seats and poles. */
  private setNear(cam: THREE.PerspectiveCamera, inside: boolean) {
    if (inside && this.nearSaved === null) {
      this.nearSaved = cam.near;
      cam.near = 0.06;
      cam.updateProjectionMatrix();
    } else if (!inside && this.nearSaved !== null) {
      cam.near = this.nearSaved;
      this.nearSaved = null;
      cam.updateProjectionMatrix();
    }
  }

  /** How far (0..1) along pivot -> c the arm runs before it meets a solid. */
  private _arm = new THREE.Vector3();
  private armFree(r: Ride, pivot: THREE.Vector3, c: THREE.Vector3) {
    const n = 10;
    const p = this._arm;
    for (let i = 1; i <= n; i++) {
      p.lerpVectors(pivot, c, i / n);
      if (this.inSolid(r, p)) return (i - 1) / n;
    }
    return 1;
  }

  private inSolid(r: Ride, p: THREE.Vector3) {
    const m = 0.1;
    for (const s of r.plan.solids) if (p.x > s.x0 - m && p.x < s.x1 + m && p.y > s.y0 - m && p.y < s.y1 + m && p.z > s.z0 - m && p.z < s.z1 + m) return true;
    const { W, L } = r.plan;
    return Math.abs(p.x) > W / 2 - 0.12 || Math.abs(p.z) > L / 2 - 0.2;
  }

  /**
   * Spring arm: the camera stays inside the cabin (walls, floor, ceiling of the deck the head is on) and
   * out of the seats, the cab, the stairs and the arches; walked in from the pivot, it stops short of
   * the first solid.
   */
  private keepInCabin(r: Ride, c: THREE.Vector3, pivot: THREE.Vector3 | null) {
    const { W, L } = r.plan;
    const deck = r.plan.decks[r.deck];
    const st = r.plan.stairs;
    const onStairs = st && r.p.x > st.x0 - 0.1 && r.p.x < st.x1 + 0.1 && r.p.z < st.zBottom + 0.1 && r.p.z > st.zTop - 0.1;
    const yMin = onStairs ? r.p.y + 0.5 : deck.floor + 0.45;
    const yMax = onStairs ? Math.max(r.plan.decks[0].ceil, r.p.y + 1.7) : deck.ceil - 0.12;
    c.x = Math.max(-W / 2 + 0.2, Math.min(W / 2 - 0.2, c.x));
    // the upper deck's front is under the domed roof: keep back from it
    c.z = Math.max(-L / 2 + 0.32, Math.min(L / 2 - (r.deck === 1 ? 0.75 : 0.3), c.z));
    c.y = Math.max(yMin, Math.min(yMax, c.y));
    // walking the gangway, keep to its middle (eased in by how central the player is: no snap at an edge)
    if (r.state === 'walk' && !onStairs) {
      const w = 1 - smooth((Math.abs(r.p.x) - 0.2) / 0.2);
      if (w > 0) c.x += (Math.max(-0.1, Math.min(0.1, c.x)) - c.x) * w;
    }
    if (!pivot) return;
    const hit = (p: THREE.Vector3) => this.inSolid(r, p);
    if (!hit(c)) return;
    const n = 14;
    let t = 0;
    for (let i = 1; i <= n; i++) {
      this._probe.lerpVectors(pivot, c, i / n);
      if (hit(this._probe)) break;
      t = i / n;
    }
    c.lerpVectors(pivot, c, t);
  }

  // ------------------------------------------------------------ sounds

  /** SimplyGo reader: a short bright double beep. */
  private beep() {
    const ctx = this.host.audio();
    if (!ctx) return;
    try {
      const t = ctx.currentTime + 0.01;
      for (const [d, f] of [[0, 2730], [0.11, 2730]] as [number, number][]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'square';
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + d);
        g.gain.exponentialRampToValueAtTime(0.05, t + d + 0.005);
        g.gain.setValueAtTime(0.05, t + d + 0.07);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.09);
        o.connect(g).connect(ctx.destination);
        o.start(t + d);
        o.stop(t + d + 0.1);
      }
    } catch {
      // ignore
    }
  }

  /** Bell: the two-tone "ding" over the cab. */
  private ding() {
    const ctx = this.host.audio();
    if (!ctx) return;
    try {
      const t = ctx.currentTime + 0.01;
      for (const [d, f] of [[0, 1318], [0.18, 1046]] as [number, number][]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + d);
        g.gain.exponentialRampToValueAtTime(0.12, t + d + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.9);
        o.connect(g).connect(ctx.destination);
        o.start(t + d);
        o.stop(t + d + 1);
      }
    } catch {
      // ignore
    }
  }

  /** Dev / tests. */
  debug() {
    const r = this.ride;
    return {
      riding: Boolean(r),
      state: r?.state ?? null,
      deck: r?.deck ?? null,
      local: r ? [+r.p.x.toFixed(2), +r.p.y.toFixed(2), +r.p.z.toFixed(2)] : null,
      bell: r?.bell ?? false,
      busV: r ? +r.bus.v.toFixed(2) : null,
      doors: r ? +(this.doorK.get(r.bus) ?? 0).toFixed(2) : null,
      crews: this.crews.size,
      hijackedPassengers: this.hijacked ? this.hijacked.crew.passengers.map((p) => p.state) : null,
    };
  }

  /** Dev / tests: put the player at a spot in the current bus. */
  debugPlace(x: number, z: number, deck = 0) {
    const r = this.ride;
    if (!r) return false;
    r.p.set(x, r.plan.decks[deck].floor, z);
    r.deck = deck;
    r.state = 'walk';
    r.path = [];
    return true;
  }
}
