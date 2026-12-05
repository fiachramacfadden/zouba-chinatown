import * as THREE from 'three';
import { getBodyMaterial, getStyle } from './carModels';
import { buildSedan, sgPlate, type CarStyle } from './sedan';
import { queueStaticCollider } from './busStop';

// Static parked cars in the kerbside bays (Telok Ayer / Amoy / Club St, Street View): about 65% of
// bays taken, Singapore's real colour mix (white, silver, grey, black; the odd dark blue or red),
// black plates. Far away every car is the coarse body only, instanced per style and colour (a
// dozen draw calls for the lot); within ~14 m of the camera a car swaps to the full detailed model.

export interface ParkingBay {
  x: number;
  z: number;
  /** heading: the way the car's nose points (into the bay, towards the kerb) */
  yaw: number;
}

const COLOURS: [string, number][] = [
  ['#f2f3f4', 0.3], // white
  ['#b9bdc2', 0.2], // silver
  ['#5b6066', 0.15], // grey
  ['#17181b', 0.2], // black
  ['#1f2f4f', 0.08], // dark blue
  ['#8e1b1b', 0.07], // red
];
const STYLES: [CarStyle, number][] = [
  ['sedan', 0.45],
  ['suv', 0.3],
  ['prius', 0.25],
];

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function pick<T>(list: [T, number][], h: number): T {
  let acc = 0;
  for (const [v, w] of list) {
    acc += w;
    if (h < acc) return v;
  }
  return list[list.length - 1][0];
}

const NEAR_IN = 14;
const NEAR_OUT = 18;

export function buildParkedCars(scene: THREE.Scene, bays: ParkingBay[], y: number, occupancy = 0.65) {
  type Car = { bay: ParkingBay; style: CarStyle; color: string; key: string; idx: number; near: THREE.Group | null; on: boolean; seed: number };
  const cars: Car[] = [];
  bays.forEach((b, i) => {
    const h = hash(b.x * 0.37 + b.z * 1.91 + i);
    if (h > occupancy) return;
    const style = pick(STYLES, hash(h * 51.3));
    const color = pick(COLOURS, hash(h * 97.7));
    cars.push({ bay: b, style, color, key: style + color, idx: 0, near: null, on: false, seed: i + 101 });
    // solid: two boxes along the car's length
    for (const s of [-1.15, 1.15]) queueStaticCollider(b.x + Math.sin(b.yaw) * s, b.z + Math.cos(b.yaw) * s, 0.95);
  });
  if (!cars.length) return;

  // far: one instanced coarse body per style + colour
  const groups = new Map<string, Car[]>();
  for (const c of cars) {
    if (!groups.has(c.key)) groups.set(c.key, []);
    c.idx = groups.get(c.key)!.length;
    groups.get(c.key)!.push(c);
  }
  const ims = new Map<string, THREE.InstancedMesh>();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const zero = new THREE.Vector3(0, 0, 0);
  const place = (c: Car, show: boolean) => {
    q.setFromAxisAngle(up, c.bay.yaw);
    ims.get(c.key)!.setMatrixAt(c.idx, m4.compose(new THREE.Vector3(c.bay.x, y, c.bay.z), q, show ? one : zero));
    ims.get(c.key)!.instanceMatrix.needsUpdate = true;
  };
  for (const [key, list] of groups) {
    const st = getStyle(list[0].style);
    const im = new THREE.InstancedMesh(st.far, getBodyMaterial(list[0].style, 'private', list[0].color), list.length);
    im.castShadow = true;
    im.receiveShadow = true;
    im.frustumCulled = false; // spread along whole streets; also drives the near/far swap below
    im.name = 'parkedCarsFar';
    ims.set(key, im);
    scene.add(im);
  }
  for (const c of cars) place(c, true);

  // near swap, driven from one far mesh's render callback (runs once per rendered frame)
  const driver = ims.values().next().value as THREE.InstancedMesh;
  let frame = 0;
  driver.onBeforeRender = (_r, _s, camera) => {
    if (frame++ % 10) return; // a few times a second is plenty for parked cars
    const cx = camera.position.x, cz = camera.position.z;
    for (const c of cars) {
      const d = Math.hypot(c.bay.x - cx, c.bay.z - cz);
      if (!c.on && d < NEAR_IN) {
        if (!c.near) {
          const parts = buildSedan({ style: c.style, livery: 'private', color: c.color, plate: sgPlate(c.seed), plateStyle: 'black' });
          parts.group.position.set(c.bay.x, y, c.bay.z);
          parts.group.rotation.y = c.bay.yaw;
          parts.group.name = 'parkedCarNear';
          c.near = parts.group;
          scene.add(c.near);
        }
        c.near.visible = true;
        c.on = true;
        place(c, false);
      } else if (c.on && d > NEAR_OUT) {
        c.near!.visible = false;
        c.on = false;
        place(c, true);
      }
    }
  };
}
