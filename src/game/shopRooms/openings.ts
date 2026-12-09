// Every ground-floor shopfront the player can stand in front of, as reported by shophouses.ts while it
// builds the facades. The shop-room system (system.ts) turns each one into a real room: lit 3D geometry,
// furniture and goods, and real people, loaded by distance. Pure data: no three.js here.

/** How the front is closed: an open front under a roller shutter, or a glazed shopfront with a kick plate. */
export type OpeningKind = 'open' | 'glass';

export interface ShopOpening {
  /** index in the list (stable for a given city build) */
  id: number;
  /** clear opening between the piers, left and right as seen from the street (world XZ) */
  p0: [number, number];
  p1: [number, number];
  /** outward normal (towards the street) */
  nx: number;
  nz: number;
  /** five-foot-way floor height and the top of the opening (world y) */
  floorY: number;
  topY: number;
  kind: OpeningKind;
  /** depth of the five-foot way in front of the shopfront (m) */
  walkway: number;
  /** shop template: SHOPS[tpl].front decides the room type ('kopitiam', 'herbs', 'mart', ...) */
  front: string;
  /** the trade of the business on the signboard (SHOPS[sign].kind), which can refine the room */
  trade: string;
  /** SHOP_SIGNS index of the unit's signboard (the kopitiam ordering id is `kopitiam-<sign>`), -1 if none */
  sign: number;
  en?: string;
  cn?: string;
  /** signboard colours, for menu boards and counters that carry the shop's own colours */
  bg: string;
  fg: string;
  seed: number;
  /** room space available behind the opening: metres to the left of p0 and right of p1 up to the party walls */
  padL: number;
  padR: number;
  /** how deep the room may run behind the shopfront line (m): the plot's depth there */
  depth: number;
  /** the plot's measured depth behind the opening: shallowest of five samples, and their median */
  plotMin: number;
  plotMed: number;
  /** a room that is not a rectangle: its floor outline (world XZ); ring edges from index shapeWall round to the start are solid walls */
  shape?: [number, number][];
  shapeWall?: number;
  /** always drawn as a real room (seen from more than one street: a card in one opening would not do) */
  pinned?: boolean;
}

const openings: ShopOpening[] = [];
const listeners: ((o: ShopOpening) => void)[] = [];
let enabled = typeof location === 'undefined' || !/[?&]shoprooms=0\b/.test(location.search);
/** SHOPS front kinds that have a room generator (registered by shopRooms/system.ts). */
const supported = new Set<string>();
export function supportShopFronts(fronts: string[]) {
  for (const f of fronts) supported.add(f);
}

/** ?shoprooms=0 keeps the old painted interiors (A/B comparisons). */
export function shopRoomsEnabled() {
  return enabled;
}
export function setShopRoomsEnabled(on: boolean) {
  enabled = on;
}

/** Every shopfront reported, with or without a real room behind it (inventory, tests, what to build next). */
export interface ShopfrontRecord {
  front: string;
  trade: string;
  kind: OpeningKind;
  /** midpoint of the opening and its outward normal */
  x: number;
  z: number;
  nx: number;
  nz: number;
  w: number;
  en?: string;
  /** id of the real room, or -1 while the front is still the painted fill */
  room: number;
}
const fronts: ShopfrontRecord[] = [];
export function shopfrontRecords(): readonly ShopfrontRecord[] {
  return fronts;
}

/** A new city build starts: forget the previous openings. */
export function resetShopOpenings() {
  openings.length = 0;
  fronts.length = 0;
}

export function shopOpenings(): readonly ShopOpening[] {
  return openings;
}

export function onShopOpening(f: (o: ShopOpening) => void) {
  listeners.push(f);
  for (const o of openings) f(o);
}

/** Farthest boundary crossing of the ray from (x, z) along (dx, dz) inside a building outline (0 if none). */
function depthInRing(ring: [number, number][], x: number, z: number, dx: number, dz: number): number {
  let best = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j], [bx, bz] = ring[i];
    const ex = bx - ax, ez = bz - az;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((ax - x) * ez - (az - z) * ex) / den;
    const u = ((ax - x) * dz - (az - z) * dx) / den;
    if (t > 0.05 && u >= 0 && u <= 1) best = Math.max(best, t);
  }
  return best;
}

/** Nearest boundary crossing (Infinity when none). */
function nearestInRing(ring: [number, number][], x: number, z: number, dx: number, dz: number): number {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j], [bx, bz] = ring[i];
    const ex = bx - ax, ez = bz - az;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((ax - x) * ez - (az - z) * ex) / den;
    const u = ((ax - x) * dz - (az - z) * dx) / den;
    if (t > 1e-3 && u >= 0 && u <= 1) best = Math.min(best, t);
  }
  return best;
}

export interface OpeningReport extends Omit<ShopOpening, 'id' | 'depth' | 'padL' | 'padR' | 'plotMin' | 'plotMed'> {
  /** party-wall to party-wall span of the unit on the shopfront line (world XZ), left and right from the street */
  u0: [number, number];
  u1: [number, number];
  /** outline of the building the unit belongs to */
  ring: [number, number][];
  /** take this depth as given (a shaped room brings its own outline) */
  fixedDepth?: number;
}

/**
 * Called by shophouses.ts for each shopfront it would otherwise fill with the painted interior. Returns the
 * opening's id when a real room takes it (the caller then leaves the opening empty), or -1 to keep the old fill.
 */
export function reportShopOpening(r: OpeningReport): number {
  const w = Math.hypot(r.p1[0] - r.p0[0], r.p1[1] - r.p0[1]);
  const rec: ShopfrontRecord = { front: r.front, trade: r.trade, kind: r.kind, x: (r.p0[0] + r.p1[0]) / 2, z: (r.p0[1] + r.p1[1]) / 2, nx: r.nx, nz: r.nz, w, en: r.en, room: -1 };
  fronts.push(rec);
  if (!enabled || !supported.has(r.front)) return -1;
  if (w < 0.8) return -1;
  const ax = -r.nz, az = r.nx; // left to right as seen from the street
  const mx = (r.p0[0] + r.p1[0]) / 2, mz = (r.p0[1] + r.p1[1]) / 2;
  // depth of the plot behind the middle and both ends of the opening: the room must fit all three
  const ds: number[] = [];
  for (const f of [0.08, 0.3, 0.5, 0.7, 0.92]) {
    const x = r.p0[0] + (r.p1[0] - r.p0[0]) * f, z = r.p0[1] + (r.p1[1] - r.p0[1]) * f;
    ds.push(depthInRing(r.ring, x + r.nx * 0.05, z + r.nz * 0.05, -r.nx, -r.nz));
  }
  ds.sort((a, b) => a - b);
  // The shallowest sample, unless it is an outlier (a ray that slips out at a corner of a skewed plot): then the
  // median. A shop on a plot with almost nothing behind the five-foot way still gets a room 2.4 m deep: the
  // shopfront is real, so the stall behind it must be too.
  // The room fits the plot: never deeper than the shallowest sample, so it cannot come out through the back of a
  // thin building. (A sample under 0.9 m is a ray slipping out at a skewed corner: the next one up is taken.)
  // Shallow plots get a wall shop (shopRooms/kiosk.ts) and not a full room pushed through the wall.
  let depth = ds.find((v) => v >= 0.9) ?? 0.9;
  depth = Math.max(depth, 0.9);
  // side room up to the party walls, but never outside the building outline (sampled 1.5 m in)
  const sx = mx - r.nx * 1.5, sz = mz - r.nz * 1.5;
  const toL = nearestInRing(r.ring, sx, sz, -ax, -az), toR = nearestInRing(r.ring, sx, sz, ax, az);
  const uL = Math.hypot(r.p0[0] - r.u0[0], r.p0[1] - r.u0[1]), uR = Math.hypot(r.u1[0] - r.p1[0], r.u1[1] - r.p1[1]);
  const padL = Math.max(0, Math.min(uL, toL - w / 2 - 0.12));
  const padR = Math.max(0, Math.min(uR, toR - w / 2 - 0.12));
  const { u0: _u0, u1: _u1, ring: _ring, fixedDepth: _fd, ...rest } = r;
  void _u0; void _u1; void _ring; void _fd;
  const o: ShopOpening = r.fixedDepth ? { ...rest, id: openings.length, padL: 0, padR: 0, depth: r.fixedDepth, plotMin: ds[0], plotMed: ds[2] } : { ...rest, id: openings.length, padL, padR, depth, plotMin: ds[0], plotMed: ds[2] };
  openings.push(o);
  rec.room = o.id;
  for (const f of listeners) f(o);
  return o.id;
}
