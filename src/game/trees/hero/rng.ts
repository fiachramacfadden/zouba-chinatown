// Seeded random numbers and value noise for the hero trees: every tree is a pure function of
// (species, seed), so a tree rebuilds identically and no two seeds match.

/** mulberry32: fast 32-bit seeded generator, returns [0, 1). */
export function rng(seed: number) {
  let a = (Math.floor(seed * 2654435761) ^ 0x9e3779b9) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** uniform in [a, b) */
    range: (lo: number, hi: number) => lo + (hi - lo) * next(),
    /** roughly normal (sum of three uniforms), mean 0, sd ~1 */
    gauss: () => (next() + next() + next() - 1.5) * 2,
    int: (n: number) => Math.floor(next() * n),
    pick: <T>(a: T[]) => a[Math.floor(next() * a.length)],
  };
}
export type Rng = ReturnType<typeof rng>;

/** integer hash -> [0, 1) */
export function hash1(n: number) {
  let h = Math.imul((n | 0) ^ 0x27d4eb2d, 0x165667b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
export function hash3(x: number, y: number, z: number) {
  return hash1(Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(z | 0, 83492791));
}

/** smooth 3D value noise in [-1, 1] */
export function vnoise3(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const c = (i: number, j: number, k: number) => hash3(xi + i, yi + j, zi + k);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return (
    l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1
  );
}
/** fractal value noise, `oct` octaves */
export function fbm3(x: number, y: number, z: number, oct = 3) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise3(x * f, y * f, z * f);
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return s / n;
}
