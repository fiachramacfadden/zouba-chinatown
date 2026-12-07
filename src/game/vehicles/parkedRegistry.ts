// Every vehicle parked along the kerbs is drawn instanced (vehicles.ts buildParkedFleet), so on its own
// the engine cannot see it. The fleet builder registers each parked spot here with a way to take it out
// of the instanced draw and the colliders it stands on; the engine swaps in a real, drivable vehicle
// when the player takes one (GameEngine.claimParked).
import type { ParkedSpot } from '../vehicles';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface ParkedEntry {
  spot: ParkedSpot;
  /** Footprint half-extents (m) along / across the vehicle. */
  halfLen: number;
  halfWid: number;
  colliders: ColliderBox[];
  /** Remove it from the instanced draw (set by the fleet builder). */
  hide?: () => void;
  taken: boolean;
}

const CELL = 24;
const entries: ParkedEntry[] = [];
const grid = new Map<string, ParkedEntry[]>();
const key = (cx: number, cz: number) => `${cx},${cz}`;

export const parkedRegistry = {
  add(e: Omit<ParkedEntry, 'taken'>) {
    const entry: ParkedEntry = { ...e, taken: false };
    entries.push(entry);
    const k = key(Math.floor(e.spot.x / CELL), Math.floor(e.spot.z / CELL));
    let list = grid.get(k);
    if (!list) grid.set(k, (list = []));
    list.push(entry);
    return entry;
  },
  /** Untaken parked vehicles whose centre is within r m of (x, z). */
  near(x: number, z: number, r: number, out: ParkedEntry[] = []) {
    out.length = 0;
    const c0 = Math.floor((x - r) / CELL), c1 = Math.floor((x + r) / CELL);
    const d0 = Math.floor((z - r) / CELL), d1 = Math.floor((z + r) / CELL);
    for (let cx = c0; cx <= c1; cx++) {
      for (let cz = d0; cz <= d1; cz++) {
        const list = grid.get(key(cx, cz));
        if (!list) continue;
        for (const e of list) {
          if (e.taken) continue;
          const dx = e.spot.x - x, dz = e.spot.z - z;
          if (dx * dx + dz * dz <= r * r) out.push(e);
        }
      }
    }
    return out;
  },
  /** Take a parked vehicle out of the street dressing: no longer drawn, no longer solid. */
  take(e: ParkedEntry) {
    if (e.taken) return;
    e.taken = true;
    e.hide?.();
    for (const b of e.colliders) {
      b.minX = b.minZ = 1e9;
      b.maxX = b.maxZ = -1e9;
    }
  },
  all() {
    return entries;
  },
};
