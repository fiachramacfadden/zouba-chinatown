import * as THREE from 'three';
import { hash3, vnoise3 } from './noise';

// The crumb of bread as a volume. One 64x64x64 RGBA texture that tiles in all three directions:
//   R, G, B: three independent fields of bubbles, each the signed distance to the nearest bubble
//            wall in a jittered lattice of 8 cells per side (positive inside a bubble);
//   A:       smooth tiling noise (mottling, warps).
// The mesh builder (CPU) and the shader (GPU) read the same data with the same trilinear filter,
// so the pits that are displaced in the geometry are the pits that are shaded, and any cut through
// a slice, a torn corner or a crumb shows one coherent cell structure.

export const CRUMB_N = 64;
export const CRUMB_CELLS = 8;
/** stored = (s + 1) / 1.6, s in cell units */
export const CRUMB_BIAS = 1.0, CRUMB_RANGE = 1.6;

let _data: Uint8Array<ArrayBuffer> | null = null;
let _tex: THREE.Data3DTexture | null = null;

function build(): Uint8Array<ArrayBuffer> {
  const N = CRUMB_N, C = CRUMB_CELLS, out = new Uint8Array(new ArrayBuffer(N * N * N * 4));
  // bubble centres and radii per cell, per channel
  const cx = new Float32Array(C * C * C * 3), cy = new Float32Array(C * C * C * 3), cz = new Float32Array(C * C * C * 3), cr = new Float32Array(C * C * C * 3);
  for (let ch = 0; ch < 3; ch++)
    for (let k = 0; k < C; k++)
      for (let j = 0; j < C; j++)
        for (let i = 0; i < C; i++) {
          const o = ch * C * C * C + (k * C + j) * C + i, s = 100 + ch * 10;
          cx[o] = i + hash3(i, j, k, s + 1);
          cy[o] = j + hash3(i, j, k, s + 2);
          cz[o] = k + hash3(i, j, k, s + 3);
          const u = hash3(i, j, k, s + 4);
          cr[o] = 0.3 + 0.32 * u * u; // most bubbles small, a few large
        }
  const m = (a: number) => ((a % C) + C) % C;
  for (let z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const px = ((x + 0.5) / N) * C, py = ((y + 0.5) / N) * C, pz = ((z + 0.5) / N) * C;
        const xi = Math.floor(px), yi = Math.floor(py), zi = Math.floor(pz);
        const o4 = ((z * N + y) * N + x) * 4;
        for (let ch = 0; ch < 3; ch++) {
          let best = -9;
          for (let k = -1; k <= 1; k++)
            for (let j = -1; j <= 1; j++)
              for (let i = -1; i <= 1; i++) {
                const ci = xi + i, cj = yi + j, ck = zi + k;
                const o = ch * C * C * C + (m(ck) * C + m(cj)) * C + m(ci);
                const dx = cx[o] + (ci - m(ci)) - px, dy = cy[o] + (cj - m(cj)) - py, dz = cz[o] + (ck - m(ck)) - pz;
                const s = cr[o] - Math.sqrt(dx * dx + dy * dy + dz * dz);
                if (s > best) best = s;
              }
          out[o4 + ch] = Math.max(0, Math.min(255, Math.round(((best + CRUMB_BIAS) / CRUMB_RANGE) * 255)));
        }
        const n = 0.6 * vnoise3(px * 0.5, py * 0.5, pz * 0.5, C / 2, 7) + 0.4 * vnoise3(px, py, pz, C, 8);
        out[o4 + 3] = Math.round(n * 255);
      }
  return out;
}

export function crumbData(): Uint8Array<ArrayBuffer> {
  return (_data ??= build());
}

export function crumbTexture(): THREE.Data3DTexture {
  if (_tex) return _tex;
  const t = new THREE.Data3DTexture(crumbData(), CRUMB_N, CRUMB_N, CRUMB_N);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return (_tex = t);
}

/** Trilinear, wrapping read of the volume at texture coordinates (u, v, w): [r, g, b, a] in 0..1. */
export function crumbSample(u: number, v: number, w: number, out: number[] = [0, 0, 0, 0]): number[] {
  const d = crumbData(), N = CRUMB_N;
  const x = u * N - 0.5, y = v * N - 0.5, z = w * N - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const fx = x - x0, fy = y - y0, fz = z - z0;
  const wr = (a: number) => ((a % N) + N) % N;
  const xa = wr(x0), xb = wr(x0 + 1), ya = wr(y0), yb = wr(y0 + 1), za = wr(z0), zb = wr(z0 + 1);
  for (let c = 0; c < 4; c++) {
    const g = (xx: number, yy: number, zz: number) => d[((zz * N + yy) * N + xx) * 4 + c];
    const a = g(xa, ya, za) + (g(xb, ya, za) - g(xa, ya, za)) * fx;
    const b = g(xa, yb, za) + (g(xb, yb, za) - g(xa, yb, za)) * fx;
    const e = g(xa, ya, zb) + (g(xb, ya, zb) - g(xa, ya, zb)) * fx;
    const f = g(xa, yb, zb) + (g(xb, yb, zb) - g(xa, yb, zb)) * fx;
    const p = a + (b - a) * fy, q = e + (f - e) * fy;
    out[c] = (p + (q - p) * fz) / 255;
  }
  return out;
}

// Three fixed rotations, one per bubble size, so that a flat cut never runs along the lattice
// (which would show the 8-cell repeat). Rows are orthonormal.
export const CRUMB_ROT: number[][] = [
  [0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6],
  [0.6, -0.64, 0.48, 0.0, 0.6, 0.8, -0.8, -0.48, 0.36],
  [0.8, 0.36, 0.48, -0.6, 0.48, 0.64, 0.0, -0.8, 0.6],
];
/** Bubble sizes in millimetres (lattice cell size) and the thresholds that thin each family out. */
export const CRUMB_SCALE = [2.7, 1.3, 0.62];
export const CRUMB_THRESH = [0.2, 0.0, -0.07];

const _s = [0, 0, 0, 0];
/** Depth of the pore at a point of the dough (mm): > 0 inside a bubble, else the (negative) distance to one. */
export function poreDepth(x: number, y: number, z: number): number {
  crumbSample(x / 41 + 0.37, y / 41 + 0.11, z / 41 + 0.73, _s);
  const wx = x + (_s[0] - 0.5) * 2.4, wy = y + (_s[1] - 0.5) * 2.4, wz = z + (_s[2] - 0.5) * 2.4;
  // the crumb is not even: in patches the large bubbles run together into holes, elsewhere it is tight
  const o = Math.min(1, Math.max(0, (_s[3] - 0.5) / 0.22)), open = o * o * (3 - 2 * o);
  let best = -9;
  for (let i = 0; i < 3; i++) {
    const R = CRUMB_ROT[i], sc = CRUMB_SCALE[i] * CRUMB_CELLS;
    const u = (R[0] * wx + R[1] * wy + R[2] * wz) / sc, v = (R[3] * wx + R[4] * wy + R[5] * wz) / sc, w = (R[6] * wx + R[7] * wy + R[8] * wz) / sc;
    crumbSample(u, v, w, _s);
    const b = (_s[i] * CRUMB_RANGE - CRUMB_BIAS - CRUMB_THRESH[i] + (i === 0 ? 0.42 * open - 0.1 : i === 1 ? 0.1 * open - 0.05 : 0)) * CRUMB_SCALE[i] * (i === 0 ? 1 + 0.5 * open : 1);
    if (b > best) best = b;
  }
  return best;
}

/**
 * Noise read from the volume for any material (needs `uniform highp sampler3D uCrumb`): the
 * coordinate is turned first, so a flat surface never cuts the volume along its lattice and the
 * 64-texel repeat never shows as a tiling. `period` is the length (in the caller's units) of one repeat.
 */
export const NOISE_GLSL = /* glsl */ `
vec4 crumbN(vec3 p, float period, float off) {
  const mat3 M = mat3(0.6, 0.0, -0.8, -0.64, 0.6, -0.48, 0.48, 0.8, 0.36);
  return texture(uCrumb, M * (p / period) + off);
}
`;

/** Depth (mm) of the pit a cut leaves where it crosses a bubble `pd` mm inside its wall: a crisp rim, then the bowl. */
export function holeDepth(pd: number): number {
  const t = Math.min(1, Math.max(0, pd / 0.16));
  return t * t * (3 - 2 * t) * (0.3 + 1.2 * Math.min(1, Math.max(0, pd)));
}

/** The same function for the shader (needs `uniform highp sampler3D uCrumb`). */
export const CRUMB_GLSL = /* glsl */ `
float poreBig; float poreSmall;
float poreDepth(vec3 p) {
  vec4 w4 = texture(uCrumb, p / 41.0 + vec3(0.37, 0.11, 0.73));
  vec3 w = p + (w4.rgb - 0.5) * 2.4;
  float open = smoothstep(0.5, 0.72, w4.a);
  const mat3 R0 = mat3(0.36, -0.8, 0.48, 0.48, 0.6, 0.64, -0.8, 0.0, 0.6);
  const mat3 R1 = mat3(0.6, 0.0, -0.8, -0.64, 0.6, -0.48, 0.48, 0.8, 0.36);
  const mat3 R2 = mat3(0.8, -0.6, 0.0, 0.36, 0.48, -0.8, 0.48, 0.64, 0.6);
  float b0 = (texture(uCrumb, R0 * w / (${CRUMB_SCALE[0].toFixed(3)} * 8.0)).r * 1.6 - 1.0 - (${CRUMB_THRESH[0].toFixed(3)}) + 0.42 * open - 0.1) * ${CRUMB_SCALE[0].toFixed(3)} * (1.0 + 0.5 * open);
  float b1 = (texture(uCrumb, R1 * w / (${CRUMB_SCALE[1].toFixed(3)} * 8.0)).g * 1.6 - 1.0 - (${CRUMB_THRESH[1].toFixed(3)}) + 0.1 * open - 0.05) * ${CRUMB_SCALE[1].toFixed(3)};
  float b2 = (texture(uCrumb, R2 * w / (${CRUMB_SCALE[2].toFixed(3)} * 8.0)).b * 1.6 - 1.0 - (${CRUMB_THRESH[2].toFixed(3)})) * ${CRUMB_SCALE[2].toFixed(3)};
  poreBig = b0; poreSmall = max(b1, b2);
  return max(b0, max(b1, b2));
}
float holeDepth(float pd) { return smoothstep(0.0, 0.16, pd) * (0.3 + 1.2 * clamp(pd, 0.0, 1.0)); }
`;
