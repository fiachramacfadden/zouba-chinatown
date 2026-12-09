import * as THREE from 'three';

// Geometry kit of the hero shophouse method. Everything is written in the unit's own frame:
//   x along the front (0 at the middle of the unit), y up from the street, z out towards the street
//   (z = 0 is the face of the upper wall).
// A Buf collects one material's triangles with these vertex attributes:
//   position, normal
//   uv     metres on the surface (the tiling textures and the weathering noise read it)
//   color  paint colour, linear
//   aw     weathering weights: x water stain, y dust / contact dirt, z algae, w age (cracks, flaking)
// The weights are written after modelling by weather.ts from the unit's own ledges and recesses, so
// stains sit where water really runs. Nothing here is unique per unit: variety comes from the data.

export type V3 = [number, number, number];
export type RGB = [number, number, number];
export type Prof = [number, number][];

const _c = new THREE.Color();
export const paint = (hex: string): RGB => {
  _c.set(hex);
  return [_c.r, _c.g, _c.b];
};
export const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mulc = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

export function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _nm = new THREE.Matrix3();

export class Buf {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  aw: number[] = [];
  /** baked ambient occlusion per vertex (weather.ts); empty = 1 everywhere */
  ao: number[] = [];
  /** current paint */
  c: RGB = [1, 1, 1];
  /** weather bias added to what weather.ts computes (x stain, y dirt, z algae, w age) */
  w: [number, number, number, number] = [0, 0, 0, 0];
  /** uv mode: 'auto' projects by the dominant axis of the normal; 'grain' maps u across and v along a timber member */
  /**
   * How far the arrises of swept mouldings are rounded in the shading, 0 (cut crisp) to 0.5 (fully
   * smooth). Plaster under many coats of paint has no sharp edge left anywhere; joinery keeps a little.
   */
  soft = 0;
  private stack: THREE.Matrix4[] = [];
  private m: THREE.Matrix4 | null = null;
  constructor(public name: string) {}

  push(m: THREE.Matrix4) {
    this.stack.push(this.m ? this.m.clone() : new THREE.Matrix4());
    this.m = this.m ? this.m.clone().multiply(m) : m.clone();
    _nm.getNormalMatrix(this.m);
    return this;
  }
  pop() {
    const p = this.stack.pop();
    this.m = p ?? null;
    if (this.m) _nm.getNormalMatrix(this.m);
    return this;
  }
  get tris() {
    return this.pos.length / 9;
  }

  private v(p: V3, n: V3, uv?: [number, number]) {
    _v.set(p[0], p[1], p[2]);
    _n.set(n[0], n[1], n[2]);
    if (this.m) {
      _v.applyMatrix4(this.m);
      _n.applyMatrix3(_nm).normalize();
    }
    this.pos.push(_v.x, _v.y, _v.z);
    this.nor.push(_n.x, _n.y, _n.z);
    if (uv) this.uv.push(uv[0], uv[1]);
    else {
      const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
      if (az >= ax && az >= ay) this.uv.push(_v.x, _v.y);
      else if (ax >= ay) this.uv.push(_v.z + 7.3, _v.y);
      else this.uv.push(_v.x, _v.z + 3.1);
    }
    this.col.push(this.c[0], this.c[1], this.c[2]);
    this.aw.push(this.w[0], this.w[1], this.w[2], this.w[3]);
  }

  /** flat triangle, counter-clockwise seen from outside */
  tri(a: V3, b: V3, c: V3, uv?: [number, number][]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) return;
    nx /= l; ny /= l; nz /= l;
    const n: V3 = [nx, ny, nz];
    this.v(a, n, uv?.[0]);
    this.v(b, n, uv?.[1]);
    this.v(c, n, uv?.[2]);
  }
  /** flat quad a-b-c-d, counter-clockwise seen from outside */
  quad(a: V3, b: V3, c: V3, d: V3, uv?: [number, number][]) {
    this.tri(a, b, c, uv && [uv[0], uv[1], uv[2]]);
    this.tri(a, c, d, uv && [uv[0], uv[2], uv[3]]);
  }
  /** quad with its own normals (smooth surfaces) */
  quadN(a: V3, b: V3, c: V3, d: V3, na: V3, nb: V3, nc: V3, nd: V3, uv?: [number, number][]) {
    this.v(a, na, uv?.[0]); this.v(b, nb, uv?.[1]); this.v(c, nc, uv?.[2]);
    this.v(a, na, uv?.[0]); this.v(c, nc, uv?.[2]); this.v(d, nd, uv?.[3]);
  }

  /** axis-aligned box; `skip` lists faces to leave out: any of x- x+ y- y+ z- z+ */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, skip = '') {
    const s = (f: string) => !skip.includes(f);
    if (s('z+')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    if (s('z-')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    if (s('x+')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    if (s('x-')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    if (s('y+')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (s('y-')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  }

  /**
   * Box with its four long edges eased (an arris of `e` metres), as planed and painted timber has.
   * `axis` is the long direction. The ends are flat. Timber uv: u across the faces, v along the member.
   */
  bar(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, axis: 'x' | 'y' | 'z', e = 0.004, ends = true) {
    // section in (a, b), length along l
    const sec = (a0: number, b0: number, a1: number, b1: number): [number, number, number, number][] => {
      // 8 section points with the outward normal of the flat face each belongs to
      return [
        [a0 + e, b0, 0, -1], [a1 - e, b0, 0, -1], [a1, b0 + e, 1, 0], [a1, b1 - e, 1, 0],
        [a1 - e, b1, 0, 1], [a0 + e, b1, 0, 1], [a0, b1 - e, -1, 0], [a0, b0 + e, -1, 0],
      ];
    };
    let S: [number, number, number, number][], l0: number, l1: number;
    let P: (a: number, b: number, l: number) => V3;
    let N: (na: number, nb: number) => V3;
    if (axis === 'y') { S = sec(x0, z0, x1, z1); l0 = y0; l1 = y1; P = (a, b, l) => [a, l, b]; N = (na, nb) => [na, 0, nb]; }
    else if (axis === 'x') { S = sec(z0, y0, z1, y1); l0 = x0; l1 = x1; P = (a, b, l) => [l, b, a]; N = (na, nb) => [0, nb, na]; }
    else { S = sec(x0, y0, x1, y1); l0 = z0; l1 = z1; P = (a, b, l) => [a, b, l]; N = (na, nb) => [na, nb, 0]; }
    // winding: for axis y the section (x, z) is left-handed with y, so flip
    const flip = axis === 'y';
    let u = 0;
    for (let i = 0; i < 8; i++) {
      const p = S[i], q = S[(i + 1) % 8];
      const chamfer = i % 2 === 1;
      const np: V3 = chamfer ? N((p[2] + q[2]) * Math.SQRT1_2, (p[3] + q[3]) * Math.SQRT1_2) : N(p[2], p[3]);
      const w = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const a = P(p[0], p[1], l0), b = P(q[0], q[1], l0), c = P(q[0], q[1], l1), d = P(p[0], p[1], l1);
      const uvs: [number, number][] = [[u, l0], [u + w, l0], [u + w, l1], [u, l1]];
      if (flip) this.quadN(b, a, d, c, np, np, np, np, [uvs[1], uvs[0], uvs[3], uvs[2]]);
      else this.quadN(a, b, c, d, np, np, np, np, uvs);
      u += w;
    }
    if (ends) {
      for (const [l, sgn] of [[l0, -1], [l1, 1]] as const) {
        const n = axis === 'y' ? ([0, sgn, 0] as V3) : axis === 'x' ? ([sgn, 0, 0] as V3) : ([0, 0, sgn] as V3);
        const c0 = P((S[0][0] + S[4][0]) / 2, (S[0][1] + S[4][1]) / 2, l);
        for (let i = 0; i < 8; i++) {
          const p = P(S[i][0], S[i][1], l), q = P(S[(i + 1) % 8][0], S[(i + 1) % 8][1], l);
          const ccw = (sgn > 0) !== flip;
          const uvc: [number, number] = [0.5, 0.5], uvp: [number, number] = [S[i][0] * 3, S[i][1] * 3], uvq: [number, number] = [S[(i + 1) % 8][0] * 3, S[(i + 1) % 8][1] * 3];
          if (ccw) { this.v(c0, n, uvc); this.v(p, n, uvp); this.v(q, n, uvq); }
          else { this.v(c0, n, uvc); this.v(q, n, uvq); this.v(p, n, uvp); }
        }
      }
    }
  }

  /**
   * A moulding of profile `prof` ([out, up] pairs, bottom to top, out >= 0) running along x from x0 to x1
   * on the plane z, at height y. With `retL` / `retR` the moulding returns into the wall at that end
   * (mitred), otherwise it is cut square. `seg` is the longest piece along the run (vertices carry the
   * weathering, so long runs are cut up).
   */
  mould(prof: Prof, x0: number, x1: number, y: number, z: number, o: { retL?: boolean; retR?: boolean; seg?: number; capL?: boolean; capR?: boolean } = {}) {
    const seg = o.seg ?? 0.3;
    const n = Math.max(1, Math.ceil((x1 - x0) / seg));
    const pn = softNormals(prof, this.soft);
    for (let i = 0; i + 1 < prof.length; i++) {
      const [oa, ya] = prof[i], [ob, yb] = prof[i + 1];
      if (oa === ob && ya === yb) continue;
      const xa0 = x0 - (o.retL ? oa : 0), xb0 = x0 - (o.retL ? ob : 0);
      const xa1 = x1 + (o.retR ? oa : 0), xb1 = x1 + (o.retR ? ob : 0);
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n;
        const A0 = xa0 + (xa1 - xa0) * t0, A1 = xa0 + (xa1 - xa0) * t1, B0 = xb0 + (xb1 - xb0) * t0, B1 = xb0 + (xb1 - xb0) * t1;
        if (pn) {
          // normal in (out, up) -> (z, y)
          const na: V3 = [0, pn[i][0][1], pn[i][0][0]], nb: V3 = [0, pn[i][1][1], pn[i][1][0]];
          this.quadN([A0, y + ya, z + oa], [A1, y + ya, z + oa], [B1, y + yb, z + ob], [B0, y + yb, z + ob], na, na, nb, nb);
        } else this.quad([A0, y + ya, z + oa], [A1, y + ya, z + oa], [B1, y + yb, z + ob], [B0, y + yb, z + ob]);
      }
      if (o.retL) this.quad([xa0, y + ya, z], [xa0, y + ya, z + oa], [xb0, y + yb, z + ob], [xb0, y + yb, z]);
      if (o.retR) this.quad([xa1, y + ya, z + oa], [xa1, y + ya, z], [xb1, y + yb, z], [xb1, y + yb, z + ob]);
    }
    // square-cut ends
    const cap = (x: number, left: boolean) => {
      for (let i = 0; i + 1 < prof.length; i++) {
        const a: V3 = [x, y + prof[i][1], z + prof[i][0]], b: V3 = [x, y + prof[i + 1][1], z + prof[i + 1][0]];
        const a0: V3 = [x, y + prof[i][1], z], b0: V3 = [x, y + prof[i + 1][1], z];
        if (left) this.quad(a0, a, b, b0);
        else this.quad(a, a0, b0, b);
      }
    };
    if (!o.retL && o.capL !== false) cap(x0, true);
    if (!o.retR && o.capR !== false) cap(x1, false);
  }

  /** The same moulding running up a wall (along y) at x, facing +z; profile [out, across]. */
  vmould(prof: Prof, x: number, y0: number, y1: number, z: number, seg = 0.3) {
    const n = Math.max(1, Math.ceil((y1 - y0) / seg));
    const pn = softNormals(prof, this.soft); // (out, across)
    for (let i = 0; i + 1 < prof.length; i++) {
      const [oa, xa] = prof[i], [ob, xb] = prof[i + 1];
      for (let k = 0; k < n; k++) {
        const ya = y0 + ((y1 - y0) * k) / n, yb = y0 + ((y1 - y0) * (k + 1)) / n;
        if (pn && !(oa === ob && xa === xb)) {
          const na: V3 = [pn[i][0][1], 0, pn[i][0][0]], nb: V3 = [pn[i][1][1], 0, pn[i][1][0]];
          this.quadN([x + xa, ya, z + oa], [x + xb, ya, z + ob], [x + xb, yb, z + ob], [x + xa, yb, z + oa], na, nb, nb, na);
        } else this.quad([x + xa, ya, z + oa], [x + xb, ya, z + ob], [x + xb, yb, z + ob], [x + xa, yb, z + oa]);
      }
    }
  }

  /**
   * A moulding bent round an arc in the plane z: profile [radial offset from R, out]. Angles in radians
   * from +x, counter-clockwise (0 .. PI is a semicircular arch).
   */
  arcMould(prof: Prof, cx: number, cy: number, R: number, a0: number, a1: number, z: number, segs = 24) {
    const pn = softNormals(prof.map(([r, o]) => [o, r] as [number, number]), this.soft); // (out, radial)
    for (let i = 0; i + 1 < prof.length; i++) {
      const [ra, oa] = prof[i], [rb, ob] = prof[i + 1];
      for (let k = 0; k < segs; k++) {
        const t0 = a0 + ((a1 - a0) * k) / segs, t1 = a0 + ((a1 - a0) * (k + 1)) / segs;
        const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
        const A: V3 = [cx + c0 * (R + ra), cy + s0 * (R + ra), z + oa], B: V3 = [cx + c1 * (R + ra), cy + s1 * (R + ra), z + oa];
        const C: V3 = [cx + c1 * (R + rb), cy + s1 * (R + rb), z + ob], D: V3 = [cx + c0 * (R + rb), cy + s0 * (R + rb), z + ob];
        // smooth along the arc, hard across the profile
        const dr = rb - ra, dz = ob - oa, l = Math.hypot(dr, dz) || 1;
        const nr = -dz / l, nz = dr / l; // normal in (radial, out): rotate the profile direction
        if (pn && l > 1e-9 && Math.hypot(dr, dz) > 1e-9) {
          const [zA, rA] = pn[i][0], [zB, rB] = pn[i][1];
          this.quadN(B, A, D, C, [c1 * rA, s1 * rA, zA], [c0 * rA, s0 * rA, zA], [c0 * rB, s0 * rB, zB], [c1 * rB, s1 * rB, zB]);
          continue;
        }
        const n0: V3 = [c0 * nr, s0 * nr, nz], n1: V3 = [c1 * nr, s1 * nr, nz];
        this.quadN(B, A, D, C, n1, n0, n0, n1);
      }
    }
  }

  /**
   * Turned work: profile [radius, y] bottom to top, round the y axis. `smooth` blends normals along the
   * profile where the turn is gentle (under 50 degrees).
   */
  lathe(prof: Prof, segs = 12, arc = Math.PI * 2, a0 = 0, capTop = false, capBot = false) {
    const np = prof.length;
    // profile normals (radial, y)
    const pn: [number, number][] = [];
    const segN: [number, number][] = [];
    for (let i = 0; i + 1 < np; i++) {
      const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1;
      segN.push([dy / l, -dr / l]);
    }
    for (let i = 0; i < np; i++) {
      const a = segN[Math.max(0, i - 1)], b = segN[Math.min(np - 2, i)];
      pn.push(a[0] * b[0] + a[1] * b[1] > 0.64 ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : [NaN, NaN]);
    }
    for (let i = 0; i + 1 < np; i++) {
      const [r0, y0] = prof[i], [r1, y1] = prof[i + 1];
      const nA = Number.isNaN(pn[i][0]) ? segN[i] : pn[i], nB = Number.isNaN(pn[i + 1][0]) ? segN[i] : pn[i + 1];
      for (let k = 0; k < segs; k++) {
        const t0 = a0 + (arc * k) / segs, t1 = a0 + (arc * (k + 1)) / segs;
        const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
        const A: V3 = [c0 * r0, y0, s0 * r0], B: V3 = [c1 * r0, y0, s1 * r0], C: V3 = [c1 * r1, y1, s1 * r1], D: V3 = [c0 * r1, y1, s0 * r1];
        const u0 = t0 * Math.max(r0, r1, 0.02), u1 = t1 * Math.max(r0, r1, 0.02);
        this.quadN(B, A, D, C, [c1 * nA[0], nA[1], s1 * nA[0]], [c0 * nA[0], nA[1], s0 * nA[0]], [c0 * nB[0], nB[1], s0 * nB[0]], [c1 * nB[0], nB[1], s1 * nB[0]], [[u1, y0], [u0, y0], [u0, y1], [u1, y1]]);
      }
    }
    const cap = (i: number, up: boolean) => {
      const [r, y] = prof[i];
      if (r < 1e-5) return;
      for (let k = 0; k < segs; k++) {
        const t0 = a0 + (arc * k) / segs, t1 = a0 + (arc * (k + 1)) / segs;
        const A: V3 = [Math.cos(t0) * r, y, Math.sin(t0) * r], B: V3 = [Math.cos(t1) * r, y, Math.sin(t1) * r];
        if (up) this.tri([0, y, 0], B, A);
        else this.tri([0, y, 0], A, B);
      }
    };
    if (capTop) cap(np - 1, true);
    if (capBot) cap(0, false);
  }

  /** A round tube along a polyline (pipes, conduit, cable, bicycle tubes). */
  tube(pts: V3[], r: number, segs = 8, caps = false) {
    if (pts.length < 2) return;
    const P = pts.map((p) => new THREE.Vector3(...p));
    const frames: { t: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3 }[] = [];
    let up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < P.length; i++) {
      const t = new THREE.Vector3();
      if (i > 0) t.add(P[i].clone().sub(P[i - 1]).normalize());
      if (i + 1 < P.length) t.add(P[i + 1].clone().sub(P[i]).normalize());
      t.normalize();
      if (Math.abs(t.dot(up)) > 0.95) up = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.3);
      const u = new THREE.Vector3().crossVectors(up, t).normalize();
      const v = new THREE.Vector3().crossVectors(t, u).normalize();
      up = v.clone();
      frames.push({ t, u, v });
    }
    let len = 0;
    for (let i = 0; i + 1 < P.length; i++) {
      const l = P[i].distanceTo(P[i + 1]);
      for (let k = 0; k < segs; k++) {
        const a0 = (k / segs) * Math.PI * 2, a1 = ((k + 1) / segs) * Math.PI * 2;
        const pt = (f: number, a: number): [V3, V3] => {
          const fr = frames[f];
          const n = fr.u.clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.v, Math.sin(a));
          const p = P[f].clone().addScaledVector(n, r);
          return [[p.x, p.y, p.z], [n.x, n.y, n.z]];
        };
        const [A, nA] = pt(i, a0), [B, nB] = pt(i, a1), [C, nC] = pt(i + 1, a1), [D, nD] = pt(i + 1, a0);
        this.quadN(A, B, C, D, nA, nB, nC, nD, [[a0 * r, len], [a1 * r, len], [a1 * r, len + l], [a0 * r, len + l]]);
      }
      len += l;
    }
    if (caps)
      for (const [f, s] of [[0, -1], [P.length - 1, 1]] as const) {
        const fr = frames[f];
        const n: V3 = [fr.t.x * s, fr.t.y * s, fr.t.z * s];
        for (let k = 0; k < segs; k++) {
          const a0 = (k / segs) * Math.PI * 2, a1 = ((k + 1) / segs) * Math.PI * 2;
          const q = (a: number): V3 => { const p = P[f].clone().addScaledVector(fr.u, Math.cos(a) * r).addScaledVector(fr.v, Math.sin(a) * r); return [p.x, p.y, p.z]; };
          const c: V3 = [P[f].x, P[f].y, P[f].z];
          if (s > 0) { this.v(c, n); this.v(q(a0), n); this.v(q(a1), n); }
          else { this.v(c, n); this.v(q(a1), n); this.v(q(a0), n); }
        }
      }
  }

  /** Flat ring or disc in the plane z (facing +z): radii r0..r1, angles a0..a1. */
  ring(cx: number, cy: number, z: number, r0: number, r1: number, a0 = 0, a1 = Math.PI * 2, segs = 24) {
    for (let k = 0; k < segs; k++) {
      const t0 = a0 + ((a1 - a0) * k) / segs, t1 = a0 + ((a1 - a0) * (k + 1)) / segs;
      const A: V3 = [cx + Math.cos(t0) * r0, cy + Math.sin(t0) * r0, z], B: V3 = [cx + Math.cos(t0) * r1, cy + Math.sin(t0) * r1, z];
      const C: V3 = [cx + Math.cos(t1) * r1, cy + Math.sin(t1) * r1, z], D: V3 = [cx + Math.cos(t1) * r0, cy + Math.sin(t1) * r0, z];
      if (r0 < 1e-6) this.tri(A, B, C);
      else this.quad(A, B, C, D);
    }
  }

  /** Extrude a closed polygon in the xy plane (counter-clockwise) from z0 to z1: front face, sides, optional back. */
  prism(poly: [number, number][], z0: number, z1: number, back = false) {
    const n = poly.length;
    // fan from the centroid (polygons here are convex or star-shaped about it)
    let cx = 0, cy = 0;
    for (const p of poly) { cx += p[0]; cy += p[1]; }
    cx /= n; cy /= n;
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n];
      this.tri([cx, cy, z1], [a[0], a[1], z1], [b[0], b[1], z1]);
      if (back) this.tri([cx, cy, z0], [b[0], b[1], z0], [a[0], a[1], z0]);
      this.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]);
    }
  }

  merge(o: Buf) {
    const push = (a: number[], b: number[]) => { for (let i = 0; i < b.length; i++) a.push(b[i]); };
    push(this.pos, o.pos); push(this.nor, o.nor); push(this.uv, o.uv); push(this.col, o.col); push(this.aw, o.aw);
    if (o.ao.length) { while (this.ao.length < this.pos.length / 3 - o.ao.length) this.ao.push(1); push(this.ao, o.ao); }
  }

  geometry(): THREE.BufferGeometry {
    return geometryFromPacked(this.pack());
  }

  /** the triangles as compact typed arrays (about 34 bytes a vertex instead of 64), ready to cross a worker boundary */
  pack(): PackedBuf {
    const n = this.pos.length / 3;
    const nor = new Int8Array(n * 3);
    for (let i = 0; i < n * 3; i++) nor[i] = Math.max(-127, Math.min(127, Math.round(this.nor[i] * 127)));
    const col = new Uint16Array(n * 3);
    let hdr = false;
    for (let i = 0; i < n * 3; i++) { const v = this.col[i]; if (v > 1) hdr = true; col[i] = Math.max(0, Math.min(65535, Math.round(v * 65535))); }
    // weights are 0..1 on painted surfaces; rooms and lamps carry light there, which may pass 1
    let big = false;
    for (let i = 0; i < this.aw.length; i++) if (this.aw[i] > 1 || this.aw[i] < 0) { big = true; break; }
    let aw: Uint8Array | Float32Array;
    if (big) aw = new Float32Array(this.aw);
    else { aw = new Uint8Array(n * 4); for (let i = 0; i < n * 4; i++) aw[i] = Math.round(this.aw[i] * 255); }
    const ao = new Uint8Array(n);
    if (this.ao.length === n) for (let i = 0; i < n; i++) ao[i] = Math.max(0, Math.min(255, Math.round(this.ao[i] * 255)));
    else ao.fill(255);
    return { name: this.name, n, pos: new Float32Array(this.pos), nor, uv: new Float32Array(this.uv), col: hdr ? new Float32Array(this.col) : col, aw, ao };
  }
}

/**
 * Shading normals for a swept profile ([out, up] pairs) whose arrises are rounded by `soft`: for each
 * segment, the normal (out, up) at its first and second point, leaning towards the neighbouring
 * segment's. A turn sharper than about 115 degrees (the back of an undercut) stays hard. Null when soft is 0.
 */
export function softNormals(prof: Prof, soft: number): [[number, number], [number, number]][] | null {
  if (soft <= 0) return null;
  const sn: ([number, number] | null)[] = [];
  for (let i = 0; i + 1 < prof.length; i++) {
    const dO = prof[i + 1][0] - prof[i][0], dU = prof[i + 1][1] - prof[i][1], l = Math.hypot(dO, dU);
    sn.push(l < 1e-9 ? null : [dU / l, -dO / l]);
  }
  const near = (i: number, dir: number): [number, number] | null => {
    for (let j = i + dir; j >= 0 && j < sn.length; j += dir) if (sn[j]) return sn[j];
    return null;
  };
  const lean = (a: [number, number], b: [number, number] | null): [number, number] => {
    if (!b || a[0] * b[0] + a[1] * b[1] < -0.42) return a;
    const x = a[0] * (1 - soft) + b[0] * soft, y = a[1] * (1 - soft) + b[1] * soft, l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  };
  return sn.map((a, i) => (a ? [lean(a, near(i, -1)), lean(a, near(i, 1))] : [[0, 1], [0, 1]])) as [[number, number], [number, number]][];
}

/** one material's triangles of one unit, packed */
export interface PackedBuf {
  name: string;
  n: number;
  pos: Float32Array;
  nor: Int8Array;
  uv: Float32Array;
  col: Uint16Array | Float32Array;
  aw: Uint8Array | Float32Array;
  ao: Uint8Array;
}
export const packedBytes = (p: PackedBuf) => p.pos.byteLength + p.nor.byteLength + p.uv.byteLength + p.col.byteLength + p.aw.byteLength + p.ao.byteLength;
export const packedTransfer = (p: PackedBuf): ArrayBuffer[] => [p.pos.buffer, p.nor.buffer, p.uv.buffer, p.col.buffer, p.aw.buffer, p.ao.buffer] as ArrayBuffer[];

/**
 * A geometry over the packed arrays. `wide` gives every attribute the one layout a batch needs
 * (colour 16-bit, weights 8-bit); `flip` reverses the winding for a unit placed by a mirroring matrix.
 */
export function geometryFromPacked(p: PackedBuf, o: { wide?: boolean; flip?: boolean; lean?: boolean } = {}): THREE.BufferGeometry {
  let { pos, nor, uv, col, aw, ao } = p;
  if (o.wide) {
    if (col instanceof Float32Array) { const c = new Uint16Array(col.length); for (let i = 0; i < c.length; i++) c[i] = Math.max(0, Math.min(65535, Math.round(col[i] * 65535))); col = c; }
    if (aw instanceof Float32Array) { const a = new Uint8Array(aw.length); for (let i = 0; i < a.length; i++) a[i] = Math.max(0, Math.min(255, Math.round(aw[i] * 255))); aw = a; }
  }
  if (o.flip) {
    const sw = <T extends { [i: number]: number; length: number; slice(): T }>(a: T, k: number): T => {
      const out = a.slice();
      for (let t = 0; t < p.n; t += 3) for (let j = 0; j < k; j++) { out[(t + 1) * k + j] = a[(t + 2) * k + j]; out[(t + 2) * k + j] = a[(t + 1) * k + j]; }
      return out;
    };
    pos = sw(pos, 3); nor = sw(nor, 3); uv = sw(uv, 2); col = sw(col as Uint16Array, 3); aw = sw(aw as Uint8Array, 4); ao = sw(ao, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3, !(col instanceof Float32Array)));
  g.setAttribute('aw', new THREE.BufferAttribute(aw, 4, !(aw instanceof Float32Array)));
  g.setAttribute('ao', new THREE.BufferAttribute(ao, 1, true));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  // (?keepGeo, for the audits that read the drawn triangles back: tools/gates/standins.mjs)
  if (o.lean && !/[?&]keepGeo\b/.test(globalThis.location?.search ?? '')) {
    // once uploaded the arrays are dropped: no page copy of what is on the graphics card
    const drop = function (this: THREE.BufferAttribute) { (this as unknown as { array: unknown }).array = new (this.array.constructor as Uint8ArrayConstructor)(0); };
    for (const k in g.attributes) (g.attributes[k] as THREE.BufferAttribute).onUpload(drop);
  }
  return g;
}

/** An opening in a wall face: a rectangle, with a semicircular head of radius (x1 - x0) / 2 above y1 when `arch`. */
export interface Hole { x0: number; x1: number; y0: number; y1: number; arch?: boolean; depth?: number; noSill?: boolean }

/**
 * A wall face in the plane z (facing +z) from (x0, y0) to (x1, y1) with openings cut out, tessellated
 * into cells of about `cell` metres so stains and dirt can be carried per vertex, plus the reveals of
 * each opening running back `depth` metres.
 */
export function wallFace(b: Buf, x0: number, x1: number, y0: number, y1: number, z: number, holes: Hole[], cell = 0.09, defDepth = 0.22) {
  const xs = new Set<number>([x0, x1]);
  for (const h of holes) { xs.add(Math.max(x0, h.x0)); xs.add(Math.min(x1, h.x1)); }
  const base = [...xs].sort((a, c) => a - c);
  const cols: number[] = [];
  for (let i = 0; i + 1 < base.length; i++) {
    const a = base[i], c = base[i + 1];
    if (c - a < 1e-6) continue;
    const mid = (a + c) / 2;
    const inArch = holes.some((h) => h.arch && mid > h.x0 && mid < h.x1);
    const n = Math.max(1, Math.ceil((c - a) / (inArch ? cell * 0.5 : cell)));
    for (let k = 0; k < n; k++) cols.push(a + ((c - a) * k) / n);
  }
  cols.push(x1);
  const top = (h: Hole, x: number) => {
    if (!h.arch) return h.y1;
    const r = (h.x1 - h.x0) / 2, cx = (h.x0 + h.x1) / 2, d = Math.min(r, Math.abs(x - cx));
    return h.y1 + Math.sqrt(Math.max(0, r * r - d * d));
  };
  for (let i = 0; i + 1 < cols.length; i++) {
    const xa = cols[i], xb = cols[i + 1], mid = (xa + xb) / 2;
    const hs = holes.filter((h) => mid > h.x0 && mid < h.x1).sort((p, q) => p.y0 - q.y0);
    // free spans: [bottom at xa, bottom at xb, top at xa, top at xb]
    const spans: [number, number, number, number][] = [];
    let la = y0, lb = y0;
    for (const h of hs) {
      spans.push([la, lb, Math.max(y0, h.y0), Math.max(y0, h.y0)]);
      la = Math.min(y1, top(h, xa)); lb = Math.min(y1, top(h, xb));
    }
    spans.push([la, lb, y1, y1]);
    for (const [a0, b0, a1, b1] of spans) {
      const hgt = Math.max(a1 - a0, b1 - b0);
      if (hgt < 1e-5) continue;
      const n = Math.max(1, Math.ceil(hgt / cell));
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n;
        b.quad([xa, a0 + (a1 - a0) * t0, z], [xb, b0 + (b1 - b0) * t0, z], [xb, b0 + (b1 - b0) * t1, z], [xa, a0 + (a1 - a0) * t1, z]);
      }
    }
  }
  // reveals
  for (const h of holes) {
    const d = h.depth ?? defDepth;
    if (d <= 0) continue;
    const zi = z - d;
    const ny = Math.max(1, Math.ceil((h.y1 - h.y0) / (cell * 2)));
    for (let k = 0; k < ny; k++) {
      const ya = h.y0 + ((h.y1 - h.y0) * k) / ny, yb = h.y0 + ((h.y1 - h.y0) * (k + 1)) / ny;
      b.quad([h.x0, ya, zi], [h.x0, ya, z], [h.x0, yb, z], [h.x0, yb, zi]);
      b.quad([h.x1, ya, z], [h.x1, ya, zi], [h.x1, yb, zi], [h.x1, yb, z]);
    }
    if (!h.noSill) b.quad([h.x0, h.y0, z], [h.x0, h.y0, zi], [h.x1, h.y0, zi], [h.x1, h.y0, z]);
    if (h.arch) {
      const r = (h.x1 - h.x0) / 2, cx = (h.x0 + h.x1) / 2, S = 20;
      for (let k = 0; k < S; k++) {
        const t0 = (k / S) * Math.PI, t1 = ((k + 1) / S) * Math.PI;
        const A: V3 = [cx + Math.cos(t0) * r, h.y1 + Math.sin(t0) * r, z], B: V3 = [cx + Math.cos(t1) * r, h.y1 + Math.sin(t1) * r, z];
        const A2: V3 = [A[0], A[1], zi], B2: V3 = [B[0], B[1], zi];
        const n0: V3 = [-Math.cos(t0), -Math.sin(t0), 0], n1: V3 = [-Math.cos(t1), -Math.sin(t1), 0];
        b.quadN(A, A2, B2, B, n0, n0, n1, n1);
      }
    } else b.quad([h.x0, h.y1, zi], [h.x0, h.y1, z], [h.x1, h.y1, z], [h.x1, h.y1, zi]);
  }
}

/** Quarter-round and cyma helpers for writing profiles: points along a quarter circle from (o0, y0) to (o1, y1). */
export function quarter(o0: number, y0: number, o1: number, y1: number, convex: boolean, n = 4): Prof {
  const out: Prof = [];
  for (let i = 1; i <= n; i++) {
    const t = (i / n) * (Math.PI / 2);
    const s = Math.sin(t), c = 1 - Math.cos(t);
    out.push(convex ? [o0 + (o1 - o0) * s, y0 + (y1 - y0) * c] : [o0 + (o1 - o0) * c, y0 + (y1 - y0) * s]);
  }
  return out;
}
/** cyma (S) between two points: concave below, convex above when `recta` */
export function cyma(o0: number, y0: number, o1: number, y1: number, recta = true, n = 3): Prof {
  const om = (o0 + o1) / 2, ym = (y0 + y1) / 2;
  return recta ? [...quarter(o0, y0, om, ym, false, n), ...quarter(om, ym, o1, y1, true, n)] : [...quarter(o0, y0, om, ym, true, n), ...quarter(om, ym, o1, y1, false, n)];
}

export const M = {
  T: (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z),
  RY: (a: number) => new THREE.Matrix4().makeRotationY(a),
  RX: (a: number) => new THREE.Matrix4().makeRotationX(a),
  RZ: (a: number) => new THREE.Matrix4().makeRotationZ(a),
  S: (x: number, y: number, z: number) => new THREE.Matrix4().makeScale(x, y, z),
  TR: (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)),
};
