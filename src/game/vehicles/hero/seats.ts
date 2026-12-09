// Hero taxi cabin: the small modelling kit shared by the interior builders (welded smooth normals, rounded
// boxes that can be warped, prisms, lathes, tubes, bezels, canvas textures) and the seats, belts and buckles.
import * as THREE from 'three';
import type { HeroPart, MatKey, NodeKey } from './types';
import { DRIVE } from './types';
import { behind, cast, type Frame } from './place';
import { ROW, priusSkin } from './skin';
import { LINES } from './panels';
import { cabinHooks, cabinMaterial, type Wear } from './cabinLight';

export type V3 = [number, number, number];
export type P2 = [number, number];

// ---------------------------------------------------------------- maths
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Gaussian bump of half-width w around c. */
export const bump = (x: number, c: number, w: number) => Math.exp(-((x - c) / w) * ((x - c) / w));
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Level of detail the primitives are being built for (set by the part collector): coarser arcs above 0. */
let DETAIL = 0;
export function setDetail(lod: number) { DETAIL = lod; }

// ---------------------------------------------------------------- mesh builder
/** Indexed triangles under construction. Normals are computed once (welded by position, split at creases). */
export class G {
  pos: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  nrm: number[] | null = null;
  grp: number[] | null = null;
  crease = 50;
  get nv() { return this.pos.length / 3; }
  get nt() { return this.idx.length / 3; }
  v(x: number, y: number, z: number, u = 0, w = 0) { this.pos.push(x, y, z); this.uv.push(u, w); return this.pos.length / 3 - 1; }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
  cr(deg: number) { this.crease = deg; return this; }
  /** Move every vertex (before the normals exist). */
  warp(f: (p: V3) => V3) {
    this.nrm = null;
    for (let i = 0; i < this.pos.length; i += 3) { const q = f([this.pos[i], this.pos[i + 1], this.pos[i + 2]]); this.pos[i] = q[0]; this.pos[i + 1] = q[1]; this.pos[i + 2] = q[2]; }
    return this;
  }
  /** Tag every triangle with a group number from its centroid (do this before warping). */
  paint(f: (c: V3) => number) {
    this.grp = [];
    // quads are stored as two triangles sharing their first corner and a diagonal: tag both from the quad's centre
    for (let t = 0; t + 5 < this.idx.length + 3; t += 6) {
      const a = this.idx[t] * 3, c = this.idx[t + 2] * 3, p = this.pos;
      const id = f([(p[a] + p[c]) / 2, (p[a + 1] + p[c + 1]) / 2, (p[a + 2] + p[c + 2]) / 2]);
      this.grp.push(id);
      if (t + 3 < this.idx.length) this.grp.push(id);
    }
    return this;
  }
  /** The triangles of one group as a mesh of their own (normals kept, so the join does not show). */
  part(id: number) {
    this.fin();
    const o = new G();
    o.nrm = [];
    const map = new Map<number, number>();
    for (let t = 0; t < this.nt; t++) {
      if ((this.grp ? this.grp[t] : 0) !== id) continue;
      for (let k = 0; k < 3; k++) {
        const i = this.idx[t * 3 + k];
        let j = map.get(i);
        if (j === undefined) { j = o.v(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2], this.uv[i * 2], this.uv[i * 2 + 1]); o.nrm.push(this.nrm![i * 3], this.nrm![i * 3 + 1], this.nrm![i * 3 + 2]); map.set(i, j); }
        o.idx.push(j);
      }
    }
    return o;
  }
  fin(): this {
    if (this.nrm) return this;
    const nv = this.nv, nt = this.nt, p = this.pos, ix = this.idx;
    const wid = new Int32Array(nv), keys = new Map<string, number>();
    for (let i = 0; i < nv; i++) {
      const k = Math.round(p[i * 3] * 2e4) + ',' + Math.round(p[i * 3 + 1] * 2e4) + ',' + Math.round(p[i * 3 + 2] * 2e4);
      let w = keys.get(k);
      if (w === undefined) { w = keys.size; keys.set(k, w); }
      wid[i] = w;
    }
    const nw = keys.size, fn = new Float32Array(nt * 3), fu = new Float32Array(nt * 3), cnt = new Int32Array(nw + 1);
    for (let t = 0; t < nt; t++) {
      const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, c = ix[t * 3 + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
      fn[t * 3] = x; fn[t * 3 + 1] = y; fn[t * 3 + 2] = z;
      if (l > 1e-14) { fu[t * 3] = x / l; fu[t * 3 + 1] = y / l; fu[t * 3 + 2] = z / l; }
      for (let k = 0; k < 3; k++) cnt[wid[ix[t * 3 + k]] + 1]++;
    }
    for (let i = 0; i < nw; i++) cnt[i + 1] += cnt[i];
    const fill = cnt.slice(0, nw), adj = new Int32Array(nt * 3);
    for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) adj[fill[wid[ix[t * 3 + k]]]++] = t;
    const cosC = Math.cos((this.crease * Math.PI) / 180);
    const np: number[] = [], nn: number[] = [], nu: number[] = [], ni: number[] = [];
    const made: number[][] = new Array(nv);
    for (let t = 0; t < nt; t++) {
      const ax = fu[t * 3], ay = fu[t * 3 + 1], az = fu[t * 3 + 2];
      for (let k = 0; k < 3; k++) {
        const i = ix[t * 3 + k], w = wid[i];
        let x = 0, y = 0, z = 0;
        for (let e = cnt[w]; e < cnt[w + 1]; e++) {
          const f = adj[e];
          if (fu[f * 3] * ax + fu[f * 3 + 1] * ay + fu[f * 3 + 2] * az >= cosC) { x += fn[f * 3]; y += fn[f * 3 + 1]; z += fn[f * 3 + 2]; }
        }
        let l = Math.hypot(x, y, z);
        if (l < 1e-14) { x = ax; y = ay; z = az; l = Math.hypot(x, y, z) || 1; }
        x /= l; y /= l; z /= l;
        let j = -1;
        const list = made[i] ?? (made[i] = []);
        for (const c of list) if (nn[c * 3] * x + nn[c * 3 + 1] * y + nn[c * 3 + 2] * z > 0.9995) { j = c; break; }
        if (j < 0) { j = np.length / 3; np.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); nn.push(x, y, z); nu.push(this.uv[i * 2], this.uv[i * 2 + 1]); list.push(j); }
        ni.push(j);
      }
    }
    this.pos = np; this.nrm = nn; this.uv = nu; this.idx = ni;
    return this;
  }
  add(o: G) {
    this.fin(); o.fin();
    const off = this.nv;
    for (const x of o.pos) this.pos.push(x);
    for (const x of o.nrm!) this.nrm!.push(x);
    for (const x of o.uv) this.uv.push(x);
    for (const i of o.idx) this.idx.push(i + off);
    return this;
  }
  xf(m: THREE.Matrix4) {
    const e = m.elements, p = this.pos;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      p[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; p[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; p[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    if (this.nrm) {
      const n3 = new THREE.Matrix3().getNormalMatrix(m).elements, n = this.nrm;
      for (let i = 0; i < n.length; i += 3) {
        const x = n[i], y = n[i + 1], z = n[i + 2];
        const a = n3[0] * x + n3[3] * y + n3[6] * z, b = n3[1] * x + n3[4] * y + n3[7] * z, c = n3[2] * x + n3[5] * y + n3[8] * z, l = Math.hypot(a, b, c) || 1;
        n[i] = a / l; n[i + 1] = b / l; n[i + 2] = c / l;
      }
    }
    if (m.determinant() < 0) this.flip(false);
    return this;
  }
  flip(normals = true) {
    for (let i = 0; i < this.idx.length; i += 3) { const t = this.idx[i + 1]; this.idx[i + 1] = this.idx[i + 2]; this.idx[i + 2] = t; }
    if (normals && this.nrm) for (let i = 0; i < this.nrm.length; i++) this.nrm[i] = -this.nrm[i];
    return this;
  }
  at(x: number, y: number, z: number) { for (let i = 0; i < this.pos.length; i += 3) { this.pos[i] += x; this.pos[i + 1] += y; this.pos[i + 2] += z; } return this; }
  rx(a: number) { return this.xf(new THREE.Matrix4().makeRotationX(a)); }
  ry(a: number) { return this.xf(new THREE.Matrix4().makeRotationY(a)); }
  rz(a: number) { return this.xf(new THREE.Matrix4().makeRotationZ(a)); }
  sc(x: number, y = x, z = x) { return this.xf(new THREE.Matrix4().makeScale(x, y, z)); }
  clone() { const o = new G(); o.pos = this.pos.slice(); o.uv = this.uv.slice(); o.idx = this.idx.slice(); o.nrm = this.nrm ? this.nrm.slice() : null; o.grp = this.grp ? this.grp.slice() : null; o.crease = this.crease; return o; }
  /** Mirror in the plane x = 0. */
  mirror() { return this.clone().xf(new THREE.Matrix4().makeScale(-1, 1, 1)); }
  uvMul(su: number, sv = su) { for (let i = 0; i < this.uv.length; i += 2) { this.uv[i] *= su; this.uv[i + 1] *= sv; } return this; }
  /** Fit the uvs (whatever their range) into an atlas rectangle [u0, v0, u1, v1]. */
  uvFit(r: number[]) {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (let i = 0; i < this.uv.length; i += 2) { a = Math.min(a, this.uv[i]); b = Math.max(b, this.uv[i]); c = Math.min(c, this.uv[i + 1]); d = Math.max(d, this.uv[i + 1]); }
    for (let i = 0; i < this.uv.length; i += 2) { this.uv[i] = lerp(r[0], r[2], (this.uv[i] - a) / (b - a || 1)); this.uv[i + 1] = lerp(r[1], r[3], (this.uv[i + 1] - c) / (d - c || 1)); }
    return this;
  }
  geo() {
    this.fin();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm!, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.nv > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** Merge several meshes. */
export function join(...gs: G[]) { const o = new G(); o.nrm = []; for (const g of gs) o.add(g); return o; }

/** Parametric sheet: f over the unit square, nu x nv quads; the front side is du x dv (or the other with flip). */
export function grid(f: (u: number, v: number) => V3, nu: number, nv: number, flip = false, uv?: (u: number, v: number) => P2) {
  const g = new G();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv), t = uv ? uv(i / nu, j / nv) : [i / nu, j / nv]; g.v(p[0], p[1], p[2], t[0], t[1]); }
  const w = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i; if (flip) g.quad(a, a + w, a + w + 1, a + 1); else g.quad(a, a + 1, a + w + 1, a + w); }
  return g;
}

/** Coordinates along one axis of a rounded box: arc steps inside the corner radius, n even steps between,
 *  and extra lines packed around places that will be creased ([centre, half-width, count]). */
export function ax(a: number, b: number, n: number, r = 0, rs = 2, dense: number[][] = []): number[] {
  const out: number[] = [];
  if (DETAIL > 0 || r < 0.0045) rs = 1;
  for (let k = 0; k < rs; k++) { const e = r * (1 - Math.tan((Math.PI / 4) * (1 - k / rs))); out.push(a + e, b - e); }
  const m = Math.max(1, Math.round(n));
  for (let k = 0; k <= m; k++) out.push(lerp(a + r, b - r, k / m));
  for (const [c, hw, cnt] of dense) for (let k = 0; k <= cnt; k++) { const x = lerp(c - hw, c + hw, k / cnt); if (x > a + r && x < b - r) out.push(x); }
  out.sort((p, q) => p - q);
  const res: number[] = [];
  for (const x of out) if (!res.length || x - res[res.length - 1] > 0.0008) res.push(x);
  return res;
}

/** Rounded box over explicit coordinate lines (so it can be warped into upholstery or mouldings afterwards).
 *  uv: metres in the plane of each face. `faces` picks the sides: x X y Y z Z (capital = positive side). */
export function box(xs: number[], ys: number[], zs: number[], r: number, faces = 'xXyYzZ') {
  const g = new G(), L = [xs, ys, zs];
  const lo = [xs[0], ys[0], zs[0]], hi = [xs[xs.length - 1], ys[ys.length - 1], zs[zs.length - 1]];
  const rr = Math.min(r, (hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2);
  const round = (p: number[]) => {
    const c = [clamp(p[0], lo[0] + rr, hi[0] - rr), clamp(p[1], lo[1] + rr, hi[1] - rr), clamp(p[2], lo[2] + rr, hi[2] - rr)];
    const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], l = Math.hypot(d[0], d[1], d[2]);
    return l > 1e-9 ? [c[0] + (d[0] * rr) / l, c[1] + (d[1] * rr) / l, c[2] + (d[2] * rr) / l] : p;
  };
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    if (!faces.includes(s > 0 ? 'XYZ'[k] : 'xyz'[k])) continue;
    const a = (k + 1) % 3, b = (k + 2) % 3, A = L[a], B = L[b], base = g.nv;
    for (let j = 0; j < B.length; j++) for (let i = 0; i < A.length; i++) {
      const p = [0, 0, 0];
      p[k] = s > 0 ? hi[k] : lo[k]; p[a] = A[i]; p[b] = B[j];
      const q = round(p);
      g.v(q[0], q[1], q[2], k === 1 ? p[0] : k === 0 ? p[2] : p[0], k === 1 ? p[2] : p[1]);
    }
    const w = A.length;
    for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < w - 1; i++) {
      const v0 = base + j * w + i;
      if (s > 0) g.quad(v0, v0 + 1, v0 + w + 1, v0 + w); else g.quad(v0, v0 + w, v0 + w + 1, v0 + 1);
    }
  }
  return g;
}
/** Centred rounded box, n = quads between the corner arcs on each axis. */
export function rbox(w: number, h: number, d: number, r: number, n: number | number[] = 1, rs = 2, faces = 'xXyYzZ') {
  const m = typeof n === 'number' ? [n, n, n] : n;
  return box(ax(-w / 2, w / 2, m[0], r, rs), ax(-h / 2, h / 2, m[1], r, rs), ax(-d / 2, d / 2, m[2], r, rs), r, faces);
}

// ---------------------------------------------------------------- outlines
export function rrect(w: number, h: number, r: number, n = 4): P2[] {
  if (DETAIL > 0) n = Math.min(n, 2);
  const o: P2[] = [], rr = Math.min(r, w / 2, h / 2);
  const cs: P2[] = [[w / 2 - rr, h / 2 - rr], [-w / 2 + rr, h / 2 - rr], [-w / 2 + rr, -h / 2 + rr], [w / 2 - rr, -h / 2 + rr]];
  for (let c = 0; c < 4; c++) for (let k = 0; k <= n; k++) { const a = (c + k / n) * Math.PI / 2; o.push([cs[c][0] + rr * Math.cos(a), cs[c][1] + rr * Math.sin(a)]); }
  return o;
}
export function ellipse(rx: number, ry: number, n = 24): P2[] { if (DETAIL > 0) n = Math.max(8, n >> 1); const o: P2[] = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; o.push([rx * Math.cos(a), ry * Math.sin(a)]); } return o; }
/** A convex polygon (anticlockwise) with every corner filleted. */
export function rpoly(pts: P2[], r: number | number[], n = 4): P2[] {
  const o: P2[] = [], N = pts.length;
  if (DETAIL > 0) n = Math.min(n, 2);
  for (let i = 0; i < N; i++) {
    const A = pts[(i + N - 1) % N], B = pts[i], C = pts[(i + 1) % N], ri = typeof r === 'number' ? r : r[i];
    let d1: P2 = [A[0] - B[0], A[1] - B[1]], d2: P2 = [C[0] - B[0], C[1] - B[1]];
    const l1 = Math.hypot(d1[0], d1[1]), l2 = Math.hypot(d2[0], d2[1]);
    d1 = [d1[0] / l1, d1[1] / l1]; d2 = [d2[0] / l2, d2[1] / l2];
    const th = Math.acos(clamp(d1[0] * d2[0] + d1[1] * d2[1], -1, 1)) / 2, t = Math.min(ri / Math.tan(th), l1 / 2, l2 / 2), rr = t * Math.tan(th);
    const bis: P2 = [d1[0] + d2[0], d1[1] + d2[1]], bl = Math.hypot(bis[0], bis[1]) || 1, cc: P2 = [B[0] + (bis[0] / bl) * rr / Math.sin(th), B[1] + (bis[1] / bl) * rr / Math.sin(th)];
    const s: P2 = [B[0] + d1[0] * t, B[1] + d1[1] * t], e: P2 = [B[0] + d2[0] * t, B[1] + d2[1] * t];
    const a0 = Math.atan2(s[1] - cc[1], s[0] - cc[0]);
    let da = Math.atan2(e[1] - cc[1], e[0] - cc[0]) - a0;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    for (let k = 0; k <= n; k++) o.push([cc[0] + rr * Math.cos(a0 + (da * k) / n), cc[1] + rr * Math.sin(a0 + (da * k) / n)]);
  }
  return o;
}
/** Move a closed anticlockwise outline inwards by d (mitred). */
export function inset(o: P2[], d: number): P2[] {
  const N = o.length, out: P2[] = [];
  for (let i = 0; i < N; i++) {
    const a = o[(i + N - 1) % N], b = o[i], c = o[(i + 1) % N];
    let e1: P2 = [b[0] - a[0], b[1] - a[1]], e2: P2 = [c[0] - b[0], c[1] - b[1]];
    const l1 = Math.hypot(e1[0], e1[1]) || 1, l2 = Math.hypot(e2[0], e2[1]) || 1;
    e1 = [e1[0] / l1, e1[1] / l1]; e2 = [e2[0] / l2, e2[1] / l2];
    if (l1 < 1e-7) e1 = e2;
    if (l2 < 1e-7) e2 = e1;
    let nx = -(e1[1] + e2[1]), ny = e1[0] + e2[0];
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl; ny /= nl;
    const k = d / Math.max(0.5, nx * -e1[1] + ny * e1[0]);
    out.push([b[0] + nx * k, b[1] + ny * k]);
  }
  return out;
}

function capInto(g: G, ring: P2[], z: number, up: boolean) {
  const base = g.nv;
  for (const p of ring) g.v(p[0], p[1], z, p[0], p[1]);
  const tris = THREE.ShapeUtils.triangulateShape(ring.map((p) => new THREE.Vector2(p[0], p[1])), []);
  for (const t of tris) {
    const a = ring[t[0]], b = ring[t[1]], c = ring[t[2]];
    const ccw = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
    if (ccw === up) g.tri(base + t[0], base + t[1], base + t[2]); else g.tri(base + t[0], base + t[2], base + t[1]);
  }
}
/** Extrude an anticlockwise outline (in xy) from z0 to z1 with a rounded front edge of size `bevel`. */
export function prism(o: P2[], z0: number, z1: number, bevel = 0, capFront = true, capBack = false) {
  const g = new G(), N = o.length;
  const rings: [P2[], number][] = [[o, z0]];
  if (bevel > 0) rings.push([o, z1 - bevel], [inset(o, bevel * 0.29), z1 - bevel * 0.29], [inset(o, bevel), z1]);
  else rings.push([o, z1]);
  let per = 0;
  const acc = [0];
  for (let i = 0; i < N; i++) { per += Math.hypot(o[(i + 1) % N][0] - o[i][0], o[(i + 1) % N][1] - o[i][1]); acc.push(per); }
  for (const [ring, z] of rings) for (let i = 0; i <= N; i++) { const p = ring[i % N]; g.v(p[0], p[1], z, acc[i], z); }
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < N; i++) { const a = k * (N + 1) + i, b = a + N + 1; g.quad(a, a + 1, b + 1, b); }
  if (capFront) capInto(g, rings[rings.length - 1][0], z1, true);
  if (capBack) capInto(g, o, z0, false);
  return g;
}
/** Sweep a section ([inset from the outline, z] pairs, listed outside-bottom over the top to inside) round a
 *  closed anticlockwise outline: bezels, frames, gaskets, rims. */
export function bezel(o: P2[], section: P2[]) {
  const g = new G(), N = o.length;
  section.forEach(([d, z], k) => { const ring = d === 0 ? o : inset(o, d); for (let i = 0; i <= N; i++) { const p = ring[i % N]; g.v(p[0], p[1], z, i / N, k / (section.length - 1)); } });
  for (let k = 0; k < section.length - 1; k++) for (let i = 0; i < N; i++) { const a = k * (N + 1) + i, b = a + N + 1; g.quad(a, a + 1, b + 1, b); }
  return g;
}
/** Revolve a profile of [radius, y] pairs (listed bottom to top for an outward-facing skin) about the y axis. */
export function lathe(profile: P2[], seg = 24, arc = Math.PI * 2) {
  const g = new G(), M = profile.length;
  if (DETAIL > 0) seg = Math.max(6, seg >> 1);
  for (let k = 0; k < M; k++) for (let i = 0; i <= seg; i++) { const a = (i / seg) * arc; g.v(profile[k][0] * Math.cos(a), profile[k][1], profile[k][0] * Math.sin(a), i / seg, k / (M - 1)); }
  for (let k = 0; k < M - 1; k++) for (let i = 0; i < seg; i++) { const a = k * (seg + 1) + i, b = a + seg + 1; g.quad(a, b, b + 1, a + 1); }
  return g;
}
/** Upright cylinder with rounded rims, base at y = 0. */
export function cyl(r: number, h: number, seg = 20, bev = 0.0006) {
  return lathe([[0, 0], [r - bev, 0], [r, bev], [r, h - bev], [r - bev, h], [0, h]], seg).cr(40);
}
export function ball(r: number, seg = 16) { const p: P2[] = []; for (let k = 0; k <= seg / 2; k++) { const a = -Math.PI / 2 + (k / (seg / 2)) * Math.PI; p.push([r * Math.cos(a), r * Math.sin(a)]); } return lathe(p, seg).cr(80); }
/** Smooth path through points. */
export function path(pts: V3[], n: number, closed = false): V3[] {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), closed, 'centripetal');
  const o: V3[] = [];
  for (let i = 0; i <= n; i++) { const p = c.getPoint(i / n); o.push([p.x, p.y, p.z]); }
  return o;
}
/** Round tube along a path (radius may vary along it: t = 0..1). */
export function tube(pts: V3[], r: number | ((t: number) => number), seg = 10, caps = true, squash = 1) {
  const g = new G(), M = pts.length;
  if (DETAIL > 0) seg = Math.max(4, seg >> 1);
  const T: THREE.Vector3[] = [], P = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  for (let k = 0; k < M; k++) T.push(P[Math.min(M - 1, k + 1)].clone().sub(P[Math.max(0, k - 1)]).normalize());
  let N = new THREE.Vector3(0, 1, 0);
  if (Math.abs(T[0].y) > 0.9) N.set(1, 0, 0);
  N.sub(T[0].clone().multiplyScalar(N.dot(T[0]))).normalize();
  for (let k = 0; k < M; k++) {
    if (k > 0) { N.sub(T[k].clone().multiplyScalar(N.dot(T[k]))).normalize(); }
    const B = T[k].clone().cross(N), rr = typeof r === 'number' ? r : r(k / (M - 1));
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, c = Math.cos(a) * rr, s = Math.sin(a) * rr * squash; g.v(P[k].x + N.x * c + B.x * s, P[k].y + N.y * c + B.y * s, P[k].z + N.z * c + B.z * s, i / seg, k / (M - 1)); }
    N = N.clone();
  }
  for (let k = 0; k < M - 1; k++) for (let i = 0; i < seg; i++) { const a = k * (seg + 1) + i, b = a + seg + 1; g.quad(a, a + 1, b + 1, b); }
  if (caps) for (const [k, s] of [[0, -1], [M - 1, 1]] as const) {
    const c = g.v(P[k].x, P[k].y, P[k].z, 0.5, 0.5);
    for (let i = 0; i < seg; i++) { const a = k * (seg + 1) + i; if (s > 0) g.tri(c, a, a + 1); else g.tri(c, a + 1, a); }
  }
  return g;
}
/** Flat strip along a path; `side[i]` is the direction across it. u runs along in metres x uPer, v 0..1 across. */
export function ribbon(pts: V3[], side: V3[], w: number, uPer = 1, twoSided = false) {
  const g = new G();
  let L = 0;
  for (let k = 0; k < pts.length; k++) {
    if (k) L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1], pts[k][2] - pts[k - 1][2]);
    const s = side[k], l = Math.hypot(s[0], s[1], s[2]) || 1, h = w / 2 / l;
    g.v(pts[k][0] - s[0] * h, pts[k][1] - s[1] * h, pts[k][2] - s[2] * h, L * uPer, 0);
    g.v(pts[k][0] + s[0] * h, pts[k][1] + s[1] * h, pts[k][2] + s[2] * h, L * uPer, 1);
  }
  for (let k = 0; k < pts.length - 1; k++) { const a = k * 2; g.quad(a, a + 1, a + 3, a + 2); }
  if (twoSided) { const b = g.clone().flip(false); const off = g.nv; for (let i = 0; i < b.pos.length; i++) g.pos.push(b.pos[i]); for (let i = 0; i < b.uv.length; i++) g.uv.push(b.uv[i]); for (const i of b.idx) g.idx.push(i + off); }
  g.crease = 80;
  return g;
}
/** A rectangle facing +z, centred, with uvs filling an atlas rectangle [u0, v0, u1, v1] (v up). */
export function decal(w: number, h: number, r: number[] = [0, 0, 1, 1]) {
  const g = new G();
  g.v(-w / 2, -h / 2, 0, r[0], r[1]); g.v(w / 2, -h / 2, 0, r[2], r[1]); g.v(w / 2, h / 2, 0, r[2], r[3]); g.v(-w / 2, h / 2, 0, r[0], r[3]);
  g.quad(0, 1, 2, 3);
  return g;
}
/** Orient a mesh modelled facing +z (x right, y up) so its +z looks along `dir` and place it at `p`. */
export function face(g: G, p: V3, dir: V3, roll = 0) {
  const z = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
  const up = Math.abs(z.y) > 0.98 ? new THREE.Vector3(0, 0, -Math.sign(z.y)) : new THREE.Vector3(0, 1, 0);
  const x = up.clone().cross(z).normalize(), y = z.clone().cross(x);
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  if (roll) m.multiply(new THREE.Matrix4().makeRotationZ(roll));
  m.setPosition(p[0], p[1], p[2]);
  return g.xf(m);
}

// ---------------------------------------------------------------- textures and materials
const hasDom = typeof document !== 'undefined';
const texCache = new Map<string, THREE.CanvasTexture | null>();
export interface TexOpts { repeat?: number; srgb?: boolean; clampEdge?: boolean }
/** Canvas texture, made on first use (null when there is no DOM). `repeat` = tiles per metre of uv. */
export function tex(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, o: TexOpts = {}): THREE.CanvasTexture | null {
  if (texCache.has(key)) return texCache.get(key)!;
  let t: THREE.CanvasTexture | null = null;
  if (hasDom) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    draw(cv.getContext('2d')!, w, h);
    t = new THREE.CanvasTexture(cv);
    t.colorSpace = o.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    if (!o.clampEdge) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    if (o.repeat) t.repeat.set(o.repeat, o.repeat);
    t.anisotropy = 8;
    t.name = 'hero_int_' + key;
  }
  texCache.set(key, t);
  return t;
}
/** Tileable normal map from a height function over the unit square (h in arbitrary units; `k` = strength). */
export function normalTex(key: string, n: number, hf: (x: number, y: number) => number, k: number, repeat: number) {
  return tex(key, n, n, (c) => {
    const H = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] = hf(x / n, y / n);
    const im = c.createImageData(n, n), d = im.data;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = (H[y * n + ((x + 1) % n)] - H[y * n + ((x + n - 1) % n)]) * k, dy = (H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x]) * k;
      const l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
      d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  }, { repeat, srgb: false });
}
/** Tileable value noise, `cells` lattice cells across the unit square. */
export function tnoise(cells: number, seed: number) {
  const r = rng(seed), t = new Float32Array(cells * cells);
  for (let i = 0; i < t.length; i++) t[i] = r();
  return (x: number, y: number) => {
    const fx = (((x % 1) + 1) % 1) * cells, fy = (((y % 1) + 1) % 1) * cells, x0 = Math.floor(fx), y0 = Math.floor(fy), ux = fx - x0, uy = fy - y0;
    const sx = ux * ux * (3 - 2 * ux), sy = uy * uy * (3 - 2 * uy), x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
    return lerp(lerp(t[y0 * cells + x0], t[y0 * cells + x1], sx), lerp(t[y1 * cells + x0], t[y1 * cells + x1], sx), sy);
  };
}
const matCache = new Map<string, THREE.Material>();
/** A cabin material of its own, made once. Every one reads the baked occlusion (cabinLight.ts); `wear` adds
 *  one kind of use to it. */
export function cmat(name: string, make: () => THREE.Material, wear: Wear = ''): THREE.Material {
  let m = matCache.get(name);
  if (!m) { m = cabinHooks(make(), wear); m.name = 'hero_int_' + name; matCache.set(name, m); }
  return m;
}
/** A shared hero material with one kind of wear on it. */
export const worn = (key: MatKey, wear: Wear) => cabinMaterial(key, wear);

// ---------------------------------------------------------------- part collector
export class Kit {
  private map = new Map<string, { mat: MatKey | THREE.Material; g: G; node?: NodeKey; transparent?: boolean }>();
  constructor(public lod: 0 | 1 | 2 | 3, public prefix = 'int') { setDetail(lod); }
  get hero() { return this.lod === 0; }
  /** Grid counts scale with the level of detail. */
  n(count: number, min = 1) { return Math.max(min, Math.round(count * (this.lod === 0 ? 1 : this.lod === 1 ? 0.3 : 0.12))); }
  put(mat: MatKey | THREE.Material, g: G, node?: NodeKey, transparent = false) {
    const key = (typeof mat === 'string' ? mat : mat.name || mat.uuid) + (node ? '@' + node : '');
    let e = this.map.get(key);
    if (!e) { e = { mat, g: new G(), node, transparent }; e.g.nrm = []; this.map.set(key, e); }
    e.g.add(g);
    return this;
  }
  parts(): HeroPart[] {
    const out: HeroPart[] = [];
    for (const [key, e] of this.map) {
      if (!e.g.nt) continue;
      // shared hero materials are drawn by their cabin twins at the hero level (occluded as cabin parts); the
      // lower levels fold them into the plain material, whose vertex colour carries the same occlusion
      const p: HeroPart = { name: `${this.prefix}_${key.replace('hero_int_', '')}`, geometry: e.g.geo(), mat: typeof e.mat === 'string' && this.lod === 0 ? cabinMaterial(e.mat) : e.mat, maxLod: this.lod };
      if (e.node) { p.node = e.node; p.local = e.node === 'steeringWheel'; }
      if (e.transparent) { p.transparent = true; p.castShadow = false; }
      out.push(p);
    }
    return out;
  }
}

// ---------------------------------------------------------------- fitting to the body shell
// The cabin follows the shell by reading the skin (place.ts) instead of carrying its own copy of the body's shape.
const frames = new Map<string, Frame>();
/** Frame of the skin (left half) seen from the side at (z, y). */
export function sideF(z: number, y: number): Frame {
  const k = 's' + Math.round(z * 1e4) + ',' + Math.round(y * 1e4);
  let f = frames.get(k);
  if (!f) frames.set(k, (f = cast('side', z, y)));
  return f;
}
/** Frame of the skin (left half, x >= 0) seen from above at (x, z). */
export function topF(x: number, z: number): Frame {
  const k = 't' + Math.round(x * 1e4) + ',' + Math.round(z * 1e4);
  let f = frames.get(k);
  if (!f) frames.set(k, (f = cast('top', x, z)));
  return f;
}
/** A point `d` inside the skin at side-view position (z, y), on the left side. */
export const sideIn = (z: number, y: number, d: number): V3 => behind(sideF(z, y), d);
/** Thickness of the shell's roof lining below the roof skin. */
export const LINING = 0.032;
/** Height of the visible face of the roof lining at plan position (x, z). */
export function liningY(x: number, z: number) { const f = topF(Math.abs(x), z); return f.p[1] - LINING / Math.max(0.6, f.n[1]); }
/** Slope of the lining along the car at (x, z): dy/dz. */
export function liningSlope(x: number, z: number, h = 0.04) { return (liningY(x, z + h) - liningY(x, z - h)) / (2 * h); }

const SZ0 = -2.15, SNZ = 72, SY0 = 0.2, SNY = 25, SD = 0.05;
let sideTab: Float32Array | null = null;
function sideTable() {
  if (sideTab) return sideTab;
  const t = new Float32Array(SNZ * SNY), ok = new Uint8Array(SNZ * SNY);
  for (let j = 0; j < SNY; j++) for (let i = 0; i < SNZ; i++) {
    const z = SZ0 + i * SD, y = SY0 + j * SD, f = cast('side', z, y);
    t[j * SNZ + i] = f.p[0];
    ok[j * SNZ + i] = Math.abs(f.p[2] - z) + Math.abs(f.p[1] - y) < 0.004 ? 1 : 0;
  }
  // where the skin is open (wheel arches, above the roof) carry the nearest real value along the car, then up
  for (let j = 0; j < SNY; j++) for (let i = 0; i < SNZ; i++) {
    if (ok[j * SNZ + i]) continue;
    let best = -1, bd = 1e9;
    for (let q = 0; q < SNZ; q++) if (ok[j * SNZ + q] && Math.abs(q - i) < bd) { bd = Math.abs(q - i); best = j * SNZ + q; }
    if (best < 0) for (let q = 0; q < SNY; q++) if (ok[q * SNZ + i] && Math.abs(q - j) < bd) { bd = Math.abs(q - j); best = q * SNZ + i; }
    t[j * SNZ + i] = best >= 0 ? t[best] : 0.86;
  }
  return (sideTab = t);
}
/** Half-width of the body skin at side-view position (z, y) (a table of the skin, 5 cm pitch). */
export function skinX(z: number, y: number) {
  const t = sideTable(), fz = clamp((z - SZ0) / SD, 0, SNZ - 1.001), fy = clamp((y - SY0) / SD, 0, SNY - 1.001), i = Math.floor(fz), j = Math.floor(fy), a = fz - i, b = fy - j;
  return lerp(lerp(t[j * SNZ + i], t[j * SNZ + i + 1], a), lerp(t[(j + 1) * SNZ + i], t[(j + 1) * SNZ + i + 1], a), b);
}
/** How far the shell's door cards stand in from the skin, by height (the same relief shell.ts gives them). */
export function cardDepth(y: number) {
  const arm = sstep(0.6, 0.66, y) * (1 - sstep(0.71, 0.75, y)), upper = sstep(0.74, 0.9, y), pocket = (1 - sstep(0.36, 0.44, y)) * 0.6;
  return 0.085 + 0.055 * arm + 0.012 * upper + 0.03 * pocket;
}
/** Inboard face of the cabin's side wall at (z, y), left side: the door cards, and ahead of the front door the hinge pillar. */
export function cabinX(z: number, y: number) { return skinX(z, y) - lerp(cardDepth(y), 0.04, sstep(0.97, 1.07, z)); }
const lineZ = (pts: number[][]) => { const q = pts.map((p) => [p[1], p[0]]).sort((a, b) => a[0] - b[0]); return (y: number) => { for (let i = 0; i < q.length - 1; i++) if (y <= q[i + 1][0]) { const f = clamp((y - q[i][0]) / (q[i + 1][0] - q[i][0])); return lerp(q[i][1], q[i + 1][1], f); } return q[q.length - 1][1]; }; };
/** The shell's door cuts in side view: z of the cut at height y (front edge of the front door, B line, rear edge of the rear door). */
export const doorFrontZ = lineZ(LINES.doorFront as number[][]), doorBZ = lineZ(LINES.doorB as number[][]), doorRearZ = lineZ(LINES.doorRear as number[][]);
/** A point `d` inside the body side at (z, y); where the skin is open (wheel arches) the body's width is carried across. */
export function sidePt(z: number, y: number, d: number): V3 {
  const f = sideF(z, y);
  if (Math.abs(f.p[2] - z) + Math.abs(f.p[1] - y) > 0.006) return [skinX(z, y) - d, y, z];
  return behind(f, d);
}
/** Depth of the fixed side trims (pillars, quarters) inside the skin: level with the door cards below the belt, slim above it. */
export const trimDepth = (y: number) => lerp(0.075 + 0.018 * (1 - sstep(0.36, 0.44, y)), 0.062, sstep(0.9, 1.02, y));
/** Top of the luggage cover behind the rear seat, rising to the foot of the backlight. */
export const shelfTop = (z: number) => 0.972 + 0.15 * sstep(-1.5, -1.98, z);
/** Height of the inside face of the windscreen glass at plan position (x, z). */
export function screenIn(x: number, z: number) { const f = topF(Math.abs(x), z); return f.p[1] - 0.0056 / Math.max(0.6, f.n[1]); }
let footTab: number[][] | null = null;
/** Foot of the windscreen glass at half-width x: [z, y]. Past the glass corner it carries on along the pillar base. */
export function screenFoot(x: number): P2 {
  if (!footTab) {
    const net = priusSkin();
    footTab = [];
    for (let k = 0; k <= 12; k++) { const p = net.at(ROW.FK + 0.62, (3 * k) / 12); footTab.push([Math.abs(p[0]), p[2], p[1]]); }
    for (let k = 1; k <= 4; k++) { const p = net.at(ROW.FK + 0.62 + 0.16 * (k / 4), 3 + 0.62 * (k / 4)); footTab.push([p[0], p[2], p[1]]); }
  }
  const a = Math.abs(x), t = footTab;
  for (let i = 0; i < t.length - 1; i++) if (a <= t[i + 1][0]) { const f = clamp((a - t[i][0]) / (t[i + 1][0] - t[i][0] || 1)); return [lerp(t[i][1], t[i + 1][1], f), lerp(t[i][2], t[i + 1][2], f)]; }
  const e = t[t.length - 1];
  return [e[1], e[2]];
}

// ---------------------------------------------------------------- upholstery materials
const weaveH = (x: number, y: number) => {
  const u = x * 64, v = y * 64, fu = u - Math.floor(u), fv = v - Math.floor(v);
  const over = (Math.floor(u) + Math.floor(v)) % 2 === 0;
  return over ? Math.sin(Math.PI * fu) * (0.55 + 0.45 * Math.sin(Math.PI * fv)) : Math.sin(Math.PI * fv) * (0.55 + 0.45 * Math.sin(Math.PI * fu)) * 0.9;
};
/** Cloth colour: a plain weave; `fleck` is the thread-to-thread variation, `dash` the strength of the pale
 *  diagonal dashes woven into the centre panels (read off the photographs of the S grade's cloth). */
function weaveColour(key: string, base: [number, number, number], fleck: number, seed: number, dash = 0) {
  return tex(key, 512, 512, (c, w) => {
    const im = c.createImageData(w, w), d = im.data, r = rng(seed), n1 = tnoise(8, seed + 1), gate = tnoise(24, seed + 2);
    const tu = new Float32Array(64), tv = new Float32Array(64);
    for (let i = 0; i < 64; i++) { tu[i] = (r() - 0.5) * fleck; tv[i] = (r() - 0.5) * fleck; }
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const u = (x / w) * 64, v = (y / w) * 64, iu = Math.floor(u), iv = Math.floor(v), over = (iu + iv) % 2 === 0;
      const h = weaveH(x / w, y / w), t = over ? tu[iv] : tv[iu];
      let k = (0.62 + 0.5 * h) * (1 + t) * (0.93 + 0.14 * n1(x / w, y / w)) + (r() - 0.5) * 0.06;
      if (dash > 0) {
        // seven dashed lines to the tile, running up to the right; each is a broken run of paler thread
        const a = ((x + y) / w) * 7, f = Math.abs(a - Math.round(a)), along = (x - y) / w, line = ((Math.round(a) % 7) + 7) % 7;
        const on = gate(along + line * 0.37, line / 7 + 0.02) > 0.42 ? 1 : 0;
        k *= 1 + dash * on * Math.max(0, 1 - f / 0.085) * (0.6 + 0.4 * h);
      }
      const i = (y * w + x) * 4;
      d[i] = clamp(base[0] * k, 0, 255); d[i + 1] = clamp(base[1] * k, 0, 255); d[i + 2] = clamp(base[2] * k, 0, 255); d[i + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  }, { repeat: 1 / 0.05 });
}
const weaveNormal = () => normalTex('weaveN', 512, weaveH, 2.2, 1 / 0.05);
/** Centre panels of the seats: charcoal cloth with pale diagonal dashes. */
export const mFabricInsert = () => cmat('fabricInsert', () => new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: weaveColour('weaveInsert', [40, 42, 46], 0.3, 11, 0.9), normalMap: weaveNormal(), normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.96, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color('#6a7079') }));
/** Bolsters and outer panels: plain cloth, near black; polished where the driver slides across it. */
export const mFabricBolster = () => cmat('fabricBolster', () => new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: weaveColour('weaveBolster', [25, 26, 29], 0.16, 12), normalMap: weaveNormal(), normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.95, sheen: 0.3, sheenRoughness: 0.65, sheenColor: new THREE.Color('#4c5057') }), 'polish');
/** Thread: a row of stitches on a strip (alpha-tested). u counts stitches. */
export const mStitch = (dark = false) => cmat(dark ? 'stitchDark' : 'stitch', () => new THREE.MeshStandardMaterial({
  color: dark ? '#3a3c40' : '#9a9da2', roughness: 0.85, alphaTest: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  map: tex('stitch', 64, 32, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#fff'; c.beginPath(); c.roundRect(7, 9, w - 14, h - 18, 7); c.fill();
    c.strokeStyle = 'rgba(120,120,120,1)'; c.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(10 + i * 6, 10); c.lineTo(13 + i * 6, h - 10); c.stroke(); }
  }, {}),
}));
const mBelt = () => cmat('belt', () => new THREE.MeshStandardMaterial({
  color: '#ffffff', roughness: 0.75, side: THREE.DoubleSide,
  map: tex('beltC', 64, 64, (c, w) => {
    c.fillStyle = '#1c1d20'; c.fillRect(0, 0, w, w);
    for (let y = 0; y < w; y += 4) for (let x = 0; x < w; x += 8) { c.fillStyle = (x / 8 + y / 4) % 2 ? '#26282c' : '#131416'; c.fillRect(x + ((y / 4) % 2) * 4, y, 6, 3); }
    c.fillStyle = '#0c0c0d'; c.fillRect(0, 0, w, 3); c.fillRect(0, w - 3, w, 3);
  }, {}),
  normalMap: normalTex('beltN', 64, (x, y) => Math.sin(x * Math.PI * 16 + Math.floor(y * 16) * Math.PI) * 0.5 + Math.sin(y * Math.PI * 32) * 0.5, 1.2, 1),
}));

// ---------------------------------------------------------------- seats
/** Stitch rows either side of a seam: the seam path is given before warping; W is the upholstery's warp. */
function seamStitch(k: Kit, W: (p: V3) => V3, pts: V3[], up: V3, off = 0.0055, lift = 0.0009, dark = false) {
  if (!k.hero) return;
  for (const s of [-1, 1]) {
    const P: V3[] = [], S: V3[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const sd: V3 = [up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]];
      const l = Math.hypot(sd[0], sd[1], sd[2]) || 1;
      const q: V3 = [pts[i][0] + (sd[0] / l) * off * s + up[0] * lift, pts[i][1] + (sd[1] / l) * off * s + up[1] * lift, pts[i][2] + (sd[2] / l) * off * s + up[2] * lift];
      const e = 0.0015, p0 = W([q[0] - (sd[0] / l) * e, q[1] - (sd[1] / l) * e, q[2] - (sd[2] / l) * e]), p1 = W([q[0] + (sd[0] / l) * e, q[1] + (sd[1] / l) * e, q[2] + (sd[2] / l) * e]);
      P.push(W(q)); S.push([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]);
    }
    k.put(mStitch(dark), ribbon(P, S, 0.0022, 1 / 0.0042).uvMul(1, 1));
  }
}
const line = (a: V3, b: V3, n: number): V3[] => { const o: V3[] = []; for (let i = 0; i <= n; i++) o.push([lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n), lerp(a[2], b[2], i / n)]); return o; };

/** Headrest on two chrome posts with guide collars, in a frame whose origin is the top of the backrest. */
function headrest(k: Kit, M: THREE.Matrix4, w: number, h: number, post = 0.085, withPosts = true) {
  const pad = box(ax(-w / 2, w / 2, k.n(6, 2), 0.05, k.hero ? 3 : 2), ax(0, h, k.n(4, 2), 0.05, k.hero ? 3 : 2), ax(-0.062, 0.058, k.n(2, 1), 0.05, k.hero ? 3 : 2), 0.05);
  const W = (p: V3): V3 => {
    const fy = (p[1] - h / 2) / (h / 2), fx = p[0] / (w / 2);
    let z = p[2] + (p[2] > 0 ? 0.012 * (1 - fx * fx) * (1 - 0.5 * fy * fy) : 0) + 0.02 * (p[1] / h);
    z -= p[2] > 0.02 ? 0.0035 * bump(p[1], h * 0.5, 0.004) * sstep(w / 2 - 0.02, w / 2 - 0.05, Math.abs(p[0])) : 0;
    return [p[0] * (1 - 0.08 * sstep(0.3, 1, fy) - 0.06 * sstep(-0.2, -1, fy)), p[1], z];
  };
  pad.paint((c) => (c[2] > 0.04 && Math.abs(c[0]) < w / 2 - 0.045 && c[1] > 0.035 && c[1] < h - 0.035 ? 1 : 0)).warp(W);
  const up = new THREE.Matrix4().makeTranslation(0, post, 0);
  k.put(mFabricBolster(), pad.part(0).xf(up).xf(M));
  k.put(mFabricInsert(), pad.part(1).xf(up).xf(M));
  if (!withPosts || k.lod > 1) return;
  for (const s of [-1, 1]) {
    k.put('chrome', cyl(0.0055, post + 0.05, k.hero ? 12 : 6).at(s * w * 0.26, -0.02, -0.005).xf(M));
    if (k.hero) {
      k.put('blackGrain', lathe([[0.006, 0], [0.0135, 0], [0.015, 0.002], [0.015, 0.007], [0.012, 0.011], [0.0062, 0.012]], 16).at(s * w * 0.26, -0.001, -0.005).xf(M));
      if (s < 0) k.put('blackSatin', rbox(0.012, 0.006, 0.008, 0.002).at(s * w * 0.26 - 0.016, 0.005, -0.005).xf(M));
    }
  }
}

/** One front seat. Local frame: origin at the hip point, +z forward. `outer` = -1 when the door is on -x. */
function frontSeat(k: Kit, hip: V3, outer: number, worn: boolean) {
  const hero = k.hero, rs = hero ? 3 : 2;
  const place = new THREE.Matrix4().makeTranslation(hip[0], hip[1], hip[2]);
  const put = (m: MatKey | THREE.Material, g: G) => k.put(m, g.xf(place));
  // ---- cushion
  const SX = 0.158, cw = 0.255;
  const cush = box(
    ax(-cw, cw, k.n(8, 3), 0.05, rs, hero ? [[-SX, 0.012, 5], [SX, 0.012, 5]] : []),
    ax(-0.225, -0.088, k.n(2, 1), 0.05, 2),
    ax(-0.13, 0.4, k.n(11, 4), 0.05, rs, hero ? [[0.0, 0.008, 4], [0.165, 0.008, 4]] : []), 0.05, 'xXYzZ');
  const WC = (p: V3): V3 => {
    const axx = Math.abs(p[0]), t = sstep(-0.2, -0.1, p[1]);
    const b = sstep(SX - 0.01, 0.235, axx), ins = 1 - sstep(SX - 0.004, SX + 0.004, axx);
    let y = p[1];
    y += 0.046 * b * t * (1 - 0.55 * sstep(0.2, 0.4, p[2])) * (1 - 0.4 * sstep(-0.02, -0.13, p[2]));
    y += 0.022 * sstep(0.08, 0.36, p[2]) * t * (1 - 0.3 * b);
    y -= 0.010 * ins * bump(p[2], 0.02, 0.16) * t;
    y -= 0.0075 * bump(axx, SX, 0.0058) * t * sstep(0.395, 0.36, p[2]);
    y -= 0.0045 * ins * (bump(p[2], 0.0, 0.005) + bump(p[2], 0.165, 0.005)) * t;
    // pillowing between the pleats
    y += 0.003 * ins * t * (Math.abs(Math.sin(((p[2] + 0.165) / 0.165) * Math.PI)) - 0.5) * sstep(-0.13, -0.08, p[2]) * sstep(0.36, 0.3, p[2]);
    if (worn) {
      y -= 0.007 * t * Math.exp(-((p[0] * p[0]) + (p[2] - 0.06) * (p[2] - 0.06)) / 0.02);
      const ob = sstep(SX + 0.01, SX + 0.05, p[0] * outer) * sstep(-0.06, 0.0, p[2]) * sstep(0.24, 0.16, p[2]);
      y -= 0.0028 * ob * t * (Math.sin(p[2] * 150 + p[0] * 60) + 0.6 * Math.sin(p[2] * 263 + 1.3));
      y -= 0.008 * sstep(SX + 0.02, 0.24, p[0] * outer) * t * bump(p[2], 0.1, 0.12);
    }
    const x = p[0] * (1 + 0.03 * sstep(0.1, 0.4, p[2]) - 0.05 * sstep(-0.05, -0.13, p[2]));
    return [x, y, p[2] - 0.012 * sstep(-0.12, -0.22, p[1]) * sstep(0.3, 0.4, p[2])];
  };
  cush.paint((c) => (c[1] > -0.0885 && Math.abs(c[0]) < SX && c[2] < 0.345 ? 1 : 0)).warp(WC);
  put(mFabricBolster(), cush.part(0));
  put(mFabricInsert(), cush.part(1));
  const stitchC: Kit = { ...k, put: (m: MatKey | THREE.Material, g: G) => { k.put(m, g.xf(place)); return k; } } as unknown as Kit;
  Object.setPrototypeOf(stitchC, Kit.prototype);
  for (const s of [-1, 1]) seamStitch(stitchC, WC, line([s * SX, -0.088, -0.07], [s * SX, -0.088, 0.345], 30), [0, 1, 0]);
  seamStitch(stitchC, WC, line([-SX + 0.01, -0.088, 0.345], [SX - 0.01, -0.088, 0.345], 20), [0, 1, 0], 0.004);
  // ---- backrest (modelled upright with its front face at z = 0, then reclined about the hinge)
  const BX = 0.15, bw = 0.25, BH = 0.6, rec = 0.4;
  const back = box(
    ax(-bw, bw, k.n(8, 3), 0.045, rs, hero ? [[-BX, 0.012, 5], [BX, 0.012, 5]] : []),
    ax(-0.07, BH, k.n(12, 4), 0.045, rs, hero ? [[0.13, 0.008, 4], [0.29, 0.008, 4], [0.45, 0.008, 4]] : []),
    ax(-0.125, 0, k.n(2, 1), 0.045, 2), 0.045);
  const RB = new THREE.Matrix4().makeTranslation(0, -0.055, -0.118).multiply(new THREE.Matrix4().makeRotationX(-rec));
  const tv = new THREE.Vector3();
  const WB0 = (p: V3): V3 => {
    const axx = Math.abs(p[0]), f = sstep(-0.09, -0.02, p[2]), hy = p[1] / BH;
    const sh = sstep(0.55, 1.0, hy);
    const b = sstep(BX - 0.01, 0.23, axx), ins = 1 - sstep(BX - 0.004, BX + 0.004, axx);
    let z = p[2];
    z += 0.072 * b * f * (0.3 + 0.7 * bump(hy, 0.3, 0.4)) * (1 - 0.6 * sh);
    z += 0.012 * ins * f * bump(hy, 0.22, 0.2) - 0.008 * ins * f * bump(hy, 0.62, 0.25);
    z -= 0.0075 * bump(axx, BX, 0.0058) * f * sstep(BH - 0.045, BH - 0.075, p[1]) * sstep(-0.06, -0.03, p[1]);
    z -= 0.0045 * ins * f * (bump(p[1], 0.13, 0.005) + bump(p[1], 0.29, 0.005) + bump(p[1], 0.45, 0.005));
    z += 0.003 * ins * f * (Math.abs(Math.sin(((p[1] - 0.13) / 0.16) * Math.PI)) - 0.5) * sstep(0.0, 0.06, p[1]) * sstep(BH - 0.05, BH - 0.1, p[1]);
    if (worn) z -= 0.0022 * sstep(BX + 0.01, BX + 0.05, p[0] * outer) * f * bump(hy, 0.25, 0.14) * (Math.sin(p[1] * 170 + 0.7) + 0.5 * Math.sin(p[1] * 290));
    // back shell bulge and shoulder taper
    z -= 0.018 * (1 - f) * (1 - (p[0] / bw) * (p[0] / bw)) * sstep(BH, BH - 0.2, p[1]);
    const x = p[0] * (1 - 0.2 * sh * sh - 0.06 * sstep(0.05, -0.07, p[1]) + 0.03 * bump(hy, 0.7, 0.12));
    return [x, p[1] - 0.035 * sh * (p[0] / bw) * (p[0] / bw), z * (1 - 0.3 * sh) - 0.02 * sh * sh];
  };
  const WB = (p: V3): V3 => { const q = WB0(p); tv.set(q[0], q[1], q[2]).applyMatrix4(RB); return [tv.x, tv.y, tv.z]; };
  back.paint((c) => (c[2] > -0.0005 && Math.abs(c[0]) < BX && c[1] < BH - 0.06 && c[1] > -0.04 ? 1 : c[2] < -0.1245 && c[1] < 0.3 ? 2 : 0)).warp(WB);
  put(mFabricBolster(), back.part(0));
  put(mFabricInsert(), back.part(1));
  put('blackGrain', back.part(2));
  for (const s of [-1, 1]) seamStitch(stitchC, WB, line([s * BX, -0.035, 0], [s * BX, BH - 0.062, 0], 36), [0, 0, 1]);
  seamStitch(stitchC, WB, line([-BX + 0.01, BH - 0.06, 0], [BX - 0.01, BH - 0.06, 0], 16), [0, 0, 1], 0.004);
  // map pocket on the back
  if (k.lod <= 1) {
    const pocket = box(ax(-0.19, 0.19, k.n(8, 2), 0.012, 2), ax(0.02, 0.27, k.n(6, 2), 0.012, 2), ax(-0.139, -0.122, 1, 0.006, 1), 0.008, 'xXyYz');
    pocket.warp((p) => WB([p[0], p[1], p[2] - 0.012 * (1 - (p[0] / 0.19) ** 2) * sstep(0.02, 0.2, p[1]) * (p[2] < -0.13 ? 1 : 0.3)]));
    put('fabricDark', pocket);
    if (hero) {
      const hem: V3[] = [];
      for (let i = 0; i <= 24; i++) { const x = lerp(-0.19, 0.19, i / 24); hem.push(WB([x, 0.27, -0.139 - 0.012 * (1 - (x / 0.19) ** 2)])); }
      put('blackSatin', tube(hem, 0.004, 6));
    }
  }
  headrest(k, new THREE.Matrix4().copy(place).multiply(RB).multiply(new THREE.Matrix4().makeTranslation(0, BH - 0.005, -0.07)).multiply(new THREE.Matrix4().makeRotationX(0.2)), 0.265, 0.185);
  if (k.lod > 1) return;
  // ---- plastic side shields
  for (const s of [outer, -outer]) {
    const isOuter = s === outer;
    const sh = box(ax(-0.016, 0.016, 1, 0.012, 2), ax(-0.245, -0.14, k.n(3, 1), 0.012, 2), ax(-0.2, isOuter ? 0.36 : 0.2, k.n(9, 3), 0.012, 2), 0.012);
    sh.warp((p) => {
      const rise = (isOuter ? 1 : 0.35) * sstep(0.0, -0.17, p[2]) * sstep(-0.24, -0.14, p[1]);
      return [p[0] + s * (0.272 + 0.006 * sstep(-0.245, -0.15, p[1])), p[1] + 0.12 * rise - 0.03 * sstep(0.2, 0.36, p[2]) * sstep(-0.24, -0.14, p[1]), p[2]];
    });
    put('blackGrain', sh);
    // recliner pivot cap
    put('blackSatin', lathe([[0.0, 0.0], [0.03, 0.0], [0.032, 0.002], [0.03, 0.006], [0.0, 0.008]], k.n(24, 8)).rz(-s * Math.PI / 2).at(s * 0.288, -0.07, -0.125));
    if (isOuter && hero) {
      // height pump lever, recline lever
      const lever = box(ax(-0.007, 0.007, 1, 0.006, 2), ax(-0.014, 0.014, 2, 0.01, 2), ax(-0.085, 0.085, 6, 0.012, 2), 0.01).warp((p) => [p[0] + 0.004 * bump(p[2], 0.06, 0.03), p[1] + 0.012 * sstep(-0.02, 0.085, p[2]), p[2]]);
      put('blackSatin', lever.at(s * 0.298, -0.185, 0.15));
      const rl = box(ax(-0.006, 0.006, 1, 0.005, 2), ax(-0.011, 0.011, 1, 0.008, 2), ax(-0.05, 0.05, 4, 0.01, 2), 0.008).rx(-0.5);
      put('blackSatin', rl.at(s * 0.296, -0.15, -0.07));
    }
  }
  // ---- seat pan, rails, brackets
  put('blackGrain', rbox(0.44, 0.035, 0.46, 0.012, 1, 1).at(0, -0.238, 0.12));
  for (const s of [-1, 1]) {
    const railY = DRIVE.floorY - hip[1] + 0.016;
    put('steelDark', rbox(0.034, 0.026, 0.66, 0.004, 1, 1).at(s * 0.21, railY, 0.08));
    put('steelDark', rbox(0.022, 0.018, 0.5, 0.003, 1, 1).at(s * 0.21, railY + 0.02, 0.1));
    put('blackGrain', rbox(0.04, 0.03, 0.03, 0.008, 1, 2).at(s * 0.21, railY, 0.415));
    put('blackGrain', rbox(0.04, 0.03, 0.03, 0.008, 1, 2).at(s * 0.21, railY, -0.255));
    if (hero) for (const z of [0.385, -0.225]) {
      put('zinc', lathe([[0, 0], [0.011, 0], [0.011, 0.002], [0.0075, 0.002], [0.0075, 0.008], [0.006, 0.0095], [0, 0.0095]], 6).cr(20).at(s * 0.21, railY + 0.013, z));
    }
  }
  if (hero) put('steelDark', tube(path([[-0.2, -0.243, 0.37], [-0.1, -0.235, 0.395], [0.1, -0.235, 0.395], [0.2, -0.243, 0.37]], 16), 0.006, 8));
}

/** Seat-belt buckle on its stalk; local frame: the tongue enters from +y. */
function buckle(k: Kit, M: THREE.Matrix4, stalk = 0.09) {
  const body = box(ax(-0.024, 0.024, 2, 0.007, 2), ax(-0.062, 0, 3, 0.007, 2), ax(-0.0135, 0.0135, 1, 0.007, 2), 0.007).warp((p) => [p[0] * (1 - 0.18 * sstep(-0.03, -0.062, p[1])), p[1], p[2] * (1 - 0.2 * sstep(-0.03, -0.062, p[1]))]);
  k.put('blackSatin', body.xf(M));
  k.put(cmat('buckleRed', () => new THREE.MeshPhysicalMaterial({ color: '#c0161a', roughness: 0.4 })), rbox(0.03, 0.006, 0.014, 0.003, 1, 2).at(0.003, 0.0015, 0.001).xf(M));
  if (k.hero) k.put('blackGloss', rbox(0.03, 0.002, 0.005, 0.0008, 1, 1).at(0, 0.0012, -0.009).xf(M));
  if (stalk > 0) k.put('blackGrain', box(ax(-0.013, 0.013, 1, 0.004, 1), ax(-0.062 - stalk, -0.058, 2, 0.004, 1), ax(-0.006, 0.006, 1, 0.004, 1), 0.004).xf(M));
}

/** Latch plate (tongue) on webbing: local frame, webbing runs along y, plate faces +z. */
function tongue(k: Kit, M: THREE.Matrix4) {
  const plate = prism(rpoly([[-0.012, -0.05], [0.012, -0.05], [0.014, -0.012], [-0.014, -0.012]], 0.003, 3), -0.0012, 0.0012, 0.0004, true, true);
  k.put('chrome', plate.xf(M));
  k.put('blackSatin', box(ax(-0.031, 0.031, 2, 0.006, 2), ax(-0.016, 0.02, 2, 0.006, 2), ax(-0.006, 0.007, 1, 0.005, 2), 0.006).xf(M));
  k.put('steelDark', rbox(0.013, 0.014, 0.0026, 0.001, 1, 1).at(0, -0.036, 0).xf(M));
}

function belts(k: Kit) {
  if (k.lod > 1) return;
  const hero = k.hero;
  for (const s of [-1, 1]) {
    // front: B-pillar loop down to the sill anchor, stowed flat against the pillar trim
    const bp = (y: number, dz = 0, off = 0.004): V3 => { const z = doorBZ(y) - 0.006 + dz, q = sidePt(z, y, trimDepth(y) + off); return [s * q[0], y, z]; };
    const top = bp(1.15), x = top[0], pts = path([top, bp(0.9), bp(0.62), bp(0.4), bp(0.335)], k.n(28, 6));
    k.put(mBelt(), ribbon(pts, pts.map(() => [0, 0, 1] as V3), 0.047, 1 / 0.047));
    if (hero) {
      // height adjuster loop: bolt cover, steel loop with plastic slot liner
      const a = bp(1.2, 0, -0.004), l = bp(1.146, 0, 0.008), u = bp(1.175, 0, 0.006), lo = bp(0.335, 0, -0.004);
      k.put('blackGrain', rbox(0.014, 0.06, 0.05, 0.008, 1, 2).at(a[0], a[1], a[2]));
      k.put('satinMetal', tube(path([[u[0], 1.175, u[2] - 0.028], [l[0], 1.146, l[2] - 0.03], [l[0], 1.14, l[2]], [l[0], 1.146, l[2] + 0.03], [u[0], 1.175, u[2] + 0.028]], 16), 0.0042, 8));
      k.put('blackSatin', tube([[l[0], 1.141, l[2] - 0.027], [l[0], 1.141, l[2] + 0.027]], 0.0062, 8));
      k.put('blackGrain', rbox(0.016, 0.05, 0.04, 0.007, 1, 2).at(lo[0], 0.335, lo[2]));
      k.put('zinc', lathe([[0, 0], [0.009, 0], [0.009, 0.004], [0, 0.005]], 6).cr(20).rz(s * Math.PI / 2).at(lo[0] - s * 0.008, 0.335, lo[2]));
    }
    void x;
    { const t = bp(0.83, 0, 0.006); tongue(k, new THREE.Matrix4().makeTranslation(t[0], 0.83, t[2]).multiply(new THREE.Matrix4().makeRotationY(-s * Math.PI / 2))); }
    // front buckles beside the console
    const bx = s * 0.107;
    buckle(k, new THREE.Matrix4().makeTranslation(bx, 0.478, -0.235).multiply(new THREE.Matrix4().makeRotationX(0.45)).multiply(new THREE.Matrix4().makeRotationY(s * 0.3)), 0.12);
    // rear outer belts: from the shelf corner over the seatback shoulder down to the cushion gap
    const rp = path([[s * 0.6, 1.0, -1.53], [s * 0.585, 0.975, -1.462], [s * 0.58, 0.8, -1.365], [s * 0.585, 0.56, -1.245], [s * 0.6, 0.44, -1.195]], k.n(30, 6));
    const rs: V3[] = rp.map(() => [1, 0, 0] as V3);
    k.put(mBelt(), ribbon(rp.map((p, i) => [p[0], p[1] + 0.003, p[2] + 0.004 + (i === 0 ? -0.004 : 0)] as V3), rs, 0.047, 1 / 0.047));
    tongue(k, new THREE.Matrix4().makeTranslation(s * 0.582, 0.74, -1.329).multiply(new THREE.Matrix4().makeRotationX(-0.5)));
    if (hero) k.put('blackGrain', rbox(0.075, 0.012, 0.03, 0.005, 1, 2).at(s * 0.6, 0.999, -1.535));
    // rear buckles in the cushion gap
    buckle(k, new THREE.Matrix4().makeTranslation(s * 0.155, 0.462, -1.17).multiply(new THREE.Matrix4().makeRotationX(-0.25)), 0.03);
  }
  buckle(k, new THREE.Matrix4().makeTranslation(-0.095, 0.462, -1.17).multiply(new THREE.Matrix4().makeRotationX(-0.25)), 0.03);
}

/** Rear bench: one cushion, 60/40 split backrest, three head restraints, armrest outline, anchor slots. */
function rearBench(k: Kit) {
  const hero = k.hero, rs = hero ? 3 : 2;
  // the bench fills the cabin at the shoulders and narrows between the wheel housings toward its rear edge
  const HW = 0.7, S1 = 0.175, S2 = 0.585, NARROW = 0.075;
  const dz = (c: number): number[] => [c, 0.011, 4];
  const cush = box(
    ax(-HW, HW, k.n(13, 6), 0.05, rs, hero ? [dz(-S2), dz(-S1), dz(S1), dz(S2)] : []),
    ax(0.255, 0.415, k.n(2, 1), 0.05, 2),
    ax(-1.22, -0.66, k.n(10, 4), 0.05, rs, hero ? [[-0.96, 0.008, 4]] : []), 0.05, 'xXYzZ');
  const WC = (p: V3): V3 => {
    const axx = Math.abs(p[0]), t = sstep(0.3, 0.4, p[1]);
    const seat = bump(axx, 0.36, 0.17), ins = sstep(S1 - 0.004, S1 + 0.004, axx) * (1 - sstep(S2 - 0.004, S2 + 0.004, axx));
    let y = p[1];
    y -= 0.016 * seat * t * bump(p[2], -1.0, 0.22);
    y += 0.02 * sstep(S2, HW, axx) * t + 0.008 * (1 - sstep(0.0, S1, axx)) * t;
    y += 0.024 * sstep(-0.95, -0.68, p[2]) * t;
    y -= 0.007 * (bump(axx, S1, 0.0058) + bump(axx, S2, 0.0058)) * t * sstep(-0.665, -0.7, p[2]);
    y -= 0.0045 * ins * bump(p[2], -0.96, 0.005) * t;
    y += 0.003 * ins * t * (Math.abs(Math.sin(((p[2] + 0.96) / 0.26) * Math.PI)) - 0.5) * sstep(-0.7, -0.76, p[2]);
    return [p[0] * (1 - NARROW * sstep(-0.88, -1.04, p[2])), y, p[2] + 0.02 * sstep(0.4, 0.26, p[1]) * sstep(-0.75, -0.66, p[2])];
  };
  cush.paint((c) => (c[1] > 0.4145 && Math.abs(c[0]) > S1 && Math.abs(c[0]) < S2 && c[2] < -0.705 ? 1 : 0)).warp(WC);
  k.put(mFabricBolster(), cush.part(0));
  k.put(mFabricInsert(), cush.part(1));
  for (const s of [-1, 1]) for (const sx of [S1, S2]) seamStitch(k, WC, line([s * sx, 0.415, -1.16], [s * sx, 0.415, -0.705], 30), [0, 1, 0]);
  // backrest, modelled upright (front face z = 0), then reclined
  const BH = 0.62, rec = 0.47, SPLIT = -0.215, AW = 0.125;
  const back = box(
    ax(-HW, HW, k.n(14, 6), 0.045, rs, hero ? [dz(-S2), dz(S2), dz(SPLIT), [-AW, 0.01, 5], [AW, 0.01, 5]] : []),
    ax(0, BH, k.n(10, 4), 0.045, rs, hero ? [[0.15, 0.008, 4], [0.36, 0.008, 4], [0.48, 0.008, 4]] : []),
    ax(-0.12, 0, k.n(2, 1), 0.045, 2), 0.045);
  const RB = new THREE.Matrix4().makeTranslation(0, 0.4, -1.175).multiply(new THREE.Matrix4().makeRotationX(-rec));
  const tv = new THREE.Vector3();
  const WB = (p: V3): V3 => {
    const axx = Math.abs(p[0]), f = sstep(-0.08, -0.02, p[2]);
    const seatIn = sstep(AW - 0.004, AW + 0.004, axx) * (1 - sstep(S2 - 0.004, S2 + 0.004, axx));
    let z = p[2];
    z += 0.03 * sstep(S2 - 0.02, HW, axx) * f * sstep(BH, BH - 0.25, p[1]);
    z -= 0.012 * bump(axx, 0.345, 0.15) * f * bump(p[1], 0.36, 0.2);
    z += 0.012 * bump(axx, 0.345, 0.2) * f * bump(p[1], 0.14, 0.1);
    z -= 0.007 * bump(axx, S2, 0.0058) * f * sstep(BH - 0.04, BH - 0.07, p[1]);
    // armrest outline and the 60/40 split
    const inArm = p[1] > 0.13 && p[1] < 0.5;
    z -= 0.006 * f * (bump(axx, AW, 0.005) * sstep(0.12, 0.15, p[1]) * sstep(0.5, 0.47, p[1]) + (axx < AW ? bump(p[1], 0.15, 0.005) + bump(p[1], 0.48, 0.005) : 0));
    if (inArm && axx < AW) z += 0.004 * f;
    z -= 0.014 * bump(p[0], SPLIT, 0.0045) * (0.4 + 0.6 * f);
    z -= 0.0045 * seatIn * f * bump(p[1], 0.36, 0.005);
    const yy = p[1] - 0.012 * bump(p[0], SPLIT, 0.0045) * sstep(BH - 0.05, BH, p[1]);
    tv.set(p[0] * (1 - NARROW * sstep(0.44, 0.24, p[1])), yy, z).applyMatrix4(RB);
    return [tv.x, tv.y, tv.z];
  };
  back.paint((c) => (c[2] > -0.0005 && Math.abs(c[0]) > AW && Math.abs(c[0]) < S2 && c[1] < BH - 0.06 && c[1] > 0.03 ? 1 : 0)).warp(WB);
  k.put(mFabricBolster(), back.part(0));
  k.put(mFabricInsert(), back.part(1));
  for (const s of [-1, 1]) {
    seamStitch(k, WB, line([s * S2, 0.04, 0], [s * S2, BH - 0.065, 0], 30), [0, 0, 1]);
    seamStitch(k, WB, line([s * AW, 0.155, 0], [s * AW, 0.475, 0], 20), [0, 0, 1], 0.0045);
  }
  for (const y of [0.15, 0.48]) seamStitch(k, WB, line([-AW + 0.006, y, 0], [AW - 0.006, y, 0], 12), [0, 0, 1], 0.0045);
  if (hero) {
    // armrest pull strap, split release buttons on the shoulders, child-seat anchor slots
    const strap = path([WB([0, 0.492, 0.001]), WB([0, 0.52, 0.012]), WB([0, 0.548, 0.001])].map((p) => p), 10);
    k.put(mBelt(), ribbon(strap, strap.map(() => [1, 0, 0] as V3), 0.022, 1 / 0.022, true));
    for (const x of [-0.6, 0.6]) {
      const b = WB([x, BH - 0.004, -0.06]);
      k.put('blackGrain', rbox(0.05, 0.012, 0.036, 0.005, 1, 2).rx(-rec).at(b[0], b[1], b[2]));
      k.put('blackSatin', rbox(0.026, 0.01, 0.018, 0.004, 1, 2).rx(-rec).at(b[0], b[1] + 0.006, b[2]));
    }
    for (const s of [-1, 1]) for (const dx of [-0.14, 0.14]) {
      const c = WB([s * 0.36 + dx, 0.035, 0.004]);
      const fr = bezel(rrect(0.036, 0.02, 0.004, 3), [[0, -0.004], [0, 0.0015], [0.0015, 0.003], [0.004, 0.003], [0.0055, 0.0015], [0.0055, -0.006]]);
      k.put('blackGrain', fr.rx(-rec).at(c[0], c[1], c[2]));
      k.put('primerBlack', decal(0.03, 0.014).rx(-rec).at(c[0], c[1] - 0.002, c[2] - 0.004));
    }
  }
  const hm = (x: number, w: number, h: number, post: number) => headrest(k, new THREE.Matrix4().copy(RB).multiply(new THREE.Matrix4().makeTranslation(x, BH - 0.005, -0.06)).multiply(new THREE.Matrix4().makeRotationX(0.33)), w, h, post);
  hm(-0.4, 0.25, 0.15, 0.03); hm(0.4, 0.25, 0.15, 0.03); hm(0.01, 0.2, 0.12, 0.022);
  // plinth under the cushion's front edge
  k.put('carpet', rbox(1.44, 0.1, 0.06, 0.02, [k.n(6, 1), 1, 1], 2).at(0, 0.27, -0.7));
}

export function buildSeats(k: Kit) {
  if (k.lod === 2) {
    for (const s of [-1, 1]) {
      k.put('fabricDark', rbox(0.5, 0.13, 0.52, 0.05, 1, 1).at(s * 0.38, 0.37, -0.02));
      k.put('fabricDark', rbox(0.48, 0.62, 0.12, 0.05, 1, 1).rx(-0.4).at(s * 0.38, 0.73, -0.4));
      k.put('fabricDark', rbox(0.26, 0.18, 0.11, 0.05, 1, 1).at(s * 0.38, 1.12, -0.52));
    }
    k.put('fabricDark', rbox(1.3, 0.16, 0.56, 0.05, 1, 1).at(0, 0.335, -0.94));
    k.put('fabricDark', rbox(1.3, 0.62, 0.12, 0.05, 1, 1).rx(-0.47).at(0, 0.68, -1.36));
    return;
  }
  frontSeat(k, DRIVE.hip, -1, true);
  frontSeat(k, [-DRIVE.hip[0], DRIVE.hip[1], DRIVE.hip[2]], 1, false);
  rearBench(k);
  belts(k);
}
