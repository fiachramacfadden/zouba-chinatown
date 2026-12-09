// Curve-network surfacing: a body skin from a coarse grid of measured nodes.
//
// The designer's input is a grid of nodes N[I][J] (key row I across the car, feature column J along it): the
// crossings of the car's own lines (centreline, bonnet crease, roof rail, belt, shoulder crease, sill; nose
// lip, cowl, header, spoiler edge ...). Through each key row a curvature-continuous (C2) cubic spline is
// passed and sampled at the fine columns; through each fine column another is passed along the car and
// sampled at the fine rows. The fine grid is the control net of one uniform bicubic B-spline patch, which is
// C2 everywhere. A line marked as a crease splits the splines there (by a sharpness from 0 to 1 that may
// vary along the line, so a crease can fade out), and carries a tight bundle of control lines, so the patch
// turns the corner in a radius of a few millimetres like pressed steel does: the crease is real geometry and
// the surface on each side of it stays smooth.
import { BPatch, Surface, clampedKnots, clamp, len, sub, type V3 } from './surf';

/** Natural C2 cubic spline through points at parameters ts (strictly increasing). Linear for two points. */
function naturalSpline(ts: number[], ps: V3[]): (t: number) => V3 {
  const n = ts.length;
  if (n === 1) return () => ps[0];
  if (n === 2) return (t) => { const f = (t - ts[0]) / (ts[1] - ts[0]); return [ps[0][0] + (ps[1][0] - ps[0][0]) * f, ps[0][1] + (ps[1][1] - ps[0][1]) * f, ps[0][2] + (ps[1][2] - ps[0][2]) * f]; };
  const M: number[][] = [[], [], []];
  for (let a = 0; a < 3; a++) {
    const b = new Array<number>(n).fill(2), lo = new Array<number>(n).fill(0), up = new Array<number>(n).fill(0), r = new Array<number>(n).fill(0);
    for (let i = 1; i < n - 1; i++) {
      const h0 = ts[i] - ts[i - 1], h1 = ts[i + 1] - ts[i];
      lo[i] = h0 / (h0 + h1);
      up[i] = h1 / (h0 + h1);
      r[i] = (6 * ((ps[i + 1][a] - ps[i][a]) / h1 - (ps[i][a] - ps[i - 1][a]) / h0)) / (h0 + h1);
    }
    for (let i = 1; i < n; i++) { const w = lo[i] / b[i - 1]; b[i] -= w * up[i - 1]; r[i] -= w * r[i - 1]; }
    const m = new Array<number>(n).fill(0);
    m[n - 1] = r[n - 1] / b[n - 1];
    for (let i = n - 2; i >= 0; i--) m[i] = (r[i] - up[i] * m[i + 1]) / b[i];
    m[0] = 0; m[n - 1] = 0;
    M[a] = m;
  }
  return (t: number) => {
    let i = 0;
    if (t >= ts[n - 1]) i = n - 2;
    else if (t > ts[0]) { let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (ts[m] <= t) a = m; else b = m; } i = a; }
    const h = ts[i + 1] - ts[i], A = (ts[i + 1] - t) / h, B = (t - ts[i]) / h;
    const out: V3 = [0, 0, 0];
    for (let a = 0; a < 3; a++) out[a] = A * ps[i][a] + B * ps[i + 1][a] + (((A * A * A - A) * M[a][i] + (B * B * B - B) * M[a][i + 1]) * h * h) / 6;
    return out;
  };
}

/** Spline through points with creases: sharp[k] in [0,1] at knot k (0 = smooth). */
export function creaseSpline(ts: number[], ps: V3[], sharp: number[]): (t: number) => V3 {
  const smooth = naturalSpline(ts, ps);
  const cuts: number[] = [];
  for (let k = 1; k < ts.length - 1; k++) if (sharp[k] > 1e-6) cuts.push(k);
  if (!cuts.length) return smooth;
  const bounds = [0, ...cuts, ts.length - 1];
  const segs = bounds.slice(0, -1).map((b, s) => naturalSpline(ts.slice(b, bounds[s + 1] + 1), ps.slice(b, bounds[s + 1] + 1)));
  return (t: number) => {
    let s = 0;
    while (s < segs.length - 1 && t > ts[bounds[s + 1]]) s++;
    // sharpness: linear between the creases on each side of the segment, constant beyond the outer ones
    const k0 = bounds[s], k1 = bounds[s + 1];
    const s0 = s === 0 ? sharp[k1] : sharp[k0], s1 = s === segs.length - 1 ? sharp[k0] : sharp[k1];
    const f = clamp((t - ts[k0]) / (ts[k1] - ts[k0]));
    const w = s0 + (s1 - s0) * f;
    const a = smooth(t), b = segs[s](t);
    return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];
  };
}

export interface NetSpec {
  /** nodes[I][J], metres. Column 0 lies on the centre plane (x = 0). */
  nodes: V3[][];
  /** Fractions (strictly inside 0..1) of the fine columns inserted in the span J..J+1. */
  colSub: number[][];
  /** Fractions of the fine rows inserted in the span I..I+1. */
  rowSub: number[][];
  /** Sharpness (0..1) of the crease along feature column J where it crosses key row I. */
  colSharp?: (J: number, I: number) => number;
  /** Sharpness of the crease along key row I where it crosses feature column J (fractional J allowed). */
  rowSharp?: (I: number, J: number) => number;
}

export interface Net {
  spec: NetSpec;
  patch: BPatch;
  /** The skin: u from the first key row to the last, v from the centre plane to the last column. */
  surface: Surface;
  /** Fine control net (without the mirrored ghost columns). */
  fine: V3[][];
  /** Chart coordinates: u of a (fractional) key row, v of a (fractional) feature column, and back. */
  uOf(I: number): number;
  vOf(J: number): number;
  iOf(u: number): number;
  jOf(v: number): number;
  /** Point of the skin at chart position (I, J). */
  at(I: number, J: number): V3;
  normalAt(I: number, J: number): V3;
  nI: number;
  nJ: number;
}

const chord = (ps: V3[]) => { const t = [0]; for (let i = 1; i < ps.length; i++) t.push(t[i - 1] + Math.max(1e-6, Math.pow(len(sub(ps[i], ps[i - 1])), 1))); return t; };

export function buildNet(spec: NetSpec): Net {
  const nI = spec.nodes.length, nJ = spec.nodes[0].length;
  const GH = 3;
  // ---- stage A: every key row sampled at the fine columns
  const colPos: number[] = []; // fine column -> chart J
  for (let J = 0; J < nJ; J++) { colPos.push(J); if (J < nJ - 1) for (const f of spec.colSub[J]) colPos.push(J + f); }
  const rowPos: number[] = [];
  for (let I = 0; I < nI; I++) { rowPos.push(I); if (I < nI - 1) for (const f of spec.rowSub[I]) rowPos.push(I + f); }
  const A: V3[][] = [];
  for (let I = 0; I < nI; I++) {
    const row = spec.nodes[I];
    const mir = [3, 2, 1].map((k) => [-row[k][0], row[k][1], row[k][2]] as V3);
    const ps = [...mir, ...row];
    const ts = chord(ps);
    const t0 = ts[3];
    const sharp = ps.map((_, k) => (k <= 3 ? 0 : spec.colSharp?.(k - 3, I) ?? 0));
    const f = creaseSpline(ts.map((t) => t - t0), ps, sharp);
    const tk = ts.map((t) => t - t0).slice(3);
    A.push(colPos.map((c) => { const J = Math.min(nJ - 2, Math.floor(c)), fr = c - J; const p = fr === 0 ? row[J] : f(tk[J] + fr * (tk[J + 1] - tk[J])); return [p[0], p[1], p[2]] as V3; }));
    A[I][0][0] = 0;
  }
  // ---- stage B: every fine column sampled at the fine rows
  const fine: V3[][] = rowPos.map(() => []);
  for (let j = 0; j < colPos.length; j++) {
    const ps = A.map((r) => r[j]);
    const ts = chord(ps);
    const sharp = ps.map((_, I) => spec.rowSharp?.(I, colPos[j]) ?? 0);
    const f = creaseSpline(ts, ps, sharp);
    rowPos.forEach((r, i) => { const I = Math.min(nI - 2, Math.floor(r)), fr = r - I; fine[i][j] = fr === 0 ? [...ps[I]] as V3 : f(ts[I] + fr * (ts[I + 1] - ts[I])); });
  }
  for (const r of fine) r[0][0] = 0;
  // ---- the patch (three mirrored ghost columns make it cross the centre plane squarely and C2)
  const ctrl = fine.map((r) => [...[3, 2, 1].map((k) => [-r[k][0], r[k][1], r[k][2]] as V3), ...r]);
  const patch = new BPatch(ctrl);
  const nu = ctrl.length, nv = ctrl[0].length;
  const ku = clampedKnots(nu), kv = clampedKnots(nv);
  const gu = Array.from({ length: nu }, (_, i) => (ku[i + 1] + ku[i + 2] + ku[i + 3]) / 3);
  const gv = Array.from({ length: nv }, (_, i) => (kv[i + 1] + kv[i + 2] + kv[i + 3]) / 3);
  const v0 = gv[GH];
  // chart maps (piecewise linear through the Greville abscissae of the fine lines)
  const pl = (xs: number[], ys: number[]) => (x: number) => {
    if (x <= xs[0]) return ys[0];
    const n = xs.length;
    if (x >= xs[n - 1]) return ys[n - 1];
    let a = 0, b = n - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (xs[m] <= x) a = m; else b = m; }
    return ys[a] + ((ys[b] - ys[a]) * (x - xs[a])) / (xs[b] - xs[a]);
  };
  const vs = colPos.map((_, j) => (gv[j + GH] - v0) / (1 - v0));
  const uOf = pl(rowPos, gu), iOf = pl(gu, rowPos), vOf = pl(colPos, vs), jOf = pl(vs, colPos);
  const surface = new Surface((u, v) => patch.at(u, v0 + v * (1 - v0)), true);
  return {
    spec, patch, surface, fine, uOf, vOf, iOf, jOf, nI, nJ,
    at: (I, J) => surface.fn(uOf(I), vOf(J)),
    normalAt: (I, J) => surface.normal(uOf(I), vOf(J)),
  };
}
