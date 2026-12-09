import * as THREE from 'three';
import { Batch, varyRed } from './batch';
import { mergeIndexed } from './roof';

/**
 * Tang bracket sets (dougong), modelled piece by piece in the Yingzao Fashi module and repeated by
 * instancing. One fen = cai / 15; the cai (an arm's height) is the set's scale.
 *
 * A five-step set (wu puzuo, two projecting tiers) as in the halls of the period:
 *   ludou       cap block 32 x 32 fen, 20 high: ear 8, flat 4, curved bowl 8 tapering to 24 fen
 *   nidao gong  wall-plane arm 62 fen, cai high (15), 10 wide, four-facet curved ends (juansha)
 *   huagong 1   first projecting arm, out 30 fen, zucai high (21)
 *   guazi gong  cross arm on its end, 62 fen; man gong over it, 92 fen
 *   huagong 2   second projecting arm, out to 60 fen
 *   ling gong   end arm under the eave purlin, 72 fen, three small blocks
 *   shuatou     the beak-headed member over the end arm
 *   sandou / jiaohu dou  small blocks 16 x 14 fen, 10 high (ear 4, flat 2, bowl 4)
 * The arms are red lacquer, the blocks' faces cream, as on the temple. Corner sets add the arms in
 * the other direction and the diagonal arm.
 */

let vSeed = 0;
const RED = new THREE.Color('#7f3a42'); // bracket lacquer: the facade's crimson (parts.ts C.red), a touch deeper
// the blocks are lacquered red like the arms: no cream or painted block faces in any set5 photograph
// (2017-05-03 close-up of the balcony sets, 2020 corner close-up)
const CREAM = new THREE.Color('#83393f');

/** an arm along local +x (length L fen, height h fen, width w fen), base at y0, centred on x0, z0; curved ends */
function arm(L: number, h: number, w: number, x0: number, y0: number, z0: number, ends: 'both' | 'out' | 'none' = 'both', f = 1): THREE.BufferGeometry {
  const sh = new THREE.Shape();
  const hl = L / 2, cut = 4, run = 16; // juansha: the bottom of each end curved over 16 fen in four facets, 4 fen up... read as the curve
  const pts: [number, number][] = [];
  // bottom from left end to right end, then top back
  const endCurve = (sx: number) => {
    const out: [number, number][] = [];
    for (let k = 0; k <= 3; k++) {
      const t = k / 3;
      // four facets approximating a quarter ellipse: x in from the tip by run*(1-cos), y up by (h - cut) ... Yingzao: ends drop 9 fen over 4 facets
      const ang = (t * Math.PI) / 2;
      out.push([sx * (hl - run * (1 - Math.cos(ang))), 9 * (1 - Math.sin(ang))]);
    }
    return out;
  };
  void cut;
  if (ends === 'both' || ends === 'out') {
    const left = ends === 'both' ? endCurve(-1) : [[-hl, 0], [-hl, 0]] as [number, number][];
    // left end: from top-left down the curve to the bottom
    pts.push([-hl, h]);
    for (const p of left) pts.push(p);
    const right = endCurve(1).reverse();
    for (const p of right) pts.push(p);
    pts.push([hl, h]);
  } else {
    pts.push([-hl, h], [-hl, 0], [hl, 0], [hl, h]);
  }
  sh.moveTo(pts[0][0] * f, pts[0][1] * f);
  for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0] * f, pts[i][1] * f);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: w * f, bevelEnabled: false, curveSegments: 1 });
  g.translate(x0 * f, y0 * f, z0 * f - (w * f) / 2);
  return g;
}

/** a block (dou): square top `a` x `b` fen, height `H` (ear 0.4, flat 0.2, bowl 0.4 of it), bowl curved in to `k` of the top */
function dou(a: number, b: number, H: number, x0: number, y0: number, z0: number, f = 1, k = 0.75): THREE.BufferGeometry {
  // built as a lathe with 4 segments (a square), rotated 45 degrees, scaled to a x b
  const ear = 0.4 * H, flat = 0.2 * H, bowl = 0.4 * H;
  const prof: [number, number][] = [[0, 0], [k, 0]];
  for (let i = 1; i <= 2; i++) {
    const t = i / 2;
    // concave bowl (qi): radius grows slowly at first then fast
    prof.push([k + (1 - k) * Math.sin((t * Math.PI) / 2) ** 2.2, bowl * t]);
  }
  prof.push([1, bowl + flat], [1, bowl + flat + ear], [0, bowl + flat + ear]);
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r * Math.SQRT2 * 0.5, y)), 4, Math.PI / 4);
  g.scale(a * f, f, b * f);
  g.translate(x0 * f, y0 * f, z0 * f);
  return g.index ? g.toNonIndexed() : g; // flat-shaded facets
}

export interface DougongProto { red: THREE.BufferGeometry; cream: THREE.BufferGeometry; height: number; out: number }

/**
 * Builds a set in metres for a cai of `cai` m. Local frame: x along the wall, z outward from the
 * wall plane, y up; origin at the foot of the cap block on the column's (or the beam's) centre line.
 */
export function dougongSet(cai: number, corner = false, lite = false): DougongProto {
  const f = cai / 15;
  const red: THREE.BufferGeometry[] = [], cream: THREE.BufferGeometry[] = [];
  if (lite) {
    // near level: the silhouette only (cap block, one wall arm, the long projecting arm, the end arm, three blocks)
    cream.push(dou(32, 32, 20, 0, 0, 0, f, 0.72));
    red.push(arm(92, 30, 10, 0, 12, 0, 'both', f));
    { const g = arm(120, 42, 10, 0, 12, 0, 'both', f); g.rotateY(-Math.PI / 2); red.push(g); }
    red.push(arm(72, 15, 10, 0, 66, 60, 'both', f));
    for (const sx of [-1, 0, 1]) cream.push(dou(16, 14, 10, sx * 28, 81, 60, f));
    red.push(arm(110, 15, 10, 0, 91, 60, 'none', f));
    const nn = (list: THREE.BufferGeometry[]) => list.map((g) => { const r = g.index ? g.toNonIndexed() : g; r.computeVertexNormals(); return r; });
    return { red: mergeIndexed(nn(red)), cream: mergeIndexed(nn(cream)), height: 106 * f, out: 60 * f };
  }
  let y = 0;
  cream.push(dou(32, 32, 20, 0, 0, 0, f, 0.72));
  y = 12; // arms sit in the cap block's slot (ear depth 8 below its top)
  // tier 1: wall arm (x) and first projecting arm (z)
  red.push(arm(62, 15, 10, 0, y, 0, 'both', f));
  const proj1 = (L: number) => { const g = arm(L, 21, 10, 0, y, 0, 'out', f); g.rotateY(-Math.PI / 2); return g; };
  // the first projecting arm runs from 30 fen behind to 30 out
  { const g = arm(60, 21, 10, 0, y, 0, 'both', f); g.rotateY(-Math.PI / 2); red.push(g); }
  void proj1;
  // small blocks on the wall arm's ends and the cross block on the first arm's end
  for (const sx of [-1, 1]) cream.push(dou(16, 14, 10, sx * 23, y + 15, 0, f));
  cream.push(dou(18, 16, 10, 0, y + 21, 30, f));
  // tier 2
  const y2 = y + 21 + 6; // over the blocks (flat + ear)
  red.push(arm(92, 15, 10, 0, y2 - 6 + 0, 0, 'both', f)); // man gong in the wall plane
  red.push(arm(62, 15, 10, 0, y2, 30, 'both', f)); // guazi gong across the first tier's end
  { const g = arm(120, 21, 10, 0, y2, 0, 'both', f); g.rotateY(-Math.PI / 2); red.push(g); } // second projecting arm, out to 60
  for (const sx of [-1, 1]) { cream.push(dou(16, 14, 10, sx * 38, y2 - 6 + 15, 0, f)); cream.push(dou(16, 14, 10, sx * 23, y2 + 15, 30, f)); }
  cream.push(dou(18, 16, 10, 0, y2 + 21, 60, f));
  // tier 3: ling gong at the outer end, its three blocks, the bearer and the eave purlin
  const y3 = y2 + 21 + 6;
  red.push(arm(72, 15, 10, 0, y3, 60, 'both', f));
  for (const sx of [-1, 0, 1]) cream.push(dou(16, 14, 10, sx * 28, y3 + 15, 60, f));
  // shuatou: the beak-headed member over the ling gong, its tip cut on a slant
  {
    const sh = new THREE.Shape();
    sh.moveTo(-40, 0); sh.lineTo(72, 0); sh.lineTo(80, 8); sh.lineTo(74, 21); sh.lineTo(-40, 21); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh.clone(), { depth: 10, bevelEnabled: false });
    g.scale(f, f, f); g.translate(0, (y3 - 6) * f, -5 * f); g.rotateY(-Math.PI / 2);
    red.push(g);
  }
  // the wall-plane beams stacked over the wall arms (zhutou fang), stubs within the set; the run
  // between sets is laid as continuous beams by the row builder
  const top = y3 + 15 + 10; // top of the ling gong's blocks: the bearer sits here
  red.push(arm(110, 15, 10, 0, top, 60, 'none', f)); // tiemu bearer under the eave purlin
  if (corner) {
    // the same arms in the other direction (out along +x) and the diagonal arm
    const n = red.length, m = cream.length;
    for (let i = 1; i < n; i++) { const g = red[i].clone(); g.rotateY(Math.PI / 2); g.scale(-1, 1, 1); red.push(g); }
    for (let i = 1; i < m; i++) { const g = cream[i].clone(); g.rotateY(Math.PI / 2); g.scale(-1, 1, 1); cream.push(g); }
    { const g = arm(120 * Math.SQRT2, 21, 11, 0, y, 0, 'both', f); g.rotateY(-Math.PI / 4); red.push(g); }
    { const g = arm(120 * Math.SQRT2, 21, 11, 0, y2, 0, 'both', f); g.rotateY(-Math.PI / 4); red.push(g); }
    cream.push(dou(22, 22, 10, 30, y + 21, 30, f));
    cream.push(dou(22, 22, 10, 60, y2 + 21, 60, f));
  }
  const flip = (list: THREE.BufferGeometry[]) => list.map((g) => {
    const r = g.index ? g.toNonIndexed() : g;
    r.computeVertexNormals();
    return r;
  });
  return { red: mergeIndexed(flip(red)), cream: mergeIndexed(flip(cream)), height: (top + 15) * f, out: 60 * f };
}

const protoCache = new Map<string, DougongProto>();
function proto(cai: number, corner: boolean, lite = false) {
  const k = cai.toFixed(3) + corner + lite;
  let p = protoCache.get(k);
  if (!p) {
    protoCache.set(k, (p = dougongSet(cai, corner && !lite, lite)));
    p.red.userData.keep = p.cream.userData.keep = true; // shared by every build: never disposed with a level
  }
  return p;
}

/** height of a set from the foot of its cap block to the top of the bearer, and its projection (m) */
export function dougongSize(cai: number) {
  const p = proto(cai, false);
  return { height: p.height, out: p.out };
}

/**
 * A run of bracket sets along a wall line from a to b (plan, building frame) at height y, facing
 * `out` (unit plan vector). Column sets at the ends and every `bay`; `between` intermediate sets in
 * each bay. Corner sets where `cornerA` / `cornerB`. Adds the architrave and the wall-plane beams.
 */
export function dougongRow(B: Batch, a: THREE.Vector2, b: THREE.Vector2, y: number, cai: number, o: { bays: number; between?: number; cornerA?: boolean; cornerB?: boolean; skipB?: boolean; beams?: boolean; lite?: boolean }) {
  const L = a.distanceTo(b);
  const dir = b.clone().sub(a).divideScalar(L);
  // outward: left of the direction of travel when walking clockwise seen from above (front edge left to right)
  const out = new THREE.Vector2(dir.y, -dir.x).multiplyScalar(-1);
  const yaw = Math.atan2(out.x, out.y);
  const n = o.bays, between = o.between ?? 1;
  const f = cai / 15;
  const putSet = (p: THREE.Vector2, corner: boolean, yawC: number) => {
    const pr = proto(cai, corner, o.lite);
    const k = `dg${cai.toFixed(3)}${corner && !o.lite ? 'c' : ''}${o.lite ? 'l' : ''}`;
    const m = new THREE.Matrix4().makeRotationY(yawC).setPosition(p.x, y, p.y);
    // occlusion baked into the set: darker low in the set, under the arms and on faces turned down or inward
    const H = pr.height;
    const ao = (p: THREE.Vector3, n: THREE.Vector3) => (0.5 + 0.5 * THREE.MathUtils.clamp(p.y / H, 0, 1)) * (0.7 + 0.3 * Math.max(0, n.y)) * (n.y < -0.5 ? 0.75 : 1) * (0.85 + 0.15 * THREE.MathUtils.clamp(p.z / (pr.out + 0.01), 0, 1));
    B.proto(k + 'r', 'lacquerShade', pr.red, true, ao)(m, varyRed(RED, ++vSeed));
    B.proto(k + 'c', 'lacquerShade', pr.cream, true, ao)(m, varyRed(CREAM, ++vSeed));
  };
  for (let i = 0; i <= n; i++) {
    const p = a.clone().lerp(b, i / n);
    const isA = i === 0, isB = i === n;
    if (isB && o.skipB) { /* the next wall's first set */ } else if ((isA && o.cornerA) || (isB && o.cornerB)) {
      // a corner set: arms out along this wall's normal and along the neighbour's (-x at A, +x at B)
      putSet(p, true, isA ? yaw : yaw + Math.PI / 2);
    } else putSet(p, false, yaw);
    if (i < n) for (let k = 1; k <= between; k++) putSet(a.clone().lerp(b, (i + k / (between + 1)) / n), false, yaw);
  }
  if (o.beams !== false) {
    // architrave (lan'e) under the sets and two wall-plane beams (zhutou fang) through them
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const beam = (h: number, w: number, dy: number, dz: number, col: string) => {
      const g = new THREE.BoxGeometry(L + 0.3, h, w);
      g.translate(0, h / 2, 0);
      const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(mid.x + out.x * dz, y + dy, mid.y + out.y * dz);
      g.applyMatrix4(m);
      B.add('lacquerShade', g, col, (p) => 0.75 + 0.25 * THREE.MathUtils.clamp((p.y - y - dy) / h, 0, 1));
    };
    beam(30 * f, 16 * f, -30 * f, 0, '#8e2a1c'); // architrave
    beam(15 * f, 10 * f, 12 * f + 15 * f + 10 * f, 0, '#8e2a1c'); // zhutou fang 1 at the man gong
    beam(15 * f, 10 * f, (12 + 21 + 6 + 21 + 6 + 15) * f, 0, '#8e2a1c'); // zhutou fang 2
    // the cream panels (gongyan bi) between the sets, in the wall plane above the architrave
    const g = new THREE.BoxGeometry(L, (12 + 21 + 6 + 15) * f, 3 * f);
    g.translate(0, ((12 + 21 + 6 + 15) * f) / 2, 0);
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).setPosition(mid.x - out.x * 0.02, y, mid.y - out.y * 0.02));
    B.add('lacquerShade', g, '#d9cdb4', 0.7);
    // the outer eave purlin (liaoyan fang) on the bearers
    const pr = proto(cai, false);
    beam(21 * f, 14 * f, pr.height, pr.out, '#8e2a1c');
  }
}

/** bracket sets all round a rectangle (centre cx, cz, half-sizes hx, hz) with corner sets */
export function dougongRing(B: Batch, cx: number, cz: number, hx: number, hz: number, y: number, cai: number, bay: number, between = 1, sides: ('front' | 'right' | 'back' | 'left')[] = ['front', 'right', 'back', 'left'], lite = false) {
  const P = (x: number, z: number) => new THREE.Vector2(cx + x, cz + z);
  const walls: [THREE.Vector2, THREE.Vector2, 'front' | 'right' | 'back' | 'left'][] = [
    [P(-hx, hz), P(hx, hz), 'front'], [P(hx, hz), P(hx, -hz), 'right'], [P(hx, -hz), P(-hx, -hz), 'back'], [P(-hx, -hz), P(-hx, hz), 'left'],
  ];
  for (const [a, b, side] of walls) {
    if (!sides.includes(side)) continue;
    const L = a.distanceTo(b);
    dougongRow(B, a, b, y, cai, { bays: Math.max(1, Math.round(L / bay)), between, cornerA: true, skipB: true, lite });
  }
}
