// Hero ground: a street stretch as the data pass wrote it (public/data/hero_ground/stretches.json,
// tools/hero_ground/derive_streets.py), plus the frame maths and the section built from it.
//
// Local frame: s metres along the street from O, c metres to its left. The stretch group's matrix maps
// local (x, y, z) = (s, y, c) to the world: X = (ux, 0, uz), Y = up, Z = (-uz, 0, ux).
import * as THREE from 'three';

export type P2 = [number, number];

export interface StretchData {
  id: string;
  name: string;
  kind: 'road' | 'pedestrian';
  O: P2;
  u: P2;
  s0: number;
  s1: number;
  surface?: { c0: number; c1: number; paving: string };
  footways?: { side: 'L' | 'R'; paving: string; drain?: boolean; width?: number }[];
  kerb?: string;
  oldKerbs?: P2[][];
  kerbLines: P2[][];
  kerbL: P2[];
  kerbR: P2[];
  facadeL: P2[];
  facadeR: P2[];
  markings: { t: string; p: P2[] }[];
  dropped: string[];
  arrows: [number, number, string, number][];
  words: [number, number, string, number][];
  crossings: P2[][];
  lamps: [number, number, string, string][];
  trees: [number, number, number, number][];
  bollards: P2[];
  boxes: P2[];
}

export const ROAD_Y = 0.0;
export const PAVE_Y = 0.135;
export const KERB_TOP = 0.15;

export function stretchMatrix(d: StretchData): THREE.Matrix4 {
  const [ux, uz] = d.u;
  return new THREE.Matrix4().set(ux, 0, -uz, d.O[0], 0, 1, 0, 0, uz, 0, ux, d.O[1], 0, 0, 0, 1);
}
export function toWorld(d: StretchData, s: number, c: number): P2 {
  const [ux, uz] = d.u;
  return [d.O[0] + s * ux - c * uz, d.O[1] + s * uz + c * ux];
}
export function toLocal(d: StretchData, x: number, z: number): P2 {
  const [ux, uz] = d.u;
  const dx = x - d.O[0], dz = z - d.O[1];
  return [dx * ux + dz * uz, -dx * uz + dz * ux];
}

/** linear lookup in a per-metre [s, c] table, clamped at its ends */
export function lineAt(t: P2[], s: number, dflt: number): number {
  if (!t.length) return dflt;
  if (s <= t[0][0]) return t[0][1];
  if (s >= t[t.length - 1][0]) return t[t.length - 1][1];
  let lo = 0, hi = t.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (t[m][0] <= s) lo = m;
    else hi = m;
  }
  const f = (s - t[lo][0]) / (t[hi][0] - t[lo][0] || 1);
  return t[lo][1] + (t[hi][1] - t[lo][1]) * f;
}

/** join kerb polyline pieces that share an end into chains */
export function chainLines(lines: P2[][], tol = 0.05): P2[][] {
  const pool = lines.map((l) => l.slice());
  const out: P2[][] = [];
  const near = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < tol;
  while (pool.length) {
    let ch = pool.pop()!;
    let grew = true;
    while (grew) {
      grew = false;
      for (let i = 0; i < pool.length; i++) {
        const l = pool[i];
        if (near(ch[ch.length - 1], l[0])) ch = ch.concat(l.slice(1));
        else if (near(ch[ch.length - 1], l[l.length - 1])) ch = ch.concat(l.slice(0, -1).reverse());
        else if (near(ch[0], l[l.length - 1])) ch = l.concat(ch.slice(1));
        else if (near(ch[0], l[0])) ch = l.slice().reverse().concat(ch.slice(1));
        else continue;
        pool.splice(i, 1);
        grew = true;
        break;
      }
    }
    out.push(ch);
  }
  return out;
}

/**
 * The section of a stretch: which band of c is what at each s. Built once from the data; every
 * builder (surfaces, kerbs, drains, layout) asks it.
 */
export interface Section {
  d: StretchData;
  /** the stretch box in local metres, with a margin for the kerb returns */
  box: { s0: number; s1: number; c0: number; c1: number };
  /** kerb face c on each side (road) at s; NaN where there is no kerb (a side street's mouth) */
  kerbL(s: number): number;
  kerbR(s: number): number;
  /** the carriageway at (s, c) (road) */
  onRoad(s: number, c: number): boolean;
  /** footway outer edge (facade or given width) */
  edgeL(s: number): number;
  edgeR(s: number): number;
  /** kerb chains to sweep */
  kerbChains: P2[][];
  /** lane boundaries across (c), from the lane lines */
  laneEdges: number[];
  /** covered-drain bands: [c0, c1] at s (footway side behind the kerb, or the old kerb line) */
  drains: { side: 'L' | 'R'; band(s: number): [number, number] | null }[];
}

export function buildSection(d: StretchData): Section {
  const road = d.kind === 'road';
  const chains = road ? chainLines(d.kerbLines) : [];
  // per-side kerb tables come from the data pass (sampled each metre); a side street's mouth is where
  // the surveyed kerb turns away: past the last sample the side has no kerb
  const kL = d.kerbL, kR = d.kerbR;
  const has = (t: P2[], s: number) => t.length > 0 && s >= t[0][0] - 0.5 && s <= t[t.length - 1][0] + 0.5;
  const kerbL = (s: number) => (has(kL, s) ? lineAt(kL, s, 3.5) : NaN);
  const kerbR = (s: number) => (has(kR, s) ? lineAt(kR, s, -10) : NaN);
  const mouthL = (s: number) => (!has(kL, s) ? lineAt(kL, s, 3.5) : NaN);
  const mouthR = (s: number) => (!has(kR, s) ? lineAt(kR, s, -10) : NaN);
  const edgeL = (s: number) => {
    if (!road) return d.surface!.c1;
    const fw = d.footways?.find((f) => f.side === 'L');
    const k = isNaN(kerbL(s)) ? mouthL(s) : kerbL(s);
    const f = lineAt(d.facadeL, s, k + 3.5);
    return fw?.width ? k + fw.width : f > k + 1 ? f : k + 3.5;
  };
  const edgeR = (s: number) => {
    if (!road) return d.surface!.c0;
    const fw = d.footways?.find((f) => f.side === 'R');
    const k = isNaN(kerbR(s)) ? mouthR(s) : kerbR(s);
    const f = lineAt(d.facadeR, s, k - 3.5);
    return fw?.width ? k - fw.width : f < k - 1 ? f : k - 3.5;
  };
  const onRoad = (s: number, c: number) => {
    if (!road) return false;
    const l = isNaN(kerbL(s)) ? mouthL(s) : kerbL(s);
    const r = isNaN(kerbR(s)) ? mouthR(s) : kerbR(s);
    return c < l && c > r;
  };
  const lanes = new Set<number>();
  for (const m of d.markings)
    if (m.t === 'B' || m.t === 'A' || m.t === 'C') lanes.add(Math.round((m.p.reduce((a, q) => a + q[1], 0) / m.p.length) * 10) / 10);
  const drains: Section['drains'] = [];
  if (road) {
    for (const f of d.footways ?? [])
      if (f.drain) {
        const side = f.side;
        drains.push({
          side,
          // LTA precast covers behind the kerb: from the kerb's back (0.30 m) to 0.95 m
          band: (s) => {
            const k = side === 'L' ? kerbL(s) : kerbR(s);
            if (isNaN(k)) return null;
            return side === 'L' ? [k + 0.3, k + 0.95] : [k - 0.95, k - 0.3];
          },
        });
      }
  } else {
    for (const ok of d.oldKerbs ?? []) {
      const mid = ok.reduce((a, q) => a + q[1], 0) / ok.length;
      const towardCentre = mid > 4 ? -1 : 1;
      drains.push({
        side: mid > 4 ? 'L' : 'R',
        // the old roadside drain stays where the kerb was, covered flush with the new paving
        band: (s) => {
          const c = lineAt(ok, s, mid);
          return towardCentre > 0 ? [c - 0.05, c + 0.6] : [c - 0.6, c + 0.05];
        },
      });
    }
  }
  let c0 = Infinity, c1 = -Infinity;
  for (let s = d.s0; s <= d.s1; s += 1) {
    c0 = Math.min(c0, edgeR(s));
    c1 = Math.max(c1, edgeL(s));
  }
  return {
    d,
    box: { s0: d.s0, s1: d.s1, c0: c0 - 0.5, c1: c1 + 0.5 },
    kerbL,
    kerbR,
    onRoad,
    edgeL,
    edgeR,
    kerbChains: chains,
    laneEdges: [...lanes].sort((a, b) => a - b),
    drains,
  };
}

/** deterministic random numbers (mulberry32) */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
