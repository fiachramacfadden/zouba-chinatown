import * as THREE from 'three';
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js';
import { Batch } from './batch';

/**
 * Seated granite guardian lion, carved in code: a signed-distance sculpt (smooth unions of
 * ellipsoids and capsules, the mane as rows of spiral curls, the mouth cut open, a ball under one
 * paw) meshed once by marching cubes and reused for the pair (mirrored). Sizes for a lion of
 * about 1.45 m on its plinth, facing +z. Two meshes per pair, the male with the embroidered ball
 * under his right paw, the female (mirrored) under her left.
 */

type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function smin(a: number, b: number, k: number) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
function smax(a: number, b: number, k: number) { return -smin(-a, -b, k); }
function ell(p: V, c: V, r: V) {
  const q: V = [(p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]];
  const k0 = len(q), k1 = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]);
  return k1 === 0 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
}
function cap(p: V, a: V, b: V, r0: number, r1 = r0) {
  const pa = sub(p, a), ba = sub(b, a);
  const h = Math.min(1, Math.max(0, dot(pa, ba) / dot(ba, ba)));
  return len(sub(pa, [ba[0] * h, ba[1] * h, ba[2] * h])) - (r0 + (r1 - r0) * h);
}
const sph = (p: V, c: V, r: number) => len(sub(p, c)) - r;

/** the lion's distance field (x mirrored by the caller for the female) */
function lionSdf(p: V, ballSide: number): number {
  const [x, y, z] = p;
  const ax: V = [Math.abs(x), y, z];
  let d = ell(p, [0, 0.36, -0.2], [0.3, 0.3, 0.36]); // haunches
  d = smin(d, ell(p, [0, 0.66, 0.0], [0.25, 0.36, 0.27]), 0.12); // chest
  d = smin(d, ell(ax, [0.2, 0.22, -0.18], [0.13, 0.2, 0.3]), 0.08); // thighs
  d = smin(d, cap(ax, [0.15, 0.68, 0.14], [0.15, 0.1, 0.3], 0.085, 0.075), 0.07); // forelegs
  d = smin(d, ell(ax, [0.15, 0.065, 0.36], [0.09, 0.065, 0.11]), 0.04); // front paws
  d = smin(d, ell(ax, [0.25, 0.06, 0.04], [0.09, 0.06, 0.12]), 0.04); // hind paws
  // toes: three grooves on each front paw
  for (const tx of [-0.03, 0.0, 0.03]) d = smax(d, -cap(ax, [0.15 + tx, 0.02, 0.45], [0.15 + tx, 0.12, 0.44], 0.006), 0.01);
  // head: a big, squarish skull (a third of the figure), cheeks, muzzle, heavy brows over bulging eyes,
  // a broad nose, the mouth wide open with fangs and the pearl, a curled beard under the jaw
  const hc: V = [0, 1.13, 0.15];
  const q: V = [p[0] - hc[0], p[1] - hc[1], p[2] - hc[2]];
  const bx = Math.abs(q[0]) - 0.11, by = Math.abs(q[1]) - 0.1, bz = Math.abs(q[2]) - 0.09;
  let h = Math.min(Math.max(bx, by, bz), 0) + Math.hypot(Math.max(bx, 0), Math.max(by, 0), Math.max(bz, 0)) - 0.15; // well-rounded box
  h = smin(h, ell(ax, [0.13, 1.06, 0.3], [0.1, 0.1, 0.09]), 0.05); // cheeks
  h = smin(h, ell(p, [0, 1.05, 0.36], [0.14, 0.1, 0.1]), 0.05); // muzzle
  h = smin(h, cap(ax, [0.03, 1.22, 0.38], [0.17, 1.24, 0.33], 0.04), 0.03); // brows
  h = smax(h, -sph(ax, [0.095, 1.165, 0.42], 0.055), 0.015); // eye sockets
  h = smin(h, sph(ax, [0.095, 1.165, 0.4], 0.047), 0.008); // eyeballs
  h = smax(h, -sph(ax, [0.095, 1.165, 0.452], 0.012), 0.004); // drilled pupils
  h = smin(h, ell(p, [0, 1.1, 0.46], [0.085, 0.05, 0.05]), 0.02); // nose
  for (const sx of [-1, 1]) h = smax(h, -sph(p, [sx * 0.035, 1.09, 0.505], 0.018), 0.006); // nostrils
  h = smax(h, -ell(p, [0, 0.99, 0.43], [0.12, 0.05, 0.12]), 0.015); // open mouth
  h = smin(h, sph(p, [0, 0.985, 0.42], 0.035), 0.004); // the pearl
  for (const sx of [-1, 1]) {
    h = smin(h, cap(p, [sx * 0.075, 1.035, 0.43], [sx * 0.07, 1.0, 0.44], 0.012, 0.004), 0.004); // upper fangs
    h = smin(h, cap(p, [sx * 0.075, 0.945, 0.43], [sx * 0.072, 0.975, 0.44], 0.011, 0.004), 0.004); // lower fangs
  }
  // ears, flat and drooping beside the crown
  h = smin(h, ell(ax, [0.22, 1.2, 0.12], [0.04, 0.09, 0.07]), 0.03);
  // beard: a row of curls under the jaw
  for (let i = -2; i <= 2; i++) {
    const bc: V = [i * 0.055, 0.9 - Math.abs(i) * 0.01, 0.37 - Math.abs(i) * 0.015];
    const bq = sub(p, bc), br = len(bq);
    h = smin(h, br - 0.033 + 0.006 * Math.sin(10 * Math.atan2(bq[1], bq[0]) + 120 * br), 0.01);
  }
  d = smin(d, h, 0.05);
  // mane: rows of tight spiral curls over the crown, the back of the head and the nape
  const m = sub(p, hc);
  const r = len(m);
  if (r < 0.55 && (m[2] < 0.04 || m[1] > 0.16)) {
    const th = Math.atan2(m[0], -m[2]), ph = Math.atan2(m[1], Math.hypot(m[0], m[2]));
    const cu = Math.round(th / 0.3) * 0.3, cv = Math.round(ph / 0.3) * 0.3;
    const cr = 0.29;
    const cc: V = [hc[0] + Math.sin(cu) * Math.cos(cv) * cr, hc[1] + Math.sin(cv) * cr, hc[2] - Math.cos(cu) * Math.cos(cv) * cr];
    const cq = sub(p, cc), crr = len(cq);
    const curl = crr - 0.058 + 0.011 * Math.sin(3 * Math.atan2(cq[1], cq[0]) + 70 * crr);
    if (cc[1] > 0.86) d = smin(d, curl, 0.015);
  }
  // collar with a bell on the chest
  {
    const cq = sub(p, [0, 0.84, 0.08]);
    const ring = Math.hypot(Math.hypot(cq[0] / 1.15, cq[2]) - 0.24, cq[1] + 0.05 * cq[2]) - 0.022;
    d = smin(d, ring, 0.01);
    d = smin(d, sph(p, [0, 0.78, 0.33], 0.05), 0.01);
  }
  // shoulder mane falling over the chest
  d = smin(d, ell(p, [0, 0.86, 0.12], [0.27, 0.18, 0.2]), 0.06);
  // tail: a flat fan of curls up the back
  d = smin(d, ell(p, [0, 0.5, -0.5], [0.12, 0.22, 0.06]), 0.05);
  // the ball (male) under one front paw, with ribbon grooves
  const bc: V = [ballSide * 0.2, 0.17, 0.36];
  const bd = sph(p, bc, 0.14);
  const bq = sub(p, bc);
  const ribbon = Math.abs(Math.sin(Math.atan2(bq[1], bq[0]) * 3) * 0.02) - 0.004;
  d = smin(d, Math.max(bd, -ribbon) - 0.002, 0.02);
  // base slab
  d = smin(d, Math.max(Math.abs(x) - 0.38, Math.abs(y - 0.0) - 0.04, Math.abs(z) - 0.55), 0.02);
  return d;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
export function lionGeometry(res: number): THREE.BufferGeometry {
  const k = String(res);
  const hit = geoCache.get(k);
  if (hit) return hit;
  const mc = new MarchingCubes(res, new THREE.MeshBasicMaterial(), false, false, 300000);
  const half = 0.82, cy = 0.78;
  for (let zi = 0; zi < res; zi++)
    for (let yi = 0; yi < res; yi++)
      for (let xi = 0; xi < res; xi++) {
        const f = (i: number) => ((i - res / 2) / (res / 2)) * half;
        const sdf = lionSdf([f(xi), f(yi) + cy, f(zi)], 1);
        mc.field[xi + yi * res + zi * res * res] = 80 - sdf * (res * 60);
      }
  mc.isolation = 80;
  mc.update();
  const n = mc.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  const src = mc.geometry.getAttribute('position').array as Float32Array, sn = mc.geometry.getAttribute('normal').array as Float32Array;
  for (let i = 0; i < n; i++) {
    pos[i * 3] = src[i * 3] * half; pos[i * 3 + 1] = src[i * 3 + 1] * half + cy; pos[i * 3 + 2] = src[i * 3 + 2] * half;
    nor[i * 3] = sn[i * 3]; nor[i * 3 + 1] = sn[i * 3 + 1]; nor[i * 3 + 2] = sn[i * 3 + 2];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  mc.geometry.dispose();
  geoCache.set(k, g);
  return g;
}

/** place a lion (stone, merged), base on y; `female` mirrors it (ball under the other paw) */
export function lion(B: Batch, x: number, y: number, z: number, female: boolean, lv: number) {
  const g = lionGeometry(lv === 0 ? 112 : lv === 1 ? 56 : 32).clone();
  if (female) {
    g.scale(-1, 1, 1);
    const P = g.attributes.position as THREE.BufferAttribute;
    // flip the winding back after the mirror
    const a = P.array as Float32Array, nA = g.attributes.normal.array as Float32Array;
    for (let i = 0; i < P.count; i += 3) for (let c = 0; c < 3; c++) { const t = a[(i + 1) * 3 + c]; a[(i + 1) * 3 + c] = a[(i + 2) * 3 + c]; a[(i + 2) * 3 + c] = t; const tn = nA[(i + 1) * 3 + c]; nA[(i + 1) * 3 + c] = nA[(i + 2) * 3 + c]; nA[(i + 2) * 3 + c] = tn; }
  }
  g.translate(x, y, z);
  // occlusion from the sculpt: darker in hollows under the head and between the legs (by height and facing)
  B.add('stone', g, '#dad6cf', (p, n) => 0.62 + 0.38 * Math.min(1, Math.max(0, 0.5 + 0.5 * n.y + 0.25 * Math.min(1, (p.y - y) / 0.4))), 'metric');
}
