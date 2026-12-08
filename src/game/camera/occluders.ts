// What the camera must not sit behind or inside: building footprints, street colliders, and inside
// Maxwell Food Centre the stall rows (the hall's tables are low, so they do not count).
import { worldToMaxwellLocalXZ } from '../chinatownGps';
import { isBlockedInMaxwellHall } from '../maxwellHall';
import { interiorCamBlocked } from '../../interiors/registry';

export function makeCameraOccluder(isPointBlocked: (x: number, z: number, pad: number) => boolean) {
  return (x: number, z: number): boolean => {
    const room = interiorCamBlocked(x, z);
    if (room !== undefined) return room;
    const { lx, lz } = worldToMaxwellLocalXZ(x, z);
    if (Math.abs(lx) < 22.5 && Math.abs(lz) < 44.5) return isBlockedInMaxwellHall(lx, lz, 0.08, []);
    return isPointBlocked(x, z, 0);
  };
}
