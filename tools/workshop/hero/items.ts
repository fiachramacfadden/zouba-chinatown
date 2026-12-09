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

export const ITEMS: Record<string, HeroItem> = {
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
      toast.group.rotation.y = 0.3;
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
      toast.group.traverse((c) => { if ((c as THREE.Mesh).isMesh && !(c as THREE.InstancedMesh).isInstancedMesh && !c.userData.noShadow) frame.expandByObject(c, true); });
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
