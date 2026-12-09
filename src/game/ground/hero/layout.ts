// Hero ground, pass 2: the layout of one stretch, laid out from its section with a fixed seed.
//
// Everything that varies along a real street at the scale of centimetres to metres is decided here,
// once, on the CPU, and written into two small RGBA8 textures in the stretch's own frame (2.5 cm per
// texel). The shaders read them; the geometry reads the same height function.
//
//   L1  R distance to an open crack (0..0.08 m)      G distance to a sealed crack's centre (0..0.15 m)
//       B patch / trench signed distance (0.5 = edge, +-0.25 m, > 0.5 inside)  A water depth a puddle can hold (0..12 mm)
//   L2  R oil and drip stains      G wheel-path wear      B grime, silt and sand      A damp (wet even on a dry day)
//
// The items themselves (cracks, patches, trench, covers, gullies, drips) are kept as plain lists so the
// geometry builders and the sheets can count them.
import * as THREE from 'three';
import { type Section, type P2, rng, ROAD_Y, PAVE_Y } from './stretch';

/** layout texel (m): 2.5 cm, 4 cm on the low tier */
export const TEXEL_HIGH = 0.025, TEXEL_LOW = 0.04;

export interface Rect { s0: number; s1: number; c0: number; c1: number; kind: string; age: number }
export interface Cover { s: number; c: number; w: number; l: number; round: boolean; kind: 'sewer' | 'water' | 'telecom' | 'power' | 'gully' | 'grating' | 'tree'; rot: number }

export interface Layout {
  sec: Section;
  /** metres per layout texel */
  texel: number;
  W: number;
  H: number;
  s0: number;
  c0: number;
  l1: THREE.DataTexture;
  l2: THREE.DataTexture;
  /** surface height (m) at local (s, c), before the paver relief */
  height(s: number, c: number): number;
  cracks: P2[][];
  sealed: P2[][];
  patches: Rect[];
  covers: Cover[];
  drips: P2[];
  stats: Record<string, number>;
}

// ---------------------------------------------------------------------------------------------- EDT
/** exact Euclidean distance transform (Felzenszwalb-Huttenlocher), in texels, of a 0/1 mask (1 = feature) */
function edt(mask: Uint8Array, W: number, H: number): Float32Array {
  const INF = 1e20;
  const f = new Float32Array(Math.max(W, H));
  const d = new Float32Array(Math.max(W, H));
  const v = new Int32Array(Math.max(W, H));
  const z = new Float32Array(Math.max(W, H) + 1);
  const g = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) g[i] = mask[i] ? 0 : INF;
  const pass = (n: number) => {
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
  };
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) f[y] = g[y * W + x];
    pass(H);
    for (let y = 0; y < H; y++) g[y * W + x] = d[y];
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) f[x] = g[y * W + x];
    pass(W);
    for (let x = 0; x < W; x++) g[y * W + x] = Math.sqrt(d[x]);
  }
  return g;
}

/** separable box blur (repeated: near-Gaussian) of a float field */
function blur(a: Float32Array, W: number, H: number, r: number, passes = 2) {
  const t = new Float32Array(a.length);
  let src = a;
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < H; y++) {
      let acc = 0;
      const row = y * W;
      for (let x = -r; x <= r; x++) acc += src[row + Math.min(W - 1, Math.max(0, x))];
      for (let x = 0; x < W; x++) {
        t[row + x] = acc / (2 * r + 1);
        acc += src[row + Math.min(W - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
      }
    }
    const o = new Float32Array(a.length);
    for (let x = 0; x < W; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += t[Math.min(H - 1, Math.max(0, y)) * W + x];
      for (let y = 0; y < H; y++) {
        o[y * W + x] = acc / (2 * r + 1);
        acc += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x];
      }
    }
    src = o;
  }
  return src;
}

// ------------------------------------------------------------------------------------- generators
/** a crack as a wandering polyline: heading drifts, small kinks every few cm (aggregate deflects it) */
function crackPath(r: () => number, s: number, c: number, ang: number, len: number, wander = 0.25): P2[] {
  const pts: P2[] = [[s, c]];
  let a = ang;
  let L = 0;
  while (L < len) {
    const step = 0.03 + r() * 0.06;
    a += (r() - 0.5) * wander + (ang - a) * 0.08;
    s += Math.cos(a) * step;
    c += Math.sin(a) * step;
    pts.push([s, c]);
    L += step;
  }
  return pts;
}

function hash1(n: number) {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
}
function hash2(a: number, b: number, seed: number) {
  const v = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453;
  return v - Math.floor(v);
}
function noise1(x: number, seed: number) {
  const i = Math.floor(x), f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash1(i + seed * 13.17) * (1 - u) + hash1(i + 1 + seed * 13.17) * u;
}
function noise2(x: number, y: number, seed: number) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return (hash2(i, j, seed) * (1 - ux) + hash2(i + 1, j, seed) * ux) * (1 - uy) + (hash2(i, j + 1, seed) * (1 - ux) + hash2(i + 1, j + 1, seed) * ux) * uy;
}

export function buildLayout(sec: Section, seed: number, TEXEL = TEXEL_HIGH): Layout {
  const d = sec.d;
  const road = d.kind === 'road';
  const r = rng(seed);
  const s0 = sec.box.s0 - 2, s1 = sec.box.s1 + 2, c0 = sec.box.c0 - 0.5, c1 = sec.box.c1 + 0.5;
  const W = Math.ceil((s1 - s0) / TEXEL), H = Math.ceil((c1 - c0) / TEXEL);
  const toPx = (s: number, c: number): P2 => [(s - s0) / TEXEL, (c - c0) / TEXEL];
  const N = W * H;

  // ---------------------------------------------------------------- items
  const cracks: P2[][] = [];
  const sealed: P2[][] = [];
  const patches: Rect[] = [];
  const covers: Cover[] = [];
  const drips: P2[] = [];
  const lanes = sec.laneEdges;
  const kL = (s: number) => sec.kerbL(s), kR = (s: number) => sec.kerbR(s);
  if (road) {
    // the lanes: between the lane lines and the kerbs; wheel paths 0.85 m each side of a lane's centre
    // (a bus or lorry track is wider: the kerb lane takes both)
    // longitudinal cold joints between paving passes run under the lane lines: sealed, overbanded
    // (a joint shows only here and there, as a fine open line a few metres long: the rest is closed)
    for (const e of lanes) {
      for (let s = d.s0 - 2 + r() * 6; s < d.s1; s += 6 + r() * 10) {
        const p = crackPath(r, s, e + 0.12 + (r() - 0.5) * 0.06, 0, 1.5 + r() * 5, 0.03);
        (r() < 0.3 ? sealed : cracks).push(p);
      }
    }
    // transverse cracks (thermal / reflective) every 6 to 14 m, some sealed, some open
    for (let s = d.s0 + 3 + r() * 4; s < d.s1 - 1; s += 6 + r() * 8) {
      const cr = kR(s), cl = kL(s);
      if (isNaN(cr) || isNaN(cl)) continue;
      const from = cr + 0.3 + r() * 2.5, len = (cl - cr) * (0.35 + r() * 0.6);
      const p = crackPath(r, s, from, Math.PI / 2 + (r() - 0.5) * 0.25, len, 0.3);
      (r() < 0.55 ? sealed : cracks).push(p);
      // fine branching hairlines off an open crack
      if (r() < 0.8) for (let k = 0; k < 2 + r() * 3; k++) {
        const q = p[Math.floor(r() * p.length)];
        cracks.push(crackPath(r, q[0], q[1], Math.PI / 2 + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.6), 0.2 + r() * 0.9, 0.45));
      }
    }
    // edge cracking along the channel, a few decimetres from the kerb, where the asphalt meets the channel concrete
    for (const side of [1, -1]) {
      for (let s = d.s0 + r() * 5; s < d.s1; s += 3 + r() * 6) {
        const k = side > 0 ? kL(s) : kR(s);
        if (isNaN(k)) continue;
        cracks.push(crackPath(r, s, k - side * (0.25 + r() * 0.2), (r() - 0.5) * 0.3, 0.8 + r() * 2.5, 0.2));
      }
    }
    // fatigue (crocodile) cracking: a patch of polygonal cells in one wheel path
    {
      const s = d.s0 + 8 + r() * (d.s1 - d.s0 - 16);
      const lane0 = lanes.length ? lanes[0] : -3;
      const cc = lane0 - 1.6 + 0.85;
      const pts: P2[] = [];
      for (let k = 0; k < 26; k++) pts.push([s + (r() - 0.5) * 2.2, cc + (r() - 0.5) * 0.7]);
      // Voronoi-like web: join each point to its two nearest
      for (const p of pts) {
        const near = pts.filter((q) => q !== p).sort((a, b) => Math.hypot(a[0] - p[0], a[1] - p[1]) - Math.hypot(b[0] - p[0], b[1] - p[1])).slice(0, 3);
        for (const q of near) cracks.push(crackPath(r, p[0], p[1], Math.atan2(q[1] - p[1], q[0] - p[0]), Math.hypot(q[0] - p[0], q[1] - p[1]), 0.5));
      }
    }
    // utility trench reinstatement: a saw-cut strip along the road, crossing to the footway (a service
    // connection), newer asphalt, sealed joints, settled a few millimetres
    {
      const cTr = kR(d.s0 + 5) + 1.6 + r() * 0.6;
      const a = d.s0 + 4 + r() * 4, b = d.s1 - 6 - r() * 6;
      patches.push({ s0: a, s1: b, c0: cTr - 0.3, c1: cTr + 0.3, kind: 'trench', age: 0.25 });
      const sx = a + (b - a) * (0.3 + r() * 0.4);
      patches.push({ s0: sx - 0.3, s1: sx + 0.3, c0: kR(sx) - 0.0, c1: cTr + 0.3, kind: 'trench', age: 0.25 });
      // a sewer manhole on the trench line, and its square reinstatement
      const ms = a + (b - a) * 0.75;
      covers.push({ s: ms, c: cTr, w: 0.66, l: 0.86, round: false, kind: 'sewer', rot: 0 });
      patches.push({ s0: ms - 0.75, s1: ms + 0.75, c0: cTr - 0.65, c1: cTr + 0.65, kind: 'cover', age: 0.5 });
    }
    // older patch repairs: saw-cut rectangles in the wheel paths and over old openings
    for (let k = 0; k < 4; k++) {
      const s = d.s0 + 2 + r() * (d.s1 - d.s0 - 6);
      const lane = lanes.length ? lanes[Math.floor(r() * lanes.length)] : 0;
      const c = lane + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 1.2);
      const l = 0.9 + r() * 2.4, w = 0.7 + r() * 1.3;
      patches.push({ s0: s, s1: s + l, c0: c - w / 2, c1: c + w / 2, kind: 'patch', age: r() });
    }
    // valve and inspection boxes: small water valves near the kerb, a telecom cover in the lane
    for (let k = 0; k < 3; k++) {
      const s = d.s0 + 4 + r() * (d.s1 - d.s0 - 8);
      const side = r() < 0.5 ? 1 : -1;
      const kk = side > 0 ? kL(s) : kR(s);
      if (isNaN(kk)) continue;
      const c = kk - side * (0.9 + r() * 1.8);
      covers.push({ s, c, w: 0.3, l: 0.3, round: r() < 0.6, kind: 'water', rot: r() * 0.3 });
      patches.push({ s0: s - 0.32, s1: s + 0.32, c0: c - 0.32, c1: c + 0.32, kind: 'cover', age: 0.4 + r() * 0.4 });
    }
    {
      const s = d.s0 + 10 + r() * 20;
      const c = (lanes[lanes.length - 1] ?? 0) + 1.4;
      covers.push({ s, c, w: 0.6, l: 1.2, round: false, kind: 'telecom', rot: 0 });
      patches.push({ s0: s - 0.8, s1: s + 0.8, c0: c - 0.5, c1: c + 0.5, kind: 'cover', age: 0.7 });
    }
    // road gullies in the channel against each kerb, about every 18 m (LTA vehicular grating)
    for (const side of [1, -1])
      for (let s = d.s0 + 4 + r() * 6; s < d.s1 - 1; s += 16 + r() * 5) {
        const k = side > 0 ? kL(s) : kR(s);
        if (isNaN(k)) continue;
        covers.push({ s, c: k - side * 0.22, w: 0.4, l: 0.9, round: false, kind: 'gully', rot: 0 });
      }
    // oil: drips gather where vehicles stand: the bays (yellow boxes) and before the stop line; a thin
    // trail down each lane centre
    for (const m of d.markings)
      if (m.t === 'G' && m.p.length >= 3) {
        const ss = m.p.map((q) => q[0]), cs = m.p.map((q) => q[1]);
        const sm = (Math.min(...ss) + Math.max(...ss)) / 2, cm = (Math.min(...cs) + Math.max(...cs)) / 2;
        for (let k = 0; k < 3; k++) drips.push([sm + (r() - 0.5) * (Math.max(...ss) - Math.min(...ss)) * 0.6, cm + (r() - 0.5) * 0.8]);
      }
  } else {
    // pedestrian street: cracked and lifted pavers near the trees and over the old drain line; a
    // square cast cover in the street (Commons, Pagoda / Trengganu St 2025-02-24) and inspection covers
    for (const t of d.trees) covers.push({ s: t[0], c: t[1], w: 1.2, l: 1.2, round: false, kind: 'tree', rot: 0 });
    const cm = ((d.surface!.c0 + d.surface!.c1) / 2);
    covers.push({ s: d.s0 + 9 + r() * 6, c: cm + (r() - 0.5) * 2, w: 0.75, l: 0.75, round: false, kind: 'sewer', rot: 0 });
    covers.push({ s: d.s0 + 27 + r() * 6, c: cm - 2.5, w: 0.45, l: 0.45, round: false, kind: 'telecom', rot: 0 });
    covers.push({ s: d.s0 + 20 + r() * 6, c: cm + 2.8, w: 0.3, l: 0.3, round: true, kind: 'water', rot: 0 });
  }
  // gratings set into the covered drains: one cover in about every eight is a steel grating
  for (const dr of sec.drains)
    for (let s = d.s0 + 1.5 + r() * 3; s < d.s1 - 0.5; s += road ? 9 + r() * 4 : 5.5 + r() * 2.5) {
      const b = dr.band(s);
      if (!b) continue;
      if (covers.some((cv) => cv.kind === 'tree' && Math.abs(cv.s - s) < 1.2)) continue;
      covers.push({ s, c: (b[0] + b[1]) / 2, w: b[1] - b[0] - 0.04, l: 0.5, round: false, kind: 'grating', rot: 0 });
    }

  // ---------------------------------------------------------------- height field (metres)
  const laneCentres: number[] = [];
  if (road) {
    const edges = [...lanes];
    const mid = (d.s0 + d.s1) / 2;
    const all = [kR(mid), ...edges, kL(mid)].filter((x) => !isNaN(x)).sort((a, b) => a - b);
    for (let i = 0; i < all.length - 1; i++) laneCentres.push((all[i] + all[i + 1]) / 2);
  }
  const crown = road ? (sec.kerbL((d.s0 + d.s1) / 2) + sec.kerbR((d.s0 + d.s1) / 2)) / 2 : 0;
  const inRect = (p: Rect, s: number, c: number) => s > p.s0 && s < p.s1 && c > p.c0 && c < p.c1;
  let memoS = NaN, memoL = 0, memoR = 0;
  const kerbsAt = (s: number) => {
    if (s !== memoS) {
      memoS = s;
      memoL = sec.kerbL(s);
      memoR = sec.kerbR(s);
    }
  };
  const height = (s: number, c: number): number => {
    if (road) {
      kerbsAt(s);
      const l = memoL, rr = memoR;
      const L = isNaN(l) ? 4 : l, R = isNaN(rr) ? -10.5 : rr;
      const half = (L - R) / 2;
      // a 2.5 % crossfall would be 17 cm over a lane pair; the engine's cars ride a flat street, so the
      // crown is kept to 3.5 cm and the channel dips 8 mm at each kerb
      const x = (c - crown) / Math.max(half, 1);
      let h = ROAD_Y + 0.035 * (1 - Math.min(1, x * x));
      const dk = Math.min(L - c, c - R);
      h -= 0.008 * Math.max(0, 1 - dk / 0.45);
      // ruts: 3 to 6 mm in each wheel path
      for (const lc of laneCentres) {
        for (const o of [-0.85, 0.85]) {
          const t = (c - lc - o) / 0.32;
          // rut depth wanders along the lane (0 to 6 mm), so after rain it holds pools, not one long mirror
          h -= 0.006 * Math.exp(-t * t) * Math.max(0, noise1(s * 0.22, lc + o) * 1.4 - 0.35 + 0.3 * noise1(s * 0.9, lc - o));
        }
      }
      // long waves in the surface (+-3 mm over 4 to 9 m)
      h += 0.003 * (noise2(s * 0.14, c * 0.25, 3) - 0.5) * 2;
      for (const p of patches) if (inRect(p, s, c)) h += p.kind === 'trench' ? -0.006 : p.kind === 'cover' ? -0.002 : 0.0015;
      return h;
    }
    // pedestrian street: a shallow V to the drain lines, 1:60 crossfall, high along the middle
    const cm = (d.surface!.c0 + d.surface!.c1) / 2;
    let h = PAVE_Y + 0.035 * (1 - Math.min(1, Math.abs(c - cm) / 4.4));
    h += 0.004 * (noise2(s * 0.3, c * 0.3, 5) - 0.5) * 2;
    // settlement over the old drain lines and round the tree pits
    for (const dr of sec.drains) {
      const b = dr.band(s);
      if (b) {
        const t = (c - (b[0] + b[1]) / 2) / 0.6;
        h -= 0.005 * Math.exp(-t * t);
      }
    }
    for (const t of d.trees) {
      const q = Math.hypot(s - t[0], c - t[1]);
      h += 0.012 * Math.exp(-((q - 1.1) * (q - 1.1)) / 0.15); // roots heave the ring round the pit
    }
    return h;
  };

  // ---------------------------------------------------------------- rasterise
  const crackMask = new Uint8Array(N), sealMask = new Uint8Array(N), patchMask = new Uint8Array(N);
  const stamp = (m: Uint8Array, pl: P2[]) => {
    for (let i = 0; i < pl.length - 1; i++) {
      const [ax, ay] = toPx(...pl[i]), [bx, by] = toPx(...pl[i + 1]);
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 2));
      for (let k = 0; k <= n; k++) {
        const x = Math.round(ax + ((bx - ax) * k) / n), y = Math.round(ay + ((by - ay) * k) / n);
        if (x >= 0 && y >= 0 && x < W && y < H) m[y * W + x] = 1;
      }
    }
  };
  cracks.forEach((p) => stamp(crackMask, p));
  sealed.forEach((p) => stamp(sealMask, p));
  for (const p of patches) {
    const [x0, y0] = toPx(p.s0, p.c0), [x1, y1] = toPx(p.s1, p.c1);
    for (let y = Math.max(0, Math.ceil(y0)); y < Math.min(H, y1); y++) for (let x = Math.max(0, Math.ceil(x0)); x < Math.min(W, x1); x++) patchMask[y * W + x] = 1;
  }
  const dCrack = edt(crackMask, W, H);
  const dSeal = edt(sealMask, W, H);
  // signed distance to a patch edge: outside, the distance to the nearest patch texel; inside, to the nearest outside one
  const dToPatch = edt(patchMask, W, H);
  const inv = new Uint8Array(N);
  for (let i = 0; i < N; i++) inv[i] = patchMask[i] ? 0 : 1;
  const dToOut = edt(inv, W, H);

  // per-column lookups (s is constant down a column)
  const colS = new Float32Array(W), cKL = new Float32Array(W), cKR = new Float32Array(W), cEL = new Float32Array(W), cER = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const s = s0 + (x + 0.5) * TEXEL;
    colS[x] = s;
    cKL[x] = sec.kerbL(s);
    cKR[x] = sec.kerbR(s);
    cEL[x] = sec.edgeL(s);
    cER[x] = sec.edgeR(s);
  }

  // height on the texel grid, and the water each spot can hold: the depth below a smoothed version
  // of the surface (ruts, sags, the channel)
  const hf = new Float32Array(N);
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) hf[y * W + x] = height(colS[x], c0 + (y + 0.5) * TEXEL);
  const hs = blur(hf, W, H, 24, 3);
  const hs2 = blur(hf, W, H, 8, 2);

  // ---------------------------------------------------------------- pack: per texel
  const a1 = new Uint8Array(N * 4), a2 = new Uint8Array(N * 4);
  const wd = new Float32Array(N), st = new Float32Array(N), gr = new Float32Array(N), dp = new Float32Array(N), wr = new Float32Array(N);
  const cm = d.surface ? (d.surface.c0 + d.surface.c1) / 2 : 0;
  for (let y = 0; y < H; y++) {
    const c = c0 + (y + 0.5) * TEXEL;
    // wear across: wheel paths (road) or the walking line (pedestrian)
    let wear = 0;
    if (road) for (const lc of laneCentres) for (const o of [-0.85, 0.85]) { const t = (c - lc - o) / 0.38; wear = Math.max(wear, Math.exp(-t * t)); }
    else { const t = (c - cm) / 2.2; wear = Math.exp(-t * t) * 0.8; }
    let laneOil = 0;
    if (road) for (const lc of laneCentres) { const t = (c - lc) / 0.35; laneOil = Math.max(laneOil, Math.exp(-t * t)); }
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const s = colS[x];
      let w = Math.max(0, hs[i] - hf[i] - 0.0008) * 0.7 + Math.max(0, hs2[i] - hf[i] - 0.0004) * 0.5;
      let g = 0;
      if (road) {
        const l = cKL[x], rr = cKR[x];
        const dk = Math.min(isNaN(l) ? 9 : l - c, isNaN(rr) ? 9 : c - rr);
        if (dk > -0.05) {
          const gut = Math.max(0, 1 - dk / 0.5);
          g = gut * 0.9;
          w += 0.003 * gut * (0.4 + 0.6 * noise1(s * 0.35, 9));
        }
        if (!isNaN(l) && c > l + 0.25) g = Math.max(g, Math.max(0, 1 - (c - l - 0.3) / 0.12) * 0.5); // behind the kerb's back
        if (!isNaN(rr) && c < rr - 0.25) g = Math.max(g, Math.max(0, 1 - (rr - 0.3 - c) / 0.12) * 0.5);
      }
      if (road && !(c < (isNaN(cKL[x]) ? 99 : cKL[x]) && c > (isNaN(cKR[x]) ? -99 : cKR[x]))) {
        // footway: the road's height model does not apply; shallow sags where units have settled
        w = Math.max(0, noise2(s * 0.7, c * 0.9, 21) * 0.7 + noise2(s * 2.3, c * 2.3, 22) * 0.3 - 0.62) * 0.03;
      }
      const de = Math.min(cEL[x] - c, c - cER[x]);
      g = Math.max(g, Math.max(0, 1 - de / 0.35) * 0.8);
      wd[i] = w;
      gr[i] = g;
      wr[i] = wear * (0.7 + 0.5 * noise2(s * 0.25, c * 0.8, 23));
      st[i] = road
        ? laneOil * Math.max(0, noise2(s * 1.3, c * 3, 2) * 1.6 - 0.9) * 0.8
        : Math.max(0, noise2(s * 0.9, c * 0.9, 4) * noise2(s * 4, c * 4, 6) * 2.2 - 1.1);
    }
  }
  // ---------------------------------------------------------------- splats: things with a place
  const splat = (s: number, c: number, r: number, fn: (i: number, ds: number, dc: number) => void) => {
    const [px, py] = toPx(s, c);
    const R = Math.ceil(r / TEXEL);
    for (let y = Math.max(0, Math.floor(py - R)); y <= Math.min(H - 1, Math.ceil(py + R)); y++)
      for (let x = Math.max(0, Math.floor(px - R)); x <= Math.min(W - 1, Math.ceil(px + R)); x++) fn(y * W + x, s0 + (x + 0.5) * TEXEL - s, c0 + (y + 0.5) * TEXEL - c);
  };
  for (const cv of covers)
    if (cv.kind === 'gully' || cv.kind === 'grating') {
      splat(cv.s, cv.c, 1.3, (i, ds, dc) => {
        const q = Math.hypot(ds, dc);
        if (q < 1.2) wd[i] *= Math.min(1, q / 1.2); // drained near the grating...
        if (q < 0.9) gr[i] = Math.max(gr[i], 0.6 * (1 - q / 0.9)); // ...which silts up round its bars
        const e = Math.hypot(ds / (cv.l * 0.5 + 0.35), dc / (cv.w * 0.5 + 0.3));
        if (e < 1) dp[i] = Math.max(dp[i], (1 - e) * 0.7 * (0.5 + 0.5 * noise2((ds + cv.s) * 5, (dc + cv.c) * 5, 9)));
      });
    }
  for (const p of drips)
    splat(p[0], p[1], 0.9, (i, ds, dc) => {
      const q = Math.hypot(ds, dc);
      if (q < 0.9) st[i] = Math.max(st[i], (1 - q / 0.9) * (0.5 + 0.5 * noise2((p[0] + ds) * 9, (p[1] + dc) * 9, 1)));
    });
  for (const t of d.trees)
    splat(t[0], t[1], 1.6, (i, ds, dc) => {
      const q = Math.hypot(ds, dc);
      if (q < 1.6) gr[i] = Math.max(gr[i], (1 - q / 1.6) * 0.6);
    });
  // air-conditioner drips: one drip line per 5.1 m bay on some bays, 0.45 to 0.95 m out from the facade
  for (const side of [1, -1])
    for (let bay = -1; bay * 5.1 < d.s1 - d.s0 + 5; bay++) {
      const hb = noise1(bay * 1.37 + side * 9.1, 12);
      if (hb <= 0.42) continue;
      const s = d.s0 + (bay + 0.5) * 5.1 - (side > 0 ? 0 : 2.3) + (hb - 0.5) * 2;
      const e = side > 0 ? sec.edgeL(s) : sec.edgeR(s);
      const c = e - side * (0.45 + hb * 0.5);
      const r = 0.25 + hb * 0.35;
      splat(s, c, r * 1.4, (i, ds, dc) => {
        const q = Math.hypot(ds, dc * 1.3);
        if (q < r) dp[i] = Math.max(dp[i], (1 - q / r) * (0.6 + 0.4 * noise2((s + ds) * 6, (c + dc) * 6, 8)));
      });
    }
  let water = 0, damp = 0;
  for (let i = 0; i < N; i++) {
    const x = i % W, y = (i / W) | 0;
    a1[i * 4] = Math.min(255, ((dCrack[i] * TEXEL) / 0.08) * 255);
    a1[i * 4 + 1] = Math.min(255, ((dSeal[i] * TEXEL) / 0.15) * 255);
    const sd = patchMask[i] ? dToOut[i] * TEXEL : -dToPatch[i] * TEXEL; // + inside
    a1[i * 4 + 2] = Math.max(0, Math.min(255, (0.5 + sd / 0.5) * 255));
    if (wd[i] > 0.001) water++;
    a1[i * 4 + 3] = Math.min(255, (wd[i] / 0.012) * 255);
    a2[i * 4] = Math.min(255, st[i] * 255);
    a2[i * 4 + 1] = Math.min(255, wr[i] * 255);
    const s = colS[x], c = c0 + (y + 0.5) * TEXEL;
    a2[i * 4 + 2] = Math.min(255, gr[i] * (0.6 + 0.6 * noise2(s * 1.7, c * 1.7, 7)) * 255);
    if (dp[i] > 0.2) damp++;
    a2[i * 4 + 3] = Math.min(255, dp[i] * 255);
  }
  const tex = (a: Uint8Array) => {
    const t = new THREE.DataTexture(a, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return {
    sec,
    texel: TEXEL,
    W,
    H,
    s0,
    c0,
    l1: tex(a1),
    l2: tex(a2),
    height,
    cracks,
    sealed,
    patches,
    covers,
    drips,
    stats: {
      texels: N,
      layoutMB: +((N * 8 * 1.33) / 1048576).toFixed(1),
      openCracks: cracks.length,
      sealedCracks: sealed.length,
      patches: patches.length,
      covers: covers.length,
      puddleM2: +(water * TEXEL * TEXEL).toFixed(1),
      dampM2: +(damp * TEXEL * TEXEL).toFixed(1),
    },
  };
}
