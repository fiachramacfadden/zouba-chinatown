// Walk-in interiors: real shops you can enter through their real doors. See system.ts for how they are
// built and lit, registry.ts for collision, menus.ts for the ordering data and missions.ts for the
// teach-first ordering scenes.
import { interiors } from './system';
import { YAKUN } from './places/yakun';
import { LIMCHEEGUAN, MEDHALL, SEVEN, SOUVENIR, TONGAH } from './places/shops';
import { MEGASWEE, SWEE_DC1 } from '../story/rooms';

export { interiors };
export { interiorBlocked, interiorCamBlocked, interiorAt, interiorFloorY } from './registry';
export { MENUS, ORDER_POINTS } from './menus';

/** Every walk-in interior. Registered before the city builds so shophouse units can be claimed. */
// + the two fictional rooms of the 红乐 storyline (src/story/rooms.ts), entered only during its missions
export const INTERIOR_DEFS = [YAKUN, TONGAH, LIMCHEEGUAN, MEDHALL, SOUVENIR, SEVEN, MEGASWEE, SWEE_DC1];

interiors.define(INTERIOR_DEFS);
