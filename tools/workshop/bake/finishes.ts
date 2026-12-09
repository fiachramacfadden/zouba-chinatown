import { clamp01, dilate, fbm3, hash3, heightToNormal, mix3, putLinear, scatter, sstep, toCanvas, vnoise3, type BakedImage, type Field, type GBuf } from './core';
import type { Rect } from '../../../src/game/objects/kit';

// Reusable weathered finishes painted from the surface data. Each returns linear albedo, height
// (metres), roughness and metalness per texel; a recipe then overrides what is special to its
// object (labels, glass, bare fasteners).

export interface Layers {
  /** linear rgb */
  col: Float32Array;
  height: Field;
  rough: Field;
  metal: Field;
}
export const newLayers = (gb: GBuf): Layers => ({ col: new Float32Array(gb.S * gb.S * 3), height: new Float32Array(gb.S * gb.S), rough: new Float32Array(gb.S * gb.S).fill(0.5), metal: new Float32Array(gb.S * gb.S) });
export const setCol = (L: Layers, k: number, c: readonly number[]) => { L.col[k * 3] = c[0]; L.col[k * 3 + 1] = c[1]; L.col[k * 3 + 2] = c[2]; };
export const getCol = (L: Layers, k: number): [number, number, number] => [L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]];

export interface PaintedMetalOpts {
  seed: number;
  /** linear paint colour and its roughness when clean */
  paint: [number, number, number];
  gloss: number;
  /** chalked / sun-faded paint colour, and how much of it shows (0..1) */
  faded: [number, number, number];
  fade: number;
  /** undercoat seen at the rim of chips */
  primer: [number, number, number];
  /** what is under the paint: rusting iron or bright metal */
  substrate: 'iron' | 'alu' | 'zinc';
  dust: [number, number, number];
  dustAmt: number;
  /** height (m) of the splash and mop zone above the ground */
  splash: number;
  /** chips per square metre, and how much they favour edges and the bottom */
  chips: number;
  /** multiplies chips and wear where a texel is selected */
  wearBoost?: (k: number) => number;
  /** paint-filled old chips and sags per square metre (relief only) */
  oldCoats: number;
  /** only these texels are painted */
  where?: (k: number) => boolean;
  /** surface area (m2) the counts refer to */
  area: number;
}

export function paintedMetal(gb: GBuf, L: Layers, o: PaintedMetalOpts) {
  const S = gb.S;
  const sel = o.where ?? (() => true);
  const boost = o.wearBoost ?? (() => 1);
  const nearEdge = (k: number) => (gb.edge[k] < 0.003 ? 1 : 0);
  // fresh chips: small, ragged; they cluster on arrises and near the ground
  const chips = scatter(gb, Math.round(o.chips * o.area), o.seed + 1, (k) => (sel(k) ? (1 + nearEdge(k) * 14 + sstep(0.5, 0, gb.pos[k * 3 + 1]) * 3) * boost(k) : 0), (i) => 0.0012 + 0.0095 * Math.pow(hash3(i, 3, 1, o.seed), 4), 0.75);
  // old chips and dents under later coats, and paint sags: relief only
  const old = scatter(gb, Math.round(o.oldCoats * o.area), o.seed + 2, (k) => (sel(k) ? 1 + nearEdge(k) * 4 : 0), (i) => 0.003 + 0.012 * Math.pow(hash3(i, 5, 2, o.seed), 2), 0.7);
  for (let k = 0; k < S * S; k++) {
    if (!gb.mask[k] || !sel(k)) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    const up = gb.nor[k * 3 + 1];
    const ao = gb.ao[k];
    let col: [number, number, number] = [...o.paint];
    let rough = o.gloss + (fbm3(x * 9, y * 9, z * 9, 3, o.seed) - 0.5) * 0.1;
    let metal = 0;
    let h = 0;

    // chalking where sun and rain reach: tops and open faces, in soft patches
    const open = clamp01(0.25 + 0.75 * up) * sstep(0.45, 0.9, ao);
    const patch = fbm3(x * 2.3, y * 1.1, z * 2.3, 4, o.seed + 3);
    const fade = o.fade * clamp01(open * (0.35 + 1.3 * patch));
    col = mix3(col, o.faded, fade);
    rough += fade * 0.28;

    // repainting history: filled chips and dents (soft), brush sags under ledges
    if (old.v[k] > 0) h -= 0.00022 * sstep(0, 0.5, old.v[k]) * (0.5 + hash3(old.id[k], 1, 1, o.seed));
    const sag = fbm3(x * 55, y * 7, z * 55, 3, o.seed + 4);
    h += 0.00009 * sstep(0.62, 0.85, sag) * (1 - Math.abs(up));

    // dust: settles on ledges, stays in hollows and creases, washed off open vertical faces in streaks
    const ledge = sstep(0.25, 0.85, up);
    const hollow = sstep(0.3, 0.85, 1 - ao) * 0.45 + (gb.crease[k] < 0.006 ? (1 - gb.crease[k] / 0.006) * 0.3 * sstep(0.3, 0.7, fbm3(x * 45, y * 45, z * 45, 3, o.seed + 14)) : 0) + clamp01(-gb.curv[k]) * 0.2;
    const streak = sstep(0.42, 0.7, fbm3(x * 70, y * 2.2, z * 70, 3, o.seed + 5));
    const wall = 1 - Math.abs(up);
    const mott = (0.55 + 0.9 * fbm3(x * 16, y * 16, z * 16, 4, o.seed + 6)) * (0.7 + 0.6 * fbm3(x * 420, y * 420, z * 420, 2, o.seed + 12));
    let dust = o.dustAmt * (ledge * 0.6 + hollow * 0.55 + wall * 0.1 * (1 - streak * 0.8) + wall * streak * 0.1 * sstep(0.8, 0.3, ao)) * mott;
    // the bottom of the object: dried splash specks, mop and shoe scuffs, a tide line
    if (y < o.splash) {
      const t = 1 - y / o.splash;
      const speck = sstep(0.55, 0.75, fbm3(x * 260, y * 260, z * 260, 2, o.seed + 7));
      dust += o.dustAmt * (t * t * 0.7 + speck * t * 0.9 + sstep(0.03, 0, Math.abs(y - o.splash * 0.28 - (fbm3(x * 9, 0, z * 9, 2, o.seed + 8) - 0.5) * 0.03)) * 0.18);
    }
    dust = clamp01(dust);
    col = mix3(col, o.dust, dust * 0.6);
    rough = rough + (0.86 - rough) * clamp01(dust * 1.4);

    // edge wear: paint thins on arrises that get knocked; undercoat first, then metal
    const e = gb.edge[k];
    if (e < 0.0035) {
      const knock = fbm3(x * 38, y * 38, z * 38, 3, o.seed + 9) * boost(k) * (1 + sstep(0.9, 0, y) * 0.5);
      const w = (1 - e / 0.0035) * sstep(0.6, 0.85, knock);
      if (w > 0.05) {
        col = mix3(col, o.primer, clamp01(w * 1.2));
        rough = rough + (0.7 - rough) * w;
        h -= 0.00008 * w;
      }
    }

    // chips: bare substrate in the middle, undercoat at the rim, a sharp 0.2 mm step
    const c = chips.v[k];
    if (c > 0.08) {
      const depth = sstep(0.08, 0.2, c);
      h -= 0.0002 * depth;
      const big = hash3(chips.id[k], 9, 4, o.seed);
      // only the larger flakes go through to the metal; small ones stop in the undercoat
      const core = sstep(0.3, 0.42, c) * (o.substrate === 'iron' ? sstep(0.45, 0.7, big) : 1);
      let cc: [number, number, number] = [...o.primer];
      let cr = 0.72, cm = 0;
      if (core > 0) {
        if (o.substrate === 'iron') {
          const r = vnoise3(x * 900, y * 900, z * 900, o.seed);
          const rust: [number, number, number] = mix3([0.085, 0.036, 0.016], [0.04, 0.02, 0.012], r);
          cc = mix3(cc, rust, core);
          cr = 0.72 + 0.2 * core;
        } else {
          const bright: [number, number, number] = o.substrate === 'alu' ? [0.62, 0.63, 0.64] : [0.48, 0.5, 0.52];
          cc = mix3(cc, bright, core * (0.5 + 0.5 * big));
          cm = core * 0.9;
          cr = 0.72 - 0.3 * core;
        }
      }
      col = mix3(col, cc, depth);
      rough = rough + (cr - rough) * depth;
      metal = cm * depth;
    }
    // cavity shading baked lightly into the colour (the ORM map carries the rest)
    const cav = 0.72 + 0.28 * ao;
    L.col[k * 3] = col[0] * cav; L.col[k * 3 + 1] = col[1] * cav; L.col[k * 3 + 2] = col[2] * cav;
    L.rough[k] = clamp01(rough);
    L.metal[k] = metal;
    L.height[k] = h;
  }
}

/** Bare or plated metal parts (straps, fasteners, plates). */
export function bareMetal(gb: GBuf, L: Layers, o: { where: (k: number) => boolean; col: [number, number, number]; rough: number; seed: number; tarnish?: number; brushed?: 'x' | 'y' }) {
  for (let k = 0; k < gb.S * gb.S; k++) {
    if (!gb.mask[k] || !o.where(k)) continue;
    const x = gb.pos[k * 3], y = gb.pos[k * 3 + 1], z = gb.pos[k * 3 + 2];
    const n = fbm3(x * 60, y * 60, z * 60, 3, o.seed);
    const grime = clamp01((1 - gb.ao[k]) * 1.6 + (gb.crease[k] < 0.004 ? 0.6 : 0)) * (o.tarnish ?? 0.5);
    const c = mix3(o.col, [0.05, 0.045, 0.04], grime * 0.8);
    L.col[k * 3] = c[0] * (0.9 + 0.2 * n); L.col[k * 3 + 1] = c[1] * (0.9 + 0.2 * n); L.col[k * 3 + 2] = c[2] * (0.9 + 0.2 * n);
    L.rough[k] = clamp01(o.rough + (n - 0.5) * 0.2 + grime * 0.4);
    L.metal[k] = 1 - grime * 0.7;
    L.height[k] = o.brushed ? (vnoise3(o.brushed === 'x' ? x * 30 : x * 3000, o.brushed === 'y' ? y * 30 : y * 3000, z * 400, o.seed) - 0.5) * 0.000012 : 0;
  }
}


/** texels of an atlas rect (pixels) */
export const inRect = (gb: GBuf, r: Rect) => (k: number) => {
  const x = k % gb.S, y = (k / gb.S) | 0;
  return x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3];
};

/**
 * Draws 2D art (labels, plates, stickers) into a rect. `draw` paints a canvas the size of the rect;
 * its pixels replace the layers there: colour from the canvas, with the given roughness / metalness.
 */
export function stamp(gb: GBuf, L: Layers, r: Rect, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, o: { rough: number; metal?: number; relief?: number } = { rough: 0.5 }) {
  const w = Math.round(r[2]), h = Math.round(r[3]);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const toLin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = (Math.round(r[1]) + y) * gb.S + Math.round(r[0]) + x;
      const i = (y * w + x) * 4;
      const a = d[i + 3] / 255;
      if (a <= 0) continue;
      for (let ch = 0; ch < 3; ch++) L.col[k * 3 + ch] = L.col[k * 3 + ch] * (1 - a) + toLin(d[i + ch]) * a;
      L.rough[k] = L.rough[k] * (1 - a) + o.rough * a;
      L.metal[k] = L.metal[k] * (1 - a) + (o.metal ?? 0) * a;
      if (o.relief) L.height[k] += o.relief * a;
    }
}

/** Writes the three maps of a set: <set>_a (albedo, sRGB), <set>_n (normal), <set>_o (occlusion, roughness, metalness). */
export function compose(gb: GBuf, L: Layers, set: string, o: { aoGain?: number } = {}): BakedImage[] {
  const S = gb.S;
  const a = new Uint8ClampedArray(S * S * 4), n = new Uint8ClampedArray(S * S * 4), orm = new Uint8ClampedArray(S * S * 4);
  for (let k = 0; k < S * S; k++) {
    if (!gb.mask[k]) continue;
    putLinear(a, k, L.col[k * 3], L.col[k * 3 + 1], L.col[k * 3 + 2]);
    orm[k * 4] = Math.pow(gb.ao[k], o.aoGain ?? 1) * 255;
    orm[k * 4 + 1] = L.rough[k] * 255;
    orm[k * 4 + 2] = L.metal[k] * 255;
    orm[k * 4 + 3] = 255;
  }
  heightToNormal(gb, L.height, n);
  dilate(gb, a);
  dilate(gb, n);
  dilate(gb, orm);
  // unreached background: neutral, so nothing odd ever bleeds in
  for (let k = 0; k < S * S; k++) {
    if (a[k * 4 + 3]) continue;
    a[k * 4] = a[k * 4 + 1] = a[k * 4 + 2] = 24; a[k * 4 + 3] = 255;
    orm[k * 4] = 255; orm[k * 4 + 1] = 128; orm[k * 4 + 2] = 0; orm[k * 4 + 3] = 255;
    n[k * 4] = n[k * 4 + 1] = 128; n[k * 4 + 2] = 255; n[k * 4 + 3] = 255;
  }
  return [
    { file: `${set}_a.webp`, canvas: toCanvas(a, S), quality: 0.92 },
    { file: `${set}_n.webp`, canvas: toCanvas(n, S), quality: 0.92 },
    { file: `${set}_o.webp`, canvas: toCanvas(orm, S), quality: 0.9 },
  ];
}
