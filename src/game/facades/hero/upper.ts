import { Buf, M, type Hole, type Prof, type RGB, cyma, hash, mulc, paint, quarter, wallFace, type V3 } from './geo';
import type { HeroLod, HeroUnit, StoreySpec } from './types';

// Upper facade in plaster: the wall with its real openings and reveals, party and bay pilasters with
// composite capitals modelled leaf by leaf, the entablature between the storeys built from its
// measured profile with separate dentils and acanthus modillions, moulded archivolts, the top cornice.

/** the party lines this unit builds: -1 left, 1 right */
export const partySides = (u: HeroUnit): number[] => [-1, 1].filter((sx) => (u.party ?? [true, true])[sx < 0 ? 0 : 1]);
export const bayX = (u: HeroUnit, i: number) => (i - (u.bays - 1) / 2) * u.bayPitch;

/** entablature profile [out, up] from the measured bands (docs/facades/HERO_MEASUREMENTS.md, E1-E14) */
export function entablatureProfile(u: HeroUnit): { prof: Prof; dentY: [number, number]; dentO: [number, number]; modY: [number, number]; modO: number; top: number } {
  const e = u.entablature;
  const a = e.architrave, d = a + e.dentil, b = d + e.band, m = b + e.modillion, c = m + e.corona;
  const co = e.coronaOut;
  const prof: Prof = [
    [0, 0], [0.02, 0], [0.02, a * 0.42], [0.034, a * 0.42], [0.034, a * 0.78], ...cyma(0.034, a * 0.78, 0.062, a, true, 2),
    [0.062, a + 0.006], [0.046, a + 0.006], [0.046, d - 0.004], [0.1, d - 0.004], [0.1, d + e.band * 0.55], ...quarter(0.1, d + e.band * 0.55, 0.122, b, false, 2),
    [0.122, m], [co, m], [co, m + e.corona * 0.46], ...cyma(co, m + e.corona * 0.46, co + 0.06, m + e.corona * 0.88, true, 3), [co + 0.06, c], [0.02, c + 0.055], [0, c + 0.055],
  ];
  return { prof, dentY: [a + 0.006, d - 0.006], dentO: [0.046, 0.098], modY: [b + 0.004, m], modO: 0.122, top: c + 0.055 };
}

/** a smooth sheet through a grid of points (rows bottom to top, points left to right), lit from the side the rows wind counter-clockwise on; `back` adds the other side from row `back` up */
function sheet(b: Buf, G: V3[][], back = -1) {
  const R = G.length, C = G[0].length;
  const N: V3[][] = G.map((row, i) => row.map((_, j) => {
    const a = G[Math.min(R - 1, i + 1)][j], c = G[Math.max(0, i - 1)][j], d = G[i][Math.min(C - 1, j + 1)], e = G[i][Math.max(0, j - 1)];
    const tx = a[0] - c[0], ty = a[1] - c[1], tz = a[2] - c[2], sx = d[0] - e[0], sy = d[1] - e[1], sz = d[2] - e[2];
    const nx = sy * tz - sz * ty, ny = sz * tx - sx * tz, nz = sx * ty - sy * tx, l = Math.hypot(nx, ny, nz) || 1;
    return [nx / l, ny / l, nz / l] as V3;
  }));
  const neg = (n: V3): V3 => [-n[0], -n[1], -n[2]];
  for (let i = 0; i + 1 < R; i++)
    for (let j = 0; j + 1 < C; j++) {
      b.quadN(G[i][j], G[i][j + 1], G[i + 1][j + 1], G[i + 1][j], N[i][j], N[i][j + 1], N[i + 1][j + 1], N[i + 1][j]);
      if (back >= 0 && i >= back) b.quadN(G[i][j + 1], G[i][j], G[i + 1][j], G[i + 1][j + 1], neg(N[i][j + 1]), neg(N[i][j]), neg(N[i + 1][j]), neg(N[i + 1][j + 1]));
    }
}

/**
 * An acanthus leaf: a dished blade with a raised midrib and lobed edges that rises `h`, leans out and
 * rolls over forwards at the tip. Modelled as a small grid so the roll and the dish catch the light.
 */
function leaf(b: Buf, x: number, y: number, z: number, w: number, h: number, lean: number, segs: number, ax = 0) {
  // ax rotates the leaf about the vertical through (x, z): 0 faces +z, PI/2 faces +x
  const ca = Math.cos(ax), sa = Math.sin(ax);
  const P = (lx: number, ly: number, lz: number): V3 => [x + lx * ca + lz * sa, y + ly, z - lx * sa + lz * ca];
  const cols = segs >= 8 ? 6 : 4, rows = segs >= 8 ? 10 : 6;
  const roll = h * 0.2; // radius of the roll at the tip
  const row = (j: number): V3[] => {
    const t = j / rows;
    // spine: straight lean up to 70 % of the height, then round a quarter circle and a little more
    let sy: number, sz: number;
    if (t < 0.7) { sy = (t / 0.7) * (h - roll); sz = lean * Math.pow(t / 0.7, 2); }
    else { const a = ((t - 0.7) / 0.3) * 2.2; sy = h - roll + Math.sin(a) * roll; sz = lean + (1 - Math.cos(a)) * roll; }
    // width: full by a third of the way up, rounded top; five lobes scallop the edge
    const env = Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84) * 0.98), 0.5);
    const lobe = 1 - 0.2 * Math.pow(Math.abs(Math.sin(t * Math.PI * 4.5)), 0.7);
    const hw = (w / 2) * env * lobe * (t > 0.7 ? 1 - (t - 0.7) * 1.1 : 1);
    const out: V3[] = [];
    for (let i = 0; i <= cols; i++) {
      const s = (i / cols) * 2 - 1;
      // dished: edges come forward; midrib stands proud
      const dish = w * 0.22 * Math.pow(Math.abs(s), 1.6) + w * 0.07 * Math.max(0, 1 - Math.abs(s) * 3.2);
      out.push(P(s * hw, sy, sz + dish + 0.003));
    }
    return out;
  };
  // smooth normals over the grid; the roll at the tip shows its back, so that part is two-sided
  const G: V3[][] = [];
  for (let j = 0; j <= rows; j++) G.push(row(j));
  sheet(b, G, Math.floor(rows * 0.6));
}

/** spiral volute as a stepped disc facing +z */
function volute(b: Buf, cx: number, cy: number, z: number, r: number, thick: number, flip: boolean, segs: number) {
  const turns = 1.6, N = Math.round(segs * turns);
  const pt = (i: number): [number, number, number] => {
    const t = i / N, a = t * turns * Math.PI * 2, rr = r * (1 - 0.72 * t);
    return [cx + Math.cos(a) * rr * (flip ? -1 : 1), cy - Math.sin(a) * rr, rr];
  };
  for (let i = 0; i < N; i++) {
    const p = pt(i), q = pt(i + 1);
    const band = 0.3;
    const pi: V3 = [cx + (p[0] - cx) * (1 - band), cy + (p[1] - cy) * (1 - band), z + thick], qi: V3 = [cx + (q[0] - cx) * (1 - band), cy + (q[1] - cy) * (1 - band), z + thick];
    const po: V3 = [p[0], p[1], z + thick], qo: V3 = [q[0], q[1], z + thick];
    if (flip) { b.quad(po, qo, qi, pi); b.quad([p[0], p[1], z], [q[0], q[1], z], qo, po); }
    else { b.quad(qo, po, pi, qi); b.quad([q[0], q[1], z], [p[0], p[1], z], po, qo); }
    // the sunk channel between the turns
    const pc: V3 = [pi[0], pi[1], z + thick * 0.55], qc: V3 = [qi[0], qi[1], z + thick * 0.55];
    if (flip) b.quad(pi, qi, qc, pc); else b.quad(qi, pi, pc, qc);
  }
  b.push(M.T(cx, cy, z + thick * 0.5).multiply(M.RX(Math.PI / 2)));
  b.lathe([[r * 0.2, 0], [r * 0.2, thick * 0.6], [r * 0.12, thick * 0.75], [0, thick * 0.78]], Math.max(6, segs >> 1));
  b.pop();
}

/**
 * Composite capital on a pilaster: astragal, two rows of acanthus, volutes at the corners, egg moulding,
 * moulded abacus. (cx, y0) is the middle of its foot on the wall plane z; it is `sw` wide at the foot,
 * `w` wide at the abacus, `h` high and stands `out` from the wall.
 */
export function capital(b: Buf, cx: number, y0: number, z: number, sw: number, w: number, h: number, out: number, lod: HeroLod) {
  const segs = lod === 0 ? 8 : 5;
  const topOut = out + (w - sw) * 0.42;
  // bell
  const yb = y0 + h * 0.06, yt = y0 + h * 0.8;
  const A: V3 = [cx - sw / 2, yb, z + out], B: V3 = [cx + sw / 2, yb, z + out], C: V3 = [cx + w * 0.36, yt, z + topOut * 0.8], D: V3 = [cx - w * 0.36, yt, z + topOut * 0.8];
  b.quad(A, B, C, D);
  b.quad([cx - sw / 2, yb, z], A, D, [cx - w * 0.36, yt, z]);
  b.quad(B, [cx + sw / 2, yb, z], [cx + w * 0.36, yt, z], C);
  // astragal
  b.mould([[0, 0], [0.008, 0], ...quarter(0.008, 0, 0.017, h * 0.025, true, 3), ...quarter(0.017, h * 0.025, 0.008, h * 0.05, false, 3), [0, h * 0.05]].map(([o, y]) => [o + out, y] as [number, number]), cx - sw / 2, cx + sw / 2, y0, z, { retL: true, retR: true, seg: 9 });
  if (lod <= 1) {
    // lower row: leaves across the face and one on each return, edges overlapping
    // (the photograph's capitals are crowded: leaves overlap their neighbours by a third and hide the bell)
    const nl = sw > 0.25 ? 5 : 4, lw = (sw / nl) * 1.55, lh = h * 0.42;
    for (let i = 0; i < nl; i++) leaf(b, cx + ((i + 0.5) / nl - 0.5) * sw * 1.02, yb, z + out, lw, lh, h * 0.07, segs);
    leaf(b, cx - sw / 2 - 0.002, yb, z + out * 0.5, Math.max(out * 1.2, lw * 0.7), lh, h * 0.06, segs, -Math.PI / 2);
    leaf(b, cx + sw / 2 + 0.002, yb, z + out * 0.5, Math.max(out * 1.2, lw * 0.7), lh, h * 0.06, segs, Math.PI / 2);
    // upper row: between those of the lower row, taller, leaning out with the bell; one under each volute
    const uh = h * 0.68, bellLean = (topOut * 0.8 - out) * 0.75;
    for (let i = 0; i < nl - 1; i++) leaf(b, cx + ((i + 1) / nl - 0.5) * sw * 1.05, yb + h * 0.03, z + out + 0.006, lw * 1.1, uh, bellLean + h * 0.05, segs);
    leaf(b, cx - sw * 0.5, yb + h * 0.03, z + out * 0.92, lw * 1.05, uh, bellLean + h * 0.08, segs, -Math.PI / 4);
    leaf(b, cx + sw * 0.5, yb + h * 0.03, z + out * 0.92, lw * 1.05, uh, bellLean + h * 0.08, segs, Math.PI / 4);
    // a third rank behind: tall stalks that carry the volutes and the flower, filling what was bare bell
    for (let i = 0; i < nl; i++) leaf(b, cx + ((i + 0.5) / nl - 0.5) * sw * 0.9, yb + h * 0.1, z + out + 0.002, lw * 0.8, h * 0.74, bellLean * 1.05 + h * 0.02, segs);
    // the flower in the middle of the abacus
    b.push(M.T(cx, yt + h * 0.1, z + topOut * 0.97).multiply(M.RX(Math.PI / 2)));
    b.lathe([[h * 0.085, 0], [h * 0.08, h * 0.02], [h * 0.05, h * 0.045], [h * 0.03, h * 0.04], [0, h * 0.06]], lod === 0 ? 10 : 6);
    b.pop();
    // volutes
    const vr = h * 0.17;
    volute(b, cx - w / 2 + vr * 0.9, yt - vr * 0.25, z + topOut * 0.78, vr, 0.03 + h * 0.03, true, lod === 0 ? 14 : 8);
    volute(b, cx + w / 2 - vr * 0.9, yt - vr * 0.25, z + topOut * 0.78, vr, 0.03 + h * 0.03, false, lod === 0 ? 14 : 8);
    // egg moulding between the volutes
    const ne = Math.max(3, Math.round((w * 0.5) / (h * 0.11)));
    for (let i = 0; i < ne; i++) {
      const ex = cx + ((i + 0.5) / ne - 0.5) * w * 0.5;
      b.push(M.T(ex, yt - h * 0.035, z + topOut * 0.8).multiply(M.RX(Math.PI / 2)));
      b.lathe([[h * 0.045, 0], [h * 0.04, h * 0.03], [h * 0.022, h * 0.05], [0, h * 0.055]], lod === 0 ? 8 : 5);
      b.pop();
    }
  }
  // abacus
  const ab: Prof = [[0, 0], [topOut * 0.86, 0], ...quarter(topOut * 0.86, 0, topOut * 0.94, h * 0.07, false, 2), [topOut, h * 0.07], [topOut, h * 0.16], [topOut * 0.96, h * 0.2], [0, h * 0.2]];
  b.mould(ab, cx - w * 0.36 - (topOut * 0.14), cx + w * 0.36 + (topOut * 0.14), yt, z, { retL: true, retR: true, seg: 9 });
}

/** scroll console (modillion) under the corona with an acanthus leaf laid along its underside */
function modillion(b: Buf, cx: number, yTop: number, z: number, w: number, h: number, out: number, lod: HeroLod) {
  // side profile in (z, y), y down from the soffit
  const side: [number, number][] = [[0, 0], [out, 0], [out, -h * 0.3], [out * 0.93, -h * 0.5], [out * 0.72, -h * 0.58], [out * 0.5, -h * 0.72], [out * 0.22, -h * 0.98], [0.012, -h], [0, -h]];
  const P = (x: number, p: [number, number]): V3 => [x, yTop + p[1], z + p[0]];
  const x0 = cx - w / 2, x1 = cx + w / 2;
  for (let i = 0; i + 1 < side.length; i++) {
    if (i === 0) continue; // top is against the soffit
    b.quad(P(x0, side[i + 1]), P(x1, side[i + 1]), P(x1, side[i]), P(x0, side[i]));
  }
  // cheeks: fans from the top back corner
  for (let i = 1; i + 1 < side.length; i++) {
    b.tri(P(x0, side[0]), P(x0, side[i + 1]), P(x0, side[i]));
    b.tri(P(x1, side[0]), P(x1, side[i]), P(x1, side[i + 1]));
  }
  if (lod > 1) return;
  if (lod === 0) {
    // the scroll cut into each cheek, front and back (deep enough to hold a shadow)
    for (const [x, ry, fl] of [[x1 + 0.001, Math.PI / 2, false], [x0 - 0.001, -Math.PI / 2, true]] as const) {
      b.push(M.T(x, yTop - h * 0.5, z + out * 0.7).multiply(M.RY(ry)));
      volute(b, 0, 0, 0, h * 0.34, 0.007, fl, 9);
      b.pop();
      b.push(M.T(x, yTop - h * 0.74, z + out * 0.2).multiply(M.RY(ry)));
      volute(b, 0, 0, 0, h * 0.2, 0.006, !fl, 7);
      b.pop();
    }
  }
  // leaf on the underside, tip at the front scroll
  const n = lod === 0 ? 8 : 5;
  let prev: [V3, V3, V3] | null = null;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const k = 2 + t * 4.6, i0 = Math.min(side.length - 2, Math.floor(k)), f = k - i0;
    const s0 = side[side.length - 1 - i0], s1 = side[side.length - 2 - i0];
    const pz = s0[0] + (s1[0] - s0[0]) * f, py = s0[1] + (s1[1] - s0[1]) * f;
    const hw = (w * 0.44) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)), 0.6) * (1 - 0.25 * Math.abs(Math.sin(t * Math.PI * 3)));
    const off = 0.006, rib = 0.012;
    const cur: [V3, V3, V3] = [[cx - hw, yTop + py - off, z + pz + off], [cx, yTop + py - off - rib, z + pz + off + rib * 0.6], [cx + hw, yTop + py - off, z + pz + off]];
    if (prev) { b.quad(prev[1], prev[0], cur[0], cur[1]); b.quad(prev[2], prev[1], cur[1], cur[2]); }
    prev = cur;
  }
}

/** pilaster shaft: plain, panelled (sunk panel) or fluted (reeds), standing `out` from the wall, with returns */
function shaft(b: Buf, cx: number, y0: number, y1: number, z: number, w: number, out: number, kind: 'plain' | 'panelled' | 'fluted', lod: HeroLod) {
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const seg = 0.25, n = Math.max(1, Math.ceil((y1 - y0) / seg));
  const strip = (xa: number, za: number, xb: number, zb: number) => {
    for (let k = 0; k < n; k++) {
      const ya = y0 + ((y1 - y0) * k) / n, yb = y0 + ((y1 - y0) * (k + 1)) / n;
      b.quad([xa, ya, za], [xb, ya, zb], [xb, yb, zb], [xa, yb, za]);
    }
  };
  strip(x0, z, x0, z + out);
  strip(x1, z + out, x1, z);
  if (kind === 'plain' || lod >= 2) { strip(x0, z + out, x1, z + out); return; }
  if (kind === 'panelled') {
    const m = w * 0.2, d = 0.012, py0 = y0 + 0.1, py1 = y1 - 0.1;
    strip(x0, z + out, x0 + m, z + out);
    strip(x1 - m, z + out, x1, z + out);
    b.quad([x0 + m, y0, z + out], [x1 - m, y0, z + out], [x1 - m, py0, z + out], [x0 + m, py0, z + out]);
    b.quad([x0 + m, py1, z + out], [x1 - m, py1, z + out], [x1 - m, y1, z + out], [x0 + m, y1, z + out]);
    // sunk panel with splayed sides
    const s = 0.012;
    wallStrip(b, x0 + m + s, x1 - m - s, py0 + s, py1 - s, z + out - d);
    b.quad([x0 + m, py0, z + out], [x0 + m + s, py0 + s, z + out - d], [x0 + m + s, py1 - s, z + out - d], [x0 + m, py1, z + out]);
    b.quad([x1 - m - s, py0 + s, z + out - d], [x1 - m, py0, z + out], [x1 - m, py1, z + out], [x1 - m - s, py1 - s, z + out - d]);
    b.quad([x0 + m, py0, z + out], [x1 - m, py0, z + out], [x1 - m - s, py0 + s, z + out - d], [x0 + m + s, py0 + s, z + out - d]);
    b.quad([x0 + m + s, py1 - s, z + out - d], [x1 - m - s, py1 - s, z + out - d], [x1 - m, py1, z + out], [x0 + m, py1, z + out]);
    return;
  }
  // fluted: three reeds between fillets, stopped short of the ends, with a drop at the bottom of each
  const nf = 3, fil = w * 0.1, fw = (w - fil * (nf + 1)) / nf, fy0 = y0 + 0.12, fy1 = y1 - 0.08;
  b.quad([x0, y0, z + out], [x1, y0, z + out], [x1, fy0, z + out], [x0, fy0, z + out]);
  b.quad([x0, fy1, z + out], [x1, fy1, z + out], [x1, y1, z + out], [x0, y1, z + out]);
  const save = y0;
  let x = x0;
  const col = (xa: number, xb: number, za: number, zb: number) => {
    const m = Math.max(1, Math.ceil((fy1 - fy0) / seg));
    for (let k = 0; k < m; k++) {
      const ya = fy0 + ((fy1 - fy0) * k) / m, yb = fy0 + ((fy1 - fy0) * (k + 1)) / m;
      b.quad([xa, ya, za], [xb, ya, zb], [xb, yb, zb], [xa, yb, za]);
    }
  };
  void save;
  for (let i = 0; i < nf; i++) {
    col(x, x + fil, z + out, z + out);
    x += fil;
    const S = lod === 0 ? 5 : 3;
    for (let k = 0; k < S; k++) {
      const t0 = (k / S) * Math.PI, t1 = ((k + 1) / S) * Math.PI;
      const xa = x + (fw / 2) * (1 - Math.cos(t0)), xb = x + (fw / 2) * (1 - Math.cos(t1));
      col(xa, xb, z + out - Math.sin(t0) * fw * 0.32, z + out - Math.sin(t1) * fw * 0.32);
      // stops at both ends of the flute
      b.tri([xa, fy0, z + out], [xb, fy0, z + out], [xa, fy0, z + out - Math.sin(t0) * fw * 0.32]);
      b.tri([xb, fy0, z + out], [xb, fy0, z + out - Math.sin(t1) * fw * 0.32], [xa, fy0, z + out - Math.sin(t0) * fw * 0.32]);
      b.tri([xb, fy1, z + out], [xa, fy1, z + out], [xa, fy1, z + out - Math.sin(t0) * fw * 0.32]);
      b.tri([xb, fy1, z + out - Math.sin(t1) * fw * 0.32], [xb, fy1, z + out], [xa, fy1, z + out - Math.sin(t0) * fw * 0.32]);
    }
    x += fw;
  }
  col(x, x1, z + out, z + out);
}

function wallStrip(b: Buf, x0: number, x1: number, y0: number, y1: number, z: number, seg = 0.25) {
  const n = Math.max(1, Math.ceil((y1 - y0) / seg));
  for (let k = 0; k < n; k++) {
    const ya = y0 + ((y1 - y0) * k) / n, yb = y0 + ((y1 - y0) * (k + 1)) / n;
    b.quad([x0, ya, z], [x1, ya, z], [x1, yb, z], [x0, yb, z]);
  }
}

const BASE: Prof = [[0, 0], [0.045, 0], [0.045, 0.09], ...quarter(0.045, 0.09, 0.02, 0.13, true, 3), [0.012, 0.13], [0.012, 0.15], ...quarter(0.012, 0.15, 0, 0.19, false, 2)];
const SIMPLE_CAP: Prof = [[0, 0], [0.012, 0], [0.012, 0.03], ...cyma(0.012, 0.03, 0.05, 0.11, true, 3), [0.06, 0.11], [0.06, 0.16], [0, 0.2]];

export interface UpperOut { openings: { storey: number; bay: number; cx: number; y0: number; spring: number; w: number; arch: boolean; reveal: number }[] }

export function buildUpper(plaster: Buf, u: HeroUnit, lod: HeroLod): UpperOut {
  const hw = u.width / 2;
  const wall = paint(u.paint.wall), trim = paint(u.paint.trim), accent = paint(u.paint.accent ?? u.paint.trim);
  const out: UpperOut = { openings: [] };
  const E = entablatureProfile(u);
  const cell = lod === 0 ? 0.085 : lod === 1 ? 0.14 : 0.35;
  const pp = u.partyPilaster;
  const s1 = u.storeys[0], s2 = u.storeys[1];
  const beamBottom = u.ffw.floor + 2.75;

  // ---- walls
  const holesOf = (s: StoreySpec, si: number): Hole[] =>
    Array.from({ length: u.bays }, (_, i) => {
      const cx = bayX(u, i), y0 = s.y0 + s.sill, spring = y0 + s.openH;
      out.openings.push({ storey: si, bay: i, cx, y0, spring, w: s.openW, arch: s.head === 'arch', reveal: s.reveal });
      return { x0: cx - s.openW / 2, x1: cx + s.openW / 2, y0, y1: spring, arch: s.head === 'arch', depth: s.reveal };
    });
  plaster.c = wall;
  wallFace(plaster, -hw, hw, beamBottom, u.entablature.y, 0, holesOf(s1, 0), cell, s1.reveal);
  wallFace(plaster, -hw, hw, u.entablature.y + E.top - 0.03, u.roof.eave, 0, holesOf(s2, 1), cell, s2.reveal);

  // ---- beam over the five-foot way: fascia moulding at the first floor
  plaster.c = trim;
  plaster.mould([[0, 0], [0.03, 0], [0.03, 0.05], ...cyma(0.03, 0.05, 0.075, 0.12, true, 3), [0.085, 0.12], [0.085, 0.17], [0.02, 0.2], [0, 0.2]], -hw, hw, s1.y0 - 0.2, 0, { seg: cell * 3 });

  // ---- party pilasters, both storeys
  for (const sx of partySides(u)) {
    const cx = sx * hw;
    plaster.c = trim;
    // first storey: base, fluted shaft, composite capital
    const capY = u.entablature.y - pp.capGap - pp.capH;
    // block between the abacus and the entablature, with a necking fillet
    plaster.box(cx - pp.w / 2 - 0.02, capY + pp.capH, 0, cx + pp.w / 2 + 0.02, u.entablature.y, pp.out + 0.02, 'z-y+y-');
    plaster.mould([[0, 0], [0.015, 0], [0.015, 0.03], [0, 0.04]].map(([o, y]) => [o + pp.out + 0.02, y] as [number, number]), cx - pp.w / 2 - 0.02, cx + pp.w / 2 + 0.02, capY + pp.capH + pp.capGap * 0.45, 0, { retL: true, retR: true, seg: 9 });
    plaster.mould(BASE.map(([o, y]) => [o + pp.out, y] as [number, number]), cx - pp.w / 2, cx + pp.w / 2, s1.y0, 0, { retL: true, retR: true, seg: 9 });
    shaft(plaster, cx, s1.y0 + 0.19, capY, 0, pp.w, pp.out, 'fluted', lod);
    plaster.c = accent;
    capital(plaster, cx, capY, 0, pp.w, pp.capW, pp.capH, pp.out, lod);
    plaster.c = trim;
    // entablature breaks forward over the pilaster
    plaster.mould(E.prof.map(([o, y]) => [o + pp.out * 0.9, y] as [number, number]), cx - pp.w / 2 - 0.03, cx + pp.w / 2 + 0.03, u.entablature.y, 0, { retL: true, retR: true, seg: 9 });
    // second storey: pedestal, fluted shaft, moulded cap
    const y2 = u.entablature.y + E.top, top2 = u.roof.eave - 0.5;
    plaster.mould([[0, 0], [0.05, 0], [0.05, 0.2], [0.02, 0.28], [0, 0.28]].map(([o, y]) => [o + pp.out * 0.7, y] as [number, number]), cx - pp.w / 2, cx + pp.w / 2, y2 - 0.03, 0, { retL: true, retR: true, seg: 9 });
    shaft(plaster, cx, y2 + 0.25, top2 - 0.2, 0, pp.w, pp.out * 0.7, 'fluted', lod);
    plaster.mould(SIMPLE_CAP.map(([o, y]) => [o + pp.out * 0.7, y] as [number, number]), cx - pp.w / 2, cx + pp.w / 2, top2 - 0.2, 0, { retL: true, retR: true, seg: 9 });
  }

  // ---- bay pilasters
  const bpx: number[] = [];
  for (let i = 0; i <= u.bays; i++) bpx.push(bayX(u, 0) - u.bayPitch / 2 + i * u.bayPitch);
  for (const cx of bpx) {
    plaster.c = trim;
    // first storey: pedestal, panelled shaft, small composite capital at the springing
    const bp = s1.bayPilaster;
    const spring = s1.y0 + s1.sill + s1.openH;
    plaster.mould(BASE.map(([o, y]) => [o * 0.7 + bp.out, y * (bp.pedestalH / 0.19)] as [number, number]), cx - bp.w / 2, cx + bp.w / 2, s1.y0, 0, { retL: true, retR: true, seg: 9 });
    shaft(plaster, cx, s1.y0 + bp.pedestalH, spring - bp.capH, 0, bp.w, bp.out, bp.kind, lod);
    plaster.c = accent;
    capital(plaster, cx, spring - bp.capH, 0, bp.w, bp.w * 1.45, bp.capH, bp.out, lod);
    plaster.c = trim;
    // impost block over the capital carrying the archivolts
    plaster.mould([[0, 0], [bp.out + 0.05, 0], [bp.out + 0.05, 0.04], [0, 0.05]], cx - bp.w * 0.6, cx + bp.w * 0.6, spring, 0, { retL: true, retR: true, seg: 9 });
    // second storey: splayed pedestal, fluted shaft, moulded cap
    const b2 = s2.bayPilaster, y2 = u.entablature.y + E.top - 0.03, top2 = u.roof.eave - 0.5;
    const pw = b2.w * 1.25;
    // the pedestal's skirt: wide at the cornice, drawn in to the die (photo: sloped sides)
    const sk = 0.3;
    plaster.quad([cx - pw * 1.15, y2, b2.out + 0.05], [cx + pw * 1.15, y2, b2.out + 0.05], [cx + pw / 2, y2 + sk, b2.out + 0.03], [cx - pw / 2, y2 + sk, b2.out + 0.03]);
    plaster.quad([cx - pw * 1.15, y2, 0], [cx - pw * 1.15, y2, b2.out + 0.05], [cx - pw / 2, y2 + sk, b2.out + 0.03], [cx - pw / 2, y2 + sk, 0]);
    plaster.quad([cx + pw * 1.15, y2, b2.out + 0.05], [cx + pw * 1.15, y2, 0], [cx + pw / 2, y2 + sk, 0], [cx + pw / 2, y2 + sk, b2.out + 0.03]);
    plaster.box(cx - pw / 2, y2 + sk, 0, cx + pw / 2, y2 + b2.pedestalH, b2.out + 0.03, 'z-y-');
    shaft(plaster, cx, y2 + b2.pedestalH, top2 - b2.capH, 0, b2.w, b2.out, b2.kind, lod);
    plaster.mould(SIMPLE_CAP.map(([o, y]) => [o * 0.8 + b2.out, y * (b2.capH / 0.2)] as [number, number]), cx - b2.w / 2, cx + b2.w / 2, top2 - b2.capH, 0, { retL: true, retR: true, seg: 9 });
  }

  // ---- archivolts (first storey) and flat architraves with a hood (second)
  const ARCHIVOLT: Prof = [[0, 0], [0, 0.03], [0.03, 0.03], [0.036, 0.048], [0.07, 0.048], [0.078, 0.066], [0.112, 0.066], [0.124, 0.05], [0.14, 0.05], [0.14, 0]];
  for (const op of out.openings) {
    plaster.c = op.arch ? accent : trim;
    if (op.arch) plaster.arcMould(ARCHIVOLT, op.cx, op.spring, op.w / 2, 0, Math.PI, 0, lod === 0 ? 28 : lod === 1 ? 16 : 8);
    else {
      const AR: Prof = [[0, 0], [0.022, 0], [0.022, 0.05], [0.036, 0.06], [0.036, 0.085], [0, 0.085]];
      const x0 = op.cx - op.w / 2, x1 = op.cx + op.w / 2;
      plaster.vmould(AR.map(([o, x]) => [o, -x] as [number, number]).reverse(), x0, op.y0, op.spring, 0);
      plaster.vmould(AR.map(([o, x]) => [o, x] as [number, number]), x1, op.y0, op.spring, 0);
      plaster.mould(AR, x0 - 0.085, x1 + 0.085, op.spring, 0, { seg: 0.4 });
      // hood on two small consoles
      plaster.mould([[0, 0], [0.05, 0], [0.05, 0.025], ...cyma(0.05, 0.025, 0.11, 0.075, true, 3), [0.12, 0.075], [0.12, 0.105], [0, 0.13]], x0 - 0.11, x1 + 0.11, op.spring + 0.2, 0, { retL: true, retR: true, seg: 0.4 });
      for (const sx of [-1, 1]) modillion(plaster, op.cx + sx * (op.w / 2 + 0.045), op.spring + 0.2, 0, 0.06, 0.1, 0.05, 1);
      // sunk plaque between architrave and hood
      plaster.c = mulc(wall, 0.98);
      plaster.box(op.cx - op.w * 0.3, op.spring + 0.105, 0, op.cx + op.w * 0.3, op.spring + 0.18, 0.012, 'z-');
    }
  }

  // ---- entablature: profile, dentils, modillions
  plaster.c = trim;
  plaster.mould(E.prof, -hw + pp.w / 2 + 0.03, hw - pp.w / 2 - 0.03, u.entablature.y, 0, { seg: cell * 3, capL: false, capR: false });
  if (lod <= 1) {
    const e = u.entablature;
    const x0 = -hw + pp.w / 2 + 0.05, x1 = hw - pp.w / 2 - 0.05;
    const nd = Math.floor((x1 - x0) / e.dentilPitch), dp = (x1 - x0) / nd;
    for (let i = 0; i < nd; i++) {
      const xa = x0 + i * dp + dp * 0.2;
      plaster.box(xa, e.y + E.dentY[0], E.dentO[0], xa + dp * 0.6, e.y + E.dentY[1], E.dentO[1], 'z-y+');
    }
    const nm = Math.round((x1 - x0) / e.modPitch), mp = (x1 - x0) / nm;
    plaster.c = accent;
    for (let i = 0; i < nm; i++) modillion(plaster, x0 + (i + 0.5) * mp, e.y + E.modY[1], E.modO, e.modW, E.modY[1] - E.modY[0], e.coronaOut - E.modO - 0.02, lod);
    // one larger console on each pilaster break
    for (const sx of partySides(u)) modillion(plaster, sx * hw, e.y + E.modY[1], E.modO + pp.out * 0.9, e.modW * 1.25, E.modY[1] - E.modY[0], e.coronaOut - E.modO - 0.02, lod);
    plaster.c = trim;
  }

  // ---- top cornice under the eave (typical of the row; outside the photograph)
  const TOP: Prof = [[0, 0], [0.025, 0], [0.025, 0.05], ...cyma(0.025, 0.05, 0.07, 0.11, true, 3), [0.08, 0.11], [0.08, 0.2], [0.16, 0.2], [0.16, 0.27], ...cyma(0.16, 0.27, 0.22, 0.34, true, 3), [0.22, 0.37], [0, 0.42]];
  plaster.mould(TOP, -hw, hw, u.roof.eave - 0.5, 0, { seg: cell * 3 });
  if (lod <= 1) {
    const n = Math.floor(u.width / 0.11);
    for (let i = 0; i < n; i++) {
      const xa = -hw + (i + 0.25) * (u.width / n);
      plaster.box(xa, u.roof.eave - 0.5 + 0.125, 0.08, xa + (u.width / n) * 0.55, u.roof.eave - 0.5 + 0.19, 0.125, 'z-y+');
    }
  }
  // tiny variation of the wall paint per bay keeps big flat areas from reading as one fill
  void hash;
  return out;
}

export const trimOf = (u: HeroUnit): RGB => paint(u.paint.trim);
