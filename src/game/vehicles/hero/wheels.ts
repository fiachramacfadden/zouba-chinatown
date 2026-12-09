// Hero taxi: wheels, tyres and brakes (Toyota Prius XW50 on 195/65R15, 15x6.5J ET40, 5x100).
// Everything is geometry made here. The first half of the file is a small solid-modelling kit (lathe,
// tube, prism, rounded box, pierced disc) that chassis.ts shares; the second half builds the wheel.
//
// Wheel frame: origin at the wheel centre, axle along x, +x outboard, +y up, +z forward. A point of a
// lathe at angle a is (x, r cos a, r sin a): a = 0 is the top of the wheel, a = +90 deg the front.
import * as THREE from 'three';
import type { HeroPart, MatKey, NodeKey } from './types';
import { SPEC, TYRE_R, WHEEL_Y, AXLE_F } from './spec';

export type V3 = [number, number, number];
export type P2 = [number, number];
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ================================================================ geometry kit

/** Geometry builder: positions, texture coordinates, colours and triangles. Normals are made at build()
 *  time by welding coincident points and averaging area-weighted face normals across edges flatter than
 *  the crease angle, so small chamfers shade as rounded edges while large faces stay flat. */
export class GB {
  p: number[] = [];
  t: number[] = [];
  c: number[] = [];
  i: number[] = [];
  /** Colour given to new vertices. */
  cur: V3 = [1, 1, 1];
  get nv() { return this.p.length / 3; }
  get nt() { return this.i.length / 3; }
  col(r: number, g: number, b: number) { this.cur = [r, g, b]; return this; }
  v(x: number, y: number, z: number, u = 0, w = 0) {
    this.p.push(x, y, z); this.t.push(u, w); this.c.push(this.cur[0], this.cur[1], this.cur[2]);
    return this.nv - 1;
  }
  P(k: number): V3 { return [this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2]]; }
  tri(a: number, b: number, c: number, flip = false) { if (flip) this.i.push(a, c, b); else this.i.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number, flip = false) {
    if (flip) this.i.push(a, c, b, a, d, c); else this.i.push(a, b, c, a, c, d);
  }
  /** Triangle fan over a planar-ish polygon, wound so its normal points along `n`. */
  poly(ids: number[], n: V3) {
    const a = this.P(ids[0]);
    let sx = 0, sy = 0, sz = 0;
    for (let k = 1; k + 1 < ids.length; k++) {
      const b = this.P(ids[k]), c = this.P(ids[k + 1]);
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      sx += uy * vz - uz * vy; sy += uz * vx - ux * vz; sz += ux * vy - uy * vx;
    }
    const flip = sx * n[0] + sy * n[1] + sz * n[2] < 0;
    for (let k = 1; k + 1 < ids.length; k++) this.tri(ids[0], ids[k], ids[k + 1], flip);
  }
  /** (nu+1) x (nv+1) grid of points f(i, j); faces look along d/dj x d/di (flip reverses). */
  grid(nu: number, nv: number, f: (i: number, j: number) => V3, o: { flip?: boolean; uv?: (i: number, j: number) => P2; col?: (i: number, j: number) => V3 } = {}) {
    const base = this.nv;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const q = f(i, j), w = o.uv ? o.uv(i, j) : [j / nv, i / nu];
      if (o.col) this.cur = o.col(i, j);
      this.v(q[0], q[1], q[2], w[0], w[1]);
    }
    const id = (i: number, j: number) => base + i * (nv + 1) + j;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) this.quad(id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i + 1, j), o.flip);
    return base;
  }
  add(o: GB, m?: THREE.Matrix4) {
    const base = this.nv;
    const flip = m ? m.determinant() < 0 : false;
    const e = m ? m.elements : null;
    for (let k = 0; k < o.p.length; k += 3) {
      const x = o.p[k], y = o.p[k + 1], z = o.p[k + 2];
      if (e) this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      else this.p.push(x, y, z);
    }
    for (const x of o.t) this.t.push(x);
    for (const x of o.c) this.c.push(x);
    for (let k = 0; k < o.i.length; k += 3) {
      if (flip) this.i.push(o.i[k] + base, o.i[k + 2] + base, o.i[k + 1] + base);
      else this.i.push(o.i[k] + base, o.i[k + 1] + base, o.i[k + 2] + base);
    }
    return this;
  }
  xf(m: THREE.Matrix4) { const g = new GB().add(this, m); this.p = g.p; this.i = g.i; return this; }
  move(x: number, y: number, z: number) { for (let k = 0; k < this.p.length; k += 3) { this.p[k] += x; this.p[k + 1] += y; this.p[k + 2] += z; } return this; }
  /** Mirror in x = 0 (winding kept right). */
  mirrorX() { return new GB().add(this, new THREE.Matrix4().makeScale(-1, 1, 1)); }
  paint(r: number, g: number, b: number) { for (let k = 0; k < this.c.length; k += 3) { this.c[k] = r; this.c[k + 1] = g; this.c[k + 2] = b; } return this; }
  build(creaseDeg = 50, color = false): THREE.BufferGeometry {
    const P = this.p, I = this.i, nv = this.nv, nt = this.nt;
    const wid = new Int32Array(nv);
    const seen = new Map<string, number>();
    let nw = 0;
    for (let k = 0; k < nv; k++) {
      const key = Math.round(P[k * 3] * 2e4) + '_' + Math.round(P[k * 3 + 1] * 2e4) + '_' + Math.round(P[k * 3 + 2] * 2e4);
      let w = seen.get(key);
      if (w === undefined) { w = nw++; seen.set(key, w); }
      wid[k] = w;
    }
    const fn = new Float32Array(nt * 3), fu = new Float32Array(nt * 3), ok = new Uint8Array(nt);
    const cnt = new Int32Array(nw + 1);
    for (let t = 0; t < nt; t++) {
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
      if (!(l > 1e-12) || wid[I[t * 3]] === wid[I[t * 3 + 1]] || wid[I[t * 3 + 1]] === wid[I[t * 3 + 2]] || wid[I[t * 3]] === wid[I[t * 3 + 2]]) continue;
      ok[t] = 1;
      fn[t * 3] = nx; fn[t * 3 + 1] = ny; fn[t * 3 + 2] = nz;
      fu[t * 3] = nx / l; fu[t * 3 + 1] = ny / l; fu[t * 3 + 2] = nz / l;
      for (let k = 0; k < 3; k++) cnt[wid[I[t * 3 + k]] + 1]++;
    }
    for (let w = 0; w < nw; w++) cnt[w + 1] += cnt[w];
    const fill = cnt.slice(0, nw), inc = new Int32Array(cnt[nw]);
    for (let t = 0; t < nt; t++) if (ok[t]) for (let k = 0; k < 3; k++) inc[fill[wid[I[t * 3 + k]]]++] = t;
    const cosC = Math.cos(creaseDeg * DEG);
    const op: number[] = [], on: number[] = [], ou: number[] = [], oc: number[] = [], oi: number[] = [];
    const out = new Map<string, number>();
    for (let t = 0; t < nt; t++) {
      if (!ok[t]) continue;
      const fx = fu[t * 3], fy = fu[t * 3 + 1], fz = fu[t * 3 + 2];
      for (let k = 0; k < 3; k++) {
        const vi = I[t * 3 + k], w = wid[vi];
        let nx = 0, ny = 0, nz = 0;
        for (let q = cnt[w]; q < cnt[w + 1]; q++) {
          const s = inc[q];
          if (fu[s * 3] * fx + fu[s * 3 + 1] * fy + fu[s * 3 + 2] * fz >= cosC) { nx += fn[s * 3]; ny += fn[s * 3 + 1]; nz += fn[s * 3 + 2]; }
        }
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        const key = w + '|' + Math.round(nx * 500) + '|' + Math.round(ny * 500) + '|' + Math.round(nz * 500) + '|' + Math.round(this.t[vi * 2] * 4096) + '|' + Math.round(this.t[vi * 2 + 1] * 4096) + (color ? '|' + Math.round(this.c[vi * 3] * 255) + '|' + Math.round(this.c[vi * 3 + 1] * 255) + '|' + Math.round(this.c[vi * 3 + 2] * 255) : '');
        let id = out.get(key);
        if (id === undefined) {
          id = op.length / 3;
          out.set(key, id);
          op.push(P[vi * 3], P[vi * 3 + 1], P[vi * 3 + 2]);
          on.push(nx, ny, nz);
          ou.push(this.t[vi * 2], this.t[vi * 2 + 1]);
          if (color) oc.push(this.c[vi * 3], this.c[vi * 3 + 1], this.c[vi * 3 + 2]);
        }
        oi.push(id);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(op, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(on, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(ou, 2));
    if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(oc, 3));
    g.setIndex(op.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(oi, 1) : new THREE.Uint16BufferAttribute(oi, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** Matrix taking the kit's x axis onto a -> b (origin at a), for lathes and tubes laid along a line. */
export function along(a: V3, b: V3, roll = 0): THREE.Matrix4 {
  const x = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const up = Math.abs(x.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const z = new THREE.Vector3().crossVectors(x, up).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  if (roll) m.multiply(new THREE.Matrix4().makeRotationX(roll));
  m.setPosition(a[0], a[1], a[2]);
  return m;
}
export const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Matrix from three axes (columns) and an origin. */
export function frame(ex: V3, ey: V3, ez: V3, o: V3 = [0, 0, 0]): THREE.Matrix4 {
  return new THREE.Matrix4().set(ex[0], ey[0], ez[0], o[0], ex[1], ey[1], ez[1], o[1], ex[2], ey[2], ez[2], o[2], 0, 0, 0, 1);
}
export const at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);

/** Solid of revolution about the x axis from a profile of [x, r] points; the surface faces the left of
 *  the direction of travel along the profile (travel +x at constant r: faces outward). A closed profile
 *  swept through part of a turn can have its two ends capped. */
export function lathe(prof: P2[], seg: number, o: { a0?: number; a1?: number; angles?: number[]; flip?: boolean; caps?: boolean; vScale?: number } = {}): GB {
  const g = new GB();
  const a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU;
  const ang = o.angles ?? Array.from({ length: seg + 1 }, (_, j) => a0 + ((a1 - a0) * j) / seg);
  const n = ang.length - 1;
  let L = 0;
  const ls = prof.map((q, k) => (k ? (L += Math.hypot(q[0] - prof[k - 1][0], q[1] - prof[k - 1][1])) : 0));
  g.grid(prof.length - 1, n, (i, j) => [prof[i][0], prof[i][1] * Math.cos(ang[j]), prof[i][1] * Math.sin(ang[j])], { flip: o.flip, uv: (i, j) => [(ang[j] - ang[0]) / TAU, ls[i] * (o.vScale ?? 1)] });
  if (o.caps) {
    const closed = prof.slice(0, -1);
    const tris = THREE.ShapeUtils.triangulateShape(closed.map((q) => new THREE.Vector2(q[0], q[1])), []);
    for (const end of [0, n]) {
      const a = ang[end], c = Math.cos(a), s = Math.sin(a), sg = end ? 1 : -1;
      const ids = closed.map((q) => g.v(q[0], q[1] * c, q[1] * s, q[0], q[1]));
      for (const t of tris) g.poly([ids[t[0]], ids[t[1]], ids[t[2]]], [0, -s * sg, c * sg]);
    }
  }
  return g;
}

/** Closed [x, r] rectangle with chamfered corners, wound for lathe() to face outward. */
export function rectProf(x0: number, x1: number, r0: number, r1: number, b = 0.001): P2[] {
  return [[x0, r0 + b], [x0, r1 - b], [x0 + b, r1], [x1 - b, r1], [x1, r1 - b], [x1, r0 + b], [x1 - b, r0], [x0 + b, r0], [x0, r0 + b]];
}

/** Parallel-transported circular sweep along a path; radius may vary by point. */
export function tube(path: V3[], r: number | ((k: number, n: number) => number), seg = 8, o: { caps?: boolean; closed?: boolean } = {}): GB {
  const g = new GB();
  const n = path.length;
  const T: THREE.Vector3[] = [];
  for (let k = 0; k < n; k++) {
    const a = path[o.closed ? (k - 1 + n) % n : Math.max(0, k - 1)], b = path[o.closed ? (k + 1) % n : Math.min(n - 1, k + 1)];
    T.push(new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize());
  }
  let N = new THREE.Vector3(0, 1, 0);
  if (Math.abs(T[0].y) > 0.9) N.set(1, 0, 0);
  N.sub(T[0].clone().multiplyScalar(N.dot(T[0]))).normalize();
  const Ns: THREE.Vector3[] = [];
  for (let k = 0; k < n; k++) {
    N = N.clone().sub(T[k].clone().multiplyScalar(N.dot(T[k]))).normalize();
    Ns.push(N);
  }
  const rows = o.closed ? n : n - 1;
  let L = 0;
  const ls = path.map((q, k) => (k ? (L += dist(q, path[k - 1])) : 0));
  g.grid(rows, seg, (i, j) => {
    const k = i % n, a = (j / seg) * TAU, rr = typeof r === 'number' ? r : r(k, n);
    const B = new THREE.Vector3().crossVectors(T[k], Ns[k]);
    const c = Math.cos(a) * rr, s = Math.sin(a) * rr;
    return [path[k][0] + Ns[k].x * c + B.x * s, path[k][1] + Ns[k].y * c + B.y * s, path[k][2] + Ns[k].z * c + B.z * s];
  }, { uv: (i, j) => [j / seg, ls[i % n] + (i === n ? L : 0)] });
  if (o.caps && !o.closed) {
    for (const end of [0, n - 1]) {
      const ids: number[] = [];
      for (let j = 0; j < seg; j++) ids.push(end * (seg + 1) + j);
      const s = end ? 1 : -1;
      g.poly(ids, [T[end].x * s, T[end].y * s, T[end].z * s]);
    }
  }
  return g;
}

/** Centripetal Catmull-Rom through the points, `per` samples per span. */
export function spline(pts: V3[], per = 8, closed = false): V3[] {
  const out: V3[] = [];
  const n = pts.length;
  const get = (k: number) => (closed ? pts[((k % n) + n) % n] : pts[clamp(k, 0, n - 1)]);
  const spans = closed ? n : n - 1;
  for (let k = 0; k < spans; k++) {
    const p0 = get(k - 1), p1 = get(k), p2 = get(k + 1), p3 = get(k + 2);
    const d1 = Math.max(1e-6, Math.sqrt(dist(p0, p1))), d2 = Math.max(1e-6, Math.sqrt(dist(p1, p2))), d3 = Math.max(1e-6, Math.sqrt(dist(p2, p3)));
    for (let s = 0; s < per; s++) {
      const t = s / per;
      const q: V3 = [0, 0, 0];
      for (let a = 0; a < 3; a++) {
        let m1 = (p1[a] - p0[a]) / d1 - (p2[a] - p0[a]) / (d1 + d2) + (p2[a] - p1[a]) / d2;
        let m2 = (p2[a] - p1[a]) / d2 - (p3[a] - p1[a]) / (d2 + d3) + (p3[a] - p2[a]) / d3;
        if (!closed && k === 0) m1 = (p2[a] - p1[a]) / d2;
        if (!closed && k === spans - 1) m2 = (p2[a] - p1[a]) / d2;
        m1 *= d2; m2 *= d2;
        const t2 = t * t, t3 = t2 * t;
        q[a] = (2 * t3 - 3 * t2 + 1) * p1[a] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[a] + (t3 - t2) * m2;
      }
      out.push(q);
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

/** Box centred on the origin with chamfered edges and corners (they shade as rounded). */
export function rbox(sx: number, sy: number, sz: number, b = 0.002): GB {
  const g = new GB();
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  b = Math.min(b, hx * 0.49, hy * 0.49, hz * 0.49);
  const id: Record<string, number> = {};
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    id[`x${x}${y}${z}`] = g.v(x * hx, y * (hy - b), z * (hz - b), (y + 1) / 2, (z + 1) / 2);
    id[`y${x}${y}${z}`] = g.v(x * (hx - b), y * hy, z * (hz - b), (x + 1) / 2, (z + 1) / 2);
    id[`z${x}${y}${z}`] = g.v(x * (hx - b), y * (hy - b), z * hz, (x + 1) / 2, (y + 1) / 2);
  }
  for (const s of [-1, 1]) {
    g.poly([id[`x${s}-1-1`], id[`x${s}1-1`], id[`x${s}11`], id[`x${s}-11`]], [s, 0, 0]);
    g.poly([id[`y-1${s}-1`], id[`y1${s}-1`], id[`y1${s}1`], id[`y-1${s}1`]], [0, s, 0]);
    g.poly([id[`z-1-1${s}`], id[`z1-1${s}`], id[`z11${s}`], id[`z-11${s}`]], [0, 0, s]);
    for (const q of [-1, 1]) {
      g.poly([id[`x${s}${q}-1`], id[`x${s}${q}1`], id[`y${s}${q}1`], id[`y${s}${q}-1`]], [s, q, 0]);
      g.poly([id[`x${s}-1${q}`], id[`x${s}1${q}`], id[`z${s}1${q}`], id[`z${s}-1${q}`]], [s, 0, q]);
      g.poly([id[`y-1${s}${q}`], id[`y1${s}${q}`], id[`z1${s}${q}`], id[`z-1${s}${q}`]], [0, s, q]);
      for (const w of [-1, 1]) g.poly([id[`x${s}${q}${w}`], id[`y${s}${q}${w}`], id[`z${s}${q}${w}`]], [s, q, w]);
    }
  }
  return g;
}
/** Chamfered box between two corners. */
export function boxAt(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, b = 0.002): GB {
  return rbox(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), b).move((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}

function insetPoly(poly: P2[], d: number): P2[] {
  const n = poly.length;
  return poly.map((p, k) => {
    const a = poly[(k - 1 + n) % n], b = poly[(k + 1) % n];
    let e1x = p[0] - a[0], e1y = p[1] - a[1], e2x = b[0] - p[0], e2y = b[1] - p[1];
    const l1 = Math.hypot(e1x, e1y) || 1, l2 = Math.hypot(e2x, e2y) || 1;
    e1x /= l1; e1y /= l1; e2x /= l2; e2y /= l2;
    // inward normals of a counter-clockwise polygon are to the left of travel
    let nx = -e1y - e2y, ny = e1x + e2x;
    const l = Math.hypot(nx, ny) || 1;
    nx /= l; ny /= l;
    const c = Math.max(0.35, nx * -e1y + ny * e1x);
    return [p[0] + (nx * d) / c, p[1] + (ny * d) / c] as P2;
  });
}
/** Polygon in the xy plane extruded from z = 0 to z = h, edges chamfered by b. */
export function prism(poly: P2[], h: number, b = 0.0015): GB {
  const g = new GB();
  let area = 0;
  for (let k = 0; k < poly.length; k++) { const a = poly[k], c = poly[(k + 1) % poly.length]; area += a[0] * c[1] - c[0] * a[1]; }
  const P = area < 0 ? poly.slice().reverse() : poly;
  const n = P.length;
  const ins = b > 0 ? insetPoly(P, b) : P;
  const rings: { pts: P2[]; z: number }[] = b > 0 ? [{ pts: ins, z: 0 }, { pts: P, z: b }, { pts: P, z: h - b }, { pts: ins, z: h }] : [{ pts: P, z: 0 }, { pts: P, z: h }];
  const base: number[] = [];
  for (const r of rings) { base.push(g.nv); for (const q of r.pts) g.v(q[0], q[1], r.z, q[0], q[1]); }
  for (let r = 0; r + 1 < rings.length; r++) for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    g.quad(base[r] + k, base[r] + k2, base[r + 1] + k2, base[r + 1] + k);
  }
  const tris = THREE.ShapeUtils.triangulateShape(ins.map((q) => new THREE.Vector2(q[0], q[1])), []);
  const last = rings.length - 1;
  for (const t of tris) {
    g.poly([base[0] + t[0], base[0] + t[1], base[0] + t[2]], [0, 0, -1]);
    g.poly([base[last] + t[0], base[last] + t[1], base[last] + t[2]], [0, 0, 1]);
  }
  return g;
}

/** Cylinder along x from x0 to x1 with chamfered rims (closed ends). */
export function cyl(x0: number, x1: number, r: number, seg = 16, b = 0.001): GB {
  b = Math.min(b, r * 0.4, Math.abs(x1 - x0) * 0.4);
  return lathe([[x0, 0], [x0, r - b], [x0 + b, r], [x1 - b, r], [x1, r - b], [x1, 0]], seg);
}
/** Hexagon bolt head or nut along x (across flats af), top chamfered. */
export function hex(x0: number, x1: number, af: number, b = 0.0012): GB {
  const r = af / 2 / Math.cos(Math.PI / 6);
  return lathe([[x0, 0], [x0, r], [x1 - b, r], [x1, r - b * 1.6], [x1, 0]], 6);
}
/** Rubber bellows along x: n convolutions between radii, tapering from ra to rb. */
export function bellows(x0: number, x1: number, ra: number, rb: number, n: number, amp: number, seg = 14): GB {
  const prof: P2[] = [[x0, 0], [x0, ra * 0.8]];
  const m = n * 4;
  for (let k = 0; k <= m; k++) {
    const t = k / m;
    prof.push([lerp(x0, x1, t), lerp(ra, rb, t) + amp * (0.5 - 0.5 * Math.cos(t * n * TAU)) * (k === 0 || k === m ? 0 : 1)]);
  }
  prof.push([x1, rb * 0.8], [x1, 0]);
  return lathe(prof, seg);
}
/** Coil spring about the y axis from y = 0 to y = h: closed, flattened end turns. */
export function coil(rc: number, h: number, turns: number, wire: number, perTurn = 24, radial = 8): GB {
  const n = Math.round(turns * perTurn), e = 0.9 / turns;
  const rise = (u: number) => {
    // integral of a pitch that ramps up over the first end turn and down over the last
    const f = (x: number) => (x < e ? (x * x) / (2 * e) : x > 1 - e ? 1 - e - ((1 - x) * (1 - x)) / (2 * e) : x - e / 2);
    return f(u) / (1 - e);
  };
  const path: V3[] = [];
  for (let k = 0; k <= n; k++) {
    const u = k / n, a = u * turns * TAU;
    path.push([Math.cos(a) * rc, wire + rise(u) * (h - 2 * wire), Math.sin(a) * rc]);
  }
  return tube(path, wire, radial, { caps: true });
}

// ---------------------------------------------------------------- pierced discs (wheel faces)

export interface Opening {
  /** Centre angle inside one period. */
  th: number;
  ra: number;
  rb: number;
  /** Half angular width at radius r (zero at ra and rb). */
  hw: (r: number) => number;
}
export interface Pierced {
  face: GB;
  /** Edge loops of every opening: [opening index][period] -> closed ring of points. */
  loops: V3[][][];
  /** Angles of the vertices on the inner and outer rim, for the lathes that continue the face. */
  inner: number[];
  outer: number[];
}
/** A dished annulus r1..r2 about the x axis with `n`-fold openings. Between openings the face is a
 *  grid whose columns run from one opening's edge to the next, so every edge is a clean curve. */
export function pierced(o: { n: number; r1: number; r2: number; rows: number[]; cols: number[]; ops: Opening[]; x: (r: number, th: number, strip: number, c: number) => number; back?: boolean }): Pierced {
  const g = new GB();
  const per = TAU / o.n, K = o.ops.length;
  const edge = (k: number, r: number, side: number) => {
    const op = o.ops[k % K], w = r > op.ra && r < op.rb ? Math.max(0, op.hw(r)) : 0;
    return op.th + (k >= K ? per : 0) + side * w;
  };
  const loops: V3[][][] = o.ops.map(() => []);
  const inner: number[] = [], outer: number[] = [];
  const R = o.rows, nr = R.length - 1;
  for (let p = 0; p < o.n; p++) {
    const a0 = p * per;
    for (let k = 0; k < K; k++) {
      const nc = o.cols[k];
      const th = (i: number, j: number) => lerp(edge(k, R[i], 1), edge(k + 1, R[i], -1), j / nc);
      g.grid(nr, nc, (i, j) => {
        const a = th(i, j);
        return [o.x(R[i], a, k, j / nc), R[i] * Math.cos(a + a0), R[i] * Math.sin(a + a0)];
      }, { flip: !o.back, uv: (i, j) => [0.5 + (R[i] * Math.cos(th(i, j) + a0)) * 2, 0.5 + R[i] * Math.sin(th(i, j) + a0) * 2] });
      for (let j = 0; j <= nc; j++) { if (j < nc || (p === o.n - 1 && k === K - 1)) { inner.push(th(0, j) + a0); outer.push(th(nr, j) + a0); } }
    }
    for (let k = 0; k < K; k++) {
      const op = o.ops[k];
      const act: number[] = [];
      for (let i = 0; i <= nr; i++) if (R[i] >= op.ra - 1e-9 && R[i] <= op.rb + 1e-9) act.push(i);
      const loop: V3[] = [];
      const pt = (i: number, side: number): V3 => {
        const w = R[i] > op.ra && R[i] < op.rb ? Math.max(0, op.hw(R[i])) : 0, a = op.th + side * w;
        // strip index/column of this edge: the left edge of opening k is the last column of strip k-1
        const x = side < 0 ? o.x(R[i], a, (k - 1 + K) % K, 1) : o.x(R[i], a, k, 0);
        return [x, R[i] * Math.cos(a + a0), R[i] * Math.sin(a + a0)];
      };
      for (let q = 0; q < act.length; q++) loop.push(pt(act[q], -1));
      for (let q = act.length - 2; q >= 1; q--) loop.push(pt(act[q], 1));
      loops[k].push(loop);
    }
  }
  return { face: g, loops, inner, outer };
}
/** Rows for a pierced disc: even steps plus cosine-spaced rows over each opening so its ends are round. */
export function piercedRows(r1: number, r2: number, n: number, ops: Opening[], per: number): number[] {
  const rows: number[] = [];
  for (let k = 0; k <= n; k++) rows.push(lerp(r1, r2, k / n));
  for (const op of ops) for (let k = 0; k <= per; k++) rows.push(lerp(op.ra, op.rb, 0.5 - 0.5 * Math.cos((k / per) * Math.PI)));
  rows.sort((a, b) => a - b);
  const out: number[] = [];
  for (const r of rows) if (!out.length || r - out[out.length - 1] > 0.0012) out.push(r);
  // keep the exact ends of every opening
  for (const op of ops) for (const e of [op.ra, op.rb]) { let best = 0; for (let k = 1; k < out.length; k++) if (Math.abs(out[k] - e) < Math.abs(out[best] - e)) best = k; out[best] = e; }
  out[0] = r1; out[out.length - 1] = r2;
  return out;
}
/** Walls down from an edge loop lying roughly in a plane of constant x: each step is [depth along -x,
 *  inset toward the middle of the opening]. Returns the last ring. `floor` closes it. */
export function sink(g: GB, loop: V3[], steps: P2[], o: { floor?: boolean; dir?: number; from?: P2 } = {}): V3[] {
  const n = loop.length, dir = o.dir ?? -1;
  let cy = 0, cz = 0;
  for (const q of loop) { cy += q[1] / n; cz += q[2] / n; }
  const nrm: P2[] = loop.map((q, k) => {
    const a = loop[(k - 1 + n) % n], b = loop[(k + 1) % n];
    let ty = b[1] - a[1], tz = b[2] - a[2];
    const l = Math.hypot(ty, tz) || 1;
    ty /= l; tz /= l;
    let ny = -tz, nz = ty;
    if (ny * (cy - q[1]) + nz * (cz - q[2]) < 0) { ny = -ny; nz = -nz; }
    return [ny, nz];
  });
  const all: P2[] = [o.from ?? [0, 0], ...steps];
  const ring = (s: number): V3[] => loop.map((q, k) => [q[0] + dir * all[s][0], q[1] + nrm[k][0] * all[s][1], q[2] + nrm[k][1] * all[s][1]] as V3);
  const base = g.nv;
  const rings = all.map((_, s) => ring(s));
  for (const r of rings) for (const q of r) g.v(q[0], q[1], q[2], 0.5 + q[1] * 2, 0.5 + q[2] * 2);
  const first = g.nt;
  for (let s = 0; s + 1 < rings.length; s++) for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    g.quad(base + s * n + k, base + s * n + k2, base + (s + 1) * n + k2, base + (s + 1) * n + k);
  }
  // face the walls into the opening
  {
    const a = rings[0][0], b = rings[0][1], c = rings[rings.length - 1][1];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (ny * (cy - a[1]) + nz * (cz - a[2]) < 0) for (let t = first; t < g.nt; t++) { const s = g.i[t * 3 + 1]; g.i[t * 3 + 1] = g.i[t * 3 + 2]; g.i[t * 3 + 2] = s; }
  }
  const last = rings[rings.length - 1];
  if (o.floor) {
    let cx = 0;
    for (const q of last) cx += q[0] / n;
    const c = g.v(cx, cy, cz, 0.5 + cy * 2, 0.5 + cz * 2);
    const lb = base + (rings.length - 1) * n;
    for (let k = 0; k < n; k++) g.poly([c, lb + k, lb + ((k + 1) % n)], [-dir, 0, 0]);
  }
  return last;
}
/** Superellipse envelope 0..1..0 over t in 0..1: rounded ends for an opening. */
export const env = (t: number, p = 2.6) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), p)), 1 / p);

/** Finish builders into parts, one per material. */
export class Parts {
  private m = new Map<string, { gb: GB; mat: MatKey | THREE.Material; node?: NodeKey; local?: boolean; color?: boolean; crease?: number; shadow?: boolean }>();
  constructor(private prefix: string, private node?: NodeKey, private local = false) {}
  /** The builder collecting everything of one material (and node). */
  on(mat: MatKey | THREE.Material, o: { node?: NodeKey; color?: boolean; crease?: number; tag?: string; shadow?: boolean } = {}): GB {
    const node = o.node ?? this.node;
    const key = (typeof mat === 'string' ? mat : mat.uuid) + '/' + (node ?? '') + '/' + (o.tag ?? '');
    let e = this.m.get(key);
    if (!e) { e = { gb: new GB(), mat, node, local: this.local, color: o.color, crease: o.crease, shadow: o.shadow }; this.m.set(key, e); }
    return e.gb;
  }
  done(maxLod: 0 | 1 | 2 | 3 = 3): HeroPart[] {
    const out: HeroPart[] = [];
    for (const [key, e] of this.m) {
      if (!e.gb.nt) continue;
      const name = `${this.prefix}_${typeof e.mat === 'string' ? e.mat : e.mat.name || 'own'}${key.split('/')[2] ? '_' + key.split('/')[2] : ''}${e.node && e.node !== this.node ? '_' + e.node : ''}`;
      out.push({ name, geometry: e.gb.build(e.crease ?? 50, e.color), mat: e.mat, node: e.node, local: this.local || undefined, maxLod, castShadow: e.shadow ?? true });
    }
    return out;
  }
}

// ================================================================ the wheel

type Lod = 0 | 1 | 2 | 3;
const R0 = SPEC.tyreDiameter / 2; // free radius 0.31725
const BEAD_R = SPEC.rimDiameter / 2; // 0.1905
const RIM_HALF = SPEC.rimWidth / 2; // 0.08255 between the flanges
const FLANGE_R = BEAD_R + 0.018; // top of the J flange
const FLANGE_X = RIM_HALF + 0.011; // outer face of the flange
const HUB_X = SPEC.rimOffset; // wheel mounting face (ET40) outboard of the centre-line
const GROOVE_D = 0.0062; // tread depth left on a three-year-old tyre

// ---------------------------------------------------------------- materials of our own
const own = new Map<string, THREE.Material>();
const lin = (hex: string): V3 => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

/** The tyre's material. Colour comes from vertex colours (dusty tread, black grooves and sidewall).
 *  Contact patch: the vertex shader works in the wheel's parent frame without needing the spin angle.
 *  It takes "down" as world down made perpendicular to the axle (the first column of the model matrix),
 *  flattens every vertex that would sit below the loaded radius onto the road plane, and pushes the
 *  sidewalls near the road outward along the axle; because it is a function of where a vertex is, not
 *  which vertex it is, the bulge stays at the bottom while the wheel spins. `centre` is only for
 *  previews whose geometry has been moved off the wheel centre. */
function tyreMaterial(centre?: V3): THREE.Material {
  const key = 'tyre' + (centre ? centre.join(',') : '');
  let m = own.get(key);
  if (m) return m;
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.84, metalness: 0, vertexColors: true });
  mat.name = 'hero_tyreRubber';
  const c = centre ?? [0, 0, 0];
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTyre = { value: new THREE.Vector4(WHEEL_Y, 0.0045, BEAD_R + 0.012, R0) };
    sh.uniforms.uTyreC = { value: new THREE.Vector3(c[0], c[1], c[2]) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uTyre;\nuniform vec3 uTyreC;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        vec3 tAx = normalize(modelMatrix[0].xyz);
        vec3 tDn = vec3(0.0, -1.0, 0.0);
        tDn = normalize(tDn - tAx * dot(tDn, tAx));
        vec3 tRw = mat3(modelMatrix) * (transformed - uTyreC);
        float tAxial = dot(tRw, tAx);
        float tH = dot(tRw, tDn);
        float tRad = length(tRw - tAx * tAxial);
        vec3 tD = vec3(0.0);
        float tOver = tH - uTyre.x;
        if (tOver > 0.0) tD -= tDn * tOver;
        float tBottom = smoothstep(0.86, 0.995, tH / max(tRad, 1e-4));
        float tSide = smoothstep(uTyre.z, uTyre.z + 0.05, tRad) * (1.0 - smoothstep(uTyre.w - 0.05, uTyre.w - 0.004, tRad));
        tD += tAx * sign(tAxial) * smoothstep(0.03, 0.08, abs(tAxial)) * uTyre.y * tBottom * tSide;
        transformed += tD * mat3(modelMatrix);
      }`);
    // colour attribute: r = how deep in a groove or sipe (0..1), g = 0 tread / 1 sidewall. Walls go dark
    // within the first quarter of their depth, which stands in for the light that cannot get down there.
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `
      {
        float tDeep = smoothstep(0.0, 0.3, vColor.r);
        vec3 tCol = mix(mix(vec3(0.0185), vec3(0.0062), vColor.g), vec3(0.0012), tDeep);
        diffuseColor.rgb = tCol;
      }`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(mix(0.9, 0.7, vColor.g), 1.0, smoothstep(0.0, 0.3, vColor.r));`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      { float tOcc = 1.0 - 0.92 * smoothstep(0.0, 0.3, vColor.r); reflectedLight.indirectDiffuse *= tOcc; reflectedLight.indirectSpecular *= tOcc; reflectedLight.directSpecular *= tOcc; }`);
  };
  mat.customProgramCacheKey = () => 'heroTyre';
  own.set(key, (m = mat));
  return m;
}
function ownMat(key: string, make: () => THREE.Material): THREE.Material {
  let m = own.get(key);
  if (!m) { m = make(); m.name = 'hero_' + key; own.set(key, m); }
  return m;
}
/** Champagne-silver painted alloy; vertex colours carry the shading of recesses and brake dust. */
const alloyMat = () => ownMat('wheelAlloy', () => new THREE.MeshPhysicalMaterial({ color: '#c3c0b8', roughness: 0.36, metalness: 0.82, clearcoat: 0.45, clearcoatRoughness: 0.16, vertexColors: true }));
const coverMat = () => ownMat('wheelCover', () => new THREE.MeshPhysicalMaterial({ color: '#c4c6c9', roughness: 0.34, metalness: 0.6, clearcoat: 0.5, clearcoatRoughness: 0.14, vertexColors: true }));
const coverDarkMat = () => ownMat('wheelCoverDark', () => new THREE.MeshPhysicalMaterial({ color: '#34373b', roughness: 0.5, metalness: 0.45, clearcoat: 0.2, clearcoatRoughness: 0.3, vertexColors: true }));
const rashMat = () => ownMat('wheelRash', () => new THREE.MeshStandardMaterial({ color: '#a9aaab', roughness: 0.68, metalness: 0.85 }));
const discMat = () => ownMat('brakeFace', () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.36, metalness: 1, vertexColors: true }));

// ---------------------------------------------------------------- tyre carcass profile

/** Half profile from the crown to the bead toe, [x, r]. */
const CARCASS: P2[] = [
  [0, R0], [0.02, R0 - 0.0003], [0.04, R0 - 0.0013], [0.058, R0 - 0.0031], [0.072, R0 - 0.0066], [0.082, R0 - 0.0125], [0.089, R0 - 0.0205],
  [0.0935, R0 - 0.0315], [0.0962, R0 - 0.0455], [0.0975, R0 - 0.0615], [0.0972, R0 - 0.0775], [0.0955, R0 - 0.0915], [0.0925, R0 - 0.1015],
  [0.089, R0 - 0.1075], [0.0862, R0 - 0.1115], [0.0838, R0 - 0.1165], [0.0828, R0 - 0.1225], [0.0822, BEAD_R + 0.0008], [0.076, BEAD_R - 0.0008], [0.066, BEAD_R - 0.0018],
];
interface ProfPt { x: number; r: number; nx: number; nr: number }
const carcass = (() => {
  const full: V3[] = [];
  for (let k = CARCASS.length - 1; k >= 1; k--) full.push([-CARCASS[k][0], CARCASS[k][1], 0]);
  for (const q of CARCASS) full.push([q[0], q[1], 0]);
  const pts = spline(full, 24);
  const s: number[] = [0];
  for (let k = 1; k < pts.length; k++) s.push(s[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  const mid = s[(pts.length - 1) / 2];
  const S = s.map((v) => v - mid);
  const atS = (q: number): ProfPt => {
    let lo = 0, hi = S.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= q) lo = m; else hi = m; }
    const t = clamp((q - S[lo]) / (S[hi] - S[lo] || 1));
    const a = pts[lo], b = pts[hi];
    const a0 = pts[Math.max(0, lo - 1)], b1 = pts[Math.min(pts.length - 1, hi + 1)];
    let tx = lerp(a[0] - a0[0], b1[0] - b[0], t) + (b[0] - a[0]), tr = lerp(a[1] - a0[1], b1[1] - b[1], t) + (b[1] - a[1]);
    const l = Math.hypot(tx, tr) || 1;
    tx /= l; tr /= l;
    return { x: lerp(a[0], b[0], t), r: lerp(a[1], b[1], t), nx: -tr, nr: tx };
  };
  /** Arc length (outboard side) at which the sidewall is at radius r. */
  const sOfR = (r: number) => {
    let lo = 0.085, hi = S[S.length - 1] - 0.02;
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (atS(m).r > r) lo = m; else hi = m; }
    return (lo + hi) / 2;
  };
  return { atS, sOfR, sEnd: S[S.length - 1] };
})();
/** Surface point at arc length s, sunk by d, at angle a. */
function tyrePt(s: number, d: number, a: number): V3 {
  const q = carcass.atS(s), x = q.x - q.nx * d, r = q.r - q.nr * d;
  return [x, r * Math.cos(a), r * Math.sin(a)];
}

// Colour attribute of the tyre (see tyreMaterial): r = depth into the tread 0..1, g = 0 tread / 1 sidewall.
const C_TREAD: V3 = [0, 0, 0], C_GROOVE: V3 = [1, 0, 0], C_SIDE: V3 = [0, 1, 0], C_LETTER: V3 = [0, 0.8, 0];
const treadCol = (d: number): V3 => [clamp(d / 0.004), 0, 0];

interface Col { s: number; d: number; f: number[] }
interface Feat { phase: number; w: number; kind: number; depth: number; flat?: boolean }
interface St { a: number; kind: number; depth: number }
/** Pitch lengths vary in a fixed sequence, as on real tyres (it spreads the tread noise). */
const PITCH_SEQ = [1, 1.12, 0.9, 1, 1.1, 0.88, 1, 0.94, 1.08];
function stations(pitches: number, feats: Feat[], phase0: number, r: number): St[] {
  let sum = 0;
  for (let p = 0; p < pitches; p++) sum += PITCH_SEQ[p % PITCH_SEQ.length];
  const st: St[] = [];
  let a = phase0;
  for (let p = 0; p < pitches; p++) {
    const L = (PITCH_SEQ[p % PITCH_SEQ.length] / sum) * TAU;
    for (const f of feats) {
      const c = a + f.phase * L, h = f.w / 2 / r;
      if (f.flat) {
        const wl = Math.min(h * 0.4, 0.0006 / r);
        st.push({ a: c - h, kind: -1, depth: 0 }, { a: c - h + wl, kind: f.kind, depth: f.depth }, { a: c + h - wl, kind: f.kind, depth: f.depth }, { a: c + h, kind: -1, depth: 0 });
      } else st.push({ a: c - h, kind: -1, depth: 0 }, { a: c, kind: f.kind, depth: f.depth }, { a: c + h, kind: -1, depth: 0 });
    }
    a += L;
  }
  st.sort((p, q) => p.a - q.a);
  st.push({ ...st[0], a: st[0].a + TAU });
  return st;
}
function treadStrip(g: GB, cols: Col[], st: St[], shear: (s: number) => number) {
  const depth = (i: number, j: number) => Math.max(cols[i].d, st[j].kind >= 0 ? st[j].depth * (cols[i].f[st[j].kind] ?? 0) : 0);
  g.grid(cols.length - 1, st.length - 1, (i, j) => tyrePt(cols[i].s, depth(i, j), st[j].a + shear(cols[i].s)), {
    uv: (i, j) => [st[j].a / TAU * 12, cols[i].s * 4 + 0.5],
    col: (i, j) => treadCol(depth(i, j)),
  });
}
const mirrorCols = (c: Col[]): Col[] => c.map((q) => ({ s: -q.s, d: q.d, f: q.f })).reverse();

function buildTread(g: GB, pitches: number, rich: boolean) {
  const D = GROOVE_D + 0.0004;
  const lin1 = (keys: P2[]) => (s: number) => {
    if (s <= keys[0][0]) return keys[0][1];
    for (let k = 1; k < keys.length; k++) if (s <= keys[k][0]) return lerp(keys[k - 1][1], keys[k][1], (s - keys[k - 1][0]) / (keys[k][0] - keys[k - 1][0]));
    return keys[keys.length - 1][1];
  };
  // centre rib: two kinked sipes a pitch
  const centre: Col[] = [
    { s: -0.0122, d: D, f: [0, 0] }, { s: -0.011, d: 0.0005, f: [1, 1] }, { s: -0.0103, d: 0, f: [1, 1] }, { s: -0.0035, d: 0, f: [1, 1] },
    { s: 0.0035, d: 0, f: [1, 1] }, { s: 0.0103, d: 0, f: [1, 1] }, { s: 0.011, d: 0.0005, f: [1, 1] }, { s: 0.0122, d: D, f: [0, 0] },
  ];
  treadStrip(g, centre, stations(pitches, rich ? [{ phase: 0.25, w: 0.0013, kind: 0, depth: 0.0034 }, { phase: 0.75, w: 0.0013, kind: 1, depth: 0.0034 }] : [{ phase: 0.5, w: 0.0013, kind: 0, depth: 0.0034 }], 0, R0),
    lin1([[-0.0103, -0.0042 / R0], [-0.0035, 0.0012 / R0], [0.0035, -0.0012 / R0], [0.0103, 0.0042 / R0]]));
  // intermediate ribs: a slot from the outer groove two thirds across, and a full sipe
  const inter: Col[] = [
    { s: 0.0178, d: D, f: [0, 0] }, { s: 0.019, d: 0.0005, f: [0, 1] }, { s: 0.0197, d: 0, f: [0, 1] }, { s: 0.0283, d: 0, f: [0, 1] }, { s: 0.029, d: 0, f: [1, 1] },
    { s: 0.0423, d: 0, f: [1, 1] }, { s: 0.043, d: 0.0005, f: [1, 1] }, { s: 0.0442, d: D, f: [0, 0] },
  ];
  const slot: Feat = { phase: 0.3, w: 0.0032, kind: 0, depth: 0.0052, flat: true }, sipe: Feat = { phase: 0.8, w: 0.0013, kind: 1, depth: 0.003 };
  const tanI = Math.tan(24 * DEG);
  treadStrip(g, inter, stations(pitches, [slot, sipe], 0.031, R0), (s) => (tanI * (s - 0.031)) / R0);
  treadStrip(g, mirrorCols(inter), stations(pitches, rich ? [slot] : [slot, sipe], 0.071, R0), (s) => (tanI * (-s - 0.031)) / R0);
  // shoulders: block slots that run over the shoulder and fade into the buttress, a sipe in each block
  const sh: Col[] = [
    { s: 0.0498, d: D, f: [0, 0] }, { s: 0.051, d: 0.0005, f: [1, 1] }, { s: 0.0517, d: 0, f: [1, 1] }, { s: 0.074, d: 0, f: [1, 1] },
    { s: 0.086, d: 0, f: [1, 0] }, { s: 0.0945, d: 0, f: [0.75, 0] }, { s: 0.1015, d: 0, f: [0, 0] },
  ];
  const bslot: Feat = { phase: 0.5, w: 0.0038, kind: 0, depth: 0.0052, flat: true }, bsipe: Feat = { phase: 0.0, w: 0.0013, kind: 1, depth: 0.003 };
  const curve = (s: number) => (0.16 * (s - 0.051) + 2.2 * (s - 0.051) * (s - 0.051)) / R0;
  treadStrip(g, sh, stations(pitches, [bslot, bsipe], 0.02, R0), curve);
  treadStrip(g, mirrorCols(sh), stations(pitches, rich ? [bslot] : [bslot, bsipe], 0.05, R0), (s) => -curve(-s));
  // groove floors (tucked a little under the rib walls) with tread-wear indicator bars
  g.col(C_GROOVE[0], C_GROOVE[1], C_GROOVE[2]);
  for (const gc of [-0.047, -0.015, 0.015, 0.047]) {
    const prof: P2[] = [-0.0046, 0, 0.0046].map((ds) => { const q = carcass.atS(gc + ds); return [q.x - q.nx * GROOVE_D, q.r - q.nr * GROOVE_D] as P2; });
    g.add(lathe(prof, 120).paint(C_GROOVE[0], C_GROOVE[1], C_GROOVE[2]));
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + gc * 9, da = 0.004 / R0;
      const bar = new GB().col(0.8, 0, 0);
      bar.grid(3, 3, (i, j) => tyrePt(gc + [-0.0036, -0.0036, 0.0036, 0.0036][i] , GROOVE_D - ((i === 1 || i === 2) && (j === 1 || j === 2) ? 0.0016 : -0.0002), a + [-da, -da * 0.8, da * 0.8, da][j]));
      g.add(bar);
    }
  }
}

/** Sidewall from the buttress to the bead as a lathe, with its raised rings. */
function sidewallProfile(fine: boolean): P2[] {
  const feats: { s0: number; s1: number; h: number }[] = [];
  const ring = (r: number, w: number, h: number) => { const s = carcass.sOfR(r); feats.push({ s0: s - w / 2, s1: s + w / 2, h }); };
  feats.push({ s0: 0.0985, s1: 0.1025, h: 0.0006 });
  if (fine) {
    ring(0.2895, 0.0022, 0.0009);
    ring(0.2315, 0.0009, 0.0004);
  }
  const sp = carcass.sOfR(0.2215), wp = 0.0055, hp = 0.0022;
  const h = (s: number) => {
    let v = 0;
    for (const f of feats) if (s >= f.s0 - 1e-7 && s <= f.s1 + 1e-7) v = Math.max(v, f.h);
    if (Math.abs(s - sp) < wp) v = Math.max(v, hp * (0.5 + 0.5 * Math.cos(((s - sp) / wp) * Math.PI)));
    return v;
  };
  const ss: number[] = [];
  const end = carcass.sOfR(BEAD_R + 0.004);
  for (let s = 0.0985; s < end; s += fine ? 0.0095 : 0.014) ss.push(s);
  ss.push(end);
  const e = 0.00025;
  for (const f of feats) ss.push(f.s0 - e, f.s0, f.s1, f.s1 + e);
  for (let k = -3; k <= 3; k++) ss.push(sp + (k / 3) * wp);
  ss.sort((a, b) => a - b);
  const out: P2[] = [];
  let prev = -1;
  for (const s of ss) {
    if (s < 0.0985 - e - 1e-9 || s - prev < 0.0002) continue;
    prev = s;
    const q = carcass.atS(s), d = h(s);
    out.push([q.x + q.nx * d, q.r + q.nr * d]);
  }
  return out;
}

// ---------------------------------------------------------------- stroke font for the sidewall

const GLYPH: Record<string, { w: number; s: number[][][]; round?: boolean }> = {
  A: { w: 4, s: [[[0, 0], [2, 6], [4, 0]], [[0.8, 2.1], [3.2, 2.1]]] },
  B: { w: 4, s: [[[0, 0], [0, 6], [2.8, 6], [4, 5.2], [4, 4], [2.8, 3.1], [0, 3.1]], [[2.8, 3.1], [4, 2.2], [4, 0.9], [2.8, 0], [0, 0]]] },
  C: { w: 4, s: [[[4, 4.7], [3, 6], [1, 6], [0, 4.7], [0, 1.3], [1, 0], [3, 0], [4, 1.3]]] },
  D: { w: 4, s: [[[0, 0], [0, 6], [2.5, 6], [4, 4.5], [4, 1.5], [2.5, 0], [0, 0]]] },
  E: { w: 3.6, s: [[[3.6, 6], [0, 6], [0, 0], [3.6, 0]], [[0, 3.1], [2.9, 3.1]]] },
  F: { w: 3.6, s: [[[3.6, 6], [0, 6], [0, 0]], [[0, 3.1], [2.9, 3.1]]] },
  G: { w: 4, s: [[[4, 4.7], [3, 6], [1, 6], [0, 4.7], [0, 1.3], [1, 0], [3, 0], [4, 1.3], [4, 2.9], [2.2, 2.9]]] },
  H: { w: 4, s: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3.1], [4, 3.1]]] },
  I: { w: 0.6, s: [[[0.3, 0], [0.3, 6]]] },
  J: { w: 3.4, s: [[[3.4, 6], [3.4, 1.3], [2.4, 0], [1, 0], [0, 1.3]]] },
  K: { w: 4, s: [[[0, 0], [0, 6]], [[4, 6], [0, 2.3]], [[1.5, 3.6], [4, 0]]] },
  L: { w: 3.5, s: [[[0, 6], [0, 0], [3.5, 0]]] },
  M: { w: 5, s: [[[0, 0], [0, 6], [2.5, 1.8], [5, 6], [5, 0]]] },
  N: { w: 4, s: [[[0, 0], [0, 6], [4, 0], [4, 6]]] },
  O: { w: 4, s: [[[1, 0], [0, 1.3], [0, 4.7], [1, 6], [3, 6], [4, 4.7], [4, 1.3], [3, 0], [1, 0]]] },
  P: { w: 4, s: [[[0, 0], [0, 6], [2.8, 6], [4, 5.1], [4, 3.7], [2.8, 2.8], [0, 2.8]]] },
  Q: { w: 4, s: [[[1, 0], [0, 1.3], [0, 4.7], [1, 6], [3, 6], [4, 4.7], [4, 1.3], [3, 0], [1, 0]], [[2.4, 1.6], [4.2, -0.4]]] },
  R: { w: 4, s: [[[0, 0], [0, 6], [2.8, 6], [4, 5.1], [4, 3.7], [2.8, 2.8], [0, 2.8]], [[2.2, 2.8], [4, 0]]] },
  S: { w: 4, s: [[[4, 4.9], [3, 6], [1, 6], [0, 4.9], [0, 3.9], [1, 3.15], [3, 2.85], [4, 2.1], [4, 1.1], [3, 0], [1, 0], [0, 1.1]]] },
  T: { w: 4, s: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]] },
  U: { w: 4, s: [[[0, 6], [0, 1.3], [1, 0], [3, 0], [4, 1.3], [4, 6]]] },
  V: { w: 4, s: [[[0, 6], [2, 0], [4, 6]]] },
  W: { w: 5.4, s: [[[0, 6], [1.3, 0], [2.7, 4.2], [4.1, 0], [5.4, 6]]] },
  X: { w: 4, s: [[[0, 0], [4, 6]], [[0, 6], [4, 0]]] },
  Y: { w: 4, s: [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]] },
  Z: { w: 4, s: [[[0, 6], [4, 6], [0, 0], [4, 0]]] },
  '0': { w: 3.8, s: [[[1, 0], [0, 1.3], [0, 4.7], [1, 6], [2.8, 6], [3.8, 4.7], [3.8, 1.3], [2.8, 0], [1, 0]]] },
  '1': { w: 2.2, s: [[[0, 4.6], [1.6, 6], [1.6, 0]]] },
  '2': { w: 3.8, s: [[[0, 4.8], [1, 6], [2.8, 6], [3.8, 4.8], [3.8, 3.6], [0, 0], [3.8, 0]]] },
  '3': { w: 3.8, s: [[[0, 4.9], [1, 6], [2.8, 6], [3.8, 4.9], [3.8, 4], [2.8, 3.1], [1.5, 3.1]], [[2.8, 3.1], [3.8, 2.2], [3.8, 1.1], [2.8, 0], [1, 0], [0, 1.1]]] },
  '4': { w: 3.8, s: [[[3, 0], [3, 6], [0, 1.8], [3.8, 1.8]]] },
  '5': { w: 3.8, s: [[[3.6, 6], [0.4, 6], [0, 3.4], [2.7, 3.6], [3.8, 2.6], [3.8, 1.2], [2.8, 0], [1, 0], [0, 1.1]]] },
  '6': { w: 3.8, s: [[[3.6, 5.1], [2.8, 6], [1, 6], [0, 4.7], [0, 1.2], [1, 0], [2.8, 0], [3.8, 1.1], [3.8, 2.4], [2.8, 3.4], [1, 3.4], [0, 2.4]]] },
  '7': { w: 3.8, s: [[[0, 6], [3.8, 6], [1.4, 0]]] },
  '8': { w: 3.8, s: [[[1, 3.1], [0, 4], [0, 4.9], [1, 6], [2.8, 6], [3.8, 4.9], [3.8, 4], [2.8, 3.1], [1, 3.1], [0, 2.1], [0, 1.1], [1, 0], [2.8, 0], [3.8, 1.1], [3.8, 2.1], [2.8, 3.1]]] },
  '9': { w: 3.8, s: [[[0.2, 0.9], [1, 0], [2.8, 0], [3.8, 1.3], [3.8, 4.8], [2.8, 6], [1, 6], [0, 4.9], [0, 3.6], [1, 2.6], [2.8, 2.6], [3.8, 3.6]]] },
  '/': { w: 3, s: [[[0, -0.3], [3, 6.3]]] },
  '+': { w: 3, s: [[[0, 3], [3, 3]], [[1.5, 1.5], [1.5, 4.5]]] },
  '-': { w: 2.6, s: [[[0.2, 3], [2.4, 3]]] },
  '.': { w: 0.6, s: [[[0.3, 0], [0.3, 0.55]]] },
  ':': { w: 0.6, s: [[[0.3, 0.6], [0.3, 1.15]], [[0.3, 3.6], [0.3, 4.15]]] },
  '(': { w: 1.6, s: [[[1.6, 6.4], [0.3, 4.6], [0.3, 1.4], [1.6, -0.4]]] },
  ')': { w: 1.6, s: [[[0, 6.4], [1.3, 4.6], [1.3, 1.4], [0, -0.4]]] },
  ' ': { w: 2.4, s: [] },
};
/** One corner-cutting pass: rounds the letterforms the way a mould cutter does. */
function roundStroke(s: number[][]): number[][] {
  if (s.length < 3) return s;
  const closed = s[0][0] === s[s.length - 1][0] && s[0][1] === s[s.length - 1][1];
  const out: number[][] = closed ? [] : [s[0]];
  for (let k = closed ? 0 : 1; k < s.length - 1; k++) {
    const a = s[(k - 1 + s.length - (closed && k === 0 ? 1 : 0)) % s.length], b = s[k], c = s[k + 1];
    const la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const ca = Math.min(0.32, la * 0.3) / (la || 1), cc = Math.min(0.32, lc * 0.3) / (lc || 1);
    out.push([lerp(b[0], a[0], ca), lerp(b[1], a[1], ca)], [lerp(b[0], c[0], cc), lerp(b[1], c[1], cc)]);
  }
  if (closed) out.push(out[0]); else out.push(s[s.length - 1]);
  return out;
}
/** Raised lettering on the outboard sidewall, on an arc of radius rc centred on angle a0. `dir` is +1
 *  on the left-hand wheel and -1 where the wheel will be mirrored, so the words read on both sides. */
function sidewallText(g: GB, text: string, o: { rc: number; h: number; a0: number; dir: number; lift: number; weight?: number; ridge?: boolean; sx?: number }) {
  const k = o.h / 6, kx = k * (o.sx ?? 1), gap = 1.25;
  let W = 0;
  for (const ch of text) W += ((GLYPH[ch] ?? GLYPH[' ']).w + gap) * kx;
  W -= gap * kx;
  const wHalf = (o.weight ?? 0.13) * o.h / 2;
  const P = (u: number, v: number, lift: number): V3 => {
    const r = o.rc - o.h / 2 + v, a = o.a0 - (o.dir * u) / o.rc;
    const q = carcass.atS(carcass.sOfR(r)), x = q.x + q.nx * lift, rr = q.r + q.nr * lift;
    return [x, rr * Math.cos(a), rr * Math.sin(a)];
  };
  let u0 = -W / 2;
  for (const ch of text) {
    const gl = GLYPH[ch] ?? GLYPH[' '];
    for (const raw of gl.s) {
      const st = roundStroke(raw);
      // to metres, then split long runs so the ribbon follows the curve of the sidewall
      const pts: P2[] = [];
      for (let q = 0; q < st.length; q++) {
        const p: P2 = [u0 + st[q][0] * kx, st[q][1] * k];
        if (q) {
          const a = pts[pts.length - 1], n = Math.max(1, Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / 0.006));
          for (let e = 1; e < n; e++) pts.push([lerp(a[0], p[0], e / n), lerp(a[1], p[1], e / n)]);
        }
        pts.push(p);
      }
      const n = pts.length;
      const sec: P2[] = o.ridge ? [[-wHalf, -0.00008], [0, o.lift], [wHalf, -0.00008]] : [[-wHalf - 0.00018, -0.0001], [-wHalf + 0.00012, o.lift], [wHalf - 0.00012, o.lift], [wHalf + 0.00018, -0.0001]];
      const rows: number[][] = [];
      for (let q = 0; q < n; q++) {
        const a = pts[Math.max(0, q - 1)], b = pts[Math.min(n - 1, q + 1)], c = pts[q];
        let d1x = c[0] - a[0], d1y = c[1] - a[1], d2x = b[0] - c[0], d2y = b[1] - c[1];
        const l1 = Math.hypot(d1x, d1y), l2 = Math.hypot(d2x, d2y);
        if (l1 > 0) { d1x /= l1; d1y /= l1; } else { d1x = d2x / l2; d1y = d2y / l2; }
        if (l2 > 0) { d2x /= l2; d2y /= l2; } else { d2x = d1x; d2y = d1y; }
        let nx = -(d1y + d2y), ny = d1x + d2x;
        const l = Math.hypot(nx, ny) || 1;
        nx /= l; ny /= l;
        const m = 1 / Math.max(0.5, nx * -d1y + ny * d1x);
        // square ends: push the end points out by half the stroke width
        const ex = q === 0 ? -d2x * wHalf : q === n - 1 ? d1x * wHalf : 0, ey = q === 0 ? -d2y * wHalf : q === n - 1 ? d1y * wHalf : 0;
        rows.push(sec.map((sp) => { const p3 = P(c[0] + ex + nx * sp[0] * m, c[1] + ey + ny * sp[0] * m, sp[1]); return g.v(p3[0], p3[1], p3[2], c[0] * 20, c[1] * 20); }));
      }
      const flip = o.dir < 0;
      for (let q = 0; q + 1 < n; q++) for (let e = 0; e + 1 < sec.length; e++) g.quad(rows[q][e], rows[q + 1][e], rows[q + 1][e + 1], rows[q][e + 1], flip);
      if (!o.ridge) {
        g.quad(rows[0][0], rows[0][1], rows[0][2], rows[0][3], flip);
        g.quad(rows[n - 1][3], rows[n - 1][2], rows[n - 1][1], rows[n - 1][0], flip);
      }
    }
    u0 += (gl.w + gap) * kx;
  }
}

function buildTyre(parts: Parts, o: { lod: Lod; left: boolean; mat: THREE.Material }) {
  const g = parts.on(o.mat, { color: true, crease: 42 });
  if (o.lod === 0) {
    buildTread(g, 52, true);
    const prof = sidewallProfile(true);
    g.add(lathe(prof, 128).paint(C_SIDE[0], C_SIDE[1], C_SIDE[2]));
    g.add(lathe(sidewallProfile(false), 96).paint(C_SIDE[0], C_SIDE[1], C_SIDE[2]).mirrorX());
    const t = new GB().col(C_LETTER[0], C_LETTER[1], C_LETTER[2]);
    const dir = o.left ? 1 : -1;
    for (const a0 of [0, Math.PI]) {
      sidewallText(t, 'MERLION', { rc: 0.262, h: 0.0215, a0: a0 + dir * 0.36, dir, lift: 0.0007, weight: 0.17, sx: 1.15 });
      sidewallText(t, 'TOURER T2', { rc: 0.2595, h: 0.0135, a0: a0 - dir * 0.42, dir, lift: 0.0006, weight: 0.12, sx: 1.1 });
      sidewallText(t, '195/65R15 91H', { rc: 0.259, h: 0.0125, a0: a0 + Math.PI / 2 + dir * 0.1, dir, lift: 0.0006, weight: 0.14 });
    }
    sidewallText(t, 'OUTSIDE', { rc: 0.2745, h: 0.0062, a0: Math.PI / 2 - dir * 0.52, dir, lift: 0.0004, weight: 0.15 });
    sidewallText(t, 'OUTSIDE', { rc: 0.2745, h: 0.0062, a0: -Math.PI / 2 - dir * 0.52, dir, lift: 0.0004, weight: 0.15 });
    sidewallText(t, 'TUBELESS', { rc: 0.243, h: 0.0056, a0: Math.PI / 2 - dir * 0.5, dir, lift: 0.0004, weight: 0.15 });
    sidewallText(t, 'STEEL BELTED RADIAL', { rc: 0.243, h: 0.0056, a0: -Math.PI / 2 - dir * 0.5, dir, lift: 0.0004, weight: 0.15 });
    const small = { rc: 0.2385, h: 0.0036, dir, lift: 0.0003, weight: 0.22, ridge: true };
    sidewallText(t, 'MAX LOAD 615 KG (1356 LBS)   MAX PRESS 350 KPA (51 PSI)', { ...small, a0: dir * 0.36 });
    sidewallText(t, 'TREAD: 1 POLYESTER + 2 STEEL + 1 NYLON   SIDEWALL: 1 POLYESTER', { ...small, a0: Math.PI + dir * 0.36 });
    sidewallText(t, 'TREADWEAR 420   TRACTION A   TEMPERATURE A', { ...small, rc: 0.2775, a0: -dir * 0.42 });
    sidewallText(t, 'M+S    MT 7K4 TLR 2823', { ...small, rc: 0.2775, a0: Math.PI - dir * 0.42 });
    g.add(t);
  } else if (o.lod === 1) {
    // grooves in the profile, nothing across them
    const prof: P2[] = [];
    const push = (s: number, d: number) => { const q = carcass.atS(s); prof.push([q.x - q.nx * d, q.r - q.nr * d]); };
    const end = carcass.sOfR(BEAD_R + 0.004);
    const side = [end, carcass.sOfR(0.215), carcass.sOfR(0.2215), carcass.sOfR(0.228), carcass.sOfR(0.255), carcass.sOfR(0.285), 0.094, 0.084, 0.072];
    for (const s of side) push(-s, 0);
    for (const gc of [-0.047, -0.015, 0.015, 0.047]) { push(gc - 0.004, 0); push(gc - 0.003, GROOVE_D); push(gc + 0.003, GROOVE_D); push(gc + 0.004, 0); }
    for (const s of side.slice().reverse()) push(s, 0);
    const cols = prof.map((q, k) => { const inG = k >= side.length && k < prof.length - side.length && ((k - side.length) % 4 === 1 || (k - side.length) % 4 === 2); return inG ? C_GROOVE : k >= side.length - 2 && k < prof.length - side.length + 2 ? C_TREAD : C_SIDE; });
    const base = g.nv;
    g.add(lathe(prof, 40));
    for (let v = base; v < g.nv; v++) { const c = cols[Math.floor((v - base) / 41)]; g.c[v * 3] = c[0]; g.c[v * 3 + 1] = c[1]; g.c[v * 3 + 2] = c[2]; }
  } else {
    const ss = o.lod === 2 ? [0.2, 0.218, 0.26, 0.295, 0.3165, 0.317] : [0.2, 0.26, 0.317];
    const prof: P2[] = [];
    const end = carcass.sOfR(BEAD_R + 0.004);
    const list = o.lod === 2 ? [end, carcass.sOfR(0.2215), carcass.sOfR(0.255), 0.094, 0.076, 0.03] : [end, carcass.sOfR(0.25), 0.08];
    void ss;
    for (const s of list) { const q = carcass.atS(-s); prof.push([q.x, q.r]); }
    for (const s of list.slice().reverse()) { const q = carcass.atS(s); prof.push([q.x, q.r]); }
    g.add(lathe(prof, o.lod === 2 ? 20 : 10).paint(C_SIDE[0], C_SIDE[1], C_SIDE[2]));
  }
}
