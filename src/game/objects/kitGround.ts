import * as THREE from 'three';
import { Mesher, type Rect } from './kit';

// Kit additions for ground furniture and long extruded sections (kerbs, rails, channels, roof
// edges): a profile extruded along x, flat end caps, top-down planar atlas mapping for things that
// are only ever seen from above, and a stadium-shaped raised bar.

/** Profile point in (z, y); 's' marks a crease. */
export type PPt = readonly [number, number, 's'?];

/**
 * Extrudes a profile along x from x0 to x1. `prof(u)` gives the section at u = 0..1 (the same
 * number of points and the same creases at every u), ordered so that the outside is on the left
 * when walking the points with +x away from the viewer: for a kerb, road-side bottom first, up the
 * face, over the top to the back. The rect's width runs along x, its height round the profile
 * (first point at the bottom of the rect). Returns the profile length in metres at u = 0.
 */
export function extrudeX(m: Mesher, prof: (u: number) => readonly PPt[], x0: number, x1: number, rect: Rect, nu = 1): number {
  const p0 = prof(0);
  const cum = [0];
  for (let i = 1; i < p0.length; i++) cum.push(cum[i - 1] + Math.hypot(p0[i][0] - p0[i - 1][0], p0[i][1] - p0[i - 1][1]));
  const total = cum[cum.length - 1] || 1e-6;
  let memoU = NaN, memo: readonly PPt[] = p0;
  const at = (u: number) => (u === memoU ? memo : ((memoU = u), (memo = prof(u))));
  let start = 0;
  for (let i = 1; i < p0.length; i++) {
    if (p0[i][2] !== 's' && i !== p0.length - 1) continue;
    const a = start, b = i;
    start = i;
    const d0 = cum[a], d1 = cum[b];
    if (d1 - d0 < 1e-7) continue;
    const sub: Rect = [rect[0], rect[1] + (1 - d1 / total) * rect[3], rect[2], ((d1 - d0) / total) * rect[3]];
    m.grid(nu, b - a, (u, v, out) => {
      const uu = Math.min(1, Math.max(0, u));
      const pts = at(uu);
      const t = Math.min(b - a - 1e-9, Math.max(0, v) * (b - a));
      const k = Math.floor(t), f = t - k;
      const p = pts[a + k], q = pts[a + k + 1];
      out.set(x0 + (x1 - x0) * u, p[1] + (q[1] - p[1]) * f, p[0] + (q[0] - p[0]) * f);
    }, sub, Math.abs(x1 - x0), d1 - d0, { duvOff: [0, d0] });
  }
  return total;
}

/** Flat end cap of an extruded profile at x (dir = +1 faces +x, -1 faces -x); the profile must be convex. */
export function capX(m: Mesher, pts: readonly PPt[], x: number, dir: 1 | -1, rect: Rect) {
  let z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { z0 = Math.min(z0, p[0]); z1 = Math.max(z1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const base = m.vertexCount;
  const A = m.atlas;
  const push = (z: number, y: number) => {
    m.pos.push(x, y, z);
    m.nor.push(dir, 0, 0);
    const u = (z - z0) / (z1 - z0 || 1), v = (y - y0) / (y1 - y0 || 1);
    m.uv.push((rect[0] + (0.04 + 0.92 * u) * rect[2]) / A, 1 - (rect[1] + (1 - (0.04 + 0.92 * v)) * rect[3]) / A);
    m.duv.push(z, y);
  };
  let cz = 0, cy = 0;
  for (const p of pts) { cz += p[0] / pts.length; cy += p[1] / pts.length; }
  push(cz, cy);
  for (const p of pts) push(p[0], p[1]);
  for (let i = 0; i < pts.length; i++) {
    const a = base + 1 + i, b = base + 1 + ((i + 1) % pts.length);
    // the profile runs clockwise seen from +x (outside on the left with +x away)
    if (dir > 0) m.idx.push(base, b, a);
    else m.idx.push(base, a, b);
  }
}

/**
 * Re-maps everything added since vertex `from` to the rect by looking straight down: x across the
 * rect's width, z down its height (far side, -z, at the top of the image). For plates, tiles and
 * covers whose relief is shallow; steep sides share the texels of their top edge.
 */
export function planarXZ(m: Mesher, from: number, rect: Rect, b: readonly [number, number, number, number]) {
  const A = m.atlas;
  for (let i = from; i < m.vertexCount; i++) {
    const x = m.pos[i * 3], z = m.pos[i * 3 + 2];
    const fx = (x - b[0]) / (b[2] - b[0]), fz = (z - b[1]) / (b[3] - b[1]);
    m.uv[i * 2] = (rect[0] + fx * rect[2]) / A;
    m.uv[i * 2 + 1] = 1 - (rect[1] + fz * rect[3]) / A;
    m.duv[i * 2] = x;
    m.duv[i * 2 + 1] = z;
  }
}

/** Horizontal rectangle facing up at height y, as an (nx x nz) grid. */
export function flatTop(m: Mesher, x0: number, z0: number, x1: number, z1: number, y: number, rect: Rect, nx = 1, nz = 1) {
  m.grid(nx, nz, (u, v, out) => out.set(x0 + (x1 - x0) * u, y, z1 + (z0 - z1) * v), rect, Math.abs(x1 - x0), Math.abs(z1 - z0), { normal: (_u, _v, out) => out.set(0, 1, 0) });
}

/**
 * A raised bar with rounded ends lying along z (tactile guidance bars, raised ribs): `prof` is
 * (distance from the spine, height) from the foot to the middle of the top, half is half the
 * spine's length. seg: segments per rounded end.
 */
export function stadiumBar(m: Mesher, prof: readonly (readonly [number, number])[], half: number, rect: Rect, seg: number, at: [number, number, number] = [0, 0, 0]) {
  const nu = 2 * seg + 2;
  const fa = seg / nu; // share of u taken by one rounded end
  const fs = 1 / nu; // and by one straight side
  m.grid(nu, prof.length - 1, (u, v, out) => {
    u = ((u % 1) + 1) % 1;
    let a: number, zc: number;
    if (u < fa) { a = -Math.PI / 2 + (u / fa) * Math.PI; zc = half; }
    else if (u < fa + fs) { a = Math.PI / 2; zc = half - ((u - fa) / fs) * 2 * half; }
    else if (u < 2 * fa + fs) { a = Math.PI / 2 + ((u - fa - fs) / fa) * Math.PI; zc = -half; }
    else { a = (3 * Math.PI) / 2; zc = -half + ((u - 2 * fa - fs) / fs) * 2 * half; }
    const t = Math.min(prof.length - 1 - 1e-9, Math.max(0, v) * (prof.length - 1));
    const k = Math.floor(t), f = t - k;
    const r = prof[k][0] + (prof[k + 1][0] - prof[k][0]) * f, y = prof[k][1] + (prof[k + 1][1] - prof[k][1]) * f;
    // a = 0 points along +z at the +z end; the outline runs so that the outside faces out
    out.set(at[0] + Math.sin(a) * r, at[1] + y, at[2] + zc + Math.cos(a) * r);
  }, rect, 2 * (2 * half + Math.PI * prof[0][0]), 0.02);
}

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
