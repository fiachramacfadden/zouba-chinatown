// The drop-in point for table settings. What stands on a room's tables (the kaya-toast set, eggs,
// kopi, cups) is being built on its own (the hero food work) and will replace the stand-in settings
// of tableSet.ts without touching the rooms. A room asks for each place through tableSetting(); if a
// builder has been registered and takes the place, it is built there, else the room's stand-in is.
//
//   import { setTableSettingBuilder } from '<this file>';
//   setTableSettingBuilder((kit, place) => { ...build into kit at place.m...; return true; });
//
// The builder draws into the room's own kit (RoomKit, geo.ts) with the room's materials: 'set' (the
// object atlas, kitAtlas.ts), 'food' and 'foodLit' (the larder atlas, larder.ts: toast faces, crust,
// butter, kaya, egg shell, coffee, milk), 'steel' (brushed stainless that mirrors the room), 'wet'
// (spills.ts), 'glass', 'decal'; it may register a material of its own with kit.mat() (keep to at most
// five textures of its own). Matrices are room space: origin on the table top in front of the diner,
// +z toward the diner, +x to the diner's right; the table top is level and clear for 0.36 m either side
// and 0.3 m deep. A seated diner's hands rest at about (-0.12, 0.02, 0.2) and (0.13, 0.02, 0.18).
import type * as THREE from 'three';
import type { RoomKit } from './geo';

export type PlaceKind = 'set' | 'eating' | 'done' | 'kopi' | 'iced' | 'chope' | 'empty';
export interface TablePlace {
  /** the room asking ('yakun', ...) */
  room: string;
  /** where: origin on the table top, +z toward the diner */
  m: THREE.Matrix4;
  /** what the room wants there */
  kind: PlaceKind;
  /** stable per place, for variation */
  seed: number;
  /** someone sits here (people.ts puts a diner at this place) */
  seated: boolean;
  /** level of detail being built (0 near, 1 mid, 2 far) */
  lod: number;
}
export type TableSettingBuilder = (kit: RoomKit, place: TablePlace) => boolean;

let builder: TableSettingBuilder | null = null;
/** Register the builder of table settings (null puts the stand-ins back). Rooms built after this use it. */
export function setTableSettingBuilder(f: TableSettingBuilder | null) {
  builder = f;
}
/** Build what stands at a place: the registered builder if it takes it, else `standIn()`. */
export function tableSetting(kit: RoomKit, place: TablePlace, standIn: () => void) {
  if (builder && builder(kit, place)) return;
  standIn();
}
