/// <reference lib="webworker" />
// Builds hero trees off the main thread: growth, bark mesh, leaf placement and crown occlusion.
// Posts typed arrays back (transferred, not copied).
//  - 'variant': the near and mid levels of one shared variant (and its ferns)
//  - 'hero': the nearest level of the same variant (same seed, same skeleton), so going from near
//    to hero only adds detail: no branch moves
import { HERO_SPECIES } from './species/index';
import { buildHeroStructure, heroLeafData, buildVariant, splitLeaves, HERO_REAL_LEAF_Y } from './heroTree';
import { buildCards } from './cards';
import type * as THREE from 'three';
import type { EpiphyteData } from './epiphytes';

export interface HeroJob {
  id: number;
  species: string;
  seed: number;
  kind: 'hero' | 'variant';
  atlas?: { cols: number; rows: number; size: number };
}

/** a geometry as transferable arrays */
function pack(g: THREE.BufferGeometry, transfer: Transferable[]) {
  const out: Record<string, { array: ArrayLike<number>; itemSize: number }> = {};
  for (const [k, a] of Object.entries(g.attributes)) {
    const attr = a as THREE.BufferAttribute;
    out[k] = { array: attr.array as Float32Array, itemSize: attr.itemSize };
    transfer.push((attr.array as Float32Array).buffer);
  }
  out.index = { array: g.index!.array as Uint32Array, itemSize: 1 };
  transfer.push((g.index!.array as Uint32Array).buffer);
  return out;
}
const epiBuffers = (e: EpiphyteData) => [e.position.buffer, e.normal.buffer, e.color.buffer, e.windA.buffer, e.index.buffer];

self.onmessage = (e: MessageEvent<HeroJob>) => {
  const j = e.data;
  const sp = HERO_SPECIES[j.species];
  const t0 = performance.now();
  if (j.kind === 'variant') {
    const v = buildVariant(sp, j.seed, j.atlas!, {}, buildCards);
    const transfer: Transferable[] = [];
    const geos = [...v.bark, ...v.cards].map((g) => pack(g, transfer));
    transfer.push(...epiBuffers(v.epi));
    (self as unknown as Worker).postMessage({ id: j.id, kind: 'variant', height: v.sk.height, crownR: v.sk.crownR, geos, epi: v.epi, stats: v.stats, ms: Math.round(performance.now() - t0) }, transfer);
    return;
  }
  const b = buildHeroStructure(sp, j.seed, 0, {}, false);
  const inst = heroLeafData(sp, j.seed, b);
  const { real, card } = splitLeaves(inst.sets, HERO_REAL_LEAF_Y);
  const transfer: Transferable[] = [];
  const bark = pack(b.bark, transfer);
  for (const s of [...real, ...card]) transfer.push(s.matrices.buffer, s.wind.buffer, s.color.buffer, s.ao.buffer);
  (self as unknown as Worker).postMessage({ id: j.id, kind: 'hero', bark, real, card, ms: Math.round(performance.now() - t0) }, transfer);
};
