// Hero ground, pass 3 (geometry): the street floor as real geometry in the stretch's frame (x = s, z = c).
//
//   surface grids   asphalt and paving, tessellated at 0.2 m (0.1 m near kerbs) and lifted by the layout's
//                   height function (crown, ruts, sags, patches); holes where gratings and covers sit
//   kerbs           precast units 980 mm long with 20 mm joints, swept along the surveyed kerb line:
//                   face, 25 mm chamfer, top, back; each unit set a little out of line; chips in the arrises
//   drain covers    precast slabs 500 mm long, 10 mm mortar joints, bevelled, each rocked a little
//   gratings        galvanised bars over a dark channel with silt and water you can see through the gaps
//   covers          cast plates in frames, flush or a few millimetres proud or sunk
//   markings        thermoplastic 3 mm thick, with side faces and rounded dash ends
//   tactile         300 mm tiles, 25 mm-topped domes 5 mm high at 50 mm centres (BCA, docs/ground/REFS.md)
import * as THREE from 'three';
import type { Layout, Cover } from './layout';
import { type P2, type Section, KERB_TOP, PAVE_Y, rng } from './stretch';

export class Builder {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  aux: number[] = [];
  idx: number[] = [];
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u = 0, w = 0, a0 = 0, a1 = 0, a2 = 0, a3 = 0) {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.uv.push(u, w);
    this.aux.push(a0, a1, a2, a3);
    return this.pos.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) {
    this.idx.push(a, b, c);
  }
  /** quad a b c d (counter-clockwise seen from the front) */
  quad(a: number, b: number, c: number, d: number) {
    this.idx.push(a, b, c, a, c, d);
  }
  /** a box with its own normals: centre, half sizes, rotation about y, aux values */
  box(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, rot = 0, aux: number[] = [0, 0, 0, 0], tilt: P2 = [0, 0]) {
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const P = (x: number, y: number, z: number): [number, number, number] => {
      const yy = y + x * tilt[0] + z * tilt[1];
      return [cx + x * cr - z * sr, cy + yy, cz + x * sr + z * cr];
    };
    const N = (x: number, y: number, z: number): [number, number, number] => [x * cr - z * sr, y, x * sr + z * cr];
    const faces: [number[], number[], number[], number[], number[]][] = [
      [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1], [0, 1, 0]],
      [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1]],
      [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1], [0, 0, -1]],
      [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1], [1, 0, 0]],
      [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, 0, 0]],
    ];
    for (const [a, b, c, d, n] of faces) {
      const nn = N(n[0], n[1], n[2]);
      const ids = [a, b, c, d].map((q) => {
        const p = P(q[0] * hx, q[1] * hy, q[2] * hz);
        return this.v(p[0], p[1], p[2], nn[0], nn[1], nn[2], p[0], p[2], ...aux);
      });
      this.quad(ids[0], ids[1], ids[2], ids[3]);
    }
  }
  build(computeNormals = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('hgAux', new THREE.Float32BufferAttribute(this.aux, 4));
    g.setIndex(this.idx);
    if (computeNormals) g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  get tris() {
    return this.idx.length / 3;
  }
}

/** holes for gratings, covers, tree grates and slabs: a point is cut if inside any */
export interface Hole { s0: number; s1: number; c0: number; c1: number }
const inHole = (hs: Hole[], s: number, c: number) => hs.some((h) => s > h.s0 && s < h.s1 && c > h.c0 && c < h.c1);

/**
 * A surface between two lines c = lo(s) .. hi(s), s0..s1, tessellated on a grid that follows the lines
 * (rows spaced `ds`, columns about `dc`), heights from h(s, c). Triangles whose centre is in a hole
 * are dropped (the hole's own part covers the cut, so the ragged edge is never seen).
 */
export function surfaceGrid(b: Builder, s0: number, s1: number, lo: (s: number) => number, hi: (s: number) => number, h: (s: number, c: number) => number, holes: Hole[], ds = 0.2, dc = 0.2) {
  const ns = Math.max(1, Math.ceil((s1 - s0) / ds));
  let maxW = 0;
  for (let i = 0; i <= ns; i++) maxW = Math.max(maxW, hi(s0 + ((s1 - s0) * i) / ns) - lo(s0 + ((s1 - s0) * i) / ns));
  const nc = Math.max(1, Math.ceil(maxW / dc));
  const base = b.pos.length / 3;
  const P: [number, number][] = [];
  for (let i = 0; i <= ns; i++) {
    const s = s0 + ((s1 - s0) * i) / ns;
    const a = lo(s), z = hi(s);
    for (let j = 0; j <= nc; j++) {
      // denser near both edges (the kerb and the facade)
      const t = j / nc;
      const tt = t + 0.12 * Math.sin(t * Math.PI * 2) / (Math.PI * 2) * -1;
      const c = a + (z - a) * tt;
      P.push([s, c]);
      b.v(s, h(s, c), c, 0, 1, 0, s, c);
    }
  }
  for (let i = 0; i < ns; i++)
    for (let j = 0; j < nc; j++) {
      const a = base + i * (nc + 1) + j, bb = a + 1, c = a + nc + 2, d = a + nc + 1;
      const pa = P[a - base], pc = P[c - base];
      const ms = (pa[0] + pc[0]) / 2, mc = (pa[1] + pc[1]) / 2;
      if (inHole(holes, ms, mc)) continue;
      // winding: x = s, z = c, y up; (s,c) -> (s,c+dc) -> (s+ds,c+dc) is clockwise seen from above
      b.quad(a, bb, c, d);
    }
}

// ------------------------------------------------------------------------------------------- kerbs
/**
 * Sweep a kerb along a polyline (local s, c; the road is on `roadSide` of the line: -1 = right of the
 * line's direction). Units 0.98 m, 20 mm joints. aux = (metres along the unit, profile 0..1, unit id, painted).
 * Profile across (m from the face, towards the footway) and up: LTA precast kerb with a 25 mm chamfer.
 */
export function sweepKerb(b: Builder, line: P2[], roadSide: number, gutterY: (s: number, c: number) => number, painted: boolean, seed: number, dropped?: (s: number, c: number) => number) {
  const r = rng(seed);
  // densify to 2 cm
  const pts: P2[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [a0, a1] = line[i - 1], [b0, b1] = line[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b0 - a0, b1 - a1) / 0.02));
    for (let k = 1; k <= n; k++) pts.push([a0 + ((b0 - a0) * k) / n, a1 + ((b1 - a1) * k) / n]);
  }
  // cumulative length and normals pointing to the footway
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const nrm = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 3)], c = pts[Math.min(pts.length - 1, i + 3)];
    const dx = c[0] - a[0], dz = c[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    // left of the direction is (-dz, dx); the footway is opposite the road
    return [(-dz / l) * -roadSide, (dx / l) * -roadSide] as P2;
  });
  const UNIT = 0.98, JOINT = 0.02;
  const total = cum[cum.length - 1];
  // chips: a field of dents along each arris (a few mm deep, 1 to 6 cm long)
  const chips: { at: number; len: number; dep: number; arris: number }[] = [];
  for (let x = 0; x < total; x += 0.05 + r() * 0.5) chips.push({ at: x, len: 0.01 + r() * 0.05, dep: 0.002 + r() * 0.009 * (r() < 0.15 ? 2 : 1), arris: r() < 0.65 ? 0 : 1 });
  const chipAt = (x: number, arris: number) => {
    let d = 0;
    for (const ch of chips) {
      if (ch.arris !== arris) continue;
      const t = Math.abs(x - ch.at) / ch.len;
      if (t < 1) d = Math.max(d, ch.dep * Math.sqrt(1 - t * t));
    }
    return d;
  };
  let tris = 0;
  for (let u0 = 0, unit = 0; u0 < total - 0.05; u0 += UNIT + JOINT, unit++) {
    const u1 = Math.min(total, u0 + UNIT);
    // this unit's set: a few mm out of line and level, a slight rotation
    const off = (r() - 0.5) * 0.006, lift = (r() - 0.5) * 0.004, rot = (r() - 0.5) * 0.004;
    const tone = r();
    const rows: number[][] = [];
    for (let i = 0; i < pts.length; i++) {
      if (cum[i] < u0 - 1e-6 || cum[i] > u1 + 1e-6) continue;
      const x = cum[i] - u0;
      const [s, c] = pts[i];
      const [nx, nz] = nrm[i];
      const dh = dropped ? dropped(s, c) : 0; // a dropped kerb at a crossing: the upstand comes down
      const gy = gutterY(s - nx * 0.05, c - nz * 0.05);
      const top = KERB_TOP + lift + rot * (x - UNIT / 2) - dh;
      const ch0 = chipAt(cum[i], 0), ch1 = chipAt(cum[i], 1);
      // profile: [across, y, v]
      const prof: [number, number, number][] = [
        [0.0, gy - 0.02, 0.0],
        [0.0, top - 0.03 - ch0 * 1.2, 0.38],
        [0.004 + ch0 * 0.7, top - 0.026 + ch0 * 0.2, 0.42],
        [0.021 + ch1 * 0.3, top - 0.004 - ch1, 0.5],
        [0.03 + ch1 * 1.4, top, 0.56],
        [0.297, top, 0.95],
        [0.3, top - 0.004, 0.97],
        [0.3, Math.min(top, PAVE_Y) - 0.015, 1.0],
      ];
      const row: number[] = [];
      for (const [a, y, v] of prof) {
        const px = s + nx * (a + off), pz = c + nz * (a + off);
        row.push(b.v(px, y, pz, 0, 1, 0, x, v, x, v, unit, painted ? 1 : 0));
      }
      // ...the tone goes in the normal's slot later (computeNormals); stash it in uv.y's integer part
      void tone;
      rows.push(row);
    }
    for (let k = 0; k < rows.length - 1; k++)
      for (let j = 0; j < rows[k].length - 1; j++) {
        const a = rows[k][j], bb = rows[k][j + 1], c = rows[k + 1][j + 1], d = rows[k + 1][j];
        if (roadSide < 0) b.quad(a, bb, c, d);
        else b.quad(a, d, c, bb);
        tris += 2;
      }
    // end faces of the unit (seen through the joint)
    for (const row of [rows[0], rows[rows.length - 1]]) {
      if (!row) continue;
      for (let j = 1; j < row.length - 1; j++) b.tri(row[0], row[j], row[j + 1]);
      b.tri(row[row.length - 1], row[0], row[0]);
    }
  }
  return tris;
}

// ---------------------------------------------------------------------------- drain-cover slabs
/** precast cover slabs, 500 mm long, along a band; skip where a grating sits. aux = (u, v, slab id, 2) */
export function drainSlabs(b: Builder, band: (s: number) => [number, number] | null, s0: number, s1: number, topY: (s: number, c: number) => number, skip: (s: number) => boolean, seed: number) {
  const r = rng(seed);
  const L = 0.5, J = 0.01;
  let n = 0;
  for (let s = s0; s < s1 - 0.1; s += L) {
    const sm = s + L / 2;
    const bd = band(sm);
    if (!bd || skip(sm)) continue;
    const [c0, c1] = bd;
    const cm = (c0 + c1) / 2;
    const hx = (Math.min(L, s1 - s) - J) / 2, hz = (c1 - c0 - J) / 2;
    const y = topY(sm, cm) + (r() - 0.5) * 0.005;
    b.box(s + hx + J / 2, y - 0.05, cm, hx, 0.05, hz, (r() - 0.5) * 0.004, [0, 0, n + seed * 0.01, 2], [(r() - 0.5) * 0.01, (r() - 0.5) * 0.012]);
    n++;
  }
  return n;
}

// -------------------------------------------------------------------------------------- gratings
/**
 * A steel grating in its frame over a channel: bars run across the long side (LTA vehicular: 9 mm flats
 * at 30 mm centres; pedestrian the same at the footway), two cross bars, an angle frame; under it a
 * channel 0.4 m deep with silt and a film of water. aux.w = 3 steel, 4 channel walls, 5 water and silt.
 */
export function grating(b: Builder, cv: Cover, y: number, seed: number) {
  const r = rng(seed);
  const hl = cv.l / 2, hw = cv.w / 2;
  const id = r();
  // frame (angle iron), 30 mm
  const F = 0.03;
  b.box(cv.s, y - 0.01, cv.c - hw + F / 2, hl, 0.01, F / 2, 0, [0, 0, id, 3]);
  b.box(cv.s, y - 0.01, cv.c + hw - F / 2, hl, 0.01, F / 2, 0, [0, 0, id, 3]);
  b.box(cv.s - hl + F / 2, y - 0.01, cv.c, F / 2, 0.01, hw - F, 0, [0, 0, id, 3]);
  b.box(cv.s + hl - F / 2, y - 0.01, cv.c, F / 2, 0.01, hw - F, 0, [0, 0, id, 3]);
  // bearing bars across the channel (along c), 9 mm thick, 50 mm deep, 30 mm centres
  const pitch = 0.03;
  const n = Math.floor((2 * hl - 2 * F) / pitch);
  const sag = (r() - 0.5) * 0.004;
  for (let k = 0; k <= n; k++) {
    const s = cv.s - hl + F + ((2 * hl - 2 * F) * k) / n;
    b.box(s, y - 0.026 + sag * Math.sin((k / n) * Math.PI), cv.c, 0.0045, 0.025, hw - F, 0, [0, 0, id, 3]);
  }
  // cross bars (12 mm, at about 85 mm across)
  for (let c = cv.c - hw + F + 0.085; c < cv.c + hw - F - 0.03; c += 0.085) b.box(cv.s, y - 0.012, c, hl - F, 0.006, 0.006, 0, [0, 0, id, 3]);
  // channel under: walls, and the floor with silt and standing water
  const D = 0.42;
  b.box(cv.s, y - D / 2 - 0.03, cv.c - hw + 0.005, hl + 0.2, D / 2, 0.005, 0, [0, 0, id, 4]);
  b.box(cv.s, y - D / 2 - 0.03, cv.c + hw - 0.005, hl + 0.2, D / 2, 0.005, 0, [0, 0, id, 4]);
  const fl = b.pos.length / 3;
  const yy = y - D + 0.04;
  b.v(cv.s - hl - 0.2, yy, cv.c - hw, 0, 1, 0, 0, 0, 0, 0, id, 5);
  b.v(cv.s - hl - 0.2, yy, cv.c + hw, 0, 1, 0, 0, 1, 0, 0, id, 5);
  b.v(cv.s + hl + 0.2, yy, cv.c + hw, 0, 1, 0, 1, 1, 0, 0, id, 5);
  b.v(cv.s + hl + 0.2, yy, cv.c - hw, 0, 1, 0, 1, 0, 0, 0, id, 5);
  b.quad(fl, fl + 1, fl + 2, fl + 3);
  // the channel's ends (dark: the drain runs on under the covers)
  b.box(cv.s - hl - 0.2, y - D / 2 - 0.03, cv.c, 0.005, D / 2, hw, 0, [0, 0, id, 4]);
  b.box(cv.s + hl + 0.2, y - D / 2 - 0.03, cv.c, 0.005, D / 2, hw, 0, [0, 0, id, 4]);
}

// ------------------------------------------------------------------------------------------ covers
/** a cast cover plate in its frame; aux = (u, v in plate metres, kind code, 6) */
export const COVER_CODE: Record<string, number> = { sewer: 1, water: 2, telecom: 3, power: 4, tree: 5 };
export function coverPlate(b: Builder, cv: Cover, y: number, seed: number) {
  const r = rng(seed);
  const code = COVER_CODE[cv.kind] ?? 1;
  const dy = (r() - 0.5) * 0.004; // sits a millimetre or two proud or sunk in its frame
  const frame = cv.kind === 'tree' ? 0.03 : 0.05;
  const hx = cv.l / 2, hz = cv.w / 2;
  if (cv.round) {
    const R = cv.w / 2, seg = 40;
    const cIdx = b.v(cv.s, y + dy, cv.c, 0, 1, 0, 0, 0, 0, 0, code, 6);
    const ring: number[] = [], outer: number[] = [], low: number[] = [];
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      ring.push(b.v(cv.s + ca * R, y + dy, cv.c + sa * R, 0, 1, 0, ca * R, sa * R, ca * R, sa * R, code, 6));
      low.push(b.v(cv.s + ca * (R + 0.004), y - 0.006, cv.c + sa * (R + 0.004), 0, 1, 0, 0, 0, ca * R, sa * R, code, 7));
      outer.push(b.v(cv.s + ca * (R + frame), y, cv.c + sa * (R + frame), 0, 1, 0, 0, 0, ca * R, sa * R, code, 7));
    }
    for (let k = 0; k < seg; k++) {
      b.tri(cIdx, ring[k + 1], ring[k]);
      b.quad(ring[k], ring[k + 1], low[k + 1], low[k]);
      b.quad(low[k], low[k + 1], outer[k + 1], outer[k]);
    }
    return;
  }
  // rectangular: the plate (tessellated, so the shader's cast relief has vertices to bend light with)
  const nx = Math.max(2, Math.round(cv.l / 0.05)), nz = Math.max(2, Math.round(cv.w / 0.05));
  const base = b.pos.length / 3;
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) {
      const u = -hx + (2 * hx * i) / nx, v = -hz + (2 * hz * j) / nz;
      b.v(cv.s + u, y + dy, cv.c + v, 0, 1, 0, u, v, u, v, code, 6);
    }
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const a = base + i * (nz + 1) + j;
      b.quad(a, a + 1, a + nz + 2, a + nz + 1);
    }
  // the frame: a flat steel rim, the gap between plate and frame
  const g = 0.004;
  const rim = (x0: number, z0: number, x1: number, z1: number) => b.box(cv.s + (x0 + x1) / 2, y - 0.004, cv.c + (z0 + z1) / 2, Math.abs(x1 - x0) / 2, 0.004, Math.abs(z1 - z0) / 2, 0, [0, 0, code, 7]);
  rim(-hx - g - frame, -hz - g - frame, hx + g + frame, -hz - g);
  rim(-hx - g - frame, hz + g, hx + g + frame, hz + g + frame);
  rim(-hx - g - frame, -hz - g, -hx - g, hz + g);
  rim(hx + g, -hz - g, hx + g + frame, hz + g);
  // the gap's floor (dark)
  b.box(cv.s, y - 0.012, cv.c, hx + g, 0.002, hz + g, 0, [0, 0, code, 4]);
}

// ------------------------------------------------------------------------------------------ marking
/** a thermoplastic ribbon 3 mm thick along a polyline, from distance d0 to d1 (rounded ends). aux = (along m, across -1..1, colour code, 8) */
export function ribbon(b: Builder, pts: P2[], w: number, yAt: (s: number, c: number) => number, colour: number, along0 = 0) {
  if (pts.length < 2) return;
  const T = 0.003;
  const hw = w / 2;
  const cum = [along0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  // resample every 0.25 m so the ribbon follows the crown and ruts
  const res: { p: P2; d: number }[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const L = cum[i + 1] - cum[i];
    const n = Math.max(1, Math.ceil(L / 0.25));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      res.push({ p: [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t], d: cum[i] + L * t });
    }
  }
  res.push({ p: pts[pts.length - 1], d: cum[cum.length - 1] });
  const top: number[][] = [];
  for (let i = 0; i < res.length; i++) {
    const a = res[Math.max(0, i - 1)].p, c = res[Math.min(res.length - 1, i + 1)].p;
    const dx = c[0] - a[0], dz = c[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    const nx = -dz / l, nz = dx / l;
    const [s, cc] = res[i].p;
    const row: number[] = [];
    for (const k of [-1, -0.5, 0, 0.5, 1]) {
      const ps = s + nx * hw * k, pc = cc + nz * hw * k;
      const y0 = yAt(ps, pc);
      // the bead-laden top rounds over at the edges (thermoplastic slumps when laid)
      const y = y0 + T * (Math.abs(k) === 1 ? 0.55 : 1);
      row.push(b.v(ps, y, pc, 0, 1, 0, res[i].d, k, res[i].d, k, colour, 8));
    }
    // side skirts down to the road
    const ls = s - nx * hw * 1.02, lc = cc - nz * hw * 1.02, rs = s + nx * hw * 1.02, rc = cc + nz * hw * 1.02;
    row.unshift(b.v(ls, yAt(ls, lc) - 0.0005, lc, 0, 1, 0, res[i].d, -1.05, res[i].d, -1.05, colour, 8));
    row.push(b.v(rs, yAt(rs, rc) - 0.0005, rc, 0, 1, 0, res[i].d, 1.05, res[i].d, 1.05, colour, 8));
    top.push(row);
  }
  for (let i = 0; i < top.length - 1; i++) for (let j = 0; j < top[i].length - 1; j++) b.quad(top[i][j], top[i][j + 1], top[i + 1][j + 1], top[i + 1][j]);
}

/** a dashed line: dash / gap lengths along the polyline */
export function dashed(b: Builder, pts: P2[], w: number, dash: number, gap: number, yAt: (s: number, c: number) => number, colour: number, phase = 0) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1];
  const at = (d: number): P2 => {
    let i = 0;
    while (i < cum.length - 2 && cum[i + 1] < d) i++;
    const t = (d - cum[i]) / (cum[i + 1] - cum[i] || 1);
    return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
  };
  for (let d = -phase; d < total; d += dash + gap) {
    const a = Math.max(0, d), e = Math.min(total, d + dash);
    if (e - a < 0.15) continue;
    const seg: P2[] = [at(a)];
    for (let i = 1; i < pts.length - 1; i++) if (cum[i] > a && cum[i] < e) seg.push(pts[i]);
    seg.push(at(e));
    ribbon(b, seg, w, yAt, colour, a);
  }
}

// ----------------------------------------------------------------------------------------- tactile
/** warning tiles (300 mm, 6 x 6 domes) over a rectangle; aux = (u, v, tile id, 9). Domes: 35 mm base, 25 mm top, 5 mm high. */
export function tactile(b: Builder, s0: number, c0: number, nS: number, nC: number, y: number, seed: number) {
  const r = rng(seed);
  for (let i = 0; i < nS; i++)
    for (let j = 0; j < nC; j++) {
      const ts = s0 + i * 0.3, tc = c0 + j * 0.3;
      const id = r();
      const ty = y + (r() - 0.5) * 0.002;
      // the tile body (6 mm proud of nothing: flush with the paving), its face
      b.box(ts + 0.15, ty - 0.01, tc + 0.15, 0.148, 0.01, 0.148, 0, [0, 0, id, 9]);
      for (let a = 0; a < 6; a++)
        for (let e = 0; e < 6; e++) {
          const ds = ts + 0.025 + a * 0.05, dc = tc + 0.025 + e * 0.05;
          const seg = 10;
          const ringB: number[] = [], ringT: number[] = [];
          const worn = r() < 0.04 ? 0.6 : 1;
          for (let k = 0; k <= seg; k++) {
            const t = (k / seg) * Math.PI * 2, ca = Math.cos(t), sa = Math.sin(t);
            ringB.push(b.v(ds + ca * 0.0175, ty, dc + sa * 0.0175, ca * 0.7, 0.7, sa * 0.7, 0, 0, ca, sa, id, 9));
            ringT.push(b.v(ds + ca * 0.0125, ty + 0.005 * worn, dc + sa * 0.0125, ca * 0.25, 0.97, sa * 0.25, 0, 0, ca * 0.7, sa * 0.7, id, 9));
          }
          const top = b.v(ds, ty + 0.0052 * worn, dc, 0, 1, 0, 0, 0, 0, 0, id, 9);
          for (let k = 0; k < seg; k++) {
            b.quad(ringB[k], ringT[k], ringT[k + 1], ringB[k + 1]);
            b.tri(top, ringT[k + 1], ringT[k]);
          }
        }
    }
}

export type { Section };
