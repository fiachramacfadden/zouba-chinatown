import * as THREE from 'three';
import cfg from './objects.json';

// The objects the workshop can show. Each entry builds ONE object with the game's own builder
// code and materials, standing at the origin (base at y = 0). Cameras and reference links are data
// in objects.json so the capture script and the sheet builder read the same list.

export interface Shot {
  pos: [number, number, number];
  target: [number, number, number];
  fov?: number;
  /** raking light: sun azimuth and elevation (radians) instead of the game's sun */
  sun?: { az: number; el: number };
  sunScale?: number;
  envScale?: number;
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
};

export const REGISTRY: Record<string, Entry> = Object.fromEntries(
  Object.entries(cfg.objects as unknown as Record<string, { title: string; shots: Record<string, Shot> }>)
    .filter(([id]) => BUILD[id])
    .map(([id, e]) => [id, { title: e.title, shots: e.shots, build: BUILD[id] }])
);
