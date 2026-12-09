import type * as THREE from 'three';
import type { Bufs, HeroLight } from './build';
import { buildGround, buildRooms } from './ground';
import { buildJoinery } from './joinery';
import { buildRoof } from './roof';
import { buildServices } from './services';
import type { HeroLod, HeroUnit } from './types';
import type { UpperOut } from './upper';

// Everything that is not the plaster of the upper wall: joinery, roof, ground storey, services.
export function buildAll(B: Bufs, u: HeroUnit, lod: HeroLod, up: UpperOut, lights: HeroLight[], extra: THREE.Object3D[], _opts: { signs?: boolean }) {
  const jo = buildJoinery(B, u, lod, up);
  buildRoof(B, u, lod, extra);
  buildGround(B, u, lod, lights);
  buildRooms(B, u, lod, jo, lights);
  buildServices(B, u, lod, lights, extra);
}
