import * as THREE from 'three';

/**
 * Long straight hair for the Rocketbox women: past the shoulders, a natural side part, falling down the
 * back and a little forward over the shoulders.
 *
 * Built once and shared by everyone who wears it (one geometry, one material per colour, one draw call
 * per person). Each strand is draped in code: it runs over the skull from the part (or the crown) to the
 * hairline, then hangs under gravity against simple stand-ins for the head, neck, shoulders and back.
 * An inner sheet hides the scalp; loose cards on top give volume and a broken, strand-like edge. The
 * strand texture is painted on a canvas; anisotropic specular gives the band of shine across the strands.
 *
 * The hair is skinned to three bones of each body (Head, Neck, Spine2), so the top follows the head and
 * the lengths resting on the back and chest follow the torso, and sways a few millimetres in the shader.
 *
 * Hair frame: metres, origin at the Head bone in the first frame of the idle clip, +y up, +z the way the
 * face looks. Measured on Business_Female_03; the other Rocketbox women use the same frame scaled by head
 * size, with a fitted variant for their fuller heads (LongHairFit). Clipping was checked in idle and walk
 * by counting hair vertices inside the head and body meshes.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Head bone world scale of Business_Female_03 at 1.63 m (the bone is in centimetres). */
export const LONG_HAIR_REF_SCALE = 0.00946;

// Skull the scalp layers sit on: an ellipsoid with a flatter, fuller forehead (front z radius larger).
const SKULL_C = V(0, 0.08, 0.018);
const SKULL_R = V(0.097, 0.13, 0.097);
const SKULL_RZF = 0.12;
// Collision stand-ins, from the measured head and body: head (ears and jaw included), neck, and the upper
// body as a flat-backed section under a sloping shoulder line.
const HEAD_C = V(0, 0.075, 0.018);
const HEAD_R = V(0.1, 0.14, 0.1);
const HEAD_RZF = 0.12;
const NECK_A = V(0, 0.02, -0.01);
const NECK_B = V(0, -0.11, -0.012);
/** Top of the shoulders by |x| (the neck is the capsule above). */
const SHOULDER_TOP: [number, number][] = [[0, -0.01], [0.06, -0.02], [0.08, -0.035], [0.1, -0.048], [0.12, -0.064], [0.14, -0.08], [0.16, -0.092], [0.18, -0.105], [0.2, -0.16]];
/** Back and front of the upper body by height. */
const TORSO_Z: [number, number, number][] = [[-0.02, -0.07, 0.05], [-0.04, -0.076, 0.056], [-0.08, -0.104, 0.074], [-0.12, -0.114, 0.09], [-0.16, -0.118, 0.106], [-0.2, -0.121, 0.12], [-0.24, -0.121, 0.133], [-0.3, -0.12, 0.133], [-0.36, -0.112, 0.13], [-0.5, -0.11, 0.13]];
const TORSO_CZ = 0.005;

const lerpTable = (t: [number, number][], x: number) => {
  if (x <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return t[i - 1][1] + ((x - t[i - 1][0]) / (t[i][0] - t[i - 1][0])) * (t[i][1] - t[i - 1][1]);
  return t[t.length - 1][1];
};
function torsoAt(y: number): [number, number] {
  if (y >= TORSO_Z[0][0]) return [TORSO_Z[0][1], TORSO_Z[0][2]];
  for (let i = 1; i < TORSO_Z.length; i++) {
    const a = TORSO_Z[i - 1], b = TORSO_Z[i];
    if (y >= b[0]) {
      const k = (a[0] - y) / (a[0] - b[0]);
      return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    }
  }
  const l = TORSO_Z[TORSO_Z.length - 1];
  return [l[1], l[2]];
}

/**
 * Head variants (each one shared geometry):
 * - 'slim': Business_Female_03, the head everything above was measured on;
 * - 'nape': a fuller back of the head and a lower nape (Female_Adult_03);
 * - 'baked': shoulder-length hair baked into the head mesh (the Female_Adult_08 heads), which the long
 *   hair has to hang over.
 */
export type LongHairFit = 'slim' | 'nape' | 'baked';
const FITS: LongHairFit[] = ['slim', 'nape', 'baked'];
let FULL = 0; // 0 slim, 1 nape, 2 baked
const rzOf = (dz: number) => (dz > 0 ? SKULL_RZF : SKULL_R.z + (FULL ? 0.02 : 0));
function dirOf(p: THREE.Vector3) {
  return V((p.x - SKULL_C.x) / (SKULL_R.x + (FULL ? 0.008 : 0)), (p.y - SKULL_C.y) / SKULL_R.y, (p.z - SKULL_C.z) / rzOf(p.z - SKULL_C.z)).normalize();
}
function onSkull(d: THREE.Vector3, off: number) {
  return V(SKULL_C.x + d.x * (SKULL_R.x + (FULL ? 0.008 : 0) + off), SKULL_C.y + d.y * (SKULL_R.y + off), SKULL_C.z + d.z * (rzOf(d.z) + off));
}
function slerpDir(a: THREE.Vector3, b: THREE.Vector3, t: number) {
  const dot = clamp(a.dot(b), -1, 1);
  const rel = b.clone().addScaledVector(a, -dot);
  if (rel.lengthSq() < 1e-10) return a.clone();
  rel.normalize();
  const th = Math.acos(dot) * t;
  return a.clone().multiplyScalar(Math.cos(th)).addScaledVector(rel, Math.sin(th));
}

function pushHead(p: THREE.Vector3, m: number) {
  const rx = HEAD_R.x + m, ry = HEAD_R.y + m, rz = (p.z > HEAD_C.z ? HEAD_RZF : HEAD_R.z) + m;
  const qx = (p.x - HEAD_C.x) / rx, qy = (p.y - HEAD_C.y) / ry, qz = (p.z - HEAD_C.z) / rz;
  const l = Math.hypot(qx, qy, qz);
  if (l < 1 && l > 1e-6) p.set(HEAD_C.x + (qx / l) * rx, HEAD_C.y + (qy / l) * ry, HEAD_C.z + (qz / l) * rz);
}
function pushNeck(p: THREE.Vector3, m: number) {
  const ab = NECK_B.clone().sub(NECK_A);
  const t = clamp(p.clone().sub(NECK_A).dot(ab) / ab.lengthSq(), 0, 1);
  const c = NECK_A.clone().addScaledVector(ab, t);
  const d = p.clone().sub(c);
  d.y = 0;
  d.z /= 1.15;
  const l = d.length(), R = 0.058 + m;
  if (l < R && l > 1e-6) {
    d.multiplyScalar(R / l);
    p.x = c.x + d.x;
    p.z = c.z + d.z * 1.15;
  }
}
/** Upper body: inside if under the shoulder line and within a flat-backed (superelliptic) section. */
function pushTorso(p: THREE.Vector3, m: number) {
  const ax = Math.abs(p.x);
  const top = lerpTable(SHOULDER_TOP, ax) + m;
  if (p.y > top || ax > 0.2 + m) return;
  const [zb, zf] = torsoAt(p.y);
  const xh = 0.2 + m;
  // flat back and front that round off towards the arms
  const k = Math.pow(1 - Math.pow(ax / xh, 4), 0.25);
  const back = TORSO_CZ + (zb - TORSO_CZ - m) * k, front = TORSO_CZ + (zf - TORSO_CZ + m) * k;
  if (p.z < back || p.z > front) return;
  const up = top - p.y, toBack = p.z - back, toFront = front - p.z, side = xh - ax;
  const mn = Math.min(up, toBack, toFront, side);
  if (mn === up) p.y = top;
  else if (mn === toBack) p.z = back;
  else if (mn === toFront) p.z = front;
  else p.x = Math.sign(p.x || 1) * xh;
}
/** Keeps hanging hair beside the face, never in front of it. */
function pushFace(p: THREE.Vector3, m: number) {
  if (p.y < -0.05 || p.y > 0.17 || p.z < 0.035) return;
  // the jaw narrows below the cheekbones
  const xh = (p.y > 0.03 ? 0.093 : 0.093 - (0.03 - p.y) * 0.25) + m;
  if (Math.abs(p.x) < xh) p.x = Math.sign(p.x || 1) * xh;
}
/** The baked shoulder-length hair of the 'full' heads: the long hair hangs over it. */
function pushBaked(p: THREE.Vector3, m: number) {
  if (p.z > 0.09) return;
  const c = V(0, -0.045, -0.005), rx = 0.14 + m, ry = 0.16 + m, rz = 0.125 + m;
  const qx = p.x / rx, qy = (p.y - c.y) / ry, qz = (p.z - c.z) / rz;
  const l = Math.hypot(qx, qy, qz);
  if (l < 1 && l > 1e-6) p.set((qx / l) * rx, c.y + (qy / l) * ry, c.z + (qz / l) * rz);
}
/** The fuller occiput and lower nape of the 'nape' heads. */
function pushNape(p: THREE.Vector3, m: number) {
  if (p.z > 0.02 || p.y > 0.13) return;
  const c = V(0, 0.01, 0.0), rx = 0.092 + m, ry = 0.1 + m, rz = 0.1 + m;
  const qx = p.x / rx, qy = (p.y - c.y) / ry, qz = (p.z - c.z) / rz;
  const l = Math.hypot(qx, qy, qz);
  if (l < 1 && l > 1e-6) p.set((qx / l) * rx, c.y + (qy / l) * ry, c.z + (qz / l) * rz);
}
function collide(p: THREE.Vector3, m: number) {
  if (FULL === 2) pushBaked(p, m);
  if (FULL === 1) pushNape(p, m);
  pushFace(p, m);
  pushHead(p, m);
  pushNeck(p, m);
  pushTorso(p, m);
}

// Hairline, from the temple on the +x side round the nape to the other temple (mirrored).
const HAIRLINE_HALF = [V(0.074, 0.15, 0.05), V(0.088, 0.105, 0.03), V(0.094, 0.065, -0.005), V(0.084, 0.03, -0.05), V(0.05, -0.008, -0.075)];
const HAIRLINE = new THREE.CatmullRomCurve3([
  ...HAIRLINE_HALF,
  V(0, -0.022, -0.082),
  ...HAIRLINE_HALF.slice().reverse().map((p) => V(-p.x, p.y, p.z)),
]);
// Side part: from the front hairline (a little off centre) back to the crown.
const PART_FRONT = dirOf(V(0.032, 0.156, 0.094));
const PART_CROWN = dirOf(V(0.02, 0.198, -0.045));

/** How much a strand at u (0 and 1 are the two temples, 0.5 the nape) belongs to the front locks. */
const frontness = (u: number) => (u < 0.5 ? 1 - smooth(0.03, 0.1, u) : smooth(0.9, 0.97, u));

interface Strand {
  pts: THREE.Vector3[];
  t: number[]; // 0 at the root, 1 at the tip
}

/**
 * One strand at u around the head. off lifts it off the skull (layers), m is its collision margin,
 * tipJitter moves the cut end up or down.
 */
function strand(u: number, off: number, m: number, tipJitter: number, rows: number): Strand {
  const s = u < 0.5 ? u / 0.5 : (1 - u) / 0.5;
  const root = slerpDir(PART_FRONT, PART_CROWN, smooth(0, 1, s) * 0.85 + s * 0.15);
  const exit = dirOf(HAIRLINE.getPoint(u));
  const pts: THREE.Vector3[] = [];
  const NA = 10;
  for (let i = 0; i <= NA; i++) {
    const k = i / NA;
    // a little lift from the part, then lying close over the skull
    pts.push(onSkull(slerpDir(root, exit, k), off * (0.45 + 0.55 * smooth(0, 0.35, k))));
    if (FULL === 2 && i > 1) pushBaked(pts[i], off);
    if (FULL === 1 && i > 1) pushNape(pts[i], off);
  }
  // Below the hairline the strand hangs: position-based drape (follow-the-leader lengths, gravity,
  // a little bending stiffness and the body stand-ins).
  const seg = 0.02, n = 34;
  const e = pts[NA];
  const dir = e.clone().sub(pts[NA - 1]).normalize();
  const f = frontness(u);
  // Around the shoulders the front locks are nudged forward and the rest firmly back, and all a touch
  // towards the middle, so nothing rests along the top of the shoulder or slides out to the arm. Lower
  // down only gravity acts, so the lengths hang straight against the back and chest.
  const bias = V(-Math.sign(e.x) * 0.0007, 0, f > 0.5 ? 0.0025 : -0.0026);
  const free: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) free.push(e.clone().addScaledVector(dir, seg * i));
  for (const q of free.slice(2)) collide(q, m);
  for (let it = 0; it < 140; it++) {
    for (let i = 2; i <= n; i++) {
      free[i].y -= 0.006;
      if (free[i].y > -0.17) free[i].addScaledVector(bias, smooth(-0.17, -0.1, free[i].y));
    }
    for (let i = 2; i < n; i++) free[i].lerp(free[i - 1].clone().add(free[i + 1]).multiplyScalar(0.5), 0.2);
    for (let i = 2; i <= n; i++) {
      const d = free[i].clone().sub(free[i - 1]);
      free[i].copy(free[i - 1]).addScaledVector(d.normalize(), seg);
      collide(free[i], m);
    }
  }
  // Cut: an even length that ends a little higher over the chest, a soft U across the back.
  const yTip = -0.4 + 0.1 * f + 0.025 * Math.abs(u - 0.5) * 2 * (1 - f) + tipJitter;
  const all = pts.concat(free.slice(1));
  let cut = all.length;
  for (let i = NA + 1; i < all.length; i++) {
    if (all[i].y < yTip) {
      const a = all[i - 1], b = all[i];
      const k = (a.y - yTip) / (a.y - b.y);
      all[i] = a.clone().lerp(b, k);
      cut = i + 1;
      break;
    }
  }
  const line = all.slice(0, cut);
  // resample evenly along its length
  const acc = [0];
  for (let i = 1; i < line.length; i++) acc.push(acc[i - 1] + line[i].distanceTo(line[i - 1]));
  const L = acc[acc.length - 1];
  const out: THREE.Vector3[] = [];
  const ts: number[] = [];
  let j = 1;
  for (let r = 0; r < rows; r++) {
    // rows a little closer together near the root, where the strand curves over the skull
    const t = Math.pow(r / (rows - 1), 1.15);
    const want = t * L;
    while (j < line.length - 1 && acc[j] < want) j++;
    const k = clamp((want - acc[j - 1]) / Math.max(1e-6, acc[j] - acc[j - 1]), 0, 1);
    out.push(line[j - 1].clone().lerp(line[j], k));
    ts.push(t);
  }
  return { pts: out, t: ts };
}

/** Outward direction at p: away from the skull centre up top, away from the body axis lower down. */
function outward(p: THREE.Vector3) {
  const up = smooth(-0.04, 0.04, p.y);
  const a = p.clone().sub(SKULL_C).normalize();
  const b = V(p.x, 0, p.z - TORSO_CZ).normalize();
  return a.multiplyScalar(up).addScaledVector(b, 1 - up).normalize();
}

/** Head / Neck / Spine2 weights: the locks beside the face follow the head further down than the back. */
function weights(y: number, z: number): [number, number, number] {
  const front = smooth(-0.01, 0.03, z);
  const h = smooth(-0.15 - 0.03 * front, -0.01 - 0.03 * front, y);
  const c = 1 - smooth(-0.21, -0.07, y);
  const n = Math.max(0, 1 - h - c);
  const s = h + n + c;
  return [h / s, n / s, c / s];
}

class Builder {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  si: number[] = [];
  sw: number[] = [];
  sway: number[] = [];
  idx: number[] = [];
  vert(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number) {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    const w = weights(p.y, p.z);
    this.si.push(0, 1, 2, 0);
    this.sw.push(w[0], w[1], w[2], 0);
    const s = smooth(-0.1, -0.42, p.y);
    this.sway.push(s * s);
    return this.pos.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number) {
    this.idx.push(a, b, c, b, d, c);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setAttribute('sway', new THREE.Float32BufferAttribute(this.sway, 1));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// Texture atlas (512 x 1024, roots at the top): left half a tileable sheet of strands, right half a card
// whose strands thin out towards its edges and end at uneven lengths.
const TEX_W = 512, TEX_H = 1024;
const SHEET_U0 = 8 / TEX_W, SHEET_U1 = 248 / TEX_W;
const CARD_U0 = 264 / TEX_W, CARD_U1 = 504 / TEX_W;

const geoCache: (THREE.BufferGeometry | null)[] = [null, null, null];

/** The shared long-hair geometry (hair frame, metres). */
export function longHairGeometry(fit: LongHairFit = 'slim') {
  const hit = geoCache[FITS.indexOf(fit)];
  if (hit) return hit;
  FULL = FITS.indexOf(fit);
  const B = new Builder();
  let seed = 1234567;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  // Inner sheet: a closed surface over the scalp and down the back, in strips of 4 columns so the
  // tileable texture repeats without a seam.
  const COLS = 49, ROWS = 24, STRIP = 4;
  const grid: Strand[] = [];
  for (let c = 0; c < COLS; c++) grid.push(strand(c / (COLS - 1), 0.006, 0.008, 0, ROWS));
  const normalAt = (c: number, r: number) => {
    const p = grid[c].pts[r];
    const du = grid[Math.min(COLS - 1, c + 1)].pts[r].clone().sub(grid[Math.max(0, c - 1)].pts[r]);
    const dv = grid[c].pts[Math.min(ROWS - 1, r + 1)].clone().sub(grid[c].pts[Math.max(0, r - 1)]);
    const n = du.cross(dv).normalize();
    const o = outward(p);
    if (n.lengthSq() < 0.5) return o;
    if (n.dot(o) < 0) n.negate();
    return n.lerp(o, 0.35).normalize();
  };
  for (let s0 = 0; s0 < COLS - 1; s0 += STRIP) {
    const s1 = Math.min(COLS - 1, s0 + STRIP);
    const base: number[][] = [];
    for (let c = s0; c <= s1; c++) {
      const col: number[] = [];
      const u = SHEET_U0 + ((c - s0) / STRIP) * (SHEET_U1 - SHEET_U0);
      for (let r = 0; r < ROWS; r++) col.push(B.vert(grid[c].pts[r], normalAt(c, r), u, 1 - grid[c].t[r]));
      base.push(col);
    }
    for (let c = 0; c < base.length - 1; c++)
      for (let r = 0; r < ROWS - 1; r++) {
        // where neighbouring strands part (front locks against the ones behind the shoulder) leave a gap
        // (the front locks are cards only, so they read as strands rather than a band)
        const A = grid[s0 + c].pts, Bc = grid[s0 + c + 1].pts;
        if (Math.max(A[r].distanceTo(Bc[r]), A[r + 1].distanceTo(Bc[r + 1])) > 0.03) continue;
        const uA = (s0 + c) / (COLS - 1), uB = (s0 + c + 1) / (COLS - 1);
        if ((frontness(uA) > 0.5 || frontness(uB) > 0.5) && Math.min(A[r + 1].y, Bc[r + 1].y) < 0.02) continue;
        B.quad(base[c][r], base[c + 1][r], base[c][r + 1], base[c + 1][r + 1]);
      }
  }

  // Outer cards: loose locks laid over the sheet, each a slightly convex ribbon, with extra locks round
  // the face where the sheet parts between the front locks and the ones behind the shoulder.
  const CARDS = 104, FRONT = 36, CROWS = 16;
  for (let k = 0; k < CARDS + FRONT; k++) {
    const u =
      k < CARDS
        ? clamp((k + 0.15 + rnd() * 0.7) / CARDS, 0.004, 0.996)
        : ((q: number) => (q < 0.5 ? q * 0.16 : 1 - (q - 0.5) * 0.16))(((k - CARDS) + rnd()) / FRONT);
    const lift = 0.0105 + rnd() * 0.008;
    const st = strand(u, lift, lift + 0.004, (rnd() - 0.5) * 0.05, CROWS);
    const w0 = frontness(u) > 0.5 ? 0.012 + rnd() * 0.01 : 0.02 + rnd() * 0.014;
    const ids: number[][] = [];
    for (let r = 0; r < CROWS; r++) {
      const p = st.pts[r];
      const t = st.pts[Math.min(CROWS - 1, r + 1)].clone().sub(st.pts[Math.max(0, r - 1)]).normalize();
      let n = outward(p);
      n = n.addScaledVector(t, -n.dot(t)).normalize();
      const b = t.clone().cross(n).normalize();
      const w = w0 * (1 - 0.35 * st.t[r]) * (r === 0 ? 0.6 : 1);
      const v = 1 - st.t[r];
      const l = p.clone().addScaledVector(b, -w / 2).addScaledVector(n, -w * 0.12);
      const rr = p.clone().addScaledVector(b, w / 2).addScaledVector(n, -w * 0.12);
      const nl = n.clone().addScaledVector(b, -0.45).normalize();
      const nr = n.clone().addScaledVector(b, 0.45).normalize();
      ids.push([B.vert(l, nl, CARD_U0, v), B.vert(p, n, (CARD_U0 + CARD_U1) / 2, v), B.vert(rr, nr, CARD_U1, v)]);
    }
    for (let r = 0; r < CROWS - 1; r++) {
      B.quad(ids[r][0], ids[r][1], ids[r + 1][0], ids[r + 1][1]);
      B.quad(ids[r][1], ids[r][2], ids[r + 1][1], ids[r + 1][2]);
    }
  }
  const built = B.build();
  geoCache[FITS.indexOf(fit)] = built;
  FULL = 0;
  return built;
}

let texCache: THREE.Texture | null = null;
function strandTexture() {
  if (texCache) return texCache;
  const cv = document.createElement('canvas');
  cv.width = TEX_W;
  cv.height = TEX_H;
  const g = cv.getContext('2d')!;
  let seed = 424242;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const strandLine = (x: number, y0: number, y1: number, wob: number) => {
    g.beginPath();
    g.moveTo(x, y0);
    g.bezierCurveTo(x + (rnd() - 0.5) * wob, y0 + (y1 - y0) * 0.33, x + (rnd() - 0.5) * wob, y0 + (y1 - y0) * 0.66, x + (rnd() - 0.5) * wob * 0.6, y1);
    g.stroke();
  };
  // --- sheet (x 0..256, tileable with period 240 starting at 8)
  g.save();
  g.beginPath();
  g.rect(0, 0, 256, TEX_H);
  g.clip();
  const sheetBody = g.createLinearGradient(0, 0, 0, TEX_H);
  sheetBody.addColorStop(0, 'rgba(120,120,120,1)');
  sheetBody.addColorStop(0.06, 'rgba(160,160,160,1)');
  sheetBody.addColorStop(0.8, 'rgba(160,160,160,1)');
  sheetBody.addColorStop(0.88, 'rgba(160,160,160,0)');
  g.fillStyle = sheetBody;
  g.fillRect(0, 0, 256, TEX_H);
  for (let i = 0; i < 1500; i++) {
    const v = 140 + Math.floor(rnd() * 115);
    g.strokeStyle = `rgb(${v},${v},${v})`;
    g.lineWidth = 0.8 + rnd() * 1.6;
    const x = 8 + rnd() * 240;
    const end = TEX_H * (0.78 + rnd() * 0.22);
    for (const dx of [-240, 0, 240]) {
      const s = seed;
      strandLine(x + dx, 0, end, 7);
      seed = s;
    }
    rnd();
  }
  g.restore();
  // --- card (x 256..512): dense in the middle, thin and uneven towards the edges and the tip
  g.save();
  g.beginPath();
  g.rect(256, 0, 256, TEX_H);
  g.clip();
  const cx = 384;
  for (let i = 0; i < 1300; i++) {
    const v = 140 + Math.floor(rnd() * 115);
    g.strokeStyle = `rgb(${v},${v},${v})`;
    g.lineWidth = 0.9 + rnd() * 1.8;
    // roughly gaussian spread across the card
    const off = (rnd() + rnd() + rnd() - 1.5) / 1.5;
    const x = cx + off * 118;
    const edge = Math.abs(off);
    const end = TEX_H * (0.62 + rnd() * 0.38) * (1 - 0.25 * edge * rnd());
    strandLine(x, 0, end, 9);
  }
  g.restore();
  // roots in shade
  const rootShade = g.createLinearGradient(0, 0, 0, TEX_H * 0.08);
  rootShade.addColorStop(0, 'rgba(0,0,0,0.45)');
  rootShade.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = rootShade;
  g.fillRect(0, 0, TEX_W, TEX_H * 0.08);
  g.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  texCache = tex;
  return tex;
}

const HAIR_TIME = { value: 0 };
const matCache = new Map<string, THREE.MeshPhysicalMaterial>();

/** Hair material for one colour: alpha-tested strands, double-sided, anisotropic shine, slight sway. */
export function longHairMaterial(color: string) {
  let m = matCache.get(color);
  if (m) return m;
  const c = new THREE.Color(color);
  m = new THREE.MeshPhysicalMaterial({
    name: 'zb_long_hair',
    color: c,
    map: strandTexture(),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.3,
    metalness: 0,
    // Highlight stretched across the strands (uv.x runs across them), as on real hair.
    anisotropy: 0.9,
    specularIntensity: 1,
    specularColor: new THREE.Color('#f0e2d2'),
    sheen: 0.35,
    sheenRoughness: 0.5,
    sheenColor: c.clone().lerp(new THREE.Color('#8a6a52'), 0.6),
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHairT = HAIR_TIME;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uHairT;\nattribute float sway;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  float ph = modelMatrix[3].x * 1.7 + modelMatrix[3].z * 1.3;
  transformed.x += sway * 0.006 * sin(uHairT * 1.7 + ph);
  transformed.z += sway * 0.004 * sin(uHairT * 1.2 + ph * 0.7);
}`
      );
  };
  m.customProgramCacheKey = () => 'zb-long-hair';
  matCache.set(color, m);
  return m;
}

/**
 * Puts long hair on a Rocketbox body (its own hair mesh should be hidden by the caller). The body is posed
 * in the first idle frame while the hair binds, so the drape (made against an idle body) fits it.
 */
export function attachLongHair(model: THREE.Object3D, color: string, idle: THREE.AnimationClip | undefined, fit: LongHairFit = 'slim') {
  const head = model.getObjectByName('Head');
  const neck = model.getObjectByName('Neck');
  const chest = model.getObjectByName('Spine2');
  if (!head || !neck || !chest) return null;
  const mixer = idle ? new THREE.AnimationMixer(model) : null;
  const act = idle && mixer ? mixer.clipAction(idle) : null;
  if (act && mixer) {
    act.play();
    mixer.update(0);
  }
  model.updateMatrixWorld(true);
  const hp = new THREE.Vector3(), hq = new THREE.Quaternion(), hs = new THREE.Vector3();
  head.matrixWorld.decompose(hp, hq, hs);
  const s = hs.x / LONG_HAIR_REF_SCALE;
  const rootQ = model.getWorldQuaternion(new THREE.Quaternion());
  const want = new THREE.Matrix4().compose(hp, rootQ, new THREE.Vector3(s, s, s));
  const local = new THREE.Matrix4().copy(model.matrixWorld).invert().multiply(want);
  const mesh = new THREE.SkinnedMesh(longHairGeometry(fit), longHairMaterial(color));
  mesh.name = 'long-hair';
  local.decompose(mesh.position, mesh.quaternion, mesh.scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.onBeforeRender = () => {
    HAIR_TIME.value = performance.now() * 0.001;
  };
  model.add(mesh);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton([head, neck, chest] as THREE.Bone[]), mesh.matrixWorld);
  if (act && mixer) {
    act.stop();
    mixer.uncacheRoot(model);
  }
  return mesh;
}
