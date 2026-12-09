import type * as THREE from 'three';
import type { BuildOpts } from '../registry';
import { signScene } from '../signScene';

// Sign type 3: light box. Record: Nanyang Kopitan (丰益厨房).
export default (o: BuildOpts): Promise<THREE.Object3D> => signScene(o, { items: [{ shop: 37, pick: 'main', w: 3.9, h: 0.7, y: 3.3 }] });
