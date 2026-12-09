// Fits the OSM carriageways to the LTA surveyed kerb lines (LTA DataMall KerbLine, Sep 2026).
//
// OSM gives each street one centreline and one width, and in Chinatown both run off: the widths run
// narrow (Upper Cross St ~3 m, New Bridge Rd and Eu Tong Sen St ~2 m) and the centrelines sit up to a
// metre or so off the real carriageway. Here each road is sampled every 2 m; from each sample a ray
// goes out both ways to the nearest LTA kerb running roughly parallel to the road. The kerb distances
// are cleaned (a running median drops refuge islands and junction mouths; short gaps are bridged, long
// ones keep the OSM edge), capped so the footpath in front of every building survives, and the road
// is re-centred and re-widened. Width changes split the road into pieces of constant width, since
// every consumer (mask, kerbs, paint, greenery, bus stops) treats a road as one width.
//
// Pure geometry: no three.js, so it runs in node for the overlay plots.

export interface FitRoad {
  p: [number, number][];
  w: number;
  k: string;
  n?: string;
  ow?: number;
  /** fitted carriageway width at each vertex (the piece's `w` is its widest); kerbs follow this */
  wv?: number[];
}

export interface FitBuilding {
  p: [number, number][];
  s?: string;
}

export interface KerbFitStats {
  roads: number;
  pieces: number;
  /** road samples that found an LTA kerb on both sides */
  samplesBoth: number;
  samplesOne: number;
  samplesNone: number;
  /** samples whose edge was held back by a building's footpath */
  capped: number;
  /** per street name: mean width change (m), mean |centre shift| (m), share of samples measured */
  byName: Record<string, { dw: number; shift: number; cover: number; n: number; w0: number; w1: number }>;
}

const STEP = 2.0;
// a kerb may sit at most this far outside the OSM edge. 8 m, not 6: along South Bridge Rd between
// Sago St and Temple St the OSM line runs ~5 m east of the real carriageway, and with a 6 m reach the
// west kerb was out of range (the road then sat on the east footpath, against the shopfronts)
const MAX_OUT = 8.0;
// ...or anywhere inside it: the same stretch has its east kerb ~2 m from the OSM centre line, which
// a 3 m inner limit skipped (the ray then ran on to the shopfronts). Refuge islands and junction
// noses are short and fall to the running median below.
const MAX_IN = Infinity;
const PAR_COS = Math.cos((35 * Math.PI) / 180);
// footpath kept in front of a building: shophouses keep their five-foot way plus a strip of paving
const CLEAR_SHOP = 1.6;
const CLEAR_OTHER = 1.0;

type Seg = [number, number, number, number];

class SegGrid {
  cell = 8;
  map = new Map<number, number[]>();
  segs: Seg[] = [];
  key(cx: number, cz: number) {
    return (cx + 4096) * 8192 + (cz + 4096);
  }
  add(s: Seg) {
    const i = this.segs.length;
    this.segs.push(s);
    const x0 = Math.floor(Math.min(s[0], s[2]) / this.cell), x1 = Math.floor(Math.max(s[0], s[2]) / this.cell);
    const z0 = Math.floor(Math.min(s[1], s[3]) / this.cell), z1 = Math.floor(Math.max(s[1], s[3]) / this.cell);
    for (let cx = x0; cx <= x1; cx++)
      for (let cz = z0; cz <= z1; cz++) {
        const k = this.key(cx, cz);
        let a = this.map.get(k);
        if (!a) this.map.set(k, (a = []));
        a.push(i);
      }
  }
  /** segment indices near the box */
  near(x0: number, z0: number, x1: number, z1: number, out: Set<number>) {
    out.clear();
    const cx0 = Math.floor(Math.min(x0, x1) / this.cell), cx1 = Math.floor(Math.max(x0, x1) / this.cell);
    const cz0 = Math.floor(Math.min(z0, z1) / this.cell), cz1 = Math.floor(Math.max(z0, z1) / this.cell);
    for (let cx = cx0; cx <= cx1; cx++)
      for (let cz = cz0; cz <= cz1; cz++) {
        const a = this.map.get(this.key(cx, cz));
        if (a) for (const i of a) out.add(i);
      }
    return out;
  }
}

/** first hit of the ray (ox,oz)+d*(dx,dz), d in [d0,d1], on a segment roughly parallel to (tx,tz) */
function rayHit(g: SegGrid, ox: number, oz: number, dx: number, dz: number, d0: number, d1: number, tx: number, tz: number, tmp: Set<number>, parCos = PAR_COS): number | null {
  const ex = ox + dx * d1, ez = oz + dz * d1;
  let best: number | null = null;
  for (const i of g.near(ox, oz, ex, ez, tmp)) {
    const [ax, az, bx, bz] = g.segs[i];
    const sx = bx - ax, sz = bz - az;
    const sl = Math.hypot(sx, sz);
    if (sl < 1e-6) continue;
    if (Math.abs((sx * tx + sz * tz) / sl) < parCos) continue;
    const den = dx * sz - dz * sx;
    if (Math.abs(den) < 1e-9) continue;
    const qx = ax - ox, qz = az - oz;
    const d = (qx * sz - qz * sx) / den;
    const u = (qx * dz - qz * dx) / den;
    if (u < -0.02 || u > 1.02 || d < d0 || d > d1) continue;
    if (best === null || d < best) best = d;
  }
  return best;
}

function resample(p: [number, number][], step: number): [number, number][] {
  const out: [number, number][] = [p[0]];
  let carry = 0;
  for (let i = 1; i < p.length; i++) {
    const [x0, z0] = p[i - 1], [x1, z1] = p[i];
    const L = Math.hypot(x1 - x0, z1 - z0);
    let d = step - carry;
    while (d < L) {
      out.push([x0 + ((x1 - x0) * d) / L, z0 + ((z1 - z0) * d) / L]);
      d += step;
    }
    carry = L - (d - step);
  }
  const last = p[p.length - 1], prev = out[out.length - 1];
  if (Math.hypot(last[0] - prev[0], last[1] - prev[1]) > step * 0.35) out.push(last);
  else out[out.length - 1] = last;
  return out;
}

function median(a: number[]) {
  const s = [...a].sort((x, y) => x - y);
  return s[s.length >> 1];
}

/** Douglas-Peucker: indices of the kept points */
function simplifyIdx(p: [number, number][], tol: number): number[] {
  if (p.length <= 2) return p.map((_, i) => i);
  const keep = new Uint8Array(p.length);
  keep[0] = keep[p.length - 1] = 1;
  const stack: [number, number][] = [[0, p.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, az] = p[a], [bx, bz] = p[b];
    const dx = bx - ax, dz = bz - az;
    const L = Math.hypot(dx, dz) || 1;
    let md = -1, mi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((p[i][0] - ax) * dz - (p[i][1] - az) * dx) / L;
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol && mi > 0) {
      keep[mi] = 1;
      stack.push([a, mi], [mi, b]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < p.length; i++) if (keep[i]) out.push(i);
  return out;
}

/** Building point test on a coarse grid. */
function buildingTester(buildings: FitBuilding[]) {
  const CELL = 16;
  const map = new Map<number, number[]>();
  const box = buildings.map((b) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of b.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return [x0, x1, z0, z1];
  });
  const key = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);
  box.forEach((bb, i) => {
    if (buildings[i].p.length < 3) return;
    for (let cx = Math.floor(bb[0] / CELL); cx <= Math.floor(bb[1] / CELL); cx++)
      for (let cz = Math.floor(bb[2] / CELL); cz <= Math.floor(bb[3] / CELL); cz++) {
        const k = key(cx, cz);
        let a = map.get(k);
        if (!a) map.set(k, (a = []));
        a.push(i);
      }
  });
  /** -1 outside, else the building index */
  return (x: number, z: number): number => {
    const a = map.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!a) return -1;
    for (const i of a) {
      const bb = box[i];
      if (x < bb[0] || x > bb[1] || z < bb[2] || z > bb[3]) continue;
      const r = buildings[i].p;
      let inside = false;
      for (let m = 0, n = r.length - 1; m < r.length; n = m++) {
        const xi = r[m][0], zi = r[m][1], xj = r[n][0], zj = r[n][1];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
      }
      if (inside) return i;
    }
    return -1;
  };
}

export function fitRoadsToKerbs<R extends FitRoad>(roads: R[], kerbs: [number, number][][], buildings: FitBuilding[]): { roads: R[]; stats: KerbFitStats } {
  const g = new SegGrid();
  for (const k of kerbs) for (let i = 0; i < k.length - 1; i++) g.add([k[i][0], k[i][1], k[i + 1][0], k[i + 1][1]]);
  const inB = buildingTester(buildings);
  const tmp = new Set<number>();
  const stats: KerbFitStats = { roads: 0, pieces: 0, samplesBoth: 0, samplesOne: 0, samplesNone: 0, capped: 0, byName: {} };
  const out: R[] = [];
  for (const r of roads) {
    if (r.k === 'pedestrian' || r.p.length < 2) {
      out.push(r);
      continue;
    }
    const hw0 = r.w / 2;
    const pts = resample(r.p, STEP);
    const N = pts.length;
    if (N < 3) {
      out.push(r);
      continue;
    }
    stats.roads++;
    const tan: [number, number][] = pts.map((_, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const l = Math.hypot(dx, dz) || 1;
      return [dx / l, dz / l];
    });
    // raw kerb distances per side (side 0 = left normal, 1 = right)
    const raw: (number | null)[][] = [[], []];
    const cap: number[][] = [[], []];
    for (let i = 0; i < N; i++) {
      const [cx, cz] = pts[i];
      const [tx, tz] = tan[i];
      let both = 0;
      for (let s = 0; s < 2; s++) {
        const sg = s === 0 ? 1 : -1;
        const nx = -tz * sg, nz = tx * sg;
        const h = rayHit(g, cx, cz, nx, nz, Math.max(0.6, hw0 - MAX_IN), hw0 + MAX_OUT, tx, tz, tmp);
        raw[s].push(h);
        if (h !== null) both++;
        // room before the first building on this side
        let c = Infinity;
        for (let d = 0.5; d < hw0 + MAX_OUT + 3; d += 0.25) {
          const bi = inB(cx + nx * d, cz + nz * d);
          if (bi >= 0) {
            c = d - (buildings[bi].s === 'shophouse' ? CLEAR_SHOP : CLEAR_OTHER);
            break;
          }
        }
        cap[s].push(c);
      }
      if (both === 2) stats.samplesBoth++;
      else if (both === 1) stats.samplesOne++;
      else stats.samplesNone++;
    }
    // clean: running median over 7 samples (drops islands and junction mouths), then bridge gaps
    const edge: number[][] = [[], []];
    let measured = 0;
    for (let s = 0; s < 2; s++) {
      const med: (number | null)[] = [];
      for (let i = 0; i < N; i++) {
        const win: number[] = [];
        for (let j = Math.max(0, i - 3); j <= Math.min(N - 1, i + 3); j++) if (raw[s][j] !== null) win.push(raw[s][j]!);
        // a lone hit is not trusted; and where the raw value jumps away from the median, use the median
        med.push(win.length >= 3 && raw[s][i] !== null ? median(win) : null);
      }
      // fill gaps: up to 12 samples (24 m) linear between neighbours, else ramp back to OSM over 5 samples
      const e: number[] = new Array(N).fill(hw0);
      const known = med.map((v) => v !== null);
      for (let i = 0; i < N; i++) if (known[i]) { e[i] = med[i]!; measured++; }
      let i = 0;
      while (i < N) {
        if (known[i]) { i++; continue; }
        let j = i;
        while (j < N && !known[j]) j++;
        const a = i - 1, b = j; // known neighbours (may be out of range)
        const gap = j - i;
        for (let k = i; k < j; k++) {
          if (a >= 0 && b < N && gap <= 12) e[k] = med[a]! + ((med[b]! - med[a]!) * (k - a)) / (b - a);
          else {
            const da = a >= 0 ? k - a : Infinity, db = b < N ? b - k : Infinity;
            const near = da < db ? med[a]! : db < Infinity ? med[b]! : hw0;
            const t = Math.min(1, Math.min(da, db) / 5);
            e[k] = near + (hw0 - near) * t;
          }
        }
        i = j;
      }
      // smooth (9-sample box) and cap
      for (let k = 0; k < N; k++) {
        let sum = 0, n = 0;
        for (let j = Math.max(0, k - 4); j <= Math.min(N - 1, k + 4); j++) { sum += e[j]; n++; }
        let v = sum / n;
        v = Math.max(hw0 - MAX_IN, Math.min(hw0 + MAX_OUT, v));
        if (v > hw0 && v > cap[s][k]) {
          v = Math.max(hw0, cap[s][k]);
          stats.capped++;
        }
        edge[s].push(Math.max(1.4, v));
      }
    }
    // the kerb caps of a building cap a run, not just a sample: re-smooth the capped values downwards
    for (let s = 0; s < 2; s++) {
      const e = edge[s];
      const m = e.slice();
      for (let k = 0; k < N; k++) for (let j = Math.max(0, k - 2); j <= Math.min(N - 1, k + 2); j++) m[k] = Math.min(m[k], e[j] + 0.25 * Math.abs(j - k));
      edge[s] = m;
    }
    // centre shift (along the left normal) and half width. No taper at the ends: OSM splits a street
    // at every junction, the ways either side see the same kerbs and shift alike, and their round
    // ends overlap by far more than any difference.
    const cen: [number, number][] = [];
    const hw: number[] = [];
    for (let i = 0; i < N; i++) {
      const L = edge[0][i], Rr = edge[1][i];
      const sh = (L - Rr) / 2;
      const [tx, tz] = tan[i];
      cen.push([pts[i][0] - tz * sh, pts[i][1] + tx * sh]);
      hw.push((L + Rr) / 2);
    }
    // two more gentle passes: the kerb follows hw, and a kerb line is smooth
    for (let pass = 0; pass < 2; pass++) {
      const h0 = hw.slice();
      for (let i = 1; i < N - 1; i++) hw[i] = (h0[i - 1] + 2 * h0[i] + h0[i + 1]) / 4;
    }
    // per-name stats
    const nm = r.n || '(unnamed ' + r.k + ')';
    const st = (stats.byName[nm] ??= { dw: 0, shift: 0, cover: 0, n: 0, w0: 0, w1: 0 });
    for (let i = 0; i < N; i++) {
      st.dw += hw[i] * 2 - r.w;
      st.shift += Math.hypot(cen[i][0] - pts[i][0], cen[i][1] - pts[i][1]);
      st.w0 += r.w;
      st.w1 += hw[i] * 2;
      st.n++;
    }
    st.cover += measured / 2;
    // Split into pieces of about constant width (every consumer treats a road as one width): a new
    // piece where the fitted width strays 1 m from the piece's mean, at least 16 m apart. Each piece
    // also carries the smooth fitted width per vertex (`wv`): the kerbs and the carriageway mask in
    // streetscape.ts follow that, so there are no jogs where one piece hands over to the next.
    let a = 0;
    let sum = hw[0] * 2, n = 1;
    const flush = (b: number) => {
      const keep = simplifyIdx(cen.slice(a, b + 1), 0.05);
      if (keep.length >= 2) {
        out.push({ ...r, p: keep.map((k) => cen[a + k]), w: Math.round((sum / n) * 20) / 20, wv: keep.map((k) => Math.round(hw[a + k] * 2 * 100) / 100) });
        stats.pieces++;
      }
    };
    for (let i = 1; i < N; i++) {
      const w = hw[i] * 2;
      if (i > a + 8 && i < N - 4 && Math.abs(w - sum / n) > 1.0) {
        flush(i);
        a = i;
        sum = 0;
        n = 0;
      }
      sum += w;
      n++;
    }
    flush(N - 1);
  }
  for (const k of Object.keys(stats.byName)) {
    const s = stats.byName[k];
    s.cover = s.cover / s.n;
    s.dw /= s.n;
    s.shift /= s.n;
    s.w0 /= s.n;
    s.w1 /= s.n;
  }
  return { roads: out, stats };
}

let fitted: FitRoad[] | null = null;
/** The city keeps its kerb-fitted roads here for layers built later (street walkers). */
export function setFittedRoads(r: FitRoad[]) {
  fitted = r;
}
export function getFittedRoads(): FitRoad[] | null {
  return fitted;
}

let rawRoads: FitRoad[] | null = null;
/** The OSM roads before the fit (each fitted piece keeps its road's index in `src`), for the lane graph. */
export function setRawRoads(r: FitRoad[]) {
  rawRoads = r;
}
export function getRawRoads(): FitRoad[] | null {
  return rawRoads;
}
