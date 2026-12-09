import type * as THREE from 'three';
import type { BuildOpts } from '../registry';
import { signScene } from '../signScene';

// Sign type 6: pillar signs. Records: Lau Choy Seng (paint), Wui Chiu Fui Kun (tiles), a door plaque.
export default (o: BuildOpts): Promise<THREE.Object3D> => signScene(o, { items: [{ shop: 650, pick: '!pillar/paint', w: 0.3, h: 1.3, x: -2.3, y: 1.95, z: 0.1 }, { shop: 170, pick: '!pillar/tile', w: 0.304, h: 1.216, x: 2.3, y: 1.95, z: 0.1 }, { shop: 495, pick: '!pillar/plaque', w: 0.3, h: 0.2, x: 1.35, y: 1.5 }], old: { kind: 'none' }, door: true });
