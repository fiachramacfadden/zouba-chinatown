import type { HeroSpecies } from '../types';
import { ANGSANA } from './angsana';

/** every hero species by id; add a species by adding its data file here */
export const HERO_SPECIES: Record<string, HeroSpecies> = {
  angsana: ANGSANA,
};
