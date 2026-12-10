import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { queueStaticCollider } from './busStop';
import { drawPhoto, KAI_FONT, CN_FONT, type DishKind } from './hawkerArt';
import { releaseAfterUpload } from './gpuMemory';
import * as PG from './hawker/propGeo';
import { addInstancedLods } from './objects/lod';
import { lathe, Mesher, ObjectLod, rbox, RT, T, type DetailObject, type Rect } from './objects/kit';
import { objectMaterial, type Finish } from './objects/materials';
import { lowTierNow, registerNightObject } from './objects/switch';

// Chinatown Food Street on Smith St as it traded in 2014-2021 (the glass-canopy years), built to the
// dated Commons photographs of 2018-10-05 (Smith Street, Singapore, 2018 (01) to (05)) and, for the
// evening trade, 2014-07-25 (Smith Street, Singapore, 2014). Look-only references, nothing copied.
//
// THE STREET CLOSED AS A FOOD STREET ON 2021-10-22 (press of the time; the 2026-02-17 Commons
// photos used for the default street show it clear under the canopy, see streetscape.ts section 9).
// This builder is therefore a DATED state, not today's street: it is off by default and drawn only
// with ?heroFoodStreet=1 (or localStorage zb.heroFoodStreet = '1'). Whether the game should show
// it, and when, is the owner's decision (docs/playbook/shots/foodstreet/NOTES.md).
//
// What is built, from the 2018 photos (measurements in NOTES.md, scaled by the chair seat 0.45 m,
// the door 2.1 m and the canopy column 1.0 m):
//   - stall carts in a row along one side of the street, facing the centre: an orange-painted
//     timber body on a steel chassis with a spoked wheel at each end, stainless counter, corner
//     posts, a red canvas awning or a corrugated metal hood, a black signboard with gilt lettering, a lit
//     strip of dish photos under the hood and a photo panel on the lower front; stacks of plates
//     and bowls on the counter; small floodlights on the hood. Closed carts have a teal tarp drawn
//     across the front (photo 03, 10:24).
//   - long slatted dark-timber tables on dark steel frames with dark grey moulded stacking
//     armchairs in the middle of the street (photos 01, 02), and round slatted tables nearer the
//     shopfronts with dark armchairs or red slat-back side chairs (photos 00, 03);
//   - a black five-blade ceiling fan by each canopy column head (photos 00, 01) and down-lights
//     under the soffits (evening photo 2014-07-25);
//   - night: lit menu strips, lit fixtures, a warm pool of light on the paving and on the furniture.
// Diners are NOT built here: every chair is a seat slot in `foodStreetSeats` for the crowd system.
//
// Draw calls (all instanced; LOD 0 and 1 per 24 m ground cell, LOD 2 street-wide): see
// `foodStreetStats` (filled at build, shown on the sheet).

/** ?heroFoodStreet=1 / localStorage zb.heroFoodStreet = '1'; off by default. */
export function heroFoodStreetEnabled(): boolean {
  try {
    if (/[?&]heroFoodStreet=1/.test(location.search)) return true;
    if (/[?&]heroFoodStreet=0/.test(location.search)) return false;
    return localStorage.getItem('zb.heroFoodStreet') === '1';
  } catch {
    return false;
  }
}

type Q = 0 | 1 | 2;

/** Atlas of the set `fstreet` (1024 px), painted by tools/workshop/bake/recipes/fstreet.ts. */
export const FS_RECTS = {
  plasticDark: [0, 0, 256, 256],
  plasticRed: [256, 0, 256, 256],
  steel: [512, 0, 256, 128],
  rubber: [768, 0, 256, 64],
  chrome: [768, 64, 256, 64],
  stainless: [512, 128, 256, 128],
  plateWhite: [768, 128, 256, 128],
  wood: [0, 256, 512, 256],
  cartPaint: [512, 256, 512, 128],
  cartCream: [512, 384, 512, 128],
  galv: [0, 512, 512, 256],
  awning: [512, 512, 512, 256],
  tarp: [0, 768, 512, 256],
  fanBlack: [512, 768, 256, 128],
  fixture: [768, 768, 256, 128],
  board: [512, 896, 512, 128],
} satisfies Record<string, Rect>;
const R = FS_RECTS;

/** Measured sizes (NOTES.md table). */
export const FS = {
  seatH: 0.45,
  tableH: 0.75,
  longW: 1.5,
  longD: 0.8,
  roundR: 0.45,
  cartW: 2.4,
  cartD: 1.0,
  counterH: 1.02,
  hoodY: 2.45,
  wheelR: 0.34,
  fanR: 1.5,
};

/** A seat a diner can sit in: floor position under the seat centre, facing yaw (radians, +z local). */
export interface FoodStreetSeat {
  x: number;
  z: number;
  y: number;
  yaw: number;
  /** table the seat belongs to (index into foodStreetTables) */
  table: number;
}
export const foodStreetSeats: FoodStreetSeat[] = [];
export const foodStreetTables: { x: number; z: number; yaw: number; shape: 'long' | 'round' }[] = [];
export const foodStreetStats: Record<string, number | string> = {};

// --------------------------------------------------------------------------------- geometry

/** rounded box at the close-up level, a plain 12-triangle box further off (same atlas rect) */
function rb(m: Mesher, q: Q, w: number, h: number, d: number, r: number, rect: Rect, m4?: THREE.Matrix4, o: { seg?: number; noBottom?: boolean } = {}) {
  if (q === 0) return rbox(m, w, h, d, r, rect, m4, o);
  const from = m.vertexCount;
  m.geo(new THREE.BoxGeometry(w, h, d), rect);
  if (m4) m.transform(from, m4);
}

function done(m: Mesher) {
  return m.build();
}

/** Moulded polypropylene stacking chair: 'arm' (dark grey armchair, horizontal back slots) or 'side' (red, vertical back slats). */
export function fsChairGeometry(kind: 'arm' | 'side', q: Q): THREE.BufferGeometry {
  const m = new Mesher(1024);
  const rect = kind === 'arm' ? R.plasticDark : R.plasticRed;
  const seg = 1;
  const rr = q === 2 ? 0.002 : 0.008;
  const sub = (i: number, n: number): Rect => [rect[0] + (i % 4) * (rect[2] / 4), rect[1] + Math.floor(i / 4) * (rect[3] / n), rect[2] / 4, rect[3] / n];
  const H = FS.seatH;
  // seat pan with a rolled front edge
  rb(m, q, 0.44, 0.03, 0.42, rr * 1.5, sub(0, 4), T(0, H - 0.015, 0), { seg });
  if (q < 2) rb(m, q, 0.44, 0.045, 0.025, rr, sub(1, 4), T(0, H - 0.04, 0.2), { seg });
  // four splayed legs (a U-channel leg reads as a thick tapered bar at a metre)
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const lx = sx * 0.19, lz = sz * 0.18;
      rb(m, q, 0.034, H - 0.03, 0.04, rr, sub(2 + (sz > 0 ? 0 : 1), 4), RT(lx + sx * 0.018, (H - 0.03) / 2, lz + sz * 0.02, -sz * 0.08, 0, sx * 0.08), { seg, noBottom: q > 0 });
    }
  // back: two uprights raked back, with slats
  const rake = 0.16;
  const by = H + 0.01, bh = 0.4;
  const back = (x: number, y: number, w: number, h: number, i: number) => {
    const yy = by + y;
    const zz = -0.2 - Math.sin(rake) * (y + h / 2);
    rb(m, q, w, h, 0.02, rr, sub(i, 4), RT(x, yy + h / 2, zz, -rake, 0, 0), { seg });
  };
  for (const sx of [-1, 1]) back(sx * 0.195, 0, 0.035, bh, 4);
  if (q === 2) back(0, 0.1, 0.36, 0.28, 5);
  else if (kind === 'arm') for (let k = 0; k < 4; k++) back(0, 0.08 + k * 0.085, 0.36, 0.04, 5 + (k % 3));
  else for (let k = 0; k < 5; k++) back(-0.14 + k * 0.07, 0.06, 0.038, 0.31, 5 + (k % 3));
  if (q < 2) back(0, bh - 0.04, 0.42, 0.05, 8); // top rail
  if (kind === 'arm') {
    for (const sx of [-1, 1]) {
      rb(m, q, 0.04, 0.022, 0.4, rr, sub(9, 4), RT(sx * 0.215, H + 0.2, -0.01, 0.04, 0, 0), { seg });
      if (q < 2) rb(m, q, 0.03, 0.2, 0.03, rr, sub(10, 4), T(sx * 0.215, H + 0.1, 0.17), { seg });
    }
  }
  return done(m);
}

/** Slatted timber table on a dark steel frame: long (1.5 x 0.8) or round (0.9 diameter). */
export function fsTableGeometry(shape: 'long' | 'round', q: Q): THREE.BufferGeometry {
  const m = new Mesher(1024);
  const seg = 1;
  const rr = q === 2 ? 0.001 : 0.004;
  const H = FS.tableH;
  const slatT = 0.024;
  const wood = (i: number, n: number): Rect => [R.wood[0], R.wood[1] + (i % n) * (R.wood[3] / n), R.wood[2], R.wood[3] / n];
  if (shape === 'long') {
    const W = FS.longW, D = FS.longD;
    const n = q === 2 ? 1 : 7;
    const sw = (D - (n - 1) * 0.016) / n;
    for (let k = 0; k < n; k++) rb(m, q, W, slatT, q === 2 ? D : sw, rr, wood(k, 8), T(0, H - slatT / 2, -D / 2 + sw / 2 + k * (sw + 0.016)), { seg });
    // frame: aprons and cross rails under the slats, four square legs
    rb(m, q, W - 0.1, 0.05, 0.03, rr, R.steel, T(0, H - slatT - 0.025, D / 2 - 0.06), { seg });
    rb(m, q, W - 0.1, 0.05, 0.03, rr, R.steel, T(0, H - slatT - 0.025, -D / 2 + 0.06), { seg });
    if (q < 2) for (const x of [-W / 2 + 0.08, 0, W / 2 - 0.08]) rb(m, q, 0.03, 0.03, D - 0.1, rr, R.steel, T(x, H - slatT - 0.02, 0), { seg });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) rb(m, q, 0.04, H - slatT - 0.01, 0.04, rr, R.steel, T(sx * (W / 2 - 0.08), (H - slatT) / 2, sz * (D / 2 - 0.08)), { seg, noBottom: q > 0 });
    if (q < 2) for (const sx of [-1, 1]) rb(m, q, 0.025, 0.025, D - 0.16, rr, R.steel, T(sx * (W / 2 - 0.08), 0.12, 0), { seg });
  } else {
    const r = FS.roundR;
    const n = q === 2 ? 1 : 8;
    const sw = (2 * r - (n - 1) * 0.01) / n;
    if (q === 2) {
      lathe(m, [[0.001, H], [r, H, 's'], [r, H - slatT]], wood(0, 8), { seg: 12, sub: 1 });
    } else
      for (let k = 0; k < n; k++) {
        const z = -r + sw / 2 + k * (sw + 0.01);
        const half = Math.sqrt(Math.max(0.0001, r * r - (Math.abs(z) + sw / 2) * (Math.abs(z) + sw / 2)));
        const len = Math.max(0.12, 2 * half + sw * 0.6);
        rb(m, q, len, slatT, sw, rr, wood(k, 8), T(0, H - slatT / 2, z), { seg });
      }
    // ring apron, four legs with a cross brace
    if (q < 2) lathe(m, [[r - 0.09, H - slatT - 0.06, 's'], [r - 0.07, H - slatT - 0.06, 's'], [r - 0.07, H - slatT, 's'], [r - 0.09, H - slatT, 's'], [r - 0.09, H - slatT - 0.06]], R.steel, { seg: q === 0 ? 24 : 12, sub: 1 });
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      rb(m, q, 0.035, H - slatT, 0.035, rr, R.steel, RT(Math.sin(a) * (r - 0.12), (H - slatT) / 2, Math.cos(a) * (r - 0.12), 0, a, 0), { seg, noBottom: q > 0 });
    }
    if (q < 2) for (const a of [Math.PI / 4, -Math.PI / 4]) rb(m, q, 0.02, 0.02, 2 * (r - 0.12), rr, R.steel, RT(0, 0.18, 0, 0, a, 0), { seg });
  }
  return done(m);
}

/** One spoked cart wheel in the y-z plane (axle along x), centred at the origin. */
function wheel(m: Mesher, q: Q, at: THREE.Matrix4) {
  const from = m.vertexCount;
  const r = FS.wheelR;
  const seg = q === 0 ? 32 : q === 1 ? 16 : 10;
  // tyre and rim as one turned ring about y, then laid on its side
  lathe(m, [[r - 0.045, -0.016, 's'], [r - 0.03, -0.022], [r, -0.016], [r + 0.004, 0], [r, 0.016], [r - 0.03, 0.022], [r - 0.045, 0.016, 's']], R.rubber, { seg, sub: q === 0 ? 3 : 1 });
  if (q < 2) {
    lathe(m, [[r - 0.06, -0.012, 's'], [r - 0.045, -0.012, 's'], [r - 0.045, 0.012, 's'], [r - 0.06, 0.012, 's'], [r - 0.06, -0.012]], R.chrome, { seg, sub: 1 });
    lathe(m, [[0.001, -0.05], [0.04, -0.05, 's'], [0.04, 0.05, 's'], [0.001, 0.05]], R.steel, { seg: 12, sub: 1 });
    const spokes = q === 0 ? 14 : 7;
    for (let k = 0; k < spokes; k++) {
      const a = (k / spokes) * Math.PI * 2;
      const len = r - 0.1;
      rb(m, q, 0.005, 0.005, len, 0.001, R.chrome, RT(Math.sin(a) * (0.04 + len / 2), (k % 2 ? 0.02 : -0.02), Math.cos(a) * (0.04 + len / 2), 0, a, 0), { seg: 1 });
    }
  }
  // turn: the lathe axis (y) becomes the axle (x)
  m.transform(from, new THREE.Matrix4().makeRotationZ(Math.PI / 2));
  m.transform(from, at);
}

/** The stall cart's body, hood and fittings (signs and menu faces are separate per-stall quads). */
export function fsCartGeometry(hood: 'awning' | 'metal', q: Q): THREE.BufferGeometry {
  const m = new Mesher(1024);
  const W = FS.cartW, D = FS.cartD, CH = FS.counterH, HY = FS.hoodY;
  const seg = 1;
  const rr = q === 2 ? 0.002 : 0.008;
  // chassis rail and lower body
  rb(m, q, W + 0.1, 0.07, D * 0.9, rr, R.steel, T(0, 0.33, -0.02), { seg });
  rb(m, q, W, CH - 0.42, D, rr, R.cartPaint, T(0, 0.4 + (CH - 0.42) / 2, 0), { seg });
  // cream front panel set into an orange frame, with the diagonal braces of photo 04
  if (q < 2) {
    rb(m, q, W - 0.16, CH - 0.6, 0.012, 0.002, R.cartCream, T(0, 0.48 + (CH - 0.6) / 2, D / 2 + 0.004), { seg: 1 });
    const ph = CH - 0.6, pw = (W - 0.16) / 2;
    // diagonal braces on the cream panel of the hooded carts (photo 04); the awning carts carry a
    // photo panel there instead (photo 02)
    if (hood === 'metal')
      for (const sx of [-1, 1]) {
        const ang = Math.atan2(ph, pw);
        rb(m, q, Math.hypot(pw, ph) - 0.04, 0.045, 0.02, 0.003, R.cartPaint, RT(sx * pw / 2, 0.48 + ph / 2, D / 2 + 0.012, 0, 0, sx * ang), { seg: 1 });
      }
    // painted skirt at the foot, a shade proud of the body
    rb(m, q, W + 0.03, 0.08, D + 0.03, 0.003, R.cartPaint, T(0, 0.44, 0), { seg: 1 });
  }
  // stainless counter with a front lip
  rb(m, q, W + 0.12, 0.035, D + 0.1, rr, R.stainless, T(0, CH + 0.0175, 0.03), { seg });
  // corner posts and the hood
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rb(m, q, 0.06, HY - CH, 0.06, rr, R.cartPaint, T(sx * (W / 2 - 0.03), CH + (HY - CH) / 2, sz * (D / 2 - 0.03)), { seg, noBottom: true });
  rb(m, q, W - 0.1, HY - CH - 0.05, 0.025, rr, R.cartPaint, T(0, CH + (HY - CH) / 2, -D / 2 + 0.02), { seg }); // back panel
  if (q < 2) {
    // shelves on the back panel and a glass-fronted upper case (photo 01: bottles and jars)
    rb(m, q, W - 0.2, 0.02, 0.28, 0.003, R.stainless, T(0, 1.55, -D / 2 + 0.17), { seg: 1 });
    rb(m, q, W - 0.2, 0.02, 0.22, 0.003, R.stainless, T(0, 1.9, -D / 2 + 0.14), { seg: 1 });
  }
  if (hood === 'awning') {
    rb(m, q, W + 0.1, 0.06, D + 0.05, rr, R.cartPaint, T(0, HY, 0), { seg });
    // two posts carry the signboard above the hood front
    for (const sx of [-0.85, 0.85]) rb(m, q, 0.04, 0.55, 0.04, 0.004, R.steel, T(sx, HY + 0.3, D / 2 - 0.15), { seg: 1 });
    rb(m, q, W - 0.45, 0.4, 0.03, rr, R.steel, T(0, HY + 0.3, D / 2 - 0.135), { seg });
    // red canvas awning sloping forward over the counter, with a deep front valance
    const from = m.vertexCount;
    const aw = W + 0.3, al = 0.75;
    m.grid(q === 0 ? 8 : 2, q === 0 ? 4 : 1, (u, v, out) => {
      const sag = q === 0 ? Math.sin(v * Math.PI) * 0.025 * Math.sin(u * Math.PI) : 0;
      out.set((u - 0.5) * aw, HY + 0.05 - v * 0.32 - sag, D / 2 - 0.1 + v * al);
    }, [R.awning[0], R.awning[1], R.awning[2], R.awning[3] * 0.7], aw, al, { flip: true });
    m.grid(q === 0 ? 8 : 2, 1, (u, v, out) => out.set((u - 0.5) * aw, HY + 0.05 - 0.32 - v * 0.24, D / 2 - 0.1 + al + 0.005), [R.awning[0], R.awning[1] + R.awning[3] * 0.7, R.awning[2], R.awning[3] * 0.3], aw, 0.24, { flip: true });
    void from;
  } else {
    // corrugated galvanised hood (photo 03): real ribs (76 mm pitch) on the front and both ends, a
    // painted frame inside, a flat roof sheet on top; the signboard hangs on its front
    const hw2 = (W + 0.25) / 2, hd0 = -D / 2 - 0.02, hd1 = D / 2 + 0.25, y0 = HY - 0.05, y1 = HY + 0.42;
    rb(m, q, W + 0.2, y1 - y0 - 0.02, D + 0.22, rr, R.cartPaint, T(0, (y0 + y1) / 2, (hd0 + hd1) / 2 - 0.01), { seg });
    const rib = (t: number) => (q === 2 ? 0 : 0.009 * Math.sin((t / 0.076) * Math.PI * 2));
    const ribsW = Math.round((2 * hw2) / 0.076), ribsD = Math.round((hd1 - hd0) / 0.076);
    const k = q === 0 ? 4 : q === 1 ? 2 : 0;
    m.grid(Math.max(1, ribsW * k), 1, (u, v, out) => { const x = -hw2 + u * 2 * hw2; out.set(x, y0 + v * (y1 - y0), hd1 + rib(x)); }, R.galv, 2 * hw2, y1 - y0);
    for (const sx of [-1, 1])
      m.grid(Math.max(1, ribsD * k), 1, (u, v, out) => { const z = sx > 0 ? hd1 - u * (hd1 - hd0) : hd0 + u * (hd1 - hd0); out.set(sx * (hw2 + rib(z)), y0 + v * (y1 - y0), z); }, R.galv, hd1 - hd0, y1 - y0);
    rb(m, q, W + 0.4, 0.03, D + 0.45, rr, R.galv, T(0, y1 + 0.015, (hd0 + hd1) / 2), { seg });
  }
  // menu lightbox under the hood front (its face is a per-stall quad)
  rb(m, q, W - 0.1, 0.3, 0.07, rr, R.steel, T(0, 1.92, D / 2 - 0.02), { seg });
  // floodlights on the hood front
  if (q < 2)
    for (const sx of [-0.7, 0.7]) {
      rb(m, q, 0.03, 0.12, 0.03, 0.003, R.steel, T(sx, HY - 0.12, D / 2 + 0.08), { seg: 1 });
      rb(m, q, 0.11, 0.08, 0.12, 0.01, R.fixture, RT(sx, HY - 0.2, D / 2 + 0.14, 0.5, 0, 0), { seg: 1 });
    }
  // wheels at both ends
  for (const sx of [-1, 1]) wheel(m, q, T(sx * (W / 2 + 0.035), FS.wheelR, 0.05));
  // stacks of plates and bowls and a stainless tray on the counter (photos 01, 02)
  if (q < 2) {
    // a stack of n plates: each rim a step in the profile (LOD 0), a plain drum further off
    const stack = (x: number, z: number, n: number, r: number) => {
      const y0 = CH + 0.035, t = 0.012;
      const prof: [number, number, 's'?][] = [[0.001, y0], [r * 0.65, y0, 's']];
      if (q === 0) for (let i = 0; i < n; i++) prof.push([r - 0.004, y0 + i * t + 0.002], [r, y0 + i * t + t * 0.7], [r - 0.006, y0 + (i + 1) * t, 's']);
      else prof.push([r, y0 + 0.01], [r, y0 + n * t, 's']);
      prof.push([r * 0.7, y0 + n * t, 's'], [r * 0.62, y0 + n * t - 0.008, 's'], [0.001, y0 + n * t - 0.008]);
      lathe(m, prof, R.plateWhite, { seg: q === 0 ? 16 : 10, sub: 1, at: [x, 0, z] });
    };
    stack(-0.85, 0.05, 14, 0.12);
    stack(-0.6, 0.12, 10, 0.1);
    stack(0.9, 0.08, 18, 0.085);
    if (q === 0) stack(0.7, 0.15, 8, 0.12);
    // the cook's kit, from the Maxwell prop geometry (hawker/propGeo.ts): ring burner and wok,
    // a stockpot with its lid and a ladle
    const put = (g: THREE.BufferGeometry, rect: Rect, at: THREE.Matrix4) => {
      const from = m.vertexCount;
      m.geo(g.index ? g.toNonIndexed() : g.clone(), rect);
      m.transform(from, at);
    };
    put(PG.burnerGeo(), R.steel, T(0.35, CH + 0.065, -0.05));
    put(PG.wokGeo(0.25), R.steel, RT(0.35, CH + 0.09, -0.05, 0, 2.4, 0));
    put(PG.stockpotGeo(0.17, 0.3), R.stainless, T(-0.15, CH + 0.035, -0.22));
    put(PG.potLidGeo(0.17), R.stainless, T(-0.15, CH + 0.335, -0.22));
    if (q === 0) put(PG.ladleGeo(), R.chrome, RT(-0.05, CH + 0.12, -0.18, -0.5, 0, 0.3));
  }
  return done(m);
}

/** Teal tarp drawn across a closed cart's front (photo 03), with folds and a sag. */
export function fsTarpGeometry(q: Q): THREE.BufferGeometry {
  const m = new Mesher(1024);
  const W = FS.cartW + 0.2, top = FS.hoodY - 0.05, bot = 0.45;
  const nu = q === 0 ? 24 : q === 1 ? 8 : 2, nv = q === 0 ? 8 : 2;
  m.grid(nu, nv, (u, v, out) => {
    const x = (u - 0.5) * W;
    const fold = q === 2 ? 0 : Math.sin(u * Math.PI * 9) * 0.03 * (0.4 + v) + Math.sin(u * Math.PI * 3.3 + 1) * 0.02;
    const y = top - v * (top - bot) - Math.sin(u * Math.PI) * 0.05 * v;
    out.set(x, y, FS.cartD / 2 + 0.09 + fold + v * 0.05);
  }, R.tarp, W, top - bot, { flip: true });
  return done(m);
}

/** Five-blade ceiling fan: hub, down-rod stub and blades (the rotor turns on the instance matrix). */
export function fsFanGeometry(q: Q): THREE.BufferGeometry {
  const m = new Mesher(1024);
  const seg = q === 0 ? 20 : 10;
  lathe(m, [[0.001, -0.1], [0.12, -0.1, 's'], [0.17, -0.04], [0.17, 0.05, 's'], [0.08, 0.1, 's'], [0.03, 0.1, 's'], [0.03, 1.2, 's'], [0.001, 1.2]], R.fanBlack, { seg, sub: q === 0 ? 3 : 1 });
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const from = m.vertexCount;
    rbox(m, FS.fanR - 0.12, 0.01, 0.16, 0.003, R.fanBlack, RT(0.12 + (FS.fanR - 0.12) / 2, -0.02, 0, 0.12, 0, 0), { seg: 1 });
    if (q < 2) rbox(m, 0.18, 0.02, 0.05, 0.004, R.fanBlack, T(0.18, -0.01, 0), { seg: 1 }); // blade iron
    m.transform(from, new THREE.Matrix4().makeRotationY(a));
  }
  return done(m);
}

/** Down-light fixture under the soffit (housing; the lens is a separate lit part). */
function fixtureGeometry(q: Q, lens: boolean): THREE.BufferGeometry {
  const m = new Mesher(1024);
  if (lens) lathe(m, [[0.001, -0.002], [0.08, -0.002]], R.fixture, { seg: q === 0 ? 16 : 8, sub: 1 });
  else lathe(m, [[0.085, 0, 's'], [0.1, 0.0, 's'], [0.11, 0.16, 's'], [0.06, 0.2, 's'], [0.001, 0.2]], R.fixture, { seg: q === 0 ? 16 : 8, sub: 1 });
  return done(m);
}

// --------------------------------------------------------------------------------- materials

const night = { value: 0 };
/** Warm light under the lit canopy at night: added on the furniture and carts in their own shaders
 *  (no light objects, so the rest of the city pays nothing). Upward faces get most of it. */
function withCanopyLight(m: THREE.MeshStandardMaterial, key: string): THREE.MeshStandardMaterial {
  if (m.userData.fsLit) return m;
  m.userData.fsLit = true;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r);
    sh.uniforms.uFsNight = night;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFsNight;')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
         {
           vec3 upV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
           float up = dot( normal, upV );
           float k = 0.55 * max( up, 0.0 ) + 0.18 + 0.1 * max( -up, 0.0 );
           reflectedLight.directDiffuse += uFsNight * k * vec3( 1.0, 0.74, 0.5 ) * 3.4 * BRDF_Lambert( material.diffuseColor );
         }`
      );
  };
  const prevKey = m.customProgramCacheKey.bind(m);
  // one program for every lit material (the shader is the same whatever the key)
  m.customProgramCacheKey = () => prevKey() + '-fslit';
  return m;
}
function mat(finish: Finish, level: 0 | 1 | 2, o: { side?: THREE.Side } = {}) {
  return withCanopyLight(objectMaterial({ set: 'fstreet', finish, level, side: o.side, farRoughness: 0.6 }), finish);
}

/** shadow: which levels cast (default the two near levels); fewer casters = fewer shadow-pass draws */
function detailObject(name: string, build: (q: Q) => THREE.BufferGeometry, finish: Finish, d: [number, number], o: { side?: THREE.Side; shadow?: number } = {}): DetailObject {
  const lods = ([0, 1, 2] as Q[]).map((q) => new ObjectLod([{ name, geometry: build(q), material: mat(finish, q, o), castShadow: q < (o.shadow ?? 2) }])) as DetailObject['lods'];
  return { lods, lodDistances: lowTierNow() ? [0, d[1] * 0.7] : d, setNight() {} };
}

// --------------------------------------------------------------------------------- stalls

interface Stall {
  cn: string;
  en: string;
  dishes: DishKind[];
  board: string;
  ink: string;
}
// Invented names of the trades the 2018 photos show (BBQ seafood, satay, noodles, juices, desserts).
// No real stall or brand is named.
const STALLS: Stall[] = [
  { cn: '南洋沙爹', en: 'NANYANG SATAY', dishes: ['satay', 'satay', 'mee_goreng'], board: '#111', ink: '#e8c25a' },
  { cn: '海记烧烤海鲜', en: 'HAI KEE BBQ SEAFOOD', dishes: ['fried_rice', 'oyster_cake', 'satay'], board: '#161412', ink: '#e3b04b' },
  { cn: '老街炒粿条', en: 'OLD STREET CHAR KWAY TEOW', dishes: ['char_kway_teow', 'carrot_cake_black', 'carrot_cake_white'], board: '#0f0f0f', ink: '#f1d27a' },
  { cn: '福建虾面', en: 'HOKKIEN PRAWN MEE', dishes: ['hokkien_mee', 'prawn_mee', 'fried_rice'], board: '#141210', ink: '#e8c25a' },
  { cn: '鲜果汁', en: 'FRESH FRUIT JUICE', dishes: ['coconut', 'lime_juice', 'sugarcane'], board: '#1a1a1a', ink: '#ffffff' },
  { cn: '海南鸡饭', en: 'HAINANESE CHICKEN RICE', dishes: ['chicken_rice', 'roast_meat_rice', 'braised_duck'], board: '#111', ink: '#e8c25a' },
  { cn: '蚝煎', en: 'AH SENG ORH LUAK', dishes: ['orh_luak', 'oyster_cake', 'fried_rice'], board: '#151311', ink: '#efc86a' },
  { cn: '叻沙', en: 'KATONG STYLE LAKSA', dishes: ['laksa', 'curry_noodle', 'mee_siam'], board: '#121212', ink: '#e8c25a' },
  { cn: '薄饼', en: 'POPIAH & KUEH', dishes: ['popiah', 'chwee_kueh', 'rojak'], board: '#141414', ink: '#f3dc8e' },
  { cn: '甘蔗水', en: 'SUGARCANE', dishes: ['sugarcane', 'barley', 'lime_juice'], board: '#1b1b1b', ink: '#ffffff' },
  { cn: '煎蕊冰', en: 'CHENDOL ICE KACHANG', dishes: ['chendol', 'ice_kachang', 'tau_suan'], board: '#111', ink: '#e8c25a' },
  { cn: '云吞面', en: 'WANTON MEE', dishes: ['wanton_mee', 'bak_chor_mee', 'fishball_mee'], board: '#131110', ink: '#eac35c' },
  { cn: '烤鸡翅', en: 'BBQ CHICKEN WINGS', dishes: ['satay', 'chicken_chop', 'fried_rice'], board: '#101010', ink: '#e8c25a' },
  { cn: '粿汁', en: 'KWAY CHAP', dishes: ['kway_chap', 'braised_duck', 'porridge'], board: '#141210', ink: '#efc86a' },
  { cn: '印度煎饼', en: 'ROTI PRATA MURTABAK', dishes: ['prata', 'murtabak', 'teh_tarik'], board: '#121212', ink: '#f0cf72' },
  { cn: '鱼片汤', en: 'FISH SOUP', dishes: ['fish_soup', 'ban_mian', 'yong_tau_foo'], board: '#111', ink: '#e8c25a' },
  { cn: '椰浆饭', en: 'NASI LEMAK', dishes: ['nasi_lemak', 'mee_rebus', 'mee_soto'], board: '#151515', ink: '#ffffff' },
  { cn: '豆花', en: 'TAU HUAY & YOU TIAO', dishes: ['tau_huay', 'fritters', 'kopi'], board: '#121110', ink: '#e8c25a' },
  { cn: '炒饭', en: 'WOK HEI FRIED RICE', dishes: ['fried_rice', 'hokkien_mee', 'char_kway_teow'], board: '#0f0f0f', ink: '#f1d27a' },
  { cn: '咖啡乌', en: 'KOPI & KAYA TOAST', dishes: ['kopi', 'kaya_toast', 'teh_tarik'], board: '#161412', ink: '#e3b04b' },
  { cn: '虾面', en: 'PRAWN NOODLE SOUP', dishes: ['prawn_mee', 'fishball_mee', 'kway_chap'], board: '#111', ink: '#e8c25a' },
  { cn: '啰惹', en: 'CHINESE ROJAK', dishes: ['rojak', 'popiah', 'coconut'], board: '#131313', ink: '#f0cf72' },
  { cn: '烧腊', en: 'ROAST DUCK & CHAR SIEW', dishes: ['roast_meat_rice', 'braised_duck', 'chicken_rice'], board: '#121212', ink: '#e8c25a' },
  { cn: '炒面', en: 'MEE GORENG', dishes: ['mee_goreng', 'mee_siam', 'murtabak'], board: '#141414', ink: '#ffffff' },
];
const SIGN = { w: 512, h: 112 }, MENU = { w: 512, h: 128 }, PANEL = { w: 512, h: 96 };
const COLS = 4;
const CELL_H = SIGN.h + MENU.h + PANEL.h; // 336; 6 rows -> 2016 px

function paintStallAtlas(scale: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = Math.round(2048 * scale);
  c.height = Math.round(2048 * scale);
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  g.fillStyle = '#222';
  g.fillRect(0, 0, 2048, 2048);
  STALLS.forEach((s, i) => {
    const x0 = (i % COLS) * 512, y0 = Math.floor(i / COLS) * CELL_H;
    // signboard: black lacquered board, gilt lettering, a thin gold rule (photo 02)
    g.save();
    g.translate(x0, y0);
    const gr = g.createLinearGradient(0, 0, 0, SIGN.h);
    gr.addColorStop(0, s.board);
    gr.addColorStop(1, '#050505');
    g.fillStyle = gr;
    g.fillRect(0, 0, SIGN.w, SIGN.h);
    g.strokeStyle = 'rgba(214,176,90,0.75)';
    g.lineWidth = 3;
    g.strokeRect(8, 8, SIGN.w - 16, SIGN.h - 16);
    g.fillStyle = s.ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `bold 46px ${i % 3 ? KAI_FONT : CN_FONT}`;
    g.fillText(s.cn, SIGN.w / 2, 40, SIGN.w - 40);
    g.font = 'bold 26px "Arial Narrow","Helvetica Neue",Arial,sans-serif';
    g.fillText(s.en, SIGN.w / 2, 86, SIGN.w - 40);
    // a little dust and a rubbed edge
    for (let k = 0; k < 140; k++) {
      g.fillStyle = `rgba(180,170,150,${0.03 + ((k * 37) % 11) / 260})`;
      g.fillRect(((k * 97) % SIGN.w), ((k * 53) % SIGN.h), 1 + (k % 3), 1);
    }
    g.restore();
    // menu strip: dish photos with name and price labels, on a white lightbox
    g.save();
    g.translate(x0, y0 + SIGN.h);
    g.fillStyle = '#f4f1ea';
    g.fillRect(0, 0, MENU.w, MENU.h);
    const n = 5;
    for (let k = 0; k < n; k++) {
      const kind = s.dishes[k % s.dishes.length];
      const w = MENU.w / n;
      drawPhoto(g, kind, k * w + 4, 4, w - 8, MENU.h - 34, k % 2 ? '#d9cbb0' : '#c9b89a', i * 31 + k, 3);
      g.fillStyle = '#b0201b';
      g.fillRect(k * w + 4, MENU.h - 28, w - 8, 24);
      g.fillStyle = '#fff';
      g.font = 'bold 15px Arial,sans-serif';
      g.textAlign = 'center';
      g.fillText(`${String.fromCharCode(65 + k)}${i + 1}  $${(4 + ((i * 7 + k * 3) % 9)).toFixed(0)}.${k % 2 ? '50' : '00'}`, k * w + w / 2, MENU.h - 11);
    }
    g.restore();
    // lower panel: bigger photos, faded by sun (photo 02)
    g.save();
    g.translate(x0, y0 + SIGN.h + MENU.h);
    g.fillStyle = '#efe6d2';
    g.fillRect(0, 0, PANEL.w, PANEL.h);
    for (let k = 0; k < 4; k++) drawPhoto(g, s.dishes[(k + 1) % s.dishes.length], k * 128 + 5, 5, 118, PANEL.h - 10, '#e5d5b5', i * 17 + k * 5, 4);
    g.fillStyle = 'rgba(255,248,235,0.18)';
    g.fillRect(0, 0, PANEL.w, PANEL.h);
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  return t;
}

/** A rectangle facing +z in cart space, uv on a stall's cell of the sign atlas. */
function faceQuad(out: number[], uvs: number[], m4: THREE.Matrix4, w: number, h: number, cx: number, cy: number, z: number, u0: number, v0: number, u1: number, v1: number, tilt = 0) {
  const p = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => new THREE.Vector3(cx + x, cy + y * Math.cos(tilt), z - y * Math.sin(tilt)).applyMatrix4(m4));
  const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  for (const k of [0, 1, 2, 0, 2, 3]) {
    out.push(p[k].x, p[k].y, p[k].z);
    uvs.push(uv[k][0], uv[k][1]);
  }
}

// --------------------------------------------------------------------------------- layout

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export interface CanopyColumn {
  x: number;
  z: number;
}

/**
 * Builds the dated Food Street ensemble along the canopy centre line `pts` (densified, kerb to kerb).
 * y: paving level; hw: canopy half width; yE: eave height; cols: the canopy column positions.
 */
export function buildFoodStreetHero(scene: THREE.Scene, pts: [number, number][], y: number, hw: number, yE: number, cols: CanopyColumn[]): void {
  foodStreetSeats.length = 0;
  foodStreetTables.length = 0;
  const low = lowTierNow();
  const root = new THREE.Group();
  root.name = 'foodStreetHero';
  scene.add(root);

  // cumulative distance along the centre line, and a lookup of point + tangent at distance s
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[cum.length - 1];
  const at = (s: number) => {
    s = Math.min(L - 1e-4, Math.max(0, s));
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const f = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
    const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, z = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f;
    const tl = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) || 1;
    const tx = (pts[i][0] - pts[i - 1][0]) / tl, tz = (pts[i][1] - pts[i - 1][1]) / tl;
    return { x, z, tx, tz, nx: -tz, nz: tx };
  };
  // the distance of each canopy column along the line
  const colS = cols.map((c) => {
    let best = 0, bd = 1e9;
    for (let s = 0; s <= L; s += 0.25) {
      const p = at(s);
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  });
  const nearCol = (s: number, r: number) => colS.some((c) => Math.abs(c - s) < r);
  /** world matrix for local (along s, across n), yaw from the street direction + extra */
  const place = (s: number, n: number, yawExtra: number, lift = 0) => {
    const p = at(s);
    const yaw = Math.atan2(p.tx, p.tz) + yawExtra; // local +z along the street
    return new THREE.Matrix4().makeRotationY(yaw).setPosition(p.x + p.nx * n, y + lift, p.z + p.nz * n);
  };

  // which side the carts stand on: +n (the photos show the carts along one side, facing the tables)
  const CART_N = hw - 0.25 - FS.cartD / 2;
  const s0 = 4, s1 = L - 4;
  const cartM: { m: THREE.Matrix4; tile: boolean; open: boolean; stall: number }[] = [];
  let stallI = 0;
  // 24 hawker stalls after the 2014 revamp (Mothership 2021-10, Street Directory; NLB Infopedia says
  // "more than 20"): 24 carts in one run, centred on the canopy (where the run starts is not known
  // from the photos: M)
  const CARTS = 24, pitch = FS.cartW + 0.55;
  const runStart = Math.max(s0 + 1.5, (L - CARTS * pitch * 1.08) / 2);
  for (let s = runStart; s < s1 - 1.5 && cartM.length < CARTS; s += pitch) {
    if (nearCol(s, 0.5)) continue; // keep column bases clear of a cart's wheels (they stand inside the column line anyway)
    if (hash(s * 1.7) < 0.08) { s += 1.4; continue; } // a gap for a five-foot-way entrance
    // cart faces -n (toward the tables): local +z = -n
    const p = at(s);
    const yaw = Math.atan2(-p.nx, -p.nz);
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(p.x + p.nx * CART_N, y, p.z + p.nz * CART_N);
    const open = hash(s * 3.1 + 2) > 0.25;
    cartM.push({ m, tile: hash(s * 5.3) < 0.4, open, stall: stallI++ % STALLS.length });
    queueStaticCollider(p.x + p.nx * CART_N - p.tx * 0.6, p.z + p.nz * CART_N - p.tz * 0.6, 0.6, 'foodStreet');
    queueStaticCollider(p.x + p.nx * CART_N + p.tx * 0.6, p.z + p.nz * CART_N + p.tz * 0.6, 0.6, 'foodStreet');
  }

  // tables: a row of long tables just off the column line on the -n side, round tables by the shops
  const longM: THREE.Matrix4[] = [], roundM: THREE.Matrix4[] = [];
  const armM: THREE.Matrix4[] = [], sideM: THREE.Matrix4[] = [];
  const seat = (tm: THREE.Matrix4, lx: number, lz: number, face: number, red: boolean, ti: number) => {
    const jit = (hash(lx * 13.1 + lz * 7.7 + ti) - 0.5) * 0.12;
    const sm = tm.clone().multiply(RT(lx + jit * 0.5, 0, lz + jit, 0, face + jit * 1.5, 0));
    (red ? sideM : armM).push(sm);
    const p = new THREE.Vector3().setFromMatrixPosition(sm);
    const q = new THREE.Quaternion().setFromRotationMatrix(sm);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    foodStreetSeats.push({ x: p.x, z: p.z, y: y + FS.seatH, yaw: Math.atan2(fwd.x, fwd.z), table: ti });
  };
  const LONG_N = -1.65;
  for (let s = s0; s < s1 - FS.longW; ) {
    if (nearCol(s + FS.longW / 2, FS.longW / 2 + 0.7)) { s += 0.5; continue; }
    // blocks of three butted tables, then an aisle across
    for (let k = 0; k < 3 && s < s1 - FS.longW; k++) {
      if (nearCol(s + FS.longW / 2, FS.longW / 2 + 0.7)) break;
      const tm = place(s + FS.longW / 2, LONG_N, Math.PI / 2 + (hash(s) - 0.5) * 0.015);
      // local x of the table runs along the street (yaw + 90 degrees)
      longM.push(tm);
      const ti = foodStreetTables.length;
      const p = new THREE.Vector3().setFromMatrixPosition(tm);
      foodStreetTables.push({ x: p.x, z: p.z, yaw: Math.atan2(at(s).tx, at(s).tz), shape: 'long' });
      queueStaticCollider(p.x, p.z, 0.5, 'foodStreet');
      for (const sx of [-0.4, 0.4]) {
        if (hash(s * 3 + sx) > 0.1) seat(tm, sx, 0.72, Math.PI, false, ti);
        if (hash(s * 5 + sx) > 0.1) seat(tm, sx, -0.72, 0, false, ti);
      }
      s += FS.longW;
    }
    s += 1.3;
  }
  const ROUND_N = -(hw - 0.25 - 0.95);
  for (let s = s0 + 0.8; s < s1 - 0.8; s += 2.35) {
    if (hash(s * 2.3 + 9) < 0.12) continue;
    const tm = place(s, ROUND_N, hash(s) * 1.5);
    roundM.push(tm);
    const ti = foodStreetTables.length;
    const p = new THREE.Vector3().setFromMatrixPosition(tm);
    foodStreetTables.push({ x: p.x, z: p.z, yaw: 0, shape: 'round' });
    queueStaticCollider(p.x, p.z, 0.45, 'foodStreet');
    // a restaurant's frontage keeps its own chairs: red side chairs in some stretches (photo 00)
    const red = hash(Math.floor(s / 14) * 7.3 + 1) < 0.4;
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      if (hash(s * 11 + k) < 0.08) continue;
      seat(tm, Math.sin(a) * 0.7, Math.cos(a) * 0.7, a + Math.PI, red, ti);
    }
  }

  // ---- instanced furniture and carts
  const objs: Record<string, DetailObject> = {
    fsChairArm: detailObject('fsChairArm', (q) => fsChairGeometry('arm', q), 'plastic', [5, 28], { shadow: 1 }),
    fsChairSide: detailObject('fsChairSide', (q) => fsChairGeometry('side', q), 'plastic', [5, 28], { shadow: 1 }),
    fsTableLong: detailObject('fsTableLong', (q) => fsTableGeometry('long', q), 'powder', [7, 35]),
    fsTableRound: detailObject('fsTableRound', (q) => fsTableGeometry('round', q), 'powder', [7, 35]),
    fsCartAwning: detailObject('fsCartAwning', (q) => fsCartGeometry('awning', q), 'castpaint', [9, 45], { side: THREE.DoubleSide }),
    fsCartTile: detailObject('fsCartTile', (q) => fsCartGeometry('metal', q), 'castpaint', [9, 45], { side: THREE.DoubleSide }),
    fsTarp: detailObject('fsTarp', fsTarpGeometry, 'cloth', [9, 45], { side: THREE.DoubleSide, shadow: 0 }),
  };
  const add = (key: string, list: THREE.Matrix4[]) => addInstancedLods({ scene: root, obj: objs[key], matrices: list, name: (p, l) => `${p}L${l}`, cell: 24 });
  const meshes: THREE.InstancedMesh[] = [];
  meshes.push(...add('fsChairArm', armM), ...add('fsChairSide', sideM), ...add('fsTableLong', longM), ...add('fsTableRound', roundM));
  meshes.push(...add('fsCartAwning', cartM.filter((c) => !c.tile).map((c) => c.m)), ...add('fsCartTile', cartM.filter((c) => c.tile).map((c) => c.m)));
  const tarps = add('fsTarp', cartM.filter((c) => !c.open).map((c) => c.m));
  meshes.push(...tarps);

  // ---- per-stall faces: signboard, lit menu strip, lower photo panel (one merged mesh, one atlas)
  const atlas = paintStallAtlas(low ? 0.5 : 1);
  releaseAfterUpload(atlas); // drawn once: no page copy of what is on the GPU
  const fp: number[] = [], fu: number[] = [];
  for (const c of cartM) {
    const x0 = (c.stall % COLS) * 512, y0 = Math.floor(c.stall / COLS) * CELL_H;
    const U = (px: number) => px / 2048, V = (py: number) => 1 - py / 2048;
    const W = FS.cartW;
    if (c.tile) faceQuad(fp, fu, c.m, W - 0.5, 0.36, 0, FS.hoodY + 0.18, FS.cartD / 2 + 0.275, U(x0), V(y0 + SIGN.h), U(x0 + SIGN.w), V(y0));
    else faceQuad(fp, fu, c.m, W - 0.5, 0.36, 0, FS.hoodY + 0.3, FS.cartD / 2 - 0.118, U(x0), V(y0 + SIGN.h), U(x0 + SIGN.w), V(y0));
    faceQuad(fp, fu, c.m, W - 0.16, 0.26, 0, 1.92, FS.cartD / 2 + 0.016, U(x0), V(y0 + SIGN.h + MENU.h), U(x0 + MENU.w), V(y0 + SIGN.h));
    if (!c.tile) faceQuad(fp, fu, c.m, W - 0.3, 0.3, 0, 0.78, FS.cartD / 2 + 0.013, U(x0), V(y0 + CELL_H), U(x0 + PANEL.w), V(y0 + SIGN.h + MENU.h));
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
  fg.computeVertexNormals();
  const faceMat = withCanopyLight(new THREE.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: new THREE.Color('#000000'), roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'faces');
  const faces = new THREE.Mesh(fg, faceMat);
  faces.name = 'fsStallFaces';
  faces.receiveShadow = true;
  root.add(faces);

  // ---- canopy: a fan beside each column head, down-lights under each soffit
  // underside of the inverted-pyramid soffit round a column head (streetscape.ts: apex 0.2 m over
  // the 8.6 m column, corners at the eave line 2.6 m along and 0.85 hw across)
  const apexY = y + 8.8;
  const soffitY = (a: number, b: number) => apexY + (yE - 0.05 - apexY) * Math.min(1, Math.max(Math.abs(a) / 2.6, Math.abs(b) / (hw * 0.85)));
  const fanM: THREE.Matrix4[] = [], fixM: THREE.Matrix4[] = [];
  cols.forEach((c, i) => {
    const s = colS[i];
    const p = at(s + 2.3);
    if (s + 2.3 < L - 1) fanM.push(new THREE.Matrix4().makeRotationY(i * 1.3).setPosition(p.x, soffitY(2.3, 0) - 1.15, p.z));
    for (const [a, b] of [[1.6, 2.4], [-1.6, 2.4], [1.6, -2.4], [-1.6, -2.4]]) {
      const q = at(s + a);
      fixM.push(new THREE.Matrix4().makeTranslation(q.x + q.nx * b, soffitY(a, b) - 0.24, q.z + q.nz * b));
    }
  });
  const fanObj = detailObject('fsFan', fsFanGeometry, 'powder', [12, 60], { shadow: 0 });
  const fanMeshes = addInstancedLods({ scene: root, obj: fanObj, matrices: fanM, name: (p, l) => `${p}L${l}`, cell: 24 });
  meshes.push(...fanMeshes);
  // turning rotors: the instance matrices are rewritten each frame (5 to 8 fans; cheap)
  const fanBase = fanM.map((m) => m.clone());
  const rot = new THREE.Matrix4();
  let lastT = -1;
  const spin = () => {
    const t = performance.now() / 1000;
    const f = Math.floor(t * 120);
    if (f === lastT) return;
    lastT = f;
    for (const im of fanMeshes) {
      if (!im.visible) continue;
      const n = im.count;
      for (let i = 0; i < n; i++) {
        im.getMatrixAt(i, rot);
        if (rot.elements[0] === 0 && rot.elements[5] === 0) continue; // hidden by the LOD switch
        const pos = new THREE.Vector3().setFromMatrixPosition(rot);
        const base = fanBase.find((b) => Math.abs(b.elements[12] - pos.x) < 0.01 && Math.abs(b.elements[14] - pos.z) < 0.01);
        if (!base) continue;
        rot.makeRotationY(t * 1.9 + base.elements[12]).setPosition(pos);
        im.setMatrixAt(i, rot);
      }
      im.instanceMatrix.needsUpdate = true;
    }
  };
  for (const im of fanMeshes) im.onBeforeRender = spin;
  const fixHousing = new THREE.InstancedMesh(fixtureGeometry(low ? 1 : 0, false), mat('powder', 1), fixM.length);
  const lensMat = new THREE.MeshStandardMaterial({ color: '#d8d4cc', emissive: new THREE.Color('#000000'), roughness: 0.3 });
  const fixLens = new THREE.InstancedMesh(fixtureGeometry(1, true), lensMat, fixM.length);
  fixM.forEach((m, i) => { fixHousing.setMatrixAt(i, m); fixLens.setMatrixAt(i, m); });
  fixHousing.name = 'fsFixtures';
  fixLens.name = 'fsFixtureLens';
  root.add(fixHousing, fixLens);

  // ---- the street surface of the food street years: dark grey, smooth, stained, with a yellow line
  // along the cart fronts (photos 01 to 04). Laid over the default paving only in this dated state.
  {
    const c = document.createElement('canvas');
    c.width = c.height = low ? 256 : 512;
    const g = c.getContext('2d')!;
    const S = c.width;
    g.fillStyle = '#58595a';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < S * S * 0.12; i++) {
      const v = 66 + Math.floor(hash(i * 1.37) * 40);
      g.fillStyle = `rgba(${v},${v},${v + 2},0.55)`;
      g.fillRect(hash(i * 2.11) * S, hash(i * 3.71) * S, 1 + hash(i) * 1.5, 1 + hash(i * 5.3) * 1.5);
    }
    for (let i = 0; i < 26; i++) {
      const x = hash(i * 9.1) * S, y2 = hash(i * 4.3) * S, r = (0.03 + hash(i * 7.7) * 0.09) * S;
      const gr = g.createRadialGradient(x, y2, 0, x, y2, r);
      gr.addColorStop(0, `rgba(${hash(i) < 0.5 ? '20,18,16' : '70,70,68'},${0.12 + hash(i * 3) * 0.18})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y2 - r, 2 * r, 2 * r);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    releaseAfterUpload(tex);
    const v: number[] = [], uv: number[] = [];
    const yl: number[] = [];
    const W0 = -(hw - 0.25), W1 = hw - 0.25, rep = 3.0, lineN = CART_N - FS.cartD / 2 - 0.35;
    for (let s = 0; s < L - 0.5; s += 1.0) {
      const p0 = at(s), p1 = at(Math.min(L, s + 1.0));
      const P = (p: typeof p0, n: number, h: number) => [p.x + p.nx * n, y + h, p.z + p.nz * n];
      const a0 = P(p0, W0, 0.03), b0 = P(p0, W1, 0.03), a1 = P(p1, W0, 0.03), b1 = P(p1, W1, 0.03);
      v.push(...a0, ...b1, ...a1, ...a0, ...b0, ...b1);
      const u0 = s / rep, u1 = (s + 1) / rep;
      uv.push(W0 / rep, u0, W1 / rep, u1, W0 / rep, u1, W0 / rep, u0, W1 / rep, u0, W1 / rep, u1);
      const c0 = P(p0, lineN - 0.04, 0.034), d0 = P(p0, lineN + 0.04, 0.034), c1 = P(p1, lineN - 0.04, 0.034), d1 = P(p1, lineN + 0.04, 0.034);
      yl.push(...c0, ...d1, ...c1, ...c0, ...d0, ...d1);
    }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    gg.computeVertexNormals();
    const gm = withCanopyLight(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 'ground');
    const ground = new THREE.Mesh(gg, gm);
    ground.receiveShadow = true;
    ground.name = 'fsGround';
    root.add(ground);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(yl, 3));
    lg.computeVertexNormals();
    const line = new THREE.Mesh(lg, withCanopyLight(new THREE.MeshStandardMaterial({ color: '#b8962e', roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), 'line'));
    line.receiveShadow = true;
    line.name = 'fsYellowLine';
    root.add(line);
  }

  // ---- warm pool of light on the paving at night (additive, only drawn at night)
  const poolG = new THREE.BufferGeometry();
  {
    const v: number[] = [], a: number[] = [];
    const step = 1.0;
    for (let s = 0; s < L - step; s += step) {
      const p0 = at(s), p1 = at(s + step);
      for (const [n0, n1] of [[-hw, 0], [0, hw]]) {
        const q = [[p0, n0], [p1, n0], [p1, n1], [p0, n1]] as const;
        const pts4 = q.map(([p, n]) => [p.x + p.nx * n, y + 0.045, p.z + p.nz * n]);
        const at4 = [[s, n0], [s + step, n0], [s + step, n1], [s, n1]];
        for (const k of [0, 2, 1, 0, 3, 2]) { v.push(...pts4[k]); a.push(at4[k][0], at4[k][1]); }
      }
    }
    poolG.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    poolG.setAttribute('sn', new THREE.Float32BufferAttribute(a, 2));
  }
  const poolMat = new THREE.ShaderMaterial({
    uniforms: { uNight: night, uHw: { value: hw }, uCols: { value: colS.slice(0, 16).concat(Array(Math.max(0, 16 - colS.length)).fill(-999)) } },
    vertexShader: `attribute vec2 sn; varying vec2 vSn; void main(){ vSn = sn; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uNight; uniform float uHw; uniform float uCols[16]; varying vec2 vSn;
      void main(){
        float k = 0.0;
        for (int i = 0; i < 16; i++) {
          float ds = vSn.x - uCols[i];
          for (int j = 0; j < 4; j++) {
            vec2 f = vec2(j < 2 ? 1.6 : -1.6, (j == 0 || j == 2) ? 2.4 : -2.4);
            vec2 d = vec2(ds - f.x, vSn.y - f.y);
            k += exp(-dot(d, d) / 9.0);
          }
          k += 0.6 * exp(-(ds * ds) / 40.0);
        }
        float edge = smoothstep(uHw, uHw - 1.2, abs(vSn.y));
        gl_FragColor = vec4(vec3(1.0, 0.72, 0.45) * (0.03 + 0.07 * k) * edge * uNight, 1.0);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -6,
  });
  const pool = new THREE.Mesh(poolG, poolMat);
  pool.name = 'fsLightPool';
  pool.visible = false;
  pool.renderOrder = 2;
  root.add(pool);

  registerNightObject({
    setNight(n: boolean) {
      night.value = n ? 1 : 0;
      pool.visible = n;
      faceMat.emissive.set(n ? '#ffffff' : '#000000');
      faceMat.emissiveIntensity = n ? 0.85 : 0;
      lensMat.emissive.set(n ? '#fff1d6' : '#000000');
      lensMat.emissiveIntensity = n ? 4 : 0;
      // every stall trades at night; a quarter are still shut in the morning-to-noon photos
      for (const t of tarps) t.scale.setScalar(n ? 0 : 1);
    },
  });

  // ---- numbers
  const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  for (const [k, o] of Object.entries(objs)) foodStreetStats[k + '.tris'] = o.lods.map((l) => l.tris).join('/');
  foodStreetStats['fsFan.tris'] = fanObj.lods.map((l) => l.tris).join('/');
  foodStreetStats.streetLength = Math.round(L * 10) / 10;
  foodStreetStats.carts = cartM.length;
  foodStreetStats.cartsShutByDay = cartM.filter((c) => !c.open).length;
  foodStreetStats.longTables = longM.length;
  foodStreetStats.roundTables = roundM.length;
  foodStreetStats.chairs = armM.length + sideM.length;
  foodStreetStats.seats = foodStreetSeats.length;
  foodStreetStats.fans = fanM.length;
  foodStreetStats.fixtures = fixM.length;
  foodStreetStats.facesTris = tris(fg);
  foodStreetStats.signAtlas = `${atlas.image.width}x${atlas.image.height}`;
  foodStreetStats.signAtlasMB = Math.round((atlas.image.width * atlas.image.height * 5.3) / 1e5) / 10;
  foodStreetStats.meshes = meshes.length + 4;
  (window as unknown as { __foodStreet?: unknown }).__foodStreet = { stats: foodStreetStats, seats: foodStreetSeats, tables: foodStreetTables, root, line: pts.filter((_, i) => i % 3 === 0), cols, cartN: CART_N };
  void mergeGeometries;
}
