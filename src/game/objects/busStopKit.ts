import * as THREE from 'three';
import { hexBolt, lathe, Mesher, ObjectLod, rbox, roundSection, RT, sweepYZ, T, type DetailObject, type Rect } from './kit';
import { capX, extrudeX, flatTop, V, type PPt } from './kitGround';
import { objectMaterial } from './materials';

/**
 * Bus stop: cantilever shelter, bench, pole sign and the cases for the route panel and the poster.
 * Notes and sources: docs/objects/notes/busStop.md. The envelope is the game's existing shelter
 * (src/game/busStop.ts): 9 m long, four rear columns at x = +-1.3 and +-3.9, z = -1.25, roof edge
 * 2.8 m at the back rising to 2.95 m at the front, poster case at x = 3.35, route panel at
 * x = -3.2, bench centred on x = -1.2, pole at (4.95, 1.1).
 * Local frame: +x along the road, +z towards the road, paving at y = 0.
 *
 * What the two photographs that show a shelter (docs/objects/notes/busStop.md) decided: a flat
 * roof of grey sheets with raised seams along its length and a plain fascia, round grey columns with a foot
 * shroud, a framed screen with a solid lower panel and glass above, a plank seat on round posts.
 * The pole sign, the route panel and the poster case are in no photograph: their construction is
 * generic and their faces repeat what the game already drew.
 *
 * Triangles (measured, LOD 0 / 1 / 2): shelter 18,086 / 2,392 / 304 plus 12 for its glass at every
 * level; pole sign with six service plates 2,822 / 182 / 24; the five printed faces 10.
 * Textures: busstop_a / _n / _o at 1024 and the shared powder-coat detail tile (4 samplers at
 * close range); the glass has none; the three printed faces are one canvas texture each (1 sampler).
 */
export const BUSSTOP_RECTS = {
  roofTop: [0, 0, 150, 540],
  soffit: [154, 0, 150, 540],
  column: [308, 0, 96, 540],
  pole: [408, 0, 64, 540],
  downpipe: [476, 0, 40, 540],
  panel: [520, 0, 500, 190],
  arm: [520, 194, 500, 100],
  fascia: [520, 298, 150, 90],
  frame: [674, 298, 346, 40],
  seam: [674, 342, 346, 24],
  flat: [674, 370, 346, 18],
  seat: [0, 544, 720, 190],
  seatEnd: [724, 544, 60, 60],
  adFace: [0, 738, 190, 286],
  adEdge: [194, 738, 60, 286],
  post: [258, 738, 80, 150],
  plate: [342, 738, 100, 100],
  bolt: [446, 738, 64, 64],
  hoop: [258, 892, 250, 30],
  collar: [258, 926, 120, 60],
  signEdge: [514, 738, 60, 286],
  signFace: [578, 738, 130, 286],
  infoCase: [712, 738, 200, 150],
  cap: [916, 738, 100, 100],
  leg: [916, 842, 100, 180],
  clip: [788, 544, 120, 60],
  armPlate: [912, 544, 100, 100],
} satisfies Record<string, Rect>;

export const BUSSTOP = {
  L: 9, depth: 2.7, roofT: 0.14, yBack: 2.8, yFront: 2.95, colX: [-3.9, -1.3, 1.3, 3.9] as const, colZ: -1.25, rCol: 0.057,
  screen: { y0: 0.25, yMid: 1.05, y1: 2.2 }, ad: { x: 3.35, w: 1.25, y0: 0.3, y1: 2.2, d: 0.14 }, info: { x: -3.2, y: 1.55, w: 1.0, h: 0.75 },
  bench: { x: -1.2, z: -0.95, len: 3.6, w: 0.42, top: 0.47, posts: [-2.9, -1.2, 0.5] as const }, pole: { x: 4.95, z: 1.1, h: 3.3, r: 0.038, top: 3.2, w: 0.56, d: 0.09 },
};
type Q = 0 | 1 | 2;

const slope = Math.atan2(BUSSTOP.yFront - BUSSTOP.yBack, 2.5);
/** roof frame: origin on the top sheet above z = 0, tilted up towards the road */
const M_ROOF = new THREE.Matrix4().makeTranslation(0, (BUSSTOP.yBack + BUSSTOP.yFront) / 2 + 0.07, 0).multiply(new THREE.Matrix4().makeRotationX(-slope));
const ALONG_Z = new THREE.Matrix4().makeRotationY(-Math.PI / 2); // a member built along x now runs along +z
const UP = new THREE.Matrix4().makeRotationZ(Math.PI / 2); // ... or straight up

/** rectangular section in (z, y), outside out for extrudeX; hz, hh half sizes, centred */
const boxSection = (hz: number, hh: number): PPt[] => [[hz, -hh], [hz, hh, 's'], [-hz, hh, 's'], [-hz, -hh, 's'], [hz, -hh, 's']];

/** A straight member of rectangular section (w across, h deep), built along x from 0 to len, then moved by M. */
function member(m: Mesher, w: number, h: number, len: number, rect: Rect, M: THREE.Matrix4, caps = true) {
  const from = m.vertexCount;
  const sec = boxSection(w / 2, h / 2);
  extrudeX(m, () => sec, 0, len, rect, 1);
  if (caps) {
    capX(m, sec.slice(0, 4), 0, -1, BUSSTOP_RECTS.bolt);
    capX(m, sec.slice(0, 4), len, 1, BUSSTOP_RECTS.bolt);
  }
  m.transform(from, M);
}
const mul = (...ms: THREE.Matrix4[]) => ms.reduce((a, b) => a.clone().multiply(b));

function shelter(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = BUSSTOP_RECTS;
  const B = BUSSTOP;
  const hd = B.depth / 2, t = B.roofT;
  const soffitY = (z: number) => (B.yBack + B.yFront) / 2 + 0.07 + z * Math.tan(slope) - t / Math.cos(slope);

  // ---- roof: sheets running the length of the shelter with raised seams between (the atlas holds
  // one 750 mm length of it, repeated twelve times), a soffit, a fascia all round ----
  const N = 12, pw = B.L / N;
  let from = m.vertexCount;
  if (q === 2) {
    rbox(m, B.L, t, B.depth, 0.004, R.fascia, T(0, -t / 2, 0), { seg: 1 });
  } else {
    for (let i = 0; i < N; i++) {
      const x0 = -B.L / 2 + i * pw, x1 = x0 + pw;
      flatTop(m, x0, -hd + 0.02, x1, hd - 0.02, 0, R.roofTop);
      // soffit, facing down
      m.quad(V(x0, -t, -hd + 0.02), V(x1, -t, -hd + 0.02), V(x1, -t, hd - 0.02), V(x0, -t, hd - 0.02), R.soffit);
      // batten seams along the length of the roof, 540 mm apart: a capped upstand 28 mm wide, 22 mm high
      for (const zs of [-0.81, -0.27, 0.27, 0.81]) {
        const f = m.vertexCount;
        extrudeX(m, () => (q === 0 ? [[0.014, 0], [0.014, 0.018, 's'], [0.009, 0.022, 's'], [-0.009, 0.022, 's'], [-0.014, 0.018, 's'], [-0.014, 0]] : [[0.014, 0], [0.014, 0.022, 's'], [-0.014, 0.022, 's'], [-0.014, 0]]), 0, pw, R.seam, 1);
        m.transform(f, T(x0, 0, zs));
      }
      // fascia front and back: a face with a drip lip under it and a capping on top
      for (const s of [1, -1]) {
        const f = m.vertexCount;
        const prof: PPt[] = q === 0
          ? [[0.012, -t - 0.012], [0.02, -t - 0.012, 's'], [0.02, 0.012, 's'], [0.014, 0.018, 's'], [-0.02, 0.018, 's'], [-0.02, 0]]
          : [[0.02, -t - 0.012], [0.02, 0.018, 's'], [-0.02, 0.018]];
        extrudeX(m, () => prof, 0, pw, R.fascia, 1);
        m.transform(f, mul(T(s > 0 ? x0 : x1, 0, s * (hd - 0.02)), new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI)));
      }
    }
    // end fascias, in four lengths each so they share the same texels
    for (const s of [1, -1]) for (let k = 0; k < 4; k++) {
      const f = m.vertexCount, len = (B.depth - 0.04) / 4;
      const prof: PPt[] = [[0.02, -t - 0.012], [0.02, 0.018, 's'], [-0.02, 0.018]];
      extrudeX(m, () => prof, 0, len, R.fascia, 1);
      // outside faces +x at the +x end
      m.transform(f, mul(T(s * (B.L / 2), 0, s > 0 ? hd - 0.02 - k * len : -hd + 0.02 + k * len), new THREE.Matrix4().makeRotationY(s > 0 ? Math.PI / 2 : -Math.PI / 2)));
    }
  }
  // ---- cantilever arms under the soffit: tapered boxes from each column to the front edge ----
  for (const cx of B.colX) {
    const len = 2.42, f = m.vertexCount;
    const dep = (u: number) => 0.24 + (0.09 - 0.24) * u;
    if (q === 2) continue;
    extrudeX(m, (u) => { const d = dep(u); return [[0.035, -d], [0.035, 0, 's'], [-0.035, 0, 's'], [-0.035, -d, 's'], [0.035, -d, 's']]; }, 0, len, R.arm, q === 0 ? 2 : 1);
    capX(m, [[0.035, -0.09], [0.035, 0], [-0.035, 0], [-0.035, -0.09]], len, 1, R.bolt);
    m.transform(f, mul(T(cx, -t, B.colZ + B.rCol + 0.012), ALONG_Z));
    if (q === 0) {
      // end plate against the column cleat, four bolts
      rbox(m, 0.13, 0.3, 0.012, 0.002, R.armPlate, T(cx, -t - 0.13, B.colZ + B.rCol + 0.006), { seg: 1 });
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) hexBolt(m, 0.024, 0.014, R.bolt, RT(cx + sx * 0.048, -t - 0.13 + sy * 0.11, B.colZ + B.rCol + 0.012, Math.PI / 2, 0, 0), { washer: 0.02 });
    }
  }
  m.transform(from, M_ROOF);

  // ---- columns: 114 mm tube, a cone shroud over the base plate bolts, a cap plate under the roof ----
  // (the free-standing inner column last: the four share their texels, and the bake keeps the last)
  for (const cx of [B.colX[3], B.colX[0], B.colX[2], B.colX[1]]) {
    const top = soffitY(B.colZ) - 0.002;
    const seg = q === 0 ? 28 : q === 1 ? 10 : 6;
    lathe(m, [[B.rCol, 0], [B.rCol, top]], R.column, { seg, sub: 1, at: [cx, 0, B.colZ] });
    if (q === 2) continue;
    lathe(m, [[B.rCol + 0.055, 0, 's'], [B.rCol + 0.055, 0.012], [B.rCol + 0.05, 0.02, 's'], [B.rCol + 0.012, 0.085], [B.rCol + 0.004, 0.1, 's'], [B.rCol + 0.0005, 0.103]], R.collar, { seg, sub: q === 0 ? 2 : 1, at: [cx, 0, B.colZ] });
    if (q === 0) {
      // the shroud is in two halves: a seam each side, and two grub screws
      for (const a of [0.6, 0.6 + Math.PI]) hexBolt(m, 0.008, 0.003, R.bolt, mul(T(cx, 0.05, B.colZ), new THREE.Matrix4().makeRotationY(a), RT(0, 0, B.rCol + 0.03, Math.PI / 2 - 0.5, 0, 0)), { q: 2 });
      rbox(m, 0.16, 0.012, 0.16, 0.002, R.cap, T(cx, top - 0.006, B.colZ), { seg: 1 });
    }
  }

  // ---- rear screens: framed bays, solid panel below the rail, glass above ----
  const S = B.screen;
  const bays: [number, number][] = [[B.colX[0] + 0.09, B.colX[1] - 0.09], [B.colX[1] + 0.09, B.colX[2] - 0.09], [B.colX[2] + 0.09, B.ad.x - B.ad.w / 2 - 0.02]];
  const fz = B.colZ, fw = 0.045, fd = 0.04;
  for (const [x0, x1] of bays) {
    if (q === 2) {
      m.quad(V(x0, S.y0, fz + 0.01), V(x1, S.y0, fz + 0.01), V(x1, S.yMid, fz + 0.01), V(x0, S.yMid, fz + 0.01), R.panel);
      m.quad(V(x1, S.y0, fz - 0.01), V(x0, S.y0, fz - 0.01), V(x0, S.yMid, fz - 0.01), V(x1, S.yMid, fz - 0.01), R.panel);
      continue;
    }
    // rails (bottom, middle, top) and stiles
    for (const y of [S.y0, S.yMid, S.y1]) member(m, fd, fw, x1 - x0, R.frame, T(x0, y, fz), false);
    for (const x of [x0 + fw / 2, x1 - fw / 2]) member(m, fd, fw, S.y1 - S.y0 + fw, R.frame, mul(T(x, S.y0 - fw / 2, fz), UP), q === 0);
    // lower panel: a sheet set 8 mm back from the frame faces, both sides
    m.quad(V(x0 + fw, S.y0 + fw / 2, fz + 0.012), V(x1 - fw, S.y0 + fw / 2, fz + 0.012), V(x1 - fw, S.yMid - fw / 2, fz + 0.012), V(x0 + fw, S.yMid - fw / 2, fz + 0.012), R.panel);
    m.quad(V(x1 - fw, S.y0 + fw / 2, fz - 0.012), V(x0 + fw, S.y0 + fw / 2, fz - 0.012), V(x0 + fw, S.yMid - fw / 2, fz - 0.012), V(x1 - fw, S.yMid - fw / 2, fz - 0.012), R.panel);
    if (q === 0) {
      // fixing cleats to the columns (or the poster case), two each side, with a bolt
      for (const y of [S.y0 + 0.2, S.y1 - 0.2]) for (const [x, s] of [[x0, -1], [x1, 1]] as const) {
        rbox(m, 0.05, 0.05, 0.006, 0.001, R.clip, T(x + s * 0.022, y, fz + 0.023), { seg: 1 });
        hexBolt(m, 0.013, 0.007, R.bolt, RT(x + s * 0.03, y, fz + 0.026, Math.PI / 2, 0, 0), { washer: 0.011 });
      }
    }
  }
  // feet of the screens: a short leg under each stile
  if (q < 2) for (const [x0, x1] of bays) for (const x of [x0 + fw / 2, x1 - fw / 2]) member(m, fd, fw, S.y0 - fw / 2, R.leg, mul(T(x, 0, fz), UP), false);

  // ---- route panel case, hung on two flats between the middle and top rails ----
  {
    const I = B.info;
    if (q < 2) {
      rbox(m, I.w + 0.05, I.h + 0.05, 0.035, 0.006, R.infoCase, T(I.x, I.y, fz + 0.045), { seg: q === 0 ? 2 : 1 });
      for (const sx of [-1, 1]) member(m, 0.006, 0.04, S.y1 - S.yMid, R.flat, mul(T(I.x + sx * 0.3, S.yMid, fz + 0.024), UP), false);
      if (q === 0) for (const sx of [-1, 1]) for (const sy of [-1, 1]) hexBolt(m, 0.008, 0.003, R.bolt, RT(I.x + sx * (I.w / 2 + 0.012), I.y + sy * (I.h / 2 + 0.012), fz + 0.0625, Math.PI / 2, 0, 0), { q: 2 });
    } else rbox(m, I.w + 0.05, I.h + 0.05, 0.035, 0.004, R.infoCase, T(I.x, I.y, fz + 0.045), { seg: 1 });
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
        const bar = (x0: number, y0: number, x1: number, y1: number) => rbox(m, x1 - x0, y1 - y0, 0.012, 0.004, R.frame, T(A.x + (x0 + x1) / 2, cy + (y0 + y1) / 2, z + s * 0.006), { seg: 1 });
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

  // ---- bench: a plank with rolled edges on three round posts, a hoop divider over each ----
  {
    const N2 = B.bench, hw = N2.w / 2, th = 0.045, r = th / 2;
    const prof: PPt[] = [];
    // clockwise seen from +x: front (road) edge bottom, round the nose, over the top, round the back, underneath
    const arc = (cz: number, a0: number, a1: number, n: number) => { for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; prof.push([cz + Math.cos(a) * r, Math.sin(a) * r]); } };
    const n = q === 0 ? 6 : q === 1 ? 2 : 1;
    arc(hw - r, -Math.PI / 2, Math.PI / 2, n);
    arc(-hw + r, Math.PI / 2, (3 * Math.PI) / 2, n);
    prof.push([hw - r, -r]);
    const f = m.vertexCount;
    extrudeX(m, () => prof, -N2.len / 2, N2.len / 2, R.seat, 1);
    capX(m, prof.slice(0, -1), -N2.len / 2, -1, R.seatEnd);
    capX(m, prof.slice(0, -1), N2.len / 2, 1, R.seatEnd);
    m.transform(f, T(N2.x, N2.top - r, N2.z));
    for (const px of N2.posts) {
      if (q === 2) continue;
      const seg = q === 0 ? 20 : 8;
      lathe(m, [[0.038, 0.008], [0.038, N2.top - th - 0.008]], R.post, { seg, sub: 1, at: [px, 0, N2.z] });
      rbox(m, 0.18, 0.008, 0.18, 0.002, R.plate, T(px, 0.004, N2.z), { seg: 1, noBottom: true });
      rbox(m, 0.14, 0.008, 0.3, 0.002, R.plate, T(px, N2.top - th - 0.004, N2.z), { seg: 1 });
      if (q === 0) {
        for (const bx of [-1, 1]) for (const bz of [-1, 1]) hexBolt(m, 0.017, 0.01, R.bolt, T(px + bx * 0.065, 0.008, N2.z + bz * 0.065), { washer: 0.015, stud: 0.006 });
        for (const bz of [-1, 1]) hexBolt(m, 0.013, 0.007, R.bolt, RT(px + 0.045, N2.top - th - 0.008, N2.z + bz * 0.11, Math.PI, 0, 0), { washer: 0.011 });
      }
      // divider: a 25 mm round bar hoop standing 190 mm over the seat
      const hp: THREE.Vector3[] = [];
      const hh = 0.19, hr = 0.06, half = 0.15, ns = q === 0 ? 6 : 2;
      hp.push(V(px, N2.top - 0.004, N2.z + half));
      for (let i = 0; i <= ns; i++) { const a = (i / ns) * (Math.PI / 2); hp.push(V(px, N2.top + hh - hr + Math.sin(a) * hr, N2.z + half - hr + Math.cos(a) * hr)); }
      for (let i = 0; i <= ns; i++) { const a = Math.PI / 2 + (i / ns) * (Math.PI / 2); hp.push(V(px, N2.top + hh - hr + Math.sin(a) * hr, N2.z - half + hr + Math.cos(a) * hr)); }
      hp.push(V(px, N2.top - 0.004, N2.z - half));
      sweepYZ(m, hp, roundSection(0.0125, q === 0 ? 10 : 5), R.hoop, { caps: false });
    }
  }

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

function shelterGlass(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const B = BUSSTOP, S = B.screen, fz = B.colZ, fw = 0.045;
  const bays: [number, number][] = [[B.colX[0] + 0.09, B.colX[1] - 0.09], [B.colX[1] + 0.09, B.colX[2] - 0.09], [B.colX[2] + 0.09, B.ad.x - B.ad.w / 2 - 0.02]];
  for (const [x0, x1] of bays) {
    const a = x0 + fw - 0.005, b = x1 - fw + 0.005, y0 = S.yMid + fw / 2 - 0.005, y1 = S.y1 - fw / 2 + 0.005;
    // 10 mm toughened glass: both faces (the edges are inside the frame)
    const g = q === 2 ? 0 : 0.005;
    m.quad(V(a, y0, fz + g), V(b, y0, fz + g), V(b, y1, fz + g), V(a, y1, fz + g), [0, 0, 8, 8]);
    m.quad(V(b, y0, fz - g), V(a, y0, fz - g), V(a, y1, fz - g), V(b, y1, fz - g), [0, 0, 8, 8]);
  }
  return m.build();
}

/** Pole sign: pole on a bolted flange, a double-sided sign box clamped round it. n: number of service plates. */
export function busSignFaceSize(n: number): [number, number] {
  return [0.55, ((256 + n * 56) / 256) * 0.55];
}
function poleSign(q: Q, n: number): THREE.BufferGeometry {
  const m = new Mesher();
  const R = BUSSTOP_RECTS;
  const P = BUSSTOP.pole;
  const [, fh] = busSignFaceSize(n);
  const seg = q === 0 ? 24 : q === 1 ? 10 : 6;
  lathe(m, q === 2 ? [[P.r, 0], [P.r, P.h]] : [[P.r, 0.01], [P.r, P.h - 0.004, 's'], [P.r - 0.004, P.h + 0.006], [P.r * 0.55, P.h + 0.016], [0.0005, P.h + 0.019]], R.pole, { seg, sub: q === 0 ? 2 : 1 });
  // sign box: two faces and an edge strip all round
  const hw = P.w / 2, hz = P.d / 2, y1 = P.top + 0.02, y0 = P.top - fh - 0.02;
  m.quad(V(-hw, y0, hz), V(hw, y0, hz), V(hw, y1, hz), V(-hw, y1, hz), R.signFace);
  m.quad(V(hw, y0, -hz), V(-hw, y0, -hz), V(-hw, y1, -hz), V(hw, y1, -hz), R.signFace);
  m.quad(V(hw, y0, hz), V(hw, y0, -hz), V(hw, y1, -hz), V(hw, y1, hz), R.signEdge);
  m.quad(V(-hw, y0, -hz), V(-hw, y0, hz), V(-hw, y1, hz), V(-hw, y1, -hz), R.signEdge);
  m.quad(V(-hw, y1, hz), V(hw, y1, hz), V(hw, y1, -hz), V(-hw, y1, -hz), R.cap);
  m.quad(V(-hw, y0, -hz), V(hw, y0, -hz), V(hw, y0, hz), V(-hw, y0, hz), R.cap);
  if (q === 2) return m.build();
  // flange, weld, bolts
  rbox(m, 0.2, 0.012, 0.2, 0.002, R.plate, T(0, 0.006, 0), { seg: 1, noBottom: true });
  if (q === 0) {
    lathe(m, [[P.r + 0.008, 0.012, 's'], [P.r + 0.006, 0.016], [P.r + 0.0005, 0.021]], R.collar, { seg, sub: 1, radial: (a, _y, r) => r + 0.0009 * Math.sin(a * 37) });
    for (const bx of [-1, 1]) for (const bz of [-1, 1]) hexBolt(m, 0.019, 0.011, R.bolt, RT(bx * 0.072, 0.012, bz * 0.072, 0, 0.4, 0), { washer: 0.017, stud: 0.01 });
    // a raised rim round each face (the printed sheet sits inside it) and the rivets of the edge strip
    for (const s of [1, -1]) {
      const bar = (x0: number, yy0: number, x1: number, yy1: number) => rbox(m, x1 - x0, yy1 - yy0, 0.004, 0.0015, R.frame, T((x0 + x1) / 2, (yy0 + yy1) / 2, s * (hz + 0.002)), { seg: 1 });
      bar(-hw, y1 - 0.016, hw, y1); bar(-hw, y0, hw, y0 + 0.016); bar(-hw, y0 + 0.016, -hw + 0.016, y1 - 0.016); bar(hw - 0.016, y0 + 0.016, hw, y1 - 0.016);
    }
    for (const sx of [-1, 1]) for (let k = 0; k < 5; k++) {
      const f = m.vertexCount;
      lathe(m, [[0.004, 0, 's'], [0.0035, 0.0012], [0.0005, 0.002]], R.bolt, { seg: 8, sub: 1 });
      m.transform(f, RT(sx * hw, y0 + 0.04 + (k / 4) * (y1 - y0 - 0.08), 0.02, 0, 0, (-sx * Math.PI) / 2));
    }
    // pole clamps showing under the box: a saddle band with its bolt
    const f = m.vertexCount;
    lathe(m, [[P.r + 0.0005, -0.015, 's'], [P.r + 0.003, -0.014, 's'], [P.r + 0.003, 0.014, 's'], [P.r + 0.0005, 0.015]], R.clip, { seg, sub: 1 });
    m.transform(f, T(0, y0 - 0.03, 0));
    hexBolt(m, 0.013, 0.007, R.bolt, RT(P.r + 0.003, y0 - 0.03, 0, 0, 0, -Math.PI / 2), { washer: 0.011, stud: 0.006 });
  }
  return m.build();
}

const cache = new Map<string, THREE.BufferGeometry>();
export function busStopGeometry(part: 'shelter' | 'glass' | 'sign', q: Q, n = 6): THREE.BufferGeometry {
  const k = part + q + (part === 'sign' ? n : '');
  let g = cache.get(k);
  if (!g) cache.set(k, (g = part === 'shelter' ? shelter(q) : part === 'glass' ? shelterGlass(q) : poleSign(q, n)));
  return g;
}

let glassMat: THREE.MeshStandardMaterial | null = null;
const mat = (q: Q) => objectMaterial({ set: 'busstop', finish: 'powder', level: q, detailStrength: 0.7, farRoughness: 0.55, farMetalness: 0.2 });
export function buildBusShelter(): DetailObject {
  glassMat ??= new THREE.MeshStandardMaterial({ color: '#c9dadb', transparent: true, opacity: 0.3, roughness: 0.06, metalness: 0, depthWrite: false, side: THREE.FrontSide });
  glassMat.name = 'obj:busstop:glass';
  const lod = (q: Q) => new ObjectLod([
    { name: 'busShelter', geometry: busStopGeometry('shelter', q), material: mat(q) },
    { name: 'busShelterGlass', geometry: busStopGeometry('glass', q), material: glassMat!, castShadow: false },
  ]);
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [22, 70], setNight() {} };
}
export function buildBusPoleSign(services = 6): DetailObject {
  const lod = (q: Q) => new ObjectLod([{ name: 'busPoleSign', geometry: busStopGeometry('sign', q, services), material: mat(q) }]);
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [16, 55], setNight() {} };
}

// ---- printed faces (drawn per stop at run time; the same content the game's shelter already shows) ----

export interface BusStopInfo { code: string; name: string; services: string[] }
type G2 = CanvasRenderingContext2D;
const FONT = '"Helvetica Neue", Arial, "DejaVu Sans", sans-serif';

/** pole sign face: bus pictogram, stop code, stop name, one plate per service */
export function drawBusSignFace(g: G2, info: BusStopInfo, k = 2) {
  const W = 256 * k, n = info.services.length, H = (256 + n * 56) * k;
  g.fillStyle = '#f7f7f4';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#1f2a44';
  g.fillRect(0, 0, W, 96 * k);
  // bus pictogram: body, two windows, wheels
  g.fillStyle = '#ffffff';
  g.beginPath(); g.roundRect(70 * k, 18 * k, 116 * k, 56 * k, 8 * k); g.fill();
  g.fillStyle = '#1f2a44';
  g.fillRect(80 * k, 26 * k, 44 * k, 22 * k);
  g.fillRect(132 * k, 26 * k, 44 * k, 22 * k);
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(92 * k, 78 * k, 9 * k, 0, Math.PI * 2); g.arc(164 * k, 78 * k, 9 * k, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1f2a44';
  g.textAlign = 'center';
  g.font = `bold ${56 * k}px ${FONT}`;
  g.fillText(info.code, W / 2, 160 * k);
  g.font = `bold ${24 * k}px ${FONT}`;
  g.fillText(info.name, W / 2, 205 * k, 240 * k);
  info.services.forEach((s, i) => {
    g.fillStyle = '#20242a';
    g.beginPath(); g.roundRect(28 * k, (236 + i * 56) * k, 200 * k, 46 * k, 5 * k); g.fill();
    g.fillStyle = '#ffffff';
    g.font = `bold ${36 * k}px ${FONT}`;
    g.fillText(s, W / 2, (272 + i * 56) * k);
  });
}

/** route panel behind the bench: stop code and name, then each service with the districts it serves */
export function drawBusInfoPanel(g: G2, info: BusStopInfo, k = 4) {
  const W = 256 * k, H = 192 * k;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#1f2a44';
  g.fillRect(0, 0, W, 30 * k);
  g.fillStyle = '#fff';
  g.textAlign = 'left';
  g.font = `bold ${15 * k}px ${FONT}`;
  g.fillText(`${info.code}  ${info.name}`, 8 * k, 21 * k);
  info.services.forEach((s, i) => {
    g.fillStyle = '#1f2a44';
    g.beginPath(); g.roundRect(8 * k, (38 + i * 25) * k, 40 * k, 20 * k, 3 * k); g.fill();
    g.fillStyle = '#fff';
    g.font = `bold ${14 * k}px ${FONT}`;
    g.fillText(s, 14 * k, (53 + i * 25) * k);
    g.fillStyle = '#333';
    g.font = `${11 * k}px ${FONT}`;
    g.fillText('Chinatown · Outram · Tanjong Pagar', 56 * k, (52 + i * 25) * k);
    g.fillStyle = '#d5d8dc';
    g.fillRect(8 * k, (60.5 + i * 25) * k, 240 * k, 0.5 * k);
  });
}

/** the public-service poster of the light box (tray return), as the game's shelter shows it */
export function drawBusPoster(g: G2, k = 3) {
  const W = 256 * k, H = 384 * k;
  g.fillStyle = '#f4f6f2';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#0d6b4a';
  g.fillRect(0, 0, W, 96 * k);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.font = `bold ${26 * k}px ${FONT}`;
  g.fillText('Return your tray', W / 2, 42 * k);
  g.font = `${18 * k}px ${FONT}`;
  g.fillText('Keep our tables clean', W / 2, 74 * k);
  g.fillStyle = '#1f73b7';
  g.fillRect(48 * k, 214 * k, 160 * k, 16 * k);
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#1b2a36';
  g.lineWidth = 4 * k;
  g.beginPath(); g.arc(104 * k, 196 * k, 30 * k, 0, Math.PI); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(74 * k, 196 * k); g.lineTo(134 * k, 196 * k); g.stroke();
  g.fillRect(150 * k, 160 * k, 34 * k, 50 * k); g.strokeRect(150 * k, 160 * k, 34 * k, 50 * k);
  g.strokeStyle = '#0d6b4a'; g.lineWidth = 8 * k;
  g.beginPath(); g.moveTo(W / 2, 246 * k); g.lineTo(W / 2, 286 * k); g.stroke();
  g.fillStyle = '#0d6b4a';
  g.beginPath(); g.moveTo(112 * k, 282 * k); g.lineTo(144 * k, 282 * k); g.lineTo(W / 2, 300 * k); g.fill();
  g.fillStyle = '#1b2a36';
  g.font = `bold ${22 * k}px "Noto Sans CJK SC", "PingFang SC", "Hiragino Sans GB", sans-serif`;
  g.fillText('请归还托盘', W / 2, 332 * k);
  g.font = `${13 * k}px ${FONT}`;
  g.fillText('Kembalikan dulang anda', W / 2, 356 * k);
  g.font = `${13 * k}px "Noto Sans Tamil", ${FONT}`;
  g.fillText('உங்கள் தட்டை திருப்பி வைக்கவும்', W / 2, 374 * k);
}

function faceTexture(w: number, h: number, draw: (g: G2) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  // a printed sheet out of doors: a little sun fade and dust, the same on every face
  let s = 99;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, 'rgba(120,112,98,0.10)');
  grd.addColorStop(0.25, 'rgba(120,112,98,0.02)');
  grd.addColorStop(1, 'rgba(120,112,98,0.07)');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(96,90,80,${0.02 + r() * 0.035})`; g.fillRect(r() * w, 0, 1 + r() * 3, h * (0.2 + r() * 0.8)); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/**
 * The printed faces of one stop as plain quads in the shelter's frame: both faces of the pole
 * sign, the route panel, both faces of the poster (lit at night). One sampler each.
 */
export function buildBusStopFaces(info: BusStopInfo): { group: THREE.Group; setNight(night: boolean): void } {
  const B = BUSSTOP, P = B.pole;
  const group = new THREE.Group();
  const n = info.services.length;
  const [fw, fh] = busSignFaceSize(n);
  const sign = new THREE.MeshStandardMaterial({ map: faceTexture(512, (256 + n * 56) * 2, (g) => drawBusSignFace(g, info, 2)), roughness: 0.45 });
  const panel = new THREE.MeshStandardMaterial({ map: faceTexture(1024, 768, (g) => drawBusInfoPanel(g, info, 4)), roughness: 0.3 });
  const posterTex = faceTexture(768, 1152, (g) => drawBusPoster(g, 3));
  const poster = new THREE.MeshStandardMaterial({ map: posterTex, emissiveMap: posterTex, emissive: '#ffffff', emissiveIntensity: 0.06, roughness: 0.18 });
  const add = (w: number, h: number, mat2: THREE.Material, x: number, y: number, z: number, back: boolean, name: string) => {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat2);
    q.position.set(x, y, z);
    if (back) q.rotation.y = Math.PI;
    q.name = name;
    q.userData.noShadow = true;
    group.add(q);
  };
  add(fw, fh, sign, P.x, P.top - fh / 2, P.z + P.d / 2 + 0.0015, false, 'busSignFace');
  add(fw, fh, sign, P.x, P.top - fh / 2, P.z - P.d / 2 - 0.0015, true, 'busSignFace');
  add(B.info.w, B.info.h, panel, B.info.x, B.info.y, B.colZ + 0.0635, false, 'busInfoFace');
  add(B.ad.w - 0.14, B.ad.y1 - B.ad.y0 - 0.14, poster, B.ad.x, (B.ad.y0 + B.ad.y1) / 2, B.colZ + B.ad.d / 2 + 0.003, false, 'busPosterFace');
  add(B.ad.w - 0.14, B.ad.y1 - B.ad.y0 - 0.14, poster, B.ad.x, (B.ad.y0 + B.ad.y1) / 2, B.colZ - B.ad.d / 2 - 0.003, true, 'busPosterFace');
  return { group, setNight: (night) => { poster.emissiveIntensity = night ? 1.1 : 0.06; } };
}
