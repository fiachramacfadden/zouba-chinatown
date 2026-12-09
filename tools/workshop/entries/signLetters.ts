import type * as THREE from 'three';
import type { BuildOpts } from '../registry';
import { signScene } from '../signScene';

// Sign type 4: raised letters. Records: Lim Chye Guan (brass channel letters with exposed neon), Thye Shen Medical Hall (cast characters on plaster).
export default (o: BuildOpts): Promise<THREE.Object3D> => signScene(o, { items: [{ shop: 385, pick: 'main', w: 3.9, h: 0.72, y: 3.3 }, { shop: 384, pick: 'main', w: 3.4, h: 0.7, y: 4.55 }] });
