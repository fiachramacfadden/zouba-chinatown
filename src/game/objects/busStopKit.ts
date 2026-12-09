import * as THREE from 'three';
import { hexBolt, lathe, Mesher, ObjectLod, rbox, roundSection, RT, sweepYZ, T, type DetailObject, type Rect } from './kit';
import { tube } from './kitExtra';
import { capX, extrudeX, flatTop, V, type PPt } from './kitGround';
import { objectMaterial } from './materials';
import { BUSSTOP, TOTEM } from './busStopDims';

/**
 * Bus stop: cantilever shelter with its light fittings, two benches, the totem sign with its
 * notice case, and the cases for the route panel and the poster.
 * Notes, photographs and measurements: docs/objects/notes/busStop.md. The envelope is the game's
 * existing shelter (src/game/busStop.ts): 9 m long, four rear columns at x = +-1.3 and +-3.9,
 * z = -1.25, roof edge 2.8 m at the back rising to 2.95 m at the front, benches along x = -3.0 to
 * 0.6, sign at (4.95, 1.1).
 * Local frame: +x along the road, +z towards the road, paving at y = 0.
 *
 * Pieces and textures:
 *   buildBusShelter()   shelter steelwork, screens, cases, benches   set `busstop` (1024)
 *                       roof sheet, seams, soffit strips, fascia,
 *                       arms, light fittings, conduit                set `busroof` (1024)
 *                       glass (one 512 canvas: dots, dust, edge)     1 sampler
 *                       lamp diffusers (no texture; lit by setNight)
 *   buildBusPoleSign()  the totem: two posts, sign body, notice case set `busstop`
 *                       case glazing (no texture)
 *   buildBusStopFaces() the printed faces of one stop                canvas textures, 1 sampler each
 *
 * Triangles (measured, LOD 0 / 1 / 2):
 *   shelter steelwork 16,484 / 2,166 / 396; roof 8,678 / 464 / 12; lamp diffusers 48 / 66 / 66; glass 12
 *   totem 4,336 / 456 / 40, its glazing 4 (not at LOD 2)
 *   printed faces 18 (not switched)
 */
export const BUSSTOP_RECTS = {
  columnA: [0, 0, 96, 540],
  columnB: [100, 0, 96, 540],
  tpost: [200, 0, 80, 540],
  downpipe: [284, 0, 40, 540],
  seatA: [328, 0, 692, 150],
  seatB: [328, 154, 692, 150],
  panel0: [328, 308, 692, 74],
  panel1: [328, 386, 692, 74],
  panel2: [328, 464, 692, 74],
  frame: [0, 546, 346, 40],
  flat: [0, 590, 346, 18],
  hoop: [0, 612, 250, 30],
  collar: [0, 646, 120, 60],
  clip: [124, 646, 120, 60],
  leg: [350, 546, 100, 180],
  seatLeg: [454, 546, 120, 180],
  seatEnd: [578, 546, 60, 60],
  bolt: [642, 546, 64, 64],
  plate: [710, 546, 100, 100],
  cap: [814, 546, 100, 100],
  tbase: [918, 546, 100, 100],
  tstrip: [578, 650, 440, 40],
  bearer: [578, 694, 200, 36],
  adFace: [0, 740, 190, 284],
  adEdge: [194, 740, 60, 284],
  infoCase: [258, 740, 200, 284],
  tbody: [462, 740, 150, 284],
  tcase: [616, 740, 200, 284],
  conduit: [820, 740, 200, 30],
  bar: [820, 776, 200, 60],
} satisfies Record<string, Rect>;

export const BUSROOF_RECTS = {
  roofTop: [0, 0, 1024, 306],
  soffit: [0, 310, 1024, 306],
  fasciaF: [0, 620, 1024, 36],
  fasciaB: [0, 660, 1024, 36],
  seam0: [0, 700, 1024, 16],
  seam1: [0, 720, 1024, 16],
  seam2: [0, 740, 1024, 16],
  seam3: [0, 760, 1024, 16],
  endL: [0, 780, 306, 30],
  endR: [310, 780, 306, 30],
  arm: [620, 780, 400, 70],
  armPlate: [0, 814, 80, 80],
  lampBody: [84, 814, 420, 70],
  lampClip: [508, 814, 60, 60],
  jbox: [572, 854, 80, 80],
  bolt: [656, 854, 48, 48],
  conduit: [0, 900, 500, 24],
  flex: [0, 928, 300, 24],
  saddle: [508, 880, 60, 40],
} satisfies Record<string, Rect>;

export { BUSSTOP, TOTEM } from './busStopDims';
type Q = 0 | 1 | 2;

const slope = Math.atan2(BUSSTOP.yFront - BUSSTOP.yBack, 2.5);
/** roof frame: origin on the top sheet above z = 0, tilted up towards the road */
const M_ROOF = new THREE.Matrix4().makeTranslation(0, (BUSSTOP.yBack + BUSSTOP.yFront) / 2 + 0.07, 0).multiply(new THREE.Matrix4().makeRotationX(-slope));
const ALONG_Z = new THREE.Matrix4().makeRotationY(-Math.PI / 2); // a member built along x now runs along +z
const UP = new THREE.Matrix4().makeRotationZ(Math.PI / 2); // ... or straight up
const soffitY = (z: number) => (BUSSTOP.yBack + BUSSTOP.yFront) / 2 + 0.07 + z * Math.tan(slope) - BUSSTOP.roofT / Math.cos(slope);

/** rectangular section in (z, y), outside out for extrudeX; hz, hh half sizes, centred */
const boxSection = (hz: number, hh: number): PPt[] => [[hz, -hh], [hz, hh, 's'], [-hz, hh, 's'], [-hz, -hh, 's'], [hz, -hh, 's']];

/** A straight member of rectangular section (w across, h deep), built along x from 0 to len, then moved by M. */
function member(m: Mesher, w: number, h: number, len: number, rect: Rect, M: THREE.Matrix4, caps = true, capRect: Rect = BUSSTOP_RECTS.bolt) {
  const from = m.vertexCount;
  const sec = boxSection(w / 2, h / 2);
  extrudeX(m, () => sec, 0, len, rect, 1);
  if (caps) {
    capX(m, sec.slice(0, 4), 0, -1, capRect);
    capX(m, sec.slice(0, 4), len, 1, capRect);
  }
  m.transform(from, M);
}
const mul = (...ms: THREE.Matrix4[]) => ms.reduce((a, b) => a.clone().multiply(b));

/** Upright rectangular tube (w along x, d along z) from y0 to y1: four plain faces, the rect sliced round the section. */
function boxTube(m: Mesher, cx: number, cz: number, w: number, d: number, y0: number, y1: number, rect: Rect, top?: Rect) {
  const per = 2 * (w + d), hx = w / 2, hz = d / 2;
  const sides: [number, number, number, number, number][] = [[-hx, hz, hx, hz, w], [hx, hz, hx, -hz, d], [hx, -hz, -hx, -hz, w], [-hx, -hz, -hx, hz, d]];
  let acc = 0;
  for (const [ax, az, bx, bz, len] of sides) {
    const sub: Rect = [rect[0] + (acc / per) * rect[2], rect[1], (len / per) * rect[2], rect[3]];
    m.quad(V(cx + ax, y0, cz + az), V(cx + bx, y0, cz + bz), V(cx + bx, y1, cz + bz), V(cx + ax, y1, cz + az), sub);
    acc += len;
  }
  if (top) m.quad(V(cx - hx, y1, cz + hz), V(cx + hx, y1, cz + hz), V(cx + hx, y1, cz - hz), V(cx - hx, y1, cz - hz), top);
}

const screenBays = (): [number, number][] => {
  const B = BUSSTOP;
  return [[B.colX[0] + 0.09, B.colX[1] - 0.09], [B.colX[1] + 0.09, B.colX[2] - 0.09], [B.colX[2] + 0.09, B.ad.x - B.ad.w / 2 - 0.02]];
};

// ---- roof: one sheet deck with four seams, soffit strips, fascia, arms, light fittings ---------

/** rounded hanging trough of a batten fitting's diffuser, in (z, y) below y = 0 */
const diffuserSection = (q: Q): PPt[] => (q === 0
  ? [[-0.046, 0], [-0.046, -0.026], [-0.04, -0.042], [-0.026, -0.052], [0, -0.056], [0.026, -0.052], [0.04, -0.042], [0.046, -0.026], [0.046, 0]]
  : [[-0.046, 0], [-0.046, -0.03, 's'], [-0.03, -0.054, 's'], [0.03, -0.054, 's'], [0.046, -0.03, 's'], [0.046, 0]]);

function roof(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = BUSROOF_RECTS;
  const B = BUSSTOP;
  const hd = B.depth / 2, t = B.roofT, hl = B.L / 2;
  if (q === 2) {
    // a plain box that keeps each face on its own texels
    flatTop(m, -hl, -hd, hl, hd, 0, R.roofTop);
    m.quad(V(-hl, -t, -hd), V(hl, -t, -hd), V(hl, -t, hd), V(-hl, -t, hd), R.soffit);
    m.quad(V(-hl, -t, hd), V(hl, -t, hd), V(hl, 0, hd), V(-hl, 0, hd), R.fasciaF);
    m.quad(V(hl, -t, -hd), V(-hl, -t, -hd), V(-hl, 0, -hd), V(hl, 0, -hd), R.fasciaB);
    m.quad(V(hl, -t, hd), V(hl, -t, -hd), V(hl, 0, -hd), V(hl, 0, hd), R.endR);
    m.quad(V(-hl, -t, -hd), V(-hl, -t, hd), V(-hl, 0, hd), V(-hl, 0, -hd), R.endL);
    m.transform(0, M_ROOF);
    return m.build();
  }
  // the deck: one sheet surface over the whole roof, so no part of it repeats
  flatTop(m, -hl, -hd + 0.02, hl, hd - 0.02, 0, R.roofTop, q === 0 ? 12 : 1, 1);
  // batten seams along the length of the roof, 540 mm apart: a capped upstand 28 mm wide, 22 mm high
  [-0.81, -0.27, 0.27, 0.81].forEach((zs, i) => {
    const f = m.vertexCount;
    extrudeX(m, () => (q === 0 ? [[0.014, 0], [0.014, 0.018, 's'], [0.009, 0.022, 's'], [-0.009, 0.022, 's'], [-0.014, 0.018, 's'], [-0.014, 0]] : [[0.014, 0], [0.014, 0.022, 's'], [-0.014, 0.022, 's'], [-0.014, 0]]), -hl + 0.02, hl - 0.02, [R.seam0, R.seam1, R.seam2, R.seam3][i], 1);
    m.transform(f, T(0, 0, zs));
  });
  // soffit: nine linear strips 288 mm wide with an 8 mm shadow gap between (photographed), facing down
  {
    const z0 = -hd + 0.02, w = (B.depth - 0.04) / 9, gap = 0.008;
    const sub = (a: number, b: number): Rect => [R.soffit[0], R.soffit[1] + ((a - z0) / (B.depth - 0.04)) * R.soffit[3], R.soffit[2], ((b - a) / (B.depth - 0.04)) * R.soffit[3]];
    if (q === 0) {
      for (let i = 0; i < 9; i++) {
        const a = z0 + i * w + (i ? gap / 2 : 0), b = z0 + (i + 1) * w - (i < 8 ? gap / 2 : 0);
        m.quad(V(-hl + 0.02, -t, a), V(hl - 0.02, -t, a), V(hl - 0.02, -t, b), V(-hl + 0.02, -t, b), sub(a, b));
        if (i < 8) {
          // the shadow gap: a V groove 8 mm wide and 9 mm deep, closed at the top
          const r = sub(b, b + gap), xa = -hl + 0.02, xb = hl - 0.02, zm = b + gap / 2, yt = -t + 0.009;
          m.quad(V(xa, -t, b), V(xb, -t, b), V(xb, yt, zm), V(xa, yt, zm), r);
          m.quad(V(xa, yt, zm), V(xb, yt, zm), V(xb, -t, b + gap), V(xa, -t, b + gap), r);
        }
      }
    } else m.quad(V(-hl + 0.02, -t, z0), V(hl - 0.02, -t, z0), V(hl - 0.02, -t, -z0), V(-hl + 0.02, -t, -z0), R.soffit);
  }
  // fascia front and back: a face with a drip lip under it and a capping on top
  for (const s of [1, -1]) {
    const f = m.vertexCount;
    const prof: PPt[] = q === 0
      ? [[0.012, -t - 0.012], [0.02, -t - 0.012, 's'], [0.02, 0.012, 's'], [0.014, 0.018, 's'], [-0.02, 0.018, 's'], [-0.02, 0]]
      : [[0.02, -t - 0.012], [0.02, 0.018, 's'], [-0.02, 0.018]];
    extrudeX(m, () => prof, 0, B.L, s > 0 ? R.fasciaF : R.fasciaB, 1);
    m.transform(f, mul(T(s > 0 ? -hl : hl, 0, s * (hd - 0.02)), new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI)));
  }
  for (const s of [1, -1]) {
    const f = m.vertexCount, len = B.depth - 0.04;
    const prof: PPt[] = [[0.02, -t - 0.012], [0.02, 0.018, 's'], [-0.02, 0.018]];
    extrudeX(m, () => prof, 0, len, s > 0 ? R.endR : R.endL, 1);
    m.transform(f, mul(T(s * hl, 0, s > 0 ? hd - 0.02 : -hd + 0.02), new THREE.Matrix4().makeRotationY(s > 0 ? Math.PI / 2 : -Math.PI / 2)));
  }
  // cantilever arms under the soffit: tapered boxes from each column to the front edge
  for (const cx of B.colX) {
    const len = 2.42, f = m.vertexCount;
    const dep = (u: number) => 0.24 + (0.09 - 0.24) * u;
    extrudeX(m, (u) => { const d = dep(u); return [[0.035, -d], [0.035, 0, 's'], [-0.035, 0, 's'], [-0.035, -d, 's'], [0.035, -d, 's']]; }, 0, len, R.arm, q === 0 ? 2 : 1);
    capX(m, [[0.035, -0.09], [0.035, 0], [-0.035, 0], [-0.035, -0.09]], len, 1, R.bolt);
    m.transform(f, mul(T(cx, -t, B.colZ + B.rCol + 0.012), ALONG_Z));
    if (q === 0) {
      rbox(m, 0.13, 0.3, 0.012, 0.002, R.armPlate, T(cx, -t - 0.13, B.colZ + B.rCol + 0.006), { seg: 1 });
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) hexBolt(m, 0.024, 0.014, R.bolt, RT(cx + sx * 0.048, -t - 0.13 + sy * 0.11, B.colZ + B.rCol + 0.012, Math.PI / 2, 0, 0), { washer: 0.02 });
    }
  }
  // light fittings (photographed: weatherproof battens with toggle clips, a flexible conduit tail to
  // a box on a surface conduit run): tray, end caps and clips here; the diffusers are their own part
  const Lm = B.lamps, zc = Lm.z - 0.24, yc = -t - 0.013;
  for (const cx of Lm.x) {
    rbox(m, Lm.len, 0.03, 0.1, 0.004, R.lampBody, T(cx, -t - 0.015, Lm.z), { seg: 1 });
    if (q === 0) {
      for (const s of [-1, 1]) rbox(m, 0.022, 0.07, 0.104, 0.006, R.lampBody, T(cx + s * (Lm.len / 2 - 0.011), -t - 0.05, Lm.z), { seg: 1 });
      for (const s of [-1, 1]) for (const k of [-0.42, 0, 0.42]) rbox(m, 0.024, 0.028, 0.006, 0.002, R.lampClip, T(cx + k, -t - 0.03, Lm.z + s * 0.052), { seg: 1 });
      // flexible conduit: out of the end of the fitting, a hanging loop, up into the box
      const xa = cx - Lm.len / 2, xb = xa - 0.17;
      const path = new THREE.CatmullRomCurve3([V(xa + 0.01, -t - 0.03, Lm.z), V(xa - 0.05, -t - 0.045, Lm.z - 0.01), V(xa - 0.11, -t - 0.115, Lm.z - 0.07), V(xb - 0.01, -t - 0.13, zc + 0.07), V(xb, -t - 0.085, zc + 0.012), V(xb, -t - 0.04, zc)]).getPoints(18);
      tube(m, path, 0.0105, 8, R.flex);
      const f = m.vertexCount;
      lathe(m, [[0.014, 0, 's'], [0.014, 0.014, 's'], [0.0115, 0.016]], R.saddle, { seg: 10, sub: 1 });
      m.transform(f, RT(xa + 0.002, -t - 0.03, Lm.z, 0, 0, Math.PI / 2));
      rbox(m, 0.075, 0.045, 0.075, 0.006, R.jbox, T(xb, -t - 0.0225, zc), { seg: 1 });
      for (const [bx, bz] of [[-1, -1], [1, 1]] as const) hexBolt(m, 0.006, 0.002, R.bolt, RT(xb + bx * 0.026, -t - 0.045, zc + bz * 0.026, Math.PI, 0, 0), { q: 2 });
    }
  }
  if (q < 2) {
    // the conduit run along the soffit, on saddles, and its tail back to the rear edge
    const x0 = Lm.x[0] - Lm.len / 2 - 0.17, x1 = Lm.x[2] - Lm.len / 2 - 0.17;
    const seg = q === 0 ? 8 : 4;
    tube(m, [V(x0, yc, zc), V(x1, yc, zc)], 0.0125, seg, R.conduit);
    const xt = B.colX[1] + 0.1;
    tube(m, [V(xt, yc, zc), V(xt, yc, -hd + 0.07)], 0.0125, seg, R.conduit);
    if (q === 0) {
      rbox(m, 0.075, 0.045, 0.075, 0.006, R.jbox, T(xt, -t - 0.0225, zc), { seg: 1 });
      for (let x = x0 + 0.45; x < x1; x += 0.9) rbox(m, 0.016, 0.006, 0.06, 0.002, R.saddle, T(x, -t - 0.026, zc), { seg: 1 });
      for (const z of [zc - 0.3, -hd + 0.2]) rbox(m, 0.06, 0.006, 0.016, 0.002, R.saddle, T(xt, -t - 0.026, z), { seg: 1 });
    }
  }
  m.transform(0, M_ROOF);
  if (q < 2) {
    // the supply: down the back of the second column into the ground
    const xt = B.colX[1] + 0.1, zb = B.colZ - B.rCol - 0.016, seg = q === 0 ? 8 : 4;
    const top = soffitY(-hd + 0.07) - 0.013;
    const bend = new THREE.CatmullRomCurve3([V(xt, top, -hd + 0.07), V(xt, top - 0.02, -hd + 0.035), V(xt - 0.03, top - 0.09, zb), V(xt - 0.06, top - 0.2, zb)]).getPoints(q === 0 ? 8 : 3);
    tube(m, [...bend, V(xt - 0.06, 0.0, zb)], 0.0125, seg, R.conduit);
    if (q === 0) for (const y of [0.4, 1.4, 2.3]) rbox(m, 0.06, 0.016, 0.006, 0.002, R.saddle, T(xt - 0.06, y, zb - 0.012), { seg: 1 });
  }
  return m.build();
}

/** the diffusers of the light fittings: their own part, so the night state lights only them */
function lampDiffusers(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const B = BUSSTOP, Lm = B.lamps, t = B.roofT;
  const none: Rect = [0, 0, 8, 8];
  for (const cx of Lm.x) {
    const f = m.vertexCount;
    const sec = diffuserSection(q);
    extrudeX(m, () => sec, -Lm.len / 2 + 0.02, Lm.len / 2 - 0.02, none, 1);
    if (q > 0) {
      capX(m, sec, -Lm.len / 2 + 0.02, -1, none);
      capX(m, sec, Lm.len / 2 - 0.02, 1, none);
    }
    m.transform(f, T(cx, -t - 0.03, Lm.z));
  }
  m.transform(0, M_ROOF);
  return m.build();
}

// ---- benches: four aluminium slats on two box legs; arm hoops on the second ---------------------

function bench(m: Mesher, q: Q, x0: number, x1: number, arms: readonly number[], rect: Rect) {
  const R = BUSSTOP_RECTS, N = BUSSTOP.bench;
  const th = 0.03, sw = 0.088, gap = 0.012, top = N.top;
  const len = x1 - x0;
  if (q === 2) {
    rbox(m, len, th, N.w, 0.002, rect, T((x0 + x1) / 2, top - th / 2, N.z), { seg: 1 });
    return;
  }
  for (let i = 0; i < 4; i++) {
    const zc = N.z - N.w / 2 + sw / 2 + i * (sw + gap);
    const sub: Rect = [rect[0], rect[1] + (i / 4) * rect[3], rect[2], rect[3] / 4 - 1];
    const hz = sw / 2, hh = th / 2, r = 0.006;
    // clockwise seen from +x: the hollow slat's rounded section
    const prof: PPt[] = q === 0
      ? [[hz, -hh + r], [hz, hh - r], [hz - r * 0.3, hh - r * 0.3], [hz - r, hh], [-hz + r, hh], [-hz + r * 0.3, hh - r * 0.3], [-hz, hh - r], [-hz, -hh + r], [-hz + r * 0.3, -hh + r * 0.3], [-hz + r, -hh], [hz - r, -hh], [hz - r * 0.3, -hh + r * 0.3], [hz, -hh + r]]
      : boxSection(hz, hh);
    const f = m.vertexCount;
    extrudeX(m, () => prof, x0, x1, sub, 1);
    const capPts = q === 0 ? prof.slice(0, -1) : prof.slice(0, 4);
    capX(m, capPts, x0, -1, R.seatEnd);
    capX(m, capPts, x1, 1, R.seatEnd);
    m.transform(f, T(0, top - hh, zc));
  }
  for (const px of [x0 + 0.24, x1 - 0.24]) {
    const legTop = top - th - 0.012;
    // bearer under the slats, leg, base plate and its bolts
    rbox(m, 0.05, 0.012, N.w - 0.03, 0.002, R.bearer, T(px, top - th - 0.006, N.z), { seg: 1 });
    if (q === 0) rbox(m, 0.08, legTop - 0.008, 0.045, 0.004, R.seatLeg, T(px, 0.008 + (legTop - 0.008) / 2, N.z), { seg: 1 });
    else boxTube(m, px, N.z, 0.08, 0.045, 0.008, legTop, R.seatLeg);
    rbox(m, 0.16, 0.008, 0.2, 0.002, R.plate, T(px, 0.004, N.z), { seg: 1, noBottom: true });
    if (q === 0) {
      for (const bx of [-1, 1]) for (const bz of [-1, 1]) hexBolt(m, 0.017, 0.01, R.bolt, T(px + bx * 0.058, 0.008, N.z + bz * 0.075), { washer: 0.015, stud: 0.006 });
      // two screws up through the bearer into each slat
      for (let i = 0; i < 4; i++) hexBolt(m, 0.008, 0.004, R.bolt, RT(px + 0.015, top - th - 0.012, N.z - N.w / 2 + sw / 2 + i * (sw + gap), Math.PI, 0, 0), { q: 2 });
    }
  }
  for (const ax of arms) {
    // arm rest: a 25 mm round bar hoop standing 200 mm over the seat, front edge to back edge
    const hp: THREE.Vector3[] = [];
    const hh = 0.2, hr = 0.06, half = N.w / 2 - 0.03, ns = q === 0 ? 6 : 2, y0 = top - th - 0.01;
    hp.push(V(ax, y0, N.z + half));
    for (let i = 0; i <= ns; i++) { const a = (i / ns) * (Math.PI / 2); hp.push(V(ax, top + hh - hr + Math.sin(a) * hr, N.z + half - hr + Math.cos(a) * hr)); }
    for (let i = 0; i <= ns; i++) { const a = Math.PI / 2 + (i / ns) * (Math.PI / 2); hp.push(V(ax, top + hh - hr + Math.sin(a) * hr, N.z - half + hr + Math.cos(a) * hr)); }
    hp.push(V(ax, y0, N.z - half));
    sweepYZ(m, hp, roundSection(0.0125, q === 0 ? 10 : 5), R.hoop, { caps: false });
  }
}

function shelter(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = BUSSTOP_RECTS;
  const B = BUSSTOP;

  // ---- columns: 114 mm tube, a cone shroud over the base plate bolts, a cap plate under the roof ----
  B.colX.forEach((cx, ci) => {
    const top = soffitY(B.colZ) - 0.002;
    const seg = q === 0 ? 28 : q === 1 ? 10 : 6;
    lathe(m, [[B.rCol, 0], [B.rCol, top]], ci % 2 ? R.columnB : R.columnA, { seg, sub: 1, at: [cx, 0, B.colZ] });
    if (q === 2) return;
    lathe(m, [[B.rCol + 0.055, 0, 's'], [B.rCol + 0.055, 0.012], [B.rCol + 0.05, 0.02, 's'], [B.rCol + 0.012, 0.085], [B.rCol + 0.004, 0.1, 's'], [B.rCol + 0.0005, 0.103]], R.collar, { seg, sub: q === 0 ? 2 : 1, at: [cx, 0, B.colZ] });
    if (q === 0) {
      // the shroud is in two halves: a seam each side, and two grub screws
      for (const a of [0.6, 0.6 + Math.PI]) hexBolt(m, 0.008, 0.003, R.bolt, mul(T(cx, 0.05, B.colZ), new THREE.Matrix4().makeRotationY(a), RT(0, 0, B.rCol + 0.03, Math.PI / 2 - 0.5, 0, 0)), { q: 2 });
      rbox(m, 0.16, 0.012, 0.16, 0.002, R.cap, T(cx, top - 0.006, B.colZ), { seg: 1 });
    }
  });

  // ---- rear screens: framed bays, solid panel below the rail, glass above ----
  const S = B.screen;
  const bays = screenBays();
  const fz = B.colZ, fw = 0.045, fd = 0.04;
  bays.forEach(([x0, x1], bi) => {
    const P = [R.panel0, R.panel1, R.panel2][bi];
    const front: Rect = [P[0], P[1], P[2] / 2 - 1, P[3]], back: Rect = [P[0] + P[2] / 2 + 1, P[1], P[2] / 2 - 1, P[3]];
    if (q === 2) {
      m.quad(V(x0, S.y0, fz + 0.01), V(x1, S.y0, fz + 0.01), V(x1, S.yMid, fz + 0.01), V(x0, S.yMid, fz + 0.01), front);
      m.quad(V(x1, S.y0, fz - 0.01), V(x0, S.y0, fz - 0.01), V(x0, S.yMid, fz - 0.01), V(x1, S.yMid, fz - 0.01), back);
      return;
    }
    // rails (bottom, middle, top) and stiles
    for (const y of [S.y0, S.yMid, S.y1]) member(m, fd, fw, x1 - x0, R.frame, T(x0, y, fz), false);
    for (const x of [x0 + fw / 2, x1 - fw / 2]) member(m, fd, fw, S.y1 - S.y0 + fw, R.frame, mul(T(x, S.y0 - fw / 2, fz), UP), q === 0);
    // lower panel: a sheet set 8 mm back from the frame faces, both sides
    m.quad(V(x0 + fw, S.y0 + fw / 2, fz + 0.012), V(x1 - fw, S.y0 + fw / 2, fz + 0.012), V(x1 - fw, S.yMid - fw / 2, fz + 0.012), V(x0 + fw, S.yMid - fw / 2, fz + 0.012), front);
    m.quad(V(x1 - fw, S.y0 + fw / 2, fz - 0.012), V(x0 + fw, S.y0 + fw / 2, fz - 0.012), V(x0 + fw, S.yMid - fw / 2, fz - 0.012), V(x1 - fw, S.yMid - fw / 2, fz - 0.012), back);
    if (q === 0) {
      // fixing cleats to the columns (or the poster case), two each side, with a bolt
      for (const y of [S.y0 + 0.2, S.y1 - 0.2]) for (const [x, s] of [[x0, -1], [x1, 1]] as const) {
        rbox(m, 0.05, 0.05, 0.006, 0.001, R.clip, T(x + s * 0.022, y, fz + 0.023), { seg: 1 });
        hexBolt(m, 0.013, 0.007, R.bolt, RT(x + s * 0.03, y, fz + 0.026, Math.PI / 2, 0, 0), { washer: 0.011 });
      }
    }
  });
  // feet of the screens: a short leg under each stile
  if (q < 2) for (const [x0, x1] of bays) for (const x of [x0 + fw / 2, x1 - fw / 2]) member(m, fd, fw, S.y0 - fw / 2, R.leg, mul(T(x, 0, fz), UP), false);

  // ---- route panel case: a shallow glazed case hung on two flats between the middle and top rails ----
  {
    const I = B.info, ow = I.w + 0.07, oh = I.h + 0.07;
    if (q < 2) {
      rbox(m, ow, oh, 0.035, 0.006, R.infoCase, T(I.x, I.y, fz + 0.045), { seg: q === 0 ? 2 : 1 });
      for (const sx of [-1, 1]) member(m, 0.006, 0.04, S.y1 - S.yMid, R.flat, mul(T(I.x + sx * 0.2, S.yMid, fz + 0.024), UP), false);
      if (q === 0) {
        // door frame round the sheet, standing 5 mm proud, and two cam locks on its free side
        const bar = (ax: number, ay: number, bx: number, by: number) => rbox(m, bx - ax, by - ay, 0.008, 0.003, R.bar, T(I.x + (ax + bx) / 2, I.y + (ay + by) / 2, fz + 0.0665), { seg: 1 });
        bar(-ow / 2, I.h / 2, ow / 2, oh / 2); bar(-ow / 2, -oh / 2, ow / 2, -I.h / 2); bar(-ow / 2, -I.h / 2, -I.w / 2, I.h / 2); bar(I.w / 2, -I.h / 2, ow / 2, I.h / 2);
        for (const sy of [-0.25, 0.25]) {
          const g = m.vertexCount;
          lathe(m, [[0.009, 0, 's'], [0.009, 0.003], [0.006, 0.005, 's'], [0.0005, 0.005]], R.bolt, { seg: 12, sub: 1 });
          m.transform(g, RT(I.x + I.w / 2 + 0.018, I.y + sy, fz + 0.0705, Math.PI / 2, 0, 0));
        }
      }
    } else rbox(m, ow, oh, 0.035, 0.004, R.infoCase, T(I.x, I.y, fz + 0.045), { seg: 1 });
  }

  // ---- poster case: a double-sided light box on two legs ----
  {
    const A = B.ad, cy = (A.y0 + A.y1) / 2, h = A.y1 - A.y0;
    // body: faces and edges separately so the faces keep square texels
    const hw = A.w / 2, hz = A.d / 2;
    m.quad(V(A.x - hw, A.y0, fz + hz), V(A.x + hw, A.y0, fz + hz), V(A.x + hw, A.y1, fz + hz), V(A.x - hw, A.y1, fz + hz), R.adFace);
    m.quad(V(A.x + hw, A.y0, fz - hz), V(A.x - hw, A.y0, fz - hz), V(A.x - hw, A.y1, fz - hz), V(A.x + hw, A.y1, fz - hz), R.adFace);
    m.quad(V(A.x + hw, A.y0, fz + hz), V(A.x + hw, A.y0, fz - hz), V(A.x + hw, A.y1, fz - hz), V(A.x + hw, A.y1, fz + hz), R.adEdge);
    m.quad(V(A.x - hw, A.y0, fz - hz), V(A.x - hw, A.y0, fz + hz), V(A.x - hw, A.y1, fz + hz), V(A.x - hw, A.y1, fz - hz), R.adEdge);
    m.quad(V(A.x - hw, A.y1, fz + hz), V(A.x + hw, A.y1, fz + hz), V(A.x + hw, A.y1, fz - hz), V(A.x - hw, A.y1, fz - hz), R.cap);
    m.quad(V(A.x - hw, A.y0, fz - hz), V(A.x + hw, A.y0, fz - hz), V(A.x + hw, A.y0, fz + hz), V(A.x - hw, A.y0, fz + hz), R.cap);
    for (const sx of [-1, 1]) {
      if (q === 2) continue;
      member(m, 0.08, 0.08, A.y0, R.leg, mul(T(A.x + sx * (hw - 0.14), 0, fz), UP), false);
      rbox(m, 0.16, 0.01, 0.16, 0.002, R.plate, T(A.x + sx * (hw - 0.14), 0.005, fz), { seg: 1, noBottom: true });
      if (q === 0) for (const bx of [-1, 1]) for (const bz of [-1, 1]) hexBolt(m, 0.017, 0.01, R.bolt, T(A.x + sx * (hw - 0.14) + bx * 0.058, 0.01, fz + bz * 0.058), { washer: 0.015, stud: 0.008 });
    }
    if (q === 0) {
      // each face is a door: a raised frame 60 mm wide round the poster, two hinges, two cam locks
      for (const s of [1, -1]) {
        const z = fz + s * hz;
        const bar = (x0: number, y0: number, x1: number, y1: number) => rbox(m, x1 - x0, y1 - y0, 0.012, 0.004, R.bar, T(A.x + (x0 + x1) / 2, cy + (y0 + y1) / 2, z + s * 0.006), { seg: 1 });
        bar(-hw + 0.004, h / 2 - 0.064, hw - 0.004, h / 2 - 0.004);
        bar(-hw + 0.004, -h / 2 + 0.004, hw - 0.004, -h / 2 + 0.064);
        bar(-hw + 0.004, -h / 2 + 0.064, -hw + 0.064, h / 2 - 0.064);
        bar(hw - 0.064, -h / 2 + 0.064, hw - 0.004, h / 2 - 0.064);
        for (const y of [-0.6, 0.6]) {
          const f = m.vertexCount;
          lathe(m, [[0.009, -0.045, 's'], [0.009, 0.045, 's'], [0.0005, 0.045]], R.bolt, { seg: 10, sub: 1 });
          m.transform(f, T(A.x - s * (hw + 0.006), cy + y, z + s * 0.004));
          const g = m.vertexCount;
          lathe(m, [[0.011, 0, 's'], [0.011, 0.003], [0.008, 0.005, 's'], [0.0005, 0.005]], R.bolt, { seg: 12, sub: 1 });
          m.transform(g, RT(A.x + s * (hw - 0.034), cy + y * 1.2, z + s * 0.012, (s * Math.PI) / 2, 0, 0));
        }
      }
    }
  }

  // ---- benches (photographed: a flat seat on two legs, the second with arm rests) ----
  bench(m, q, B.bench.a[0], B.bench.a[1], [], R.seatA);
  bench(m, q, B.bench.b[0], B.bench.b[1], q === 2 ? [] : B.bench.arms, R.seatB);

  // ---- rain: a downpipe from the back gutter down the first column, two clips, a shoe ----
  if (q < 2) {
    const x = B.colX[0] - 0.012, z = B.colZ - B.rCol - 0.036, top = soffitY(B.colZ - 0.08);
    lathe(m, [[0.03, 0.12], [0.03, top]], R.downpipe, { seg: q === 0 ? 16 : 6, sub: 1, at: [x, 0, z] });
    if (q === 0) {
      const f = m.vertexCount;
      lathe(m, [[0.03, 0, 's'], [0.03, 0.09, 's'], [0.0005, 0.09]], R.downpipe, { seg: 16, sub: 1 });
      m.transform(f, RT(x, 0.12, z, -Math.PI / 2 - 0.9, 0, 0));
      for (const y of [0.7, 2.0]) rbox(m, 0.09, 0.03, 0.075, 0.003, R.clip, T(x, y, z + 0.006), { seg: 1 });
    }
  }
  return m.build();
}

/** metres of glass per repeat of the glass texture along the pane */
export const BUS_GLASS_PERIOD = 1.28;
function shelterGlass(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const B = BUSSTOP, S = B.screen, fz = B.colZ, fw = 0.045;
  for (const [x0, x1] of screenBays()) {
    const a = x0 + fw - 0.005, b = x1 - fw + 0.005, y0 = S.yMid + fw / 2 - 0.005, y1 = S.y1 - fw / 2 + 0.005;
    // 10 mm toughened glass: both faces (the edges are inside the frame). The texture repeats along
    // the pane every BUS_GLASS_PERIOD and spans its height once.
    const g = q === 2 ? 0 : 0.005;
    const r: Rect = [(a / BUS_GLASS_PERIOD) * 1024, 0, ((b - a) / BUS_GLASS_PERIOD) * 1024, 1024];
    m.quad(V(a, y0, fz + g), V(b, y0, fz + g), V(b, y1, fz + g), V(a, y1, fz + g), r);
    m.quad(V(b, y0, fz - g), V(a, y0, fz - g), V(a, y1, fz - g), V(b, y1, fz - g), [r[0] + r[2], 0, -r[2], 1024]);
  }
  return m.build();
}

// ---- the totem sign --------------------------------------------------------------------------------

/** Size of the printed sign face (m). The argument is kept for callers of the earlier pole sign. */
export function busSignFaceSize(_n?: number): [number, number] {
  return [TOTEM.bodyW, TOTEM.faceH];
}
const TO_STREET = new THREE.Matrix4().makeRotationY(Math.PI / 2); // built with its width along x, stands with its faces to +-x

function poleSign(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = BUSSTOP_RECTS;
  const K = TOTEM;
  const px = K.W / 2 - K.postW / 2;
  const bodyY0 = K.H - K.faceH - 0.005, caseY1 = K.caseY0 + K.caseH;
  for (const s of [-1, 1]) {
    if (q === 0) rbox(m, K.postW, K.H - 0.02, K.postD, 0.004, R.tpost, T(s * px, 0.02 + (K.H - 0.02) / 2, 0), { seg: 1 });
    else boxTube(m, s * px, 0, K.postW, K.postD, 0, K.H, R.tpost, R.cap);
    if (q < 2) {
      // domed round foot over the holding-down bolts
      lathe(m, [[0.092, 0, 's'], [0.092, 0.01], [0.086, 0.02], [0.066, 0.03], [0.05, 0.034, 's'], [0.045, 0.034]], R.tbase, { seg: q === 0 ? 28 : 10, sub: 1, at: [s * px, 0, 0] });
    }
  }
  // sign body between the posts (its two faces are printed quads), the reflector strip under it
  const bodyH = K.H - 0.005 - bodyY0;
  if (q === 0) rbox(m, K.bodyW, bodyH, K.bodyD, 0.002, R.tbody, T(0, bodyY0 + bodyH / 2, 0), { seg: 1 });
  else boxTube(m, 0, 0, K.bodyW, K.bodyD, bodyY0, K.H - 0.005, R.tbody, R.cap);
  if (q < 2) rbox(m, K.bodyW, K.stripH - 0.004, 0.022, 0.002, R.tstrip, T(0, caseY1 + K.stripH / 2, 0), { seg: 1 });
  // notice case in front of and behind the posts, the rail under it
  if (q === 0) rbox(m, K.caseW, K.caseH, K.caseD, 0.004, R.tcase, T(0, K.caseY0 + K.caseH / 2, 0), { seg: 1 });
  else boxTube(m, 0, 0, K.caseW, K.caseD, K.caseY0, caseY1, R.tcase, R.cap);
  if (q < 2) rbox(m, K.bodyW, K.railH - 0.006, 0.03, 0.003, R.bar, T(0, K.caseY0 - K.railH / 2, 0), { seg: 1 });
  if (q === 0) {
    for (const s of [1, -1]) {
      // door frame round the sheet, hinges on one side, two cam locks on the other
      const z = s * (K.caseD / 2 + 0.004), cy = K.caseY0 + K.caseH / 2;
      const bar = (ax: number, ay: number, bx: number, by: number) => rbox(m, bx - ax, by - ay, 0.008, 0.003, R.bar, T((ax + bx) / 2, cy + (ay + by) / 2, z), { seg: 1 });
      const hw = K.caseW / 2, hh = K.caseH / 2, ow = K.openW / 2, oh = K.openH / 2;
      bar(-hw, oh, hw, hh); bar(-hw, -hh, hw, -oh); bar(-hw, -oh, -ow, oh); bar(ow, -oh, hw, oh);
      for (const y of [-0.3, 0.3]) {
        const g = m.vertexCount;
        lathe(m, [[0.008, 0, 's'], [0.008, 0.003], [0.005, 0.005, 's'], [0.0005, 0.005]], R.bolt, { seg: 12, sub: 1 });
        m.transform(g, RT(s * (ow + 0.017), cy + y, z + s * 0.004, (s * Math.PI) / 2, 0, 0));
        const f = m.vertexCount;
        lathe(m, [[0.006, -0.03, 's'], [0.006, 0.03, 's'], [0.0005, 0.03]], R.bolt, { seg: 8, sub: 1 });
        m.transform(f, T(-s * (hw + 0.004), cy + y, s * (K.caseD / 2 + 0.002)));
      }
      // fixings of the sign plates: a screw near each corner of the body
      for (const sx of [-1, 1]) for (const fy of [0.02, 0.31, 0.6, 0.98]) hexBolt(m, 0.007, 0.002, R.bolt, RT(sx * (K.bodyW / 2 - 0.018), bodyY0 + bodyH * fy, s * (K.bodyD / 2), (s * Math.PI) / 2, 0, 0), { q: 2 });
    }
    // post caps and the holding-down bolts through each foot
    for (const s of [-1, 1]) {
      rbox(m, K.postW + 0.004, 0.006, K.postD + 0.004, 0.002, R.cap, T(s * px, K.H - 0.003, 0), { seg: 1 });
      for (const [bx, bz] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) hexBolt(m, 0.013, 0.007, R.bolt, T(s * px + bx * 0.068, 0.018 + (bz ? 0.004 : 0), bz * 0.068), { washer: 0.011 });
    }
  }
  m.transform(0, TO_STREET);
  return m.build();
}
function poleSignGlass(): THREE.BufferGeometry {
  const m = new Mesher();
  const K = TOTEM, z = K.caseD / 2 + 0.005, y0 = K.caseY0 + (K.caseH - K.openH) / 2 - 0.004, y1 = y0 + K.openH + 0.008, hw = K.openW / 2 + 0.004;
  const none: Rect = [0, 0, 8, 8];
  m.quad(V(-hw, y0, z), V(hw, y0, z), V(hw, y1, z), V(-hw, y1, z), none);
  m.quad(V(hw, y0, -z), V(-hw, y0, -z), V(-hw, y1, -z), V(hw, y1, -z), none);
  m.transform(0, TO_STREET);
  return m.build();
}

const cache = new Map<string, THREE.BufferGeometry>();
export type BusStopPart = 'shelter' | 'roof' | 'glass' | 'lamps' | 'sign' | 'signGlass';
export function busStopGeometry(part: BusStopPart, q: Q, _n = 6): THREE.BufferGeometry {
  const k = part + q;
  let g = cache.get(k);
  if (!g) cache.set(k, (g = part === 'shelter' ? shelter(q) : part === 'roof' ? roof(q) : part === 'glass' ? shelterGlass(q) : part === 'lamps' ? lampDiffusers(q) : part === 'sign' ? poleSign(q) : poleSignGlass()));
  return g;
}

// ---- materials ---------------------------------------------------------------------------------------

/** the one glass texture: frosted dots, edge tint, dust, wipe marks and fingerprints (rgb colour, a opacity) */
function glassTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  let s = 4711;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const id = g.createImageData(S, S);
  // v = 0 at the top of the pane (y = 2.18 m), 1 at the bottom (y = 1.07 m): 2.17 mm a texel down, 2.5 mm along
  const paneH = 1.115, mmX = (BUS_GLASS_PERIOD * 1000) / S, mmY = (paneH * 1000) / S;
  const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // a little tileable noise along x for dust
  const lat = Array.from({ length: 32 * 32 }, r);
  const noise = (u: number, v: number, n: number) => {
    const x = u * n, y = v * n, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const at = (i: number, j: number) => lat[(((j % n) + n) % n) * 32 + (((i % n) + n) % n)];
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
  };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      const hY = 2.1825 - v * paneH; // height above the paving
      // body: faint green-grey absorption; rain-carried dust thicker towards the bottom rail and under the top rail
      let a = 0.075, cr = 196, cg = 214, cb = 206;
      const dust = (0.35 + 0.65 * noise(u, v * 0.6, 16)) * (smooth(0.75, 1.0, v) * 0.16 + smooth(0.06, 0.0, v) * 0.07) + noise(u, v * 0.15, 32) * 0.035 * smooth(0.2, 1, v);
      // frosted manifestation dots: three staggered rows of 20 mm dots at 40 mm pitch, centred 1.5 m up
      let dot = 0;
      for (let row = 0; row < 3; row++) {
        const cy = 1.535 - row * 0.035;
        const dy = (hY - cy) * 1000;
        const pitch = 40, off = row % 2 ? 20 : 0;
        const dx = ((((x * mmX - off) % pitch) + pitch) % pitch) - pitch / 2;
        dot = Math.max(dot, smooth(10.5, 8.5, Math.hypot(dx, dy)));
      }
      // edge of the pane seen through its own thickness: a greener band 8 mm wide at top and bottom
      const edge = Math.max(smooth(8, 2, y * mmY), smooth(8, 2, (S - 1 - y) * mmY));
      a += dust;
      cr -= dust * 180; cg -= dust * 150; cb -= dust * 170;
      a = a + (0.86 - a) * dot;
      cr = cr + (236 - cr) * dot; cg = cg + (240 - cg) * dot; cb = cb + (238 - cb) * dot;
      a = a + (0.5 - a) * edge * 0.6;
      cr -= edge * 70; cb -= edge * 40;
      const i = (y * S + x) * 4;
      id.data[i] = cr; id.data[i + 1] = cg; id.data[i + 2] = cb; id.data[i + 3] = Math.max(0, Math.min(1, a)) * 255;
    }
  g.putImageData(id, 0, 0);
  // wipe arcs of a cleaner's cloth and palm and finger marks at hand height, all very faint
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    g.strokeStyle = `rgba(214,222,218,${0.01 + r() * 0.014})`;
    g.lineWidth = 14 + r() * 26;
    const cx = r() * S, cy = S * (0.25 + r() * 0.6), rad = 60 + r() * 120, a0 = r() * Math.PI * 2;
    for (const o of [-S, 0, S]) { g.beginPath(); g.arc(cx + o, cy, rad, a0, a0 + 0.6 + r() * 1.2); g.stroke(); }
  }
  for (let i = 0; i < 14; i++) {
    const cx = r() * S, cy = S * (0.38 + r() * 0.42);
    for (let f = 0; f < 4; f++) {
      g.fillStyle = `rgba(222,226,220,${0.02 + r() * 0.025})`;
      for (const o of [-S, 0, S]) { g.beginPath(); g.ellipse(cx + o + f * 7 + r() * 3, cy + (r() - 0.5) * 8, 2.6, 4.2, (r() - 0.5) * 0.6, 0, Math.PI * 2); g.fill(); }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  return t;
}

/**
 * Glass that reflects: the surface reflection (sky, street, lamps) is added at full strength for
 * the two faces of the pane instead of being faded with the opacity, and the pane hides what is
 * behind it by its opacity plus its Fresnel reflectance. With a map: its alpha is the opacity and
 * frosted (opaque) areas scatter.
 */
function glassMaterial(name: string, map: THREE.Texture | null): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: map ? '#ffffff' : '#c4d6ce', map, transparent: true, opacity: map ? 1 : 0.07, roughness: 0.05, metalness: 0, depthWrite: false, side: THREE.FrontSide });
  mat.name = name;
  mat.blending = THREE.CustomBlending;
  mat.blendSrc = THREE.OneFactor;
  mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  mat.blendSrcAlpha = THREE.OneFactor;
  mat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.62, smoothstep( 0.4, 0.8, diffuseColor.a ) );')
      .replace(
        '#include <opaque_fragment>',
        `float gNV = saturate( dot( normal, normalize( vViewPosition ) ) );
         float gF = min( 1.0, ( 0.04 + 0.96 * pow( 1.0 - gNV, 5.0 ) ) * 1.85 );
         float gA = diffuseColor.a;
         gl_FragColor = vec4( totalDiffuse * gA + totalSpecular * 1.85 + totalEmissiveRadiance, clamp( gA + gF * ( 1.0 - gA ), 0.0, 1.0 ) );`
      );
  };
  mat.customProgramCacheKey = () => 'obj-busglass';
  return mat;
}

let glassMat: THREE.MeshStandardMaterial | null = null;
let caseGlassMat: THREE.MeshStandardMaterial | null = null;
let lampMat: THREE.MeshStandardMaterial | null = null;
const mat = (q: Q) => objectMaterial({ set: 'busstop', finish: 'powder', level: q, detailStrength: 0.7, farRoughness: 0.55, farMetalness: 0.2 });
const roofMat = (q: Q) => objectMaterial({ set: 'busroof', finish: 'powder', level: q, detailStrength: 0.6, farRoughness: 0.6, farMetalness: 0.1 });

/** Emissive strength of the fittings' diffusers by night (above the bloom threshold) and by day. */
export const BUS_LAMP = { night: 3.0, day: 0.0, color: '#fff1d6' };

export function buildBusShelter(): DetailObject {
  glassMat ??= glassMaterial('obj:busstop:glass', glassTexture());
  if (!lampMat) {
    // opal polycarbonate, a little yellowed; hot when lit
    lampMat = new THREE.MeshStandardMaterial({ color: '#d8d4c4', roughness: 0.42, metalness: 0, emissive: BUS_LAMP.color, emissiveIntensity: BUS_LAMP.day });
    lampMat.name = 'obj:busstop:lamp';
  }
  const lod = (q: Q) => new ObjectLod([
    { name: 'busShelter', geometry: busStopGeometry('shelter', q), material: mat(q) },
    { name: 'busShelterRoof', geometry: busStopGeometry('roof', q), material: roofMat(q) },
    { name: 'busShelterLamp', geometry: busStopGeometry('lamps', q), material: lampMat!, castShadow: false },
    { name: 'busShelterGlass', geometry: busStopGeometry('glass', q), material: glassMat!, castShadow: false },
  ]);
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [22, 70], setNight(night) { lampMat!.emissiveIntensity = night ? BUS_LAMP.night : BUS_LAMP.day; } };
}
/** The totem sign. `_services` is kept for callers of the earlier pole sign; the totem's size does not depend on it. */
export function buildBusPoleSign(_services = 6): DetailObject {
  caseGlassMat ??= glassMaterial('obj:busstop:caseGlass', null);
  const lod = (q: Q) => new ObjectLod(q === 2
    ? [{ name: 'busPoleSign', geometry: busStopGeometry('sign', q), material: mat(q) }]
    : [{ name: 'busPoleSign', geometry: busStopGeometry('sign', q), material: mat(q) }, { name: 'busPoleSignGlass', geometry: busStopGeometry('signGlass', 0), material: caseGlassMat!, castShadow: false }]);
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [16, 55], setNight() {} };
}

/**
 * Optional real lights for the three fittings (the workshop uses them; in the game they belong in
 * the lamp-light pool, see the notes): point lights just under each diffuser, no shadows.
 */
export function buildBusStopLights(): { group: THREE.Group; setNight(night: boolean): void } {
  const group = new THREE.Group();
  const B = BUSSTOP;
  const lights = B.lamps.x.map((x) => {
    const l = new THREE.PointLight(BUS_LAMP.color, 0, 8, 1.7);
    l.position.set(x, soffitY(B.lamps.z) - 0.45, B.lamps.z);
    l.castShadow = false;
    group.add(l);
    return l;
  });
  return { group, setNight: (night) => lights.forEach((l) => (l.intensity = night ? 5 : 0)) };
}

export { buildBusStopFaces, drawBusInfoPanel, drawBusPoster, drawBusSignFace, drawBusNotices, busRoute, type BusStopInfo } from './busStopFaces';
