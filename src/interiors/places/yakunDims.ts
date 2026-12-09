// Sizes of the Ya Kuan room shared by its builders (room-local metres: x across the South Bridge Rd front,
// z inward along Erskine Rd, y up from the room floor).
import { YK_PORCH, YK_SIDE_DOOR } from './yakunShell';

export const MAROON = '#7a1f2b';
export const W = 4.81; // C-D frontage (OSM outline)
export const PORCH = YK_PORCH; // five-foot way
export const FT = 0.2; // front wall
export const IN0 = PORCH + FT; // inner face of the front wall
export const DEPTH = 21;
export const H = 4.0;
export const WT = 0.12;
export const SIDE_DOOR = YK_SIDE_DOOR; // Erskine Rd door (game unit -44.9, 37.2)
export const FRONT_DOOR: [number, number] = [0.62, 1.62];
export const WELL: [number, number] = [12, 16]; // skylight bay
export const WELL_H = 7.0;

export const TABLE_T = [12.7, 14.5, 16.3, 18.1, 19.9];
export const LEFT_TABLE_X = 0.45, LEFT_STOOL_X = 1.06;
export const RIGHT_TABLE_X = W - 0.44, RIGHT_STOOL_X = W - 1.05;

