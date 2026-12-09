// Enviro500 glazing and flat exterior artwork as geometry. The dark "Z" of the offside, both window bands,
// the front mask above the foot of the windscreen and the rear upper band are ONE glass surface: a tinted
// sheet just inside the skin, with a black backing behind it everywhere except the clear openings, as the
// bonded glazing is built. On top of the skin: the light pinstripes, the panel shut lines, the sealant
// joints between panes, the cab window's frame.
import * as THREE from 'three';
import { PAL, part } from '../carModels';
import { BUS_DIMS, LAYOUT, ROOF_R, endCurve, endPoint, endStations, sideStations, skinRows } from './busSpec';
import { place, rect, roundPoly, slice, stroke, triangulate, type P2 } from './busPanels';
import { E5, E5_LOWER_OFF_JOINTS, E5_SIDE, E5_UPPER_JOINTS, e500Clear, e500Dark, e500Seams, e500Stripes, frontEdge, rearEdge } from './e500Livery';

type G = THREE.BufferGeometry;
const T: 'double' = 'double';
const { L, W, H } = BUS_DIMS.double;
const zf = L / 2;

/** How far inside the skin the glass sheet and its backing sit. */
export const E5_GLASS_IN = 0.009;
const BACK_IN = 0.02;
const END_GLASS_IN = 0.013;
const END_BACK_IN = 0.026;

const _p = { x: 0, z: 0, nx: 0, nz: 0 };
const sideMap = (kerb: boolean, inset: number) => (zn: number, y: number, out: THREE.Vector3) => void out.set((kerb ? 1 : -1) * (W / 2 - inset), y, zf - zn);
const endMap = (front: boolean, inset: number) => (c: number, y: number, out: THREE.Vector3) => {
  endPoint(T, front, c, _p);
  out.set(_p.x - _p.nx * inset, y, _p.z - _p.nz * inset);
};

/** The skin's own columns in the part of the side that leans with the front (metres from the nose). */
function frontCuts() {
  const zB = zf - E5_SIDE[0];
  const out: number[] = [];
  for (const z of sideStations(T)) if (z > zB - 2.25) out.push(zf - z);
  return out;
}
const rowsCut = () => skinRows(T);

/**
 * Flat triangles of a side panel, cut where the side leans. `fine`: on the skin's own columns and rows (for
 * anything lying on the paint); otherwise a coarser grid, enough for the backing well inside the glass.
 */
function sideTris(tris: number[], fine = true, step = 2) {
  // only triangles reaching the front 2.2 m need cutting
  const lim = E5_SIDE[0] + 2.25;
  const front: number[] = [], rest: number[] = [];
  for (const t of chunks(slice(tris, 0, [lim]))) (Math.min(t[0], t[2], t[4]) < lim - 1e-6 ? front : rest).push(...t);
  const cols = frontCuts(), rows = rowsCut();
  if (fine) return [...rest, ...slice(slice(front, 0, cols), 1, rows)];
  return [...rest, ...slice(slice(front, 0, cols.filter((_, i) => i % step === 0)), 1, rows.filter((y, i) => i % step === 0 && y > 1.2))];
}
function* chunks(tris: number[]) {
  for (let i = 0; i < tris.length; i += 6) yield tris.slice(i, i + 6);
}
function endTris(tris: number[], front: boolean, fine = true, step = 2) {
  const cs = front ? endStations(T, true) : endStations(T, false, 8, 10);
  const e = endCurve(T, front);
  if (fine) return slice(slice(tris, 0, cs), 1, rowsCut());
  // coarse: every other column in the corners, every fourth across the face; every other row
  const face = cs.filter((c) => Math.abs(c) <= e.sFace + 1e-6), corner = cs.filter((c) => Math.abs(c) > e.sFace + 1e-6);
  return slice(slice(tris, 0, [...corner.filter((_, i) => i % step === 0), ...face.filter((_, i) => i % 4 === 0)].sort((a, b) => a - b)), 1, rowsCut().filter((y, i) => i % step === 0 && y > 1.2));
}

/** Clip an outline to the straight side (the corners belong to the ends). */
function clipSide(poly: P2[]): P2[] {
  const [a, b] = E5_SIDE;
  let cur = poly;
  for (const [lim, keepAbove] of [[a, true], [b, false]] as [number, boolean][]) {
    const next: P2[] = [];
    for (let i = 0; i < cur.length; i++) {
      const p = cur[i], q = cur[(i + 1) % cur.length];
      const ip = keepAbove ? p[0] >= lim : p[0] <= lim, iq = keepAbove ? q[0] >= lim : q[0] <= lim;
      if (ip) next.push(p);
      if (ip !== iq) {
        const t = (lim - p[0]) / (q[0] - p[0]);
        next.push([lim, p[1] + (q[1] - p[1]) * t]);
      }
    }
    cur = next;
  }
  return cur;
}
const inside = (h: P2[], o: P2[]) => {
  // is the opening's centre inside the outline (even-odd)
  const cx = h.reduce((s, p) => s + p[0], 0) / h.length, cy = h.reduce((s, p) => s + p[1], 0) / h.length;
  let in_ = false;
  for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
    const [xi, yi] = o[i], [xj, yj] = o[j];
    if (yi > cy !== yj > cy && cx < ((xj - xi) * (cy - yi)) / (yj - yi) + xi) in_ = !in_;
  }
  return in_;
};

// ------------------------------------------------------------------ front and rear outlines (c, y)
const sillAt = (c: number, sill0: number) => sill0 + 0.15 * Math.min(1, Math.abs(c) / 1.3) ** 2;

/** The glazed part of the front mask: from the foot of the lower windscreen up between the green pillars. */
export function e500FrontGlazed(): P2[] {
  const hs = endCurve(T, true).sHalf, sill0 = LAYOUT.double.screens[0][0];
  const A = hs - 0.11, pil = hs - 0.4, top = 4.06;
  const right: P2[] = [];
  right.push([A, sillAt(A, sill0) - 0.035], [A, 2.275]);
  // the shoulder where the mask narrows from the full width to between the pillars (the artwork's curve, drawn in a little)
  const b: P2[] = [[hs + 0.1, 2.29], [hs - 0.1, 2.32], [pil, 2.42], [pil, 2.75]];
  for (let i = 1; i <= 10; i++) {
    const t = i / 10, u = 1 - t;
    const c = u * u * u * b[0][0] + 3 * u * u * t * b[1][0] + 3 * u * t * t * b[2][0] + t * t * t * b[3][0];
    const y = u * u * u * b[0][1] + 3 * u * u * t * b[1][1] + 3 * u * t * t * b[2][1] + t * t * t * b[3][1];
    if (c < A - 0.02) right.push([c - 0.012, y - 0.006]);
  }
  right.push([pil - 0.042, top - 0.16]);
  for (let i = 1; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2);
    right.push([pil - 0.042 - 0.16 * (1 - Math.cos(a)), top - 0.16 + 0.16 * Math.sin(a)]);
  }
  const out: P2[] = [];
  for (let c = -A + 0.04; c < A - 0.02; c += 0.04) out.push([c, sillAt(c, sill0) - 0.035]);
  out.push(...right);
  for (let i = right.length - 1; i >= 0; i--) out.push([-right[i][0], right[i][1]]);
  return out;
}

/** Clear openings of the front: lower windscreen, destination display, upper windscreen. */
export function e500FrontClear(led: { c0: number; c1: number; y0: number; y1: number }): P2[][] {
  const hs = endCurve(T, true).sHalf, sill0 = LAYOUT.double.screens[0][0];
  const a = hs - 0.19, top = LAYOUT.double.screens[0][1] - 0.2;
  const low: P2[] = [], rr: number[] = [];
  for (let c = -a; c < a - 0.02; c += 0.04) {
    low.push([c, sillAt(c, sill0) + 0.012]);
    rr.push(c === -a ? 0.1 : 0);
  }
  low.push([a, sillAt(a, sill0) + 0.012], [a, top], [-a, top]);
  rr.push(0.1, 0.1, 0.1);
  const [y0, y1] = LAYOUT.double.screens[1], au = hs - 0.53;
  return [roundPoly(low, rr, 4), roundPoly(rect(led.c0, led.y0, led.c1, led.y1), 0.02, 2), roundPoly(rect(-au, y0, au, y1 - 0.12), 0.14, 5)];
}

/** The rear upper-deck window (half width along the skin, sill and head). */
export const E5_REAR_GLASS = { half: 0.98, y0: 3.3, y1: 4.0 };

// ------------------------------------------------------------------ the glass sheets
/** Glass tints (linear r, g, b, opacity). */
const TINT = {
  saloon: [0.016, 0.022, 0.027, 0.9],
  cab: [0.022, 0.03, 0.036, 0.84],
  screen: [0.05, 0.07, 0.08, 0.58],
  board: [0.02, 0.02, 0.02, 0.3],
  upperScreen: [0.03, 0.042, 0.05, 0.8],
} as const;

function grid(cols: number[], rows: number[], map: (u: number, v: number, out: THREE.Vector3) => void, tint: (u: number, v: number) => readonly number[], flip: boolean, skip?: (u: number, v: number) => boolean): G {
  const pos: number[] = [], col: number[] = [];
  const p = new THREE.Vector3();
  const put = (u: number, v: number) => {
    map(u, v, p);
    pos.push(p.x, p.y, p.z);
    col.push(...tint(u, v));
  };
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < cols.length - 1; i++) {
      const u0 = cols[i], u1 = cols[i + 1], v0 = rows[j], v1 = rows[j + 1];
      if (skip?.((u0 + u1) / 2, (v0 + v1) / 2)) continue;
      const q: P2[] = flip ? [[u0, v0], [u0, v1], [u1, v1], [u0, v0], [u1, v1], [u1, v0]] : [[u0, v0], [u1, v1], [u0, v1], [u0, v0], [u1, v0], [u1, v1]];
      for (const [u, v] of q) put(u, v);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return g;
}

/** Every glass sheet of the Enviro500 (position + rgba), before the front's lean is applied. */
export function e500GlassSheets(coarse = false): G[] {
  const thin = <N>(a: N[]) => (coarse ? a.filter((_, i) => i % 2 === 0 || i === a.length - 1) : a);
  const all = thin(skinRows(T));
  const within = (a: number, b: number, extra: number[] = []) => [a, ...[...all, ...extra].filter((y) => y > a + 0.01 && y < b - 0.01).sort((p, q) => p - q), b];
  const out: G[] = [];
  const cols = thin(sideStations(T).map((z) => zf - z).reverse());
  const doors = LAYOUT.double.doors;
  for (const kerb of [true, false]) {
    const rows = within(E5.l0 - 0.02, E5.u1 + 0.02, [E5.l1 + 0.04]);
    out.push(grid(cols, rows, sideMap(kerb, E5_GLASS_IN), (zn, y) => (!kerb && zn < 2.0 && y < E5.l1 + 0.05 ? TINT.cab : TINT.saloon), !kerb,
      // the doorways are open (the leaves carry their own glass)
      (zn, y) => kerb && y < LAYOUT.double.doorTop + 0.14 && doors.some(([d0, d1]) => zn > d0 - 0.1 && zn < d1 + 0.1)));
  }
  // front: one sheet from under the windscreen to the roof edge; the destination display's glass is clearer
  {
    const hs = endCurve(T, true).sHalf, A = hs - 0.09;
    const cs = (coarse ? endStations(T, true, 6, 12) : endStations(T, true)).filter((c) => Math.abs(c) < A);
    const rows = within(1.22, H - ROOF_R.double, [2.5, 2.68, 3.13, 3.26]);
    out.push(grid([-A, ...cs, A], rows, endMap(true, END_GLASS_IN), (_c, y) => (y < 2.55 ? TINT.screen : y < 3.2 ? TINT.board : TINT.upperScreen), false));
  }
  // rear: the upper band, corner to corner
  {
    const cs = coarse ? endStations(T, false, 4, 4) : endStations(T, false, 8, 10);
    out.push(grid(cs, within(E5.u0 - 0.02, E5.u1 + 0.02), endMap(false, END_GLASS_IN), () => TINT.saloon, false));
  }
  return out;
}

// ------------------------------------------------------------------ backing, stripes, joints
export function e500Panels(lod: 0 | 1, led: { c0: number; c1: number; y0: number; y1: number }): G[] {
  const D: G[] = [];
  const near = lod === 0;
  const BLACK = '#040506';
  for (const kerb of [true, false]) {
    const clear = e500Clear(kerb, near ? 3 : 1);
    const doors = LAYOUT.double.doors;
    // the backing behind the glass: each dark region less its clear openings
    for (const region of e500Dark(kerb)) {
      let pieces: P2[][] = [clipSide(region)];
      // on the kerb side the lower band stops either side of each doorway's black surround
      if (kerb && region[0][1] < 2) {
        const zs = [E5_SIDE[0], ...doors.flatMap(([d0, d1]) => [d0 - 0.05, d1 + 0.05]), 10.98];
        pieces = [];
        for (let i = 0; i < zs.length; i += 2) if (zs[i + 1] - zs[i] > 0.02) pieces.push(rect(zs[i], E5.l0, zs[i + 1], E5.l1));
      }
      for (const o of pieces) {
        const holes = clear.filter((h) => inside(h, o));
        D.push(part(place(sideTris(triangulate(o, holes), false, near ? 2 : 4), sideMap(kerb, BACK_IN + (near ? 0 : 0.012)), !kerb), BLACK, PAL.gloss));
      }
    }
    if (!near) continue;
    // a slim black bead where the paint meets the glass (the bonded glazing's edge seal)
    for (const region of e500Dark(kerb)) {
      const o = clipSide(region);
      for (let i = 0; i < o.length; i++) {
        const p = o[i], q = o[(i + 1) % o.length];
        const onEdge = (v: number) => Math.abs(v - E5_SIDE[0]) < 1e-6 || Math.abs(v - E5_SIDE[1]) < 1e-6;
        if (onEdge(p[0]) && onEdge(q[0])) continue;
        if (kerb && p[1] < 2.3 && q[1] < 2.3 && doors.some(([d0, d1]) => Math.min(p[0], q[0]) < d1 && Math.max(p[0], q[0]) > d0 && Math.abs(p[1] - q[1]) < 0.01)) continue;
        D.push(part(place(sideTris(stroke([p, q], 0.009)), sideMap(kerb, -0.001), !kerb), '#08090a', PAL.rubber));
      }
    }
    // pinstripes standing a hair proud of the paint
    for (const line of e500Stripes(kerb)) {
      const pts = clipLine(line);
      if (pts.length > 1) D.push(part(place(sideTris(stroke(pts, 0.032)), sideMap(kerb, -0.0022), !kerb), '#d6dadd', PAL.satin));
    }
    // sealant joints between the bonded panes, on the glass
    const joint = (zn: number, y0: number, y1: number) => D.push(part(place(sideTris(stroke([[zn, y0], [zn, y1]], 0.009, 0.5)), sideMap(kerb, E5_GLASS_IN - 0.0012), !kerb), '#0b0c0d', PAL.rubber));
    for (const zn of E5_UPPER_JOINTS.slice(1, -1)) joint(zn, E5.u0 + 0.004, E5.u1 - 0.004);
    if (!kerb) {
      for (const zn of E5_LOWER_OFF_JOINTS) joint(zn, E5.l0 + 0.004, E5.l1 - 0.004);
      // where the lower saloon glass meets the diagonal panels above it
      D.push(part(place(stroke([[frontEdge(E5.l1) + 0.03, E5.l1], [rearEdge(E5.l1) - 0.03, E5.l1]], 0.008, 1.2), sideMap(false, E5_GLASS_IN - 0.0012), true), '#0b0c0d', PAL.rubber));
      // the driver's window: a sliding pane in a slim black frame, and the small flap behind it
      const [c0, c1] = E5.clearL;
      const fr = (pts: P2[], w = 0.022) => D.push(part(place(sideTris(stroke(pts, w, 0.3)), sideMap(false, E5_GLASS_IN - 0.004), true), '#0d0e10', PAL.satin));
      fr([[0.69, c0 - 0.004], [1.84, c0 - 0.004], [1.84, c1 + 0.004], [0.69, c1 + 0.004], [0.69, c0 - 0.004]]);
      fr([[1.55, c0], [1.55, c1]], 0.03);
      fr([[2.0, 1.47], [2.26, 1.47], [2.26, 1.86], [2.0, 1.86], [2.0, 1.47]], 0.008);
    } else {
      for (const zn of [3.77, 8.25, 9.65]) joint(zn, E5.l0 + 0.004, E5.l1 - 0.004);
    }
    // shut lines of the body panels
    const seams = e500Seams(kerb);
    const arches = BUS_DIMS.double.axles.map((a) => zf - a);
    const seam = (pts: P2[], w = 0.005) => D.push(part(place(sideTris(stroke(pts, w, 0.6)), sideMap(kerb, -0.0012), !kerb), '#0a0d06', PAL.rubber));
    for (const [zn, y0, y1] of seams.v) {
      if (kerb && doors.some(([d0, d1]) => zn > d0 - 0.1 && zn < d1 + 0.1)) continue;
      if (y0 < 1.1 && arches.some((a) => Math.abs(zn - a) < 0.66)) continue;
      seam([[zn, y0], [zn, y1]]);
    }
    for (const [z0, z1, y] of seams.h) seam([[z0, y], [z1, y]], 0.004);
    if (kerb) {
      // door seals: a rubber section round each doorway, standing proud of the surround
      for (const [d0, d1] of doors) {
        const top = LAYOUT.double.doorTop + 0.012;
        D.push(part(place(sideTris(stroke([[d0 - 0.012, 0.34], [d0 - 0.012, top], [d1 + 0.012, top], [d1 + 0.012, 0.34]], 0.026, 0.4)), sideMap(true, -0.005), false), '#070708', PAL.rubber));
        D.push(part(place(sideTris(stroke([[d0 - 0.05, 0.33], [d0 - 0.05, top + 0.09], [d1 + 0.05, top + 0.09], [d1 + 0.05, 0.33]], 0.005, 0.4)), sideMap(true, -0.0012), false), '#0a0d06', PAL.rubber));
      }
    }
  }
  // front: backing behind the mask's glass, with the two screens and the destination display open
  D.push(part(place(endTris(triangulate(e500FrontGlazed(), e500FrontClear(led)), true, false, near ? 2 : 4), endMap(true, END_BACK_IN + (near ? 0 : 0.012))), BLACK, PAL.gloss));
  // rear: backing round the upper-deck window
  {
    const hr = endCurve(T, false).sHalf, R = E5_REAR_GLASS;
    const o = rect(-hr, E5.u0, hr, E5.u1);
    D.push(part(place(endTris(triangulate(o, [roundPoly(rect(-R.half, R.y0, R.half, R.y1), 0.1, near ? 4 : 1)]), false, false, near ? 2 : 4), endMap(false, END_BACK_IN + (near ? 0 : 0.012))), BLACK, PAL.gloss));
  }
  if (near) {
    const hs = endCurve(T, true).sHalf;
    const seamF = (pts: P2[], front: boolean, w = 0.005) => D.push(part(place(endTris(stroke(pts, w, 0.3), front), endMap(front, -0.0012)), '#0a0d06', PAL.rubber));
    // front bumper: the corner sections' shut lines, running down from the blades' feet
    for (const sx of [-1, 1]) seamF([[sx * (hs - 0.5), 0.69], [sx * 0.93, 0.6], [sx * 0.8, 0.36]], true);
    // rear: the engine door's outline and the joint under the upper band
    seamF([[-1.02, 0.6], [-1.02, 1.62], [1.02, 1.62], [1.02, 0.6]], false, 0.006);
    seamF([[-1.3, 2.74], [1.3, 2.74]], false, 0.004);
    seamF([[-1.02, 1.62], [-1.02, 2.74]], false, 0.004);
    seamF([[1.02, 1.62], [1.02, 2.74]], false, 0.004);
    // the joint between the upper screen and the destination glass, and round the rear window
    D.push(part(place(endTris(stroke([[-0.99, 3.19], [0.99, 3.19]], 0.008, 0.3), true), endMap(true, END_GLASS_IN - 0.0012)), '#0b0c0d', PAL.rubber));
  }
  return D;
}

/** Keep the part of a polyline on the straight side. */
function clipLine(line: P2[]): P2[] {
  const [a, b] = E5_SIDE;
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
