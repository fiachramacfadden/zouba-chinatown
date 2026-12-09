import * as THREE from 'three';

export interface HeroShot {
  /** either a camera position and target ... */
  pos?: [number, number, number];
  target?: [number, number, number];
  /**
   * ... or a direction and how much of the frame's width the item's box should fill: azimuth
   * (degrees, 0 = from +z, positive towards +x), elevation, fill 0..1.5; `shift` moves the aim
   * point in the picture plane (fractions of the frame, right and up); `focusBias` moves the plane
   * of focus nearer (negative, metres) or further than the box centre.
   */
  az?: number;
  el?: number;
  fill?: number;
  shift?: [number, number];
  focusBias?: number;
  /** horizontal field of view, degrees */
  fovH: number;
  /** distance of the plane of focus (m); default: the target */
  focus?: number;
  /** aperture radius in mm (a phone's main camera is about 1.8, a 50 mm lens at f/2.8 about 9) */
  lens?: number;
  roll?: number;
  rig?: string;
  exposure?: number;
}
export interface HeroBuilt {
  root: THREE.Object3D;
  shots: Record<string, HeroShot>;
  /** the box the cameras frame (default: everything that is not ground) */
  frame?: THREE.Box3;
  /** albedo of the surface the item stands on (linear), for the light it bounces back */
  bounce?: [number, number, number];
}
export interface HeroItem {
  build: (o: { lod: number; variant: string }) => Promise<HeroBuilt>;
}

import shots from './shots.json';
const S = shots as unknown as Record<string, Record<string, HeroShot>>;

const floor = () => {
  const f = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6d5a48', roughness: 0.8 }));
  f.position.y = -0.76;
  f.userData.ground = true;
  f.userData.noShadow = true;
  return f;
};

export const ITEMS: Record<string, HeroItem> = {
  table_top: {
    build: async () => {
      const T = await import('../../../src/game/food/hero/tableTop');
      const { teaspoonGeometry, steelMaterial } = await import('../../../src/game/food/hero/cutlery');
      const root = new THREE.Group();
      const top = new THREE.Mesh(T.roundTopGeometry(450), T.marbleMaterial({ rings: [[-60, 20, 31, 0.9], [90, 90, 30, 0.6], [-200, -120, 33, 0.45], [150, -60, 27, 0.4]], wipe: [-380, 520, 560, 150] }));
      top.userData.ground = true;
      root.add(top, floor());
      const things = new THREE.Group();
      const rc = T.receiptMesh('A27'); rc.position.set(-0.13, 0, 0.07); rc.rotation.y = 0.35;
      const tp = T.tissuePackMesh(2); tp.position.set(0.06, 0.012, -0.1); tp.rotation.y = -0.25;
      const sp = new THREE.Mesh(teaspoonGeometry(), steelMaterial()); sp.position.set(0.02, 0, 0.1); sp.rotation.y = 0.5;
      const sugar = T.sugarMesh([[-20, 40], [-17, 43], [-24, 45], [-12, 50], [-30, 38], [0, 30], [-18, 56]], 3);
      things.add(rc, tp, sp, sugar);
      root.add(things);
      root.updateMatrixWorld(true);
      return { root, shots: S.table_top, frame: new THREE.Box3().setFromObject(things, true), bounce: [0.66, 0.65, 0.62] };
    },
  },
  setting: {
    build: async (o) => {
      const { buildHeroKayaSet } = await import('../../../src/game/food/hero/setting');
      const root = new THREE.Group();
      const v = o.variant || 'cup';
      const set = buildHeroKayaSet({ lod: o.lod as 0, drink: v as 'cup', table: true });
      set.update(3.7);
      root.add(set.group, floor());
      root.updateMatrixWorld(true);
      const frame = new THREE.Box3();
      set.group.traverse((c) => { let p: THREE.Object3D | null = c, scatter = false; while (p) { if (p.userData.scatter) scatter = true; p = p.parent; } if ((c as THREE.Mesh).isMesh && !scatter && !c.userData.ground && !c.userData.steam && !(c as THREE.InstancedMesh).isInstancedMesh) frame.expandByObject(c, true); });
      root.userData.stats = { setTris: set.tris, lod: set.lod };
      return { root, shots: S.setting, frame, bounce: [0.66, 0.65, 0.62] };
    },
  },
  kopi_glass: {
    build: async (o) => {
      const { buildKopiGlass } = await import('../../../src/game/food/hero/glass');
      const { marbleMaterial, tableTopGeometry } = await import('../../../src/game/food/hero/tableTop');
      const root = new THREE.Group();
      const iced = buildKopiGlass({ lod: o.lod, kind: 'kopi', iced: true, seed: 3 });
      iced.group.position.set(-0.062, 0, 0.012);
      iced.group.rotation.y = -0.5;
      const hot = buildKopiGlass({ lod: o.lod, kind: 'kopi', iced: false, seed: 9 });
      hot.group.position.set(0.062, 0, -0.02);
      hot.group.rotation.y = 0.15;
      root.add(iced.group, hot.group);
      const table = new THREE.Mesh(tableTopGeometry(), marbleMaterial());
      table.userData.ground = true;
      root.add(table);
      root.updateMatrixWorld(true);
      root.userData.stats = { glassTris: iced.tris + hot.tris };
      // frame the mugs themselves, not the marks they leave on the table or the straw's far end
      const frame = new THREE.Box3();
      for (const g of [iced.group, hot.group]) g.traverse((c) => { if ((c as THREE.Mesh).isMesh && !c.userData.tableMark && (c as THREE.Mesh).material && ((c as THREE.Mesh).material as THREE.Material).userData.mirror && !((c as THREE.Mesh).material as THREE.Material).transparent) frame.expandByObject(c, true); });
      return { root, shots: S.kopi_glass, frame, bounce: [0.7, 0.69, 0.66] };
    },
  },
  kopi_cup: {
    build: async (o) => {
      const { buildKopiCup } = await import('../../../src/game/food/hero/kopi');
      const { marbleMaterial, tableTopGeometry } = await import('../../../src/game/food/hero/tableTop');
      const root = new THREE.Group();
      const kopi = buildKopiCup({ lod: o.lod, kind: (o.variant || 'kopi') as 'kopi' });
      kopi.group.rotation.y = 2.5;
      root.add(kopi.group);
      const table = new THREE.Mesh(tableTopGeometry(), marbleMaterial());
      table.userData.ground = true;
      root.add(table);
      root.updateMatrixWorld(true);
      root.userData.stats = { cupTris: kopi.tris };
      return { root, shots: S.kopi_cup, frame: new THREE.Box3().setFromObject(kopi.group.children[0], true).union(new THREE.Box3().setFromObject(kopi.group.children[1], true)), bounce: [0.7, 0.69, 0.66] };
    },
  },
  spoon: {
    build: async () => {
      const { teaspoonGeometry, steelMaterial } = await import('../../../src/game/food/hero/cutlery');
      const { marbleMaterial, tableTopGeometry } = await import('../../../src/game/food/hero/tableTop');
      const root = new THREE.Group();
      const sp = new THREE.Mesh(teaspoonGeometry(), steelMaterial());
      sp.position.set(-0.07, 0, 0);
      root.add(sp);
      const table = new THREE.Mesh(tableTopGeometry(), marbleMaterial());
      table.userData.ground = true;
      root.add(table);
      root.updateMatrixWorld(true);
      return { root, shots: S.spoon, frame: new THREE.Box3().setFromObject(sp, true), bounce: [0.7, 0.69, 0.66] };
    },
  },
  eggs: {
    build: async (o) => {
      const { buildEggs, halfShellGeometry, shellMaterial } = await import('../../../src/game/food/hero/eggs');
      const { marbleMaterial, tableTopGeometry } = await import('../../../src/game/food/hero/tableTop');
      const root = new THREE.Group();
      const plain = o.variant === 'plain';
      const eggs = buildEggs({ lod: o.lod, soy: plain ? 0 : 1, pepper: plain ? 0 : 1 });
      root.add(eggs.group);
      // the shells, set aside
      const sh = new THREE.Group();
      for (const [x, z, ry, rx, which] of [[0.112, -0.03, 0.4, 0.5, 0], [0.125, 0.03, 2.1, -1.9, 1], [0.165, -0.01, 4.0, 0.9, 0], [0.17, 0.045, 1.0, -2.3, 1]] as const) {
        const m = new THREE.Mesh(halfShellGeometry(3 + which + Math.round(x * 100), which), shellMaterial());
        m.rotation.set(rx * 0.25, ry, 0.2);
        m.position.set(x, 0.002, z);
        m.receiveShadow = false;
        m.userData.noReceive = true;
        sh.add(m);
      }
      root.add(sh);
      const table = new THREE.Mesh(tableTopGeometry(), marbleMaterial());
      table.userData.ground = true;
      root.add(table);
      root.updateMatrixWorld(true);
      const frame = new THREE.Box3().setFromObject(eggs.group.children[0], true);
      root.userData.stats = { eggTris: eggs.tris };
      return { root, shots: S.eggs, frame, bounce: [0.7, 0.69, 0.66] };
    },
  },
  kaya_toast: {
    build: async (o) => {
      const { buildKayaToast } = await import('../../../src/game/food/hero/kayaToast');
      const { glazeMaterial, plateGeometry, PLATE } = await import('../../../src/game/food/hero/ceramics');
      const { marbleMaterial, tableTopGeometry } = await import('../../../src/game/food/hero/tableTop');
      const root = new THREE.Group();
      const toast = buildKayaToast({ lod: o.lod, grill: o.variant === 'grill' ? 0.8 : 0 });
      toast.group.position.y = PLATE.well * 0.0011;
      toast.group.rotation.y = 0;
      root.add(toast.group);
      toast.group.position.z = 0.0;
      const plate = new THREE.Mesh(plateGeometry().scale(1.27, 1.1, 1.27), glazeMaterial({ key: 'white', body: [244, 243, 240], foot: PLATE.footArc, wearR: 60, wear: 0.5 }));
      plate.userData.ground = true;
      root.add(plate);
      const table = new THREE.Mesh(tableTopGeometry(), marbleMaterial());
      table.userData.ground = true;
      root.add(table);
      root.userData.stats = { toastTris: toast.tris };
      root.updateMatrixWorld(true);
      const frame = new THREE.Box3();
      toast.group.traverse((c) => { if ((c as THREE.Mesh).isMesh && !(c as THREE.InstancedMesh).isInstancedMesh && !c.userData.noShadow && !c.userData.scatter) frame.expandByObject(c, true); });
      return { root, shots: S.kaya_toast, frame, bounce: [0.78, 0.77, 0.74] };
    },
  },
  slab: {
    build: async () => {
      const { buildSlab, breadMaterial } = await import('../../../src/game/food/hero/bread');
      const root = new THREE.Group();
      const s = buildSlab({ hx: 48, hz: 48, t: 9.5, x0: -48, x1: 0, z0: -48, z1: 48, res: 0.5, seed: 3, toastTop: 0.55, toastBottom: 0.5, grillTop: 0.8 });
      const m = new THREE.Mesh(s.geometry, breadMaterial());
      m.position.y = 0.00475;
      root.add(m);
      const g = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d8d6d0', roughness: 0.6 }));
      g.userData.ground = true;
      root.add(g);
      root.userData.stats = { slabTris: s.tris };
      return { root, shots: S.slab, bounce: [0.68, 0.67, 0.63] };
    },
  },
};
