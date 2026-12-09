import { ARCHITRAVE, BASE, CAPITAL, CORNICE, Pen, type Prof, type RGB, SILL, type Sink, scaleProf } from './geo';

// Library of facade parts that repeat thousands of times across a district: capitals, bases, window
// surrounds, archivolts, fanlight bars, casements, balustrades, plaques, dentils. Each is modelled once
// in white (with its baked shading) and drawn instanced with a matrix and a paint colour per placement,
// so a street of shophouses costs a few kilobytes per unit instead of thousands of triangles each.
//
// Frame of every part: x = along the front, y = up, z = out of the wall. Sizes are noted per part: the
// builder scales a part to the opening it dresses (runs stretch along x, jambs along y).

const W: RGB = [1, 1, 1];
const ALL = { l: true, r: true, t: true, b: true, front: true };
/** reference width of pilaster parts */
export const PIL_W = 0.36;
/** reference projection behind which pilaster parts return to the wall */
const PIL_BACK = 0.1;
/** dentil course: reference run length (8 dentils) */
export const DENTIL_RUN = 1.28;

type Build = (pen: Pen, b: Sink, low: boolean) => void;

const LIB: Record<string, Build> = {
  // ---- opening surrounds
  /** left jamb architrave: x -0.1..0 beside the opening edge at x = 0, y 0..1 */
  jambL: (p, b) => p.vmould(b, 0, 0, 1, 0, [[0, -0.1], [0.035, -0.1], [0.035, 0], [0, 0]], W),
  jambR: (p, b) => p.vmould(b, 0, 0, 1, 0, [[0, 0], [0.035, 0], [0.035, 0.1], [0, 0.1]], W),
  /** flat head: x 0..1, sits on y = 0, 0.1 high */
  head: (p, b) => p.mould(b, 0, 1, 0, scaleProf(ARCHITRAVE, 0.035, 0.1), W, true, true),
  /** small cornice hood over a head: x 0..1 */
  hood: (p, b) => p.mould(b, 0, 1, 0, scaleProf(CORNICE, 0.11, 0.13), W, true, true),
  /** sill: x 0..1, top at y = 0.1 */
  sill: (p, b) => p.mould(b, 0, 1, 0, scaleProf(SILL, 0.075, 0.1), W, true, true),
  /** archivolt on a 1 m opening (radius 0.5 about (0.5, 0)), with keystone and impost blocks */
  arch: (p, b, low) => {
    p.arch(b, 0.5, 0, 0.5, 0, [[0, 0], [0.035, 0], [0.047, 0.05], [0.047, 0.1], [0, 0.1]], W, low ? 6 : 10);
    if (low) return;
    p.box(b, 0.43, 0.57, 0.47, 0.65, 0, 0.075, W, ALL);
    for (const sx of [-0.05, 1.05]) p.mould(b, sx - 0.05, sx + 0.05, 0, scaleProf(CAPITAL, 0.05, 0.12), W, true, true, -0.12);
  },
  /** timber transom and radiating bars of a semicircular fanlight on a 1 m opening, set 0.11 behind z = 0 */
  fan: (p, b, low) => {
    p.box(b, 0, 1, -0.03, 0.04, -0.14, -0.09, W, { ...ALL, l: false, r: false });
    for (let q = 1; q < 5; q++) {
      const t = (q / 5) * Math.PI;
      p.rod(b, [0.5, 0.02, -0.11], [0.5 + Math.cos(t) * 0.5, Math.sin(t) * 0.5, -0.11], 0.014, W, low ? 3 : 4);
    }
    if (!low) p.arch(b, 0.5, 0, 0.19, -0.12, [[0, 0], [0.02, 0], [0.02, 0.03], [0, 0.03]], W, 6);
  },
  /** transom bar and two mullions of a rectangular fanlight: x 0..1, glass y 0.05..1 */
  fanflat: (p, b) => {
    p.box(b, 0, 1, -0.06, 0.14, -0.14, -0.08, W, { ...ALL, l: false, r: false });
    for (const x of [1 / 3, 2 / 3]) p.box(b, x - 0.014, x + 0.014, 0.14, 1, -0.13, -0.1, W, { ...ALL, t: false, b: false });
  },
  /** pair of glazed casement leaves in a 1 x 1 opening, 0.12-0.16 behind z = 0 */
  casement: (p, b, low) => {
    const st = 0.05, rl = 0.026;
    for (const x of [0, 0.5 - st, 0.5, 1 - st]) p.box(b, x, x + st, 0, 1, -0.16, -0.12, W, { l: true, r: true, t: false, b: false, front: true });
    for (const y of [0, 1 - rl]) p.box(b, 0, 1, y, y + rl, -0.16, -0.12, W, { l: false, r: false, t: true, b: true, front: true });
    if (!low) for (const y of [1 / 3, 2 / 3]) p.box(b, st, 1 - st, y - 0.007, y + 0.007, -0.15, -0.13, W, { l: false, r: false, t: true, b: true, front: true });
  },
  /** steel casement window in a 1 x 1 opening: slim frame, two mullions, three transoms, 0.1 behind z = 0 */
  steelwin: (p, b, low) => {
    const f = 0.035, t = 0.012, F = { l: true, r: true, t: true, b: true, front: true };
    for (const x of [0, 1 - f]) p.box(b, x, x + f, 0, 1, -0.13, -0.09, W, { ...F, t: false, b: false });
    for (const y of [0, 1 - f * 0.6]) p.box(b, f, 1 - f, y, y + f * 0.6, -0.13, -0.09, W, { ...F, l: false, r: false });
    for (const x of [1 / 3, 2 / 3]) p.box(b, x - t, x + t, 0, 1, -0.125, -0.095, W, { ...F, t: false, b: false });
    if (!low) for (const y of [0.25, 0.5, 0.75]) p.box(b, f, 1 - f, y - t * 0.6, y + t * 0.6, -0.125, -0.1, W, { ...F, l: false, r: false });
  },
  /** baluster rail across a 1 m full-height opening, 0.86 m high, just inside the wall face */
  balustrade: (p, b, low) => {
    const o0 = -0.1, o1 = -0.03, H = 0.86, f = { l: false, r: false, t: true, b: true, front: true };
    p.box(b, 0, 1, 0, 0.06, o0, o1, W, f);
    p.box(b, 0, 1, H - 0.07, H, o0 - 0.01, o1 + 0.02, W, f);
    for (let q = 0; q < 7; q++) {
      const s = (q + 0.5) / 7, om = (o0 + o1) / 2;
      if (low) p.box(b, s - 0.02, s + 0.02, 0.06, H - 0.07, om - 0.02, om + 0.02, W, { l: true, r: true, t: false, b: false, front: true });
      else p.lathe(b, s, om, [[0.024, 0.06], [0.03, 0.2], [0.018, 0.36], [0.03, 0.52], [0.02, 0.7], [0.026, H - 0.07]], W, 5);
    }
  },
  // ---- plaster relief
  /** raised plaque filling the unit square, bevelled edge */
  plaqueR: (p, b) => plaque(p, b, false),
  /** the same with cut corners */
  plaqueO: (p, b) => plaque(p, b, true),
  /** thin raised frame round the unit square */
  frame: (p, b) => {
    const tx = 0.035, ty = 0.07, o = 0.02;
    p.box(b, 0, 1, 0, ty, 0, o, W, ALL);
    p.box(b, 0, 1, 1 - ty, 1, 0, o, W, ALL);
    p.box(b, 0, tx, ty, 1 - ty, 0, o, W, { ...ALL, t: false, b: false });
    p.box(b, 1 - tx, 1, ty, 1 - ty, 0, o, W, { ...ALL, t: false, b: false });
  },
  /** eight dentils, DENTIL_RUN long, hanging 0.09 below y = 0 */
  dentils: (p, b) => {
    for (let q = 0; q < 8; q++) p.box(b, q * 0.16 + 0.04, q * 0.16 + 0.12, -0.09, 0, 0, 0.06, W, { l: true, r: true, t: false, b: true, front: true });
  },
  /** scrolled bracket under a cornice: x -0.05..0.05, y 0..0.26 */
  bracket: (p, b) => p.mould(b, -0.05, 0.05, 0, [[0, 0], [0.04, 0], [0.1, 0.07], [0.16, 0.2], [0.16, 0.26], [0, 0.26]], W, false, false),
  // ---- services
  /** small floodlight on a knuckle bracket, standing on a ledge at the origin, aimed up the wall */
  spot: (p, b) => {
    p.box(b, -0.02, 0.02, 0, 0.09, 0.0, 0.04, W, ALL);
    p.quad(b, [[-0.09, 0.07, 0.1], [0.09, 0.07, 0.1], [0.09, 0.2, 0.02], [-0.09, 0.2, 0.02]], [0, 0.5, 0.86], [0.9, 0.9, 0.9]);
    p.quad(b, [[-0.09, 0.07, 0.1], [0.09, 0.07, 0.1], [0.09, 0.03, 0.03], [-0.09, 0.03, 0.03]], [0, -0.8, 0.5], [0.6, 0.6, 0.6]);
    for (const x of [-0.09, 0.09]) p.quad(b, [[x, 0.07, 0.1], [x, 0.2, 0.02], [x, 0.16, -0.04], [x, 0.03, 0.03]], [Math.sign(x), 0, 0], [0.75, 0.75, 0.75]);
    p.quad(b, [[-0.09, 0.2, 0.02], [0.09, 0.2, 0.02], [0.09, 0.16, -0.04], [-0.09, 0.16, -0.04]], [0, 0.8, -0.5], W);
  },
  /** one metre of bird spikes along a ledge: a base strip and fanned stainless pins */
  spikes: (p, b, low) => {
    p.box(b, 0, 1, 0, 0.012, -0.015, 0.015, [0.8, 0.8, 0.8], { l: false, r: false, t: true, b: false, front: true });
    const n = low ? 8 : 20;
    for (let q = 0; q < n; q++) {
      const x = (q + 0.5) / n, lean = ((q % 3) - 1) * 0.045;
      p.quad(b, [[x - 0.003, 0.012, 0], [x + 0.003, 0.012, 0], [x + 0.003, 0.11, lean], [x - 0.003, 0.11, lean]], [0, 0, 1], W);
    }
  },
  /** split air-con condenser on two wall brackets: casing 0.8 x 0.55 x 0.3 with its fan grille, back at z = 0.06 */
  ac: (p, b, low) => {
    const z0 = 0.06, z1 = 0.36;
    p.box(b, 0, 0.8, 0, 0.55, z0, z1, W, ALL);
    // fan opening: dark disc with a ring and cross bars
    const cx = 0.3, cy = 0.275, r = 0.2, n = low ? 8 : 12;
    for (let q = 0; q < n; q++) {
      const a0 = (q / n) * Math.PI * 2, a1 = ((q + 1) / n) * Math.PI * 2;
      p.tri(b, [[cx, cy, z1 + 0.002], [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, z1 + 0.002], [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, z1 + 0.002]], [0, 0, 1], [0.12, 0.13, 0.14]);
    }
    if (!low) {
      p.arch(b, cx, cy, r, z1, [[0, 0], [0.012, 0], [0.012, 0.015], [0, 0.015]], W, 12, 0, Math.PI * 2);
      for (const a of [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4]) p.rod(b, [cx - Math.cos(a) * r, cy - Math.sin(a) * r, z1 + 0.008], [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z1 + 0.008], 0.004, [0.85, 0.85, 0.85], 3);
      for (let q = 0; q < 6; q++) p.box(b, 0.58, 0.76, 0.1 + q * 0.06, 0.125 + q * 0.06, z1, z1 + 0.004, [0.55, 0.55, 0.55], { l: false, r: false, t: false, b: true, front: true });
    }
    // brackets and the insulated pipe run dropping from the valve end
    for (const x of [0.12, 0.68]) {
      p.box(b, x - 0.015, x + 0.015, -0.03, 0, 0, z1 - 0.02, [0.5, 0.5, 0.5], ALL);
      p.quad(b, [[x, -0.03, 0.01], [x, -0.26, 0.01], [x, -0.03, z1 - 0.04], [x, -0.03, z1 - 0.04]], [1, 0, 0], [0.45, 0.45, 0.45]);
    }
    p.rod(b, [0.84, 0.18, 0.12], [0.84, -0.9, 0.03], 0.022, [0.95, 0.95, 0.93], low ? 3 : 5);
  },
  // ---- pilaster dressings, modelled on a PIL_W wide shaft whose face is z = 0
  'cap:plain': (p, b) => p.mould(b, 0, PIL_W, 0, scaleProf(CAPITAL, 0.045, 0.16), W, true, true, 0, PIL_BACK),
  'cap:tuscan': (p, b) => p.mould(b, 0, PIL_W, 0, scaleProf(CAPITAL, 0.07, 0.26), W, true, true, 0, PIL_BACK),
  'base:plain': (p, b) => p.mould(b, 0, PIL_W, 0, [[0, 0], [0.03, 0], [0.03, 0.14], [0, 0.17]], W, true, true, 0, PIL_BACK),
  'base:attic': (p, b) => p.mould(b, 0, PIL_W, 0, scaleProf(BASE, 0.05, 0.24), W, true, true, 0, PIL_BACK),
  /** Corinthian capital 0.42 high, simplified to what reads from the street: astragal, flaring bell, two tiers of leaves, corner volutes, abacus */
  'cap:corinth': (p, b, low) => {
    const H = 0.42, w = PIL_W;
    p.mould(b, 0, w, 0, [[0, 0], [0.025, 0], [0.025, 0.03], [0, 0.03]], W, true, true, -0.03, PIL_BACK);
    p.mould(b, 0, w, 0, [[0, 0], [0.012, H * 0.5], [0.07, H * 0.84], [0.09, H * 0.84], [0.09, H], [0, H]], W, true, true, 0, PIL_BACK);
    if (low) return;
    const n = 4;
    for (let tier = 0; tier < 2; tier++) {
      const y0 = H * (0.04 + tier * 0.28), lh = H * 0.3;
      for (let q = 0; q < n - tier; q++) {
        const lc = (w * (q + 0.5 + tier * 0.5)) / n, lw = (w / n) * 0.42;
        p.quad(b, [[lc - lw, y0, 0.004], [lc + lw, y0, 0.004], [lc + lw * 0.8, y0 + lh * 0.7, 0.02], [lc - lw * 0.8, y0 + lh * 0.7, 0.02]], [0, -0.2, 1], [0.97, 0.97, 0.97]);
        p.quad(b, [[lc - lw * 0.8, y0 + lh * 0.7, 0.02], [lc + lw * 0.8, y0 + lh * 0.7, 0.02], [lc + lw * 0.5, y0 + lh, 0.05], [lc - lw * 0.5, y0 + lh, 0.05]], [0, -0.6, 0.8], [0.8, 0.8, 0.8]);
      }
    }
    for (const sx of [0.02, w - 0.02]) p.box(b, sx - 0.03, sx + 0.03, H * 0.66, H * 0.84, 0, 0.1, W, ALL);
  },
};

function plaque(pen: Pen, b: Sink, oct: boolean) {
  const o = 0.022, bx = 0.02, by = 0.05, cx = oct ? 0.14 : 0, cy = oct ? 0.3 : 0;
  const outline = (ix: number, iy: number): [number, number][] =>
    oct
      ? [[ix + cx, iy], [1 - ix - cx, iy], [1 - ix, iy + cy], [1 - ix, 1 - iy - cy], [1 - ix - cx, 1 - iy], [ix + cx, 1 - iy], [ix, 1 - iy - cy], [ix, iy + cy]]
      : [[ix, iy], [1 - ix, iy], [1 - ix, 1 - iy], [ix, 1 - iy]];
  const O = outline(0, 0), I = outline(bx, by);
  for (let i = 1; i + 1 < I.length; i++) pen.tri(b, [[I[0][0], I[0][1], o], [I[i][0], I[i][1], o], [I[i + 1][0], I[i + 1][1], o]], [0, 0, 1], W);
  for (let i = 0; i < O.length; i++) {
    const j = (i + 1) % O.length;
    const mx = (O[i][0] + O[j][0]) / 2 - 0.5, my = (O[i][1] + O[j][1]) / 2 - 0.5;
    const l = Math.hypot(mx, my) || 1, up = my / l, k = up < -0.5 ? 0.78 : up > 0.5 ? 1 : 0.9;
    pen.quad(b, [[O[i][0], O[i][1], 0], [O[j][0], O[j][1], 0], [I[j][0], I[j][1], o], [I[i][0], I[i][1], o]], [(mx / l) * 0.7, up * 0.7, 0.7], [k, k, k]);
  }
}

export type PartName = 'jambL' | 'jambR' | 'head' | 'hood' | 'sill' | 'arch' | 'fan' | 'fanflat' | 'casement' | 'steelwin' | 'balustrade' | 'plaqueR' | 'plaqueO' | 'frame' | 'spot' | 'spikes' | 'ac' | 'dentils' | 'bracket' | 'cap:plain' | 'cap:tuscan' | 'cap:corinth' | 'base:plain' | 'base:attic';
export const PART_NAMES = Object.keys(LIB) as PartName[];

/** Distance (m) past which a part is not drawn (before the tier's detail scale). */
export const PART_FAR: Record<string, number> = {
  jambL: 80, jambR: 80, head: 80, hood: 90, sill: 90, arch: 110, fan: 60, fanflat: 55, casement: 70, steelwin: 80, balustrade: 70,
  spot: 55, spikes: 35, ac: 130, plaqueR: 100, plaqueO: 100, frame: 80, dentils: 70, bracket: 80, 'cap:plain': 90, 'cap:tuscan': 100, 'cap:corinth': 100, 'base:plain': 70, 'base:attic': 80,
};

/** Triangles of one part (position, normal, colour arrays). */
export function partGeometry(name: PartName, low = false): Sink {
  const b: Sink = { pos: [], nor: [], uv: [], col: [] };
  LIB[name](new Pen(0, 0, 1, 0, 0, 1), b, low);
  return b;
}
