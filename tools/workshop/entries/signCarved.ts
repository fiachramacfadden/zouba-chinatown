import type * as THREE from 'three';
import type { BuildOpts } from '../registry';
import { signScene } from '../signScene';

// Sign type 1: traditional carved timber signboard. Record: Tong Heng (東興), South Bridge Rd.
export default (o: BuildOpts): Promise<THREE.Object3D> => signScene(o, { items: [{ shop: 495, pick: 'main', w: 2.0, h: 0.78, y: 3.35, lamp: true }], old: { kind: 'board', w: 3.94, h: 0.714 } });
