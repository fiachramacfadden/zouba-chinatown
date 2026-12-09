import * as THREE from 'three';
import { lathe, Mesher, ObjectLod, rbox, type DetailObject, type ProfPt, type Rect } from './kit';
import { blade, rng, strip, tube } from './kitExtra';
import { objectMaterial } from './materials';

/**
 * Potted kumquat (calamondin) as shops put out for Chinese New Year, from the one at a restaurant
 * door in "Pagoda Street, Singapore, 2025 (02)" (docs/objects/notes/pottedKumquat.md): a red
 * tapered pot with a rolled rim and a wide yellow band carrying dark characters, about 0.3 m tall;
 * a dense, column-shaped bush rising about 0.78 m above the rim, dark glossy leaves, orange fruit
 * 3-4 cm across all over it, red ribbon bows and striped curly streamers tied in.
 *
 * Real geometry: the pot (foot, wall, rolled rim, inside to the soil), soil, trunk, branches and
 * twigs, every leaf (a folded blade), every fruit with its stalk, bows (loops, tails, knot) and
 * helical streamers. The far level is the pot and one textured canopy shape.
 *
 * Local frame: pot centre on the ground at the origin, y up.
 * Triangles (measured): LOD 0 38,256 (pot 2,960, plant 35,296); LOD 1 7,680; LOD 2 252.
 * Textures: one 1024 set `kumquat` (albedo, normal, ORM) and the shared plastic detail tile.
 */
export const KUMQUAT_RECTS = {
  pot: [0, 0, 1024, 380],
  soil: [0, 384, 300, 300],
  potIn: [304, 384, 400, 40],
  bark: [304, 428, 400, 60],
  fruit: [304, 492, 200, 100],
  ribbon: [508, 492, 196, 48],
  streamer: [508, 544, 196, 40],
  twig: [304, 596, 200, 20],
  knot: [508, 588, 60, 60],
  leaf0: [708, 384, 76, 200],
  leaf1: [787, 384, 76, 200],
  leaf2: [866, 384, 76, 200],
  leaf3: [945, 384, 76, 200],
  blob: [0, 688, 512, 256],
} satisfies Record<string, Rect>;

export const KUMQUAT = {
  potH: 0.3,
  rimR: 0.186,
  /** the printed band on the wall of the pot */
  band: [0.092, 0.236] as const,
  soilY: 0.262,
  /** canopy: from just above the rim to the top of the bush */
  y0: 0.3,
  y1: 1.085,
  r: 0.25,
  leafLen: 0.056,
  leafHalf: 0.0155,
};
type Q = 0 | 1 | 2;

/** canopy radius at height y */
export function kumquatEnvelope(y: number) {
  const t = (y - KUMQUAT.y0) / (KUMQUAT.y1 - KUMQUAT.y0);
  if (t <= 0 || t >= 1) return 0;
  return KUMQUAT.r * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.6)), 0.5) * (0.82 + 0.18 * Math.min(1, t * 4));
}

/** pot wall radius outside at height y */
const wallR = (y: number) => THREE.MathUtils.lerp(0.128, 0.17, (y - 0.004) / 0.258);

const POT: ProfPt[] = [
  [0.0005, 0.007], [0.1, 0.007, 's'], [0.106, 0.0, 's'], [0.124, 0.0, 's'], [0.128, 0.004, 's'],
  [0.17, 0.262, 's'], [0.181, 0.2635], [0.186, 0.272], [0.1855, 0.289], [0.181, 0.2975], [0.174, 0.3], [0.168, 0.297, 's'],
];
const POT_IN: ProfPt[] = [[0.168, 0.297], [0.1655, 0.258]];

function pot(m: Mesher, q: Q) {
  const R = KUMQUAT_RECTS;
  if (q === 2) {
    // the same stations as the close-up profile, so the band stays on its texels
    lathe(m, [POT[0], POT[1], POT[2], POT[3], POT[4], POT[5], [0.186, 0.272, 's'], [0.181, 0.2975, 's'], POT[11]], R.pot, { seg: 8, sub: 1 });
    lathe(m, [[0.168, 0.297, 's'], [0.0005, 0.285]], R.soil, { seg: 8, sub: 1 });
    return;
  }
  lathe(m, POT, R.pot, { seg: q === 0 ? 48 : 16, sub: q === 0 ? 2 : 1 });
  lathe(m, POT_IN, R.potIn, { seg: q === 0 ? 48 : 16, sub: 1 });
  // soil, a little mounded round the trunk
  lathe(m, q === 0 ? [[0.1655, 0.2575, 's'], [0.15, 0.2605], [0.11, 0.2625], [0.06, 0.2655], [0.02, 0.271], [0.0005, 0.272]] : [[0.1655, 0.2575, 's'], [0.0005, 0.27]], R.soil, { seg: q === 0 ? 40 : 12, sub: q === 0 ? 2 : 1 });
  if (q === 0) {
    // four low feet under the base (moulded)
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4;
      rbox(m, 0.03, 0.006, 0.014, 0.002, [R.pot[0] + 4, R.pot[1] + R.pot[3] - 12, 40, 10], new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(0, 0.003, 0.114)), { seg: 1 });
    }
  }
}

interface Leaf { p: THREE.Vector3; dir: THREE.Vector3; nrm: THREE.Vector3; len: number; depth: number }
interface Fruit { p: THREE.Vector3; r: number; from: THREE.Vector3; spin: number }
interface Plant { trunk: THREE.Vector3[]; branches: THREE.Vector3[][]; twigs: THREE.Vector3[][]; leaves: Leaf[]; fruits: Fruit[]; bows: { p: THREE.Vector3; a: number }[] }

let plantCache: Plant | null = null;
/** The plant's skeleton, grown once from a fixed seed: every level of detail draws from it. */
function grow(): Plant {
  if (plantCache) return plantCache;
  const K = KUMQUAT;
  const rnd = rng(20250224);
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const trunkTop = V(0.008, 0.47, -0.004);
  const trunk = new THREE.CatmullRomCurve3([V(0, K.soilY + 0.004, 0), V(0.006, 0.34, 0.004), V(0.002, 0.41, -0.006), trunkTop]).getPoints(8);
  const branches: THREE.Vector3[][] = [];
  const NB = 11;
  for (let b = 0; b < NB; b++) {
    // three low boughs spread over the rim, the rest rise inside the column; one leader
    const low = b < 3, leader = b === NB - 1;
    const a = (b / NB) * Math.PI * 2 * 1.618 * 3 + rnd() * 0.5;
    const y1 = leader ? K.y1 - 0.2 : low ? 0.4 + rnd() * 0.08 : 0.56 + ((b - 3) / (NB - 4)) * 0.3 + rnd() * 0.04;
    const r1 = leader ? 0.01 : kumquatEnvelope(y1) * (low ? 0.66 : 0.58);
    const y0 = low ? 0.33 + rnd() * 0.06 : 0.4 + rnd() * 0.07;
    const start = V(0.004, y0, 0);
    const end = V(Math.cos(a) * r1, y1, Math.sin(a) * r1);
    const mid = start.clone().lerp(end, 0.5).add(V(Math.cos(a) * r1 * (low ? 0.1 : 0.28), low ? -0.01 : -0.03, Math.sin(a) * r1 * (low ? 0.1 : 0.28)));
    branches.push(new THREE.CatmullRomCurve3([start, mid, end]).getPoints(7));
  }
  const twigs: THREE.Vector3[][] = [];
  const leaves: Leaf[] = [];
  const fruits: Fruit[] = [];
  const up = V(0, 1, 0);
  const depthOf = (p: THREE.Vector3) => { const e = kumquatEnvelope(p.y); return e > 0.01 ? Math.hypot(p.x, p.z) / e : 1; };
  branches.forEach((br, bi) => {
    const curve = new THREE.CatmullRomCurve3(br);
    const NT = 21;
    for (let t = 0; t < NT; t++) {
      // the last twigs carry on from the end of the bough, so no bare stick stands out of the bush
      const s = t >= NT - 2 ? 1 : 0.14 + 0.86 * ((t + rnd() * 0.8) / NT);
      const o = curve.getPoint(Math.min(1, s));
      // heading: out from the axis, turned round it, tilted up or down
      const a = Math.atan2(o.z, o.x) + (rnd() - 0.5) * 2.6 + (bi === NB - 1 ? t * 2.4 : 0);
      const tilt = t >= NT - 2 ? 0.5 + rnd() * 0.7 : (rnd() - 0.4) * 1.0;
      const d = V(Math.cos(a) * Math.cos(tilt), Math.sin(tilt), Math.sin(a) * Math.cos(tilt));
      // long enough to reach the canopy surface (march out until the envelope is left)
      let len = 0.04;
      const probe = new THREE.Vector3();
      while (len < 0.21) {
        probe.copy(o).addScaledVector(d, len + 0.012);
        if (Math.hypot(probe.x, probe.z) > kumquatEnvelope(probe.y) * (0.95 + rnd() * 0.1) || probe.y < K.y0 + 0.01) break;
        len += 0.012;
      }
      const tip = o.clone().addScaledVector(d, len);
      const bend = o.clone().lerp(tip, 0.55).add(V((rnd() - 0.5) * 0.02, 0.012 - rnd() * 0.02, (rnd() - 0.5) * 0.02));
      const tw = new THREE.CatmullRomCurve3([o, bend, tip]);
      twigs.push(tw.getPoints(4));
      // leaves up the twig in a spiral, the last ones at the tip
      const n = Math.max(4, Math.round(len / 0.0165));
      let ph = rnd() * 6.28;
      for (let i = 0; i < n; i++) {
        const u = 0.18 + 0.82 * (i / (n - 1));
        const p = tw.getPoint(u);
        const tg = tw.getTangent(u).normalize();
        ph += 2.4 + (rnd() - 0.5) * 0.5;
        const side = new THREE.Vector3().crossVectors(tg, Math.abs(tg.y) > 0.9 ? V(1, 0, 0) : up).normalize();
        const side2 = new THREE.Vector3().crossVectors(tg, side);
        const out = side.multiplyScalar(Math.cos(ph)).addScaledVector(side2, Math.sin(ph));
        const open = i >= n - 2 ? 0.35 : 0.75 + rnd() * 0.5;
        const dir = tg.clone().multiplyScalar(Math.cos(open)).addScaledVector(out, Math.sin(open));
        // leaves turn their face to the light: mostly upward, a little away from the stem
        dir.y += 0.12 - rnd() * 0.3;
        dir.normalize();
        const nrm = up.clone().multiplyScalar(0.9).addScaledVector(out, 0.5).add(V((rnd() - 0.5) * 0.7, 0, (rnd() - 0.5) * 0.7));
        nrm.addScaledVector(dir, -nrm.dot(dir)).normalize();
        leaves.push({ p, dir, nrm, len: K.leafLen * (0.72 + rnd() * 0.5) * (i >= n - 2 ? 0.8 : 1), depth: depthOf(p.clone().addScaledVector(dir, K.leafLen * 0.5)) });
      }
      // fruit hang from the outer part of about a third of the twigs, singly or in pairs
      if (rnd() < 0.5 && len > 0.06) {
        const nf = rnd() < 0.3 ? 2 : 1;
        for (let f = 0; f < nf; f++) {
          const u = 0.6 + rnd() * 0.38;
          const from = tw.getPoint(u);
          const r = 0.0155 + rnd() * 0.0045;
          const p = from.clone().add(V((rnd() - 0.5) * 0.02, -r - 0.006 - rnd() * 0.006, (rnd() - 0.5) * 0.02));
          if (fruits.length < 72 && depthOf(p) > 0.62 && fruits.every((o2) => o2.p.distanceTo(p) > r + o2.r + 0.002)) fruits.push({ p, r, from, spin: rnd() * 6.28 });
        }
      }
    }
  });
  // bows tied on the outside of the bush
  const bows = [[0.62, 0.9], [0.84, 3.3], [0.74, 5.1], [0.8, 1.9], [0.52, 4.0]].map(([y, a]) => {
    const r = kumquatEnvelope(y) * 0.98;
    return { p: V(Math.cos(a) * r, y, Math.sin(a) * r), a };
  });
  return (plantCache = { trunk, branches, twigs, leaves, fruits, bows });
}

const leafHalf = (w: number) => (t: number) => (t > 0.999 ? 0 : w * (0.14 + 0.86 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t * 0.96 + 0.04), 0.82)), 0.62)));

function addLeaf(m: Mesher, l: Leaf, scale: number, q: Q, i: number) {
  const R = KUMQUAT_RECTS;
  const X = new THREE.Vector3().crossVectors(l.nrm, l.dir).normalize();
  const Y = new THREE.Vector3().crossVectors(l.dir, X);
  const m4 = new THREE.Matrix4().makeBasis(X, Y, l.dir).setPosition(l.p);
  // inner leaves take the shaded variants; one outer leaf in six is young and paler
  const rect = l.depth < 0.5 ? R.leaf3 : l.depth < 0.78 ? R.leaf2 : i % 6 === 0 ? R.leaf1 : R.leaf0;
  const len = l.len * scale;
  blade(m, m4, len, leafHalf(len * (KUMQUAT.leafHalf / KUMQUAT.leafLen) * (1 + (scale - 1) * 0.3)), rect, q === 0 ? { nL: 3, ts: l.depth < 0.99 ? [0, 0.4, 1] : [0, 0.2, 0.58, 1], fold: 0.22 + (i % 5) * 0.03, curl: 0.1 + (i % 7) * 0.02 } : { nL: 1, ts: [0, 0.45, 1], fold: 0.25, curl: 0.12 });
}

function addFruit(m: Mesher, f: Fruit, q: Q) {
  const R = KUMQUAT_RECTS;
  const from = m.vertexCount;
  const r = f.r;
  // a calamondin is a slightly flattened sphere with a dimple at the stalk
  const prof: ProfPt[] = q === 0
    ? [[0.0004, -r * 0.93], [r * 0.45, -r * 0.84], [r * 0.83, -r * 0.5], [r, 0], [r * 0.86, r * 0.47], [r * 0.48, r * 0.84], [0.0004, r * 0.87]]
    : [[0.0004, -r * 0.93], [r * 0.83, -r * 0.5], [r, 0.05 * r], [r * 0.6, r * 0.78], [0.0004, r * 0.88]];
  lathe(m, prof, R.fruit, { seg: q === 0 ? 10 : 5, sub: 1, seam: f.spin });
  m.transform(from, new THREE.Matrix4().makeTranslation(f.p.x, f.p.y, f.p.z).multiply(new THREE.Matrix4().makeRotationX(Math.sin(f.spin) * 0.35)));
  if (q === 0) tube(m, [f.from, f.from.clone().lerp(f.p, 0.5).add(new THREE.Vector3(0, r * 0.5, 0)), f.p.clone().add(new THREE.Vector3(0, r * 0.84, 0))], 0.0011, 4, R.twig);
}

/** A ribbon bow: two loops, two tails and the knot. Local frame at p: outward, tangent, up. */
function addBow(m: Mesher, p: THREE.Vector3, a: number, q: Q, k: number) {
  const R = KUMQUAT_RECTS;
  const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), tan = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), up = new THREE.Vector3(0, 1, 0);
  const at = (t: number, o: number, u: number) => p.clone().addScaledVector(tan, t).addScaledVector(out, o).addScaledVector(up, u);
  const W = 0.024, n = q === 0 ? 12 : 5;
  for (const s of [-1, 1]) {
    // loop: out from the knot, round, and back, lifted a little; the ribbon's width stands upright
    const tilt = 0.3 * s + (k % 3) * 0.1;
    const path: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * Math.PI * 2;
      const lx = s * 0.05 * (1 - Math.cos(u)) * 0.5 * 2, lo = 0.022 * Math.sin(u) + 0.008;
      path.push(at(lx * Math.cos(tilt), lo, Math.abs(lx) * Math.sin(Math.abs(tilt)) + 0.004));
    }
    strip(m, path, () => up.clone().addScaledVector(tan, -0.25 * s), W, R.ribbon);
    // tail: down and outward, with a soft wave, cut on the slant
    const tail: THREE.Vector3[] = [];
    const nt = q === 0 ? 8 : 3;
    for (let i = 0; i <= nt; i++) {
      const u = i / nt;
      tail.push(at(s * (0.012 + 0.05 * u), 0.012 + 0.012 * Math.sin(u * 5 + k), -0.105 * u * (0.85 + 0.15 * s)));
    }
    strip(m, tail, () => tan.clone().addScaledVector(up, 0.5 * s).addScaledVector(out, 0.2), (t) => W * (1 - 0.15 * t), R.ribbon);
  }
  rbox(m, 0.016, 0.02, 0.012, 0.004, R.knot, new THREE.Matrix4().makeBasis(tan, up, out).setPosition(at(0, 0.012, 0.004)), { seg: 1 });
  if (q === 0) {
    // two curly streamers: narrow striped ribbon drawn over a blade so that it springs into a helix
    for (const s of [-1, 1]) {
      const path: THREE.Vector3[] = [];
      const L = 0.13 + 0.03 * ((k + s + 3) % 3), turns = 6;
      const N = turns * 10;
      for (let i = 0; i <= N; i++) {
        const u = i / N, ang = u * turns * Math.PI * 2 + k;
        const rr = 0.0075 * Math.min(1, u * 8);
        path.push(at(s * (0.018 + 0.02 * u) + Math.cos(ang) * rr, 0.016 + 0.01 * u + Math.sin(ang) * rr, -L * u));
      }
      strip(m, path, () => up, 0.0055, R.streamer);
    }
  }
}

function plantGeometry(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = KUMQUAT_RECTS;
  const K = KUMQUAT;
  if (q === 2) {
    // one canopy shape carrying a baked picture of leaves and fruit
    const prof: ProfPt[] = [];
    for (let i = 0; i <= 6; i++) { const y = K.y0 + 0.01 + ((K.y1 - K.y0 - 0.02) * i) / 6; prof.push([Math.max(0.0005, kumquatEnvelope(y) * 0.97), y]); }
    lathe(m, prof, R.blob, { seg: 9, sub: 1 });
    return m.build();
  }
  const P = grow();
  tube(m, P.trunk, (t) => 0.0125 - 0.003 * t, q === 0 ? 8 : 4, R.bark);
  for (const b of P.branches) tube(m, q === 0 ? b : [b[0], b[3], b[7]], (t) => 0.0065 - 0.004 * t, q === 0 ? 6 : 3, R.bark);
  if (q === 0) for (const t of P.twigs) tube(m, [t[0], t[2], t[4]], (u) => 0.0022 - 0.001 * u, 3, R.twig);
  // the street level keeps every fourth leaf, drawn larger, so the bush stays as full
  P.leaves.forEach((l, i) => { if (q === 0 || i % 4 === 0) addLeaf(m, l, q === 0 ? 1 : 1.9, q, i); });
  P.fruits.forEach((f, i) => { if (q === 0 || i % 3 !== 2) addFruit(m, f, q); });
  P.bows.forEach((b, k) => addBow(m, b.p, b.a, q, k));
  return m.build();
}

function potGeometry(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  pot(m, q);
  return m.build();
}

/** What the baker rasterises: pot, soil, trunk and branches, with the canopy shape as an occluder. */
export function kumquatBakeGeometry(): THREE.BufferGeometry {
  const m = new Mesher();
  pot(m, 0);
  const P = grow();
  tube(m, P.trunk, (t) => 0.0125 - 0.003 * t, 8, KUMQUAT_RECTS.bark);
  for (const b of P.branches) tube(m, b, (t) => 0.0065 - 0.004 * t, 6, KUMQUAT_RECTS.bark);
  const prof: ProfPt[] = [];
  for (let i = 0; i <= 10; i++) { const y = KUMQUAT.y0 + 0.03 + ((KUMQUAT.y1 - KUMQUAT.y0 - 0.04) * i) / 10; prof.push([Math.max(0.0005, kumquatEnvelope(y) * 0.9), y]); }
  lathe(m, prof, KUMQUAT_RECTS.blob, { seg: 20, sub: 1 });
  return m.build();
}
export const kumquatWallR = wallR;
export const kumquatCounts = () => { const P = grow(); return { leaves: P.leaves.length, fruit: P.fruits.length, twigs: P.twigs.length, branches: P.branches.length, bows: P.bows.length }; };

const cache = new Map<string, THREE.BufferGeometry>();
export function kumquatGeometry(part: 'pot' | 'plant', q: Q): THREE.BufferGeometry {
  const k = part + q;
  let g = cache.get(k);
  if (!g) cache.set(k, (g = part === 'pot' ? potGeometry(q) : plantGeometry(q)));
  return g;
}

export function buildPottedKumquat(): DetailObject {
  const lod = (q: Q) => new ObjectLod([
    { name: 'kumquatPot', geometry: kumquatGeometry('pot', q), material: objectMaterial({ set: 'kumquat', finish: 'plastic', level: q, detailStrength: 0.6, farRoughness: 0.55 }) },
    { name: 'kumquatPlant', geometry: kumquatGeometry('plant', q), material: objectMaterial({ set: 'kumquat', finish: 'plastic', level: q, detailStrength: 0.25, detailRough: 0.2, farRoughness: 0.6, side: THREE.DoubleSide }) },
  ]);
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [7, 24], setNight() {} };
}
