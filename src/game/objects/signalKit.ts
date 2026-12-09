import * as THREE from 'three';
import { hexBolt, lathe, Mesher, ObjectLod, rbox, RT, sweepYZ, barSection, T, type DetailObject, type Rect } from './kit';
import { objectMaterial } from './materials';

/**
 * Traffic-signal furniture, measured from the Stamford Rd close-ups (look-only set,
 * set3/push_button_signal 01-08) and the Maxwell Rd photograph (traffic_light/traffic_light_1):
 *  - vehicle head: three matt black modules 0.30 m square and 0.174 m deep (a 0.152 m body and a
 *    22 mm door), each door with a moulded rim round a 200 mm clear lens, two brass slotted screws
 *    on the left, two hinge lugs on the right and the maker's label at the bottom right; a glossy
 *    tube cowl 0.243 m long, cut away underneath (the cut rises from the root to a rounded corner,
 *    the front edge is raked back); end plates top and bottom; black brackets: a conical cup under
 *    (and over) the stack, an arm, and a plate bolted to the post with two hex bolts
 *  - pedestrian head: two modules 0.29 x 0.30 m, the door nearly all aperture in a shallow rim
 *    with a screw at 3 and 9 o'clock, a label at the bottom left, the same black brackets
 *  - push button unit (still not in any photograph: generic housing, plate and button; unverified)
 *  - post: bare galvanised pipe (130 mm measured at Maxwell Rd, 163 mm at Stamford Rd) with a flat
 *    cap and lug, a riveted tag plate; the base is in no photograph and is a plain collar
 * No photograph shows a backing board on a Singapore head, so none is built.
 *
 * The lit aspects are objects/signalLens.ts (LED dot lenses, cowl glow, pedestrian figures and
 * countdown); the game's older flat lens mesh still fits: vehicle lenses 0.2 m at y = 0.3, 0, -0.3,
 * z = 0.103; pedestrian lenses 0.24 m at y = +-0.15, z = 0.092.
 * Local frame: head centre at the origin, facing +z; the post axis is at z = -fit.off.
 * The builders take the post they hang on (`SignalFit`): the default is the game's present
 * placement (114 mm post, heads 0.267 / 0.247 m in front of its axis: long arms); SIGNAL_REAL is
 * the photographed fit (130 mm post, the head's back 12 mm off the post).
 *
 * Triangles (measured, default fit): see docs/objects/notes/signalPole.md.
 * Textures: one shared 1024 set `signal` (albedo, normal, ORM) and the shared plastic and
 * galvanised detail tiles.
 */
export const SIGNAL_RECTS = {
  vehBody: [0, 0, 520, 280],
  vehDoor: [524, 0, 500, 170],
  rim: [524, 174, 500, 50],
  visorEdge: [524, 228, 500, 20],
  endPlate: [524, 252, 240, 28],
  cup: [768, 252, 256, 28],
  visorOut: [0, 284, 510, 200],
  visorIn: [514, 284, 510, 200],
  pedBody: [0, 488, 520, 260],
  pedDoor: [524, 488, 500, 150],
  pedRim: [524, 642, 500, 60],
  arm: [524, 706, 250, 40],
  bracket: [778, 706, 120, 40],
  cap: [902, 706, 120, 40],
  btnBox: [0, 752, 300, 150],
  btnPlate: [304, 752, 180, 236],
  btn: [488, 752, 90, 90],
  bolt: [582, 752, 64, 64],
  brass: [650, 752, 64, 64],
  hinge: [718, 752, 100, 64],
  tag: [692, 820, 126, 84],
  btnBack: [488, 846, 200, 60],
  label: [488, 910, 200, 56],
  pedLabel: [488, 968, 200, 56],
  band: [0, 906, 300, 24],
  cable: [0, 934, 300, 20],
  postLow: [824, 752, 200, 200],
  postHigh: [824, 956, 200, 68],
} satisfies Record<string, Rect>;

/** The post a head hangs on: its radius and how far its axis is behind the head's origin. */
export interface SignalFit {
  rPole: number;
  off: number;
}
/** The game's present placement (ltaFurniture.ts: R_POLE 0.057, heads 0.21 / 0.19 m off its surface). */
export const SIGNAL = { rPole: 0.057, vehOff: 0.267, pedOff: 0.247 };
/** As photographed: a 130 mm post, the back of each head 12 mm off it. */
export const SIGNAL_REAL = { rPole: 0.065, vehOff: 0.156, pedOff: 0.152 };
/** Lens seats (head frame), the numbers the lens instances are placed with. */
export const SIGNAL_LENS = { vehZ: 0.103, vehD: 0.2, vehY: [0.3, 0, -0.3], pedZ: 0.092, pedD: 0.24, pedY: [0.15, -0.15] };
/** Cowl: tube radius (outside), length over the top, door face it springs from (head frame z). */
export const SIGNAL_COWL = { r: 0.1165, len: 0.243, z0: 0.095, wall: 0.0025 };
type Q = 0 | 1 | 2;

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k));
  return b + (a - b) * h - k * h * (1 - h);
};
/** Half angle (from the top) the cowl wraps at its root: the cut starts 0.54 r below the axis. */
const COWL_AMAX = Math.acos(-0.54);
/**
 * A point of the cowl tube of radius r: u 0..1 round from the lower left over the top to the lower
 * right, v 0..1 from the door to the free edge. x, y are about the lens axis, z is in the head
 * frame. Side view measured in traffic_light_1: the lower edge rises from 0.54 r below the axis at
 * the root to 0.1 r below it at 0.8 of the length, then a rounded corner and a front edge raked
 * forward to the full length at the crown.
 */
export function cowlPoint(u: number, v: number, r: number, out: THREE.Vector3): THREE.Vector3 {
  const C = SIGNAL_COWL;
  const a = (Math.min(1, Math.max(0, u)) * 2 - 1) * COWL_AMAX;
  const c = Math.cos(a);
  const front = C.len * (0.8 + 0.2 * Math.pow(Math.min(1, Math.max(0, (c + 0.1) / 1.1)), 0.8));
  const cut = Math.max(0, (0.8 * C.len * (c + 0.54)) / 0.44);
  const len = Math.max(0, smin(front, cut, 0.03));
  const z = Math.min(1, Math.max(0, v)) * len;
  const rr = r * (1 + 0.02 * (z / C.len));
  // the tube droops 2.3 degrees
  return out.set(Math.sin(a) * rr, c * rr - 0.04 * z, C.z0 + z);
}

function cowl(m: Mesher, q: Q, y: number) {
  const R = SIGNAL_RECTS, C = SIGNAL_COWL;
  const n = q === 0 ? 40 : q === 1 ? 12 : 6, nv = q === 0 ? 4 : 1;
  const surf = (r: number, flip: boolean, rect: Rect) =>
    m.grid(n, nv, (u, v, out) => { cowlPoint(u, v, r, out); out.y += y; }, rect, 0.5, C.len, { flip });
  surf(C.r, false, R.visorOut);
  surf(C.r - C.wall, true, R.visorIn);
  if (q === 0) {
    // the free edge, 2.5 mm thick
    m.grid(n, 1, (u, v, out) => { cowlPoint(u, 1, C.r - C.wall * (1 - v), out); out.y += y; }, R.visorEdge, 0.6, C.wall, { flip: true });
  }
}

/** Black bracket: a conical cup on the head's end plate, an arm, a plate with two bolts on the post. */
function bracket(m: Mesher, q: Q, yEnd: number, s: 1 | -1, zc: number, fit: SignalFit, top: boolean) {
  const R = SIGNAL_RECTS;
  const zPost = -(fit.off - fit.rPole); // the post's front surface
  // cup: wide at the head, narrowing away from it, with a lock nut
  let f = m.vertexCount;
  lathe(m, [[0.03, 0, 's'], [0.03, 0.004, 's'], [0.027, 0.006], [0.018, 0.026], [0.013, 0.034, 's'], [0.013, 0.04, 's'], [0.0005, 0.04]], R.cup, { seg: q === 0 ? 24 : 8, sub: q === 0 ? 2 : 1 });
  m.transform(f, RT(0, yEnd, zc, s > 0 ? 0 : Math.PI, 0, 0));
  if (top) {
    // over the head: a flat bar straight back to a plate that hangs down the post behind the head
    const yb = yEnd + 0.03;
    rbox(m, 0.03, 0.012, Math.abs(zPost - zc) + 0.012, 0.002, R.arm, T(0, yb, (zPost + zc) / 2 + 0.004), { seg: 1 });
    rbox(m, 0.072, 0.07, 0.008, 0.002, R.bracket, T(0, yEnd + 0.001, zPost + 0.004), { seg: 1 });
    if (q === 0) for (const sx of [-1, 1]) hexBolt(m, 0.013, 0.006, R.bolt, RT(sx * 0.025, yEnd + 0.018, zPost + 0.008, Math.PI / 2, 0, 0), { washer: 0.009 });
    return;
  }
  // under the head: the plate is on the post below, the arm comes up to the cup at an angle
  const yp = yEnd + s * 0.118;
  rbox(m, 0.046, 0.115, 0.008, 0.002, R.bracket, T(0, yp, zPost + 0.004), { seg: 1 });
  const a = new THREE.Vector3(0, yEnd + s * 0.04, zc), b = new THREE.Vector3(0, yp - s * 0.02, zPost + 0.014);
  const path = Array.from({ length: 5 }, (_, i) => a.clone().lerp(b, i / 4));
  f = m.vertexCount;
  sweepYZ(m, path, barSection(0.032, 0.013, 0.002), R.arm);
  if (q === 0) for (const sy of [-1, 1]) hexBolt(m, 0.015, 0.007, R.bolt, RT(0, yp + sy * 0.038 + s * 0.004, zPost + 0.008, Math.PI / 2, 0, 0), { washer: 0.011 });
}

function vehicleHead(q: Q, fit: SignalFit): THREE.BufferGeometry {
  const m = new Mesher();
  const R = SIGNAL_RECTS;
  const zc = -0.02;
  if (q === 2) {
    rbox(m, 0.3, 0.9, 0.174, 0.004, R.vehBody, T(0, 0, 0.008), { seg: 1 });
    for (const y of SIGNAL_LENS.vehY) cowl(m, 2, y);
    return m.build();
  }
  for (const y of SIGNAL_LENS.vehY) {
    if (q === 0) {
      // body and door, a 3 mm shadow gap between modules
      rbox(m, 0.3, 0.297, 0.152, 0.012, R.vehBody, T(0, y, -0.003), { seg: 3 });
      rbox(m, 0.292, 0.291, 0.022, 0.005, R.vehDoor, T(0, y, 0.084), { seg: 2 });
    } else rbox(m, 0.3, 0.297, 0.174, 0.008, R.vehBody, T(0, y, 0.008), { seg: 1 });
    // moulded rim: a flange on the door, the cowl's root ring, and the seat the lens sits in
    const from = m.vertexCount;
    lathe(m, [[0.124, 0, 's'], [0.124, 0.005], [0.121, 0.009], [0.1165, 0.011, 's'], [0.108, 0.011, 's'], [0.106, 0.009], [0.1025, 0.003], [0.1, 0.002]], R.rim, { seg: q === 0 ? 48 : 14, sub: q === 0 ? 2 : 1 });
    m.transform(from, RT(0, y, 0.095, Math.PI / 2, 0, 0));
    cowl(m, q, y);
    if (q === 0) {
      // two brass slotted screws on the left of the door (0.105 of the width in, 0.17 and 0.83 of the height)
      for (const sy of [0.099, -0.099]) {
        const f = m.vertexCount;
        lathe(m, [[0.0058, 0, 's'], [0.0058, 0.003], [0.005, 0.0042, 's'], [0.0005, 0.0044]], R.brass, { seg: 12, sub: 1, seam: 0 });
        m.transform(f, RT(-0.1185, y + sy, 0.095, Math.PI / 2, 0, 0));
      }
      // two hinge lugs on the right edge
      for (const hy of [0.105, -0.105]) rbox(m, 0.01, 0.04, 0.02, 0.003, R.hinge, T(0.151, y + hy, 0.082), { seg: 1 });
      // the maker's label, bottom right of the door
      m.quad(new THREE.Vector3(0.076, y - 0.133, 0.0953), new THREE.Vector3(0.136, y - 0.133, 0.0953), new THREE.Vector3(0.136, y - 0.1162, 0.0953), new THREE.Vector3(0.076, y - 0.1162, 0.0953), R.label);
    }
  }
  // end plates, a little larger than the stack
  for (const s of [1, -1] as const) {
    rbox(m, 0.306, 0.006, 0.166, 0.002, R.endPlate, T(0, s * 0.4515, 0.004), { seg: 1 });
    bracket(m, q, s * 0.4545, s, zc, fit, s > 0);
  }
  return m.build();
}

function pedHead(q: Q, fit: SignalFit): THREE.BufferGeometry {
  const m = new Mesher();
  const R = SIGNAL_RECTS;
  if (q === 2) {
    rbox(m, 0.29, 0.6, 0.16, 0.004, R.pedBody, T(0, 0, 0.005), { seg: 1 });
    return m.build();
  }
  for (const y of SIGNAL_LENS.pedY) {
    if (q === 0) {
      rbox(m, 0.29, 0.297, 0.138, 0.011, R.pedBody, T(0, y, -0.006), { seg: 3 });
      rbox(m, 0.284, 0.291, 0.022, 0.005, R.pedDoor, T(0, y, 0.074), { seg: 2 });
    } else rbox(m, 0.29, 0.297, 0.16, 0.008, R.pedBody, T(0, y, 0.005), { seg: 1 });
    // wide shallow rim round the aperture (0.89 of the width), a little deeper at the top
    const n = q === 0 ? 56 : 16;
    m.grid(n, q === 0 ? 5 : 2, (u, v, out) => {
      const a = u * Math.PI * 2;
      const top = 0.5 + 0.5 * Math.cos(a);
      const prof = [[0.1335, 0], [0.132, 0.008 + 0.01 * top], [0.129, 0.012 + 0.014 * top], [0.124, 0.012 + 0.014 * top], [0.1215, 0.006], [0.1205, 0.001]];
      const x = Math.min(prof.length - 1 - 1e-6, Math.max(0, v) * (prof.length - 1)), i = Math.floor(x), f = x - i;
      const r = prof[i][0] + (prof[i + 1][0] - prof[i][0]) * f, z = prof[i][1] + (prof[i + 1][1] - prof[i][1]) * f;
      out.set(Math.sin(a) * r, y + Math.cos(a) * r, 0.085 + z);
    }, R.pedRim, 0.83, 0.03);
    if (q === 0) {
      // a small screw in the rim at 3 and at 9 o'clock
      for (const sx of [-1, 1]) {
        const f = m.vertexCount;
        lathe(m, [[0.0035, 0, 's'], [0.0035, 0.0015], [0.0025, 0.0024, 's'], [0.0005, 0.0025]], R.bolt, { seg: 10, sub: 1 });
        m.transform(f, RT(sx * 0.1265, y, 0.0968, Math.PI / 2, 0, 0));
      }
      for (const hy of [0.105, -0.105]) rbox(m, 0.01, 0.04, 0.02, 0.003, R.hinge, T(-0.146, y + hy, 0.072), { seg: 1 });
      // label, bottom left
      m.quad(new THREE.Vector3(-0.134, y - 0.137, 0.0853), new THREE.Vector3(-0.07, y - 0.137, 0.0853), new THREE.Vector3(-0.07, y - 0.119, 0.0853), new THREE.Vector3(-0.134, y - 0.119, 0.0853), R.pedLabel);
    }
  }
  for (const s of [1, -1] as const) {
    rbox(m, 0.296, 0.006, 0.152, 0.002, R.endPlate, T(0, s * 0.3015, 0.002), { seg: 1 });
    bracket(m, q, s * 0.3045, s, -0.02, fit, s > 0);
  }
  return m.build();
}

/** Pedestrian push button: die-cast box on the post, instruction plate, a large domed button, wait lamp. Unverified. */
function pushButton(q: Q, rPole: number): THREE.BufferGeometry {
  const m = new Mesher();
  const R = SIGNAL_RECTS;
  // box 110 x 190 x 62, its back saddle against the post (post axis at z = -(rPole + 0.036))
  rbox(m, 0.11, 0.19, 0.062, q === 2 ? 0.003 : 0.008, R.btnBox, undefined, { seg: q === 0 ? 3 : 1 });
  if (q === 2) return m.build();
  // printed plate, 1.2 mm proud
  m.quad(new THREE.Vector3(-0.046, -0.086, 0.0322), new THREE.Vector3(0.046, -0.086, 0.0322), new THREE.Vector3(0.046, 0.086, 0.0322), new THREE.Vector3(-0.046, 0.086, 0.0322), R.btnPlate);
  // button: bezel ring and domed cap
  let f = m.vertexCount;
  lathe(m, [[0.031, 0, 's'], [0.031, 0.006], [0.029, 0.009], [0.0245, 0.009, 's'], [0.024, 0.005, 's'], [0.0235, 0.012], [0.02, 0.0165], [0.012, 0.0195], [0.0005, 0.0205]], R.btn, { seg: q === 0 ? 32 : 12, sub: q === 0 ? 2 : 1 });
  m.transform(f, RT(0, -0.04, 0.032, Math.PI / 2, 0, 0));
  // wait lamp lens
  f = m.vertexCount;
  lathe(m, [[0.011, 0, 's'], [0.011, 0.003], [0.009, 0.0055], [0.0005, 0.0065]], R.btn, { seg: q === 0 ? 16 : 8, sub: 1 });
  m.transform(f, RT(0, 0.062, 0.032, Math.PI / 2, 0, 0));
  // saddle and two bands round the post
  rbox(m, 0.07, 0.16, 0.03, 0.003, R.btnBack, T(0, 0, -0.04), { seg: 1 });
  for (const y of [0.06, -0.06]) {
    f = m.vertexCount;
    lathe(m, [[rPole + 0.0004, -0.008, 's'], [rPole + 0.0016, -0.0075, 's'], [rPole + 0.0016, 0.0075, 's'], [rPole + 0.0004, 0.008]], R.band, { seg: q === 0 ? 28 : 10, sub: 1 });
    m.transform(f, T(0, y, -(rPole + 0.036)));
  }
  if (q === 0) {
    // four tamper-proof screws at the plate corners, cable gland underneath
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      f = m.vertexCount;
      lathe(m, [[0.0042, 0, 's'], [0.0042, 0.0012], [0.003, 0.0022], [0.0005, 0.0024]], R.bolt, { seg: 10, sub: 1 });
      m.transform(f, RT(sx * 0.047, sy * 0.087, 0.031, Math.PI / 2, 0, 0));
    }
    f = m.vertexCount;
    lathe(m, [[0.009, 0, 's'], [0.009, 0.01, 's'], [0.0065, 0.014], [0.0065, 0.03]], R.cable, { seg: 6, sub: 1 });
    m.transform(f, RT(0, -0.095, 0, Math.PI, 0, 0));
  }
  return m.build();
}

/**
 * Signal post: bare galvanised pipe with a flat cap and its lug (Stamford Rd), a riveted tag
 * plate at 1.55 m (Maxwell Rd); the collar at the ground is in no photograph.
 */
function post(q: Q, h: number, r: number): THREE.BufferGeometry {
  const m = new Mesher();
  const R = SIGNAL_RECTS;
  const seg = q === 0 ? 32 : q === 1 ? 12 : 6;
  if (q === 2) {
    lathe(m, [[r, 0], [r, h]], R.postLow, { seg, sub: 1 });
    return m.build();
  }
  const split = Math.min(1.6, h * 0.5);
  lathe(m, [[r + 0.011, 0, 's'], [r + 0.011, 0.045], [r + 0.008, 0.052, 's'], [r + 0.0015, 0.058], [r, 0.062, 's'], [r, split]], R.postLow, { seg, sub: q === 0 ? 2 : 1 });
  lathe(m, [[r, split, 's'], [r, h]], R.postHigh, { seg, sub: 1 });
  lathe(m, [[r, h, 's'], [r + 0.003, h + 0.001, 's'], [r + 0.003, h + 0.006], [r + 0.001, h + 0.008, 's'], [0.0005, h + 0.009]], R.cap, { seg, sub: 1 });
  if (q === 0) {
    // lifting lug with its bolt on the cap
    rbox(m, 0.012, 0.022, 0.04, 0.002, R.cap, T(0.01, h + 0.019, 0.012), { seg: 1 });
    hexBolt(m, 0.013, 0.006, R.bolt, RT(0.016, h + 0.021, 0.012, 0, 0, -Math.PI / 2), { washer: 0.009 });
    // tag plate curved to the pipe, 55 x 37 mm, a rivet above and below
    const a0 = 0.9;
    m.grid(4, 1, (u, v, out) => {
      const a = a0 + (u - 0.5) * (0.055 / r);
      out.set(Math.sin(a) * (r + 0.0012), 1.55 + (v - 0.5) * 0.037, Math.cos(a) * (r + 0.0012));
    }, R.tag, 0.055, 0.037);
    for (const dy of [0.036, -0.036]) {
      const f = m.vertexCount;
      lathe(m, [[0.0045, 0, 's'], [0.004, 0.0018], [0.0005, 0.0026]], R.bolt, { seg: 8, sub: 1 });
      m.transform(f, RT(Math.sin(a0) * r, 1.55 + dy, Math.cos(a0) * r, Math.PI / 2, a0, 0));
    }
  }
  return m.build();
}

type PartId = 'veh' | 'ped' | 'button' | 'post';
const cache = new Map<string, THREE.BufferGeometry>();
const fitOf = (part: PartId, fit?: Partial<SignalFit>): SignalFit => ({ rPole: fit?.rPole ?? SIGNAL.rPole, off: fit?.off ?? (part === 'ped' ? SIGNAL.pedOff : SIGNAL.vehOff) });
export function signalGeometry(part: PartId, q: Q, postH = 3.85, fit?: Partial<SignalFit>): THREE.BufferGeometry {
  const f = fitOf(part, fit);
  const k = [part, q, postH, f.rPole, f.off].join(':');
  let g = cache.get(k);
  if (!g) cache.set(k, (g = part === 'veh' ? vehicleHead(q, f) : part === 'ped' ? pedHead(q, f) : part === 'button' ? pushButton(q, f.rPole) : post(q, postH, f.rPole)));
  return g;
}

function obj(part: PartId, name: string, d: [number, number], fit?: Partial<SignalFit>, postH?: number): DetailObject {
  const galv = part === 'post';
  const lod = (q: Q) =>
    new ObjectLod([{
      name,
      geometry: signalGeometry(part, q, postH, fit),
      material: objectMaterial({ set: 'signal', finish: galv ? 'galv' : 'plastic', level: q, detailStrength: galv ? 0.5 : 0.6, farRoughness: galv ? 0.5 : 0.6, farMetalness: galv ? 0.7 : 0 }),
    }]);
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: d, setNight() {} };
}
/** Vehicle head (three aspects). `fit`: the post it hangs on; default the game's present placement. */
export const buildVehicleHead = (fit?: Partial<SignalFit>) => obj('veh', 'sigVeh', [12, 40], fit);
/** Pedestrian head (red man over green man). */
export const buildPedHead = (fit?: Partial<SignalFit>) => obj('ped', 'sigPed', [12, 40], fit);
/** Push button unit; its saddle and bands fit a post of radius fit.rPole. */
export const buildPushButton = (fit?: Partial<SignalFit>) => obj('button', 'sigButton', [8, 28], fit);
/** Galvanised post of the given height and radius (default 3.85 m, the game's 57 mm radius). */
export const buildSignalPost = (o: { height?: number; rPole?: number } = {}) => obj('post', 'sigPost', [12, 40], { rPole: o.rPole }, o.height ?? 3.85);
