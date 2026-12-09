import type * as THREE from 'three';
import type { BuildOpts } from '../registry';
import { signScene } from '../signScene';

// Sign type 7: awning valance and banner. Records: Lim Chye Guan (valance), a unit to let (banner).
export default (o: BuildOpts): Promise<THREE.Object3D> => signScene(o, { items: [{ shop: 385, pick: '!valance', w: 4.0, h: 0.26, y: 2.42, z: 1.2 }, { shop: 36, pick: '!banner/tolet', w: 2.6, h: 0.75, y: 1.3 }], old: { kind: 'none' }, awning: { y: 3.0, out: 1.2, drop: 0.45, color: '#5a1418' } });
