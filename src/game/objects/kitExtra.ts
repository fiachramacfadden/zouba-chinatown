import * as THREE from 'three';
import type { Mesher, Rect } from './kit';

// Further geometry helpers for the close-up objects (the litter bin, the potted plant, the hanging
// lantern). Same conventions as kit.ts: every piece gets an atlas rect (uv) and metres (duv).

// ---- lofted rounded-rectangle shells (moulded plastic bodies, boxes with soft corners) ----------

/** One ring of a loft: height, width (x), depth (z), corner radius; 's' = the surface creases here. */
export type RRing = readonly [y: number, w: number, d: number, r: number, s?: 's'];

export interface LoftOpts {
  /** segments per corner, along the full width (front or back) and along the depth (each side) */
  nCorner: number;
  nW: number;
  nD: number;
  /** inside surface (winding and normals reversed) */
  flip?: boolean;
  /** leave out a cell whose centre this accepts (openings) */
  skip?: (c: THREE.Vector3) => boolean;
  /** move a point along its outward normal (moulded panels, ribs): metres at (x, y, z) */
  disp?: (p: THREE.Vector3) => number;
  /** profile length the rect's height stands for (to keep a coarser level on the same texels) */
  total?: number;
}

/** Point of a rounded rectangle. q runs 0..8 over its pieces, from the back centre (-z) towards -x. */
function rrPoint(q: number, w: number, d: number, r: number, out: THREE.Vector3, y: number) {
  r = Math.max(1e-5, Math.min(r, w / 2 - 1e-5, d / 2 - 1e-5));
  const hw = w / 2 - r, hd = d / 2 - r;
  q = ((q % 8) + 8) % 8;
  const i = Math.floor(q), f = q - i;
  const arc = (cx: number, cz: number, a0: number) => {
    const a = a0 + f * (Math.PI / 2);
    out.set(cx + Math.sin(a) * r, y, cz + Math.cos(a) * r);
  };
  switch (i) {
    case 0: out.set(-f * hw, y, -d / 2); break; // back, centre to -x
    case 1: arc(-hw, -hd, Math.PI); break;
    case 2: out.set(-w / 2, y, -hd + f * 2 * hd); break; // -x side, back to front
    case 3: arc(-hw, hd, Math.PI * 1.5); break;
    case 4: out.set(-hw + f * 2 * hw, y, d / 2); break; // front, -x to +x
    case 5: arc(hw, hd, 0); break;
    case 6: out.set(w / 2, y, hd - f * 2 * hd); break; // +x side, front to back
    case 7: arc(hw, -hd, Math.PI / 2); break;
    default: out.set(hw - f * hw, y, -d / 2); // (unreached: piece 8 folds into 0)
  }
  return out;
}

/**
 * Lofts rounded-rectangle rings (bottom to top, outside facing out). The rect's width goes once
 * round (seam at the back centre), its height follows the profile length. Pieces of the section:
 * back half, corner, side, corner, front, corner, side, corner, back half; q below is that piece
 * coordinate, so a column of vertices stays on the same piece of every ring.
 * Returns the profile length in metres.
 */
export function loftRR(m: Mesher, rings: readonly RRing[], rect: Rect, o: LoftOpts): number {
  // columns: q values and the atlas u of each (arc length on the largest ring)
  const ref = rings.reduce((a, b) => (b[1] + b[2] > a[1] + a[2] ? b : a));
  const rr = Math.min(ref[3], ref[1] / 2, ref[2] / 2);
  const lens = [ref[1] / 2 - rr, (Math.PI / 2) * rr, ref[2] - 2 * rr, (Math.PI / 2) * rr, ref[1] - 2 * rr, (Math.PI / 2) * rr, ref[2] - 2 * rr, (Math.PI / 2) * rr, ref[1] / 2 - rr];
  const segs = [Math.max(1, Math.round(o.nW / 2)), o.nCorner, o.nD, o.nCorner, o.nW, o.nCorner, o.nD, o.nCorner, Math.max(1, Math.round(o.nW / 2))];
  const per = lens.reduce((a, b) => a + b, 0);
  const cols: { q: number; u: number }[] = [];
  let acc = 0;
  for (let p = 0; p < 9; p++) {
    for (let k = 0; k < segs[p]; k++) {
      // piece 0 is the first half of the back, piece 8 its second half (q 7.. 8 maps to the +x half)
      const f = k / segs[p];
      const q = p === 0 ? f : p === 8 ? 8 + f : p + f;
      cols.push({ q, u: (acc + f * lens[p]) / per });
    }
    acc += lens[p];
  }
  cols.push({ q: 9, u: 1 });
  // q 8..9 is the +x half of the back: its own piece so the seam sits at the back centre
  const P = (q: number, t: number, run: RRing[], out: THREE.Vector3) => {
    const x = Math.min(run.length - 1 - 1e-9, Math.max(0, t) * (run.length - 1));
    const i = Math.floor(x), f = x - i;
    const a = run[i], b = run[i + 1];
    const y = a[0] + (b[0] - a[0]) * f, w = a[1] + (b[1] - a[1]) * f, d = a[2] + (b[2] - a[2]) * f, r = a[3] + (b[3] - a[3]) * f;
    if (q >= 8) {
      const rc = Math.max(1e-5, Math.min(r, w / 2 - 1e-5, d / 2 - 1e-5));
      const f2 = Math.min(1, Math.max(0, q - 8));
      return out.set((w / 2 - rc) * (1 - f2), y, -d / 2);
    }
    if (q < 0) return out.set(-q * (w / 2), y, -d / 2);
    return rrPoint(q, w, d, r, out, y);
  };
  // runs between sharp rings
  const runs: RRing[][] = [];
  let start = 0;
  for (let i = 1; i < rings.length; i++)
    if (rings[i][4] === 's' || i === rings.length - 1) {
      runs.push(rings.slice(start, i + 1) as RRing[]);
      start = i;
    }
  const step = (a: RRing, b: RRing) => Math.hypot(b[0] - a[0], (b[1] - a[1]) / 2 + (b[2] - a[2]) / 4);
  let total = 0;
  for (let i = 1; i < rings.length; i++) total += step(rings[i - 1], rings[i]);
  const own = total || 1e-6;
  total = o.total ?? own;
  const p = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const A = m.atlas;
  let d0 = 0;
  for (const run of runs) {
    const cum = [0];
    for (let i = 1; i < run.length; i++) cum.push(cum[i - 1] + step(run[i - 1], run[i]));
    const len = cum[run.length - 1];
    if (len < 1e-7) continue;
    const base = m.vertexCount;
    const rows = run.length;
    const eq = 1e-3, et = 1e-3;
    for (let j = 0; j < rows; j++) {
      const t = j / (rows - 1);
      for (const col of cols) {
        P(col.q, t, run, p);
        // normal from the surface's own derivatives (one-sided at the ends of the run)
        P(Math.min(9, col.q + eq), t, run, a); P(Math.max(0, col.q - eq), t, run, b); a.sub(b);
        P(col.q, Math.min(1, t + et), run, b); P(col.q, Math.max(0, t - et), run, c); b.sub(c);
        n.crossVectors(a, b);
        if (n.lengthSq() < 1e-24) n.set(0, 1, 0);
        n.normalize();
        if (o.disp) p.addScaledVector(n, o.disp(p));
        if (o.flip) n.negate();
        m.pos.push(p.x, p.y, p.z);
        m.nor.push(n.x, n.y, n.z);
        const dv = d0 + cum[j];
        m.uv.push((rect[0] + col.u * rect[2]) / A, 1 - (rect[1] + (1 - dv / total) * rect[3]) / A);
        m.duv.push(col.u * per, dv);
      }
    }
    const wn = cols.length;
    for (let j = 0; j < rows - 1; j++)
      for (let i = 0; i < wn - 1; i++) {
        const v0 = base + j * wn + i, v1 = v0 + 1, v2 = v0 + wn, v3 = v2 + 1;
        if (o.skip) {
          c.set(0, 0, 0);
          for (const v of [v0, v1, v2, v3]) { c.x += m.pos[v * 3] / 4; c.y += m.pos[v * 3 + 1] / 4; c.z += m.pos[v * 3 + 2] / 4; }
          if (o.skip(c)) continue;
        }
        if (o.flip) m.idx.push(v0, v2, v1, v1, v2, v3);
        else m.idx.push(v0, v1, v2, v1, v3, v2);
      }
    d0 += len;
  }
  return own;
}

/** Rounds a run of rings: `sub` rings per span on a Catmull-Rom curve through them (ends kept). */
export function smoothRings(rings: readonly RRing[], sub: number): RRing[] {
  const curve = (k: 0 | 1 | 2 | 3) => new THREE.CatmullRomCurve3(rings.map((r, i) => new THREE.Vector3(r[k], i, 0)), false, 'catmullrom', 0.5);
  const cs = [curve(0), curve(1), curve(2), curve(3)];
  const out: RRing[] = [];
  const n = (rings.length - 1) * sub;
  for (let i = 0; i <= n; i++) {
    // uniform parameter: getPoint (not getPointAt), so ring i * sub is exactly ring i
    const t = i / n;
    out.push([cs[0].getPoint(t).x, cs[1].getPoint(t).x, cs[2].getPoint(t).x, Math.max(1e-4, cs[3].getPoint(t).x)]);
  }
  return out;
}

/** Flat rounded-rectangle cap at height y, facing up (or down with flip): a fan from the centre. */
export function capRR(m: Mesher, y: number, w: number, d: number, r: number, rect: Rect, o: { nCorner: number; flip?: boolean }) {
  const base = m.vertexCount;
  const A = m.atlas;
  const push = (x: number, z: number) => {
    m.pos.push(x, y, z);
    m.nor.push(0, o.flip ? -1 : 1, 0);
    m.uv.push((rect[0] + (x / w + 0.5) * rect[2]) / A, 1 - (rect[1] + (z / d + 0.5) * rect[3]) / A);
    m.duv.push(x, z);
  };
  push(0, 0);
  const p = new THREE.Vector3();
  const qs: number[] = [];
  for (let i = 0; i < 8; i++) {
    const n = i % 2 ? o.nCorner : 1;
    for (let k = 0; k < n; k++) qs.push(i + k / n);
  }
  for (const q of qs) { rrPoint(q, w, d, r, p, y); push(p.x, p.z); }
  for (let i = 0; i < qs.length; i++) {
    const a = base + 1 + i, b = base + 1 + ((i + 1) % qs.length);
    if (o.flip) m.idx.push(base, b, a);
    else m.idx.push(base, a, b);
  }
}

// ---- free tubes and thin blades ------------------------------------------------------------------

/**
 * Round tube along any 3D path (branches, wires, cords). radius may vary along the path. The rect's
 * width runs along the path, its height round the section. Ends are left open unless `cap`.
 */
export function tube(m: Mesher, path: THREE.Vector3[], radius: number | ((t: number) => number), seg: number, rect: Rect, o: { cap?: boolean } = {}) {
  const n = path.length;
  const base = m.vertexCount;
  const A = m.atlas;
  const tan = path.map((_, i) => new THREE.Vector3().subVectors(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]).normalize());
  // parallel-transport frame
  const N = new THREE.Vector3(), B = new THREE.Vector3(), v = new THREE.Vector3();
  N.set(1, 0, 0);
  if (Math.abs(tan[0].x) > 0.9) N.set(0, 0, 1);
  N.addScaledVector(tan[0], -N.dot(tan[0])).normalize();
  let len = 0;
  const cum = [0];
  for (let i = 1; i < n; i++) cum.push((len += path[i].distanceTo(path[i - 1])));
  for (let i = 0; i < n; i++) {
    if (i) {
      N.addScaledVector(tan[i], -N.dot(tan[i]));
      if (N.lengthSq() < 1e-12) N.set(1, 0, 0);
      N.normalize();
    }
    B.crossVectors(tan[i], N);
    const r = typeof radius === 'number' ? radius : radius(i / (n - 1));
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      v.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
      m.pos.push(path[i].x + v.x * r, path[i].y + v.y * r, path[i].z + v.z * r);
      m.nor.push(v.x, v.y, v.z);
      m.uv.push((rect[0] + (cum[i] / (len || 1)) * rect[2]) / A, 1 - (rect[1] + (k / seg) * rect[3]) / A);
      m.duv.push(cum[i], (k / seg) * Math.PI * 2 * r);
    }
  }
  const w = seg + 1;
  for (let i = 0; i < n - 1; i++)
    for (let k = 0; k < seg; k++) {
      const a = base + i * w + k, b = a + 1, c = a + w, d = c + 1;
      m.idx.push(a, b, c, b, d, c);
    }
  if (o.cap) {
    for (const end of [0, n - 1]) {
      const c0 = m.vertexCount;
      const t = end ? tan[end] : tan[end].clone().negate();
      m.pos.push(path[end].x, path[end].y, path[end].z);
      m.nor.push(t.x, t.y, t.z);
      m.uv.push((rect[0] + (end ? 1 : 0) * rect[2]) / A, 1 - (rect[1] + 0.5 * rect[3]) / A);
      m.duv.push(0, 0);
      for (let k = 0; k < seg; k++) {
        const a = base + end * w + k, b = base + end * w + k + 1;
        // duplicate ring vertices so the cap is flat-shaded
        const i0 = m.vertexCount;
        for (const s of [a, b]) {
          m.pos.push(m.pos[s * 3], m.pos[s * 3 + 1], m.pos[s * 3 + 2]);
          m.nor.push(t.x, t.y, t.z);
          m.uv.push(m.uv[s * 2], m.uv[s * 2 + 1]);
          m.duv.push(m.duv[s * 2], m.duv[s * 2 + 1]);
        }
        if (end) m.idx.push(c0, i0, i0 + 1);
        else m.idx.push(c0, i0 + 1, i0);
      }
    }
  }
}

/**
 * A thin blade (leaf, ribbon tail, petal) from an outline. The blade lies in its local xz plane,
 * stalk at the origin, tip towards +z, face up (+y); `fold` lifts the two halves about the midrib
 * and `curl` bends the tip down. half(t): half width at t along the length. The rect holds the
 * blade upright: stalk at the bottom centre, tip at the top.
 */
export function blade(m: Mesher, m4: THREE.Matrix4, length: number, half: (t: number) => number, rect: Rect, o: { nL: number; ts?: readonly number[]; fold?: number; curl?: number } = { nL: 4 }) {
  const base = m.vertexCount;
  const A = m.atlas;
  const nm = new THREE.Matrix3().getNormalMatrix(m4);
  const p = new THREE.Vector3(), nn = new THREE.Vector3();
  const maxHalf = Math.max(...Array.from({ length: 17 }, (_, i) => half(i / 16))) || 1e-6;
  const fold = o.fold ?? 0, curl = o.curl ?? 0;
  const at = (t: number, s: number, out: THREE.Vector3) => {
    const h = half(t) * s; // s: -1, 0, 1
    const y = Math.abs(h) * fold - curl * length * t * t;
    return out.set(h, y, t * length);
  };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ts = o.ts ?? Array.from({ length: o.nL + 1 }, (_, j) => j / o.nL);
  const rows = ts.length - 1;
  for (let j = 0; j <= rows; j++) {
    const t = ts[j];
    for (const s of [-1, 0, 1]) {
      at(t, s, p);
      // normal of the half the vertex belongs to (the midrib takes the mean: +y tilted by the curl)
      at(Math.min(1, t + 0.02), s, a); at(Math.max(0, t - 0.02), s, b); a.sub(b);
      c.set(s === 0 ? 1 : s, s === 0 ? 0 : fold, 0);
      nn.crossVectors(a, c).multiplyScalar(s === 0 ? 1 : s);
      if (nn.y < 0) nn.negate();
      nn.normalize();
      p.applyMatrix4(m4);
      nn.applyMatrix3(nm).normalize();
      m.pos.push(p.x, p.y, p.z);
      m.nor.push(nn.x, nn.y, nn.z);
      m.uv.push((rect[0] + (0.5 + (0.5 * half(t) * s) / maxHalf) * rect[2]) / A, 1 - (rect[1] + (1 - t) * rect[3]) / A);
      m.duv.push(half(t) * s, t * length);
    }
  }
  for (let j = 0; j < rows; j++)
    for (let k = 0; k < 2; k++) {
      const v0 = base + j * 3 + k, v1 = v0 + 1, v2 = v0 + 3, v3 = v2 + 1;
      m.idx.push(v0, v2, v1, v1, v2, v3);
    }
}

/**
 * A flat ribbon along a 3D path: `side(i)` is the direction of its width at path point i. The
 * rect's width runs along the path, its height across the ribbon. Meant for double-sided materials.
 */
export function strip(m: Mesher, path: THREE.Vector3[], side: (i: number) => THREE.Vector3, width: number | ((t: number) => number), rect: Rect) {
  const n = path.length, base = m.vertexCount, A = m.atlas;
  const t = new THREE.Vector3(), nn = new THREE.Vector3(), s = new THREE.Vector3();
  let len = 0;
  const cum = [0];
  for (let i = 1; i < n; i++) cum.push((len += path[i].distanceTo(path[i - 1])));
  for (let i = 0; i < n; i++) {
    t.subVectors(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]).normalize();
    s.copy(side(i)).addScaledVector(t, -side(i).dot(t)).normalize();
    nn.crossVectors(t, s).normalize();
    const w = (typeof width === 'number' ? width : width(i / (n - 1))) / 2;
    for (const k of [-1, 1]) {
      m.pos.push(path[i].x + s.x * w * k, path[i].y + s.y * w * k, path[i].z + s.z * w * k);
      m.nor.push(nn.x, nn.y, nn.z);
      m.uv.push((rect[0] + (cum[i] / (len || 1)) * rect[2]) / A, 1 - (rect[1] + (k < 0 ? 1 : 0) * rect[3]) / A);
      m.duv.push(cum[i], k * w);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
    m.idx.push(a, b, c, b, d, c);
  }
}

/** Small deterministic random stream (objects must build the same every time). */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
