// Road paint from the LTA survey (data.gov.sg Lane / Arrow / Word Marking; LTA DataMall Road
// Crossing, Road Hump, Speed Regulating Strip, Passenger Pickup Bay; URA Parking Lot), laid on our
// carriageway. Provenance: public/data/open/SOURCES.md.
//
// Every marking is drawn to its LTA type: dash and gap lengths, line width, colour, single or double,
// zig-zags, yellow boxes, arrows by shape, words in the LTA elongated lettering. Each line is walked
// in 1 m steps and tested against our carriageway (the kerb-to-kerb mask); a step that falls off it
// is slid sideways onto the road (at most 1.2 m, smoothed along the line) or, failing that, dropped.
// All of it goes into a handful of buckets (white, yellow, red, words), so it stays a few draw calls.
import * as THREE from 'three';

type P2 = [number, number];

export interface LtaLot {
  p: P2[][];
  type: string;
  lot: string;
  place: string;
}

export interface LtaRoadData {
  lanes: { t: string; p: P2[] }[];
  arrows: [number, number, string, number][];
  words: [number, number, string, number][];
  crossings: P2[][];
  humps: P2[][];
  strips: P2[][];
  pickups: P2[][];
  kerbs: P2[][];
  lots: LtaLot[];
  taxi: [number, number, string, number, string][];
}

let pending: Promise<LtaRoadData | null> | null = null;
let loaded: LtaRoadData | null = null;

/** LTA surveyed a bus zone (yellow S box or BUS word) within r metres of (x,z): its paint is drawn here */
export function ltaBusZoneNear(x: number, z: number, r = 16): boolean {
  if (!loaded) return false;
  for (const l of loaded.lanes) if (l.t === 'S' && l.p.some((q) => Math.hypot(q[0] - x, q[1] - z) < r)) return true;
  return loaded.words.some((w) => w[2].trim() === 'BUS' && Math.hypot(w[0] - x, w[1] - z) < r);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const getLayer = (f: string): Promise<any[]> =>
  fetch(`/data/open/${f}.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(f))))
    .then((j) => j.items);
let kerbsPending: Promise<P2[][] | null> | null = null;

/** LTA kerb lines alone (the carriageway fit needs them first; the paint layers can follow) */
export function loadLtaKerbs(): Promise<P2[][] | null> {
  kerbsPending ??= getLayer('kerb_lines')
    .then((k: { p: P2[] }[]) => k.map((c) => c.p))
    .catch(() => null);
  return kerbsPending;
}

/** Starts (once) the fetch of every LTA road-surface layer; resolves null if any is missing. */
export function loadLtaRoadData(): Promise<LtaRoadData | null> {
  if (pending) return pending;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const layers: Promise<any[]>[] = [
    ...['lane_markings', 'arrow_markings', 'word_markings', 'road_crossings', 'road_humps', 'speed_strips', 'pickup_bays'].map(getLayer),
    loadLtaKerbs().then((k) => k ?? Promise.reject(new Error('kerb_lines'))),
    ...['parking_lots', 'taxi_stands'].map(getLayer),
  ];
  pending = Promise.all(layers)
    .then(([lanes, arrows, words, crossings, humps, strips, pickups, kerbs, lots, taxi]): LtaRoadData => (loaded = {
      lanes,
      arrows,
      words,
      crossings: crossings.map((c: { p: P2[] }) => c.p),
      humps: humps.map((c: { p: P2[] }) => c.p),
      strips: strips.map((c: { p: P2[] }) => c.p),
      pickups: pickups.map((c: { p: P2[] }) => c.p),
      kerbs,
      lots,
      taxi,
    }))
    .catch((e) => {
      console.warn('LTA road data unavailable, procedural paint only', e);
      return null;
    });
  return pending;
}

/** quads go in as two triangles: position xyz, uv (u along in metres, v 0..1 across: the paint shader chips the long edges) */
export interface PaintSink {
  pos: number[];
  uv: number[];
}

export interface LtaPaintStats {
  /** metres of line paint by fate */
  lineM: number;
  lineSnappedM: number;
  lineClippedM: number;
  /** metres of LTA line beyond the streets we model (no carriageway within 8 m): not counted as clipped */
  lineOutsideM: number;
  linesByType: Record<string, number>;
  arrows: number;
  arrowsSnapped: number;
  arrowsDropped: number;
  /** points beyond the modelled streets (no carriageway within 8 m), not counted as dropped */
  arrowsOutside: number;
  words: number;
  wordsSnapped: number;
  wordsDropped: number;
  wordsOutside: number;
  crossings: { signal: number; zebra: number; unmarked: number; off: number };
  humps: number;
  strips: number;
  pickups: number;
  lots: { painted: number; street: number; carPark: number; skipped: number; bays: number };
  taxiStands: number;
  /** where paint was dropped (x,z pairs), for the overlay plots */
  debug: { clip: number[]; arrows: number[]; words: number[] };
}

export interface LtaCrossing {
  /** kerb-to-kerb ends on our carriageway */
  a: P2;
  b: P2;
  kind: 'signal' | 'zebra' | 'unmarked';
  /** crossing band width along the traffic */
  w: number;
}

export interface LtaBay {
  x: number;
  z: number;
  yaw: number;
  len?: number;
  moto?: boolean;
  /** street lot (true) or surface car park lot */
  street: boolean;
  place: string;
}

interface Style {
  c: 'w' | 'y' | 'r';
  w: number;
  dash?: [number, number];
  /** double line: centre spacing */
  dbl?: number;
  zig?: boolean;
  /** a second, red line alongside (full-day bus lane) */
  red?: { w: number; dash?: [number, number] };
}

// LTA lane-marking codes (lane_markings.json `types`)
const STYLES: Record<string, Style> = {
  A: { c: 'w', w: 0.1, dash: [1, 1] },
  A1: { c: 'y', w: 0.1, dash: [1, 1] },
  A2: { c: 'w', w: 0.2, dash: [1, 1] },
  A3: { c: 'y', w: 0.3, dash: [1, 1] },
  A4: { c: 'w', w: 0.2, dash: [0.2, 0.3] },
  A5: { c: 'w', w: 0.1, dash: [1, 3] },
  A6: { c: 'y', w: 0.1, dash: [1, 1], red: { w: 0.15, dash: [1, 1] } },
  A7: { c: 'y', w: 0.3, dash: [1, 1], red: { w: 0.15, dash: [1, 1] } },
  B: { c: 'w', w: 0.1, dash: [2, 4] },
  C: { c: 'w', w: 0.1, dash: [4, 2] },
  D: { c: 'w', w: 0.1, dash: [1, 1], dbl: 0.2 },
  D1: { c: 'w', w: 0.1, dash: [0.5, 0.5], dbl: 0.2 },
  E: { c: 'w', w: 0.15, dash: [2.75, 2.75] },
  F: { c: 'w', w: 0.15 },
  G: { c: 'y', w: 0.15 },
  H: { c: 'w', w: 0.1, dbl: 0.2 },
  I: { c: 'y', w: 0.1, dbl: 0.2 },
  J: { c: 'w', w: 0.3 },
  K: { c: 'w', w: 0.1, zig: true },
  L: { c: 'y', w: 0.3 },
  M: { c: 'w', w: 0.2 },
  N: { c: 'y', w: 0.12 },
  O: { c: 'y', w: 0.1, zig: true },
  P: { c: 'y', w: 0.1, zig: true, dbl: 0.2 },
  Q: { c: 'y', w: 0.3, red: { w: 0.15 } },
  Q1: { c: 'r', w: 0.15 },
  Q2: { c: 'r', w: 0.15, dash: [0.3, 0.3] },
  S: { c: 'y', w: 0.15 },
  T: { c: 'w', w: 0.15 },
  Y: { c: 'y', w: 0.1, dash: [0.5, 0.5] },
  Z: { c: 'w', w: 0.15 },
};

// ------------------------------------------------------------------------------------ arrows
// LTA arrows (urban roads): ~5 m long, 0.25 m shaft, 1 m wide head. Local frame: u forward along the
// travel, v to the driver's left. Each shape is a few paths; each path ends in a head along its last leg.
type Path = P2[];
const ARC = (r: number, side: number, a0: number, a1: number, u0: number, n = 6): P2[] => {
  // quarter-ish arc starting at (u0, 0) heading +u, bending to `side` (+1 left, -1 right)
  const out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([u0 + r * Math.sin(a), side * r * (1 - Math.cos(a))]);
  }
  return out;
};
const turn = (side: number, from = -0.2): Path => [[-2.5, 0], ...ARC(0.9, side, 0, (70 * Math.PI) / 180, from)];
const branch = (side: number): Path => [[-0.6, 0], ...ARC(1.1, side, 0, (55 * Math.PI) / 180, -0.4).slice(1)];
const ARROWS: Record<string, Path[]> = {
  'D - Straight': [[[-2.5, 0], [1.0, 0]]],
  'E - Lt Turn': [turn(1)],
  'A - Right Turn': [turn(-1)],
  'B - St/Lt Turn': [[[-2.5, 0], [1.0, 0]], branch(1)],
  'C - St/Rt Turn': [[[-2.5, 0], [1.0, 0]], branch(-1)],
  'F - Lt/Rt Turn': [turn(1), turn(-1)],
  'G - Lt Conv': [[[-2.5, -0.35], [-0.4, -0.1], [0.9, 0.35]]],
  'H - Rt Conv': [[[-2.5, 0.35], [-0.4, 0.1], [0.9, -0.35]]],
  'I - St/Lt/Rt Turn': [[[-2.5, 0], [1.0, 0]], branch(1), branch(-1)],
};
const HEAD_L = 1.4, HEAD_W = 1.0, SHAFT_W = 0.25;

// ------------------------------------------------------------------------------------ words
const WORD_ROWS = 32, ATLAS_W = 512, ATLAS_H = 2048;

export function buildLtaPaint(
  data: LtaRoadData,
  o: {
    onCarriageway: (x: number, z: number) => boolean;
    white: PaintSink;
    yellow: PaintSink;
    red: PaintSink;
    words: PaintSink;
    y: number;
    /** ground height of a surface car-park lot, or null if (x,z) is not in one */
    carParkAt: (x: number, z: number) => number | null;
  }
) {
  const { onCarriageway: onC, y: Y } = o;
  const stats: LtaPaintStats = {
    lineM: 0, lineSnappedM: 0, lineClippedM: 0, lineOutsideM: 0, linesByType: {},
    arrows: 0, arrowsSnapped: 0, arrowsDropped: 0, arrowsOutside: 0, words: 0, wordsSnapped: 0, wordsDropped: 0, wordsOutside: 0,
    crossings: { signal: 0, zebra: 0, unmarked: 0, off: 0 }, humps: 0, strips: 0, pickups: 0,
    lots: { painted: 0, street: 0, carPark: 0, skipped: 0, bays: 0 }, taxiStands: 0,
    debug: { clip: [], arrows: [], words: [] },
  };
  const sinkOf = (c: 'w' | 'y' | 'r') => (c === 'w' ? o.white : c === 'y' ? o.yellow : o.red);

  // ---- coverage grid (4 m cells) of every surveyed line, for the procedural fallback
  const COV = 4;
  const cov = new Set<number>();
  const ck = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);
  const mark = (p: P2[]) => {
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2));
      for (let k = 0; k <= n; k++) cov.add(ck(Math.floor((ax + ((bx - ax) * k) / n) / COV), Math.floor((az + ((bz - az) * k) / n) / COV)));
    }
  };
  for (const l of data.lanes) mark(l.p);
  for (const k of data.kerbs) mark(k);
  /** true where LTA surveyed the road surface within r metres of (x,z) */
  const surveyed = (x: number, z: number, r: number) => {
    for (let cx = Math.floor((x - r) / COV); cx <= Math.floor((x + r) / COV); cx++)
      for (let cz = Math.floor((z - r) / COV); cz <= Math.floor((z + r) / COV); cz++) if (cov.has(ck(cx, cz))) return true;
    return false;
  };

  // ---- emitters
  const tri = (s: PaintSink, a: P2, b: P2, c: P2, ua: P2, ub: P2, uc: P2) => {
    // face up whatever the winding
    const cr = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
    const L = cr > 0 ? [[a, ua], [b, ub], [c, uc]] : [[a, ua], [c, uc], [b, ub]];
    for (const [p, u] of L) {
      s.pos.push(p[0], Y, p[1]);
      s.uv.push(u[0], u[1]);
    }
  };
  /** a ribbon of width w along pts (mitred), u = metres from u0 */
  const ribbon = (s: PaintSink, pts: P2[], w: number, u0: number) => {
    if (pts.length < 2) return;
    const hw = w / 2;
    const ns = pts.map((_, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1];
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      // mitre at interior vertices, limited
      let m = 1;
      if (i > 0 && i < pts.length - 1) {
        const ex = pts[i][0] - pts[i - 1][0], ez = pts[i][1] - pts[i - 1][1];
        const el = Math.hypot(ex, ez) || 1;
        m = 1 / Math.max(0.5, (ex / el) * dx + (ez / el) * dz);
      }
      return [-dz * m, dx * m] as P2;
    });
    let u = u0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const p0: P2 = [a[0] - ns[i][0] * hw, a[1] - ns[i][1] * hw], p1: P2 = [b[0] - ns[i + 1][0] * hw, b[1] - ns[i + 1][1] * hw];
      const p2: P2 = [b[0] + ns[i + 1][0] * hw, b[1] + ns[i + 1][1] * hw], p3: P2 = [a[0] + ns[i][0] * hw, a[1] + ns[i][1] * hw];
      tri(s, p0, p1, p2, [u, 0], [u + seg, 0], [u + seg, 1]);
      tri(s, p0, p2, p3, [u, 0], [u + seg, 1], [u, 1]);
      u += seg;
    }
  };

  // ---- the on-carriageway walk: densify to 1 m, test, slide sideways, smooth, cut
  const densify = (p: P2[], step: number) => {
    const out: P2[] = [p[0]];
    for (let i = 1; i < p.length; i++) {
      const [x0, z0] = p[i - 1], [x1, z1] = p[i];
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / step));
      for (let k = 1; k <= n; k++) out.push([x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n]);
    }
    return out.filter((q, i) => i === 0 || Math.hypot(q[0] - out[i - 1][0], q[1] - out[i - 1][1]) > 0.01);
  };
  const normals = (pts: P2[]) =>
    pts.map((_, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const l = Math.hypot(dx, dz) || 1;
      return [-dz / l, dx / l] as P2;
    });
  /** paint of half-width hw centred at (x,z) with across-normal n lies on our carriageway */
  const fits = (x: number, z: number, n: P2, hw: number) => {
    const e = hw + 0.1;
    return onC(x, z) && onC(x + n[0] * e, z + n[1] * e) && onC(x - n[0] * e, z - n[1] * e);
  };
  const nearRoad = (x: number, z: number) => {
    if (onC(x, z)) return true;
    for (let k = 0; k < 8; k++) if (onC(x + Math.cos(k * 0.785) * 8, z + Math.sin(k * 0.785) * 8) || onC(x + Math.cos(k * 0.785) * 3, z + Math.sin(k * 0.785) * 3)) return true;
    return false;
  };
  const SHIFTS = [0.15, -0.15, 0.3, -0.3, 0.45, -0.45, 0.6, -0.6, 0.8, -0.8, 1.0, -1.0, 1.2, -1.2];
  /** returns the walked line: points (slid onto the road), cumulative distance, and ok flags */
  const walk = (p: P2[], hw: number) => {
    const pts = densify(p, 1.0);
    const ns = normals(pts);
    const N = pts.length;
    const sh = new Float32Array(N);
    const bad = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const [x, z] = pts[i];
      if (fits(x, z, ns[i], hw)) continue;
      let found = NaN;
      for (const s of SHIFTS) if (fits(x + ns[i][0] * s, z + ns[i][1] * s, ns[i], hw)) { found = s; break; }
      if (Number.isNaN(found)) bad[i] = 1;
      else sh[i] = found;
    }
    // smooth the slide along the line so a snapped stretch eases in and out
    const sm = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      let a = 0, n = 0;
      for (let j = Math.max(0, i - 2); j <= Math.min(N - 1, i + 2); j++) { a += sh[j]; n++; }
      sm[i] = Math.abs(sh[i]) > Math.abs(a / n) ? sh[i] : a / n;
    }
    const out: P2[] = [];
    const ok = new Uint8Array(N);
    const cum = new Float32Array(N);
    let snapped = 0;
    for (let i = 0; i < N; i++) {
      if (i) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const q: P2 = [pts[i][0] + ns[i][0] * sm[i], pts[i][1] + ns[i][1] * sm[i]];
      out.push(q);
      ok[i] = bad[i] ? 0 : fits(q[0], q[1], ns[i], hw) ? 1 : 0;
      if (ok[i] && sm[i] !== 0) snapped++;
    }
    // dropped vertices with no carriageway anywhere near lie beyond the modelled streets
    let outside = 0;
    for (let i = 0; i < N; i++) {
      if (ok[i]) continue;
      if (!nearRoad(pts[i][0], pts[i][1])) outside += i ? cum[i] - cum[i - 1] : 0;
      else stats.debug.clip.push(+pts[i][0].toFixed(1), +pts[i][1].toFixed(1));
    }
    return { pts: out, ok, cum, ns, snapped, outside };
  };
  /** cut a walked line into runs of ok vertices, each [startIndex, endIndex] */
  const runs = (ok: Uint8Array) => {
    const r: [number, number][] = [];
    let s = -1;
    for (let i = 0; i <= ok.length; i++) {
      if (i < ok.length && ok[i]) { if (s < 0) s = i; continue; }
      if (s >= 0 && i - 1 > s) r.push([s, i - 1]);
      s = -1;
    }
    return r;
  };
  const lerpP = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  /** sub-polyline of pts between distances d0..d1 (indices i0..i1 bound the search) */
  const slice = (pts: P2[], cum: Float32Array, i0: number, i1: number, d0: number, d1: number) => {
    const out: P2[] = [];
    for (let i = i0; i < i1; i++) {
      const a = cum[i], b = cum[i + 1];
      if (b < d0 || a > d1) continue;
      const L = b - a || 1;
      if (!out.length) out.push(lerpP(pts[i], pts[i + 1], Math.max(0, (d0 - a) / L)));
      if (b <= d1) out.push(pts[i + 1]);
      else { out.push(lerpP(pts[i], pts[i + 1], (d1 - a) / L)); break; }
    }
    return out;
  };
  const offsetLine = (pts: P2[], off: number): P2[] => {
    if (!off) return pts;
    const ns = normals(pts);
    return pts.map((q, i) => [q[0] + ns[i][0] * off, q[1] + ns[i][1] * off]);
  };

  const drawLine = (p: P2[], st: Style, type: string) => {
    const env = (st.dbl ? st.dbl / 2 : 0) + st.w / 2 + (st.zig ? 0.28 : 0) + (st.red ? st.red.w + 0.05 : 0);
    const W = walk(p, env);
    const total = W.cum[W.cum.length - 1];
    stats.lineM += total;
    stats.linesByType[type] = (stats.linesByType[type] ?? 0) + total;
    let okLen = 0;
    for (const [s, e] of runs(W.ok)) okLen += W.cum[e] - W.cum[s];
    stats.lineClippedM += total - okLen - W.outside;
    stats.lineOutsideM += W.outside;
    if (W.outside > total * 0.9) stats.lineM -= total;
    stats.lineSnappedM += W.snapped;
    for (const [s, e] of runs(W.ok)) {
      let base = W.pts.slice(s, e + 1);
      let cum = W.cum.slice(s, e + 1);
      if (st.zig) {
        // zig-zag: 1 m legs, 0.56 m from peak to peak
        const zz: P2[] = [];
        const ns = normals(base);
        const c0 = cum[0];
        for (let d = Math.ceil(c0), k = Math.ceil(c0); d <= cum[cum.length - 1] + 1e-3; d += 1, k++) {
          let i = 0;
          while (i < cum.length - 2 && cum[i + 1] < d) i++;
          const t = Math.min(1, Math.max(0, (d - cum[i]) / (cum[i + 1] - cum[i] || 1)));
          const q = lerpP(base[i], base[i + 1], t);
          const a = k % 2 ? 0.28 : -0.28;
          zz.push([q[0] + ns[i][0] * a, q[1] + ns[i][1] * a]);
        }
        if (zz.length < 2) continue;
        base = zz;
        cum = new Float32Array(zz.length);
        for (let i = 1; i < zz.length; i++) cum[i] = cum[i - 1] + Math.hypot(zz[i][0] - zz[i - 1][0], zz[i][1] - zz[i - 1][1]);
        // continuous
        for (const off of st.dbl ? [-st.dbl / 2, st.dbl / 2] : [0]) ribbon(sinkOf(st.c), offsetLine(base, off), st.w, 0);
        continue;
      }
      const lines: { off: number; w: number; c: 'w' | 'y' | 'r'; dash?: [number, number] }[] = [];
      if (st.dbl) for (const off of [-st.dbl / 2, st.dbl / 2]) lines.push({ off, w: st.w, c: st.c, dash: st.dash });
      else lines.push({ off: 0, w: st.w, c: st.c, dash: st.dash });
      if (st.red) lines.push({ off: st.w / 2 + 0.05 + st.red.w / 2, w: st.red.w, c: 'r', dash: st.red.dash });
      for (const L of lines) {
        const line = offsetLine(base, L.off);
        if (!L.dash) {
          ribbon(sinkOf(L.c), line, L.w, cum[0]);
          continue;
        }
        const [dl, gl] = L.dash;
        const per = dl + gl;
        const c0 = cum[0], c1 = cum[cum.length - 1];
        for (let d = Math.floor(c0 / per) * per; d < c1; d += per) {
          const a = Math.max(c0, d), b = Math.min(c1, d + dl);
          if (b - a < Math.min(0.12, dl * 0.5)) continue;
          const seg = slice(line, cum, 0, line.length - 1, a, b);
          if (seg.length >= 2) ribbon(sinkOf(L.c), seg, L.w, a);
        }
      }
    }
  };

  for (const l of data.lanes) {
    const st = STYLES[l.t];
    if (!st || l.p.length < 2) continue;
    drawLine(l.p, st, l.t);
  }

  // ---- a small polygon (convex pieces) placed at (x,z) facing compass bearing b
  /** local (u fwd, v left) -> world, for a compass bearing (deg, clockwise from north) */
  const frame = (x: number, z: number, bearing: number) => {
    const b = (bearing * Math.PI) / 180;
    // forward: east = sin b, north = cos b; world x points west
    const fx = -Math.sin(b), fz = Math.cos(b);
    // left of the travel: x = cos b, z = sin b
    const lx = Math.cos(b), lz = Math.sin(b);
    return { f: [fx, fz] as P2, l: [lx, lz] as P2, at: (u: number, v: number): P2 => [x + fx * u + lx * v, z + fz * u + lz * v] };
  };
  /** a placed marking fits the road: try in place, then slid sideways up to 1.2 m */
  const place = (x: number, z: number, bearing: number, probes: P2[]) => {
    const F = frame(x, z, bearing);
    const test = (dx: number, dz: number) => probes.every(([u, v]) => { const q = F.at(u, v); return onC(q[0] + dx, q[1] + dz); });
    if (test(0, 0)) return { x, z, snapped: false };
    for (const s of SHIFTS) {
      const dx = F.l[0] * s, dz = F.l[1] * s;
      if (test(dx, dz)) return { x: x + dx, z: z + dz, snapped: true };
    }
    return null;
  };

  const arrowShape = (s: PaintSink, x: number, z: number, bearing: number, paths: Path[], scale = 1) => {
    const F = frame(x, z, bearing);
    for (const path of paths) {
      const P = path.map(([u, v]) => F.at(u * scale, v * scale));
      // shaft, stopping short of the head
      const n = P.length;
      const [ax, az] = P[n - 2], [bx, bz] = P[n - 1];
      const dl = Math.hypot(bx - ax, bz - az) || 1;
      const tx = (bx - ax) / dl, tz = (bz - az) / dl;
      ribbon(s, P, SHAFT_W * scale, 0);
      // head: a triangle from the path end, pointing along its last leg (v stays mid: no edge chipping)
      const hx = bx - tx * 0.05, hz = bz - tz * 0.05;
      const nx = -tz, nz = tx;
      const hw = (HEAD_W * scale) / 2, hl = HEAD_L * scale;
      tri(s, [hx + nx * hw, hz + nz * hw], [hx - nx * hw, hz - nz * hw], [hx + tx * hl, hz + tz * hl], [0, 0.5], [0, 0.5], [1, 0.5]);
    }
  };
  for (const [x, z, type, bearing] of data.arrows) {
    const paths = ARROWS[type] ?? ARROWS['D - Straight'];
    const P = place(x, z, bearing, [[-2.4, 0], [0, 0], [2.3, 0], [0.5, 0.45], [0.5, -0.45], ...(type.includes('Lt') ? [[0.6, 1.4] as P2] : []), ...(type.includes('Rt') || type.includes('Right') ? [[0.6, -1.4] as P2] : [])]);
    if (!P) { if (nearRoad(x, z)) { stats.arrowsDropped++; stats.debug.arrows.push(x, z); } else stats.arrowsOutside++; continue; }
    if (P.snapped) stats.arrowsSnapped++;
    arrowShape(o.white, P.x, P.z, bearing, paths);
    stats.arrows++;
  }

  // ---- words: one atlas row per string, LTA elongated capitals (~2.4 m tall along the travel)
  const strings: string[] = [];
  const rowOf = (s: string) => {
    let i = strings.indexOf(s);
    if (i < 0 && strings.length < WORD_ROWS) { strings.push(s); i = strings.length - 1; }
    return i;
  };
  const word = (s: PaintSink, text: string, x: number, z: number, bearing: number, along: number, across: number) => {
    const r = rowOf(text);
    if (r < 0) return;
    const F = frame(x, z, bearing);
    // texture u runs left -> right for the driver (towards -left), v bottom -> top towards the travel
    const v0 = 1 - (r + 1) / WORD_ROWS, v1 = 1 - r / WORD_ROWS;
    const bl = F.at(-along / 2, across / 2), br = F.at(-along / 2, -across / 2);
    const tr = F.at(along / 2, -across / 2), tl = F.at(along / 2, across / 2);
    tri(s, bl, br, tr, [0, v0], [1, v0], [1, v1]);
    tri(s, bl, tr, tl, [0, v0], [1, v1], [0, v1]);
  };
  const wordWidth = (t: string) => Math.min(3.0, Math.max(0.9, t.length * 0.62));
  for (const [x, z, text, bearing] of data.words) {
    const t = text.trim();
    if (!t) continue;
    const across = wordWidth(t);
    const P = place(x, z, bearing, [[0, 0], [1.1, across / 2], [1.1, -across / 2], [-1.1, across / 2], [-1.1, -across / 2]]);
    if (!P) { if (nearRoad(x, z)) { stats.wordsDropped++; stats.debug.words.push(x, z); } else stats.wordsOutside++; continue; }
    if (P.snapped) stats.wordsSnapped++;
    word(o.words, t, P.x, P.z, bearing, 2.4, across);
    stats.words++;
  }

  // ---- crossings: signalised ones are bounded by the A4 dotted lines (drawn above), zebras get bars,
  // unmarked side-road crossings only their kerb ramps
  const near = (pl: P2[], x: number, z: number, r: number) => pl.some((q) => Math.hypot(q[0] - x, q[1] - z) < r);
  const A4 = data.lanes.filter((l) => l.t === 'A4').map((l) => densify(l.p, 1));
  const KZ = data.lanes.filter((l) => l.t === 'K').map((l) => densify(l.p, 1));
  const crossings: LtaCrossing[] = [];
  for (const c of data.crossings) {
    if (c.length < 2) continue;
    const a = c[0], b = c[c.length - 1];
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 2) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    const kind: LtaCrossing['kind'] = A4.some((l) => near(l, mx, mz, 7)) ? 'signal' : KZ.some((l) => near(l, mx, mz, 16)) ? 'zebra' : 'unmarked';
    // extend / trim to our kerbs along the crossing line
    let t0 = 0, t1 = 0;
    if (!onC(mx, mz)) { stats.crossings.off++; continue; }
    while (t1 < L / 2 + 6 && onC(mx + ux * (t1 + 0.1), mz + uz * (t1 + 0.1))) t1 += 0.1;
    while (t0 > -L / 2 - 6 && onC(mx + ux * (t0 - 0.1), mz + uz * (t0 - 0.1))) t0 -= 0.1;
    if (t1 - t0 < 2.5) { stats.crossings.off++; continue; }
    const A: P2 = [mx + ux * t0, mz + uz * t0], B: P2 = [mx + ux * t1, mz + uz * t1];
    const W = kind === 'signal' ? 4.0 : 3.2;
    crossings.push({ a: A, b: B, kind, w: W });
    stats.crossings[kind]++;
    // traffic direction: along the road, i.e. across the crossing line
    const dx = -uz, dz = ux;
    if (kind === 'zebra') {
      for (let t = t0 + 0.3; t < t1 - 0.5; t += 1.2) {
        const cx = mx + ux * (t + 0.3), cz = mz + uz * (t + 0.3);
        // bar 0.6 m wide (across the road), W long (with the traffic)
        const p0: P2 = [cx - dx * W / 2 - ux * 0.3, cz - dz * W / 2 - uz * 0.3], p1: P2 = [cx + dx * W / 2 - ux * 0.3, cz + dz * W / 2 - uz * 0.3];
        const p2: P2 = [cx + dx * W / 2 + ux * 0.3, cz + dz * W / 2 + uz * 0.3], p3: P2 = [cx - dx * W / 2 + ux * 0.3, cz - dz * W / 2 + uz * 0.3];
        tri(o.white, p0, p1, p2, [0, 0], [W, 0], [W, 1]);
        tri(o.white, p0, p2, p3, [0, 0], [W, 1], [0, 1]);
      }
    }
  }

  // ---- road humps: white chevrons over the 4 m hump, pointing with the traffic both ways
  for (const h of data.humps) {
    if (h.length < 2) continue;
    const a = h[0], b = h[h.length - 1];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    const dx = -uz, dz = ux;
    let any = false;
    for (let t = 0.6; t < L - 0.5; t += 1.6) {
      const cx = a[0] + ux * t, cz = a[1] + uz * t;
      if (!onC(cx, cz)) continue;
      any = true;
      for (const sd of [-1, 1]) {
        // a "Λ" bar pair: from the hump crest to each approach edge
        const tip: P2 = [cx + dx * sd * 0.3, cz + dz * sd * 0.3];
        for (const lat of [-0.55, 0.55]) {
          const foot: P2 = [cx + dx * sd * 1.5 + ux * lat, cz + dz * sd * 1.5 + uz * lat];
          ribbon(o.white, [tip, foot], 0.18, 0);
        }
      }
    }
    if (any) stats.humps++;
  }
  // ---- speed regulating strips: groups of six transverse bars, 0.3 m wide, 0.6 m apart
  for (const s of data.strips) {
    for (let i = 0; i < s.length - 1; i += 2) {
      const a = s[i], b = s[i + 1];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 2) continue;
      const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      const dx = -uz, dz = ux;
      for (let k = -2.5; k <= 2.5; k++) {
        const seg: P2[] = [];
        for (let t = 0.3; t <= L - 0.3; t += 1) {
          const q: P2 = [a[0] + ux * t + dx * k * 0.6, a[1] + uz * t + dz * k * 0.6];
          if (onC(q[0], q[1])) seg.push(q);
        }
        if (seg.length >= 2) ribbon(o.yellow, seg, 0.3, 0);
      }
      stats.strips++;
    }
  }
  // ---- passenger pick-up bays: yellow dashed lane-side line (the PICK UP words come from the word layer)
  for (const p of data.pickups) {
    drawLine(p, { c: 'y', w: 0.15, dash: [1, 1] }, 'pickup');
    stats.pickups++;
  }
  stats.taxiStands = data.taxi.length;

  // ---- URA parking lots: bay lines and the bays for the parked cars
  const bays: LtaBay[] = [];
  const lotLines = (s: PaintSink, ring: P2[], y: number) => {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.3) continue;
      const pos0 = s.pos.length;
      ribbon(s, [a, b], 0.1, 0);
      for (let k = pos0 + 1; k < s.pos.length; k += 3) s.pos[k] = y;
    }
  };
  const lotsByPlace = new Map<string, LtaBay[]>();
  for (const lot of data.lots) {
    const ring = lot.p[0];
    if (!ring || ring.length < 3) continue;
    const r = ring.length > 3 && Math.hypot(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]) < 0.05 ? ring.slice(0, -1) : ring;
    let cx = 0, cz = 0;
    for (const q of r) { cx += q[0]; cz += q[1]; }
    cx /= r.length; cz /= r.length;
    // long axis
    let best = 0, ax = 1, az = 0, shortL = Infinity;
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l > best) { best = l; ax = (b[0] - a[0]) / l; az = (b[1] - a[1]) / l; }
      if (l > 0.3) shortL = Math.min(shortL, l);
    }
    const moto = /Motor/i.test(lot.type);
    if (/Coach/i.test(lot.type)) { stats.lots.skipped++; continue; }
    const cpY = o.carParkAt(cx, cz);
    const street = cpY === null && r.every((q) => onC(q[0] * 0.8 + cx * 0.2, q[1] * 0.8 + cz * 0.2));
    if (!street && cpY === null) { stats.lots.skipped++; continue; }
    const y = street ? Y : cpY! + 0.018;
    if (street) stats.lots.street++;
    else stats.lots.carPark++;
    stats.lots.painted++;
    // parallel kerbside lot: the long side runs with the road (the carriageway continues 3 m beyond
    // the lot along its short axis on one side only... approximated: long axis parallel to the kerb
    // when a probe 3 m out along the short axis leaves the road on one side)
    const sx = -az, sz = ax;
    const parallel = street && !moto && best > 4.5 && (!onC(cx + sx * 2.2, cz + sz * 2.2) || !onC(cx - sx * 2.2, cz - sz * 2.2));
    if (street && parallel && !moto) {
      // Street View: on-street parallel lots in the conservation streets are marked by short yellow
      // corner ticks on the lane side; the URA polygon gives each lot's ends
      const lane = onC(cx + sx * 2.2, cz + sz * 2.2) ? 1 : -1;
      const hw = shortL / 2;
      for (const e of [-1, 1]) {
        const ex = cx + ax * e * (best / 2), ez = cz + az * e * (best / 2);
        const lx = ex + sx * lane * hw, lz = ez + sz * lane * hw;
        ribbon(o.yellow, [[lx - ax * 0.45, lz - az * 0.45], [lx + ax * 0.45, lz + az * 0.45]], 0.1, 0);
        ribbon(o.yellow, [[lx, lz], [lx - sx * lane * 0.75, lz - sz * lane * 0.75]], 0.1, 0);
      }
    } else lotLines(o.white, r, y);
    const bay: LtaBay = { x: cx, z: cz, yaw: Math.atan2(ax, az), street, place: lot.place.trim(), moto };
    if (parallel) bay.len = best;
    let list = lotsByPlace.get(bay.place);
    if (!list) lotsByPlace.set(bay.place, (list = []));
    list.push(bay);
  }
  // order each street's lots along it, so neighbouring parallel lots are consecutive (lorries take two)
  for (const list of lotsByPlace.values()) {
    if (list.length > 1) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const b of list) { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x); z0 = Math.min(z0, b.z); z1 = Math.max(z1, b.z); }
      const byX = x1 - x0 > z1 - z0;
      list.sort((a, b) => (byX ? a.x - b.x : a.z - b.z));
    }
    for (const b of list) bays.push(b);
  }
  stats.lots.bays = bays.length;


  /** draws every string used so far into the word atlas (call once all words are placed) */
  const drawAtlas = () => {
    const atlas = document.createElement('canvas');
    atlas.width = ATLAS_W;
    atlas.height = ATLAS_H;
    const g = atlas.getContext('2d')!;
    g.clearRect(0, 0, ATLAS_W, ATLAS_H);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const rh = ATLAS_H / WORD_ROWS;
    g.font = `bold ${Math.floor(rh * 0.9)}px "Arial Narrow","Helvetica Neue",Arial,sans-serif`;
    strings.forEach((s, i) => {
      // LTA lettering is tall and narrow: each string fills its row, and the quad (about as long as
      // it is wide) stretches it along the travel
      const w = g.measureText(s).width || 1;
      g.setTransform((ATLAS_W * 0.94) / w, 0, 0, 1, ATLAS_W / 2, i * rh + rh / 2 + rh * 0.03);
      g.fillText(s, 0, 0);
    });
    g.setTransform(1, 0, 0, 1, 0, 0);
    return atlas;
  };

  return { stats, surveyed, crossings, bays, drawAtlas, word: (text: string, x: number, z: number, bearing: number, along: number, across: number) => word(o.words, text, x, z, bearing, along, across) };
}
