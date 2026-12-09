import * as THREE from 'three';
import cfg from './objects.json';

// The objects the workshop can show. Each entry builds ONE object with the game's own builder
// code and materials, standing at the origin (base at y = 0). Cameras and reference links are data
// in objects.json so the capture script and the sheet builder read the same list.

export interface Shot {
  pos: [number, number, number];
  target: [number, number, number];
  fov?: number;
  /** camera up vector (a rolled camera, to match a photograph) */
  up?: [number, number, number];
  /** raking light: sun azimuth and elevation (radians) instead of the game's sun */
  sun?: { az: number; el: number };
  sunScale?: number;
  envScale?: number;
  hemiScale?: number;
}
export interface BuildOpts {
  variant: 'after' | 'before';
  lod: number;
  night: boolean;
}
export interface Entry {
  title: string;
  shots: Record<string, Shot>;
  build(o: BuildOpts): Promise<THREE.Object3D>;
}

/** the game source at the base ref (tools/workshop/base.mjs), for "before" */
const base = (file: string) => import(/* @vite-ignore */ `/out/workshop/base/${file}`);

type Builders = Record<string, (o: BuildOpts) => Promise<THREE.Object3D>>;

const BUILD: Builders = {
  async heritageLamp(o) {
    const g = new THREE.Group();
    if (o.variant === 'before') {
      const m = await base('src/game/ltaFurniture.ts');
      const { body, lens } = m.__ws_heritageLampGeometry(true);
      // materials exactly as buildLtaFurniture() made them
      g.add(new THREE.Mesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 })));
      const glass = new THREE.Mesh(lens, new THREE.MeshStandardMaterial({ color: '#d6d8d4', emissive: '#ffd89a', emissiveIntensity: o.night ? 1.9 : 0.05, roughness: 0.3, side: THREE.DoubleSide }));
      glass.userData.noShadow = true;
      g.add(glass);
      return g;
    }
    const { buildHeritageLamp, buildLampDigit } = await import('../../src/game/objects/heritageLamp');
    const lamp = buildHeritageLamp({ twin: true });
    lamp.setNight(o.night);
    const grp = lamp.lods[o.lod].toGroup();
    grp.add(buildLampDigit(8).lods[o.lod].toGroup());
    return grp;
  },
  async stdLamp(o) {
    if (o.variant === 'before') {
      const m = await base('src/game/ltaFurniture.ts');
      const { body, lens } = m.__ws_stdLampGeometry(false);
      const g = new THREE.Group();
      g.add(new THREE.Mesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 })));
      g.add(new THREE.Mesh(lens, new THREE.MeshStandardMaterial({ color: '#dfe3e6', roughness: 0.25 })));
      return g;
    }
    const { buildStdLamp } = await import('../../src/game/objects/stdLamp');
    return buildStdLamp({ twin: false }).lods[o.lod].toGroup();
  },
  async signalPole(o) {
    const g = new THREE.Group();
    if (o.variant === 'before') {
      const m = await base('src/game/ltaFurniture.ts');
      const dark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 });
      const pole = new THREE.Mesh(m.__ws_unitPole(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 }));
      pole.scale.set(0.057, 3.75, 0.057);
      const veh = new THREE.Mesh(m.__ws_vehicleHeadGeometry(), dark);
      veh.position.set(0, 3.2, 0.267);
      const ped = new THREE.Mesh(m.__ws_pedHeadGeometry(), dark);
      ped.position.set(0.247, 2.3, 0);
      ped.rotation.y = Math.PI / 2;
      g.add(pole, veh, ped);
      return g;
    }
    const k = await import('../../src/game/objects/signalKit');
    const add = (obj: { lods: { toGroup(): THREE.Group }[] }, x: number, y: number, z: number, yaw: number) => {
      const p = obj.lods[o.lod].toGroup();
      p.position.set(x, y, z);
      p.rotation.y = yaw;
      g.add(p);
    };
    add(k.buildSignalPost(), 0, 0, 0, 0);
    add(k.buildVehicleHead(), 0, 3.2, k.SIGNAL.vehOff, 0);
    add(k.buildPedHead(), k.SIGNAL.pedOff, 2.3, 0, Math.PI / 2);
    add(k.buildPushButton(), k.SIGNAL.rPole + 0.036, 1.1, 0, Math.PI / 2);
    // unlit lenses stand in for the game's lit lens mesh
    const lens = new THREE.MeshStandardMaterial({ color: '#0c0d0e', roughness: 0.18 });
    for (const y of [0.3, 0, -0.3]) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.1, 32), lens); d.position.set(0, 3.2 + y, k.SIGNAL.vehOff + 0.103); g.add(d); }
    for (const y of [0.15, -0.15]) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.135, 32), lens); d.position.set(k.SIGNAL.pedOff + 0.092, 2.3 + y, 0); d.rotation.y = Math.PI / 2; g.add(d); }
    return g;
  },
};

// Further objects are one file each, so they can be added without touching this list:
//   objects/<id>.json   title, shots, refs, fallsShort ... (same fields as an entry of objects.json)
//   entries/<id>.ts     export default async function build(o: BuildOpts): Promise<THREE.Object3D>
const extraCfg = import.meta.glob('./objects/*.json', { eager: true }) as Record<string, { default: { title: string; shots: Record<string, Shot> } }>;
const extraBuild = import.meta.glob('./entries/*.ts', { eager: true }) as Record<string, { default: (o: BuildOpts) => Promise<THREE.Object3D> }>;
const idOf = (p: string) => p.replace(/^.*\/|\.(json|ts)$/g, '');
const allCfg: Record<string, { title: string; shots: Record<string, Shot> }> = { ...(cfg.objects as unknown as Record<string, { title: string; shots: Record<string, Shot> }>) };
for (const [p, m] of Object.entries(extraCfg)) allCfg[idOf(p)] = m.default;
for (const [p, m] of Object.entries(extraBuild)) BUILD[idOf(p)] = m.default;
/** the game source at the base ref, for an entry's "before" */
export const baseModule = base;

export const REGISTRY: Record<string, Entry> = Object.fromEntries(
  Object.entries(allCfg)
    .filter(([id]) => BUILD[id])
    .map(([id, e]) => [id, { title: e.title, shots: e.shots, build: BUILD[id] }])
);
