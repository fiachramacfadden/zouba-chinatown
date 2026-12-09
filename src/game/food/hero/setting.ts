import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLATE, glazeMaterial, plateGeometry } from './ceramics';
import { buildEggs, halfShellGeometry, shellMaterial } from './eggs';
import { buildKopiGlass } from './glass';
import { patch } from './heroMaterial';
import { buildKayaToast } from './kayaToast';
import { buildKopiCup, type KopiKind } from './kopi';
import { MM, triCount } from './shapes';
import { HeroSteam } from './steam';
import { marbleMaterial, receiptMesh, roundTopGeometry, sugarMesh, tissuePackMesh, type TableMarks } from './tableTop';

// The kaya toast set as it reaches the table: the plate of toast, the bowl of eggs, the kopi, and
// what lies around them. Three levels of detail:
//   0 hero: the ordering close-up and photo mode (30 to 50 cm). Built only for the one order in
//           front of the player.
//   1 near: a table seen from about 2 m. Same builders on coarse lattices, no crumbs or bubbles.
//   2 far : a few hundred triangles in one draw call, no textures.
// Frame: y = 0 is the table top; the diner sits at +z and looks towards -z; millimetres in the
// layout table below, metres in the scene.

export type HeroLod = 0 | 1 | 2;
export interface KayaSetOpts {
  lod?: HeroLod;
  drink?: 'cup' | 'glass' | 'iced';
  kind?: KopiKind;
  /** grill bars on the toast 0..1 */
  grill?: number;
  /** the order number printed on the receipt */
  order?: string;
  /** include the marble top itself (a round top `tableR` mm in radius); off when the host has its own table */
  table?: boolean;
  tableR?: number;
  /** receipt, tissue pack, sugar, shells */
  extras?: boolean;
  steam?: boolean;
  seed?: number;
}

/** Where things stand (mm): x, z, turn (rad). One place to change the layout. */
export const KAYA_SET_LAYOUT = {
  toast: [95, -95, 0.35],
  eggs: [-30, 62, 0.2],
  drink: [-140, -35, 2.4],
  shells: [112, 78, 0.6],
  receipt: [-150, 150, 0.35],
  tissue: [-60, -215, -0.2],
} as const;
/** footprint radius of each (mm), for a host's placement check */
export const KAYA_SET_FOOTPRINT = { toast: 124, eggs: 62, drink: 72, shells: 40, receipt: 66, tissue: 58 };

export interface KayaSet {
  group: THREE.Group;
  lod: HeroLod;
  tris: number;
  /** call every frame with the seconds since serving (steam); a no-op at lod 1 and 2 */
  update: (t: number) => void;
  dispose: () => void;
}

function farSet(o: KayaSetOpts): KayaSet {
  // boxes and discs with vertex colours: what the set is from across a room
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, col: [number, number, number], x: number, y: number, z: number, ry = 0) => {
    g.rotateY(ry).translate(x * MM, y * MM, z * MM);
    const n = g.attributes.position.count, c = new Float32Array(n * 3), k = new THREE.Color().setRGB(col[0] / 255, col[1] / 255, col[2] / 255, THREE.SRGBColorSpace);
    for (let i = 0; i < n; i++) { c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.deleteAttribute('uv');
    parts.push(g.toNonIndexed());
  };
  const L = KAYA_SET_LAYOUT;
  add(new THREE.CylinderGeometry(118 * MM, 70 * MM, 20 * MM, 20), [240, 238, 232], L.toast[0], 10, L.toast[1]);
  for (const [dx, dz, h] of [[-49, 6, 0], [49, 0, 0], [-46, -4, 29], [51, -9, 29]] as const) {
    add(new THREE.BoxGeometry(94 * MM, 11 * MM, 76 * MM), [206, 150, 84], L.toast[0] + dx, 26 + h + 9, L.toast[1] + dz, L.toast[2]);
    add(new THREE.BoxGeometry(95 * MM, 15 * MM, 77 * MM), [240, 226, 190], L.toast[0] + dx, 26 + h - 4, L.toast[1] + dz, L.toast[2]);
  }
  add(new THREE.CylinderGeometry(60 * MM, 26 * MM, 32 * MM, 18), [214, 52, 30], L.eggs[0], 16, L.eggs[1]);
  add(new THREE.SphereGeometry(18 * MM, 10, 6), [246, 240, 228], L.eggs[0] - 15, 22, L.eggs[1] - 12);
  add(new THREE.SphereGeometry(18 * MM, 10, 6), [200, 140, 80], L.eggs[0] + 15, 22, L.eggs[1] - 8);
  if (o.drink === 'glass' || o.drink === 'iced') add(new THREE.CylinderGeometry(38 * MM, 31 * MM, 100 * MM, 16), [104, 58, 30], L.drink[0], 50, L.drink[1]);
  else {
    add(new THREE.CylinderGeometry(71 * MM, 32 * MM, 22 * MM, 20), [243, 238, 224], L.drink[0], 11, L.drink[1]);
    add(new THREE.CylinderGeometry(39.5 * MM, 26 * MM, 65 * MM, 16), [243, 238, 224], L.drink[0], 38, L.drink[1]);
    add(new THREE.CylinderGeometry(34 * MM, 34 * MM, 2 * MM, 16), [136, 80, 40], L.drink[0], 61, L.drink[1]);
  }
  const g = mergeGeometries(parts)!;
  const mesh = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), { key: 'farset' }));
  const group = new THREE.Group();
  group.add(mesh);
  return { group, lod: 2, tris: triCount(g), update: () => {}, dispose: () => g.dispose() };
}

export function buildHeroKayaSet(o: KayaSetOpts = {}): KayaSet {
  const lod = (o.lod ?? 0) as HeroLod;
  if (lod === 2) return farSet(o);
  const seed = o.seed ?? 5, L = KAYA_SET_LAYOUT;
  const group = new THREE.Group();
  let tris = 0;
  const steams: HeroSteam[] = [];
  const put = (obj: THREE.Object3D, at: readonly [number, number, number], y = 0) => { obj.position.set(at[0] * MM, y * MM, at[1] * MM); obj.rotation.y = at[2]; group.add(obj); };

  // ---- toast on its plate
  const plate = new THREE.Group();
  const PS = 1.2;
  const pg = plateGeometry(lod === 0 ? 160 : 48).scale(PS, 1.05, PS);
  const plateM = new THREE.Mesh(pg, glazeMaterial({ key: 'plate', body: [244, 242, 236], foot: PLATE.footArc, wearR: 60, wear: 0.5, craze: 0.3 }));
  plateM.userData.ground = true;
  const toast = buildKayaToast({ lod, grill: o.grill ?? 0.35, seed });
  toast.group.position.y = PLATE.well * 1.05 * MM;
  plate.add(plateM, toast.group);
  put(plate, L.toast);
  tris += triCount(pg) + toast.tris;

  // ---- eggs
  const eggs = buildEggs({ lod, seed: seed + 6 });
  put(eggs.group, L.eggs);
  tris += eggs.tris;

  // ---- kopi
  const drink = o.drink ?? 'cup';
  const kopi = drink === 'cup' ? buildKopiCup({ lod, kind: o.kind ?? 'kopi', seed: seed + 2 }) : buildKopiGlass({ lod, kind: o.kind ?? 'kopi', iced: drink === 'iced', seed: seed + 2 });
  put(kopi.group, L.drink);
  tris += kopi.tris;
  if (lod === 0 && o.steam !== false && drink !== 'iced') {
    const st = new HeroSteam({ radius: kopi.steamR, height: 0.16, strength: 0.5, seed });
    st.mesh.position.copy(kopi.steamAt).applyAxisAngle(new THREE.Vector3(0, 1, 0), L.drink[2]).add(kopi.group.position);
    group.add(st.mesh);
    steams.push(st);
    const warm = new HeroSteam({ radius: 0.07, height: 0.09, strength: 0.14, seed: seed + 1 });
    warm.mesh.position.set(L.toast[0] * MM, 0.065, L.toast[1] * MM);
    group.add(warm.mesh);
    steams.push(warm);
  }

  // ---- what lies around
  if (o.extras !== false) {
    const sh = new THREE.Group();
    for (const [x, z, ry, rx, which] of [[0, 0, 0.4, 0.1, 0], [26, 22, 2.1, -0.45, 1], [-12, 34, 4.0, 0.25, 0], [30, -16, 1.0, -0.6, 1]] as const) {
      const g = halfShellGeometry(3 + which + x, which);
      const m = new THREE.Mesh(g, shellMaterial());
      m.rotation.set(rx, ry, 0.2);
      m.scale.setScalar(0.86);
      m.position.set(x * 0.86 * MM, 2 * MM, z * 0.86 * MM);
      m.userData.noReceive = true;
      sh.add(m);
      tris += triCount(g);
    }
    put(sh, L.shells);
    const rc = receiptMesh(o.order ?? 'A27');
    put(rc, L.receipt);
    const tp = tissuePackMesh(seed);
    put(tp, L.tissue, 12);
    tris += triCount(rc.geometry) + triCount(tp.geometry);
    if (lod === 0) {
      const sg = sugarMesh([[-96, 44], [-94, 47], [-99, 49], [-88, 52], [-103, 41], [-70, 30], [-92, 58]], seed);
      group.add(sg);
      tris += 12 * 7;
    }
  }

  // ---- the top
  if (o.table) {
    const marks: TableMarks = { rings: [[L.drink[0] + 46, L.drink[1] + 58, 31, 0.9], [60, 150, 30, 0.6], [-220, -150, 33, 0.45], [190, 60, 27, 0.35]], wipe: [-380, 520, 560, 150] };
    const tg = roundTopGeometry(o.tableR ?? 450, lod === 0 ? 128 : 48);
    const top = new THREE.Mesh(tg, marbleMaterial(marks));
    top.userData.ground = true;
    group.add(top);
    tris += triCount(tg);
  }
  return {
    group, lod, tris,
    update: (t) => { for (const s of steams) s.update(t); },
    dispose: () => {
      group.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
      for (const s of steams) s.dispose();
    },
  };
}
