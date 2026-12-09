import { clamp01, type GBuf } from './core';
import type { Layers } from './finishes';
import type { Rect } from '../../../src/game/objects/kit';

// Atlas cells painted in their own coordinates: for parts that many pieces of an object share
// (every leaf of a plant, every strand of a tassel), where there is no single place in space to
// paint from.

export type RGB = [number, number, number];
export interface Px { c: RGB; rough: number; h?: number; ao?: number; metal?: number }

/** Paints a whole atlas cell in its own coordinates (u, v from the top-left; su, sv metres per pixel). */
export function paintCell(gb: GBuf, L: Layers, r: Rect, su: number, sv: number, fn: (u: number, v: number, px: number, py: number) => Px) {
  for (let py = 0; py < r[3]; py++)
    for (let px = 0; px < r[2]; px++) {
      const k = (r[1] + py) * gb.S + r[0] + px;
      const o = fn((px + 0.5) / r[2], (py + 0.5) / r[3], px, py);
      gb.mask[k] = 1;
      gb.mu[k] = su; gb.mv[k] = sv;
      // a place of its own, so the relief pass sees neighbours inside the cell only
      gb.pos[k * 3] = 50 + r[0] * 0.01 + px * su; gb.pos[k * 3 + 1] = 50 + r[1] * 0.01; gb.pos[k * 3 + 2] = py * sv;
      gb.ao[k] = o.ao ?? 1;
      L.col[k * 3] = o.c[0]; L.col[k * 3 + 1] = o.c[1]; L.col[k * 3 + 2] = o.c[2];
      L.rough[k] = clamp01(o.rough);
      L.metal[k] = o.metal ?? 0;
      L.height[k] = o.h ?? 0;
    }
}
