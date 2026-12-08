// Shared shapes for the real shop rooms: what a room generator returns and what the engine lends the system.
import type * as THREE from 'three';
import type { RoomBuilder } from './rb';
import type { ShopOpening } from './openings';

/** Clothing hints for staff (same shape as maxwellHall Attire / interiors PersonAttire). */
export interface RoomAttire {
  headscarf?: string;
  cap?: string;
  apron?: string;
  /** uniform tee / polo colour */
  shirt?: string;
}

/**
 * Room-local metres: x runs along the shopfront from the room's left wall (as seen from the street),
 * z runs inward from the shopfront line, y is up from the room floor.
 */
export interface RoomDims {
  width: number;
  depth: number;
  /** ceiling height above the room floor */
  height: number;
  /** the clear opening in the front wall: x span and height */
  openX0: number;
  openX1: number;
  openH: number;
}

/** Someone in the room. `face`: 0 looks inward (+z), PI looks out at the street, PI/2 looks along +x. */
export interface PersonSlot {
  x: number;
  z: number;
  face: number;
  role: 'staff' | 'diner' | 'stand';
  female: boolean;
  /** which body and look (any positive integer; the crowd picker spreads them) */
  variant: number;
  attire?: RoomAttire;
  talk?: boolean;
  /** seated: height of the seat top above the room floor */
  seat?: number;
  /** always present while the room has people (the one you order from); the rest fill up to the tier's cap */
  must?: boolean;
  name?: string;
  /** who they are: an older Chinese auntie / uncle (kopitiam staff and regulars); default: anyone from the crowd */
  elder?: boolean;
  /** what they are doing (room-local coordinates): see roomPose.ts */
  act?: SlotAct;
}

/** A person's activity, in room-local metres. */
export type SlotAct =
  /** seated at a table: forearms on its top. style 0 both arms, 1 right arm (left on the lap), 2 left arm, 3 hands together */
  | { kind: 'table'; x: number; z: number; top: number; r: number; style: number }
  /** pulling kopi between a pot and a mug */
  | { kind: 'pull' }
  /** wiping the table at (x, z) */
  | { kind: 'wipe'; x: number; z: number; top: number; r: number }
  /** carrying cups along a path and back, pausing at each end */
  | { kind: 'carry'; path: [number, number][] }
  /** behind the counter: turns to face a customer who walks up */
  | { kind: 'serve' }
  /** working at a bench (the stirring clip) */
  | { kind: 'work' };

export interface RoomContent {
  people: PersonSlot[];
  /** ceiling fans: hub positions (room-local); the system hangs the spinning blades there */
  fans: { x: number; y: number; z: number }[];
  /** colour and strength (0..1) of the room's lighting in the room light field */
  light: { color: string; power: number };
  /** colours of the far card (the room seen from beyond the real range): walls above and below the dado, floor */
  far: { wall: string; dado: string; floor: string; dadoH: number; /** stocked shelving on the side walls: mean colour and height */ side?: string; sideH?: number };
}

/** Builds one kind of room into the builder and says who is in it. `rnd` is seeded per opening. */
export type RoomGenerator = (b: RoomBuilder, o: ShopOpening, d: RoomDims, rnd: () => number) => RoomContent;

/** Desired depth of a room for an opening whose plot runs `plotDepth` behind the shopfront. */
export interface RoomKind {
  /** SHOPS front kinds this generator serves */
  fronts: string[];
  maxDepth: number;
  build: RoomGenerator;
  /** the far card's colours without building the room (same seeded `rnd` as build gets) */
  far(o: ShopOpening, rnd: () => number): RoomContent['far'];
}

export interface RoomPersonSpawn {
  x: number;
  y: number;
  z: number;
  heading: number;
  female: boolean;
  variant: number;
  role: 'staff' | 'diner' | 'stand';
  attire?: RoomAttire;
  talk?: boolean;
  /** seat top above y, for diners */
  seat?: number;
  name?: string;
  elder?: boolean;
  /** base clip: default idle (or talk); 'cook' = working at a bench; 'walk' = idle now, the walk clip handed back for the room to drive */
  clip?: 'idle' | 'cook' | 'walk';
  /** seated with the arms posed by the room: the crowd's own eating layer is left off */
  tablePose?: boolean;
}

export interface RoomPersonHandle {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  clips?: { idle: THREE.AnimationClip; walk: THREE.AnimationClip; walkSpeed: number };
  /** the engine's own record of the person */
  person: unknown;
}

/** Lent by the engine once the avatars have loaded. */
export interface RoomPeopleApi {
  spawn(s: RoomPersonSpawn): RoomPersonHandle;
  despawn(h: RoomPersonHandle): void;
}
