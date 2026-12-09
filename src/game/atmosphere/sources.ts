// Where the atmosphere's sources are, read from what the city builders already recorded (no new data):
// Pagoda St stalls (greenery.ts buildPagodaStalls -> window.__pagodaStalls), shopfront openings with their
// signboards (shopRooms/openings.ts), street lamps (ltaFurniture.ts lampLights), the Maxwell stall layout
// (maxwellStalls.ts) placed in the hall's frame (worldAO.ts hallFrame / hallSize, set by maxwellLight.ts).
import { lampLights } from '../ltaFurniture';
import { shopOpenings } from '../shopRooms/openings';
import { maxwellStallLayout } from '../maxwellStalls';
import { hallFrame, hallSize } from '../worldAO';
import type { LampSpot, SignFront, StallSpot } from './lights';
import type { SteamSource } from './steam';

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export function gatherLightSources(): { stalls: StallSpot[]; signs: SignFront[]; lamps: LampSpot[] } {
  const stalls = ((window as unknown as { __pagodaStalls?: StallSpot[] }).__pagodaStalls ?? []).slice();
  const signs: SignFront[] = [];
  for (const o of shopOpenings()) {
    if (o.sign < 0) continue;
    signs.push({ x: (o.p0[0] + o.p1[0]) / 2, z: (o.p0[1] + o.p1[1]) / 2, nx: o.nx, nz: o.nz, top: o.topY, bg: o.bg, seed: o.seed });
  }
  return { stalls, signs, lamps: lampLights.slice() };
}

export function gatherSteamSources(): SteamSource[] {
  const out: SteamSource[] = [];
  // Maxwell: the cooking stalls (open, not the provision shops), about two in three steaming at any time
  if (hallSize.x > 0) {
    const F = hallFrame, S = hallSize;
    const floor = S.z - 0.5 + 0.88;
    for (const u of maxwellStallLayout()) {
      if (u.closed || u.provision || hash(u.seed * 3.3 + 1) > 0.65) continue;
      const lx = u.row.frontX - u.row.facing * 1.4;
      const hx = lx + S.x / 2, hz = u.lz + S.y / 2;
      out.push({ x: F.x + F.z * hx - F.w * hz, y: floor + 1.15, z: F.y + F.w * hx + F.z * hz, rate: 0.8, kind: 0 });
    }
  }
  // kopitiam and eating-house counters at the shop front
  for (const o of shopOpenings()) {
    if (o.front !== 'kopitiam' && o.trade !== 'kopitiam') continue;
    const x = (o.p0[0] + o.p1[0]) / 2 - o.nx * 1.0, z = (o.p0[1] + o.p1[1]) / 2 - o.nz * 1.0;
    out.push({ x, y: o.floorY + 1.2, z, rate: 0.5, kind: 0 });
  }
  // wet paving round the lamp posts (on the footway edge, both sides): road steam in the sun after rain
  for (let i = 0; i < lampLights.length; i += 2) {
    const l = lampLights[i];
    out.push({ x: l.x + 1.4, y: 0.1, z: l.z, rate: 0.4, kind: 1 });
    out.push({ x: l.x - 1.4, y: 0.1, z: l.z + 1.0, rate: 0.4, kind: 1 });
  }
  return out;
}
