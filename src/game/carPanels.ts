// Panel cutter for the lofted car bodies (carBody.ts).
//
// The loft is one smooth skin. A real car is pressed panels with gaps between them, glass set into rubber, and lamp
// units sunk behind clear covers. This meshes the same skin again and cuts it along outlines given as signed
// distance fields over the body's charts (side view, the belt chart that wraps the nose and tail, plan view):
//   - a window: the skin inside the outline becomes a tinted pane a few millimetres below the body, with a seal
//     wall round it and a second inner face (glass with thickness);
//   - a lamp or opening: the skin inside becomes a clear cover (or nothing), with a tub behind it to build in;
//   - a shut line: a band a few millimetres wide is taken out and replaced by a channel with walls and a floor.
// Cells the outlines pass through are split as a quadtree down to each feature's own resolution, then clipped;
// every vertex stays on the base grid's bilinear patches, so cut and uncut cells meet without cracks.
import * as THREE from 'three';
import { TA, TB, UNDER_T, uOfZ, type BodyShape } from './carBody';

/** A point of the right half of the skin (x >= 0) with its chart coordinates. */
export interface SurfPt {
  z: number;
  t: number;
  x: number;
  y: number;
  /** Fore-aft position after the nose / tail rake (what a side view shows). */
  zd: number;
  /** Arc length round the beltline from the nose centre (the belt chart's first coordinate). */
  a: number;
}

export type Tint = [number, number, number, number];

export interface Inside {
  /** A pane this far below the skin; `inner` adds the cabin-side face that much further in. */
  glass?: { depth: number; tint: Tint; inner?: number };
  /** The skin itself, sunk this far; `uv` gives it one flat texel (a swatch) instead of its own artwork. */
  floor?: { depth: number; uv?: [number, number] };
  /** A wall down from the cut edge. */
  wall?: { depth: number; uv?: [number, number] };
}

export interface PanelFeature {
  name: string;
  /** Signed distance in metres, negative inside (for a band: signed distance to the centre line). */
  sd(p: SurfPt): number;
  /** Bands only: how far past either end of the line the point is (positive = past). */
  end?(p: SurfPt): number;
  /** Bands only: half the gap. */
  half?: number;
  /** Quick reject box on the skin (station z and height y). */
  z0: number;
  z1: number;
  y0: number;
  y1: number;
  /** One side only (+1 = the car's left, +x). */
  side?: 1 | -1;
  /** Only the roof / bonnet segment, or only the body side. */
  where?: 'top' | 'side';
  /** Finest cell edge along the cut. */
  res: number;
  /** How far (m) the outline may bend inside a cell before the cell is split (default 1.2 mm). */
  tol?: number;
  inside: Inside;
}

// ---------------------------------------------------------------- outlines and distance fields

export type P2 = [number, number];

/** Catmull-Rom through the points, flattened (the same curve the artwork's smooth paths draw). */
export function flatten(pts: P2[], close: boolean, n = 6): P2[] {
  const m = pts.length;
  const P = (i: number) => pts[close ? (i + m) % m : Math.max(0, Math.min(m - 1, i))];
  const out: P2[] = [];
  const segs = close ? m : m - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const c1: P2 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: P2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    for (let k = 0; k < n; k++) {
      const s = k / n, r = 1 - s;
      out.push([
        r * r * r * p1[0] + 3 * r * r * s * c1[0] + 3 * r * s * s * c2[0] + s * s * s * p2[0],
        r * r * r * p1[1] + 3 * r * r * s * c1[1] + 3 * r * s * s * c2[1] + s * s * s * p2[1],
      ]);
    }
  }
  if (!close) out.push(pts[m - 1]);
  return out;
}

/** Signed distance to a closed polygon (negative inside). */
export function polySD(poly: P2[]) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of poly) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const n = poly.length;
  const f = (x: number, y: number) => {
    // well outside the box: the distance to the box is a safe lower bound
    const bx = Math.max(x0 - x, x - x1), by = Math.max(y0 - y, y - y1);
    if (bx > 0.12 || by > 0.12) return Math.hypot(Math.max(bx, 0), Math.max(by, 0));
    let d2 = Infinity, inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = poly[j][0], ay = poly[j][1], bx2 = poly[i][0], by2 = poly[i][1];
      const ex = bx2 - ax, ey = by2 - ay;
      const wx = x - ax, wy = y - ay;
      const k = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-12)));
      const dx = wx - ex * k, dy = wy - ey * k;
      d2 = Math.min(d2, dx * dx + dy * dy);
      if ((ay > y) !== (by2 > y) && x < ax + ((y - ay) / (by2 - ay)) * ex) inside = !inside;
    }
    return inside ? -Math.sqrt(d2) : Math.sqrt(d2);
  };
  return Object.assign(f, { box: [x0, x1, y0, y1] as [number, number, number, number] });
}

/**
 * An open line: `s` is the signed distance to it (its end segments carried on straight, so the sign holds
 * everywhere), `e` how far past either end a point lies.
 */
export function lineSD(line: P2[]) {
  const n = line.length;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of line) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const t0: P2 = [line[1][0] - line[0][0], line[1][1] - line[0][1]];
  const l0 = Math.hypot(t0[0], t0[1]) || 1;
  const t1: P2 = [line[n - 1][0] - line[n - 2][0], line[n - 1][1] - line[n - 2][1]];
  const l1 = Math.hypot(t1[0], t1[1]) || 1;
  const s = (x: number, y: number) => {
    const bx = Math.max(x0 - x, x - x1), by = Math.max(y0 - y, y - y1);
    if (bx > 0.12 || by > 0.12) return Math.hypot(Math.max(bx, 0), Math.max(by, 0));
    let d2 = Infinity, sign = 1;
    for (let i = 0; i < n - 1; i++) {
      const ax = line[i][0], ay = line[i][1];
      const ex = line[i + 1][0] - ax, ey = line[i + 1][1] - ay;
      const wx = x - ax, wy = y - ay;
      let k = (wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-12);
      // the first and last segments run on past the ends
      if (!(i === 0 && k < 0) && !(i === n - 2 && k > 1)) k = Math.max(0, Math.min(1, k));
      const dx = wx - ex * k, dy = wy - ey * k;
      const dd = dx * dx + dy * dy;
      if (dd < d2) {
        d2 = dd;
        sign = ex * wy - ey * wx >= 0 ? 1 : -1;
      }
    }
    return sign * Math.sqrt(d2);
  };
  const e = (x: number, y: number) => Math.max(-((x - line[0][0]) * t0[0] + (y - line[0][1]) * t0[1]) / l0, ((x - line[n - 1][0]) * t1[0] + (y - line[n - 1][1]) * t1[1]) / l1);
  return { s, e, box: [x0, x1, y0, y1] as [number, number, number, number] };
}

/** Intersection of half-spaces (each d <= 0 inside) with the corners rounded to radius r. */
export function roundMax(r: number, ...ds: number[]) {
  let m = -Infinity, q = 0;
  for (const d of ds) {
    if (d > m) m = d;
    const k = d + r;
    if (k > 0) q += k * k;
  }
  return Math.min(m, 0) > -r ? Math.sqrt(q) - r : m;
}

// ---------------------------------------------------------------- the surface

/** Station z values a fixed distance apart round the beltline (closer near the nose and tail), with every wheel arch traced. */
export function panelStations(shape: BodyShape, step = 0.052, endStep = 0.034, endLen = 0.95) {
  const { zMin, zMax, axles, archR } = shape.spec;
  const len = shape.beltLen;
  const zOfA = (a: number) => {
    let lo = zMin, hi = zMax;
    for (let i = 0; i < 44; i++) {
      const mid = (lo + hi) / 2;
      if (shape.beltS(mid) > a) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const raw: { z: number; arch: boolean }[] = [];
  for (let a = 0; a < len; ) {
    raw.push({ z: a === 0 ? zMax : zOfA(a), arch: false });
    a += a < endLen || a > len - endLen - step ? endStep : step;
  }
  raw.push({ z: zMin, arch: false });
  for (const ax of axles) for (let k = 0; k <= 14; k++) raw.push({ z: ax + archR * Math.cos((Math.PI * k) / 14), arch: true });
  raw.sort((p, q) => q.z - p.z);
  // an arch point beats a regular station crowding it
  const kept: { z: number; arch: boolean }[] = [];
  for (const s of raw) {
    const last = kept[kept.length - 1];
    if (last && last.z - s.z < 0.016 && s.z > zMin + 0.3 && s.z < zMax - 0.3) {
      if (s.arch && !last.arch) kept[kept.length - 1] = s;
      else if (!s.arch || last.arch) continue;
      else kept.push(s);
      continue;
    }
    kept.push(s);
  }
  return kept.map((s) => s.z);
}

export interface Located {
  pos: THREE.Vector3;
  normal: THREE.Vector3;
  z: number;
  t: number;
}

/** Point and outward normal of the skin at (z, t) on one side. */
export function skinPoint(shape: BodyShape, z: number, t: number, side: 1 | -1 = 1): Located {
  const spec = shape.spec;
  const pt = { x: 0, y: 0 };
  const P = (zz: number, tt: number) => {
    shape.point(shape.section(zz), tt, pt);
    return new THREE.Vector3(pt.x, pt.y, zz + (spec.deform ? spec.deform(zz, pt.y) : 0));
  };
  const hz = 0.004, ht = 0.004;
  const z0 = Math.max(spec.zMin, z - hz), z1 = Math.min(spec.zMax, z + hz);
  const ta = Math.max(0, t - ht), tb = Math.min(TB, t + ht);
  const p = P(z, t);
  const dt = P(z, tb).sub(P(z, ta)), dzv = P(z0, t).sub(P(z1, t));
  // dP/dz x dP/dt points out of the right half everywhere (dzv runs the other way)
  const nrm = new THREE.Vector3().crossVectors(dt, dzv);
  if (nrm.lengthSq() < 1e-14) nrm.set(0, 0, z > 0 ? 1 : -1);
  nrm.normalize();
  p.x *= side;
  nrm.x *= side;
  return { pos: p, normal: nrm, z, t };
}

/** Find the skin point a side view shows at (zd, y): station z by undoing the rake, t from the height. */
export function locateSide(shape: BodyShape, zd: number, y: number, side: 1 | -1 = 1): Located {
  const spec = shape.spec;
  let z = zd;
  for (let i = 0; i < 4; i++) z = Math.max(spec.zMin, Math.min(spec.zMax, zd - (spec.deform ? spec.deform(z, y) : 0)));
  return skinPoint(shape, z, tOfY(shape, z, y), side);
}

/** Find the skin point at belt-chart (a, y). */
export function locateBelt(shape: BodyShape, a: number, y: number, side: 1 | -1 = 1): Located {
  const spec = shape.spec;
  let lo = spec.zMin, hi = spec.zMax;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (shape.beltS(mid) > a) lo = mid;
    else hi = mid;
  }
  const z = (lo + hi) / 2;
  return skinPoint(shape, z, tOfY(shape, z, y), side);
}

/** Find the skin point of the roof / bonnet above plan position (x, zd), x >= 0. */
export function locateTop(shape: BodyShape, x: number, zd: number, side: 1 | -1 = 1): Located {
  const spec = shape.spec;
  const pt = { x: 0, y: 0 };
  let z = zd, t = 0;
  for (let i = 0; i < 5; i++) {
    const s = shape.section(z);
    let lo = 0, hi = TA;
    for (let k = 0; k < 30; k++) {
      const mid = (lo + hi) / 2;
      shape.point(s, mid, pt);
      if (pt.x < x) lo = mid;
      else hi = mid;
    }
    t = (lo + hi) / 2;
    shape.point(s, t, pt);
    z = Math.max(spec.zMin, Math.min(spec.zMax, zd - (spec.deform ? spec.deform(z, pt.y) : 0)));
  }
  return skinPoint(shape, z, t, side);
}

/** Parameter t of the point of section z at height y (the side below the belt, the top segment above it). */
export function tOfY(shape: BodyShape, z: number, y: number) {
  const s = shape.section(z);
  if (y <= s.yB) return TA + (TB - TA) * Math.min(1, (s.yB - y) / Math.max(1e-5, s.yB - s.yEnd));
  const pt = { x: 0, y: 0 };
  let lo = 0, hi = TA;
  for (let k = 0; k < 30; k++) {
    const mid = (lo + hi) / 2;
    shape.point(s, mid, pt);
    if (pt.y > y) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * A flat outline (chart coordinates) laid on the skin as triangles, `off` metres proud (negative = sunk).
 * `locate` is one of the locate* functions bound to a shape and side. Long edges are split first so the
 * piece follows the curve.
 */
export function drape(outline: P2[], locate: (a: number, b: number) => Located, off: number, maxEdge = 0.03) {
  const pts: P2[] = [];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / maxEdge));
    for (let k = 0; k < n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  const v2 = pts.map(([a, b]) => new THREE.Vector2(a, b));
  const tris = THREE.ShapeUtils.triangulateShape(v2, []);
  const loc = pts.map(([a, b]) => locate(a, b));
  const pos: number[] = [], nor: number[] = [];
  const flip = THREE.ShapeUtils.isClockWise(v2);
  for (const tri of tris) {
    const order = flip ? [tri[0], tri[2], tri[1]] : tri;
    const P = order.map((i) => loc[i].pos.clone().addScaledVector(loc[i].normal, off));
    // face the way the skin faces
    const fn = new THREE.Vector3().crossVectors(P[1].clone().sub(P[0]), P[2].clone().sub(P[0]));
    const want = loc[order[0]].normal;
    const ord = fn.dot(want) >= 0 ? [0, 1, 2] : [0, 2, 1];
    for (const k of ord) {
      pos.push(P[k].x, P[k].y, P[k].z);
      const nn = loc[order[k]].normal;
      nor.push(nn.x, nn.y, nn.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

// ---------------------------------------------------------------- the cutter

export interface PanelMesh {
  /** The painted skin with its cuts, walls and sunk floors (position, normal, uv on the baked body maps). */
  body: THREE.BufferGeometry;
  /** Panes and clear covers (position, normal, rgba colour = tint and opacity). */
  glass: THREE.BufferGeometry;
}

interface V {
  u: number;
  v: number;
  /** created by the cut being made (scratch) */
  cut: number;
}

/**
 * Mesh the skin on stations `zs` and rows (top, side), cutting it along `features` (earlier features win where
 * they overlap).
 */
export function panelMesh(shape: BodyShape, zs: number[], rows: [number, number], features: PanelFeature[]): PanelMesh {
  const spec = shape.spec;
  const [nA, nB] = rows;
  const ts: number[] = [];
  for (let i = 0; i < nA; i++) ts.push((TA * i) / nA);
  for (let i = 0; i <= nB; i++) ts.push(TA + ((TB - TA) * i) / nB);
  ts.push(1);
  const nt = ts.length, nz = zs.length;
  // base grid, right half: x y zd nx ny nz a
  const G = new Float32Array(nz * nt * 7);
  const pt = { x: 0, y: 0 };
  const P = (z: number, t: number, o: number, arr: Float32Array | number[]) => {
    shape.point(shape.section(z), t, pt);
    arr[o] = pt.x;
    arr[o + 1] = pt.y;
    arr[o + 2] = z + (spec.deform ? spec.deform(z, pt.y) : 0);
  };
  const a3 = [0, 0, 0], b3 = [0, 0, 0], c3 = [0, 0, 0], d3 = [0, 0, 0];
  for (let i = 0; i < nz; i++) {
    const z = zs[i];
    const aBelt = shape.beltS(z);
    for (let j = 0; j < nt; j++) {
      const t = ts[j], o = (i * nt + j) * 7;
      P(z, t, o, G);
      // normal by differences, one-sided at the breaks (belt, sill) so each segment keeps its own
      const hz = 0.004;
      const tl = j === nt - 1 ? t - 0.02 : t <= TA + 1e-9 ? Math.max(0, t - 0.004) : Math.max(TA, t - 0.004);
      const th = j === nt - 1 ? t : t < TA - 1e-9 ? Math.min(TA, t + 0.004) : Math.min(TB, t + 0.004);
      P(Math.min(spec.zMax, z + hz), t, 0, a3);
      P(Math.max(spec.zMin, z - hz), t, 0, b3);
      P(z, tl, 0, c3);
      P(z, th, 0, d3);
      const zx = b3[0] - a3[0], zy = b3[1] - a3[1], zz = b3[2] - a3[2];
      const tx = d3[0] - c3[0], ty = d3[1] - c3[1], tz = d3[2] - c3[2];
      // (zx, zy, zz) runs toward the tail, so t x z points out of the right half
      let nx = ty * zz - tz * zy, ny = tz * zx - tx * zz, nzz = tx * zy - ty * zx;
      let l = Math.hypot(nx, ny, nzz);
      if (l < 1e-12) {
        nx = 0; ny = 0; nzz = z > 0 ? 1 : -1; l = 1;
      }
      nx /= l; ny /= l; nzz /= l;
      if (j === nt - 1) {
        nx = 0; ny = -1; nzz = 0;
      }
      G[o + 3] = nx; G[o + 4] = ny; G[o + 5] = nzz;
      G[o + 6] = aBelt;
    }
  }
  const body = { pos: [] as number[], nor: [] as number[], uv: [] as number[] };
  const glass = { pos: [] as number[], nor: [] as number[], col: [] as number[] };

  // current base cell
  let o00 = 0, o01 = 0, o10 = 0, o11 = 0, zA = 0, zB = 0, tA = 0, tB = 0, uA = 0, uB = 0, side: 1 | -1 = 1;
  const sp: SurfPt = { z: 0, t: 0, x: 0, y: 0, zd: 0, a: 0 };
  const lerp = (k: number, u: number, v: number) => (G[o00 + k] * (1 - u) + G[o10 + k] * u) * (1 - v) + (G[o01 + k] * (1 - u) + G[o11 + k] * u) * v;
  const surf = (u: number, v: number) => {
    sp.z = zA + (zB - zA) * u;
    sp.t = tA + (tB - tA) * v;
    sp.x = lerp(0, u, v);
    sp.y = lerp(1, u, v);
    sp.zd = lerp(2, u, v);
    sp.a = lerp(6, u, v);
    return sp;
  };
  const tmpP = [0, 0, 0], tmpN = [0, 0, 0];
  const at = (u: number, v: number, depth: number) => {
    let nx = lerp(3, u, v), ny = lerp(4, u, v), nz2 = lerp(5, u, v);
    const l = Math.hypot(nx, ny, nz2) || 1;
    nx /= l; ny /= l; nz2 /= l;
    tmpP[0] = (lerp(0, u, v) - nx * depth) * side;
    tmpP[1] = lerp(1, u, v) - ny * depth;
    tmpP[2] = lerp(2, u, v) - nz2 * depth;
    tmpN[0] = nx * side; tmpN[1] = ny; tmpN[2] = nz2;
  };
  const uvOf = (u: number, v: number, out: number[]) => {
    const t = Math.min(tA + (tB - tA) * v, UNDER_T);
    out.push(uA + (uB - uA) * u, side > 0 ? t * 0.5 : 0.5 + t * 0.5);
  };
  /** One triangle of the skin (or a sunk floor); winding is flipped on the mirrored half. */
  const triBody = (p: V[], i0: number, i1: number, i2: number, depth: number, uv?: [number, number], flipN = false) => {
    const order = (side > 0) !== flipN ? [i0, i1, i2] : [i0, i2, i1];
    for (const i of order) {
      at(p[i].u, p[i].v, depth);
      body.pos.push(tmpP[0], tmpP[1], tmpP[2]);
      if (flipN) body.nor.push(-tmpN[0], -tmpN[1], -tmpN[2]);
      else body.nor.push(tmpN[0], tmpN[1], tmpN[2]);
      if (uv) body.uv.push(uv[0], uv[1]);
      else uvOf(p[i].u, p[i].v, body.uv);
    }
  };
  const triGlass = (p: V[], i0: number, i1: number, i2: number, depth: number, tint: Tint, inward: boolean) => {
    const order = (side > 0) !== inward ? [i0, i1, i2] : [i0, i2, i1];
    for (const i of order) {
      at(p[i].u, p[i].v, depth);
      glass.pos.push(tmpP[0], tmpP[1], tmpP[2]);
      if (inward) glass.nor.push(-tmpN[0], -tmpN[1], -tmpN[2]);
      else glass.nor.push(tmpN[0], tmpN[1], tmpN[2]);
      glass.col.push(tint[0], tint[1], tint[2], tint[3]);
    }
  };
  const emitBody = (p: V[]) => {
    for (let k = 1; k + 1 < p.length; k++) triBody(p, 0, k, k + 1, 0);
  };
  const emitInside = (p: V[], ins: Inside) => {
    if (p.length < 3) return;
    for (let k = 1; k + 1 < p.length; k++) {
      if (ins.glass) {
        triGlass(p, 0, k, k + 1, ins.glass.depth, ins.glass.tint, false);
        if (ins.glass.inner) triGlass(p, 0, k, k + 1, ins.glass.depth + ins.glass.inner, ins.glass.tint, true);
      }
      if (ins.floor) triBody(p, 0, k, k + 1, ins.floor.depth, ins.floor.uv);
    }
  };
  /** Wall down from the edge p -> q (in the winding of the polygon that keeps the skin), facing the cut. */
  const wallN = [0, 0, 0];
  const emitWall = (p: V, q: V, w: NonNullable<Inside['wall']>) => {
    at(p.u, p.v, 0);
    const P0 = [tmpP[0], tmpP[1], tmpP[2]];
    at(p.u, p.v, w.depth);
    const P1 = [tmpP[0], tmpP[1], tmpP[2]];
    at(q.u, q.v, 0);
    const Q0 = [tmpP[0], tmpP[1], tmpP[2]];
    at(q.u, q.v, w.depth);
    const Q1 = [tmpP[0], tmpP[1], tmpP[2]];
    const tri = side > 0 ? [P0, Q1, Q0, P0, P1, Q1] : [P0, Q0, Q1, P0, Q1, P1];
    // flat normal of the wall
    const ex = tri[1][0] - tri[0][0], ey = tri[1][1] - tri[0][1], ez = tri[1][2] - tri[0][2];
    const fx = tri[2][0] - tri[0][0], fy = tri[2][1] - tri[0][1], fz = tri[2][2] - tri[0][2];
    wallN[0] = ey * fz - ez * fy; wallN[1] = ez * fx - ex * fz; wallN[2] = ex * fy - ey * fx;
    const l = Math.hypot(wallN[0], wallN[1], wallN[2]);
    if (l < 1e-12) return;
    const uvs = [p, q, q, p, p, q];
    for (let k = 0; k < 6; k++) {
      body.pos.push(tri[k][0], tri[k][1], tri[k][2]);
      body.nor.push(wallN[0] / l, wallN[1] / l, wallN[2] / l);
      if (w.uv) body.uv.push(w.uv[0], w.uv[1]);
      else uvOf(uvs[k].u, uvs[k].v, body.uv);
    }
  };
  /** Split a polygon by a field (values at its vertices): the part where it is positive, the rest, and the cut edges of each. */
  const split = (p: V[], val: number[], f: (u: number, v: number) => number) => {
    const pos: V[] = [], neg: V[] = [];
    const n = p.length;
    let anyP = false, anyN = false;
    for (const x of val) {
      if (x > 0) anyP = true;
      else anyN = true;
    }
    if (!anyN) return { pos: p, neg, cut: false };
    if (!anyP) return { pos, neg: p, cut: false };
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n];
      const fa = val[i], fb = val[(i + 1) % n];
      if (fa > 0) pos.push(a);
      else neg.push(a);
      if (fa > 0 !== fb > 0) {
        let k = fa / (fa - fb);
        // one secant step on the true field
        const fm = f(a.u + (b.u - a.u) * k, a.v + (b.v - a.v) * k);
        if (Math.abs(fm) > 1e-6) {
          const k2 = fm > 0 === fa > 0 ? k + ((1 - k) * fm) / (fm - fb) : (k * fa) / (fa - fm);
          if (k2 > 0 && k2 < 1) k = k2;
        }
        k = Math.max(1e-4, Math.min(1 - 1e-4, k));
        const c: V = { u: a.u + (b.u - a.u) * k, v: a.v + (b.v - a.v) * k, cut: fa > 0 ? 1 : 2 }; // 1 = leaving the positive side
        pos.push(c);
        neg.push(c);
      }
    }
    return { pos, neg, cut: true };
  };
  /** Cut edges of a split's positive polygon (leave -> re-enter) or negative polygon (enter -> leave). */
  const cutEdges = (p: V[], positive: boolean, each: (a: V, b: V) => void) => {
    const n = p.length;
    for (let i = 0; i < n; i++) {
      const a = p[i], b = p[(i + 1) % n];
      if (positive ? a.cut === 1 && b.cut === 2 : a.cut === 2 && b.cut === 1) each(a, b);
    }
  };
  const clear = (p: V[]) => {
    for (const v of p) v.cut = 0;
  };

  const leaf = (u0: number, v0: number, u1: number, v1: number, feats: PanelFeature[]) => {
    let polys: V[][] = [[{ u: u0, v: v0, cut: 0 }, { u: u0, v: v1, cut: 0 }, { u: u1, v: v1, cut: 0 }, { u: u1, v: v0, cut: 0 }]];
    for (const F of feats) {
      const next: V[][] = [];
      const f = (u: number, v: number) => F.sd(surf(u, v));
      for (const p0 of polys) {
        let p = p0;
        if (F.half !== undefined) {
          if (F.end) {
            // the part past the line's ends is left alone
            const fe = (u: number, v: number) => F.end!(surf(u, v));
            const se = split(p, p.map((q) => fe(q.u, q.v)), fe);
            if (se.pos.length >= 3) next.push(se.pos);
            clear(se.pos); clear(se.neg);
            p = se.neg;
            if (p.length < 3) continue;
          }
          const h = F.half;
          const fa = (u: number, v: number) => f(u, v) - h;
          const sa = split(p, p.map((q) => fa(q.u, q.v)), fa);
          if (sa.cut && F.inside.wall) cutEdges(sa.pos, true, (a, b) => emitWall(a, b, F.inside.wall!));
          clear(sa.pos); clear(sa.neg);
          if (sa.pos.length >= 3) next.push(sa.pos);
          if (sa.neg.length < 3) continue;
          const fb = (u: number, v: number) => f(u, v) + h;
          const sb = split(sa.neg, sa.neg.map((q) => fb(q.u, q.v)), fb);
          if (sb.cut && F.inside.wall) cutEdges(sb.neg, false, (a, b) => emitWall(a, b, F.inside.wall!));
          clear(sb.pos); clear(sb.neg);
          emitInside(sb.pos, F.inside);
          if (sb.neg.length >= 3) next.push(sb.neg);
        } else {
          const s = split(p, p.map((q) => f(q.u, q.v)), f);
          if (s.cut && F.inside.wall) cutEdges(s.pos, true, (a, b) => emitWall(a, b, F.inside.wall!));
          clear(s.pos); clear(s.neg);
          if (s.pos.length >= 3) next.push(s.pos);
          emitInside(s.neg, F.inside);
        }
      }
      polys = next;
      if (!polys.length) return;
    }
    for (const p of polys) emitBody(p);
  };

  const quad: V[] = [{ u: 0, v: 0, cut: 0 }, { u: 0, v: 0, cut: 0 }, { u: 0, v: 0, cut: 0 }, { u: 0, v: 0, cut: 0 }];
  const setQuad = (u0: number, v0: number, u1: number, v1: number) => {
    // outward winding on the right half: down the section first, then along the body
    quad[0].u = u0; quad[0].v = v0; quad[1].u = u0; quad[1].v = v1; quad[2].u = u1; quad[2].v = v1; quad[3].u = u1; quad[3].v = v0;
    return quad;
  };
  const sdc = [0, 0, 0, 0];
  const rec = (u0: number, v0: number, u1: number, v1: number, feats: PanelFeature[], sizeU: number, sizeV: number, depth: number) => {
    if (!feats.length) return emitBody(setQuad(u0, v0, u1, v1));
    const r = Math.hypot(sizeU, sizeV) * 0.62;
    const um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
    const keep: PanelFeature[] = [];
    let refine = false;
    const big = Math.max(sizeU, sizeV);
    for (const F of feats) {
      const band = F.half !== undefined;
      let mn = Infinity, mx = -Infinity, minE = Infinity, dev = 0, sum = 0, fc = 0;
      // corners, centre, then edge mid-points: the last five say how far the field is from flat over the cell
      for (let k = 0; k < 9; k++) {
        const u = k < 4 ? (k & 1 ? u1 : u0) : k === 4 || k === 5 || k === 6 ? um : k === 7 ? u0 : u1;
        const v = k < 4 ? (k & 2 ? v1 : v0) : k === 4 || k === 7 || k === 8 ? vm : k === 5 ? v0 : v1;
        const p = surf(u, v);
        const raw = F.sd(p);
        if (k < 4) {
          sdc[k] = raw;
          sum += raw;
        } else if (k === 4) {
          fc = raw;
          dev = Math.abs(raw - sum / 4);
        } else {
          const lin = k === 5 ? (sdc[0] + sdc[1]) / 2 : k === 6 ? (sdc[2] + sdc[3]) / 2 : k === 7 ? (sdc[0] + sdc[2]) / 2 : (sdc[1] + sdc[3]) / 2;
          dev = Math.max(dev, Math.abs(raw - lin));
        }
        if (k > 4) continue;
        let d = raw;
        if (band) {
          d = Math.abs(d) - F.half!;
          minE = Math.min(minE, F.end ? F.end(p) : -1);
        }
        if (d < mn) mn = d;
        if (d > mx) mx = d;
      }
      void fc;
      if (mn > r || (band && minE > r)) continue; // clear of this cell
      if (!band && mx < -r && !keep.length) return emitInside(setQuad(u0, v0, u1, v1), F.inside); // wholly inside
      keep.push(F);
      // split further only where the outline bends inside the cell (a straight cut clips exactly)
      if (!(mx < -r) && big > F.res && (dev > (F.tol ?? 0.0012) || (band && F.end !== undefined && minE > -r && big > 0.03))) refine = true;
    }
    if (!keep.length) return emitBody(setQuad(u0, v0, u1, v1));
    if (refine && depth < 6) {
      // split the longer way only when the cell is long and thin
      if (sizeU > sizeV * 1.8) {
        rec(u0, v0, um, v1, keep, sizeU / 2, sizeV, depth + 1);
        rec(um, v0, u1, v1, keep, sizeU / 2, sizeV, depth + 1);
      } else if (sizeV > sizeU * 1.8) {
        rec(u0, v0, u1, vm, keep, sizeU, sizeV / 2, depth + 1);
        rec(u0, vm, u1, v1, keep, sizeU, sizeV / 2, depth + 1);
      } else {
        rec(u0, v0, um, vm, keep, sizeU / 2, sizeV / 2, depth + 1);
        rec(um, v0, u1, vm, keep, sizeU / 2, sizeV / 2, depth + 1);
        rec(u0, vm, um, v1, keep, sizeU / 2, sizeV / 2, depth + 1);
        rec(um, vm, u1, v1, keep, sizeU / 2, sizeV / 2, depth + 1);
      }
      return;
    }
    leaf(u0, v0, u1, v1, keep);
  };

  for (const sd of [1, -1] as const) {
    side = sd;
    const mine = features.filter((F) => !F.side || F.side === sd);
    for (let i = 0; i < nz - 1; i++) {
      zA = zs[i]; zB = zs[i + 1];
      uA = uOfZ(spec, zA); uB = uOfZ(spec, zB);
      const inZ = mine.filter((F) => F.z0 <= zA && F.z1 >= zB);
      for (let j = 0; j < nt - 1; j++) {
        tA = ts[j]; tB = ts[j + 1];
        o00 = (i * nt + j) * 7; o10 = ((i + 1) * nt + j) * 7; o01 = o00 + 7; o11 = o10 + 7;
        if (j === nt - 2 || !inZ.length) {
          emitBody(setQuad(0, 0, 1, 1));
          continue;
        }
        const yLo = Math.min(G[o00 + 1], G[o01 + 1], G[o10 + 1], G[o11 + 1]), yHi = Math.max(G[o00 + 1], G[o01 + 1], G[o10 + 1], G[o11 + 1]);
        const top = tB <= TA + 1e-9;
        const feats = inZ.filter((F) => F.y0 <= yHi && F.y1 >= yLo && (!F.where || (F.where === 'top') === top));
        const sizeU = Math.hypot(G[o10] - G[o00], G[o10 + 1] - G[o00 + 1], G[o10 + 2] - G[o00 + 2]) || Math.hypot(G[o11] - G[o01], G[o11 + 1] - G[o01 + 1], G[o11 + 2] - G[o01 + 2]);
        const sizeV = Math.max(Math.hypot(G[o01] - G[o00], G[o01 + 1] - G[o00 + 1], G[o01 + 2] - G[o00 + 2]), Math.hypot(G[o11] - G[o10], G[o11 + 1] - G[o10 + 1], G[o11 + 2] - G[o10 + 2]));
        rec(0, 0, 1, 1, feats, sizeU, sizeV, 0);
      }
    }
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(body.pos, 3));
  bg.setAttribute('normal', new THREE.Float32BufferAttribute(body.nor, 3));
  bg.setAttribute('uv', new THREE.Float32BufferAttribute(body.uv, 2));
  const gg = new THREE.BufferGeometry();
  gg.setAttribute('position', new THREE.Float32BufferAttribute(glass.pos, 3));
  gg.setAttribute('normal', new THREE.Float32BufferAttribute(glass.nor, 3));
  gg.setAttribute('color', new THREE.Float32BufferAttribute(glass.col, 4));
  return { body: bg, glass: gg };
}
