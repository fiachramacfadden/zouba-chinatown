// Lane graph for district traffic (hero traffic, opt-in ?heroTraffic=1).
//
// Topology comes from the OSM ways (chinatown_real.json: ways share exact end points at junctions);
// geometry from the same ways after they were re-centred and re-widened on the LTA kerb lines
// (kerbFit.ts: every fitted piece keeps its way's `src` index). Lane count and lane positions come
// from the LTA lane markings across each way (lane lines B / C, centre lines E / F / H), the kerbside
// parking lots narrow the running width, and the LTA arrow markings near each stop line say which
// turns each lane may make. Junctions get Bezier connectors, lane to lane, with the turn each makes
// and the connectors it crosses. Pure geometry: no three.js, so it runs in node for the lane sheet
// and the graph gate (tools/traffic/).
//
// Frame: x = metres west, z = metres north. Lateral offsets are + to the drivers' left (Singapore
// drives on the left), as in trafficSignals.projectOnLane.

export type P2 = [number, number];

export interface RawRoad {
  p: P2[];
  w: number;
  k: string;
  n?: string;
  ow?: number;
  /** fitted pieces: per-vertex carriageway width */
  wv?: number[];
  /** index of the OSM way a fitted piece came from */
  src?: number;
}

export interface MarkingData {
  /** LTA lane markings {t: code, p: polyline} */
  lanes: { t: string; p: P2[] }[];
  /** LTA arrows [x, z, type, compass bearing] */
  arrows: [number, number, string, number][];
  /** LTA parking lots (rings) */
  lots: { p: P2[][]; type: string }[];
}

/** Road class: 0 primary, 1 secondary, 2 residential / tertiary, 3 service. */
export type RoadClass = 0 | 1 | 2 | 3;
export type Turn = 'L' | 'S' | 'R' | 'U';

export interface Track {
  id: number;
  kind: 'lane' | 'conn';
  pts: P2[];
  cum: number[];
  len: number;
  /** free speed (m/s) */
  vmax: number;
  cls: RoadClass;
  // lanes
  road: number;
  name: string;
  dir: 1 | -1;
  /** 0 = kerb (left) lane */
  idx: number;
  /** lanes this way in this direction; the sibling lanes in order 0..n-1 */
  sib: number[];
  /** lane width (m) */
  w: number;
  from: number;
  to: number;
  /** connectors out of the lane end (lanes) / the lane it leads to (connectors: [to]) */
  out: number[];
  /** turns the paint allows from this lane (lanes; empty = no arrows found) */
  arrows: Turn[];
  /** a boundary lane: vehicles enter here (source) or leave the window at its end (sink) */
  source: boolean;
  sink: boolean;
  /** the kerb on the left has parked cars (a vehicle stopping here stands beside them) */
  parkLeft: boolean;
  /** room (m) between the lane's left edge and the kerb (or the parked cars) */
  kerbRoom: number;
  // connectors
  turn: Turn;
  node: number;
  /** lane the connector starts from */
  src: number;
  /** connectors it crosses or merges with */
  conflicts: number[];
  /** priority: lower goes first (major road straight 0 ... minor road right turn) */
  rank: number;
}

export interface GraphNode {
  x: number;
  z: number;
  deg: number;
  boundary: boolean;
  /** near the edge of the map extract */
  edge?: boolean;
  /** lanes in, lanes out */
  ins: number[];
  outs: number[];
}

export interface LaneGraph {
  tracks: Track[];
  nodes: GraphNode[];
  sources: number[];
  stats: {
    roads: number;
    lanes: number;
    conns: number;
    laneKm: number;
    markedRoads: number;
    arrowLanes: number;
    deadEnds: number;
    /** short links folded into junction clusters */
    clustered: number;
    /** connectors dropped so that no lane crosses a sibling lane inside a junction */
    pruned: number;
    /** one-way ways of a dual carriageway moved apart (fitted on top of each other) */
    separated: number;
    problems: string[];
  };
}

const CLASS: Record<string, RoadClass> = { primary: 0, secondary: 1, tertiary: 2, residential: 2, unclassified: 2, service: 3 };
/** Free speeds (m/s) by class: 50 km/h roads run ~40-45 km/h between lights; conservation streets ~25 km/h. */
/** Desired speed by road class (m/s): the 50 km/h urban limit on the arterials (drivers spread 0.85-1.15 x), ~32 km/h on the conservation streets. */
export const VMAX: Record<RoadClass, number> = { 0: 14, 1: 13.2, 2: 8.8, 3: 5 };

const WINDOW = { x0: -560, z0: -540, x1: 420, z1: 670 };

function cumOf(p: P2[]) {
  const c = [0];
  for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return c;
}

export function pointAt(p: P2[], cum: number[], s: number): { x: number; z: number; tx: number; tz: number } {
  const n = p.length;
  if (s <= 0 || n < 2) {
    const l = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) || 1;
    const tx = (p[1][0] - p[0][0]) / l, tz = (p[1][1] - p[0][1]) / l;
    return { x: p[0][0] + tx * s, z: p[0][1] + tz * s, tx, tz };
  }
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (cum[m] <= s) lo = m;
    else hi = m;
  }
  const a = p[lo], b = p[hi];
  const L = cum[hi] - cum[lo] || 1;
  const t = (s - cum[lo]) / L;
  const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, tx, tz };
}

/** Polyline cut to [s0, s1], resampled every `step` m. */
function cut(p: P2[], cum: number[], s0: number, s1: number, step = 4): P2[] {
  const out: P2[] = [];
  const L = s1 - s0;
  const n = Math.max(1, Math.ceil(L / step));
  for (let i = 0; i <= n; i++) {
    const q = pointAt(p, cum, s0 + (L * i) / n);
    out.push([q.x, q.z]);
  }
  return out;
}

/** Offset a polyline sideways by lat(i) (+ = left of its direction), using averaged vertex normals. */
function offset(p: P2[], lat: (i: number) => number): P2[] {
  return p.map(([x, z], i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
    // left normal of (tx, tz) is (tz, -tx)
    const o = lat(i);
    return [x + tz * o, z - tx * o] as P2;
  });
}

/** Compass bearing (deg) of a direction in this frame (x west, z north). */
const bearingOf = (tx: number, tz: number) => ((Math.atan2(-tx, tz) * 180) / Math.PI + 360) % 360;

class SegIndex {
  cell = 10;
  map = new Map<number, number[]>();
  segs: { ax: number; az: number; bx: number; bz: number; t: string; ref: number }[] = [];
  key(cx: number, cz: number) {
    return (cx + 2000) * 4096 + (cz + 2000);
  }
  add(ax: number, az: number, bx: number, bz: number, t: string, ref: number) {
    const i = this.segs.length;
    this.segs.push({ ax, az, bx, bz, t, ref });
    const x0 = Math.floor(Math.min(ax, bx) / this.cell), x1 = Math.floor(Math.max(ax, bx) / this.cell);
    const z0 = Math.floor(Math.min(az, bz) / this.cell), z1 = Math.floor(Math.max(az, bz) / this.cell);
    for (let cx = x0; cx <= x1; cx++)
      for (let cz = z0; cz <= z1; cz++) {
        const k = this.key(cx, cz);
        let l = this.map.get(k);
        if (!l) this.map.set(k, (l = []));
        l.push(i);
      }
  }
  query(x0: number, z0: number, x1: number, z1: number, out: Set<number>) {
    out.clear();
    for (let cx = Math.floor(Math.min(x0, x1) / this.cell); cx <= Math.floor(Math.max(x0, x1) / this.cell); cx++)
      for (let cz = Math.floor(Math.min(z0, z1) / this.cell); cz <= Math.floor(Math.max(z0, z1) / this.cell); cz++) for (const i of this.map.get(this.key(cx, cz)) ?? []) out.add(i);
    return out;
  }
}

/** Intersection parameter (t along a-b) of segments a-b and c-d, or null. */
function segX(ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number) {
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz;
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * sz - (cz - az) * sx) / den;
  const u = ((cx - ax) * rz - (cz - az) * rx) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return t;
}

const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[s.length >> 1] : 0;
};

interface Way {
  i: number;
  name: string;
  cls: RoadClass;
  ow: boolean;
  /** fitted centre line and half width per vertex */
  c: P2[];
  hw: number[];
  cum: number[];
  len: number;
  a: number; // node at c[0]
  b: number; // node at c[end]
  /** lane centre fractions of the half width (+ left of the way's direction), per direction */
  fwd: number[];
  bwd: number[];
  parkL: boolean; // parking on the way's left side (forward kerb)
  parkR: boolean;
  marked: boolean;
}

/**
 * Build the lane graph. `raw` are the OSM ways (topology: exact shared end points); `fitted` the
 * kerb-fitted pieces of the same ways (each with `src`, in order along the way). Ways missing from
 * `fitted` keep their OSM line.
 */
export function buildLaneGraph(raw: RawRoad[], fitted: RawRoad[] | null, marks: MarkingData | null): LaneGraph {
  const problems: string[] = [];
  // ------------------------------------------------------------------ nodes from shared end points
  const nodeKey = (p: P2) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
  const nodeIdx = new Map<string, number>();
  const nodes: GraphNode[] = [];
  const nodeOf = (p: P2) => {
    const k = nodeKey(p);
    let i = nodeIdx.get(k);
    if (i === undefined) {
      i = nodes.length;
      nodeIdx.set(k, i);
      nodes.push({ x: p[0], z: p[1], deg: 0, boundary: false, ins: [], outs: [] });
    }
    return i;
  };
  // junctions on a way's interior vertex (a T on a through way, or two through ways crossing at a
  // shared vertex): split the way there
  const useCount = new Map<string, number>();
  raw.forEach((r) => {
    if (!CLASS.hasOwnProperty(r.k) || r.p.length < 2) return;
    for (const k of new Set(r.p.map(nodeKey))) useCount.set(k, (useCount.get(k) ?? 0) + 1);
  });
  const endKeys = { has: (k: string) => (useCount.get(k) ?? 0) > 1 };

  const piecesOf = new Map<number, RawRoad[]>();
  for (const f of fitted ?? []) {
    if (f.src === undefined) continue;
    const l = piecesOf.get(f.src) ?? [];
    l.push(f);
    piecesOf.set(f.src, l);
  }

  // fitted centre line and widths of a raw way: its pieces joined in order
  const fittedOf = (i: number, r: RawRoad): { c: P2[]; hw: number[] } => {
    const ps = piecesOf.get(i);
    if (!ps?.length) return { c: r.p.map((q) => [q[0], q[1]] as P2), hw: r.p.map(() => r.w / 2) };
    const c: P2[] = [], hw: number[] = [];
    for (const p of ps)
      p.p.forEach((q, j) => {
        const last = c[c.length - 1];
        if (last && Math.hypot(last[0] - q[0], last[1] - q[1]) < 0.5) return;
        c.push([q[0], q[1]]);
        hw.push((p.wv?.[j] ?? p.w) / 2);
      });
    // the fitted ends stand off the OSM node by up to a few metres: pin them to the node so the
    // junction geometry meets (a short blend over the first / last 8 m)
    const pin = (end: 0 | 1) => {
      const node = end ? r.p[r.p.length - 1] : r.p[0];
      const k = end ? c.length - 1 : 0;
      const dx = node[0] - c[k][0], dz = node[1] - c[k][1];
      if (Math.hypot(dx, dz) > 6) return;
      const cm = cumOf(c);
      const L = cm[cm.length - 1];
      for (let j = 0; j < c.length; j++) {
        const d = end ? L - cm[j] : cm[j];
        const w = Math.max(0, 1 - d / 8);
        c[j][0] += dx * w;
        c[j][1] += dz * w;
      }
    };
    pin(0);
    pin(1);
    return { c, hw };
  };

  const ways: Way[] = [];
  let clustered = 0;
  raw.forEach((r, i) => {
    const cls = CLASS[r.k];
    if (cls === undefined || r.p.length < 2) return;
    const { c, hw } = fittedOf(i, r);
    // split at interior vertices that are another way's end (a T-junction on a through way)
    const raws = r.p;
    const cuts: number[] = [];
    for (let j = 1; j < raws.length - 1; j++) if (endKeys.has(nodeKey(raws[j]))) cuts.push(j);
    const cumC = cumOf(c);
    // map each raw cut vertex to the nearest fitted vertex
    const cutAt = cuts.map((j) => {
      let best = 0, bd = Infinity;
      for (let q = 1; q < c.length - 1; q++) {
        const d = Math.hypot(c[q][0] - raws[j][0], c[q][1] - raws[j][1]);
        if (d < bd) [bd, best] = [d, q];
      }
      return { j, q: best, d: bd };
    }).filter((x) => x.d < 8 && x.q > 0);
    const bounds = [0, ...cutAt.map((x) => x.q), c.length - 1];
    const nodesAt = [raws[0], ...cutAt.map((x) => raws[x.j]), raws[raws.length - 1]];
    for (let k = 0; k < bounds.length - 1; k++) {
      const q0 = bounds[k], q1 = bounds[k + 1];
      if (q1 <= q0) continue;
      const cc = c.slice(q0, q1 + 1).map((q) => [q[0], q[1]] as P2);
      // pin interior cut ends exactly onto the node point
      if (k > 0) cc[0] = [nodesAt[k][0], nodesAt[k][1]];
      if (k < bounds.length - 2) cc[cc.length - 1] = [nodesAt[k + 1][0], nodesAt[k + 1][1]];
      const hh = hw.slice(q0, q1 + 1);
      const cm = cumOf(cc);
      if (cm[cm.length - 1] < 1) continue;
      void cumC;
      ways.push({
        i,
        name: r.n ?? '',
        cls,
        ow: r.ow === 1,
        c: cc,
        hw: hh,
        cum: cm,
        len: cm[cm.length - 1],
        a: nodeOf(nodesAt[k]),
        b: nodeOf(nodesAt[k + 1]),
        fwd: [],
        bwd: [],
        parkL: false,
        parkR: false,
        marked: false,
      });
    }
  });
  for (const w of ways) {
    nodes[w.a].deg++;
    nodes[w.b].deg++;
  }
  // OSM draws a big junction as several nodes a few metres apart (one per carriageway and side road),
  // joined by links too short to hold a car. Each such cluster becomes one junction: the short links
  // are dropped and the lanes in are joined straight to the lanes out across it.
  {
    const parent = nodes.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const SHORT = 16;
    const dropped = new Set<Way>();
    for (const w of ways) {
      if (w.len >= SHORT || w.a === w.b) continue;
      if (nodes[w.a].deg < 3 || nodes[w.b].deg < 3) continue;
      parent[find(w.a)] = find(w.b);
      dropped.add(w);
    }
    // a link both of whose ends fell into the same cluster is inside it
    for (const w of ways) if (w.len < SHORT * 1.6 && find(w.a) === find(w.b) && w.a !== w.b) dropped.add(w);
    if (dropped.size) {
      const kept = ways.filter((w) => !dropped.has(w));
      ways.length = 0;
      ways.push(...kept);
      const sum = new Map<number, { x: number; z: number; n: number }>();
      nodes.forEach((n, i) => {
        const r = find(i);
        const a = sum.get(r) ?? { x: 0, z: 0, n: 0 };
        a.x += n.x;
        a.z += n.z;
        a.n++;
        sum.set(r, a);
      });
      for (const [r, a] of sum) {
        nodes[r].x = a.x / a.n;
        nodes[r].z = a.z / a.n;
      }
      for (const n of nodes) n.deg = 0;
      for (const w of ways) {
        w.a = find(w.a);
        w.b = find(w.b);
        nodes[w.a].deg++;
        nodes[w.b].deg++;
      }
      clustered = dropped.size;
    }
  }
  // the OSM extract is clipped short of the data window: a dead end is the edge of the extract (vehicles
  // come and go there) when it lies near the outermost road point in its direction, else a cul-de-sac
  {
    const all: P2[] = ways.flatMap((w) => w.c);
    const SECT = 36;
    const rMax = new Array(SECT).fill(0);
    const sect = (x: number, z: number) => ((Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * SECT) % SECT) + SECT) % SECT;
    for (const [x, z] of all) rMax[sect(x, z)] = Math.max(rMax[sect(x, z)], Math.hypot(x, z));
    for (const n of nodes) {
      const k = sect(n.x, n.z);
      const r = Math.max(rMax[k], rMax[(k + 1) % SECT], rMax[(k + SECT - 1) % SECT]);
      const m = Math.min(n.x - WINDOW.x0, WINDOW.x1 - n.x, n.z - WINDOW.z0, WINDOW.z1 - n.z);
      n.edge = Math.hypot(n.x, n.z) > r - 70 || m < 45;
      n.boundary = n.deg === 1 && n.edge;
    }
  }

  // ---------------------------------------------------- lane positions from the LTA lane markings
  const idx = new SegIndex();
  const DIVIDER = new Set(['B', 'C', 'E', 'F', 'H', 'M', 'L', 'A1', 'A3', 'A6', 'Q', 'Q1', 'Q2']);
  const CENTRE = new Set(['E', 'F', 'H']);
  marks?.lanes.forEach((l, li) => {
    if (!DIVIDER.has(l.t) || l.p.length < 2) return;
    for (let j = 0; j < l.p.length - 1; j++) idx.add(l.p[j][0], l.p[j][1], l.p[j + 1][0], l.p[j + 1][1], l.t, li);
  });
  const lotIdx = new SegIndex();
  marks?.lots.forEach((lot, li) => {
    if (lot.type !== 'Car Lots' && lot.type !== 'Lorry Lots') return;
    const ring = lot.p[0];
    if (!ring || ring.length < 3) return;
    let cx = 0, cz = 0;
    for (const q of ring) {
      cx += q[0];
      cz += q[1];
    }
    cx /= ring.length;
    cz /= ring.length;
    lotIdx.add(cx, cz, cx, cz, 'lot', li);
  });
  const near = new Set<number>();
  for (const w of ways) {
    // cross sections every 6 m, away from the junction mouths
    const lists: { f: number; centre: boolean }[][] = [];
    let lotL = 0, lotR = 0, sections = 0;
    for (let s = Math.min(14, w.len / 3); s < w.len - Math.min(14, w.len / 3); s += 6) {
      const q = pointAt(w.c, w.cum, s);
      const j = Math.min(w.hw.length - 1, w.cum.findIndex((v) => v >= s));
      const hw = w.hw[Math.max(0, j)];
      const nx = q.tz, nz = -q.tx; // left normal
      const R = hw + 0.3;
      const ax = q.x - nx * R, az = q.z - nz * R, bx = q.x + nx * R, bz = q.z + nz * R;
      sections++;
      const found: { f: number; centre: boolean }[] = [];
      for (const si of idx.query(ax, az, bx, bz, near)) {
        const sg = idx.segs[si];
        const L = Math.hypot(sg.bx - sg.ax, sg.bz - sg.az) || 1;
        const par = Math.abs(((sg.bx - sg.ax) * q.tx + (sg.bz - sg.az) * q.tz) / L);
        if (par < 0.9) continue;
        const t = segX(ax, az, bx, bz, sg.ax, sg.az, sg.bx, sg.bz);
        if (t === null) continue;
        const lat = -R + 2 * R * t;
        const f = lat / hw;
        if (Math.abs(f) > 0.93) continue; // edge lines and kerb-side markings
        if (found.some((o) => Math.abs(o.f - f) * hw < 1.2)) continue;
        found.push({ f, centre: CENTRE.has(sg.t) });
      }
      found.sort((a, b) => a.f - b.f);
      lists.push(found);
      // parked-car lots along either kerb
      for (const li of lotIdx.query(q.x - R - 3, q.z - R - 3, q.x + R + 3, q.z + R + 3, near)) {
        const lp = lotIdx.segs[li];
        const dx = lp.ax - q.x, dz = lp.az - q.z;
        const along = dx * q.tx + dz * q.tz;
        if (Math.abs(along) > 3.5) continue;
        const lat = dx * nx + dz * nz;
        if (Math.abs(lat) > hw + 1.5 || Math.abs(lat) < hw - 3.5) continue;
        if (lat > 0) lotL++;
        else lotR++;
      }
    }
    // lots on at least a third of the sections: that kerb is a parking strip
    w.parkL = sections > 0 && lotL >= sections / 3 && lotL >= 2;
    w.parkR = sections > 0 && lotR >= sections / 3 && lotR >= 2;
    const hwM = median(w.hw);
    // usable edges (fraction of half width), the parking strip (2.3 m) taken off
    const eL = 1 - (w.parkL ? 2.3 / hwM : 0.15 / hwM);
    const eR = -1 + (w.parkR ? 2.3 / hwM : 0.15 / hwM);
    // the commonest divider count, then each divider's median position across those sections
    const counts = new Map<number, number>();
    for (const l of lists) counts.set(l.length, (counts.get(l.length) ?? 0) + 1);
    let nDiv = 0, best = 0;
    for (const [k, v] of counts) if (v > best || (v === best && k < nDiv)) [nDiv, best] = [k, v];
    let divs: { f: number; centre: boolean }[] = [];
    if (nDiv > 0 && best >= Math.max(2, lists.length * 0.34)) {
      const sel = lists.filter((l) => l.length === nDiv);
      divs = Array.from({ length: nDiv }, (_, k) => ({ f: median(sel.map((l) => l[k].f)), centre: sel.filter((l) => l[k].centre).length > sel.length / 2 }));
      w.marked = true;
    }
    const between = (lo: number, hi: number, cuts: number[]) => {
      const b = [lo, ...cuts.filter((f) => f > lo + 0.05 && f < hi - 0.05), hi];
      const c: number[] = [];
      for (let k = 0; k < b.length - 1; k++) c.push((b[k] + b[k + 1]) / 2);
      return c;
    };
    // without paint: lanes from the running width (3.3 m lanes; 1 lane under 8.5 m one-way)
    const byWidth = (span: number) => Math.max(1, span * hwM < 8.4 ? 1 : Math.round((span * hwM) / 3.3));
    const split = (lo: number, hi: number, n: number) => Array.from({ length: n }, (_, k) => lo + ((hi - lo) * (k + 0.5)) / n);
    if (w.ow) {
      // lanes left to right (lane 0 is the kerb lane on the left)
      const c = w.marked ? between(eR, eL, divs.map((d) => d.f)) : split(eR, eL, byWidth(eL - eR));
      w.fwd = c.sort((a, b) => b - a);
      w.bwd = [];
    } else {
      const ctr = divs.find((d) => d.centre)?.f ?? (w.marked && divs.length % 2 === 1 ? divs[divs.length >> 1].f : 0);
      const cuts = divs.map((d) => d.f);
      const fw = w.marked ? between(ctr, eL, cuts) : split(ctr, eL, byWidth((eL - ctr) / 2));
      const bw = w.marked ? between(eR, ctr, cuts) : split(eR, ctr, byWidth((ctr - eR) / 2));
      // narrow two-way lanes (under 5.4 m) carry one lane each way
      w.fwd = fw.sort((a, b) => b - a);
      w.bwd = bw.sort((a, b) => a - b); // backward lanes: kerb lane first (most negative)
    }
    if (w.fwd.length > 5 || w.bwd.length > 5) problems.push(`${w.name}: ${w.fwd.length}/${w.bwd.length} lanes from paint`);
    w.fwd = w.fwd.slice(0, 5);
    w.bwd = w.bwd.slice(0, 5);
  }

  // ------------------------------------------------------------------ lanes, trimmed at junctions
  const tracks: Track[] = [];
  const blank = (kind: Track['kind'], pts: P2[]): Track => {
    const cum = cumOf(pts);
    return {
      id: tracks.length,
      kind,
      pts,
      cum,
      len: cum[cum.length - 1],
      vmax: 10,
      cls: 2,
      road: -1,
      name: '',
      dir: 1,
      idx: 0,
      sib: [],
      w: 3.3,
      from: -1,
      to: -1,
      out: [],
      arrows: [],
      source: false,
      sink: false,
      parkLeft: false,
      kerbRoom: 0,
      turn: 'S',
      node: -1,
      src: -1,
      conflicts: [],
      rank: 0,
    };
  };
  // junction radius at each node: half the widest other carriageway there, plus a metre
  const waysAt = new Map<number, Way[]>();
  for (const w of ways) {
    for (const n of [w.a, w.b]) {
      const l = waysAt.get(n) ?? [];
      l.push(w);
      waysAt.set(n, l);
    }
  }
  const trimAt = (w: Way, n: number) => {
    const at = waysAt.get(n) ?? [];
    if (at.length <= 1) return 0;
    if (at.length === 2) {
      // a bend or a change of way: a short gap for a smooth connector
      return 1.5;
    }
    let r = 0;
    for (const o of at) if (o !== w) r = Math.max(r, median(o.hw) + 1.2);
    return Math.min(16, r);
  };
  for (const w of ways) {
    // a short link between two junctions keeps at least a third of its length as lane
    const t0 = Math.min(trimAt(w, w.a), w.len / 3);
    const t1 = Math.min(trimAt(w, w.b), w.len / 3);
    if (w.len - t0 - t1 < 0.6) {
      problems.push(`${w.name || 'way ' + w.i}: ${w.len.toFixed(1)} m, too short for a lane`);
      continue;
    }
    const cc = cut(w.c, w.cum, t0, w.len - t1, Math.min(4, (w.len - t0 - t1) / 2));
    // half width along the cut line (nearest original vertex)
    const hwAt = (q: P2) => {
      let bi = 0, bd = Infinity;
      w.c.forEach((p, k) => {
        const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (d < bd) [bd, bi] = [d, k];
      });
      return w.hw[bi];
    };
    const hws = cc.map(hwAt);
    const hwM = median(w.hw);
    const mk = (fr: number[], dir: 1 | -1) => {
      const ids: number[] = [];
      fr.forEach((f, k) => {
        let pts = offset(cc, (i) => f * hws[i]);
        if (dir < 0) pts = pts.reverse();
        const t = blank('lane', pts);
        t.cls = w.cls;
        t.vmax = VMAX[w.cls];
        t.road = w.i;
        t.name = w.name;
        t.dir = dir;
        t.idx = k;
        const nb = fr[k + 1] ?? (dir > 0 ? -1 : 1);
        const pb = fr[k - 1] ?? (dir > 0 ? 1 : -1);
        t.w = Math.max(2.6, Math.min(4.2, (Math.abs(nb - pb) / 2) * hwM));
        t.from = dir > 0 ? w.a : w.b;
        t.to = dir > 0 ? w.b : w.a;
        if (k === 0) {
          t.parkLeft = dir > 0 ? w.parkL : w.parkR;
          // room from the lane's left edge to the kerb
          t.kerbRoom = Math.max(0, (1 - Math.abs(f)) * hwM - t.w / 2);
        }
        tracks.push(t);
        ids.push(t.id);
      });
      for (const id of ids) tracks[id].sib = ids;
      return ids;
    };
    const f = mk(w.fwd, 1);
    const b = w.ow ? [] : mk(w.bwd, -1);
    for (const id of [...f, ...b]) {
      const t = tracks[id];
      nodes[t.to].ins.push(id);
      nodes[t.from].outs.push(id);
    }
  }

  // ------------------------------------------- ways fitted on top of each other (carriageways, forks)
  // A dual carriageway is two one-way OSM ways, and a fork is two ways leaving one node; where the kerb
  // fit put both on the same kerbs their lanes lie on top of each other and vehicles would pass
  // through each other. Where two lane sets truly overlap (centre lines under 1.6 m apart), each is
  // moved away from the other, point by point, until they just touch: a dual carriageway apart along
  // its length, a fork's branches apart from the split onwards (tapering where they diverge anyway).
  let separated = 0;
  {
    const groupsAll = new Map<string, Track[]>();
    for (const t of tracks) if (t.kind === 'lane') (groupsAll.get(t.sib.join(',')) ?? groupsAll.set(t.sib.join(','), []).get(t.sib.join(','))!).push(t);
    const gl = [...groupsAll.values()].map((ls) => ls.sort((a, b) => a.idx - b.idx));
    // the way's centre line (middle of its outer lanes), every 2 m along the kerb lane
    const mid = (ls: Track[]) => {
      const a = ls[0], b = ls[ls.length - 1];
      const out: P2[] = [];
      for (let s0 = 0; s0 <= a.len; s0 += 2) {
        const pa = pointAt(a.pts, a.cum, s0), pb = pointAt(b.pts, b.cum, s0 * (b.len / a.len));
        out.push([(pa.x + pb.x) / 2, (pa.z + pb.z) / 2]);
      }
      return out;
    };
    const span = (ls: Track[]) => ls.reduce((x, t) => x + Math.max(3.0, Math.min(3.4, t.w)), 0);
    const mids = gl.map(mid);
    // per lane set: wanted shift (m, + = away along the computed direction) at each of its own points
    const moves = new Map<Track[], { dx: number; dz: number }[]>();
    const bb = mids.map((m) => {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const [x, z] of m) {
        x0 = Math.min(x0, x);
        z0 = Math.min(z0, z);
        x1 = Math.max(x1, x);
        z1 = Math.max(z1, z);
      }
      return [x0 - 8, z0 - 8, x1 + 8, z1 + 8];
    });
    for (let i = 0; i < gl.length; i++)
      for (let j = 0; j < gl.length; j++) {
        if (i === j) continue;
        const A = gl[i], B = gl[j];
        if (A[0].road === B[0].road && A[0].dir === -B[0].dir) continue; // the two directions of one way are laid out together
        const ba = bb[i], bbj = bb[j];
        if (ba[2] < bbj[0] || bbj[2] < ba[0] || ba[3] < bbj[1] || bbj[3] < ba[1]) continue;
        // opposing carriageways lie side by side in full; a fork's branches share the road where they
        // split, so they are only kept a car's width plus a margin apart (pushing them a full lane set
        // apart would put the outer lanes over the painted edge)
        const opposing = (() => {
          const a0 = mids[i][0], a1 = mids[i][mids[i].length - 1], b0 = mids[j][0], b1 = mids[j][mids[j].length - 1];
          return (a1[0] - a0[0]) * (b1[0] - b0[0]) + (a1[1] - a0[1]) * (b1[1] - b0[1]) < 0;
        })();
        const need = opposing ? (span(A) + span(B)) / 2 : 2.5;
        // nearest B centre point to each A centre point
        const near = mids[i].map((p) => {
          let bd = Infinity, bq: P2 = p;
          for (const q of mids[j]) {
            const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
            if (d < bd) [bd, bq] = [d, q];
          }
          return { d: bd, q: bq };
        });
        const dmin = Math.min(...near.map((n) => n.d));
        if (dmin > 1.6) continue;
        // which side of A the other set lies (where they are apart enough to tell)
        let side = 0;
        const pts = mids[i];
        near.forEach((n, k) => {
          if (n.d < 0.3) return;
          const a0 = pts[Math.max(0, k - 1)], a1 = pts[Math.min(pts.length - 1, k + 1)];
          const tx = a1[0] - a0[0], tz = a1[1] - a0[1];
          side += Math.sign((n.q[0] - pts[k][0]) * tz - (n.q[1] - pts[k][1]) * tx) * (1 / (0.5 + n.d));
        });
        // + side: B lies on A's left (left normal (tz, -tx)); move A to its right, and vice versa
        const sgn = side > 0 ? -1 : 1;
        const mv = moves.get(A) ?? pts.map(() => ({ dx: 0, dz: 0 }));
        near.forEach((n, k) => {
          const short = need - n.d;
          if (short <= 0.3 || n.d > need) return;
          const a0 = pts[Math.max(0, k - 1)], a1 = pts[Math.min(pts.length - 1, k + 1)];
          const l = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) || 1;
          const nx = (a1[1] - a0[1]) / l, nz = -(a1[0] - a0[0]) / l;
          const d = (sgn * short) / 2;
          // keep the larger move where several sets push
          if (Math.abs(d) > Math.hypot(mv[k].dx, mv[k].dz)) mv[k] = { dx: nx * d, dz: nz * d };
        });
        moves.set(A, mv);
      }
    for (const [ls, mv] of moves) {
      if (!mv.some((m) => m.dx || m.dz)) continue;
      // smooth the move along the way (no kinks)
      const sm = mv.map((_, k) => {
        let dx = 0, dz = 0, w = 0;
        for (let q = Math.max(0, k - 4); q <= Math.min(mv.length - 1, k + 4); q++) {
          const ww = 5 - Math.abs(q - k);
          dx += mv[q].dx * ww;
          dz += mv[q].dz * ww;
          w += ww;
        }
        return { dx: dx / w, dz: dz / w };
      });
      for (const t of ls) {
        const kerb = ls[0];
        const moved = t.pts.map((q) => {
          // the move at the nearest centre sample (by distance along the kerb lane)
          let bi = 0, bd = Infinity;
          for (let k = 0; k < kerb.pts.length; k++) {
            const d = Math.hypot(kerb.pts[k][0] - q[0], kerb.pts[k][1] - q[1]);
            if (d < bd) [bd, bi] = [d, k];
          }
          const sk = Math.min(sm.length - 1, Math.round(kerb.cum[bi] / 2));
          return [q[0] + sm[sk].dx, q[1] + sm[sk].dz] as P2;
        });
        t.pts = moved;
        t.cum = [0];
        for (let k = 1; k < moved.length; k++) t.cum.push(t.cum[k - 1] + Math.hypot(moved[k][0] - moved[k - 1][0], moved[k][1] - moved[k - 1][1]));
        t.len = t.cum[t.cum.length - 1];
      }
      separated++;
    }
  }

  // ------------------------------------------------------------------------- arrows per lane end
  let arrowLanes = 0;
  if (marks)
    for (const t of tracks) {
      if (t.kind !== 'lane') continue;
      const got = new Set<Turn>();
      for (const [ax, az, type, brg] of marks.arrows) {
        // within the last 40 m of the lane, on it, pointing its way
        const e = t.pts[t.pts.length - 1];
        if (Math.hypot(ax - e[0], az - e[1]) > 45) continue;
        let bd = Infinity, bs = 0, btx = 0, btz = 1;
        for (let i = 0; i < t.pts.length - 1; i++) {
          const [px, pz] = t.pts[i], dx = t.pts[i + 1][0] - px, dz = t.pts[i + 1][1] - pz;
          const l2 = dx * dx + dz * dz || 1;
          const u = Math.max(0, Math.min(1, ((ax - px) * dx + (az - pz) * dz) / l2));
          const d = Math.hypot(px + dx * u - ax, pz + dz * u - az);
          if (d < bd) [bd, bs, btx, btz] = [d, t.cum[i] + Math.sqrt(l2) * u, dx / Math.sqrt(l2), dz / Math.sqrt(l2)];
        }
        if (bd > Math.min(1.5, t.w / 2) || t.len - bs > 40) continue;
        const db = Math.abs(((bearingOf(btx, btz) - brg + 540) % 360) - 180);
        if (db > 35) continue;
        const code = type[0];
        const add = (s: string) => {
          for (const ch of s) got.add(ch as Turn);
        };
        ({ A: () => add('R'), B: () => add('SL'), C: () => add('SR'), D: () => add('S'), E: () => add('L'), F: () => add('LR'), I: () => add('SLR') } as Record<string, () => void>)[code]?.();
      }
      if (got.size) {
        t.arrows = [...got];
        arrowLanes++;
      }
    }

  // ------------------------------------------------------------------------- junction connectors
  const bez = (a: P2, ta: P2, b: P2, tb: P2): P2[] => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const k = d * 0.42;
    const c1: P2 = [a[0] + ta[0] * k, a[1] + ta[1] * k];
    const c2: P2 = [b[0] - tb[0] * k, b[1] - tb[1] * k];
    const n = Math.max(3, Math.min(14, Math.ceil(d / 1.5)));
    const out: P2[] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, v = 1 - u;
      out.push([v * v * v * a[0] + 3 * v * v * u * c1[0] + 3 * v * u * u * c2[0] + u * u * u * b[0], v * v * v * a[1] + 3 * v * v * u * c1[1] + 3 * v * u * u * c2[1] + u * u * u * b[1]]);
    }
    return out;
  };
  const endTan = (t: Track, end: 0 | 1): P2 => {
    const p = t.pts;
    const [a, b] = end ? [p[p.length - 2], p[p.length - 1]] : [p[0], p[1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  const turnOf = (ti: P2, to: P2): Turn => {
    const dot = ti[0] * to[0] + ti[1] * to[1];
    const left = to[0] * ti[1] - to[1] * ti[0]; // to . leftNormal(ti) = to . (tz, -tx)
    if (dot < -0.85) return 'U';
    if (dot > 0.72) return 'S';
    return left > 0 ? 'L' : 'R';
  };
  const addConn = (a: Track, b: Track, turn: Turn, node: number) => {
    const pa = a.pts[a.pts.length - 1], pb = b.pts[0];
    const c = blank('conn', bez(pa, endTan(a, 1), pb, endTan(b, 0)));
    c.turn = turn;
    c.node = node;
    c.src = a.id;
    c.out = [b.id];
    c.cls = Math.min(a.cls, b.cls) as RoadClass;
    c.road = -1;
    c.name = a.name === b.name ? a.name : '';
    // corner speed from the tightest bend (lateral 2.2 m/s^2)
    let rmin = Infinity;
    for (let i = 1; i < c.pts.length - 1; i++) {
      const [x0, z0] = c.pts[i - 1], [x1, z1] = c.pts[i], [x2, z2] = c.pts[i + 1];
      const A = Math.hypot(x1 - x0, z1 - z0), B = Math.hypot(x2 - x1, z2 - z1), C = Math.hypot(x2 - x0, z2 - z0);
      const cross = Math.abs((x1 - x0) * (z2 - z0) - (z1 - z0) * (x2 - x0));
      if (cross > 1e-6) rmin = Math.min(rmin, (A * B * C) / (2 * cross));
    }
    // A straight-on connector is mostly a join where one OSM way ends and the next begins (often under
    // a metre long): its few points give a meaninglessly tight radius. Drivers take the kink over the
    // approach, so a straight join's radius is its total heading change spread over at least 15 m.
    if (turn === 'S') {
      let ang = Math.acos(Math.max(-1, Math.min(1, endTan(a, 1)[0] * endTan(b, 0)[0] + endTan(a, 1)[1] * endTan(b, 0)[1])));
      ang = Math.max(ang, 1e-3);
      rmin = Math.max(rmin, Math.max(15, c.len) / ang);
    }
    c.vmax = Math.min(Math.max(a.vmax, b.vmax), Math.max(3, Math.sqrt(2.2 * rmin)));
    c.w = b.w;
    c.rank = a.cls * 3 + (turn === 'S' ? 0 : turn === 'L' ? 1 : 2);
    a.out.push(c.id);
    tracks.push(c);
    return c;
  };
  let deadEnds = 0;
  /** connectors dropped because they crossed a sibling lane's */
  let pruned = 0;
  nodes.forEach((n, ni) => {
    const ins = n.ins.map((i) => tracks[i]);
    const outs = n.outs.map((i) => tracks[i]);
    // group by way (road + direction): sibling lane sets
    const groups = <T extends Track>(l: T[]) => {
      const m = new Map<string, T[]>();
      for (const t of l) {
        const k = `${t.road}:${t.dir}:${t.from}:${t.to}`;
        const g = m.get(k) ?? [];
        g.push(t);
        m.set(k, g);
      }
      return [...m.values()].map((g) => g.sort((a, b) => a.idx - b.idx));
    };
    const gin = groups(ins), gout = groups(outs);
    for (const gi of gin) {
      const ti = endTan(gi[0], 1);
      const exits = gout
        .filter((go) => !(go[0].road === gi[0].road && go[0].dir === -gi[0].dir && go[0].to === gi[0].from) || gout.length === 1)
        .map((go) => ({ go, turn: turnOf(ti, endTan(go[0], 0)) }));
      // the reverse of the same way only at a dead end (turn round)
      if (!exits.length) {
        if (n.boundary) {
          for (const t of gi) t.sink = true;
        } else {
          const back = gout.find((go) => go[0].road === gi[0].road);
          if (back) for (const t of gi) addConn(t, back[back.length - 1], 'U', ni);
          else {
            deadEnds++;
            for (const t of gi) t.sink = true;
          }
        }
        continue;
      }
      const nl = gi.length;
      // which lanes may make which turn: the paint, else kerb lane L+S, median lane R+S
      const allowed = gi.map((t, k) => {
        if (t.arrows.length) return new Set<Turn>(t.arrows);
        if (nl === 1) return new Set<Turn>(['L', 'S', 'R', 'U']);
        const s = new Set<Turn>(['S']);
        if (k === 0) s.add('L');
        if (k === nl - 1) s.add('R');
        return s;
      });
      for (const { go, turn } of exits) {
        const m = go.length;
        let from = gi.filter((_, k) => allowed[k].has(turn === 'U' ? 'R' : turn));
        if (!from.length) {
          // the paint does not allow it from any lane: no connector (a banned turn) unless this
          // is the only way out
          if (exits.length > 1) continue;
          from = turn === 'L' ? [gi[0]] : turn === 'R' ? [gi[nl - 1]] : gi;
        }
        if (turn === 'L') from.forEach((t, k) => addConn(t, go[Math.min(k, m - 1)], 'L', ni));
        else if (turn === 'R' || turn === 'U') from.slice().reverse().forEach((t, k) => addConn(t, go[Math.max(0, m - 1 - k)], turn, ni));
        else
          from.forEach((t, k) => {
            const j = from.length === 1 ? Math.min(t.idx, m - 1) : Math.round((k * (m - 1)) / (from.length - 1));
            addConn(t, go[Math.min(m - 1, j)], 'S', ni);
          });
      }
      // every lane must lead somewhere: one with no connector takes the nearest legal straight
      for (const t of gi) {
        if (t.out.length || t.sink) continue;
        const s = exits.find((e) => e.turn === 'S') ?? exits[0];
        // between the targets its neighbours already use on that exit, so it does not cut across them
        let lo = 0, hi = s.go.length - 1;
        for (const o of gi)
          for (const id of o.out) {
            const to = tracks[tracks[id].out[0]];
            if (!s.go.includes(to)) continue;
            if (o.idx < t.idx) lo = Math.max(lo, to.idx);
            if (o.idx > t.idx) hi = Math.min(hi, to.idx);
          }
        const j = Math.max(lo, Math.min(hi, Math.min(t.idx, s.go.length - 1)));
        addConn(t, s.go[Math.max(0, Math.min(s.go.length - 1, j))], s.turn, ni);
      }
      // no lane crosses a neighbour inside the junction: order every target lane left to right (the
      // exit's bearing, then its lane index) and drop connectors that would cut across a sibling's,
      // never a lane's last one (lanes are numbered from the kerb, which is on the left)
      const keyOf = (c: Track) => {
        const to = tracks[c.out[0]], tt = endTan(to, 0);
        const ang = c.turn === 'U' ? -Math.PI : Math.atan2(tt[0] * ti[1] - tt[1] * ti[0], ti[0] * tt[0] + ti[1] * tt[1]);
        return -ang * 1000 + to.idx;
      };
      for (let guard = 0; guard < 40; guard++) {
        const cs: { c: Track; i: number; key: number }[] = [];
        for (const t of gi) for (const id of t.out) cs.push({ c: tracks[id], i: t.idx, key: keyOf(tracks[id]) });
        const crossings = new Map<Track, number>();
        for (const a of cs)
          for (const b of cs)
            if (a.i < b.i && a.key > b.key + 0.5) {
              crossings.set(a.c, (crossings.get(a.c) ?? 0) + 1);
              crossings.set(b.c, (crossings.get(b.c) ?? 0) + 1);
            }
        let worst: Track | null = null, wn = 0;
        for (const [c, n] of crossings) {
          const src = tracks[c.src];
          if (src.out.length < 2) continue;
          // nor a target lane's last way in (or whole branches go dead)
          const to = c.out[0];
          let ins = 0;
          for (const o of gi) for (const id of o.out) if (tracks[id].out[0] === to) ins++;
          if (ins < 2) continue;
          if (n > wn || (n === wn && worst && c.len > worst.len)) [worst, wn] = [c, n];
        }
        if (!worst) break;
        const src = tracks[worst.src];
        src.out = src.out.filter((id) => id !== worst!.id);
        worst.out = [];
        worst.src = -1;
        pruned++;
      }
    }
    if (n.boundary) for (const t of outs) t.source = true;
  });

  // An arterial the extract cuts off where a side street happens to join it (so the node is not a dead
  // end) still carries its traffic out of the map and in from it: its lanes there are sinks / sources.
  nodes.forEach((n) => {
    if (!n.edge || n.boundary) return;
    for (const i of n.ins) {
      const t = tracks[i];
      if (t.cls > 1) continue;
      if (!t.out.some((c) => tracks[tracks[c].out[0]].cls <= 1)) t.sink = true;
    }
    for (const i of n.outs) {
      const t = tracks[i];
      if (t.cls > 1) continue;
      const fed = n.ins.some((j) => tracks[j].out.some((c) => tracks[c].out[0] === i && tracks[j].cls <= 1));
      if (!fed) t.source = true;
    }
  });

  // ------------------------------------------------------------------- conflicts between connectors
  const byNode = new Map<number, Track[]>();
  for (const t of tracks) {
    if (t.kind !== 'conn' || t.src < 0) continue;
    const l = byNode.get(t.node) ?? [];
    l.push(t);
    byNode.set(t.node, l);
  }
  for (const list of byNode.values()) {
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (a.src === b.src) continue; // same lane: one after the other
        let hit = a.out[0] === b.out[0]; // merging into the same lane
        for (let p = 0; p < a.pts.length - 1 && !hit; p++)
          for (let q = 0; q < b.pts.length - 1 && !hit; q++) {
            const t = segX(a.pts[p][0], a.pts[p][1], a.pts[p + 1][0], a.pts[p + 1][1], b.pts[q][0], b.pts[q][1], b.pts[q + 1][0], b.pts[q + 1][1]);
            if (t !== null) hit = true;
          }
        // or passing closer than a car's width
        if (!hit)
          for (const pa of a.pts) {
            for (const pb of b.pts)
              if (Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) < 1.9) {
                hit = true;
                break;
              }
            if (hit) break;
          }
        if (hit) {
          a.conflicts.push(b.id);
          b.conflicts.push(a.id);
        }
      }
  }

  // connectors of neighbouring junction nodes that cross or pass closer than a car's width (narrow
  // streets with nodes a few metres apart) conflict too, or two vehicles could pass through each other
  {
    const live = tracks.filter((t) => t.kind === 'conn' && t.src >= 0);
    const bb = live.map((t) => {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const [x, z] of t.pts) {
        x0 = Math.min(x0, x);
        z0 = Math.min(z0, z);
        x1 = Math.max(x1, x);
        z1 = Math.max(z1, z);
      }
      return [x0 - 1, z0 - 1, x1 + 1, z1 + 1];
    });
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i], b = live[j], A = bb[i], B = bb[j];
        if (a.node === b.node || A[2] < B[0] || B[2] < A[0] || A[3] < B[1] || B[3] < A[1]) continue;
        if (a.src === b.src || a.out[0] === b.src || b.out[0] === a.src) continue;
        let hit = a.out[0] === b.out[0];
        for (let p = 0; p < a.pts.length - 1 && !hit; p++)
          for (let q = 0; q < b.pts.length - 1 && !hit; q++)
            if (segX(a.pts[p][0], a.pts[p][1], a.pts[p + 1][0], a.pts[p + 1][1], b.pts[q][0], b.pts[q][1], b.pts[q + 1][0], b.pts[q + 1][1]) !== null) hit = true;
        if (!hit)
          for (const pa of a.pts.slice(1, -1)) {
            for (const pb of b.pts.slice(1, -1))
              if (Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) < 1.9) {
                hit = true;
                break;
              }
            if (hit) break;
          }
        if (hit) {
          a.conflicts.push(b.id);
          b.conflicts.push(a.id);
        }
      }
  }

  // --------------------------------------------------------------------------------- checks
  for (const t of tracks) {
    if (t.kind === 'lane' && !t.out.length && !t.sink) problems.push(`lane ${t.id} (${t.name}) ends nowhere`);
    if (t.kind === 'conn' && t.src >= 0 && (!t.out.length || tracks[t.out[0]].kind !== 'lane')) problems.push(`connector ${t.id} leads nowhere`);
  }
  const lanes = tracks.filter((t) => t.kind === 'lane');
  return {
    tracks,
    nodes,
    sources: lanes.filter((t) => t.source).map((t) => t.id),
    stats: {
      roads: ways.length,
      lanes: lanes.length,
      conns: tracks.length - lanes.length,
      laneKm: lanes.reduce((s, t) => s + t.len, 0) / 1000,
      markedRoads: ways.filter((w) => w.marked).length,
      arrowLanes,
      deadEnds,
      clustered,
      pruned,
      separated,
      problems,
    },
  };
}
