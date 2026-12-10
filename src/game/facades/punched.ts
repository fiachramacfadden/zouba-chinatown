import * as THREE from 'three';

// Real punched windows for the generated (non-shophouse) blocks of plainBuildings.ts.
//
// Their upper storeys used to be one quad with a painted tile per bay and storey: the window, its reveal,
// shutters and sill drawn on flat plaster. Up close that reads as a sticker. Here each storey is built as
// wall round real openings: the opening is recessed into the wall (reveals 24 cm deep, darkening toward
// the back as the contact shadow of the recess does), with a projecting sill, a moulded surround where the
// type has one, a painted frame and glass at the back that reflects the sky. Louvred shutters (two leaves
// per opening, each slat real geometry: facadeKit.louvreLeafGeometry) hang on the jambs shut, ajar or
// folded back against the wall, varied per window. String courses, a cornice with two steps and pilasters
// on the bay lines give the wall its relief; a plinth meets the ground.
//
// Cost: about 70 triangles of wall, reveal, sill and frame per opening, batched with the plaster; the leaves
// are instanced per 96 m ground cell and drawn within LEAF_FAR (the shut pairs' dark backing carries the
// read past it), so a street of these costs a few draw calls.

export interface PunchSink {
  quad(a: number[], b: number[], c: number[], d: number[], ua: number[], ub: number[], uc: number[], ud: number[], col: THREE.Color): void;
  quadC(a: number[], b: number[], c: number[], d: number[], ca: THREE.Color, cb: THREE.Color, cc: THREE.Color, cd: THREE.Color): void;
}
export interface PunchSinks {
  wall: PunchSink;
  glass: PunchSink;
  /** lit rooms after dark (glass whose room light comes on) */
  glassLit: PunchSink;
  leaf: (m: THREE.Matrix4, c: THREE.Color, x: number, z: number) => void;
}

/** An opening in the painted tile's own pixels (TW x TH = one bay x one storey), y from the top. */
interface TileOp { x: number; y: number; w: number; h: number }
interface Layout {
  ops: TileOp[];
  /** glazed fanlight over the shutters, in tile pixels from the opening's top */
  fan?: number;
  /** moulded surround round the opening (m), 0 = none */
  surround: number;
  shutters: 'louvre' | 'folded' | 'none';
  /** pilasters on the bay lines */
  pilasters: boolean;
}
const TW = 128, TH = 144;
// The same openings the painted tiles drew (plainBuildings makeTextures), now cut into the wall.
const LAYOUTS: Record<string, Layout> = {
  colonial: { ops: [{ x: 14, y: 22, w: 36, h: 100 }, { x: 78, y: 22, w: 36, h: 100 }], fan: 20, surround: 0.13, shutters: 'louvre', pilasters: true },
  inst: { ops: [{ x: 18, y: 38, w: 36, h: 62 }, { x: 74, y: 38, w: 36, h: 62 }], surround: 0, shutters: 'none', pilasters: false },
  clan: { ops: [{ x: 22, y: 34, w: 32, h: 64 }, { x: 74, y: 34, w: 32, h: 64 }], surround: 0.1, shutters: 'folded', pilasters: false },
};
/** The plain-building styles whose upper storeys are punched walls (the rest keep their glazed or open fronts). */
export function punchedLayout(style: string): boolean {
  return style in LAYOUTS;
}

function h(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const REV = 0.24; // reveal depth
const C = (c: THREE.Color, k: number) => c.clone().multiplyScalar(k);

export interface PunchWall {
  /** world point at distance t along the wall, height y, `out` metres proud of the wall face (negative: into it) */
  P: (t: number, y: number, out?: number) => number[];
  len: number;
  /** outward normal and along direction of the wall */
  nx: number; nz: number; dx: number; dz: number;
  bays: number;
  y0: number;
  storey: number;
  floors: number;
  style: string;
  wall: THREE.Color;
  shutter: THREE.Color;
  frame: THREE.Color;
  seed: number;
  /** full detail (leaves, surrounds, pilasters); 0 on the low tier */
  detail: number;
}

/** Builds the upper storeys of one wall: plaster round real openings, reveals, sills, frames, glass, leaves. */
export function buildPunchedWall(k: PunchSinks, w: PunchWall) {
  const L = LAYOUTS[w.style];
  const { P, len, bays, y0, storey, floors } = w;
  const bw = len / bays;
  const wall = w.wall;
  const revFront = C(wall, 0.8), revBack = C(wall, 0.48); // the reveal darkens toward the back
  const sillC = C(wall, 1.06).lerp(new THREE.Color('#efece4'), 0.5);
  const fine = w.detail > 0;
  const quadW = (t0: number, t1: number, ya: number, yb: number, out = 0, col = wall) => {
    if (t1 - t0 < 1e-3 || yb - ya < 1e-3) return;
    k.wall.quad(P(t0, ya, out), P(t0, yb, out), P(t1, yb, out), P(t1, ya, out), [t0 / 3, ya / 3], [t0 / 3, yb / 3], [t1 / 3, yb / 3], [t1 / 3, ya / 3], col);
  };
  // a box proud of the wall: t0..t1 along, ya..yb up, from o0 to o1 out (front, top, bottom and ends)
  const box = (t0: number, t1: number, ya: number, yb: number, o0: number, o1: number, col: THREE.Color) => {
    k.wall.quad(P(t0, ya, o1), P(t0, yb, o1), P(t1, yb, o1), P(t1, ya, o1), [0, 0], [0, 1], [1, 1], [1, 0], col);
    k.wall.quad(P(t0, yb, o0), P(t1, yb, o0), P(t1, yb, o1), P(t0, yb, o1), [0, 0], [1, 0], [1, 1], [0, 1], C(col, 1.04));
    k.wall.quad(P(t0, ya, o1), P(t1, ya, o1), P(t1, ya, o0), P(t0, ya, o0), [0, 0], [1, 0], [1, 1], [0, 1], C(col, 0.7));
    k.wall.quad(P(t0, ya, o0), P(t0, yb, o0), P(t0, yb, o1), P(t0, ya, o1), [0, 0], [0, 1], [1, 1], [1, 0], C(col, 0.85));
    k.wall.quad(P(t1, ya, o1), P(t1, yb, o1), P(t1, yb, o0), P(t1, ya, o0), [0, 0], [0, 1], [1, 1], [1, 0], C(col, 0.85));
  };
  const top = y0 + floors * storey;
  for (let f = 0; f < floors; f++) {
    const ys = y0 + f * storey;
    for (let b = 0; b < bays; b++) {
      const t0 = b * bw, t1 = (b + 1) * bw;
      const ops = L.ops.map((o) => ({ a: t0 + (o.x / TW) * bw, b: t0 + ((o.x + o.w) / TW) * bw, lo: ys + ((TH - o.y - o.h) / TH) * storey, hi: ys + ((TH - o.y) / TH) * storey }));
      // wall field round the openings
      const lo = Math.min(...ops.map((o) => o.lo)), hi = Math.max(...ops.map((o) => o.hi));
      // below the sills: a rain-washed stain runs down from each sill (darkest under it, gone by the course below),
      // built into the wall piece itself (a second layer would fight the wall)
      {
        let p0 = t0;
        for (const o of ops) {
          const a = Math.max(t0, o.a - 0.06), b2 = Math.min(t1, o.b + 0.06);
          quadW(p0, a, ys, lo);
          const stain = C(wall, 0.8 + 0.1 * h(w.seed + f * 3.7 + b * 1.3 + o.a));
          k.wall.quadC(P(a, ys, 0), P(a, lo, 0), P(b2, lo, 0), P(b2, ys, 0), wall, stain, stain, wall);
          p0 = b2;
        }
        quadW(p0, t1, ys, lo);
      }
      quadW(t0, t1, hi, ys + storey);
      let prev = t0;
      for (const o of ops) { quadW(prev, o.a, lo, hi); quadW(o.a, o.b, lo, o.lo); quadW(o.a, o.b, o.hi, hi); prev = o.b; }
      quadW(prev, t1, lo, hi);
      for (let i = 0; i < ops.length; i++) {
        const o = ops[i];
        const sd = w.seed * 1.37 + f * 11.3 + b * 5.9 + i * 2.1;
        // reveals: jambs, head and the sill's inner face, darkening toward the glass
        k.wall.quadC(P(o.a, o.lo, 0), P(o.a, o.hi, 0), P(o.a, o.hi, -REV), P(o.a, o.lo, -REV), revFront, revFront, revBack, revBack);
        k.wall.quadC(P(o.b, o.lo, -REV), P(o.b, o.hi, -REV), P(o.b, o.hi, 0), P(o.b, o.lo, 0), revBack, revBack, revFront, revFront);
        k.wall.quadC(P(o.a, o.hi, 0), P(o.b, o.hi, 0), P(o.b, o.hi, -REV), P(o.a, o.hi, -REV), C(revFront, 0.85), C(revFront, 0.85), C(revBack, 0.8), C(revBack, 0.8));
        k.wall.quadC(P(o.a, o.lo, -REV), P(o.b, o.lo, -REV), P(o.b, o.lo, 0), P(o.a, o.lo, 0), revBack, revBack, C(revFront, 1.1), C(revFront, 1.1));
        // projecting sill with a drip edge, a little wider than the opening
        box(o.a - 0.08, o.b + 0.08, o.lo - 0.07, o.lo, -0.02, 0.07, sillC);
        // moulded surround (architrave) standing 3 cm proud, and a keyed head on the colonial type
        if (L.surround > 0 && fine) {
          const sw = L.surround;
          box(o.a - sw, o.a, o.lo, o.hi, 0, 0.03, C(wall, 0.93));
          box(o.b, o.b + sw, o.lo, o.hi, 0, 0.03, C(wall, 0.93));
          box(o.a - sw, o.b + sw, o.hi, o.hi + sw, 0, 0.045, C(wall, 0.95));
        }
        // the frame at the back of the recess (5 cm), and the glass behind it
        const back = -REV + 0.02, fw = 0.05;
        box(o.a, o.a + fw, o.lo, o.hi, back - 0.03, back, w.frame);
        box(o.b - fw, o.b, o.lo, o.hi, back - 0.03, back, w.frame);
        box(o.a + fw, o.b - fw, o.hi - fw, o.hi, back - 0.03, back, w.frame);
        box(o.a + fw, o.b - fw, o.lo, o.lo + fw, back - 0.03, back, w.frame);
        const fanY = L.fan ? o.hi - (L.fan / TH) * storey : o.hi;
        if (L.fan) box(o.a + fw, o.b - fw, fanY - 0.03, fanY + 0.02, back - 0.03, back, w.frame); // transom under the fanlight
        // glass: lit rooms after dark at about one window in six (the same share as the shophouse rows)
        const g = h(sd * 3.1) < 0.17 ? k.glassLit : k.glass;
        const gc = new THREE.Color().setHSL(0.56 + h(sd) * 0.04, 0.08, 0.16 + h(sd * 1.9) * 0.08);
        g.quad(P(o.a, o.lo, back - 0.03), P(o.a, o.hi, back - 0.03), P(o.b, o.hi, back - 0.03), P(o.b, o.lo, back - 0.03), [0, 0], [0, 1], [1, 1], [1, 0], gc);
        // glazing bar in the middle of a casement pair
        box((o.a + o.b) / 2 - 0.02, (o.a + o.b) / 2 + 0.02, o.lo + fw, fanY - 0.03, back - 0.02, back + 0.01, w.frame);
        if (!fine || L.shutters === 'none') continue;
        // louvred leaves on the jambs: shut, ajar or folded back against the wall, varied per window
        const lw = (o.b - o.a) / 2, lh = fanY - o.lo - 0.04, r = h(sd * 7.7);
        if (L.shutters === 'folded') {
          // clan halls: the timber leaves stand folded back against the wall either side of the opening
          hang(k, w, o.a, o.lo + 0.02, lh, lw, Math.PI * 0.97, false, w.shutter, 0.01);
          hang(k, w, o.b, o.lo + 0.02, lh, lw, Math.PI * 0.97, true, w.shutter, 0.01);
          continue;
        }
        const angL = r < 0.45 ? 0 : r < 0.75 ? 0.5 + h(sd * 2.3) * 0.6 : Math.PI * 0.96;
        const angR = r < 0.45 ? 0 : r < 0.6 ? 0.3 + h(sd * 4.1) * 0.5 : r < 0.75 ? 0 : Math.PI * 0.96;
        // shut leaves sit in the recess, 6 cm behind the wall face; open ones swing out past it
        const o0 = angL === 0 ? -0.07 : 0.0, o1 = angR === 0 ? -0.07 : 0.0;
        hang(k, w, o.a + (angL === 0 ? 0 : -0.0), o.lo + 0.02, lh, lw, angL, false, w.shutter, o0);
        hang(k, w, o.b, o.lo + 0.02, lh, lw, angR, true, w.shutter, o1);
      }
    }
    // string course at this floor line: a band 16 cm tall standing 6 cm proud, with a lit top
    if (fine || f === 0) box(0, len, ys - 0.12, ys + 0.04, 0, 0.06, C(wall, 0.97));
  }
  if (L.pilasters && fine) {
    // pilasters on the bay lines, 34 cm wide and 8 cm proud, from the first floor to the cornice
    for (let b = 0; b <= bays; b++) {
      const t = Math.min(len - 0.17, Math.max(0.17, b * bw));
      box(t - 0.17, t + 0.17, y0, top, 0, 0.08, C(wall, 0.96));
    }
  }
  // a downpipe at one end of the wall (9 cm, painted darker than the wall) on stand-off brackets, with a hopper
  // head under the cornice, and a plinth 50 cm tall where the wall meets the ground
  if (fine && len > 4) {
    const tp = h(w.seed * 5.3) < 0.5 ? 0.35 : len - 0.35, pc = C(wall, 0.62);
    box(tp - 0.045, tp + 0.045, 0.05, top + 0.05, 0.07, 0.16, pc);
    for (let y = 1.2; y < top - 0.4; y += 1.6) box(tp - 0.07, tp + 0.07, y, y + 0.04, 0, 0.07, C(pc, 0.85));
    box(tp - 0.11, tp + 0.11, top - 0.3, top - 0.05, 0.05, 0.2, pc);
  }
  box(0, len, 0, 0.5, 0, 0.045, C(wall, 0.72));
  // cornice in two steps under the parapet
  box(0, len, top - 0.05, top + 0.12, 0, 0.14, C(wall, 0.98));
  box(0, len, top + 0.12, top + 0.24, 0, 0.26, C(wall, 1.02));
}

/** A leaf hung on a jamb at t (hinge), swung `ang` out from shut; `right`: hinged on the right jamb. */
function hang(k: PunchSinks, w: PunchWall, t: number, y: number, hgt: number, lw: number, ang: number, right: boolean, col: THREE.Color, out: number) {
  const d = right ? -1 : 1;
  const ws = Math.cos(ang) * d, wo = Math.sin(ang);
  const fs = -Math.sin(ang) * d, fo = Math.cos(ang);
  const p = w.P(t, y, out);
  // world axes: along = (dx, dz), out = (nx, nz)
  const X = [w.dx * ws + w.nx * wo, w.dz * ws + w.nz * wo], Z = [w.dx * fs + w.nx * fo, w.dz * fs + w.nz * fo];
  const m = new THREE.Matrix4().set(X[0] * lw, 0, Z[0], p[0], 0, hgt, 0, p[1], X[1] * lw, 0, Z[1], p[2], 0, 0, 0, 1);
  k.leaf(m, col, p[0], p[2]);
}
