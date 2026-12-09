import { rng, fbm3, type Rng } from './rng';
import type { HeroSpecies } from './types';

// Grows a tree skeleton from botany, in four steps:
//  1. the architecture the species shows in photographs: a clear bole to the first fork, a few
//     ascending scaffold limbs (and for angsana a second tier higher on the leading limb);
//  2. space colonisation (Runions, Lane & Prusinkiewicz 2007): attractor points fill the
//     species' crown envelope, denser toward its outer shell where the leaves are, and branches
//     grow from the scaffolds toward them until the crown is filled;
//  3. the pipe model (Shinozaki 1964): every branch's cross-section carries its children,
//     r^n = sum r_child^n, with n solved so the trunk matches the surveyed girth at 1.3 m;
//  4. sag: each branch bends under the weight of the wood and leaves it carries (Euler-Bernoulli,
//     curvature = moment / (E I)), which gives angsana its hanging outer branchlets; then leafy
//     shoots hang from every branch tip.
// The result is a node graph in metres, y up, trunk base at the origin.

export const enum NodeKind {
  Trunk = 0,
  Scaffold = 1,
  Branch = 2,
  Shoot = 3,
}

export interface Skeleton {
  n: number;
  pos: Float32Array;
  parent: Int32Array;
  radius: Float32Array;
  kind: Uint8Array;
  /** branch order: 0 trunk, 1 scaffold, +1 at every side branch */
  order: Uint8Array;
  children: number[][];
  /** nodes ordered parent before child */
  order0: number[];
  height: number;
  crownR: number;
  crownBase: number;
  trunkR: number;
  forkY: number;
  /** pipe exponent the girth solved to */
  pipeN: number;
  stats: { attractors: number; iterations: number; tips: number; shoots: number; ms: number };
}

export interface GrowOpts {
  /** total height (m); default the species reference */
  height?: number;
  /** girth at 1.3 m (m) */
  girth?: number;
  /** crown spread multiplier (street pruning, room to the facades) */
  spread?: number;
  /** a vertical plane the crown is pruned back from: points with dot(p, n) > d are cut (facade side) */
  prune?: { nx: number; nz: number; d: number };
  /** attractor density multiplier (lower for quick previews) */
  density?: number;
  /** crown lift: nothing hangs below this (m) */
  clearance?: number;
}

const UP = [0, 1, 0] as const;

class Builder {
  pos: number[] = [];
  parent: number[] = [];
  kind: number[] = [];
  order: number[] = [];
  growable: boolean[] = [];
  add(x: number, y: number, z: number, parent: number, kind: NodeKind, order: number, growable: boolean) {
    this.pos.push(x, y, z);
    this.parent.push(parent);
    this.kind.push(kind);
    this.order.push(order);
    this.growable.push(growable);
    return this.parent.length - 1;
  }
  get n() {
    return this.parent.length;
  }
  p(i: number): [number, number, number] {
    return [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]];
  }
}

const norm = (v: number[]) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** a curved limb from node `from`: heading turns from `dir0` toward `dir1` over its length */
function limb(b: Builder, from: number, dir0: number[], dir1: number[], length: number, seg: number, kind: NodeKind, order: number, r: Rng, wobble: number, growable = true) {
  let at = from;
  const steps = Math.max(2, Math.round(length / seg));
  const [x0, y0, z0] = b.p(from);
  let x = x0, y = y0, z = z0;
  const ph = r.next() * 100;
  const out: number[] = [];
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const e = t * t * (3 - 2 * t);
    const d = norm([
      dir0[0] * (1 - e) + dir1[0] * e + fbm3(ph, t * 2.5, 0.3) * wobble,
      dir0[1] * (1 - e) + dir1[1] * e + fbm3(ph + 7, t * 2.5, 1.1) * wobble * 0.5,
      dir0[2] * (1 - e) + dir1[2] * e + fbm3(ph + 13, t * 2.5, 2.7) * wobble,
    ]);
    const l = length / steps;
    x += d[0] * l;
    y += d[1] * l;
    z += d[2] * l;
    at = b.add(x, y, z, at, kind, order, growable);
    out.push(at);
  }
  return out;
}

export function growSkeleton(sp: HeroSpecies, seed: number, o: GrowOpts = {}): Skeleton {
  const t0 = performance.now();
  const r = rng(seed * 7.13 + 1);
  const A = sp.arch;
  const H = (o.height ?? sp.height) * (0.96 + r.next() * 0.08);
  const girth = o.girth ?? sp.girth;
  const trunkR = girth / (2 * Math.PI);
  const sc = H / 20;
  const R = H * sp.crown.spread * (o.spread ?? 1) * (0.92 + r.next() * 0.16);
  const crownBase = H * sp.crown.base * (0.9 + r.next() * 0.2);
  const seg = A.segment * Math.max(0.7, sc);
  const b = new Builder();

  // ---- 1. trunk and scaffolds
  const forkY = r.range(A.forkHeight[0], A.forkHeight[1]) * Math.max(0.6, sc);
  const lean = [r.gauss() * 0.05, 1, r.gauss() * 0.05];
  b.add(0, 0, 0, -1, NodeKind.Trunk, 0, false);
  const trunk = limb(b, 0, norm(lean), norm([lean[0] * 1.6, 1, lean[2] * 1.6]), forkY, 0.25, NodeKind.Trunk, 0, r, 0.04, false);
  const fork = trunk[trunk.length - 1];
  const nScaf = r.int(A.scaffolds[1] - A.scaffolds[0] + 1) + A.scaffolds[0];
  const az0 = r.next() * Math.PI * 2;
  const scaffoldTips: number[] = [];
  const leader = r.int(nScaf);
  for (let i = 0; i < nScaf; i++) {
    const az = az0 + (i / nScaf) * Math.PI * 2 + r.gauss() * 0.25;
    // the leading limb climbs steeper and longer; the others rake out and arch over
    const isLead = i === leader;
    const ang = isLead ? A.scaffoldAngle[0] * 0.7 : r.range(A.scaffoldAngle[0], A.scaffoldAngle[1]);
    const reach = R * r.range(A.scaffoldReach[0], A.scaffoldReach[1]) * (isLead ? 1.15 : 1);
    const d0 = [Math.sin(ang) * Math.cos(az), Math.cos(ang), Math.sin(ang) * Math.sin(az)];
    const ang1 = Math.min(1.35, ang + r.range(0.25, 0.55));
    const d1 = [Math.sin(ang1) * Math.cos(az), Math.cos(ang1), Math.sin(ang1) * Math.sin(az)];
    // forks are staggered over the top half metre of the bole
    const start = i === 0 ? fork : trunk[Math.max(0, trunk.length - 1 - r.int(3))];
    const len = reach / Math.max(0.35, Math.sin((ang + ang1) / 2));
    const nodes = limb(b, start, d0, d1, Math.min(len, H - forkY), seg, NodeKind.Scaffold, 1, r, 0.07);
    scaffoldTips.push(nodes[nodes.length - 1]);
    if (A.secondTier && (isLead || r.next() < 0.45)) {
      // a second tier: two or three limbs off the upper part of this one
      const k = 2 + r.int(2);
      for (let j = 0; j < k; j++) {
        const at = nodes[Math.floor(nodes.length * r.range(0.45, 0.75))];
        const az2 = az + (j - (k - 1) / 2) * 1.3 + r.gauss() * 0.3;
        const a2 = r.range(0.6, 1.0);
        const e0 = [Math.sin(a2) * Math.cos(az2), Math.cos(a2), Math.sin(a2) * Math.sin(az2)];
        const e1 = [Math.sin(a2 + 0.4) * Math.cos(az2), Math.cos(a2 + 0.4), Math.sin(a2 + 0.4) * Math.sin(az2)];
        const sub = limb(b, at, e0, e1, R * r.range(0.3, 0.45), seg, NodeKind.Scaffold, 2, r, 0.08);
        scaffoldTips.push(sub[sub.length - 1]);
      }
    }
  }

  // ---- 2. attractors in the crown envelope
  const Cv = sp.crown;
  const env = (x: number, y: number, z: number) => {
    const v = (y - crownBase) / (H - crownBase);
    if (v < -0.15 || v > 1) return 2;
    const rr = R * Cv.profile(Math.max(0, v));
    // lumpy outline: big lobes where scaffolds lead, so the dome is not a ball
    const lobe = 1 + 0.12 * fbm3(x * 0.18 + seed, y * 0.18, z * 0.18, 2);
    return Math.hypot(x, z) / Math.max(0.01, rr * lobe);
  };
  const pruned = (x: number, z: number) => (o.prune ? x * o.prune.nx + z * o.prune.nz > o.prune.d : false);
  const vol = Math.PI * R * R * (H - crownBase) * 0.6;
  const nAttr = Math.round(vol * A.attractorDensity * (o.density ?? 1) / Math.max(0.5, sc * sc * sc) * sc * sc);
  const att: number[] = [];
  // foliage clumps: branch units with sky between them (a crown is not an even shell)
  const clumps: number[] = [];
  {
    let t = 0;
    const nC = Math.round((Math.PI * R * R * 2) / (Math.PI * Cv.clump * Cv.clump) * 0.9);
    while (clumps.length / 3 < nC && t++ < nC * 200) {
      const x = (r.next() * 2 - 1) * R, z = (r.next() * 2 - 1) * R;
      const y = crownBase + r.next() * (H - crownBase);
      const d = env(x, y, z);
      if (d > 0.98 || d < 0.45 || pruned(x, z)) continue;
      clumps.push(x, y, z);
    }
  }
  let tries = 0;
  while (att.length / 3 < nAttr && tries++ < nAttr * 40) {
    let x: number, y: number, z: number;
    if (clumps.length && r.next() < Cv.clumping) {
      const c = r.int(clumps.length / 3) * 3;
      x = clumps[c] + r.gauss() * Cv.clump * 0.55;
      y = clumps[c + 1] + r.gauss() * Cv.clump * 0.4;
      z = clumps[c + 2] + r.gauss() * Cv.clump * 0.55;
      if (env(x, y, z) > 1.04 || pruned(x, z)) continue;
    } else {
      x = (r.next() * 2 - 1) * R * 1.15;
      z = (r.next() * 2 - 1) * R * 1.15;
      y = crownBase + r.next() * (H - crownBase);
      const d = env(x, y, z);
      if (d > 1) continue;
      if (pruned(x, z)) continue;
      if (r.next() < Cv.shellBias && d < 1 - Cv.shell) continue;
    }
    // the inside of the dome right above the fork stays open (shaded out)
    if (Math.hypot(x, z) < trunkR * 4 && y < crownBase + (H - crownBase) * 0.4) continue;
    att.push(x, y, z);
  }
  const nA = att.length / 3;
  const alive = new Uint8Array(nA).fill(1);

  // ---- 2b. space colonisation
  const infl = A.influence * Math.max(0.7, sc);
  const kill = A.kill * Math.max(0.7, sc);
  const cell = infl;
  const grid = new Map<number, number[]>();
  const key = (cx: number, cy: number, cz: number) => ((cx + 512) * 1024 + (cy + 512)) * 1024 + (cz + 512);
  const insert = (i: number) => {
    if (!b.growable[i]) return;
    const [x, y, z] = b.p(i);
    const k = key(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell));
    let l = grid.get(k);
    if (!l) grid.set(k, (l = []));
    l.push(i);
  };
  for (let i = 0; i < b.n; i++) if (b.kind[i] !== NodeKind.Trunk && b.pos[i * 3 + 1] > forkY * 0.9) insert(i);
  // children count, to avoid regrowing the same direction from a node
  const kids: number[][] = [];
  for (let i = 0; i < b.n; i++) kids.push([]);
  for (let i = 1; i < b.n; i++) kids[b.parent[i]].push(i);
  // kill attractors already reached by the scaffolds
  let iterations = 0;
  for (; iterations < 400; iterations++) {
    const acc = new Map<number, number[]>();
    let live = 0;
    for (let a = 0; a < nA; a++) {
      if (!alive[a]) continue;
      const ax = att[a * 3], ay = att[a * 3 + 1], az = att[a * 3 + 2];
      const cx = Math.floor(ax / cell), cy = Math.floor(ay / cell), cz = Math.floor(az / cell);
      let best = -1, bd = infl * infl;
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          for (let k = -1; k <= 1; k++) {
            const l = grid.get(key(cx + i, cy + j, cz + k));
            if (!l) continue;
            for (const n of l) {
              const dx = b.pos[n * 3] - ax, dy = b.pos[n * 3 + 1] - ay, dz = b.pos[n * 3 + 2] - az;
              const d2 = dx * dx + dy * dy + dz * dz;
              if (d2 < bd) {
                bd = d2;
                best = n;
              }
            }
          }
      if (best < 0) continue;
      if (bd < kill * kill) {
        alive[a] = 0;
        continue;
      }
      live++;
      const d = Math.sqrt(bd);
      let v = acc.get(best);
      if (!v) acc.set(best, (v = [0, 0, 0, 0]));
      v[0] += (ax - b.pos[best * 3]) / d;
      v[1] += (ay - b.pos[best * 3 + 1]) / d;
      v[2] += (az - b.pos[best * 3 + 2]) / d;
      v[3]++;
    }
    if (!live || !acc.size) break;
    let grew = 0;
    for (const [n, v] of acc) {
      const pn = b.parent[n];
      const pd = pn >= 0 ? norm([b.pos[n * 3] - b.pos[pn * 3], b.pos[n * 3 + 1] - b.pos[pn * 3 + 1], b.pos[n * 3 + 2] - b.pos[pn * 3 + 2]]) : [0, 1, 0];
      const g = norm(v);
      const d = norm([g[0] + pd[0] * 0.35, g[1] + pd[1] * 0.35 + A.phototropism, g[2] + pd[2] * 0.35]);
      // no sharp turns back on itself (the attractor field can pull a tip round in a loop)
      if (d[0] * pd[0] + d[1] * pd[1] + d[2] * pd[2] < 0.25 && b.kind[n] === NodeKind.Branch) continue;
      // one growth per direction: a node that already has a child heading this way does not regrow
      let dup = false;
      for (const c of kids[n]) {
        const cd = norm([b.pos[c * 3] - b.pos[n * 3], b.pos[c * 3 + 1] - b.pos[n * 3 + 1], b.pos[c * 3 + 2] - b.pos[n * 3 + 2]]);
        if (cd[0] * d[0] + cd[1] * d[1] + cd[2] * d[2] > 0.9) {
          dup = true;
          break;
        }
      }
      if (dup) continue;
      const newOrder = kids[n].length > 0 ? b.order[n] + 1 : b.order[n];
      const i = b.add(b.pos[n * 3] + d[0] * seg, b.pos[n * 3 + 1] + d[1] * seg, b.pos[n * 3 + 2] + d[2] * seg, n, NodeKind.Branch, Math.min(9, newOrder), true);
      kids.push([]);
      kids[n].push(i);
      insert(i);
      grew++;
    }
    if (!grew) break;
  }

  // ---- 3. leafy shoots from every branch tip (and a few along the last metre)
  let shoots = 0;
  const nBefore = b.n;
  const tipsSC: number[] = [];
  // depth to the farthest tip below each node: leaves clothe the last ~2 m of every branch
  const toTip = new Int32Array(nBefore);
  for (let i = nBefore - 1; i > 0; i--) {
    const p = b.parent[i];
    if (p >= 0) toTip[p] = Math.max(toTip[p], toTip[i] + 1);
  }
  for (let i = 0; i < nBefore; i++) {
    if (b.kind[i] === NodeKind.Trunk) continue;
    if (kids[i].length === 0) tipsSC.push(i);
    else if (toTip[i] <= A.leafyDepth && r.next() < 0.4) tipsSC.push(i);
  }
  for (const tip of tipsSC) {
    const nS = r.int(A.shoots[1] - A.shoots[0] + 1) + A.shoots[0];
    const pn = b.parent[tip];
    const pd = norm([b.pos[tip * 3] - b.pos[pn * 3], b.pos[tip * 3 + 1] - b.pos[pn * 3 + 1], b.pos[tip * 3 + 2] - b.pos[pn * 3 + 2]]);
    for (let s = 0; s < nS; s++) {
      // shoots leave from the tip and from a node or two back
      let at = tip;
      for (let k = 0; k < s && b.parent[at] >= 0 && b.kind[b.parent[at]] === NodeKind.Branch; k++) at = b.parent[at];
      const az = r.next() * Math.PI * 2;
      const side = [Math.cos(az), r.range(-0.2, 0.5), Math.sin(az)];
      const d0 = norm([pd[0] * 0.7 + side[0] * 0.6, pd[1] * 0.7 + side[1] * 0.6, pd[2] * 0.7 + side[2] * 0.6]);
      // hanging: the shoot arches over and down (angsana's weeping branchlets). At the rim of the
      // crown some become long pendulous branchlets, the curtain angsana is known for
      const [tx, ty, tz] = b.p(at);
      const rim = Math.hypot(tx, tz) / R > 0.72 && ty < crownBase + (H - crownBase) * 0.75;
      const pend = rim && A.pendulous > 0 && r.next() < A.pendulous;
      const droop = pend ? 1 : A.shootDroop * r.range(0.6, 1.1);
      const d1 = norm([d0[0] * (1 - droop), d0[1] * (1 - droop) - droop * 1.2, d0[2] * (1 - droop)]);
      const len = r.range(A.shootLength[0], A.shootLength[1]) * (pend ? r.range(2.2, 3.4) : 1);
      const nodes = limb(b, at, d0, d1, len, 0.12, NodeKind.Shoot, Math.min(9, b.order[at] + 1), r, 0.1, false);
      for (const n of nodes) kids.push([]);
      kids[at].push(nodes[0]);
      for (let k = 1; k < nodes.length; k++) kids[nodes[k - 1]].push(nodes[k]);
      shoots++;
    }
  }

  // ---- pack
  const n = b.n;
  const pos = new Float32Array(b.pos);
  const parent = new Int32Array(b.parent);
  const kind = new Uint8Array(b.kind);
  const order = new Uint8Array(b.order);
  const children: number[][] = kids.slice(0, n);
  const order0: number[] = [];
  {
    const st = [0];
    while (st.length) {
      const i = st.pop()!;
      order0.push(i);
      for (const c of children[i]) st.push(c);
    }
  }

  // ---- 3b. pipe model radii. The skeleton is coarser than the real tree: each space-colonisation
  // tip stands for a whole spray of twigs, so its radius is solved from the girth with a
  // realistic exponent (da Vinci's rule, n ~ 2-2.5) and the shoots hang from it separately.
  const radius = new Float32Array(n);
  const isSC = (i: number) => kind[i] !== NodeKind.Shoot;
  let nTips = 0;
  for (let i = 0; i < n; i++) if (isSC(i) && !children[i].some(isSC)) nTips++;
  const pipeN = (A.pipeExponent[0] + A.pipeExponent[1]) / 2;
  const tipR = Math.max(A.twigRadius * 1.5, trunkR / Math.pow(nTips, 1 / pipeN));
  for (let k = order0.length - 1; k >= 0; k--) {
    const i = order0[k];
    if (!isSC(i)) {
      radius[i] = A.twigRadius;
      continue;
    }
    const sc = children[i].filter(isSC);
    if (!sc.length) {
      radius[i] = tipR;
      continue;
    }
    let s = 0;
    for (const c of sc) s += Math.pow(radius[c], pipeN);
    radius[i] = Math.pow(s, 1 / pipeN);
  }
  // shoots taper from their base to the tip
  for (const i of order0) {
    if (kind[i] !== NodeKind.Shoot) continue;
    let d = 0;
    for (let j = i; j >= 0 && kind[j] === NodeKind.Shoot; j = parent[j]) d++;
    radius[i] = A.twigRadius * Math.max(0.45, 1.25 - d * 0.1);
  }
  const rFork = radius[fork];
  for (let i = 0; i <= fork; i++) {
    if (kind[i] !== NodeKind.Trunk) continue;
    const y = pos[i * 3 + 1];
    // measured girth at 1.3 m; the bole tapers to the fork (scaffold cross-sections carry the rest)
    const at13 = trunkR * (1 + 0.12 * Math.max(0, 1.3 - y));
    const t = Math.min(1, y / Math.max(0.1, forkY));
    radius[i] = Math.max(rFork * 0.9, at13 * (1 - 0.18 * t * t));
  }
  // the trunk sets a ceiling for the scaffold radii (they cannot be fatter than the bole)
  for (const i of order0) {
    const p = parent[i];
    if (p >= 0 && kind[i] !== NodeKind.Trunk) radius[i] = Math.min(radius[i], radius[p] * (kind[p] === NodeKind.Trunk ? 0.82 : 1));
  }

  // ---- 4. sag under load
  {
    const mass = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      const p = parent[i];
      const l = Math.hypot(pos[i * 3] - pos[p * 3], pos[i * 3 + 1] - pos[p * 3 + 1], pos[i * 3 + 2] - pos[p * 3 + 2]);
      // green wood ~900 kg/m^3; a leafy shoot carries about 0.25 kg/m of leaves
      mass[i] = Math.PI * radius[i] * radius[i] * l * 900 + (kind[i] === NodeKind.Shoot ? 0.25 * l : 0);
    }
    // moment about each node from everything it carries (horizontal lever arm)
    const M = new Float32Array(n);
    for (let j = 1; j < n; j++) {
      let i = parent[j];
      const mj = mass[j] * 9.81;
      while (i > 0) {
        if (kind[i] === NodeKind.Trunk) break;
        M[i] += mj * Math.hypot(pos[j * 3] - pos[i * 3], pos[j * 3 + 2] - pos[i * 3 + 2]);
        i = parent[i];
      }
    }
    // a stiffness well below green-wood E: the bend a branch accumulates as it grows under load
    const E = 1.4e9 * A.stiffness;
    const subtree = (i: number, f: (j: number) => void) => {
      const st = [i];
      while (st.length) {
        const j = st.pop()!;
        f(j);
        for (const c of children[j]) st.push(c);
      }
    };
    for (const i of order0) {
      const p = parent[i];
      if (p < 0 || kind[i] === NodeKind.Trunk || kind[i] === NodeKind.Shoot) continue;
      const I = (Math.PI * Math.pow(radius[i], 4)) / 4;
      const dx = pos[i * 3] - pos[p * 3], dy = pos[i * 3 + 1] - pos[p * 3 + 1], dz = pos[i * 3 + 2] - pos[p * 3 + 2];
      const l = Math.hypot(dx, dy, dz);
      const hz = Math.hypot(dx, dz);
      if (hz < 1e-4) continue;
      // bend no further than hanging straight down
      const elev = Math.atan2(dy, hz);
      // limbs thicker than ~8 cm hold their line (reaction wood corrects their sag as they grow)
      const hold = Math.min(1, Math.pow(0.04 / Math.max(0.04, radius[i]), 2));
      let a = Math.min(0.35, (M[i] / (E * I)) * l) * hold;
      a = Math.min(a, Math.max(0, elev + Math.PI / 2 - 0.25));
      if (a < 1e-5) continue;
      // axis: horizontal, perpendicular to the heading; rotate the whole subtree about p
      const ax = -dz / hz, az = dx / hz;
      const c = Math.cos(-a), s = Math.sin(-a);
      const px = pos[p * 3], py = pos[p * 3 + 1], pz = pos[p * 3 + 2];
      subtree(i, (j) => {
        const x = pos[j * 3] - px, y = pos[j * 3 + 1] - py, z = pos[j * 3 + 2] - pz;
        // Rodrigues about (ax, 0, az)
        const dot = x * ax + z * az;
        const cx = 0 * z - az * y, cy = az * x - ax * z, cz = ax * y - 0 * x;
        pos[j * 3] = px + x * c + cx * s + ax * dot * (1 - c);
        pos[j * 3 + 1] = py + y * c + cy * s;
        pos[j * 3 + 2] = pz + z * c + cz * s + az * dot * (1 - c);
      });
    }
  }

  // ---- kinks: where a branch turns more than ~45 degrees in one node, pull the node onto the chord
  for (let pass = 0; pass < 3; pass++)
    for (let i = 1; i < n; i++) {
      if (kind[i] !== NodeKind.Branch || children[i].length !== 1) continue;
      const p = parent[i], c = children[i][0];
      const ax = pos[i * 3] - pos[p * 3], ay = pos[i * 3 + 1] - pos[p * 3 + 1], az = pos[i * 3 + 2] - pos[p * 3 + 2];
      const bx = pos[c * 3] - pos[i * 3], by = pos[c * 3 + 1] - pos[i * 3 + 1], bz = pos[c * 3 + 2] - pos[i * 3 + 2];
      const cos = (ax * bx + ay * by + az * bz) / (Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz) + 1e-9);
      if (cos > 0.7) continue;
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = (pos[p * 3 + k] + pos[c * 3 + k]) * 0.5;
    }
  // ---- smoothing (not the bole): removes the space-colonisation zig-zag
  for (let pass = 0; pass < 4; pass++) {
    const np = pos.slice();
    for (let i = 1; i < n; i++) {
      if (kind[i] === NodeKind.Trunk || children[i].length !== 1) continue;
      const p = parent[i], c = children[i][0];
      for (let k = 0; k < 3; k++) np[i * 3 + k] = pos[i * 3 + k] * 0.5 + (pos[p * 3 + k] + pos[c * 3 + k]) * 0.25;
    }
    pos.set(np);
  }

  // ---- crown lift: street trees are pruned clear of the footpath and the road. A branch that
  // sags below the clearance is cut where it crosses it (shoots are shortened, limbs removed).
  const clear = o.clearance ?? 2.6;
  const keep = new Uint8Array(n).fill(1);
  for (const i of order0) {
    const p = parent[i];
    if (p >= 0 && !keep[p]) keep[i] = 0;
    else if (kind[i] !== NodeKind.Trunk && radius[i] < 0.04 && pos[i * 3 + 1] < (kind[i] === NodeKind.Shoot ? clear : clear + 0.6)) keep[i] = 0;
  }
  const remap = new Int32Array(n).fill(-1);
  let m = 0;
  for (let i = 0; i < n; i++) if (keep[i]) remap[i] = m++;
  const pos2 = new Float32Array(m * 3), par2 = new Int32Array(m), rad2 = new Float32Array(m), kind2 = new Uint8Array(m), ord2 = new Uint8Array(m);
  const ch2: number[][] = [];
  for (let i = 0; i < n; i++) {
    if (!keep[i]) continue;
    const j = remap[i];
    pos2.set(pos.subarray(i * 3, i * 3 + 3), j * 3);
    par2[j] = parent[i] >= 0 ? remap[parent[i]] : -1;
    rad2[j] = radius[i];
    kind2[j] = kind[i];
    ord2[j] = order[i];
    ch2.push(children[i].filter((c) => keep[c]).map((c) => remap[c]));
  }
  const o2 = order0.filter((i) => keep[i]).map((i) => remap[i]);
  let tips = 0;
  for (let i = 0; i < m; i++) if (!ch2[i].length) tips++;
  void UP;
  return {
    n: m, pos: pos2, parent: par2, radius: rad2, kind: kind2, order: ord2, children: ch2, order0: o2, height: H, crownR: R, crownBase, trunkR, forkY, pipeN,
    stats: { attractors: nA, iterations, tips, shoots, ms: Math.round(performance.now() - t0) },
  };
}
