import type * as THREE from 'three';
import type { BuildOpts } from '../registry';
import { signScene } from '../signScene';

// Sign type 3: light box. Records: Nanyang Kopitan (丰益厨房, fluorescent tubes), Chengdu (成都, LED modules, above).
export default (o: BuildOpts): Promise<THREE.Object3D> => signScene(o, { items: [{ shop: 37, pick: 'main', w: 3.9, h: 0.7, y: 3.3 }, { shop: 74, pick: 'main', w: 3.4, h: 0.62, y: 4.55 }] });
