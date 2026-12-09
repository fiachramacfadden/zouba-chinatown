// Driver input from every device, blended into one analogue DriveInput.
//   keyboard: digital keys eased so they behave like a stick and pedals (quick at low speed, calmer at
//             speed; flicking to the other side goes through centre fast)
//   gamepad:  left stick steers (dead zone + curve), right trigger accelerates, left trigger brakes and
//             reverses, RB or A is the handbrake; Y, Back and R3 are passed on as the keyboard's F, V and C
//   touch:    drive/touchControls.ts writes into `touch`
import type { DriveInput } from './vehicleDynamics';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const approach = (v: number, target: number, rate: number) => (v < target ? Math.min(target, v + rate) : Math.max(target, v - rate));

export interface TouchDrive {
  active: boolean;
  steer: number; // -1..1, + = left
  throttle: number;
  brake: number;
  handbrake: boolean;
}

/** Shared with the on-screen controls. */
export const touchDrive: TouchDrive = { active: false, steer: 0, throttle: 0, brake: 0, handbrake: false };

/** Stick response: dead zone, then a curve that is fine round the centre and full at the edge. */
export function stickCurve(x: number, dead = 0.12, expo = 1.7) {
  const a = Math.abs(x);
  if (a <= dead) return 0;
  const n = Math.min(1, (a - dead) / (1 - dead));
  return Math.sign(x) * Math.pow(n, expo);
}

/** Buttons that act as keyboard keys (pressed state mirrored as key events so the rest of the game sees them). */
const PAD_KEYS: [number, string][] = [
  [3, 'KeyF'], // Y / triangle: get in or out
  [8, 'KeyV'], // Back / Share: camera
  [11, 'KeyC'], // R3: look behind
];

export class DriveInputReader {
  readonly out: DriveInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  /** Which device drove the last frame (for prompts and tests). */
  device: 'keyboard' | 'gamepad' | 'touch' = 'keyboard';
  private kSteer = 0;
  private kThr = 0;
  private kBrk = 0;
  private padHeld = new Set<string>();

  reset() {
    this.kSteer = this.kThr = this.kBrk = 0;
    const o = this.out;
    o.throttle = o.brake = o.steer = 0;
    o.handbrake = false;
  }

  /**
   * @param speed road speed (m/s): keyboard steering is slower to wind on at speed
   * @param frozen the car is being brought to a stop by the game (getting out): ignore the driver
   */
  update(dt: number, keys: Set<string>, speed: number, vLong: number, frozen: boolean): DriveInput {
    const o = this.out;
    if (frozen) {
      this.kSteer = approach(this.kSteer, 0, dt * 6);
      this.kThr = 0;
      o.throttle = 0;
      o.brake = vLong > 1 ? 1 : 0;
      o.steer = this.kSteer;
      o.handbrake = true;
      return o;
    }
    // ---- keyboard, eased
    const up = keys.has('KeyW') || keys.has('ArrowUp');
    const down = keys.has('KeyS') || keys.has('ArrowDown');
    const left = keys.has('KeyA') || keys.has('ArrowLeft');
    const right = keys.has('KeyD') || keys.has('ArrowRight');
    const want = (left ? 1 : 0) - (right ? 1 : 0);
    const sk = clamp(speed / 30, 0, 1);
    let rate: number;
    if (want === 0) rate = 5.5 + 2 * sk; // let go: back to centre
    else if (want * this.kSteer < 0) rate = 9; // flick to the other side: through centre quickly
    else rate = 4.6 - 2.2 * sk; // winding on: quick in town, measured at speed
    this.kSteer = approach(this.kSteer, want, rate * dt);
    this.kThr = approach(this.kThr, up ? 1 : 0, dt * (up ? 6 : 10));
    this.kBrk = approach(this.kBrk, down ? 1 : 0, dt * (down ? 9 : 12));
    let steer = this.kSteer, thr = this.kThr, brk = this.kBrk;
    let hb = keys.has('Space');
    let dev: DriveInputReader['device'] = 'keyboard';

    // ---- gamepad
    const pad = readPad();
    if (pad) {
      const ps = -stickCurve(pad.axes[0] ?? 0);
      const pt = triggerCurve(pad.buttons[7]?.value ?? 0);
      const pb = triggerCurve(pad.buttons[6]?.value ?? 0);
      const ph = Boolean(pad.buttons[5]?.pressed || pad.buttons[0]?.pressed);
      if (Math.abs(ps) > 0.01 || pt > 0.01 || pb > 0.01 || ph) dev = 'gamepad';
      if (Math.abs(ps) > Math.abs(steer)) steer = ps;
      thr = Math.max(thr, pt);
      brk = Math.max(brk, pb);
      hb = hb || ph;
      this.padKeys(pad);
    }

    // ---- touch
    if (touchDrive.active) {
      if (Math.abs(touchDrive.steer) > 0.01 || touchDrive.throttle > 0 || touchDrive.brake > 0 || touchDrive.handbrake) dev = 'touch';
      if (Math.abs(touchDrive.steer) > Math.abs(steer)) steer = touchDrive.steer;
      thr = Math.max(thr, touchDrive.throttle);
      brk = Math.max(brk, touchDrive.brake);
      hb = hb || touchDrive.handbrake;
    }
    this.device = dev;
    o.steer = clamp(steer, -1, 1);
    o.throttle = clamp(thr, 0, 1);
    o.brake = clamp(brk, 0, 1);
    o.handbrake = hb;
    return o;
  }

  /** Mirror a few pad buttons as key events. */
  private padKeys(pad: Gamepad) {
    for (const [idx, code] of PAD_KEYS) {
      const on = Boolean(pad.buttons[idx]?.pressed);
      if (on === this.padHeld.has(code)) continue;
      if (on) this.padHeld.add(code);
      else this.padHeld.delete(code);
      window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code.replace('Key', '').toLowerCase(), bubbles: true }));
    }
  }
}

/** Triggers: a small dead zone, then slightly progressive (fine control just off the stop). */
function triggerCurve(v: number) {
  if (v < 0.04) return 0;
  return Math.pow((v - 0.04) / 0.96, 1.25);
}

/** The first connected standard gamepad, if any (tests may plant one on window.__zbPad). */
function readPad(): Gamepad | null {
  const fake = (window as unknown as { __zbPad?: Gamepad | null }).__zbPad;
  if (fake) return fake;
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
  let pads: (Gamepad | null)[];
  try {
    pads = navigator.getGamepads();
  } catch {
    return null;
  }
  for (const p of pads) if (p && p.connected && p.buttons.length >= 8) return p;
  return null;
}
