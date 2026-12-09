import * as THREE from 'three';
import type { Bufs } from './build';
import { Buf, M, type Prof, type RGB, hash, mulc, paint } from './geo';
import type { HeroLod, HeroUnit, LeafSpec, StoreySpec } from './types';
import type { UpperOut } from './upper';

// Timber: louvred shutter leaves with every blade, fielded panels, the frames they hang on, fanlights
// with their radiating bars, glazed inner doors, turned balusters.

/**
 * One shutter leaf in its own frame: x 0..w from the hinge stile, y 0..h, centred on z. Stiles and rails
 * in `frame` paint, panels and blades in `panel` paint. lod 2 draws the leaf as a slab with the blades
 * as shallow ridges.
 */
export function shutterLeaf(b: Buf, w: number, h: number, s: LeafSpec, frame: RGB, panel: RGB, lod: HeroLod, seed: number, rod = true) {
  const t = s.thick, st = s.stile, rl = s.rail;
  if (lod >= 3) { b.c = frame; b.box(0, 0, -t / 2, w, h, t / 2); return; }
  const e = lod === 0 ? 0.0035 : 0;
  b.c = frame;
  const bar = (x0: number, y0: number, x1: number, y1: number, axis: 'x' | 'y') => (e ? b.bar(x0, y0, -t / 2, x1, y1, t / 2, axis, e, true) : b.box(x0, y0, -t / 2, x1, y1, t / 2));
  bar(0, 0, st, h, 'y');
  bar(w - st, 0, w, h, 'y');
  // heights of the parts are scaled to fill the leaf between the rails
  const n = s.parts.length;
  const free = h - rl * (n + 1);
  const sum = s.parts.reduce((a, p) => a + p.h, 0);
  let y = 0;
  for (let i = 0; i <= n; i++) {
    b.c = frame;
    bar(st, y, w - st, y + rl, 'x');
    y += rl;
    if (i === n) break;
    const ph = (s.parts[i].h / sum) * free;
    const x0 = st, x1 = w - st;
    if (s.parts[i].kind === 'p') {
      // raised and fielded panel, both faces
      b.c = panel;
      const m = 0.028, zf = t * 0.26, zb = t * 0.1;
      for (const sgn of [1, -1]) {
        const Z = (z: number) => z * sgn;
        const q = (A: [number, number, number], B: [number, number, number], C: [number, number, number], D: [number, number, number]) => (sgn > 0 ? b.quad(A, B, C, D) : b.quad(B, A, D, C));
        // gloss paint lies thick over the arris between field and bevel: the shading rolls round it, so
        // the edge of every field carries a highlight (as in the photograph)
        const sl = (zf - zb) / m, k = 1 / Math.hypot(1, sl), F: [number, number, number] = [0, 0, sgn];
        const bn = (dx: number, dy: number): [number, number, number] => [dx * sl * k, dy * sl * k, sgn * k];
        const mix = (a: [number, number, number], c: [number, number, number], t: number): [number, number, number] => {
          const v: [number, number, number] = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t], l = Math.hypot(v[0], v[1], v[2]);
          return [v[0] / l, v[1] / l, v[2] / l];
        };
        const qn = (A: [number, number, number], B2: [number, number, number], C: [number, number, number], D: [number, number, number], nA: [number, number, number], nB: [number, number, number], nC: [number, number, number], nD: [number, number, number]) =>
          sgn > 0 ? b.quadN(A, B2, C, D, nA, nB, nC, nD) : b.quadN(B2, A, D, C, nB, nA, nD, nC);
        const round = lod <= 1 ? 0.45 : 0;
        const cn = (dx: number, dy: number) => mix(F, mix(bn(dx, 0), bn(0, dy), 0.5), round * 0.7);
        qn([x0 + m, y + m, Z(zf)], [x1 - m, y + m, Z(zf)], [x1 - m, y + ph - m, Z(zf)], [x0 + m, y + ph - m, Z(zf)], cn(-1, -1), cn(1, -1), cn(1, 1), cn(-1, 1));
        const bev = (O1: [number, number, number], O2: [number, number, number], I2: [number, number, number], I1: [number, number, number], dx: number, dy: number) => {
          const n = bn(dx, dy), ni = mix(n, F, round);
          qn(O1, O2, I2, I1, n, n, ni, ni);
        };
        bev([x0, y, Z(zb)], [x1, y, Z(zb)], [x1 - m, y + m, Z(zf)], [x0 + m, y + m, Z(zf)], 0, -1);
        bev([x1, y + ph, Z(zb)], [x0, y + ph, Z(zb)], [x0 + m, y + ph - m, Z(zf)], [x1 - m, y + ph - m, Z(zf)], 0, 1);
        bev([x0, y + ph, Z(zb)], [x0, y, Z(zb)], [x0 + m, y + m, Z(zf)], [x0 + m, y + ph - m, Z(zf)], -1, 0);
        bev([x1, y, Z(zb)], [x1, y + ph, Z(zb)], [x1 - m, y + ph - m, Z(zf)], [x1 - m, y + m, Z(zf)], 1, 0);
      }
    } else if (lod <= 1) {
      // blades: 8 mm boards set at about 38 degrees, shedding rain outwards (+z is the weather face)
      b.c = panel;
      const nb = Math.max(3, Math.round(ph / s.pitch));
      const dp = ph / nb, depth = t * 1.15, th = 0.008;
      const ang = 0.66 + (hash(seed * 3.1 + i) - 0.5) * 0.12;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      for (let k = 0; k < nb; k++) {
        const yc = y + (k + 0.5) * dp;
        // a blade is a slab in (z, y): from the inner top edge down to the outer bottom edge
        const hz = (depth / 2) * ca, hy = (depth / 2) * sa, tz = (th / 2) * sa, ty = (th / 2) * ca;
        const jit = lod === 0 ? (hash(seed * 7.7 + i * 31 + k) - 0.5) * 0.004 : 0;
        const A: [number, number] = [-hz - tz, yc + hy - ty + jit], Bp: [number, number] = [hz - tz, yc - hy - ty + jit], C: [number, number] = [hz + tz, yc - hy + ty + jit], D: [number, number] = [-hz + tz, yc + hy + ty + jit];
        const P = (x: number, p: [number, number]): [number, number, number] => [x, p[1], p[0]];
        b.quad(P(x0, D), P(x0, C), P(x1, C), P(x1, D)); // upper face (seen from outside and above)
        b.quad(P(x0, Bp), P(x0, A), P(x1, A), P(x1, Bp)); // under face
        b.quad(P(x0, C), P(x0, Bp), P(x1, Bp), P(x1, C)); // outer edge
        if (lod === 0) b.quad(P(x0, A), P(x0, D), P(x1, D), P(x1, A)); // inner edge
      }
      // tilt rod on the room side of each open-louvre section (photo: a pale rod on the opened leaves)
      if (rod) {
        b.c = panel;
        const rx = (x0 + x1) / 2;
        b.box(rx - 0.008, y + 0.01, -t / 2 - 0.012, rx + 0.008, y + ph - 0.01, -t / 2 - 0.002);
      }
    } else {
      b.c = mulc(panel, 0.8);
      b.box(x0, y, -t * 0.2, x1, y + ph, t * 0.2, 'x-x+y-y+');
    }
    y += ph;
  }
}

/** brass or iron hardware on a leaf: two butt hinges on the hinge stile and a cabin hook eye */
function leafHardware(m: Buf, h: number, t: number) {
  m.c = paint('#3a3531');
  for (const y of [h * 0.14, h * 0.5, h * 0.86]) {
    m.box(-0.012, y - 0.045, -t / 2 - 0.004, 0.02, y + 0.045, -t / 2 + 0.002);
    m.push(M.T(-0.004, y - 0.05, -t / 2 - 0.006));
    m.lathe([[0.006, 0], [0.006, 0.1]], 6, Math.PI * 2, 0, true, true);
    m.pop();
  }
}

/** a turned baluster: square blocks top and bottom, vase between; total height h */
export function baluster(b: Buf, h: number, lod: HeroLod) {
  const sq = 0.045, blk = h * 0.14;
  if (lod >= 2) { b.box(-sq / 2, 0, -sq / 2, sq / 2, h, sq / 2, 'y-y+'); return; }
  b.box(-sq / 2, 0, -sq / 2, sq / 2, blk, sq / 2, 'y-');
  b.box(-sq / 2, h - blk, -sq / 2, sq / 2, h, sq / 2, 'y+');
  const H = h - 2 * blk;
  const P: Prof = [
    [0.02, 0], [0.024, 0.02], [0.016, 0.05], [0.015, 0.07], [0.022, 0.09], [0.03, 0.16], [0.033, 0.24], [0.03, 0.33], [0.021, 0.46], [0.014, 0.6], [0.012, 0.7],
    [0.017, 0.73], [0.019, 0.76], [0.014, 0.8], [0.013, 0.86], [0.02, 0.9], [0.023, 0.94], [0.02, 1],
  ].map(([r, y]) => [r, blk + y * H] as [number, number]);
  b.lathe(lod === 0 ? P : P.filter((_, i) => i % 2 === 0 || i === P.length - 1), lod === 0 ? 12 : 7);
}

function fanlight(B: Bufs, cx: number, cy: number, z: number, R: number, frame: RGB, sash: RGB, lod: HeroLod) {
  const tb = B.timber;
  const fw = 0.055, th = 0.04;
  tb.c = frame;
  const S = lod === 0 ? 28 : lod === 1 ? 16 : 8;
  tb.arcMould([[-fw, 0], [-fw, th], [-0.002, th]], cx, cy, R, 0, Math.PI, z, S);
  // transom under the fanlight
  tb.bar(cx - R, cy - 0.07, z - 0.03, cx + R, cy, z + th + 0.012, 'x', 0.004, false);
  if (lod >= 3) return;
  tb.c = sash;
  const rIn = R - fw, r1 = rIn * 0.3, r2 = rIn * 0.64, bw = 0.013, bt = 0.022;
  const barP: Prof = [[-bw, 0], [-bw, bt * 0.6], [-bw * 0.4, bt], [bw * 0.4, bt], [bw, bt * 0.6], [bw, 0]];
  if (lod <= 1) {
    tb.arcMould(barP, cx, cy, r2, 0, Math.PI, z + 0.006, S);
    tb.arcMould([[0, 0], [0, bt * 0.6], [bw, bt * 0.6], [bw, 0]].map(([r, o]) => [r - bw, o] as [number, number]), cx, cy, r1, 0, Math.PI, z + 0.006, S >> 1);
    // hub: a solid half-round board
    tb.ring(cx, cy, z + 0.006 + bt * 0.6, 0, r1 - bw, 0, Math.PI, S >> 1);
    const spoke = (a: number, ra: number, rb: number) => {
      tb.push(M.T(cx, cy, z + 0.006).multiply(M.RZ(a)));
      tb.box(ra, -bw, 0, rb, bw, bt, 'x-x+z-');
      tb.pop();
    };
    for (let k = 1; k <= 5; k++) spoke((k / 6) * Math.PI, r2 + bw * 0.5, rIn);
    for (let k = 1; k <= 3; k++) spoke((k / 4) * Math.PI, r1, r2 - bw * 0.5);
    tb.box(cx - rIn, cy, z + 0.006, cx + rIn, cy + bw * 1.4, z + 0.006 + bt, 'z-y-');
  }
  B.glass.ring(cx, cy, z + 0.012, 0, rIn, 0, Math.PI, S);
}

/** a glazed door leaf (inner casement): x 0..w from its hinge, panes stacked, in `sash` paint */
function glazedLeaf(B: Bufs, w: number, h: number, sash: RGB, panes: number, lod: HeroLod) {
  const tb = B.timber, t = 0.036, st = 0.06;
  tb.c = sash;
  const bar = (x0: number, y0: number, x1: number, y1: number, axis: 'x' | 'y', tk = t) => (lod === 0 ? tb.bar(x0, y0, -tk / 2, x1, y1, tk / 2, axis, 0.003, true) : tb.box(x0, y0, -tk / 2, x1, y1, tk / 2));
  bar(0, 0, st, h, 'y');
  bar(w - st, 0, w, h, 'y');
  bar(st, 0, w - st, 0.16, 'x');
  bar(st, h - st, w - st, h, 'x');
  const ph = (h - 0.16 - st) / panes;
  for (let i = 1; i < panes; i++) bar(st, 0.16 + i * ph - 0.011, w - st, 0.16 + i * ph + 0.011, 'x', t * 0.7);
  if (lod <= 2) B.glass.quad([st, 0.16, 0], [w - st, 0.16, 0], [w - st, h - st, 0], [st, h - st, 0]);
}

export interface JoineryOut { rooms: { cx: number; y0: number; y1: number; w: number; z: number; storey: number }[] }

export function buildJoinery(B: Bufs, u: HeroUnit, lod: HeroLod, up: UpperOut): JoineryOut {
  const frame = paint(u.paint.joinery), panel = paint(u.paint.panel), sash = paint(u.paint.sash);
  const tb = B.timber;
  const out: JoineryOut = { rooms: [] };
  for (const op of up.openings) {
    const s: StoreySpec = u.storeys[op.storey];
    const x0 = op.cx - op.w / 2, x1 = op.cx + op.w / 2;
    const zf = -0.05; // face of the frame, set back in the reveal
    const fj = 0.055, fd = 0.09;
    // frame: jambs, head (or transom at the springing), threshold
    tb.c = frame;
    tb.bar(x0, op.y0, zf - fd, x0 + fj, op.spring, zf, 'y', 0.004, false);
    tb.bar(x1 - fj, op.y0, zf - fd, x1, op.spring, zf, 'y', 0.004, false);
    tb.bar(x0, op.y0, zf - fd, x1, op.y0 + 0.035, zf + 0.02, 'x', 0.004, false);
    let leafTop = op.spring - 0.07;
    if (op.arch) fanlight(B, op.cx, op.spring, zf - 0.045, op.w / 2, frame, sash, lod);
    else {
      // fixed louvred light over the leaves
      const th = 0.3;
      tb.bar(x0, op.spring - fj, zf - fd, x1, op.spring, zf, 'x', 0.004, false);
      tb.bar(x0 + fj, op.spring - th - 0.05, zf - fd, x1 - fj, op.spring - th, zf, 'x', 0.004, false);
      leafTop = op.spring - th - 0.05;
      tb.push(M.T(x0 + fj, op.spring - th, zf - 0.03));
      shutterLeaf(tb, op.w - 2 * fj, th - fj, { parts: [{ kind: 'l', h: 1 }], stile: 0.04, rail: 0.035, thick: 0.03, pitch: 0.04 }, frame, panel, lod, u.seed + op.bay * 13 + 500, false);
      tb.pop();
    }
    // shutter leaves on the outer edge of the frame
    const lw = (op.w - 2 * fj) / 2 - 0.002, lh = leafTop - (op.y0 + 0.04);
    const zh = zf + s.leaf.thick / 2 + 0.004;
    for (const side of [0, 1]) {
      const ang = s.open[op.bay * 2 + side] ?? 0;
      const m = side === 0 ? M.T(x0 + fj, op.y0 + 0.04, zh).multiply(M.RY(-ang)) : M.T(x1 - fj, op.y0 + 0.04, zh).multiply(M.RY(Math.PI + ang));
      tb.push(m);
      shutterLeaf(tb, lw, lh, s.leaf, frame, panel, lod, u.seed + op.storey * 100 + op.bay * 10 + side);
      tb.pop();
      if (lod === 0) { B.metal.push(m); leafHardware(B.metal, lh, s.leaf.thick); B.metal.pop(); }
    }
    // glazed inner doors
    if (s.inner && lod <= 2) {
      const zi = zf - fd + 0.02, iw = (op.w - 2 * fj) / 2 - 0.002, ih = leafTop - op.y0 - 0.04;
      const a0 = op.bay === 0 ? 0.35 : op.bay === 1 ? 1.2 : 0, a1 = op.bay === 0 ? 0.0 : op.bay === 1 ? 0.25 : 0;
      for (const m of [M.T(x0 + fj, op.y0 + 0.04, zi).multiply(M.RY(a0)), M.T(x1 - fj, op.y0 + 0.04, zi).multiply(M.RY(Math.PI - a1))]) {
        tb.push(m); B.glass.push(m);
        glazedLeaf(B, iw, ih, sash, 3, lod);
        tb.pop(); B.glass.pop();
      }
    }
    // balustrade
    if (s.balustrade > 0 && lod <= 2) {
      tb.c = frame;
      const zb = zf - 0.02, bh = s.balustrade;
      tb.bar(x0 + fj, op.y0 + 0.06, zb - 0.03, x1 - fj, op.y0 + 0.1, zb + 0.03, 'x', 0.004, false);
      tb.bar(x0 + fj, op.y0 + bh - 0.05, zb - 0.035, x1 - fj, op.y0 + bh, zb + 0.035, 'x', 0.008, false);
      const n = Math.max(3, Math.round((op.w - 2 * fj) / 0.115));
      for (let i = 0; i < n; i++) {
        tb.push(M.T(x0 + fj + ((i + 0.5) / n) * (op.w - 2 * fj), op.y0 + 0.1, zb));
        baluster(tb, bh - 0.15, lod);
        tb.pop();
      }
    }
    out.rooms.push({ cx: op.cx, y0: op.y0, y1: op.spring + (op.arch ? op.w / 2 : 0), w: op.w, z: zf - fd, storey: op.storey });
  }
  void THREE;
  return out;
}
