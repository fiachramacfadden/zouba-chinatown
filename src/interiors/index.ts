// Walk-in interiors: real shops you can enter through their real doors. See system.ts for how they are
// built and lit, registry.ts for collision, menus.ts for the ordering data and missions.ts for the
// teach-first ordering scenes.
import { interiors } from './system';
import { YAKUN } from './places/yakun';
import { LIMCHEEGUAN, MEDHALL, SEVEN, SOUVENIR, TONGAH } from './places/shops';

export { interiors };
export { interiorBlocked, interiorCamBlocked, interiorAt, interiorFloorY } from './registry';
export { MENUS, ORDER_POINTS } from './menus';

/** Every walk-in interior. Registered before the city builds so shophouse units can be claimed. */
export const INTERIOR_DEFS = [YAKUN, TONGAH, LIMCHEEGUAN, MEDHALL, SOUVENIR, SEVEN];

interiors.define(INTERIOR_DEFS);
