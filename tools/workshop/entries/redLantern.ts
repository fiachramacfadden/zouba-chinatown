import * as THREE from 'three';
import type { BuildOpts } from '../registry';

// A string of five as on the Pagoda St shophouse front, the lowest lantern's foot 1.1 m above the
// ground so the close shots can reach it; the knot and tassel hangs in the gap under the third.
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const { buildRedLantern, buildLanternTassel, RLANTERN } = await import('../../../src/game/objects/redLantern');
  const g = new THREE.Group();
  const lantern = buildRedLantern(), tassel = buildLanternTassel();
  lantern.setNight(o.night);
  for (let i = 0; i < 5; i++) {
    const l = lantern.lods[o.lod].toGroup();
    l.position.y = 1.1 + i * RLANTERN.pitch + (i >= 2 ? RLANTERN.tasselGap : 0);
    l.rotation.y = i * 1.3;
    g.add(l);
    // what the game's night hook would add (one pooled light per string there): the lamp's light on what is near
    if (o.night) {
      const p = new THREE.PointLight('#ff5a2a', 0.9, 5, 2);
      p.position.set(0, l.position.y + RLANTERN.h / 2, 0);
      g.add(p);
    }
  }
  const t = tassel.lods[o.lod].toGroup();
  t.position.set(0, 1.1 + 2 * RLANTERN.pitch + RLANTERN.tasselGap - 0.128, 0);
  g.add(t);
  return g;
}
