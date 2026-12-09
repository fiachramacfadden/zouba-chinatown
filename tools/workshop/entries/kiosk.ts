import type * as THREE from 'three';
import type { BuildOpts } from '../registry';

export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const { buildKiosk } = await import('../../../src/game/objects/kiosk');
  return buildKiosk().lods[o.lod].toGroup();
}
