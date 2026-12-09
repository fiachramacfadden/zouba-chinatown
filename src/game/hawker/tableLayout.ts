// Where things go on a hawker table. Pure geometry, no rendering: the close-up dressing, the
// hall's far stand-in and the workshop all draw from the same list, so a bowl seen across the hall
// is the bowl found on the table when the player walks up.
//
// Rules (measured from the Maxwell photographs listed in docs/objects/REFS.md):
//   - a tray lies LANDSCAPE in front of its diner: long edge parallel to the table edge nearest
//     that seat, turned to face the seat on a round table;
//   - every footprint is wholly on the table, RIM_MARGIN in from the edge;
//   - nothing standing on the table overlaps anything else standing on the table;
//   - bowls, plates, saucers and drinks on a tray sit inside the tray's rim and do not overlap;
//   - a drink stands on the tray's far corner, or on the table just beyond the tray;
//   - chopsticks and spoon rest on their own bowl or on the tray.
// layoutTable() only ever returns lists that pass checkLayout(); scripts/test-table-layout.ts runs
// both over every table shape and seat count the game uses.
import type { DishKind } from '../hawkerArt';

// ------------------------------------------------------------------ sizes (metres)
/** Maxwell's round table: about 1.0 m across (3.0 to 3.4 stool-seat widths in the photographs). */
export const MX_TABLE_R = 0.5;
/** Stool centre from the table centre: the seat's inner edge stands just outside the rim. */
export const MX_STOOL_RING = 0.72;
export const MX_STOOL_SEAT_R = 0.155;
/** Table top colours (green, orange) and stool seat colours (yellow, blue, red) seen at Maxwell. */
// orange: a yellower orange than before (2024-05-14 (02): the rims read about (190, 100, 25) in place; the
// earlier #cc5a18 rendered brick red)
export const MX_TABLE_COLOURS = ['#22704a', '#d8801c'];
export const MX_STOOL_COLOURS = ['#e9b923', '#1f6fb5', '#c8261e'];
/** Which stool colour a table has: red with the green tables, yellow or blue (end bays) with the orange. */
export function mxStoolColour(tableColour: number, tz: number): number {
  if (tableColour === 0) return 2;
  return Math.abs(tz) > 22 ? 1 : 0;
}
export const MX_STOOL_TOP = 0.49;
export const RIM_MARGIN = 0.02;
/** least clear gap between two things standing on the table */
export const GAP = 0.004;
/** how far in from the rim a seated diner can comfortably reach */
export const REACH = 0.47;

/** Tray sizes, largest first: width (long edge), depth, corner radius. Real trays run 35-45 x 27-33 cm. */
export const TRAY_SIZES: [number, number, number][] = [
  [0.4, 0.3, 0.035],
  [0.38, 0.28, 0.033],
  [0.35, 0.27, 0.03],
];
export const TRAY_RIM = 0.015;
/** tray floor above the table */
export const TRAY_FLOOR = 0.0045;
export const BOWL_R = 0.085;
export const PLATE_R = 0.113;
export const SAUCER_R = 0.036;
export const GLASS_R = 0.037;
export const CAN_R = 0.033;
export const PPCUP_R = 0.046;
export const KOPI_SAUCER_R = 0.068;
export const TISSUE: [number, number] = [0.053, 0.036]; // half extents
export const BUZZER: [number, number] = [0.05, 0.034];
export const CHOPSTICKS: [number, number] = [0.12, 0.009];
export const SPOON: [number, number] = [0.07, 0.022];

// ------------------------------------------------------------------ what is served
export type Vessel = 'bowl' | 'plate';
export type FoodClass = 'soup' | 'dry' | 'rice';
export interface Meal {
  k: DishKind;
  v: Vessel;
  c: FoodClass;
  w: number;
  halal?: boolean;
  chop?: boolean;
}
/** Dish names the game already has (hawkerArt DishKind); each has real geometry in tableFood.ts. */
export const MEALS: Meal[] = [
  { k: 'fishball_mee', v: 'bowl', c: 'soup', w: 5, chop: true },
  { k: 'prawn_mee', v: 'bowl', c: 'soup', w: 4, chop: true },
  { k: 'laksa', v: 'bowl', c: 'soup', w: 5, chop: true },
  { k: 'fish_soup', v: 'bowl', c: 'soup', w: 4 },
  { k: 'ban_mian', v: 'bowl', c: 'soup', w: 3, chop: true },
  { k: 'yong_tau_foo', v: 'bowl', c: 'soup', w: 3, chop: true },
  { k: 'porridge', v: 'bowl', c: 'soup', w: 3 },
  { k: 'mee_rebus', v: 'bowl', c: 'soup', w: 3, halal: true },
  { k: 'mee_soto', v: 'bowl', c: 'soup', w: 3, halal: true },
  { k: 'bak_chor_mee', v: 'bowl', c: 'dry', w: 3, chop: true },
  { k: 'wanton_mee', v: 'plate', c: 'dry', w: 4, chop: true },
  { k: 'char_kway_teow', v: 'plate', c: 'dry', w: 5, chop: true },
  { k: 'hokkien_mee', v: 'plate', c: 'dry', w: 3, chop: true },
  { k: 'mee_goreng', v: 'plate', c: 'dry', w: 2, halal: true },
  { k: 'chicken_rice', v: 'plate', c: 'rice', w: 9 },
  { k: 'roast_meat_rice', v: 'plate', c: 'rice', w: 3 },
  { k: 'economic_rice', v: 'plate', c: 'rice', w: 5 },
  { k: 'nasi_lemak', v: 'plate', c: 'rice', w: 6, halal: true },
  { k: 'fried_rice', v: 'plate', c: 'rice', w: 2 },
  { k: 'biryani', v: 'plate', c: 'rice', w: 3, halal: true },
  { k: 'braised_duck', v: 'plate', c: 'rice', w: 2 },
];
export type DrinkKind = 'glass' | 'can' | 'kopi' | 'ppcup';
/** Drink flavours by the game's names; `d` is the vessel it comes in. */
export const DRINKS: { k: DishKind; d: DrinkKind; w: number }[] = [
  { k: 'kopi', d: 'kopi', w: 22 },
  { k: 'teh_tarik', d: 'kopi', w: 8 },
  { k: 'teh_tarik', d: 'glass', w: 8 },
  { k: 'sugarcane', d: 'glass', w: 12 },
  { k: 'bandung', d: 'glass', w: 7 },
  { k: 'lime_juice', d: 'glass', w: 9 },
  { k: 'barley', d: 'glass', w: 6 },
  { k: 'cans', d: 'can', w: 12 },
  { k: 'kopi', d: 'ppcup', w: 6 },
];

// ------------------------------------------------------------------ shapes
export type TableShape = { kind: 'round'; r: number } | { kind: 'rect'; w: number; d: number };
export type SeatState = 'diner' | 'chope' | 'left' | 'empty';
export interface SeatSpec {
  /** seat centre, table-local (the table centre is the origin) */
  x: number;
  z: number;
  state: SeatState;
  /** fix some of this seat's choices instead of rolling for them (the workshop's show table) */
  want?: { meal?: DishKind; drink?: DrinkKind | null; flavour?: DishKind; tray?: boolean; drinkOnTray?: boolean; tissue?: boolean; buzzer?: boolean; chilli?: boolean; fill?: number };
}
export interface TableSpec {
  shape: TableShape;
  seats: SeatSpec[];
  seed: number;
  /** staff are part-way through clearing this table: a tray of stacked crockery and a cloth */
  clearing?: boolean;
}

export type Footprint =
  | { kind: 'circle'; x: number; z: number; r: number }
  /** rectangle with rounded corners: hw along its own x, hd along its own z, turned by yaw about y */
  | { kind: 'rect'; x: number; z: number; hw: number; hd: number; yaw: number; cr: number };

export type ItemKind =
  | 'tray' | 'bowl' | 'plate' | 'saucer' | 'glass' | 'can' | 'kopi' | 'ppcup'
  | 'chopsticks' | 'spoon' | 'forkspoon' | 'tissue' | 'usedTissue' | 'buzzer' | 'stack' | 'cloth';
export interface Placed {
  kind: ItemKind;
  /** seat it belongs to, -1 for something shared */
  seat: number;
  x: number;
  z: number;
  /** rotation about y: the item's +z points at its diner, +x to the diner's right */
  yaw: number;
  /** height of its base above the table top (stool: above the stool seat) */
  y: number;
  on: 'table' | 'tray' | 'stool';
  /** index of the tray it stands on, -1 if none */
  parent: number;
  /** index of the bowl or plate it rests on (cutlery), -1 if none */
  rests: number;
  fp: Footprint;
  /** free variant number (colour, pattern, tray size) */
  v: number;
  dish?: DishKind;
  food?: FoodClass;
  /** how much is left, 1 full .. 0 finished */
  fill: number;
}

// ------------------------------------------------------------------ random
export function lcg(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function pick<T extends { w: number }>(arr: T[], h: number): T {
  let tot = 0;
  for (const a of arr) tot += a.w;
  let x = h * tot;
  for (const a of arr) if ((x -= a.w) <= 0) return a;
  return arr[arr.length - 1];
}

// ------------------------------------------------------------------ geometry tests
/** Circles that cover a footprint's outline exactly (a rounded rectangle is the hull of four). */
function hullCircles(f: Footprint): [number, number, number][] {
  if (f.kind === 'circle') return [[f.x, f.z, f.r]];
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  const a = f.hw - f.cr, b = f.hd - f.cr;
  const out: [number, number, number][] = [];
  for (const [lx, lz] of [[a, b], [-a, b], [a, -b], [-a, -b]]) out.push([f.x + lx * c + lz * s, f.z - lx * s + lz * c, f.cr]);
  return out;
}
/** Is the whole footprint on the table, `margin` in from its edge? */
export function onTable(shape: TableShape, f: Footprint, margin: number): boolean {
  for (const [x, z, r] of hullCircles(f)) {
    if (shape.kind === 'round') {
      if (Math.hypot(x, z) + r > shape.r - margin + 1e-9) return false;
    } else if (Math.abs(x) + r > shape.w / 2 - margin + 1e-9 || Math.abs(z) + r > shape.d / 2 - margin + 1e-9) return false;
  }
  return true;
}
function corners(f: Extract<Footprint, { kind: 'rect' }>, grow = 0): [number, number][] {
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  const hw = f.hw + grow, hd = f.hd + grow;
  return [[hw, hd], [-hw, hd], [-hw, -hd], [hw, -hd]].map(([lx, lz]) => [f.x + lx * c + lz * s, f.z - lx * s + lz * c]);
}
function toLocal(f: Extract<Footprint, { kind: 'rect' }>, x: number, z: number): [number, number] {
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  const dx = x - f.x, dz = z - f.z;
  return [dx * c - dz * s, dx * s + dz * c];
}
/** Distance from a point to a rounded rectangle's outline (negative inside). */
function distToRect(f: Extract<Footprint, { kind: 'rect' }>, x: number, z: number): number {
  const [lx, lz] = toLocal(f, x, z);
  const qx = Math.abs(lx) - (f.hw - f.cr), qz = Math.abs(lz) - (f.hd - f.cr);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - f.cr;
}
/**
 * Do two footprints come closer than `gap`? Rectangles are tested as plain rectangles (corner
 * rounding ignored), so the answer errs toward "too close".
 */
export function tooClose(a: Footprint, b: Footprint, gap: number): boolean {
  if (a.kind === 'circle' && b.kind === 'circle') return Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r + gap;
  if (a.kind === 'circle' && b.kind === 'rect') return distToRect(b, a.x, a.z) < a.r + gap;
  if (a.kind === 'rect' && b.kind === 'circle') return distToRect(a, b.x, b.z) < b.r + gap;
  const A = a as Extract<Footprint, { kind: 'rect' }>, B = b as Extract<Footprint, { kind: 'rect' }>;
  const ca = corners(A, gap / 2), cb = corners(B, gap / 2);
  for (const P of [ca, cb])
    for (let i = 0; i < 2; i++) {
      const ax = P[i + 1][0] - P[i][0], az = P[i + 1][1] - P[i][1];
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, z] of ca) {
        const d = x * ax + z * az;
        a0 = Math.min(a0, d);
        a1 = Math.max(a1, d);
      }
      for (const [x, z] of cb) {
        const d = x * ax + z * az;
        b0 = Math.min(b0, d);
        b1 = Math.max(b1, d);
      }
      if (a1 < b0 || b1 < a0) return false;
    }
  return true;
}
/** Is `f` wholly inside rounded rectangle `p` shrunk by `inset`? */
export function insideRect(p: Extract<Footprint, { kind: 'rect' }>, inset: number, f: Footprint): boolean {
  const inner = { ...p, hw: p.hw - inset, hd: p.hd - inset, cr: Math.max(0.002, p.cr - inset) };
  for (const [x, z, r] of hullCircles(f)) if (distToRect(inner, x, z) > -r + 1e-9) return false;
  return true;
}
/** Is `f` wholly inside circle (cx, cz, R)? */
function insideCircle(cx: number, cz: number, R: number, f: Footprint): boolean {
  for (const [x, z, r] of hullCircles(f)) if (Math.hypot(x - cx, z - cz) + r > R + 1e-9) return false;
  return true;
}

// ------------------------------------------------------------------ seat frames
export interface SeatFrame {
  /** point on the table edge nearest the seat */
  ex: number;
  ez: number;
  /** unit vector from the edge into the table */
  ux: number;
  uz: number;
  /** the diner's right */
  vx: number;
  vz: number;
  /** yaw that turns an item to face this seat */
  yaw: number;
}
export function seatFrame(shape: TableShape, s: { x: number; z: number }): SeatFrame {
  let ex: number, ez: number, ux: number, uz: number;
  if (shape.kind === 'round') {
    const l = Math.hypot(s.x, s.z) || 1;
    ux = -s.x / l;
    uz = -s.z / l;
    ex = -ux * shape.r;
    ez = -uz * shape.r;
  } else {
    const hw = shape.w / 2, hd = shape.d / 2;
    // the edge the seat is outside of (or nearest to)
    const ox = Math.abs(s.x) - hw, oz = Math.abs(s.z) - hd;
    if (oz >= ox) {
      ux = 0;
      uz = s.z > 0 ? -1 : 1;
      ex = Math.max(-hw, Math.min(hw, s.x));
      ez = s.z > 0 ? hd : -hd;
    } else {
      ux = s.x > 0 ? -1 : 1;
      uz = 0;
      ex = s.x > 0 ? hw : -hw;
      ez = Math.max(-hd, Math.min(hd, s.z));
    }
  }
  return { ex, ez, ux, uz, vx: -uz, vz: ux, yaw: Math.atan2(-ux, -uz) };
}
const at = (f: SeatFrame, du: number, dv: number): [number, number] => [f.ex + f.ux * du + f.vx * dv, f.ez + f.uz * du + f.vz * dv];

// ------------------------------------------------------------------ the solver
const circle = (x: number, z: number, r: number): Footprint => ({ kind: 'circle', x, z, r });
const rect = (x: number, z: number, hw: number, hd: number, yaw: number, cr = 0.004): Footprint => ({ kind: 'rect', x, z, hw, hd, yaw, cr: Math.min(cr, hw, hd) });

class Board {
  items: Placed[] = [];
  constructor(readonly shape: TableShape) {}
  /** May a thing with this footprint stand on the bare table? */
  free(f: Footprint, ignore = -1): boolean {
    if (!onTable(this.shape, f, RIM_MARGIN)) return false;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (i === ignore || (it.on !== 'table' && it.rests < 0)) continue;
      if (tooClose(f, it.fp, GAP)) return false;
    }
    return true;
  }
  /** May it stand on tray `t`, clear of everything else on that tray (except the item it rests on)? */
  freeOnTray(t: number, f: Footprint, rests = -1): boolean {
    const tray = this.items[t];
    if (!insideRect(tray.fp as Extract<Footprint, { kind: 'rect' }>, TRAY_RIM, f)) return false;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.parent !== t || i === rests) continue;
      if (tooClose(f, it.fp, 0.002)) return false;
    }
    return true;
  }
  /** May a piece of cutlery lie on dish `dish` (which stands on tray `t`, or on the table if t < 0)? */
  restOk(f: Footprint, dish: number, t: number): boolean {
    if (!onTable(this.shape, f, RIM_MARGIN)) return false;
    if (!tooClose(f, this.items[dish].fp, -0.01)) return false; // it has to lie well across its dish
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (i === dish || i === t || it.on === 'stool') continue;
      // everything else: the other things on its tray, and whatever stands on the table (other trays included)
      if (it.parent === t || it.on === 'table') if (tooClose(f, it.fp, 0.003)) return false;
    }
    return true;
  }
  add(p: Omit<Placed, 'fill' | 'parent' | 'rests' | 'v' | 'y'> & Partial<Placed>): number {
    this.items.push({ fill: 1, parent: -1, rests: -1, v: 0, y: 0, ...p });
    return this.items.length - 1;
  }
}

function trayFp(f: SeatFrame, size: [number, number, number], du: number): Footprint {
  const [x, z] = at(f, du, 0);
  return rect(x, z, size[0] / 2, size[1] / 2, f.yaw, size[2]);
}
/** The nearest-to-the-diner position at which a tray of this size lies wholly on the table. */
function seatTray(B: Board, f: SeatFrame, size: [number, number, number]): Footprint | null {
  for (let du = size[1] / 2 + RIM_MARGIN; du <= size[1] / 2 + 0.12; du += 0.002) {
    const fp = trayFp(f, size, du);
    if (onTable(B.shape, fp, RIM_MARGIN)) return B.free(fp) ? fp : null;
  }
  return null;
}

/** Point in a tray's own frame (x to the diner's right, z toward the diner) to table coordinates. */
function trayPoint(tray: Placed, lx: number, lz: number): [number, number] {
  const c = Math.cos(tray.yaw), s = Math.sin(tray.yaw);
  return [tray.x + lx * c + lz * s, tray.z - lx * s + lz * c];
}

const drinkR = (d: DrinkKind) => (d === 'glass' ? GLASS_R : d === 'can' ? CAN_R : d === 'ppcup' ? PPCUP_R : KOPI_SAUCER_R);

/**
 * Lay a table. Deterministic in (shape, seats, seed). The result always passes checkLayout: an
 * item that cannot be placed legally is moved to its next candidate spot and, failing all of them,
 * left out.
 */
export function layoutTable(spec: TableSpec): Placed[] {
  const B = new Board(spec.shape);
  const r = lcg(spec.seed * 2654435761 + 97);
  const frames = spec.seats.map((s) => seatFrame(spec.shape, s));
  const served = spec.seats.map((s, i) => (s.state === 'diner' || s.state === 'left' ? i : -1)).filter((i) => i >= 0);

  // per-seat choices first, so they do not depend on what fits
  const want = spec.seats.map((s) => {
    const meal = pick(MEALS, r());
    const drink = r() < 0.78 ? pick(DRINKS, r()) : null;
    const w = roll(s, meal, drink, r);
    const o = s.want;
    if (o) {
      if (o.meal) w.meal = MEALS.find((m) => m.k === o.meal) ?? w.meal;
      if (o.drink === null) w.drink = null;
      else if (o.drink) w.drink = DRINKS.find((d) => d.d === o.drink && (!o.flavour || d.k === o.flavour)) ?? w.drink;
      if (o.tray !== undefined) w.tray = o.tray;
      if (o.drinkOnTray !== undefined) w.drinkOnTray = o.drinkOnTray;
      if (o.tissue !== undefined) w.tissue = o.tissue;
      if (o.buzzer !== undefined) w.buzzer = o.buzzer;
      if (o.chilli !== undefined) w.chilli = o.chilli;
      if (o.fill !== undefined) w.fill = o.fill;
    }
    return w;
  });

  // ---- trays and dishes together: the largest tray size at which every tray wanted lies on the
  //      table clear of the others AND every served seat still has room for its dish; if even the
  //      smallest does not allow that, the last seat goes without a tray and we try again
  const trayOf: number[] = spec.seats.map(() => -1);
  const dishOf: number[] = spec.seats.map(() => -1);
  const dishR = (i: number) => (want[i].meal.v === 'bowl' ? BOWL_R : PLATE_R);
  const putDish = (i: number): boolean => {
    const f = frames[i], w = want[i], t = trayOf[i], R = dishR(i);
    const base = { kind: w.meal.v, seat: i, yaw: w.spin, v: w.crockery, dish: w.meal.k, food: w.meal.c, fill: w.fill } as const;
    if (t >= 0) {
      const tray = B.items[t];
      const ihw = (tray.fp as Extract<Footprint, { kind: 'rect' }>).hw - TRAY_RIM;
      for (const [lx, lz] of [[-ihw + R + 0.012, 0.004], [-ihw + R + 0.004, 0], [0, 0]] as [number, number][]) {
        const [x, z] = trayPoint(tray, lx, lz);
        const c = circle(x, z, R);
        if (!B.freeOnTray(t, c)) continue;
        dishOf[i] = B.add({ ...base, x, z, y: TRAY_FLOOR, on: 'tray', parent: t, fp: c });
        return true;
      }
      return false;
    }
    // no tray: the dish straight on the table in front of the diner
    for (const dv of [0, 0.04, -0.04, 0.09, -0.09])
      for (const du of [R + 0.055, R + 0.04, R + 0.075, R + 0.03, R + 0.1, R + RIM_MARGIN + 0.001]) {
        const [x, z] = at(f, du, dv);
        const c = circle(x, z, R);
        if (!B.free(c)) continue;
        dishOf[i] = B.add({ ...base, x, z, on: 'table', fp: c });
        return true;
      }
    return false;
  };
  let traySeats = served.filter((i) => want[i].tray);
  for (;;) {
    let done = false;
    for (let si = 0; si < (traySeats.length ? TRAY_SIZES.length : 1) && !done; si++) {
      let ok = true;
      for (const i of traySeats) {
        const fp = seatTray(B, frames[i], TRAY_SIZES[si]);
        if (!fp) {
          ok = false;
          break;
        }
        // trays are set down by hand: a degree or two off square, when there is room for it
        let yaw = frames[i].yaw;
        const skew = { ...fp, yaw: yaw + want[i].jitter } as Footprint;
        if (B.free(skew)) yaw += want[i].jitter;
        trayOf[i] = B.add({ kind: 'tray', seat: i, x: fp.x, z: fp.z, yaw, on: 'table', fp: { ...fp, yaw } as Footprint, v: si * 8 + (want[i].meal.halal ? 4 : want[i].trayColour) });
      }
      // seats with trays first (their dish is on the tray), then the rest find room on the table
      if (ok) for (const i of [...served.filter((k) => trayOf[k] >= 0), ...served.filter((k) => trayOf[k] < 0)]) if (!putDish(i) && traySeats.length) ok = false;
      if (ok) done = true;
      else {
        B.items.length = 0;
        trayOf.fill(-1);
        dishOf.fill(-1);
      }
    }
    if (done) break;
    traySeats = traySeats.slice(0, -1);
  }

  // ---- each served seat: cutlery, saucer, drink
  for (const i of served) {
    const f = frames[i], w = want[i], t = trayOf[i];
    const R = dishR(i);
    const dish = dishOf[i];
    if (t >= 0) {
      const tray = B.items[t];
      const fp = tray.fp as Extract<Footprint, { kind: 'rect' }>;
      const ihw = fp.hw - TRAY_RIM, ihd = fp.hd - TRAY_RIM;
      const y = TRAY_FLOOR;
      // drink on the far right corner of the tray
      if (w.drink && w.drinkOnTray) {
        const dr = drinkR(w.drink.d);
        for (const [lx, lz] of [[ihw - dr - 0.006, -ihd + dr + 0.006], [ihw - dr - 0.004, -ihd + dr + 0.02], [ihw - dr - 0.004, 0]] as [number, number][]) {
          const [x, z] = trayPoint(tray, lx, lz);
          const c = circle(x, z, dr);
          if (!B.freeOnTray(t, c)) continue;
          B.add({ kind: w.drink.d, seat: i, x, z, yaw: f.yaw + 0.5 + w.spin * 0.1, y, on: 'tray', parent: t, fp: c, v: Math.floor(w.spin * 7), dish: w.drink.k, fill: w.fill });
          w.drink = null;
          break;
        }
      }
      if (w.chilli) {
        for (const [lx, lz] of [[ihw - SAUCER_R - 0.008, ihd - SAUCER_R - 0.008], [ihw - SAUCER_R - 0.008, 0.01], [-ihw + SAUCER_R + 0.008, -ihd + SAUCER_R + 0.008]] as [number, number][]) {
          const [x, z] = trayPoint(tray, lx, lz);
          const c = circle(x, z, SAUCER_R);
          if (!B.freeOnTray(t, c)) continue;
          B.add({ kind: 'saucer', seat: i, x, z, yaw: w.spin, y, on: 'tray', parent: t, fp: c, v: w.meal.c === 'rice' ? 0 : 1 });
          break;
        }
      }
      if (dish >= 0) cutlery(B, i, f, w, dish, t);
    } else {
      if (dish >= 0) {
        cutlery(B, i, f, w, dish, -1);
        if (w.chilli) {
          const d0 = B.items[dish];
          const du0 = (d0.x - f.ex) * f.ux + (d0.z - f.ez) * f.uz;
          for (const [du, dv] of [[du0 + 0.02, R + SAUCER_R + 0.012], [du0 + R * 0.7, R * 0.75 + SAUCER_R], [du0 + 0.02, -(R + SAUCER_R + 0.012)]] as [number, number][]) {
            const [x, z] = at(f, du, dv);
            const c = circle(x, z, SAUCER_R);
            if (!B.free(c)) continue;
            B.add({ kind: 'saucer', seat: i, x, z, yaw: w.spin, on: 'table', fp: c, v: w.meal.c === 'rice' ? 0 : 1 });
            break;
          }
        }
      }
    }
    // drink on the table: just beyond the tray's right corner, else beside it, else further round
    if (w.drink) {
      const dr = drinkR(w.drink.d);
      const tr = t >= 0 ? (B.items[t].fp as Extract<Footprint, { kind: 'rect' }>) : null;
      const far = tr ? tr.hd * 2 + RIM_MARGIN + 0.02 : 2 * R + 0.07;
      const side = tr ? tr.hw : R;
      const cand: [number, number][] = [];
      for (const dv of [side * 0.7, side * 0.35, 0, -side * 0.5, side + dr + 0.01, -(side + dr + 0.01)])
        for (const du of [far + dr, far + dr + 0.03, far + dr + 0.07, far * 0.6]) if (du <= REACH) cand.push([du, dv]);
      for (const [du, dv] of cand) {
        const [x, z] = at(f, du, dv);
        const c = circle(x, z, dr);
        if (!B.free(c)) continue;
        B.add({ kind: w.drink.d, seat: i, x, z, yaw: f.yaw + 0.5 + w.spin * 0.1, on: 'table', fp: c, v: Math.floor(w.spin * 7), dish: w.drink.k, fill: w.fill });
        break;
      }
    }
  }

  // ---- extras: tissue packets (a seat kept, or just someone's), a buzzer, used tissues
  for (let i = 0; i < spec.seats.length; i++) {
    const s = spec.seats[i], f = frames[i], w = want[i];
    if (s.state === 'chope') {
      if (w.spin < 1.6) {
        // on the stool itself
        const px = s.x + w.jitter * 0.3, pz = s.z + (w.fill - 0.75) * 0.08;
        const fp = rect(px, pz, TISSUE[0], TISSUE[1], w.spin, 0.008);
        if (insideCircle(s.x, s.z, MX_STOOL_SEAT_R - 0.01, fp)) B.add({ kind: 'tissue', seat: i, x: px, z: pz, yaw: w.spin, on: 'stool', fp, v: w.crockery });
      } else scatter(B, f, rect(0, 0, TISSUE[0], TISSUE[1], f.yaw + w.jitter * 3, 0.008), 'tissue', i, w.crockery, [[0.07 + w.fill * 0.08, w.jitter * 1.2], [0.11, 0.06], [0.14, -0.05]]);
    } else if (s.state === 'diner' || s.state === 'left') {
      const t = trayOf[i];
      const side = t >= 0 ? (B.items[t].fp as Extract<Footprint, { kind: 'rect' }>).hw : PLATE_R;
      if (w.tissue) scatter(B, f, rect(0, 0, TISSUE[0], TISSUE[1], f.yaw + 1.2 + w.jitter * 4, 0.008), 'tissue', i, w.crockery, [[0.07, -(side + 0.06)], [0.07, side + 0.06], [0.36, -0.1], [0.4, 0.05]]);
      if (w.buzzer && s.state === 'diner') scatter(B, f, rect(0, 0, BUZZER[0], BUZZER[1], f.yaw - 0.4 + w.jitter * 3, 0.012), 'buzzer', i, 0, [[0.38, -0.12], [0.36, 0.14], [0.08, side + 0.07], [0.42, 0]]);
      if (s.state === 'left' || w.fill < 0.7) scatter(B, f, circle(0, 0, 0.024), 'usedTissue', i, Math.floor(w.spin * 3), [[0.06, side + 0.04], [0.33, 0.12], [0.06, -(side + 0.04)], [0.35, -0.02]]);
    }
  }

  // ---- a table being cleared: crockery stacked on one tray near the middle, and the cloth
  if (spec.clearing) {
    const size = TRAY_SIZES[1];
    const yaw = r() * Math.PI;
    const ox = (r() - 0.5) * 0.12, oz = (r() - 0.5) * 0.12;
    for (const [x, z] of [[ox, oz], [0, 0], [0.05, 0.03], [-0.06, 0.02], [0.02, -0.07], [0.1, 0.1], [-0.1, -0.08]]) {
      const fp = rect(x, z, size[0] / 2, size[1] / 2, yaw, size[2]);
      if (!B.free(fp)) continue;
      const t = B.add({ kind: 'tray', seat: -1, x, z, yaw, on: 'table', fp, v: 8 + Math.floor(r() * 4) });
      const tray = B.items[t];
      const [sx, sz] = trayPoint(tray, -0.07, 0.01);
      const sc = circle(sx, sz, BOWL_R);
      if (B.freeOnTray(t, sc)) B.add({ kind: 'stack', seat: -1, x: sx, z: sz, yaw: r() * 6, y: TRAY_FLOOR, on: 'tray', parent: t, fp: sc, v: 2 + Math.floor(r() * 3), fill: 0 });
      const [gx, gz] = trayPoint(tray, 0.1, -0.06);
      const gc = circle(gx, gz, GLASS_R);
      if (B.freeOnTray(t, gc)) B.add({ kind: 'glass', seat: -1, x: gx, z: gz, yaw: 0, y: TRAY_FLOOR, on: 'tray', parent: t, fp: gc, v: 1, dish: 'barley', fill: 0.05 });
      break;
    }
    for (const [x, z] of [[0.22, -0.2], [-0.24, 0.18], [0.2, 0.24], [-0.2, -0.24], [0, 0.3], [0.3, 0]]) {
      const k = spec.shape.kind === 'round' ? spec.shape.r / 0.5 : Math.min(spec.shape.w, spec.shape.d) / 1.0;
      const fp = rect(x * k, z * k, 0.085, 0.06, yaw + 0.7, 0.02);
      if (!B.free(fp)) continue;
      B.add({ kind: 'cloth', seat: -1, x: fp.x, z: fp.z, yaw: yaw + 0.7, on: 'table', fp, v: Math.floor(r() * 3) });
      break;
    }
  } else if (served.length === 0 && r() < 0.16) {
    // an empty tray somebody did not return
    const size = TRAY_SIZES[Math.floor(r() * 2)];
    const yaw = r() * Math.PI;
    const k = spec.shape.kind === 'round' ? spec.shape.r * 0.3 : Math.min(spec.shape.w, spec.shape.d) * 0.12;
    const fp = rect((r() - 0.5) * k, (r() - 0.5) * k, size[0] / 2, size[1] / 2, yaw, size[2]);
    if (B.free(fp)) {
      const t = B.add({ kind: 'tray', seat: -1, x: fp.x, z: fp.z, yaw, on: 'table', fp, v: Math.floor(r() * 4) });
      const [ux, uz] = trayPoint(B.items[t], 0.08, 0.04);
      const uc = circle(ux, uz, 0.024);
      if (B.freeOnTray(t, uc)) B.add({ kind: 'usedTissue', seat: -1, x: ux, z: uz, yaw: 0, y: TRAY_FLOOR, on: 'tray', parent: t, fp: uc, v: 1 });
    }
  }

  // the guarantee: nothing leaves here that the check would reject
  for (;;) {
    const bad = checkLayout(spec.shape, B.items, spec.seats);
    if (!bad.length) break;
    const drop = new Set<number>(bad.map((b) => b.index));
    for (let i = 0; i < B.items.length; i++) if (drop.has(B.items[i].parent) || drop.has(B.items[i].rests)) drop.add(i);
    const map: number[] = [];
    const next: Placed[] = [];
    B.items.forEach((it, i) => {
      map[i] = drop.has(i) ? -1 : next.length;
      if (!drop.has(i)) next.push(it);
    });
    for (const it of next) {
      if (it.parent >= 0) it.parent = map[it.parent];
      if (it.rests >= 0) it.rests = map[it.rests];
    }
    B.items = next;
  }
  return B.items;
}

function roll(s: SeatSpec, meal: Meal, drink: (typeof DRINKS)[number] | null, r: () => number) {
  return {

      meal, drink,
      tray: r() < 0.62,
      trayColour: Math.floor(r() * 4),
      crockery: Math.floor(r() * 4),
      chilli: meal.c !== 'soup' || r() < 0.5,
      tissue: r() < 0.3,
      buzzer: r() < 0.14,
      fill: s.state === 'left' ? r() * 0.25 : 0.55 + r() * 0.45,
      spin: r() * Math.PI * 2,
      jitter: (r() - 0.5) * 0.14,
      drinkOnTray: r() < 0.6,
      cutlerySide: r() < 0.75,
  };
}

/** Try each (depth, sideways) spot in the seat's frame in turn; put the item at the first legal one. */
function scatter(B: Board, f: SeatFrame, proto: Footprint, kind: ItemKind, seat: number, v: number, cand: [number, number][]) {
  // after the preferred spots: anywhere within reach, nearest the diner's right hand first
  const all = [...cand];
  for (let du = 0.06; du <= REACH; du += 0.04) for (const dv of [0.1, -0.1, 0.2, -0.2, 0, 0.3, -0.3]) all.push([du, dv]);
  for (const [du, dv] of all) {
    const [x, z] = at(f, du, dv);
    const fp = { ...proto, x, z } as Footprint;
    if (!B.free(fp)) continue;
    B.add({ kind, seat, x, z, yaw: proto.kind === 'rect' ? proto.yaw : 0, on: 'table', fp, v });
    return;
  }
}

/**
 * Chopsticks and spoon. Resting on its own dish, a piece is held up at rim height, so it may
 * reach out over the tray's low rim; it must still be over the table, clear of everything else on
 * the tray and of everything else standing on the table. Laid flat, it obeys the ordinary rules.
 * Its +x end is the handle (the thick end of the chopsticks).
 */
function cutlery(B: Board, i: number, f: SeatFrame, w: { meal: Meal; fill: number; spin: number; cutlerySide: boolean; jitter: number }, dish: number, t: number) {
  const d = B.items[dish];
  const R = (d.fp as Extract<Footprint, { kind: 'circle' }>).r;
  const resting = (fp: Footprint) => B.restOk(fp, dish, t);
  const flat = (fp: Footprint) => (t >= 0 ? B.freeOnTray(t, fp, dish) && !tooClose(fp, d.fp, 0.002) : B.free(fp));
  const y = t >= 0 ? TRAY_FLOOR : 0;
  const on = t >= 0 ? 'tray' : 'table';
  const put = (kind: ItemKind, hw: number, hd: number, cand: [number, number, number, boolean][]) => {
    for (const [dv, du, turn, rest] of cand) {
      // offsets in the seat's frame from the dish centre: dv to the diner's right, du away from the diner;
      // turn swings the handle from the diner's right (0) round to pointing away from the diner (pi/2)
      const x = d.x + f.vx * dv + f.ux * du, z = d.z + f.vz * dv + f.uz * du;
      const fp = rect(x, z, hw, hd, f.yaw + turn, 0.003);
      if (!(rest ? resting(fp) : flat(fp))) continue;
      B.add({ kind, seat: i, x, z, yaw: f.yaw + turn, y, on, parent: t, rests: rest ? dish : -1, fp, v: w.meal.halal ? 1 : 0, fill: w.fill });
      return;
    }
  };
  const j = w.jitter;
  const k = R / BOWL_R;
  if (w.meal.chop) {
    // the pair across the right of the rim, handles toward the diner, tips away and a little inward
    put('chopsticks', CHOPSTICKS[0], CHOPSTICKS[1], [
      [0.045 * k, -0.02, -Math.PI / 2 + 0.3 + j, true],
      [0.05 * k, 0, -Math.PI / 2 + 0.12 + j * 0.5, true],
      [0.03 * k, 0.03, -0.35 + j, true],
      [0, 0.045 * k, 0.05, true],
      [R + 0.016, 0, -Math.PI / 2, false],
    ]);
  }
  if (w.meal.c === 'soup' || w.meal.k === 'bak_chor_mee') {
    // Chinese soup spoon: its bowl in the soup on the left, the handle up over the near-left rim
    put('spoon', SPOON[0], SPOON[1], [
      [-0.055 * k, -0.035, -2.5 + j, true],
      [-0.04 * k, -0.045, -Math.PI / 2 - 0.2, true],
      [-0.05 * k, 0.03, 2.6, true],
      [-0.02, -0.05, -Math.PI / 2, true],
      [0, -0.045, -Math.PI / 2, true],
    ]);
  } else if (!w.meal.chop) {
    // rice plates: spoon and fork together on the plate, handles toward the right hand
    put('forkspoon', 0.09, 0.02, [
      [R * 0.74, -R * 0.12, -Math.PI / 2 + 0.2 + j, true],
      [R * 0.7, 0, -Math.PI / 2 + j, true],
      [-R * 0.74, -R * 0.12, -Math.PI / 2 - 0.2 + j, true],
      [R * 0.45, -R * 0.45, -0.9 + j, true],
      [0, -R * 0.7, 0, true],
    ]);
  }
}

// ------------------------------------------------------------------ the check
export interface LayoutFault {
  index: number;
  kind: ItemKind;
  why: string;
}
/**
 * Every fault in a layout: a footprint over the table edge (or inside the rim margin), two things
 * on the table intersecting, something on a tray crossing its rim or another thing on that tray,
 * cutlery off its dish, a tray set portrait to its diner.
 */
export function checkLayout(shape: TableShape, items: Placed[], seats: SeatSpec[] = []): LayoutFault[] {
  const out: LayoutFault[] = [];
  const bad = (index: number, why: string) => out.push({ index, kind: items[index].kind, why });
  items.forEach((a, i) => {
    if (a.on === 'stool') {
      const s = seats[a.seat];
      if (!s || !insideCircle(s.x, s.z, MX_STOOL_SEAT_R, a.fp)) bad(i, 'not on its stool');
      return;
    }
    if (!onTable(shape, a.fp, a.on === 'table' || a.rests >= 0 ? RIM_MARGIN : 0)) bad(i, 'over the table edge');
    if (a.rests >= 0) {
      // held up on its dish: may overhang its own tray, nothing else
      items.forEach((b, k) => {
        if (k === i || k === a.rests || k === a.parent || b.on === 'stool') return;
        if ((b.parent === a.parent || b.on === 'table') && tooClose(a.fp, b.fp, 0.001)) bad(i, `lies across ${b.kind} #${k}`);
      });
    } else if (a.on === 'table') {
      for (let k = i + 1; k < items.length; k++) {
        const b = items[k];
        if (b.on !== 'table' || b.rests >= 0) continue;
        if (tooClose(a.fp, b.fp, GAP * 0.5)) bad(k, `intersects ${a.kind} #${i}`);
      }
    } else {
      const p = items[a.parent];
      if (!p || p.kind !== 'tray') return bad(i, 'on a tray that is not there');
      if (!insideRect(p.fp as Extract<Footprint, { kind: 'rect' }>, TRAY_RIM - 1e-6, a.fp)) bad(i, 'crosses the tray rim');
      for (let k = i + 1; k < items.length; k++) {
        const b = items[k];
        if (b.parent !== a.parent || b.rests >= 0) continue;
        if (tooClose(a.fp, b.fp, 0.001)) bad(k, `intersects ${a.kind} #${i} on the tray`);
      }
    }
    if (a.rests >= 0) {
      const d = items[a.rests];
      if (!d || (d.kind !== 'bowl' && d.kind !== 'plate')) bad(i, 'rests on nothing');
      else if (!tooClose(a.fp, d.fp, 0)) bad(i, 'does not touch the dish it rests on');
    }
    if (a.kind === 'tray' && a.seat >= 0 && seats[a.seat]) {
      // landscape: the long edge runs across the diner's line of sight
      const f = seatFrame(shape, seats[a.seat]);
      const fp = a.fp as Extract<Footprint, { kind: 'rect' }>;
      const lx = Math.cos(fp.yaw), lz = -Math.sin(fp.yaw); // the tray's long axis
      const across = Math.abs(lx * f.vx + lz * f.vz);
      if (fp.hw < fp.hd || across < Math.cos(0.2)) bad(i, 'tray is not landscape to its diner');
    }
  });
  return out;
}

// ------------------------------------------------------------------ Maxwell's own tables
/**
 * Stools round a Maxwell table: six, 60 degrees apart (the 2024-05-14 photographs show five or six
 * bolted stools at every round table; the earlier builds had four).
 */
export const MX_SEAT_COUNT = 6;
/** Stool positions round a Maxwell table (table-local). */
export function mxSeatPos(s: number): { x: number; z: number; a: number } {
  const a = Math.PI / 6 + (s * Math.PI * 2) / MX_SEAT_COUNT;
  return { x: Math.cos(a) * MX_STOOL_RING, z: Math.sin(a) * MX_STOOL_RING, a };
}
/** The same per-seat hash the hall uses to seat its diners. */
export function mxSeatHash(tx: number, tz: number, s: number): number {
  return Math.abs(Math.sin(tx * 12.9898 + tz * 78.233 + s * 37.719) * 43758.5453) % 1;
}
/**
 * A Maxwell table's seats and state from its position in the hall. `dinerAt(s)` says whether the
 * hall actually seated a person there (it caps the number of diners).
 */
export function mxTableSpec(tx: number, tz: number, dinerAt?: (s: number, h: number) => boolean, occupied = 0.3): TableSpec {
  const hh = Math.abs(Math.sin(tx * 3.1 + tz * 1.7) * 9973.1) % 1;
  const seats: SeatSpec[] = [];
  let anyone = false;
  // at most four places in use (a tray each must fit on a 1 m top)
  let used = 0;
  for (let s = 0; s < MX_SEAT_COUNT; s++) {
    const p = mxSeatPos(s);
    const h = used >= 4 ? 1 : mxSeatHash(tx, tz, s);
    let state: SeatState = 'empty';
    if (h < occupied) {
      // beyond the hall's cap on seated people the seat is free, now and then with a finished meal left on it
      state = !dinerAt || dinerAt(s, h) ? 'diner' : h < 0.02 ? 'left' : 'empty';
      anyone = anyone || state === 'diner';
    } else if (h < occupied + 0.17) state = 'chope';
    else if (h > 0.975 && h < 1) state = 'left';
    if (state !== 'empty') used++;
    seats.push({ x: p.x, z: p.z, state });
  }
  // nobody at the table: now and then it is being cleared
  const clearing = !anyone && hh > 0.2 && hh < 0.29;
  if (clearing) for (const s of seats) if (s.state !== 'empty') s.state = 'empty';
  // the table hash is the same at (x, z) and (-x, -z); the seed must not be, or mirrored tables match
  const h2 = Math.abs(Math.sin(tx * 5.3 + tz * 2.9 + 1.7) * 7919.3) % 1;
  return { shape: { kind: 'round', r: MX_TABLE_R }, seats, seed: Math.floor(hh * 1e6) + 1 + Math.floor(h2 * 99991), clearing };
}
