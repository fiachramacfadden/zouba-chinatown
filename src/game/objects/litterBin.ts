import * as THREE from 'three';
import { lathe, Mesher, ObjectLod, type DetailObject, type ProfPt, type Rect } from './kit';
import { objectMaterial } from './materials';

/**
 * Green public litter bin, the round drum of Singapore's bus stops and pavements, rebuilt to the
 * look-only photograph set3/bus_stop_sg/bus_stop_sg_07.jpg (Singapore Expo stop, 2024-12-03): see
 * docs/objects/notes/litterBin.md for the measurements.
 *
 * Two mouldings in through-coloured teal-green polyethylene: a squat cylindrical BASE, and a tall,
 * slightly tapered COVER that lifts off over it, with a rolled bead round its foot (the step a
 * quarter of the way up) and three upright rounded openings 120 degrees apart just under the top.
 * The top is a shallow dome with a rounded, slightly overhanging edge; a pressed stainless
 * stub-out dish (wide flange, deep bowl, a drain hole into the bin) sits towards the back. Inside:
 * the cover's dark inner wall, an inner hoop with a grey refuse bag folded over it.
 *
 * Local frame: axis on y, the ground at y = 0; the first opening faces +z rotated by OPEN_A[0].
 * Triangles (measured): LOD 0 14,096; LOD 1 1,972; LOD 2 228.
 * Textures: one 1024 set `lbin` (albedo, normal, ORM) and the shared plastic detail tile.
 */
export const LBIN_RECTS = {
  wall: [0, 0, 1024, 400],
  lid: [0, 404, 1024, 60],
  base: [0, 468, 1024, 150],
  reveal: [0, 622, 512, 24],
  wallIn: [516, 622, 508, 100],
  bag: [0, 650, 512, 200],
  /** the domed top, mapped flat from above: x, z in -LID_TOP_R..LID_TOP_R */
  lidTop: [516, 726, 296, 296],
  dish: [816, 726, 208, 180],
  lidIn: [0, 854, 512, 80],
  baseIn: [0, 938, 512, 80],
} satisfies Record<string, Rect>;

/** Measured envelope (m); see the note for how each number was read off the photograph. */
export const LBIN = {
  height: 0.974,
  /** cover wall: radius at the bead and under the lid (it tapers 17 mm over 0.62 m) */
  wallR0: 0.3, wallR1: 0.283, wallY0: 0.305, wallY1: 0.932,
  /** wall thickness of the mouldings */
  t: 0.006,
  /** openings: centre angles (rad, about y from +z), half arc (rad), bottom, top, corner radius (m) */
  open: { a: [0.87, 0.87 + (2 * Math.PI) / 3, 0.87 - (2 * Math.PI) / 3], half: 0.47, y0: 0.685, y1: 0.9, r: 0.08 },
  /** moulded emblem under each opening: centre height, radius */
  emblem: { y: 0.585, r: 0.052 },
  /** stub-out dish: centre (x, z), flange radius */
  dish: { x: -0.02, z: -0.118, r: 0.134, y: 0.9745 },
  /** key slot in the lid for the cover's lock */
  slot: { x: 0.185, z: -0.085 },
};
type Q = 0 | 1 | 2;

/** cover wall radius at height y */
export const lbinWallR = (y: number) => THREE.MathUtils.lerp(LBIN.wallR0, LBIN.wallR1, (y - LBIN.wallY0) / (LBIN.wallY1 - LBIN.wallY0));

/** the bead at the cover's foot, then the wall (bottom to top), as lathe profiles */
const BEAD: ProfPt[] = [[0.2985, 0.247, 's'], [0.305, 0.2475], [0.3115, 0.252], [0.3148, 0.262], [0.3152, 0.274], [0.3128, 0.287], [0.3065, 0.2975], [0.3005, LBIN.wallY0, 's']];
/** the lid's edge, from the underside of its skirt to where the dome begins (LID_TOP_R) */
const LID: ProfPt[] = [[0.2835, 0.914, 's'], [0.2878, 0.9145, 's'], [0.2898, 0.92], [0.2903, 0.94], [0.2895, 0.951], [0.2862, 0.9595], [0.2795, 0.9652], [0.271, 0.9673], [0.262, 0.9685]];
export const LID_TOP_R = 0.262;
/** height of the dome at radius r from the axis */
export const lbinDomeY = (r: number) => { const t = r / LID_TOP_R; return 0.974 - 0.0035 * t * t - 0.002 * t ** 12; };
/** its slope dy/dr, which meets the edge's last chord so the two join without a crease */
const domeSlope = (r: number) => { const t = r / LID_TOP_R; return -(0.007 * t + 0.024 * t ** 11) / LID_TOP_R; };
/** the base: a wide bucket whose rolled rim carries the cover's bead */
const BASE: ProfPt[] = [[0.278, 0.0015, 's'], [0.2955, 0.003], [0.3005, 0.009], [0.302, 0.022], [0.3045, 0.228], [0.3052, 0.238], [0.3032, 0.2465], [0.297, 0.2495, 's'], [0.289, 0.2495, 's']];
/** stub-out dish: flange, rolled edge, bowl, drain hole (radius, height above the flange top) */
const DISH: ProfPt[] = [[0.123, -0.0085, 's'], [0.1315, -0.0065], [0.1342, -0.0025], [0.1325, 0.0004], [0.127, 0.0012], [0.098, 0.0006, 's'], [0.092, -0.0012], [0.082, -0.012], [0.062, -0.026], [0.04, -0.033, 's'], [0.026, -0.0335], [0.0205, -0.036, 's'], [0.0195, -0.06, 's'], [0.0005, -0.06]];

/** the atlas seam of every turned part: half way between two openings, at the back */
export const LBIN_SEAM = LBIN.open.a[0] + Math.PI;
/** 0..1 around (u of the atlas) for an angle about y from +z */
export const lbinU = (a: number) => (((a - LBIN_SEAM) / (Math.PI * 2)) % 1 + 1) % 1;

/** profile length of the wall rect: bead and straight wall */
const wallLen = (() => {
  let d = 0;
  for (let i = 1; i < BEAD.length; i++) d += Math.hypot(BEAD[i][0] - BEAD[i - 1][0], BEAD[i][1] - BEAD[i - 1][1]);
  return d + Math.hypot(LBIN.wallR0 - LBIN.wallR1, LBIN.wallY1 - LBIN.wallY0);
})();
const beadLen = wallLen - Math.hypot(LBIN.wallR0 - LBIN.wallR1, LBIN.wallY1 - LBIN.wallY0);
/** atlas v (0 bottom .. 1 top of the wall rect) of a height on the straight wall */
export const lbinWallV = (y: number) => (beadLen + ((y - LBIN.wallY0) / (LBIN.wallY1 - LBIN.wallY0)) * (wallLen - beadLen)) / wallLen;

/** signed distance (m, on the unrolled wall) from an opening's outline: < 0 inside */
export function lbinOpenSd(s: number, y: number) {
  const O = LBIN.open, R = LBIN.wallR0 * 0.5 + LBIN.wallR1 * 0.5;
  const hw = O.half * R, hh = (O.y1 - O.y0) / 2, cy = (O.y0 + O.y1) / 2;
  const qx = Math.abs(s) - hw + O.r, qy = Math.abs(y - cy) - hh + O.r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - O.r;
}
/** nearest opening: its centre angle and the unrolled offset (m) from it */
export function lbinNearestOpen(a: number) {
  let best = 0, bd = 9;
  for (const c of LBIN.open.a) {
    const d = Math.atan2(Math.sin(a - c), Math.cos(a - c));
    if (Math.abs(d) < Math.abs(bd)) { bd = d; best = c; }
  }
  return { c: best, da: bd };
}

/** raw vertex helper: position, normal, atlas uv (0..1 of rect), metres */
function vtx(m: Mesher, rect: Rect, p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, du: number, dv: number) {
  m.pos.push(p.x, p.y, p.z);
  m.nor.push(n.x, n.y, n.z);
  m.uv.push((rect[0] + u * rect[2]) / m.atlas, 1 - (rect[1] + (1 - v) * rect[3]) / m.atlas);
  m.duv.push(du, dv);
  return m.vertexCount - 1;
}

/**
 * The cover's straight wall from y0 to y1 at radius offset dr (0 outside, -t inside), with the
 * three openings cut cleanly: each 120 degree sector is a patch whose inner edge is the opening's
 * outline and whose outer edge is the sector's rectangle, so it joins the plain rings above and
 * below vertex for vertex.
 */
function wallWithOpenings(m: Mesher, rect: Rect, vOf: (y: number) => number, dr: number, flip: boolean, nTop: number, nSide: number, nK: number, yA: number, yB: number, nBelow: number, nAbove: number) {
  const O = LBIN.open, R = (LBIN.wallR0 + LBIN.wallR1) / 2;
  const slope = (LBIN.wallR0 - LBIN.wallR1) / (LBIN.wallY1 - LBIN.wallY0);
  const P = (a: number, y: number) => { const r = lbinWallR(y) + dr; return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r); };
  const N = (a: number) => { const n = new THREE.Vector3(Math.sin(a), slope, Math.cos(a)).normalize(); return flip ? n.negate() : n; };
  const tri = (a: number, b: number, c: number) => (flip ? m.idx.push(a, c, b) : m.idx.push(a, b, c));
  const nAround = nTop * 3;
  // plain rings below and above the openings' band
  const ring = (ya: number, yb: number, rows: number) => {
    for (let j = 0; j <= rows; j++) {
      const y = ya + ((yb - ya) * j) / rows;
      for (let i = 0; i <= nAround; i++) {
        const a = LBIN_SEAM + (i / nAround) * Math.PI * 2;
        vtx(m, rect, P(a, y), N(a), i / nAround, vOf(y), (i / nAround) * Math.PI * 2 * R, y);
      }
    }
    const base = m.vertexCount - (rows + 1) * (nAround + 1), w = nAround + 1;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < nAround; i++) {
        const a = base + j * w + i;
        tri(a, a + 1, a + w); tri(a + 1, a + w + 1, a + w);
      }
  };
  if (nBelow) ring(LBIN.wallY0, yA, nBelow);
  if (nAbove) ring(yB, LBIN.wallY1, nAbove);
  // the three sectors: boundary of the sector rectangle, counter-clockwise in (s, y)
  const halfS = (Math.PI / 3) * R, hh = (yB - yA) / 2, cy = (yA + yB) / 2;
  const ocy = (O.y0 + O.y1) / 2;
  for (let k = 0; k < 3; k++) {
    const ac = O.a[k];
    // which third of the atlas (counting round from the seam) this sector takes
    const ord = Math.round(((((ac - Math.PI / 3 - LBIN_SEAM) / ((Math.PI * 2) / 3)) % 3) + 3) % 3) % 3;
    const bnd: [number, number][] = [];
    for (let i = 0; i < nTop; i++) bnd.push([-halfS + (2 * halfS * i) / nTop, -hh]); // bottom, left to right
    for (let i = 0; i < nSide; i++) bnd.push([halfS, -hh + (2 * hh * i) / nSide]); // right side, up
    for (let i = 0; i < nTop; i++) bnd.push([halfS - (2 * halfS * i) / nTop, hh]); // top, right to left
    for (let i = 0; i < nSide; i++) bnd.push([-halfS, hh - (2 * hh * i) / nSide]); // left side, down
    // matching outline point: along the ray from the opening's centre (offset of the centre in y)
    const hw = O.half * R, ohh = (O.y1 - O.y0) / 2, rc = O.r;
    const outline = (dx: number, dy: number): [number, number] => {
      // ray from the centre (0, ocy - cy) in the direction (dx, dy): bisection on the rounded rect
      let lo = 0, hi = 2;
      for (let it = 0; it < 40; it++) {
        const t = (lo + hi) / 2, x = dx * t, y = dy * t;
        const qx = Math.abs(x) - hw + rc, qy = Math.abs(y) - ohh + rc;
        const sd = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rc;
        if (sd < 0) lo = t; else hi = t;
      }
      return [dx * lo, dy * lo];
    };
    const base = m.vertexCount, nB = bnd.length;
    for (let j = 0; j <= nK; j++) {
      // rows bunch towards the outline, where the curvature of the hole is
      const t = Math.pow(j / nK, 1.6);
      for (let i = 0; i < nB; i++) {
        const [bs, by] = bnd[i];
        const dx = bs, dy = by + cy - ocy;
        const [os, oy] = outline(dx, dy);
        const s = os + (bs - os) * t, yy = ocy + oy + (by + cy - ocy - oy) * t;
        const a = ac + s / R;
        // u from the place in the sector, so the sector's edges land exactly on the seam
        const u = (ord + (s / halfS + 1) / 2) / 3;
        vtx(m, rect, P(a, yy), N(a), u, vOf(yy), u * Math.PI * 2 * R, yy);
      }
    }
    for (let j = 0; j < nK; j++)
      for (let i = 0; i < nB; i++) {
        const i1 = (i + 1) % nB;
        const a = base + j * nB + i, b = base + j * nB + i1, c = base + (j + 1) * nB + i, d = base + (j + 1) * nB + i1;
        // the outline (j = 0) is inside, the rectangle outside: wind so the outside faces out
        tri(a, c, b); tri(b, c, d);
      }
  }
}

/** the reveal of each opening: the cut edge of the moulding, outside to inside, slightly eased */
function reveals(m: Mesher, rect: Rect, n: number) {
  const O = LBIN.open, R = (LBIN.wallR0 + LBIN.wallR1) / 2, t = LBIN.t;
  const hw = O.half * R, ohh = (O.y1 - O.y0) / 2, cy = (O.y0 + O.y1) / 2, rc = O.r;
  // outline as a closed polyline of n points, by arc length round the rounded rectangle
  const pts: [number, number, number, number][] = []; // s, y, outward normal in (s, y)
  const sx = hw - rc, sy = ohh - rc, per = 4 * (sx + sy) + 2 * Math.PI * rc;
  for (let i = 0; i < n; i++) {
    let d = (i / n) * per;
    const seg = [2 * sy, Math.PI * rc / 2, 2 * sx, Math.PI * rc / 2, 2 * sy, Math.PI * rc / 2, 2 * sx, Math.PI * rc / 2];
    let k = 0;
    while (d > seg[k] && k < 7) { d -= seg[k]; k++; }
    let s = 0, y = 0, ns = 0, ny = 0;
    const arc = (cxs: number, cyy: number, a0: number) => { const a = a0 + d / rc; s = cxs + Math.cos(a) * rc; y = cyy + Math.sin(a) * rc; ns = Math.cos(a); ny = Math.sin(a); };
    switch (k) {
      case 0: s = hw; y = -sy + d; ns = 1; break;
      case 1: arc(sx, sy, 0); break;
      case 2: s = sx - d; y = ohh; ny = 1; break;
      case 3: arc(-sx, sy, Math.PI / 2); break;
      case 4: s = -hw; y = sy - d; ns = -1; break;
      case 5: arc(-sx, -sy, Math.PI); break;
      case 6: s = -sx + d; y = -ohh; ny = -1; break;
      default: arc(sx, -sy, Math.PI * 1.5);
    }
    pts.push([s, y + cy, ns, ny]);
  }
  const prof: [number, number][] = [[0.0016, 0.0016], [0.0004, 0.0004], [0, 0.0016], [0, t - 0.0012], [0.0008, t]]; // (inset into the opening, depth into the wall)
  for (const ac of O.a) {
    const base = m.vertexCount, np = prof.length;
    for (let i = 0; i <= n; i++) {
      const [s, y, ns, ny] = pts[i % n];
      for (let j = 0; j < np; j++) {
        const [inset, dep] = prof[j];
        const ss = s + ns * inset, yy = y + ny * inset;
        const a = ac + ss / R;
        const r = lbinWallR(yy) - dep;
        const p = new THREE.Vector3(Math.sin(a) * r, yy, Math.cos(a) * r);
        // the normal points into the opening (towards its centre), tipped out at the eased lip
        const tip = j < 2 ? 0.7 : j === np - 1 ? -0.5 : 0;
        const tang = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
        const nn = tang.multiplyScalar(-ns).add(new THREE.Vector3(0, -ny, 0)).add(new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(tip)).normalize();
        vtx(m, rect, p, nn, i / n, 1 - j / (np - 1), (i / n) * per, dep);
      }
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < np - 1; j++) {
        const a = base + i * np + j, b = a + np, c = a + 1, d = b + 1;
        m.idx.push(a, c, b, b, c, d);
      }
  }
}

/**
 * The domed top as an annulus round the off-centre dish: from under the dish's rolled edge out to
 * where the lid's edge begins. Mapped flat from above into its own square of the atlas.
 */
function lidTop(m: Mesher, rect: Rect, nA: number, nR: number) {
  const D = LBIN.dish, r0 = 0.127;
  const base = m.vertexCount;
  for (let j = 0; j <= nR; j++) {
    const t = j / nR;
    for (let i = 0; i <= nA; i++) {
      // phi from the seam, round the dish centre
      const f = LBIN_SEAM + (i / nA) * Math.PI * 2;
      const dx = Math.sin(f), dz = Math.cos(f);
      // distance along the ray from the dish centre to the dome's outer circle
      const b = D.x * dx + D.z * dz, c = D.x * D.x + D.z * D.z - LID_TOP_R * LID_TOP_R;
      const r1 = -b + Math.sqrt(b * b - c);
      const rho = r0 + (r1 - r0) * t;
      const x = D.x + dx * rho, z = D.z + dz * rho, rb = Math.hypot(x, z);
      const p = new THREE.Vector3(x, lbinDomeY(rb), z);
      const sl = rb > 1e-6 ? -domeSlope(rb) / rb : 0;
      const n = new THREE.Vector3(sl * x, 1, sl * z).normalize();
      vtx(m, rect, p, n, 0.5 + x / (2.12 * LID_TOP_R), 0.5 - z / (2.12 * LID_TOP_R), x, z);
    }
  }
  const w = nA + 1;
  for (let j = 0; j < nR; j++)
    for (let i = 0; i < nA; i++) {
      const a = base + j * w + i;
      // seen from above, i runs clockwise round the dish (x = sin, z = cos), j outwards
      m.idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
}

function build(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = LBIN_RECTS;
  const seg = q === 0 ? 96 : q === 1 ? 30 : 12;
  const wallRect = (frac0: number, frac1: number): Rect => [R.wall[0], R.wall[1] + (1 - frac1) * R.wall[3], R.wall[2], (frac1 - frac0) * R.wall[3]];
  // base: foot, wall, and the shoulder hidden inside the cover
  lathe(m, BASE, R.base, { seg, sub: q === 0 ? 2 : 1, seam: LBIN_SEAM });
  // cover: rolled bead at its foot
  lathe(m, BEAD, wallRect(0, beadLen / wallLen), { seg, sub: q === 0 ? 2 : 1, seam: LBIN_SEAM });
  // lid: rounded, slightly overhanging edge, and a shallow dome with the dish let into it
  lathe(m, q === 2 ? [LID[1], LID[3], LID[6], LID[8]] : LID, R.lid, { seg, sub: q === 0 ? 2 : 1, seam: LBIN_SEAM });
  lidTop(m, R.lidTop, q === 0 ? 96 : q === 1 ? 30 : 12, q === 0 ? 10 : q === 1 ? 3 : 1);
  // stub-out dish towards the back
  const D = LBIN.dish;
  lathe(m, q === 2 ? [DISH[0], DISH[2], DISH[5], DISH[9], DISH[13]] : DISH, R.dish, { seg: q === 0 ? 56 : q === 1 ? 18 : 8, sub: q === 0 ? 3 : 1, at: [D.x, D.y, D.z], seam: LBIN_SEAM });
  const vOf = (y: number) => lbinWallV(y);
  const wr: Rect = [R.wall[0], R.wall[1], R.wall[2], R.wall[3]];
  if (q === 2) {
    // far level: a plain wall (the openings are painted dark into the unused texels)
    lathe(m, [[LBIN.wallR0, LBIN.wallY0, 's'], [LBIN.wallR1, LBIN.wallY1, 's']], wallRect(beadLen / wallLen, 1), { seg, sub: 1, seam: LBIN_SEAM });
    return m.build();
  }
  const O = LBIN.open;
  const yA = O.y0 - 0.03, yB = Math.min(LBIN.wallY1 - 0.004, O.y1 + 0.022);
  if (q === 0) {
    wallWithOpenings(m, wr, vOf, 0, false, 28, 9, 8, yA, yB, 3, 1);
    reveals(m, R.reveal, 64);
  } else {
    wallWithOpenings(m, wr, vOf, 0, false, 10, 3, 2, yA, yB, 1, 1);
    reveals(m, R.reveal, 20);
  }
  // inside: the cover's inner wall with the same openings, dark
  const vIn = (y: number) => (y - LBIN.wallY0) / (LBIN.wallY1 - LBIN.wallY0);
  wallWithOpenings(m, R.wallIn, vIn, -LBIN.t, true, q === 0 ? 16 : 6, q === 0 ? 4 : 2, q === 0 ? 4 : 1, yA, yB, 2, 1);
  // underside of the lid, seen through the openings
  lathe(m, [[0.0005, 0.958], [0.2, 0.956], [LBIN.wallR1 - LBIN.t, 0.952], [LBIN.wallR1 - LBIN.t, LBIN.wallY1 - 0.01, 's']], R.lidIn, { seg: q === 0 ? 48 : 16, sub: 1, seam: LBIN_SEAM });
  // underside of the dish's drain bowl hangs through the lid: hidden, not modelled
  // the inner hoop with the refuse bag folded over it, the bag hanging inside
  const bag: ProfPt[] = [[0.268, 0.705, 's'], [0.2685, 0.75], [0.2668, 0.79], [0.262, 0.802], [0.2555, 0.8], [0.2525, 0.788], [0.246, 0.72], [0.232, 0.58], [0.21, 0.42], [0.16, 0.33], [0.0005, 0.31]];
  const bagFolds = (a: number, y: number, r: number) => {
    // a bag is never round: loose vertical folds, gathered where it is pulled over the hoop
    const f = Math.sin(a * 7 + Math.sin(a * 3) * 1.3) * 0.5 + Math.sin(a * 17 + y * 30) * 0.25 + Math.sin(a * 31 - y * 55) * 0.12;
    const over = y > 0.7 && r > 0.258 ? 0.0035 : y > 0.6 ? 0.007 : 0.012;
    return r + f * over * (r > 0.05 ? 1 : 0);
  };
  lathe(m, q === 0 ? bag : [bag[0], bag[3], bag[5], bag[8], bag[10]], R.bag, { seg: q === 0 ? 72 : 20, sub: q === 0 ? 2 : 1, radial: bagFolds, seam: LBIN_SEAM });
  if (q === 1) return m.build();
  // the base's inner floor (dark), seen past the bag through the openings
  lathe(m, [[0.288, 0.26], [0.288, 0.03, 's'], [0.0005, 0.03]], R.baseIn, { seg: 32, sub: 1, seam: LBIN_SEAM });
  return m.build();
}

const cache = new Map<Q, THREE.BufferGeometry>();
export function litterBinGeometry(q: Q): THREE.BufferGeometry {
  let g = cache.get(q);
  if (!g) cache.set(q, (g = build(q)));
  return g;
}

export function buildLitterBin(): DetailObject {
  const lod = (q: Q) => new ObjectLod([{ name: 'litterBin', geometry: litterBinGeometry(q), material: objectMaterial({ set: 'lbin', finish: 'plastic', level: q, detailStrength: 0.6, farRoughness: 0.5 }) }]);
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [9, 30], setNight() {} };
}
