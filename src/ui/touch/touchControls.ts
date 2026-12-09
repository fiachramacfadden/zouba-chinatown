// On-screen controls for phones and tablets, in the shared look (styles: ../ui-touch.css).
//
// Driving: a steering track under the left thumb, 走 (go) and 停 (stop) pedals under the right, a
// handbrake, 下车 (get out) and the camera. On foot: a move stick that appears where the left thumb
// lands (push it to the edge to run), a look drag on the right half (engine.cameraLookBy when the
// build has it), and one button for E.
// Everything is an outline until it is touched: nothing covers the street.
//
// Driving writes into a TouchDrive object (the contract in src/game/drive/driveInput.ts: steer -1..1
// with + = left, throttle and brake 0..1, handbrake, active). Pass that object to setTouchDriving();
// without one, the controls press the keyboard keys instead (W/S/A/D, Space), so they work on any build.

export interface TouchDrive {
  active: boolean;
  steer: number;
  throttle: number;
  brake: number;
  handbrake: boolean;
}
/** Used when the game does not hand in its own. */
export const touchDriveLocal: TouchDrive = { active: false, steer: 0, throttle: 0, brake: 0, handbrake: false };

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export function touchWanted(): boolean {
  if (typeof window === 'undefined') return false;
  if (new URLSearchParams(location.search).has('touch')) return true;
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
}

const held = new Set<string>();
function key(code: string, down: boolean) {
  if (down === held.has(code)) return;
  if (down) held.add(code);
  else held.delete(code);
  const k = code === 'Space' ? ' ' : code.startsWith('Shift') ? 'Shift' : code.replace('Key', '').toLowerCase();
  window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: k, bubbles: true, shiftKey: held.has('ShiftLeft') }));
}

function el(cls: string, label?: string, html = ''): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  if (label) {
    d.setAttribute('role', 'button');
    d.setAttribute('aria-label', label);
  }
  d.innerHTML = html;
  return d;
}

/** one pointer per control, captured, so two thumbs never steal from each other */
function track(node: HTMLElement, on: { down?: (e: PointerEvent) => void; move?: (e: PointerEvent) => void; up?: () => void }) {
  let id = -1;
  node.addEventListener('pointerdown', (e) => {
    if (id !== -1) return;
    id = e.pointerId;
    node.setPointerCapture(e.pointerId);
    node.dataset.on = '';
    on.down?.(e);
    on.move?.(e);
    e.preventDefault();
  });
  node.addEventListener('pointermove', (e) => {
    if (e.pointerId === id) on.move?.(e);
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = -1;
    delete node.dataset.on;
    on.up?.();
  };
  node.addEventListener('pointerup', end);
  node.addEventListener('pointercancel', end);
}

const CAMERA = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h2.2l1.5-2h7.6l1.5 2h2.2A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.5"/></svg>';
const HAND = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-1V4.5a1.5 1.5 0 0 1 3 0V11m0-4.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 7-6.5 7S5 18.5 4.2 16.5L3 13.6a1.4 1.4 0 0 1 2.4-1.3L8 15"/></svg>';

// ---------------------------------------------------------------- driving
let driveRoot: HTMLDivElement | null = null;
let knob: HTMLDivElement | null = null;
let driving = false;
let drive: TouchDrive = touchDriveLocal;
let ownKeys = true;

/** mirror the analogue state onto keys when the game has no touch input of its own */
function mirror() {
  if (!ownKeys) return;
  key('KeyW', drive.throttle > 0);
  key('KeyS', drive.brake > 0);
  key('KeyA', drive.steer > 0.3);
  key('KeyD', drive.steer < -0.3);
  key('Space', drive.handbrake);
}

function buildDrive() {
  const root = (driveRoot = el('zb-touch zb-touch-drive'));
  root.id = 'touch-drive';

  // steering: a track; the knob follows the thumb and springs back
  const pad = el('zb-tc-steer', 'Steer');
  pad.appendChild(el('zb-tc-steer-line'));
  knob = el('zb-tc-knob');
  pad.appendChild(knob);
  const steerAt = (e: PointerEvent) => {
    const r = pad.getBoundingClientRect();
    const half = Math.max(40, (r.width - 64) / 2);
    const x = clamp((e.clientX - (r.left + r.width / 2)) / half, -1, 1);
    const a = Math.abs(x) < 0.06 ? 0 : (Math.abs(x) - 0.06) / 0.94;
    drive.steer = -Math.sign(x) * Math.pow(a, 1.35);
    knob!.style.transform = `translateX(${(x * half).toFixed(1)}px)`;
    mirror();
  };
  track(pad, {
    down: () => (knob!.style.transition = 'none'),
    move: steerAt,
    up: () => {
      drive.steer = 0;
      knob!.style.transition = '';
      knob!.style.transform = 'translateX(0)';
      mirror();
    },
  });
  root.appendChild(pad);

  // pedals: tall, so a thumb further up gives more (0.45 at the bottom edge, 1 near the top)
  const pedal = (cls: string, hz: string, label: string, set: (v: number) => void) => {
    const p = el(`zb-tc-pedal ${cls}`, label, `<i></i><span lang="zh-Hans">${hz}</span>`);
    const fill = p.firstElementChild as HTMLElement;
    track(p, {
      move: (e) => {
        const r = p.getBoundingClientRect();
        const v = clamp(0.45 + (0.55 * (r.bottom - 10 - e.clientY)) / (r.height * 0.6), 0.45, 1);
        set(v);
        fill.style.transform = `scaleY(${v.toFixed(3)})`;
        mirror();
      },
      up: () => {
        set(0);
        fill.style.transform = 'scaleY(0)';
        mirror();
      },
    });
    root.appendChild(p);
  };
  pedal('zb-tc-go', '走', 'Accelerate', (v) => (drive.throttle = v));
  pedal('zb-tc-stop', '停', 'Brake', (v) => (drive.brake = v));

  const hold = (cls: string, label: string, html: string, on: (down: boolean) => void) => {
    const b = el(`zb-tc-btn ${cls}`, label, html);
    track(b, { down: () => on(true), up: () => on(false) });
    root.appendChild(b);
  };
  hold('zb-tc-hand', 'Handbrake', '<span>P</span>', (d) => {
    drive.handbrake = d;
    mirror();
  });
  hold('zb-tc-exit', 'Get out', '<span lang="zh-Hans">下车</span>', (d) => key('KeyF', d));
  hold('zb-tc-view', 'Camera', CAMERA, (d) => key('KeyV', d));

  root.addEventListener('contextmenu', (e) => e.preventDefault());
  document.body.appendChild(root);
}

/**
 * Show or hide the driving controls (safe to call every frame). `state` is the game's own touch
 * input object; leave it out and the controls press keys instead.
 */
export function setTouchDriving(on: boolean, state?: TouchDrive) {
  const want = on && touchWanted();
  if (state && state !== drive) {
    drive = state;
    ownKeys = false;
  }
  if (want === driving) return;
  driving = want;
  if (want && !driveRoot) buildDrive();
  if (!driveRoot) return;
  driveRoot.dataset.show = want ? '' : 'no';
  document.body.classList.toggle('zb-touch-driving', want);
  drive.active = want;
  if (!want) {
    drive.steer = drive.throttle = drive.brake = 0;
    drive.handbrake = false;
    mirror();
    if (knob) knob.style.transform = 'translateX(0)';
  }
}

// ---------------------------------------------------------------- on foot
let walkRoot: HTMLDivElement | null = null;
let walking = false;

function buildWalk() {
  const root = (walkRoot = el('zb-touch zb-touch-walk'));
  root.id = 'touch-walk';

  // the move stick: appears under the thumb, anywhere in the lower left
  const zone = el('zb-tc-move', 'Move');
  const base = el('zb-tc-stick');
  const nub = el('zb-tc-nub');
  base.appendChild(nub);
  zone.appendChild(base);
  let ox = 0;
  let oy = 0;
  const R = 46;
  const release = () => ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft'].forEach((c) => key(c, false));
  track(zone, {
    down: (e) => {
      const r = zone.getBoundingClientRect();
      ox = clamp(e.clientX, r.left + R + 8, r.right - R - 8);
      oy = clamp(e.clientY, r.top + R + 8, r.bottom - R - 8);
      base.style.transform = `translate(${(ox - r.left - R).toFixed(0)}px, ${(oy - r.top - R).toFixed(0)}px)`;
    },
    move: (e) => {
      let dx = (e.clientX - ox) / R;
      let dy = (e.clientY - oy) / R;
      const m = Math.hypot(dx, dy);
      if (m > 1) {
        dx /= m;
        dy /= m;
      }
      nub.style.transform = `translate(${(dx * R).toFixed(1)}px, ${(dy * R).toFixed(1)}px)`;
      const live = m > 0.22;
      // eight directions on the keys; past the rim you run
      key('KeyW', live && dy < -0.38);
      key('KeyS', live && dy > 0.38);
      key('KeyA', live && dx < -0.38);
      key('KeyD', live && dx > 0.38);
      key('ShiftLeft', m > 0.92);
      base.dataset.run = m > 0.92 ? '' : 'no';
    },
    up: () => {
      nub.style.transform = 'translate(0, 0)';
      release();
    },
  });
  root.appendChild(zone);

  // look: drag anywhere on the right half that is not a control (sent on as mouse drags to the view)
  const look = el('zb-tc-look');
  const canvas = () => document.querySelector('canvas');
  const mouse = (type: string, e: PointerEvent) =>
    (type === 'mousedown' ? canvas() : window)?.dispatchEvent(new MouseEvent(type, { clientX: e.clientX, clientY: e.clientY, movementX: e.movementX, movementY: e.movementY, button: 0, buttons: type === 'mouseup' ? 0 : 1, bubbles: true }));
  // the engine's own touch look when it has one (cameraLookBy: finger movement in CSS px); else mouse drags
  const lookBy = () => (window as unknown as { __zb?: { cameraLookBy?: (dx: number, dy: number) => void } }).__zb?.cameraLookBy;
  let lastLook: PointerEvent | null = null;
  let dragging = false;
  track(look, {
    down: (e) => {
      lastLook = e;
      dragging = !lookBy();
      if (dragging) mouse('mousedown', e);
    },
    move: (e) => {
      const by = lookBy();
      if (by && !dragging && lastLook) by(e.clientX - lastLook.clientX, e.clientY - lastLook.clientY);
      else mouse('mousemove', e);
      lastLook = e;
    },
    up: () => {
      if (dragging && lastLook) mouse('mouseup', lastLook);
      dragging = false;
    },
  });
  root.appendChild(look);

  const act = el('zb-tc-btn zb-tc-act', 'Talk, order, pick up', HAND);
  track(act, { down: () => key('KeyE', true), up: () => key('KeyE', false) });
  root.appendChild(act);
  const car = el('zb-tc-btn zb-tc-car', 'Get in', '<span lang="zh-Hans">上车</span>');
  track(car, { down: () => key('KeyF', true), up: () => key('KeyF', false) });
  root.appendChild(car);

  root.addEventListener('contextmenu', (e) => e.preventDefault());
  document.body.appendChild(root);
}

/** Show or hide the on-foot controls (safe to call every frame). */
export function setTouchWalking(on: boolean) {
  const want = on && touchWanted();
  if (want === walking) return;
  walking = want;
  if (want && !walkRoot) buildWalk();
  if (!walkRoot) return;
  walkRoot.dataset.show = want ? '' : 'no';
  document.body.classList.toggle('zb-touch-walking', want);
  if (!want) ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'KeyE', 'KeyF'].forEach((c) => key(c, false));
}

/**
 * The part of the screen the thumbs and the HUD leave free while the controls are up (CSS px), for a
 * camera that wants to frame the car or the road inside it.
 */
export function touchClearRect(): { x: number; y: number; w: number; h: number } {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const root = driving ? driveRoot : walking ? walkRoot : null;
  let bottom = H;
  if (root) for (const c of root.querySelectorAll<HTMLElement>('.zb-tc-steer, .zb-tc-pedal, .zb-tc-btn, .zb-tc-stick')) bottom = Math.min(bottom, c.getBoundingClientRect().top);
  const top = root ? 96 : 0;
  return { x: 0, y: top, w: W, h: Math.max(0, bottom - top) };
}

// Test hooks: show either set on any screen, and read where the controls are.
if (typeof window !== 'undefined') {
  (window as unknown as { __touch: unknown }).__touch = {
    drive: (on: boolean) => {
      if (on && !touchWanted()) return false;
      setTouchWalking(false);
      setTouchDriving(on);
      return true;
    },
    walk: (on: boolean) => {
      setTouchDriving(false);
      setTouchWalking(on);
      return true;
    },
    clear: touchClearRect,
    state: () => ({ ...drive, driving, walking, keys: [...held] }),
    rects: () =>
      [...document.querySelectorAll<HTMLElement>('.zb-touch:not([data-show="no"]) > *')].map((c) => {
        const r = c.getBoundingClientRect();
        return { cls: c.className, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
      }),
  };
}
