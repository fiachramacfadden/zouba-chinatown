import * as THREE from 'three';
import type { BuildOpts } from '../registry';
import { buildHall } from './maxwellHall';

// ONE stall bay of Maxwell Food Centre, alone on a patch of the hall floor
// (src/game/hawker/stallWorkshop.ts). ?bay=<trade|closed|index> picks another unit; a shot whose
// name ends in a trade ("front_wok") picks that trade.
// before: the same unit in the hall as built at the base ref (it had no builder of its own), moved
// so the bay stands at the origin like the new one.
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const q = new URLSearchParams(location.search);
  const shot = q.get('shot') || 'front';
  const cfg = (await import('../objects/maxwellStall.json')).default as any;
  const s = cfg.shots[shot];
  const pick = q.get('bay') || (shot.includes('_') ? shot.split('_')[1] : null);
  const W = await import('../../../src/game/hawker/stallWorkshop');
  const cam = s ? new THREE.Vector3(...(s.pos as [number, number, number])) : undefined;
  if (o.variant === 'before') {
    const { maxwellStallLayout } = await import('../../../src/game/maxwellStalls');
    const hall = W.bayMatrix(W.pickUnit(maxwellStallLayout(), pick));
    const g = await buildHall(o, cam ? cam.clone().applyMatrix4(hall) : null);
    const holder = new THREE.Group();
    holder.add(g);
    g.applyMatrix4(hall.clone().invert());
    return holder;
  }
  return W.buildWorkshopBay({ lod: o.lod, night: o.night, pick, cam });
}
