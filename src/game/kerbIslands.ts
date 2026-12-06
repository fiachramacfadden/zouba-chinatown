// Kerbed traffic islands from the LTA kerb lines (closed kerb loops) that the kerb-fitted
// carriageways (kerbFit.ts) used to pave over. Each restored island is cut back out of the
// carriageway (streetscape.ts), kerbed, and either planted (greenery.ts) or left paved with its
// surveyed signs, lamps and bollards standing on it (ltaFurniture.ts).

export type XZ = [number, number];
export type IslandBed = 'median' | 'lawn' | 'shrubs';

export interface KerbIsland {
  /** the closed LTA kerb line */
  ring: XZ[];
  /**
   * planting (greenery.ts), none for a plain paved island, refuge or divider: 'median' kerbed
   * clipped-shrub beds sliced across the island (wider ends stay paved), 'lawn' grass kerb to
   * kerb, 'shrubs' a mixed shrub bed kerb to kerb
   */
  bed?: IslandBed;
  /** 'median' beds: widest slice still planted */
  maxBed: number;
  /** centroid and long axis (unit), with the extent along it */
  cx: number;
  cz: number;
  tx: number;
  tz: number;
  u0: number;
  u1: number;
  /** widest kerb-to-kerb width across the long axis */
  w: number;
}

export function inRing(r: XZ[], x: number, z: number) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i], [xj, zj] = r[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** distance from a point to the ring's edge */
export function ringEdgeDist(r: XZ[], x: number, z: number) {
  let best = Infinity;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, az] = r[j], [bx, bz] = r[i];
    const dx = bx - ax, dz = bz - az;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}

export function kerbIsland(ring: XZ[], bed?: IslandBed, maxBed = 5): KerbIsland {
  const n = ring.length;
  let cx = 0, cz = 0;
  for (const [x, z] of ring) {
    cx += x / n;
    cz += z / n;
  }
  let sxx = 0, szz = 0, sxz = 0;
  for (const [x, z] of ring) {
    sxx += (x - cx) ** 2;
    szz += (z - cz) ** 2;
    sxz += (x - cx) * (z - cz);
  }
  const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz);
  const tx = Math.cos(ang), tz = Math.sin(ang);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of ring) {
    const u = (x - cx) * tx + (z - cz) * tz, v = -(x - cx) * tz + (z - cz) * tx;
    u0 = Math.min(u0, u);
    u1 = Math.max(u1, u);
    v0 = Math.min(v0, v);
    v1 = Math.max(v1, v);
  }
  return { ring, bed, maxBed, cx, cz, tx, tz, u0, u1, w: v1 - v0 };
}

/**
 * Where a surveyed post or bollard by an island stands on it: kept where it is when that is on the
 * island at least `margin` in from the kerb, otherwise moved in towards the island's long axis.
 * Null when the point is not on (or within `reach` of) any island.
 */
export function islandSpot(islands: KerbIsland[], x: number, z: number, margin: number, reach = 1.2): XZ | null {
  for (const isl of islands) {
    const inside = inRing(isl.ring, x, z);
    if (!inside && ringEdgeDist(isl.ring, x, z) > reach) continue;
    const m = Math.min(margin, isl.w / 2 - 0.02);
    if (inside && ringEdgeDist(isl.ring, x, z) >= m) return [x, z];
    // target: the nearest point of the long axis, kept clear of the noses
    const u = Math.max(isl.u0 + m + 0.1, Math.min(isl.u1 - m - 0.1, (x - isl.cx) * isl.tx + (z - isl.cz) * isl.tz));
    const ax = isl.cx + isl.tx * u, az = isl.cz + isl.tz * u;
    const d = Math.hypot(ax - x, az - z);
    for (let s = 0; s <= d + 1e-6; s += 0.05) {
      const px = x + ((ax - x) * s) / (d || 1), pz = z + ((az - z) * s) / (d || 1);
      if (inRing(isl.ring, px, pz) && ringEdgeDist(isl.ring, px, pz) >= m - 1e-3) return [px, pz];
    }
    if (inRing(isl.ring, ax, az)) return [ax, az];
  }
  return null;
}

/** the ring moved in by d (mitred, the mitre capped at 2d): the bed inside the kerb stones */
export function insetRing(ring: XZ[], d: number): XZ[] {
  const r: XZ[] = [];
  for (const p of ring) if (!r.length || Math.hypot(p[0] - r[r.length - 1][0], p[1] - r[r.length - 1][1]) > 0.02) r.push(p);
  if (r.length > 2 && Math.hypot(r[0][0] - r[r.length - 1][0], r[0][1] - r[r.length - 1][1]) < 0.02) r.pop();
  const n = r.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = r[i], b = r[(i + 1) % n];
    area += a[0] * b[1] - b[0] * a[1];
  }
  // inward normal of edge a->b: left of it for a counter-clockwise ring (x right, z up)
  const s = area > 0 ? 1 : -1;
  const nrm = (a: XZ, b: XZ): XZ => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(-(b[1] - a[1]) / l) * s, ((b[0] - a[0]) / l) * s];
  };
  const out: XZ[] = [];
  for (let i = 0; i < n; i++) {
    const p = r[(i + n - 1) % n], c = r[i], q = r[(i + 1) % n];
    const n1 = nrm(p, c), n2 = nrm(c, q);
    let mx = n1[0] + n2[0], mz = n1[1] + n2[1];
    const ml = Math.hypot(mx, mz) || 1;
    mx /= ml;
    mz /= ml;
    const k = Math.min(2 * d, d / Math.max(0.2, mx * n1[0] + mz * n1[1]));
    out.push([c[0] + mx * k, c[1] + mz * k]);
  }
  return out;
}
