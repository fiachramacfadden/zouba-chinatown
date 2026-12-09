import * as THREE from 'three';
import type { BuildOpts } from '../registry';

// Test bench for the hero roof generator: one hip-and-gable roof on four posts.
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const { Batch } = await import('../../../src/game/landmarks/hero/batch');
  const { buildRoof } = await import('../../../src/game/landmarks/hero/roof');
  const { setHeroNight } = await import('../../../src/game/landmarks/hero/heroMaterials');
  setHeroNight(o.night);
  const B = new Batch();
  buildRoof(B, { x: 0, z: 0, ex: 6, ez: 3.6, yE: 4.2, yR: 6.6, type: 'xieshan', tile: '#5d6066', ends: 'chiwei', ridgeH: 0.6, lift: 0.3, sweep: 0.3 }, o.lod === 0 ? 0 : 1);
  const g = B.build(o.lod === 0 ? 0 : 1);
  g.userData.stats = B.stats();
  return g;
}
