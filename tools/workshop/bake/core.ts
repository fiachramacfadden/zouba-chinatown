import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

// Texture baker for the close-up objects. From an object's LOD 0 geometry (with its atlas uv) it
// makes per-texel surface data: world position and normal, metres per texel, ambient occlusion
// (ray cast, ground included), distance to the nearest convex edge (where paint wears) and to the
// nearest concave crease (where dirt collects), and smooth curvature. A recipe (recipes/*.ts) then
// paints albedo, height and roughness from those in world space, so marks carry across uv seams.

export interface GBuf {
  S: number;
  /** 1 where a texel belongs to the surface (before dilation) */
  mask: Uint8Array;
  pos: Float32Array;
  nor: Float32Array;
  /** metres per texel along u and v */
  mu: Float32Array;
  mv: Float32Array;
  ao: Float32Array;
  /** metres to the nearest convex crease / open rim (Infinity beyond the search radius) */
  edge: Float32Array;
  /** metres to the nearest concave crease */
  crease: Float32Array;
  /** smooth curvature, -1 (hollow) .. 1 (ridge) */
  curv: Float32Array;
}

export function hash3(x: number, y: number, z: number, s = 0) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** 3D value noise, 0..1 */
export function vnoise3(x: number, y: number, z: number, s = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const fx = x - x0, fy = y - y0, fz = z - z0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(hash3(x0, y0, z0, s), hash3(x0 + 1, y0, z0, s), sx), l(hash3(x0, y0 + 1, z0, s), hash3(x0 + 1, y0 + 1, z0, s), sx), sy),
    l(l(hash3(x0, y0, z0 + 1, s), hash3(x0 + 1, y0, z0 + 1, s), sx), l(hash3(x0, y0 + 1, z0 + 1, s), hash3(x0 + 1, y0 + 1, z0 + 1, s), sx), sy),
    sz
  );
}

export function fbm3(x: number, y: number, z: number, oct = 4, s = 0) {
  let a = 0.5, f = 1, sum = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    sum += a * vnoise3(x * f, y * f, z * f, s + i * 17);
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return sum / n;
}

export function rasterize(geo: THREE.BufferGeometry, S: number): GBuf {
  const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, I = geo.index!;
  const gb: GBuf = {
    S, mask: new Uint8Array(S * S), pos: new Float32Array(S * S * 3), nor: new Float32Array(S * S * 3), mu: new Float32Array(S * S), mv: new Float32Array(S * S),
    ao: new Float32Array(S * S).fill(1), edge: new Float32Array(S * S).fill(Infinity), crease: new Float32Array(S * S).fill(Infinity), curv: new Float32Array(S * S),
  };
  const curvV = vertexCurvature(geo);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < I.count; t += 3) {
    const i0 = I.getX(t), i1 = I.getX(t + 1), i2 = I.getX(t + 2);
    const x0 = U.getX(i0) * S, y0 = (1 - U.getY(i0)) * S, x1 = U.getX(i1) * S, y1 = (1 - U.getY(i1)) * S, x2 = U.getX(i2) * S, y2 = (1 - U.getY(i2)) * S;
    const det = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
    if (Math.abs(det) < 1e-9) continue;
    a.fromBufferAttribute(P, i0); b.fromBufferAttribute(P, i1); c.fromBufferAttribute(P, i2);
    // metres per texel along u (x) and v (y): P is affine in (x, y) over the triangle
    const e1x = x1 - x0, e1y = y1 - y0, e2x = x2 - x0, e2y = y2 - y0;
    const d = e1x * e2y - e2x * e1y;
    const dPdx = b.clone().sub(a).multiplyScalar(e2y / d).addScaledVector(c.clone().sub(a), -e1y / d);
    const dPdy = c.clone().sub(a).multiplyScalar(e1x / d).addScaledVector(b.clone().sub(a), -e2x / d);
    const mu = dPdx.length(), mv = dPdy.length();
    // half a texel of slack so shared edges leave no gaps
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2) - 1)), maxX = Math.min(S - 1, Math.ceil(Math.max(x0, x1, x2) + 1));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2) - 1)), maxY = Math.min(S - 1, Math.ceil(Math.max(y0, y1, y2) + 1));
    const slack = 0.75 / Math.sqrt(Math.abs(det));
    for (let y = minY; y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5, py = y + 0.5;
        let w0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / det;
        let w1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / det;
        let w2 = 1 - w0 - w1;
        if (w0 < -slack || w1 < -slack || w2 < -slack) continue;
        const k = y * S + x;
        const inside = w0 >= 0 && w1 >= 0 && w2 >= 0;
        if (gb.mask[k] === 2 && !inside) continue; // a texel properly inside another triangle keeps it
        w0 = Math.max(0, w0); w1 = Math.max(0, w1); w2 = Math.max(0, w2);
        const ws = w0 + w1 + w2;
        w0 /= ws; w1 /= ws; w2 /= ws;
        gb.mask[k] = inside ? 2 : 1;
        gb.pos[k * 3] = a.x * w0 + b.x * w1 + c.x * w2;
        gb.pos[k * 3 + 1] = a.y * w0 + b.y * w1 + c.y * w2;
        gb.pos[k * 3 + 2] = a.z * w0 + b.z * w1 + c.z * w2;
        let nx = N.getX(i0) * w0 + N.getX(i1) * w1 + N.getX(i2) * w2, ny = N.getY(i0) * w0 + N.getY(i1) * w1 + N.getY(i2) * w2, nz = N.getZ(i0) * w0 + N.getZ(i1) * w1 + N.getZ(i2) * w2;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        gb.nor[k * 3] = nx; gb.nor[k * 3 + 1] = ny; gb.nor[k * 3 + 2] = nz;
        gb.mu[k] = mu; gb.mv[k] = mv;
        gb.curv[k] = curvV[i0] * w0 + curvV[i1] * w1 + curvV[i2] * w2;
      }
  }
  for (let k = 0; k < S * S; k++) if (gb.mask[k]) gb.mask[k] = 1;
  return gb;
}

function weld(geo: THREE.BufferGeometry) {
  const P = geo.attributes.position;
  const ids = new Int32Array(P.count);
  const map = new Map<string, number>();
  let n = 0;
  for (let i = 0; i < P.count; i++) {
    const k = `${Math.round(P.getX(i) * 20000)},${Math.round(P.getY(i) * 20000)},${Math.round(P.getZ(i) * 20000)}`;
    let id = map.get(k);
    if (id === undefined) map.set(k, (id = n++));
    ids[i] = id;
  }
  return { ids, n };
}

/** Per-vertex smooth curvature: > 0 on ridges, < 0 in hollows (about -1..1). */
function vertexCurvature(geo: THREE.BufferGeometry): Float32Array {
  const P = geo.attributes.position, I = geo.index!;
  const { ids, n } = weld(geo);
  const nsum = new Float32Array(n * 3);
  const tris: number[][] = Array.from({ length: n }, () => []);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), fn = new THREE.Vector3();
  for (let t = 0; t < I.count; t += 3) {
    const i0 = I.getX(t), i1 = I.getX(t + 1), i2 = I.getX(t + 2);
    a.fromBufferAttribute(P, i0); b.fromBufferAttribute(P, i1); c.fromBufferAttribute(P, i2);
    fn.crossVectors(b.clone().sub(a), c.clone().sub(a));
    if (fn.lengthSq() < 1e-16) continue;
    fn.normalize();
    for (const i of [i0, i1, i2]) {
      const w = ids[i];
      nsum[w * 3] += fn.x; nsum[w * 3 + 1] += fn.y; nsum[w * 3 + 2] += fn.z;
      tris[w].push(t);
    }
  }
  const cw = new Float32Array(n);
  const v = new THREE.Vector3(), cen = new THREE.Vector3(), N = new THREE.Vector3();
  const first = new Int32Array(n).fill(-1);
  for (let i = 0; i < P.count; i++) if (first[ids[i]] < 0) first[ids[i]] = i;
  for (let w = 0; w < n; w++) {
    N.set(nsum[w * 3], nsum[w * 3 + 1], nsum[w * 3 + 2]);
    if (N.lengthSq() < 1e-12) continue;
    N.normalize();
    v.fromBufferAttribute(P, first[w]);
    let num = 0, den = 0;
    for (const t of tris[w]) {
      a.fromBufferAttribute(P, I.getX(t)); b.fromBufferAttribute(P, I.getX(t + 1)); c.fromBufferAttribute(P, I.getX(t + 2));
      cen.copy(a).add(b).add(c).multiplyScalar(1 / 3);
      const dv = v.clone().sub(cen);
      num += dv.dot(N);
      den += dv.length();
    }
    cw[w] = den > 0 ? THREE.MathUtils.clamp((num / den) * 2.2, -1, 1) : 0;
  }
  const out = new Float32Array(P.count);
  for (let i = 0; i < P.count; i++) out[i] = cw[ids[i]];
  return out;
}

/** Ray-cast ambient occlusion into gb.ao (1 = open). The ground at y = 0 occludes too. */
export function bakeAO(gb: GBuf, geo: THREE.BufferGeometry, o: { rays?: number; maxDist?: number; ground?: boolean } = {}) {
  const rays = o.rays ?? 24, maxD = o.maxDist ?? 0.3;
  const bvh = new MeshBVH(geo);
  const ray = new THREE.Ray();
  const n = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
  const S = gb.S;
  // fixed stratified cosine-weighted directions, turned per texel
  const dirs: [number, number, number][] = [];
  for (let i = 0; i < rays; i++) {
    const u = (i + 0.5) / rays, v = (i * 0.61803398875) % 1;
    const r = Math.sqrt(u), ph = v * Math.PI * 2;
    dirs.push([r * Math.cos(ph), r * Math.sin(ph), Math.sqrt(1 - u)]);
  }
  for (let k = 0; k < S * S; k++) {
    if (!gb.mask[k]) continue;
    n.set(gb.nor[k * 3], gb.nor[k * 3 + 1], gb.nor[k * 3 + 2]);
    if (Math.abs(n.y) < 0.9) t1.set(0, 1, 0).cross(n).normalize();
    else t1.set(1, 0, 0).cross(n).normalize();
    t2.crossVectors(n, t1);
    const rot = hash3(k % S, (k / S) | 0, 7) * Math.PI * 2, cr = Math.cos(rot), sr = Math.sin(rot);
    ray.origin.set(gb.pos[k * 3], gb.pos[k * 3 + 1], gb.pos[k * 3 + 2]).addScaledVector(n, 0.0006);
    let occ = 0;
    for (const [dx, dy, dz] of dirs) {
      const lx = dx * cr - dy * sr, ly = dx * sr + dy * cr;
      ray.direction.set(t1.x * lx + t2.x * ly + n.x * dz, t1.y * lx + t2.y * ly + n.y * dz, t1.z * lx + t2.z * ly + n.z * dz);
      let tHit = Infinity;
      const hit = bvh.raycastFirst(ray, THREE.DoubleSide, 0, maxD);
      if (hit) tHit = hit.distance;
      if (o.ground !== false && ray.direction.y < -1e-4) tHit = Math.min(tHit, -ray.origin.y / ray.direction.y);
      if (tHit < maxD) {
        const f = 1 - tHit / maxD;
        occ += f * (2 - f); // nearer hits count more
      }
    }
    gb.ao[k] = 1 - occ / rays;
  }
}

/** Distances to convex and concave creases (geometry edges sharper than `angle` degrees) into gb.edge / gb.crease. */
export function bakeEdges(gb: GBuf, geo: THREE.BufferGeometry, o: { angle?: number; maxEdge?: number; maxCrease?: number } = {}) {
  const P = geo.attributes.position, I = geo.index!;
  const { ids } = weld(geo);
  const cosT = Math.cos(((o.angle ?? 30) * Math.PI) / 180);
  const maxE = o.maxEdge ?? 0.012, maxC = o.maxCrease ?? 0.035;
  interface E { a: number; b: number; n: THREE.Vector3[]; opp: THREE.Vector3[] }
  const edges = new Map<number, E>();
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3();
  const NV = 1 << 20;
  for (let t = 0; t < I.count; t += 3) {
    const tri = [I.getX(t), I.getX(t + 1), I.getX(t + 2)];
    pa.fromBufferAttribute(P, tri[0]); pb.fromBufferAttribute(P, tri[1]); pc.fromBufferAttribute(P, tri[2]);
    const fn = new THREE.Vector3().crossVectors(pb.clone().sub(pa), pc.clone().sub(pa));
    if (fn.lengthSq() < 1e-16) continue;
    fn.normalize();
    for (let e = 0; e < 3; e++) {
      const i = tri[e], j = tri[(e + 1) % 3], kOpp = tri[(e + 2) % 3];
      const wi = ids[i], wj = ids[j];
      if (wi === wj) continue;
      const key = Math.min(wi, wj) * NV + Math.max(wi, wj);
      let E = edges.get(key);
      if (!E) edges.set(key, (E = { a: i, b: j, n: [], opp: [] }));
      E.n.push(fn);
      E.opp.push(new THREE.Vector3().fromBufferAttribute(P, kOpp));
    }
  }
  interface Seg { a: THREE.Vector3; b: THREE.Vector3; n0: THREE.Vector3; n1: THREE.Vector3 | null; convex: boolean }
  const segs: Seg[] = [];
  for (const E of edges.values()) {
    const a = new THREE.Vector3().fromBufferAttribute(P, E.a), b = new THREE.Vector3().fromBufferAttribute(P, E.b);
    if (E.n.length === 1) segs.push({ a, b, n0: E.n[0], n1: null, convex: true });
    else if (E.n.length === 2 && E.n[0].dot(E.n[1]) < cosT) {
      const convex = E.n[0].dot(E.opp[1].clone().sub(a)) < 0;
      segs.push({ a, b, n0: E.n[0], n1: E.n[1], convex });
    }
  }
  const cell = Math.max(maxE, maxC);
  const grid = new Map<string, number[]>();
  const ck = (x: number, y: number, z: number) => `${x},${y},${z}`;
  segs.forEach((s, si) => {
    const x0 = Math.floor((Math.min(s.a.x, s.b.x) - cell) / cell), x1 = Math.floor((Math.max(s.a.x, s.b.x) + cell) / cell);
    const y0 = Math.floor((Math.min(s.a.y, s.b.y) - cell) / cell), y1 = Math.floor((Math.max(s.a.y, s.b.y) + cell) / cell);
    const z0 = Math.floor((Math.min(s.a.z, s.b.z) - cell) / cell), z1 = Math.floor((Math.max(s.a.z, s.b.z) + cell) / cell);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const k = ck(x, y, z);
      let l = grid.get(k);
      if (!l) grid.set(k, (l = []));
      l.push(si);
    }
  });
  const p = new THREE.Vector3(), ab = new THREE.Vector3(), n = new THREE.Vector3();
  const S = gb.S;
  for (let k = 0; k < S * S; k++) {
    if (!gb.mask[k]) continue;
    p.set(gb.pos[k * 3], gb.pos[k * 3 + 1], gb.pos[k * 3 + 2]);
    n.set(gb.nor[k * 3], gb.nor[k * 3 + 1], gb.nor[k * 3 + 2]);
    const l = grid.get(ck(Math.floor(p.x / cell), Math.floor(p.y / cell), Math.floor(p.z / cell)));
    if (!l) continue;
    let dE = Infinity, dC = Infinity;
    for (const si of l) {
      const s = segs[si];
      // only edges of the surface this texel is on (not the far side of a thin plate)
      if (Math.max(s.n0.dot(n), s.n1 ? s.n1.dot(n) : -1) < 0.5) continue;
      ab.subVectors(s.b, s.a);
      const t = THREE.MathUtils.clamp(p.clone().sub(s.a).dot(ab) / ab.lengthSq(), 0, 1);
      const d = p.distanceTo(pa.copy(s.a).addScaledVector(ab, t));
      if (s.convex) dE = Math.min(dE, d);
      else dC = Math.min(dC, d);
    }
    if (dE <= maxE) gb.edge[k] = dE;
    if (dC <= maxC) gb.crease[k] = dC;
  }
}

// ---- fields -----------------------------------------------------------------------------------

export type Field = Float32Array;
export const field = (gb: GBuf, fn: (k: number, x: number, y: number, z: number) => number): Field => {
  const f = new Float32Array(gb.S * gb.S);
  for (let k = 0; k < f.length; k++) if (gb.mask[k]) f[k] = fn(k, gb.pos[k * 3], gb.pos[k * 3 + 1], gb.pos[k * 3 + 2]);
  return f;
};
export const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Mask-aware blur (several box passes ~ gaussian) of a field over covered texels. */
export function blur(gb: GBuf, f: Field, radius: number, passes = 2): Field {
  const S = gb.S;
  let src = f;
  for (let p = 0; p < passes * 2; p++) {
    const dst = new Float32Array(S * S);
    const horiz = p % 2 === 0;
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const k = y * S + x;
        if (!gb.mask[k]) continue;
        let sum = 0, n = 0;
        for (let d = -radius; d <= radius; d++) {
          const xx = horiz ? x + d : x, yy = horiz ? y : y + d;
          if (xx < 0 || yy < 0 || xx >= S || yy >= S) continue;
          const kk = yy * S + xx;
          if (!gb.mask[kk]) continue;
          sum += src[kk];
          n++;
        }
        dst[k] = n ? sum / n : src[k];
      }
    src = dst;
  }
  return src;
}

/**
 * Random marks in world space (chips, spots): returns per texel the strongest mark as 0..1 and its
 * id. Marks are seeded at covered texels with probability weight(k).
 */
export function scatter(gb: GBuf, count: number, seed: number, weight: (k: number) => number, radius: (i: number) => number, rough = 0.6): { v: Field; id: Int32Array } {
  const S = gb.S;
  const cand: number[] = [];
  const wts: number[] = [];
  let total = 0;
  for (let k = 0; k < S * S; k += 7) {
    if (!gb.mask[k]) continue;
    const w = weight(k) * gb.mu[k] * gb.mv[k] * 1e6; // by surface area
    if (w <= 0) continue;
    total += w;
    cand.push(k);
    wts.push(total);
  }
  const marks: { x: number; y: number; z: number; r: number }[] = [];
  let s = seed >>> 0;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < count && cand.length; i++) {
    const t = rnd() * total;
    let lo = 0, hi = wts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (wts[mid] < t) lo = mid + 1;
      else hi = mid;
    }
    const k = cand[lo];
    marks.push({ x: gb.pos[k * 3], y: gb.pos[k * 3 + 1], z: gb.pos[k * 3 + 2], r: radius(i) });
  }
  const rMax = Math.max(1e-4, ...marks.map((m) => m.r)) * 1.5;
  const grid = new Map<string, number[]>();
  marks.forEach((m, i) => {
    for (let x = Math.floor((m.x - rMax) / rMax); x <= Math.floor((m.x + rMax) / rMax); x++)
      for (let y = Math.floor((m.y - rMax) / rMax); y <= Math.floor((m.y + rMax) / rMax); y++)
        for (let z = Math.floor((m.z - rMax) / rMax); z <= Math.floor((m.z + rMax) / rMax); z++) {
          const key = `${x},${y},${z}`;
          let l = grid.get(key);
          if (!l) grid.set(key, (l = []));
          l.push(i);
        }
  });
  const v = new Float32Array(S * S), id = new Int32Array(S * S).fill(-1);
  for (let k = 0; k < S * S; k++) {
    if (!gb.mask[k]) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    const l = grid.get(`${Math.floor(x / rMax)},${Math.floor(y / rMax)},${Math.floor(z / rMax)}`);
    if (!l) continue;
    for (const i of l) {
      const m = marks[i];
      const d = Math.hypot(x - m.x, y - m.y, z - m.z);
      // ragged outline: the radius varies with a fine noise around the mark
      // (two scales, contrast-stretched: flakes with bays and spurs, not discs)
      const n1 = fbm3(x / (m.r * 1.1) + i * 3.1, y / (m.r * 1.1), z / (m.r * 1.1), 2, 5), n2 = fbm3(x / (m.r * 0.3) + i, y / (m.r * 0.3), z / (m.r * 0.3), 2, 6);
      const nn = Math.min(1, Math.max(0, (n1 - 0.5) * 2.6 + (n2 - 0.5) * 1.1 + 0.5));
      const rr = m.r * (1 - rough + 2 * rough * nn);
      if (rr <= 0) continue;
      const q = 1 - d / rr;
      if (q > v[k]) {
        v[k] = Math.min(1, q);
        id[k] = i;
      }
    }
  }
  return { v, id };
}

// ---- output -----------------------------------------------------------------------------------

/** Normal map (tangent space, OpenGL convention) from a height field in metres. */
export function heightToNormal(gb: GBuf, h: Field, out: Uint8ClampedArray) {
  const S = gb.S;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const k = y * S + x;
      let nx = 0, ny = 0;
      if (gb.mask[k]) {
        const l = x > 0 && gb.mask[k - 1] ? k - 1 : k, r = x < S - 1 && gb.mask[k + 1] ? k + 1 : k;
        const u = y > 0 && gb.mask[k - S] ? k - S : k, d = y < S - 1 && gb.mask[k + S] ? k + S : k;
        // a jump across a uv seam is not relief: ignore neighbours that are far away in space
        const near = (a: number, b: number) => Math.hypot(gb.pos[a * 3] - gb.pos[b * 3], gb.pos[a * 3 + 1] - gb.pos[b * 3 + 1], gb.pos[a * 3 + 2] - gb.pos[b * 3 + 2]) < 6 * Math.max(gb.mu[k], gb.mv[k]);
        if (r !== l && near(l, r)) nx = -(h[r] - h[l]) / ((r - l) * gb.mu[k]);
        if (u !== d && near(u, d)) ny = -(h[u] - h[d]) / (((d - u) / S) * gb.mv[k]); // +v is up the image
      }
      const il = 1 / Math.hypot(nx, ny, 1);
      out[k * 4] = (nx * il * 0.5 + 0.5) * 255;
      out[k * 4 + 1] = (ny * il * 0.5 + 0.5) * 255;
      out[k * 4 + 2] = (il * 0.5 + 0.5) * 255;
      out[k * 4 + 3] = 255;
    }
}

/** Spreads covered texels into the gutters so mip-mapping never pulls in background. */
export function dilate(gb: GBuf, px: Uint8ClampedArray, passes = 12) {
  const S = gb.S;
  let mask = Uint8Array.from(gb.mask);
  for (let p = 0; p < passes; p++) {
    const next = Uint8Array.from(mask);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const k = y * S + x;
        if (mask[k]) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= S || yy >= S) continue;
          const kk = yy * S + xx;
          if (!mask[kk]) continue;
          r += px[kk * 4]; g += px[kk * 4 + 1]; b += px[kk * 4 + 2];
          n++;
        }
        if (n) {
          px[k * 4] = r / n; px[k * 4 + 1] = g / n; px[k * 4 + 2] = b / n; px[k * 4 + 3] = 255;
          next[k] = 1;
        }
      }
    mask = next;
  }
}

export interface BakedImage {
  /** file name under public/textures/objects/ */
  file: string;
  canvas: HTMLCanvasElement;
  quality: number;
}

export function toCanvas(px: Uint8ClampedArray, S: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  c.getContext('2d')!.putImageData(new ImageData(px, S, S), 0, 0);
  return c;
}

const srgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
/** linear 0..1 colour -> sRGB bytes */
export function putLinear(px: Uint8ClampedArray, k: number, r: number, g: number, b: number) {
  px[k * 4] = srgb(clamp01(r)) * 255;
  px[k * 4 + 1] = srgb(clamp01(g)) * 255;
  px[k * 4 + 2] = srgb(clamp01(b)) * 255;
  px[k * 4 + 3] = 255;
}
/** '#rrggbb' (sRGB) -> linear rgb */
export function lin(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}
export const mix3 = (a: readonly number[], b: readonly number[], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Full surface data for a geometry: raster, occlusion, edges. */
export function surfaceData(geo: THREE.BufferGeometry, S: number, o: { rays?: number; aoDist?: number } = {}): GBuf {
  const gb = rasterize(geo, S);
  bakeAO(gb, geo, { rays: o.rays, maxDist: o.aoDist });
  gb.ao = blur(gb, gb.ao, 1, 1);
  bakeEdges(gb, geo);
  return gb;
}
