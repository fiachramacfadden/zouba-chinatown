// The driving position every vehicle shares: a real steering wheel on a raked column (its own node, so it
// turns with the road wheels and the driver's hands go round with it), stalks, an instrument binnacle,
// pedals and a foot rest. Vehicle builders call addCockpit() and get `group.userData.zbCockpit`
// (vehicles/seatPose.ts poseAtWheel seats a body in it).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAL, paletteMaterial, part } from '../carModels';
import type { Cockpit } from './seatPose';

export type CockpitKind = 'car' | 'van' | 'bus';

export interface CockpitSpec {
  kind: CockpitKind;
  /** Seated hip point (vehicle space). */
  hip: THREE.Vector3;
  /** Height of the floor under the pedals. */
  floorY: number;
  /** Rake of the wheel: angle of its plane from upright (rad). Cars about 0.42, a bus about 1.08. */
  rake?: number;
  /** Rim radius (centre line). */
  rimR?: number;
}

const DEF: Record<CockpitKind, { rake: number; rimR: number; tube: number; fwd: number; up: number; ratio: number; recline: number; pedalZ: number; spokes: number }> = {
  // hub ahead of / above the hip point; steering ratio (wheel angle per road-wheel angle)
  car: { rake: 0.42, rimR: 0.182, tube: 0.0155, fwd: 0.4, up: 0.27, ratio: 14, recline: 0.2, pedalZ: 0.8, spokes: 3 },
  van: { rake: 0.72, rimR: 0.2, tube: 0.0155, fwd: 0.4, up: 0.24, ratio: 17, recline: 0.1, pedalZ: 0.62, spokes: 4 },
  // a bus wheel is big, low and nearly flat, just over the driver's lap
  bus: { rake: 1.08, rimR: 0.228, tube: 0.0165, fwd: 0.37, up: 0.2, ratio: 20, recline: 0.06, pedalZ: 0.5, spokes: 4 },
};

const wheelGeos = new Map<string, THREE.BufferGeometry>();

/** Steering wheel about the origin: rim in xy, +z toward the driver. Rim with thumb rests, spokes, padded hub. */
export function steeringWheelGeometry(kind: CockpitKind, rimR: number, tube: number) {
  const key = `${kind}-${rimR}-${tube}`;
  let g = wheelGeos.get(key);
  if (g) return g;
  const parts: THREE.BufferGeometry[] = [];
  const dark = '#0e0f11', pad = '#17191c';
  // rim: a torus whose section swells a little at quarter to three (the moulded grips)
  const rim = new THREE.TorusGeometry(rimR, tube, 12, 56);
  {
    const p = rim.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(y, x), r = Math.hypot(x, y);
      const swell = 1 + 0.16 * Math.max(0, Math.cos(a * 2)) ** 6 * (Math.abs(Math.cos(a)) > 0.5 ? 1 : 0);
      const dr = (r - rimR) * swell, dz = z * swell;
      p.setXYZ(i, Math.cos(a) * (rimR + dr), Math.sin(a) * (rimR + dr), dz);
    }
    rim.computeVertexNormals();
  }
  parts.push(part(rim, dark, PAL.satin));
  // hub: dished pad set back from the rim plane, on a boss
  const dish = kind === 'bus' ? 0.05 : 0.035;
  const hubR = kind === 'bus' ? 0.07 : 0.062;
  const hub = new THREE.CylinderGeometry(hubR * 0.92, hubR, 0.035, 28).rotateX(Math.PI / 2).translate(0, 0, -dish + 0.012);
  parts.push(part(hub, pad, PAL.satin));
  const cap = new THREE.SphereGeometry(hubR * 0.94, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.22).translate(0, 0, -dish + 0.029);
  parts.push(part(cap, pad, PAL.satin));
  const boss = new THREE.CylinderGeometry(0.03, 0.036, 0.07, 16).rotateX(Math.PI / 2).translate(0, 0, -dish - 0.04);
  parts.push(part(boss, dark, PAL.satin));
  // spokes: flat blades from the hub out to the rim, swept back to the dished hub
  const spokeAt = kind === 'bus' ? [0.5, Math.PI - 0.5, Math.PI + 0.62, -0.62] : kind === 'van' ? [0.12, Math.PI - 0.12, Math.PI + 0.95, -0.95] : [0.06, Math.PI - 0.06, -Math.PI / 2];
  for (const a of spokeAt) {
    const len = rimR - hubR * 0.7;
    const w0 = kind === 'bus' ? 0.03 : 0.05, w1 = kind === 'bus' ? 0.024 : 0.034;
    const s = new THREE.BoxGeometry(len, 1, 0.014, 6, 1, 1);
    const p = s.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const t = Math.min(1, Math.max(0, p.getX(i) / len + 0.5)); // 0 at the hub, 1 at the rim
      p.setY(i, p.getY(i) * (w0 + (w1 - w0) * t));
      p.setZ(i, p.getZ(i) - dish * (1 - t) ** 1.6 + 0.004);
      p.setX(i, hubR * 0.7 + t * len);
    }
    s.computeVertexNormals();
    s.rotateZ(a);
    parts.push(part(s, kind === 'car' ? '#1b1d20' : dark, PAL.satin));
  }
  if (kind === 'car') {
    // switch pods on the two side spokes and a bright ring round the pad
    for (const sx of [-1, 1]) parts.push(part(new THREE.BoxGeometry(0.05, 0.032, 0.012).translate(sx * (hubR + 0.045), 0.004, -0.012), '#2a2d31', PAL.gloss));
    parts.push(part(new THREE.TorusGeometry(hubR * 0.5, 0.0025, 6, 28).translate(0, 0, -dish + 0.036), '#9aa1a8', PAL.chrome));
  }
  g = mergeGeometries(parts.map((q) => (q.index ? q.toNonIndexed() : q)))!;
  wheelGeos.set(key, g);
  return g;
}

/** Orientation of the wheel node: local +y up the wheel face, +z up the column at the driver. */
function wheelQuat(rake: number) {
  const y = new THREE.Vector3(0, Math.cos(rake), Math.sin(rake));
  const z = new THREE.Vector3(0, Math.sin(rake), -Math.cos(rake));
  const x = new THREE.Vector3().crossVectors(y, z);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

export interface CockpitLayout {
  hub: THREE.Vector3;
  quat: THREE.Quaternion;
  rimR: number;
  tube: number;
  rake: number;
  footR: THREE.Vector3;
  footL: THREE.Vector3;
}

export function cockpitLayout(spec: CockpitSpec): CockpitLayout {
  const d = DEF[spec.kind];
  const rake = spec.rake ?? d.rake, rimR = spec.rimR ?? d.rimR;
  const hub = new THREE.Vector3(spec.hip.x, spec.hip.y + d.up, spec.hip.z + d.fwd);
  // ankles: right foot (the driver's right is -x) over the accelerator, left on the rest
  const ay = spec.floorY + 0.1;
  const footR = new THREE.Vector3(spec.hip.x - 0.13, ay + 0.02, spec.hip.z + d.pedalZ - 0.06);
  const footL = new THREE.Vector3(spec.hip.x + 0.17, ay, spec.hip.z + d.pedalZ - 0.02);
  return { hub, quat: wheelQuat(rake), rimR, tube: d.tube, rake, footR, footL };
}

const staticGeos = new Map<string, THREE.BufferGeometry>();

/**
 * Everything of the driving position that does not turn, in vehicle space: column shroud down to the dash or
 * floor, indicator and wiper stalks, accelerator, brake, foot rest (palette material geometry).
 */
export function cockpitStaticGeometry(spec: CockpitSpec, key: string) {
  let g = staticGeos.get(key);
  if (g) return g;
  const L = cockpitLayout(spec);
  const parts: THREE.BufferGeometry[] = [];
  const q = L.quat;
  // a piece modelled in the wheel's frame (z up the column), moved into vehicle space
  const place = (geo: THREE.BufferGeometry, x: number, y: number, z: number) => geo.translate(x, y, z).applyQuaternion(q).translate(L.hub.x, L.hub.y, L.hub.z);
  const bus = spec.kind === 'bus';
  // column shroud: from just behind the hub down the column
  const colLen = bus ? 0.62 : spec.kind === 'van' ? 0.4 : 0.3;
  const shroud = new THREE.CylinderGeometry(bus ? 0.05 : 0.045, bus ? 0.065 : 0.06, colLen, 14).rotateX(Math.PI / 2);
  parts.push(part(place(shroud, 0, 0, -0.07 - colLen / 2), '#15171a', PAL.satin));
  const collar = new THREE.CylinderGeometry(bus ? 0.062 : 0.056, bus ? 0.062 : 0.056, 0.05, 14).rotateX(Math.PI / 2);
  parts.push(part(place(collar, 0, 0, -0.1), '#0f1012', PAL.satin));
  // stalks: indicators on the right of the column, wipers on the left (right-hand drive, Japanese layout)
  for (const sx of [-1, 1]) {
    const stalk = new THREE.CylinderGeometry(0.007, 0.009, 0.15, 8).rotateZ(Math.PI / 2);
    parts.push(part(place(stalk, sx * 0.115, sx > 0 ? 0.012 : -0.004, -0.105), '#101113', PAL.satin));
    const knob = new THREE.CylinderGeometry(0.012, 0.012, 0.04, 10).rotateZ(Math.PI / 2);
    parts.push(part(place(knob, sx * 0.185, sx > 0 ? 0.012 : -0.004, -0.105), '#1d1f22', PAL.satin));
  }
  if (bus) {
    // column pedestal on the cab floor and the tilt-adjust lever
    const foot = L.hub.clone().add(new THREE.Vector3(0, 0, -0.07 - colLen).applyQuaternion(q));
    parts.push(part(new THREE.CylinderGeometry(0.07, 0.085, Math.max(0.05, foot.y - spec.floorY), 14).translate(foot.x, (foot.y + spec.floorY) / 2, foot.z + 0.02), '#1a1c1f', PAL.satin));
    parts.push(part(place(new THREE.CylinderGeometry(0.006, 0.006, 0.09, 6).rotateZ(Math.PI / 2), -0.09, -0.02, -0.3), '#8a9097', PAL.chrome));
  }
  // pedals: accelerator (hinged at the floor), brake pad on an arm, and the foot rest
  const fy = spec.floorY;
  const acc = new THREE.BoxGeometry(bus ? 0.075 : 0.055, 0.012, bus ? 0.26 : 0.17).rotateX(-0.62).translate(L.footR.x, fy + 0.085, L.footR.z + 0.14);
  parts.push(part(acc, '#0c0d0e', PAL.rubber));
  const brake = new THREE.BoxGeometry(bus ? 0.09 : 0.1, 0.012, bus ? 0.2 : 0.06).rotateX(-0.75).translate(spec.hip.x + 0.01, fy + (bus ? 0.085 : 0.13), L.footR.z + 0.13);
  parts.push(part(brake, '#0c0d0e', PAL.rubber));
  if (!bus) parts.push(part(new THREE.BoxGeometry(0.012, 0.012, 0.16).rotateX(-1.0).translate(spec.hip.x + 0.01, fy + 0.2, L.footR.z + 0.18), '#2a2d30', PAL.disc));
  const rest = new THREE.BoxGeometry(0.09, 0.012, 0.22).rotateX(-0.6).translate(L.footL.x, fy + 0.075, L.footL.z + 0.13);
  parts.push(part(rest, '#101112', PAL.rubber));
  g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!;
  staticGeos.set(key, g);
  return g;
}

/**
 * Add the turning steering wheel to a vehicle and register its driving position. The static parts
 * (cockpitStaticGeometry) are merged into the vehicle's own trim by the caller.
 */
export function addCockpit(group: THREE.Object3D, spec: CockpitSpec, parent: THREE.Object3D = group, offset?: THREE.Vector3): Cockpit {
  const d = DEF[spec.kind];
  const L = cockpitLayout(spec);
  const wheel = new THREE.Mesh(steeringWheelGeometry(spec.kind, L.rimR, L.tube), paletteMaterial());
  wheel.name = 'zbSteeringWheel';
  wheel.position.copy(L.hub);
  // the rake goes on a holder so the wheel itself only ever turns about its own z
  const holder = new THREE.Group();
  holder.name = 'zbSteeringColumn';
  holder.position.copy(L.hub);
  holder.quaternion.copy(L.quat);
  wheel.position.set(0, 0, 0);
  holder.add(wheel);
  wheel.castShadow = false;
  wheel.receiveShadow = false;
  // not part of the door split or the crash dents
  wheel.userData.zbDoorPart = true;
  wheel.userData.zbNoDent = true;
  parent.add(holder);
  // `offset`: where the parent's origin is in the vehicle (a lorry's cab sits forward on its chassis)
  if (offset) {
    L.footR.add(offset);
    L.footL.add(offset);
  }
  const c: Cockpit = { wheel, rimR: L.rimR, tubeR: L.tube, hip: offset ? spec.hip.clone().add(offset) : spec.hip.clone(), footR: L.footR, footL: L.footL, ratio: d.ratio, recline: d.recline, grip: spec.kind === 'bus' ? 0.12 : 0.1 };
  group.userData.zbCockpit = c;
  return c;
}

/** The wheel at rest as static geometry in vehicle space (instanced parked cars, far levels). */
export function steeringWheelStatic(spec: CockpitSpec) {
  const L = cockpitLayout(spec);
  return steeringWheelGeometry(spec.kind, L.rimR, L.tube).clone().applyQuaternion(L.quat).translate(L.hub.x, L.hub.y, L.hub.z);
}
