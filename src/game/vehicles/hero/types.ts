// Shared types of the hero vehicle builders.
import type * as THREE from 'three';

/** Materials by name (materials.ts makes them; one instance of each is shared by the whole car). */
export type MatKey =
  | 'paint' | 'paintJamb' | 'primerBlack' | 'shadowOnly'
  | 'glass' | 'glassTint' | 'glassScreen' | 'frit'
  | 'blackGloss' | 'blackSatin' | 'blackGrain' | 'greyGrain' | 'rubber' | 'tyre'
  | 'chrome' | 'satinMetal' | 'alloy' | 'steelDark' | 'castIron' | 'brakeDisc' | 'caliper' | 'zinc' | 'exhaust' | 'heatShield' | 'underbody'
  | 'lensClear' | 'lensRed' | 'lensAmber' | 'lensSmoke' | 'reflector' | 'emitWhite' | 'emitWarm' | 'emitRed' | 'emitAmber' | 'emitGreen' | 'emitBlue'
  | 'fabricSeat' | 'fabricDark' | 'headliner' | 'carpet' | 'plasticDash' | 'plasticLight' | 'softTouch' | 'leather' | 'seatbelt' | 'rubberMat' | 'screenOff' | 'paper' | 'whitePlastic';

/** Movable groups: the engine or the workshop turns these nodes. */
export type NodeKey =
  | 'body'
  | 'doorFL' | 'doorFR' | 'doorRL' | 'doorRR' | 'bonnet' | 'tailgate' | 'fuelFlap'
  | 'steeringWheel' | 'wiperL' | 'wiperR'
  | 'wheelFL' | 'wheelFR' | 'wheelRL' | 'wheelRR'
  /** Fixed to the hub: steers with a front wheel but does not spin. */
  | 'hubFL' | 'hubFR' | 'hubRL' | 'hubRR';

export interface HeroPart {
  name: string;
  geometry: THREE.BufferGeometry;
  /** A shared material by key, or the part's own material (textures made in code, special shaders). */
  mat: MatKey | THREE.Material;
  /** Which node the part belongs to (default 'body'). Geometry is in vehicle space unless `local` is set. */
  node?: NodeKey;
  /** Geometry is in the node's own frame (wheels: origin at the wheel centre, axle along x; steering wheel: rim in xy, +z to the driver). */
  local?: boolean;
  /** Smallest level of detail that still shows the part: 0 hero only, 1 near, 2 mid, 3 far. Default 0. */
  maxLod?: 0 | 1 | 2 | 3;
  castShadow?: boolean;
  /** Draw after opaque parts (glass, lenses). */
  transparent?: boolean;
  /** A part merged from several (lod.ts): the names of the parts it was made of. */
  sources?: string[];
}

/** The shared driving position (the game's cockpit for the taxi; do not move). */
export const DRIVE = {
  hip: [-0.38, 0.515, -0.15] as [number, number, number],
  floorY: 0.245,
  /** Steering wheel hub, rake of the wheel plane from upright (rad), rim centre-line radius and rim tube radius. */
  hub: [-0.38, 0.785, 0.25] as [number, number, number],
  rake: 0.42,
  rimR: 0.182,
  tubeR: 0.0155,
  /** Ankles: right foot over the accelerator, left foot on the rest. */
  footR: [-0.51, 0.365, 0.59] as [number, number, number],
  footL: [-0.21, 0.345, 0.63] as [number, number, number],
};
