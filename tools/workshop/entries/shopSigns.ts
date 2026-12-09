import * as THREE from 'three';
import type { BuildOpts } from '../registry';

// An A-frame menu board on the ground and a hanging light-box sign on a piece of wall beside it.
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const k = await import('../../../src/game/objects/shopSigns');
  const g = new THREE.Group();
  const a = k.buildAFrame().lods[o.lod].toGroup();
  a.rotation.y = 0.35;
  g.add(a);
  const hs = k.buildHangSign();
  hs.setNight(o.night);
  const h = hs.lods[o.lod].toGroup();
  h.position.set(-1.6, 3.4, -0.4);
  g.add(h);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5, 2.4), new THREE.MeshStandardMaterial({ color: '#e6ddd0', roughness: 0.85 }));
  wall.position.set(-1.75, 2.5, -0.4);
  g.add(wall);
  return g;
}
