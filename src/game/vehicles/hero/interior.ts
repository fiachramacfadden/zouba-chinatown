// Hero taxi cabin: assembles seats, dashboard, trim and taxi equipment.
import * as THREE from 'three';
import type { HeroPart } from './types';
import { Kit, buildSeats } from './seats';
import { buildDash, wheelMatrix } from './dash';

export function buildInterior(lod: 0 | 1 | 2 | 3): HeroPart[] {
  if (lod === 3) return [];
  const k = new Kit(lod);
  buildSeats(k);
  buildDash(k);
  return k.parts();
}
/** The whole cabin with the steering wheel baked into vehicle space (for viewing without the assembler). */
export function preview(lod: 0 | 1 | 2 | 3 = 0): HeroPart[] {
  const W = wheelMatrix();
  return buildInterior(lod).map((p) => {
    if (p.node !== 'steeringWheel') return p;
    const g = p.geometry.clone().applyMatrix4(W);
    return { ...p, geometry: g, node: undefined, local: false };
  });
}
void THREE;
