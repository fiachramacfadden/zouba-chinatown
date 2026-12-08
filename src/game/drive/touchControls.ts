// On-screen driving controls for phones and tablets: a steering pad under the left thumb (slide left and
// right, analogue), accelerator and brake pedals under the right thumb (press further up the pedal for
// more), a handbrake, and small buttons for getting out and the camera. Shown only while driving and only
// on touch screens (or with ?touch for testing). Writes into driveInput's `touchDrive`.
import { touchDrive } from './driveInput';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

let root: HTMLDivElement | null = null;
let knob: HTMLDivElement | null = null;
let shown = false;

export function touchWanted() {
  if (typeof window === 'undefined') return false;
  if (new URLSearchParams(location.search).has('touch')) return true;
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
}

function key(code: string, down: boolean) {
  window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code.replace('Key', '').toLowerCase(), bubbles: true }));
}

function el(css: Partial<CSSStyleDeclaration>, html = '') {
  const d = document.createElement('div');
  Object.assign(d.style, {
    position: 'absolute', touchAction: 'none', userSelect: 'none', webkitUserSelect: 'none', boxSizing: 'border-box',
    display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.92)',
    font: '600 12px/1 system-ui, -apple-system, sans-serif', letterSpacing: '0.04em',
  } as Partial<CSSStyleDeclaration>, css);
  (d.style as unknown as Record<string, string>).webkitTapHighlightColor = 'transparent';
  (d.style as unknown as Record<string, string>).webkitTouchCallout = 'none';
  d.innerHTML = html;
  return d;
}

const GLASS: Partial<CSSStyleDeclaration> = { background: 'rgba(12,14,18,0.42)', border: '1.5px solid rgba(255,255,255,0.34)', backdropFilter: 'blur(6px)' };

function build() {
  root = el({ position: 'fixed', inset: '0', zIndex: '40', pointerEvents: 'none', display: 'none' }) as HTMLDivElement;
  root.id = 'touch-drive';
  const safeL = 'max(18px, env(safe-area-inset-left))', safeR = 'max(18px, env(safe-area-inset-right))', safeB = 'max(18px, env(safe-area-inset-bottom))';

  // ---- steering: a wide pad; the knob follows the thumb, springs back on release
  const pad = el({ ...GLASS, left: safeL, bottom: `calc(${safeB} + 6px)`, width: 'min(44vw, 300px)', height: '86px', borderRadius: '43px', pointerEvents: 'auto' });
  pad.setAttribute('aria-label', 'Steer');
  knob = el({ width: '70px', height: '70px', borderRadius: '50%', background: 'rgba(255,255,255,0.24)', border: '1.5px solid rgba(255,255,255,0.6)', position: 'relative', pointerEvents: 'none', willChange: 'transform' },
    '<svg width="34" height="14" viewBox="0 0 34 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2 2 7l6 5M26 2l6 5-6 5"/></svg>') as HTMLDivElement;
  pad.appendChild(knob);
  let steerId = -1;
  const steerAt = (e: PointerEvent) => {
    const r = pad.getBoundingClientRect();
    const half = Math.max(40, (r.width - 78) / 2);
    const x = clamp((e.clientX - (r.left + r.width / 2)) / half, -1, 1);
    // a little dead zone at centre, then slightly progressive
    const a = Math.abs(x) < 0.06 ? 0 : (Math.abs(x) - 0.06) / 0.94;
    touchDrive.steer = -Math.sign(x) * Math.pow(a, 1.35);
    knob!.style.transform = `translateX(${x * half}px)`;
  };
  pad.addEventListener('pointerdown', (e) => { steerId = e.pointerId; pad.setPointerCapture(e.pointerId); knob!.style.transition = 'none'; steerAt(e); e.preventDefault(); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === steerId) steerAt(e); });
  const steerEnd = (e: PointerEvent) => {
    if (e.pointerId !== steerId) return;
    steerId = -1;
    touchDrive.steer = 0;
    knob!.style.transition = 'transform 140ms cubic-bezier(0.2, 0.8, 0.2, 1)';
    knob!.style.transform = 'translateX(0)';
  };
  pad.addEventListener('pointerup', steerEnd);
  pad.addEventListener('pointercancel', steerEnd);
  root.appendChild(pad);

  // ---- pedals: tall, so sliding the thumb up the pedal gives more
  const pedal = (label: string, right: string, w: number, h: number, set: (v: number) => void, tint: string) => {
    const p = el({ ...GLASS, right, bottom: `calc(${safeB} + 6px)`, width: `${w}px`, height: `${h}px`, borderRadius: '18px', pointerEvents: 'auto', alignItems: 'flex-end', paddingBottom: '12px', overflow: 'hidden' }, `<span style="position:relative;z-index:1">${label}</span>`);
    p.setAttribute('aria-label', label);
    const fill = el({ left: '0', right: '0', bottom: '0', height: '0%', background: tint, pointerEvents: 'none' });
    p.insertBefore(fill, p.firstChild);
    let id = -1;
    const at = (e: PointerEvent) => {
      const r = p.getBoundingClientRect();
      const v = clamp(0.45 + (0.55 * (r.bottom - 10 - e.clientY)) / (r.height * 0.6), 0.45, 1);
      set(v);
      fill.style.height = `${Math.round(v * 100)}%`;
    };
    p.addEventListener('pointerdown', (e) => { id = e.pointerId; p.setPointerCapture(e.pointerId); at(e); e.preventDefault(); });
    p.addEventListener('pointermove', (e) => { if (e.pointerId === id) at(e); });
    const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; set(0); fill.style.height = '0%'; };
    p.addEventListener('pointerup', end);
    p.addEventListener('pointercancel', end);
    root!.appendChild(p);
  };
  pedal('GO', safeR, 84, 132, (v) => (touchDrive.throttle = v), 'rgba(52,199,89,0.42)');
  pedal('BRAKE', `calc(${safeR} + 96px)`, 76, 104, (v) => (touchDrive.brake = v), 'rgba(255,69,58,0.42)');

  // ---- handbrake (hold) and the two small buttons
  const hold = (label: string, css: Partial<CSSStyleDeclaration>, on: (down: boolean) => void) => {
    const b = el({ ...GLASS, pointerEvents: 'auto', minWidth: '48px', minHeight: '48px', borderRadius: '24px', padding: '0 14px', ...css }, label);
    b.setAttribute('role', 'button');
    b.setAttribute('aria-label', label);
    let id = -1;
    b.addEventListener('pointerdown', (e) => { id = e.pointerId; b.setPointerCapture(e.pointerId); b.style.background = 'rgba(255,255,255,0.3)'; on(true); e.preventDefault(); });
    const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; b.style.background = GLASS.background as string; on(false); };
    b.addEventListener('pointerup', end);
    b.addEventListener('pointercancel', end);
    root!.appendChild(b);
  };
  hold('HANDBRAKE', { right: `calc(${safeR} + 96px)`, bottom: `calc(${safeB} + 122px)`, height: '48px' }, (d) => (touchDrive.handbrake = d));
  hold('EXIT', { left: safeL, bottom: `calc(${safeB} + 108px)`, height: '48px' }, (d) => key('KeyF', d));
  hold('VIEW', { left: `calc(${safeL} + 84px)`, bottom: `calc(${safeB} + 108px)`, height: '48px' }, (d) => key('KeyV', d));

  root.addEventListener('contextmenu', (e) => e.preventDefault());
  document.body.appendChild(root);
}

/** Show or hide the driving controls (called every frame; cheap when nothing changes). */
export function setTouchDriving(driving: boolean) {
  const want = driving && touchWanted();
  if (want === shown) return;
  shown = want;
  if (want && !root) build();
  if (!root) return;
  root.style.display = want ? 'block' : 'none';
  touchDrive.active = want;
  if (!want) {
    touchDrive.steer = touchDrive.throttle = touchDrive.brake = 0;
    touchDrive.handbrake = false;
    if (knob) knob.style.transform = 'translateX(0)';
  }
}
