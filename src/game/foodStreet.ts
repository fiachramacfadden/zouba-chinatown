import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { queueStaticCollider } from './busStop';

// Chinatown Food Street (Smith St) under the glass canopy, as on Street View:
//  - rows of red powder-coated steel tables with a slatted bench either side, on the timber deck;
//  - big black high-volume ceiling fans hanging from the canopy ridge;
//  - yellow/black hazard strips along both edges of the raised deck.
// Two merged meshes (red steel, black fans) plus one strip mesh.

/** One table set (table + two benches): its vertex range in the merged 'foodStreetTables' mesh. */
export interface FoodStreetSet {
  x: number;
  z: number;
  yaw: number;
  y: number;
  mesh: THREE.Mesh;
  v0: number;
  v1: number;
}
/** Filled by buildFoodStreetFurniture (src/game/props knocks sets over). */
export const foodStreetSets: FoodStreetSet[] = [];

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function stripTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 16;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1a1a1a';
  g.fillRect(0, 0, 128, 16);
  g.fillStyle = '#e8b81c';
  for (let x = -16; x < 144; x += 16) {
    g.beginPath();
    g.moveTo(x, 16);
    g.lineTo(x + 8, 16);
    g.lineTo(x + 16, 0);
    g.lineTo(x + 8, 0);
    g.closePath();
    g.fill();
  }
  // worn paint: specks of black through the yellow
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(30,30,30,${0.2 + hash(i) * 0.4})`;
    g.fillRect(hash(i * 3.1) * 128, hash(i * 7.7) * 16, 1 + hash(i * 1.3) * 2, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/**
 * @param pts deck centreline (densified), y deck level, dw deck half width, yRidge canopy ridge height
 */
export function buildFoodStreetFurniture(scene: THREE.Scene, pts: [number, number][], y: number, dw: number, yRidge: number): THREE.Object3D[] {
  const red: THREE.BufferGeometry[] = [];
  const black: THREE.BufferGeometry[] = [];
  const strip: number[] = [], stripUv: number[] = [];
  const sets: { x: number; z: number; yaw: number; g0: number; g1: number }[] = [];
  const put = (arr: THREE.BufferGeometry[], g: THREE.BufferGeometry, m: THREE.Matrix4) => {
    g.applyMatrix4(m);
    arr.push(g.index ? g.toNonIndexed() : g);
  };
  const local = (x: number, z: number, yaw: number) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
  const box = (arr: THREE.BufferGeometry[], base: THREE.Matrix4, w: number, h: number, d: number, x: number, yy: number, z: number, rx = 0, rz = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, yy, z);
    put(arr, g, base.clone().multiply(m));
  };
  const tube = (arr: THREE.BufferGeometry[], base: THREE.Matrix4, r: number, a: THREE.Vector3, b: THREE.Vector3) => {
    const L = a.distanceTo(b);
    const g = new THREE.CylinderGeometry(r, r, L, 6, 1, true);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    put(arr, g, base.clone().multiply(m));
  };
  const V = (x: number, yy: number, z: number) => new THREE.Vector3(x, yy, z);

  /** table 1.8 x 0.75 with a bench either side; local x along the table */
  const tableSet = (base: THREE.Matrix4) => {
    const L = 1.8;
    // slatted table top
    for (let k = 0; k < 5; k++) box(red, base, L, 0.03, 0.13, 0, 0.75, -0.3 + k * 0.15);
    box(red, base, L, 0.05, 0.04, 0, 0.71, -0.36);
    box(red, base, L, 0.05, 0.04, 0, 0.71, 0.36);
    // splayed tube legs at each end, tied to the benches by a low foot rail
    for (const ex of [-L / 2 + 0.18, L / 2 - 0.18]) {
      tube(red, base, 0.025, V(ex, 0, -0.32), V(ex, 0.72, -0.12));
      tube(red, base, 0.025, V(ex, 0, 0.32), V(ex, 0.72, 0.12));
      tube(red, base, 0.02, V(ex, 0.2, -0.95), V(ex, 0.2, 0.95));
      for (const sd of [-1, 1]) {
        // bench: three slats on two splayed legs
        tube(red, base, 0.022, V(ex, 0, sd * 0.95), V(ex, 0.44, sd * 0.78));
        tube(red, base, 0.022, V(ex, 0, sd * 0.6), V(ex, 0.44, sd * 0.74));
      }
    }
    for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) box(red, base, L, 0.03, 0.1, 0, 0.46, sd * (0.66 + k * 0.11));
  };

  /** HVLS fan: down rod from the ridge (static), then a spinning rotor: motor drum, six long
   * black blades with tip winglets. One shared rotor geometry; each rotor turns slowly (~15 rpm)
   * from one shared clock in onBeforeRender. Rotors are not frustum culled, which also keeps them
   * out of static batching (they move). */
  const hub = 8.4;
  const rotorParts: THREE.BufferGeometry[] = [];
  {
    const I = new THREE.Matrix4();
    const drum = new THREE.CylinderGeometry(0.32, 0.36, 0.42, 14);
    put(rotorParts, drum, I.clone().setPosition(0, 0.2, 0));
    const cap = new THREE.CylinderGeometry(0.2, 0.32, 0.12, 14);
    put(rotorParts, cap, I.clone().setPosition(0, -0.07, 0));
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const g = new THREE.BoxGeometry(2.5, 0.035, 0.24);
      g.translate(1.55, 0, 0);
      put(rotorParts, g, new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationX(0.1)));
      const w = new THREE.BoxGeometry(0.04, 0.16, 0.3);
      w.translate(2.8, 0.05, 0);
      put(rotorParts, w, new THREE.Matrix4().makeRotationY(a));
    }
  }
  const rotorGeo = mergeGeometries(rotorParts, false)!;
  rotorParts.forEach((g) => g.dispose());
  const blackMat = new THREE.MeshStandardMaterial({ color: '#161616', roughness: 0.5, metalness: 0.3 });
  const fans: THREE.Object3D[] = [];
  const fan = (x: number, z: number, yaw: number) => {
    const base = new THREE.Matrix4().setPosition(x, 0, z);
    tube(black, base, 0.05, V(0, hub + 0.3, 0), V(0, yRidge - 0.15, 0));
    const pivot = new THREE.Group();
    pivot.position.set(x, hub - 0.08, z);
    pivot.rotation.y = yaw;
    const m = new THREE.Mesh(rotorGeo, blackMat);
    m.castShadow = true;
    m.frustumCulled = false;
    m.name = 'foodStreetFanRotor';
    const phase = yaw;
    m.onBeforeRender = () => {
      pivot.rotation.y = phase + (performance.now() / 1000) * 1.6;
      pivot.updateMatrixWorld(true);
    };
    pivot.add(m);
    pivot.name = 'foodStreetFan';
    scene.add(pivot);
    fans.push(pivot);
  };

  let acc = 0, accFan = 7, run = 0, n = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[i + 1];
    const L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 1e-3) continue;
    const tx = (x1 - x0) / L, tz = (z1 - z0) / L;
    const nx = -tz, nz = tx;
    const yaw = Math.atan2(-tz, tx); // local +x along the street
    // hazard strips along both deck edges
    for (const sd of [-1, 1]) {
      const o0 = dw * sd, o1 = (dw - 0.15) * sd;
      const yy = y + 0.018;
      const a0 = [x0 + nx * o0, yy, z0 + nz * o0], a1 = [x0 + nx * o1, yy, z0 + nz * o1];
      const b0 = [x1 + nx * o0, yy, z1 + nz * o0], b1 = [x1 + nx * o1, yy, z1 + nz * o1];
      strip.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
      const u0 = run / 1.6, u1 = (run + L) / 1.6;
      stripUv.push(u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1);
    }
    for (let s = 0; s < L; s += 0.5) {
      acc += 0.5;
      accFan += 0.5;
      const px = x0 + tx * s, pz = z0 + tz * s;
      if (acc >= 5.5) {
        acc = 0;
        n++;
        // two table sets across the deck, leaving walkways by the canopy columns and shopfronts
        for (const off of [-1.25, 1.25]) {
          if (hash(n * 3.7 + off) < 0.12) continue;
          const jit = (hash(n * 1.9 + off) - 0.5) * 0.6;
          const x = px + nx * off + tx * jit, z = pz + nz * off + tz * jit;
          const g0 = red.length;
          const syaw = yaw + (hash(n + off) - 0.5) * 0.08;
          tableSet(local(x, z, syaw));
          sets.push({ x, z, yaw: syaw, g0, g1: red.length });
          queueStaticCollider(x, z, 0.9, 'foodStreet');
        }
      }
      if (accFan >= 15) {
        accFan = 0;
        fan(px, pz, yaw + n);
      }
    }
    run += L;
  }
  const add = (gs: THREE.BufferGeometry[], m: THREE.Material, name: string) => {
    if (!gs.length) return null;
    const g = mergeGeometries(gs, false);
    gs.forEach((x) => x.dispose());
    if (!g) return null;
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = name;
    scene.add(mesh);
    return mesh;
  };
  // vertex offset of every part in the merged table mesh (non-indexed parts)
  const startOf: number[] = [0];
  for (const g of red) startOf.push(startOf[startOf.length - 1] + g.attributes.position.count);
  const tables = add(red, new THREE.MeshStandardMaterial({ color: '#a51f1b', roughness: 0.42, metalness: 0.45 }), 'foodStreetTables');
  if (tables) {
    tables.userData.breakable = true; // keeps it out of static batching (props layer knocks sets over)
    for (const st of sets) foodStreetSets.push({ x: st.x, z: st.z, yaw: st.yaw, y, mesh: tables, v0: startOf[st.g0], v1: startOf[st.g1] });
  }
  add(black, blackMat, 'foodStreetFanRods');
  if (strip.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(strip, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(stripUv, 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: stripTexture(), roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.receiveShadow = true;
    m.name = 'foodStreetEdge';
    scene.add(m);
  }
  return fans;
}
