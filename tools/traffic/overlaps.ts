// Connector pairs that cross or pass closer than a car's width but are not registered as conflicts
// (so the junction gate would let two vehicles through each other). Used by the lane-graph gate.
import type { LaneGraph, Track } from '../../src/game/traffic/laneGraph';

type P = [number, number];
const segX = (a: P, b: P, c: P, d: P) => {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return false;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98;
};
export function unregisteredOverlaps(g: LaneGraph) {
  const conns = g.tracks.filter((t) => t.kind === 'conn' && t.src >= 0);
  const box = (t: Track) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of t.pts) {
      x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z);
    }
    return [x0 - 1, z0 - 1, x1 + 1, z1 + 1];
  };
  const bx = conns.map(box);
  const out: { a: number; b: number; kind: string; at: P; why: string }[] = [];
  for (let i = 0; i < conns.length; i++)
    for (let j = i + 1; j < conns.length; j++) {
      const a = conns[i], b = conns[j];
      const A = bx[i], B = bx[j];
      if (A[2] < B[0] || B[2] < A[0] || A[3] < B[1] || B[3] < A[1]) continue;
      if (a.src === b.src) continue;
      if (a.conflicts.includes(b.id)) continue;
      // one feeding the other (end to start) is a chain, not an overlap
      if (a.out[0] === b.src || b.out[0] === a.src) continue;
      let at: P | null = null, kind = '';
      for (let p = 0; p < a.pts.length - 1 && !at; p++)
        for (let q = 0; q < b.pts.length - 1 && !at; q++)
          if (segX(a.pts[p], a.pts[p + 1], b.pts[q], b.pts[q + 1])) {
            at = a.pts[p];
            kind = 'cross';
          }
      if (!at)
        for (const pa of a.pts.slice(1, -1)) {
          for (const pb of b.pts.slice(1, -1))
            if (Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) < 1.6) {
              at = pa;
              kind = 'near';
              break;
            }
          if (at) break;
        }
      if (at) out.push({ a: a.id, b: b.id, kind, at, why: a.node === b.node ? 'same node' : 'different nodes' });
    }
  return out;
}

/** Connector pairs from sibling lanes of one approach whose paths cross (a lane crossing another inside the junction). */
export function siblingCrossings(g: LaneGraph) {
  const out: [number, number][] = [];
  for (const a of g.tracks) {
    if (a.kind !== 'conn' || a.src < 0) continue;
    for (const k of a.conflicts) {
      if (k < a.id) continue;
      const b = g.tracks[k];
      if (!g.tracks[a.src].sib.includes(b.src) || a.src === b.src) continue;
      if (a.out[0] === b.out[0]) continue; // a merge, handled as one
      let hit = false;
      for (let p = 0; p < a.pts.length - 1 && !hit; p++)
        for (let q = 0; q < b.pts.length - 1 && !hit; q++) if (segX(a.pts[p], a.pts[p + 1], b.pts[q], b.pts[q + 1])) hit = true;
      if (hit) out.push([a.id, b.id]);
    }
  }
  return out;
}

/** Lanes of different ways whose centre lines come closer than `min` m away from their ends (drawn on top of each other). */
export function laneOverlaps(g: LaneGraph, min = 2.3) {
  const lanes = g.tracks.filter((t) => t.kind === 'lane');
  const samp = lanes.map((t) => {
    const out: P[] = [];
    for (let s = 4; s < t.len - 4; s += 2) {
      let i = 0;
      while (i < t.cum.length - 2 && t.cum[i + 1] < s) i++;
      const u = (s - t.cum[i]) / (t.cum[i + 1] - t.cum[i] || 1);
      out.push([t.pts[i][0] + (t.pts[i + 1][0] - t.pts[i][0]) * u, t.pts[i][1] + (t.pts[i + 1][1] - t.pts[i][1]) * u]);
    }
    return out;
  });
  const res: { a: number; b: number; d: number; at: P }[] = [];
  for (let i = 0; i < lanes.length; i++)
    for (let j = i + 1; j < lanes.length; j++) {
      const a = lanes[i], b = lanes[j];
      if (a.sib.includes(b.id)) continue;
      let dm = Infinity, at: P = [0, 0];
      for (const p of samp[i])
        for (const q of samp[j]) {
          const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
          if (d < dm) [dm, at] = [d, p];
        }
      if (dm < min) res.push({ a: a.id, b: b.id, d: dm, at });
    }
  return res;
}
