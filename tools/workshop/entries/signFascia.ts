import type * as THREE from 'three';
import type { BuildOpts } from '../registry';
import { signScene } from '../signScene';

// Sign type 2: painted fascia board. Record: Tong Ann Eating House (東安餐室).
export default (o: BuildOpts): Promise<THREE.Object3D> => signScene(o, { items: [{ shop: 287, pick: 'main', w: 3.9, h: 0.66, y: 3.3, lamp: true }] });
