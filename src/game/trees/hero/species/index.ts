import type { HeroSpecies } from '../types';
import { ANGSANA } from './angsana';
import { YELLOW_FLAME } from './yellowFlame';

/** every hero species by id; add a species by adding its data file here */
export const HERO_SPECIES: Record<string, HeroSpecies> = {
  angsana: ANGSANA,
  yellowFlame: YELLOW_FLAME,
};

/** the hero species that draws a Trees.SG scientific name (matched by genus), or null */
export function heroSpeciesFor(scientific: string): string | null {
  const genus = (scientific || '').replace(/^[^A-Za-z]+/, '').split(/[\s']/)[0];
  for (const sp of Object.values(HERO_SPECIES)) if (sp.matches.includes(genus)) return sp.id;
  return null;
}
