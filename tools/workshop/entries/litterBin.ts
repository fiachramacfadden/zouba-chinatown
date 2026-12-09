import type * as THREE from 'three';
import type { BuildOpts } from '../registry';

export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const { buildLitterBin } = await import('../../../src/game/objects/litterBin');
  return buildLitterBin().lods[o.lod].toGroup();
}
