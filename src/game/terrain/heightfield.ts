// Chinatown ground relief: a baked bare-earth heightfield (public/data/terrain/chinatown_dtm.bin,
// built by tools/terrain/build_dtm.py from open elevation data, see public/data/open/SOURCES.md).
//
// Heights are metres relative to the street at the game origin (South Bridge Rd / Maxwell Rd /
// Neil Rd junction), in the game frame (x west, z north). Until the file has loaded, and until the
// world has been draped onto it (see drape.ts), every query answers 0: the flat world the city was
// built in. That keeps one consistent frame at all times.
//
// File format (little endian):
//   0  char[4]  'ZBTH'
//   4  uint32   version (1)
//   8  int32    nx, nz (samples)
//  16  float32  minX, minZ (metres, sample 0,0), cell (metres)
//  28  float32  scale (metres per unit)
//  32  float32  originOffset (metres above the height datum of the y = 0 street, informative)
//  36  uint32   payload bytes
//  40  payload: zlib-deflated int16[nz][nx], each row delta-coded from the previous column

import * as THREE from 'three';

export interface HeightGrid {
  nx: number;
  nz: number;
  minX: number;
  minZ: number;
  cell: number;
  h: Float32Array;
  originOffset: number;
}

let grid: HeightGrid | null = null;
/** true once the static world has been draped: from then on queries answer the real relief */
let active = false;
let loading: Promise<HeightGrid | null> | null = null;

export const TERRAIN_URL = '/data/terrain/chinatown_dtm.bin';

async function inflate(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const DS = (globalThis as unknown as { DecompressionStream?: new (f: string) => TransformStream }).DecompressionStream;
  if (!DS) throw new Error('no DecompressionStream');
  const stream = new Blob([buf]).stream().pipeThrough(new DS('deflate'));
  return await new Response(stream).arrayBuffer();
}

export function decodeHeightGrid(head: DataView, payload: ArrayBuffer): HeightGrid {
  const nx = head.getInt32(8, true), nz = head.getInt32(12, true);
  const minX = head.getFloat32(16, true), minZ = head.getFloat32(20, true), cell = head.getFloat32(24, true);
  const scale = head.getFloat32(28, true);
  const originOffset = head.getFloat32(32, true);
  const q = new Int16Array(payload, 0, nx * nz);
  const h = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    let acc = 0;
    const o = j * nx;
    for (let i = 0; i < nx; i++) {
      acc = (acc + q[o + i]) | 0;
      // wrap to int16 the same way the encoder did
      acc = (acc << 16) >> 16;
      h[o + i] = acc * scale;
    }
  }
  return { nx, nz, minX, minZ, cell, h, originOffset };
}

/** Fetch and decode the heightfield (once). Resolves null when it cannot be had: the world stays flat. */
export function loadTerrain(): Promise<HeightGrid | null> {
  if (loading) return loading;
  loading = (async () => {
    try {
      if (typeof location !== 'undefined' && /[?&]flat(=|&|$)/.test(location.search)) return null;
      const r = await fetch(TERRAIN_URL);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const buf = await r.arrayBuffer();
      const head = new DataView(buf, 0, 40);
      if (String.fromCharCode(head.getUint8(0), head.getUint8(1), head.getUint8(2), head.getUint8(3)) !== 'ZBTH') throw new Error('bad magic');
      const n = head.getUint32(36, true);
      const raw = await inflate(buf.slice(40, 40 + n));
      grid = decodeHeightGrid(head, raw);
      return grid;
    } catch (err) {
      console.warn('[terrain] heightfield unavailable, the world stays flat:', err);
      grid = null;
      return null;
    }
  })();
  return loading;
}

/** Decode a whole .bin file (header + deflated payload) given the inflated payload. */
export function decodeTerrainFile(buf: ArrayBuffer, inflated: ArrayBuffer): HeightGrid {
  return decodeHeightGrid(new DataView(buf, 0, 40), inflated);
}

/** For tools and tests (node): install a decoded grid without fetching. */
export function setTerrainGrid(g: HeightGrid | null) {
  grid = g;
  loading = Promise.resolve(g);
  if (!g) active = false;
}

export function terrainGrid(): HeightGrid | null {
  return grid;
}

let tex: THREE.DataTexture | null = null;

/**
 * The relief as a texture for shaders (the Google tiles' clip works relative to it): half-float
 * red channel, metres, one texel per grid sample. All zeros until the relief is active.
 * Sample at uv = ((xz - minXZ) / cell + 0.5) / n, see terrainTexInfo().
 */
export function terrainTexture(): THREE.DataTexture {
  if (!tex) {
    tex = new THREE.DataTexture(new Uint16Array(4), 2, 2, THREE.RedFormat, THREE.HalfFloatType);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.flipY = false;
    tex.needsUpdate = true;
  }
  return tex;
}

/** (minX, minZ, cell, n) of the texture's grid; a 2 x 2 dummy until the relief is active */
export function terrainTexInfo(): THREE.Vector4 {
  const g = grid;
  return active && g ? new THREE.Vector4(g.minX, g.minZ, g.cell, g.nx) : new THREE.Vector4(-600, -600, 600, 2);
}

/** Turn the relief on (called by the drape pass once the static world sits on it). */
export function setTerrainActive(on: boolean) {
  active = on && !!grid;
  if (active && grid) {
    const t = terrainTexture();
    const d = new Uint16Array(grid.nx * grid.nz);
    for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(grid.h[i]);
    // the 2 x 2 placeholder's GPU storage is immutable: drop it so the full grid is allocated anew
    t.dispose();
    t.image = { data: d, width: grid.nx, height: grid.nz } as unknown as typeof t.image;
    t.needsUpdate = true;
    for (const f of listeners) f();
  }
}

const listeners: (() => void)[] = [];
/** Call back once the relief switches on (immediately when it already is). */
export function onTerrainActive(f: () => void) {
  if (active) f();
  else listeners.push(f);
}

export function terrainActive(): boolean {
  return active;
}

/** Raw bilinear sample of the baked grid, whether or not the relief is active yet. */
export function sampleGrid(x: number, z: number): number {
  const g = grid;
  if (!g) return 0;
  let fx = (x - g.minX) / g.cell, fz = (z - g.minZ) / g.cell;
  const mx = g.nx - 1, mz = g.nz - 1;
  if (fx < 0) fx = 0; else if (fx > mx) fx = mx;
  if (fz < 0) fz = 0; else if (fz > mz) fz = mz;
  let i = Math.floor(fx), j = Math.floor(fz);
  if (i >= mx) i = mx - 1;
  if (j >= mz) j = mz - 1;
  const tx = fx - i, tz = fz - j;
  const o = j * g.nx + i, h = g.h;
  const a = h[o] + (h[o + 1] - h[o]) * tx;
  const b = h[o + g.nx] + (h[o + g.nx + 1] - h[o + g.nx]) * tx;
  return a + (b - a) * tz;
}

/** Ground height (bare earth, street level) at a world point: 0 while the world is still flat. */
export function heightAt(x: number, z: number): number {
  return active ? sampleGrid(x, z) : 0;
}

/** Ground gradient (dh/dx, dh/dz) by central differences over ~1 m. */
export function slopeAt(x: number, z: number, out: { x: number; z: number } = { x: 0, z: 0 }) {
  if (!active) {
    out.x = 0;
    out.z = 0;
    return out;
  }
  const e = 1.0;
  out.x = (sampleGrid(x + e, z) - sampleGrid(x - e, z)) / (2 * e);
  out.z = (sampleGrid(x, z + e) - sampleGrid(x, z - e)) / (2 * e);
  return out;
}

/** Unit ground normal at a world point. */
export function normalAt(x: number, z: number, out: { x: number; y: number; z: number } = { x: 0, y: 1, z: 0 }) {
  const s = slopeAt(x, z);
  const l = Math.hypot(s.x, 1, s.z);
  out.x = -s.x / l;
  out.y = 1 / l;
  out.z = -s.z / l;
  return out;
}
