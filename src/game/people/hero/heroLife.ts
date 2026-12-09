// What makes the hero look alive when nothing is happening: breath, blinks, eye movement, speech shapes.
import type { HeroPerson } from './heroPerson';

export class HeroLife {
  enabled = true;
  constructor(readonly hero: HeroPerson) {}
  update(_dt: number) {
    // filled in by the motion stage
  }
}
