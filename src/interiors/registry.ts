// Walk-in interiors: where each one sits in the world, and what is solid inside it.
//
// An interior is a room behind a real door. It is authored in a local frame:
//   x (s) runs along the shopfront, 0..width, left to right as seen from the street,
//   z (t) runs inward from the front wall line, 0..depth,
//   y is up from the room floor.
// world(s, t) = origin + a * s - n * t, with n the outward normal of the front and a = (-n.z, n.x).
//
// This module is deliberately light (no three.js): the collision code in singaporeWorld.ts and the
// camera occluder ask it first, and shophouses.ts asks it whether a unit's shopfront is a real door.

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** the camera may pass over it (tables, stools, low counters) */
  low?: boolean;
}

export interface InteriorFrame {
  /** world XZ of local (0, 0) */
  ox: number;
  oz: number;
  /** along-front unit vector */
  ax: number;
  az: number;
  /** outward normal */
  nx: number;
  nz: number;
  /** room floor height (world y) */
  floorY: number;
}

export interface DoorSpec {
  /** which wall: the street front, or the side walls at x = 0 (left) / x = width (right) */
  side: 'front' | 'left' | 'right';
  /** span along that wall: x for the front, z for the sides */
  a0: number;
  a1: number;
  h: number;
}

export interface InteriorLayout {
  width: number;
  depth: number;
  /** ceiling height above the room floor */
  height: number;
  /** thickness of the side / back walls */
  wallT: number;
  /** five-foot way in front of the front wall (0 = the front wall is on the property line) */
  porch: number;
  /** front wall thickness (it sits at z = porch .. porch + frontT) */
  frontT: number;
  doors: DoorSpec[];
  /** furniture, counters, porch columns: local rects */
  solids: Rect[];
  /** unit rooms on skewed plots: the real shopfront line in room space, from (s0, t0) to (s1, t1), with
   *  t <= 0 (the room's front wall is at its deepest point; the wedge between them is an open recess) */
  shopfront?: { s0: number; t0: number; s1: number; t1: number };
  /** set to false where a wall is not ours to build or block (an open side of the porch is always open) */
  walls?: { left?: boolean; right?: boolean; back?: boolean };
}

export interface InteriorEntry {
  id: string;
  frame: InteriorFrame;
  layout: InteriorLayout;
  /** world-space bounds of the claimed region (room plus a strip outside the door) */
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** wall pieces (local rects) with the door gaps cut out */
  wallRects: Rect[];
}

/** How far outside the front wall the interior owns collision (more than the player's 0.45 m pad). */
const OUTSIDE = 0.65;

const entries: InteriorEntry[] = [];
let version = 0;

export function frameFromFront(midX: number, midZ: number, nx: number, nz: number, width: number, floorY: number): InteriorFrame {
  const l = Math.hypot(nx, nz) || 1;
  nx /= l;
  nz /= l;
  const ax = -nz, az = nx;
  return { ox: midX - ax * width / 2, oz: midZ - az * width / 2, ax, az, nx, nz, floorY };
}

export function toLocal(f: InteriorFrame, x: number, z: number): { s: number; t: number } {
  const dx = x - f.ox, dz = z - f.oz;
  return { s: dx * f.ax + dz * f.az, t: -(dx * f.nx + dz * f.nz) };
}

export function toWorld(f: InteriorFrame, s: number, t: number): { x: number; z: number } {
  return { x: f.ox + f.ax * s - f.nx * t, z: f.oz + f.az * s - f.nz * t };
}

/** Y rotation that maps local +x to the along-front axis and local +z inward. */
export function frameYaw(f: InteriorFrame): number {
  return Math.atan2(-f.az, f.ax);
}

/** Wall pieces of a room as local rects, with the door openings cut out. */
function wallRectsOf(L: InteriorLayout): Rect[] {
  const out: Rect[] = [];
  const cut = (lo: number, hi: number, gaps: [number, number][], mk: (a: number, b: number) => Rect) => {
    const g = gaps.filter(([a, b]) => b > lo && a < hi).sort((p, q) => p[0] - q[0]);
    let cur = lo;
    for (const [a, b] of g) {
      if (a > cur) out.push(mk(cur, a));
      cur = Math.max(cur, b);
    }
    if (cur < hi) out.push(mk(cur, hi));
  };
  const gaps = (side: DoorSpec['side']) => L.doors.filter((d) => d.side === side).map((d) => [d.a0, d.a1] as [number, number]);
  const f0 = L.porch, f1 = L.porch + L.frontT;
  cut(0, L.width, gaps('front'), (a, b) => ({ x0: a, x1: b, z0: f0, z1: f1 }));
  if (L.walls?.left !== false) cut(f0, L.depth, gaps('left'), (a, b) => ({ x0: 0, x1: L.wallT, z0: a, z1: b }));
  if (L.walls?.right !== false) cut(f0, L.depth, gaps('right'), (a, b) => ({ x0: L.width - L.wallT, x1: L.width, z0: a, z1: b }));
  if (L.walls?.back !== false) out.push({ x0: 0, x1: L.width, z0: L.depth - L.wallT, z1: L.depth });
  return out;
}

export function registerInterior(id: string, frame: InteriorFrame, layout: InteriorLayout): InteriorEntry {
  const old = entries.findIndex((e) => e.id === id);
  if (old >= 0) entries.splice(old, 1);
  const m = OUTSIDE + 0.3 + (layout.shopfront ? -Math.min(layout.shopfront.t0, layout.shopfront.t1) : 0);
  const pts = [toWorld(frame, -m, -m), toWorld(frame, layout.width + m, -m), toWorld(frame, -m, layout.depth + 0.2), toWorld(frame, layout.width + m, layout.depth + 0.2)];
  const e: InteriorEntry = {
    id,
    frame,
    layout,
    minX: Math.min(...pts.map((p) => p.x)),
    maxX: Math.max(...pts.map((p) => p.x)),
    minZ: Math.min(...pts.map((p) => p.z)),
    maxZ: Math.max(...pts.map((p) => p.z)),
    wallRects: wallRectsOf(layout),
  };
  entries.push(e);
  version++;
  return e;
}

export function interiorEntries(): readonly InteriorEntry[] {
  return entries;
}

export function interiorVersion() {
  return version;
}

export function interiorById(id: string): InteriorEntry | undefined {
  return entries.find((e) => e.id === id);
}

function rectHit(r: Rect, s: number, t: number, pad: number) {
  return s > r.x0 - pad && s < r.x1 + pad && t > r.z0 - pad && t < r.z1 + pad;
}

/**
 * Solid test in the local frame. `undefined` = not this interior's business (outside its claim): the room and
 * its five-foot way, a strip of street in front, and a strip outside each side door. Inside the claim only
 * the wall pieces and the furniture are solid, so a door opening is simply a gap between two wall pieces.
 */
function localBlocked(e: InteriorEntry, s: number, t: number, pad: number, camera: boolean): boolean | undefined {
  const L = e.layout;
  const apron = OUTSIDE + (L.shopfront ? -Math.min(L.shopfront.t0, L.shopfront.t1) : 0);
  let claimed = s >= 0 && s <= L.width && t >= -apron && t <= L.depth;
  if (!claimed)
    for (const d of L.doors) {
      if (d.side === 'front' || t < d.a0 - 0.8 || t > d.a1 + 0.8) continue;
      if (d.side === 'left' ? s < 0 && s >= -OUTSIDE : s > L.width && s <= L.width + OUTSIDE) claimed = true;
    }
  if (!claimed) return undefined;
  // Walls: the body need only fit the gap (a slightly smaller pad than in the street, so a 1 m door is easy).
  const wp = camera ? pad : Math.min(pad, 0.32);
  for (const r of e.wallRects) if (rectHit(r, s, t, wp)) return true;
  for (const r of L.solids) {
    if (camera && r.low) continue;
    if (rectHit(r, s, t, camera ? 0 : pad)) return true;
  }
  return false;
}

/** Player / NPC collision. `undefined` when no interior claims the point. */
export function interiorBlocked(x: number, z: number, pad: number): boolean | undefined {
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (x < e.minX || x > e.maxX || z < e.minZ || z > e.maxZ) continue;
    const { s, t } = toLocal(e.frame, x, z);
    const r = localBlocked(e, s, t, pad, false);
    if (r !== undefined) return r;
  }
  return undefined;
}

/** Camera occlusion (walls and tall furniture only). `undefined` when no interior claims the point. */
export function interiorCamBlocked(x: number, z: number): boolean | undefined {
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (x < e.minX || x > e.maxX || z < e.minZ || z > e.maxZ) continue;
    const { s, t } = toLocal(e.frame, x, z);
    const r = localBlocked(e, s, t, 0.12, true);
    if (r !== undefined) return r;
  }
  return undefined;
}

/** The interior the point is inside (past the front wall), if any. */
export function interiorAt(x: number, z: number): InteriorEntry | null {
  for (const e of entries) {
    if (x < e.minX || x > e.maxX || z < e.minZ || z > e.maxZ) continue;
    const { s, t } = toLocal(e.frame, x, z);
    if (s > 0 && s < e.layout.width && t > e.layout.porch + e.layout.frontT * 0.5 && t < e.layout.depth) return e;
  }
  return null;
}

// ---------------------------------------------------------------- shophouse units

/** A shophouse unit that is a walk-in interior: found by the unit's frontage midpoint (shopfrontData x/z). */
export interface UnitClaim {
  id: string;
  /** frontage midpoint and outward normal of the unit (as in shopfrontData.ts) */
  x: number;
  z: number;
  nx: number;
  nz: number;
}

/** What shophouses.ts tells us about a claimed unit's shopfront line. */
export interface UnitOpening {
  id: string;
  /** shopfront line ends (world XZ), left and right as seen from the street, between the party walls */
  p0: [number, number];
  p1: [number, number];
  nx: number;
  nz: number;
  /** five-foot way depth in front of it */
  walkway: number;
  /** how deep the plot runs behind the shopfront line (m) */
  plotDepth: number;
  /** walkway ceiling height (top of the shopfront opening) */
  ceil: number;
  /** clear width of the building behind the shopfront, sampled inward: at depth t the plot spans
   *  [l, r] metres along the front from p0 (it can narrow or be clipped by a neighbour) */
  lateral: { t: number; l: number; r: number }[];
  /** the building outline the unit belongs to */
  ring: [number, number][];
}



const unitClaims: UnitClaim[] = [];
const openings = new Map<string, UnitOpening>();
const openingListeners: ((o: UnitOpening) => void)[] = [];

export function claimUnits(list: UnitClaim[]) {
  for (const c of list) if (!unitClaims.some((u) => u.id === c.id)) unitClaims.push(c);
}

export function onUnitOpening(f: (o: UnitOpening) => void) {
  openingListeners.push(f);
  for (const o of openings.values()) f(o);
}

export function unitOpening(id: string) {
  return openings.get(id);
}

/** Distance along the inward normal from (x, z) to where it leaves the ring (0 if it never enters). */
/** Nearest boundary crossing of a ray from inside a ring (Infinity when none). */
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

/**
 * Called by shophouses.ts for each unit with a shopfront. Returns the claim id when the unit is a walk-in
 * interior: the caller then leaves the opening empty (no glass, no interior-mapped diorama) and the
 * interior module builds the front, the room and its collision.
 */
export function claimShopfront(
  midX: number,
  midZ: number,
  nx: number,
  nz: number,
  p0: [number, number],
  p1: [number, number],
  walkway: number,
  ceil: number,
  ring: [number, number][]
): string | null {
  for (const c of unitClaims) {
    if (Math.hypot(c.x - midX, c.z - midZ) > 2.2 || c.nx * nx + c.nz * nz < 0.9) continue;
    if (openings.has(c.id)) return null;
    // left/right as seen from the street: a = (-n.z, n.x)
    const ax = -nz, az = nx;
    const s0 = p0[0] * ax + p0[1] * az, s1 = p1[0] * ax + p1[1] * az;
    const [L, R] = s0 <= s1 ? [p0, p1] : [p1, p0];
    const mx = (L[0] + R[0]) / 2, mz = (L[1] + R[1]) / 2;
    const plotDepth = depthInRing(ring, mx + nx * 0.05, mz + nz * 0.05, -nx, -nz);
    const W = Math.hypot(R[0] - L[0], R[1] - L[1]);
    const lateral: UnitOpening['lateral'] = [];
    for (let t = 0.3; t < plotDepth - 0.2; t += 0.5) {
      const px = mx - nx * t, pz = mz - nz * t;
      const toL = nearestInRing(ring, px, pz, -ax, -az), toR = nearestInRing(ring, px, pz, ax, az);
      lateral.push({ t, l: W / 2 - Math.min(W, toL), r: W / 2 + Math.min(W, toR) });
    }
    const o: UnitOpening = { id: c.id, p0: L, p1: R, nx, nz, walkway, plotDepth, ceil, lateral, ring };
    openings.set(c.id, o);
    for (const f of openingListeners) f(o);
    return c.id;
  }
  return null;
}

/** Walking height inside a claimed room or five-foot way (its floor finish), undefined elsewhere. */
export function interiorFloorY(x: number, z: number): number | undefined {
  for (const e of entries) {
    if (x < e.minX || x > e.maxX || z < e.minZ || z > e.maxZ) continue;
    const { s, t } = toLocal(e.frame, x, z);
    if (s >= 0 && s <= e.layout.width && t >= -0.1 && t <= e.layout.depth) return e.frame.floorY + 0.015;
  }
  return undefined;
}
