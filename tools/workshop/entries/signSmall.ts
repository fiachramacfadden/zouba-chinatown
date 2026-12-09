import type * as THREE from 'three';
import type { BuildOpts } from '../registry';
import { signScene } from '../signScene';

// Sign type 8: small and temporary signs on a glazed door.
export default (o: BuildOpts): Promise<THREE.Object3D> => signScene(o, { items: [{ shop: 287, pick: '!small/hours', w: 0.21, h: 0.297, x: -0.55, y: 1.5, z: 0.012 }, { shop: 287, pick: '!small/stickers', w: 0.2, h: 0.2, x: -0.55, y: 1.12, z: 0.012 }, { shop: 287, pick: '!small/closed', w: 0.3, h: 0.21, x: 0.45, y: 1.4, z: 0.012 }, { shop: 287, pick: '!small/price', w: 0.21, h: 0.15, x: 0.5, y: 0.95, z: 0.012 }], old: { kind: 'none' }, door: true });
