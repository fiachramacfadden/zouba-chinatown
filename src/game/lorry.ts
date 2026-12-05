// Small Singapore goods lorry (Toyota Dyna / Isuzu NPR / Nissan Cabstar class): a cab-over cab on
// the lofted body system (style 'cab' in carModels.ts), ladder chassis, single front and twin rear
// wheels, and either an open drop-side tray (aluminium or painted, optional pipe rack with pipes,
// crates, or a canvas tarp on a frame) or a closed box body. Black plates front and rear and the
// rear speed-limit disc. Shared geometry per variant; near ~9 draw calls, far the coarse cab plus
// the (cheap) tray mesh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PAL, getBodyMaterial, getStyle, glassMaterial, lodShadowBody, paletteMaterial, part, wheelGeometry } from './carModels';

export type LorryBody = 'aluminium' | 'green' | 'blue' | 'box';
export type LorryCargo = 'none' | 'pipes' | 'crates' | 'tarp';

export interface LorryOptions {
  /** Cab colour (white by far the most common). */
  color?: string;
  body?: LorryBody;
  cargo?: LorryCargo;
  plate: string;
}

/** Cab centre z in lorry space; cab front is at +3.0 m. */
const CAB_Z = 2.05;
const REAR_AXLE = -1.3;
const DECK_Y = 0.98;
const TRAY_Z0 = -2.95, TRAY_Z1 = 1.15;
const HALF_W = 0.98;
export const LORRY_HALF_LEN = 3.0;
/** Cab offset along the lorry (the cab body's local z = 0 sits here). */
export const LORRY_CAB_Z = CAB_Z;

const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  if (rz) g.rotateZ(rz);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  return g.translate(x, y, z);
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, pal: number = PAL.satin) => part(at(new THREE.BoxGeometry(w, h, d), x, y, z), color, pal);
const cyl = (r: number, len: number, x: number, y: number, z: number, color: string, pal: number, axis: 'x' | 'y' | 'z' = 'z', seg = 8) => {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  return part(g.translate(x, y, z), color, pal);
};

const bodyGeos = new Map<string, THREE.BufferGeometry>();
const plateMats = new Map<string, THREE.Material>();
let dualGeo: THREE.BufferGeometry | null = null;

/** Chassis, tray or box, cargo, lamps, mudguards, guards: one vertex-coloured mesh per variant. */
function lorryBodyGeometry(body: LorryBody, cargo: LorryCargo) {
  const key = `${body}-${cargo}`;
  let g = bodyGeos.get(key);
  if (g) return g;
  const parts: THREE.BufferGeometry[] = [];
  const len = TRAY_Z1 - TRAY_Z0, zc = (TRAY_Z0 + TRAY_Z1) / 2;
  // ladder chassis, fuel tank, battery box, side under-run rails
  for (const sx of [-1, 1]) parts.push(box(0.09, 0.22, 5.6, sx * 0.42, 0.7, -0.1, '#1a1b1d'));
  parts.push(box(0.5, 0.36, 0.7, 0.62, 0.62, 0.3, '#8f969c', PAL.alloy));
  parts.push(box(0.4, 0.3, 0.45, -0.66, 0.62, 0.35, '#1b1d20'));
  for (const sx of [-1, 1]) {
    for (const y of [0.52, 0.7]) parts.push(box(0.04, 0.05, 1.5, sx * (HALF_W - 0.06), y, -0.35, '#2a2d30'));
    // mudguards over the twin rear wheels
    const mg = new THREE.CylinderGeometry(0.48, 0.48, 0.5, 14, 1, true, -Math.PI / 2, Math.PI);
    mg.rotateZ(Math.PI / 2);
    parts.push(part(at(mg, sx * 0.72, 0.42, REAR_AXLE), '#111214', PAL.rubber));
  }
  // rear lamp bar and under-run bar
  parts.push(box(1.9, 0.12, 0.08, 0, 0.6, TRAY_Z0 - 0.02, '#1b1d20'));
  for (const sx of [-1, 1]) {
    parts.push(box(0.22, 0.09, 0.03, sx * 0.72, 0.6, TRAY_Z0 - 0.065, '#b3121c', PAL.lens));
    parts.push(box(0.08, 0.09, 0.03, sx * 0.52, 0.6, TRAY_Z0 - 0.065, '#e39a2e', PAL.lens));
  }
  parts.push(box(1.6, 0.1, 0.1, 0, 0.42, TRAY_Z0 + 0.15, '#2a2d30'));
  if (body === 'box') {
    // closed box body: white panels, aluminium corner posts, rear doors with locking bars
    const H = 2.2;
    parts.push(box(2 * HALF_W, H, len, 0, DECK_Y + H / 2, zc, '#eef0f1', PAL.gloss));
    for (const sx of [-1, 1]) for (const z of [TRAY_Z0, TRAY_Z1]) parts.push(box(0.06, H + 0.04, 0.06, sx * (HALF_W - 0.01), DECK_Y + H / 2, z, '#b9bfc5', PAL.alloy));
    for (const sx of [-1, 1]) parts.push(box(0.06, 0.06, len, sx * (HALF_W - 0.01), DECK_Y + H, zc, '#b9bfc5', PAL.alloy));
    parts.push(box(0.012, H - 0.1, 0.02, 0, DECK_Y + H / 2, TRAY_Z0 - 0.012, '#4a4f55'));
    for (const x of [-0.6, -0.3, 0.3, 0.6]) parts.push(cyl(0.016, H - 0.2, x, DECK_Y + H / 2, TRAY_Z0 - 0.03, '#aab1b8', PAL.chrome, 'y', 6));
    parts.push(box(2 * HALF_W, 0.12, len, 0, DECK_Y - 0.06, zc, '#2a2d30'));
  } else {
    const side = body === 'aluminium' ? '#c6ccd1' : body === 'green' ? '#2f7d4f' : '#2f5f9e';
    const sidePal = body === 'aluminium' ? PAL.alloy : PAL.gloss;
    const hS = 0.44;
    // deck (timber-look) with steel cross members
    parts.push(box(2 * HALF_W, 0.12, len, 0, DECK_Y - 0.06, zc, '#2a2d30'));
    parts.push(box(2 * HALF_W - 0.08, 0.02, len - 0.08, 0, DECK_Y + 0.005, zc, '#6b5a45', PAL.fabric));
    // drop sides: three hinged panels per side with ribs, posts between
    const panels = 3, pl = len / panels;
    for (const sx of [-1, 1]) {
      for (let k = 0; k < panels; k++) {
        const z = TRAY_Z0 + pl * (k + 0.5);
        parts.push(box(0.04, hS, pl - 0.05, sx * HALF_W, DECK_Y + hS / 2, z, side, sidePal));
        for (const yy of [0.12, 0.3]) parts.push(box(0.05, 0.025, pl - 0.08, sx * (HALF_W + 0.012), DECK_Y + yy, z, side, sidePal));
        parts.push(box(0.03, 0.03, 0.07, sx * (HALF_W + 0.025), DECK_Y + 0.38, z - pl / 2 + 0.12, '#55595e', PAL.chrome));
      }
      for (let k = 0; k <= panels; k++) parts.push(box(0.07, hS + 0.06, 0.07, sx * HALF_W, DECK_Y + (hS + 0.06) / 2, TRAY_Z0 + pl * k, '#9aa1a8', PAL.alloy));
    }
    // tailgate and headboard (with a mesh guard over the cab back)
    parts.push(box(2 * HALF_W, hS, 0.04, 0, DECK_Y + hS / 2, TRAY_Z0, side, sidePal));
    for (const yy of [0.12, 0.3]) parts.push(box(2 * HALF_W - 0.1, 0.025, 0.05, 0, DECK_Y + yy, TRAY_Z0 - 0.012, side, sidePal));
    parts.push(box(2 * HALF_W, 1.1, 0.05, 0, DECK_Y + 0.55, TRAY_Z1, side, sidePal));
    for (let x = -0.8; x <= 0.81; x += 0.2) parts.push(box(0.025, 0.55, 0.03, x, DECK_Y + 0.95, TRAY_Z1 + 0.02, '#8f969c', PAL.alloy));
    if (cargo === 'pipes') {
      // pipe / ladder rack: two posts at the headboard and one at the tailgate, bars over the cab
      for (const sx of [-1, 1]) {
        parts.push(cyl(0.03, 1.4, sx * 0.85, DECK_Y + 0.7, TRAY_Z1 + 0.05, '#2b2e31', PAL.satin, 'y'));
        parts.push(cyl(0.03, 1.4, sx * 0.85, DECK_Y + 0.7, TRAY_Z0 + 0.05, '#2b2e31', PAL.satin, 'y'));
        parts.push(cyl(0.028, 5.4, sx * 0.85, DECK_Y + 1.4, -0.3, '#2b2e31', PAL.satin, 'z'));
      }
      for (const z of [TRAY_Z0 + 0.05, TRAY_Z1 + 0.05, 2.4]) parts.push(cyl(0.028, 1.75, 0, DECK_Y + 1.4, z, '#2b2e31', PAL.satin, 'x'));
      for (const sx of [-1, 1]) parts.push(cyl(0.028, 0.32, sx * 0.85, DECK_Y + 1.25, 2.4, '#2b2e31', PAL.satin, 'y'));
      // a bundle of long PVC / steel pipes and an aluminium ladder on the rack
      for (let i = 0; i < 9; i++) {
        const x = -0.5 + (i % 5) * 0.09 + (i >= 5 ? 0.045 : 0);
        const y = DECK_Y + 1.47 + (i >= 5 ? 0.075 : 0);
        parts.push(cyl(0.04, 5.6, x, y, -0.25, i % 3 ? '#e8e9e6' : '#8d9399', i % 3 ? PAL.gloss : PAL.alloy, 'z', 8));
      }
      for (const sx of [0.32, 0.7]) parts.push(box(0.04, 0.05, 5.2, sx, DECK_Y + 1.46, -0.3, '#c9ced3', PAL.alloy));
      for (let z = -2.7; z < 2.2; z += 0.3) parts.push(box(0.38, 0.03, 0.03, 0.51, DECK_Y + 1.46, z, '#c9ced3', PAL.alloy));
      // and some timber and buckets on the deck
      parts.push(box(0.6, 0.18, 2.2, -0.45, DECK_Y + 0.1, -1.2, '#a07a4f', PAL.fabric));
      for (const [x, z] of [[0.5, -2.3], [0.5, -1.9]]) parts.push(part(at(new THREE.CylinderGeometry(0.15, 0.13, 0.36, 12), x, DECK_Y + 0.18, z), '#2b4f9a', PAL.gloss));
    } else if (cargo === 'crates') {
      const cols = ['#3a7bd5', '#d94f2a', '#2f9e5a', '#e0b83a', '#6b6f75'];
      let n = 0;
      for (let z = TRAY_Z0 + 0.35; z < TRAY_Z1 - 0.3; z += 0.62) {
        for (const x of [-0.5, 0.05, 0.55]) {
          const stack = 1 + ((n * 7) % 3);
          for (let k = 0; k < stack; k++) parts.push(box(0.5, 0.3, 0.58, x, DECK_Y + 0.16 + k * 0.31, z, cols[(n + k) % cols.length], PAL.gloss));
          n++;
        }
      }
      // cage frame over the crates
      for (const sx of [-1, 1]) for (const z of [TRAY_Z0 + 0.05, TRAY_Z1 - 0.05]) parts.push(cyl(0.025, 1.0, sx * 0.94, DECK_Y + 0.95, z, '#3a3e42', PAL.satin, 'y'));
      for (const sx of [-1, 1]) parts.push(cyl(0.025, len - 0.1, sx * 0.94, DECK_Y + 1.45, zc, '#3a3e42', PAL.satin, 'z'));
    } else if (cargo === 'tarp') {
      // canvas cover on hoops over the whole tray
      const tarpH = 1.35;
      const shape = new THREE.Shape();
      shape.moveTo(-HALF_W - 0.02, 0);
      shape.lineTo(-HALF_W - 0.02, tarpH - 0.25);
      shape.quadraticCurveTo(-HALF_W, tarpH, -HALF_W + 0.3, tarpH);
      shape.lineTo(HALF_W - 0.3, tarpH);
      shape.quadraticCurveTo(HALF_W, tarpH, HALF_W + 0.02, tarpH - 0.25);
      shape.lineTo(HALF_W + 0.02, 0);
      shape.lineTo(-HALF_W - 0.02, 0);
      const tarp = new THREE.ExtrudeGeometry(shape, { depth: len - 0.04, bevelEnabled: false, curveSegments: 6 });
      parts.push(part(at(tarp, 0, DECK_Y + 0.3, TRAY_Z0 + 0.02), '#2c5aa0', PAL.fabric));
      // tie-down ropes
      for (let z = TRAY_Z0 + 0.3; z < TRAY_Z1; z += 0.6) for (const sx of [-1, 1]) parts.push(box(0.015, 0.5, 0.015, sx * (HALF_W + 0.03), DECK_Y + 0.3, z, '#d9d2b8', PAL.fabric));
    }
  }
  // rear speed-limit disc and plate light
  const disc = new THREE.CircleGeometry(0.1, 20).rotateY(Math.PI);
  parts.push(part(at(disc, -0.55, DECK_Y - 0.2, TRAY_Z0 - 0.09), '#f4f4f2', PAL.gloss));
  const ring = new THREE.RingGeometry(0.085, 0.1, 20).rotateY(Math.PI);
  parts.push(part(at(ring, -0.55, DECK_Y - 0.2, TRAY_Z0 - 0.092), '#c8102e', PAL.gloss));
  g = mergeGeometries(parts)!;
  bodyGeos.set(key, g);
  return g;
}

/** "60" on the speed-limit disc: a small texture on a quad just behind the disc face. */
let discTex: THREE.Mesh | null = null;
function speedDisc() {
  if (discTex) return discTex.clone();
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = '#111';
  ctx.font = "800 30px 'Arial Narrow', 'Arial', sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('60', 32, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  discTex = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  discTex.position.set(-0.55, DECK_Y - 0.2, TRAY_Z0 - 0.095);
  return discTex.clone();
}

/** Twin rear wheels on one axle end: two steel wheels side by side, as one mesh. */
function dualWheel(R: number) {
  if (dualGeo) return dualGeo;
  const w = wheelGeometry(R, 'steel');
  dualGeo = mergeGeometries([w.clone().translate(0.11, 0, 0), w.clone().translate(-0.11, 0, 0)].map((g) => (g.index ? g.toNonIndexed() : g)))!;
  return dualGeo;
}

function plateMesh(plate: string) {
  let m = plateMats.get(plate);
  if (!m) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0b0b0c';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#d4d4d8';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.fillStyle = '#fff';
    ctx.font = "800 36px 'Arial Narrow', 'Arial', sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(plate, 128, 34, 236);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.35, metalness: 0.1 });
    plateMats.set(plate, m);
  }
  const front = new THREE.PlaneGeometry(0.52, 0.12).translate(0, 0.62, 3.0 + 0.02);
  const rear = new THREE.PlaneGeometry(0.52, 0.12).rotateY(Math.PI).translate(0.25, DECK_Y - 0.2, TRAY_Z0 - 0.09);
  return new THREE.Mesh(mergeGeometries([front, rear])!, m);
}

export interface LorryParts {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  detail: THREE.Object3D[];
  small: THREE.Object3D[];
  taxi: boolean;
  near: THREE.Object3D[];
  far: THREE.Mesh[];
}

export function buildLorry(o: LorryOptions): LorryParts {
  const color = o.color ?? '#f2f3f4';
  const body = o.body ?? 'aluminium';
  const cargo = body === 'box' ? 'none' : o.cargo ?? 'none';
  const st = getStyle('cab');
  const spec = st.shape.spec;
  const bodyMat = getBodyMaterial('cab', 'private', color);
  const group = new THREE.Group();
  const cab = new THREE.Group();
  cab.position.z = CAB_Z;
  group.add(cab);
  const near: THREE.Object3D[] = [];
  const far: THREE.Mesh[] = [];
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, list?: THREE.Object3D[]) => {
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    parent.add(m);
    list?.push(m);
    return m;
  };
  add(cab, st.near, bodyMat, near);
  add(cab, st.glass, glassMaterial(), near).renderOrder = 1;
  add(cab, st.trim, paletteMaterial(), near);
  const farCab = lodShadowBody(st.far, bodyMat);
  cab.add(farCab);
  far.push(farCab);
  const rest = add(group, lorryBodyGeometry(body, cargo), paletteMaterial());
  rest.castShadow = true;
  group.add(plateMesh(o.plate));
  group.add(speedDisc());

  const wheels: THREE.Object3D[] = [];
  const R = spec.wheelR;
  const fw = wheelGeometry(R, 'steel');
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(fw, paletteMaterial());
    w.position.set(sx * 0.8, R, CAB_Z + spec.axles[0]);
    w.scale.x = sx;
    w.rotation.order = 'YXZ';
    w.userData.front = true;
    group.add(w);
    wheels.push(w);
    const d = new THREE.Mesh(dualWheel(R), paletteMaterial());
    d.position.set(sx * 0.72, R, REAR_AXLE);
    d.scale.x = sx;
    d.rotation.order = 'YXZ';
    d.userData.front = false;
    group.add(d);
    wheels.push(d);
  }
  // Driver's door (right-hand drive) for the engine's entry sequence: the cab door above the wheel.
  group.userData.zbDoorInfo = { halfW: 0.95, mat: new THREE.MeshStandardMaterial({ color, roughness: 0.4 }), y0: 0.55, y1: 1.4, roof: 2.1 };
  group.userData.halfLen = LORRY_HALF_LEN;
  return { group, wheels, detail: [], small: [], taxi: false, near, far };
}

const farCabGeos = new Map<string, THREE.BufferGeometry>();
/** Far-LOD pieces (lorry space) for instanced drawing: the coarse cab and the tray / box mesh. */
export function lorryFarGeometry(color: string, body: LorryBody, cargo: LorryCargo) {
  let cab = farCabGeos.get('cab');
  if (!cab) farCabGeos.set('cab', (cab = getStyle('cab').far.clone().translate(0, 0, CAB_Z)));
  return [
    { geometry: cab, material: getBodyMaterial('cab', 'private', color) as THREE.Material },
    { geometry: lorryBodyGeometry(body, body === 'box' ? 'none' : cargo), material: paletteMaterial() as THREE.Material },
  ];
}
