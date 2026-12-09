/// <reference lib="webworker" />
// Builds hero trees (the nearest-level, unique trees) off the main thread: growth, bark mesh, leaf
// placement and crown occlusion. Posts typed arrays back (transferred, not copied).
import { HERO_SPECIES } from './species/index';
import { buildHeroStructure, heroLeafData } from './heroTree';

export interface HeroJob {
  id: number;
  species: string;
  seed: number;
  height: number;
  girth: number;
}

self.onmessage = (e: MessageEvent<HeroJob>) => {
  const j = e.data;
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
  (self as unknown as Worker).postMessage({ id: j.id, height: b.sk.height, crownR: b.sk.crownR, bark, sets: inst.sets, ms: Math.round(performance.now() - t0) }, transfer);
};
