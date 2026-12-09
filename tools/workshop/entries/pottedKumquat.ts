import type * as THREE from 'three';
import type { BuildOpts } from '../registry';

export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const { buildPottedKumquat } = await import('../../../src/game/objects/kumquat');
  return buildPottedKumquat().lods[o.lod].toGroup();
}
