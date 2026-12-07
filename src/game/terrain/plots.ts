// Building plots on the relief. Every solid footprint the city registers (shophouse units, plain
// blocks, landmarks, planters, stalls) becomes a level plot: its floor sits at its front-door
// height, the highest street level along the edge that faces the nearest road. A row of
// shophouses on a slope therefore steps down unit by unit, as the real rows on Ann Siang Hill
// and Club St do.
//
// Two lookups:
//  - a 1 m raster of plot ids (and of the nearest plot within PAD metres), for the bulk drape
//    of millions of vertices;
//  - exact point-in-polygon through a bucket grid, for gameplay queries (feet, wheels).
import { sampleGrid } from './heightfield';

type Ring = [number, number][];

interface Plot {
  ring: Ring;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** floor height (metres, game frame) */
  h: number;
  stamp: number;
}

const plots: Plot[] = [];
const pending: Ring[] = [];
let roadsRef: { p: [number, number][]; w: number }[] = [];
let finalized = false;

/** raster */
const R_MIN = -600;
const R_SIZE = 1200;
const R_RES = 1; // metres per cell
const RN = R_SIZE / R_RES;
let idGrid: Int32Array | null = null;
let nearGrid: Int32Array | null = null;
/** reach of the "near a plot" raster (overhangs, eaves, awnings, five-foot-way columns) */
export const PLOT_PAD = 3;

const BUCKET = 16;
const buckets = new Map<number, number[]>();
const bkey = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096);
let stampN = 0;

/** Queue a footprint (the city calls this for every solid it registers). */
export function registerPlotRing(ring: Ring) {
  if (!ring || ring.length < 3) return;
  if (finalized) addPlot(ring);
  else pending.push(ring);
}

export function setPlotRoads(roads: { p: [number, number][]; w: number }[]) {
  roadsRef = roads;
}

function pip(r: Ring, x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const xi = r[i][0], zi = r[i][1], xj = r[j][0], zj = r[j][1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** road segment grid for the front-door search */
let segGrid: Map<number, number[]> | null = null;
let segs: Float32Array | null = null;
const SEG_CELL = 20;
function buildSegGrid() {
  const list: number[] = [];
  for (const r of roadsRef) {
    for (let i = 0; i + 1 < r.p.length; i++) list.push(r.p[i][0], r.p[i][1], r.p[i + 1][0], r.p[i + 1][1], r.w || 6);
  }
  segs = new Float32Array(list);
  segGrid = new Map();
  for (let s = 0; s < segs.length / 5; s++) {
    const x0 = Math.min(segs[s * 5], segs[s * 5 + 2]) - 10, x1 = Math.max(segs[s * 5], segs[s * 5 + 2]) + 10;
    const z0 = Math.min(segs[s * 5 + 1], segs[s * 5 + 3]) - 10, z1 = Math.max(segs[s * 5 + 1], segs[s * 5 + 3]) + 10;
    for (let i = Math.floor(x0 / SEG_CELL); i <= Math.floor(x1 / SEG_CELL); i++)
      for (let j = Math.floor(z0 / SEG_CELL); j <= Math.floor(z1 / SEG_CELL); j++) {
        const k = bkey(i, j);
        let a = segGrid.get(k);
        if (!a) segGrid.set(k, (a = []));
        a.push(s);
      }
  }
}
/** distance from a point to the nearest carriageway edge (Infinity when no road within ~10 m of its cell) */
function roadEdgeDist(x: number, z: number): number {
  if (!segGrid || !segs) return Infinity;
  const a = segGrid.get(bkey(Math.floor(x / SEG_CELL), Math.floor(z / SEG_CELL)));
  if (!a) return Infinity;
  let best = Infinity;
  for (const s of a) {
    const ax = segs[s * 5], az = segs[s * 5 + 1], bx = segs[s * 5 + 2], bz = segs[s * 5 + 3];
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    const d = Math.hypot(ax + dx * t - x, az + dz * t - z) - segs[s * 5 + 4] / 2;
    if (d < best) best = d;
  }
  return best;
}

/**
 * Floor height of a footprint, at its front door. The front is the open edge (not a party wall
 * against another building) that best faces a road: nearest the carriageway, longest frontage.
 * The floor is the highest ground just outside that edge, so the five-foot way is never below the
 * footpath; along a falling street the low end steps up to it, and drape.ts carries the base of
 * the building down to the ground there (a plinth), as Chinatown's rows do.
 * A side or back door on another road (a corner, a back lane) may be up to BACK_STEP below the
 * ground outside it (a few steps down, common on Singapore's back lanes); where that road is
 * higher still, the floor rises to keep it within BACK_STEP. Edges facing open ground away from
 * any road (a hillside behind) may be cut into, as real buildings are.
 */
const ROAD_FACING = 6;
const BACK_STEP = 0.45;
function plotHeight(r: Ring, inOther: (x: number, z: number) => boolean): number {
  // orientation: this form of the shoelace sum is positive for a counter-clockwise ring
  let area = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) area += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  const ccw = area > 0;
  let bestScore = Infinity, frontH = NaN;
  let roadH = -Infinity, openH = -Infinity;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const L = Math.hypot(dx, dz);
    if (L < 0.8) continue;
    // outward normal
    let nx = dz / L, nz = -dx / L;
    if (!ccw) { nx = -nx; nz = -nz; }
    const n = Math.max(2, Math.min(60, Math.ceil(L / 1.5)));
    let hMax = -Infinity, dSum = 0, open = 0, roadMax = -Infinity;
    for (let k = 0; k <= n; k++) {
      const t = 0.02 + (0.96 * k) / n;
      const x = a[0] + dx * t + nx * 0.8, z = a[1] + dz * t + nz * 0.8;
      if (inOther(x, z)) continue;
      open++;
      const h = sampleGrid(x, z);
      if (h > hMax) hMax = h;
      const d = roadEdgeDist(x, z);
      dSum += Math.min(d, 30);
      if (d < ROAD_FACING && h > roadMax) roadMax = h;
    }
    if (hMax > openH) openH = hMax;
    if (roadMax > roadH) roadH = roadMax;
    if (open < (n + 1) * 0.5) continue;
    const score = dSum / open - Math.min(L, 12) * 0.05;
    if (score < bestScore) { bestScore = score; frontH = hMax; }
  }
  if (Number.isFinite(frontH)) return Number.isFinite(roadH) ? Math.max(frontH, roadH - BACK_STEP) : frontH;
  if (Number.isFinite(roadH)) return roadH;
  if (Number.isFinite(openH)) return openH;
  // fully enclosed (a courtyard block): the ground at its centroid
  let cx = 0, cz = 0;
  for (const p of r) { cx += p[0]; cz += p[1]; }
  return sampleGrid(cx / r.length, cz / r.length);
}

function addPlot(ring: Ring) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const idx = plots.length;
  const p: Plot = { ring, minX, maxX, minZ, maxZ, h: 0, stamp: 0 };
  plots.push(p);
  for (let i = Math.floor(minX / BUCKET); i <= Math.floor(maxX / BUCKET); i++)
    for (let j = Math.floor(minZ / BUCKET); j <= Math.floor(maxZ / BUCKET); j++) {
      const k = bkey(i, j);
      let a = buckets.get(k);
      if (!a) buckets.set(k, (a = []));
      a.push(idx);
    }
  return p;
}

/** exact plot under a point, or -1 */
export function plotIndexAt(x: number, z: number, skip = -1): number {
  const a = buckets.get(bkey(Math.floor(x / BUCKET), Math.floor(z / BUCKET)));
  if (!a) return -1;
  // smallest containing footprint wins (a planter inside a plaza outline, a stall in a hall)
  let best = -1, bestA = Infinity;
  for (const i of a) {
    if (i === skip) continue;
    const p = plots[i];
    if (x < p.minX || x > p.maxX || z < p.minZ || z > p.maxZ) continue;
    if (!pip(p.ring, x, z)) continue;
    const ar = (p.maxX - p.minX) * (p.maxZ - p.minZ);
    if (ar < bestA) { bestA = ar; best = i; }
  }
  return best;
}

function rasterize(id: number, r: Ring) {
  const g = idGrid!;
  const p = plots[id];
  const j0 = Math.max(0, Math.floor((p.minZ - R_MIN) / R_RES)), j1 = Math.min(RN - 1, Math.floor((p.maxZ - R_MIN) / R_RES));
  const xs: number[] = [];
  for (let j = j0; j <= j1; j++) {
    const z = R_MIN + (j + 0.5) * R_RES;
    xs.length = 0;
    for (let a = 0, b = r.length - 1; a < r.length; b = a++) {
      const za = r[a][1], zb = r[b][1];
      if (za > z !== zb > z) xs.push(r[a][0] + ((z - za) / (zb - za)) * (r[b][0] - r[a][0]));
    }
    xs.sort((u, v) => u - v);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const i0 = Math.max(0, Math.ceil((xs[k] - R_MIN) / R_RES - 0.5)), i1 = Math.min(RN - 1, Math.floor((xs[k + 1] - R_MIN) / R_RES - 0.5));
      for (let i = i0; i <= i1; i++) {
        const o = j * RN + i;
        const cur = g[o];
        // smaller footprint wins where two overlap
        if (cur < 0) g[o] = id;
        else {
          const c = plots[cur];
          if ((p.maxX - p.minX) * (p.maxZ - p.minZ) < (c.maxX - c.minX) * (c.maxZ - c.minZ)) g[o] = id;
        }
      }
    }
  }
}

/**
 * Compute every plot's floor and the rasters. Call once the relief has loaded and every solid has
 * been registered; later registrations are added (and rasterised) as they come.
 */
export function finalizePlots() {
  if (!finalized) {
    for (const r of pending) addPlot(r);
    pending.length = 0;
  }
  buildSegGrid();
  const inOther = (self: number) => (x: number, z: number) => plotIndexAt(x, z, self) >= 0;
  for (let i = 0; i < plots.length; i++) plots[i].h = plotHeight(plots[i].ring, inOther(i));
  idGrid = new Int32Array(RN * RN).fill(-1);
  for (let i = 0; i < plots.length; i++) rasterize(i, plots[i].ring);
  // nearest plot within PLOT_PAD (two-pass chamfer on squared distance to the cell of the plot)
  const near = new Int32Array(RN * RN).fill(-1);
  const dist = new Float32Array(RN * RN).fill(1e9);
  for (let o = 0; o < RN * RN; o++) if (idGrid[o] >= 0) { near[o] = idGrid[o]; dist[o] = 0; }
  const relax = (o: number, q: number, w: number) => {
    if (near[q] >= 0 && dist[q] + w < dist[o]) { dist[o] = dist[q] + w; near[o] = near[q]; }
  };
  const D = Math.SQRT2;
  for (let j = 0; j < RN; j++)
    for (let i = 0; i < RN; i++) {
      const o = j * RN + i;
      if (i > 0) relax(o, o - 1, 1);
      if (j > 0) {
        relax(o, o - RN, 1);
        if (i > 0) relax(o, o - RN - 1, D);
        if (i < RN - 1) relax(o, o - RN + 1, D);
      }
    }
  for (let j = RN - 1; j >= 0; j--)
    for (let i = RN - 1; i >= 0; i--) {
      const o = j * RN + i;
      if (i < RN - 1) relax(o, o + 1, 1);
      if (j < RN - 1) {
        relax(o, o + RN, 1);
        if (i < RN - 1) relax(o, o + RN + 1, D);
        if (i > 0) relax(o, o + RN - 1, D);
      }
    }
  for (let o = 0; o < RN * RN; o++) if (dist[o] > PLOT_PAD / R_RES) near[o] = -1;
  nearGrid = near;
  finalized = true;
}

export function plotsFinalized() {
  return finalized;
}

export function plotCount() {
  return plots.length;
}

export function plotFloor(i: number): number {
  return plots[i].h;
}

/** raster plot id under a point (-1 none) */
export function plotRasterAt(x: number, z: number): number {
  if (!idGrid) return -1;
  const i = Math.floor((x - R_MIN) / R_RES), j = Math.floor((z - R_MIN) / R_RES);
  if (i < 0 || j < 0 || i >= RN || j >= RN) return -1;
  return idGrid[j * RN + i];
}

/** raster: nearest plot within PLOT_PAD (-1 none) */
export function plotNearAt(x: number, z: number): number {
  if (!nearGrid) return -1;
  const i = Math.floor((x - R_MIN) / R_RES), j = Math.floor((z - R_MIN) / R_RES);
  if (i < 0 || j < 0 || i >= RN || j >= RN) return -1;
  return nearGrid[j * RN + i];
}

/** for the audit / debug overlay */
export function plotRings(): { ring: Ring; h: number }[] {
  return plots.map((p) => ({ ring: p.ring, h: p.h }));
}

void stampN;
