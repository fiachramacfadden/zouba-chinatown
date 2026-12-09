import { toCanvas, type BakedImage } from './core';

// Tileable noise and a texture-set writer for the hero landmarks' shared surface sets
// (tools/workshop/bake/recipes/heroTemple.ts). Everything is periodic over the tile, so the
// sets repeat without seams on any surface.

export function hash2(x: number, y: number, s: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** tileable value noise with `px` x `py` lattice cells across the tile */
export function tnoise(u: number, v: number, px: number, s: number, py = px) {
  const x = u * px, y = v * py;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const h = (i: number, j: number) => hash2(((i % px) + px) % px, ((j % py) + py) % py, s);
  return (h(x0, y0) * (1 - sx) + h(x0 + 1, y0) * sx) * (1 - sy) + (h(x0, y0 + 1) * (1 - sx) + h(x0 + 1, y0 + 1) * sx) * sy;
}

export function tfbm(u: number, v: number, period: number, oct: number, s: number, py = period) {
  let a = 0.5, sum = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    sum += a * tnoise(u, v, period << i, s + i * 13, py << i);
    n += a;
    a *= 0.5;
  }
  return sum / n;
}

/** tileable cellular noise: [nearest distance, second distance, nearest cell id] in cell units */
export function tcell(u: number, v: number, period: number, s: number, jitter = 1): [number, number, number] {
  const x = u * period, y = v * period, x0 = Math.floor(x), y0 = Math.floor(y);
  let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = (((x0 + i) % period) + period) % period, cy = (((y0 + j) % period) + period) % period;
      const px = x0 + i + 0.5 + (hash2(cx, cy, s) - 0.5) * jitter, py = y0 + j + 0.5 + (hash2(cx, cy, s + 1) - 0.5) * jitter;
      const d = Math.hypot(px - x, py - y);
      if (d < d1) { d2 = d1; d1 = d; id = hash2(cx, cy, s + 2); } else if (d < d2) d2 = d;
    }
  return [d1, d2, id];
}

export const sat = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const srgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

export interface Texel {
  /** linear albedo */
  col: [number, number, number];
  /** height in metres (relative) */
  h: number;
  rough: number;
  /** ORM blue: metalness for metals, the glaze / paint mask for the others */
  b: number;
  /** baked cavity occlusion 0..1 (1 = open) */
  ao?: number;
}

/**
 * Evaluates `fn` on an S x S grid (u right, v up as in three's uv) and writes three images:
 * <name>_a.webp (sRGB albedo), <name>_n.webp (tangent normal from the height), <name>_o.webp
 * (R occlusion, G roughness, B metal or mask). `metres` is the tile's size, for the normal's slope.
 * `wrap` false clamps the height lookups (atlases whose regions must not bleed into each other).
 */
export function writeSet(name: string, S: number, metres: number, fn: (u: number, v: number) => Texel, o: { wrap?: boolean; quality?: number; aoFromHeight?: number } = {}): BakedImage[] {
  const N = S * S;
  const col = new Float32Array(N * 3), h = new Float32Array(N), r = new Float32Array(N), b = new Float32Array(N), ao = new Float32Array(N).fill(1);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const k = y * S + x;
      const t = fn((x + 0.5) / S, 1 - (y + 0.5) / S);
      col[k * 3] = t.col[0]; col[k * 3 + 1] = t.col[1]; col[k * 3 + 2] = t.col[2];
      h[k] = t.h; r[k] = t.rough; b[k] = t.b; ao[k] = t.ao ?? 1;
    }
  const wrap = o.wrap !== false;
  const at = (x: number, y: number) => {
    if (wrap) { x = (x + S) % S; y = (y + S) % S; } else { x = Math.min(S - 1, Math.max(0, x)); y = Math.min(S - 1, Math.max(0, y)); }
    return h[y * S + x];
  };
  const m = metres / S;
  // cavity occlusion from the height field: how far a texel sits below its neighbourhood
  if (o.aoFromHeight) {
    const R = 3;
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        let s = 0, n = 0;
        for (let j = -R; j <= R; j += 1) for (let i = -R; i <= R; i += 1) { s += at(x + i, y + j); n++; }
        const d = s / n - h[y * S + x];
        ao[y * S + x] *= 1 - sat(d / o.aoFromHeight) * 0.6;
      }
  }
  const A = new Uint8ClampedArray(N * 4), Nn = new Uint8ClampedArray(N * 4), O = new Uint8ClampedArray(N * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const k = y * S + x;
      A[k * 4] = srgb(sat(col[k * 3])) * 255;
      A[k * 4 + 1] = srgb(sat(col[k * 3 + 1])) * 255;
      A[k * 4 + 2] = srgb(sat(col[k * 3 + 2])) * 255;
      A[k * 4 + 3] = 255;
      const nx = -(at(x + 1, y) - at(x - 1, y)) / (2 * m), ny = -(at(x, y - 1) - at(x, y + 1)) / (2 * m);
      const il = 1 / Math.hypot(nx, ny, 1);
      Nn[k * 4] = (nx * il * 0.5 + 0.5) * 255;
      Nn[k * 4 + 1] = (ny * il * 0.5 + 0.5) * 255;
      Nn[k * 4 + 2] = (il * 0.5 + 0.5) * 255;
      Nn[k * 4 + 3] = 255;
      O[k * 4] = sat(ao[k]) * 255;
      O[k * 4 + 1] = sat(r[k]) * 255;
      O[k * 4 + 2] = sat(b[k]) * 255;
      O[k * 4 + 3] = 255;
    }
  const q = o.quality ?? 0.92;
  return [
    { file: `${name}_a.webp`, canvas: toCanvas(A, S), quality: q },
    { file: `${name}_n.webp`, canvas: toCanvas(Nn, S), quality: Math.max(q, 0.95) },
    { file: `${name}_o.webp`, canvas: toCanvas(O, S), quality: Math.max(q, 0.95) },
  ];
}

/** Half-size copy of a baked image (box filter), for the low tier. */
export function half(im: BakedImage): BakedImage {
  const S = im.canvas.width, H = S >> 1;
  const src = im.canvas.getContext('2d')!.getImageData(0, 0, S, S).data;
  const out = new Uint8ClampedArray(H * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < H; x++)
      for (let c = 0; c < 4; c++) {
        const i = (yy: number, xx: number) => src[(yy * S + xx) * 4 + c];
        out[(y * H + x) * 4 + c] = (i(2 * y, 2 * x) + i(2 * y + 1, 2 * x) + i(2 * y, 2 * x + 1) + i(2 * y + 1, 2 * x + 1)) / 4;
      }
  return { file: im.file.replace(/\.webp$/, '.lo.webp'), canvas: toCanvas(out, H), quality: im.quality };
}
