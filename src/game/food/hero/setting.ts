import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLATE, glazeMaterial, plateGeometry } from './ceramics';
import { attachContact } from './contact';
import { buildEggs, halfShellGeometry, shellMaterial } from './eggs';
import { buildKopiGlass } from './glass';
import { patch } from './heroMaterial';
import { buildCrumbs, buildKayaToast } from './kayaToast';
import { buildKopiCup, type KopiKind } from './kopi';
import { MM, triCount } from './shapes';
import { HeroSteam } from './steam';
import { crumpledTissueMesh, marbleMaterial, receiptMesh, roundTopGeometry, sugarMesh, tissuePackMesh, type TableMarks } from './tableTop';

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
  /** receipt, tissue pack, sugar, shells: all (default), none, or each by name */
  extras?: boolean | { shells?: boolean; receipt?: boolean; tissue?: boolean; sugar?: boolean };
  steam?: boolean;
  seed?: number;
  /**
   * The table mid-meal, as in the photographs (default true): a piece of toast bitten and put back,
   * crumbs on the table, a used tissue, soy on the bowl's rim, the spoon in the eggs.
   */
  midMeal?: boolean;
  /** build only some of it (a table with just a kopi, or just a packet of tissues holding the seat); default all */
  parts?: { toast?: boolean; eggs?: boolean; drink?: boolean };
}

/**
 * Where things stand (mm): x, z, turn (rad). One place to change the layout. The plate, the bowl
 * and the drink stand as close as on a tray (rim to rim, about a centimetre apart) and fit a place
 * 0.4 m wide and 0.3 m deep; the rest lies around them.
 */
export const KAYA_SET_LAYOUT = {
  toast: [75, -20, 0.22],
  eggs: [-100, 42, 0.2],
  drink: [-122, -112, 2.4],
  shells: [25, 137, 0.6],
  crumple: [152, 108, 1.1],
  receipt: [-215, 132, 0.35],
  tissue: [-18, -202, -0.2],
} as const;
/** footprint radius of each (mm), for a host's placement check */
export const KAYA_SET_FOOTPRINT = { toast: 113, eggs: 62, drink: 72, shells: 40, crumple: 30, receipt: 66, tissue: 58 };
/** the plate's scale on ceramics.ts's plate (radius 103 mm) */
const PS = 1.1;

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
  add(new THREE.CylinderGeometry(108 * MM, 64 * MM, 20 * MM, 20), [240, 238, 232], L.toast[0], 10, L.toast[1]);
  const ct = Math.cos(L.toast[2]), st = Math.sin(L.toast[2]);
  for (const [dx, dz, h, ry] of [[-50, 8, 0, 0.05], [49, -3, 0, -0.04], [-47, 3, 29, -0.07], [52, -9, 29, 0.08]] as const) {
    const x = L.toast[0] + dx * ct + dz * st, z = L.toast[1] - dx * st + dz * ct;
    // toasted skins top and bottom, the pale crumb and filling between
    add(new THREE.BoxGeometry(94 * MM, 3 * MM, 76 * MM), [176, 112, 52], x, 18 + h + 13.5, z, L.toast[2] + ry);
    add(new THREE.BoxGeometry(95 * MM, 24 * MM, 77 * MM), [238, 222, 186], x, 18 + h, z, L.toast[2] + ry);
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

  const P = { toast: true, eggs: true, drink: true, ...(o.parts ?? {}) };
  // ---- toast on its plate
  const plate = new THREE.Group();
  const mid = o.midMeal !== false;
  if (P.toast) {
    const pg = plateGeometry(lod === 0 ? 160 : 48).scale(PS, 1.05, PS);
    const plateM = new THREE.Mesh(pg, glazeMaterial({ key: 'plate', body: [244, 242, 236], foot: PLATE.footArc, wearR: 60, wear: 0.5, craze: 0.3 }));
    plateM.userData.ground = true;
    const toast = buildKayaToast({ lod, grill: o.grill ?? 0.18, seed, eaten: mid });
    toast.group.position.y = PLATE.well * 1.05 * MM;
    plate.add(plateM, toast.group);
    put(plate, L.toast);
    tris += triCount(pg) + toast.tris;
  }

  // ---- eggs
  if (P.eggs) {
    const eggs = buildEggs({ lod, seed: seed + 6 });
    put(eggs.group, L.eggs);
    tris += eggs.tris;
  }

  // ---- kopi
  const drink = o.drink ?? 'cup';
  const kopi = !P.drink ? null : drink === 'cup' ? buildKopiCup({ lod, kind: o.kind ?? 'kopi', seed: seed + 2 }) : buildKopiGlass({ lod, kind: o.kind ?? 'kopi', iced: drink === 'iced', seed: seed + 2 });
  if (kopi) { put(kopi.group, L.drink); tris += kopi.tris; }
  if (kopi && lod === 0 && o.steam !== false && drink !== 'iced') {
    const st = new HeroSteam({ radius: kopi.steamR, height: 0.16, strength: 0.5, seed });
    st.mesh.position.copy(kopi.steamAt).applyAxisAngle(new THREE.Vector3(0, 1, 0), L.drink[2]).add(kopi.group.position);
    group.add(st.mesh);
    steams.push(st);
    if (P.toast) {
      const warm = new HeroSteam({ radius: 0.07, height: 0.09, strength: 0.14, seed: seed + 1 });
      warm.mesh.position.set(L.toast[0] * MM, 0.065, L.toast[1] * MM);
      group.add(warm.mesh);
      steams.push(warm);
    }
  }

  // ---- what lies around
  const X = o.extras === false ? { shells: false, receipt: false, tissue: false, sugar: false } : { shells: P.eggs, receipt: true, tissue: true, sugar: P.drink, ...(typeof o.extras === 'object' ? o.extras : {}) };
  {
    const sh = new THREE.Group();
    if (X.shells)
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
    const around: THREE.Object3D[] = [sh];
    if (X.receipt) { const rc = receiptMesh(o.order ?? 'A27'); put(rc, L.receipt); tris += triCount(rc.geometry); around.push(rc); }
    if (X.tissue) { const tp = tissuePackMesh(seed); put(tp, L.tissue, 12); tris += triCount(tp.geometry); around.push(tp); }
    for (const e of around) e.traverse((c) => { c.userData.scatter = true; });
    if (X.sugar && lod === 0) {
      const sg = sugarMesh([[-96, 44], [-94, 47], [-99, 49], [-88, 52], [-103, 41], [-70, 30], [-92, 58]], seed);
      group.add(sg);
      tris += 12 * 7;
    }
  }

  // ---- mid-meal: a used tissue by the plate, crumbs that fell beside it
  if (mid && P.toast) {
    const ct = crumpledTissueMesh(seed + 3, lod === 0 ? 5 : 2);
    put(ct, L.crumple);
    ct.userData.scatter = true;
    tris += triCount(ct.geometry);
    if (lod === 0) {
      const cr = buildCrumbs(seed + 60, (r) => {
        // off the plate's rim on the diner's side, thinning out with distance
        const ang = 0.2 + r() * 2.2, rad = PS * 103 + 6 + 90 * r() * r();
        return [L.toast[0] + Math.cos(ang) * rad, L.toast[1] + Math.sin(ang) * rad, 0.6 + 0.5 * r()];
      }, 70);
      for (const m of cr.meshes) { m.userData.scatter = true; group.add(m); }
      tris += cr.tris;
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
  for (const s of steams) s.mesh.userData.steam = true;
  // contact shadows and occlusion for the real-time frame (contact.ts): one small height map per set
  const contact = attachContact(group, { extent: o.table ? (o.tableR ?? 450) * MM : 0.34, res: lod === 0 ? 512 : 256, decal: !o.table });
  return {
    group, lod, tris,
    update: (t) => { for (const s of steams) s.update(t); },
    dispose: () => {
      group.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
      for (const s of steams) s.dispose();
      contact.dispose();
    },
  };
}
