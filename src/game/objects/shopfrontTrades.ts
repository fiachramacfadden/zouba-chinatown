import * as THREE from 'three';
import { Mesher, rbox, RT, T, type Rect } from './kit';
import { sheet, type Item } from './kioskGoods';
import { KFIT_RECTS } from './kiosk';
import { box, face, flat, FRIDGE, fridge, glassCounter, line, mid, SFR, shelving, sub, type Meshers, type Q, type RoomFrame, type ShelfSlot, type ShopfrontSpec } from './shopfront';
import { SG, SW, aframe, bag, bin, caddy, carton, fillShelf, pbox, shelfPanel, stool, table, tin, turned, wallCard, type Plan, type SlotKind } from './shopfrontStock';

/**
 * The trades beyond the first three shops (souvenir, provision, kopitiam): a Chinese medicine hall, a
 * tailor and textile shop, a money changer and a restaurant, each a layout over the parts of
 * shopfront.ts and shopfrontStock.ts plus the few parts only that trade has (drawer cabinet, open
 * sacks, bolts of cloth, dress forms, a glazed booth, tables with chairs). Then the wear every shop
 * shares: taped notices, an extension lead, an opened carton, price cards.
 *
 * None of these four has a straight-on dated photograph in the look-only sets: they are built from
 * what such shops hold in Singapore and are marked unverified (L) in MEASUREMENTS.md.
 *
 * Placement follows the same rule as the rest: floor things take a rectangle from the plan or are
 * not built; shelf things are packed inside the slot their shelf returns.
 */
export interface Ctx {
  ms: Meshers; K: Mesher; g: Mesher; sp: ShopfrontSpec; q: Q; rf: RoomFrame; rnd: () => number; plan: Plan;
  /** depth of five-foot way the stock may use in front of the housing; 0 when the shutter is not up */
  spill: number;
  /** z of the front of the shutter housing: the spill starts here */
  zOut: number;
  doorX: number; doorW: number; closed: boolean;
  bump: (k: string, n?: number) => void;
  add: (f: Item['f'], d: number, M: THREE.Matrix4, extra?: Partial<Item>) => void;
  /** a place for a person (am-crowds): local x, z and the heading they face (radians about y, 0 = towards +z) */
  slot: (kind: SlotKind, x: number, z: number, ry: number) => void;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sw = (i: number) => mid(SG.sw(i));
const ALU = sub(SFR.counter, 0, 0.82, 1, 1);
const clothSw = () => [SW.red, SW.blue, SW.yellow, SW.green, SW.black, SW.white, SW.card, SW.tea, SW.orange, SW.cola];
/** a cloth: one of the four prints or a plain colour */
const cloth = (rnd: () => number): Rect => (rnd() < 0.45 ? sub(SG.cloth(Math.floor(rnd() * 4)), 0.05, 0.05, 0.95, 0.95) : sw(clothSw()[Math.floor(rnd() * 10)]));

/** Steel shelving bays along a wall, each shelf filled by `fill` (or a picture of stock at the far levels). */
function bays(c: Ctx, wall: 'L' | 'R' | 'B', from: number, to: number, D: number, H: number, what: string, fill: (s: ShelfSlot, bay: number, shelf: number) => void, farPic = 4) {
  const { rf, plan, ms, q, rnd, g } = c;
  if (to - from < 0.5) return;
  const n = Math.max(1, Math.round((to - from) / 1.05)), W = (to - from) / n;
  const M0 = wall === 'L' ? rf.left : wall === 'R' ? rf.right : rf.back;
  for (let i = 0; i < n; i++) {
    const a = from + W * (i + 0.5);
    const ok = wall === 'L' ? plan.take(rf.x0 + D / 2, -a, D, W, what, 0) : wall === 'R' ? plan.take(rf.x1 - D / 2, -a, D, W, what, 0) : plan.take(a, -rf.depth + D / 2, W, D, what, 0);
    if (!ok) continue;
    const slots = shelving(ms, M0.clone().multiply(T(wall === 'R' ? -a : a, rf.floor, 0)), W, H, D, 6, q, SG.strip);
    slots.forEach((s, k) => { if (q === 2 && farPic >= 0) shelfPanel(g, s, farPic + ((k + i) % 2), rnd); else fill(s, i, k); });
  }
}

/** Bolts of cloth lying on a shelf, their ends to the room, stacked to the shelf above. */
function fillBolts(c: Ctx, s: ShelfSlot): number {
  const { g, rnd, q } = c;
  let x = 0.01, n = 0;
  while (x < s.w - 0.2) {
    const w = 0.2 + rnd() * 0.07;
    let y = 0;
    while (y < s.clear - 0.06) {
      const h = (q === 0 ? 0.05 : q === 1 ? 0.11 : s.clear - 0.03) + rnd() * 0.03, r = cloth(rnd);
      box(g, s.M.clone().multiply(RT(x + w / 2, y, s.d / 2 + 0.01, 0, (rnd() - 0.5) * 0.08, 0)), w, Math.min(h, s.clear - y - 0.005), s.d - 0.03 - rnd() * 0.06, r, { front: r, noBottom: true });
      y += h + 0.002; n++;
      if (rnd() < 0.1) break;
    }
    x += w + 0.008;
  }
  return n;
}

/** A sack standing open with its top rolled down and a heap of dried goods in it. */
function openSack(g: Mesher, M: THREE.Matrix4, i: number, heap: number, q: Q, s = 1) {
  const seg = q === 0 ? 14 : 7;
  turned(g, M, [[0.0005, 0], [0.19 * s, 0, 's'], [0.215 * s, 0.06], [0.22 * s, 0.3], [0.2 * s, 0.44], [0.215 * s, 0.48, 's'], [0.2 * s, 0.5], [0.186 * s, 0.48, 's']], SG.sack(i), seg, q === 0 ? 2 : 1);
  turned(g, M, [[0.186 * s, 0.46, 's'], [0.12 * s, 0.515], [0.0005, 0.54]], sw(heap), seg, q === 0 ? 2 : 1);
}
/** A price card on a stick, standing in whatever is at M. */
function priceStick(g: Mesher, M: THREE.Matrix4, i: number) {
  line(g, [V(0, 0, 0), V(0, 0.22, 0)], 0.003, SG.wood, 4, M);
  wallCard(g, M.clone().multiply(RT(0, 0.27, 0.004, -0.1, 0, 0)), 0.11, 0.11, SG.price(i), 0.002);
}
/** Bags on clip strips hanging from the head of the opening, clear of the way in. */
export function hangBags(c: Ctx, first: number, count: number) {
  const { g, sp, rnd, bump } = c;
  if (c.closed || c.q !== 0) return;
  const z = -0.06, n = Math.floor((sp.w - 0.5) / 0.42);
  for (let i = 0; i < n; i++) {
    const x = -sp.w / 2 + 0.3 + i * ((sp.w - 0.6) / Math.max(1, n - 1));
    if (Math.abs(x - c.doorX) < c.doorW / 2) continue;
    const des = first + Math.floor(rnd() * count);
    line(g, [V(x, sp.h, z), V(x, sp.h - 0.95, z)], 0.0025, SG.sw(SW.white), 3);
    for (let k = 0; k < 5; k++) { bag(g, RT(x, sp.h - 0.3 - k * 0.165, z + 0.012, 0.1, (rnd() - 0.5) * 0.3, Math.PI + (rnd() - 0.5) * 0.1), 0.13, 0.17, 0.035, SG.label(des), k + i); bump('hanging bag'); }
  }
}
/** A stack of cartons on the floor (in the room or on the five-foot way), the top one sometimes open. */
export function cartonStack(c: Ctx, cx: number, cz: number, n: number, ry = 0, openTop = false): boolean {
  const { g, rnd, plan, rf, q, bump } = c;
  const w = 0.4 + rnd() * 0.06, d = 0.3 + rnd() * 0.04;
  if (!plan.take(cx, cz, Math.abs(Math.cos(ry)) * w + Math.abs(Math.sin(ry)) * d, Math.abs(Math.sin(ry)) * w + Math.abs(Math.cos(ry)) * d, 'cartons')) return false;
  let y = cz > 0 ? 0 : rf.floor;
  const des = Math.floor(rnd() * 4);
  for (let k = 0; k < n; k++) {
    const h = 0.24 + rnd() * 0.06, M = RT(cx + (rnd() - 0.5) * 0.02, y, cz + (rnd() - 0.5) * 0.02, 0, ry + (rnd() - 0.5) * 0.12, 0);
    if (openTop && k === n - 1 && q === 0) openCarton(c, M, w, h, d, des);
    else carton(g, M, w, h, d, rnd() < 0.7 ? des : Math.floor(rnd() * 4), q);
    y += h; bump('carton');
  }
  return true;
}
/** A carton with its flaps up and the stock showing: four sides, four flaps, the packs inside. */
export function openCarton(c: Ctx, M: THREE.Matrix4, w: number, h: number, d: number, des: number) {
  const { g, rnd } = c, r = SG.carton(des), side = sub(r, 0, 0, 1, 0.72), inner = mid(SG.card, 0.6);
  const P = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(M);
  const cs: [number, number][] = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = cs[i], [bx, bz] = cs[(i + 1) % 4];
    const a0 = P((ax * w) / 2, 0, (az * d) / 2), b0 = P((bx * w) / 2, 0, (bz * d) / 2), a1 = P((ax * w) / 2, h, (az * d) / 2), b1 = P((bx * w) / 2, h, (bz * d) / 2);
    g.quad(a0, b0, b1, a1, side);
    g.quad(b0, a0, a1, b1, inner);
    // the flap: folded out and a little down, or standing
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, up = rnd() < 0.4, fl = (mx !== 0 ? d : w) * 0.48;
    const ox = mx * (up ? 0.03 : fl * 0.9), oz = mz * (up ? 0.03 : fl * 0.9), oy = up ? fl : -fl * 0.35;
    const a2 = P((ax * w) / 2 + ox, h + oy, (az * d) / 2 + oz), b2 = P((bx * w) / 2 + ox, h + oy, (bz * d) / 2 + oz);
    g.quad(a1, b1, b2, a2, sub(r, 0.05, 0.76, 0.95, 0.98));
    g.quad(b1, a1, a2, b2, inner);
  }
  // what is left in it
  const lab = Math.floor(rnd() * 24), bw = 0.09, bd = 0.06, nx = Math.floor((w - 0.02) / (bw + 0.004)), nz = Math.floor((d - 0.02) / (bd + 0.004));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if (rnd() > 0.2) pbox(g, M.clone().multiply(T(-w / 2 + 0.012 + bw / 2 + i * (bw + 0.004), h * 0.25, -d / 2 + 0.012 + bd / 2 + j * (bd + 0.004))), bw, h * 0.66, bd, SG.label(lab));
  flat(g, M, -w / 2 + 0.004, -d / 2 + 0.004, w / 2 - 0.004, d / 2 - 0.004, 0.01, inner);
}

// ---- Chinese medicine hall ------------------------------------------------------------------------

/** The cabinet of small herb drawers across the back wall, jars standing on top of it. */
function drawerCabinet(c: Ctx, xa: number, xb: number) {
  const { g, rf, plan, q, rnd, bump } = c, W = xb - xa, cx = (xa + xb) / 2, D = 0.42, base = 0.62, top = 2.16;
  if (W < 0.8 || !plan.take(cx, -rf.depth + D / 2, W, D, 'drawer cabinet', 0)) return;
  const M = rf.back.clone().multiply(T(cx, rf.floor, 0));
  box(g, M.clone().multiply(T(0, 0, D / 2)), W, top + 0.04, D, SG.wood, { noBottom: true });
  // the counter-height base with its doors, a ledge over it
  box(g, M.clone().multiply(T(0, base, D / 2 + 0.03)), W + 0.02, 0.03, D + 0.06, SG.wood);
  const cols = Math.max(4, Math.round(W / 0.2) & ~1), cw = W / cols, rows = 10, rh = (top - base - 0.05) / rows;
  if (q === 2) {
    for (let i = 0; i < cols; i += 2) for (let j = 0; j < rows; j += 2) face(g, M, -W / 2 + i * cw, base + 0.04 + j * rh, -W / 2 + (i + 2) * cw, base + 0.04 + (j + 2) * rh, D + 0.004, SG.drawer);
    return;
  }
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const r = sub(SG.drawer, (i % 2) / 2, (j % 2) / 2, (i % 2) / 2 + 0.5, (j % 2) / 2 + 0.5), x = -W / 2 + (i + 0.5) * cw, y = base + 0.04 + j * rh;
    // a drawer now and then is left a finger open
    const out = q === 0 && rnd() < 0.05 ? 0.03 + rnd() * 0.05 : 0;
    if (q === 0) { box(g, M.clone().multiply(T(x, y + 0.004, D + 0.007 + out / 2)), cw - 0.01, rh - 0.01, 0.014 + out, r, { front: r }); rbox(g, 0.03, 0.012, 0.012, 0.003, sw(SW.yellow), M.clone().multiply(T(x, y + rh * 0.5, D + 0.02 + out)), { seg: 1 }); }
    else face(g, M, x - cw / 2 + 0.004, y + 0.004, x + cw / 2 - 0.004, y + rh - 0.004, D + 0.012, r);
    bump('drawer');
  }
  // doors of the base, two to a metre
  const nd = Math.max(2, Math.round(W / 0.5));
  for (let i = 0; i < nd; i++) box(g, M.clone().multiply(T(-W / 2 + (i + 0.5) * (W / nd), 0.06, D + 0.008)), W / nd - 0.012, base - 0.1, 0.016, SG.wood, { front: sub(SG.wood, 0, 0, 1, 0.9) });
  // big jars of dried roots and peel along the top
  for (let x = -W / 2 + 0.14; x < W / 2 - 0.12; x += 0.24 + rnd() * 0.04) {
    if (rnd() < 0.12) continue;
    tin(g, M.clone().multiply(T(x, top + 0.04, D / 2 + (rnd() - 0.5) * 0.06)), 0.095, 0.26, SG.label(36 + Math.floor(rnd() * 12)), q, rnd() < 0.5 ? SW.red : SW.yellow);
    bump('jar');
  }
}
/** A brass pan balance on a stand. */
function scales(g: Mesher, M: THREE.Matrix4) {
  const br = sw(SW.yellow);
  turned(g, M, [[0.0005, 0], [0.09, 0, 's'], [0.09, 0.012, 's'], [0.02, 0.02], [0.012, 0.03, 's'], [0.012, 0.36, 's'], [0.0005, 0.37]], br, 10, 1);
  line(g, [V(-0.2, 0.345, 0), V(0.2, 0.35, 0)], 0.005, SG.sw(SW.yellow), 5, M);
  for (const sx of [-1, 1]) {
    const px = sx * 0.2, py = 0.345 + (sx > 0 ? 0.005 : 0) - 0.2;
    for (const a of [0, 2.1, 4.2]) line(g, [V(px, py + 0.2, 0), V(px + Math.cos(a) * 0.075, py + 0.012, Math.sin(a) * 0.075)], 0.0012, SG.sw(SW.yellow), 3, M);
    turned(g, M.clone().multiply(T(px, py, 0)), [[0.0005, 0], [0.05, 0.002], [0.08, 0.014, 's'], [0.078, 0.016, 's'], [0.05, 0.006], [0.0005, 0.004]], br, 12, 1);
  }
}
export function medicine(c: Ctx) {
  const { ms, g, sp, q, rf, rnd, plan, bump, spill, zOut, doorX, doorW } = c;
  const mixes = ['boxes', 'herbs', 'jars', 'herbs', 'boxes', 'jars'] as const;
  bays(c, 'L', 0.45, rf.depth - 0.02, 0.38, 2.1, 'shelving L', (s, i, k) => { if (q === 0) bump('shelf item', fillShelf(g, s, mixes[(k + i) % 6], rnd, q)); else shelfPanel(g, s, 5, rnd); }, 5);
  drawerCabinet(c, rf.x0 + 0.42, rf.x1 - 1.35);
  // the glass counter down the right wall, scales and jars on it, shelves of jars behind
  const c0 = 0.55, c1 = Math.min(rf.depth - 0.95, c0 + 2.0), cz = -(c0 + c1) / 2;
  if (c1 - c0 > 0.9 && plan.take(rf.x1 - 0.75, cz, 0.55, c1 - c0, 'counter', 0)) {
    const CM = RT(rf.x1 - 0.75, rf.floor, cz, 0, -Math.PI / 2, 0), C = glassCounter(ms, CM, c1 - c0, q);
    if (q === 0) {
      bump('counter item', fillShelf(g, C.inside, 'herbs', rnd, q));
      bump('counter item', fillShelf(g, { ...C.top, d: 0.2, w: C.top.w * 0.45 }, 'jars', rnd, q));
      scales(g, C.top.M.clone().multiply(T(C.top.w * 0.72, 0, 0.24)));
      // a stack of pink wrapping paper and the abacus-sized calculator
      for (let k = 0; k < 6; k++) flat(g, C.top.M, C.top.w * 0.5 - 0.02 * rnd(), 0.08, C.top.w * 0.5 + 0.3, 0.38, 0.003 + k * 0.0015, sw(SW.red));
    } else shelfPanel(g, C.inside, 5, rnd);
    plan.take(rf.x1 - 0.21, cz, 0.4, c1 - c0, 'behind the counter', 0);
    c.slot('staff', rf.x1 - 0.26, cz + 0.2, -Math.PI / 2);
    c.slot('browse', rf.x1 - 1.45, cz, Math.PI / 2);
    if (q < 2) for (const dz of [-0.5, 0.45]) if (plan.take(rf.x1 - 1.28, cz + dz, 0.34, 0.34, 'stool', 0)) stool(g, T(rf.x1 - 1.28, rf.floor, cz + dz), SW.red, q);
    for (let k = 0; k < 4; k++) {
      const y = 1.15 + k * 0.33, W = c1 - c0, M = rf.right.clone().multiply(T(-(c0 + c1) / 2, y, 0));
      box(ms.F, M.clone().multiply(T(0, -0.02, 0.1)), W, 0.02, 0.2, sub(SFR.shelfSteel, 0.15, 0.5, 1, 1));
      const s: ShelfSlot = { M: M.clone().multiply(T(-W / 2 + 0.01, 0, 0.005)), w: W - 0.02, d: 0.19, clear: 0.29 };
      if (q === 0) bump('shelf item', fillShelf(g, s, k % 2 ? 'jars' : 'herbs', rnd, q)); else shelfPanel(g, s, 5, rnd);
    }
  }
  if (q < 2) wallCard(g, rf.right.clone().multiply(T(-0.32, 2.62, 0)), 0.3, 0.6, SG.calendar);
  // out front and just inside: open sacks of dried goods with their price cards, cartons behind them
  if (!c.closed) {
    const heaps = [SW.card, SW.red, SW.orange, SW.tea, SW.black, SW.yellow, SW.white, SW.cola];
    const rows: number[] = spill > 0.5 ? (spill > 0.95 ? [zOut + 0.25, zOut + 0.7] : [zOut + 0.25]) : [-0.36];
    let k = 0;
    for (const z of rows) for (const side of [-1, 1]) {
      for (let x = side * (sp.w / 2 - 0.27); side * (x - doorX) > doorW / 2 + 0.27; x -= side * 0.47) {
        if (!plan.take(x, z, 0.44, 0.44, 'sack', 0)) continue;
        const M = RT(x, z > 0 ? 0 : rf.floor, z, 0, rnd() * 6, 0), s = 0.9 + rnd() * 0.15;
        openSack(g, M, k % 2, heaps[(k * 3 + Math.floor(sp.seed)) % heaps.length], q, s);
        if (q === 0) priceStick(g, RT(x + 0.05, (z > 0 ? 0 : rf.floor) + 0.5 * 1, z - 0.04, 0, (rnd() - 0.5) * 0.5, 0), k % 8);
        bump('open sack'); k++;
      }
    }
    if (q < 2) { cartonStack(c, rf.x0 + 0.68, -1.1, 3, 0.08, true); cartonStack(c, rf.x0 + 0.68, -1.9, 2, -0.1); }
    hangBags(c, 60, 12);
    c.slot('browse', doorX + (doorX > 0 ? -1 : 1) * 0.2, spill > 0.5 ? zOut + 1.15 : 0.7, Math.PI);
  }
}

// ---- tailor and textiles --------------------------------------------------------------------------

/** A dress form on a stand, in a length of cloth. */
function dressForm(g: Mesher, M: THREE.Matrix4, r: Rect, q: Q) {
  const seg = q === 0 ? 16 : 8, S = M.clone().multiply(new THREE.Matrix4().makeScale(1, 1, 0.68));
  turned(g, M, [[0.0005, 0], [0.16, 0, 's'], [0.16, 0.015, 's'], [0.03, 0.03], [0.014, 0.05, 's'], [0.014, 0.98, 's']], sw(SW.black), q === 0 ? 10 : 6, 1);
  turned(g, S, [[0.0005, 0.94], [0.11, 0.94, 's'], [0.16, 0.99], [0.135, 1.14], [0.165, 1.3], [0.185, 1.4], [0.13, 1.47], [0.055, 1.5], [0.045, 1.55, 's'], [0.0005, 1.555]], r, seg, q === 0 ? 3 : 1);
  turned(g, S, [[0.165, 1.0, 's'], [0.2, 0.75], [0.25, 0.42, 's']], r, seg, q === 0 ? 2 : 1);
  turned(g, M, [[0.03, 1.55, 's'], [0.035, 1.58], [0.0005, 1.6]], sw(SW.card), 8, 1);
}
export function tailor(c: Ctx) {
  const { ms, K, g, sp, q, rf, rnd, plan, bump, spill, zOut, doorX, doorW } = c;
  const bolts = (s: ShelfSlot) => bump('bolt', fillBolts(c, s));
  bays(c, 'L', 0.4, rf.depth - 0.02, 0.44, 2.35, 'shelving L', bolts, -1);
  bays(c, 'B', rf.x0 + 0.46, rf.x1 - 1.35, 0.44, 2.35, 'shelving back', bolts, -1);
  // right wall: lengths of cloth hanging from a rail
  {
    const a = 0.5, b = rf.depth - 1.5, y = 2.36;
    if (q < 2) line(g, [V(-a, y, 0.07), V(-b, y, 0.07)], 0.009, SG.sw(SW.chrome), 6, rf.right);
    for (let x = a + 0.22; x < b - 0.1; x += 0.36 + rnd() * 0.08) {
      const w = 0.4 + rnd() * 0.1, len = 1.35 + rnd() * 0.4, r = cloth(rnd), ph = rnd() * 6, M = rf.right.clone().multiply(T(-x, y, 0.07));
      sheet(g, q === 0 ? 8 : 3, q === 0 ? 5 : 2, (u, v, out) => out.set((u - 0.5) * w * (1 - 0.12 * v), -v * len, 0.012 + 0.03 * Math.sin(u * Math.PI * 5 + ph) * (0.25 + 0.75 * v)), (_p, u, v) => [u, v], r, M);
      bump('hanging length');
    }
  }
  // the cutting table, with bolts on it and one run out over the edge
  const tx = rf.x1 - 1.15, tz = -Math.min(rf.depth - 1.6, 1.55), tl = Math.min(1.7, rf.depth - 1.5);
  if (rf.x1 - rf.x0 > 3.6 && plan.take(tx, tz, 0.75, tl, 'cutting table', 0.02)) {
    const M = T(tx, rf.floor, tz);
    box(g, M.clone().multiply(T(0, 0.84, 0)), 0.75, 0.04, tl, SG.wood);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, M.clone().multiply(T(sx * 0.33, 0, sz * (tl / 2 - 0.06))), 0.04, 0.84, 0.04, sw(SW.steel), { noBottom: true });
    if (q < 2) {
      box(g, M.clone().multiply(T(0, 0.2, 0)), 0.66, 0.02, tl - 0.14, SG.wood);
      for (let k = 0; k < 5; k++) { const r = cloth(rnd); box(g, M.clone().multiply(RT((rnd() - 0.5) * 0.2, 0.22 + k * 0.062, (rnd() - 0.5) * 0.3, 0, Math.PI / 2 + (rnd() - 0.5) * 0.2, 0)), 0.22, 0.06, 0.6, r, { front: r, noBottom: true }); bump('bolt'); }
      const r = cloth(rnd);
      box(g, M.clone().multiply(RT(0.05, 0.88, -tl * 0.28, 0, 0.1, 0)), 0.22, 0.07, 0.62, r, { front: r, noBottom: true });
      sheet(g, 4, 6, (u, v, out) => { const s = v * 1.1; out.set(-0.3 + u * 0.6, s < 0.5 ? 0.883 : 0.883 - (s - 0.5) * 0.9, -tl * 0.2 + Math.min(s, 0.5) * (tl * 0.7) + (s > 0.5 ? 0.02 : 0)); }, (_p, u, v) => [u, v], r, M);
      line(g, [V(-0.34, 0.889, tl * 0.1), V(-0.34, 0.889, tl * 0.1 + 0.9)], 0.006, SG.sw(SW.yellow), 4, M);
    }
    c.slot('staff', tx + 0.02, tz - tl / 2 - 0.35, 0);
  }
  // the sewing machine on its table by the back door
  if (q < 2 && plan.take(rf.x1 - 0.5, -rf.depth + 0.4, 0.9, 0.5, 'sewing table', 0)) {
    const M = T(rf.x1 - 0.5, rf.floor, -rf.depth + 0.4), bk = sw(SW.black);
    box(K, M.clone().multiply(T(0, 0.72, 0)), 0.9, 0.035, 0.46, KFIT_RECTS.table);
    for (const sx of [-1, 1]) box(g, M.clone().multiply(T(sx * 0.4, 0, 0)), 0.03, 0.72, 0.4, bk, { noBottom: true });
    rbox(g, 0.4, 0.05, 0.17, 0.01, bk, M.clone().multiply(T(0, 0.78, 0)), { seg: 1 });
    rbox(g, 0.09, 0.2, 0.12, 0.02, bk, M.clone().multiply(T(0.15, 0.9, 0)), { seg: 1 });
    rbox(g, 0.36, 0.08, 0.1, 0.03, bk, M.clone().multiply(T(-0.02, 0.99, 0)), { seg: 1 });
    rbox(g, 0.06, 0.14, 0.07, 0.015, bk, M.clone().multiply(T(-0.17, 0.9, 0)), { seg: 1 });
    turned(g, M.clone().multiply(RT(0.215, 0.93, 0, 0, 0, -Math.PI / 2)), [[0.0005, 0], [0.055, 0, 's'], [0.055, 0.02, 's'], [0.0005, 0.02]], sw(SW.chrome), 12, 1);
    turned(g, M.clone().multiply(T(-0.3, 0.755, 0.1)), [[0.0005, 0], [0.02, 0, 's'], [0.014, 0.02], [0.014, 0.05], [0.02, 0.07, 's'], [0.0005, 0.07]], sw(SW.red), 8, 1);
    stool(g, T(rf.x1 - 0.5, rf.floor, -rf.depth + 0.95), SW.blue, q);
  }
  if (c.closed) return;
  // out front: dress forms, a box of rolls on end, a low table of remnants
  const zf = spill > 0.5 ? zOut + 0.3 : -0.4, y0 = zf > 0 ? 0 : rf.floor;
  let k = 0;
  for (const side of [-1, 1]) {
    let x = side * (sp.w / 2 - 0.3);
    const stop = doorX + side * (doorW / 2 + 0.05);
    for (let i = 0; i < 4 && side * (x - stop) > 0.3; i++, k++) {
      const what = (k + (side > 0 ? 1 : 0)) % 3;
      if (what === 0 && plan.take(x, zf, 0.42, 0.42, 'dress form', 0)) { dressForm(g, RT(x, y0, zf, 0, -side * 0.3 + (rnd() - 0.5) * 0.3, 0), cloth(rnd), q); bump('dress form'); x -= side * 0.5; }
      else if (what === 1 && plan.take(x - side * 0.02, zf, 0.5, 0.42, 'rolls', 0)) {
        const M = T(x - side * 0.02, y0, zf);
        box(g, M, 0.46, 0.5, 0.38, sub(SG.carton(k % 4), 0, 0, 1, 0.72), { noBottom: true });
        const n = q === 2 ? 4 : 9;
        for (let j = 0; j < n; j++) {
          const r = cloth(rnd), h = 0.95 + rnd() * 0.4, R = M.clone().multiply(RT(-0.16 + (j % 3) * 0.16 + (rnd() - 0.5) * 0.03, 0.04, -0.11 + Math.floor(j / 3) * 0.11, (rnd() - 0.5) * 0.14, rnd() * 6, (rnd() - 0.5) * 0.14));
          turned(g, R, [[0.0005, 0], [0.05, 0, 's'], [0.05, h, 's'], [0.018, h, 's'], [0.018, h + 0.03, 's'], [0.0005, h + 0.03]], r, q === 0 ? 10 : 5, 1);
          bump('roll');
        }
        x -= side * 0.56;
      } else if (what === 2 && plan.take(x - side * 0.15, zf, 0.8, 0.5, 'remnant table', 0)) {
        const M = T(x - side * 0.15, y0, zf);
        box(g, M.clone().multiply(T(0, 0.62, 0)), 0.8, 0.03, 0.5, SG.wood);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, M.clone().multiply(T(sx * 0.36, 0, sz * 0.21)), 0.03, 0.62, 0.03, sw(SW.steel), { noBottom: true });
        if (q < 2) for (let i2 = 0; i2 < 4; i2++) for (let j = 0; j < 2 + Math.floor(rnd() * 4); j++) { const r = cloth(rnd); box(g, M.clone().multiply(RT(-0.29 + i2 * 0.195, 0.65 + j * 0.032, (rnd() - 0.5) * 0.06, 0, (rnd() - 0.5) * 0.3, 0)), 0.17, 0.03, 0.34 + rnd() * 0.08, r, { front: r, noBottom: true }); bump('remnant'); }
        if (q === 0) priceStick(g, M.clone().multiply(T(0.3, 0.65, -0.18)), 2 + (k % 3));
        x -= side * 0.86;
      } else x -= side * 0.3;
    }
  }
  c.slot('browse', doorX - doorW / 2 - 0.45, zf + 0.75, Math.PI);
  c.slot('browse', doorX + doorW / 2 + 0.5, zf + 0.75, Math.PI);
  void ms;
}

// ---- money changer -------------------------------------------------------------------------------

export function changer(c: Ctx) {
  const { ms, g, sp, q, rf, rnd, plan, bump, spill, zOut } = c;
  const W = rf.x1 - rf.x0, zb = -Math.min(1.45, rf.depth * 0.46), top = Math.min(2.34, sp.h - 0.3), led = 1.06, f = rf.floor;
  const wh = sw(SW.white), doorW2 = 0.86, gx1 = rf.x1 - doorW2;
  // the base wall, the ledge, the frame and the glass; a door at the right end
  box(g, T((rf.x0 + gx1) / 2, f, zb - 0.05), gx1 - rf.x0, led, 0.1, wh, { noBottom: true });
  box(g, T((rf.x0 + gx1) / 2, f + led, zb + 0.07), gx1 - rf.x0, 0.035, 0.36, SG.steel);
  const nm = Math.max(1, Math.round((gx1 - rf.x0) / 1.0)), pw = (gx1 - rf.x0) / nm;
  for (let i = 0; i <= nm; i++) box(ms.F, T(rf.x0 + i * pw + (i === 0 ? 0.02 : i === nm ? -0.02 : 0), f + led, zb - 0.04), 0.04, top - led, 0.05, ALU, { noBottom: true });
  box(ms.F, T((rf.x0 + gx1) / 2, f + top, zb - 0.04), gx1 - rf.x0, 0.05, 0.05, ALU);
  ms.X.quad(V(rf.x0, f + led + 0.035, zb - 0.04), V(gx1, f + led + 0.035, zb - 0.04), V(gx1, f + top, zb - 0.04), V(rf.x0, f + top, zb - 0.04), [0, 0, 8, 8]);
  box(ms.F, T(rf.x1 - doorW2 / 2, f, zb - 0.04), doorW2 - 0.06, top, 0.045, SFR.door, { front: SFR.door, noBottom: true });
  // over the screen: the fascia with the rate boards
  box(g, T((rf.x0 + rf.x1) / 2, f + top + 0.05, zb - 0.04), W, rf.ceil - f - top - 0.05, 0.06, wh, { noBottom: true });
  const nb = Math.max(1, Math.min(3, Math.floor((gx1 - rf.x0) / 1.25)));
  for (let i = 0; i < nb; i++) {
    const x = rf.x0 + ((i + 0.5) * (gx1 - rf.x0)) / nb, y = Math.min(rf.ceil - 0.08, f + top + 0.1 + 0.6);
    wallCard(g, T(x, y - 0.3, zb - 0.01), 0.86, Math.min(0.6, rf.ceil - f - top - 0.2), SG.rates, 0.03);
    bump('rate board');
  }
  // each window: a tray let into the ledge, a speaking grille, stickers on the glass
  for (let i = 0; i < nm; i++) {
    const x = rf.x0 + (i + 0.5) * pw;
    box(g, T(x, f + led + 0.02, zb + 0.02), 0.32, 0.018, 0.22, sw(SW.black));
    if (q < 2) turned(g, RT(x, f + 1.5, zb - 0.036, Math.PI / 2, 0, 0), [[0.0005, 0], [0.06, 0, 's'], [0.06, 0.006, 's'], [0.0005, 0.008]], sw(SW.chrome), 12, 1);
    if (q === 0) for (let k = 0; k < 3; k++) wallCard(g, T(x + pw * 0.3, f + 1.25 + k * 0.1, zb - 0.034), 0.1, 0.083, SG.sticker((i * 3 + k) % 6), 0.001);
    c.slot('queue', x, zb + 0.55, Math.PI);
    c.slot('staff', x, zb - 0.75, 0);
  }
  // behind the glass: the desk with the note counters and bundles, stools, the safe, files on shelves
  const dw = gx1 - rf.x0 - 0.3, dx = (rf.x0 + gx1) / 2;
  box(g, T(dx, f, zb - 0.4), dw, 1.0, 0.56, SG.wood, { top: SG.wood, noBottom: true });
  if (q < 2) {
    for (let i = 0; i < nm; i++) {
      const x = rf.x0 + (i + 0.5) * pw;
      rbox(g, 0.26, 0.22, 0.24, 0.02, wh, T(x + 0.3, f + 1.0 + 0.11, zb - 0.45), { seg: 1 });
      box(g, T(x + 0.3, f + 1.0 + 0.22, zb - 0.45), 0.2, 0.012, 0.16, sw(SW.black));
      if (q === 0) for (let k = 0; k < 10; k++) { const col = [SW.red, SW.blue, SW.green, SW.orange, SW.yellow][k % 5]; for (let j = 0; j < 1 + Math.floor(rnd() * 4); j++) box(g, RT(x - 0.36 + (k % 5) * 0.085, f + 1.0 + j * 0.012, zb - 0.26 - Math.floor(k / 5) * 0.17, 0, (rnd() - 0.5) * 0.15, 0), 0.07, 0.012, 0.15, sw(col)); bump('bundle'); }
      stool(g, T(x, f, zb - 1.05), SW.black, q);
    }
    if (rf.depth + zb > 1.5) {
      const sx = rf.x1 - 0.4, sz = -rf.depth + 0.32;
      box(g, T(sx, f, sz), 0.56, 0.8, 0.52, sw(SW.steel), { noBottom: true });
      turned(g, RT(sx, f + 0.45, sz + 0.262, Math.PI / 2, 0, 0), [[0.0005, 0], [0.045, 0, 's'], [0.045, 0.02, 's'], [0.0005, 0.024]], sw(SW.chrome), 12, 1);
      line(g, [V(sx + 0.14, f + 0.36, sz + 0.265), V(sx + 0.14, f + 0.36, sz + 0.3), V(sx + 0.14, f + 0.5, sz + 0.3)], 0.008, SG.sw(SW.chrome), 5);
    }
  }
  plan.take((rf.x0 + rf.x1) / 2, (zb - rf.depth + 0.36) / 2 - 0.03, W, rf.depth + zb - 0.36 - 0.06, 'booth', 0);
  bays(c, 'B', rf.x0 + 0.3, rf.x1 - 1.4, 0.34, 2.0, 'files', (s) => { if (q === 0) bump('shelf item', fillShelf(g, s, 'boxes', rnd, q)); else shelfPanel(g, s, 5, rnd); }, 5);
  if (q < 2) { wallCard(g, rf.left.clone().multiply(T(-zb + 0.5, 2.3, 0)), 0.3, 0.3, SG.clock, 0.03); wallCard(g, rf.left.clone().multiply(T(0.6, 2.2, 0)), 0.42, 0.7, SG.poster(0)); wallCard(g, rf.right.clone().multiply(T(-0.75, 2.2, 0)), 0.42, 0.7, SG.poster(2)); }
  if (c.closed) return;
  // the customers' side: a queue rail, the rates board standing out on the five-foot way
  const bl = Math.min(1.6, W * 0.35);
  if (q < 2 && -zb > 1.1 && plan.take(rf.x0 + 0.9 + bl / 2, zb + 0.95, bl + 0.3, 0.3, 'queue rail', 0)) {
    for (const x of [rf.x0 + 0.9, rf.x0 + 0.9 + bl]) turned(g, T(x, f, zb + 0.95), [[0.0005, 0], [0.15, 0, 's'], [0.15, 0.015], [0.03, 0.035], [0.022, 0.05, 's'], [0.022, 0.93, 's'], [0.035, 0.95], [0.0005, 0.97]], sw(SW.chrome), 12, 1);
    box(g, T(rf.x0 + 0.9 + bl / 2, f + 0.86, zb + 0.95), bl, 0.05, 0.004, sw(SW.red));
  }
  if (spill > 0.3 && plan.take(sp.w / 2 - 0.42, zOut + 0.3, 0.6, 0.5, 'board')) aframe(g, RT(sp.w / 2 - 0.42, 0, zOut + 0.3, 0, -0.25, 0), q, SG.rates);
  c.slot('browse', -sp.w / 2 + 0.6, 0.7, 0);
}

// ---- restaurant -------------------------------------------------------------------------------------

function chair(g: Mesher, M: THREE.Matrix4, q: Q) {
  const w = SG.wood;
  box(g, M.clone().multiply(T(0, 0.43, 0)), 0.4, 0.03, 0.4, w);
  box(g, M.clone().multiply(RT(0, 0.62, -0.19, -0.1, 0, 0)), 0.36, 0.26, 0.02, w);
  if (q === 2) return;
  for (const sx of [-1, 1]) {
    box(g, M.clone().multiply(T(sx * 0.18, 0, 0.18)), 0.03, 0.43, 0.03, w, { noBottom: true });
    box(g, M.clone().multiply(RT(sx * 0.18, 0, -0.18, -0.06, 0, 0)), 0.03, 0.9, 0.03, w, { noBottom: true });
  }
}
/** A moulded plastic stacking chair (the kind set out in the street in the 2016 and 2025 photographs). */
function plasticChair(g: Mesher, M: THREE.Matrix4, col: number, q: Q) {
  const r = sw(col);
  rbox(g, 0.42, 0.025, 0.4, 0.01, r, M.clone().multiply(T(0, 0.44, 0)), { seg: 1 });
  rbox(g, 0.4, 0.34, 0.02, 0.01, r, M.clone().multiply(RT(0, 0.68, -0.21, -0.16, 0, 0)), { seg: 1 });
  if (q === 2) return;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) line(g, [V(sx * 0.17, 0.43, sz * 0.16), V(sx * 0.21, 0, sz * 0.2)], 0.014, SG.sw(col), q === 0 ? 5 : 3, M);
  for (const sx of [-1, 1]) line(g, [V(sx * 0.19, 0.44, -0.19), V(sx * 0.19, 0.6, -0.22)], 0.012, SG.sw(col), 4, M);
}
export function restaurant(c: Ctx) {
  const { ms, K, g, sp, q, rf, rnd, plan, bump, spill, zOut } = c, f = rf.floor, W = rf.x1 - rf.x0;
  // the cashier's counter at the back, the lit menu boards over it, the chiller in the corner
  const fx = rf.x0 + 0.06 + FRIDGE.w / 2;
  if (plan.take(fx, -rf.depth + FRIDGE.d / 2 + 0.03, FRIDGE.w, FRIDGE.d, 'chiller', 0)) {
    const slots = fridge(ms, T(fx, f, -rf.depth + FRIDGE.d / 2 + 0.03), q, SG.header(1));
    slots.forEach((s) => { if (q === 0) bump('chiller item', fillShelf(g, s, 'drinks', rnd, 1)); else shelfPanel(g, s, 3, rnd); });
  }
  const cw = Math.min(1.5, W - 2.9), cx = fx + FRIDGE.w / 2 + 0.15 + cw / 2;
  if (cw > 0.8 && plan.take(cx, -rf.depth + 0.62, cw, 0.5, 'counter', 0)) {
    const M = T(cx, f, -rf.depth + 0.62);
    box(K, M, cw, 0.95, 0.5, [606, 124, 212, 204], { top: KFIT_RECTS.table, noBottom: true });
    if (q < 2) rbox(K, 0.3, 0.085, 0.22, 0.008, KFIT_RECTS.till, M.clone().multiply(RT(-cw / 2 + 0.25, 0.95 + 0.0425, 0, 0, 0.18, 0)), { seg: q === 0 ? 2 : 1 });
    if (q === 0) { bump('counter item', fillShelf(g, { M: M.clone().multiply(T(-cw / 2 + 0.5, 0.95, -0.2)), w: cw - 0.55, d: 0.2, clear: 0.3 }, 'jars', rnd, q)); for (let k = 0; k < 8; k++) flat(g, M, cw / 2 - 0.3, 0.02, cw / 2 - 0.06, 0.2, 0.951 + k * 0.002, SG.menu(k % 4)); }
    plan.take(cx, -rf.depth + 0.2, cw, 0.3, 'behind the counter', 0);
    c.slot('staff', cx, -rf.depth + 0.2, 0);
    const n = Math.max(1, Math.floor(cw / 0.6));
    if (q < 2) for (let i = 0; i < n; i++) { const B = rf.back.clone().multiply(T(cx + (i - (n - 1) / 2) * 0.6, 2.72, 0)); wallCard(g, B, 0.56, 0.7, SG.menu(i), 0.05); face(ms.L, B, -0.3, -0.37, 0.3, 0.37, 0.03, [0, 0, 8, 8]); }
  }
  // tables for four down each side, the aisle up the middle
  const tables: [number, number, boolean][] = [];
  const zs: number[] = [];
  for (let z = -0.85; z > -rf.depth + 0.95; z -= 1.3) zs.push(z);
  const xs = W > 5.3 ? [rf.x0 + 1.0, 0, rf.x1 - 1.0] : [rf.x0 + 1.0, rf.x1 - 1.0];
  plan.taken = plan.taken.filter((t) => t[4] !== 'way in');
  for (const z of zs) for (const x of xs) { if (x === 0 && z > -1.5) continue; if (plan.take(x, z, 1.6, 1.15, 'table', 0.02)) tables.push([x, z, false]); }
  // a serving station against the right wall where a table did not fit: a cupboard with stacked bowls, flasks and the tea urn
  if (q < 2) for (const z of [-rf.depth + 0.62, -2.0, -0.5]) if (plan.take(rf.x1 - 0.27, z, 0.5, 0.9, 'station', 0)) {
    const M = RT(rf.x1 - 0.27, f, z, 0, -Math.PI / 2, 0);
    box(K, M, 0.9, 0.9, 0.48, [606, 124, 212, 204], { top: KFIT_RECTS.table, noBottom: true });
    if (q === 0) {
      for (let i = 0; i < 4; i++) for (let k = 0; k < 3 + Math.floor(rnd() * 6); k++) turned(g, M.clone().multiply(T(-0.34 + i * 0.13, 0.9 + k * 0.022, -0.1)), [[0.0005, 0], [0.03, 0, 's'], [0.055, 0.035, 's'], [0.052, 0.036, 's'], [0.028, 0.006], [0.0005, 0.006]], sw(SW.white), 10, 1);
      turned(g, M.clone().multiply(T(0.28, 0.9, 0)), [[0.0005, 0], [0.11, 0, 's'], [0.11, 0.3, 's'], [0.09, 0.33], [0.03, 0.35, 's'], [0.0005, 0.36]], sw(SW.chrome), 14, 1);
      for (let i = 0; i < 3; i++) turned(g, M.clone().multiply(T(-0.3 + i * 0.16, 0.9, 0.12)), [[0.0005, 0], [0.045, 0, 's'], [0.05, 0.2, 's'], [0.03, 0.25], [0.025, 0.29, 's'], [0.0005, 0.29]], sw([SW.red, SW.blue, SW.green][i]), 10, 1);
      bump('station item', 20);
    }
    break;
  }
  if (spill > 0.97 && !c.closed) for (const x of [-sp.w / 2 + 0.95, sp.w / 2 - 0.95]) if (plan.take(x, zOut + 0.5, 1.8, 0.92, 'table out', 0)) tables.push([x, zOut + 0.5, true]);
  tables.forEach(([x, z, out], i) => {
    const y = out ? 0 : f, M = T(x, y, z), tw = 0.7, tl = out ? 0.7 : 1.1;
    // in the street: a round table and plastic chairs; inside: tables for four with timber chairs
    if (out) table(g, M, q);
    else box(g, M.clone().multiply(T(0, 0.72, 0)), tw, 0.035, tl, SG.marble, { top: SG.marble });
    if (out) { /* the round table stands on its own pedestal */ }
    else if (q < 2) for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, M.clone().multiply(T(sx * (tw / 2 - 0.05), 0, sz * (tl / 2 - 0.05))), 0.035, 0.72, 0.035, sw(SW.black), { noBottom: true });
    else box(g, M, 0.08, 0.72, 0.08, sw(SW.black), { noBottom: true });
    bump('table');
    for (const sx of [-1, 1]) for (const sz of out ? [0] : [-1, 1]) {
      const px = x + sx * (tw / 2 + 0.24 + rnd() * 0.06), pz = z + sz * 0.28 + (rnd() - 0.5) * 0.06;
      if (out) plasticChair(g, RT(px, y, pz, 0, -sx * Math.PI / 2 + (rnd() - 0.5) * 0.4, 0), i % 2 ? SW.red : SW.yellow, q);
      else chair(g, RT(px, y, pz, 0, -sx * Math.PI / 2 + (rnd() - 0.5) * 0.25, 0), q);
      bump('chair');
      c.slot('seat', px, pz, -sx * Math.PI / 2);
    }
    if (q === 0) {
      caddy(g, M.clone().multiply(T(0, 0.755, out ? 0 : tl / 2 - 0.2)), sp.seed + i);
      if (rnd() < 0.7) for (const sx of [-1, 1]) for (const sz of out ? [0] : [-1, 1]) {
        if (rnd() < 0.25) continue;
        const P = M.clone().multiply(T(sx * 0.18, 0.755, sz * 0.26 - (out ? 0 : 0.1)));
        turned(g, P, [[0.0005, 0.004], [0.05, 0, 's'], [0.095, 0.014, 's'], [0.09, 0.016, 's'], [0.05, 0.006], [0.0005, 0.008]], sw(SW.white), 12, 1);
        turned(g, P.clone().multiply(T(sx * 0.02, 0, 0.14)), [[0.0005, 0], [0.025, 0, 's'], [0.038, 0.035], [0.04, 0.05, 's'], [0.036, 0.05, 's'], [0.024, 0.006], [0.0005, 0.006]], sw(SW.white), 10, 1);
        bump('place setting');
      }
      if (rnd() < 0.6) turned(g, M.clone().multiply(T(0.02, 0.755, -0.05)), [[0.0005, 0], [0.05, 0, 's'], [0.068, 0.04], [0.05, 0.085], [0.022, 0.095, 's'], [0.022, 0.11], [0.0005, 0.112]], sw(SW.white), 12, 2);
    }
  });
  if (q < 2) {
    for (let i = 0; i < 3; i++) wallCard(g, rf.right.clone().multiply(T(-0.9 - i * 0.75, 2.25 + (i % 2) * 0.08, 0)), 0.42, 0.7, SG.poster(i));
    for (let i = 0; i < 2; i++) wallCard(g, rf.left.clone().multiply(T(0.8 + i * 0.95, 2.3, 0)), 0.56, 0.7, SG.menu(2 + i), 0.02);
    wallCard(g, rf.left.clone().multiply(T(rf.depth - 0.5, 2.6, 0)), 0.3, 0.3, SG.clock, 0.03);
    if (plan.take(rf.x1 - 0.25, -rf.depth + 0.3, 0.36, 0.36, 'bin', 0)) bin(g, T(rf.x1 - 0.25, f, -rf.depth + 0.3), q);
    if (!c.closed && spill > 0.3) for (const sx of [-1, 1]) if (plan.take(sx * (sp.w / 2 - 0.4), zOut + (spill > 0.9 ? 1.05 : 0.3), 0.6, 0.5, 'board')) { aframe(g, RT(sx * (sp.w / 2 - 0.4), 0, zOut + (spill > 0.9 ? 1.05 : 0.3), 0, -sx * 0.25, 0), q); if (spill <= 0.9) break; }
  }
  if (!c.closed) c.slot('browse', 0.3, 0.9, Math.PI);
}

// ---- wear every shop shares ---------------------------------------------------------------------------

/**
 * What use leaves in a shop: notices taped up at the way in and on the back door, an extension lead run
 * along the skirting to a four-way block, a box of stock opened on the floor, cardboard flattened and
 * tucked beside the shelving, the day's price cards. Hero level only, except the notices.
 */
export function dress(c: Ctx) {
  const { g, sp, q, rf, rnd, plan } = c;
  if (q === 2) return;
  const tape = (M: THREE.Matrix4, w: number, h: number) => { for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) if (rnd() > 0.15) wallCard(g, M.clone().multiply(RT(sx * (w / 2 - 0.004), sy * (h / 2 - 0.004), 0.0015, 0, 0, sx * sy * 0.6 + (rnd() - 0.5) * 0.4)), 0.034, 0.014, sw(SW.card), 0.0006); };
  const notice = (M: THREE.Matrix4, i: number, w = 0.2) => { const h = w * 0.93, R = M.clone().multiply(RT(0, 0, 0, 0, 0, (rnd() - 0.5) * 0.12)); wallCard(g, R, w, h, SG.notice(i), 0.001); if (q === 0) tape(R, w, h); c.bump('notice'); };
  // notices: by the way in on the right wall, on the back door, on the left wall
  notice(rf.right.clone().multiply(T(-0.24, 1.42 + rnd() * 0.1, 0.002)), 0, 0.21);
  notice(rf.right.clone().multiply(T(-0.27, 1.14, 0.002)), 2, 0.17);
  if (sp.type !== 'changer') notice(rf.back.clone().multiply(T(rf.x1 - 0.75 - (sp.seed % 1) * 0.3, 1.55, 0.04)), 1, 0.24);
  notice(rf.left.clone().multiply(T(0.22, 1.5 + rnd() * 0.2, 0.002)), 3, 0.19);
  if (q > 0) return;
  // the extension lead: from the socket by the switch, down and along the skirting, to a block on the floor
  {
    const x = rf.x1 - 0.012, y = rf.floor + 0.012, z0 = -0.25, z1 = -Math.min(rf.depth - 0.5, 1.2 + rnd() * 0.8);
    const pts = [V(x, 1.33, z0), V(x, 0.3, z0 - 0.02), V(x - 0.01, y + 0.03, z0 - 0.06)];
    for (let k = 0; k <= 6; k++) pts.push(V(x - 0.02 - 0.015 * Math.sin(k * 1.7 + sp.seed), y, z0 - 0.1 + (z1 - z0 + 0.1) * (k / 6)));
    line(g, pts, 0.0035, SG.sw(SW.white), 4);
    const B = RT(x - 0.06, y - 0.012, z1 - 0.14, 0, 0.2, 0);
    rbox(g, 0.055, 0.03, 0.26, 0.006, sw(SW.white), B.clone().multiply(T(0, 0.015, 0)), { seg: 1 });
    for (let k = 0; k < 3; k++) if (rnd() > 0.3) { rbox(g, 0.038, 0.03, 0.038, 0.006, sw(k % 2 ? SW.black : SW.white), B.clone().multiply(T(0, 0.045, -0.085 + k * 0.06)), { seg: 1 }); line(g, [V(0, 0.05, -0.085 + k * 0.06), V(-0.05, 0.02, -0.085 + k * 0.06 - 0.03), V(-0.12 - rnd() * 0.2, 0.004, -0.1 + k * 0.06 - rnd() * 0.2)], 0.003, SG.sw(k % 2 ? SW.black : SW.white), 4, B); }
  }
  if (c.closed) return;
  // a box of stock opened on the floor, and flattened cardboard stood against the wall beside it
  if (sp.type !== 'restaurant' && sp.type !== 'eating' && sp.type !== 'changer') {
    const spots: [number, number][] = [[rf.x0 + 0.72 + rnd() * 0.2, -rf.depth + 0.85], [rf.x1 - 1.6, -1.2 - rnd() * 0.5], [rf.x0 + 0.9, -1.4]];
    for (const [x, z] of spots) {
      const w = 0.42, d = 0.32;
      if (!plan.take(x, z, w + 0.2, d + 0.2, 'open carton', 0)) continue;
      openCarton(c, RT(x, rf.floor, z, 0, (rnd() - 0.5) * 0.8, 0), w, 0.26, d, Math.floor(rnd() * 4));
      c.bump('open carton');
      break;
    }
    for (let k = 0; k < 3; k++) { const P = rf.left.clone().multiply(RT(0.3 + k * 0.012, rf.floor, 0.02 + k * 0.012, -0.08 - k * 0.03, 0, 0)); box(g, P, 0.5 + rnd() * 0.2, 0.7 + rnd() * 0.25, 0.008, mid(SG.card, 0.6), { front: sub(SG.carton(k), 0, 0, 1, 0.72), noBottom: true }); }
  }
}
