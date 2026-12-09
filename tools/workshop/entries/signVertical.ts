import type * as THREE from 'three';
import type { BuildOpts } from '../registry';
import { signScene } from '../signScene';

// Sign type 5: vertical projecting sign. Records: Bao Ding BBQ (box), Thye Shen Medical Hall (painted board).
export default (o: BuildOpts): Promise<THREE.Object3D> => signScene(o, { items: [{ shop: 327, pick: '!vertical/box', w: 0.52, h: 1.9, x: -2.3, y: 3.6, z: 0.1 }, { shop: 384, pick: '!vertical/board', w: 0.55, h: 2.4, x: 2.3, y: 3.9, z: 0.1 }], old: { kind: 'blade', x: -2.3, y: 2.74 } });
