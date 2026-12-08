// Per-street progress (docs/learn/LEARN_UX.md §6): every learnable thing in the world belongs to the
// real street it stands on (OSM road data, chinatownGps.nearestStreet). A street's progress is how
// many of its words you have been taught. Language-agnostic: it only counts lexicon ids.
import { nearestStreet } from '../game/chinatownGps';
import { phrasebook } from './phrasebook';
import { staticAll, staticIndexSize } from './worldIndex';

export interface Area {
  name: string;
  ids: Set<string>;
  /** a point on it, for "go there" */
  x: number;
  z: number;
}

let cache: { size: number; areas: Map<string, Area> } | null = null;

/** Areas from the static index (built lazily; rebuilt if the index grew). */
export function areas(): Map<string, Area> {
  const size = staticIndexSize();
  if (cache && cache.size === size) return cache.areas;
  const out = new Map<string, Area>();
  for (const c of staticAll()) {
    const name = nearestStreet(c.x, c.z, 40);
    if (!name) continue;
    const sub = c.make();
    if (!sub) continue;
    let a = out.get(name);
    if (!a) out.set(name, (a = { name, ids: new Set(), x: c.x, z: c.z }));
    sub.phraseIds.forEach((id) => a!.ids.add(id));
  }
  // a street with one or two words is noise: fold it away
  for (const [k, a] of out) if (a.ids.size < 3) out.delete(k);
  cache = { size, areas: out };
  return out;
}

export function areaAt(x: number, z: number): string | null {
  return nearestStreet(x, z, 40);
}

export function progressOf(a: Area): { known: number; total: number } {
  let known = 0;
  a.ids.forEach((id) => {
    if (phrasebook.word(id)) known++;
  });
  return { known, total: a.ids.size };
}
