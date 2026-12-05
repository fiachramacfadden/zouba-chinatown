// Parked vehicles for the street dressing (kerbside bays, loading bays, motorcycle lots), and the
// Singapore traffic mix they share. Street View survey (121 frames, 209 vehicles; see the vehicle
// notes): private cars are white 31%, black 25%, grey 15%, silver 12%, red 10%, blue 4%; vans are
// mostly Hiaces; small lorries are Dyna / Canter / Cabstar drop-sides (aluminium or painted
// sides, sometimes a pipe rack, a cage over crates or a canvas cover) or white box bodies;
// working scooters carry top boxes.
//
// createParkedVehicle() returns a group with its own LOD: the detailed model within ~14 m of the
// camera, the coarse body further out. For long rows, parkedFarParts() gives the far geometry
// and material so callers can draw them instanced instead.
import * as THREE from 'three';
import { getBodyMaterial, getStyle, paletteMaterial } from './carModels';
import { buildLorry, lorryFarGeometry, LORRY_HALF_LEN, type LorryBody, type LorryCargo } from './lorry';
import { buildMotorcycle, motorcycleGeometry, MOTORCYCLE_HALF_LEN, MOTORCYCLE_HALF_WID } from './motorcycle';
import { buildSedan, sgPlate, type CarStyle } from './sedan';

export type ParkedKind = CarStyle | 'lorry' | 'motorcycle';

/** Surveyed private-car colours (paint hex, weight). */
export const SG_CAR_COLOURS: [string, number][] = [
  ['#f2f3f4', 0.31], // white
  ['#17181b', 0.25], // black
  ['#5b6066', 0.15], // grey
  ['#b9bdc2', 0.12], // silver
  ['#8e1b1b', 0.1], // red
  ['#1f2f4f', 0.04], // dark blue
  ['#6b5a45', 0.03], // bronze / other
];
export const SG_SCOOTER_COLOURS: [string, number][] = [
  ['#17181b', 0.35],
  ['#f2f3f4', 0.25],
  ['#9aa0a6', 0.15],
  ['#a3121c', 0.13],
  ['#1f4f9e', 0.12],
];

export function pickWeighted<T>(list: [T, number][], h: number): T {
  const total = list.reduce((s, [, w]) => s + w, 0);
  let acc = 0;
  for (const [v, w] of list) {
    acc += w / total;
    if (h < acc) return v;
  }
  return list[list.length - 1][0];
}

export interface ParkedVehicleOptions {
  /** Registration; a plausible one is made from `seed` if omitted. */
  plate?: string;
  seed?: number;
  /** Lorries: tray colour or closed box, and cargo. */
  lorryBody?: LorryBody;
  cargo?: LorryCargo;
  /** Motorcycles: top box (default true). */
  topBox?: boolean;
  /** Detailed-model distance (m). */
  nearDist?: number;
}

export interface ParkedVehicle {
  group: THREE.Group;
  kind: ParkedKind;
  /** Footprint half-extents (m) along the vehicle (z) and across it (x), for colliders. */
  halfLen: number;
  halfWid: number;
}

const HALF: Record<CarStyle, [number, number]> = {
  sedan: [2.35, 0.92],
  premium: [2.35, 0.94],
  prius: [2.27, 0.9],
  suv: [2.25, 0.93],
  hatch: [2.15, 0.9],
  mpv: [2.47, 0.94],
  van: [2.35, 0.86],
};

/**
 * A parked vehicle, nose along local +z, standing on y = 0: `kind` is any car body ('sedan',
 * 'premium', 'prius', 'suv', 'hatch', 'mpv', 'van'), 'lorry' or 'motorcycle' (leaning on its
 * stand). `colour` is the paint (cab colour for lorries).
 */
export function createParkedVehicle(kind: ParkedKind, colour: string, o: ParkedVehicleOptions = {}): ParkedVehicle {
  const seed = o.seed ?? Math.floor(Math.random() * 1e6);
  if (kind === 'motorcycle') {
    const m = buildMotorcycle(colour, { topBox: o.topBox ?? true, parked: true });
    m.group.name = 'parkedMotorcycle';
    return { group: m.group, kind, halfLen: MOTORCYCLE_HALF_LEN, halfWid: MOTORCYCLE_HALF_WID };
  }
  const plate = o.plate ?? sgPlate(seed, kind === 'lorry' ? (['GBA', 'GBB', 'XD', 'YN'] as const)[seed % 4] : undefined);
  const parts = buildSedan({ style: kind, livery: 'private', color: colour, plate, plateStyle: 'black', lorryBody: o.lorryBody, cargo: o.cargo });
  const near2 = (o.nearDist ?? 14) ** 2;
  // Self-managed LOD, checked from the far body's render callback (it is drawn every frame,
  // either as the body or as the shadow caster). Only the view camera counts.
  let level = -1;
  const far0 = parts.far[0];
  const wp = new THREE.Vector3();
  far0.onBeforeRender = (_r, _s, camera) => {
    if (!(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
    parts.group.getWorldPosition(wp);
    const d2 = wp.distanceToSquared(camera.position);
    const l = d2 < near2 ? 0 : 1;
    if (l === level) return;
    level = l;
    for (const m of parts.near) m.visible = l === 0;
    for (const m of parts.far) m.visible = l === 1;
  };
  for (const m of parts.near) m.visible = false;
  for (const m of parts.far) m.visible = true;
  parts.group.name = kind === 'lorry' ? 'parkedLorry' : 'parkedCar';
  const [hl, hw] = kind === 'lorry' ? [LORRY_HALF_LEN, 1.0] : HALF[kind];
  return { group: parts.group, kind, halfLen: hl, halfWid: hw };
}

/**
 * Far-LOD pieces of a parked vehicle (geometry in vehicle space + material), for drawing long
 * rows as InstancedMeshes. Same kinds and colours as createParkedVehicle.
 */
export function parkedFarParts(kind: ParkedKind, colour: string, o: { lorryBody?: LorryBody; cargo?: LorryCargo; topBox?: boolean } = {}): { geometry: THREE.BufferGeometry; material: THREE.Material; matrix?: THREE.Matrix4 }[] {
  if (kind === 'motorcycle') {
    const m = new THREE.Matrix4().makeRotationZ(-0.13);
    return [{ geometry: motorcycleGeometry(colour, o.topBox ?? true), material: paletteMaterial(), matrix: m }];
  }
  if (kind === 'lorry') return lorryFarGeometry(colour, o.lorryBody ?? 'aluminium', o.cargo ?? 'none');
  return [{ geometry: getStyle(kind).far, material: getBodyMaterial(kind, 'private', colour) }];
}
