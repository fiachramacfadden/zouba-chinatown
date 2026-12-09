import type * as THREE from 'three';
import type { Builder, RoomAtlas } from './kit';
import type { InteriorFrame, InteriorLayout, UnitClaim, UnitOpening } from './registry';

/** Clothing hints (same shape as maxwellHall Attire). */
export interface PersonAttire {
  headscarf?: string;
  cap?: string;
  apron?: string;
  /** uniform tee / polo colour */
  shirt?: string;
}

/** Someone in the room. Local metres; `face` is a local yaw: 0 looks inward (+z), PI looks out at the street. */
export interface InteriorPerson {
  x: number;
  z: number;
  face: number;
  role: 'staff' | 'cook' | 'diner' | 'standing';
  female: boolean;
  talk?: boolean;
  attire?: PersonAttire;
}

/** A practical light (the system lends the nearest room up to two real point lights). */
export interface InteriorLight {
  x: number;
  y: number;
  z: number;
  color: string;
  intensity: number;
  distance: number;
}

/** Where you stand to order or buy (local metres), and which menu it serves (see menus.ts). */
export interface CounterSpot {
  /** id used as a mission start spot: `interior-<room>` */
  spot: string;
  menu: string;
  x: number;
  z: number;
}

export interface BuildCtx {
  b: Builder;
  atlas: RoomAtlas;
  L: InteriorLayout;
  root: THREE.Group;
  opening?: UnitOpening;
  /** level of detail to build: 0 inside the room, 1 seen from its door, 2 from across the street (default 0) */
  lod?: number;
}

export interface InteriorDef {
  id: string;
  en: string;
  cn: string;
  /** a custom building with a known frame (Ya Kuan) ... */
  fixed?: () => { frame: InteriorFrame };
  /** ... or a shophouse unit claimed from shophouses.ts */
  unit?: UnitClaim;
  layout(o: { width: number; plotDepth: number; ceil: number }): InteriorLayout;
  /** a generator yields between sections, so the room is built over several frames */
  build(ctx: BuildCtx): void | Generator<unknown, void, void>;
  people(L: InteriorLayout): InteriorPerson[];
  lights(L: InteriorLayout): InteriorLight[];
  /** Light the built room from its own sources (walkinLight.ts); rooms with this need no pool lights. */
  lit?(root: THREE.Group, frame: InteriorFrame): void;
  counters(L: InteriorLayout): CounterSpot[];
  /**
   * Levels of detail: the room is rebuilt at level 0 within levels[0] metres of its walls, level 1 to
   * levels[1], level 2 beyond (build() reads ctx.lod). Without this the room is built once at level 0.
   */
  levels?: [number, number];
  /** size of the room's canvas atlas (kit.ts RoomAtlas), default 2048; rooms that bake their own ask for a small one */
  atlasSize?: number;
  /** ambient sound bed while inside (hook for the audio system) */
  ambience?: 'kopitiam' | 'shop' | 'cafe';
}
