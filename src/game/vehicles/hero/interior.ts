// Hero taxi cabin: assembles seats, dashboard, trim and taxi equipment.
import type { HeroPart } from './types';
import { Kit, buildSeats } from './seats';

export function buildInterior(lod: 0 | 1 | 2 | 3): HeroPart[] {
  if (lod === 3) return [];
  const k = new Kit(lod);
  buildSeats(k);
  return k.parts();
}
export function preview(lod: 0 | 1 | 2 | 3 = 0): HeroPart[] { return buildInterior(lod); }
