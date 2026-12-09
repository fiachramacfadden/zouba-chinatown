// Seeded noise for the room surfaces: lattice value noise that can wrap at a period (for tiling
// textures), fractal sums of it, and a small generator for layouts.

export function lcg(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function hash2(ix: number, iy: number, seed = 0): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Value noise, 0..1. `period` wraps the lattice (0 = no wrap): x and y are in lattice units. */
export function vnoise(x: number, y: number, period = 0, seed = 0): number {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const w = (i: number) => (period ? ((i % period) + period) % period : i);
  const a = hash2(w(x0), w(y0), seed), b = hash2(w(x0 + 1), w(y0), seed), c = hash2(w(x0), w(y0 + 1), seed), d = hash2(w(x0 + 1), w(y0 + 1), seed);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}

/** Fractal sum of value noise, 0..1. u, v in 0..1 of the tile; `freq` lattice cells across it (the wrap period). */
export function fbm(u: number, v: number, freq: number, oct = 4, seed = 0, gain = 0.5, tile = true): number {
  let a = 0, amp = 1, norm = 0, f = freq;
  for (let o = 0; o < oct; o++) {
    a += amp * vnoise(u * f, v * f, tile ? f : 0, seed + o * 17);
    norm += amp;
    amp *= gain;
    f *= 2;
  }
  return a / norm;
}

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Value noise with separate wrap periods along x and y (for grain: many cells across, few along). */
export function vnoise2(x: number, y: number, px: number, py: number, seed = 0): number {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const wx = (i: number) => ((i % px) + px) % px, wy = (i: number) => ((i % py) + py) % py;
  const a = hash2(wx(x0), wy(y0), seed), b = hash2(wx(x0 + 1), wy(y0), seed), c = hash2(wx(x0), wy(y0 + 1), seed), d = hash2(wx(x0 + 1), wy(y0 + 1), seed);
  return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
}
