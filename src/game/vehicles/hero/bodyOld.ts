// Toyota Prius (XW50) master surfaces. Three bicubic B-spline patches driven by station sections:
//   TUB     the lower body all round (bumpers, wings, doors below the belt, quarters, tail), sections every
//           ~105 mm normal to the plan outline, 13 columns from the underside up to the waist curve W;
//   BONNET  from the lip back to the cowl, between the two shut lines;
//   CANOPY  windscreen, roof, backlight, spoiler top, pillars and side glass, from the roof centre over the
//           roof rail down to the belt.
// W (bonnet shut line, belt, tail shoulder, spoiler edge) is the one curve all three meet on. Every number
// here is a measured point from docs/vehicles/REFS.md (table "Measured points").
import { BCurve, BPatch, Surface, clamp, cspline, cross, dot, fitBCurve, greville, len, lerp, mul, norm, pchip, qstep, sstep, sub, add, type P2, type V3 } from './surf';
import { ARCH_R, AXLE_F, AXLE_R, HALF_W, WHEEL_Y, Z_FRONT, Z_REAR } from './spec';

// ---------------------------------------------------------------- plan outline (the widest line, half)

const PLAN_CTRL: P2[] = [
  [0, Z_FRONT], [0.22, Z_FRONT], [0.47, Z_FRONT - 0.05], [0.67, Z_FRONT - 0.18], [0.805, Z_FRONT - 0.38], [0.866, 1.66], [HALF_W, AXLE_F], [HALF_W, 0.7], [HALF_W, 0],
  [HALF_W, -0.7], [0.876, AXLE_R], [0.86, -1.74], [0.815, Z_REAR + 0.215], [0.7, Z_REAR + 0.06], [0.46, Z_REAR], [0.2, Z_REAR], [0, Z_REAR],
];

export interface Plan {
  /** Total arc length of the half outline. */
  A: number;
  at(a: number): { p: V3; t: V3; n: V3 };
  /** Arc position on the body side with the given z. */
  aZ(z: number): number;
  /** Arc position on the nose / tail with the given |x|. */
  aXF(x: number): number;
  aXR(x: number): number;
}

function makePlan(): Plan {
  const cur = new BCurve(PLAN_CTRL.map(([x, z]) => [x, 0, z] as V3));
  const NS = 4000;
  const ts = new Float64Array(NS + 1), as = new Float64Array(NS + 1);
  const pts: V3[] = [];
  let prev = cur.at(0);
  pts.push(prev);
  for (let i = 1; i <= NS; i++) {
    const p = cur.at(i / NS);
    ts[i] = i / NS;
    as[i] = as[i - 1] + len(sub(p, prev));
    pts.push(p);
    prev = p;
  }
  const A = as[NS];
  const tOf = (a: number) => {
    if (a <= 0) return 0;
    if (a >= A) return 1;
    let lo = 0, hi = NS;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (as[m] <= a) lo = m; else hi = m; }
    return (lo + (a - as[lo]) / (as[hi] - as[lo])) / NS;
  };
  const at = (a: number): { p: V3; t: V3; n: V3 } => {
    // beyond the ends: mirrored continuation (for the ghost stations)
    if (a < 0 || a > A) {
      const r = at(a < 0 ? -a : 2 * A - a);
      return { p: [-r.p[0], 0, r.p[2]] as V3, t: [r.t[0], 0, -r.t[2]] as V3, n: [-r.n[0], 0, r.n[2]] as V3 };
    }
    const d: V3 = [0, 0, 0];
    const p = cur.at(tOf(a), d);
    const t = norm(d);
    return { p, t, n: [-t[2], 0, t[0]] as V3 };
  };
  const find = (test: (p: V3) => number, i0: number, i1: number) => {
    // first sign change of test between samples i0..i1
    for (let i = i0; i < i1; i++) {
      const f0 = test(pts[i]), f1 = test(pts[i + 1]);
      if ((f0 <= 0 && f1 > 0) || (f0 >= 0 && f1 < 0)) return as[i] + ((as[i + 1] - as[i]) * f0) / (f0 - f1);
    }
    return test(pts[i0]) * test(pts[i1]) > 0 && Math.abs(test(pts[i0])) < Math.abs(test(pts[i1])) ? as[i0] : as[i1];
  };
  let iF = 0, iR = NS;
  for (let i = 0; i <= NS; i++) if (pts[i][0] > 0.86) { iF = i; break; }
  for (let i = NS; i >= 0; i--) if (pts[i][0] > 0.84) { iR = i; break; }
  return {
    A, at,
    aZ: (z) => find((p) => p[2] - z, Math.floor(NS * 0.08), Math.floor(NS * 0.93)),
    aXF: (x) => find((p) => p[0] - x, 0, iF),
    aXR: (x) => find((p) => p[0] - x, iR, NS),
  };
}

// ---------------------------------------------------------------- the waist curve W (authored part: nose lip to spoiler tip)

/** [x, y, z] from the centre of the bonnet lip, back along the bonnet shut line, the belt, the tail shoulder, to the spoiler tip. */
export const W_KEYS: V3[] = [
  [0, 0.705, 2.17], [0.1, 0.706, 2.167], [0.22, 0.712, 2.15], [0.36, 0.724, 2.105], [0.47, 0.742, 2.0], [0.555, 0.768, 1.84], [0.618, 0.798, 1.64], [0.66, 0.828, 1.42], [0.695, 0.862, 1.22],
  [0.73, 0.905, 1.1], [0.765, 0.938, 1.03], [0.798, 0.95, 0.97], [0.817, 0.948, 0.8], [0.824, 0.95, 0.4], [0.826, 0.962, 0], [0.825, 0.982, -0.4], [0.82, 1.012, -0.8],
  [0.808, 1.045, -1.15], [0.78, 1.09, -1.45], [0.74, 1.14, -1.66], [0.714, 1.165, -1.8], [0.718, 1.176, -1.92], [0.72, 1.183, -2.02], [0.72, 1.187, -2.08],
];
/** Indices into W_KEYS of the corners the patches use. */
export const WK = { bonnetCorner: 3, cowl: 10, dloFront: 11, dloRear: 20, tip: W_KEYS.length - 1 };

// ---------------------------------------------------------------- tub section profiles ([inset d, height y] x 13 columns)

export const TUB_COLS = 13;
type Profile = P2[];
const PROFILES: { where: ['f' | 's' | 'r', number]; cols: Profile }[] = [
  // nose centre (twice, so the section is flat across the middle)
  ...[0, 0.3].map((x) => ({ where: ['f', x] as ['f', number], cols: [[-0.2, 0.235], [-0.05, 0.22], [-0.02, 0.245], [-0.01, 0.32], [-0.003, 0.42], [0, 0.5], [-0.005, 0.57], [-0.022, 0.615], [-0.05, 0.655], [-0.065, 0.672], [-0.09, 0.69], [-0.11, 0.7], [-0.13, 0.705]] as Profile })),
  // front corner (under the headlamp)
  { where: ['f', 0.78], cols: [[-0.25, 0.23], [-0.06, 0.21], [-0.03, 0.24], [-0.015, 0.32], [-0.005, 0.42], [0, 0.5], [-0.006, 0.58], [-0.02, 0.65], [-0.045, 0.71], [-0.06, 0.725], [-0.1, 0.75], [-0.17, 0.775], [-0.24, 0.785]] },
  // wing over the front wheel
  { where: ['s', AXLE_F], cols: [[-0.3, 0.2], [-0.06, 0.18], [-0.03, 0.22], [-0.018, 0.3], [-0.008, 0.4], [-0.002, 0.5], [0, 0.62], [-0.006, 0.72], [-0.022, 0.815], [-0.028, 0.826], [-0.075, 0.842], [-0.15, 0.846], [-0.22, 0.84]] },
  // front door, just behind the A-pillar foot
  { where: ['s', 0.8], cols: [[-0.3, 0.195], [-0.03, 0.188], [-0.012, 0.2], [-0.02, 0.3], [-0.013, 0.4], [-0.004, 0.5], [0, 0.62], [-0.004, 0.76], [-0.012, 0.884], [-0.016, 0.893], [-0.03, 0.915], [-0.046, 0.934], [-0.063, 0.948]] },
  // middle of the front door
  { where: ['s', 0.1], cols: [[-0.3, 0.195], [-0.03, 0.188], [-0.012, 0.2], [-0.02, 0.3], [-0.014, 0.4], [-0.005, 0.5], [0, 0.62], [-0.004, 0.77], [-0.012, 0.925], [-0.016, 0.934], [-0.028, 0.944], [-0.041, 0.953], [-0.054, 0.96]] },
  // rear door
  { where: ['s', -0.7], cols: [[-0.3, 0.195], [-0.03, 0.188], [-0.012, 0.2], [-0.021, 0.31], [-0.016, 0.43], [-0.006, 0.54], [0, 0.66], [-0.004, 0.8], [-0.012, 0.957], [-0.016, 0.966], [-0.03, 0.982], [-0.046, 0.995], [-0.06, 1.004]] },
  // rear wheel
  { where: ['s', AXLE_R], cols: [[-0.3, 0.22], [-0.06, 0.21], [-0.03, 0.24], [-0.018, 0.33], [-0.008, 0.45], [-0.002, 0.57], [0, 0.69], [-0.004, 0.85], [-0.012, 1.012], [-0.017, 1.022], [-0.04, 1.045], [-0.065, 1.063], [-0.09, 1.076]] },
  // tail-lamp tip (the shoulder ledge opens out above the crease)
  { where: ['s', -1.8], cols: [[-0.28, 0.27], [-0.06, 0.26], [-0.03, 0.29], [-0.015, 0.38], [-0.004, 0.5], [0, 0.62], [-0.002, 0.76], [-0.008, 0.92], [-0.02, 1.082], [-0.026, 1.094], [-0.06, 1.125], [-0.105, 1.15], [-0.15, 1.165]] },
  // rear corner (the tail lamp)
  { where: ['r', 0.78], cols: [[-0.25, 0.32], [-0.06, 0.31], [-0.025, 0.34], [-0.008, 0.43], [0, 0.55], [-0.003, 0.68], [-0.008, 0.8], [-0.014, 0.92], [-0.02, 1.03], [-0.028, 1.075], [-0.06, 1.125], [-0.09, 1.165], [-0.11, 1.188]] },
  // tail centre (twice)
  ...[0.3, 0].map((x) => ({ where: ['r', x] as ['r', number], cols: [[-0.25, 0.34], [-0.06, 0.33], [-0.02, 0.36], [-0.006, 0.44], [0, 0.56], [-0.004, 0.66], [-0.012, 0.73], [-0.03, 0.8], [-0.035, 0.92], [-0.04, 1.02], [-0.075, 1.08], [-0.09, 1.165], [-0.03, 1.19]] as Profile })),
];

// ---------------------------------------------------------------- canopy lines

/** Roof centreline: [z, y]. */
export const CENTRE_KEYS: P2[] = [[1.18, 0.93], [0.9, 1.07], [0.6, 1.22], [0.35, 1.335], [0.2, 1.392], [0, 1.445], [-0.25, 1.47], [-0.6, 1.462], [-1.0, 1.425], [-1.4, 1.36], [-1.8, 1.275], [-2.05, 1.215], [-2.215, 1.19]];
/** Roof-to-side corner (A-pillar, cant rail, tail shoulder): [z, x, y]. */
export const RAIL_KEYS: V3[] = [[0.97, 0.798, 0.95], [0.7, 0.74, 1.1], [0.45, 0.675, 1.24], [0.2, 0.63, 1.345], [0, 0.605, 1.395], [-0.3, 0.59, 1.425], [-0.7, 0.59, 1.418], [-1.1, 0.612, 1.375], [-1.5, 0.668, 1.28], [-1.8, 0.714, 1.165], [-1.95, 0.719, 1.178], [-2.08, 0.72, 1.187]];
/** Station parameter f (0 screen base, 1 spoiler edge) to z of the centreline, the rail and the belt. */
const F_CENTRE: P2[] = [[0, 1.18], [0.1, 0.9], [0.2, 0.6], [0.3, 0.3], [0.42, -0.15], [0.6, -0.85], [0.72, -1.3], [0.86, -1.82], [0.94, -2.08], [1, -2.215]];
const F_RAIL: P2[] = [[0, 0.97], [0.1, 0.72], [0.2, 0.46], [0.3, 0.18], [0.42, -0.25], [0.6, -0.95], [0.72, -1.4], [0.86, -1.8], [0.94, -1.97], [1, -2.08]];
const F_BELT: P2[] = [[0, 0.97], [0.1, 0.74], [0.2, 0.47], [0.3, 0.19], [0.42, -0.25], [0.6, -0.95], [0.72, -1.4], [0.86, -1.8], [0.94, -1.97], [1, -2.08]];

/** Bonnet centreline [z, y] and rear edge centre. */
export const BONNET_CENTRE: P2[] = [[2.17, 0.705], [2.05, 0.75], [1.85, 0.806], [1.55, 0.872], [1.3, 0.918], [1.12, 0.948]];
const BONNET_REAR_Z = 1.12;

export interface Body {
  plan: Plan;
  /** Tub: u in [0,1] = arc from the nose centre to the tail centre along the plan outline; v up from the underside to W. */
  tub: Surface;
  bonnet: Surface;
  canopy: Surface;
  tubPatch: BPatch;
  /** Tub u for an arc position. */
  uA(a: number): number;
  /** W as a polyline of [x,y,z] from the nose centre to the tail centre (dense). */
  W: V3[];
  wAtZ(z: number): V3;
  centreY(z: number): number;
  /** Canopy / bonnet parameter mapping: v of the centre column is 0 in these surfaces. */
  railAt(z: number): V3;
  stations: { a: number; p: V3; n: V3; t: V3 }[];
  /** Point of the tub at arc a (m from the nose centre along the plan outline) and height y, with its frame:
   *  n outward normal, t along the body toward the tail, b up the section. */
  tubAt(a: number, y: number): { p: V3; n: V3; t: V3; b: V3 };
}

/** Displacement laid over the tub (wheel-arch lips and the like): position in, offset out. */
function tubRelief(p: V3, nrm: V3): V3 {
  let dx = 0;
  if (Math.abs(p[0]) > 0.6) {
    for (const az of [AXLE_F, AXLE_R]) {
      const r = Math.hypot(p[2] - az, p[1] - WHEEL_Y) - ARCH_R;
      if (r < 0.13) dx += 0.0085 * (1 - qstep(0.004, 0.13, r));
    }
  }
  return [nrm[0] * dx, 0, nrm[2] * dx];
}

let cached: Body | null = null;
export function priusBody(): Body {
  if (cached) return cached;
  const plan = makePlan();

  // ---- W, authored part, as a curve (mirrored keys ahead of the nose so it crosses the centre squarely)
  const wKeys: V3[] = [...W_KEYS.slice(1, 4).reverse().map((k) => [-k[0], k[1], k[2]] as V3), ...W_KEYS];
  const wParam: number[] = [0];
  for (let i = 1; i < wKeys.length; i++) wParam.push(wParam[i - 1] + Math.sqrt(len(sub(wKeys[i], wKeys[i - 1]))));
  const wx = cspline(wKeys.map((k, i) => [wParam[i], k[0]] as P2)), wy = cspline(wKeys.map((k, i) => [wParam[i], k[1]] as P2)), wz = cspline(wKeys.map((k, i) => [wParam[i], k[2]] as P2));
  const q0 = wParam[3], q1 = wParam[wParam.length - 1];
  const qKey = (i: number) => wParam[i + 3];
  const wAt = (q: number): V3 => [wx(q), wy(q), wz(q)];
  const wSide: V3[] = [];
  const NW = 3000;
  for (let i = 0; i <= NW; i++) wSide.push(wAt(lerp(q0, q1, i / NW)));
  wSide[0][0] = 0;
  const iDlo = Math.round(((qKey(WK.cowl) - q0) / (q1 - q0)) * NW);
  const wAtZ = (z: number): V3 => {
    for (let i = iDlo - 60; i < NW; i++) if (wSide[i][2] >= z && wSide[i + 1][2] < z) {
      const t = (wSide[i][2] - z) / (wSide[i][2] - wSide[i + 1][2]);
      return [lerp(wSide[i][0], wSide[i + 1][0], t), lerp(wSide[i][1], wSide[i + 1][1], t), z];
    }
    return z > 0 ? wSide[iDlo - 60] : wSide[NW];
  };

  // ---- canopy
  const centreY = cspline(CENTRE_KEYS.slice().reverse());
  const railX = cspline(RAIL_KEYS.map((k) => [k[0], k[1]] as P2).reverse()), railY = cspline(RAIL_KEYS.map((k) => [k[0], k[2]] as P2).reverse());
  const railAt = (z: number): V3 => [railX(z), railY(z), z];
  const fC = pchip(F_CENTRE), fR = pchip(F_RAIL), fB = pchip(F_BELT);
  const CS = 34, CG = 3, CC = 9; // stations, ghost columns, real columns
  const tip = W_KEYS[WK.tip];
  const beltCtrl = fitBCurve(CS, (t) => (t >= 1 ? tip : wAtZ(fB(t))));
  const canopyCtrl: V3[][] = [];
  for (let i = 0; i < CS; i++) {
    const f = greville(CS, i);
    const zc = fC(f), zr = fR(f);
    const C: V3 = [0, centreY(zc), zc];
    const R: V3 = f >= 1 ? tip : f <= 0 ? wAtZ(0.97) : railAt(zr);
    const B: V3 = beltCtrl[i];
    // towards the spoiler the ribs turn the tail corner: flat across, then sweeping forward into the side
    const tb = sstep(0.86, 1, f), m = 2 + 4 * tb;
    const roof = (g: number): V3 => { const gm = Math.pow(g, m); return [R[0] * lerp(g, 1 - (1 - g) * (1 - g), tb), C[1] + (R[1] - C[1]) * lerp(g * g, gm, tb * 0.999), C[2] + (R[2] - C[2]) * gm]; };
    // how far the side has opened (0 at the screen foot and the spoiler tip)
    const open = clamp(len(sub(R, B)) / 0.12);
    const bulge = 0.014 * open;
    const side = (g: number): V3 => { const p: V3 = [lerp(R[0], B[0], g), lerp(R[1], B[1], g), lerp(R[2], B[2], g)]; p[0] += bulge * 4 * g * (1 - g); return p; };
    const real: V3[] = [roof(0), roof(0.3), roof(0.6), roof(0.86), R, side(0.14), side(0.42), side(0.72), B];
    // ghost columns: mirror images of columns 1..3
    canopyCtrl.push([real[3], real[2], real[1]].map((p) => [-p[0], p[1], p[2]] as V3).concat(real));
  }
  const canopyPatch = new BPatch(canopyCtrl);
  const cV0 = 2 / (CG + CC - 3);
  const canopy = new Surface((u, v) => canopyPatch.at(u, cV0 + v * (1 - cV0)), true);

  // ---- W: authored part to the tip, then the canopy's own rear rib to the tail centre
  const W: V3[] = wSide.slice();
  for (let i = 1; i <= 400; i++) W.push(canopy.fn(1, 1 - i / 400));
  W[W.length - 1][0] = 0;

  // ---- tub
  const M = Math.round(plan.A / 0.105);
  const h = plan.A / M;
  const profAt = PROFILES.map((p) => (p.where[0] === 's' ? plan.aZ(p.where[1]) : p.where[0] === 'f' ? plan.aXF(p.where[1]) : plan.aXR(p.where[1])));
  const colD: ((a: number) => number)[] = [], colY: ((a: number) => number)[] = [];
  for (let j = 0; j < TUB_COLS; j++) {
    colD.push(pchip(PROFILES.map((p, k) => [profAt[k], p.cols[j][0]] as P2)));
    colY.push(pchip(PROFILES.map((p, k) => [profAt[k], p.cols[j][1]] as P2)));
  }
  const stations: Body['stations'] = [];
  for (let i = 0; i <= M; i++) { const a = i * h; stations.push({ a, ...plan.at(a) }); }
  // where W crosses each station's plane
  const wHit = stations.map((s, i) => {
    if (i === 0) return W[0];
    if (i === M) return W[W.length - 1];
    let best: V3 | null = null, bd = Infinity;
    for (let k = 0; k < W.length - 1; k++) {
      const f0 = dot(sub(W[k], s.p), s.t), f1 = dot(sub(W[k + 1], s.p), s.t);
      if (f0 * f1 > 0) continue;
      const t = f0 / (f0 - f1 || 1);
      const p: V3 = [lerp(W[k][0], W[k + 1][0], t), lerp(W[k][1], W[k + 1][1], t), lerp(W[k][2], W[k + 1][2], t)];
      const d = dot(sub(p, s.p), s.n);
      if (d > 0.05 || d < -0.6 || p[0] < -1e-6) continue;
      const dist = Math.hypot(p[0] - s.p[0], p[2] - s.p[2]);
      if (dist < bd) { bd = dist; best = p; }
    }
    if (!best) throw new Error('W misses tub station ' + i);
    return best;
  });
  const ctrl: V3[][] = [];
  const stationCtrl = (i: number): V3[] => {
    const s = stations[i];
    // the first and last two stations share the centre's heights and insets, so the surface is square to the centre plane
    const a = s.a;
    const cols: V3[] = [];
    const top = wHit[i];
    const dTop = dot(sub(top, s.p), s.n), yTop = top[1];
    const ddTop = dTop - colD[TUB_COLS - 1](a), dyTop = yTop - colY[TUB_COLS - 1](a);
    for (let j = 0; j < TUB_COLS; j++) {
      let d = colD[j](a), y = colY[j](a);
      const w = j >= TUB_COLS - 2 ? 1 : j === TUB_COLS - 3 ? 0.5 : 0;
      d += ddTop * w;
      y += dyTop * w;
      cols.push([s.p[0] + s.n[0] * d, y, s.p[2] + s.n[2] * d]);
    }
    return cols;
  };
  const real: V3[][] = stations.map((_, i) => stationCtrl(i));
  for (const c of real[0]) c[0] = 0;
  for (const c of real[M]) c[0] = 0;
  const mir = (row: V3[]) => row.map((p) => [-p[0], p[1], p[2]] as V3);
  ctrl.push(mir(real[3]), mir(real[2]), mir(real[1]), ...real, mir(real[M - 1]), mir(real[M - 2]), mir(real[M - 3]));
  const tubPatch = new BPatch(ctrl);
  const spans = ctrl.length - 3;
  const uc0 = 2 / spans, uc1 = 1 - 2 / spans;
  // pull the top ring onto W (control points of an approximating spline cut corners)
  for (let it = 0; it < 12; it++) {
    for (let i = 1; i < M; i++) {
      const got = tubPatch.at(lerp(uc0, uc1, i / M), 1);
      const e = sub(wHit[i], got);
      for (const j of [TUB_COLS - 1, TUB_COLS - 2]) tubPatch.setCtrl(i + 3, j, add(tubPatch.ctrlAt(i + 3, j), e));
    }
    for (let m = 1; m <= 3; m++) for (const j of [TUB_COLS - 1, TUB_COLS - 2]) {
      const a = tubPatch.ctrlAt(3 + m, j), b = tubPatch.ctrlAt(M + 3 - m, j);
      tubPatch.setCtrl(3 - m, j, [-a[0], a[1], a[2]]);
      tubPatch.setCtrl(M + 3 + m, j, [-b[0], b[1], b[2]]);
    }
  }
  const tubBase = (u: number, v: number) => tubPatch.at(lerp(uc0, uc1, u), v);
  const tub = new Surface((u, v) => {
    const p = tubBase(u, v);
    const s = plan.at(u * plan.A);
    const r = tubRelief(p, s.n);
    return [p[0] + r[0], p[1] + r[1], p[2] + r[2]];
  });
  const uA = (a: number) => a / plan.A;

  // ---- bonnet: ribs from the centreline out to the shut line; tangent to the tub along the lip and the sides
  const BS = 14, BC = 9;
  const qC = qKey(WK.bonnetCorner), qK = qKey(WK.cowl);
  const bonY = cspline(BONNET_CENTRE.slice().reverse());
  const cowlPt = wAt(qK);
  const tubCross = (p: V3): V3 => {
    // direction in which the tub arrives at W near p (unit, pointing up and inboard)
    let bi = 1, bd = Infinity;
    for (let i = 0; i <= M; i++) { const d = len(sub(wHit[i], p)); if (d < bd) { bd = d; bi = i; } }
    let u = bi / M;
    // refine along the edge
    for (let it = 0; it < 3; it++) {
      const a = tubBase(u, 1), b = tubBase(Math.min(1, u + 1e-3), 1);
      const tg = sub(b, a);
      u = clamp(u + (dot(sub(p, a), tg) / dot(tg, tg)) * 1e-3);
    }
    return norm(sub(tubBase(u, 1), tubBase(u, 0.985)));
  };
  const sideCtrl = fitBCurve(BS, (t) => wAt(lerp(qC, qK, t)));
  const bonCtrl: V3[][] = [];
  for (let i = 0; i < BS; i++) {
    const f = greville(BS, i);
    const zc = lerp(W_KEYS[0][2], BONNET_REAR_Z, f);
    const C: V3 = [0, bonY(zc), zc];
    const E = sideCtrl[i];
    const rib = (g: number): V3 => [E[0] * g, C[1] + (E[1] - C[1]) * g * g, C[2] + (E[2] - C[2]) * g * g];
    const real: V3[] = [];
    for (let j = 0; j < BC; j++) real.push(rib(j / (BC - 1)));
    // leave the shut line in the direction the wing arrives
    const T = tubCross(E);
    const dl = len(sub(real[BC - 1], real[BC - 2]));
    const blend = 1 - sstep(0.82, 1, f); // free at the cowl corner
    real[BC - 2] = add(mul(real[BC - 2], 1 - blend), mul(add(E, mul(T, dl)), blend));
    const p3 = add(E, mul(T, dl * 2));
    real[BC - 3] = add(mul(real[BC - 3], 1 - blend * 0.45), mul(p3, blend * 0.45));
    bonCtrl.push([real[3], real[2], real[1]].map((p) => [-p[0], p[1], p[2]] as V3).concat(real));
  }
  // the lip row follows W exactly; the row behind it leaves in the tub's direction
  {
    const n = 3 + BC, v0 = 2 / (n - 3);
    const lipF = (t: number): V3 => { const g = (t - v0) / (1 - v0); const p = wAt(lerp(q0, qC, Math.abs(g))); return [g < 0 ? -p[0] : p[0], p[1], p[2]]; };
    const lip = fitBCurve(n, lipF);
    for (let j = 0; j < n; j++) {
      const m = 6 - j; // mirror partner of a ghost column
      const p = j < 3 ? ([-lip[m][0], lip[m][1], lip[m][2]] as V3) : lip[j];
      if (j === 3) p[0] = 0;
      const old0 = bonCtrl[0][j], old1 = bonCtrl[1][j];
      const dl = len(sub(old1, old0));
      const T = tubCross([Math.abs(p[0]), p[1], p[2]]);
      if (p[0] < 0) T[0] = -T[0];
      bonCtrl[0][j] = p;
      if (j < n - 1) bonCtrl[1][j] = add(p, mul(T, dl));
    }
  }
  const bonPatch = new BPatch(bonCtrl);
  const bV0 = 2 / (3 + BC - 3);
  const bonnet = new Surface((u, v) => bonPatch.at(u, bV0 + v * (1 - bV0)), true);
  void cowlPt; void cross;

  const tubAt = (a: number, y: number) => {
    const u = clamp(a / plan.A);
    let lo = 0.12, hi = 1;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (tub.fn(u, m)[1] < y) lo = m; else hi = m; }
    const v = (lo + hi) / 2, h = 1e-4;
    const p = tub.fn(u, v);
    const t = norm(sub(tub.fn(Math.min(1, u + h), v), tub.fn(Math.max(0, u - h), v)));
    const n = tub.normal(u, v);
    return { p, n, t, b: cross(n, t) };
  };
  cached = { plan, tub, bonnet, canopy, tubPatch, uA, W, wAtZ, centreY, railAt, stations, tubAt };
  return cached;
}
