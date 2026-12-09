// Where the 红乐 storyline happens, in the game's local frame (x metres WEST of the origin, z metres
// NORTH; see src/game/chinatownGps.ts). Every point was picked from the OSM footprints and roads in
// public/data/chinatown_real.json: on a footpath or kerb, never inside a building.
//
// Moved beats (the world stops just short of Lau Pa Sat and Robinson Road; see docs/story/HONGLE.md §6):
//  - the satay street is Boon Tat St between Telok Ayer St and Cecil St, one block west of Lau Pa Sat;
//  - the M5 chase runs Cecil St → McCallum St (for Robinson Rd) → Telok Ayer St → Cross St;
//  - the finale is at Maxwell Food Centre (the chicken-rice auntie's own hawker centre), not the Lau Pa Sat
//    clock tower.
// Swee Tower and Swee DC1 are fictional: a generic sign on a Cecil St tower and an unmarked loading bay.
import { frameFromFront, toWorld, type InteriorFrame } from '../interiors/registry';

export interface P {
  x: number;
  z: number;
}

/** Amoy Street Food Centre, the north entrance by Amoy St: 红乐's table (M1, M4). */
export const AMOY_FC: P = { x: -242.5, z: -131.0 };

/** The three satay stalls on Boon Tat St (south footpath), west to east. Uncles stand at these spots. */
export const SATAY: P[] = [
  { x: -402.4, z: 39.5 },
  { x: -412.4, z: 34.0 },
  { x: -423.4, z: 27.5 },
];
/** Unit vector from the stalls out to the carriageway (the grills sit between the uncle and the road). */
export const SATAY_OUT: P = { x: -0.5, z: 0.866 };

/** M2: "老地方" is Amoy St. You come down it from Boon Tat St, so left and right are as you walk south. */
export const AMOY_ENTRY: P = { x: -312, z: 37 };
const LANTERN_C: P = { x: -299, z: 16 };
const fwd = (() => {
  const dx = LANTERN_C.x - AMOY_ENTRY.x, dz = LANTERN_C.z - AMOY_ENTRY.z;
  const d = Math.hypot(dx, dz);
  return { x: dx / d, z: dz / d };
})();
/** left as you walk along fwd: (fz, -fx) in this frame (x is west) */
const left = { x: fwd.z, z: -fwd.x };
export type LanternId = 'L1' | 'L2' | 'R1' | 'R2';
/** Four red lanterns on posts at the kerbs of Amoy St; the key is under 左边第二个 (L2). */
export const LANTERNS: Record<LanternId, P> = {
  L1: { x: LANTERN_C.x + left.x * 3.8 - fwd.x * 3, z: LANTERN_C.z + left.z * 3.8 - fwd.z * 3 },
  L2: { x: LANTERN_C.x + left.x * 3.8 + fwd.x * 3, z: LANTERN_C.z + left.z * 3.8 + fwd.z * 3 },
  R1: { x: LANTERN_C.x - left.x * 3.8 - fwd.x * 3, z: LANTERN_C.z - left.z * 3.8 - fwd.z * 3 },
  R2: { x: LANTERN_C.x - left.x * 3.8 + fwd.x * 3, z: LANTERN_C.z - left.z * 3.8 + fwd.z * 3 },
};
export const LANTERN_RIGHT: LanternId = 'L2';

/** M2 ends at the foot of Ann Siang Hill, where 红乐 waits. */
export const ANN_SIANG_HILL: P = { x: -88, z: 58 };

// ---------------------------------------------------------------- Swee Tower (fictional), Cecil St
// The Cecil St face of a tower footprint (the narrow east end). The lobby door is on the street; the
// Megaswee office (Unit 08-08) is a room inside the footprint on the 8th floor, reached by the "lift".
const SWEE_EDGE: [P, P] = [{ x: -415.0, z: -135.2 }, { x: -408.3, z: -146.4 }];
const SWEE_N = (() => {
  const dx = SWEE_EDGE[1].x - SWEE_EDGE[0].x, dz = SWEE_EDGE[1].z - SWEE_EDGE[0].z;
  const d = Math.hypot(dx, dz);
  return { x: dz / d, z: -dx / d }; // outward, towards Cecil St
})();
const SWEE_MID: P = { x: (SWEE_EDGE[0].x + SWEE_EDGE[1].x) / 2, z: (SWEE_EDGE[0].z + SWEE_EDGE[1].z) / 2 };
// The lobby door sits in a bay of the tower's colonnade, not behind the pillar at the middle of the face.
const SWEE_BAY = 1.65;
const SWEE_LOBBY: P = { x: SWEE_MID.x - SWEE_N.z * SWEE_BAY, z: SWEE_MID.z + SWEE_N.x * SWEE_BAY };
/** where you stand at the lobby door, outside (and the facing into the building) */
export const SWEE_DOOR: P & { yaw: number } = { x: SWEE_LOBBY.x + SWEE_N.x * 1.6, z: SWEE_LOBBY.z + SWEE_N.z * 1.6, yaw: Math.atan2(-SWEE_N.x, -SWEE_N.z) };
export const SWEE_FACADE = { mid: SWEE_LOBBY, n: SWEE_N };
export const OFFICE_W = 11;
export const OFFICE_D = 14;
/** Unit 08-08 is on the 8th floor: the room floor sits 30 m up inside the tower. */
export const OFFICE_FLOOR = 30;
export const OFFICE_FRAME: InteriorFrame = frameFromFront(SWEE_MID.x - SWEE_N.x * 1.2, SWEE_MID.z - SWEE_N.z * 1.2, SWEE_N.x, SWEE_N.z, OFFICE_W, OFFICE_FLOOR);

// ---------------------------------------------------------------- Swee DC1 (fictional), Stanley St
const DC1_EDGE: [P, P] = [{ x: -401.9, z: -51.0 }, { x: -413.2, z: -32.8 }];
const DC1_N = (() => {
  const dx = DC1_EDGE[1].x - DC1_EDGE[0].x, dz = DC1_EDGE[1].z - DC1_EDGE[0].z;
  const d = Math.hypot(dx, dz);
  return { x: -dz / d, z: dx / d }; // outward, towards Stanley St
})();
const DC1_MID: P = { x: (DC1_EDGE[0].x + DC1_EDGE[1].x) / 2, z: (DC1_EDGE[0].z + DC1_EDGE[1].z) / 2 };
export const DC1_DOOR: P & { yaw: number } = { x: DC1_MID.x + DC1_N.x * 1.6, z: DC1_MID.z + DC1_N.z * 1.6, yaw: Math.atan2(-DC1_N.x, -DC1_N.z) };
export const DC1_FACADE = { mid: DC1_MID, n: DC1_N };
export const DC1_W = 16;
export const DC1_D = 18;
export const DC1_FRAME: InteriorFrame = frameFromFront(DC1_MID.x - DC1_N.x * 1.0, DC1_MID.z - DC1_N.z * 1.0, DC1_N.x, DC1_N.z, DC1_W, 0.14);

/** A point in a story room (local s along the front, t inward) in world XZ. */
export const officeAt = (s: number, t: number) => toWorld(OFFICE_FRAME, s, t);
export const dc1At = (s: number, t: number) => toWorld(DC1_FRAME, s, t);
/** facing yaw (rotation.y) for a person in a room looking along local +t (inward) or -t */
export const roomYaw = (f: InteriorFrame, inward: boolean) => Math.atan2(inward ? -f.nx : f.nx, inward ? -f.nz : f.nz);

// In-room points (local metres) the missions use.
export const OFFICE_LIFT = { s: OFFICE_W - 1.6, t: OFFICE_D - 1.0 };
export const OFFICE_HONGLE = { s: 3.0, t: 5.0 };
export const OFFICE_ARRIVE = { s: OFFICE_W - 1.6, t: OFFICE_D - 2.2 };
export const DC1_ARRIVE = { s: DC1_W / 2, t: 2.2 };
/** the partition with four doors, and the hall behind it */
export const DC1_PARTITION_T = 6.5;
export const DC1_DOORS_S = [2.5, 6.2, 9.8, 13.5];
export const DC1_HALL = { s: DC1_W / 2, t: 9.5 };
export const DC1_SCREEN = { s: DC1_W / 2, t: DC1_D - 1.2 };

// ---------------------------------------------------------------- M5: the van route
export interface Checkpoint extends P {
  cn: string;
  en: string;
}
/** Cecil St (Swee Tower) → McCallum St → Telok Ayer St → past the satay on Boon Tat St → Cross St. */
export const ROUTE: Checkpoint[] = [
  { x: -398, z: -188, cn: '丝丝街', en: 'Cecil St' },
  { x: -297, z: -136, cn: '直落亚逸街', en: 'Telok Ayer St' },
  { x: -392, z: 50, cn: '文达街', en: 'Boon Tat St' },
  { x: -440, z: 128, cn: '克罗士街', en: 'Cross St' },
  { x: -300, z: 222, cn: '克罗士街', en: 'Cross St' },
];
/** the crates fly out on the hard turn by the satay grills (route index) */
export const CRATE_CP = 2;

// ---------------------------------------------------------------- the finale
/** Maxwell Food Centre, by the chicken-rice stall (the spot id the existing auntie stands at). */
export const FINALE_SPOT = 'stall-tiantian';

/** Story spots that are not engine spots: doors to the fictional buildings (mission start points). */
export function storySpotXZ(id: string): P | null {
  if (id === 'story-swee-door') return { x: SWEE_DOOR.x, z: SWEE_DOOR.z };
  if (id === 'story-dc1-door') return { x: DC1_DOOR.x, z: DC1_DOOR.z };
  return null;
}
