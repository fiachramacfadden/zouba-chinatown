import { lin, putLinear } from './core';

// Tileable bark texture sets for the hero trees (src/game/trees/hero). Everything is periodic on
// the tile so the bark wraps round a trunk with no seam. The pattern is built from botany:
//  - plates: anisotropic cellular noise (cells several times taller than wide, domain-warped) whose
//    borders are the fissures; plate faces are slightly domed and fibrous along the grain;
//  - flakes: a finer cellular layer; a fraction of its cells have scaled off the plate faces,
//    leaving a shallow step with paler, fresher bark and a lifted rim;
//  - colour from the species' ridge, fissure and flake colours, with rare red kino stains.
// Outputs: albedo (sRGB), normal (tangent space, +v up the trunk), ORM (R cavity occlusion,
// G roughness, B height).

function h2(x: number, y: number, s: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const wrap = (i: number, p: number) => ((i % p) + p) % p;
/** tileable value noise with separate x and y periods (cells across the tile) */
export function tnoise(u: number, v: number, px: number, py: number, s: number) {
  const x = u * px, y = v * py;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const h = (i: number, j: number) => h2(wrap(i, px), wrap(j, py), s);
  return (h(x0, y0) * (1 - sx) + h(x0 + 1, y0) * sx) * (1 - sy) + (h(x0, y0 + 1) * (1 - sx) + h(x0 + 1, y0 + 1) * sx) * sy;
}
export function tfbm(u: number, v: number, px: number, py: number, oct: number, s: number) {
  let a = 0.5, sum = 0, n = 0, fx = px, fy = py;
  for (let i = 0; i < oct; i++) {
    sum += a * tnoise(u, v, fx, fy, s + i * 13);
    n += a;
    a *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / n;
}
/** tileable cellular noise in cell space (X in [0,px), Y in [0,py)): F1, F2, id of nearest */
export function tcell(X: number, Y: number, px: number, py: number, s: number, out: Float64Array) {
  const x0 = Math.floor(X), y0 = Math.floor(Y);
  let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = wrap(x0 + i, px), cy = wrap(y0 + j, py);
      const ox = x0 + i + 0.1 + 0.8 * h2(cx, cy, s), oy = y0 + j + 0.1 + 0.8 * h2(cx, cy, s + 1);
      const d = Math.hypot(ox - X, oy - Y);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = h2(cx, cy, s + 2);
      } else if (d < d2) d2 = d;
    }
  out[0] = d1;
  out[1] = d2;
  out[2] = id;
}
const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface BarkSpec {
  seed: number;
  /** metres per tile */
  tile: number;
  /** plate cells across and along the tile */
  plates: [number, number];
  /** domain warp in cell units */
  warp: number;
  /** fissure half-width in cell units (F2-F1) */
  fissure: number;
  /** fissure depth (m) */
  depth: number;
  flakes: [number, number];
  flakeFrac: number;
  flakeDepth: number;
  /** strength of the fibrous grain */
  fibre: number;
  ridge: [string, string, string];
  fissureCol: string;
  flakeCol: [string, string, string];
  stain?: { col: string; frac: number };
  /** horizontal lenticels (smooth barks): cells across and along the tile, share present, colour */
  lenticels?: { across: number; along: number; frac: number; colour: string };
}

export function barkSet(S: number, b: BarkSpec) {
  const N = S * S;
  const height = new Float32Array(N);
  const albedo = new Uint8ClampedArray(N * 4);
  const orm = new Uint8ClampedArray(N * 4);
  const normal = new Uint8ClampedArray(N * 4);
  const cav = new Float32Array(N);
  const rough = new Float32Array(N);
  const [PX, PY] = b.plates;
  const [FX, FY] = b.flakes;
  const R = b.ridge.map(lin), F = lin(b.fissureCol), K = b.flakeCol.map(lin);
  const st = b.stain ? lin(b.stain.col) : null;
  const s = b.seed;
  const ridged = (n: number) => 1 - Math.abs(2 * n - 1);
  const cellOut = new Float64Array(3);
  const LC = b.lenticels ? lin(b.lenticels.colour) : null;
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const k = y * S + x;
      // fissures: ridged noise stretched along the grain, warped so cracks wander, merge and split
      const wx = (tfbm(u, v, 3, 2, 3, s + 1) - 0.5) * b.warp / PX * 4;
      const wy = (tfbm(u, v, 4, 2, 2, s + 2) - 0.5) * 0.15;
      const c1 = ridged(tfbm(u + wx, v + wy, PX, PY, 3, s + 3));
      const c2 = ridged(tfbm(u + wx * 1.3, v + wy, PX * 2, PY * 3, 3, s + 4));
      const fw = b.fissure * (0.6 + 0.8 * tfbm(u, v, 8, 2, 2, s + 5));
      // a smooth bark (fissure 0) has none
      const deep = fw > 0 ? ss(1 - fw, 1 - fw * 0.15, c1) : 0;
      const shallow = fw > 0 ? ss(1 - fw * 0.6, 1 - fw * 0.05, c2) * 0.45 : 0;
      // cross-breaks: plates split into lengths by short transverse cracks, gated so few run far
      const cb = ridged(tfbm(u + wx, v, Math.max(1, PX >> 1), PY * 9, 2, s + 13));
      const gate = ss(0.55, 0.7, tfbm(u, v, PX, PY * 4, 2, s + 14));
      const cross = fw > 0 ? ss(1 - fw * 0.5, 1, cb) * gate * 0.8 : 0;
      const plate = 1 - Math.max(deep, shallow, cross);
      // plate faces: rounded toward the cracks, fibrous along the grain, uneven
      const round = ss(0, 0.5, 1 - c1);
      const grain = (tfbm(u, v, PX * 16, PY * 3, 3, s + 6) - 0.5) * b.fibre;
      const lump = tfbm(u, v, PX / 2, PY * 2, 3, s + 7);
      const scale = tfbm(u, v, PX * 5, PY * 18, 3, s + 15);
      let h = plate * (0.5 + 0.22 * round + 0.15 * lump + 0.2 * scale) + grain * 0.18 * plate;
      // flakes: organic thin scales lifted or lost from the plate faces (soft-edged patches)
      const fl = tfbm(u + wx, v, FX, FY, 3, s + 8);
      const t = 0.5 + (1 - b.flakeFrac) * 0.2;
      const flaked = plate > 0.5 && b.flakeFrac > 0 ? ss(t, t + 0.015, fl) : 0;
      const rim = plate > 0.5 && b.flakeFrac > 0 ? ss(t - 0.02, t, fl) * (1 - ss(t, t + 0.01, fl)) : 0;
      let hm = h * b.depth - flaked * b.flakeDepth + rim * b.flakeDepth * 0.6;
      // lenticels: short pale raised dashes across the grain
      let len = 0;
      if (b.lenticels) {
        tcell(u * b.lenticels.across, v * b.lenticels.along, b.lenticels.across, b.lenticels.along, s + 16, cellOut);
        if (cellOut[2] < b.lenticels.frac) len = ss(0.42, 0.18, cellOut[0]);
        hm += len * 0.0005;
      }
      hm += (tnoise(u, v, 700, 700, s + 9) - 0.5) * 0.0001; // fine tooth
      height[k] = hm;
      // colour
      const m = tfbm(u, v, 5, 3, 3, s + 10);
      const base = m < 0.5 ? mix(R[1], R[0], m * 2) : mix(R[0], R[2], (m - 0.5) * 2);
      let col = base.map((q) => q * (0.78 + 0.2 * lump + 0.3 * scale + grain * 0.35)) as number[];
      col = mix(F, col, 0.15 + 0.85 * Math.pow(plate, 0.7));
      const fc = K[Math.floor(tfbm(u, v, 9, 9, 1, s + 11) * 2.999)];
      if (flaked > 0) col = mix(col, fc, flaked * (0.55 + 0.3 * lump));
      if (rim > 0) col = col.map((q) => q * (1 - rim * 0.35));
      if (len > 0) col = mix(col, LC!, len * 0.7);
      if (st && tfbm(u, v, 5, 2, 2, s + 12) > 1 - b.stain!.frac * 6 && plate < 0.8) col = mix(col, st, 0.5 * (1 - plate));
      putLinear(albedo, k, col[0], col[1], col[2]);
      // cavity: deep fissures hold shade, hairline cracks in a smooth bark barely do
      const floor = 1 - Math.min(0.7, (b.depth / 0.011) * 0.7);
      cav[k] = floor + (1 - floor) * Math.pow(Math.min(1, h * 1.2), 0.7);
      rough[k] = 0.96 - 0.1 * plate * (1 - flaked) - 0.05 * flaked;
    }
  }
  // normals from height, wrapping round the tile
  const mpp = b.tile / S;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const k = y * S + x;
      const l = height[y * S + wrap(x - 1, S)], r = height[y * S + wrap(x + 1, S)];
      const up = height[wrap(y - 1, S) * S + x], dn = height[wrap(y + 1, S) * S + x];
      const nx = -(r - l) / (2 * mpp), ny = (dn - up) / (2 * mpp);
      const il = 1 / Math.hypot(nx, ny, 1);
      normal[k * 4] = (nx * il * 0.5 + 0.5) * 255;
      normal[k * 4 + 1] = (ny * il * 0.5 + 0.5) * 255;
      normal[k * 4 + 2] = (il * 0.5 + 0.5) * 255;
      normal[k * 4 + 3] = 255;
      orm[k * 4] = cav[k] * 255;
      orm[k * 4 + 1] = rough[k] * 255;
      orm[k * 4 + 2] = Math.min(1, Math.max(0, height[k] / b.depth * 0.9 + 0.1)) * 255;
      orm[k * 4 + 3] = 255;
    }
  return { albedo, normal, orm };
}

function mix(a: readonly number[], b: readonly number[], t: number) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/**
 * Cover masks shared by every species (linear values, no colour): R crustose lichen patches
 * (rounded lobed thalli of several sizes; the shader thresholds by the species' lichen cover),
 * G moss cushions, B script-lichen lines (the black squiggles of Graphis-type lichens common on
 * Singapore trunks), only inside lichen patches. Alpha stays opaque (canvas export premultiplies).
 */
export function coverSet(S: number, seed: number) {
  const px = new Uint8ClampedArray(S * S * 4);
  const c = new Float64Array(3);
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const k = y * S + x;
      // lichen: thalli of three sizes, lobed edges from noise, each with its own strength
      let li = 0;
      for (const [P, w, sd] of [[5, 1, 11], [11, 0.8, 12], [23, 0.55, 13]] as [number, number, number][]) {
        const wob = (tfbm(u, v, P * 2, P * 2, 3, seed + sd) - 0.5) * 0.7;
        tcell(u * P + wob, v * P - wob, P, P, seed + sd * 7, c);
        const r = 0.22 + 0.25 * c[2];
        li = Math.max(li, w * ss(r, r * 0.55, c[0]) * (c[2] > 0.35 ? 1 : 0.0));
      }
      // moss: clumpy cushions
      const mo = Math.pow(tfbm(u, v, 24, 24, 4, seed + 21), 1.8) * 1.6;
      // script lines: narrow bands of a warped noise, only in patches
      const ln = Math.abs(tfbm(u, v, 40, 40, 3, seed + 41) - 0.5);
      // broken into short strokes (Graphis lirellae are short dark dashes, not long loops)
      const gate = ss(0.58, 0.68, tnoise(u, v, 160, 160, seed + 43));
      const script = li > 0.3 ? ss(0.018, 0.005, ln) * ss(0.3, 0.6, li) * gate : 0;
      px[k * 4] = Math.min(1, li) * 255;
      px[k * 4 + 1] = Math.min(1, mo) * 255;
      px[k * 4 + 2] = script * 255;
      px[k * 4 + 3] = 255;
    }
  }
  return px;
}
