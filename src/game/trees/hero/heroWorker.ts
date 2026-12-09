/// <reference lib="webworker" />
// Builds hero trees (the nearest-level, unique trees) off the main thread: growth, bark mesh, leaf
// placement and crown occlusion. Posts typed arrays back (transferred, not copied).
import { HERO_SPECIES } from './species/index';
import { buildHeroStructure, heroLeafData, buildVariant } from './heroTree';
import { buildCards } from './cards';
import type * as THREE from 'three';
import { epiphyteData } from './epiphytes';

export interface HeroJob {
  id: number;
  species: string;
  seed: number;
  height: number;
  girth: number;
  /** 'variant': the near and mid levels of a shared variant (atlas layout given) */
  kind?: 'hero' | 'variant';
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

self.onmessage = (e: MessageEvent<HeroJob>) => {
  const j = e.data;
  if (j.kind === 'variant') {
    const sp0 = HERO_SPECIES[j.species];
    const t0 = performance.now();
    const v = buildVariant(sp0, j.seed, j.atlas!, {}, buildCards);
    const transfer: Transferable[] = [];
    const geos = [...v.bark, ...v.cards].map((g) => pack(g, transfer));
    (self as unknown as Worker).postMessage({ id: j.id, kind: 'variant', height: v.sk.height, crownR: v.sk.crownR, geos, stats: v.stats, ms: Math.round(performance.now() - t0) }, transfer);
    return;
  }
  const sp = HERO_SPECIES[j.species];
  const t0 = performance.now();
  // no surface roots: in the game the trees stand in grates and paved beds
  const b = buildHeroStructure(sp, j.seed, 0, { height: j.height, girth: j.girth }, false);
  const inst = heroLeafData(sp, j.seed, b);
  const g = b.bark;
  const attr = (n: string) => (g.attributes[n].array as Float32Array);
  const bark = { position: attr('position'), normal: attr('normal'), uv: attr('uv'), windA: attr('windA'), info: attr('info'), index: g.index!.array as Uint32Array | Uint16Array };
  const transfer: Transferable[] = [bark.position.buffer, bark.normal.buffer, bark.uv.buffer, bark.windA.buffer, bark.info.buffer, bark.index.buffer];
  for (const s of inst.sets) transfer.push(s.matrices.buffer, s.wind.buffer, s.color.buffer, s.ao.buffer);
  const epi = epiphyteData(b.sk, sp, j.seed, b.wind);
  transfer.push(epi.position.buffer, epi.normal.buffer, epi.color.buffer, epi.windA.buffer, epi.index.buffer);
  (self as unknown as Worker).postMessage({ id: j.id, height: b.sk.height, crownR: b.sk.crownR, bark, sets: inst.sets, epi, ms: Math.round(performance.now() - t0) }, transfer);
};
