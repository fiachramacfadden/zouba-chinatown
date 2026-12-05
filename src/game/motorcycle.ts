// 125-150 cc scooter as ridden all over Singapore (Honda / Yamaha / Suzuki step-throughs): front
// apron with the headlamp, flat floorboard, body under the seat, a top box on the rear rack, black
// plate, and the side stand. Parked bikes lean onto the stand. One vertex-coloured mesh per colour
// (a single draw call); the far LOD is the same mesh (about 3k triangles).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAL, paletteMaterial, part } from './carModels';

export const MOTORCYCLE_HALF_LEN = 0.95;
export const MOTORCYCLE_HALF_WID = 0.36;
/** Lean onto the side stand when parked (radians, top towards +x). */
export const PARKED_LEAN = -0.13;

const geos = new Map<string, THREE.BufferGeometry>();

const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  if (rz) g.rotateZ(rz);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  return g.translate(x, y, z);
};

export function motorcycleGeometry(color: string, topBox = true) {
  const key = `${color}-${topBox}`;
  let g = geos.get(key);
  if (g) return g;
  const parts: THREE.BufferGeometry[] = [];
  const R = 0.25;
  const fz = 0.66, rz = -0.62;
  // wheels: tyre, rim, hub, disc brake at the front
  for (const z of [fz, rz]) {
    parts.push(part(at(new THREE.TorusGeometry(R - 0.055, 0.055, 8, 24), 0, R, z, 0, Math.PI / 2), '#151515', PAL.rubber));
    parts.push(part(at(new THREE.CylinderGeometry(R - 0.1, R - 0.1, 0.07, 18), 0, R, z, 0, 0, Math.PI / 2), '#2a2d31', PAL.alloy));
    parts.push(part(at(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 10), 0, R, z, 0, 0, Math.PI / 2), '#9aa1a8', PAL.alloy));
  }
  parts.push(part(at(new THREE.CylinderGeometry(0.1, 0.1, 0.01, 18), 0.05, R, fz, 0, 0, Math.PI / 2), '#b9bfc5', PAL.disc));
  // front fork, steering head and handlebar with grips, levers and mirrors
  for (const sx of [-1, 1]) parts.push(part(at(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6), sx * 0.06, R + 0.3, fz - 0.08, -0.33), '#3a3e42', PAL.chrome));
  parts.push(part(at(new THREE.CylinderGeometry(0.015, 0.015, 0.66, 6), 0, 1.0, 0.46, 0, 0, Math.PI / 2), '#2a2d30', PAL.satin));
  for (const sx of [-1, 1]) {
    parts.push(part(at(new THREE.CylinderGeometry(0.02, 0.02, 0.11, 8), sx * 0.3, 1.0, 0.46, 0, 0, Math.PI / 2), '#111', PAL.rubber));
    parts.push(part(at(new THREE.CylinderGeometry(0.006, 0.006, 0.26, 4), sx * 0.2, 1.12, 0.46, 0, 0, sx * 0.35), '#222', PAL.chrome));
    parts.push(part(at(new THREE.SphereGeometry(0.045, 8, 6).scale(1.3, 0.8, 0.3), sx * 0.25, 1.24, 0.46), '#111', PAL.gloss));
  }
  // handlebar cover / headlamp nacelle
  parts.push(part(new RoundedBoxGeometry(0.38, 0.14, 0.24, 2, 0.05).translate(0, 1.02, 0.5), color, PAL.gloss));
  parts.push(part(at(new THREE.BoxGeometry(0.16, 0.04, 0.02), 0, 1.0, 0.625), '#f2f6fa', PAL.lens));
  // front apron (leg shield): tapered panel from the floor up to the bars, headlamp/indicators on it
  const apron = new THREE.Shape();
  apron.moveTo(-0.2, 0);
  apron.lineTo(0.2, 0);
  apron.lineTo(0.15, 0.58);
  apron.lineTo(-0.15, 0.58);
  apron.closePath();
  const ap = new THREE.ExtrudeGeometry(apron, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 });
  parts.push(part(at(ap, 0, 0.36, 0.44, -0.3), color, PAL.gloss));
  parts.push(part(at(new THREE.BoxGeometry(0.12, 0.05, 0.02), 0, 0.82, 0.69, -0.3), '#f2f6fa', PAL.lens));
  for (const sx of [-1, 1]) parts.push(part(at(new THREE.BoxGeometry(0.06, 0.03, 0.02), sx * 0.13, 0.86, 0.67, -0.3), '#e39a2e', PAL.lens));
  // front mudguard
  const mg = new THREE.CylinderGeometry(R + 0.03, R + 0.03, 0.14, 14, 1, true, -0.4, 1.9);
  parts.push(part(at(mg, 0, R, fz, 0, 0, Math.PI / 2), color, PAL.gloss));
  // floorboard and the body under the seat, seat, grab rail, rear light, plate
  parts.push(part(new RoundedBoxGeometry(0.32, 0.08, 0.55, 2, 0.03).translate(0, 0.36, 0.12), '#1c1e20', PAL.satin));
  parts.push(part(new RoundedBoxGeometry(0.34, 0.36, 0.78, 3, 0.12).translate(0, 0.56, -0.38), color, PAL.gloss));
  parts.push(part(new RoundedBoxGeometry(0.3, 0.1, 0.72, 2, 0.045).translate(0, 0.78, -0.3), '#121314', PAL.fabric));
  parts.push(part(at(new THREE.BoxGeometry(0.2, 0.06, 0.03), 0, 0.62, -0.78, -0.4), '#b3121c', PAL.lens));
  parts.push(part(at(new THREE.BoxGeometry(0.2, 0.11, 0.01), 0, 0.44, -0.82, -0.25), '#0b0b0c', PAL.gloss));
  parts.push(part(at(new THREE.BoxGeometry(0.17, 0.006, 0.006), 0, 0.46, -0.826, -0.25), '#dcdcdc', PAL.gloss));
  // engine / swingarm, exhaust (right side, -x), rear mudguard
  parts.push(part(new RoundedBoxGeometry(0.16, 0.2, 0.5, 2, 0.05).translate(0.06, 0.3, -0.45), '#2d3034', PAL.satin));
  parts.push(part(at(new THREE.CylinderGeometry(0.045, 0.04, 0.5, 10), -0.14, 0.32, -0.5, Math.PI / 2 - 0.15), '#9aa1a8', PAL.chrome));
  // side stand (left, +x) to the ground
  parts.push(part(at(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 5), 0.16, 0.16, 0.02, 0, 0, 0.5), '#222', PAL.satin));
  if (topBox) {
    parts.push(part(new RoundedBoxGeometry(0.28, 0.035, 0.3, 1, 0.01).translate(0, 0.84, -0.68), '#2a2d30', PAL.satin));
    parts.push(part(new RoundedBoxGeometry(0.4, 0.3, 0.38, 3, 0.07).translate(0, 1.0, -0.72), '#1b1d20', PAL.gloss));
    parts.push(part(at(new THREE.BoxGeometry(0.22, 0.05, 0.01), 0, 0.98, -0.912), '#a3121c', PAL.lens));
  }
  g = mergeGeometries(parts)!;
  geos.set(key, g);
  return g;
}

export interface MotorcycleParts {
  group: THREE.Group;
  mesh: THREE.Mesh;
}

/** A scooter; `parked` leans it onto its side stand. */
export function buildMotorcycle(color: string, opts: { topBox?: boolean; parked?: boolean } = {}): MotorcycleParts {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(motorcycleGeometry(color, opts.topBox ?? true), paletteMaterial());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (opts.parked ?? true) {
    mesh.rotation.z = PARKED_LEAN;
    mesh.rotation.y = 0.05; // bars turned slightly onto the stand side
  }
  group.add(mesh);
  return { group, mesh };
}
