import * as THREE from 'three';
import { CORNICE, Pen, type RGB, STRING, type Sink, mix, mul, paint, rgb, scaleProf } from './geo';
import { DENTIL_RUN, PIL_W, type PartName } from './parts';
import type { FacadeSpec } from './specs';

// Upper storeys of one shophouse unit, built from a FacadeSpec. What is unique to the unit is merged
// geometry: the wall with real openings and reveals, pilaster shafts, string courses and cornices with
// true profiles, gutter downpipes. Everything that repeats is an instanced library part (parts.ts):
// capitals and bases, architraves, sills, hoods, archivolts, fanlight bars, casements, balustrades,
// plaques, dentils; and the louvred shutter leaves hung on their jambs.

export interface UnitSinks {
  /** wall masses and the main mouldings: always drawn, casts shadows */
  plaster: Sink;
  /** small unique relief: hidden past ~90 m */
  trim: Sink;
  /** flat backing behind shut louvres whose room is lit: glows through the slats at night (uv = light kind, seed) */
  backlit: Sink;
  /** street props that hide past ~110 m (laundry poles) */
  prop: Sink;
  /** a pot plant standing at a world position (the layer owns the plant models) */
  plant?: (x: number, y: number, z: number, size: number, seed: number) => void;
  /** one instance of a library part: row-major 4 x 4 matrix and a paint colour */
  part: (name: PartName, m: number[], c: RGB) => void;
  /** interior-mapped glass (vertex colour = room code) */
  glass: Sink;
  /** glazed ceramic tile panels (uv in tiles) */
  tile: Sink;
  /** one louvred shutter leaf (unit leaf geometry: x 0..1 across, y 0..1 up, z thickness) */
  leaf: (m: THREE.Matrix4, c: THREE.Color, x: number, z: number) => void;
}

export interface UnitCtx {
  pen: Pen;
  /** world position of the pen origin's wall line: P(s, t) with t into the building */
  P: (s: number, t?: number) => [number, number];
  s0: number;
  s1: number;
  /** floor level of the first upper storey, storey height, number of upper storeys */
  y0: number;
  storey: number;
  floors: number;
  /** height of the plain band between the top storey and the roof cornice */
  frieze: number;
  spec: FacadeSpec;
  seed: number;
  /** 0 = low tier (no fine relief), 1 = full */
  detail: number;
  /** this unit ends the row on that side (mouldings return into the side wall) */
  endL: boolean;
  endR: boolean;
  /** side or rear elevation: no cornices (the layer runs its own along the whole wall), no downpipe */
  plain?: boolean;
}

function h(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const REVEAL = 0.2;

/**
 * Upper-floor windows whose room is lit after dark, for the lighting layer (spill onto the street).
 * Evening share: about one window in seven, clustered by room, most of them behind shut or half-shut
 * louvres. That is what dated night photographs of Temple, Trengganu and Smith St and South Bridge Rd
 * show (2014-2024, about 19:00-20:15): the upper floors are mostly dark. `late` marks the few still on
 * after midnight.
 */
export interface LitWindow { x: number; y: number; z: number; nx: number; nz: number; w: number; h: number; /** 1 warm bulb, 2 cool-white tube, 3 television */ kind: number; /** relative light reaching the street: 1 open, ~0.5 ajar, ~0.2 through shut louvres */ power: number; late: boolean }
export const LIT_WINDOWS: LitWindow[] = [];
if (typeof window !== 'undefined') (window as unknown as { __litWindows: LitWindow[] }).__litWindows = LIT_WINDOWS;

interface Opening { a: number; b: number; y0: number; y1: number; arch: boolean; french: boolean; fan: number }

export function buildUnitUpper(k: UnitSinks, c: UnitCtx) {
  const { pen, spec, s0, s1 } = c;
  const W = s1 - s0;
  const wall = paint(spec.wall), trim = paint(spec.trim), shut = paint(spec.shutter);
  const panel = paint(spec.panel ?? spec.trim), frame = paint(spec.frame ?? '#f1efe8');
  const pilC = paint(spec.pilasterCol ?? (spec.style === 'trans2' || spec.style === 'early' ? spec.wall : spec.trim));
  const capC = paint(spec.capCol ?? spec.trim), courseC = paint(spec.courseCol ?? spec.trim);
  const fine = c.detail > 0;
  const top = c.y0 + c.floors * c.storey;

  // ---- pilasters at the party walls
  const pw = spec.pilaster === 'none' ? 0 : Math.min(0.44, Math.max(0.26, W * 0.085));
  const po = spec.pilaster === 'none' ? 0 : 0.09; // projection of the shaft
  const inner0 = s0 + pw, inner1 = s1 - pw, innerW = inner1 - inner0;

  // ---- bays
  let n = spec.bays;
  while (n > 1 && innerW / n < 1.15) n--;
  const bayW = innerW / n;
  const bp = spec.bayPilasters && n > 1 ? Math.min(0.24, bayW * 0.16) : 0; // engaged pilaster between bays
  const ww = Math.min(spec.head === 'arch' ? 1.02 : 1.08, bayW - bp - (spec.style === 'early' ? 0.7 : 0.34));

  for (let f = 0; f < c.floors; f++) {
    const y0 = c.y0 + f * c.storey, y1 = y0 + c.storey;
    const useed = c.seed + f * 7.7;
    // string course under this storey (the first one is the cornice over the five-foot way)
    const sc = f === 0 ? scaleProf(CORNICE, 0.26, 0.3) : scaleProf(STRING, spec.style === 'late' ? 0.16 : 0.11, 0.2);
    if (!c.plain) pen.mould(k.plaster, s0, s1, 0, sc, courseC, c.endL, c.endR, y0 - (f === 0 ? 0.04 : 0.1));
    else pen.rect(k.plaster, s0, s1, y0 - 0.1, y0 + (f === 0 ? 0.26 : 0.1), 0, wall);
    const yb = y0 + (f === 0 ? 0.26 : 0.1); // top of the string course

    // this storey's room light after dark: 0 dark, 1 warm bulb, 2 cool-white tube, 3 television
    const rr = h(useed * 3.9 + 0.7);
    const roomKind = rr < 0.085 ? 1 : rr < 0.165 ? 2 : rr < 0.2 ? 3 : 0;
    // openings
    const ops: Opening[] = [];
    for (let i = 0; i < n; i++) {
      const cx = inner0 + bayW * (i + 0.5);
      const french = spec.french === 'all' || (spec.french === 'centre' && n >= 3 && i === (n - 1) / 2);
      const arch = spec.head === 'arch';
      const fan = spec.fanlight && !arch ? 0.36 : 0;
      const sill = french ? yb + 0.06 : y0 + (spec.style === 'early' ? 1.0 : spec.style === 'trans2' ? 1.12 : 0.92);
      const headY = arch ? y0 + 2.42 : y0 + (spec.style === 'early' ? 2.5 : 2.62) + (spec.head === 'segment' ? 0.05 : 0);
      ops.push({ a: cx - ww / 2, b: cx + ww / 2, y0: sill, y1: headY - (arch ? 0 : fan), arch, french, fan });
    }

    // wall field round the openings; each piece carries the wash from whatever ledge is above it
    const cWall = wall;
    const lowest = Math.min(...ops.map((o) => o.y0));
    const yTopAll = y1 + (f === c.floors - 1 ? c.frieze : 0) - (f === c.floors - 1 ? 0 : 0.1);
    const wet = 0.55 + 0.45 * h(useed * 12.7); // how weathered this storey is
    pen.rect(k.plaster, inner0, inner1, yb, lowest, 0, cWall);
    let prev = inner0;
    for (const o of ops) {
      const yT = o.arch ? o.y1 + ww / 2 : o.y1 + o.fan;
      wallRect(k.plaster, pen, prev, o.a, lowest, yTopAll, cWall, 0.75 * wet, 0.9);
      if (o.y0 > lowest) wallRect(k.plaster, pen, o.a, o.b, lowest, o.y0, cWall, o.french ? 0 : 1.0 * wet, 0.75); // under the sill
      wallRect(k.plaster, pen, o.a, o.b, yT, yTopAll, cWall, 0.75 * wet, 0.9);
      if (o.arch) archSpandrel(pen, k.plaster, o, ww, cWall);
      prev = o.b;
    }
    wallRect(k.plaster, pen, prev, inner1, lowest, yTopAll, cWall, 0.75 * wet, 0.9);

    for (let i = 0; i < ops.length; i++) {
      const o = ops[i];
      const cx = (o.a + o.b) / 2, r = ww / 2;
      const yT = o.arch ? o.y1 : o.y1 + o.fan; // top of the straight jambs
      // reveals: jambs, sill and soffit, darkening inward
      const cj = mul(wall, 0.9), cjIn = mul(wall, 0.62);
      pen.quad(k.plaster, [[o.a, o.y0, 0], [o.a, o.y0, -REVEAL], [o.a, yT, -REVEAL], [o.a, yT, 0]], [1, 0, 0], [cj, cjIn, cjIn, cj]);
      pen.quad(k.plaster, [[o.b, o.y0, 0], [o.b, o.y0, -REVEAL], [o.b, yT, -REVEAL], [o.b, yT, 0]], [-1, 0, 0], [cj, cjIn, cjIn, cj]);
      pen.quad(k.plaster, [[o.a, o.y0, 0], [o.b, o.y0, 0], [o.b, o.y0, -REVEAL], [o.a, o.y0, -REVEAL]], [0, 1, 0], [cj, cj, cjIn, cjIn]);
      if (!o.arch) pen.quad(k.plaster, [[o.a, yT, 0], [o.b, yT, 0], [o.b, yT, -REVEAL], [o.a, yT, -REVEAL]], [0, -1, 0], [mul(wall, 0.7), mul(wall, 0.7), mul(wall, 0.5), mul(wall, 0.5)]);
      else pen.arch(k.plaster, cx, o.y1, r, 0, [[-REVEAL, 0], [0, 0]], mul(wall, 0.72), 10);

      // architrave round the opening, sill, hood or archivolt
      if (spec.style !== 'modern') {
        const ab = spec.style === 'early' ? 0.07 : 0.1, kx = ab / 0.1;
        k.part('jambL', pen.mat(o.a, o.y0, 0, kx, yT - o.y0), trim);
        k.part('jambR', pen.mat(o.b, o.y0, 0, kx, yT - o.y0), trim);
        if (o.arch) k.part('arch', pen.mat(o.a, o.y1, 0, ww, ww), trim);
        else {
          k.part('head', pen.mat(o.a - ab, yT, 0, ww + ab * 2, kx), trim);
          if (spec.style === 'late' || spec.style === 'trans1') k.part('hood', pen.mat(o.a - ab - 0.04, yT + ab + 0.02, 0, ww + ab * 2 + 0.08), trim);
        }
        if (!o.french) k.part('sill', pen.mat(o.a - 0.08, o.y0 - 0.1, 0, ww + 0.16), trim);
      } else {
        // Modern: thin concrete frame and a projecting hood slab
        pen.box(k.trim, o.a - 0.05, o.b + 0.05, yT, yT + 0.07, 0, 0.32, trim);
        pen.box(k.trim, o.a - 0.05, o.b + 0.05, o.y0 - 0.07, o.y0, 0, 0.1, trim);
      }

      // plaque above, panel below
      if (spec.panelAbove && fine) {
        const pa = o.a + 0.06, pb = o.b - 0.06, py0 = yT + 0.24, py1 = Math.min(yTopAll - 0.16, py0 + 0.34);
        if (py1 - py0 > 0.16) k.part('plaqueR', pen.mat(pa, py0, 0, pb - pa, py1 - py0), panel);
      }
      if (!o.french && fine) {
        const lowest = yb + 0.12, hi = o.y0 - 0.2;
        if (spec.panelBelow === 'oct' && hi - lowest > 0.3) {
          k.part('frame', pen.mat(o.a - 0.14, lowest, 0, ww + 0.28, hi - lowest), trim);
          k.part('plaqueO', pen.mat(o.a + 0.08, lowest + 0.12, 0, ww - 0.16, hi - lowest - 0.24), panel);
        } else if (spec.panelBelow === 'rect' && hi - lowest > 0.3) {
          k.part('frame', pen.mat(o.a, lowest + 0.04, 0, ww, hi - lowest - 0.06), mix(wall, trim, 0.6));
        } else if (spec.panelBelow === 'tile' && hi - lowest > 0.3) {
          const A = pen.w([o.a, lowest + 0.05, 0.006]), B = pen.w([o.b, lowest + 0.05, 0.006]);
          tileQuad(k.tile, A, B, hi - 0.03 - (lowest + 0.05), pen, (o.b - o.a) / 0.15);
          k.part('frame', pen.mat(o.a - 0.03, lowest + 0.02, 0, ww + 0.06, hi - lowest - 0.02), trim);
        } else if (spec.panelBelow === 'vent' && hi - lowest > 0.3) {
          for (let q = 0; q < 4; q++) pen.box(k.trim, o.a + 0.05, o.b - 0.05, lowest + 0.08 + q * 0.11, lowest + 0.13 + q * 0.11, 0, 0.03, mul(wall, 0.92));
        }
      }

      // is this window's part of the room lit, and does it stay on late
      const kind = roomKind && h(useed * 8.9 + i * 2.3) < 0.78 ? roomKind : 0;
      const slot = Math.floor(h(useed * 9.7 + i) * 15) * 4 + kind, sd = h(useed * 2.9 + i * 1.3) * 0.99;
      // fanlight / transom glass
      const code: RGB = [(slot + sd) / 64, ww / 8, (o.arch ? r : Math.max(o.fan, 0.1)) / 8];
      if (o.arch && spec.fanlight !== false) {
        for (let q = 0; q < 10; q++) {
          const ta = (q / 10) * Math.PI, tb = ((q + 1) / 10) * Math.PI;
          glassTri(k.glass, pen, [[cx, o.y1, -0.13], [cx + Math.cos(ta) * r, o.y1 + Math.sin(ta) * r, -0.13], [cx + Math.cos(tb) * r, o.y1 + Math.sin(tb) * r, -0.13]], o.a, o.y1, code);
        }
        k.part('fan', pen.mat(o.a, o.y1, 0, ww, ww), frame);
      } else if (o.fan > 0) {
        glassQuad(k.glass, pen, o.a, o.b, o.y1 + 0.05, o.y1 + o.fan, -0.13, code);
        k.part('fanflat', pen.mat(o.a, o.y1, 0, ww, o.fan), frame);
      }

      // shutters, casements, balustrade
      if (spec.glazing === 'steel') {
        glassQuad(k.glass, pen, o.a, o.b, o.y0, yT, -0.11, [(slot + sd) / 64, ww / 8, (yT - o.y0) / 8]);
        k.part('steelwin', pen.mat(o.a, o.y0, 0, ww, yT - o.y0), rgb(spec.frame ?? '#3d4a48'));
        if (kind) lit(pen, o, yT, kind, 1, sd);
        continue;
      }
      const st = h(useed * 7.3 + i * 1.9);
      const open = st < spec.open, ajar = !open && spec.open > 0 && st < spec.open + 0.1;
      const lc = new THREE.Color().setRGB(shut[0], shut[1], shut[2]).offsetHSL(0, 0, (h(useed + i * 3.3) - 0.5) * 0.035);
      const hgt = o.y1 - o.y0;
      if (kind) lit(pen, o, yT, kind, open ? 1 : ajar ? 0.5 : 0.2, sd);
      if (open || ajar) {
        glassQuad(k.glass, pen, o.a, o.b, o.y0, o.y1, -0.16, [(slot + sd) / 64, ww / 8, hgt / 8]);
        k.part('casement', pen.mat(o.a, o.y0, 0, ww, hgt), frame);
        // leaves swung out on their jamb hinges
        const swing = (u: number) => ((ajar ? 12 + u * 26 : 88 + u * 45) * Math.PI) / 180;
        const ang = swing(h(useed * 4.1 + i)), ang2 = swing(h(useed * 6.3 + i));
        hang(k, c, o.a, o.y0, hgt, ww / 2, ang, false, lc);
        hang(k, c, o.b, o.y0, hgt, ww / 2, ang2, true, lc);
      } else {
        // closed pair inside the reveal, on a flat backing in the same paint (what is left at a distance)
        if (kind) backQuad(k.backlit, pen, o.a, o.b, o.y0, o.y1, -0.11, mul(shut, 0.62), kind, sd);
        else pen.rect(k.plaster, o.a, o.b, o.y0, o.y1, -0.11, mul(shut, 0.62));
        hang(k, c, o.a, o.y0, hgt, ww / 2, 0, false, lc, -0.1);
        hang(k, c, o.b, o.y0, hgt, ww / 2, 0, true, lc, -0.1);
      }
      if (o.french && (open || ajar)) k.part('balustrade', pen.mat(o.a, o.y0, 0, ww), frame);
      // the odd pot plant on a sill; a bamboo pole of washing at a very few open top-floor windows
      if (!o.french && fine && k.plant && h(useed * 4.7 + i * 2.3) < 0.07) {
        const q = pen.w([o.a + ww * (0.3 + h(useed + i) * 0.4), o.y0, 0.05]);
        k.plant(q[0], q[1], q[2], 0.3 + h(useed * 1.9 + i) * 0.18, useed * 2 + i);
      }
      if (open && fine && f === c.floors - 1 && h(useed * 11.3 + i) < 0.06) {
        const yP = o.y0 + (o.french ? 1.25 : hgt * 0.55), cx2 = (o.a + o.b) / 2;
        pen.rod(k.prop, [cx2, yP, -0.1], [cx2, yP + 0.05, 1.7], 0.02, [0.5, 0.42, 0.24], 5);
        const cols: RGB[] = [[0.9, 0.9, 0.9], [0.05, 0.1, 0.5], [0.55, 0.05, 0.05], [0.8, 0.35, 0.12], [0.03, 0.3, 0.26], [0.04, 0.04, 0.04]];
        for (let g = 0; g < 4; g++) {
          const oo = 0.35 + g * 0.33, gw = 0.16 + h(useed + g * 3.1) * 0.08, gh = 0.4 + h(useed + g) * 0.3, gc = cols[Math.floor(h(useed + g * 3.7) * cols.length)];
          for (const nrm of [1, -1]) pen.quad(k.prop, [[cx2 - gw, yP - gh, oo], [cx2 + gw, yP - gh, oo], [cx2 + gw, yP, oo], [cx2 - gw, yP, oo]], [0, 0, nrm], gc);
        }
      }
    }

    // ---- flat bands at sill and head level (Art Deco)
    if (spec.bands && fine) {
      for (const yy of [ops[0].y0 - 0.16, ops[0].y1 + ops[0].fan + 0.12]) pen.box(k.trim, inner0, inner1, yy, yy + 0.09, 0, 0.03, trim, { l: false, r: false, t: true, b: true, front: true });
    }
    // ---- engaged pilasters between bays
    if (bp > 0) for (let i = 1; i < n; i++) pilaster(pen, k, inner0 + bayW * i - bp / 2, inner0 + bayW * i + bp / 2, yb, f === c.floors - 1 ? y1 + c.frieze - 0.12 : y1 - 0.1, 0.06, spec.pilaster, pilC, capC, fine, true, true);
    // ---- party-wall pilasters
    if (pw > 0) {
      const yTopP = y1 - (f === c.floors - 1 ? 0 : 0.1) + (f === c.floors - 1 ? c.frieze - 0.02 : 0);
      pilaster(pen, k, s0, s0 + pw, yb, yTopP, po, spec.pilaster, pilC, capC, fine, c.endL, true);
      pilaster(pen, k, s1 - pw, s1, yb, yTopP, po, spec.pilaster, pilC, capC, fine, true, c.endR);
    }
  }

  // ---- roof cornice
  const yc = top + c.frieze;
  const cp = spec.cornice === 'band' ? scaleProf(STRING, 0.14, 0.24) : scaleProf(CORNICE, spec.top === 'eave' ? 0.2 : 0.34, spec.top === 'eave' ? 0.24 : 0.34);
  if (c.plain) return;
  pen.mould(k.plaster, s0, s1, 0, cp, courseC, c.endL, c.endR, yc - 0.1);
  if (spec.cornice === 'dentil' && fine) {
    const nd = Math.max(1, Math.round(W / DENTIL_RUN));
    for (let q = 0; q < nd; q++) k.part('dentils', pen.mat(s0 + (W * q) / nd, yc - 0.1, 0, W / nd / DENTIL_RUN), courseC);
  }
  if (spec.cornice === 'bracket' && fine) {
    const nb = Math.max(2, Math.round(W / 0.9));
    for (let q = 0; q <= nb; q++) k.part('bracket', pen.mat(s0 + 0.12 + ((W - 0.24) * q) / nb, yc - 0.36, 0), courseC);
  }
  // ---- services on the front: floodlights on the first cornice, a surface conduit, bird spikes on a few ledges
  if (fine) {
    const grey: RGB = [0.1, 0.1, 0.11];
    const ns = spec.spots ?? (h(c.seed * 14.1) < 0.16 ? 1 + Math.floor(h(c.seed * 3.7) * 2) : 0);
    for (let q = 0; q < ns; q++) k.part('spot', pen.mat(s0 + (W * (q + 0.5)) / ns + (h(c.seed + q) - 0.5) * 0.3, c.y0 + 0.26, 0.13), grey);
    if (h(c.seed * 15.3) < 0.24 && c.floors > 1) {
      // conduit: along under the upper string course from the party wall, then down to a junction box
      const cc = mix(wall, [0.5, 0.5, 0.48], 0.45), yy = c.y0 + c.storey - 0.2, se = inner0 + innerW * (0.25 + 0.5 * h(c.seed * 16.9));
      pen.rod(k.trim, [s0 + pw + 0.02, yy, 0.022], [se, yy, 0.022], 0.011, cc, 4);
      pen.rod(k.trim, [se, yy, 0.022], [se, yy - 0.55, 0.022], 0.011, cc, 4);
      pen.box(k.trim, se - 0.05, se + 0.05, yy - 0.67, yy - 0.55, 0, 0.045, cc, { l: true, r: true, t: true, b: true, front: true });
    }
    if (h(c.seed * 17.7) < 0.1) for (let q = 0; q < Math.floor(W); q++) k.part('spikes', pen.mat(s0 + (W - Math.floor(W)) / 2 + q, c.y0 + 0.26, 0.17), [0.75, 0.76, 0.78]);
  }
  // ---- Art Deco: stepped centre block over the parapet with a flagpole
  if (spec.top === 'deco') {
    const m = (s0 + s1) / 2, bw = Math.min(1.5, W * 0.3), yp = yc + 0.75;
    pen.box(k.plaster, m - bw, m + bw, yp - 0.4, yp + 0.3, -0.3, 0.03, wall, { l: true, r: true, t: true, b: false, front: true });
    pen.box(k.plaster, m - bw * 0.5, m + bw * 0.5, yp + 0.3, yp + 0.62, -0.3, 0.05, wall, { l: true, r: true, t: true, b: false, front: true });
    if (fine) {
      pen.box(k.trim, m - bw * 0.36, m + bw * 0.36, yp - 0.2, yp + 0.14, 0.03, 0.045, trim, { l: true, r: true, t: true, b: true, front: true });
      pen.rod(k.trim, [m, yp + 0.62, -0.12], [m, yp + 2.4, -0.12], 0.022, [0.75, 0.75, 0.73], 5);
    }
  }
  // ---- downpipe at the left party wall, painted with the wall, with stand-off brackets and a hopper
  if (spec.top === 'eave') {
    const ps = s0 + pw + 0.09, pr = 0.045, pc = mix(wall, trim, 0.5);
    pen.rod(k.plaster, [ps, c.y0 - 0.9, po + 0.07], [ps, yc + 0.02, po + 0.07], pr, pc, 6);
    if (fine) {
      for (let yy = c.y0 + 0.5; yy < yc - 0.3; yy += 1.5) pen.box(k.trim, ps - 0.06, ps + 0.06, yy, yy + 0.035, 0, po + 0.125, mul(pc, 0.8));
      pen.box(k.trim, ps - 0.09, ps + 0.09, yc - 0.02, yc + 0.14, 0.02, po + 0.2, mul(pc, 0.9)); // hopper head
    }
  }

  function lit(pen2: Pen, o: Opening, yT: number, kind: number, power: number, sd: number) {
    const q = pen2.w([(o.a + o.b) / 2, (o.y0 + yT) / 2, 0]);
    LIT_WINDOWS.push({ x: q[0], y: q[1], z: q[2], nx: pen2.nx, nz: pen2.nz, w: o.b - o.a, h: yT - o.y0, kind, power: power * (kind === 3 ? 0.4 : 1), late: (sd * 43) % 1 < 0.2 });
  }
}

/** Leaf hung on a jamb at s (hinge), swung `ang` radians out from closed. `right` = hinged on the right jamb. */
function hang(k: UnitSinks, c: UnitCtx, s: number, y: number, hgt: number, w: number, ang: number, right: boolean, col: THREE.Color, o = 0.0) {
  const { pen } = c;
  const d = right ? -1 : 1;
  // leaf width direction and face normal in (along, out)
  const ws = Math.cos(ang) * d, wo = Math.sin(ang);
  const fs = -Math.sin(ang) * d, fo = Math.cos(ang);
  const [x, , z] = pen.w([s, y, o]);
  const X = pen.n(ws, 0, wo), Z = pen.n(fs, 0, fo);
  const m = new THREE.Matrix4().set(X[0] * w, 0, Z[0], x, 0, hgt, 0, y, X[2] * w, 0, Z[2], z, 0, 0, 0, 1);
  k.leaf(m, col, x, z);
}

function archSpandrel(pen: Pen, b: Sink, o: Opening, ww: number, c: RGB) {
  const cx = (o.a + o.b) / 2, r = ww / 2, yT = o.y1 + r, N = 10;
  for (let q = 0; q < N; q++) {
    const ta = Math.PI - (q / N) * Math.PI, tb = Math.PI - ((q + 1) / N) * Math.PI;
    const sa = cx + Math.cos(ta) * r, ya = o.y1 + Math.sin(ta) * r, sb = cx + Math.cos(tb) * r, yb = o.y1 + Math.sin(tb) * r;
    pen.quad(b, [[sa, ya, 0], [sb, yb, 0], [sb, yT, 0], [sa, yT, 0]], [0, 0, 1], c);
  }
}

function pilaster(pen: Pen, k: UnitSinks, a: number, e: number, y0: number, y1: number, po: number, kind: FacadeSpec['pilaster'], c: RGB, cc: RGB, fine: boolean, _retL: boolean, _retR: boolean) {
  const w = e - a, kx = w / PIL_W;
  pen.box(k.plaster, a, e, y0, y1, 0, po, c, { l: true, r: true, t: false, b: false, front: true });
  if (!fine) return;
  if (kind === 'fluted') {
    for (let q = 1; q < 4; q++) pen.box(k.trim, a + (w * q) / 4 - 0.012, a + (w * q) / 4 + 0.012, y0 + 0.3, y1 - 0.3, po, po + 0.012, mul(c, 0.9), { l: true, r: true, t: true, b: true, front: true });
    for (let q = 0; q < 3; q++) pen.box(k.trim, a - 0.02, e + 0.02, y1 - 0.12 - q * 0.09, y1 - 0.07 - q * 0.09, 0, po + 0.02, cc, { l: true, r: true, t: true, b: true, front: true });
    return;
  }
  if (kind === 'plain') {
    k.part('cap:plain', pen.mat(a, y1 - 0.16, po, kx), cc);
    k.part('base:plain', pen.mat(a, y0, po, kx), c);
    return;
  }
  k.part('base:attic', pen.mat(a, y0, po, kx), c);
  if (kind === 'tuscan') k.part('cap:tuscan', pen.mat(a, y1 - 0.26, po, kx), cc);
  else k.part('cap:corinth', pen.mat(a, y1 - 0.42 * Math.min(1, kx * 1.2), po, kx, Math.min(1, kx * 1.2)), cc);
}

function glassQuad(b: Sink, pen: Pen, a: number, e: number, y0: number, y1: number, o: number, code: RGB) {
  const P = [pen.w([a, y0, o]), pen.w([e, y0, o]), pen.w([e, y1, o]), pen.w([a, y1, o])];
  const uv = [[0, 0], [e - a, 0], [e - a, y1 - y0], [0, y1 - y0]];
  const n = pen.n(0, 0, 1);
  // winding: counter-clockwise seen from outside
  const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], e2 = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
  const cr = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2];
  for (const q of cr >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
    b.pos.push(P[q][0], P[q][1], P[q][2]);
    b.nor.push(n[0], n[1], n[2]);
    b.uv.push(uv[q][0], uv[q][1]);
    b.col.push(code[0], code[1], code[2]);
  }
}
/** Wall rectangle carrying the builder's staining: `top` at y1 fading to nothing `fall` metres below it. */
function wallRect(b: Sink, pen: Pen, s0: number, s1: number, y0: number, y1: number, c: RGB, top: number, fall: number) {
  if (s1 - s0 < 1e-4 || y1 - y0 < 1e-4) return;
  const ym = Math.max(y0, y1 - fall);
  const put = (ya: number, yb: number) => {
    if (yb - ya < 1e-4) return;
    const n0 = b.uv.length / 2;
    pen.rect(b, s0, s1, ya, yb, 0, c);
    for (let i = n0; i < b.uv.length / 2; i++) { const y = b.pos[i * 3 + 1]; b.uv[i * 2] = top * Math.max(0, 1 - (y1 - y) / fall); b.uv[i * 2 + 1] = -7; }
  };
  put(y0, ym);
  put(ym, y1);
}
function backQuad(b: Sink, pen: Pen, a: number, e: number, y0: number, y1: number, o: number, c: RGB, kind: number, sd: number) {
  const n0 = b.pos.length / 3;
  pen.rect(b, a, e, y0, y1, o, c);
  for (let i = n0 * 2; i < b.uv.length; i += 2) { b.uv[i] = kind; b.uv[i + 1] = sd; }
}
function glassTri(b: Sink, pen: Pen, p: [number, number, number][], ua: number, vy: number, code: RGB) {
  const P = p.map((q) => pen.w(q));
  const n = pen.n(0, 0, 1);
  const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], e2 = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
  const cr = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2];
  for (const q of cr >= 0 ? [0, 1, 2] : [0, 2, 1]) {
    b.pos.push(P[q][0], P[q][1], P[q][2]);
    b.nor.push(n[0], n[1], n[2]);
    b.uv.push(p[q][0] - ua, p[q][1] - vy);
    b.col.push(code[0], code[1], code[2]);
  }
}
function tileQuad(b: Sink, A: number[], B: number[], hgt: number, pen: Pen, uRep: number) {
  const n = pen.n(0, 0, 1);
  const P = [[A[0], A[1], A[2]], [B[0], B[1], B[2]], [B[0], B[1] + hgt, B[2]], [A[0], A[1] + hgt, A[2]]];
  const uv = [[0, 0], [uRep, 0], [uRep, hgt / 0.15], [0, hgt / 0.15]];
  const e1 = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], e2 = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
  const cr = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2];
  for (const q of cr >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
    b.pos.push(P[q][0], P[q][1], P[q][2]);
    b.nor.push(n[0], n[1], n[2]);
    b.uv.push(uv[q][0], uv[q][1]);
    b.col.push(1, 1, 1);
  }
}
