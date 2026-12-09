// Flat artwork as geometry for the bus bodies: outlines with openings (the black backing behind bonded
// glazing), strips along polylines (pinstripes, sealant joints, shut lines) and rounded outlines. Shapes are
// drawn in a panel's own two coordinates (along the body, height), triangulated, cut along a grid where the
// body curves or leans, then stood on the side wall or wrapped round an end by the caller's mapping.
import * as THREE from 'three';

export type P2 = [number, number];
const area = (p: P2[]) => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
};

/** A polygon with its corners rounded to radius r (a radius per corner may be given), `seg` steps a corner. */
export function roundPoly(pts: P2[], r: number | number[], seg = 4): P2[] {
  const out: P2[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], p = pts[(i + n - 1) % n], q = pts[(i + 1) % n];
    let rr = Array.isArray(r) ? r[i] : r;
    const lp = Math.hypot(p[0] - a[0], p[1] - a[1]), lq = Math.hypot(q[0] - a[0], q[1] - a[1]);
    rr = Math.min(rr, lp * 0.45, lq * 0.45);
    if (rr < 1e-4) {
      out.push(a);
      continue;
    }
    // tangent length for the corner's angle
    const ux = (p[0] - a[0]) / lp, uy = (p[1] - a[1]) / lp, vx = (q[0] - a[0]) / lq, vy = (q[1] - a[1]) / lq;
    const half = Math.acos(Math.max(-1, Math.min(1, ux * vx + uy * vy))) / 2;
    const t = Math.min(rr / Math.tan(half), lp * 0.45, lq * 0.45);
    const s0: P2 = [a[0] + ux * t, a[1] + uy * t], s1: P2 = [a[0] + vx * t, a[1] + vy * t];
    for (let k = 0; k <= seg; k++) {
      const u = k / seg, w0 = (1 - u) * (1 - u), w1 = 2 * u * (1 - u), w2 = u * u;
      out.push([s0[0] * w0 + a[0] * w1 + s1[0] * w2, s0[1] * w0 + a[1] * w1 + s1[1] * w2]);
    }
  }
  return out;
}

export const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** Triangles (flat list of x, y per vertex, anticlockwise) of an outline with openings. */
export function triangulate(outline: P2[], holes: P2[][] = []): number[] {
  const v = (p: P2) => new THREE.Vector2(p[0], p[1]);
  const o = area(outline) < 0 ? [...outline].reverse() : outline;
  const hs = holes.map((h) => (area(h) > 0 ? [...h].reverse() : h));
  const all = [...o, ...hs.flat()];
  const faces = THREE.ShapeUtils.triangulateShape(o.map(v), hs.map((h) => h.map(v)));
  const out: number[] = [];
  for (const f of faces) {
    const [a, b, c] = [all[f[0]], all[f[1]], all[f[2]]];
    const s = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(s) < 1e-10) continue;
    if (s > 0) out.push(a[0], a[1], b[0], b[1], c[0], c[1]);
    else out.push(a[0], a[1], c[0], c[1], b[0], b[1]);
  }
  return out;
}

/** Cut every triangle that crosses one of the lines `axis = cut` (0: first coordinate, 1: second). */
export function slice(tris: number[], axis: 0 | 1, cuts: number[]): number[] {
  let cur = tris;
  for (const cut of cuts) {
    const next: number[] = [];
    for (let i = 0; i < cur.length; i += 6) {
      const P: P2[] = [[cur[i], cur[i + 1]], [cur[i + 2], cur[i + 3]], [cur[i + 4], cur[i + 5]]];
      const d = P.map((p) => p[axis] - cut);
      const pos = d.filter((x) => x > 1e-6).length, neg = d.filter((x) => x < -1e-6).length;
      if (!pos || !neg) {
        next.push(cur[i], cur[i + 1], cur[i + 2], cur[i + 3], cur[i + 4], cur[i + 5]);
        continue;
      }
      // walk the triangle's edges, collecting each side's polygon
      const A: P2[] = [], B: P2[] = [];
      for (let k = 0; k < 3; k++) {
        const p = P[k], q = P[(k + 1) % 3], dp = d[k], dq = d[(k + 1) % 3];
        if (dp >= -1e-6) A.push(p);
        if (dp <= 1e-6) B.push(p);
        if ((dp > 1e-6 && dq < -1e-6) || (dp < -1e-6 && dq > 1e-6)) {
          const t = dp / (dp - dq);
          const m: P2 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
          A.push(m);
          B.push(m);
        }
      }
      for (const poly of [A, B]) for (let k = 1; k < poly.length - 1; k++) next.push(poly[0][0], poly[0][1], poly[k][0], poly[k][1], poly[k + 1][0], poly[k + 1][1]);
    }
    cur = next;
  }
  return cur;
}

/** Evenly spaced cut positions strictly inside a..b, no further apart than `step`. */
export function cutsBetween(a: number, b: number, step: number): number[] {
  const out: number[] = [];
  const n = Math.ceil((b - a) / step);
  for (let i = 1; i < n; i++) out.push(a + ((b - a) * i) / n);
  return out;
}

/** Stand flat triangles in space through `map`; `flip` turns the faces over. Position only. */
export function place(tris: number[], map: (u: number, v: number, out: THREE.Vector3) => void, flip = false): THREE.BufferGeometry {
  const n = tris.length / 2;
  const pos = new Float32Array(n * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    for (let k = 0; k < 3; k++) {
      const j = flip ? i + (k === 0 ? 0 : 3 - k) : i + k;
      map(tris[j * 2], tris[j * 2 + 1], p);
      pos.set([p.x, p.y, p.z], (i + k) * 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * A strip `w` wide along a polyline (mitred corners), as flat triangles. Long runs are cut every `step` so
 * the strip can follow a curved or leaning panel. `taper` narrows the last `taper` metres to a point.
 */
export function stroke(pts: P2[], w: number, step = Infinity, taper = 0): number[] {
  // subdivide
  const line: P2[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) {
      line.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
  }
  line.push(pts[pts.length - 1]);
  const n = line.length;
  let total = 0;
  const along: number[] = [0];
  for (let i = 1; i < n; i++) along.push((total += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])));
  const L: P2[] = [], R: P2[] = [];
  for (let i = 0; i < n; i++) {
    const p = line[Math.max(0, i - 1)], q = line[Math.min(n - 1, i + 1)], a = line[i];
    let d0x = a[0] - p[0], d0y = a[1] - p[1], d1x = q[0] - a[0], d1y = q[1] - a[1];
    const l0 = Math.hypot(d0x, d0y) || 1, l1 = Math.hypot(d1x, d1y) || 1;
    d0x /= l0; d0y /= l0; d1x /= l1; d1y /= l1;
    if (i === 0) { d0x = d1x; d0y = d1y; }
    if (i === n - 1) { d1x = d0x; d1y = d0y; }
    // mitre: the normal of the bisector, lengthened so the strip keeps its width
    let nx = -(d0y + d1y), ny = d0x + d1x;
    const ln = Math.hypot(nx, ny) || 1;
    nx /= ln; ny /= ln;
    const k = 1 / Math.max(0.35, nx * -d0y + ny * d0x);
    const hw = (w / 2) * k * (taper > 0 ? Math.min(1, (total - along[i]) / taper + 0.04) : 1);
    L.push([a[0] + nx * hw, a[1] + ny * hw]);
    R.push([a[0] - nx * hw, a[1] - ny * hw]);
  }
  const out: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const quad: P2[] = [R[i], R[i + 1], L[i + 1], L[i]];
    const s = area(quad) < 0;
    const [a, b, c, d] = s ? [quad[3], quad[2], quad[1], quad[0]] : quad;
    out.push(a[0], a[1], b[0], b[1], c[0], c[1], a[0], a[1], c[0], c[1], d[0], d[1]);
  }
  return out;
}

/** A polyline moved `d` to its right-hand side (looking along it), corners mitred. */
export function offsetLine(pts: P2[], d: number): P2[] {
  const n = pts.length;
  return pts.map((a, i) => {
    const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)];
    let d0x = a[0] - p[0], d0y = a[1] - p[1], d1x = q[0] - a[0], d1y = q[1] - a[1];
    const l0 = Math.hypot(d0x, d0y) || 1, l1 = Math.hypot(d1x, d1y) || 1;
    d0x /= l0; d0y /= l0; d1x /= l1; d1y /= l1;
    if (i === 0) { d0x = d1x; d0y = d1y; }
    if (i === n - 1) { d1x = d0x; d1y = d0y; }
    let nx = d0y + d1y, ny = -(d0x + d1x);
    const ln = Math.hypot(nx, ny) || 1;
    nx /= ln; ny /= ln;
    const k = 1 / Math.max(0.35, nx * d0y - ny * d0x);
    return [a[0] + nx * d * k, a[1] + ny * d * k] as P2;
  });
}

/** Is the point inside the outline (even-odd)? */
export function inPoly(x: number, y: number, o: P2[]) {
  let in_ = false;
  for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
    const [xi, yi] = o[i], [xj, yj] = o[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) in_ = !in_;
  }
  return in_;
}
