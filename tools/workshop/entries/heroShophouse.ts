import * as THREE from 'three';
import type { BuildOpts } from '../registry';

// The hero shophouse (71 Pagoda Street) standing on a strip of pavement and street.
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const [{ buildHeroUnit }, { PAGODA_71 }, M, { dressHeroUnit }] = await Promise.all([import('../../../src/game/facades/hero/build'), import('../../../src/game/facades/hero/units/pagoda71'), import('../../../src/game/facades/hero/materials'), import('../../../src/game/facades/hero/dress')]);
  M.setHeroNight(o.night);
  const q = new URLSearchParams(location.search);
  const lod = Math.min(3, Number(q.get('hlod') ?? o.lod)) as 0 | 1 | 2 | 3;
  const built = buildHeroUnit(PAGODA_71, lod, { signs: true });
  const dressed = q.get('bare') === '1' ? { signs: [] } : await dressHeroUnit(built, PAGODA_71, lod, o.night);
  const g = new THREE.Group();
  g.add(built.group);
  // the neighbours, built by the same method from their own records at the near level (scenery, not the object)
  if (q.get('solo') !== '1') {
    const { PAGODA_69, PAGODA_73, PAGODA_75 } = await import('../../../src/game/facades/hero/units/pagodaRow');
    const sc = new THREE.Group();
    sc.userData.scenery = true;
    const nl = Math.max(1, lod) as 1 | 2 | 3;
    const row: [typeof PAGODA_69, number][] = [[PAGODA_69, -1], [PAGODA_73, 1], [PAGODA_75, 2]];
    for (const [nu, k] of row) {
      const nb = buildHeroUnit(nu, nl, { signs: true });
      if (q.get('bare') !== '1') await dressHeroUnit(nb, nu, nl, o.night);
      nb.group.position.x = k * PAGODA_71.width;
      sc.add(nb.group);
      if (o.night) for (const l of nb.lights) { if (l.power < 5) continue; const p = new THREE.PointLight(l.color, l.power, l.range, 2); p.position.set(l.x + k * PAGODA_71.width, l.y, l.z); sc.add(p); }
    }
    g.add(sc);
  }
  for (const l of built.lights) {
    if (!o.night) continue;
    const p = new THREE.PointLight(l.color, l.power, l.range, 2);
    p.position.set(l.x, l.y, l.z);
    g.add(p);
  }
  g.userData.stats = { hero: built.stats, signs: dressed.signs };
  return g;
}
