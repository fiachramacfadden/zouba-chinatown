import { toCanvas, type BakedImage } from '../core';

// Shared micro-detail tiles (256 px, tileable): RG = tangent-space normal, B = roughness offset
// (0.5 = none). One per finish; objects/materials.ts repeats them every few centimetres.

function hash2(x: number, y: number, s: number) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** tileable value noise: `period` lattice cells across the tile */
function tnoise(u: number, v: number, period: number, s: number) {
  const x = u * period, y = v * period;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const h = (i: number, j: number) => hash2(((i % period) + period) % period, ((j % period) + period) % period, s);
  return (h(x0, y0) * (1 - sx) + h(x0 + 1, y0) * sx) * (1 - sy) + (h(x0, y0 + 1) * (1 - sx) + h(x0 + 1, y0 + 1) * sx) * sy;
}
function tfbm(u: number, v: number, period: number, oct: number, s: number) {
  let a = 0.5, sum = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    sum += a * tnoise(u, v, period << i, s + i * 13);
    n += a;
    a *= 0.5;
  }
  return sum / n;
}
/** tileable cellular noise: distance to the nearest of `period`^2 jittered points, and that cell's id */
function tcell(u: number, v: number, period: number, s: number): [number, number, number] {
  const x = u * period, y = v * period, x0 = Math.floor(x), y0 = Math.floor(y);
  let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) {
      const cx = ((x0 + i) % period + period) % period, cy = ((y0 + j) % period + period) % period;
      const px = x0 + i + hash2(cx, cy, s), py = y0 + j + hash2(cx, cy, s + 1);
      const d = Math.hypot(px - x, py - y);
      if (d < d1) { d2 = d1; d1 = d; id = hash2(cx, cy, s + 2); } else if (d < d2) d2 = d;
    }
  return [d1, d2, id];
}

interface Tile {
  name: string;
  /** metres per tile (must match FINISH_TILE in src/game/objects/materials.ts) */
  size: number;
  /** height in metres and roughness offset (-0.5..0.5) at (u, v) */
  fn(u: number, v: number): [number, number];
}

const TILES: Tile[] = [
  {
    // sand-cast metal under several coats of brushed enamel: soft pebbling, orange peel, a few pits
    name: 'castpaint', size: 0.09,
    fn(u, v) {
      const pebble = tfbm(u, v, 22, 3, 1) - 0.5;
      const peel = tfbm(u, v, 56, 2, 5) - 0.5;
      const [d1] = tcell(u, v, 7, 9);
      const pit = Math.max(0, 1 - d1 / 0.11);
      const brush = tnoise(u * 1.0, v, 96, 21) - 0.5; // faint vertical brush drag
      return [pebble * 0.00022 + peel * 0.00005 - pit * pit * 0.00016 + brush * 0.000012, pebble * 0.1 + pit * 0.25 + peel * 0.06];
    },
  },
  {
    // hot-dip galvanised steel: zinc spangle (cells of differing sheen), faint flow lines
    name: 'galv', size: 0.16,
    fn(u, v) {
      const [d1, d2, id] = tcell(u, v, 11, 3);
      const edge = Math.min(1, (d2 - d1) / 0.12);
      const flow = tfbm(u, v, 6, 3, 8) - 0.5;
      const grain = tnoise(u, v, 128, 4) - 0.5;
      return [flow * 0.00012 + (1 - edge) * -0.00002 + grain * 0.00001, (id - 0.5) * 0.55 * edge + grain * 0.08];
    },
  },
  {
    // polyester powder coat: fine, even orange peel
    name: 'powder', size: 0.06,
    fn(u, v) {
      const peel = tfbm(u, v, 30, 3, 2) - 0.5;
      return [peel * 0.00006, peel * 0.1];
    },
  },
  {
    // moulded HDPE (bins): fine leather grain from the tool
    name: 'plastic', size: 0.07,
    fn(u, v) {
      const [d1, d2] = tcell(u, v, 40, 6);
      const grain = Math.min(1, (d2 - d1) / 0.35);
      const soft = tfbm(u, v, 9, 2, 3) - 0.5;
      return [grain * 0.00007 + soft * 0.00004, (0.5 - grain) * 0.2 + soft * 0.1];
    },
  },
  {
    // fair-faced concrete: sand grain, blow holes
    name: 'concrete', size: 0.25,
    fn(u, v) {
      const grain = tfbm(u, v, 48, 3, 2) - 0.5;
      const lump = tfbm(u, v, 8, 3, 6) - 0.5;
      const [d1] = tcell(u, v, 9, 4);
      const hole = Math.max(0, 1 - d1 / 0.07);
      return [grain * 0.0003 + lump * 0.0005 - hole * 0.0012, grain * 0.2 + hole * 0.3];
    },
  },
];

export function bake(): BakedImage[] {
  const S = 256;
  return TILES.map((t) => {
    const h = new Float32Array(S * S), r = new Float32Array(S * S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) [h[y * S + x], r[y * S + x]] = t.fn((x + 0.5) / S, (y + 0.5) / S);
    const px = new Uint8ClampedArray(S * S * 4);
    const m = t.size / S;
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const k = y * S + x;
        const l = y * S + ((x + S - 1) % S), rr = y * S + ((x + 1) % S), up = ((y + S - 1) % S) * S + x, dn = ((y + 1) % S) * S + x;
        const nx = -(h[rr] - h[l]) / (2 * m), ny = -(h[up] - h[dn]) / (2 * m);
        const il = 1 / Math.hypot(nx, ny, 1);
        px[k * 4] = (nx * il * 0.5 + 0.5) * 255;
        px[k * 4 + 1] = (ny * il * 0.5 + 0.5) * 255;
        px[k * 4 + 2] = (0.5 + r[k]) * 255;
        px[k * 4 + 3] = 255;
      }
    return { file: `detail_${t.name}.webp`, canvas: toCanvas(px, S), quality: 0.95 };
  });
}
