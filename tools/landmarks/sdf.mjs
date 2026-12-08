// Offline sculpting kit for the landmark statuary: signed-distance primitives with smooth blends,
// surface-nets meshing, quadric decimation to LODs, and a baker that projects paint, fine relief
// (tangent-space normals) and ambient occlusion from the full-detail field onto each low-poly mesh.
// Node only (no dependencies). Units are metres; figures face +z, y is up.

export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
export const hex = (h) => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const hash = (x, y = 0, z = 0) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A sculpture: an ordered list of primitives. Later primitives blend onto the running union. */
export class Sculpt {
  constructor() { this.prims = []; this.decals = []; this.detail = true; this.turn = false; }
  /** bake and mesh the sculpture turned a quarter about y (its +z becomes +x): long animals are then projected in profile */
  quarterTurn() { this.turn = true; return this; }
  /** f(x,y,z) -> distance. o: { col: [r,g,b] | (x,y,z,n)=>[r,g,b], k: blend radius, bs: [x,y,z,r], bias, bump: (x,y,z)=>metres, rough } */
  add(f, bs, o = {}) {
    const p = { f, bs, k: o.k ?? 0, col: o.col ?? [0.8, 0.8, 0.8], bias: o.bias ?? 0, bump: o.bump ?? null, sub: !!o.sub, id: this.prims.length };
    this.prims.push(p);
    return p;
  }
  // --- primitives -------------------------------------------------------------------------
  /** round cone / capsule from a (radius ra) to b (radius rb); optional squash [sx, sz] flattens the section */
  limb(a, b, ra, rb, o = {}) {
    const ba = V.sub(b, a), l2 = V.dot(ba, ba) || 1e-9;
    const f = (x, y, z) => {
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      let t = (px * ba[0] + py * ba[1] + pz * ba[2]) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      return Math.hypot(px - ba[0] * t, py - ba[1] * t, pz - ba[2] * t) - (ra + (rb - ra) * t);
    };
    const c = V.lerp(a, b, 0.5);
    return this.add(f, [c[0], c[1], c[2], Math.sqrt(l2) / 2 + Math.max(ra, rb)], o);
  }
  /** ellipsoid at c with radii r, optionally rotated by rot (3x3 rows = local axes in world space) */
  ball(c, r, o = {}) {
    const R = typeof r === 'number' ? [r, r, r] : r;
    const m = o.rot ?? null, mn = Math.min(R[0], R[1], R[2]);
    const f = (x, y, z) => {
      let px = x - c[0], py = y - c[1], pz = z - c[2];
      if (m) { const qx = px * m[0][0] + py * m[0][1] + pz * m[0][2], qy = px * m[1][0] + py * m[1][1] + pz * m[1][2], qz = px * m[2][0] + py * m[2][1] + pz * m[2][2]; px = qx; py = qy; pz = qz; }
      const k0 = Math.hypot(px / R[0], py / R[1], pz / R[2]);
      const k1 = Math.hypot(px / (R[0] * R[0]), py / (R[1] * R[1]), pz / (R[2] * R[2]));
      return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -mn;
    };
    return this.add(f, [c[0], c[1], c[2], Math.max(R[0], R[1], R[2])], o);
  }
  /** rounded box at c, half-sizes h, corner radius rd, optional rotation */
  box(c, h, rd = 0.005, o = {}) {
    const m = o.rot ?? null;
    const f = (x, y, z) => {
      let px = x - c[0], py = y - c[1], pz = z - c[2];
      if (m) { const qx = px * m[0][0] + py * m[0][1] + pz * m[0][2], qy = px * m[1][0] + py * m[1][1] + pz * m[1][2], qz = px * m[2][0] + py * m[2][1] + pz * m[2][2]; px = qx; py = qy; pz = qz; }
      const dx = Math.abs(px) - h[0] + rd, dy = Math.abs(py) - h[1] + rd, dz = Math.abs(pz) - h[2] + rd;
      return Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dy, dz), 0) - rd;
    };
    return this.add(f, [c[0], c[1], c[2], Math.hypot(h[0], h[1], h[2])], o);
  }
  /** torus (or arc of one) at c in the plane spanned by u, v; ring radius R, tube r; arc = [a0, a1] radians from u toward v */
  ring(c, u, v, R, r, o = {}) {
    const n = V.cross(u, v), arc = o.arc ?? null, r1 = o.r1 ?? r;
    const f = (x, y, z) => {
      const px = x - c[0], py = y - c[1], pz = z - c[2];
      const pu = px * u[0] + py * u[1] + pz * u[2], pv = px * v[0] + py * v[1] + pz * v[2], pn = px * n[0] + py * n[1] + pz * n[2];
      if (!arc) return Math.hypot(Math.hypot(pu, pv) - R, pn) - r;
      let a = Math.atan2(pv, pu);
      const mid = (arc[0] + arc[1]) / 2, half = (arc[1] - arc[0]) / 2;
      a = a - mid; a = Math.atan2(Math.sin(a), Math.cos(a));
      const ac = Math.max(-half, Math.min(half, a)) + mid;
      const t = (ac - arc[0]) / (arc[1] - arc[0]);
      return Math.hypot(pu - R * Math.cos(ac), pv - R * Math.sin(ac), pn) - (r + (r1 - r) * t);
    };
    return this.add(f, [c[0], c[1], c[2], R + Math.max(r, r1)], o);
  }
  /** flat disc / coin: radius R in plane normal n, half-thickness t */
  disc(c, n, R, t, o = {}) {
    const f = (x, y, z) => {
      const px = x - c[0], py = y - c[1], pz = z - c[2];
      const h = px * n[0] + py * n[1] + pz * n[2];
      const rr = Math.hypot(px - n[0] * h, py - n[1] * h, pz - n[2] * h);
      const dx = rr - R, dy = Math.abs(h) - t;
      return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - 0.004;
    };
    return this.add(f, [c[0], c[1], c[2], Math.hypot(R, t) + 0.01], o);
  }
  /** shrink or enlarge everything added since (prim index i0, decal index d0) about point c by factor k */
  scaleSince(i0, d0, c, k) {
    const inv = (x, y, z) => [c[0] + (x - c[0]) / k, c[1] + (y - c[1]) / k, c[2] + (z - c[2]) / k];
    for (let i = i0; i < this.prims.length; i++) { const p = this.prims[i], f = p.f, col = p.col, bump = p.bump;
      p.f = (x, y, z) => { const q = inv(x, y, z); return f(q[0], q[1], q[2]) * k; };
      if (typeof col === 'function') p.col = (x, y, z, n) => { const q = inv(x, y, z); return col(q[0], q[1], q[2], n); };
      if (bump) p.bump = (x, y, z) => { const q = inv(x, y, z); return bump(q[0], q[1], q[2]) * k; };
      p.bs = [c[0] + (p.bs[0] - c[0]) * k, c[1] + (p.bs[1] - c[1]) * k, c[2] + (p.bs[2] - c[2]) * k, p.bs[3] * k]; p.k *= k; p.bias *= k; }
    for (let i = d0; i < this.decals.length; i++) { const d = this.decals[i], t = d.test, col = d.col;
      d.test = (x, y, z, m) => { const q = inv(x, y, z); return t(q[0], q[1], q[2], m); };
      if (typeof col === 'function') d.col = (x, y, z) => { const q = inv(x, y, z); return col(q[0], q[1], q[2]); };
      if (d.bs) d.bs = [c[0] + (d.bs[0] - c[0]) * k, c[1] + (d.bs[1] - c[1]) * k, c[2] + (d.bs[2] - c[2]) * k, d.bs[3] * k]; }
  }
  /** paint-only mark: where test(x,y,z) > 0 the colour is replaced (weight 0..1 blends) */
  decal(test, col, bs = null) { this.decals.push({ test, col, bs }); }

  // --- evaluation -------------------------------------------------------------------------
  /** distance at a point; this.mat = winning primitive */
  d(x, y, z) {
    if (this.turn) { const t = x; x = -z; z = t; }
    let d = 1e9, best = 1e9, mat = null;
    const prims = this.prims, det = this.detail;
    for (let i = 0; i < prims.length; i++) {
      const p = prims[i], b = p.bs;
      const far = Math.hypot(x - b[0], y - b[1], z - b[2]) - b[3];
      if (far > d + p.k + 0.012) continue;
      let di = p.f(x, y, z);
      if (det && p.bump) di -= p.bump(x, y, z);
      if (p.sub) { d = Math.max(d, -di); continue; }
      if (di - p.bias < best) { best = di - p.bias; mat = p; }
      if (p.k > 0) { const h = Math.max(p.k - Math.abs(d - di), 0) / p.k; d = Math.min(d, di) - h * h * p.k * 0.25; }
      else if (di < d) d = di;
    }
    this.mat = mat;
    return d;
  }
  grad(x, y, z, e = 0.0015) {
    const gx = this.d(x + e, y, z) - this.d(x - e, y, z), gy = this.d(x, y + e, z) - this.d(x, y - e, z), gz = this.d(x, y, z + e) - this.d(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    return [gx / l, gy / l, gz / l];
  }
  colour(x, y, z, n) {
    this.d(x, y, z);
    if (this.turn) { const t = x; x = -z; z = t; }
    const m = this.mat;
    let c = m ? (typeof m.col === 'function' ? m.col(x, y, z, n) : m.col) : [1, 0, 1];
    for (const dc of this.decals) {
      if (dc.bs && Math.hypot(x - dc.bs[0], y - dc.bs[1], z - dc.bs[2]) > dc.bs[3]) continue;
      const w = dc.test(x, y, z, m);
      if (w > 0) { const k = typeof dc.col === 'function' ? dc.col(x, y, z) : dc.col; c = w >= 1 ? k : mix(c, k, w); }
    }
    return c;
  }
  ao(x, y, z, n, step = 0.012) {
    let occ = 0, w = 1;
    for (let i = 1; i <= 5; i++) { const h = step * i; occ += w * Math.max(0, h - this.d(x + n[0] * h, y + n[1] * h, z + n[2] * h)) / h; w *= 0.62; }
    return Math.max(0, 1 - occ * 0.62);
  }
  bounds(pad = 0.02) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const p of this.prims) if (!p.sub) { const c = this.turn ? [p.bs[2], p.bs[1], -p.bs[0]] : p.bs; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], c[a] - p.bs[3] - pad); hi[a] = Math.max(hi[a], c[a] + p.bs[3] + pad); } }
    return { lo, hi };
  }
}

/** Naive surface nets over the field. Returns { pos: Float32Array, idx: Uint32Array }. */
export function surfaceNets(sc, cell, clip = null) {
  const saved = sc.detail; sc.detail = false;
  const { lo, hi } = sc.bounds(cell * 2);
  if (clip) for (let a = 0; a < 3; a++) { if (clip.lo?.[a] != null) lo[a] = Math.max(lo[a], clip.lo[a]); if (clip.hi?.[a] != null) hi[a] = Math.min(hi[a], clip.hi[a]); }
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1;
  const g = new Float32Array(nx * ny * nz);
  // coarse pass skips blocks that are far from the surface
  const B = 4;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const cx = lo[0] + (i0 + B / 2) * cell, cy = lo[1] + (j0 + B / 2) * cell, cz = lo[2] + (k0 + B / 2) * cell;
    const dc = sc.d(cx, cy, cz), rad = B * cell * 0.9;
    const skip = Math.abs(dc) > rad * 1.8;
    for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++)
      g[i + nx * (j + ny * k)] = skip ? dc : sc.d(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const at = (i, j, k) => g[i + nx * (j + ny * k)];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0; const c = [];
    for (let q = 0; q < 8; q++) { const v = at(i + (q & 1), j + ((q >> 1) & 1), k + ((q >> 2) & 1)); c.push(v); if (v < 0) mask |= 1 << q; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let a = 0; a < 8; a++) for (let ax = 0; ax < 3; ax++) {
      const b = a | (1 << ax);
      if (b === a) continue;
      if ((c[a] < 0) === (c[b] < 0)) continue;
      const t = c[a] / (c[a] - c[b]);
      sx += (a & 1) + (ax === 0 ? t : 0); sy += ((a >> 1) & 1) + (ax === 1 ? t : 0); sz += ((a >> 2) & 1) + (ax === 2 ? t : 0); n++;
    }
    vid[i + nx * (j + ny * k)] = pos.length / 3;
    pos.push(lo[0] + (i + sx / n) * cell, lo[1] + (j + sy / n) * cell, lo[2] + (k + sz / n) * cell);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = at(i, j, k);
    const id = (a, b, c) => vid[a + nx * (b + ny * c)];
    if ((v0 < 0) !== (at(i + 1, j, k) < 0)) quad(id(i, j - 1, k - 1), id(i, j, k - 1), id(i, j, k), id(i, j - 1, k), v0 >= 0);
    if ((v0 < 0) !== (at(i, j + 1, k) < 0)) quad(id(i - 1, j, k - 1), id(i - 1, j, k), id(i, j, k), id(i, j, k - 1), v0 >= 0);
    if ((v0 < 0) !== (at(i, j, k + 1) < 0)) quad(id(i - 1, j - 1, k), id(i, j - 1, k), id(i, j, k), id(i - 1, j, k), v0 >= 0);
  }
  sc.detail = saved;
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

/** Quadric edge-collapse decimation (Garland-Heckbert, best of endpoints/midpoint) to about `target` triangles. */
export function decimate(mesh, target) {
  const P = Array.from({ length: mesh.pos.length / 3 }, (_, i) => [mesh.pos[i * 3], mesh.pos[i * 3 + 1], mesh.pos[i * 3 + 2]]);
  const F = [];
  for (let i = 0; i < mesh.idx.length; i += 3) F.push([mesh.idx[i], mesh.idx[i + 1], mesh.idx[i + 2]]);
  const nv = P.length;
  const Q = Array.from({ length: nv }, () => new Float64Array(10));
  const vf = Array.from({ length: nv }, () => new Set());
  const alive = new Uint8Array(F.length).fill(1);
  const fnorm = (f) => { const a = P[f[0]], b = P[f[1]], c = P[f[2]]; return V.cross(V.sub(b, a), V.sub(c, a)); };
  for (let fi = 0; fi < F.length; fi++) {
    const f = F[fi]; let n = fnorm(f); const l = V.len(n);
    if (l < 1e-14) { alive[fi] = 0; continue; }
    n = V.mul(n, 1 / l); const d = -V.dot(n, P[f[0]]);
    const q = [n[0] * n[0], n[0] * n[1], n[0] * n[2], n[0] * d, n[1] * n[1], n[1] * n[2], n[1] * d, n[2] * n[2], n[2] * d, d * d];
    for (const v of f) { for (let k = 0; k < 10; k++) Q[v][k] += q[k] * l; vf[v].add(fi); }
  }
  const qerr = (q, p) => q[0] * p[0] * p[0] + 2 * q[1] * p[0] * p[1] + 2 * q[2] * p[0] * p[2] + 2 * q[3] * p[0] + q[4] * p[1] * p[1] + 2 * q[5] * p[1] * p[2] + 2 * q[6] * p[1] + q[7] * p[2] * p[2] + 2 * q[8] * p[2] + q[9];
  const ver = new Uint32Array(nv), dead = new Uint8Array(nv);
  const heap = [];
  const push = (e) => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p].c <= heap[i].c) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l].c < heap[m].c) m = l; if (r < heap.length && heap[r].c < heap[m].c) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const cand = (a, b) => {
    const q = new Float64Array(10); for (let k = 0; k < 10; k++) q[k] = Q[a][k] + Q[b][k];
    let best = null, bc = 1e30;
    for (const p of [P[a], P[b], V.lerp(P[a], P[b], 0.5)]) { const c = qerr(q, p); if (c < bc) { bc = c; best = p; } }
    const el = V.len(V.sub(P[a], P[b])); push({ a, b, va: ver[a], vb: ver[b], c: bc + 2e-7 * el * el * el * el + 1e-12 * el, p: best });
  };
  const seen = new Set();
  for (const f of F) for (let k = 0; k < 3; k++) { const a = Math.min(f[k], f[(k + 1) % 3]), b = Math.max(f[k], f[(k + 1) % 3]); const key = a * nv + b; if (!seen.has(key)) { seen.add(key); cand(a, b); } }
  let nf = 0; for (let i = 0; i < F.length; i++) nf += alive[i];
  while (nf > target && heap.length) {
    const e = pop();
    if (dead[e.a] || dead[e.b] || ver[e.a] !== e.va || ver[e.b] !== e.vb) continue;
    const { a, b, p } = e;
    // link condition: the two ends must share exactly the two vertices opposite the edge, or the collapse pinches the surface into a fin
    let bad = false;
    {
      const na = new Set(), nbb = new Set();
      for (const fi of vf[a]) for (const v of F[fi]) if (v !== a) na.add(v);
      for (const fi of vf[b]) for (const v of F[fi]) if (v !== b) nbb.add(v);
      let common = 0; for (const v of na) if (nbb.has(v)) common++;
      if (common !== 2) bad = true;
    }
    // and it must not flip a surviving face
    if (!bad)
    for (const v of [a, b]) { for (const fi of vf[v]) { const f = F[fi]; if (f.includes(a) && f.includes(b)) continue; const n0 = fnorm(f); const old = P[v]; P[v] = p; const n1 = fnorm(f); P[v] = old; if (V.dot(n0, n1) < 0.15 * V.len(n0) * V.len(n1)) { bad = true; break; } } if (bad) break; }
    if (bad) { if ((e.tries ?? 0) < 2) push({ ...e, c: e.c * 4 + 1e-10, tries: (e.tries ?? 0) + 1 }); continue; }
    P[a] = p; for (let k = 0; k < 10; k++) Q[a][k] += Q[b][k];
    dead[b] = 1; ver[a]++;
    for (const fi of vf[b]) { const f = F[fi]; if (f.includes(a)) { alive[fi] = 0; nf--; for (const v of f) if (v !== b) vf[v].delete(fi); } else { f[f.indexOf(b)] = a; vf[a].add(fi); } }
    vf[b].clear();
    const nb = new Set();
    for (const fi of vf[a]) for (const v of F[fi]) if (v !== a) nb.add(v);
    for (const v of nb) { cand(Math.min(a, v), Math.max(a, v)); }
  }
  const remap = new Int32Array(nv).fill(-1); const pos = [], idx = [];
  for (let fi = 0; fi < F.length; fi++) { if (!alive[fi]) continue; const f = F[fi]; if (f[0] === f[1] || f[1] === f[2] || f[0] === f[2]) continue; for (const v of f) { if (remap[v] < 0) { remap[v] = pos.length / 3; pos.push(P[v][0], P[v][1], P[v][2]); } idx.push(remap[v]); } }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

/** Drop triangles that face the wall behind the figure (normal z below `nzMin`) and lie behind `zMax`. */
export function cullBack(mesh, nzMin = -0.35, zMax = 1e9) {
  const idx = [];
  for (let i = 0; i < mesh.idx.length; i += 3) {
    const a = mesh.idx[i] * 3, b = mesh.idx[i + 1] * 3, c = mesh.idx[i + 2] * 3;
    const ux = mesh.pos[b] - mesh.pos[a], uy = mesh.pos[b + 1] - mesh.pos[a + 1], uz = mesh.pos[b + 2] - mesh.pos[a + 2];
    const vx = mesh.pos[c] - mesh.pos[a], vy = mesh.pos[c + 1] - mesh.pos[a + 1], vz = mesh.pos[c + 2] - mesh.pos[a + 2];
    const n = V.norm([uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]);
    const zc = (mesh.pos[a + 2] + mesh.pos[b + 2] + mesh.pos[c + 2]) / 3;
    if (n[2] < nzMin && zc < zMax) continue;
    idx.push(mesh.idx[i], mesh.idx[i + 1], mesh.idx[i + 2]);
  }
  return compact({ pos: mesh.pos, idx: new Uint32Array(idx) });
}
export function compact(mesh) {
  const remap = new Int32Array(mesh.pos.length / 3).fill(-1); const pos = [], idx = [];
  for (const v of mesh.idx) { if (remap[v] < 0) { remap[v] = pos.length / 3; pos.push(mesh.pos[v * 3], mesh.pos[v * 3 + 1], mesh.pos[v * 3 + 2]); } idx.push(remap[v]); }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

/**
 * Split a mesh into a front chart (faces with normal z >= split) and a back chart, give it planar UVs
 * (u in [0,1) front, [1,2) back; v up) and smooth normals taken from the field.
 * Returns { pos, nor, uv, idx } with seam vertices duplicated.
 */
export function unwrap(sc, mesh, box, split = -0.15) {
  const saved = sc.detail; sc.detail = false;
  const nv = mesh.pos.length / 3;
  const mapF = new Int32Array(nv).fill(-1), mapB = new Int32Array(nv).fill(-1);
  const pos = [], nor = [], uv = [], idx = [];
  const w = box.hi[0] - box.lo[0], h = box.hi[1] - box.lo[1];
  const vert = (v, back) => {
    const m = back ? mapB : mapF;
    if (m[v] >= 0) return m[v];
    const x = mesh.pos[v * 3], y = mesh.pos[v * 3 + 1], z = mesh.pos[v * 3 + 2];
    const n = sc.grad(x, y, z, 0.004);
    m[v] = pos.length / 3;
    pos.push(x, y, z); nor.push(n[0], n[1], n[2]);
    const u = Math.max(0.002, Math.min(0.998, (x - box.lo[0]) / w));
    uv.push(back ? 2 - u : u, Math.max(0, Math.min(1, (y - box.lo[1]) / h)));
    return m[v];
  };
  for (let i = 0; i < mesh.idx.length; i += 3) {
    const a = mesh.idx[i] * 3, b = mesh.idx[i + 1] * 3, c = mesh.idx[i + 2] * 3;
    const ux = mesh.pos[b] - mesh.pos[a], uy = mesh.pos[b + 1] - mesh.pos[a + 1];
    const vx = mesh.pos[c] - mesh.pos[a], vy = mesh.pos[c + 1] - mesh.pos[a + 1];
    const uz = mesh.pos[b + 2] - mesh.pos[a + 2], vz = mesh.pos[c + 2] - mesh.pos[a + 2];
    const n = V.norm([uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]);
    const back = n[2] < split;
    idx.push(vert(mesh.idx[i], back), vert(mesh.idx[i + 1], back), vert(mesh.idx[i + 2], back));
  }
  sc.detail = saved;
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint32Array(idx) };
}

/**
 * Bake one chart (front or back) of an unwrapped mesh: albedo x AO (sRGB bytes) and tangent-space
 * normals from the detailed field. Returns { rgb: Uint8Array(w*h*3), nrm: Uint8Array(w*h*3) }.
 */
export function bakeChart(sc, um, box, w, h, back, aoStrength = 0.75) {
  sc.detail = true;
  const zb = new Float32Array(w * h).fill(back ? 1e9 : -1e9);
  const hitP = new Float32Array(w * h * 3), hitN = new Float32Array(w * h * 3), cov = new Uint8Array(w * h);
  const bw = box.hi[0] - box.lo[0], bh = box.hi[1] - box.lo[1];
  for (let i = 0; i < um.idx.length; i += 3) {
    const ia = um.idx[i], ib = um.idx[i + 1], ic = um.idx[i + 2];
    if ((um.uv[ia * 2] >= 1) !== back) continue;
    const P = [ia, ib, ic].map((v) => { let u = um.uv[v * 2]; if (back) u = u - 1; return [u * w, (1 - um.uv[v * 2 + 1]) * h, v]; });
    const x0 = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0]) - 1)), x1 = Math.min(w - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0]) + 1));
    const y0 = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1]) - 1)), y1 = Math.min(h - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1]) + 1));
    const den = (P[1][1] - P[2][1]) * (P[0][0] - P[2][0]) + (P[2][0] - P[1][0]) * (P[0][1] - P[2][1]);
    if (Math.abs(den) < 1e-9) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      let l0 = ((P[1][1] - P[2][1]) * (px - P[2][0]) + (P[2][0] - P[1][0]) * (py - P[2][1])) / den;
      let l1 = ((P[2][1] - P[0][1]) * (px - P[2][0]) + (P[0][0] - P[2][0]) * (py - P[2][1])) / den;
      let l2 = 1 - l0 - l1;
      const e = -0.6 / Math.sqrt(Math.abs(den)); // small conservative overlap so seams have no gaps
      if (l0 < e || l1 < e || l2 < e) continue;
      l0 = Math.max(0, l0); l1 = Math.max(0, l1); l2 = Math.max(0, l2); const s = l0 + l1 + l2; l0 /= s; l1 /= s; l2 /= s;
      const z = l0 * um.pos[P[0][2] * 3 + 2] + l1 * um.pos[P[1][2] * 3 + 2] + l2 * um.pos[P[2][2] * 3 + 2];
      const o = x + y * w;
      if (back ? z >= zb[o] : z <= zb[o]) continue;
      zb[o] = z; cov[o] = 1;
      for (let a = 0; a < 3; a++) {
        hitP[o * 3 + a] = l0 * um.pos[P[0][2] * 3 + a] + l1 * um.pos[P[1][2] * 3 + a] + l2 * um.pos[P[2][2] * 3 + a];
        hitN[o * 3 + a] = l0 * um.nor[P[0][2] * 3 + a] + l1 * um.nor[P[1][2] * 3 + a] + l2 * um.nor[P[2][2] * 3 + a];
      }
    }
  }
  const rgb = new Uint8Array(w * h * 3), nrm = new Uint8Array(w * h * 3);
  const toS = (v) => Math.round(255 * Math.max(0, Math.min(1, v)));
  for (let o = 0; o < w * h; o++) {
    if (!cov[o]) continue;
    let p = [hitP[o * 3], hitP[o * 3 + 1], hitP[o * 3 + 2]];
    const nl = V.norm([hitN[o * 3], hitN[o * 3 + 1], hitN[o * 3 + 2]]);
    // drop onto the detailed surface along the field gradient
    for (let it = 0; it < 3; it++) { const d = sc.d(p[0], p[1], p[2]); if (Math.abs(d) < 2e-4) break; const g = sc.grad(p[0], p[1], p[2]); p = [p[0] - g[0] * d, p[1] - g[1] * d, p[2] - g[2] * d]; }
    const nh = sc.grad(p[0], p[1], p[2], 0.0012);
    const c = sc.colour(p[0], p[1], p[2], nh);
    const ao = 1 - aoStrength * (1 - sc.ao(p[0], p[1], p[2], nh));
    rgb[o * 3] = toS(c[0] * ao); rgb[o * 3 + 1] = toS(c[1] * ao); rgb[o * 3 + 2] = toS(c[2] * ao);
    const X = back ? [-1, 0, 0] : [1, 0, 0];
    let T = V.sub(X, V.mul(nl, V.dot(nl, X))); if (V.len(T) < 1e-3) T = [0, 0, 1]; T = V.norm(T);
    let Bt = [0, 1, 0]; Bt = V.sub(Bt, V.mul(nl, V.dot(nl, Bt))); Bt = V.sub(Bt, V.mul(T, V.dot(T, Bt))); if (V.len(Bt) < 1e-3) Bt = V.cross(nl, T); Bt = V.norm(Bt);
    let tx = V.dot(nh, T), ty = V.dot(nh, Bt), tz = Math.max(0.2, V.dot(nh, nl));
    const l = Math.hypot(tx, ty, tz); tx /= l; ty /= l; tz /= l;
    nrm[o * 3] = toS(tx * 0.5 + 0.5); nrm[o * 3 + 1] = toS(ty * 0.5 + 0.5); nrm[o * 3 + 2] = toS(tz * 0.5 + 0.5);
  }
  // edge padding so mip levels and LOD silhouettes do not pull in background
  let cur = cov;
  for (let pass = 0; pass < 10; pass++) {
    const nxt = cur.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = x + y * w; if (cur[o]) continue;
      let r = 0, g = 0, b = 0, n0 = 0, n1 = 0, n2 = 0, cnt = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const q = xx + yy * w; if (!cur[q]) continue; r += rgb[q * 3]; g += rgb[q * 3 + 1]; b += rgb[q * 3 + 2]; n0 += nrm[q * 3]; n1 += nrm[q * 3 + 1]; n2 += nrm[q * 3 + 2]; cnt++; }
      if (cnt) { rgb[o * 3] = r / cnt; rgb[o * 3 + 1] = g / cnt; rgb[o * 3 + 2] = b / cnt; nrm[o * 3] = n0 / cnt; nrm[o * 3 + 1] = n1 / cnt; nrm[o * 3 + 2] = n2 / cnt; nxt[o] = 1; }
    }
    cur = nxt;
  }
  for (let o = 0; o < w * h; o++) if (!cur[o]) { nrm[o * 3] = 128; nrm[o * 3 + 1] = 128; nrm[o * 3 + 2] = 255; rgb[o * 3] = 90; rgb[o * 3 + 1] = 70; rgb[o * 3 + 2] = 70; }
  return { rgb, nrm };
}
