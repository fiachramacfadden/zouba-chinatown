import * as THREE from 'three';

// Geometry kit for the close-up street objects (src/game/objects/*).
//
// Every piece a builder adds carries four attributes:
//   position, normal
//   uv   the object's own atlas (albedo, normal and ORM maps baked by tools/workshop/bake)
//   duv  metres across the surface, for the tiling micro-detail map (objects/materials.ts)
// Builders take a quality level q (0 = close-up, 1 = street distance, 2 = far) and place the
// same parts into the same atlas rectangles with fewer segments, so the three levels of detail
// share one texture set.

/** Atlas rectangle in pixels of the object's atlas: x, y from the top-left, width, height. */
export type Rect = readonly [number, number, number, number];

export interface Part {
  name: string;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  castShadow?: boolean;
}

export class ObjectLod {
  constructor(public parts: Part[]) {}
  get tris() {
    return this.parts.reduce((a, p) => a + triCount(p.geometry), 0);
  }
  /** one Mesh per part (workshop, one-off placements) */
  toGroup(): THREE.Group {
    const g = new THREE.Group();
    for (const p of this.parts) {
      const m = new THREE.Mesh(p.geometry, p.material);
      m.name = p.name;
      m.castShadow = p.castShadow !== false;
      m.receiveShadow = true;
      if (p.castShadow === false) m.userData.noShadow = true;
      g.add(m);
    }
    return g;
  }
}

/** What every object builder returns. */
export interface DetailObject {
  /** close-up, street distance, far */
  lods: [ObjectLod, ObjectLod, ObjectLod];
  /** camera distances (m) at which LOD 1 and LOD 2 take over */
  lodDistances: [number, number];
  setNight(night: boolean): void;
}

export const triCount = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

export class Mesher {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  duv: number[] = [];
  idx: number[] = [];
  /** atlas size in pixels (rects are given in these) */
  constructor(public atlas = 1024) {}

  get vertexCount() {
    return this.pos.length / 3;
  }

  private mapUv(rect: Rect, u: number, v: number): [number, number] {
    const A = this.atlas;
    return [(rect[0] + u * rect[2]) / A, 1 - (rect[1] + (1 - v) * rect[3]) / A];
  }

  /**
   * A (nu x nv) grid over the unit square. fn gives the point at (u, v); normals come from the
   * surface's own derivatives, so a closed grid has no seam. su, sv: the surface's size in metres
   * along u and v (for the micro-detail tiling). flip reverses the winding.
   */
  grid(nu: number, nv: number, fn: (u: number, v: number, out: THREE.Vector3) => void, rect: Rect, su: number, sv: number, o: { flip?: boolean; normal?: (u: number, v: number, out: THREE.Vector3) => void; duvOff?: [number, number] } = {}) {
    const base = this.vertexCount;
    const p = new THREE.Vector3(), n = new THREE.Vector3();
    const e = 1e-4;
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        fn(u, v, p);
        if (o.normal) o.normal(u, v, n);
        else {
          fn(u + e, v, _a);
          fn(u - e, v, _b);
          _a.sub(_b);
          fn(u, v + e, _b);
          fn(u, v - e, _c);
          _b.sub(_c);
          n.crossVectors(_a, _b);
          if (n.lengthSq() < 1e-20) n.set(0, 1, 0);
          n.normalize();
        }
        if (o.flip) n.negate();
        this.pos.push(p.x, p.y, p.z);
        this.nor.push(n.x, n.y, n.z);
        const [tu, tv] = this.mapUv(rect, u, v);
        this.uv.push(tu, tv);
        this.duv.push(u * su + (o.duvOff?.[0] ?? 0), v * sv + (o.duvOff?.[1] ?? 0));
      }
    }
    const w = nu + 1;
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = base + j * w + i, b = a + 1, c = a + w, d = c + 1;
        if (o.flip) this.idx.push(a, c, b, b, c, d);
        else this.idx.push(a, b, c, b, d, c);
      }
  }

  /** flat quad a-b-c-d (counter-clockwise seen from outside) */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, rect: Rect) {
    const su = a.distanceTo(b), sv = a.distanceTo(d);
    const n = new THREE.Vector3().crossVectors(_a.subVectors(b, a), _b.subVectors(d, a)).normalize();
    this.grid(1, 1, (u, v, out) => out.copy(a).lerp(b, u).lerp(_c.copy(d).lerp(c, u), v), rect, su, sv, { normal: (_u, _v, out) => out.copy(n) });
  }

  /** Appends a finished geometry (position, normal, uv in 0..1 of the rect). */
  geo(g: THREE.BufferGeometry, rect: Rect, metres = 1) {
    const base = this.vertexCount;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      this.pos.push(P.getX(i), P.getY(i), P.getZ(i));
      this.nor.push(N.getX(i), N.getY(i), N.getZ(i));
      const u = U ? U.getX(i) : 0.5, v = U ? U.getY(i) : 0.5;
      const [tu, tv] = this.mapUv(rect, u, v);
      this.uv.push(tu, tv);
      this.duv.push(u * metres, v * metres);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < P.count; i++) this.idx.push(base + i);
    g.dispose();
  }

  /** Transforms everything added since vertex `from`. */
  transform(from: number, m: THREE.Matrix4) {
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = from; i < this.vertexCount; i++) {
      _a.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]).applyMatrix4(m);
      this.pos[i * 3] = _a.x; this.pos[i * 3 + 1] = _a.y; this.pos[i * 3 + 2] = _a.z;
      _a.set(this.nor[i * 3], this.nor[i * 3 + 1], this.nor[i * 3 + 2]).applyMatrix3(nm).normalize();
      this.nor[i * 3] = _a.x; this.nor[i * 3 + 1] = _a.y; this.nor[i * 3 + 2] = _a.z;
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('duv', new THREE.Float32BufferAttribute(this.duv, 2));
    g.setIndex(this.vertexCount > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

// ---- turned (lathe) parts ---------------------------------------------------------------------

/** Profile point: radius, height, and 's' = sharp corner (the surface creases there). */
export type ProfPt = readonly [number, number, 's'?];

/** Splits a profile at its sharp points and samples each smooth run as a Catmull-Rom curve. */
function profileRuns(pts: readonly ProfPt[], sub: number): { r: number; y: number; d: number }[][] {
  const runs: { r: number; y: number; d: number }[][] = [];
  let start = 0;
  let d = 0;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i][2] === 's' || i === pts.length - 1) {
      const seg = pts.slice(start, i + 1);
      const run: { r: number; y: number; d: number }[] = [];
      if (seg.length === 2 || sub <= 1) {
        seg.forEach((q, k) => {
          if (k) d += Math.hypot(q[0] - seg[k - 1][0], q[1] - seg[k - 1][1]);
          run.push({ r: q[0], y: q[1], d });
        });
      } else {
        const curve = new THREE.CatmullRomCurve3(seg.map((q) => new THREE.Vector3(q[0], q[1], 0)), false, 'centripetal');
        const n = (seg.length - 1) * sub;
        let prev: THREE.Vector3 | null = null;
        for (let k = 0; k <= n; k++) {
          const q = curve.getPoint(k / n);
          if (prev) d += q.distanceTo(prev);
          prev = q;
          run.push({ r: Math.max(0, q.x), y: q.y, d });
        }
      }
      runs.push(run);
      start = i;
    }
  }
  return runs;
}

export interface LatheOpts {
  /** segments around */
  seg: number;
  /** samples per profile span on smooth runs (1 = straight) */
  sub?: number;
  /** radius modifier, e.g. fluting: (angle, y, r) => r' */
  radial?: (a: number, y: number, r: number) => number;
  /** centre and height offset */
  at?: [number, number, number];
  /** start angle (the atlas seam sits here) */
  seam?: number;
  /** flat facets instead of a round surface: a polygonal prism / pyramid with `seg` sides */
  facets?: boolean;
}

/**
 * A turned part about the y axis from a profile (bottom to top, outside facing out). The rect's
 * width goes once around; its height follows the profile's length. Returns the profile length (m).
 */
export function lathe(m: Mesher, pts: readonly ProfPt[], rect: Rect, o: LatheOpts): number {
  const runs = profileRuns(pts, o.sub ?? 4);
  const total = runs[runs.length - 1][runs[runs.length - 1].length - 1].d || 1e-6;
  const at = o.at ?? [0, 0, 0];
  const seam = o.seam ?? Math.PI; // seam at the back (-z)
  const rMax = Math.max(...pts.map((p) => p[0]));
  for (const run of runs) {
    const d0 = run[0].d, d1 = run[run.length - 1].d;
    if (d1 - d0 < 1e-7) continue;
    const sub: Rect = [rect[0], rect[1] + (1 - d1 / total) * rect[3], rect[2], ((d1 - d0) / total) * rect[3]];
    const at2 = (v: number) => {
      const x = Math.min(run.length - 1 - 1e-9, Math.max(0, v) * (run.length - 1));
      const i = Math.floor(x), f = x - i;
      return { r: run[i].r + (run[i + 1].r - run[i].r) * f, y: run[i].y + (run[i + 1].y - run[i].y) * f };
    };
    if (o.facets) {
      for (let k = 0; k < o.seg; k++) {
        const a0 = seam + (k / o.seg) * Math.PI * 2, a1 = seam + ((k + 1) / o.seg) * Math.PI * 2;
        const fr: Rect = [sub[0] + (k / o.seg) * sub[2], sub[1], sub[2] / o.seg, sub[3]];
        m.grid(1, run.length - 1, (u, v, out) => {
          const q = at2(v);
          const x0 = Math.sin(a0) * q.r, z0 = Math.cos(a0) * q.r, x1 = Math.sin(a1) * q.r, z1 = Math.cos(a1) * q.r;
          out.set(at[0] + x0 + (x1 - x0) * u, at[1] + q.y, at[2] + z0 + (z1 - z0) * u);
        }, fr, 2 * rMax * Math.sin(Math.PI / o.seg), d1 - d0, { duvOff: [k * 0.37, d0] });
      }
      continue;
    }
    m.grid(o.seg, run.length - 1, (u, v, out) => {
      const a = seam + u * Math.PI * 2;
      const q = at2(v);
      const r = o.radial ? o.radial(a, q.y, q.r) : q.r;
      // angle runs so that (u, v) -> outward normal with counter-clockwise winding
      out.set(at[0] + Math.sin(a) * r, at[1] + q.y, at[2] + Math.cos(a) * r);
    }, sub, Math.PI * 2 * rMax, d1 - d0, { duvOff: [0, d0] });
  }
  return total;
}

// ---- swept bars -------------------------------------------------------------------------------

/**
 * Sweeps a section along a path that lies in the plane x = const (the lamp arms and scrolls,
 * brackets, handles). section: closed polygon in (side, up) coordinates, where `side` is along x
 * and `up` is the in-plane normal of the path; corners marked 's' crease. The rect's width runs
 * along the path, its height around the section.
 */
export function sweepYZ(m: Mesher, path: THREE.Vector3[], section: readonly (readonly [number, number, 's'?])[], rect: Rect, o: { caps?: boolean; capRect?: Rect; scale?: (t: number) => number } = {}) {
  const n = path.length;
  const cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + path[i].distanceTo(path[i - 1]));
  const L = cum[n - 1];
  // per-vertex tangents (central differences); the path should be evenly spaced
  const tan = path.map((_, i) => new THREE.Vector3().subVectors(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]).normalize());
  const frame = (t: number, P: THREE.Vector3, N: THREE.Vector3) => {
    const x = Math.min(n - 1 - 1e-9, Math.max(0, t) * (n - 1));
    const i = Math.floor(x), f = x - i;
    P.copy(path[i]).lerp(path[i + 1], f);
    const t0 = _a.copy(tan[i]).lerp(tan[i + 1], f).normalize();
    N.set(0, -t0.z, t0.y); // in-plane normal (tangent turned 90 degrees about x)
  };
  // perimeter
  const S = section.length;
  let per = 0;
  const pc = [0];
  for (let k = 0; k < S; k++) {
    const a = section[k], b = section[(k + 1) % S];
    per += Math.hypot(b[0] - a[0], b[1] - a[1]);
    pc.push(per);
  }
  // runs of the section between sharp corners (a fully smooth section is one closed run)
  const sharp = section.map((s, k) => (s[2] === 's' ? k : -1)).filter((k) => k >= 0);
  const runs: number[][] = [];
  if (!sharp.length) runs.push([...Array(S + 1).keys()]);
  else
    for (let q = 0; q < sharp.length; q++) {
      const a = sharp[q], b = sharp[(q + 1) % sharp.length] + (q === sharp.length - 1 ? S : 0);
      const run: number[] = [];
      for (let k = a; k <= b; k++) run.push(k);
      runs.push(run);
    }
  const P = new THREE.Vector3(), N = new THREE.Vector3();
  const smooth = !sharp.length;
  for (const run of runs) {
    const p0 = pc[run[0]], p1 = run[run.length - 1] >= S ? per + pc[run[run.length - 1] - S] : pc[run[run.length - 1]];
    const sub: Rect = [rect[0], rect[1] + (p0 / per) * rect[3], rect[2], ((p1 - p0) / per) * rect[3]];
    const pt = (v: number) => {
      const x = Math.min(run.length - 1 - 1e-9, Math.max(0, v) * (run.length - 1));
      const i = Math.floor(x), f = x - i;
      const a = section[run[i] % S], b = section[run[i + 1] % S];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] as const;
    };
    m.grid(n - 1, run.length - 1, (u, v, out) => {
      frame(Math.min(1, Math.max(0, u)), P, N);
      const [sx, sy] = pt(v);
      const k = o.scale ? o.scale(Math.min(1, Math.max(0, u))) : 1;
      out.set(P.x + sx * k, P.y + N.y * sy * k, P.z + N.z * sy * k);
    }, sub, L, p1 - p0, smooth || run.length > 2 ? { duvOff: [0, p0] } : {
      duvOff: [0, p0],
      normal: (u, _v, out) => {
        frame(u, P, N);
        const a = section[run[0] % S], b = section[run[1] % S];
        const ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1;
        // outward normal of a section edge (polygon counter-clockwise in (side, up))
        const nx = ey / l, ny = -ex / l;
        out.set(nx, N.y * ny, N.z * ny).normalize();
      },
    });
  }
  if (o.caps !== false) {
    const cr = o.capRect ?? rect;
    for (const end of [0, 1]) {
      frame(end, P, N);
      const k = o.scale ? o.scale(end) : 1;
      const T = new THREE.Vector3(0, N.z, -N.y).multiplyScalar(end ? 1 : -1); // tangent (out of the end)
      const base = m.vertexCount;
      const c = P.clone();
      const pts2 = section.map((s) => new THREE.Vector3(P.x + s[0] * k, P.y + N.y * s[1] * k, P.z + N.z * s[1] * k));
      const A = m.atlas;
      const push = (q: THREE.Vector3, u: number, v: number) => {
        m.pos.push(q.x, q.y, q.z);
        m.nor.push(T.x, T.y, T.z);
        m.uv.push((cr[0] + u * cr[2]) / A, 1 - (cr[1] + v * cr[3]) / A);
        m.duv.push(u * 0.05, v * 0.05);
      };
      push(c, 0.5, 0.5);
      pts2.forEach((q, i) => push(q, 0.5 + 0.5 * Math.cos((i / S) * Math.PI * 2), 0.5 + 0.5 * Math.sin((i / S) * Math.PI * 2)));
      for (let i = 0; i < S; i++) {
        const a = base + 1 + i, b = base + 1 + ((i + 1) % S);
        if (end) m.idx.push(base, b, a);
        else m.idx.push(base, a, b);
      }
    }
  }
  return L;
}

/** round section for sweepYZ (smooth) */
export const roundSection = (r: number, n = 10) => Array.from({ length: n }, (_, k) => [Math.cos((k / n) * Math.PI * 2) * r, Math.sin((k / n) * Math.PI * 2) * r] as const);

/** flat bar section, w wide (along x) and t thick, with a small arris on each corner */
export function barSection(w: number, t: number, arris = 0.0015): (readonly [number, number, 's'?])[] {
  const hw = w / 2, ht = t / 2, a = Math.min(arris, ht * 0.6, hw * 0.6);
  // counter-clockwise in (side, up), each corner chamfered; faces crease at the chamfers
  return [
    [hw, -ht + a, 's'], [hw, ht - a, 's'], [hw - a, ht, 's'], [-hw + a, ht, 's'],
    [-hw, ht - a, 's'], [-hw, -ht + a, 's'], [-hw + a, -ht, 's'], [hw - a, -ht, 's'],
  ];
}

// ---- boxes, plates and fasteners --------------------------------------------------------------

/**
 * Box with rounded (single-segment, smooth-shaded) edges of radius r, centred at the origin, then
 * moved by `m4`. Faces are laid out in the rect as a strip: the four sides in a row, top and bottom
 * beside them.
 */
export function rbox(m: Mesher, w: number, h: number, d: number, r: number, rect: Rect, m4?: THREE.Matrix4, o: { seg?: number; noBottom?: boolean } = {}) {
  const from = m.vertexCount;
  const seg = o.seg ?? 2;
  r = Math.min(r, w / 2, h / 2, d / 2);
  const per = 2 * (w + d);
  const rowH = h / (h + Math.max(w, d));
  const faces: { n: [number, number, number]; ux: [number, number, number]; uy: [number, number, number]; su: number; sv: number; rect: Rect }[] = [];
  let x = 0;
  const side = (n: [number, number, number], ux: [number, number, number], su: number) => {
    faces.push({ n, ux, uy: [0, 1, 0], su, sv: h, rect: [rect[0] + (x / per) * rect[2], rect[1], (su / per) * rect[2], rect[3] * rowH] });
    x += su;
  };
  side([0, 0, 1], [1, 0, 0], w);
  side([1, 0, 0], [0, 0, -1], d);
  side([0, 0, -1], [-1, 0, 0], w);
  side([-1, 0, 0], [0, 0, 1], d);
  const capW = (w / per) * rect[2], capH = rect[3] * (1 - rowH);
  faces.push({ n: [0, 1, 0], ux: [1, 0, 0], uy: [0, 0, -1], su: w, sv: d, rect: [rect[0], rect[1] + rect[3] * rowH, capW, capH] });
  if (!o.noBottom) faces.push({ n: [0, -1, 0], ux: [1, 0, 0], uy: [0, 0, 1], su: w, sv: d, rect: [rect[0] + capW, rect[1] + rect[3] * rowH, capW, capH] });
  const half = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r);
  // grid lines: edge, edge + r, ..., so the rounding has its own ring of vertices
  const line = (s: number) => {
    const k = Math.min(0.49, r / s);
    const out = [0];
    for (let i = 1; i <= seg; i++) out.push((k * i) / seg);
    for (let i = seg; i >= 0; i--) out.push(1 - (k * i) / seg);
    return out;
  };
  for (const f of faces) {
    const us = line(f.su), vs = line(f.sv);
    const warp = (t: number, l: number[]) => {
      const x2 = Math.min(l.length - 1 - 1e-9, Math.max(0, t) * (l.length - 1));
      const i = Math.floor(x2);
      return l[i] + (l[i + 1] - l[i]) * (x2 - i);
    };
    const N = new THREE.Vector3(...f.n), UX = new THREE.Vector3(...f.ux), UY = new THREE.Vector3(...f.uy);
    const hn = Math.abs(N.x) * w / 2 + Math.abs(N.y) * h / 2 + Math.abs(N.z) * d / 2;
    const place = (u: number, v: number, out: THREE.Vector3, nOut?: THREE.Vector3) => {
      const a = warp(u, us), b = warp(v, vs);
      out.copy(N).multiplyScalar(hn).addScaledVector(UX, (a - 0.5) * f.su).addScaledVector(UY, (b - 0.5) * f.sv);
      const cl = _c.set(THREE.MathUtils.clamp(out.x, -half.x, half.x), THREE.MathUtils.clamp(out.y, -half.y, half.y), THREE.MathUtils.clamp(out.z, -half.z, half.z));
      const dir = _b.subVectors(out, cl);
      if (dir.lengthSq() < 1e-14) dir.copy(N);
      dir.normalize();
      out.copy(cl).addScaledVector(dir, r);
      nOut?.copy(dir);
    };
    // the atlas keeps the unwarped (u, v) so texel density stays even
    const base = m.vertexCount;
    m.grid(us.length - 1, vs.length - 1, (u, v, out) => place(u, v, out), f.rect, f.su, f.sv, { normal: (u, v, out) => place(u, v, _a, out) });
    // re-map uv to the warped parameters (grid() spaced them evenly)
    const wn = us.length;
    for (let j = 0; j < vs.length; j++)
      for (let i = 0; i < us.length; i++) {
        const k = base + j * wn + i;
        m.uv[k * 2] = (f.rect[0] + us[i] * f.rect[2]) / m.atlas;
        m.uv[k * 2 + 1] = 1 - (f.rect[1] + (1 - vs[j]) * f.rect[3]) / m.atlas;
        m.duv[k * 2] = us[i] * f.su;
        m.duv[k * 2 + 1] = vs[j] * f.sv;
      }
  }
  if (m4) m.transform(from, m4);
}

/**
 * Hex-head bolt with a washer, standing on the xz plane at the origin with its axis along +y, then
 * moved by m4. af: across flats; h: head height. All bolts of an object share one small rect.
 */
export function hexBolt(m: Mesher, af: number, h: number, rect: Rect, m4: THREE.Matrix4, o: { washer?: number; stud?: number; q?: number } = {}) {
  const from = m.vertexCount;
  const R = af / Math.sqrt(3); // across corners / 2
  const half: Rect = [rect[0], rect[1], rect[2], rect[3] * 0.5];
  const top: Rect = [rect[0], rect[1] + rect[3] * 0.5, rect[2] * 0.5, rect[3] * 0.5];
  const wr: Rect = [rect[0] + rect[2] * 0.5, rect[1] + rect[3] * 0.5, rect[2] * 0.5, rect[3] * 0.5];
  const wh = o.washer ? 0.0025 : 0;
  if (o.washer && (o.q ?? 0) < 2) {
    const r = o.washer;
    lathe(m, [[0.001, wh], [r - 0.0005, wh, 's'], [r, wh - 0.0005, 's'], [r, 0]], wr, { seg: 16, sub: 1 });
  }
  // six flat sides
  for (let k = 0; k < 6; k++) {
    const a0 = (k / 6) * Math.PI * 2, a1 = ((k + 1) / 6) * Math.PI * 2;
    const p0 = new THREE.Vector3(Math.sin(a0) * R, wh, Math.cos(a0) * R), p1 = new THREE.Vector3(Math.sin(a1) * R, wh, Math.cos(a1) * R);
    const cham = h * 0.82;
    m.quad(p0, p1, p1.clone().setY(wh + cham), p0.clone().setY(wh + cham), [half[0] + (k / 6) * half[2], half[1], half[2] / 6, half[3]]);
  }
  // chamfered crown: a cone ring up to the flat top (30 degree chamfer of a real hex head)
  const rt = (af / 2) * 0.93;
  lathe(m, [[R, wh + h * 0.82, 's'], [rt, wh + h, 's'], [0.0001, wh + h]], top, { seg: 6, sub: 1, seam: 0 });
  if (o.stud) {
    // thread end standing proud of a nut
    lathe(m, [[af * 0.3, wh + h, 's'], [af * 0.3, wh + h + o.stud, 's'], [af * 0.24, wh + h + o.stud + 0.002, 's'], [0.0001, wh + h + o.stud + 0.002]], top, { seg: 10, sub: 1 });
  }
  m.transform(from, m4);
}

export const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
export const RT = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
