// Citaro glazing and flat exterior artwork as geometry, built the way the double-decker's is
// (bus/e500Exterior.ts): the dark band of each side, the windscreen mask with the destination box, the
// glazing round both front corners and the rear upper panel are ONE tinted glass surface just inside the
// skin, with a black backing behind it everywhere except the clear openings. On top of the skin: the
// two-part stripe under the glazing, panel shut lines, the sealant joints between panes, door seals, the
// sliding cab window's frame, and the chamfer round the recessed centre panel of the nose.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAL, part } from '../carModels';
import { BOT, BUS_DIMS, LAYOUT, ROOF_R, endCurve, endPoint, endStations, sideStations, skinRows } from './busSpec';
import { inPoly, place, rect, slice, stroke, triangulate, type P2 } from './busPanels';
import { CT, CT_NOSE, CT_REAR, CT_SIDE, CT_SIDE_STRIPE, citaroBacking, citaroClear, citaroFoot, citaroFrontClear, citaroFrontMask, citaroJoints, citaroLamp, citaroPillar, citaroQuarterBacking, citaroRearClear, citaroSeams, citaroShield, citaroSillRuns, citaroStripeLines, citaroStripeW } from './citaroLivery';

type G = THREE.BufferGeometry;
const T: 'single' = 'single';
const { L, W, H } = BUS_DIMS.single;
const zf = L / 2;

/** How far inside the skin the glass sheet and its backing sit. */
export const CT_GLASS_IN = 0.009;
const BACK_IN = 0.021;
const BLACK = '#040506';
const STRIPE_GREY = '#b9bec2';
const STRIPE_WHITE = '#f3f5f5';

const _p = { x: 0, z: 0, nx: 0, nz: 0 };
const sideMap = (kerb: boolean, inset: number) => (zn: number, y: number, out: THREE.Vector3) => void out.set((kerb ? 1 : -1) * (W / 2 - inset), y, zf - zn);
const endMap = (front: boolean, inset: number) => (c: number, y: number, out: THREE.Vector3) => {
  endPoint(T, front, c, _p);
  out.set(_p.x - _p.nx * inset, y, _p.z - _p.nz * inset);
};

function* chunks(tris: number[]) {
  for (let i = 0; i < tris.length; i += 6) yield tris.slice(i, i + 6);
}
/** The skin's own columns where the side leans with the front (metres from the nose). */
function frontCuts() {
  const zB = zf - CT_SIDE[0];
  const out: number[] = [];
  for (const z of sideStations(T)) if (z > zB - 2.25) out.push(zf - z);
  return out;
}
/** Flat triangles of a side panel, cut on the skin's columns and rows where the side leans (`fine`), or on a coarser grid. */
function sideTris(tris: number[], fine = true, step = 2) {
  const lim = CT_SIDE[0] + 2.25;
  const front: number[] = [], rest: number[] = [];
  for (const t of chunks(slice(tris, 0, [lim]))) (Math.min(t[0], t[2], t[4]) < lim - 1e-6 ? front : rest).push(...t);
  const cols = frontCuts(), rows = skinRows(T);
  if (fine) return [...rest, ...slice(slice(front, 0, cols), 1, rows)];
  return [...rest, ...slice(slice(front, 0, cols.filter((_, i) => i % step === 0)), 1, rows.filter((y, i) => i % step === 0 && y > 0.9))];
}
const stationsOf = (front: boolean) => (front ? endStations(T, true) : endStations(T, false, 8, 10));
function endTris(tris: number[], front: boolean, fine = true, step = 2) {
  const cs = stationsOf(front);
  const e = endCurve(T, front);
  if (fine) return slice(slice(tris, 0, cs), 1, skinRows(T));
  // coarse (the backing, well inside the glass): every `step`-th column in the corners, every fourth across
  // the face, every third row
  const face = cs.filter((c) => Math.abs(c) <= e.sFace + 1e-6), corner = cs.filter((c) => Math.abs(c) > e.sFace + 1e-6);
  return slice(slice(tris, 0, [...corner.filter((_, i) => i % step === 0), ...face.filter((_, i) => i % 4 === 0)].sort((a, b) => a - b)), 1, skinRows(T).filter((y, i) => i % 3 === 0 && y > 0.9));
}
/** Keep the part of a polyline on the straight side. */
function clipLine(line: P2[]): P2[] {
  const [a, b] = CT_SIDE;
  const out: P2[] = [];
  for (let i = 0; i < line.length - 1; i++) {
    let p = line[i], q = line[i + 1];
    const lo = Math.min(p[0], q[0]), hi = Math.max(p[0], q[0]);
    if (hi < a || lo > b) continue;
    const cl = (pt: P2, other: P2): P2 => {
      const x = Math.max(a, Math.min(b, pt[0]));
      if (x === pt[0]) return pt;
      const t = (x - pt[0]) / (other[0] - pt[0]);
      return [x, pt[1] + (other[1] - pt[1]) * t];
    };
    [p, q] = [cl(p, q), cl(q, p)];
    if (!out.length || out[out.length - 1][0] !== p[0] || out[out.length - 1][1] !== p[1]) out.push(p);
    out.push(q);
  }
  return out;
}
/** A band between two height functions along an end, as flat triangles on the end's own columns. */
function band(front: boolean, c0: number, c1: number, yLo: (c: number) => number, yHi: (c: number) => number): number[] {
  const cs = [c0, ...stationsOf(front).filter((c) => c > c0 + 1e-4 && c < c1 - 1e-4), c1];
  const out: number[] = [];
  for (let i = 0; i < cs.length - 1; i++) {
    const a = cs[i], b = cs[i + 1];
    out.push(a, yLo(a), b, yLo(b), b, yHi(b), a, yLo(a), b, yHi(b), a, yHi(a));
  }
  return out;
}
/** Height of the dark surface's lower edge on one side at a station (metres from the nose). */
export function citaroSillAt(zn: number, kerb: boolean) {
  if (zn >= CT.rise1) return CT.rearSill;
  if (zn > CT.rise0) return CT.sill + ((CT.rearSill - CT.sill) * (zn - CT.rise0)) / (CT.rise1 - CT.rise0);
  if (kerb) return zn < LAYOUT.single.doors[0][0] + 0.4 ? CT.low : CT.sill;
  if (zn >= CT.dip0) return CT.sill;
  if (zn <= CT.dip1) return CT.low;
  return CT.low + ((CT.sill - CT.low) * (zn - CT.dip1)) / (CT.dip0 - CT.dip1);
}

// ------------------------------------------------------------------ the glass sheets
/** Glass tints (linear r, g, b, opacity). */
const TINT = {
  saloon: [0.014, 0.019, 0.023, 0.925],
  cab: [0.02, 0.027, 0.032, 0.84],
  screen: [0.045, 0.062, 0.072, 0.64],
  board: [0.02, 0.02, 0.02, 0.3],
} as const;

function grid(cols: number[], rows: number[], map: (u: number, v: number, out: THREE.Vector3) => void, tint: (u: number, v: number) => readonly number[], flip: boolean, skip?: (u: number, v: number) => boolean): G {
  const pos: number[] = [], col: number[] = [];
  const p = new THREE.Vector3();
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < cols.length - 1; i++) {
      const u0 = cols[i], u1 = cols[i + 1], v0 = rows[j], v1 = rows[j + 1];
      const um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
      if (skip?.(um, vm)) continue;
      const t = tint(um, vm);
      const q: P2[] = flip ? [[u0, v0], [u0, v1], [u1, v1], [u0, v0], [u1, v1], [u1, v0]] : [[u0, v0], [u1, v1], [u0, v1], [u0, v0], [u1, v0], [u1, v1]];
      for (const [u, v] of q) {
        map(u, v, p);
        pos.push(p.x, p.y, p.z);
        col.push(...t);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return g;
}

/** Every glass sheet of the Citaro (position + rgba), before the front's lean is applied. */
export function citaroGlassSheets(coarse = false): G[] {
  const thin = <N>(a: N[]) => (coarse ? a.filter((_, i) => i % 2 === 0 || i === a.length - 1) : a);
  const all = thin(skinRows(T));
  const within = (a: number, b: number, extra: number[] = []) => [a, ...[...all, ...extra].filter((y) => y > a + 0.012 && y < b - 0.012).sort((p, q) => p - q), b];
  const out: G[] = [];
  const cols = thin(sideStations(T).map((z) => zf - z).reverse());
  const doors = LAYOUT.single.doors;
  const top = H - ROOF_R.single;
  for (const kerb of [true, false]) {
    const rows = within(CT.low - 0.025, top, [CT.sill - 0.025, CT.rearSill - 0.025, CT.head]);
    out.push(grid(cols, rows, sideMap(kerb, CT_GLASS_IN), (zn, y) => (!kerb && zn < 1.95 && y < CT.head ? TINT.cab : TINT.saloon), !kerb, (zn, y) =>
      // nothing under the sill (paint there), and the doorways are open (the leaves carry their own glass)
      y < citaroSillAt(zn, kerb) - 0.06 || (kerb && y < LAYOUT.single.doorTop + 0.12 && doors.some(([d0, d1]) => zn > d0 - 0.1 && zn < d1 + 0.1))));
  }
  // front: one sheet from pillar to pillar and on round both corners, from under the windscreen to the roof edge
  {
    const hs = endCurve(T, true).sHalf, [cp] = citaroPillar();
    const cs = coarse ? endStations(T, true, 6, 12) : endStations(T, true);
    const rows = within(0.97, top, [CT.head, LAYOUT.single.led[0] - 0.02]);
    out.push(grid(cs, rows, endMap(true, CT_GLASS_IN), (c, y) => (Math.abs(c) > cp ? (c < 0 ? TINT.cab : TINT.saloon) : y < CT.head ? TINT.screen : TINT.board), false, (c) => Math.abs(c) > hs));
  }
  // rear: the upper panel, corner to corner
  {
    const cs = coarse ? endStations(T, false, 4, 4) : endStations(T, false, 8, 10);
    // (the route number shows through a clearer patch over the window)
    out.push(grid(coarse ? cs : [...cs, -0.4, 0.4].sort((a, b) => a - b), within(CT.rearSill - 0.025, top, [CT.head]), endMap(false, CT_GLASS_IN), (c, y) => (Math.abs(c) < 0.4 && y > CT.head ? TINT.board : TINT.saloon), false));
  }
  return out;
}

// ------------------------------------------------------------------ the recessed centre panel of the nose
/** Points along a closed outline no further apart than `step`. */
function densify(poly: P2[], step: number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}
/** A closed outline drawn in by `d` (mitred). */
function insetPoly(poly: P2[], d: number): P2[] {
  const n = poly.length;
  let area = 0;
  for (let i = 0; i < n; i++) area += poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1];
  const s = area > 0 ? 1 : -1;
  return poly.map((a, i) => {
    const p = poly[(i + n - 1) % n], q = poly[(i + 1) % n];
    let d0x = a[0] - p[0], d0y = a[1] - p[1], d1x = q[0] - a[0], d1y = q[1] - a[1];
    const l0 = Math.hypot(d0x, d0y) || 1, l1 = Math.hypot(d1x, d1y) || 1;
    d0x /= l0; d0y /= l0; d1x /= l1; d1y /= l1;
    let nx = -(d0y + d1y) * s, ny = (d0x + d1x) * s;
    const ln = Math.hypot(nx, ny) || 1;
    nx /= ln; ny /= ln;
    const k = 1 / Math.max(0.5, Math.abs(nx * -d0y * s + ny * d0x * s));
    return [a[0] + nx * d * k, a[1] + ny * d * k] as P2;
  });
}
const CHAMFER = 0.024;
/**
 * The Citaro's front skin (position and uv into the end artwork, indexed): the regular skin with the nose's
 * centre panel pressed in - the panel set back `CT_NOSE.depth`, a chamfer all round it. Cut on the skin's
 * own columns and rows so it bows and leans with the rest.
 */
export function citaroFrontSkin(): G {
  const e = endCurve(T, true), S = e.sHalf * 2, top = H - ROOF_R.single;
  const outer = densify(citaroShield(), 0.13), inner = insetPoly(outer, CHAMFER);
  const cols = endStations(T, true), rows = skinRows(T);
  rows[rows.length - 1] = top;
  const pos: number[] = [], uv: number[] = [];
  const p = new THREE.Vector3();
  const mo = endMap(true, 0), mi = endMap(true, CT_NOSE.depth);
  const put = (c: number, y: number, deep: boolean) => {
    (deep ? mi : mo)(c, y, p);
    pos.push(p.x, p.y, p.z);
    uv.push(((c + e.sHalf) / S) * 0.5, (y - BOT) / (H - BOT));
  };
  const add = (tris: number[], deep: boolean) => {
    for (let i = 0; i < tris.length; i += 2) put(tris[i], tris[i + 1], deep);
  };
  const quad = (a: P2, b: P2, c: P2, d: P2, deep: boolean) => {
    if (Math.abs(a[1] - d[1]) < 1e-6 && Math.abs(b[1] - c[1]) < 1e-6) return;
    add(slice([a[0], a[1], b[0], b[1], c[0], c[1], a[0], a[1], c[0], c[1], d[0], d[1]], 1, rows), deep);
  };
  /** Lower and upper edge of an outline at c (null outside it). */
  const span = (poly: P2[], c: number): [number, number] | null => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < poly.length; i++) {
      const [c0, y0] = poly[i], [c1, y1] = poly[(i + 1) % poly.length];
      if ((c0 - c) * (c1 - c) > 0 || c0 === c1) continue;
      const y = y0 + ((y1 - y0) * (c - c0)) / (c1 - c0);
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    return lo <= hi ? [lo, hi] : null;
  };
  // the plain grid everywhere except the cells round the panel
  const xs = outer.map((q) => q[0]), ys = outer.map((q) => q[1]);
  const i0 = cols.findIndex((c) => c > Math.min(...xs) - 0.01) - 1, i1 = cols.findIndex((c) => c > Math.max(...xs) + 0.01);
  const j0 = rows.findIndex((y) => y > Math.min(...ys) - 0.01) - 1, j1 = rows.findIndex((y) => y > Math.max(...ys) + 0.01);
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < cols.length - 1; i++) {
      if (i >= i0 && i < i1 && j >= j0 && j < j1) continue;
      add([cols[i], rows[j], cols[i + 1], rows[j], cols[i + 1], rows[j + 1], cols[i], rows[j], cols[i + 1], rows[j + 1], cols[i], rows[j + 1]], false);
    }
  }
  // round the panel: strips between the skin's columns and the outline's own corners, under and over it
  const yB = rows[j0], yT = rows[j1];
  const strips = (poly: P2[], from: number, to: number) => [...new Set([from, to, ...cols.filter((c) => c > from && c < to), ...poly.map((q) => q[0]).filter((c) => c > from && c < to)])].sort((a, b) => a - b);
  {
    const cs = strips(outer, cols[i0], cols[i1]);
    for (let k = 0; k < cs.length - 1; k++) {
      const a = cs[k], b = cs[k + 1];
      const sa = span(outer, a), sb = span(outer, b);
      if (!sa && !sb) {
        quad([a, yB], [b, yB], [b, yT], [a, yT], false);
        continue;
      }
      // (beside the outline's tips one side has no span: the strip closes on the tip's height)
      const mid = (v: [number, number]) => [(v[0] + v[1]) / 2, (v[0] + v[1]) / 2] as [number, number];
      const la = sa ?? mid(sb!), lb = sb ?? mid(sa!);
      quad([a, yB], [b, yB], [b, lb[0]], [a, la[0]], false);
      quad([a, la[1]], [b, lb[1]], [b, yT], [a, yT], false);
    }
  }
  {
    const ix = inner.map((q) => q[0]);
    const cs = strips(inner, Math.min(...ix), Math.max(...ix));
    for (let k = 0; k < cs.length - 1; k++) {
      const a = cs[k], b = cs[k + 1];
      const sa = span(inner, a), sb = span(inner, b);
      if (!sa || !sb) continue;
      quad([a, sa[0]], [b, sb[0]], [b, sb[1]], [a, sa[1]], true);
    }
  }
  const build = () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos.splice(0), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv.splice(0), 2));
    return mergeVertices(g, 1e-5);
  };
  const flat = build();
  // the chamfer between the two, its own vertices (so the flat surfaces either side keep even normals)
  let area = 0;
  for (let i = 0; i < outer.length; i++) area += outer[i][0] * outer[(i + 1) % outer.length][1] - outer[(i + 1) % outer.length][0] * outer[i][1];
  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length;
    const q: [P2, boolean][] = area > 0 ? [[outer[i], false], [outer[j], false], [inner[j], true], [outer[i], false], [inner[j], true], [inner[i], true]] : [[outer[i], false], [inner[j], true], [outer[j], false], [outer[i], false], [inner[i], true], [inner[j], true]];
    for (const [pt, deep] of q) put(pt[0], pt[1], deep);
  }
  return mergeGeometries([flat, build()])!;
}

// ------------------------------------------------------------------ backing, stripes, joints, shut lines
export function citaroPanels(lod: 0 | 1, led: { c0: number; c1: number; y0: number; y1: number }, rearNo: { c0: number; c1: number; y0: number; y1: number }): G[] {
  const D: G[] = [];
  const near = lod === 0;
  const doors = LAYOUT.single.doors;
  const back = BACK_IN + (near ? 0 : 0.012);
  const hs = endCurve(T, true).sHalf, hr = endCurve(T, false).sHalf;
  const top = H - ROOF_R.single;
  for (const kerb of [true, false]) {
    const SM = (inset: number) => sideMap(kerb, inset);
    const clear = citaroClear(kerb, near ? 3 : 1);
    for (const o of citaroBacking(kerb, near ? 3 : 1)) {
      const holes = clear.filter((h) => inPoly(h.reduce((s, p) => s + p[0], 0) / h.length, h.reduce((s, p) => s + p[1], 0) / h.length, o));
      D.push(part(place(sideTris(triangulate(o, holes), false, near ? 2 : 4), SM(back), !kerb), BLACK, PAL.gloss));
    }
    // the stripe under the glazing: a white line and a grey band, standing a hair proud of the paint
    for (const run of citaroSillRuns(kerb)) {
      const { white, grey } = citaroStripeLines(run);
      const w = clipLine(white), g = clipLine(grey);
      if (near && w.length > 1) D.push(part(place(sideTris(stroke(w, CT_SIDE_STRIPE[0], 0.6)), SM(-0.0022), !kerb), STRIPE_WHITE, PAL.gloss));
      if (near && g.length > 1) D.push(part(place(sideTris(stroke(g, CT_SIDE_STRIPE[1], 0.6)), SM(-0.0022), !kerb), STRIPE_GREY, PAL.alloy));
    }
    if (!near) continue;
    // a slim black bead where the paint meets the glass
    for (const run of citaroSillRuns(kerb, 0.05)) {
      const pts = clipLine(run);
      if (pts.length > 1) D.push(part(place(sideTris(stroke(pts, 0.008, 0.6)), SM(-0.001), !kerb), '#08090a', PAL.rubber));
    }
    D.push(part(place(sideTris(stroke([[CT_SIDE[0], CT.top], [CT_SIDE[1], CT.top]], 0.008, 0.6)), SM(-0.001), !kerb), '#08090a', PAL.rubber));
    // sealant joints between the bonded panes, on the glass; the line where the clear glass meets the black strip above
    const onGlass = (pts: P2[], w = 0.009) => D.push(part(place(sideTris(stroke(pts, w, 0.5)), SM(CT_GLASS_IN - 0.0012), !kerb), '#0b0c0d', PAL.rubber));
    for (const zn of citaroJoints(kerb)) onGlass([[zn, citaroSillAt(zn, kerb) + 0.004], [zn, CT.top - 0.004]]);
    {
      const a = kerb ? doors[0][1] + 0.06 : CT_SIDE[0], b = CT_SIDE[1];
      const cuts: [number, number][] = kerb ? [[doors[1][0] - 0.06, doors[1][1] + 0.06]] : [];
      let at = a;
      for (const [c0, c1] of cuts) {
        onGlass([[at, CT.head + 0.006], [c0, CT.head + 0.006]], 0.007);
        at = c1;
      }
      onGlass([[at, CT.head + 0.006], [b, CT.head + 0.006]], 0.007);
      if (kerb) onGlass([[CT_SIDE[0], CT.head + 0.006], [doors[0][0] - 0.06, CT.head + 0.006]], 0.007);
    }
    if (!kerb) {
      // the driver's window: a sliding pane in a slim black frame under a fixed light
      const y0 = CT.sill + CT.rail, fr = (pts: P2[], w = 0.02) => D.push(part(place(sideTris(stroke(pts, w, 0.3)), SM(CT_GLASS_IN - 0.004), true), '#0d0e10', PAL.satin));
      fr([[1.24, y0], [1.88, y0], [1.88, CT.head], [1.24, CT.head], [1.24, y0]]);
      fr([[1.24, 2.1], [1.88, 2.1]], 0.026);
      fr([[1.57, y0], [1.57, 2.1]], 0.03);
      // the latch on the sliding pane
      D.push(part(new THREE.BoxGeometry(0.012, 0.07, 0.022).translate(-(W / 2 - CT_GLASS_IN + 0.012), 1.72, zf - 1.6), '#0b0b0c', PAL.gloss));
    }
    // shut lines of the skirt panels
    const seams = citaroSeams(kerb);
    const arches = BUS_DIMS.single.axles.map((a) => zf - a);
    const seam = (pts: P2[], w = 0.005) => D.push(part(place(sideTris(stroke(pts, w, 0.6)), SM(-0.0012), !kerb), '#0a0d06', PAL.rubber));
    for (const [zn, y0, y1] of seams.v) {
      if (kerb && doors.some(([d0, d1]) => zn > d0 - 0.12 && zn < d1 + 0.12)) continue;
      if (arches.some((a) => Math.abs(zn - a) < 0.66)) continue;
      seam([[zn, y0], [zn, y1]]);
    }
    for (const [z0, z1, y] of seams.h) {
      // broken by the doorway and the arch
      let a = z0;
      const stops: [number, number][] = [...arches.map((c) => [c - 0.63, c + 0.63] as [number, number]), ...(kerb ? doors.map(([d0, d1]) => [d0 - 0.06, d1 + 0.06] as [number, number]) : [])].sort((p, q) => p[0] - q[0]);
      for (const [s0, s1] of stops) {
        if (s0 > a + 0.05 && s0 < z1) seam([[a, y], [Math.min(s0, z1), y]], 0.004);
        if (s1 > a) a = s1;
      }
      if (z1 > a + 0.05) seam([[a, y], [z1, y]], 0.004);
    }
    if (kerb) {
      // door seals: a rubber section round each doorway, standing proud of the surround, and the surround's own edge
      for (const [d0, d1] of doors) {
        const dt = LAYOUT.single.doorTop + 0.012;
        D.push(part(place(sideTris(stroke([[d0 - 0.012, 0.34], [d0 - 0.012, dt], [d1 + 0.012, dt], [d1 + 0.012, 0.34]], 0.026, 0.4)), SM(-0.005), false), '#070708', PAL.rubber));
        const lo = (zn: number) => citaroSillAt(zn, true);
        D.push(part(place(sideTris(stroke([[d0 - 0.05, 0.33], [d0 - 0.05, lo(d0 - 0.06)]], 0.005, 0.4)), SM(-0.0012), false), '#0a0d06', PAL.rubber));
        D.push(part(place(sideTris(stroke([[d1 + 0.05, 0.33], [d1 + 0.05, lo(d1 + 0.06)]], 0.005, 0.4)), SM(-0.0012), false), '#0a0d06', PAL.rubber));
      }
    }
  }
  // ---- front: backing behind the mask (windscreen and destination display open) and round both corners
  const EF = (inset: number) => endMap(true, inset);
  D.push(part(place(endTris(triangulate(citaroFrontMask(near ? 5 : 2), citaroFrontClear(led, near ? 4 : 1)), true, false, near ? 2 : 4), EF(back)), BLACK, PAL.gloss));
  for (const s of [-1, 1]) D.push(part(place(endTris(triangulate(citaroQuarterBacking(s, near ? 3 : 1)), true, false, 2), EF(back)), BLACK, PAL.gloss));
  // the stripe across the face and round the corners (to the front door on the kerb side)
  {
    const wOf = (c: number) => citaroStripeW(c);
    D.push(part(place(band(true, -hs, hs, (c) => citaroFoot(c) - wOf(c)[0], citaroFoot), EF(-0.0022)), STRIPE_WHITE, PAL.gloss));
    D.push(part(place(band(true, -hs, hs, (c) => citaroFoot(c) - wOf(c)[0] - wOf(c)[1], (c) => citaroFoot(c) - wOf(c)[0]), EF(-0.0022)), STRIPE_GREY, PAL.alloy));
  }
  // ---- rear: backing round the window and the number display; the stripe carried round under it
  const ER = (inset: number) => endMap(false, inset);
  D.push(part(place(endTris(triangulate(rect(-hr, CT.rearSill, hr, CT.top), citaroRearClear(rearNo, near ? 4 : 1)), false, false, near ? 2 : 4), ER(back)), BLACK, PAL.gloss));
  D.push(part(place(band(false, -hr, hr, () => CT.rearSill - CT_SIDE_STRIPE[0], () => CT.rearSill), ER(-0.0022)), STRIPE_WHITE, PAL.gloss));
  D.push(part(place(band(false, -hr, hr, () => CT.rearSill - CT_SIDE_STRIPE[0] - CT_SIDE_STRIPE[1], () => CT.rearSill - CT_SIDE_STRIPE[0]), ER(-0.0022)), STRIPE_GREY, PAL.alloy));
  if (!near) return D;
  const [cp, po] = citaroPillar();
  const lineF = (pts: P2[], w: number, inset: number, col = '#08090a', pal: number = PAL.rubber) => D.push(part(place(endTris(stroke(pts, w, 0.25), true), EF(inset)), col, pal));
  // beads round the mask and the corner glazing (the pillars' edges), the joint under the destination box
  {
    const m = citaroFrontMask(5);
    lineF([...m, m[0]], 0.008, -0.001);
    for (const s of [-1, 1]) lineF([[s * hs, CT.top], [s * (po + 0.13), CT.top], [s * (po + 0.04), CT.top - 0.04], [s * po, CT.top - 0.13], [s * po, CT.low + 0.07], [s * (po + 0.02), CT.low + 0.02], [s * (po + 0.07), CT.low], [s * hs, CT.low]], 0.008, -0.001);
    lineF([[-cp + 0.03, CT.head - 0.012], [cp - 0.03, CT.head - 0.012]], 0.012, CT_GLASS_IN - 0.0012, '#0b0c0d');
    for (const s of [-1, 1]) lineF([[s * (po + 0.05), CT.head + 0.006], [s * hs, CT.head + 0.006]], 0.007, CT_GLASS_IN - 0.0012, '#0b0c0d');
  }
  // the nose: the bumper line and the corner sections' shut lines (the recessed centre panel is in the skin itself)
  {
    const N = CT_NOSE, tip = citaroLamp()[0];
    for (const s of [-1, 1]) {
      lineF([[s * (N.hwBottom - 0.06), N.bumper], [s * (tip[0] + 0.01), tip[1] - 0.012]], 0.005, -0.0012, '#0a0d06');
      lineF([[s * (tip[0] - 0.005), tip[1] - 0.02], [s * (tip[0] - 0.035), 0.335]], 0.005, -0.0012, '#0a0d06');
    }
  }
  // ---- rear: bead under and over the glazed panel, the engine door's shut lines, the bumper joints
  const lineR = (pts: P2[], w: number, inset = -0.0012, col = '#0a0d06') => D.push(part(place(endTris(stroke(pts, w, 0.25), false), ER(inset)), col, PAL.rubber));
  lineR([[-hr, CT.top], [hr, CT.top]], 0.008, -0.001, '#08090a');
  lineR([[-hr, CT.head + 0.006], [hr, CT.head + 0.006]], 0.007, CT_GLASS_IN - 0.0012, '#0b0c0d');
  {
    const d = CT_REAR.door;
    lineR([[-d.half, d.y0], [-d.half, d.y1], [d.half, d.y1], [d.half, d.y0], [-d.half, d.y0]], 0.006);
    for (const s of [-1, 1]) lineR([[s * (d.half + 0.12), 0.335], [s * (d.half + 0.12), d.y0 - 0.02], [s * hr, d.y0 - 0.02]], 0.005);
  }
  return D;
}
