import * as THREE from 'three';
import type { BuildOpts } from '../registry';

// ONE Maxwell table with its four stools and a full setting, on a patch of the hall's floor tiles.
// before: the hall's table as drawn on am-props; after: lod 0 and 1 the close-up dressing, lod 2
// the hall's far stand-in. All three levels draw the same layout (workshopTableSpec).
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  if (o.variant === 'before') {
    const { buildBeforeTable } = await import('../before/hawkerTable');
    // seat hashes: three served seats (a tray each when the old dice say so) and one reserved with tissues
    return buildBeforeTable([0.047, 0.131, 0.262, 0.44]);
  }
  const { buildWorkshopTable } = await import('../../../src/game/hawker/tableWorkshop');
  return buildWorkshopTable(o.lod);
}
