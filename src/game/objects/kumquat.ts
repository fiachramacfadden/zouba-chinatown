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
 * Real geometry at the close level: the pot (foot, wall, rolled rim, inside to the soil), soil,
 * trunk, branches and twigs, every leaf (a folded blade), every fruit with its stalk, bows (loops,
 * tails, knot) and helical streamers; a dark leafy core inside the bush closes every gap. The
 * canopy is an even rounded column: leaves on the twigs fill it and a shell of leaf sprays set all
 * over its surface makes the outline. Street level: the core, one large folded leaf per spray (two
 * triangles each), eight-sided fruit, simple bows. Far level: the pot and one textured canopy shape.
 * Leaves let the sun through (brighter and yellower when lit from behind; see leafMaterial).
 *
 * Local frame: pot centre on the ground at the origin, y up.
 * Triangles (measured): see docs/objects/notes/pottedKumquat.md.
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
  core: [516, 688, 312, 156],
  /** an old leaf yellowing (green held along the veins) and a damaged one (spots, a miner's trail, a bite) */
  leaf4: [832, 592, 76, 200],
  leaf5: [911, 592, 76, 200],
  calyx: [832, 796, 60, 60],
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
  r: 0.232,
  leafLen: 0.056,
  leafHalf: 0.0155,
};
type Q = 0 | 1 | 2;

/**
 * Canopy radius at height y: an even column with a rounded top, drawn in a little above the rim
 * (the photograph shows a dense column up to the underside of the menu stand, at least 0.39 m wide).
 */
export function kumquatEnvelope(y: number) {
  const t = (y - KUMQUAT.y0) / (KUMQUAT.y1 - KUMQUAT.y0);
  if (t <= 0 || t >= 1) return 0;
  const foot = (0.3 + 0.7 * Math.min(1, Math.sqrt(t / 0.06))) * (0.8 + 0.2 * Math.min(1, t / 0.2));
  const top = t < 0.6 ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.6) / 0.4, 2)));
  return KUMQUAT.r * foot * top;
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
    // the same stations as the close-up profile, so the band stays on its texels
    lathe(m, [POT[0], POT[1], POT[2], POT[3], POT[4], POT[5], [0.186, 0.272, 's'], [0.181, 0.2975, 's'], POT[11]], R.pot, { seg: 7, sub: 1 });
    lathe(m, [[0.168, 0.297, 's'], [0.0005, 0.285]], R.soil, { seg: 7, sub: 1 });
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

interface Leaf { p: THREE.Vector3; dir: THREE.Vector3; nrm: THREE.Vector3; len: number; depth: number; out?: THREE.Vector3 }
interface Fruit { p: THREE.Vector3; r: number; from: THREE.Vector3; spin: number }
interface Plant { trunk: THREE.Vector3[]; branches: THREE.Vector3[][]; twigs: THREE.Vector3[][]; leaves: Leaf[]; shell: Leaf[][]; fruits: Fruit[]; bows: { p: THREE.Vector3; a: number }[] }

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
    }
  });
  // ---- the shell: sprays of leaves set evenly all over the canopy surface, facing out ----------
  const N = 64, cum: number[] = [0];
  const yAt = (i: number) => K.y0 + ((K.y1 - K.y0) * i) / N;
  for (let i = 0; i < N; i++) {
    const ya = yAt(i), yb = yAt(i + 1), ra = kumquatEnvelope(ya + 1e-4), rb = kumquatEnvelope(yb - 1e-4);
    cum.push(cum[i] + ((ra + rb) / 2) * Math.hypot(yb - ya, rb - ra));
  }
  const yOfArea = (f: number) => {
    const target = f * cum[N];
    let i = 0;
    while (i < N - 1 && cum[i + 1] < target) i++;
    return yAt(i) + ((target - cum[i]) / Math.max(1e-9, cum[i + 1] - cum[i])) * (yAt(1) - yAt(0));
  };
  const surface = (f: number, a: number, inset: number) => {
    const y = yOfArea(f), r = kumquatEnvelope(y), slope = (kumquatEnvelope(y + 0.004) - kumquatEnvelope(y - 0.004)) / 0.008;
    const n = V(Math.cos(a), -slope, Math.sin(a)).normalize();
    return { o: V(Math.cos(a) * r, y, Math.sin(a) * r).addScaledVector(n, -inset), n };
  };
  const shell: Leaf[][] = [];
  const NS = 330;
  for (let i = 0; i < NS; i++) {
    const { o, n } = surface((i + 0.5) / NS, i * 2.39996 + rnd() * 0.5, 0.026 + rnd() * 0.012);
    const tan = new THREE.Vector3().crossVectors(up, n).normalize();
    const bit = new THREE.Vector3().crossVectors(n, tan);
    const spray: Leaf[] = [];
    const nl = 4;
    const turn = rnd() * 6.28;
    for (let k = 0; k < nl; k++) {
      // the first leaf of a spray lies most nearly along the surface normal (the street level keeps only it)
      const a = turn + (k / nl) * Math.PI * 2 + (rnd() - 0.5) * 0.7, open = k === 0 ? 0.35 + rnd() * 0.3 : 0.75 + rnd() * 0.5;
      const dir = n.clone().multiplyScalar(Math.cos(open)).addScaledVector(tan, Math.sin(open) * Math.cos(a)).addScaledVector(bit, Math.sin(open) * Math.sin(a));
      dir.y += 0.1 - rnd() * 0.35;
      dir.normalize();
      const nrm = up.clone().multiplyScalar(0.7).addScaledVector(n, 0.6).add(V((rnd() - 0.5) * 0.6, 0, (rnd() - 0.5) * 0.6));
      nrm.addScaledVector(dir, -nrm.dot(dir)).normalize();
      spray.push({ p: o.clone().add(V((rnd() - 0.5) * 0.012, (rnd() - 0.5) * 0.012, (rnd() - 0.5) * 0.012)), dir, nrm, len: K.leafLen * (0.85 + rnd() * 0.45), depth: 1, out: n });
    }
    shell.push(spray);
  }
  // ---- fruit at the surface, singly or in pairs, none nearer than 5 cm to the next ---------------
  for (let i = 0; i < 700 && fruits.length < 84; i++) {
    const { o, n } = surface(0.06 + rnd() * 0.84, rnd() * Math.PI * 2, 0.004 + rnd() * 0.016);
    const r = 0.0155 + rnd() * 0.0045;
    const p = o.clone();
    if (fruits.some((f) => f.p.distanceTo(p) < 0.046)) continue;
    fruits.push({ p, r, from: p.clone().addScaledVector(n, -0.03).add(V(0, 0.03, 0)), spin: rnd() * 6.28 });
    if (rnd() < 0.3 && fruits.length < 84) {
      const p2 = p.clone().add(V((rnd() - 0.5) * 0.03, -0.012 - rnd() * 0.01, (rnd() - 0.5) * 0.03).addScaledVector(n, 0.004));
      p2.sub(p).setLength(r * 2 + 0.003).add(p);
      fruits.push({ p: p2, r: r * (0.85 + rnd() * 0.2), from: p.clone().addScaledVector(n, -0.03).add(V(0, 0.03, 0)), spin: rnd() * 6.28 });
    }
  }
  // bows tied on the outside of the bush
  const bows = [[0.62, 0.9], [0.84, 3.3], [0.74, 5.1], [0.8, 1.9], [0.52, 4.0]].map(([y, a]) => {
    const r = kumquatEnvelope(y) * 0.98;
    return { p: V(Math.cos(a) * r, y, Math.sin(a) * r), a };
  });
  return (plantCache = { trunk, branches, twigs, leaves, shell, fruits, bows });
}

/**
 * A citrus leaf as a curved surface rather than a folded blade: elliptic with a short point, the
 * midrib sunk in a groove on the upper face, each half arched and its margin turned down, the
 * whole leaf bowed along its length and a little twisted; smooth normals. `bite` takes a bite out
 * of one margin (a caterpillar's), so the outline is not always whole. Local frame as `blade`:
 * stalk at the origin, tip along +z, upper face +y.
 */
function citrusLeaf(m: Mesher, m4: THREE.Matrix4, len: number, half: (t: number) => number, rect: Rect, o: { ss: readonly number[]; ts: readonly number[]; fold: number; droop: number; curl: number; twist: number; bite?: { side: number; t: number; r: number } }) {
  const base = m.vertexCount, A = m.atlas;
  const nm = new THREE.Matrix3().getNormalMatrix(m4);
  const maxHalf = Math.max(...Array.from({ length: 17 }, (_, i) => half(i / 16))) || 1e-6;
  const P = (t: number, s: number, out: THREE.Vector3) => {
    let h = half(t);
    const b = o.bite;
    if (b && Math.sign(s) === b.side) {
      // a round bite: the margin cut back where it passes the bite's centre
      const d = Math.abs(t - b.t) / b.r;
      if (d < 1) h *= 1 - 0.55 * Math.sqrt(1 - d * d) * Math.min(1, Math.abs(s) * 1.5);
    }
    const x = h * s;
    // groove at the midrib, the halves rising from it, arched, the margin turned down
    const arch = o.fold * h * (Math.abs(s) - 0.85 * s * s) - o.droop * h * Math.pow(Math.abs(s), 3);
    const groove = -0.0006 * Math.exp(-Math.pow(s * h / 0.0012, 2));
    const y = arch + groove - o.curl * len * t * t;
    // twist about the length
    const tw = o.twist * t;
    return out.set(x * Math.cos(tw) - y * Math.sin(tw), x * Math.sin(tw) + y * Math.cos(tw), t * len);
  };
  const p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), nn = new THREE.Vector3();
  for (const t of o.ts) {
    for (const s of o.ss) {
      P(t, s, p);
      const et = 0.01, es = 0.02;
      P(Math.min(1, t + et), s, a); P(Math.max(0, t - et), s, b); a.sub(b);
      P(t, Math.min(1, s + es), c); P(t, Math.max(-1, s - es), d); c.sub(d);
      nn.crossVectors(a, c);
      if (t > 0.999 || nn.lengthSq() < 1e-14) nn.set(0, 1, 0);
      nn.normalize();
      p.applyMatrix4(m4);
      nn.applyMatrix3(nm).normalize();
      m.pos.push(p.x, p.y, p.z);
      m.nor.push(nn.x, nn.y, nn.z);
      m.uv.push((rect[0] + (0.5 + (0.5 * half(t) * s) / maxHalf) * rect[2]) / A, 1 - (rect[1] + (1 - t) * rect[3]) / A);
      m.duv.push(half(t) * s, t * len);
    }
  }
  const w = o.ss.length;
  for (let j = 0; j < o.ts.length - 1; j++)
    for (let k = 0; k < w - 1; k++) {
      const v0 = base + j * w + k, v1 = v0 + 1, v2 = v0 + w, v3 = v2 + 1;
      m.idx.push(v0, v2, v1, v1, v2, v3);
    }
}

const leafHalf = (w: number) => (t: number) => (t > 0.999 ? 0 : w * (0.14 + 0.86 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t * 0.96 + 0.04), 0.82)), 0.62)));

const SS0 = [-1, -0.45, 0, 0.45, 1] as const, SS1 = [-1, 0, 1] as const;
function addLeaf(m: Mesher, l: Leaf, scale: number, q: Q, i: number) {
  const R = KUMQUAT_RECTS;
  const X = new THREE.Vector3().crossVectors(l.nrm, l.dir).normalize();
  const Y = new THREE.Vector3().crossVectors(l.dir, X);
  const m4 = new THREE.Matrix4().makeBasis(X, Y, l.dir).setPosition(l.p);
  // inner leaves take the shaded variants; among the outer ones one in six is young and paler,
  // one in twenty-three old and yellowing, one in seventeen spotted or eaten
  const h = Math.sin(i * 78.233 + 1.3) * 43758.5453, r = h - Math.floor(h);
  const old = r < 0.022, hurt = !old && r < 0.08;
  const rect = l.depth < 0.5 ? R.leaf3 : l.depth < 0.78 ? (old ? R.leaf4 : R.leaf2) : old ? R.leaf4 : hurt ? R.leaf5 : i % 6 === 0 ? R.leaf1 : R.leaf0;
  const len = l.len * scale;
  const half = leafHalf(len * (KUMQUAT.leafHalf / KUMQUAT.leafLen) * (1 + (scale - 1) * 0.3) * (0.88 + 0.24 * ((r * 7.3) % 1)));
  if (q !== 0) {
    blade(m, m4, len, half, rect, { nL: 1, ts: [0, 0.45, 1], fold: 0.25, curl: 0.12 });
    return;
  }
  const r2 = (r * 13.7) % 1, r3 = (r * 31.1) % 1;
  citrusLeaf(m, m4, len, half, rect, {
    ss: l.out ? SS0 : SS1,
    ts: l.out ? [0, 0.18, 0.45, 0.75, 1] : [0, 0.3, 0.65, 1],
    fold: 0.16 + 0.18 * r2, droop: 0.12 + 0.22 * r3, curl: 0.04 + 0.16 * ((r * 5.1) % 1) + (old ? 0.1 : 0), twist: (r3 - 0.5) * 0.6,
    bite: hurt && r2 < 0.5 ? { side: r3 < 0.5 ? -1 : 1, t: 0.35 + 0.4 * r2, r: 0.12 + 0.1 * r3 } : undefined,
  });
}

/**
 * Street level: a spray as large folded kites (two triangles each, sharing the midrib) laid on the
 * canopy surface like shingles, on the same leaf cells. Their normals lean to the canopy's own
 * normal, so the bush shades as one mass and the big flat faces do not flash.
 */
function addKite(m: Mesher, l: Leaf, turn: number, scale: number, i: number) {
  const R = KUMQUAT_RECTS;
  const n = l.out!;
  const tan = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), n).normalize();
  const bit = new THREE.Vector3().crossVectors(n, tan);
  const dir = tan.multiplyScalar(Math.cos(turn)).addScaledVector(bit, Math.sin(turn)).multiplyScalar(0.93).addScaledVector(n, 0.3);
  dir.y -= 0.1;
  dir.normalize();
  const X = new THREE.Vector3().crossVectors(n, dir).normalize();
  const Y = new THREE.Vector3().crossVectors(dir, X);
  const rect = i % 11 === 0 ? R.leaf1 : i % 3 === 1 ? R.leaf0 : R.leaf2;
  const len = l.len * scale, w = len * (KUMQUAT.leafHalf / KUMQUAT.leafLen) * 1.2;
  const o = l.p.clone().addScaledVector(dir, -len * 0.42).addScaledVector(n, 0.012);
  const base = m.vertexCount, A = m.atlas;
  const put = (x: number, y: number, z: number, u: number, v: number, nx: number) => {
    m.pos.push(o.x + X.x * x + Y.x * y + dir.x * z, o.y + X.y * x + Y.y * y + dir.y * z, o.z + X.z * x + Y.z * y + dir.z * z);
    const nn = new THREE.Vector3().copy(Y).addScaledVector(X, nx).normalize().multiplyScalar(0.45).addScaledVector(n, 0.55).normalize();
    m.nor.push(nn.x, nn.y, nn.z);
    m.uv.push((rect[0] + u * rect[2]) / A, 1 - (rect[1] + (1 - v) * rect[3]) / A);
    m.duv.push(x, z);
  };
  put(0, 0, 0, 0.5, 0.02, 0);
  put(-w, w * 0.28, len * 0.46, 0.02, 0.46, -0.3);
  put(w, w * 0.28, len * 0.46, 0.98, 0.46, 0.3);
  put(0, -len * 0.08, len, 0.5, 0.99, 0);
  m.idx.push(base, base + 1, base + 3, base, base + 3, base + 2);
}

function addFruit(m: Mesher, f: Fruit, q: Q) {
  const R = KUMQUAT_RECTS;
  const from = m.vertexCount;
  const r = f.r;
  // a calamondin is a slightly flattened sphere, a shallow dimple round the stalk, a tiny point opposite
  const prof: ProfPt[] = q === 0
    ? [[0.0004, -r * 0.91], [r * 0.2, -r * 0.9], [r * 0.5, -r * 0.8], [r * 0.78, -r * 0.55], [r * 0.95, -r * 0.24], [r, 0.02 * r], [r * 0.94, r * 0.33], [r * 0.76, r * 0.62], [r * 0.48, r * 0.82], [r * 0.2, r * 0.86], [0.0004, r * 0.82]]
    : [[0.0004, -r * 0.93], [r * 1.04, -0.02 * r], [0.0004, r * 0.9]];
  lathe(m, prof, R.fruit, { seg: q === 0 ? 16 : 5, sub: 1, seam: f.spin });
  if (q === 0) {
    // the calyx: a small green five-lobed button where the stalk joins, a little proud
    lathe(m, [[0.0004, r * 0.92], [r * 0.16, r * 0.9], [r * 0.3, r * 0.84, 's']], R.calyx, { seg: 10, sub: 1, seam: f.spin, radial: (a, _y, rr) => rr * (0.8 + 0.2 * Math.cos(a * 5)) });
  }
  m.transform(from, new THREE.Matrix4().makeTranslation(f.p.x, f.p.y, f.p.z).multiply(new THREE.Matrix4().makeRotationX(Math.sin(f.spin) * 0.35)));
  if (q === 0) {
    const top = new THREE.Vector3(0, r * 0.9, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.sin(f.spin) * 0.35)).add(f.p);
    tube(m, [f.from, f.from.clone().lerp(top, 0.5).add(new THREE.Vector3(0, r * 0.5, 0)), top], 0.0011, 4, R.twig);
  }
}

/** A ribbon bow: two loops, two tails and the knot. Local frame at p: outward, tangent, up. */
function addBow(m: Mesher, p: THREE.Vector3, a: number, q: Q, k: number) {
  const R = KUMQUAT_RECTS;
  // crumple: satin ribbon that has been tied, crushed in a box and rained on does not keep a
  // smooth curve; every point is pushed by a small smooth field, the width twists and buckles
  const cr = (v: THREE.Vector3, amt: number) => q === 0 ? v.clone().add(new THREE.Vector3(Math.sin(v.y * 310 + k * 1.7 + v.x * 120) * amt, Math.sin(v.z * 290 + k * 2.3 + v.y * 170) * amt, Math.sin(v.x * 330 + k * 0.9 + v.z * 140) * amt)) : v;
  const crumpled = (path: THREE.Vector3[], amt: number) => path.map((v) => cr(v, amt));
  const buckle = (side: THREE.Vector3, i: number) => q === 0 ? side.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), a), 0.35 * Math.sin(i * 1.9 + k * 3.1)) : side;
  const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), tan = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), up = new THREE.Vector3(0, 1, 0);
  const at = (t: number, o: number, u: number) => p.clone().addScaledVector(tan, t).addScaledVector(out, o).addScaledVector(up, u);
  // no two bows alike: size, droop and the two loops of each differ (the photograph's bows are crumpled)
  const big = [1.0, 0.8, 0.92, 0.72, 0.86][k % 5];
  const W = 0.026 * big, n = q === 0 ? 22 : 4;
  for (const s of [-1, 1]) {
    // loop: out from the knot, round, and back, lifted a little; the ribbon's width stands upright
    const tilt = 0.3 * s + (k % 3) * 0.1 - (k % 2 ? 0.25 : 0) * (s + 1);
    const loop = 0.04 * big * (1 + 0.22 * s * ((k % 3) - 1));
    const path: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * Math.PI * 2;
      const lx = s * loop * (1 - Math.cos(u)) * 0.5 * 2, lo = 0.022 * big * Math.sin(u) * (1 + 0.3 * Math.sin(u * 2 + k)) + 0.008;
      path.push(at(lx * Math.cos(tilt), lo, Math.abs(lx) * Math.sin(Math.abs(tilt)) + 0.004));
    }
    strip(m, crumpled(path, 0.0035), (i) => buckle(up.clone().addScaledVector(tan, -0.25 * s), i), (t) => W * (1 - 0.18 * Math.abs(Math.sin(t * 17 + k))), R.ribbon);
    // tail: down and outward, with a soft wave, cut on the slant
    const tail: THREE.Vector3[] = [];
    const nt = q === 0 ? 14 : 2;
    for (let i = 0; i <= nt; i++) {
      const u = i / nt;
      tail.push(at(s * (0.012 + 0.05 * big * u * (1 + 0.3 * ((k + (s > 0 ? 1 : 0)) % 2))), 0.012 + 0.012 * Math.sin(u * 5 + k), -0.105 * big * u * (0.8 + 0.25 * s * (k % 2 ? 1 : -1))));
    }
    strip(m, crumpled(tail, 0.003), (i) => buckle(tan.clone().addScaledVector(up, 0.5 * s).addScaledVector(out, 0.2), i + 3), (t) => W * (1 - 0.15 * t) * (1 - 0.15 * Math.abs(Math.sin(t * 13 + k * 2))), R.ribbon);
  }
  if (q === 0) {
    // the knot, squeezed out of shape
    const f0 = m.vertexCount;
    rbox(m, 0.016 * big, 0.02 * big, 0.012, 0.004, R.knot, new THREE.Matrix4().makeBasis(tan, up, out).setPosition(at(0, 0.012, 0.004)), { seg: 3 });
    for (let i = f0; i < m.vertexCount; i++) {
      const v = cr(new THREE.Vector3(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]), 0.0018);
      m.pos[i * 3] = v.x; m.pos[i * 3 + 1] = v.y; m.pos[i * 3 + 2] = v.z;
    }
  }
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
      strip(m, crumpled(path, 0.0015), () => up, 0.0055, R.streamer);
    }
  }
}

/** The dark leafy mass inside the bush: closes the gaps between leaves at the near levels. */
function core(m: Mesher, seg: number, rows: number) {
  const K = KUMQUAT, prof: ProfPt[] = [];
  for (let i = 0; i <= rows; i++) { const y = K.y0 + 0.012 + ((K.y1 - K.y0 - 0.05) * i) / rows; prof.push([Math.max(0.0005, kumquatEnvelope(y + 0.02) * 0.84 - 0.012), y]); }
  lathe(m, prof, KUMQUAT_RECTS.core, { seg, sub: 1 });
}

function plantGeometry(q: Q): THREE.BufferGeometry {
  const m = new Mesher();
  const R = KUMQUAT_RECTS;
  const K = KUMQUAT;
  if (q === 2) {
    // one canopy shape carrying a baked picture of leaves and fruit
    const prof: ProfPt[] = [];
    for (let i = 0; i <= 5; i++) { const y = K.y0 + 0.004 + ((K.y1 - K.y0 - 0.008) * i) / 5; prof.push([Math.max(0.0005, kumquatEnvelope(y) * 1.04), y]); }
    lathe(m, prof, R.blob, { seg: 7, sub: 1 });
    return m.build();
  }
  const P = grow();
  if (q === 1) {
    tube(m, [P.trunk[0], P.trunk[8]], 0.011, 3, R.bark);
    core(m, 9, 6);
    P.shell.forEach((sp, i) => { addKite(m, sp[0], i * 2.4, 2.3, i); if (i % 2 === 0) addKite(m, sp[1], i * 2.4 + 2.6, 2.0, i + 5); });
    P.fruits.forEach((f, i) => { if (i % 3 !== 2) addFruit(m, f, q); });
    P.bows.forEach((b, k) => addBow(m, b.p, b.a, q, k));
    return m.build();
  }
  tube(m, P.trunk, (t) => 0.0125 - 0.003 * t, 8, R.bark);
  for (const b of P.branches) tube(m, b, (t) => 0.0065 - 0.004 * t, 6, R.bark);
  // only the twigs that can be seen: the low ones over the rim and the outer ones
  for (const t of P.twigs) if (t[4].y < K.y0 + 0.16 || Math.hypot(t[4].x, t[4].z) > kumquatEnvelope(t[4].y) * 0.8) tube(m, [t[0], t[2], t[4]], (u) => 0.0022 - 0.001 * u, 3, R.twig);
  core(m, 20, 12);
  // leaves on the twigs (those deep inside the core are never seen and are left out), then the shell
  // no leaf passes through a fruit
  const clear = (l: Leaf) => { const c = l.p.clone().addScaledVector(l.dir, l.len * 0.5); return !P.fruits.some((f) => f.p.distanceTo(c) < f.r + l.len * 0.3); };
  P.leaves.forEach((l, i) => { if ((l.depth > 0.7 || l.p.y < K.y0 + 0.14) && clear(l)) addLeaf(m, l, 1, q, i); });
  P.shell.forEach((sp, i) => sp.forEach((l, k) => { if (clear(l)) addLeaf(m, l, 1, q, i * 4 + k); }));
  // an under-layer of broad leaves lying on the core, so no gap between sprays shows a bare inside
  P.shell.forEach((sp, i) => addKite(m, { ...sp[0], p: sp[0].p.clone().addScaledVector(sp[0].out!, -0.024) }, i * 2.4 + 1.1, 1.75, i + 2));
  P.fruits.forEach((f) => addFruit(m, f, q));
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
export const KUMQUAT_BOWS = [[0.62, 0.9], [0.84, 3.3], [0.74, 5.1], [0.8, 1.9], [0.52, 4.0]] as const;
export const kumquatWallR = wallR;
export const kumquatCounts = () => { const P = grow(); return { leaves: P.leaves.length, shellLeaves: P.shell.length * 4, fruit: P.fruits.length, twigs: P.twigs.length, branches: P.branches.length, bows: P.bows.length }; };

const cache = new Map<string, THREE.BufferGeometry>();
export function kumquatGeometry(part: 'pot' | 'plant', q: Q): THREE.BufferGeometry {
  const k = part + q;
  let g = cache.get(k);
  if (!g) cache.set(k, (g = part === 'pot' ? potGeometry(q) : plantGeometry(q)));
  return g;
}

// ---- the plant's material: leaves that let the sun through --------------------------------------
// Leaf pixels are told from fruit, wood and ribbon by their place in the atlas (the four leaf
// cells). A leaf lit from behind passes about twice what it reflects, yellower (chlorophyll takes
// the blue and red), less the deeper it sits in the canopy as the sun sees it: the path from the
// leaf to the edge of the canopy towards the sun is found in the plant's own space and the light
// falls off along it. The under face of a leaf is paler and duller. No texture is added.
const LEAF_U0 = (KUMQUAT_RECTS.leaf0[0] - 1) / 1024, LEAF_V0 = 1 - (KUMQUAT_RECTS.leaf0[1] + KUMQUAT_RECTS.leaf0[3] + 1) / 1024, LEAF_V1 = 1 - (KUMQUAT_RECTS.leaf0[1] - 1) / 1024;
const LEAF2_U0 = (KUMQUAT_RECTS.leaf4[0] - 1) / 1024, LEAF2_U1 = (KUMQUAT_RECTS.leaf5[0] + KUMQUAT_RECTS.leaf5[2] + 1) / 1024, LEAF2_V0 = 1 - (KUMQUAT_RECTS.leaf4[1] + KUMQUAT_RECTS.leaf4[3] + 1) / 1024, LEAF2_V1 = 1 - (KUMQUAT_RECTS.leaf4[1] - 1) / 1024;
const LEAF_MASK = /* glsl */ `
  float kqLeaf = max( step( ${LEAF_U0.toFixed(4)}, vMapUv.x ) * step( ${LEAF_V0.toFixed(4)}, vMapUv.y ) * step( vMapUv.y, ${LEAF_V1.toFixed(4)} ),
    step( ${LEAF2_U0.toFixed(4)}, vMapUv.x ) * step( vMapUv.x, ${LEAF2_U1.toFixed(4)} ) * step( ${LEAF2_V0.toFixed(4)}, vMapUv.y ) * step( vMapUv.y, ${LEAF2_V1.toFixed(4)} ) );
  if ( kqLeaf > 0.5 && ! gl_FrontFacing ) diffuseColor.rgb = diffuseColor.rgb * vec3( 1.3, 1.25, 1.1 ) + vec3( 0.008, 0.012, 0.004 );`;
const LEAF_FRAG = /* glsl */ `
  #if NUM_DIR_LIGHTS > 0
  if ( kqLeaf > 0.5 ) {
    vec3 Lv = directionalLights[ 0 ].direction;
    vec3 Lo = normalize( vec3( dot( Lv, normalize( vKqX ) ), dot( Lv, normalize( vKqY ) ), dot( Lv, normalize( vKqZ ) ) ) );
    vec3 P = vKqP;
    float back = saturate( dot( - geometryNormal, Lv ) );
    float a2 = max( dot( Lo.xz, Lo.xz ), 1e-5 );
    float b2 = dot( P.xz, Lo.xz );
    float c2 = dot( P.xz, P.xz ) - ${(KUMQUAT.r * KUMQUAT.r * 0.72).toFixed(5)}; // the leafy shell itself is thin: count the path through the dense part
    float tSide = ( - b2 + sqrt( max( b2 * b2 - a2 * c2, 0.0 ) ) ) / a2;
    float tTop = Lo.y > 1e-4 ? ( ${KUMQUAT.y1.toFixed(3)} - P.y ) / Lo.y : 1e3;
    float reach = exp( - 5.5 * max( 0.0, min( tSide, tTop ) ) );
    vec3 dc = material.diffuseColor;
    vec3 passed = dc * vec3( 6.0, 4.4, 0.7 ) + vec3( 0.02, 0.032, 0.0 ) * step( 0.02, dc.g );
    reflectedLight.directDiffuse += directionalLights[ 0 ].color * ( back * reach ) * RECIPROCAL_PI * passed;
  }
  #endif`;

function leafMaterial(q: Q): THREE.MeshStandardMaterial {
  const m = objectMaterial({ set: 'kumquat', finish: 'plastic', level: q, detailStrength: 0.25, detailRough: 0.2, farRoughness: 0.6, side: THREE.DoubleSide });
  if (m.userData.kumquatLeaf || q === 2) return m;
  m.userData.kumquatLeaf = true;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  const VARY = 'varying vec3 vKqP;\nvarying vec3 vKqX;\nvarying vec3 vKqY;\nvarying vec3 vKqZ;';
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VARY)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vKqP = position;
        {
          mat4 kqMV = modelViewMatrix;
          #ifdef USE_INSTANCING
            kqMV = modelViewMatrix * instanceMatrix;
          #endif
          vKqX = normalize( kqMV[0].xyz ); vKqY = normalize( kqMV[1].xyz ); vKqZ = normalize( kqMV[2].xyz );
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + VARY)
      .replace('#include <map_fragment>', '#include <map_fragment>' + LEAF_MASK)
      // the underside of a citrus leaf is matt and paler; the upper face waxy (from the texture)
      .replace('float metalnessFactor = metalness * texelRoughness.b;', 'float metalnessFactor = metalness * texelRoughness.b;\n  if ( kqLeaf > 0.5 && ! gl_FrontFacing ) roughnessFactor = min( 1.0, roughnessFactor + 0.38 );')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + LEAF_FRAG);
  };
  m.customProgramCacheKey = () => `${key}-kumquatLeaf`;
  return m;
}

export function buildPottedKumquat(): DetailObject {
  const lod = (q: Q) => new ObjectLod([
    { name: 'kumquatPot', geometry: kumquatGeometry('pot', q), material: objectMaterial({ set: 'kumquat', finish: 'plastic', level: q, detailStrength: 0.6, farRoughness: 0.55 }) },
    { name: 'kumquatPlant', geometry: kumquatGeometry('plant', q), material: leafMaterial(q) },
  ]);
  return { lods: [lod(0), lod(1), lod(2)], lodDistances: [6, 22], setNight() {} };
}
