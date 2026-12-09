import type * as THREE from 'three';
import type { BuildOpts } from '../registry';
import { signScene } from '../signScene';

// Sign type 1: traditional carved timber signboard. Record: Tong Heng (東興), South Bridge Rd.
export const SHOP = 495;
export default (o: BuildOpts): Promise<THREE.Object3D> => signScene(o, { shop: SHOP, pick: 'main', w: 2.0, h: 0.78, y: 3.35, oldW: 3.94, oldH: 0.714, lamp: true });
