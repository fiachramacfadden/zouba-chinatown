/**
 * public/gi/<zone>_<state>.bin: one baked probe grid (little endian).
 *
 *   0  u32  magic 'ZBGI'            4  u16 version (1)   6 u16 flags (1 = night)
 *   8  u16  nx, ny, nz, texels per probe (6)
 *  16  f32  ox, y0, oz, step       32  f32 ux, uz       40 u32 samples per ray   44 u16 rays per probe, u16 bounces
 *  48  u32  probes, valid probes   56  f32 bake ms      60 f32 max irradiance
 *  64  16 bytes zone id (ascii)    80..95 reserved
 *  96  half floats, probe after probe, probe index (j * nz + k) * nx + i (i along, j up, k across):
 *      texel 0..2  irradiance as L1 SH, already convolved with the cosine lobe: E(n) = A + B . n per
 *                  channel. t0 = (A.r, A.g, A.b, Bx.r), t1 = (By.r, Bz.r, Bx.g, By.g), t2 = (Bz.g, Bx.b, By.b, Bz.b)
 *      texel 3..5  visibility: mean free distance (m) seen from the probe along the zone's six axes,
 *                  and its square, for a Chebyshev test (DDGI-style, on a 6-lobe basis instead of an
 *                  octahedral map). Axes: +u, -u, +y, -y, +v, -v.
 *                  t3 = (mean +u, -u, +y, -y), t4 = (mean +v, -v, sq +v, -v), t5 = (sq +u, -u, +y, -y).
 *                  A probe inside a wall has all six means at 0: the test then gives it no weight.
 */
import * as THREE from 'three';

export const GI_MAGIC = 0x4947425a; // 'ZBGI'
export const GI_HEADER = 96;
export const GI_TEXELS = 6;

export interface GiGrid {
  zone: string;
  night: boolean;
  nx: number;
  ny: number;
  nz: number;
  ox: number;
  y0: number;
  oz: number;
  step: number;
  ux: number;
  uz: number;
  spp: number;
  rays: number;
  bounces: number;
  valid: number;
  bakeMs: number;
  maxE: number;
  /** probes * GI_TEXELS * 4 half floats */
  data: Uint16Array;
}

export function encodeGrid(g: GiGrid): ArrayBuffer {
  const n = g.nx * g.ny * g.nz;
  if (g.data.length !== n * GI_TEXELS * 4) throw new Error('giFormat: data size');
  const buf = new ArrayBuffer(GI_HEADER + g.data.byteLength);
  const v = new DataView(buf);
  v.setUint32(0, GI_MAGIC, true);
  v.setUint16(4, 1, true);
  v.setUint16(6, g.night ? 1 : 0, true);
  v.setUint16(8, g.nx, true);
  v.setUint16(10, g.ny, true);
  v.setUint16(12, g.nz, true);
  v.setUint16(14, GI_TEXELS, true);
  [g.ox, g.y0, g.oz, g.step, g.ux, g.uz].forEach((x, i) => v.setFloat32(16 + i * 4, x, true));
  v.setUint32(40, g.spp, true);
  v.setUint16(44, g.rays, true);
  v.setUint16(46, g.bounces, true);
  v.setUint32(48, n, true);
  v.setUint32(52, g.valid, true);
  v.setFloat32(56, g.bakeMs, true);
  v.setFloat32(60, g.maxE, true);
  for (let i = 0; i < 16; i++) v.setUint8(64 + i, i < g.zone.length ? g.zone.charCodeAt(i) & 127 : 0);
  new Uint16Array(buf, GI_HEADER).set(g.data);
  return buf;
}

export function decodeGrid(buf: ArrayBuffer): GiGrid {
  const v = new DataView(buf);
  if (buf.byteLength < GI_HEADER || v.getUint32(0, true) !== GI_MAGIC) throw new Error('giFormat: not a GI grid');
  if (v.getUint16(4, true) !== 1 || v.getUint16(14, true) !== GI_TEXELS) throw new Error('giFormat: unsupported version');
  const nx = v.getUint16(8, true), ny = v.getUint16(10, true), nz = v.getUint16(12, true);
  const n = nx * ny * nz;
  if (buf.byteLength < GI_HEADER + n * GI_TEXELS * 8) throw new Error('giFormat: truncated');
  let zone = '';
  for (let i = 0; i < 16; i++) {
    const c = v.getUint8(64 + i);
    if (!c) break;
    zone += String.fromCharCode(c);
  }
  const f = (o: number) => v.getFloat32(o, true);
  return {
    zone,
    night: (v.getUint16(6, true) & 1) === 1,
    nx, ny, nz,
    ox: f(16), y0: f(20), oz: f(24), step: f(28), ux: f(32), uz: f(36),
    spp: v.getUint32(40, true),
    rays: v.getUint16(44, true),
    bounces: v.getUint16(46, true),
    valid: v.getUint32(52, true),
    bakeMs: f(56),
    maxE: f(60),
    data: new Uint16Array(buf, GI_HEADER, n * GI_TEXELS * 4),
  };
}

/**
 * Every second probe on each axis (the low tier): an eighth of the memory, twice the spacing.
 * The SH are averaged over the 3x3x3 neighbourhood of valid probes so the coarse grid is a
 * low-passed version rather than an aliased one; visibility is taken as the minimum (conservative).
 */
export function coarsen(g: GiGrid): GiGrid {
  const nx = Math.floor((g.nx - 1) / 2) + 1, ny = Math.floor((g.ny - 1) / 2) + 1, nz = Math.floor((g.nz - 1) / 2) + 1;
  const out = new Uint16Array(nx * ny * nz * GI_TEXELS * 4);
  const h = THREE.DataUtils.fromHalfFloat, t = THREE.DataUtils.toHalfFloat;
  const src = g.data;
  const at = (i: number, j: number, k: number) => ((j * g.nz + k) * g.nx + i) * GI_TEXELS * 4;
  const acc = new Float64Array(12);
  let valid = 0;
  for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const c = at(i * 2, j * 2, k * 2);
    const d = ((j * nz + k) * nx + i) * GI_TEXELS * 4;
    acc.fill(0);
    let w = 0;
    for (let dj = -1; dj <= 1; dj++) for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      const ii = i * 2 + di, jj = j * 2 + dj, kk = k * 2 + dk;
      if (ii < 0 || jj < 0 || kk < 0 || ii >= g.nx || jj >= g.ny || kk >= g.nz) continue;
      const o = at(ii, jj, kk);
      if (h(src[o + 12]) + h(src[o + 13]) + h(src[o + 14]) + h(src[o + 15]) <= 0) continue; // invalid
      const ww = (2 - Math.abs(di)) * (2 - Math.abs(dj)) * (2 - Math.abs(dk));
      for (let q = 0; q < 12; q++) acc[q] += h(src[o + q]) * ww;
      w += ww;
    }
    for (let q = 0; q < 12; q++) out[d + q] = w ? t(acc[q] / w) : src[c + q];
    out.set(src.subarray(c + 12, c + 24), d + 12);
    if (h(src[c + 12]) + h(src[c + 13]) + h(src[c + 14]) + h(src[c + 15]) > 0) valid++;
  }
  return { ...g, nx, ny, nz, step: g.step * 2, valid, data: out };
}
