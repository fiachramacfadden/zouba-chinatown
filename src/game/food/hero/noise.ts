// Seeded noise for the hero food: everything here is deterministic, so a dish is the same dish on
// every load and the numbers on a review sheet can be reproduced.

/** mulberry32: a small seeded generator, returns [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer lattice hash to [0, 1). */
export function hash3(x: number, y: number, z: number, s = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const fade = (t: number) => t * t * (3 - 2 * t);
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Value noise in 3D; `period` > 0 makes it tile over that many lattice cells on every axis. */
export function vnoise3(x: number, y: number, z: number, period = 0, s = 0): number {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const fx = fade(x - x0), fy = fade(y - y0), fz = fade(z - z0);
  const w = (i: number) => (period ? mod(i, period) : i);
  const h = (i: number, j: number, k: number) => hash3(w(x0 + i), w(y0 + j), w(z0 + k), s);
  const a = h(0, 0, 0) + (h(1, 0, 0) - h(0, 0, 0)) * fx;
  const b = h(0, 1, 0) + (h(1, 1, 0) - h(0, 1, 0)) * fx;
  const c = h(0, 0, 1) + (h(1, 0, 1) - h(0, 0, 1)) * fx;
  const d = h(0, 1, 1) + (h(1, 1, 1) - h(0, 1, 1)) * fx;
  const e = a + (b - a) * fy, f = c + (d - c) * fy;
  return e + (f - e) * fz;
}

/** Fractal value noise, about [0, 1]. */
export function fbm3(x: number, y: number, z: number, oct = 4, s = 0, gain = 0.5): number {
  let v = 0, a = 1, n = 0, f = 1;
  for (let i = 0; i < oct; i++) {
    v += a * vnoise3(x * f, y * f, z * f, 0, s + i * 17);
    n += a;
    a *= gain;
    f *= 2.03;
  }
  return v / n;
}

export function vnoise2(x: number, y: number, s = 0): number {
  return vnoise3(x, y, 0.5, 0, s);
}
export function fbm2(x: number, y: number, oct = 4, s = 0, gain = 0.5): number {
  let v = 0, a = 1, n = 0, f = 1;
  for (let i = 0; i < oct; i++) {
    v += a * vnoise3(x * f, y * f, i * 3.7, 0, s + i * 17);
    n += a;
    a *= gain;
    f *= 2.03;
  }
  return v / n;
}

/** Nearest and second-nearest feature distance in a jittered 3D lattice (cell size 1), plus the cell's id. */
export function worley3(x: number, y: number, z: number, period = 0, s = 0): [number, number, number] {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let f1 = 9, f2 = 9, id = 0;
  for (let k = -1; k <= 1; k++)
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const cx = xi + i, cy = yi + j, cz = zi + k;
        const wx = period ? mod(cx, period) : cx, wy = period ? mod(cy, period) : cy, wz = period ? mod(cz, period) : cz;
        const px = cx + hash3(wx, wy, wz, s + 1), py = cy + hash3(wx, wy, wz, s + 2), pz = cz + hash3(wx, wy, wz, s + 3);
        const d = Math.hypot(px - x, py - y, pz - z);
        if (d < f1) { f2 = f1; f1 = d; id = hash3(wx, wy, wz, s + 4); } else if (d < f2) f2 = d;
      }
  return [f1, f2, id];
}

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
