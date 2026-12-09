import * as THREE from 'three';
import { hexBolt, lathe, Mesher, rbox, RT, T, type Rect } from './kit';
import { tube } from './kitExtra';

/**
 * The hero shop front: the opening between two piers of a shophouse ground floor, with everything a
 * person sees from the five-foot way. Roller shutter (housing or open coil, guides, laths, bottom
 * rail, bolts, padlocks) in three states, the sill and step, the first three metres of room
 * (floor, walls, ceiling, back partition with its door), the ceiling services, and the big
 * fittings (steel shelving, glass counter, drinks chiller). The stock and loose things are in
 * shopfrontStock.ts; the assembly, light and levels in shopfrontBuild.ts.
 *
 * Local frame: origin at the middle of the opening on the shopfront line, on the five-foot-way
 * floor. x runs left to right as seen from the street, y up, +z out towards the street; the room
 * is at z < 0.
 *
 * Measured facts are in docs/playbook/shopfronts/MEASUREMENTS.md; what no photograph in the
 * look-only sets shows (the shutter's section, bolts and coil) is built to the common 75 mm
 * curved-lath shutter and is listed there as unverified.
 */
export type ShopType = 'souvenir' | 'provision' | 'eating' | 'restaurant' | 'medicine' | 'tailor' | 'changer';
export type ShutterState = 'open' | 'half' | 'closed';
export type Q = 0 | 1 | 2;

export interface ShopfrontSpec {
  /** clear opening between the piers, and its height to the underside of the head (m) */
  w: number;
  h: number;
  /** depth of the five-foot way in front (the spill never goes beyond it) */
  walk: number;
  /** depth of the room built behind the opening (at most ROOM_MAX) */
  depth: number;
  /** room beyond the opening on either side, up to the party walls */
  padL: number;
  padR: number;
  type: ShopType;
  state: ShutterState;
  seed: number;
  /** housing over the opening (true) or an open coil on end plates (false); from the seed if not given */
  boxed?: boolean;
  /** paint of the shutter (multiplies the baked light grey): linear RGB; from the seed if not given */
  tint?: [number, number, number];
  /** x of the two columns of the bay on the column line (the unit's boundaries), for the light the shop throws on them at night */
  colL?: number;
  colR?: number;
}

export const ROOM_MAX = 3.2;
/** metres the curtain rect of the atlas stands for */
export const CURT = { W: 5.0, H: 3.0, pitch: 0.075 };
/** shutter housing: height and depth; the curtain's plane in front of the shopfront line */
// (guides 75 x 37 mm and a 19 mm deep lath: manufacturers' data for 75 mm steel shutters, MEASUREMENTS.md)
export const SHUT = { boxH: 0.36, boxD: 0.38, boxZ: 0.05, zc: 0.09, guideW: 0.075, guideD: 0.037, barH: 0.06 };
/** room floor above the five-foot way (one low step), ceiling above the opening's head */
export const STEP = 0.04, CEIL_UP = 0.45;

/** `sfront` atlas (2048): the shutter, the shell of the room and the big fittings */
export const SFA = 2048;
export const SFR = {
  curtain: [0, 0, 2048, 640],
  boxFront: [0, 644, 2048, 120],
  boxBottom: [0, 768, 2048, 100],
  bar: [0, 872, 2048, 36],
  sill: [0, 912, 2048, 40],
  step: [0, 956, 2048, 40],
  floor: [0, 1000, 1024, 640],
  wall: [1028, 1000, 660, 640],
  guide: [1692, 1000, 60, 640],
  boxEnd: [1756, 1000, 120, 120],
  coilEnd: [1756, 1124, 120, 120],
  padlock: [1756, 1248, 120, 100],
  bolt: [1756, 1352, 120, 60],
  hex: [1756, 1416, 56, 56],
  handle: [1816, 1416, 60, 56],
  door: [1756, 1476, 120, 164],
  jamb: [1880, 1000, 168, 640],
  back: [0, 1644, 820, 404],
  ceiling: [824, 1644, 520, 404],
  shelfSteel: [1348, 1644, 340, 100],
  shelfBack: [1348, 1748, 340, 140],
  counter: [1348, 1892, 340, 156],
  fridge: [1692, 1644, 356, 260],
  fridgeIn: [1692, 1908, 176, 140],
  steel: [1872, 1908, 176, 140],
} satisfies Record<string, Rect>;

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** part of a rect: u0..u1 across, v0..v1 up from its bottom edge */
export const sub = (r: Rect, u0: number, v0: number, u1: number, v1: number): Rect => [r[0] + u0 * r[2], r[1] + (1 - v1) * r[3], (u1 - u0) * r[2], (v1 - v0) * r[3]];
export const mid = (r: Rect, s = 0.3): Rect => sub(r, 0.5 - s / 2, 0.5 - s / 2, 0.5 + s / 2, 0.5 + s / 2);
const hsh = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** A rectangle facing +z of M: x0..x1, y0..y1 at depth z. */
export function face(m: Mesher, M: THREE.Matrix4 | null, x0: number, y0: number, x1: number, y1: number, z: number, rect: Rect) {
  const P = (x: number, y: number) => (M ? V(x, y, z).applyMatrix4(M) : V(x, y, z));
  m.quad(P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1), rect);
}
/** A horizontal rectangle facing up (or down) at height y: x0..x1, z0..z1 (z1 nearer the street). */
export function flat(m: Mesher, M: THREE.Matrix4 | null, x0: number, z0: number, x1: number, z1: number, y: number, rect: Rect, down = false) {
  const P = (x: number, z: number) => (M ? V(x, y, z).applyMatrix4(M) : V(x, y, z));
  if (down) m.quad(P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1), rect);
  else m.quad(P(x0, z1), P(x1, z1), P(x1, z0), P(x0, z0), rect);
}
/** Plain box, each face a different rect if wanted: centre at M's origin + (0, h/2, 0). */
export function box(m: Mesher, M: THREE.Matrix4, w: number, h: number, d: number, rect: Rect, o: { top?: Rect; front?: Rect; noBottom?: boolean } = {}) {
  const P = (x: number, y: number, z: number) => V((x * w) / 2, y * h, (z * d) / 2).applyMatrix4(M);
  const side = mid(rect);
  m.quad(P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1), o.front ?? rect);
  m.quad(P(1, 0, -1), P(-1, 0, -1), P(-1, 1, -1), P(1, 1, -1), o.front ? side : rect);
  m.quad(P(1, 0, 1), P(1, 0, -1), P(1, 1, -1), P(1, 1, 1), o.front ? side : rect);
  m.quad(P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1), o.front ? side : rect);
  m.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), o.top ?? side);
  if (!o.noBottom) m.quad(P(-1, 0, -1), P(1, 0, -1), P(1, 0, 1), P(-1, 0, 1), side);
}
export const line = (m: Mesher, pts: THREE.Vector3[], r: number, rect: Rect, seg = 5, M?: THREE.Matrix4) => tube(m, M ? pts.map((p) => p.clone().applyMatrix4(M)) : pts, r, seg, mid(rect, 0.5), { cap: true });

export interface Meshers {
  /** `sfront` */
  F: Mesher;
  /** `sgoods` (2048): printed matter, products, loose things */
  G: Mesher;
  /** tubes and lit faces (emissive, no texture) */
  L: Mesher;
  /** glass (transparent, no texture) */
  X: Mesher;
  /** soft contact shadows on the floor (one small alpha map) */
  Sh: Mesher;
}
export const newMeshers = (): Meshers => ({ F: new Mesher(SFA), G: new Mesher(2048), L: new Mesher(8), X: new Mesher(8), Sh: new Mesher(8) });

// ---- geometry of the room ---------------------------------------------------------------------

export interface RoomFrame {
  x0: number; x1: number; depth: number; floor: number; ceil: number;
  /** walls: local x along the wall, z out of it into the room */
  left: THREE.Matrix4; right: THREE.Matrix4; back: THREE.Matrix4;
  /** fluorescent tubes (ends), for the light term */
  tubes: [THREE.Vector3, THREE.Vector3][];
  /** clear height under the shutter housing */
  clear: number;
  /** does this unit have a boxed housing (else an open coil on end plates) */
  boxed: boolean;
}
export function roomFrame(sp: ShopfrontSpec): RoomFrame {
  const x0 = -sp.w / 2 - sp.padL, x1 = sp.w / 2 + sp.padR, depth = Math.min(ROOM_MAX, sp.depth);
  const ceil = sp.h + CEIL_UP;
  const tubes: [THREE.Vector3, THREE.Vector3][] = [];
  const tl = Math.min(1.2, (x1 - x0) * 0.4);
  for (const z of depth > 2 ? [-0.55, -depth * 0.62] : [-depth * 0.45]) for (const cx of x1 - x0 > 3.4 ? [x0 + (x1 - x0) * 0.27, x0 + (x1 - x0) * 0.73] : [(x0 + x1) / 2]) tubes.push([V(cx - tl / 2, ceil - 0.075, z), V(cx + tl / 2, ceil - 0.075, z)]);
  return {
    x0, x1, depth, floor: STEP, ceil,
    left: RT(x0, 0, 0, 0, Math.PI / 2, 0), right: RT(x1, 0, 0, 0, -Math.PI / 2, 0), back: T(0, 0, -depth),
    tubes, clear: sp.h - SHUT.boxH, boxed: sp.boxed ?? hsh(sp.seed * 3.7) < 0.6,
  };
}

/** Metres the atlas' width stands for in this unit: 5 m, more (the texture a little stretched) for a wider one. */
export const texW = (sp: ShopfrontSpec) => Math.max(CURT.W, sp.w + sp.padL + sp.padR + 0.08);
/** How far the curtain's bottom rail sits above the sill. */
export const curtainBottom = (sp: ShopfrontSpec) => (sp.state === 'closed' ? 0.008 : sp.state === 'half' ? 1.0 : sp.h - SHUT.boxH - 0.09);

/** One lath of the curtain in section: z offset (m, towards the street) at v = 0..1 up the lath. */
const lath = (v: number) => (v < 0.13 ? -0.0045 + 0.002 * (v / 0.13) : 0.0145 * Math.pow(Math.sin((Math.PI * (v - 0.13)) / 0.87), 0.62) - 0.001);

/** The roller shutter: guides, curtain, bottom rail with bolts and padlocks, housing or coil. */
export function shutter(ms: Meshers, sp: ShopfrontSpec, q: Q) {
  const m = ms.F, R = SFR, S = SHUT, w = sp.w, rf = roomFrame(sp);
  const cw = w - 0.03; // the curtain runs 15 mm into each guide
  const yb = curtainBottom(sp);
  const top = rf.boxed ? sp.h - S.boxH + 0.02 : sp.h - 0.17;
  const TW = texW(sp);
  const u0 = 0.5 - cw / 2 / TW, u1 = 0.5 + cw / 2 / TW;
  // dents: where the laths have been kicked and leant on (low and near the middle)
  const dent = (x: number, k: number) => {
    let d = 0;
    for (let i = 0; i < 5; i++) { const cx = (hsh(sp.seed + i * 7.3) - 0.5) * w * 0.8, ck = 3 + Math.floor(hsh(sp.seed * 1.7 + i * 3.1) * 14); const dx = (x - cx) / (0.1 + hsh(sp.seed + i) * 0.14), dk = (k - ck) / 1.6; d += Math.exp(-dx * dx - dk * dk) * (0.004 + 0.006 * hsh(sp.seed * 2.3 + i)); }
    return -d;
  };
  const nLath = Math.ceil((top - (yb + S.barH)) / CURT.pitch);
  const nu = q === 0 ? Math.max(6, Math.round(cw / 0.22)) : 1, nv = q === 0 ? 6 : q === 1 ? 3 : 1;
  for (let k = 0; k < nLath; k++) {
    const y0 = yb + S.barH + k * CURT.pitch;
    if (y0 > top) break;
    const vv0 = (S.barH + k * CURT.pitch) / CURT.H, vv1 = vv0 + CURT.pitch / CURT.H;
    const sag = (hsh(sp.seed + k * 5.1) - 0.5) * 0.0012;
    m.grid(nu, nv, (u, v, out) => out.set((u - 0.5) * cw, y0 + v * CURT.pitch, S.zc + (q === 2 ? 0.004 : lath(Math.min(1, Math.max(0, v)))) + (q === 0 ? dent((u - 0.5) * cw, k) : 0) + sag), sub(R.curtain, u0, vv0, u1, Math.min(1, vv1)), cw, CURT.pitch);
  }
  // bottom rail: a T section with a rubber seal, two lifting handles, the lock and two slide bolts
  {
    const M = T(0, yb, S.zc);
    box(m, M, cw, S.barH, 0.032, sub(R.bar, u0, 0.2, u1, 1), { top: sub(R.bar, u0, 0.5, u1, 0.7) });
    box(m, T(0, yb - 0.008, S.zc), cw, 0.01, 0.045, sub(R.bar, u0, 0, u1, 0.18));
    if (q < 2) for (const sx of [-1, 1]) {
      const hx = sx * Math.min(0.9, cw * 0.28);
      line(m, [V(hx - 0.06, yb + 0.03, S.zc + 0.016), V(hx - 0.06, yb + 0.03, S.zc + 0.05), V(hx + 0.06, yb + 0.03, S.zc + 0.05), V(hx + 0.06, yb + 0.03, S.zc + 0.016)], 0.006, R.handle, q === 0 ? 6 : 4);
      // slide bolt into the guide, with its staple
      const bx = sx * (cw / 2 - 0.16);
      if (q === 0) {
        rbox(m, 0.2, 0.034, 0.008, 0.002, R.bolt, T(bx, yb + 0.03, S.zc + 0.02), { seg: 1 });
        line(m, [V(bx - sx * 0.09, yb + 0.03, S.zc + 0.03), V(bx + sx * (sp.state === 'closed' ? 0.19 : 0.1), yb + 0.03, S.zc + 0.03)], 0.007, R.handle, 6);
        for (const o of [-0.05, 0.05]) rbox(m, 0.014, 0.04, 0.018, 0.003, R.bolt, T(bx + o, yb + 0.03, S.zc + 0.03), { seg: 1 });
      } else box(m, T(bx, yb + 0.013, S.zc + 0.022), 0.2, 0.034, 0.012, R.bolt);
      if (sp.state === 'closed' && q < 2) padlock(m, RT(bx - sx * 0.03, yb + 0.012, S.zc + 0.047, 0, sx * 0.25, 0.12 * sx), q);
    }
    if (q === 0) {
      const f = m.vertexCount;
      lathe(m, [[0.0005, 0], [0.017, 0, 's'], [0.017, 0.006, 's'], [0.011, 0.008, 's'], [0.0005, 0.009]], R.hex, { seg: 12, sub: 1 });
      m.transform(f, RT(0, yb + 0.03, S.zc + 0.016, Math.PI / 2, 0, 0));
    }
  }
  // guides: a channel each side, open towards the curtain
  for (const sx of [-1, 1]) {
    const gx = sx * (w / 2 - 0.004), H = top + 0.02;
    const M = RT(gx, 0, S.zc, 0, sx > 0 ? Math.PI : 0, 0); // local +x points into the opening
    if (q === 2) { box(m, T(sx * (w / 2 - S.guideW / 2), 0, S.zc), S.guideW, H, S.guideD, R.guide); continue; }
    const g = R.guide;
    box(m, M.clone().multiply(T(0.003, 0, 0)), 0.006, H, S.guideD, sub(g, 0, 0, 0.3, 1), { noBottom: true });
    for (const sz of [-1, 1]) box(m, M.clone().multiply(T(S.guideW / 2, 0, sz * (S.guideD / 2 - 0.002))), S.guideW, H, 0.004, sub(g, 0.3, 0, 1, 1), { noBottom: true });
    // fixing lugs to the pier
    if (q === 0) for (const y of [0.3, 1.2, 2.1]) { rbox(m, 0.05, 0.05, 0.006, 0.002, R.bolt, M.clone().multiply(T(0.03, y, -S.guideD / 2 - 0.003)), { seg: 1 }); hexBolt(m, 0.01, 0.005, R.hex, M.clone().multiply(RT(0.03, y, S.guideD / 2 + 0.001, Math.PI / 2, 0, 0)), { washer: 0.009 }); }
  }
  // sill plate under the curtain, with the two bolt sockets
  box(m, T(0, 0, S.zc), w - 0.01, 0.006, 0.1, sub(R.sill, 0.5 - w / 2 / TW, 0, 0.5 + w / 2 / TW, 1));
  // housing
  const by = sp.h - S.boxH, bz = S.boxZ + S.boxD / 2, bw = w + 0.06;
  const bu0 = 0.5 - bw / 2 / TW, bu1 = 0.5 + bw / 2 / TW;
  if (rf.boxed) {
    const P = (x: number, y: number, z: number) => V((x * bw) / 2, by + y * S.boxH, S.boxZ + z * S.boxD);
    m.quad(P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1), sub(R.boxFront, bu0, 0, bu1, 1));
    m.quad(P(-1, 0, 0), P(1, 0, 0), P(1, 0, 1), P(-1, 0, 1), sub(R.boxBottom, bu0, 0, bu1, 1));
    m.quad(P(1, 0, 0), P(-1, 0, 0), P(-1, 1, 0), P(1, 1, 0), sub(R.boxBottom, bu0, 0.3, bu1, 0.7));
    m.quad(P(1, 0, 1), P(1, 0, 0), P(1, 1, 0), P(1, 1, 1), R.boxEnd);
    m.quad(P(-1, 0, 0), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, 0), R.boxEnd);
    if (q === 0) {
      // the access cover's folded lip along the bottom edge and its screws
      rbox(m, bw, 0.012, 0.012, 0.002, sub(R.boxBottom, bu0, 0.85, bu1, 1), T(0, by + 0.004, S.boxZ + S.boxD + 0.004), { seg: 1 });
      const n = Math.max(3, Math.round(bw / 0.45));
      for (let i = 0; i <= n; i++) hexBolt(m, 0.008, 0.003, R.hex, RT(-bw / 2 + 0.05 + ((bw - 0.1) * i) / n, by + 0.045, S.boxZ + S.boxD, Math.PI / 2, 0, 0), { washer: 0.007 });
    }
  } else {
    // open coil: two end plates, the barrel, the rolled curtain
    const cy = sp.h - 0.2, rad = sp.state === 'closed' ? 0.085 : sp.state === 'half' ? 0.125 : 0.155, cz = S.zc + rad;
    for (const sx of [-1, 1]) {
      box(m, T(sx * (bw / 2 - 0.004), by, bz), 0.008, S.boxH, S.boxD, R.coilEnd, { front: R.boxEnd });
      if (q === 0) for (const [dy, dz] of [[0.05, -0.13], [0.05, 0.13], [0.3, -0.13], [0.3, 0.13]]) hexBolt(m, 0.011, 0.005, R.hex, RT(sx * (bw / 2 - 0.009), by + dy, bz + dz, 0, 0, sx * Math.PI / 2), { washer: 0.01 });
    }
    line(m, [V(-bw / 2, cy, cz), V(bw / 2, cy, cz)], 0.022, R.handle, q === 0 ? 8 : 5);
    // the coil: from where the curtain meets it (room side, axle height) up and over towards the street
    const na = q === 0 ? 40 : q === 1 ? 16 : 8;
    m.grid(1, na, (u, v, out) => {
      const th = v * Math.PI * 2;
      const r = rad + (q === 0 ? 0.004 * Math.abs(Math.sin((th * rad * Math.PI) / CURT.pitch)) : 0);
      out.set((u - 0.5) * cw, cy + r * Math.sin(th), cz - r * Math.cos(th));
    }, sub(R.curtain, u0, 0.5, u1, 0.5 + Math.min(0.36, (Math.PI * 2 * rad) / CURT.H)), cw, Math.PI * 2 * rad, { flip: true });
    // spiral edge of the coil at each end
    if (q === 0) for (const sx of [-1, 1]) {
      const f = m.vertexCount;
      lathe(m, [[0.024, 0, 's'], [rad - 0.002, 0, 's']], R.coilEnd, { seg: 24, sub: 1 });
      m.transform(f, RT(sx * (cw / 2), cy, cz, 0, 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2));
    }
  }
}
/** A brass padlock hanging from its shackle; origin at the top of the body. */
export function padlock(m: Mesher, M: THREE.Matrix4, q: Q) {
  const R = SFR;
  if (q > 0) { box(m, M.clone().multiply(T(0, -0.04, 0)), 0.04, 0.04, 0.018, sub(R.padlock, 0, 0, 0.5, 1)); return; }
  rbox(m, 0.042, 0.038, 0.02, 0.004, sub(R.padlock, 0, 0, 0.5, 1), M.clone().multiply(T(0, -0.019, 0)), { seg: 2 });
  const sh: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; sh.push(V(-Math.cos(a) * 0.012, 0.018 + Math.sin(a) * 0.012, 0)); }
  tube(m, [V(-0.012, -0.004, 0), ...sh, V(0.012, -0.004, 0)].map((p) => p.applyMatrix4(M)), 0.0035, 6, sub(R.padlock, 0.55, 0.1, 0.95, 0.9));
}

/** Floor, walls, ceiling, the inside of the front wall, the step, the back partition and its door. */
export function shell(ms: Meshers, sp: ShopfrontSpec, q: Q) {
  const m = ms.F, R = SFR, rf = roomFrame(sp), { x0, x1, depth, floor, ceil } = rf;
  const TW = texW(sp);
  const fu = (x: number) => Math.min(1, Math.max(0, 0.5 + x / TW)), fz = (z: number) => 1 - -z / ROOM_MAX;
  // step: a terrazzo nosing across the opening
  box(m, T(0, 0, -0.06), sp.w, floor, 0.12, sub(R.step, fu(-sp.w / 2), 0, fu(sp.w / 2), 0.45), { top: sub(R.step, fu(-sp.w / 2), 0.5, fu(sp.w / 2), 1), noBottom: true });
  flat(m, null, x0, -depth, x1, -0.12, floor, sub(R.floor, fu(x0), fz(-depth), fu(x1), fz(-0.12)));
  flat(m, null, x0, -depth, x1, 0, ceil, sub(R.ceiling, 0, 0, Math.min(1, (x1 - x0) / TW), depth / ROOM_MAX), true);
  const wr = (a: number, b: number): Rect => sub(R.wall, a / ROOM_MAX, 0, b / ROOM_MAX, Math.min(1, (ceil - floor) / 3.4));
  face(m, rf.left, 0, floor, depth, ceil, 0, wr(0, depth));
  face(m, rf.right, -depth, floor, 0, ceil, 0, wr(0, depth));
  // back partition with a flush door to the store behind
  const bu0 = Math.max(0, fu(x0)), bu1 = Math.min(1, fu(x1));
  face(m, rf.back, x0, floor, x1, ceil, 0, sub(R.back, bu0, 0, bu1, 1));
  const dx = x1 - 0.75 - hsh(sp.seed * 9.1) * 0.5;
  if (q < 2) {
    const D = rf.back.clone().multiply(T(dx, floor, 0));
    box(m, D.clone().multiply(T(0, 0, 0.012)), 0.82, 2.02, 0.024, R.door, { front: R.door, noBottom: true });
    for (const sx of [-1, 1]) box(m, D.clone().multiply(T(sx * 0.445, 0, 0.018)), 0.07, 2.09, 0.036, sub(R.jamb, 0, 0, 0.3, 0.7), { noBottom: true });
    box(m, D.clone().multiply(T(0, 2.02, 0.018)), 0.96, 0.07, 0.036, sub(R.jamb, 0, 0, 0.6, 0.05));
    if (q === 0) { line(m, [V(0.3, 1.0, 0.03), V(0.3, 1.0, 0.075), V(0.2, 1.0, 0.075)], 0.008, R.handle, 6, D); rbox(m, 0.04, 0.14, 0.006, 0.003, R.bolt, D.clone().multiply(T(0.3, 1.0, 0.027)), { seg: 1 }); }
  }
  // the inside of the front wall: above the opening and either side of it
  const Fm = RT(0, 0, 0, 0, Math.PI, 0); // local x = -x, faces -z
  face(m, Fm, -x1, sp.h, -x0, ceil, 0, sub(R.jamb, 0, 0.8, 1, 1));
  if (sp.padR > 0.02) face(m, Fm, -x1, floor, -sp.w / 2, sp.h, 0, sub(R.jamb, 0, 0, Math.min(1, sp.padR / 0.5), 0.8));
  if (sp.padL > 0.02) face(m, Fm, sp.w / 2, floor, -x0, sp.h, 0, sub(R.jamb, 0, 0, Math.min(1, sp.padL / 0.5), 0.8));
  // head of the opening (the soffit of the wall over it)
  flat(m, null, -sp.w / 2, -0.001, sp.w / 2, SHUT.boxZ, sp.h, sub(R.jamb, 0.2, 0.82, 0.8, 0.9), true);
}

/** Ceiling services: battens with their tubes, surface conduit, switch, a ceiling fan. */
export function services(ms: Meshers, sp: ShopfrontSpec, q: Q, G: { batten: Rect; white: Rect; switch: Rect; fanBlade: Rect }) {
  const rf = roomFrame(sp), g = ms.G, L = ms.L;
  for (const [a, b] of rf.tubes) {
    const c = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b);
    box(g, T(c.x, c.y + 0.02, c.z), len + 0.06, 0.05, 0.07, G.batten, { noBottom: false });
    if (q < 2) for (const dz of [-0.02, 0.02]) {
      const f = L.vertexCount;
      lathe(L, [[0.0001, -len / 2], [0.013, -len / 2, 's'], [0.013, len / 2, 's'], [0.0001, len / 2]], [0, 0, 8, 8], { seg: q === 0 ? 10 : 5, sub: 1 });
      L.transform(f, RT(c.x, c.y, c.z + dz, 0, 0, Math.PI / 2));
    } else flat(L, null, c.x - len / 2, c.z - 0.03, c.x + len / 2, c.z + 0.03, c.y, [0, 0, 8, 8], true);
  }
  if (q > 0) return;
  // conduit from the switch by the opening, up the wall and along the ceiling to each batten
  const sx = rf.x1 - 0.02, sy = 1.4, sz = -0.25;
  rbox(g, 0.012, 0.086, 0.15, 0.004, G.switch, T(sx, sy, sz), { seg: 1 });
  line(g, [V(sx, sy + 0.045, sz), V(sx, rf.ceil - 0.012, sz), V(sx - 0.05, rf.ceil - 0.012, sz - 0.05), V(rf.tubes[0][1].x + 0.05, rf.ceil - 0.012, rf.tubes[0][0].z)], 0.008, G.white, 6);
  if (rf.tubes.length > 1) line(g, [V(rf.tubes[0][0].x, rf.ceil - 0.012, rf.tubes[0][0].z - 0.05), V(rf.tubes[rf.tubes.length - 1][0].x, rf.ceil - 0.012, rf.tubes[rf.tubes.length - 1][0].z + 0.05)], 0.008, G.white, 6);
  // ceiling fan: rod, motor, three blades (still)
  if (rf.depth > 2.2) {
    const c = V((rf.x0 + rf.x1) / 2, rf.ceil, -rf.depth * 0.45);
    line(g, [c, V(c.x, c.y - 0.32, c.z)], 0.011, G.white, 6);
    const f = g.vertexCount;
    lathe(g, [[0.0005, -0.1], [0.07, -0.095], [0.1, -0.06], [0.1, -0.02], [0.06, 0.0], [0.02, 0.01]], G.white, { seg: 14, sub: 2 });
    g.transform(f, T(c.x, c.y - 0.32, c.z));
    for (let k = 0; k < 3; k++) {
      const B = RT(c.x, c.y - 0.38, c.z, 0, (k / 3) * Math.PI * 2 + sp.seed, 0);
      for (const s of [1, -1]) g.grid(1, 4, (u, v, out) => out.set(0.1 + v * 0.52, s * 0.002 + (u - 0.5) * 0.02, (u - 0.5) * (0.1 + 0.05 * v)).applyMatrix4(B), G.fanBlade, 0.14, 0.52, { flip: s < 0 });
    }
  }
}

// ---- big fittings -----------------------------------------------------------------------------

export interface ShelfSlot { M: THREE.Matrix4; w: number; d: number; clear: number }
/**
 * A bay of steel shelving standing against a wall: M at the middle of its foot on the wall, x
 * along, z out. Returns where stock can stand (the top of each shelf: origin at its front-left).
 */
export function shelving(ms: Meshers, M: THREE.Matrix4, W: number, H: number, D: number, n: number, q: Q, strip?: Rect): ShelfSlot[] {
  const m = ms.F, R = SFR, slots: ShelfSlot[] = [];
  face(m, M, -W / 2, 0.08, W / 2, H, 0.012, sub(R.shelfBack, 0, 0, Math.min(1, W / 1.3), 1));
  if (q < 2) for (const sx of [-1, 1]) box(m, M.clone().multiply(T(sx * (W / 2 - 0.015), 0, 0.03)), 0.03, H, 0.05, sub(R.shelfSteel, 0, 0, 0.12, 1), { noBottom: true });
  box(m, M.clone().multiply(T(0, 0, D / 2)), W - 0.06, 0.12, D - 0.02, sub(R.shelfSteel, 0.15, 0, 1, 0.45));
  const y0 = 0.12, gap = (H - 0.12 - 0.3) / (n - 1);
  for (let i = 0; i < n; i++) {
    const y = i === 0 ? 0.12 : y0 + i * gap, d = i === 0 ? D : D - 0.06;
    if (i > 0) {
      if (q === 0) rbox(m, W - 0.062, 0.022, d, 0.003, sub(R.shelfSteel, 0.15, 0.5, 1, 1), M.clone().multiply(T(0, y - 0.011, d / 2 + 0.012)), { seg: 1 });
      else box(m, M.clone().multiply(T(0, y - 0.022, d / 2 + 0.012)), W - 0.062, 0.022, d, sub(R.shelfSteel, 0.15, 0.5, 1, 1));
      if (q === 0) for (const sx of [-1, 1]) box(m, M.clone().multiply(RT(sx * (W / 2 - 0.045), y - 0.09, d * 0.45, 0, 0, 0)), 0.004, 0.07, d * 0.8, sub(R.shelfSteel, 0, 0, 0.12, 0.4));
    }
    // price strip on the shelf edge
    if (strip && q < 2) face(ms.G, M, -W / 2 + 0.035, y - 0.024, W / 2 - 0.035, y + 0.006, d + 0.0135, sub(strip, 0, 0, Math.min(1, W / 1.2), 1));
    slots.push({ M: M.clone().multiply(T(-W / 2 + 0.04, y, 0.03)), w: W - 0.08, d: d - 0.03, clear: (i === n - 1 ? 0.32 : gap) - 0.03 });
  }
  return slots;
}

/** Glass display counter: M at the middle of its foot, the customer's side at +z. Returns its shelf and top. */
export function glassCounter(ms: Meshers, M: THREE.Matrix4, W: number, q: Q): { inside: ShelfSlot; top: ShelfSlot } {
  const m = ms.F, R = SFR, D = 0.55, base = 0.42, H = 0.95;
  box(m, M, W, base, D, sub(R.counter, 0, 0, 1, 0.55), { top: sub(R.counter, 0, 0.6, 1, 0.8), noBottom: true });
  // aluminium frame of the glass upper part
  const a = sub(R.counter, 0, 0.82, 1, 1);
  if (q < 2) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(m, M.clone().multiply(T(sx * (W / 2 - 0.012), base, sz * (D / 2 - 0.012))), 0.024, H - base, 0.024, a, { noBottom: true });
    for (const sz of [-1, 1]) box(m, M.clone().multiply(T(0, H - 0.024, sz * (D / 2 - 0.012))), W, 0.024, 0.024, a);
    for (const sx of [-1, 1]) box(m, M.clone().multiply(T(sx * (W / 2 - 0.012), H - 0.024, 0)), 0.024, 0.024, D, a);
  }
  const P = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(M);
  const X = ms.X, g: Rect = [0, 0, 8, 8];
  X.quad(P(-W / 2, base, D / 2 - 0.006), P(W / 2, base, D / 2 - 0.006), P(W / 2, H, D / 2 - 0.006), P(-W / 2, H, D / 2 - 0.006), g);
  X.quad(P(-W / 2, H - 0.004, D / 2), P(W / 2, H - 0.004, D / 2), P(W / 2, H - 0.004, -D / 2), P(-W / 2, H - 0.004, -D / 2), g);
  for (const sx of [-1, 1]) X.quad(P(sx * (W / 2 - 0.006), base, sx * D / 2), P(sx * (W / 2 - 0.006), base, -sx * D / 2), P(sx * (W / 2 - 0.006), H, -sx * D / 2), P(sx * (W / 2 - 0.006), H, sx * D / 2), g);
  return {
    inside: { M: M.clone().multiply(T(-W / 2 + 0.03, base + 0.002, -D / 2 + 0.03)), w: W - 0.06, d: D - 0.07, clear: H - base - 0.06 },
    top: { M: M.clone().multiply(T(-W / 2 + 0.03, H, -D / 2 + 0.03)), w: W - 0.06, d: D - 0.07, clear: 0.5 },
  };
}

export const FRIDGE = { w: 0.64, d: 0.62, h: 1.98 };
/**
 * Upright drinks chiller with a glass door, lit inside: M at the middle of its foot, door at +z.
 * Returns its five wire shelves. `header`: the lit sign panel over the door (in `sgoods`).
 */
export function fridge(ms: Meshers, M: THREE.Matrix4, q: Q, header: Rect): ShelfSlot[] {
  const m = ms.F, R = SFR, { w, d, h } = FRIDGE, P = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(M);
  const fr = R.fridge, body = sub(fr, 0, 0, 0.45, 1), frame = sub(fr, 0.47, 0, 0.6, 1), grille = sub(fr, 0.62, 0, 1, 0.2), inn = R.fridgeIn;
  // carcass: two sides, back, top (the front is open behind the door)
  m.quad(P(w / 2, 0, d / 2), P(w / 2, 0, -d / 2), P(w / 2, h, -d / 2), P(w / 2, h, d / 2), body);
  m.quad(P(-w / 2, 0, -d / 2), P(-w / 2, 0, d / 2), P(-w / 2, h, d / 2), P(-w / 2, h, -d / 2), body);
  m.quad(P(w / 2, 0, -d / 2), P(-w / 2, 0, -d / 2), P(-w / 2, h, -d / 2), P(w / 2, h, -d / 2), body);
  m.quad(P(-w / 2, h, d / 2), P(w / 2, h, d / 2), P(w / 2, h, -d / 2), P(-w / 2, h, -d / 2), mid(body));
  // kick grille and header
  const y0 = 0.2, y1 = h - 0.22;
  face(m, M, -w / 2, 0, w / 2, y0, d / 2, grille);
  face(m, M, -w / 2, y1, w / 2, h, d / 2 + 0.004, mid(frame));
  face(ms.L, M, -w / 2 + 0.025, y1 + 0.03, w / 2 - 0.025, h - 0.03, d / 2 + 0.006, [0, 0, 8, 8]);
  face(ms.G, M, -w / 2 + 0.025, y1 + 0.03, w / 2 - 0.025, h - 0.03, d / 2 + 0.0075, header);
  // inside: liner (back, sides, floor), lit
  const iw = w / 2 - 0.035, iz = -d / 2 + 0.05;
  face(m, M, -iw, y0, iw, y1, iz, inn);
  m.quad(P(-iw, y0, iz), P(-iw, y0, d / 2 - 0.03), P(-iw, y1, d / 2 - 0.03), P(-iw, y1, iz), mid(inn));
  m.quad(P(iw, y0, d / 2 - 0.03), P(iw, y0, iz), P(iw, y1, iz), P(iw, y1, d / 2 - 0.03), mid(inn));
  m.quad(P(-iw, y0, d / 2 - 0.03), P(iw, y0, d / 2 - 0.03), P(iw, y0, iz), P(-iw, y0, iz), mid(inn));
  // door: a frame of four rails round the glass, a full-height handle
  for (const sx of [-1, 1]) box(m, M.clone().multiply(T(sx * (w / 2 - 0.02), y0, d / 2 + 0.012)), 0.04, y1 - y0, 0.03, frame, { noBottom: true });
  for (const y of [y0, y1 - 0.04]) box(m, M.clone().multiply(T(0, y, d / 2 + 0.012)), w - 0.08, 0.04, 0.03, mid(frame));
  ms.X.quad(P(-w / 2 + 0.04, y0 + 0.04, d / 2 + 0.014), P(w / 2 - 0.04, y0 + 0.04, d / 2 + 0.014), P(w / 2 - 0.04, y1 - 0.04, d / 2 + 0.014), P(-w / 2 + 0.04, y1 - 0.04, d / 2 + 0.014), [0, 0, 8, 8]);
  if (q === 0) line(m, [V(w / 2 - 0.035, 0.7, d / 2 + 0.027), V(w / 2 - 0.035, 0.7, d / 2 + 0.06), V(w / 2 - 0.035, 1.5, d / 2 + 0.06), V(w / 2 - 0.035, 1.5, d / 2 + 0.027)], 0.009, R.steel, 6, M);
  // light strip up the hinge side inside the door
  face(ms.L, M.clone().multiply(RT(-iw + 0.004, 0, d / 2 - 0.05, 0, Math.PI / 2, 0)), -0.012, y0 + 0.05, 0.012, y1 - 0.05, 0, [0, 0, 8, 8]);
  // five wire shelves
  const slots: ShelfSlot[] = [], gap = (y1 - y0 - 0.06) / 5;
  for (let i = 0; i < 5; i++) {
    const y = y0 + 0.02 + i * gap;
    if (i > 0 && q < 2) {
      if (q === 0) { for (let k = 0; k <= 12; k++) line(m, [V(-iw + 0.01 + (k / 12) * (2 * iw - 0.02), y - 0.004, iz + 0.01), V(-iw + 0.01 + (k / 12) * (2 * iw - 0.02), y - 0.004, d / 2 - 0.05)], 0.002, R.steel, 3, M); }
      box(m, M.clone().multiply(T(0, y - 0.012, d / 2 - 0.05)), 2 * iw - 0.01, 0.012, 0.006, mid(R.steel));
    }
    slots.push({ M: M.clone().multiply(T(-iw + 0.015, y, iz + 0.02)), w: 2 * iw - 0.03, d: d - 0.14, clear: gap - 0.03 });
  }
  return slots;
}

/** Shutter paints seen on these streets (linear multipliers of the baked light grey); the first is bare galvanised. */
export const SHUTTER_TINTS: [number, number, number][] = [[1, 1, 1], [1, 1, 1], [0.95, 0.9, 0.74], [0.55, 0.7, 0.92], [0.5, 0.74, 0.6], [0.62, 0.42, 0.3], [0.86, 0.86, 0.9], [0.36, 0.42, 0.5]];
export const shutterTint = (sp: ShopfrontSpec): [number, number, number] => sp.tint ?? SHUTTER_TINTS[Math.floor(hsh(sp.seed * 11.3) * SHUTTER_TINTS.length) % SHUTTER_TINTS.length];
/** true for texels (atlas uv, v up) that belong to the shutter's painted steel */
export const isShutterUv = (u: number, v: number) => { const x = u * SFA, y = (1 - v) * SFA; return y < 908 || (x >= 1692 && x < 1876 && y >= 1000 && y < 1244); };
