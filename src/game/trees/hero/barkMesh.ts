import * as THREE from 'three';
import { fbm3, rng, hash1 } from './rng';
import { NodeKind, type Skeleton } from './grow';
import type { HeroSpecies } from './types';

// Woody geometry from a skeleton. The graph is split into chains (each follows its thickest child,
// every other child starts a chain of its own that begins inside its parent), and every chain is
// swept as a tube along a Catmull-Rom curve through its nodes with parallel-transport frames, so
// limbs bend smoothly and never twist. The bole is special: its cross-section is the measured
// trunk radius plus root flare, buttress lobes and fluting, and surface roots run out from the
// lobes over the ground.
//
// Every vertex carries the wind hierarchy (wind.ts): the phase of its level-1 limb and its
// distance along that limb, the same for the level-2 branch, so a twig's leaves move with it.

export interface WindNodes {
  /** per node: phase1, s1, phase2, s2 */
  a: Float32Array;
}

/** chains: [ [node...] ], each starting with its parent's junction node (except the bole) */
export function chainsOf(sk: Skeleton) {
  const chains: number[][] = [];
  const chainOf = new Int32Array(sk.n).fill(-1);
  const level: number[] = [];
  const parentChain: number[] = [];
  const st: [number, number, number][] = [[0, -1, 0]];
  while (st.length) {
    const [start, pc, lv] = st.pop()!;
    const c: number[] = [];
    if (sk.parent[start] >= 0) c.push(sk.parent[start]);
    let i = start;
    const id = chains.length;
    for (;;) {
      c.push(i);
      chainOf[i] = id;
      const ch = sk.children[i];
      if (!ch.length) break;
      let best = ch[0];
      for (const k of ch) if (sk.radius[k] > sk.radius[best]) best = k;
      // the bole ends at the fork: every limb from there is a chain of its own
      const endBole = sk.kind[i] === NodeKind.Trunk && sk.kind[best] !== NodeKind.Trunk;
      for (const k of ch) if (k !== best || endBole) st.push([k, id, Math.min(2, lv + 1)]);
      if (endBole) break;
      i = best;
    }
    chains.push(c);
    level.push(id === 0 ? 0 : lv);
    parentChain.push(pc);
  }
  return { chains, chainOf, level, parentChain };
}

/** wind hierarchy per node, from the chain decomposition */
export function windNodes(sk: Skeleton, seed: number): WindNodes {
  const { chains, level } = chainsOf(sk);
  const a = new Float32Array(sk.n * 4);
  const done = new Uint8Array(sk.n);
  done[0] = 1;
  // chains come out parent-first (a stack walk pushes children after the parent chain is made)
  for (let c = 0; c < chains.length; c++) {
    const ch = chains[c];
    const lv = level[c];
    const j = ch[0];
    const base = c === 0 ? [0, 0, 0, 0] : [a[j * 4], a[j * 4 + 1], a[j * 4 + 2], a[j * 4 + 3]];
    const ph = hash1(seed * 977 + c * 131) * 6.2832;
    let s = 0;
    for (let k = c === 0 ? 0 : 1; k < ch.length; k++) {
      const i = ch[k];
      const p = ch[k - 1] ?? i;
      s += k > 0 ? Math.hypot(sk.pos[i * 3] - sk.pos[p * 3], sk.pos[i * 3 + 1] - sk.pos[p * 3 + 1], sk.pos[i * 3 + 2] - sk.pos[p * 3 + 2]) : 0;
      if (lv === 0) a.set([0, 0, 0, 0], i * 4);
      else if (lv === 1) a.set([ph, s, 0, 0], i * 4);
      else if (base[3] > 0) a.set([base[0], base[1], base[2], base[3] + s], i * 4);
      else a.set([base[0], base[1], ph, s], i * 4);
      done[i] = 1;
    }
  }
  return { a };
}

export interface BarkMeshOpts {
  /** drop chains thinner than this at their base (m): leaf cards stand in for them */
  minRadius?: number;
  /** radial segments per metre of circumference, and the cap */
  radialDensity?: number;
  maxRadial?: number;
  /** rings per metre along limbs (scaled up for thin limbs) */
  ringSpacing?: number;
  /** bole: segments round and rings per metre */
  boleRadial?: number;
  boleRing?: number;
  /** above this height (m), chains thinner than `r` are left out (twigs nobody resolves from the street) */
  thinAbove?: { y: number; r: number };
  roots?: boolean;
  /** world size of one bark tile (m) */
  tile: number;
}

export interface Bole {
  /** radius of the bole at (theta, y) including flare, buttresses, fluting */
  r: (theta: number, y: number) => number;
  lobes: { theta: number; reach: number; h: number; w: number }[];
}

/** the trunk's cross-section function (buttresses from the species data, sized by girth) */
export function makeBole(sk: Skeleton, sp: HeroSpecies, seed: number): Bole {
  const r = rng(seed * 3.7 + 11);
  const B = sp.buttress;
  const g = (sk.trunkR * 2 * Math.PI) / 3; // relative to the reference girth of 3 m
  const lobes: Bole['lobes'] = [];
  if (B) {
    const n = r.int(B.count[1] - B.count[0] + 1) + B.count[0];
    const a0 = r.next() * 6.28;
    for (let i = 0; i < n; i++)
      lobes.push({
        theta: a0 + (i / n) * 6.2832 + r.gauss() * 0.22,
        reach: r.range(B.reach[0], B.reach[1]) * g * (0.6 + r.next() * 0.6),
        h: r.range(B.height[0], B.height[1]) * Math.sqrt(g),
        w: r.range(0.18, 0.32),
      });
  }
  const R = (y: number) => {
    // interpolate skeleton bole radius by height
    let best = sk.trunkR;
    for (let i = 0; i < sk.n; i++) {
      if (sk.kind[i] !== NodeKind.Trunk) break;
      if (sk.pos[i * 3 + 1] <= y) best = sk.radius[i];
    }
    return best;
  };
  // cache the bole radius profile
  const prof: number[] = [];
  for (let k = 0; k <= 64; k++) prof.push(R((k / 64) * (sk.forkY + 1)));
  const rAt = (y: number) => {
    const t = Math.max(0, Math.min(64, (y / (sk.forkY + 1)) * 64));
    const i = Math.floor(t), f = t - i;
    return prof[i] * (1 - f) + prof[Math.min(64, i + 1)] * f;
  };
  const ph = seed * 1.31;
  return {
    lobes,
    r: (theta, y) => {
      let rr = rAt(y);
      // root flare: the bole widens into the ground over its lowest metre
      rr *= 1 + 0.32 * Math.exp(-Math.max(0, y) / 0.35);
      // buttress lobes: thin radial plates, highest at the bole, sweeping down and out
      let add = 0;
      for (const L of lobes) {
        let d = Math.abs(((theta - L.theta + Math.PI * 3) % 6.2832) - Math.PI);
        const t = Math.max(0, 1 - Math.max(0, y) / L.h);
        if (t <= 0) continue;
        const prof = Math.pow(t, 1.8);
        // a plate narrows as it reaches out; base widened where it meets the bole
        add += L.reach * prof * Math.exp(-Math.pow(d / (L.w * (0.55 + 0.45 * t)), 2));
      }
      // fluting: shallow vertical grooves that fade up the bole, and a lumpy outline
      const flute = 0.035 * Math.sin(theta * 9 + fbm3(y * 0.4 + Math.cos(theta), Math.sin(theta), ph) * 2) * Math.exp(-Math.max(0, y) / 2.2);
      const lump = 0.05 * fbm3(Math.cos(theta) * 1.4 + ph, y * 0.35, Math.sin(theta) * 1.4, 3);
      return rr * (1 + flute + lump) + add;
    },
  };
}

const tmp = new THREE.Vector3();

function catmull(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, t: number, out: THREE.Vector3) {
  const t2 = t * t, t3 = t2 * t;
  out.set(
    0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    0.5 * (2 * p1.z + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
  );
  return out;
}

interface Acc {
  pos: number[];
  nor: number[];
  uv: number[];
  wind: number[];
  info: number[];
  idx: number[];
}

/**
 * Builds the bark geometry. Attributes: position, normal, uv (u around in tiles, v along in
 * tiles), windA (phase1, s1, phase2, s2), info (radius m, height of the tube's centre, kind, 0).
 */
export function buildBark(sk: Skeleton, sp: HeroSpecies, seed: number, wind: WindNodes, o: BarkMeshOpts): { geo: THREE.BufferGeometry; bole: Bole } {
  const { chains } = chainsOf(sk);
  const bole = makeBole(sk, sp, seed);
  const A: Acc = { pos: [], nor: [], uv: [], wind: [], info: [], idx: [] };
  const minR = o.minRadius ?? 0;
  const rd = o.radialDensity ?? 40;
  const maxRad = o.maxRadial ?? 24;
  const ringK = o.ringSpacing ?? 1;
  const P = (i: number) => new THREE.Vector3(sk.pos[i * 3], sk.pos[i * 3 + 1], sk.pos[i * 3 + 2]);

  for (let c = 0; c < chains.length; c++) {
    const ch = chains[c];
    const isBole = c === 0;
    const r0 = sk.radius[ch[Math.min(1, ch.length - 1)]];
    if (!isBole && r0 < minR) continue;
    if (!isBole && o.thinAbove && r0 < o.thinAbove.r && sk.pos[ch[0] * 3 + 1] > o.thinAbove.y) continue;
    // node samples along the chain (the bole only up to the fork + one node into the leader)
    const pts = ch.map(P);
    const rad = ch.map((i) => sk.radius[i]);
    if (!isBole) rad[0] = rad[1];
    const wa = ch.map((i) => [wind.a[i * 4], wind.a[i * 4 + 1], wind.a[i * 4 + 2], wind.a[i * 4 + 3]]);
    if (!isBole) wa[0] = wa[1].slice();
    if (!isBole) {
      // the chain starts at its parent's centre line: pull the first point back a little along
      // the parent so the branch grows out of the wood, not off the surface
      const d = pts[1].clone().sub(pts[0]);
      pts[0] = pts[1].clone().addScaledVector(d.normalize(), -Math.max(rad[1] * 1.2, Math.min(d.length(), sk.radius[ch[0]] * 0.9)));
    }
    // arc-length resample
    const segs: { p: THREE.Vector3; r: number; w: number[]; s: number }[] = [];
    let sAcc = 0;
    for (let k = 0; k < pts.length - 1; k++) {
      const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(pts.length - 1, k + 2)];
      const L = p1.distanceTo(p2);
      const rr = Math.max(rad[k], rad[k + 1]);
      // ring spacing: dense on the bole and thick limbs where curvature shows, sparse on twigs
      const step = isBole ? 1 / (o.boleRing ?? 12) : (rr > 0.1 ? Math.min(0.5, rr * 1.6) : rr < 0.008 ? 0.3 : Math.max(0.09, Math.min(0.4, rr * 3.5))) / ringK;
      const m = Math.max(1, Math.ceil(L / step));
      for (let j = 0; j < m; j++) {
        const t = j / m;
        const p = catmull(p0, p1, p2, p3, t, new THREE.Vector3());
        if (segs.length) sAcc += p.distanceTo(segs[segs.length - 1].p);
        segs.push({ p, r: rad[k] + (rad[k + 1] - rad[k]) * t, w: wa[k].map((v, q) => v + (wa[k + 1][q] - v) * t), s: sAcc });
      }
    }
    const last = pts[pts.length - 1];
    sAcc += last.distanceTo(segs[segs.length - 1].p);
    segs.push({ p: last.clone(), r: rad[rad.length - 1] * (isBole ? 1 : 0.6), w: wa[wa.length - 1], s: sAcc });
    if (isBole) {
      // the bole closes into the fork: a short taper above the last trunk node, inside the
      // scaffolds' bases, so the fork reads as one swelling and not a cut tube
      const top = segs[segs.length - 1];
      for (let k = 1; k <= 4; k++) segs.push({ p: top.p.clone().add(new THREE.Vector3(0, k * 0.12, 0)), r: top.r * (1 - k * 0.16), w: top.w, s: top.s + k * 0.12 });
      // the bole starts below ground so the flare meets the soil with no gap
      segs.unshift({ p: new THREE.Vector3(segs[0].p.x, -0.25, segs[0].p.z), r: segs[0].r, w: [0, 0, 0, 0], s: -0.25 });
      for (const s of segs) s.s = s.p.y;
    }
    // branch collar: a swelling where a limb leaves its parent
    if (!isBole) for (const s of segs) s.r *= 1 + 0.3 * Math.exp(-s.s / Math.max(0.01, s.r * 1.6));
    const nRad = isBole ? o.boleRadial ?? 96 : Math.max(3, Math.min(maxRad, Math.round(2 * Math.PI * r0 * rd)));
    const uRep = Math.max(1, Math.round((2 * Math.PI * Math.max(r0, 0.01)) / o.tile));
    // parallel transport frames
    const T: THREE.Vector3[] = [], N: THREE.Vector3[] = [], Bn: THREE.Vector3[] = [];
    for (let k = 0; k < segs.length; k++) {
      const a = segs[Math.max(0, k - 1)].p, b = segs[Math.min(segs.length - 1, k + 1)].p;
      T.push(b.clone().sub(a).normalize());
    }
    {
      const t = T[0];
      const n0 = Math.abs(t.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(t).normalize() : new THREE.Vector3(1, 0, 0).cross(t).normalize();
      N.push(n0);
      Bn.push(t.clone().cross(n0).normalize());
      for (let k = 1; k < segs.length; k++) {
        const v = T[k - 1].clone().cross(T[k]);
        let n = N[k - 1].clone();
        if (v.lengthSq() > 1e-10) {
          const ang = Math.acos(Math.min(1, Math.max(-1, T[k - 1].dot(T[k]))));
          n.applyAxisAngle(v.normalize(), ang);
        }
        n = n.sub(T[k].clone().multiplyScalar(n.dot(T[k]))).normalize();
        N.push(n);
        Bn.push(T[k].clone().cross(n).normalize());
      }
    }
    const base = A.pos.length / 3;
    const rows = segs.length, cols = nRad + 1;
    const grid: THREE.Vector3[] = [];
    for (let k = 0; k < rows; k++) {
      const s = segs[k];
      for (let j = 0; j <= nRad; j++) {
        const th = (j / nRad) * Math.PI * 2;
        let rr = s.r;
        if (isBole) {
          // the bole's frame: theta measured from world +x so the lobes are where makeBole put them
          rr = bole.r(th, s.p.y);
          const p = new THREE.Vector3(s.p.x + Math.cos(th) * rr, s.p.y, s.p.z + Math.sin(th) * rr);
          grid.push(p);
        } else {
          // bark relief on big limbs: a slight lumpiness so silhouettes are not perfect tubes
          if (s.r > 0.04) rr *= 1 + 0.06 * fbm3(Math.cos(th) * 2 + c, s.s * 0.8, Math.sin(th) * 2, 2);
          const p = s.p.clone().addScaledVector(N[k], Math.cos(th) * rr).addScaledVector(Bn[k], Math.sin(th) * rr);
          grid.push(p);
        }
        A.uv.push((j / nRad) * uRep, s.s / o.tile);
        A.wind.push(s.w[0], s.w[1], s.w[2], s.w[3]);
        A.info.push(s.r, s.p.y, isBole ? 0 : sk.kind[ch[Math.min(ch.length - 1, 1)]], 1);
      }
    }
    // normals from the grid (central differences, wrapping round)
    for (let k = 0; k < rows; k++)
      for (let j = 0; j <= nRad; j++) {
        const jj = j === nRad ? 0 : j;
        const a = grid[k * cols + ((jj + 1) % nRad)], b = grid[k * cols + ((jj - 1 + nRad) % nRad)];
        const u = grid[Math.min(rows - 1, k + 1) * cols + jj], d = grid[Math.max(0, k - 1) * cols + jj];
        const du = a.clone().sub(b), dv = u.clone().sub(d);
        const n = dv.cross(du).normalize();
        if (!Number.isFinite(n.x) || n.lengthSq() < 0.5) tmp.copy(grid[k * cols + j]).sub(segs[k].p).normalize(), n.copy(tmp);
        const p = grid[k * cols + j];
        A.pos.push(p.x, p.y, p.z);
        A.nor.push(n.x, n.y, n.z);
      }
    for (let k = 0; k < rows - 1; k++)
      for (let j = 0; j < nRad; j++) {
        const a = base + k * cols + j, b = a + 1, c2 = a + cols, d = c2 + 1;
        A.idx.push(a, c2, b, b, c2, d);
      }
    // tip cap: a little dome so cut ends are closed
    if (!isBole && segs.length > 1) {
      const tipI = A.pos.length / 3;
      const e = segs[segs.length - 1];
      const t = T[T.length - 1];
      A.pos.push(e.p.x + t.x * e.r * 0.5, e.p.y + t.y * e.r * 0.5, e.p.z + t.z * e.r * 0.5);
      A.nor.push(t.x, t.y, t.z);
      A.uv.push(0, e.s / o.tile);
      A.wind.push(...e.w);
      A.info.push(e.r, e.p.y, sk.kind[ch[ch.length - 1]], 1);
      const lr = base + (rows - 1) * cols;
      for (let j = 0; j < nRad; j++) A.idx.push(lr + j, tipI, lr + j + 1);
    }
  }

  if (o.roots && sp.buttress) addRoots(A, sk, sp, bole, seed, o.tile);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(A.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(A.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(A.uv, 2));
  g.setAttribute('windA', new THREE.Float32BufferAttribute(A.wind, 4));
  g.setAttribute('info', new THREE.Float32BufferAttribute(A.info, 4));
  g.setIndex(A.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(A.idx, 1) : new THREE.Uint16BufferAttribute(A.idx, 1));
  g.computeBoundingSphere();
  return { geo: g, bole };
}

/**
 * Surface roots: from each buttress lobe a root runs out over the soil, half buried, tapering and
 * forking once, meandering a little. These are what lift the kerbs and paving round old angsanas.
 */
function addRoots(A: Acc, sk: Skeleton, sp: HeroSpecies, bole: Bole, seed: number, tile: number) {
  const r = rng(seed * 5.3 + 77);
  const B = sp.buttress!;
  const roots: { th: number; len: number; r0: number; sub: boolean }[] = [];
  for (const L of bole.lobes) {
    const len = r.range(B.rootLength[0], B.rootLength[1]) * Math.sqrt(sk.trunkR / 0.48);
    roots.push({ th: L.theta, len, r0: Math.min(0.17, L.reach * 0.25 + 0.04), sub: false });
    if (r.next() < 0.6) roots.push({ th: L.theta + r.gauss() * 0.35, len: len * 0.55, r0: L.reach * 0.12 + 0.025, sub: true });
  }
  for (const rt of roots) {
    const nRad = 14;
    const steps = Math.max(6, Math.ceil(rt.len / 0.08));
    const base = A.pos.length / 3;
    const start = bole.r(rt.th, 0.05) * 0.7;
    const ph = r.next() * 50;
    let x = Math.cos(rt.th) * start, z = Math.sin(rt.th) * start, th = rt.th;
    const ring: { x: number; z: number; y: number; rr: number; dir: number; s: number }[] = [];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      th += fbm3(ph, t * 3, 0) * 0.08;
      const step = rt.len / steps;
      if (k) {
        x += Math.cos(th) * step;
        z += Math.sin(th) * step;
      }
      const rr = rt.r0 * Math.pow(1 - t * 0.85, 1.4);
      // centre sinks below the surface as it goes: the root dives back into the soil
      const y = -rr * (0.3 + 0.9 * t * t) + (rt.sub ? -rr * 0.15 : 0);
      ring.push({ x, z, y, rr, dir: th, s: t * rt.len });
    }
    for (const q of ring) {
      for (let j = 0; j <= nRad; j++) {
        const a = (j / nRad) * Math.PI * 2;
        // flattened oval section (roots spread sideways at the surface)
        const nx = -Math.sin(q.dir), nz = Math.cos(q.dir);
        const ox = Math.cos(a) * q.rr * 1.25, oy = Math.sin(a) * q.rr * 0.8;
        A.pos.push(q.x + nx * ox, q.y + oy, q.z + nz * ox);
        const n = new THREE.Vector3(nx * Math.cos(a) / 1.25, Math.sin(a) / 0.8, nz * Math.cos(a) / 1.25).normalize();
        A.nor.push(n.x, n.y, n.z);
        A.uv.push((j / nRad) * 2, q.s / tile);
        A.wind.push(0, 0, 0, 0);
        A.info.push(q.rr, 0, 9, 1);
      }
    }
    for (let k = 0; k < ring.length - 1; k++)
      for (let j = 0; j < nRad; j++) {
        const a = base + k * (nRad + 1) + j;
        A.idx.push(a, a + nRad + 1, a + 1, a + 1, a + nRad + 1, a + nRad + 2);
      }
  }
}
