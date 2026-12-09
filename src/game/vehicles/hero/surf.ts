// Surfacing library for hero vehicles: bicubic B-spline patches driven by station sections, exact normals,
// sag-adaptive tessellation, trimming by scalar fields with re-projection onto the true surface, panel
// edges with rolled hems and returns, shells with thickness. See docs/vehicles/HERO_METHOD.md.
//
// Conventions: metres; +z forward, +y up, +x the car's left (driver of a right-hand-drive car at -x).
import * as THREE from 'three';

export type V3 = [number, number, number];
export type P2 = [number, number];

// ---------------------------------------------------------------- small maths

export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** C2 smooth step (quintic). */
export const qstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * t * (t * (6 * t - 15) + 10);
};
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Shape-preserving cubic through keys (Fritsch-Carlson): no overshoot, C1. Flat beyond the ends. */
export function pchip(keys: P2[]): (x: number) => number {
  const n = keys.length;
  const xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]);
  if (n === 1) return () => ys[0];
  const h: number[] = [], d: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    h.push(xs[i + 1] - xs[i]);
    d.push((ys[i + 1] - ys[i]) / h[i]);
  }
  const m = new Array<number>(n).fill(0);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else {
      const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}

/** Natural C2 cubic spline through keys (may overshoot: use for gently varying lines). Linear beyond the ends. */
export function cspline(keys: P2[]): (x: number) => number {
  const n = keys.length;
  const xs = keys.map((k) => k[0]), ys = keys.map((k) => k[1]);
  if (n < 3) return pchip(keys);
  const a = new Array<number>(n).fill(0), b = new Array<number>(n).fill(2), c = new Array<number>(n).fill(0), r = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const h0 = xs[i] - xs[i - 1], h1 = xs[i + 1] - xs[i];
    a[i] = h0 / (h0 + h1);
    c[i] = h1 / (h0 + h1);
    r[i] = (6 * ((ys[i + 1] - ys[i]) / h1 - (ys[i] - ys[i - 1]) / h0)) / (h0 + h1);
  }
  for (let i = 1; i < n; i++) {
    const w = a[i] / b[i - 1];
    b[i] -= w * c[i - 1];
    r[i] -= w * r[i - 1];
  }
  const M = new Array<number>(n).fill(0);
  M[n - 1] = r[n - 1] / b[n - 1];
  for (let i = n - 2; i >= 0; i--) M[i] = (r[i] - c[i] * M[i + 1]) / b[i];
  return (x: number) => {
    if (x <= xs[0]) return ys[0] + (x - xs[0]) * ((ys[1] - ys[0]) / (xs[1] - xs[0]) - ((xs[1] - xs[0]) * (2 * M[0] + M[1])) / 6);
    if (x >= xs[n - 1]) {
      const h = xs[n - 1] - xs[n - 2];
      return ys[n - 1] + (x - xs[n - 1]) * ((ys[n - 1] - ys[n - 2]) / h + (h * (2 * M[n - 1] + M[n - 2])) / 6);
    }
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], A = (xs[i + 1] - x) / h, B = (x - xs[i]) / h;
    return A * ys[i] + B * ys[i + 1] + (((A * A * A - A) * M[i] + (B * B * B - B) * M[i + 1]) * h * h) / 6;
  };
}

// ---------------------------------------------------------------- B-splines (cubic, clamped)

/** Clamped uniform cubic knot vector for n control points, over [0, 1]. */
export function clampedKnots(n: number) {
  const k = new Float64Array(n + 4);
  const spans = n - 3;
  for (let i = 0; i < n + 4; i++) k[i] = clamp((i - 3) / spans);
  return k;
}
/** Parameter at which a clamped uniform cubic B-spline is most influenced by control point i (Greville). */
export const greville = (n: number, i: number) => {
  const k = clampedKnots(n);
  return (k[i + 1] + k[i + 2] + k[i + 3]) / 3;
};

const N = new Float64Array(4), D = new Float64Array(4), N2 = new Float64Array(3);
/** Fills N (values) and D (first derivatives) of the four cubic basis functions active at t; returns the span. */
function basis(k: Float64Array, n: number, t: number) {
  let s = 3;
  if (t >= k[n]) s = n - 1;
  else {
    let lo = 3, hi = n;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (t >= k[mid]) lo = mid;
      else hi = mid;
    }
    s = lo;
  }
  // degree 1 and 2 by Cox-de Boor
  const l1 = t - k[s], r1 = k[s + 1] - t, l2 = t - k[s - 1], r2 = k[s + 2] - t, l3 = t - k[s - 2], r3 = k[s + 3] - t;
  const d1 = r1 + l1;
  const a0 = r1 / d1, a1 = l1 / d1; // degree 1: indices s-1, s
  const e0 = r1 + l2, e1 = r2 + l1;
  N2[0] = (a0 * r1) / e0;
  N2[1] = (a0 * l2) / e0 + (a1 * r2) / e1;
  N2[2] = (a1 * l1) / e1;
  const f0 = r1 + l3, f1 = r2 + l2, f2 = r3 + l1;
  N[0] = (N2[0] * r1) / f0;
  N[1] = (N2[0] * l3) / f0 + (N2[1] * r2) / f1;
  N[2] = (N2[1] * l2) / f1 + (N2[2] * r3) / f2;
  N[3] = (N2[2] * l1) / f2;
  D[0] = (-3 * N2[0]) / f0;
  D[1] = (3 * N2[0]) / f0 - (3 * N2[1]) / f1;
  D[2] = (3 * N2[1]) / f1 - (3 * N2[2]) / f2;
  D[3] = (3 * N2[2]) / f2;
  return s;
}

/** Cubic B-spline curve over [0, 1] from control points (clamped: it starts and ends on the end points). */
export class BCurve {
  readonly n: number;
  readonly k: Float64Array;
  constructor(public c: V3[]) {
    this.n = c.length;
    this.k = clampedKnots(this.n);
  }
  at(t: number, d?: V3): V3 {
    const s = basis(this.k, this.n, clamp(t));
    const p: V3 = [0, 0, 0];
    if (d) d[0] = d[1] = d[2] = 0;
    for (let j = 0; j < 4; j++) {
      const q = this.c[s - 3 + j];
      p[0] += N[j] * q[0];
      p[1] += N[j] * q[1];
      p[2] += N[j] * q[2];
      if (d) {
        d[0] += D[j] * q[0];
        d[1] += D[j] * q[1];
        d[2] += D[j] * q[2];
      }
    }
    return p;
  }
}

/** Control points of the clamped cubic B-spline with n control points that passes through f at its Greville
 *  parameters (so the curve follows f, where using f's samples as control points would cut the corners). */
export function fitBCurve(n: number, f: (t: number) => V3, iters = 60): V3[] {
  const ts = Array.from({ length: n }, (_, i) => greville(n, i));
  const q = ts.map(f);
  const c = q.map((p) => [...p] as V3);
  const cur = new BCurve(c);
  for (let it = 0; it < iters; it++) {
    const e = ts.map((t, i) => sub(q[i], cur.at(t)));
    for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) c[i][a] += e[i][a];
  }
  return c;
}

export interface SurfPt { p: V3; du: V3; dv: V3 }
export type SurfFn = (u: number, v: number) => V3;

/** Bicubic B-spline patch. ctrl[i][j]: station i (u), column j (v). Clamped on all four edges. */
export class BPatch {
  readonly nu: number;
  readonly nv: number;
  readonly ku: Float64Array;
  readonly kv: Float64Array;
  private c: Float64Array;
  constructor(ctrl: V3[][]) {
    this.nu = ctrl.length;
    this.nv = ctrl[0].length;
    this.ku = clampedKnots(this.nu);
    this.kv = clampedKnots(this.nv);
    this.c = new Float64Array(this.nu * this.nv * 3);
    for (let i = 0; i < this.nu; i++) for (let j = 0; j < this.nv; j++) this.c.set(ctrl[i][j], (i * this.nv + j) * 3);
  }
  ctrlAt(i: number, j: number): V3 {
    const o = (i * this.nv + j) * 3;
    return [this.c[o], this.c[o + 1], this.c[o + 2]];
  }
  setCtrl(i: number, j: number, p: V3) {
    this.c.set(p, (i * this.nv + j) * 3);
  }
  private Nu = new Float64Array(4);
  private Du = new Float64Array(4);
  /** Position and both first derivatives (exact). */
  eval(u: number, v: number, out: SurfPt) {
    const su = basis(this.ku, this.nu, clamp(u));
    this.Nu.set(N);
    this.Du.set(D);
    const sv = basis(this.kv, this.nv, clamp(v));
    const p = out.p, du = out.du, dv = out.dv;
    p[0] = p[1] = p[2] = du[0] = du[1] = du[2] = dv[0] = dv[1] = dv[2] = 0;
    for (let a = 0; a < 4; a++) {
      const row = ((su - 3 + a) * this.nv + (sv - 3)) * 3;
      const na = this.Nu[a], da = this.Du[a];
      for (let b = 0; b < 4; b++) {
        const o = row + b * 3, w = na * N[b], wu = da * N[b], wv = na * D[b];
        const x = this.c[o], y = this.c[o + 1], z = this.c[o + 2];
        p[0] += w * x; p[1] += w * y; p[2] += w * z;
        du[0] += wu * x; du[1] += wu * y; du[2] += wu * z;
        dv[0] += wv * x; dv[1] += wv * y; dv[2] += wv * z;
      }
    }
  }
  private tmp: SurfPt = { p: [0, 0, 0], du: [0, 0, 0], dv: [0, 0, 0] };
  at = (u: number, v: number): V3 => {
    this.eval(u, v, this.tmp);
    return [this.tmp.p[0], this.tmp.p[1], this.tmp.p[2]];
  };
  /** Unit normal du x dv (exact). */
  normal(u: number, v: number): V3 {
    this.eval(u, v, this.tmp);
    return norm(cross(this.tmp.du, this.tmp.dv));
  }
  /** Principal-direction-free curvature estimate along u and v (1/m), for reports and adaptive steps. */
  curvature(u: number, v: number, h = 1e-3): [number, number] {
    const k = (a: V3, b: V3, c: V3) => {
      const d1 = sub(c, a), d2 = add(sub(a, mul(b, 2)), c);
      const l = len(d1) / 2;
      return len(cross(d1, d2)) / (2 * l * l * l || 1) / 1;
    };
    return [k(this.at(u - h, v), this.at(u, v), this.at(u + h, v)), k(this.at(u, v - h), this.at(u, v), this.at(u, v + h))];
  }
}

// ---------------------------------------------------------------- meshes

/** Triangle mesh with the surface parameters kept on every vertex, so cuts can be re-projected exactly. */
export class SMesh {
  pos: number[] = [];
  nrm: number[] = [];
  /** Surface parameters (u, v) of each vertex (or texture coordinates once a part is finished). */
  uv: number[] = [];
  /** Occlusion multiplier per vertex (1 open, towards 0 deep in a gap). */
  ao: number[] = [];
  idx: number[] = [];
  get nv() { return this.pos.length / 3; }
  get nt() { return this.idx.length / 3; }
  P(i: number): V3 { return [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]]; }
  Nn(i: number): V3 { return [this.nrm[i * 3], this.nrm[i * 3 + 1], this.nrm[i * 3 + 2]]; }
  addV(p: V3, n: V3, u = 0, v = 0, ao = 1) {
    this.pos.push(p[0], p[1], p[2]);
    this.nrm.push(n[0], n[1], n[2]);
    this.uv.push(u, v);
    this.ao.push(ao);
    return this.nv - 1;
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
  append(m: SMesh) {
    const o = this.nv;
    for (const x of m.pos) this.pos.push(x);
    for (const x of m.nrm) this.nrm.push(x);
    for (const x of m.uv) this.uv.push(x);
    for (const x of m.ao) this.ao.push(x);
    for (const i of m.idx) this.idx.push(i + o);
    return this;
  }
  clone() {
    const m = new SMesh();
    m.pos = this.pos.slice(); m.nrm = this.nrm.slice(); m.uv = this.uv.slice(); m.ao = this.ao.slice(); m.idx = this.idx.slice();
    return m;
  }
  /** Mirror in the plane x = 0 (winding fixed). `uvFlip` also mirrors u about 0.5 (for text that must read). */
  mirrored() {
    const m = this.clone();
    for (let i = 0; i < m.pos.length; i += 3) { m.pos[i] = -m.pos[i]; m.nrm[i] = -m.nrm[i]; }
    for (let i = 0; i < m.idx.length; i += 3) { const t = m.idx[i + 1]; m.idx[i + 1] = m.idx[i + 2]; m.idx[i + 2] = t; }
    return m;
  }
  flipped() {
    const m = this.clone();
    for (let i = 0; i < m.nrm.length; i++) m.nrm[i] = -m.nrm[i];
    for (let i = 0; i < m.idx.length; i += 3) { const t = m.idx[i + 1]; m.idx[i + 1] = m.idx[i + 2]; m.idx[i + 2] = t; }
    return m;
  }
  /** Move every vertex along its normal (negative: inward). */
  offset(d: number | ((p: V3) => number)) {
    const m = this.clone();
    for (let i = 0; i < m.nv; i++) {
      const k = typeof d === 'number' ? d : d(m.P(i));
      for (let a = 0; a < 3; a++) m.pos[i * 3 + a] += m.nrm[i * 3 + a] * k;
    }
    return m;
  }
  transform(f: (p: V3, n: V3) => void) {
    for (let i = 0; i < this.nv; i++) {
      const p = this.P(i), n = this.Nn(i);
      f(p, n);
      this.pos[i * 3] = p[0]; this.pos[i * 3 + 1] = p[1]; this.pos[i * 3 + 2] = p[2];
      this.nrm[i * 3] = n[0]; this.nrm[i * 3 + 1] = n[1]; this.nrm[i * 3 + 2] = n[2];
    }
    return this;
  }
  /** Drop unused vertices and zero-area triangles. */
  compact(minArea = 1e-12) {
    const map = new Int32Array(this.nv).fill(-1);
    const m = new SMesh();
    for (let t = 0; t < this.idx.length; t += 3) {
      const a = this.idx[t], b = this.idx[t + 1], c = this.idx[t + 2];
      const ar = len(cross(sub(this.P(b), this.P(a)), sub(this.P(c), this.P(a)))) / 2;
      if (!(ar > minArea)) continue;
      for (const i of [a, b, c]) if (map[i] < 0) map[i] = m.addV(this.P(i), this.Nn(i), this.uv[i * 2], this.uv[i * 2 + 1], this.ao[i]);
      m.tri(map[a], map[b], map[c]);
    }
    return m;
  }
  toGeometry(opts: { uv?: (p: V3, n: V3, i: number) => P2 } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    let uv = this.uv;
    if (opts.uv) {
      uv = new Array(this.nv * 2);
      for (let i = 0; i < this.nv; i++) { const q = opts.uv(this.P(i), this.Nn(i), i); uv[i * 2] = q[0]; uv[i * 2 + 1] = q[1]; }
    }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const col = new Float32Array(this.nv * 3);
    for (let i = 0; i < this.nv; i++) col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = this.ao[i];
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(this.nv > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** A surface as tessellated: position by (u, v), with the normal taken from central differences of the
 *  position function itself (so displacement fields layered on a patch still get exact-to-1e-6 normals). */
export class Surface {
  constructor(public fn: SurfFn, public flip = false, public h = 2e-4) {}
  normal(u: number, v: number): V3 {
    const h = this.h;
    const u0 = Math.max(0, u - h), u1 = Math.min(1, u + h), v0 = Math.max(0, v - h), v1 = Math.min(1, v + h);
    let du = sub(this.fn(u1, v), this.fn(u0, v)), dv = sub(this.fn(u, v1), this.fn(u, v0));
    // on a collapsed edge one derivative vanishes: step in from the edge
    if (len(du) < 1e-9 * (u1 - u0) / h) { const vv = v < 0.5 ? v + 20 * h : v - 20 * h; du = sub(this.fn(u1, vv), this.fn(u0, vv)); }
    if (len(dv) < 1e-9 * (v1 - v0) / h) { const uu = u < 0.5 ? u + 20 * h : u - 20 * h; dv = sub(this.fn(uu, v1), this.fn(uu, v0)); }
    const n = norm(cross(du, dv));
    return this.flip ? mul(n, -1) : n;
  }
}

/** Parameters along one direction, refined until no chord sags more than `tol` from the surface and no step
 *  is longer than `maxLen` (both measured on several lines across the other direction). */
export function adaptiveSteps(curve: (t: number, k: number) => V3, lines: number, tol: number, maxLen: number, t0 = 0, t1 = 1, n0 = 8, minLen = 0.002): number[] {
  const out: number[] = [t0];
  const rec = (a: number, b: number, depth: number) => {
    const m = (a + b) / 2;
    let split = false;
    if (depth < 14) {
      for (let k = 0; k < lines && !split; k++) {
        const pa = curve(a, k), pb = curve(b, k);
        const L = len(sub(pb, pa));
        if (L > maxLen) { split = true; break; }
        if (L < minLen) continue;
        for (const f of [0.25, 0.5, 0.75]) {
          const pm = curve(a + (b - a) * f, k);
          const d = sub(pm, pa), e = sub(pb, pa);
          const s = len(cross(d, e)) / L;
          if (s > tol) { split = true; break; }
        }
      }
    }
    if (split) { rec(a, m, depth + 1); rec(m, b, depth + 1); }
    else out.push(b);
  };
  for (let i = 0; i < n0; i++) rec(t0 + ((t1 - t0) * i) / n0, t0 + ((t1 - t0) * (i + 1)) / n0, 0);
  return out;
}

export interface TessOpts { tol: number; maxLen: number; u0?: number; u1?: number; v0?: number; v1?: number; lines?: number; extraU?: number[]; extraV?: number[] }

/** Sag-adaptive grid over a surface. Rows of u, columns of v. */
export function tessellate(s: Surface, o: TessOpts): SMesh {
  const u0 = o.u0 ?? 0, u1 = o.u1 ?? 1, v0 = o.v0 ?? 0, v1 = o.v1 ?? 1, L = o.lines ?? 9;
  const us = adaptiveSteps((t, k) => s.fn(t, v0 + ((v1 - v0) * (k + 0.5)) / L), L, o.tol, o.maxLen, u0, u1);
  const vs = adaptiveSteps((t, k) => s.fn(u0 + ((u1 - u0) * (k + 0.5)) / L, t), L, o.tol, o.maxLen, v0, v1);
  const ins = (arr: number[], extra?: number[]) => {
    if (!extra) return arr;
    const a = arr.concat(extra.filter((e) => arr.every((x) => Math.abs(x - e) > 1e-6))).sort((p, q) => p - q);
    return a;
  };
  return gridMesh(s, ins(us, o.extraU), ins(vs, o.extraV));
}

export function gridMesh(s: Surface, us: number[], vs: number[]): SMesh {
  const m = new SMesh();
  for (const u of us) for (const v of vs) m.addV(s.fn(u, v), s.normal(u, v), u, v);
  const nv = vs.length;
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < nv - 1; j++) {
    const a = i * nv + j, b = a + 1, c = a + nv + 1, d = a + nv;
    if (s.flip) m.quad(a, b, c, d);
    else m.quad(a, d, c, b);
  }
  return m;
}

// ---------------------------------------------------------------- trimming

/** Scalar field over a surface: position and the surface parameters of the point. Negative = keep. */
export type Field = (p: V3, u: number, v: number) => number;

/** Keep the part of the mesh where f < 0. New vertices are found on the true surface (root of f along the
 *  parameter edge) when `s` is given, else on the straight edge. */
export function clip(m: SMesh, f: Field, s?: Surface): SMesh {
  const out = new SMesh();
  const fv = new Float64Array(m.nv);
  for (let i = 0; i < m.nv; i++) fv[i] = f(m.P(i), m.uv[i * 2], m.uv[i * 2 + 1]);
  const map = new Int32Array(m.nv).fill(-1);
  const keep = (i: number) => {
    if (map[i] < 0) map[i] = out.addV(m.P(i), m.Nn(i), m.uv[i * 2], m.uv[i * 2 + 1], m.ao[i]);
    return map[i];
  };
  const cuts = new Map<number, number>();
  const cut = (a: number, b: number) => {
    // a inside (f < 0), b outside
    const key = a < b ? a * m.nv + b : b * m.nv + a;
    const got = cuts.get(key);
    if (got !== undefined) return got;
    let t = fv[a] / (fv[a] - fv[b]);
    const ua = m.uv[a * 2], va = m.uv[a * 2 + 1], ub = m.uv[b * 2], vb = m.uv[b * 2 + 1];
    let p: V3, n: V3;
    if (s) {
      let lo = 0, hi = 1, flo = fv[a], fhi = fv[b];
      p = [0, 0, 0];
      for (let it = 0; it < 7; it++) {
        t = clamp(lo + ((hi - lo) * -flo) / (fhi - flo), lo + (hi - lo) * 0.05, hi - (hi - lo) * 0.05);
        p = s.fn(lerp(ua, ub, t), lerp(va, vb, t));
        const ft = f(p, lerp(ua, ub, t), lerp(va, vb, t));
        if (Math.abs(ft) < 2e-6) break;
        if (ft < 0) { lo = t; flo = ft; } else { hi = t; fhi = ft; }
      }
      n = s.normal(lerp(ua, ub, t), lerp(va, vb, t));
    } else {
      const pa = m.P(a), pb = m.P(b);
      p = [lerp(pa[0], pb[0], t), lerp(pa[1], pb[1], t), lerp(pa[2], pb[2], t)];
      const na = m.Nn(a), nb = m.Nn(b);
      n = norm([lerp(na[0], nb[0], t), lerp(na[1], nb[1], t), lerp(na[2], nb[2], t)]);
    }
    const i = out.addV(p, n, lerp(ua, ub, t), lerp(va, vb, t), lerp(m.ao[a], m.ao[b], t));
    cuts.set(key, i);
    return i;
  };
  for (let t = 0; t < m.idx.length; t += 3) {
    const v = [m.idx[t], m.idx[t + 1], m.idx[t + 2]];
    const inn = v.map((i) => fv[i] < 0);
    const c = +inn[0] + +inn[1] + +inn[2];
    if (c === 0) continue;
    if (c === 3) { out.tri(keep(v[0]), keep(v[1]), keep(v[2])); continue; }
    for (let k = 0; k < 3; k++) {
      const a = v[k], b = v[(k + 1) % 3], d = v[(k + 2) % 3];
      if (c === 1 && inn[k]) { out.tri(keep(a), cut(a, b), cut(a, d)); break; }
      if (c === 2 && !inn[k]) { const ab = cut(b, a), ad = cut(d, a); out.quad(ab, keep(b), keep(d), ad); break; }
    }
  }
  return out;
}

/** Signed distance to a polyline in a 2D projection, negative on the left of its direction of travel when
 *  open, negative inside when closed (either winding). Built once, sampled many times (uniform grid of segments). */
export function polySD(pts: P2[], closed: boolean): (x: number, y: number) => number {
  const n = pts.length, segs = closed ? n : n - 1;
  let area = 0;
  if (closed) for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  return (x: number, y: number) => {
    let best = Infinity, side = 1, wn = 0, sq = 0;
    for (let i = 0; i < segs; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const ex = b[0] - a[0], ey = b[1] - a[1], wx = x - a[0], wy = y - a[1];
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1));
      const dx = wx - ex * t, dy = wy - ey * t, d2 = dx * dx + dy * dy;
      const cr = ex * wy - ey * wx;
      const q = (cr * cr) / (ex * ex + ey * ey || 1);
      // at a shared vertex take the segment the point is more squarely beside
      if (d2 < best - 1e-12 - 1e-6 * best) { best = d2; side = cr; sq = q; }
      else if (d2 <= best + 1e-12 + 1e-6 * best && q > sq) { best = Math.min(best, d2); side = cr; sq = q; }
      if (closed) {
        if (a[1] <= y) { if (b[1] > y && cr > 0) wn++; }
        else if (b[1] <= y && cr < 0) wn--;
      }
    }
    const d = Math.sqrt(best);
    if (closed) return wn !== 0 ? -d : d;
    return side > 0 ? -d : d;
  };
}

/** Smooth closed or open outline through points: Catmull-Rom (centripetal) sampled every `step` metres. Points
 *  flagged sharp (third element 1) stay corners. */
export function outline(pts: (P2 | [number, number, number])[], closed: boolean, step = 0.004): P2[] {
  const n = pts.length;
  const out: P2[] = [];
  const get = (i: number) => (closed ? pts[((i % n) + n) % n] : pts[clamp(i, 0, n - 1)]);
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const s1 = p1[2] === 1, s2 = p2[2] === 1;
    const d = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const k = Math.max(1, Math.ceil(d / step));
    // tangents (zero-length at sharp points gives straight arrival)
    const tan = (a: typeof p0, b: typeof p0, c: typeof p0, sharp: boolean, out1: boolean): P2 => {
      if (sharp) return out1 ? [c[0] - b[0], c[1] - b[1]] : [b[0] - a[0], b[1] - a[1]];
      const da = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9, db = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1e-9;
      const wa = Math.sqrt(db), wb = Math.sqrt(da);
      const tx = ((b[0] - a[0]) / da) * wa + ((c[0] - b[0]) / db) * wb, ty = ((b[1] - a[1]) / da) * wa + ((c[1] - b[1]) / db) * wb;
      const l = Math.hypot(tx, ty) || 1;
      return [tx / l, ty / l];
    };
    let t1 = tan(p0, p1, p2, s1, true), t2 = tan(p1, p2, p3, s2, false);
    const l1 = Math.hypot(t1[0], t1[1]) || 1, l2 = Math.hypot(t2[0], t2[1]) || 1;
    t1 = [(t1[0] / l1) * d, (t1[1] / l1) * d];
    t2 = [(t2[0] / l2) * d, (t2[1] / l2) * d];
    for (let j = 0; j < k; j++) {
      const t = j / k, t2_ = t * t, t3 = t2_ * t;
      const h1 = 2 * t3 - 3 * t2_ + 1, h2 = t3 - 2 * t2_ + t, h3 = -2 * t3 + 3 * t2_, h4 = t3 - t2_;
      out.push([h1 * p1[0] + h2 * t1[0] + h3 * p2[0] + h4 * t2[0], h1 * p1[1] + h2 * t1[1] + h3 * p2[1] + h4 * t2[1]]);
    }
  }
  if (!closed) out.push([pts[n - 1][0], pts[n - 1][1]]);
  return out;
}

/** Accelerated signed distance to an outline (segments binned on a grid; exact within `reach`, clamped beyond).
 *  Closed outlines take their sign from a crossing count, open ones from the nearest segment, with ties at a
 *  shared vertex going to the segment the point stands more squarely beside. */
export function fastSD(pts: P2[], closed: boolean, reach = 0.06): (x: number, y: number) => number {
  const exact = polySD(pts, closed);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  x0 -= reach; y0 -= reach; x1 += reach; y1 += reach;
  const cell = reach, nx = Math.max(1, Math.ceil((x1 - x0) / cell)), ny = Math.max(1, Math.ceil((y1 - y0) / cell));
  const n = pts.length, segs = closed ? n : n - 1;
  const segBins: number[][] = new Array(nx * ny);
  const rows: number[][] = Array.from({ length: ny }, () => []);
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const ax = Math.floor((Math.min(a[0], b[0]) - reach - x0) / cell), bx = Math.floor((Math.max(a[0], b[0]) + reach - x0) / cell);
    const ay = Math.floor((Math.min(a[1], b[1]) - reach - y0) / cell), by = Math.floor((Math.max(a[1], b[1]) + reach - y0) / cell);
    for (let ix = Math.max(0, ax); ix <= Math.min(nx - 1, bx); ix++) for (let iy = Math.max(0, ay); iy <= Math.min(ny - 1, by); iy++) (segBins[iy * nx + ix] ??= []).push(i);
    const ry0 = Math.floor((Math.min(a[1], b[1]) - y0) / cell), ry1 = Math.floor((Math.max(a[1], b[1]) - y0) / cell);
    for (let iy = Math.max(0, ry0); iy <= Math.min(ny - 1, ry1); iy++) rows[iy].push(i);
  }
  const inside = (x: number, y: number, iy: number) => {
    let c = false;
    for (const i of rows[iy]) {
      const a = pts[i], b = pts[(i + 1) % n];
      if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) c = !c;
    }
    return c;
  };
  const farSign = new Int8Array(nx * ny);
  return (x: number, y: number) => {
    const ix = Math.floor((x - x0) / cell), iy = Math.floor((y - y0) / cell);
    if (ix < 0 || iy < 0 || ix >= nx || iy >= ny) return closed ? reach : exact(x, y) < 0 ? -reach : reach;
    const k = iy * nx + ix, list = segBins[k];
    if (closed) {
      const neg = inside(x, y, iy);
      if (!list) return neg ? -reach : reach;
      let best = Infinity;
      for (const i of list) {
        const a = pts[i], b = pts[(i + 1) % n];
        const ex = b[0] - a[0], ey = b[1] - a[1], wx = x - a[0], wy = y - a[1];
        const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1));
        const dx = wx - ex * t, dy = wy - ey * t, d2 = dx * dx + dy * dy;
        if (d2 < best) best = d2;
      }
      const d = Math.min(reach, Math.sqrt(best));
      return neg ? -d : d;
    }
    if (!list) {
      if (!farSign[k]) farSign[k] = exact(x0 + (ix + 0.5) * cell, y0 + (iy + 0.5) * cell) < 0 ? -1 : 1;
      return farSign[k] * reach;
    }
    let best = Infinity, side = 1, sq = 0;
    for (const i of list) {
      const a = pts[i], b = pts[(i + 1) % n];
      const ex = b[0] - a[0], ey = b[1] - a[1], wx = x - a[0], wy = y - a[1];
      const l2 = ex * ex + ey * ey || 1;
      const t = clamp((wx * ex + wy * ey) / l2);
      const dx = wx - ex * t, dy = wy - ey * t, d2 = dx * dx + dy * dy;
      const cr = ex * wy - ey * wx, q = (cr * cr) / l2;
      if (d2 < best - 1e-12 - 1e-6 * best) { best = d2; side = cr; sq = q; }
      else if (d2 <= best + 1e-12 + 1e-6 * best && q > sq) { best = Math.min(best, d2); side = cr; sq = q; }
    }
    const d = Math.min(reach, Math.sqrt(best));
    return side > 0 ? -d : d;
  };
}

// ---------------------------------------------------------------- edges, hems, shells

/** Boundary edges (used by one triangle), chained into loops / runs in the triangles' own direction. */
export function boundaryLoops(m: SMesh, accept?: (a: V3, b: V3) => boolean): number[][] {
  const count = new Map<number, number>();
  const nv = m.nv;
  // weld coincident vertices first (cuts made by different fields can duplicate a point)
  const weld = new Int32Array(nv);
  const hash = new Map<string, number>();
  for (let i = 0; i < nv; i++) {
    const k = `${Math.round(m.pos[i * 3] * 2e5)},${Math.round(m.pos[i * 3 + 1] * 2e5)},${Math.round(m.pos[i * 3 + 2] * 2e5)}`;
    const g = hash.get(k);
    if (g === undefined) { hash.set(k, i); weld[i] = i; } else weld[i] = g;
  }
  const edges: [number, number][] = [];
  for (let t = 0; t < m.idx.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = weld[m.idx[t + k]], b = weld[m.idx[t + ((k + 1) % 3)]];
    if (a === b) continue;
    const key = a < b ? a * nv + b : b * nv + a;
    count.set(key, (count.get(key) ?? 0) + 1);
    edges.push([a, b]);
  }
  const next = new Map<number, number>();
  for (const [a, b] of edges) {
    const key = a < b ? a * nv + b : b * nv + a;
    if (count.get(key) !== 1) continue;
    if (accept && !accept(m.P(a), m.P(b))) continue;
    next.set(a, b);
  }
  const loops: number[][] = [];
  const starts = new Set(next.keys());
  const hasPrev = new Set(next.values());
  const walk = (s: number) => {
    const run = [s];
    let c = s;
    while (next.has(c)) {
      const n = next.get(c)!;
      next.delete(c);
      starts.delete(c);
      run.push(n);
      c = n;
      if (c === s) break;
    }
    if (run.length > 1) loops.push(run);
  };
  for (const s of [...starts]) if (!hasPrev.has(s) && next.has(s)) walk(s); // open runs first
  for (const s of [...starts]) if (next.has(s)) walk(s);
  return loops;
}

export interface HemOpts {
  /** Radius of the rolled edge. */
  r: number;
  /** Depth of the return behind the roll. */
  depth: number;
  /** Segments round the roll. */
  seg?: number;
  /** Occlusion at the foot of the return. */
  aoDeep?: number;
}

/** The edge treatment of a pressed panel: from each boundary run, a quarter-round roll outward-and-in, then a
 *  return going straight down into the body. The panel must have been cut `r` short of where its edge shows. */
export function hem(m: SMesh, loops: number[][], o: HemOpts): SMesh {
  const out = new SMesh();
  const seg = o.seg ?? 3;
  for (const run of loops) {
    const closed = run[0] === run[run.length - 1];
    const cnt = closed ? run.length - 1 : run.length;
    const rings: number[][] = [];
    for (let i = 0; i < cnt; i++) {
      const p = m.P(run[i]), n = m.Nn(run[i]);
      const prev = m.P(run[closed ? (i - 1 + cnt) % cnt : Math.max(0, i - 1)]), nxt = m.P(run[closed ? (i + 1) % cnt : Math.min(cnt - 1, i + 1)]);
      const t = norm(sub(nxt, prev));
      // boundary runs go with the triangle winding: the outside of the panel is to the right of travel
      const b = norm(cross(t, n));
      const ring: number[] = [];
      for (let k = 0; k <= seg; k++) {
        const th = (k / seg) * (Math.PI / 2), s = Math.sin(th), c = Math.cos(th);
        const q: V3 = [p[0] + o.r * (s * b[0] - (1 - c) * n[0]), p[1] + o.r * (s * b[1] - (1 - c) * n[1]), p[2] + o.r * (s * b[2] - (1 - c) * n[2])];
        ring.push(out.addV(q, norm([c * n[0] + s * b[0], c * n[1] + s * b[1], c * n[2] + s * b[2]]), i / cnt, k / (seg + 1), lerp(m.ao[run[i]], 0.82, (k / seg) ** 2)));
      }
      const foot: V3 = [p[0] + o.r * b[0] - (o.r + o.depth) * n[0], p[1] + o.r * b[1] - (o.r + o.depth) * n[1], p[2] + o.r * b[2] - (o.r + o.depth) * n[2]];
      ring.push(out.addV(foot, b, i / cnt, 1, o.aoDeep ?? 0.12));
      rings.push(ring);
    }
    const lim = closed ? cnt : cnt - 1;
    for (let i = 0; i < lim; i++) {
      const A = rings[i], B = rings[(i + 1) % cnt];
      for (let k = 0; k < A.length - 1; k++) out.quad(A[k], B[k], B[k + 1], A[k + 1]);
    }
  }
  return out;
}

/** A strip swept along boundary runs with a 2D profile given in (outward b, normal n) at each point: seals,
 *  mouldings, frit edges. Profile is an open polyline; its normals come from the profile itself. */
export function sweepProfile(m: SMesh, loops: number[][], profile: P2[], ao = 1): SMesh {
  const out = new SMesh();
  const pn: P2[] = profile.map((_, k) => {
    const a = profile[Math.max(0, k - 1)], c = profile[Math.min(profile.length - 1, k + 1)];
    const dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1;
    return [-dy / l, dx / l];
  });
  for (const run of loops) {
    const closed = run[0] === run[run.length - 1];
    const cnt = closed ? run.length - 1 : run.length;
    const rings: number[][] = [];
    for (let i = 0; i < cnt; i++) {
      const p = m.P(run[i]), n = m.Nn(run[i]);
      const prev = m.P(run[closed ? (i - 1 + cnt) % cnt : Math.max(0, i - 1)]), nxt = m.P(run[closed ? (i + 1) % cnt : Math.min(cnt - 1, i + 1)]);
      const b = norm(cross(norm(sub(nxt, prev)), n));
      rings.push(profile.map((q, k) => out.addV(
        [p[0] + q[0] * b[0] + q[1] * n[0], p[1] + q[0] * b[1] + q[1] * n[1], p[2] + q[0] * b[2] + q[1] * n[2]],
        norm([pn[k][0] * b[0] + pn[k][1] * n[0], pn[k][0] * b[1] + pn[k][1] * n[1], pn[k][0] * b[2] + pn[k][1] * n[2]]), i / cnt, k / profile.length, ao)));
    }
    const lim = closed ? cnt : cnt - 1;
    for (let i = 0; i < lim; i++) {
      const A = rings[i], B = rings[(i + 1) % cnt];
      for (let k = 0; k < A.length - 1; k++) out.quad(A[k], A[k + 1], B[k + 1], B[k]);
    }
  }
  return out;
}

/** Total area (m^2). */
export function area(m: SMesh) {
  let a = 0;
  for (let t = 0; t < m.idx.length; t += 3) a += len(cross(sub(m.P(m.idx[t + 1]), m.P(m.idx[t])), sub(m.P(m.idx[t + 2]), m.P(m.idx[t])))) / 2;
  return a;
}
